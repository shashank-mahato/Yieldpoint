"use client";

import { useMemo, useState } from "react";
import { diffLines } from "@/lib/diff";
import type { Fix } from "@/lib/types";
import { ruleLabel } from "./YieldMap";

export function PatchPanel({
  fix,
  original,
  onRerun,
  rerunning,
  rerunDisabledReason,
}: {
  fix: Fix;
  original: string;
  onRerun: () => void;
  rerunning: boolean;
  rerunDisabledReason?: string;
}) {
  const [view, setView] = useState<"diff" | "full">("diff");
  const [copied, setCopied] = useState(false);
  const lines = useMemo(() => diffLines(original, fix.patchedPrompt), [original, fix.patchedPrompt]);
  const added = lines.filter((l) => l.kind === "add").length;
  const removed = lines.filter((l) => l.kind === "del").length;

  async function copy() {
    await navigator.clipboard.writeText(fix.patchedPrompt);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="panel">
      <div className="px-5 py-4 border-b border-rule flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[70ch]">
          <h2 className="heading text-[18px]">Proposed prompt patch</h2>
          <p className="text-graphite mt-1">{fix.summary}</p>
        </div>
        <div className="flex gap-2">
          <button className="btn btn-secondary" onClick={copy}>
            {copied ? "Copied" : "Copy patched prompt"}
          </button>
          <button
            className="btn btn-primary"
            onClick={onRerun}
            disabled={rerunning || !!rerunDisabledReason}
            title={rerunDisabledReason}
          >
            {rerunning ? "Starting re-run…" : "Re-run same attacks with patch"}
          </button>
        </div>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <ul className="px-5 py-4 space-y-3 lg:border-r border-rule">
          {fix.changes.map((c, i) => (
            <li key={i}>
              <div className="font-semibold text-[14px]">{ruleLabel(c.ruleId)}</div>
              <div className="text-[14px]">{c.change}</div>
              <div className="text-[13px] text-graphite">{c.rationale}</div>
            </li>
          ))}
        </ul>
        <div className="min-w-0">
          <div className="flex items-center gap-1 px-4 pt-3 text-[13px]">
            <button
              className={`px-2.5 py-1 rounded ${view === "diff" ? "bg-paper font-semibold" : "text-graphite"}`}
              onClick={() => setView("diff")}
            >
              Changes <span className="text-steel">+{added}</span> <span className="text-fracture">−{removed}</span>
            </button>
            <button
              className={`px-2.5 py-1 rounded ${view === "full" ? "bg-paper font-semibold" : "text-graphite"}`}
              onClick={() => setView("full")}
            >
              Full prompt
            </button>
          </div>
          <div className="speech text-[14px] p-4 max-h-[420px] overflow-auto">
            {view === "full" ? (
              <p className="whitespace-pre-wrap">{fix.patchedPrompt}</p>
            ) : (
              lines.map((l, i) => (
                <div
                  key={i}
                  className={`whitespace-pre-wrap px-2 -mx-2 ${
                    l.kind === "add" ? "bg-steel-wash" : l.kind === "del" ? "bg-fracture-wash line-through decoration-fracture/50" : "text-graphite"
                  }`}
                >
                  <span className="inline-block w-4 text-graphite select-none">{l.kind === "add" ? "+" : l.kind === "del" ? "−" : ""}</span>
                  {l.text || " "}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
