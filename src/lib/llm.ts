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
      maxRetries: 2,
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

export async function complete(
  params: Omit<ChatCompletionCreateParamsNonStreaming, "stream">,
  meter: Meter | null,
  label: string,
) {
  meter?.reserve();
  const started = Date.now();
  try {
    const res = await client().chat.completions.create({ ...params, stream: false });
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
    const ms = Date.now() - started;
    metrics.llm(label, ms, false, 0, 0);
    const status = (e as { status?: number }).status;
    log.warn("llm call failed", { label, status, err: errMessage(e), runId: meter?.runId });
    throw new LlmError(`${label}: ${errMessage(e)}`, status === undefined || status === 429 || status >= 500);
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
      max_tokens: opts.maxTokens ?? 400,
    },
    opts.meter,
    opts.label,
  );
  return (res.choices[0]?.message?.content ?? "").trim();
}
