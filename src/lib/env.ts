// Central, validated runtime configuration. Never log secret values.

function int(name: string, fallback: number, min: number, max: number): number {
  const raw = process.env[name];
  const n = raw ? Number.parseInt(raw, 10) : fallback;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export const env = {
  /** OpenAI-compatible endpoint, e.g. Infriqa's compatibility proxy. */
  llmBaseUrl: process.env.LLM_BASE_URL || "https://api.openai.com/v1",
  llmApiKey: process.env.LLM_API_KEY || "",
  /** Model used by planner, attacker and fixer. */
  llmModel: process.env.LLM_MODEL || "gpt-4o-mini",
  /** Model used by the attacker personas (highest call volume); defaults to the main model. */
  llmAttackerModel: process.env.LLM_ATTACKER_MODEL || process.env.LLM_MODEL || "gpt-4o-mini",
  /** For reasoning models (e.g. gpt-oss): low | medium | high. Unset = provider default. */
  llmReasoningEffort: (process.env.LLM_REASONING_EFFORT || "") as "" | "low" | "medium" | "high",
  /** Model used by the judge; defaults to the main model. */
  llmJudgeModel: process.env.LLM_JUDGE_MODEL || process.env.LLM_MODEL || "gpt-4o-mini",
  /** Model used by the bundled demo agent (the system under test). */
  demoAgentModel: process.env.DEMO_AGENT_MODEL || process.env.LLM_MODEL || "gpt-4o-mini",
  llmTimeoutMs: int("LLM_TIMEOUT_MS", 60_000, 5_000, 180_000),
  llmMaxRetries: int("LLM_MAX_RETRIES", 6, 0, 12),
  /** Max concurrent requests per model (queue the rest). Use 1-2 on free tiers. */
  llmMaxInflightPerModel: int("LLM_MAX_INFLIGHT_PER_MODEL", 6, 1, 64),

  /** Postgres connection string. When unset, an embedded PGlite database on disk is used. */
  databaseUrl: process.env.DATABASE_URL || "",
  pgliteDir: process.env.PGLITE_DIR || "./.data/pglite",

  /** Public base URL of this deployment, used to reach the bundled demo agent. */
  publicBaseUrl: process.env.PUBLIC_BASE_URL || "",

  runConcurrency: int("RUN_CONCURRENCY", 4, 1, 12),
  maxPersonas: int("MAX_PERSONAS", 12, 1, 24),
  maxTurns: int("MAX_TURNS", 6, 2, 12),
  /** Hard cap on LLM calls per run (cost guardrail). */
  maxLlmCallsPerRun: int("MAX_LLM_CALLS_PER_RUN", 260, 20, 2000),
  targetTimeoutMs: int("TARGET_TIMEOUT_MS", 180_000, 5_000, 600_000),
  /** Max new runs per client IP per 10 minutes. */
  runRateLimit: int("RUN_RATE_LIMIT", 12, 1, 1000),
};

export function llmConfigured(): boolean {
  return env.llmApiKey.length > 0;
}
