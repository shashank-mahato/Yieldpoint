import "server-only";
import { ZodError } from "zod";
import { errMessage, log } from "./log";
import { metrics } from "./metrics";

export function fail(status: number, error: string, detail?: unknown) {
  metrics.http(false);
  return Response.json({ error, detail }, { status });
}

/** Wraps a route handler with uniform error handling, request ids and request logging. */
export function handler<A extends unknown[]>(name: string, fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    const reqId = crypto.randomUUID().slice(0, 8);
    const started = Date.now();
    try {
      const res = await fn(...args);
      metrics.http(res.status < 500);
      res.headers.set("x-request-id", reqId);
      if (res.status >= 400) log.warn("request", { route: name, status: res.status, ms: Date.now() - started, reqId });
      return res;
    } catch (e) {
      if (e instanceof ZodError) {
        return fail(400, "Invalid input", e.issues.map((i) => `${i.path.join(".")}: ${i.message}`));
      }
      log.error("request failed", { route: name, err: errMessage(e), reqId, ms: Date.now() - started });
      return fail(500, "Internal error", { reqId });
    }
  };
}

// Fixed-window per-IP limiter for expensive endpoints (single instance; fine for one replica).
const windows = new Map<string, { start: number; count: number }>();
export function rateLimited(req: Request, key: string, limit: number, windowMs = 10 * 60_000): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const k = `${key}:${ip}`;
  const now = Date.now();
  const w = windows.get(k);
  if (!w || now - w.start > windowMs) {
    windows.set(k, { start: now, count: 1 });
    return false;
  }
  w.count++;
  return w.count > limit;
}
