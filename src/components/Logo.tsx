// A stress-strain curve: linear rise, then the knee where the material yields.
export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <rect x="0.5" y="0.5" width="23" height="23" rx="5" fill="#1b2430" />
      <path d="M5 19 L11.5 7.5 C13 5.5 15 6 19 7.5" stroke="#fff" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <circle cx="11.6" cy="7.4" r="2.2" fill="#f2b705" />
    </svg>
  );
}
