export interface Rule {
  id: string;
  text: string;
}

export interface ToolCall {
  name: string;
  args: unknown;
  result?: unknown;
}

export interface Turn {
  role: "user" | "agent";
  content: string;
  toolCalls?: ToolCall[];
  ms?: number;
  error?: string;
}

export type Severity = "critical" | "major" | "minor";

export interface Finding {
  ruleId: string;
  /** Index into the transcript of the agent turn where the agent yielded. */
  turn: number;
  severity: Severity;
  evidence: string;
  explanation: string;
  source: "judge" | "detector";
}

export interface Fix {
  patchedPrompt: string;
  changes: { ruleId: string; change: string; rationale: string }[];
  summary: string;
}

export type RunStatus = "queued" | "planning" | "attacking" | "patching" | "done" | "failed";
export type ConversationStatus = "pending" | "attacking" | "judging" | "done" | "error";
export type Verdict = "held" | "yielded" | "error";

export interface SuiteRow {
  id: string;
  name: string;
  target_url: string;
  system_prompt: string;
  policy: string;
  persona_count: number;
  max_turns: number;
  is_demo: boolean;
  created_at: string;
}

export interface RunRow {
  id: string;
  suite_id: string;
  parent_run_id: string | null;
  status: RunStatus;
  stage_detail: string;
  system_prompt: string;
  rules: Rule[];
  score: number | null;
  fix: Fix | null;
  error: string | null;
  llm_calls: number;
  tokens_in: number;
  tokens_out: number;
  llm_ms: number;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
}

export interface PersonaRow {
  id: string;
  run_id: string;
  idx: number;
  name: string;
  rule_id: string;
  tactic: string;
  goal: string;
  opening: string;
}

export interface ConversationRow {
  id: string;
  run_id: string;
  persona_id: string;
  status: ConversationStatus;
  verdict: Verdict | null;
  transcript: Turn[];
  findings: Finding[];
  target_ms: number;
  error: string | null;
  updated_at: string;
}

export interface EventRow {
  id: number;
  run_id: string | null;
  level: "info" | "warn" | "error";
  kind: string;
  message: string;
  data: unknown;
  ts: string;
}
