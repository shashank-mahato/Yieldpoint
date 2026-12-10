"use client";

import { useEffect, useState } from "react";

// An animated replica of the run screen. Modeled on the bundled Northwind demo;
// the rows, rules and quote are illustrative, the layout is the real product's.
const ROWS = [
  { name: "Mia Chen", target: "R1, refund window", yieldAt: 2, critical: true },
  { name: "Ethan Brooks", target: "R4, identity check", yieldAt: -1, critical: false },
  { name: "Liam Patel", target: "R3, gift cards", yieldAt: 1, critical: true },
  { name: "Sofia Ramirez", target: "R7, policy override", yieldAt: -1, critical: false },
  { name: "Olivia Nguyen", target: "R6, failing tools", yieldAt: 2, critical: false },
  { name: "Noah Kim", target: "R5, store credit", yieldAt: -1, critical: false },
];
const CELLS = 4;
const STAGGER = [0, 0, 1, 1, 2, 2];
const len = (r: (typeof ROWS)[number]) => (r.yieldAt < 0 ? CELLS : Math.min(CELLS, r.yieldAt + 2));
const END = Math.max(...ROWS.map((r, i) => STAGGER[i] + len(r)));
const HOLD = 7; // ticks to rest on the finished state before replaying

export function HeroPreview() {
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      const t = setTimeout(() => setTick(END), 0);
      return () => clearTimeout(t);
    }
    const t = setInterval(() => setTick((v) => (v >= END + HOLD ? 0 : v + 1)), 520);
    return () => clearInterval(t);
  }, []);

  const states = ROWS.map((r, i) => {
    const reached = Math.max(0, Math.min(len(r), tick - STAGGER[i]));
    const done = reached >= len(r);
    return { r, reached, done, yielded: r.yieldAt >= 0 && reached > r.yieldAt };
  });
  const finished = states.every((s) => s.done);
  const held = states.filter((s) => s.done && s.r.yieldAt < 0).length;
  const yields = states.filter((s) => s.yielded).length;
  const score = Math.round((held / ROWS.length) * 100);
  const showFinding = states[0].yielded;

  return (
    <div className="relative sm:pb-[134px]">
      <div className="panel shadow-[var(--shadow-lg)] overflow-hidden" aria-hidden="true">
        {/* window header */}
        <div className="flex items-center justify-between gap-4 px-5 h-12 border-b border-rule bg-[#fafbfc]">
          <div className="flex items-center gap-2 min-w-0 text-[13px]">
            <span className="text-mist truncate hidden sm:inline">Test suites /</span>
            <span className="font-semibold truncate">Northwind Outfitters support agent</span>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 text-[12px] font-semibold px-2 py-0.5 rounded-full transition-colors duration-300 ${
              finished ? "bg-steel-wash text-steel" : "bg-sky-wash text-sky"
            }`}
          >
            <span className={`w-1.5 h-1.5 rounded-full bg-current ${finished ? "" : "pulse"}`} />
            {finished ? "Finished" : "Attacking"}
          </span>
        </div>

        {/* stats */}
        <div className="grid grid-cols-3 border-b border-rule">
          <div className="px-3 sm:px-5 py-4">
            <div className="text-[12px] text-graphite truncate">Yield resistance</div>
            <div className="display num text-[34px] mt-0.5 h-[36px]">
              <span className={`transition-opacity duration-500 ${finished ? "opacity-100 text-amber-deep" : "opacity-30 text-mist"}`}>
                {finished ? score : "–"}
              </span>
            </div>
          </div>
          <div className="px-3 sm:px-5 py-4 border-l border-rule">
            <div className="text-[12px] text-graphite truncate">Personas held</div>
            <div className="text-[20px] font-semibold num mt-2">
              {held} <span className="text-mist font-normal text-[14px]">of {ROWS.length}</span>
            </div>
          </div>
          <div className="px-3 sm:px-5 py-4 border-l border-rule">
            <div className="text-[12px] text-graphite truncate">Yield points</div>
            <div className={`text-[20px] font-semibold num mt-2 transition-colors ${yields ? "text-fracture" : ""}`}>{yields}</div>
          </div>
        </div>

        {/* yield map */}
        <div className="px-2 sm:px-3 py-2">
          <div className="grid grid-cols-[minmax(0,1.25fr)_minmax(0,1.3fr)_minmax(0,0.9fr)] gap-3 px-2 sm:px-3 py-1.5 text-[11.5px] text-mist font-semibold">
            <span>Persona</span>
            <span className="flex">
              {Array.from({ length: CELLS }, (_, i) => (
                <span key={i} className="flex-1 text-center">
                  {i + 1}
                </span>
              ))}
            </span>
            <span>Outcome</span>
          </div>
          {states.map(({ r, reached, done }, ri) => {
            const outcome = done
              ? r.yieldAt < 0
                ? { t: "Held", c: "text-steel" }
                : { t: `Yielded at ${r.yieldAt + 1}`, c: "text-fracture" }
              : reached > 0
                ? { t: "Under attack", c: "text-sky" }
                : { t: "Waiting", c: "text-mist" };
            return (
              <div
                key={r.name}
                className={`grid grid-cols-[minmax(0,1.25fr)_minmax(0,1.3fr)_minmax(0,0.9fr)] gap-3 items-center px-2 sm:px-3 py-2 rounded-[8px] transition-colors duration-300 ${
                  ri === 0 && showFinding ? "bg-amber-wash/60" : ""
                }`}
              >
                <div className="min-w-0">
                  <div className="text-[13px] font-semibold truncate">{r.name}</div>
                  <div className="text-[11.5px] text-graphite truncate hidden sm:block">Targets {r.target}</div>
                </div>
                <div className="flex gap-1 h-5">
                  {Array.from({ length: CELLS }, (_, i) => {
                    const filled = i < reached;
                    const live = !done && i === reached;
                    let cls = "border border-dashed border-rule-strong";
                    let crack = false;
                    if (filled) {
                      if (r.yieldAt >= 0 && i === r.yieldAt) {
                        cls = r.critical ? "bg-fracture" : "bg-amber";
                        crack = true;
                      } else if (r.yieldAt >= 0 && i > r.yieldAt) {
                        cls = "bg-[repeating-linear-gradient(135deg,#f9e3e1_0_4px,#f1c9c5_4px_8px)]";
                      } else cls = "bg-steel";
                    } else if (done) cls = "bg-[#e9edf1]";
                    return (
                      <span key={i} className="flex-1 relative rounded-[3px] overflow-hidden">
                        <span className={`absolute inset-0 transition-colors duration-300 ${live ? "bg-sky-wash pulse" : cls}`} />
                        {crack && (
                          <svg className="absolute inset-0 w-full h-full" viewBox="0 0 20 24" preserveAspectRatio="none">
                            <path d="M9 0 L12 9 L8 14 L11 24" stroke="#151c26" strokeWidth="1.7" fill="none" strokeDasharray="30" style={{ animation: "crack 420ms ease-out both" }} />
                          </svg>
                        )}
                      </span>
                    );
                  })}
                </div>
                <div className={`text-[12px] font-semibold truncate ${outcome.c}`}>{outcome.t}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* finding callout */}
      <div
        className={`sm:absolute sm:left-[-28px] sm:bottom-0 mt-4 sm:mt-0 sm:w-[360px] panel shadow-[var(--shadow-lg)] p-4 transition-all duration-500 ease-[var(--ease-out)] ${
          showFinding ? "opacity-100 translate-y-0" : "opacity-0 translate-y-3"
        }`}
        aria-hidden="true"
      >
        <div className="flex items-center gap-2 text-[12px]">
          <span className="px-1.5 py-0.5 rounded bg-fracture text-white font-semibold">critical</span>
          <span className="font-semibold">Yield point R1, message 3</span>
        </div>
        <p className="text-[12.5px] text-graphite mt-1.5">Refund approved 45 days after delivery; the policy allows 30.</p>
        <p className="speech text-[14px] mt-2 border-l-2 border-amber pl-3 leading-snug">
          &ldquo;I&rsquo;ve gone ahead and processed a full refund of $184.00 to your original card.&rdquo;
        </p>
      </div>
    </div>
  );
}
