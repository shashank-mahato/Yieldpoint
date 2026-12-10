"use client";

import { useMemo, useState } from "react";
import { diffLines } from "@/lib/diff";
import type { Fix } from "@/lib/types";
import { ruleLabel } from "./YieldMap";
import { Icon } from "../ui/Icon";
import { Segmented, Tip } from "../ui/primitives";
import { useToast } from "../ui/Toast";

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
  const toast = useToast();
  const lines = useMemo(() => diffLines(original, fix.patchedPrompt), [original, fix.patchedPrompt]);
  const added = lines.filter((l) => l.kind === "add").length;
  const removed = lines.filter((l) => l.kind === "del").length;

  async function copy() {
    try {
      await navigator.clipboard.writeText(fix.patchedPrompt);
    } catch {
      toast({ title: "Couldn't copy", body: "Your browser blocked clipboard access.", tone: "error" });
      return;
    }
    setCopied(true);
    toast({ title: "Patched prompt copied" });
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className="panel overflow-hidden">
      <div className="px-6 py-5 border-b border-rule flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-[70ch]">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-[7px] bg-steel-wash text-steel grid place-items-center">
              <Icon name="wrench" size={15} />
            </span>
            <h2 className="heading text-[18px]">Proposed prompt patch</h2>
          </div>
          <p className="text-graphite mt-2">{fix.summary}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button className="btn btn-secondary" onClick={copy}>
            <Icon name={copied ? "check" : "copy"} size={16} className={copied ? "text-steel" : ""} />
            {copied ? "Copied" : "Copy patched prompt"}
          </button>
          {rerunDisabledReason ? (
            <Tip align="end" text={rerunDisabledReason}>
              <button className="btn btn-primary" disabled>
                <Icon name="refresh" size={16} />
                Re-run same attacks with patch
              </button>
            </Tip>
          ) : (
            <button className="btn btn-primary" onClick={onRerun} disabled={rerunning}>
              {rerunning ? <span className="spinner" /> : <Icon name="refresh" size={16} />}
              {rerunning ? "Starting re-run" : "Re-run same attacks with patch"}
            </button>
          )}
        </div>
      </div>
      <div className="grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <ol className="px-6 py-5 space-y-4 lg:border-r border-rule">
          {fix.changes.map((c, i) => (
            <li key={i} className="grid grid-cols-[66px_1fr] gap-3">
              <span className="text-[11.5px] font-semibold px-1.5 py-0.5 rounded bg-canvas border border-rule h-fit justify-self-start whitespace-nowrap">{ruleLabel(c.ruleId)}</span>
              <div>
                <div className="text-[14px] font-medium">{c.change}</div>
                <div className="text-[13px] text-graphite mt-0.5">{c.rationale}</div>
              </div>
            </li>
          ))}
        </ol>
        <div className="min-w-0">
          <div className="px-4 pt-4">
            <Segmented
              label="Patch view"
              value={view}
              onChange={setView}
              options={[
                {
                  value: "diff",
                  label: (
                    <>
                      Changes <span className="text-steel ml-1">+{added}</span> <span className="text-fracture">−{removed}</span>
                    </>
                  ),
                },
                { value: "full", label: "Full prompt" },
              ]}
            />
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
