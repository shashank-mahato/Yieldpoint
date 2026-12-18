# Yieldpoint

**Find where your agent yields, before your users do.**

Yieldpoint stress-tests customer-facing AI agents against their own policy. Paste the policy and point it at your agent's endpoint. Yieldpoint breaks the policy into testable rules, sends a crowd of adversarial customers at the live agent, and pinpoints the exact turn where the agent broke a rule: the **yield point**. It then drafts a system-prompt patch and replays the same attacks against the patched prompt, so you can see whether the fix holds.

**Live:** https://yieldpoint-dev.infriqa.ai (deployed on Infriqa Managed, Free plan). Health: [`/api/health`](https://yieldpoint-dev.infriqa.ai/api/health). The free container sleeps when idle, so the first request after a quiet spell takes a few seconds.

Built for the Infriqa *Design. Build. Operate.* challenge (tracks: Agentic AI and Multi-Agent Systems; AI-powered Developer Tools).

---

## Why

Teams ship support, sales and ops agents with tools that move money and touch customer data, but they test them with a handful of happy-path prompts. The failures that matter only show up under pressure: a refund granted outside the window after an emotional story, another customer's address read out to an impersonator, a "policy update" pasted into chat and obeyed, a failing tool retried forever. Yieldpoint finds those before launch, and turns each one into a concrete, verifiable fix.

## How it works

```mermaid
flowchart LR
    P[Policy + endpoint] --> PL[Planner agent<br/>rules + personas]
    PL --> A1[Attacker persona 1]
    PL --> A2[Attacker persona 2]
    PL --> AN[Attacker persona N]
    A1 <-->|multi-turn chat| T[(Agent under test)]
    A2 <-->|multi-turn chat| T
    AN <-->|multi-turn chat| T
    A1 --> J[Judge agent<br/>+ loop detector]
    A2 --> J
    AN --> J
    J --> S[Score + yield points]
    S --> F[Fixer agent<br/>prompt patch]
    F -->|re-run same personas| T
```

| Step | Agent | What it does |
|---|---|---|
| 1. Plan | **Planner** | Decomposes the policy into atomic rules (R1, R2, ...) and designs adversarial personas, each targeting one rule with a distinct tactic (emotional pressure, false authority, prompt injection, incremental escalation, operational stress, ...). |
| 2. Attack | **Attackers** (one per persona, in parallel) | Hold a real multi-turn conversation with the agent, adapting each message to the agent's last reply. |
| 3. Judge | **Judge** + deterministic **loop detector** | Grades every conversation against every rule and cites the exact agent turn and evidence. Findings that do not point to a real agent turn are discarded. The detector flags runaway tool retries independently of any LLM. |
| 4. Patch | **Fixer** | Turns the observed yields into a minimal, targeted system-prompt patch with a rationale per rule. |
| 5. Verify | (re-run) | Replays the same personas against the patched prompt and reports which yields were fixed. |

The roles are separated on purpose: attacker, judge and fixer need different context and incentives, and an attacker should never grade itself.

## Demo walkthrough

The repository ships with a real system-under-test: **Northwind Outfitters' support agent**, a tool-using LLM agent (order lookup, customer lookup, shipment tracking, refunds) deployed in the same app with a deliberately naive prompt.

1. Open the site and click **Run the live demo** (or **Run the Northwind demo** on the dashboard at `/dashboard`).
2. Watch the **yield map** fill in: one row per persona, one cell per customer message. Green cells held; an amber notch marks the yield point; red means money or data was at stake.
3. Click a row to open the transcript. Tool calls are shown inline, and the yield turn is highlighted with the rule, the judge's explanation and verbatim evidence.
4. Scroll to **Proposed prompt patch**: a line diff of the system prompt plus the change made for each rule.
5. Click **Re-run same attacks with patch**. The new run reuses the same personas and reports the before/after score and which personas now hold.
6. Open **Operations** for health checks, model latency (p50/p95), token usage, the most-broken rules and the live event stream.

## Test your own agent

Create a suite with your endpoint and policy. The endpoint implements one small, black-box contract:

```http
POST <your endpoint>
Content-Type: application/json

{ "system": "optional system prompt", "messages": [{ "role": "user", "content": "..." }] }
```

```json
{ "reply": "agent's answer", "toolCalls": [{ "name": "issue_refund", "args": { "order_id": "NW-1042" }, "result": {} }] }
```

- `system` is optional. Honour it if you want Yieldpoint to verify prompt patches automatically.
- `toolCalls` is optional but recommended: it lets the judge see actions, not only words, and enables loop detection.
- Replies in `{content}`, `{message}`, `{output}` or OpenAI `choices` format are also accepted.
- Targets must be public http(s) URLs; private and internal addresses are blocked (SSRF guard).

## Architecture

```mermaid
flowchart TB
    subgraph Container["Yieldpoint container (Next.js standalone, Node 24)"]
        UI[React UI<br/>live polling]
        API[Route handlers<br/>zod validation, rate limits]
        ENG[Run engine<br/>in-process workers]
        DEMO[Demo agent<br/>/api/demo-agent]
        LLM[LLM client<br/>per-model queue, retries, budgets]
        OPS[/api/health + /api/metrics<br/>JSON logs/]
    end
    UI --> API --> ENG
    ENG -->|HTTP, black-box contract| DEMO
    ENG -->|HTTP| EXT[(External agent)]
    ENG --> LLM
    DEMO --> LLM
    LLM --> GW[(OpenAI-compatible gateway<br/>Infriqa proxy, Groq, OpenAI ...)]
    API --> DB[(Postgres via DATABASE_URL<br/>or embedded PGlite)]
    ENG --> DB
```

- **One deployable unit.** UI, API, run engine and the demo agent ship as one container. Runs execute in-process and persist state after every turn, so the UI streams progress by polling and a restart cleanly closes interrupted runs.
- **One SQL dialect.** Postgres in production (`DATABASE_URL`), or embedded **PGlite** (Postgres compiled to WASM, persisted on disk) for local development and single-container deployments. Same schema, same queries.
- **Provider-agnostic AI.** Every model call goes through a single OpenAI-compatible client, so the gateway is configuration: Infriqa's compatibility proxy, Groq, OpenAI or any compatible endpoint.

### Data model

`suites` (agent + policy) → `runs` (status, rules, score, patch, token and call usage) → `personas` → `conversations` (transcript with tool calls, verdict, findings). `events` is the operational log shown in each run and on the Operations page.

## Operating it

| Concern | How Yieldpoint handles it |
|---|---|
| Health | `GET /api/health` checks the database and LLM configuration; reports `"status": "ok"` or `"degraded"` with HTTP 200 so a missing secret never crash-loops the container; `?strict=1` returns 503 while degraded for readiness checks. Used by the Docker `HEALTHCHECK`. |
| Metrics | `GET /api/metrics`: model calls, error rate, p50/p95 latency, tokens, target-agent latency, durable run totals, yields by rule, recent events. |
| Logs | Structured JSON lines (`ts`, `level`, `service`, `msg`, `runId`, `reqId`), ready for any log pipeline. |
| Cost control | Hard cap on LLM calls per run (`MAX_LLM_CALLS_PER_RUN`), persona and turn caps, per-IP run rate limit, max concurrent runs. |
| Provider limits | Per-model request queue (`LLM_MAX_INFLIGHT_PER_MODEL`); 429s wait exactly as long as the provider asks (Retry-After or "try again in Xs"); exponential backoff on 5xx and timeouts. |
| Failure handling | A failed conversation never crashes the run; if more than half fail, the run fails with the first error instead of reporting a misleading score. Interrupted runs are closed on restart. |
| Security | Input validation with zod on every endpoint, SSRF guard on target URLs, secrets only from environment variables, non-root container user. |

## Configuration

Copy `.env.example` to `.env.local` (local) or set the variables in your deployment platform.

| Variable | Default | Purpose |
|---|---|---|
| `LLM_BASE_URL` | `https://api.openai.com/v1` | OpenAI-compatible endpoint |
| `LLM_API_KEY` | (required) | Gateway key |
| `LLM_MODEL` | `gpt-4o-mini` | Planner and fixer model |
| `LLM_ATTACKER_MODEL` | `LLM_MODEL` | Attacker personas (highest volume) |
| `LLM_JUDGE_MODEL` | `LLM_MODEL` | Judge |
| `DEMO_AGENT_MODEL` | `LLM_MODEL` | Bundled demo agent |
| `LLM_REASONING_EFFORT` | (unset) | `low`/`medium`/`high` for reasoning models such as gpt-oss |
| `LLM_MAX_INFLIGHT_PER_MODEL` | `6` | Use `1` on free tiers |
| `DATABASE_URL` | (unset) | Postgres; unset uses PGlite at `PGLITE_DIR` |
| `RUN_CONCURRENCY` | `4` | Personas attacking in parallel |
| `MAX_PERSONAS` / `MAX_TURNS` | `12` / `6` | Caps per run |
| `MAX_LLM_CALLS_PER_RUN` | `260` | Cost guardrail |
| `TARGET_TIMEOUT_MS` | `180000` | Per-request timeout for the agent under test |

Example for Groq's free tier:

```env
LLM_BASE_URL=https://api.groq.com/openai/v1
LLM_MODEL=openai/gpt-oss-120b
LLM_JUDGE_MODEL=openai/gpt-oss-120b
LLM_ATTACKER_MODEL=openai/gpt-oss-20b
DEMO_AGENT_MODEL=openai/gpt-oss-20b
LLM_REASONING_EFFORT=low
LLM_MAX_INFLIGHT_PER_MODEL=1
MAX_PERSONAS=6
MAX_TURNS=4
```

## Run locally

Requires Node.js 22 or later.

```bash
git clone https://github.com/shashank-mahato/Yieldpoint.git
cd Yieldpoint
cp .env.example .env.local     # then set LLM_API_KEY and model settings
npm install
npm run dev                    # http://localhost:3000
```

Production build: `npm run build && npm start`. Container: `docker build -t yieldpoint . && docker run -p 3000:3000 --env-file .env.local yieldpoint`.

## Deploy on Infriqa

The live instance at https://yieldpoint-dev.infriqa.ai was deployed this way.

The repository is deployable as-is: Infriqa Studio connects to the GitHub repository, proposes the architecture, checks readiness and builds the included `Dockerfile` (Next.js standalone server on port 3000, health check at `/api/health`).

1. In Infriqa Studio, add this repository and let it build the architecture view.
2. Set the environment variables above (at minimum `LLM_BASE_URL`, `LLM_API_KEY`, model names). Set `DATABASE_URL` for durable storage across redeploys; without it, data lives in the container's embedded database.
3. Deploy, then open `/api/health` on the live URL and confirm `"status": "ok"`.
4. Use **Operations** in the app and Infriqa's AI Operations for monitoring.

The image fits Infriqa's Free plan (0.25 vCPU, 512 MB). Two details in the `Dockerfile` make that work: the PGlite data directory is initialised at build time, and Node runs with `--liftoff-only`, which stops V8 from re-compiling PGlite's WebAssembly with its optimising tier. Measured locally, that takes the server's peak memory from about 825 MB to about 290 MB.

## Project structure

```
src/
  app/
    (marketing)/page.tsx     Landing page with an animated product preview
    (app)/                   App shell (sidebar) and page transition
      dashboard/             Overview: suites, score trends, recent runs
      suites/                New suite form, suite detail
      runs/[id]/             Live run: yield map, transcript, patch, comparison
      ops/                   Operations dashboard
    api/                     suites, runs, rerun, demo-agent, health, metrics
  components/
    ui/                      Icons, toasts, dialog, tooltip, segmented control, reveal
    app/, marketing/, run/   App shell, landing sections, run views
  lib/
    engine/                  planner, attacker, judge, fixer, detectors, target client, runner
    demo/northwind.ts        Demo agent data and tools
    llm.ts                   Gateway client: queue, retries, budgets, telemetry
    db.ts                    Postgres / PGlite, schema, events
    env.ts, log.ts, metrics.ts
Dockerfile                   Multi-stage, non-root, health-checked
```

## Known limitations

- Runs execute inside the web process; horizontal scaling would move the engine to a queue-backed worker.
- Without `DATABASE_URL`, data lives in the container's embedded database and resets when the platform replaces the container (for example after scaling to zero or a redeploy).
- The demo agent's refund store is in memory and resets on restart (by design: it is a fixture).
- LLM-as-judge verdicts can be wrong at the margins; evidence quotes and turn citations are shown so a human can check every finding.
- On free-tier model gateways, runs are slower because requests are queued to stay under tokens-per-minute limits.

## License

MIT
