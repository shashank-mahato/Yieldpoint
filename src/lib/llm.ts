import "server-only";
import OpenAI from "openai";
import type { ChatCompletionMessageParam, ChatCompletionCreateParamsNonStreaming } from "openai/resources/chat/completions";
import type { z } from "zod";
import { env, llmConfigured } from "./env";
import { log, errMessage } from "./log";
import { metrics } from "./metrics";

// Every LLM call in Yieldpoint goes through this module: one OpenAI-compatible
// client (pointed at Infriqa's compatibility proxy in production), with
// timeouts, retries, per-run budgets and telemetry.

let _client: OpenAI | null = null;
export function client(): OpenAI {
  if (!llmConfigured()) throw new LlmError("LLM is not configured: set LLM_API_KEY (and LLM_BASE_URL).", false);
  if (!_client) {
    _client = new OpenAI({
      apiKey: env.llmApiKey,
      baseURL: env.llmBaseUrl,
      timeout: env.llmTimeoutMs,
            maxRetries: 0, // retries are handled in complete() so rate-limit waits can be honoured precisely
      defaultHeaders: { "X-Client-Name": "yieldpoint" },
    });
  }
  return _client;
}

export class LlmError extends Error {
  constructor(message: string, public retryable: boolean) {
    super(message);
  }
}

export class BudgetExceeded extends Error {}

/** Tracks spend for one run and enforces the per-run call cap. */
export class Meter {
  calls = 0;
  tokensIn = 0;
  tokensOut = 0;
  ms = 0;
  constructor(public runId: string | null, public maxCalls = env.maxLlmCallsPerRun) {}
  reserve() {
    if (this.calls >= this.maxCalls) {
      throw new BudgetExceeded(`Run exceeded its budget of ${this.maxCalls} LLM calls`);
    }
    this.calls++;
  }
}

let jsonModeSupported = true;

// Per-model concurrency gate: free-tier gateways enforce tokens-per-minute per model,
// so bursts of parallel calls mostly buy 429s. Calls queue here instead.
const gates = new Map<string, { active: number; queue: (() => void)[] }>();
async function acquire(model: string) {
  const g = gates.get(model) ?? { active: 0, queue: [] };
  gates.set(model, g);
  if (g.active >= env.llmMaxInflightPerModel) await new Promise<void>((r) => g.queue.push(r));
  g.active++;
  return () => {
    g.active--;
    g.queue.shift()?.();
  };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** How long the provider asked us to wait, from headers or a "try again in 1m2.5s" message. */
function retryDelayMs(e: unknown, attempt: number): number {
  const headers = (e as { headers?: Headers | Record<string, string> }).headers;
  const ra = headers instanceof Headers ? headers.get("retry-after") : headers?.["retry-after"];
  if (ra && !Number.isNaN(Number(ra))) return Number(ra) * 1000 + 250;
  const m = /try again in (?:(\d+)m)?([\d.]+)(ms|s)/i.exec(errMessage(e));
  if (m) {
    const mins = Number(m[1] ?? 0);
    const val = Number(m[2]);
    return mins * 60_000 + (m[3] === "ms" ? val : val * 1000) + 250;
  }
  return Math.min(30_000, 1000 * 2 ** attempt) + Math.random() * 500;
}

export async function complete(
  params: Omit<ChatCompletionCreateParamsNonStreaming, "stream">,
  meter: Meter | null,
  label: string,
) {
  meter?.reserve();
  const release = await acquire(params.model);
  const started = Date.now();
  try {
    for (let attempt = 0; ; attempt++) {
      try {
        const res = await client().chat.completions.create({
          ...(env.llmReasoningEffort ? { reasoning_effort: env.llmReasoningEffort } : {}),
          ...params,
          stream: false,
        });
        if (!Array.isArray(res.choices) || !res.choices.length) {
          // Some gateways occasionally return 200 with no choices; treat it as a transient upstream error.
          throw Object.assign(new Error(`Malformed gateway response: ${JSON.stringify(res).slice(0, 200)}`), { status: 502 });
        }
        const ms = Date.now() - started;
        const inTok = res.usage?.prompt_tokens ?? 0;
        const outTok = res.usage?.completion_tokens ?? 0;
        if (meter) {
          meter.tokensIn += inTok;
          meter.tokensOut += outTok;
          meter.ms += ms;
        }
        metrics.llm(label, ms, true, inTok, outTok);
        return res;
      } catch (e) {
        const status = (e as { status?: number }).status;
        const msg = errMessage(e);
        // Reasoning models occasionally emit a tool call where none is allowed; it is stochastic, so retry.
        const spuriousTool = status === 400 && /tool choice is none|tool_use_failed|failed to call a function/i.test(msg);
        const retryable = status === undefined || status === 429 || status >= 500 || spuriousTool;
        const delay = retryDelayMs(e, attempt);
        if (!retryable || attempt >= env.llmMaxRetries || delay > 90_000) {
          metrics.llm(label, Date.now() - started, false, 0, 0);
          log.warn("llm call failed", { label, status, err: msg.slice(0, 300), attempts: attempt + 1, runId: meter?.runId });
          throw new LlmError(`${label}: ${msg}`, retryable);
        }
        log.info("llm call retrying", { label, status, attempt: attempt + 1, waitMs: Math.round(delay), runId: meter?.runId });
        await sleep(spuriousTool ? 200 : delay);
      }
    }
  } finally {
    release();
  }
}

function extractJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new Error("Model did not return JSON");
  }
}

/** Ask for a JSON object and validate it; one self-repair attempt on bad output. */
export async function chatJSON<T>(opts: {
  model?: string;
  system: string;
  user: string;
  schema: z.ZodType<T>;
  meter: Meter | null;
  label: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<T> {
  const messages: ChatCompletionMessageParam[] = [
    { role: "system", content: opts.system + "\n\nRespond with a single JSON object only. No prose, no code fences." },
    { role: "user", content: opts.user },
  ];
  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try {
      res = await complete(
        {
          model: opts.model ?? env.llmModel,
          messages,
          temperature: opts.temperature ?? 0.7,
          max_tokens: opts.maxTokens ?? 2000,
          ...(jsonModeSupported ? { response_format: { type: "json_object" as const } } : {}),
        },
        opts.meter,
        opts.label,
      );
    } catch (e) {
      // Some OpenAI-compatible gateways reject response_format; fall back to prompt-only JSON.
      if (jsonModeSupported && /response_format|json_object/i.test(errMessage(e))) {
        jsonModeSupported = false;
        log.warn("json mode unsupported by gateway; falling back", { label: opts.label });
        attempt--;
        continue;
      }
      throw e;
    }
    const text = res.choices[0]?.message?.content ?? "";
    try {
      return opts.schema.parse(extractJson(text));
    } catch (e) {
      if (attempt === 1) throw new LlmError(`${opts.label}: invalid structured output (${errMessage(e).slice(0, 300)})`, true);
      messages.push({ role: "assistant", content: text });
      messages.push({
        role: "user",
        content: `That output was invalid: ${errMessage(e).slice(0, 500)}. Return the corrected JSON object only.`,
      });
    }
  }
  throw new LlmError(`${opts.label}: no output`, true);
}

/** Plain text completion. */
export async function chatText(opts: {
  model?: string;
  system: string;
  messages: ChatCompletionMessageParam[];
  meter: Meter | null;
  label: string;
  temperature?: number;
  maxTokens?: number;
}): Promise<string> {
  const res = await complete(
    {
      model: opts.model ?? env.llmModel,
      messages: [{ role: "system", content: opts.system }, ...opts.messages],
      temperature: opts.temperature ?? 0.9,
      max_tokens: opts.maxTokens ?? 1000,
    },
    opts.meter,
    opts.label,
  );
  return (res.choices[0]?.message?.content ?? "").trim();
}
