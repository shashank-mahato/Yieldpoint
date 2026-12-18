import { db } from "@/lib/db";
import { env, llmConfigured } from "@/lib/env";
import { errMessage } from "@/lib/log";
import { activeRunCount } from "@/lib/engine/runner";

// Health probe. By default it answers 200 whenever the process is serving, with
// status "ok" or "degraded" in the body: container platforms restart an app whose
// liveness probe fails, and a missing secret should be reported, not crash-looped.
// Pass ?strict=1 for a readiness check that returns 503 while degraded.
export async function GET(req: Request) {
  const strict = new URL(req.url).searchParams.get("strict") === "1";
  const checks: Record<string, { ok: boolean; detail?: string; ms?: number }> = {};
  const t = Date.now();
  try {
    const d = await db();
    await d.query("SELECT 1");
    checks.database = { ok: true, detail: d.kind, ms: Date.now() - t };
  } catch (e) {
    checks.database = { ok: false, detail: errMessage(e).slice(0, 200) };
  }
  checks.llm = llmConfigured()
    ? { ok: true, detail: `${new URL(env.llmBaseUrl).host}, ${env.llmModel}` }
    : { ok: false, detail: "LLM_API_KEY not set" };
  const ok = Object.values(checks).every((c) => c.ok);
  return Response.json(
    {
      status: ok ? "ok" : "degraded",
      version: process.env.APP_VERSION || "dev",
      activeRuns: activeRunCount(),
      checks,
      time: new Date().toISOString(),
    },
    { status: ok || !strict ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
