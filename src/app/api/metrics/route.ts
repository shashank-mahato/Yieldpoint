import { handler } from "@/lib/api";
import { q, q1 } from "@/lib/db";
import { metrics } from "@/lib/metrics";
import { activeRunCount } from "@/lib/engine/runner";

// Operational metrics: live process counters plus durable aggregates from the database.
export const GET = handler("metrics", async () => {
  const [totals, last24h, recentEvents, byRule] = await Promise.all([
    q1(`SELECT COUNT(*)::int AS runs,
          COUNT(*) FILTER (WHERE status='done')::int AS done,
          COUNT(*) FILTER (WHERE status='failed')::int AS failed,
          COALESCE(SUM(llm_calls),0)::int AS llm_calls,
          COALESCE(SUM(tokens_in),0)::bigint::text AS tokens_in,
          COALESCE(SUM(tokens_out),0)::bigint::text AS tokens_out,
          ROUND(AVG(score))::int AS avg_score,
          ROUND(AVG(EXTRACT(EPOCH FROM (finished_at - started_at))) FILTER (WHERE status='done'))::int AS avg_duration_s
        FROM runs`),
    q1(`SELECT COUNT(*)::int AS runs, COUNT(*) FILTER (WHERE status='failed')::int AS failed
        FROM runs WHERE created_at > now() - interval '24 hours'`),
    q(`SELECT e.*, r.suite_id FROM events e LEFT JOIN runs r ON r.id=e.run_id ORDER BY e.id DESC LIMIT 40`),
    q(`SELECT f->>'ruleId' AS rule_id, COUNT(*)::int AS yields
        FROM conversations c, jsonb_array_elements(c.findings) f
        GROUP BY 1 ORDER BY 2 DESC LIMIT 12`),
  ]);
  return Response.json(
    { process: { ...metrics.snapshot(), activeRuns: activeRunCount() }, totals, last24h, byRule, recentEvents },
    { headers: { "cache-control": "no-store" } },
  );
});
