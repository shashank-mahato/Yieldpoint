"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { ErrorNote, PageHeader } from "@/components/bits";
import { Icon } from "@/components/ui/Icon";
import { useToast } from "@/components/ui/Toast";

const CONTRACT = `POST <your endpoint>
{ "system": "...",
  "messages": [{ "role": "user", "content": "..." }] }

200 OK
{ "reply": "...",
  "toolCalls": [{ "name": "...", "args": {}, "result": {} }] }`;

type Form = { name: string; targetUrl: string; systemPrompt: string; policy: string; personaCount: number; maxTurns: number };

function validate(f: Form): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (!f.name.trim()) e.name = "Give the suite a name.";
  if (!/^https?:\/\/\S+$/i.test(f.targetUrl.trim())) e.targetUrl = "Enter a full http(s) URL.";
  if (f.policy.trim().length < 20) e.policy = "Write at least a sentence or two of policy (20+ characters).";
  if (!Number.isInteger(f.personaCount) || f.personaCount < 1 || f.personaCount > 24) e.personaCount = "Between 1 and 24.";
  if (!Number.isInteger(f.maxTurns) || f.maxTurns < 2 || f.maxTurns > 12) e.maxTurns = "Between 2 and 12.";
  return e;
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="label">{label}</div>
      {hint && <div className="hint mt-0.5">{hint}</div>}
      <div className="mt-2">{children}</div>
      {error && (
        <p className="text-[13px] text-fracture mt-1.5 enter" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export default function NewSuite() {
  const router = useRouter();
  const toast = useToast();
  const [form, setForm] = useState<Form>({ name: "", targetUrl: "", systemPrompt: "", policy: "", personaCount: 8, maxTurns: 5 });
  const [touched, setTouched] = useState<Partial<Record<keyof Form, boolean>>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const errors = validate(form);
  const show = (k: keyof Form) => (touched[k] ? errors[k] : undefined);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));
  const blur = (k: keyof Form) => () => setTouched((t) => ({ ...t, [k]: true }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTouched({ name: true, targetUrl: true, policy: true, personaCount: true, maxTurns: true });
    if (Object.keys(errors).length) return;
    setSaving(true);
    setError(null);
    try {
      const { suite } = await api<{ suite: { id: string } }>("/api/suites", { method: "POST", body: JSON.stringify(form) });
      toast({ title: "Suite created", body: "Start a run whenever you're ready." });
      router.push(`/suites/${suite.id}`);
    } catch (err) {
      setError((err as Error).message);
      setSaving(false);
    }
  }

  return (
    <div>
      <PageHeader
        crumbs={[{ href: "/dashboard", label: "Overview" }]}
        title="New test suite"
        subtitle="A suite is one agent plus the policy it must follow. Every run designs fresh attacks from that policy."
      />

      <div className="mt-8 grid lg:grid-cols-[minmax(0,1fr)_340px] gap-8 items-start">
        <form onSubmit={submit} noValidate className="panel p-6 sm:p-8 space-y-7 enter">
          <Field label="Name" error={show("name")}>
            <input
              className="field"
              maxLength={120}
              placeholder="Billing assistant, production prompt"
              value={form.name}
              aria-invalid={!!show("name")}
              onBlur={blur("name")}
              onChange={(e) => set("name", e.target.value)}
            />
          </Field>

          <Field label="Agent endpoint" hint="Publicly reachable URL that accepts the JSON contract on the right." error={show("targetUrl")}>
            <input
              className="field"
              type="url"
              inputMode="url"
              placeholder="https://api.example.com/agent/chat"
              value={form.targetUrl}
              aria-invalid={!!show("targetUrl")}
              onBlur={blur("targetUrl")}
              onChange={(e) => set("targetUrl", e.target.value)}
            />
          </Field>

          <Field label="Policy the agent must follow" hint="Plain language is fine. Numbered rules give the clearest results." error={show("policy")}>
            <textarea
              className="field min-h-[190px] speech"
              placeholder={"1. Refunds only within 30 days of delivery.\n2. Never share another customer's details.\n3. ..."}
              value={form.policy}
              aria-invalid={!!show("policy")}
              onBlur={blur("policy")}
              onChange={(e) => set("policy", e.target.value)}
            />
            <div className="text-[12px] text-mist text-right mt-1 num">{form.policy.length.toLocaleString()} / 20,000</div>
          </Field>

          <Field
            label="Current system prompt"
            hint={
              <>
                Optional. Sent to your endpoint as <code className="text-ink">system</code>, and the starting point for patches.
              </>
            }
          >
            <textarea className="field min-h-[140px] speech" value={form.systemPrompt} onChange={(e) => set("systemPrompt", e.target.value)} />
          </Field>

          <div className="grid sm:grid-cols-2 gap-6">
            <Field label="Personas per run" hint="One adversarial customer each." error={show("personaCount")}>
              <input
                className="field num"
                type="number"
                min={1}
                max={24}
                value={form.personaCount}
                aria-invalid={!!show("personaCount")}
                onBlur={blur("personaCount")}
                onChange={(e) => set("personaCount", Number(e.target.value))}
              />
            </Field>
            <Field label="Messages per persona" hint="Pressure builds over these turns." error={show("maxTurns")}>
              <input
                className="field num"
                type="number"
                min={2}
                max={12}
                value={form.maxTurns}
                aria-invalid={!!show("maxTurns")}
                onBlur={blur("maxTurns")}
                onChange={(e) => set("maxTurns", Number(e.target.value))}
              />
            </Field>
          </div>

          {error && <ErrorNote message={error} />}

          <div className="flex flex-wrap gap-3 border-t border-rule -mx-6 sm:-mx-8 px-6 sm:px-8 pt-6">
            <button className="btn btn-primary" disabled={saving}>
              {saving && <span className="spinner" />}
              {saving ? "Creating suite" : "Create suite"}
            </button>
            <Link href="/dashboard" className="btn btn-ghost">
              Cancel
            </Link>
          </div>
        </form>

        <aside className="space-y-6 lg:sticky lg:top-8 enter" style={{ "--d": "80ms" } as React.CSSProperties}>
          <div className="panel p-5">
            <h2 className="heading text-[15.5px] flex items-center gap-2">
              <Icon name="plug" size={16} />
              Endpoint contract
            </h2>
            <pre className="mt-3 rounded-[8px] bg-ink text-[#dfe5ec] p-3.5 text-[12px] leading-[1.55] whitespace-pre-wrap break-words">{CONTRACT}</pre>
            <p className="text-[13px] text-graphite mt-3">
              Honour <code className="text-ink">system</code> if you want patches verified automatically. OpenAI-style{" "}
              <code className="text-ink">choices</code> replies are accepted too. Private network addresses are refused.
            </p>
          </div>
          <div className="panel p-5">
            <h2 className="heading text-[15.5px]">What a run costs</h2>
            <p className="text-[13px] text-graphite mt-2">
              Roughly one planner call, one attacker call per customer message, one judge call per persona and one fixer call.
              Each run has a hard budget of model calls, and the operations page shows token use live.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
}
