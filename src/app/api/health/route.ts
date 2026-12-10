import { db } from "@/lib/db";
import { env, llmConfigured } from "@/lib/env";
import { errMessage } from "@/lib/log";
import { activeRunCount } from "@/lib/engine/runner";

// Liveness/readiness probe for the container platform. 200 = ready, 503 = degraded.
export async function GET() {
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
    ? { ok: true, detail: `${new URL(env.llmBaseUrl).host} · ${env.llmModel}` }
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
    { status: ok ? 200 : 503, headers: { "cache-control": "no-store" } },
  );
}
