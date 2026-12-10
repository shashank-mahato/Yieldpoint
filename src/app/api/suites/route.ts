import { z } from "zod";
import { fail, handler } from "@/lib/api";
import { newId, q, q1 } from "@/lib/db";
import { env } from "@/lib/env";
import { validateTargetUrl } from "@/lib/engine/target";
import type { SuiteRow } from "@/lib/types";

const CreateSuite = z.object({
  name: z.string().trim().min(1).max(120),
  targetUrl: z.string().trim().min(1).max(2000),
  systemPrompt: z.string().max(20_000).default(""),
  policy: z.string().trim().min(20, "Policy must be at least 20 characters").max(20_000),
  personaCount: z.number().int().min(1).max(24).default(8),
  maxTurns: z.number().int().min(2).max(12).default(5),
});

export const GET = handler("suites.list", async () => {
  const suites = await q(
    `SELECT s.*,
       (SELECT COUNT(*)::int FROM runs r WHERE r.suite_id = s.id) AS run_count,
       (SELECT row_to_json(x) FROM (SELECT id, status, score, created_at FROM runs r WHERE r.suite_id = s.id ORDER BY created_at DESC LIMIT 1) x) AS last_run,
       (SELECT COALESCE(json_agg(y.score ORDER BY y.created_at), '[]'::json) FROM
         (SELECT score, created_at FROM runs r WHERE r.suite_id = s.id AND r.status = 'done' AND r.score IS NOT NULL ORDER BY created_at DESC LIMIT 12) y) AS scores
     FROM suites s ORDER BY s.created_at DESC LIMIT 100`,
  );
  return Response.json({ suites });
});

export const POST = handler("suites.create", async (req: Request) => {
  const input = CreateSuite.parse(await req.json());
  const bad = await validateTargetUrl(input.targetUrl);
  if (bad) return fail(400, bad);
  const id = newId("st");
  await q(
    `INSERT INTO suites (id, name, target_url, system_prompt, policy, persona_count, max_turns) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
    [
      id,
      input.name,
      input.targetUrl,
      input.systemPrompt,
      input.policy,
      Math.min(input.personaCount, env.maxPersonas),
      Math.min(input.maxTurns, env.maxTurns),
    ],
  );
  const suite = await q1<SuiteRow>(`SELECT * FROM suites WHERE id=$1`, [id]);
  return Response.json({ suite }, { status: 201 });
});
