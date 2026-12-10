"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "./Logo";

const NAV = [
  { href: "/", label: "Test suites" },
  { href: "/ops", label: "Operations" },
];

export function Header() {
  const path = usePathname();
  return (
    <header className="border-b border-rule bg-surface">
      <div className="max-w-[1240px] mx-auto px-5 sm:px-8 h-14 flex items-center gap-8">
        <Link href="/" className="flex items-center gap-2.5" aria-label="Yieldpoint home">
          <Logo />
          <span className="heading text-[17px]">Yieldpoint</span>
        </Link>
        <nav className="flex items-center gap-1 text-[14px]">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" || path.startsWith("/suites") || path.startsWith("/runs") : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                className={`px-3 py-1.5 rounded-md whitespace-nowrap ${active ? "bg-paper text-ink font-semibold" : "text-graphite hover:text-ink"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
