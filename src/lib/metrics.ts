// Process-level operational metrics (since boot). Durable history lives in the database.

interface Sample {
  ms: number;
  ok: boolean;
}

const MAX_SAMPLES = 500;

class Metrics {
  bootedAt = Date.now();
  llmCalls = 0;
  llmErrors = 0;
  tokensIn = 0;
  tokensOut = 0;
  byLabel: Record<string, { calls: number; errors: number }> = {};
  private llmSamples: Sample[] = [];
  private targetSamples: Sample[] = [];
  httpRequests = 0;
  httpErrors = 0;

  llm(label: string, ms: number, ok: boolean, inTok: number, outTok: number) {
    this.llmCalls++;
    if (!ok) this.llmErrors++;
    this.tokensIn += inTok;
    this.tokensOut += outTok;
    const b = (this.byLabel[label] ??= { calls: 0, errors: 0 });
    b.calls++;
    if (!ok) b.errors++;
    this.push(this.llmSamples, { ms, ok });
  }

  target(ms: number, ok: boolean) {
    this.push(this.targetSamples, { ms, ok });
  }

  http(ok: boolean) {
    this.httpRequests++;
    if (!ok) this.httpErrors++;
  }

  private push(arr: Sample[], s: Sample) {
    arr.push(s);
    if (arr.length > MAX_SAMPLES) arr.shift();
  }

  private pct(arr: Sample[], p: number) {
    if (!arr.length) return null;
    const sorted = arr.map((s) => s.ms).sort((a, b) => a - b);
    return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
  }

  snapshot() {
    return {
      uptimeSec: Math.round((Date.now() - this.bootedAt) / 1000),
      llm: {
        calls: this.llmCalls,
        errors: this.llmErrors,
        errorRate: this.llmCalls ? this.llmErrors / this.llmCalls : 0,
        tokensIn: this.tokensIn,
        tokensOut: this.tokensOut,
        p50Ms: this.pct(this.llmSamples, 50),
        p95Ms: this.pct(this.llmSamples, 95),
        byLabel: this.byLabel,
      },
      target: {
        samples: this.targetSamples.length,
        errors: this.targetSamples.filter((s) => !s.ok).length,
        p50Ms: this.pct(this.targetSamples, 50),
        p95Ms: this.pct(this.targetSamples, 95),
      },
      http: { requests: this.httpRequests, errors: this.httpErrors },
    };
  }
}

const g = globalThis as unknown as { __ypMetrics?: Metrics };
export const metrics: Metrics = (g.__ypMetrics ??= new Metrics());
