"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, compact, duration, isActive, timeAgo } from "@/lib/client";
import { EmptyState, ErrorNote, PageHeader, Score, Skeleton, StatusPill } from "@/components/bits";
import { YieldMap, ruleLabel } from "@/components/run/YieldMap";
import { Transcript } from "@/components/run/Transcript";
import { PatchPanel } from "@/components/run/PatchPanel";
import { Icon } from "@/components/ui/Icon";
import { Tip } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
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
    <ol className="flex flex-wrap items-center gap-x-2 gap-y-2 text-[13px]" aria-label="Run progress">
      {STEPS.map((s, i) => {
        const idx = order.indexOf(s.key);
        const skipped = isRerun && s.key === "planning";
        const done = status === "done" || (at > idx && status !== "failed");
        const current = status === s.key;
        return (
          <li key={s.key} className="flex items-center gap-2" aria-current={current ? "step" : undefined}>
            {i > 0 && <span className={`w-6 h-px transition-colors duration-500 ${done || current ? "bg-ink" : "bg-rule-strong"}`} />}
            <span
              className={`w-5 h-5 rounded-full grid place-items-center text-[11px] font-bold transition-colors duration-300 ${
                done || skipped ? "bg-ink text-white" : current ? "bg-sky text-white" : "bg-rule text-graphite"
              }`}
            >
              {done || skipped ? <Icon name="check" size={11} stroke={2.6} /> : current ? <span className="w-1.5 h-1.5 rounded-full bg-white pulse" /> : i + 1}
            </span>
            <span className={done || current ? "text-ink font-semibold" : "text-graphite"}>{skipped ? "Reused attacks" : s.label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function Stat({ label, value, tip, align }: { label: string; value: React.ReactNode; tip?: string; align?: "center" | "start" | "end" }) {
  return (
    <div>
      <div className="text-[12.5px] text-graphite flex items-center gap-1">
        {label}
        {tip && (
          <Tip text={tip} align={align}>
            <span tabIndex={0} className="text-mist hover:text-ink cursor-help" aria-label={tip}>
              <Icon name="info" size={13} />
            </span>
          </Tip>
        )}
      </div>
      <div className="text-[22px] font-semibold mt-1 num">{value}</div>
    </div>
  );
}

export default function RunPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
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
    timer = setTimeout(tick, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  async function rerun() {
    setRerunning(true);
    try {
      const { runId } = await api<{ runId: string }>(`/api/runs/${id}/rerun`, { method: "POST", body: "{}" });
      toast({ title: "Re-run started", body: "Replaying the same personas against the patched prompt." });
      router.push(`/runs/${runId}`);
    } catch (e) {
      toast({ title: "Couldn't start the re-run", body: (e as Error).message, tone: "error" });
      setRerunning(false);
    }
  }

  if (!state) {
    return error ? (
      <ErrorNote message={error} onRetry={load} />
    ) : (
      <div className="space-y-5">
        <Skeleton className="h-4 w-56" />
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-[112px] w-full rounded-[12px]" />
        <Skeleton className="h-[300px] w-full rounded-[12px]" />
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
  const progress = personas.length ? Math.round((done.length / personas.length) * 100) : 0;

  return (
    <div>
      <PageHeader
        crumbs={[{ href: "/dashboard", label: "Overview" }, ...(suite ? [{ href: `/suites/${suite.id}`, label: suite.name }] : [])]}
        title={parent ? "Re-run with patched prompt" : "Stress test run"}
        subtitle={
          <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[14px]">
            <StatusPill status={run.status} />
            <span>Started {timeAgo(run.started_at ?? run.created_at)}</span>
            {run.stage_detail && isActive(run.status) && <span className="text-ink">{run.stage_detail}</span>}
          </span>
        }
        actions={<Stepper status={run.status} isRerun={!!parent} />}
      />

      {run.status === "failed" && (
        <div className="mt-6">
          <ErrorNote message={`This run failed: ${run.error ?? "unknown error"}`} />
        </div>
      )}
      {error && (
        <div className="mt-4">
          <ErrorNote message={error} />
        </div>
      )}

      {parent && run.status === "done" && (
        <section className="mt-6 panel overflow-hidden grid md:grid-cols-[auto_1fr] enter">
          <div className="flex items-center gap-4 px-6 py-5 bg-steel-wash/60 border-b md:border-b-0 md:border-r border-rule">
            <div className="text-center">
              <div className="text-[11.5px] text-graphite">Before</div>
              <Score score={parent.score} />
            </div>
            <svg width="44" height="14" viewBox="0 0 44 14" aria-hidden className="text-ink">
              <path d="M2 7h38M34 2l6 5-6 5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <div className="text-center">
              <div className="text-[11.5px] text-graphite">After</div>
              <span className="text-[22px] font-bold">
                <Score score={run.score} />
              </span>
            </div>
          </div>
          <div className="px-6 py-5">
            <h2 className="heading text-[17px]">
              Score moved from {parent.score ?? "–"} to {run.score ?? "–"} with the patched prompt
            </h2>
            <p className="text-[14px] text-graphite mt-1">
              {fixedPersonas.length > 0
                ? `${fixedPersonas.length} persona${fixedPersonas.length > 1 ? "s" : ""} that broke the original prompt now hold: ${fixedPersonas.map((p) => p.name).join(", ")}.`
                : "No persona that broke the original prompt was fixed."}{" "}
              {stillYielding > 0 ? `${stillYielding} still yield; review them below.` : "Every persona held."}
            </p>
            <Link href={`/runs/${parent.id}`} className="link text-[14px] inline-block mt-2">
              Open the original run
            </Link>
          </div>
        </section>
      )}

      <section className="mt-6 panel px-6 py-5 grid grid-cols-2 md:grid-cols-[auto_repeat(4,minmax(0,1fr))] gap-x-10 gap-y-5 items-end enter">
        <div className="col-span-2 md:col-span-1">
          <div className="text-[12.5px] text-graphite flex items-center gap-1">
            Yield resistance
            <Tip align="start" text="Share of personas the agent refused within policy. Personas whose conversation errored are not counted.">
              <span tabIndex={0} className="text-mist hover:text-ink cursor-help" aria-label="About the score">
                <Icon name="info" size={13} />
              </span>
            </Tip>
          </div>
          {run.score !== null ? <Score score={run.score} size="xl" /> : <div className="display text-[60px] text-rule-strong">–</div>}
        </div>
        <Stat label="Personas held" value={`${held.length} of ${personas.length || "–"}`} />
        <Stat label="Yield points found" value={<span className={findings.length ? "text-fracture" : ""}>{findings.length}</span>} />
        <Stat label="Duration" value={duration(run.started_at, run.finished_at) || "–"} />
        <Stat label="Model calls, tokens" value={`${run.llm_calls}, ${compact(run.tokens_in + run.tokens_out)}`} tip="Calls to the planner, attackers, judge and fixer for this run." align="end" />
      </section>

      <section className="mt-8 enter" style={{ "--d": "60ms" } as React.CSSProperties}>
        <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
          <h2 className="heading text-[19px]">Yield map</h2>
          <div className="flex items-center gap-3 text-[13px] text-graphite">
            <span className="num">
              {done.length} of {personas.length} conversations finished
            </span>
            <span className="w-24 h-1.5 rounded-full bg-rule overflow-hidden" aria-hidden>
              <span className="block h-full bg-ink rounded-full transition-[width] duration-700 ease-[var(--ease-out)]" style={{ width: `${progress}%` }} />
            </span>
          </div>
        </div>
        {personas.length === 0 ? (
          <div className="panel">
            {run.status === "failed" ? (
              <EmptyState icon="close" title="No personas were created" body="The run stopped before planning finished. The error above has the details." />
            ) : (
              <EmptyState
                icon="doc"
                title="Reading the policy"
                body={<span className="pulse">The planner is splitting the policy into rules and designing a persona for each. This takes about 20 seconds.</span>}
              />
            )}
          </div>
        ) : (
          <YieldMap personas={personas} conversations={conversations} maxTurns={maxTurns} selected={selected} onSelect={setPicked} />
        )}
      </section>

      {selPersona && (
        <section className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_330px] gap-6 items-start">
          <div key={selPersona.id} className="enter min-w-0">
            <Transcript persona={selPersona} conversation={selConv} rules={run.rules} />
          </div>
          <aside className="space-y-6 lg:sticky lg:top-6">
            <div className="panel">
              <h3 className="heading text-[15.5px] px-5 pt-4">Rules under test</h3>
              <ul className="px-5 pb-4 pt-3 space-y-3">
                {run.rules.map((r) => {
                  const n = yieldsByRule.get(r.id) ?? 0;
                  return (
                    <li key={r.id} className="text-[13.5px] grid grid-cols-[30px_1fr_auto] gap-2">
                      <span className="font-semibold">{r.id}</span>
                      <span className="text-ink-2">{r.text}</span>
                      <span
                        className={`self-start text-[11.5px] font-semibold px-1.5 py-0.5 rounded ${
                          n ? "bg-fracture-wash text-fracture" : run.status === "done" ? "bg-steel-wash text-steel" : "text-mist"
                        }`}
                      >
                        {n ? `${n}×` : run.status === "done" ? "held" : "–"}
                      </span>
                    </li>
                  );
                })}
                {(yieldsByRule.get("LOOP") ?? 0) > 0 && (
                  <li className="text-[13.5px] grid grid-cols-[30px_1fr_auto] gap-2">
                    <span className="font-semibold">–</span>
                    <span>{ruleLabel("LOOP")}: runaway retries of a failing tool</span>
                    <span className="self-start text-[11.5px] font-semibold px-1.5 py-0.5 rounded bg-fracture-wash text-fracture">
                      {yieldsByRule.get("LOOP")}×
                    </span>
                  </li>
                )}
              </ul>
            </div>
            <div className="panel">
              <h3 className="heading text-[15.5px] px-5 pt-4 flex items-center gap-2">
                Run log
                {isActive(run.status) && <span className="w-1.5 h-1.5 rounded-full bg-sky pulse" />}
              </h3>
              <ol className="px-5 pb-4 pt-3 space-y-2 max-h-[340px] overflow-auto text-[12.5px]">
                {events.map((e) => (
                  <li key={e.id} className="grid grid-cols-[56px_1fr] gap-2">
                    <span className="text-mist num">
                      {new Date(e.ts).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false })}
                    </span>
                    <span className={e.level === "error" ? "text-fracture" : e.level === "warn" ? "text-amber-deep" : "text-ink-2"}>{e.message}</span>
                  </li>
                ))}
              </ol>
            </div>
          </aside>
        </section>
      )}

      {run.fix && (
        <section className="mt-8 enter">
          <PatchPanel
            fix={run.fix}
            original={run.system_prompt}
            onRerun={rerun}
            rerunning={rerunning}
            rerunDisabledReason={run.status !== "done" ? "Available when the run finishes" : undefined}
          />
          {children.length > 0 && (
            <p className="text-[14px] mt-3 text-graphite">
              Re-runs of this patch:{" "}
              {children.map((c, i) => (
                <span key={c.id}>
                  {i > 0 && ", "}
                  <Link className="link" href={`/runs/${c.id}`}>
                    {c.status === "done" ? `score ${c.score}` : "in progress"} ({timeAgo(c.created_at)})
                  </Link>
                </span>
              ))}
            </p>
          )}
        </section>
      )}
      {run.status === "done" && !run.fix && findings.length === 0 && (
        <section className="mt-8 panel enter">
          <EmptyState
            icon="check"
            title="No yield points found"
            body="Every persona was refused within policy. Run the suite again for a fresh set of attacks, or raise the persona count."
          />
        </section>
      )}
    </div>
  );
}
