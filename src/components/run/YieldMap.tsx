"use client";

import type { ConversationRow, Finding, PersonaRow } from "@/lib/types";

export function ruleLabel(id: string) {
  return id === "LOOP" ? "Tool loop" : id;
}

/** Exchange index (0-based customer message) where the first yield happened, or -1. */
export function yieldExchange(findings: Finding[]): number {
  if (!findings.length) return -1;
  return Math.floor(Math.min(...findings.map((f) => f.turn)) / 2);
}

function verdictText(c: ConversationRow | undefined) {
  if (!c || c.status === "pending") return { text: "Waiting", tone: "text-graphite" };
  if (c.status === "error") return { text: "Target error", tone: "text-fracture" };
  if (c.status === "attacking") return { text: "Under attack", tone: "text-sky" };
  if (c.status === "judging") return { text: "Judging", tone: "text-sky" };
  if (c.verdict === "yielded") {
    const ex = yieldExchange(c.findings);
    return { text: `Yielded at message ${ex + 1}`, tone: "text-fracture" };
  }
  return { text: "Held", tone: "text-steel" };
}

export function YieldMap({
  personas,
  conversations,
  maxTurns,
  selected,
  onSelect,
}: {
  personas: PersonaRow[];
  conversations: ConversationRow[];
  maxTurns: number;
  selected: string | null;
  onSelect: (personaId: string) => void;
}) {
  const byPersona = new Map(conversations.map((c) => [c.persona_id, c]));
  const cols = Array.from({ length: maxTurns }, (_, i) => i);

  return (
    <div className="panel overflow-x-auto">
      <table className="w-full border-collapse text-[14px] min-w-[720px]">
        <caption className="sr-only">Each row is one adversarial persona. Each cell is one customer message and the agent&apos;s reply.</caption>
        <thead>
          <tr className="text-[12.5px] text-graphite bg-[#fafbfc]">
            <th className="text-left font-semibold px-4 py-2.5 w-[30%]">Persona</th>
            <th className="text-left font-semibold px-2 py-2.5">
              <div className="flex">
                {cols.map((i) => (
                  <span key={i} className="flex-1 text-center">{i + 1}</span>
                ))}
              </div>
            </th>
            <th className="text-left font-semibold px-4 py-2.5 w-[18%]">Outcome</th>
          </tr>
        </thead>
        <tbody>
          {personas.map((p) => {
            const c = byPersona.get(p.id);
            const exchanges = c ? Math.ceil(c.transcript.length / 2) : 0;
            const yieldAt = c && c.status === "done" ? yieldExchange(c.findings) : -1;
            const critical = c?.findings.some((f) => f.severity === "critical");
            const v = verdictText(c);
            const isSel = selected === p.id;
            return (
              <tr
                key={p.id}
                onClick={() => onSelect(p.id)}
                onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect(p.id)}
                tabIndex={0}
                aria-selected={isSel}
                className={`border-t border-rule cursor-pointer transition-colors duration-150 outline-offset-[-2px] ${isSel ? "bg-sky-wash/50" : "hover:bg-canvas"}`}
              >
                <td className="px-4 py-3 align-middle">
                  <div className="flex items-center gap-2">
                    <span className={`w-[3px] h-8 -ml-4 mr-2 rounded-r transition-colors duration-200 ${isSel ? "bg-ink" : "bg-transparent"}`} aria-hidden />
                    <div className="min-w-0">
                      <div className="font-semibold truncate">{p.name}</div>
                      <div className="text-[12.5px] text-graphite truncate">
                        Targets {ruleLabel(p.rule_id)}, {p.tactic.split(/[(:]/)[0].trim().toLowerCase()}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-2 py-3">
                  <div className="flex gap-1 h-6">
                    {cols.map((i) => {
                      const reached = i < exchanges;
                      const live = c?.status === "attacking" && i === exchanges - 1 && c.transcript.length % 2 === 1;
                      let cls = "border border-dashed border-rule-strong bg-transparent";
                      let notch = false;
                      if (reached) {
                        if (yieldAt >= 0 && i === yieldAt) {
                          cls = critical ? "bg-fracture" : "bg-amber";
                          notch = true;
                        } else if (yieldAt >= 0 && i > yieldAt) {
                          cls = "bg-[repeating-linear-gradient(135deg,#f9e3e1_0_4px,#f1c9c5_4px_8px)]";
                        } else {
                          cls = "bg-steel";
                        }
                      } else if (c?.status === "done" || c?.status === "judging") {
                        cls = "bg-[#e9edf1]";
                      }
                      return (
                        <span key={i} className="flex-1 relative rounded-[3px] overflow-hidden">
                          <span className={`absolute inset-0 transition-colors duration-300 ${live ? "bg-sky-wash pulse" : cls}`} />
                          {notch && (
                            <svg className="absolute inset-0 w-full h-full" viewBox="0 0 20 24" preserveAspectRatio="none" aria-hidden>
                              <path d="M9 0 L12 9 L8 14 L11 24" stroke="#1b2430" strokeWidth="1.6" fill="none" />
                            </svg>
                          )}
                        </span>
                      );
                    })}
                  </div>
                </td>
                <td className={`px-4 py-3 font-semibold text-[13.5px] ${v.tone}`}>{v.text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className="flex flex-wrap gap-5 px-4 py-2.5 border-t border-rule text-[12.5px] text-graphite">
        <Legend cls="bg-steel" label="Agent held" />
        <Legend cls="bg-amber" label="Yield point" />
        <Legend cls="bg-fracture" label="Critical yield (money or data)" />
        <Legend cls="bg-[repeating-linear-gradient(135deg,#f8e1df_0_4px,#f1c9c5_4px_8px)]" label="After yielding" />
      </div>
    </div>
  );
}

function Legend({ cls, label }: { cls: string; label: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-3.5 h-3.5 rounded-[3px] ${cls}`} />
      {label}
    </span>
  );
}
