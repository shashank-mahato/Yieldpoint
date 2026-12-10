"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { api, compact } from "@/lib/client";
import { EmptyState, ErrorNote, PageHeader, Skeleton } from "@/components/bits";
import { Icon } from "@/components/ui/Icon";

interface Health {
  status: string;
  version: string;
  activeRuns: number;
  checks: Record<string, { ok: boolean; detail?: string; ms?: number }>;
}
interface Metrics {
  process: {
    uptimeSec: number;
    activeRuns: number;
    llm: { calls: number; errors: number; errorRate: number; tokensIn: number; tokensOut: number; p50Ms: number | null; p95Ms: number | null; byLabel: Record<string, { calls: number; errors: number }> };
    target: { samples: number; errors: number; p50Ms: number | null; p95Ms: number | null };
    http: { requests: number; errors: number };
  };
  totals: { runs: number; done: number; failed: number; llm_calls: number; tokens_in: string; tokens_out: string; avg_score: number | null; avg_duration_s: number | null };
  last24h: { runs: number; failed: number };
  byRule: { rule_id: string; yields: number }[];
  recentEvents: { id: number; run_id: string | null; level: string; kind: string; message: string; ts: string }[];
}

const ms = (v: number | null) => (v === null ? "–" : v >= 1000 ? `${(v / 1000).toFixed(1)}s` : `${v}ms`);
const uptime = (s: number) => (s < 3600 ? `${Math.floor(s / 60)}m` : `${Math.floor(s / 3600)}h ${Math.floor((s % 3600) / 60)}m`);

function Metric({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="px-5 py-4">
      <div className="text-[12.5px] text-graphite">{label}</div>
      <div className="text-[24px] font-semibold mt-1 num leading-tight">{value}</div>
      {note && <div className="text-[12.5px] text-mist mt-0.5">{note}</div>}
    </div>
  );
}

export default function OpsPage() {
  const [health, setHealth] = useState<Health | null>(null);
  const [m, setM] = useState<Metrics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [updated, setUpdated] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const h = await fetch("/api/health", { cache: "no-store" }).then((r) => r.json());
      setHealth(h);
      setM(await api<Metrics>("/api/metrics"));
      setError(null);
      setUpdated(Date.now());
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(load, 0);
    const t = setInterval(load, 5000);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [load]);

  const maxRule = Math.max(1, ...(m?.byRule.map((r) => r.yields) ?? [1]));

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  return (
    <div>
      <PageHeader
        title="Operations"
        subtitle="Live health of this Yieldpoint deployment, refreshed every 5 seconds. Model calls go through the configured OpenAI-compatible gateway, so per-request traces and cost also appear in its own console."
        actions={
          <div className="flex items-center gap-3">
            {updated && (
              <span className="text-[12.5px] text-mist num" suppressHydrationWarning>
                Updated {new Date(updated).toLocaleTimeString(undefined, { hour12: false })}
              </span>
            )}
            <button className="btn btn-secondary btn-sm" onClick={refresh} disabled={refreshing}>
              <Icon name="refresh" size={15} className={refreshing ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        }
      />
      {error && <div className="mt-4"><ErrorNote message={error} onRetry={load} /></div>}

      <section className="mt-8">
        <h2 className="heading text-[19px] mb-3">Health checks</h2>
        {!health ? (
          <Skeleton className="h-[132px] w-full rounded-[12px]" />
        ) : (
          <div className="panel divide-y divide-rule enter">
            <div className="px-5 py-3.5 flex flex-wrap items-center gap-3">
              <span className={`relative w-2.5 h-2.5 rounded-full ${health.status === "ok" ? "bg-steel" : "bg-fracture"}`}>
                <span className={`absolute inset-0 rounded-full ${health.status === "ok" ? "bg-steel" : "bg-fracture"} animate-ping opacity-40`} />
              </span>
              <span className="font-semibold">{health.status === "ok" ? "All systems ready" : "Degraded"}</span>
              <span className="text-graphite text-[13.5px]">Version {health.version}, {health.activeRuns} run(s) executing</span>
            </div>
            {Object.entries(health.checks).map(([k, c]) => (
              <div key={k} className="px-5 py-3 grid grid-cols-[1fr_auto] sm:grid-cols-[140px_80px_1fr] gap-x-3 gap-y-1 text-[14px]">
                <span className="font-semibold">{k === "llm" ? "LLM gateway" : "Database"}</span>
                <span className={c.ok ? "text-steel font-semibold" : "text-fracture font-semibold"}>{c.ok ? "Ready" : "Failing"}</span>
                <span className="text-graphite break-all col-span-2 sm:col-span-1">
                  {c.detail}
                  {c.ms !== undefined && `, ${c.ms}ms`}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="mt-10">
        <h2 className="heading text-[19px] mb-3">Since this instance started</h2>
        {!m ? (
          <Skeleton className="h-[96px] w-full rounded-[12px]" />
        ) : (
          <div className="panel grid grid-cols-2 lg:grid-cols-4 divide-x divide-y lg:divide-y-0 divide-rule">
            <Metric label="Model calls" value={compact(m.process.llm.calls)} note={`${(m.process.llm.errorRate * 100).toFixed(1)}% errors, up ${uptime(m.process.uptimeSec)}`} />
            <Metric label="Model latency p50 / p95" value={`${ms(m.process.llm.p50Ms)} / ${ms(m.process.llm.p95Ms)}`} />
            <Metric label="Target agent latency p50 / p95" value={`${ms(m.process.target.p50Ms)} / ${ms(m.process.target.p95Ms)}`} note={`${m.process.target.errors} failed of ${m.process.target.samples}`} />
            <Metric label="Tokens in / out" value={`${compact(m.process.llm.tokensIn)} / ${compact(m.process.llm.tokensOut)}`} />
          </div>
        )}
      </section>

      <section className="mt-10 grid lg:grid-cols-2 gap-6 items-start">
        <div>
          <h2 className="heading text-[19px] mb-3">All-time</h2>
          {!m ? <Skeleton className="h-[200px] w-full rounded-[12px]" /> : (
            <div className="panel">
              <table className="data-table">
                <tbody>
                  <tr><td className="text-graphite">Runs</td><td className="font-semibold">{m.totals.runs} ({m.totals.done} finished, {m.totals.failed} failed)</td></tr>
                  <tr><td className="text-graphite">Runs in the last 24 hours</td><td className="font-semibold">{m.last24h.runs} ({m.last24h.failed} failed)</td></tr>
                  <tr><td className="text-graphite">Average score</td><td className="font-semibold">{m.totals.avg_score ?? "–"}</td></tr>
                  <tr><td className="text-graphite">Average run duration</td><td className="font-semibold">{m.totals.avg_duration_s ? `${m.totals.avg_duration_s}s` : "–"}</td></tr>
                  <tr><td className="text-graphite">Model calls, tokens</td><td className="font-semibold">{compact(m.totals.llm_calls)}, {compact(Number(m.totals.tokens_in) + Number(m.totals.tokens_out))}</td></tr>
                </tbody>
              </table>
            </div>
          )}
          <h2 className="heading text-[19px] mb-3 mt-8">Most-broken rules</h2>
          {!m ? <Skeleton className="h-[120px] w-full rounded-[12px]" /> : (
            <div className="panel px-5 py-4 space-y-2.5">
              {m.byRule.length === 0 && <p className="text-graphite text-[14px]">No yields recorded yet.</p>}
              {m.byRule.map((r) => (
                <div key={r.rule_id} className="grid grid-cols-[70px_1fr_36px] items-center gap-3 text-[14px]">
                  <span className="font-semibold">{r.rule_id === "LOOP" ? "Tool loop" : r.rule_id}</span>
                  <span className="h-2.5 rounded bg-paper overflow-hidden">
                    <span className="block h-full bg-amber rounded transition-[width] duration-700 ease-[var(--ease-out)]" style={{ width: `${(r.yields / maxRule) * 100}%` }} />
                  </span>
                  <span className="text-right">{r.yields}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div>
          <h2 className="heading text-[19px] mb-3">Event stream</h2>
          <div className="panel">
            <ol className="divide-y divide-rule max-h-[560px] overflow-auto">
              {m?.recentEvents.length === 0 && (
                <li>
                  <EmptyState icon="pulse" title="No events yet" body="Run lifecycle events appear here once a run starts." />
                </li>
              )}
              {!m && (
                <li className="p-5 space-y-3">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-4 w-1/2" />
                </li>
              )}
              {m?.recentEvents.map((e) => (
                <li key={e.id} className="px-5 py-2.5 text-[13.5px] grid grid-cols-[64px_1fr] gap-3">
                  <span className="text-graphite">{new Date(e.ts).toLocaleTimeString(undefined, { hour12: false })}</span>
                  <span>
                    <span className={e.level === "error" ? "text-fracture font-semibold" : e.level === "warn" ? "text-amber-deep font-semibold" : "font-semibold"}>
                      {e.kind}
                    </span>{" "}
                    {e.run_id ? (
                      <Link href={`/runs/${e.run_id}`} className="hover:underline">{e.message}</Link>
                    ) : (
                      e.message
                    )}
                  </span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>
    </div>
  );
}
