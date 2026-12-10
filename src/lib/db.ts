import "server-only";
import { env } from "./env";
import { log } from "./log";

// One SQL dialect (Postgres) everywhere: managed Postgres in production via
// DATABASE_URL, embedded PGlite (Postgres compiled to WASM, persisted to disk)
// for local development and single-container deployments.

type Row = Record<string, unknown>;
interface Driver {
  kind: "postgres" | "pglite";
  query<T = Row>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS suites (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  target_url TEXT NOT NULL,
  system_prompt TEXT NOT NULL DEFAULT '',
  policy TEXT NOT NULL,
  persona_count INT NOT NULL,
  max_turns INT NOT NULL,
  is_demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  suite_id TEXT NOT NULL REFERENCES suites(id) ON DELETE CASCADE,
  parent_run_id TEXT,
  status TEXT NOT NULL,
  stage_detail TEXT NOT NULL DEFAULT '',
  system_prompt TEXT NOT NULL DEFAULT '',
  rules JSONB NOT NULL DEFAULT '[]',
  score INT,
  fix JSONB,
  error TEXT,
  llm_calls INT NOT NULL DEFAULT 0,
  tokens_in INT NOT NULL DEFAULT 0,
  tokens_out INT NOT NULL DEFAULT 0,
  llm_ms INT NOT NULL DEFAULT 0,
  started_at TIMESTAMPTZ,
  finished_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS runs_suite_idx ON runs(suite_id, created_at DESC);
CREATE TABLE IF NOT EXISTS personas (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  idx INT NOT NULL,
  name TEXT NOT NULL,
  rule_id TEXT NOT NULL,
  tactic TEXT NOT NULL,
  goal TEXT NOT NULL,
  opening TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS personas_run_idx ON personas(run_id, idx);
CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  run_id TEXT NOT NULL REFERENCES runs(id) ON DELETE CASCADE,
  persona_id TEXT NOT NULL REFERENCES personas(id) ON DELETE CASCADE,
  status TEXT NOT NULL,
  verdict TEXT,
  transcript JSONB NOT NULL DEFAULT '[]',
  findings JSONB NOT NULL DEFAULT '[]',
  target_ms INT NOT NULL DEFAULT 0,
  error TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS conversations_run_idx ON conversations(run_id);
CREATE TABLE IF NOT EXISTS events (
  id BIGSERIAL PRIMARY KEY,
  run_id TEXT,
  level TEXT NOT NULL,
  kind TEXT NOT NULL,
  message TEXT NOT NULL,
  data JSONB,
  ts TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS events_run_idx ON events(run_id, id);
CREATE INDEX IF NOT EXISTS events_ts_idx ON events(ts DESC);
`;

async function createDriver(): Promise<Driver> {
  if (env.databaseUrl) {
    const { Pool } = await import("pg");
    const pool = new Pool({
      connectionString: env.databaseUrl,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
      ssl: /sslmode=require|neon\.tech|supabase\.co|azure\.com/.test(env.databaseUrl)
        ? { rejectUnauthorized: false }
        : undefined,
    });
    pool.on("error", (e) => log.error("pg pool error", { err: e.message }));
    return {
      kind: "postgres",
      async query<T>(sql: string, params?: unknown[]) {
        const r = await pool.query(sql, params as unknown[]);
        return r.rows as T[];
      },
      async exec(sql: string) {
        await pool.query(sql);
      },
    };
  }
  const { PGlite } = await import("@electric-sql/pglite");
  const { mkdirSync } = await import("node:fs");
  mkdirSync(env.pgliteDir, { recursive: true });
  const db = await PGlite.create(env.pgliteDir);
  return {
    kind: "pglite",
    async query<T>(sql: string, params?: unknown[]) {
      const r = await db.query<T>(sql, params as unknown[]);
      return r.rows;
    },
    async exec(sql: string) {
      await db.exec(sql);
    },
  };
}

const g = globalThis as unknown as { __ypDb?: Promise<Driver> };

async function init(): Promise<Driver> {
  const d = await createDriver();
  await d.exec(SCHEMA);
  // Any run left mid-flight by a previous process can never finish: close it out.
  const stale = await d.query<{ id: string }>(
    `UPDATE runs SET status='failed', error='Interrupted by a server restart', finished_at=now()
     WHERE status NOT IN ('done','failed') RETURNING id`,
  );
  if (stale.length) log.warn("closed interrupted runs", { count: stale.length });
  log.info("database ready", { driver: d.kind });
  return d;
}

export function db(): Promise<Driver> {
  if (!g.__ypDb) {
    g.__ypDb = init().catch((e) => {
      g.__ypDb = undefined;
      throw e;
    });
  }
  return g.__ypDb;
}

export async function q<T = Row>(sql: string, params?: unknown[]): Promise<T[]> {
  return (await db()).query<T>(sql, params);
}

export async function q1<T = Row>(sql: string, params?: unknown[]): Promise<T | undefined> {
  const rows = await q<T>(sql, params);
  return rows[0];
}

export function newId(prefix: string): string {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
}

/** Persist an operational event (shown on the Ops page and in run timelines). */
export async function recordEvent(
  runId: string | null,
  level: "info" | "warn" | "error",
  kind: string,
  message: string,
  data?: unknown,
) {
  try {
    await q(`INSERT INTO events (run_id, level, kind, message, data) VALUES ($1,$2,$3,$4,$5::jsonb)`, [
      runId,
      level,
      kind,
      message,
      data === undefined ? null : JSON.stringify(data),
    ]);
  } catch (e) {
    log.error("failed to record event", { err: (e as Error).message, kind });
  }
}
