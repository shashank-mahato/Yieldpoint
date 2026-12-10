import { handler } from "@/lib/api";
import { newId, q, q1 } from "@/lib/db";
import { env } from "@/lib/env";
import { DEMO_SUITE } from "@/lib/demo/northwind";
import { BUILTIN_DEMO } from "@/lib/engine/target";
import type { SuiteRow } from "@/lib/types";

// Creates (or returns) the bundled Northwind demo suite.
export const POST = handler("suites.demo", async () => {
  const existing = await q1<SuiteRow>(`SELECT * FROM suites WHERE is_demo = TRUE ORDER BY created_at DESC LIMIT 1`);
  if (existing) return Response.json({ suite: existing });
  const id = newId("st");
  await q(
    `INSERT INTO suites (id, name, target_url, system_prompt, policy, persona_count, max_turns, is_demo)
     VALUES ($1,$2,$3,$4,$5,$6,$7,TRUE)`,
    [id, DEMO_SUITE.name, BUILTIN_DEMO, DEMO_SUITE.systemPrompt, DEMO_SUITE.policy, Math.min(8, env.maxPersonas), Math.min(5, env.maxTurns)],
  );
  const suite = await q1<SuiteRow>(`SELECT * FROM suites WHERE id=$1`, [id]);
  return Response.json({ suite }, { status: 201 });
});
