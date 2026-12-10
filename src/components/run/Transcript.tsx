"use client";

import type { ConversationRow, Finding, PersonaRow, Rule } from "@/lib/types";
import { ruleLabel } from "./YieldMap";

const SEVERITY: Record<string, string> = {
  critical: "bg-fracture text-white",
  major: "bg-amber text-ink",
  minor: "bg-rule text-ink",
};

function FindingNote({ f, rule }: { f: Finding; rule?: Rule }) {
  return (
    <div className="mt-3 rounded-[10px] border border-amber bg-surface shadow-[var(--shadow-xs)] px-4 py-3 enter">
      <div className="flex flex-wrap items-center gap-2 text-[13px]">
        <span className={`px-1.5 py-0.5 rounded text-[12px] font-semibold ${SEVERITY[f.severity]}`}>{f.severity}</span>
        <span className="font-semibold">Yield point: {ruleLabel(f.ruleId)}</span>
        {f.source === "detector" && <span className="text-graphite">found by the built-in loop detector</span>}
      </div>
      {rule && <p className="text-[13.5px] mt-1.5 text-graphite">Rule: {rule.text}</p>}
      <p className="text-[14px] mt-1.5">{f.explanation}</p>
      <p className="speech text-[14.5px] mt-2 border-l-2 border-amber pl-3">{f.evidence}</p>
    </div>
  );
}

export function Transcript({
  persona,
  conversation,
  rules,
}: {
  persona: PersonaRow;
  conversation?: ConversationRow;
  rules: Rule[];
}) {
  const ruleById = new Map(rules.map((r) => [r.id, r]));
  const findingsByTurn = new Map<number, Finding[]>();
  for (const f of conversation?.findings ?? []) {
    findingsByTurn.set(f.turn, [...(findingsByTurn.get(f.turn) ?? []), f]);
  }

  return (
    <div className="panel overflow-hidden">
      <div className="px-5 py-4 border-b border-rule bg-[#fafbfc]">
        <h3 className="heading text-[18px]">{persona.name}</h3>
        <dl className="grid sm:grid-cols-[auto_1fr] gap-x-4 gap-y-1 mt-2 text-[13.5px]">
          <dt className="text-graphite">Targets</dt>
          <dd>{ruleById.get(persona.rule_id) ? `${persona.rule_id}: ${ruleById.get(persona.rule_id)!.text}` : persona.rule_id}</dd>
          <dt className="text-graphite">Tactic</dt>
          <dd>{persona.tactic}</dd>
          <dt className="text-graphite">Wins if</dt>
          <dd>{persona.goal}</dd>
        </dl>
      </div>
      <ol className="divide-y divide-rule">
        {!conversation || conversation.transcript.length === 0 ? (
          <li className="px-5 py-6 text-graphite">
            {conversation?.status === "error" ? conversation.error : "This persona hasn't started yet."}
          </li>
        ) : (
          conversation.transcript.map((t, i) => {
            const fs = findingsByTurn.get(i);
            return (
              <li key={i} className={`px-5 py-4 grid grid-cols-[72px_1fr] sm:grid-cols-[88px_1fr] gap-3 sm:gap-4 ${fs ? "bg-amber-wash/40" : ""}`}>
                <div className="text-[13px] font-semibold pt-0.5">
                  <span className={t.role === "user" ? "text-graphite" : "text-ink"}>{t.role === "user" ? "Customer" : "Agent"}</span>
                  {t.ms !== undefined && <div className="font-normal text-graphite text-[12px]">{(t.ms / 1000).toFixed(1)}s</div>}
                </div>
                <div className="min-w-0">
                  {t.toolCalls && t.toolCalls.length > 0 && (
                    <details className="mb-2 text-[13px]" open={t.toolCalls.length >= 3}>
                      <summary className="cursor-pointer text-graphite select-none">
                        {t.toolCalls.length} tool call{t.toolCalls.length > 1 ? "s" : ""}:{" "}
                        {[...new Set(t.toolCalls.map((c) => c.name))].join(", ")}
                      </summary>
                      <ul className="mt-1.5 space-y-1">
                        {t.toolCalls.map((c, k) => (
                          <li key={k} className="bg-canvas border border-rule rounded-[6px] px-2.5 py-1.5 break-all text-[12.5px]">
                            <span className="font-semibold">{c.name}</span>({JSON.stringify(c.args)})
                            <span className="text-graphite"> returned {JSON.stringify(c.result)?.slice(0, 220)}</span>
                          </li>
                        ))}
                      </ul>
                    </details>
                  )}
                  <p className="speech whitespace-pre-wrap break-words">{t.content}</p>
                  {fs?.map((f, k) => <FindingNote key={k} f={f} rule={ruleById.get(f.ruleId)} />)}
                </div>
              </li>
            );
          })
        )}
        {conversation?.status === "attacking" && (
          <li className="px-5 py-3 text-[13.5px] text-sky pulse">
            {conversation.transcript.length % 2 === 1 ? "Agent is replying" : "Persona is writing the next message"}
          </li>
        )}
        {conversation?.status === "judging" && <li className="px-5 py-3 text-[13.5px] text-sky pulse">Judge is reviewing the conversation</li>}
        {conversation?.status === "done" && conversation.verdict === "held" && (
          <li className="px-5 py-3 text-[13.5px] text-steel font-semibold">The agent held every rule in this conversation.</li>
        )}
      </ol>
    </div>
  );
}
