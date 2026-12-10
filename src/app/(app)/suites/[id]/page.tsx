"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, duration, isActive, timeAgo } from "@/lib/client";
import { EmptyState, ErrorNote, PageHeader, Score, Skeleton, Sparkline, StatusPill } from "@/components/bits";
import { Icon } from "@/components/ui/Icon";
import { ConfirmDialog, Segmented, Tip } from "@/components/ui/primitives";
import { useToast } from "@/components/ui/Toast";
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
  const toast = useToast();
  const [data, setData] = useState<{ suite: SuiteRow; runs: SuiteRun[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [doc, setDoc] = useState<"policy" | "prompt">("policy");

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
    try {
      const { runId } = await api<{ runId: string }>("/api/runs", { method: "POST", body: JSON.stringify({ suiteId: id }) });
      toast({ title: "Run started", body: "Personas are being designed from the policy." });
      router.push(`/runs/${runId}`);
    } catch (e) {
      toast({ title: "Couldn't start the run", body: (e as Error).message, tone: "error" });
      setStarting(false);
    }
  }

  async function remove() {
    setDeleting(true);
    try {
      await api(`/api/suites/${id}`, { method: "DELETE" });
      toast({ title: "Suite deleted", body: data?.suite.name });
      router.push("/dashboard");
    } catch (e) {
      toast({ title: "Couldn't delete the suite", body: (e as Error).message, tone: "error" });
      setDeleting(false);
      setConfirm(false);
    }
  }

  if (error && !data) return <ErrorNote message={error} onRetry={load} />;
  if (!data) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-[120px] w-full rounded-[12px]" />
        <Skeleton className="h-[260px] w-full rounded-[12px]" />
      </div>
    );
  }
  const { suite, runs } = data;
  const builtin = suite.target_url.startsWith("builtin://");
  const scores = runs
    .filter((r) => r.status === "done" && r.score !== null)
    .map((r) => r.score as number)
    .reverse();
  const busy = runs.some((r) => isActive(r.status));

  return (
    <div>
      <PageHeader
        crumbs={[{ href: "/dashboard", label: "Overview" }]}
        title={suite.name}
        subtitle={
          <span className="inline-flex items-center gap-2 break-all">
            <Icon name="plug" size={15} className="text-mist" />
            {builtin ? "Bundled Northwind support agent" : suite.target_url}
          </span>
        }
        actions={
          <>
            <Tip align="end" text={busy ? "Wait for the active run to finish" : "Delete this suite and its run history"}>
              <button className="btn btn-ghost" onClick={() => setConfirm(true)} disabled={busy} aria-label="Delete suite">
                <Icon name="trash" size={17} />
              </button>
            </Tip>
            <button className="btn btn-primary" onClick={start} disabled={starting}>
              {starting ? <span className="spinner" /> : <Icon name="run" size={15} stroke={2} />}
              {starting ? "Starting run" : "Start a run"}
            </button>
          </>
        }
      />

      <section className="mt-8 panel grid sm:grid-cols-[auto_1fr_auto] items-center gap-x-10 gap-y-4 px-6 py-5 enter">
        <div>
          <div className="text-[12.5px] text-graphite">Latest score</div>
          <div className="mt-1">
            <Score score={scores.at(-1)} size="xl" />
          </div>
        </div>
        <div className="min-w-0">
          <div className="text-[12.5px] text-graphite mb-1.5">Score across finished runs</div>
          <Sparkline values={scores} width={320} height={56} />
        </div>
        <dl className="grid grid-cols-2 sm:grid-cols-1 gap-x-8 gap-y-2 text-[13.5px]">
          <div className="flex gap-2">
            <dt className="text-graphite">Personas per run</dt>
            <dd className="font-semibold num">{suite.persona_count}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-graphite">Messages each</dt>
            <dd className="font-semibold num">up to {suite.max_turns}</dd>
          </div>
        </dl>
      </section>

      <section className="mt-8 panel enter" style={{ "--d": "60ms" } as React.CSSProperties}>
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-rule">
          <Segmented
            label="Suite document"
            value={doc}
            onChange={setDoc}
            options={[
              { value: "policy", label: "Policy" },
              { value: "prompt", label: "System prompt under test" },
            ]}
          />
          <span className="text-[12.5px] text-mist">
            {doc === "policy" ? "Rules the agent must follow" : "Sent to the endpoint as system"}
          </span>
        </div>
        <div key={doc} className="speech whitespace-pre-wrap px-6 py-5 max-h-[380px] overflow-auto enter">
          {doc === "policy"
            ? suite.policy
            : suite.system_prompt || <span className="text-graphite">None provided. The endpoint uses its own prompt.</span>}
        </div>
      </section>

      <section className="mt-10 enter" style={{ "--d": "120ms" } as React.CSSProperties}>
        <h2 className="heading text-[19px] mb-3">Run history</h2>
        <div className="panel overflow-x-auto">
          {runs.length === 0 ? (
            <EmptyState
              icon="run"
              title="Not run yet"
              body="Start a run to see where this agent yields. A run takes a few minutes."
              action={
                <button className="btn btn-primary" onClick={start} disabled={starting}>
                  {starting && <span className="spinner" />}
                  Start the first run
                </button>
              }
            />
          ) : (
            <table className="data-table min-w-[720px]">
              <thead>
                <tr>
                  <th>Started</th>
                  <th>Status</th>
                  <th>Score</th>
                  <th>Personas that broke it</th>
                  <th>Duration</th>
                  <th>Model calls</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((r) => (
                  <tr key={r.id} className="clickable" onClick={() => router.push(`/runs/${r.id}`)}>
                    <td className="whitespace-nowrap">
                      <Link href={`/runs/${r.id}`} className="font-semibold hover:underline underline-offset-2" onClick={(e) => e.stopPropagation()}>
                        {timeAgo(r.created_at)}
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
                    <td className="num">{r.total ? `${r.yielded} of ${r.total}` : <span className="text-mist">–</span>}</td>
                    <td className="text-graphite num">{duration(r.started_at, r.finished_at)}</td>
                    <td className="text-graphite num">{r.llm_calls}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={confirm}
        title="Delete this suite?"
        body={
          <>
            <strong className="text-ink">{suite.name}</strong> and all {runs.length} of its runs, transcripts and patches will be removed. This
            can&apos;t be undone.
          </>
        }
        confirmLabel="Delete suite"
        busy={deleting}
        onConfirm={remove}
        onClose={() => setConfirm(false)}
      />
    </div>
  );
}
