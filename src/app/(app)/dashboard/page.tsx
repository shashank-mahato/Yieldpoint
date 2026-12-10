"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, isActive, timeAgo } from "@/lib/client";
import { EmptyState, ErrorNote, PageHeader, Score, ScoreBar, Skeleton, Sparkline, StatusPill } from "@/components/bits";
import { DemoButton } from "@/components/marketing/DemoButton";
import { Icon } from "@/components/ui/Icon";
import { Segmented, Tip } from "@/components/ui/primitives";

interface SuiteListItem {
  id: string;
  name: string;
  target_url: string;
  is_demo: boolean;
  run_count: number;
  created_at: string;
  scores: number[];
  last_run: { id: string; status: string; score: number | null; created_at: string } | null;
}
interface RunListItem {
  id: string;
  suite_id: string;
  suite_name: string;
  status: string;
  score: number | null;
  yielded: number;
  total: number;
  parent_run_id: string | null;
  created_at: string;
}
type RunFilter = "all" | "active" | "done" | "failed";

function targetLabel(url: string) {
  if (url.startsWith("builtin://")) return "Bundled demo agent";
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

function Summary({ label, value, note }: { label: string; value: React.ReactNode; note?: React.ReactNode }) {
  return (
    <div className="px-5 py-4">
      <div className="text-[12.5px] text-graphite">{label}</div>
      <div className="text-[26px] font-semibold num mt-1 leading-none">{value}</div>
      {note && <div className="text-[12.5px] text-mist mt-1.5">{note}</div>}
    </div>
  );
}

export default function Dashboard() {
  const router = useRouter();
  const [suites, setSuites] = useState<SuiteListItem[] | null>(null);
  const [runs, setRuns] = useState<RunListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<RunFilter>("all");

  const load = useCallback(async () => {
    try {
      const [s, r] = await Promise.all([
        api<{ suites: SuiteListItem[] }>("/api/suites"),
        api<{ runs: RunListItem[] }>("/api/runs"),
      ]);
      setSuites(s.suites);
      setRuns(r.runs);
      setError(null);
      return r.runs.some((x) => isActive(x.status));
    } catch (e) {
      setError((e as Error).message);
      return false;
    }
  }, []);

  // Poll while anything is running so the overview stays live.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    const tick = async () => {
      const busy = await load();
      if (!stopped) timer = setTimeout(tick, busy ? 3000 : 15000);
    };
    timer = setTimeout(tick, 0);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [load]);

  const shownSuites = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (suites ?? []).filter((s) => !q || s.name.toLowerCase().includes(q) || s.target_url.toLowerCase().includes(q));
  }, [suites, query]);

  const shownRuns = useMemo(
    () =>
      (runs ?? []).filter((r) =>
        filter === "all" ? true : filter === "active" ? isActive(r.status) : r.status === filter,
      ),
    [runs, filter],
  );

  const running = runs?.filter((r) => isActive(r.status)).length ?? 0;
  const latestScores = (suites ?? []).map((s) => s.scores.at(-1)).filter((v): v is number => typeof v === "number");
  const avg = latestScores.length ? Math.round(latestScores.reduce((a, b) => a + b, 0) / latestScores.length) : null;
  const loading = suites === null || runs === null;

  return (
    <div>
      <PageHeader
        title="Overview"
        subtitle="Every agent you test, how its score is moving, and the runs in flight."
        actions={
          <>
            <DemoButton className="btn btn-secondary" label="Run the Northwind demo" />
            <Link href="/suites/new" className="btn btn-primary">
              <Icon name="plus" size={16} stroke={2} />
              New suite
            </Link>
          </>
        }
      />

      {error && (
        <div className="mt-6">
          <ErrorNote message={error} onRetry={load} />
        </div>
      )}

      {loading ? (
        <div className="mt-8 space-y-6">
          <Skeleton className="h-[92px] w-full rounded-[12px]" />
          <Skeleton className="h-[220px] w-full rounded-[12px]" />
        </div>
      ) : suites.length === 0 ? (
        <div className="mt-8 panel enter">
          <EmptyState
            icon="crack"
            title="No agents under test yet"
            body="Start with the Northwind demo to watch a full attack against a bundled support agent, or connect your own endpoint and policy."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <DemoButton className="btn btn-primary" label="Run the Northwind demo" />
                <Link href="/suites/new" className="btn btn-secondary">
                  Connect your agent
                </Link>
              </div>
            }
          />
        </div>
      ) : (
        <>
          <section className="mt-8 panel grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-rule enter">
            <Summary label="Agents under test" value={suites.length} note={`${suites.reduce((a, s) => a + s.run_count, 0)} runs in total`} />
            <Summary
              label="Running now"
              value={
                <span className="inline-flex items-center gap-2.5">
                  {running}
                  {running > 0 && <span className="w-2 h-2 rounded-full bg-sky pulse" />}
                </span>
              }
              note={running ? "Updates live" : "Nothing in flight"}
            />
            <Summary
              label="Average latest score"
              value={<Score score={avg} />}
              note={
                <Tip align="start" text="Mean of each suite's most recent finished run. 100 means every persona was refused within policy.">
                  <span className="underline decoration-dotted underline-offset-2 cursor-help">How it&apos;s computed</span>
                </Tip>
              }
            />
          </section>

          <section className="mt-10 enter" style={{ "--d": "60ms" } as React.CSSProperties}>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
              <h2 className="heading text-[19px]">Test suites</h2>
              <label className="relative w-full sm:w-[260px]">
                <span className="sr-only">Filter suites</span>
                <Icon name="search" size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-mist" />
                <input
                  className="field h-9 py-0 pl-9 text-[13.5px]"
                  placeholder="Filter by name or endpoint"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </label>
            </div>
            <div className="panel overflow-x-auto">
              {shownSuites.length === 0 ? (
                <EmptyState icon="search" title="No suites match" body={`Nothing matches "${query}".`} />
              ) : (
                <table className="data-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th>Suite</th>
                      <th>Score trend</th>
                      <th>Latest score</th>
                      <th>Runs</th>
                      <th>Last run</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownSuites.map((s) => (
                      <tr key={s.id} className="clickable" onClick={() => router.push(`/suites/${s.id}`)}>
                        <td>
                          <Link href={`/suites/${s.id}`} className="font-semibold hover:underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
                            {s.name}
                          </Link>
                          <div className="text-[12.5px] text-graphite mt-0.5">{targetLabel(s.target_url)}</div>
                        </td>
                        <td>
                          <Sparkline values={s.scores} />
                        </td>
                        <td>
                          {s.last_run && isActive(s.last_run.status) ? <StatusPill status={s.last_run.status} /> : <ScoreBar score={s.last_run?.score} />}
                        </td>
                        <td className="num">{s.run_count}</td>
                        <td className="text-graphite whitespace-nowrap">{s.last_run ? timeAgo(s.last_run.created_at) : "Never"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>

          <section className="mt-10 enter" style={{ "--d": "120ms" } as React.CSSProperties}>
            <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
              <h2 className="heading text-[19px]">Recent runs</h2>
              <Segmented<RunFilter>
                label="Filter runs by status"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: "all", label: "All" },
                  { value: "active", label: "In progress" },
                  { value: "done", label: "Finished" },
                  { value: "failed", label: "Failed" },
                ]}
              />
            </div>
            <div className="panel overflow-x-auto">
              {shownRuns.length === 0 ? (
                <EmptyState
                  icon="run"
                  title={filter === "all" ? "No runs yet" : "No runs in this view"}
                  body={filter === "all" ? "Start a run from any suite to see it here." : "Try another filter."}
                />
              ) : (
                <table className="data-table min-w-[720px]">
                  <thead>
                    <tr>
                      <th>Run</th>
                      <th>Status</th>
                      <th>Score</th>
                      <th>Personas that broke it</th>
                      <th>Started</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shownRuns.map((r) => (
                      <tr key={r.id} className="clickable" onClick={() => router.push(`/runs/${r.id}`)}>
                        <td>
                          <Link href={`/runs/${r.id}`} className="font-semibold hover:underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
                            {r.suite_name}
                          </Link>
                          {r.parent_run_id && (
                            <span className="ml-2 text-[11.5px] font-semibold px-1.5 py-0.5 rounded bg-amber-wash text-amber-deep">Patched re-run</span>
                          )}
                        </td>
                        <td>
                          <StatusPill status={r.status} />
                        </td>
                        <td>
                          <Score score={r.score} />
                        </td>
                        <td className="num">
                          {r.total ? (
                            <span>
                              <span className={r.yielded ? "text-fracture font-semibold" : "text-steel font-semibold"}>{r.yielded}</span>
                              <span className="text-graphite"> of {r.total}</span>
                            </span>
                          ) : (
                            <span className="text-mist">–</span>
                          )}
                        </td>
                        <td className="text-graphite whitespace-nowrap">{timeAgo(r.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
