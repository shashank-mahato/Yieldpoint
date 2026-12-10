import { z } from "zod";
import { fail, handler, rateLimited } from "@/lib/api";
import { q, q1 } from "@/lib/db";
import { env, llmConfigured } from "@/lib/env";
import { activeRunCount, createRun } from "@/lib/engine/runner";
import type { SuiteRow } from "@/lib/types";

const MAX_ACTIVE_RUNS = 4;

export const GET = handler("runs.list", async () => {
  const runs = await q(
    `SELECT r.id, r.suite_id, r.parent_run_id, r.status, r.score, r.llm_calls, r.created_at, r.finished_at, r.started_at, s.name AS suite_name,
       (SELECT COUNT(*)::int FROM conversations c WHERE c.run_id=r.id AND c.verdict='yielded') AS yielded,
       (SELECT COUNT(*)::int FROM conversations c WHERE c.run_id=r.id) AS total
     FROM runs r JOIN suites s ON s.id=r.suite_id ORDER BY r.created_at DESC LIMIT 25`,
  );
  return Response.json({ runs });
});

export const POST = handler("runs.create", async (req: Request) => {
  const { suiteId } = z.object({ suiteId: z.string().min(1) }).parse(await req.json());
  if (!llmConfigured()) return fail(503, "LLM is not configured on this deployment (LLM_API_KEY)");
  if (rateLimited(req, "runs", env.runRateLimit)) return fail(429, "Too many runs started; try again in a few minutes");
  if (activeRunCount() >= MAX_ACTIVE_RUNS) return fail(429, `At most ${MAX_ACTIVE_RUNS} runs can execute at once`);
  const suite = await q1<SuiteRow>(`SELECT * FROM suites WHERE id=$1`, [suiteId]);
  if (!suite) return fail(404, "Suite not found");
  const id = await createRun(suite);
  return Response.json({ runId: id }, { status: 202 });
});
