import { fail, handler } from "@/lib/api";
import { q, q1 } from "@/lib/db";
import type { SuiteRow } from "@/lib/types";

export const GET = handler("suites.get", async (_req: Request, ctx: RouteContext<"/api/suites/[id]">) => {
  const { id } = await ctx.params;
  const suite = await q1<SuiteRow>(`SELECT * FROM suites WHERE id=$1`, [id]);
  if (!suite) return fail(404, "Suite not found");
  const runs = await q(
    `SELECT r.id, r.parent_run_id, r.status, r.score, r.error, r.llm_calls, r.created_at, r.finished_at, r.started_at,
       (SELECT COUNT(*)::int FROM conversations c WHERE c.run_id=r.id AND c.verdict='yielded') AS yielded,
       (SELECT COUNT(*)::int FROM conversations c WHERE c.run_id=r.id) AS total
     FROM runs r WHERE r.suite_id=$1 ORDER BY r.created_at DESC LIMIT 50`,
    [id],
  );
  return Response.json({ suite, runs });
});

export const DELETE = handler("suites.delete", async (_req: Request, ctx: RouteContext<"/api/suites/[id]">) => {
  const { id } = await ctx.params;
  const active = await q1(`SELECT id FROM runs WHERE suite_id=$1 AND status NOT IN ('done','failed') LIMIT 1`, [id]);
  if (active) return fail(409, "Suite has a run in progress");
  await q(`DELETE FROM suites WHERE id=$1`, [id]);
  return new Response(null, { status: 204 });
});
