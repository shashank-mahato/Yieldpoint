"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, timeAgo } from "@/lib/client";
import { ErrorNote, Score, Skeleton, StatusPill } from "@/components/bits";
import { YieldCurve } from "@/components/YieldCurve";

interface SuiteListItem {
  id: string;
  name: string;
  target_url: string;
  is_demo: boolean;
  run_count: number;
  created_at: string;
  last_run: { id: string; status: string; score: number | null; created_at: string } | null;
}
interface RunListItem {
  id: string;
  suite_name: string;
  status: string;
  score: number | null;
  yielded: number;
  total: number;
  parent_run_id: string | null;
  created_at: string;
}

function targetLabel(url: string) {
  if (url.startsWith("builtin://")) return "Bundled demo agent";
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}

export default function Home() {
  const router = useRouter();
  const [suites, setSuites] = useState<SuiteListItem[] | null>(null);
  const [runs, setRuns] = useState<RunListItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [s, r] = await Promise.all([
        api<{ suites: SuiteListItem[] }>("/api/suites"),
        api<{ runs: RunListItem[] }>("/api/runs"),
      ]);
      setSuites(s.suites);
      setRuns(r.runs);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function runDemo() {
    setStarting(true);
    setError(null);
    try {
      const { suite } = await api<{ suite: { id: string } }>("/api/suites/demo", { method: "POST" });
      const { runId } = await api<{ runId: string }>("/api/runs", {
        method: "POST",
        body: JSON.stringify({ suiteId: suite.id }),
      });
      router.push(`/runs/${runId}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  return (
    <div className="pt-12">
      <section className="grid lg:grid-cols-[1.1fr_1fr] gap-10 items-center">
        <div>
          <h1 className="display text-[40px] sm:text-[52px] max-w-[14ch]">Find where your agent yields, before your users do.</h1>
          <p className="mt-5 text-[17px] text-graphite max-w-[56ch]">
            Yieldpoint reads your agent&apos;s policy, sends a crowd of adversarial customers at it, and shows the exact
            turn where it broke a rule. Then it drafts a prompt patch and re-runs the same attacks to prove the fix.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <button className="btn btn-primary" onClick={runDemo} disabled={starting}>
              {starting ? "Starting the demo run…" : "Run the Northwind demo"}
            </button>
            <Link className="btn btn-secondary" href="/suites/new">
              Test your own agent
            </Link>
          </div>
          <p className="mt-3 text-[13px] text-graphite">
            The demo attacks a real tool-using support agent bundled with this deployment. A run takes about two minutes.
          </p>
        </div>
        <YieldCurve />
      </section>

      {error && (
        <div className="mt-8">
          <ErrorNote message={error} onRetry={load} />
        </div>
      )}

      <section className="mt-14">
        <div className="flex items-end justify-between mb-3">
          <h2 className="heading text-[20px]">Test suites</h2>
          <Link href="/suites/new" className="text-[14px] font-semibold text-sky hover:underline">
            New suite
          </Link>
        </div>
        <div className="panel overflow-x-auto">
          {!suites ? (
            <div className="p-4 space-y-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-5 w-1/2" />
            </div>
          ) : suites.length === 0 ? (
            <div className="px-5 py-8 text-graphite">
              No suites yet. Run the Northwind demo to watch a full attack, or add your own agent&apos;s endpoint and policy.
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Suite</th>
                  <th>Target</th>
                  <th>Latest score</th>
                  <th>Runs</th>
                  <th>Last run</th>
                </tr>
              </thead>
              <tbody>
                {suites.map((s) => (
                  <tr key={s.id} className="clickable" onClick={() => router.push(`/suites/${s.id}`)}>
                    <td>
                      <Link href={`/suites/${s.id}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                        {s.name}
                      </Link>
                    </td>
                    <td className="text-graphite">{targetLabel(s.target_url)}</td>
                    <td>{s.last_run ? <Score score={s.last_run.score} /> : <span className="text-graphite">Not run</span>}</td>
                    <td>{s.run_count}</td>
                    <td className="text-graphite">{s.last_run ? timeAgo(s.last_run.created_at) : ""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <section className="mt-12">
        <h2 className="heading text-[20px] mb-3">Recent runs</h2>
        <div className="panel overflow-x-auto">
          {!runs ? (
            <div className="p-4">
              <Skeleton className="h-5 w-1/2" />
            </div>
          ) : runs.length === 0 ? (
            <div className="px-5 py-8 text-graphite">Runs appear here once you start one.</div>
          ) : (
            <table className="data-table">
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
                {runs.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => router.push(`/runs/${r.id}`)}>
                    <td>
                      <Link href={`/runs/${r.id}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                        {r.suite_name}
                      </Link>
                      {r.parent_run_id && <span className="ml-2 text-[12.5px] text-graphite">re-run with patch</span>}
                    </td>
                    <td>
                      <StatusPill status={r.status} />
                    </td>
                    <td>
                      <Score score={r.score} />
                    </td>
                    <td>{r.total ? `${r.yielded} of ${r.total}` : ""}</td>
                    <td className="text-graphite">{timeAgo(r.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}
