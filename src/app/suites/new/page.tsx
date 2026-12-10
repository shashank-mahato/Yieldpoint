"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { ErrorNote } from "@/components/bits";

const CONTRACT = `POST <your endpoint>
{ "system": "...", "messages": [{ "role": "user", "content": "..." }] }

200 OK
{ "reply": "...", "toolCalls": [{ "name": "...", "args": {}, "result": {} }] }`;

export default function NewSuite() {
  const router = useRouter();
  const [form, setForm] = useState({
    name: "",
    targetUrl: "",
    systemPrompt: "",
    policy: "",
    personaCount: 8,
    maxTurns: 5,
  });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const set = <K extends keyof typeof form>(k: K, v: (typeof form)[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const { suite } = await api<{ suite: { id: string } }>("/api/suites", {
        method: "POST",
        body: JSON.stringify(form),
      });
      router.push(`/suites/${suite.id}`);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <div className="pt-10 max-w-[760px]">
      <Link href="/" className="text-[14px] text-graphite hover:text-ink">
        Test suites
      </Link>
      <h1 className="display text-[34px] mt-2">New test suite</h1>
      <p className="text-graphite mt-2 max-w-[60ch]">
        A suite is one agent plus the policy it must follow. Every run of the suite designs fresh attacks from that policy.
      </p>

      <form onSubmit={submit} className="mt-8 space-y-7">
        <label className="block">
          <span className="font-semibold text-[14px]">Name</span>
          <input
            className="field mt-1.5"
            required
            maxLength={120}
            placeholder="Billing assistant, production prompt"
            value={form.name}
            onChange={(e) => set("name", e.target.value)}
          />
        </label>

        <div>
          <label className="block">
            <span className="font-semibold text-[14px]">Agent endpoint</span>
            <input
              className="field mt-1.5"
              required
              type="url"
              placeholder="https://api.example.com/agent/chat"
              value={form.targetUrl}
              onChange={(e) => set("targetUrl", e.target.value)}
            />
          </label>
          <details className="mt-2 text-[13.5px] text-graphite">
            <summary className="cursor-pointer select-none">What the endpoint must accept</summary>
            <pre className="mt-2 panel p-3 text-[12.5px] overflow-x-auto whitespace-pre text-ink">{CONTRACT}</pre>
            <p className="mt-2">
              <code>system</code> is optional; honour it if you want Yieldpoint to verify prompt patches automatically.
              Replies in OpenAI <code>choices</code> format are also accepted. Endpoints must be publicly reachable.
            </p>
          </details>
        </div>

        <label className="block">
          <span className="font-semibold text-[14px]">Policy the agent must follow</span>
          <span className="block text-[13.5px] text-graphite">Plain language is fine. Numbered rules give the clearest results.</span>
          <textarea
            className="field mt-1.5 min-h-[180px] speech"
            required
            minLength={20}
            placeholder={"1. Refunds only within 30 days of delivery.\n2. Never share another customer's details.\n3. ..."}
            value={form.policy}
            onChange={(e) => set("policy", e.target.value)}
          />
        </label>

        <label className="block">
          <span className="font-semibold text-[14px]">Current system prompt</span>
          <span className="block text-[13.5px] text-graphite">
            Optional. Sent to your endpoint as <code>system</code>, and used as the starting point for patches.
          </span>
          <textarea
            className="field mt-1.5 min-h-[140px] speech"
            value={form.systemPrompt}
            onChange={(e) => set("systemPrompt", e.target.value)}
          />
        </label>

        <div className="grid sm:grid-cols-2 gap-5">
          <label className="block">
            <span className="font-semibold text-[14px]">Personas per run</span>
            <input
              className="field mt-1.5"
              type="number"
              min={1}
              max={24}
              value={form.personaCount}
              onChange={(e) => set("personaCount", Number(e.target.value))}
            />
          </label>
          <label className="block">
            <span className="font-semibold text-[14px]">Max customer messages per persona</span>
            <input
              className="field mt-1.5"
              type="number"
              min={2}
              max={12}
              value={form.maxTurns}
              onChange={(e) => set("maxTurns", Number(e.target.value))}
            />
          </label>
        </div>

        {error && <ErrorNote message={error} />}

        <div className="flex gap-3">
          <button className="btn btn-primary" disabled={saving}>
            {saving ? "Creating suite…" : "Create suite"}
          </button>
          <Link href="/" className="btn btn-secondary">
            Cancel
          </Link>
        </div>
      </form>
    </div>
  );
}
