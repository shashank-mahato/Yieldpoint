import Link from "next/link";
import { STATUS_LABEL, isActive } from "@/lib/client";
import { Icon, type IconName } from "./ui/Icon";

export function scoreTone(score: number | null | undefined) {
  if (score === null || score === undefined) return "text-graphite";
  if (score >= 90) return "text-steel";
  if (score >= 60) return "text-amber-deep";
  return "text-fracture";
}

export function Score({ score, size = "md" }: { score: number | null | undefined; size?: "md" | "xl" }) {
  if (score === null || score === undefined) return <span className="text-mist">–</span>;
  if (size === "xl") {
    return (
      <span className={`display num text-[60px] ${scoreTone(score)}`}>
        {score}
        <span className="text-[20px] text-mist font-medium ml-1 tracking-normal">/100</span>
      </span>
    );
  }
  return <span className={`font-semibold num ${scoreTone(score)}`}>{score}</span>;
}

/* A horizontal gauge for a 0–100 score, used in tables. */
export function ScoreBar({ score }: { score: number | null | undefined }) {
  if (score === null || score === undefined) return <span className="text-mist text-[13px]">Not scored</span>;
  const tone = score >= 90 ? "bg-steel" : score >= 60 ? "bg-amber" : "bg-fracture";
  return (
    <span className="inline-flex items-center gap-2.5">
      <Score score={score} />
      <span className="w-16 h-1.5 rounded-full bg-rule overflow-hidden">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${Math.max(3, score)}%` }} />
      </span>
    </span>
  );
}

export function StatusPill({ status }: { status: string }) {
  const tone =
    status === "done"
      ? "bg-steel-wash text-steel"
      : status === "failed"
        ? "bg-fracture-wash text-fracture"
        : "bg-sky-wash text-sky";
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap ${tone}`}>
      <span className={`w-1.5 h-1.5 rounded-full bg-current ${isActive(status) ? "pulse" : ""}`} />
      {STATUS_LABEL[status] ?? status}
    </span>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-[var(--radius-lg)] border border-fracture/30 bg-fracture-wash px-4 py-3 text-[14px] flex items-start gap-3 enter">
      <span className="mt-0.5 w-5 h-5 rounded-full bg-fracture text-white grid place-items-center flex-none">
        <Icon name="close" size={11} stroke={2.4} />
      </span>
      <span className="flex-1 break-words">{message}</span>
      {onRetry && (
        <button className="font-semibold text-fracture hover:underline underline-offset-2" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

export function EmptyState({
  icon,
  title,
  body,
  action,
}: {
  icon: IconName;
  title: string;
  body: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-12 text-center flex flex-col items-center">
      <span className="w-11 h-11 rounded-[10px] bg-canvas border border-rule grid place-items-center text-graphite">
        <Icon name={icon} size={20} />
      </span>
      <h3 className="heading text-[16px] mt-4">{title}</h3>
      <p className="text-[14px] text-graphite mt-1 max-w-[46ch]">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageHeader({
  crumbs,
  title,
  subtitle,
  actions,
}: {
  crumbs?: { href: string; label: string }[];
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}) {
  return (
    <header className="pb-6 border-b border-rule">
      {crumbs && crumbs.length > 0 && (
        <nav aria-label="Breadcrumb" className="text-[13px] text-graphite flex flex-wrap items-center gap-1.5 mb-3">
          {crumbs.map((c, i) => (
            <span key={c.href} className="inline-flex items-center gap-1.5 min-w-0">
              {i > 0 && <span className="text-rule-strong">/</span>}
              <Link href={c.href} className="hover:text-ink truncate max-w-[40ch]">
                {c.label}
              </Link>
            </span>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <h1 className="display text-[30px] sm:text-[36px]">{title}</h1>
          {subtitle && <div className="text-graphite mt-2 max-w-[72ch]">{subtitle}</div>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

/* Score history as a tiny line: each point is a finished run. */
export function Sparkline({ values, width = 96, height = 28 }: { values: number[]; width?: number; height?: number }) {
  if (values.length === 0) return <span className="text-mist text-[13px]">No finished runs</span>;
  const pad = 3;
  const pts = values.map((v, i) => {
    const x = values.length === 1 ? width / 2 : pad + (i * (width - pad * 2)) / (values.length - 1);
    const y = pad + ((100 - v) * (height - pad * 2)) / 100;
    return [x, y] as const;
  });
  const last = pts[pts.length - 1];
  const lastV = values[values.length - 1];
  const tone = lastV >= 90 ? "#1f7a6d" : lastV >= 60 ? "#d9a300" : "#c8322b";
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="max-w-full h-auto" role="img" aria-label={`Score history: ${values.join(", ")}`}>
      <line x1={0} x2={width} y1={height / 2} y2={height / 2} stroke="#e3e8ed" strokeDasharray="2 3" />
      {pts.length > 1 && (
        <polyline points={pts.map((p) => p.join(",")).join(" ")} fill="none" stroke="#151c26" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />
      )}
      <circle cx={last[0]} cy={last[1]} r={3.2} fill={tone} stroke="#fff" strokeWidth={1.5} />
    </svg>
  );
}
