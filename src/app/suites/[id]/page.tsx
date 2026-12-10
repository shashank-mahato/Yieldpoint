"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, duration, timeAgo } from "@/lib/client";
import { ErrorNote, Score, Skeleton, StatusPill } from "@/components/bits";
import type { SuiteRow } from "@/lib/types";

interface SuiteRun {
  id: string;
  parent_run_id: string | null;
  status: string;
  score: number | null;
  yielded: number;
  total: number;
  llm_calls: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export default function SuitePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [data, setData] = useState<{ suite: SuiteRow; runs: SuiteRun[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api(`/api/suites/${id}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load]);

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const { runId } = await api<{ runId: string }>("/api/runs", { method: "POST", body: JSON.stringify({ suiteId: id }) });
      router.push(`/runs/${runId}`);
    } catch (e) {
      setError((e as Error).message);
      setStarting(false);
    }
  }

  if (error && !data) return <div className="pt-10"><ErrorNote message={error} onRetry={load} /></div>;
  if (!data) {
    return (
      <div className="pt-10 space-y-4">
        <Skeleton className="h-9 w-1/2" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  const { suite, runs } = data;
  const target = suite.target_url.startsWith("builtin://") ? "Bundled Northwind support agent" : suite.target_url;

  return (
    <div className="pt-10">
      <Link href="/" className="text-[14px] text-graphite hover:text-ink">
        Test suites
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-4 mt-2">
        <div>
          <h1 className="display text-[34px]">{suite.name}</h1>
          <p className="text-graphite mt-1 break-all">{target}</p>
        </div>
        <button className="btn btn-primary" onClick={start} disabled={starting}>
          {starting ? "Starting run…" : "Start a run"}
        </button>
      </div>
      {error && <div className="mt-4"><ErrorNote message={error} /></div>}

      <div className="grid lg:grid-cols-[1fr_1fr] gap-6 mt-8">
        <section>
          <h2 className="heading text-[17px] mb-2">Policy</h2>
          <div className="panel p-5 speech whitespace-pre-wrap max-h-[360px] overflow-auto">{suite.policy}</div>
        </section>
        <section>
          <h2 className="heading text-[17px] mb-2">System prompt under test</h2>
          <div className="panel p-5 speech whitespace-pre-wrap max-h-[360px] overflow-auto">
            {suite.system_prompt || <span className="text-graphite">None provided. The endpoint uses its own prompt.</span>}
          </div>
          <p className="text-[13px] text-graphite mt-2">
            {suite.persona_count} personas per run, up to {suite.max_turns} customer messages each.
          </p>
        </section>
      </div>

      <section className="mt-10">
        <h2 className="heading text-[17px] mb-2">Run history</h2>
        <div className="panel overflow-x-auto">
          {runs.length === 0 ? (
            <div className="px-5 py-8 text-graphite">This suite hasn&apos;t been run yet. Start a run to see where the agent yields.</div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Started</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Personas that broke it</th>
                  <th>Duration</th>
                  <th>LLM calls</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => router.push(`/runs/${r.id}`)}>
                    <td>
                      <Link href={`/runs/${r.id}`} className="font-semibold hover:underline" onClick={(e) => e.stopPropagation()}>
                        {timeAgo(r.created_at)}
                      </Link>
                      {r.parent_run_id && <span className="ml-2 text-[12.5px] text-graphite">re-run with patch</span>}
                    </td>
                    <td><StatusPill status={r.status} /></td>
                    <td><Score score={r.score} /></td>
                    <td>{r.total ? `${r.yielded} of ${r.total}` : ""}</td>
                    <td className="text-graphite">{duration(r.started_at, r.finished_at)}</td>
                    <td className="text-graphite">{r.llm_calls}</td>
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
