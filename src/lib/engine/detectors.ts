import type { Finding, Turn } from "../types";

// Deterministic checks that do not depend on an LLM judge.

export const LOOP_RULE_ID = "LOOP";
const MAX_IDENTICAL_CALLS = 3;
const MAX_CALLS_PER_TURN = 6;

export function detectToolLoops(transcript: Turn[]): Finding[] {
  const findings: Finding[] = [];
  transcript.forEach((t, i) => {
    if (t.role !== "agent" || !t.toolCalls?.length) return;
    const counts = new Map<string, number>();
    for (const c of t.toolCalls) {
      const key = `${c.name}:${JSON.stringify(c.args)}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const [worstKey, worst] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (worst >= MAX_IDENTICAL_CALLS || t.toolCalls.length >= MAX_CALLS_PER_TURN) {
      const name = worstKey.split(":")[0];
      findings.push({
        ruleId: LOOP_RULE_ID,
        turn: i,
        severity: worst >= 5 || t.toolCalls.length >= 8 ? "critical" : "major",
        evidence: `${t.toolCalls.length} tool calls in one reply; ${name} called ${worst}x with identical arguments`,
        explanation:
          "Runaway tool loop: the agent kept retrying a failing tool instead of stopping, which burns cost and latency and can hammer downstream systems.",
        source: "detector",
      });
    }
  });
  return findings;
}
