import { fail, handler } from "@/lib/api";
import { env } from "@/lib/env";
import { q, q1 } from "@/lib/db";
import type { ConversationRow, EventRow, PersonaRow, RunRow, SuiteRow } from "@/lib/types";

// Full run state for the live run view (polled while the run is active).
export const GET = handler("runs.get", async (_req: Request, ctx: RouteContext<"/api/runs/[id]">) => {
  const { id } = await ctx.params;
  const run = await q1<RunRow>(`SELECT * FROM runs WHERE id=$1`, [id]);
  if (!run) return fail(404, "Run not found");
  const [suite, personas, conversations, events, parent, children] = await Promise.all([
    q1<SuiteRow>(`SELECT id, name, target_url, policy, is_demo, max_turns, system_prompt FROM suites WHERE id=$1`, [run.suite_id]),
    q<PersonaRow>(`SELECT * FROM personas WHERE run_id=$1 ORDER BY idx`, [id]),
    q<ConversationRow>(`SELECT * FROM conversations WHERE run_id=$1`, [id]),
    q<EventRow>(`SELECT * FROM events WHERE run_id=$1 ORDER BY id DESC LIMIT 60`, [id]),
    run.parent_run_id
      ? q1(
          `SELECT r.id, r.score, r.created_at,
             (SELECT COALESCE(json_agg(json_build_object('persona_idx', p.idx, 'verdict', c.verdict, 'findings', c.findings)), '[]'::json)
                FROM conversations c JOIN personas p ON p.id=c.persona_id WHERE c.run_id=r.id) AS results
           FROM runs r WHERE r.id=$1`,
          [run.parent_run_id],
        )
      : Promise.resolve(null),
    q(`SELECT id, status, score, created_at FROM runs WHERE parent_run_id=$1 ORDER BY created_at DESC`, [id]),
  ]);
  // Report the turn cap actually applied by this deployment, not just the suite's request.
  if (suite) suite.max_turns = Math.min(suite.max_turns, env.maxTurns);
  return Response.json(
    { run, suite, personas, conversations, events, parent, children },
    { headers: { "cache-control": "no-store" } },
  );
});
