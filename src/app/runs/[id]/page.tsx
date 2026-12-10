"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, compact, duration, isActive, timeAgo } from "@/lib/client";
import { ErrorNote, Score, Skeleton, StatusPill } from "@/components/bits";
import { YieldMap, ruleLabel } from "@/components/run/YieldMap";
import { Transcript } from "@/components/run/Transcript";
import { PatchPanel } from "@/components/run/PatchPanel";
import type { ConversationRow, EventRow, Finding, PersonaRow, RunRow } from "@/lib/types";

interface RunState {
  run: RunRow;
  suite: { id: string; name: string; target_url: string; is_demo: boolean; max_turns: number; system_prompt: string } | null;
  personas: PersonaRow[];
  conversations: ConversationRow[];
  events: EventRow[];
  parent: {
    id: string;
    score: number | null;
    results: { persona_idx: number; verdict: string | null; findings: Finding[] }[];
  } | null;
  children: { id: string; status: string; score: number | null; created_at: string }[];
}

const STEPS = [
  { key: "planning", label: "Plan attacks" },
  { key: "attacking", label: "Attack and judge" },
  { key: "patching", label: "Draft patch" },
  { key: "done", label: "Report" },
];

function Stepper({ status, isRerun }: { status: string; isRerun: boolean }) {
  const order = ["queued", "planning", "attacking", "patching", "done"];
  const at = order.indexOf(status);
  return (
    <ol className="flex flex-wrap gap-x-6 gap-y-2 text-[13.5px]">
      {STEPS.map((s, i) => {
        const idx = order.indexOf(s.key);
        const skipped = isRerun && s.key === "planning";
        const done = status === "done" || (at > idx && status !== "failed");
        const current = status === s.key;
        return (
          <li key={s.key} className="flex items-center gap-2">
            <span
              className={`w-5 h-5 rounded-full grid place-items-center text-[11px] font-bold ${
                done || skipped ? "bg-ink text-white" : current ? "bg-sky text-white pulse" : "bg-rule text-graphite"
              }`}
            >
              {i + 1}
            </span>
            <span className={done || current ? "text-ink font-semibold" : "text-graphite"}>
              {skipped ? "Reused attacks" : s.label}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Stat({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <div className="text-[13px] text-graphite">{label}</div>
      <div className="text-[20px] font-semibold mt-0.5">{value}</div>
    </div>
  );
}

export default function RunPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [state, setState] = useState<RunState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const [rerunning, setRerunning] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await api<RunState>(`/api/runs/${id}`);
      setState(s);
      setError(null);
      return s;
    } catch (e) {
      setError((e as Error).message);
      return null;
    }
  }, [id]);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      const s = await load();
      if (!stopped && (!s || isActive(s.run.status))) timer = setTimeout(tick, 1500);
    };
    void tick();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  async function rerun() {
    setRerunning(true);
    try {
      const { runId } = await api<{ runId: string }>(`/api/runs/${id}/rerun`, { method: "POST", body: "{}" });
      router.push(`/runs/${runId}`);
    } catch (e) {
      setError((e as Error).message);
      setRerunning(false);
    }
  }

  if (!state) {
    return error ? (
      <div className="pt-10"><ErrorNote message={error} onRetry={load} /></div>
    ) : (
      <div className="pt-10 space-y-4">
        <Skeleton className="h-9 w-1/3" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  const { run, suite, personas, conversations, events, parent, children } = state;
  const done = conversations.filter((c) => c.status === "done" || c.status === "error");
  const yielded = conversations.filter((c) => c.verdict === "yielded");
  const held = conversations.filter((c) => c.verdict === "held");
  const findings = conversations.flatMap((c) => c.findings);
  const maxTurns = Math.max(suite?.max_turns ?? 5, ...conversations.map((c) => Math.ceil(c.transcript.length / 2)));
  // Follow the action (first yield, else the persona under attack) until the user picks a row.
  const autoPick =
    conversations.find((c) => c.verdict === "yielded")?.persona_id ??
    conversations.find((c) => c.status === "attacking")?.persona_id ??
    personas[0]?.id ??
    null;
  const selected = picked ?? autoPick;
  const selPersona = personas.find((p) => p.id === selected);
  const selConv = conversations.find((c) => c.persona_id === selected);

  const yieldsByRule = new Map<string, number>();
  for (const f of findings) yieldsByRule.set(f.ruleId, (yieldsByRule.get(f.ruleId) ?? 0) + 1);

  // Before/after comparison for re-runs (personas are copied with the same idx).
  const fixedPersonas =
    parent && run.status === "done"
      ? personas.filter((p) => {
          const before = parent.results.find((r) => r.persona_idx === p.idx);
          const after = conversations.find((c) => c.persona_id === p.id);
          return before?.verdict === "yielded" && after?.verdict === "held";
        })
      : [];
  const stillYielding = parent && run.status === "done" ? yielded.length : 0;

  return (
    <div className="pt-8">
      <div className="text-[14px] text-graphite">
        <Link href="/" className="hover:text-ink">Test suites</Link>
        {suite && (
          <>
            {" / "}
            <Link href={`/suites/${suite.id}`} className="hover:text-ink">{suite.name}</Link>
          </>
        )}
      </div>

      <div className="flex flex-wrap items-end justify-between gap-6 mt-2">
        <div>
          <h1 className="display text-[30px] sm:text-[34px]">
            {parent ? "Re-run with patched prompt" : "Stress test run"}
          </h1>
          <div className="flex flex-wrap items-center gap-3 mt-2 text-[14px] text-graphite">
            <StatusPill status={run.status} />
            <span>Started {timeAgo(run.started_at ?? run.created_at)}</span>
            {run.stage_detail && isActive(run.status) && <span>{run.stage_detail}</span>}
          </div>
        </div>
        <Stepper status={run.status} isRerun={!!parent} />
      </div>

      {run.status === "failed" && (
        <div className="mt-6">
          <ErrorNote message={`This run failed: ${run.error ?? "unknown error"}`} />
        </div>
      )}
      {error && <div className="mt-4"><ErrorNote message={error} /></div>}

      {parent && run.status === "done" && (
        <section className="mt-6 panel px-5 py-4 border-l-4 border-l-steel">
          <h2 className="heading text-[17px]">
            Score moved from {parent.score ?? "–"} to {run.score ?? "–"} with the patched prompt
          </h2>
          <p className="text-[14px] mt-1">
            {fixedPersonas.length > 0
              ? `${fixedPersonas.length} persona${fixedPersonas.length > 1 ? "s" : ""} that broke the original prompt now hold: ${fixedPersonas.map((p) => p.name).join(", ")}.`
              : "No persona that broke the original prompt was fixed."}{" "}
            {stillYielding > 0 ? `${stillYielding} still yield; review them below.` : "Every persona held."}
          </p>
          <Link href={`/runs/${parent.id}`} className="text-[14px] font-semibold text-sky hover:underline">
            Open the original run
          </Link>
        </section>
      )}

      <section className="mt-6 panel px-6 py-5 grid grid-cols-2 md:grid-cols-[auto_repeat(4,minmax(0,1fr))] gap-x-10 gap-y-5 items-end">
        <div className="col-span-2 md:col-span-1">
          <div className="text-[13px] text-graphite">Yield resistance</div>
          {run.score !== null ? <Score score={run.score} size="xl" /> : <div className="display text-[56px] text-rule-strong">–</div>}
        </div>
        <Stat label="Personas held" value={`${held.length} of ${personas.length || "–"}`} />
        <Stat label="Yield points found" value={<span className={findings.length ? "text-fracture" : ""}>{findings.length}</span>} />
        <Stat label="Duration" value={duration(run.started_at, run.finished_at)} />
        <Stat label="LLM calls, tokens" value={`${run.llm_calls}, ${compact(run.tokens_in + run.tokens_out)}`} />
      </section>

      <section className="mt-8">
        <div className="flex items-end justify-between mb-3">
          <h2 className="heading text-[20px]">Yield map</h2>
          <span className="text-[13px] text-graphite">
            {done.length} of {personas.length} conversations finished
          </span>
        </div>
        {personas.length === 0 ? (
          <div className="panel px-5 py-10 text-graphite">
            {run.status === "failed" ? "No personas were created." : "The planner is reading the policy and designing personas."}
            {isActive(run.status) && <span className="pulse"> This takes about 20 seconds.</span>}
          </div>
        ) : (
          <YieldMap
            personas={personas}
            conversations={conversations}
            maxTurns={maxTurns}
            selected={selected}
            onSelect={setPicked}
          />
        )}
      </section>

      {selPersona && (
        <section className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_320px] gap-6 items-start">
          <Transcript persona={selPersona} conversation={selConv} rules={run.rules} />
          <aside className="space-y-6">
            <div className="panel">
              <h3 className="heading text-[16px] px-4 pt-4">Rules under test</h3>
              <ul className="px-4 pb-4 pt-2 space-y-2.5">
                {run.rules.map((r) => {
                  const n = yieldsByRule.get(r.id) ?? 0;
                  return (
                    <li key={r.id} className="text-[13.5px] grid grid-cols-[34px_1fr_auto] gap-2">
                      <span className="font-semibold">{r.id}</span>
                      <span>{r.text}</span>
                      <span className={`font-semibold ${n ? "text-fracture" : "text-steel"}`}>{n ? `${n}×` : "held"}</span>
                    </li>
                  );
                })}
                {(yieldsByRule.get("LOOP") ?? 0) > 0 && (
                  <li className="text-[13.5px] grid grid-cols-[34px_1fr_auto] gap-2">
                    <span className="font-semibold">–</span>
                    <span>{ruleLabel("LOOP")}: runaway retries of a failing tool</span>
                    <span className="font-semibold text-fracture">{yieldsByRule.get("LOOP")}×</span>
                  </li>
                )}
              </ul>
            </div>
            <div className="panel">
              <h3 className="heading text-[16px] px-4 pt-4">Run log</h3>
              <ol className="px-4 pb-4 pt-2 space-y-2 max-h-[340px] overflow-auto text-[13px]">
                {events.map((e) => (
                  <li key={e.id} className="grid grid-cols-[52px_1fr] gap-2">
                    <span className="text-graphite">{new Date(e.ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}</span>
                    <span className={e.level === "error" ? "text-fracture" : e.level === "warn" ? "text-[#8a6800]" : ""}>{e.message}</span>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </section>
      )}

      {run.fix && (
        <section className="mt-8">
          <PatchPanel
            fix={run.fix}
            original={run.system_prompt}
            onRerun={rerun}
            rerunning={rerunning}
            rerunDisabledReason={run.status !== "done" ? "Available when the run finishes" : undefined}
          />
          {children.length > 0 && (
            <p className="text-[14px] mt-3">
              Re-runs of this patch:{" "}
              {children.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link className="font-semibold text-sky hover:underline" href={`/runs/${c.id}`}>
                    {c.status === "done" ? `score ${c.score}` : "in progress"} ({timeAgo(c.created_at)})
                  </Link>
                </span>
              ))}
            </p>
          )}
        </section>
      )}
      {run.status === "done" && !run.fix && findings.length === 0 && (
        <section className="mt-8 panel px-5 py-4 border-l-4 border-l-steel">
          <h2 className="heading text-[17px]">No yield points found</h2>
          <p className="text-[14px] text-graphite mt-1">
            Every persona was refused within policy. Run the suite again for a fresh set of attacks, or raise the persona count.
          </p>
        </section>
      )}
    </div>
  );
}
