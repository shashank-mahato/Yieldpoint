"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";
import { useToast } from "../ui/Toast";

/** Creates (or reuses) the bundled demo suite, starts a run and opens it. */
export function useStartDemo() {
  const router = useRouter();
  const toast = useToast();
  const [starting, setStarting] = useState(false);
  async function start() {
    setStarting(true);
    try {
      const { suite } = await api<{ suite: { id: string } }>("/api/suites/demo", { method: "POST" });
      const { runId } = await api<{ runId: string }>("/api/runs", { method: "POST", body: JSON.stringify({ suiteId: suite.id }) });
      toast({ title: "Demo run started", body: "Personas are being designed from the Northwind policy." });
      router.push(`/runs/${runId}`);
    } catch (e) {
      toast({ title: "Couldn't start the demo", body: (e as Error).message, tone: "error" });
      setStarting(false);
    }
  }
  return { start, starting };
}

export function DemoButton({ className = "btn btn-primary btn-lg", label = "Run the live demo" }: { className?: string; label?: string }) {
  const { start, starting } = useStartDemo();
  return (
    <button className={className} onClick={start} disabled={starting}>
      {starting && <span className="spinner" />}
      {starting ? "Starting the run" : label}
    </button>
  );
}
