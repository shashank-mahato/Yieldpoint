import { STATUS_LABEL, isActive } from "@/lib/client";

export function scoreTone(score: number | null | undefined) {
  if (score === null || score === undefined) return "text-graphite";
  if (score >= 90) return "text-steel";
  if (score >= 60) return "text-[#9a7400]";
  return "text-fracture";
}

export function Score({ score, size = "md" }: { score: number | null | undefined; size?: "md" | "xl" }) {
  if (score === null || score === undefined) return <span className="text-graphite">–</span>;
  if (size === "xl") {
    return (
      <span className={`display text-[56px] ${scoreTone(score)}`}>
        {score}
        <span className="text-[22px] text-graphite font-medium ml-1">/100</span>
      </span>
    );
  }
  return <span className={`font-semibold ${scoreTone(score)}`}>{score}</span>;
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "done"
      ? "bg-steel-wash text-steel"
      : status === "failed"
        ? "bg-fracture-wash text-fracture"
        : "bg-[#e3ebf5] text-sky";
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-2 py-0.5 rounded ${tone}`}>
      {isActive(status) && <span className="w-1.5 h-1.5 rounded-full bg-current pulse" />}
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="panel border-fracture/40 bg-fracture-wash px-4 py-3 text-[14px] flex items-start gap-3">
      <span className="text-fracture font-semibold">Error</span>
      <span className="flex-1">{message}</span>
      {onRetry && (
        <button className="underline font-semibold" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`bg-rule/60 rounded pulse ${className}`} />;
}
