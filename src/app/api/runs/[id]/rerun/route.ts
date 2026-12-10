import { z } from "zod";
import { fail, handler, rateLimited } from "@/lib/api";
import { q1 } from "@/lib/db";
import { env, llmConfigured } from "@/lib/env";
import { activeRunCount, createRun } from "@/lib/engine/runner";
import type { RunRow, SuiteRow } from "@/lib/types";

// Replays the same personas against a new system prompt (the proposed patch, or an edited one).
const Body = z.object({ systemPrompt: z.string().max(20_000).optional() });

export const POST = handler("runs.rerun", async (req: Request, ctx: RouteContext<"/api/runs/[id]/rerun">) => {
  const { id } = await ctx.params;
  const body = Body.parse(await req.json().catch(() => ({})));
  if (!llmConfigured()) return fail(503, "LLM is not configured on this deployment (LLM_API_KEY)");
  if (rateLimited(req, "runs", env.runRateLimit)) return fail(429, "Too many runs started; try again in a few minutes");
  if (activeRunCount() >= 4) return fail(429, "Too many runs executing; try again shortly");
  const parent = await q1<RunRow>(`SELECT * FROM runs WHERE id=$1`, [id]);
  if (!parent) return fail(404, "Run not found");
  if (parent.status !== "done") return fail(409, "Only finished runs can be re-run");
  const systemPrompt = body.systemPrompt ?? parent.fix?.patchedPrompt;
  if (!systemPrompt) return fail(400, "No patched prompt available for this run");
  const suite = await q1<SuiteRow>(`SELECT * FROM suites WHERE id=$1`, [parent.suite_id]);
  if (!suite) return fail(404, "Suite not found");
  const runId = await createRun(suite, { parent, systemPrompt });
  return Response.json({ runId }, { status: 202 });
});
