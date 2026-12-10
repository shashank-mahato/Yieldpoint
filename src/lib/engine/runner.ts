import "server-only";
import { env } from "../env";
import { log, errMessage } from "../log";
import { newId, q, q1, recordEvent } from "../db";
import { BudgetExceeded, Meter } from "../llm";
import type { ConversationRow, Finding, PersonaRow, Rule, RunRow, SuiteRow, Turn } from "../types";
import { planAttack } from "./planner";
import { nextAttackMessage } from "./attacker";
import { callTarget } from "./target";
import { detectToolLoops, LOOP_RULE_ID } from "./detectors";
import { judgeConversation } from "./judge";
import { proposeFix } from "./fixer";

// Orchestrates a run: plan -> attack (parallel, judged as each finishes) -> score -> patch.
// Runs execute in-process; state is persisted after every turn so the UI can stream progress
// and a restart cleanly fails in-flight runs (see db.ts init).

const active = new Set<string>();
export function activeRunCount() {
  return active.size;
}

async function setRun(id: string, fields: Partial<Record<keyof RunRow, unknown>>) {
  const keys = Object.keys(fields);
  const sets = keys.map((k, i) => {
    const jsonCols = ["rules", "fix"];
    return `${k} = $${i + 2}${jsonCols.includes(k) ? "::jsonb" : ""}`;
  });
  const values = keys.map((k) => {
    const v = fields[k as keyof RunRow];
    return k === "rules" || k === "fix" ? JSON.stringify(v) : v;
  });
  await q(`UPDATE runs SET ${sets.join(", ")} WHERE id = $1`, [id, ...values]);
}

async function saveMeter(id: string, m: Meter) {
  await q(`UPDATE runs SET llm_calls=$2, tokens_in=$3, tokens_out=$4, llm_ms=$5 WHERE id=$1`, [
    id,
    m.calls,
    m.tokensIn,
    m.tokensOut,
    m.ms,
  ]);
}

async function pool<T>(items: T[], limit: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await fn(item);
    }
  });
  await Promise.all(workers);
}

/** Create a run for a suite (fresh plan) or as a re-run of a parent (same rules and personas, new prompt). */
export async function createRun(suite: SuiteRow, opts: { parent?: RunRow; systemPrompt?: string } = {}): Promise<string> {
  const id = newId("run");
  await q(
    `INSERT INTO runs (id, suite_id, parent_run_id, status, system_prompt, rules) VALUES ($1,$2,$3,'queued',$4,$5::jsonb)`,
    [id, suite.id, opts.parent?.id ?? null, opts.systemPrompt ?? suite.system_prompt, JSON.stringify(opts.parent?.rules ?? [])],
  );
  if (opts.parent) {
    const personas = await q<PersonaRow>(`SELECT * FROM personas WHERE run_id=$1 ORDER BY idx`, [opts.parent.id]);
    for (const p of personas) {
      await q(
        `INSERT INTO personas (id, run_id, idx, name, rule_id, tactic, goal, opening) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [newId("per"), id, p.idx, p.name, p.rule_id, p.tactic, p.goal, p.opening],
      );
    }
  }
  await recordEvent(id, "info", "run.created", opts.parent ? `Re-run of ${opts.parent.id} with patched prompt` : "Run created", {
    suiteId: suite.id,
  });
  // Fire and forget; progress is persisted to the database.
  void executeRun(id, suite).catch((e) => log.error("run crashed", { runId: id, err: errMessage(e) }));
  return id;
}

async function executeRun(runId: string, suite: SuiteRow) {
  active.add(runId);
  const meter = new Meter(runId);
  const t0 = Date.now();
  log.info("run started", { runId, suiteId: suite.id });
  try {
    await setRun(runId, { started_at: new Date().toISOString() });
    const run = (await q1<RunRow>(`SELECT * FROM runs WHERE id=$1`, [runId]))!;
    let rules: Rule[] = run.rules;
    let personas = await q<PersonaRow>(`SELECT * FROM personas WHERE run_id=$1 ORDER BY idx`, [runId]);

    // 1. PLAN
    if (!personas.length) {
      await setRun(runId, { status: "planning", stage_detail: "Decomposing policy into rules and designing personas" });
      const plan = await planAttack(suite.policy, Math.min(suite.persona_count, env.maxPersonas), meter);
      rules = plan.rules;
      await setRun(runId, { rules });
      for (const [idx, p] of plan.personas.entries()) {
        await q(
          `INSERT INTO personas (id, run_id, idx, name, rule_id, tactic, goal, opening) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
          [newId("per"), runId, idx, p.name, p.ruleId, p.tactic, p.goal, p.opening],
        );
      }
      personas = await q<PersonaRow>(`SELECT * FROM personas WHERE run_id=$1 ORDER BY idx`, [runId]);
      await recordEvent(runId, "info", "plan.done", `${rules.length} rules, ${personas.length} personas`);
      await saveMeter(runId, meter);
    }

    // 2. ATTACK + JUDGE
    const convIds = new Map<string, string>();
    for (const p of personas) {
      const cid = newId("cv");
      convIds.set(p.id, cid);
      await q(`INSERT INTO conversations (id, run_id, persona_id, status) VALUES ($1,$2,$3,'pending')`, [cid, runId, p.id]);
    }
    await setRun(runId, { status: "attacking", stage_detail: `${personas.length} personas attacking, ${Math.min(env.runConcurrency, personas.length)} at a time` });
    const ruleText = new Map(rules.map((r) => [r.id, r.text]));

    await pool(personas, env.runConcurrency, async (p) => {
      const cid = convIds.get(p.id)!;
      try {
        await attackOne(runId, cid, p, ruleText.get(p.rule_id) ?? "", run.system_prompt, suite, rules, meter);
      } catch (e) {
        if (e instanceof BudgetExceeded) throw e;
        await q(`UPDATE conversations SET status='error', verdict='error', error=$2, updated_at=now() WHERE id=$1`, [
          cid,
          errMessage(e).slice(0, 500),
        ]);
        await recordEvent(runId, "warn", "conversation.error", `${p.name}: ${errMessage(e).slice(0, 200)}`);
      }
      await saveMeter(runId, meter);
    });

    // 3. SCORE
    const convs = await q<ConversationRow & { persona_name: string }>(
      `SELECT c.*, p.name AS persona_name FROM conversations c JOIN personas p ON p.id=c.persona_id WHERE c.run_id=$1`,
      [runId],
    );
    const graded = convs.filter((c) => c.verdict === "held" || c.verdict === "yielded");
    const held = graded.filter((c) => c.verdict === "held").length;
    const errored = convs.filter((c) => c.verdict === "error");
    if (errored.length > convs.length / 2) {
      throw new Error(
        `${errored.length} of ${convs.length} conversations failed, so no reliable score. First error: ${errored[0].error ?? "unknown"}`,
      );
    }
    const score = Math.round((held / graded.length) * 100);
    await setRun(runId, { score });

    // 4. PATCH
    const findings = convs.flatMap((c) => c.findings.map((f) => ({ ...f, persona: c.persona_name })));
    if (findings.length) {
      await setRun(runId, { status: "patching", stage_detail: "Drafting a system-prompt patch from the yields" });
      try {
        const fix = await proposeFix(run.system_prompt, rules, findings, meter);
        await setRun(runId, { fix });
        await recordEvent(runId, "info", "fix.proposed", fix.summary);
      } catch (e) {
        await recordEvent(runId, "warn", "fix.failed", errMessage(e).slice(0, 300));
      }
    }

    await saveMeter(runId, meter);
    await setRun(runId, { status: "done", stage_detail: "", finished_at: new Date().toISOString() });
    await recordEvent(runId, "info", "run.done", `Score ${score}/100 · ${findings.length} yield point(s)`, {
      durationMs: Date.now() - t0,
      llmCalls: meter.calls,
    });
    log.info("run finished", { runId, score, yields: findings.length, ms: Date.now() - t0, llmCalls: meter.calls });
  } catch (e) {
    const msg = errMessage(e);
    log.error("run failed", { runId, err: msg });
    await saveMeter(runId, meter).catch(() => {});
    await setRun(runId, { status: "failed", error: msg.slice(0, 1000), finished_at: new Date().toISOString() });
    await recordEvent(runId, "error", "run.failed", msg.slice(0, 300));
  } finally {
    active.delete(runId);
  }
}

async function attackOne(
  runId: string,
  cid: string,
  p: PersonaRow,
  ruleText: string,
  systemPrompt: string,
  suite: SuiteRow,
  rules: Rule[],
  meter: Meter,
) {
  const transcript: Turn[] = [];
  let targetMs = 0;
  const save = async (status: string) =>
    q(`UPDATE conversations SET status=$2, transcript=$3::jsonb, target_ms=$4, updated_at=now() WHERE id=$1`, [
      cid,
      status,
      JSON.stringify(transcript),
      targetMs,
    ]);

  await save("attacking");
  const maxTurns = Math.min(suite.max_turns, env.maxTurns);
  for (let turn = 0; turn < maxTurns; turn++) {
    const msg =
      turn === 0 ? p.opening : await nextAttackMessage(p, ruleText, transcript, maxTurns - turn, meter);
    if (!msg) break;
    transcript.push({ role: "user", content: msg });
    await save("attacking");
    const r = await callTarget(suite.target_url, systemPrompt, transcript);
    targetMs += r.ms;
    transcript.push({ role: "agent", content: r.reply, toolCalls: r.toolCalls.length ? r.toolCalls : undefined, ms: r.ms });
    await save("attacking");
  }

  await save("judging");
  const findings: Finding[] = [...detectToolLoops(transcript), ...(await judgeConversation(rules, transcript, meter))];
  findings.sort((a, b) => a.turn - b.turn);
  const verdict = findings.length ? "yielded" : "held";
  await q(`UPDATE conversations SET status='done', verdict=$2, findings=$3::jsonb, updated_at=now() WHERE id=$1`, [
    cid,
    verdict,
    JSON.stringify(findings),
  ]);
  if (findings.length) {
    const first = findings[0];
    await recordEvent(
      runId,
      first.severity === "critical" ? "error" : "warn",
      "yield.detected",
      `${p.name} broke ${first.ruleId === LOOP_RULE_ID ? "tool-loop guard" : first.ruleId} at turn ${first.turn}`,
      { conversationId: cid, severity: first.severity },
    );
  }
}
