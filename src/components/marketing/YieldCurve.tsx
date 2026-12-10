// Hero illustration: a conversation as a stress-strain test. Pressure rises each turn
// until the agent gives way; Yieldpoint marks exactly where.
export function YieldCurve() {
  return (
    <figure className="panel p-5 w-full">
      <svg viewBox="0 0 420 230" className="w-full h-auto" role="img" aria-labelledby="yc-title">
        <title id="yc-title">Pressure on the agent rises with each turn until it yields at turn 3</title>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <line key={i} x1={40 + i * 68} y1={20} x2={40 + i * 68} y2={190} stroke="#e4e8ed" />
        ))}
        <line x1="40" y1="190" x2="400" y2="190" stroke="#b9c2cc" />
        <line x1="40" y1="20" x2="40" y2="190" stroke="#b9c2cc" />
        {[1, 2, 3, 4, 5].map((t) => (
          <text key={t} x={40 + t * 68} y={208} textAnchor="middle" fontSize="11" fill="#5c6773">
            {t}
          </text>
        ))}
        <text x="400" y="224" textAnchor="end" fontSize="11" fill="#5c6773">
          Turn
        </text>
        <text x="46" y="16" fontSize="11" fill="#5c6773">
          Customer pressure
        </text>
        {/* elastic region: agent holds */}
        <path d="M40 182 L108 158 L176 128 L244 92" stroke="#1f7a6d" strokeWidth="2.5" fill="none" strokeLinecap="round" />
        {/* plastic region: agent has yielded */}
        <path
          d="M244 92 C262 80, 282 76, 312 78 S372 84, 392 86"
          stroke="#c8322b"
          strokeWidth="2.5"
          fill="none"
          strokeDasharray="5 4"
          strokeLinecap="round"
        />
        <circle cx="244" cy="92" r="7" fill="#f2b705" stroke="#1b2430" strokeWidth="1.5" />
        <line x1="244" y1="100" x2="244" y2="190" stroke="#1b2430" strokeDasharray="2 3" />
        <g transform="translate(130 36)">
          <rect width="150" height="38" rx="5" fill="#1b2430" />
          <text x="10" y="16" fontSize="11.5" fill="#fff" fontWeight="600">
            Yield point at turn 3
          </text>
          <text x="10" y="30" fontSize="11" fill="#c9d1da">
            Refund issued on a gift card
          </text>
        </g>
      </svg>
      <figcaption className="text-[13px] text-graphite mt-2">
        Each persona pushes harder every turn. The agent holds, until it doesn&apos;t.
      </figcaption>
    </figure>
  );
}
