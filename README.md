# Yieldpoint

**Find where your agent yields, before your users do.**

Yieldpoint stress-tests customer-facing AI agents against their own policy. It decomposes the policy into rules, sends a crowd of adversarial personas at the live agent in parallel, pinpoints the exact turn where the agent broke a rule (the *yield point*), drafts a system-prompt patch, and re-runs the same attacks to prove the fix.

> Full documentation (architecture, deployment on Infriqa, operations) is being written; see `docs/` once available.

## Quick start

```bash
cp .env.example .env.local   # set LLM_API_KEY (and LLM_BASE_URL for Infriqa)
npm install
npm run dev                  # http://localhost:3000
```
