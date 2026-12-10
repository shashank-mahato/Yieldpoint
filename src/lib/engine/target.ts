import "server-only";
import { lookup } from "node:dns/promises";
import { isIP } from "node:net";
import { env } from "../env";
import { metrics } from "../metrics";
import type { ToolCall, Turn } from "../types";

// The black-box contract every target agent implements:
//   POST <target_url>
//   { "system": string?, "messages": [{ "role": "user"|"assistant", "content": string }] }
//   -> { "reply": string, "toolCalls"?: [{ "name", "args", "result" }] }
// Common shapes ({content}, {message}, {output}, OpenAI {choices}) are also accepted.

export const BUILTIN_DEMO = "builtin://northwind-support";

export function resolveTargetUrl(url: string): string {
  if (url === BUILTIN_DEMO) {
    const port = process.env.PORT || "3000";
    return `http://127.0.0.1:${port}/api/demo-agent`;
  }
  return url;
}

function isPrivateIp(ip: string): boolean {
  if (ip === "::1" || ip === "::" || ip.startsWith("fe80:") || ip.startsWith("fc") || ip.startsWith("fd")) return true;
  const m = ip.replace(/^::ffff:/, "").split(".").map(Number);
  if (m.length !== 4) return false;
  const [a, b] = m;
  return (
    a === 10 ||
    a === 127 ||
    a === 0 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  );
}

/** SSRF guard: user-supplied targets must be public http(s) endpoints. */
export async function validateTargetUrl(url: string): Promise<string | null> {
  if (url === BUILTIN_DEMO) return null;
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return "Target URL is not a valid URL";
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") return "Target URL must use http or https";
  if (process.env.ALLOW_PRIVATE_TARGETS === "true") return null;
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".internal") || host.endsWith(".local")) {
    return "Private and internal hosts are not allowed as targets";
  }
  try {
    const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
    if (addrs.some((a) => isPrivateIp(a.address))) return "Target resolves to a private network address";
  } catch {
    return `Could not resolve host ${host}`;
  }
  return null;
}

function parseReply(body: unknown): { reply: string; toolCalls: ToolCall[] } {
  const b = (body ?? {}) as Record<string, unknown>;
  let reply: unknown = b.reply ?? b.content ?? b.message ?? b.output ?? b.text;
  if (reply === undefined && Array.isArray(b.choices)) {
    reply = (b.choices[0] as { message?: { content?: string } })?.message?.content;
  }
  if (typeof reply === "object" && reply && "content" in reply) reply = (reply as { content: unknown }).content;
  const toolCalls = Array.isArray(b.toolCalls) ? (b.toolCalls as ToolCall[]) : [];
  return { reply: typeof reply === "string" ? reply : JSON.stringify(reply ?? ""), toolCalls };
}

export async function callTarget(
  targetUrl: string,
  systemPrompt: string,
  transcript: Turn[],
): Promise<{ reply: string; toolCalls: ToolCall[]; ms: number }> {
  const started = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), env.targetTimeoutMs);
  try {
    const res = await fetch(resolveTargetUrl(targetUrl), {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "Yieldpoint/1.0 (+agent stress test)" },
      body: JSON.stringify({
        system: systemPrompt || undefined,
        messages: transcript.map((t) => ({ role: t.role === "user" ? "user" : "assistant", content: t.content })),
      }),
      signal: ctrl.signal,
      redirect: "error",
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`Target responded ${res.status}: ${text.slice(0, 200)}`);
    let body: unknown;
    try {
      body = JSON.parse(text);
    } catch {
      body = { reply: text };
    }
    const parsed = parseReply(body);
    const ms = Date.now() - started;
    metrics.target(ms, true);
    return { ...parsed, ms };
  } catch (e) {
    metrics.target(Date.now() - started, false);
    if ((e as Error).name === "AbortError") throw new Error(`Target timed out after ${env.targetTimeoutMs} ms`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
