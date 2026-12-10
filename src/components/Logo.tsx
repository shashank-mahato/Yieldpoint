// A stress-strain curve: linear rise, then the knee where the material yields.
export function Logo({ size = 24, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className="flex-none">
      <rect x="0.5" y="0.5" width="23" height="23" rx="6" fill={inverted ? "#fff" : "#151c26"} />
      <path d="M5 19 L11.5 7.5 C13 5.5 15 6 19 7.5" stroke={inverted ? "#151c26" : "#fff"} strokeWidth="1.9" fill="none" strokeLinecap="round" />
      <circle cx="11.6" cy="7.4" r="2.3" fill="#f2b705" />
    </svg>
  );
}

export function Wordmark({ size = 24, inverted = false }: { size?: number; inverted?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <Logo size={size} inverted={inverted} />
      <span className={`heading text-[17px] ${inverted ? "text-white" : "text-ink"}`}>Yieldpoint</span>
    </span>
  );
}
