"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { scoreTone } from "../bits";
import { Wordmark } from "../Logo";
import { Icon, type IconName } from "../ui/Icon";

const REPO = "https://github.com/shashank-mahato/Yieldpoint";

const NAV: { href: string; label: string; icon: IconName; match: (p: string) => boolean }[] = [
  { href: "/dashboard", label: "Overview", icon: "overview", match: (p) => p === "/dashboard" || p.startsWith("/runs") },
  { href: "/suites/new", label: "New suite", icon: "plus", match: (p) => p === "/suites/new" },
  { href: "/ops", label: "Operations", icon: "pulse", match: (p) => p.startsWith("/ops") },
];

interface SuiteLink {
  id: string;
  name: string;
  last_run: { status: string; score: number | null } | null;
}

function useShellData(path: string) {
  const [suites, setSuites] = useState<SuiteLink[] | null>(null);
  const [health, setHealth] = useState<"ok" | "degraded" | "unknown">("unknown");
  const load = useCallback(async () => {
    try {
      const r = await fetch("/api/suites", { cache: "no-store" });
      if (r.ok) setSuites(((await r.json()) as { suites: SuiteLink[] }).suites);
    } catch {
      /* the sidebar list is a convenience; pages report their own errors */
    }
    try {
      const h = await fetch("/api/health", { cache: "no-store" });
      const body = h.ok ? ((await h.json()) as { status?: string }) : null;
      setHealth(body?.status === "ok" ? "ok" : "degraded");
    } catch {
      setHealth("degraded");
    }
  }, []);
  useEffect(() => {
    const t = setTimeout(load, 0);
    return () => clearTimeout(t);
  }, [load, path]);
  return { suites, health };
}

function Sidebar({ path, onNavigate }: { path: string; onNavigate?: () => void }) {
  const { suites, health } = useShellData(path);
  const navRef = useRef<HTMLUListElement>(null);
  const indRef = useRef<HTMLSpanElement>(null);

  // Slide the active-item indicator to whichever link is current.
  useLayoutEffect(() => {
    const active = navRef.current?.querySelector<HTMLElement>("[aria-current='page']");
    const ind = indRef.current;
    if (!ind) return;
    if (!active) {
      ind.style.opacity = "0";
      return;
    }
    ind.style.opacity = "1";
    ind.style.transform = `translateY(${active.offsetTop}px)`;
    ind.style.height = `${active.offsetHeight}px`;
  });

  const link = (href: string, active: boolean, children: React.ReactNode, key?: string) => (
    <li key={key ?? href}>
      <Link
        href={href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`relative z-10 flex items-center gap-2.5 h-9 px-2.5 rounded-[7px] text-[14px] transition-colors duration-150 ${
          active ? "text-ink font-semibold" : "text-graphite hover:text-ink hover:bg-ink/[0.04]"
        }`}
      >
        {children}
      </Link>
    </li>
  );

  return (
    <div className="flex flex-col h-full">
      <div className="h-16 flex items-center px-5">
        <Link href="/" onClick={onNavigate} aria-label="Yieldpoint home">
          <Wordmark />
        </Link>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-4" aria-label="Application">
        <ul ref={navRef} className="relative space-y-0.5">
          <span
            ref={indRef}
            aria-hidden
            className="absolute left-0 right-0 top-0 rounded-[7px] bg-surface border border-rule shadow-[var(--shadow-xs)] transition-[transform,height,opacity] duration-300 ease-[var(--ease-out)] opacity-0"
          />
          {NAV.map((n) =>
            link(
              n.href,
              n.match(path),
              <>
                <Icon name={n.icon} size={17} />
                {n.label}
              </>,
            ),
          )}
          <li className="pt-6 pb-1.5 px-2.5 text-[12.5px] font-semibold text-mist">Suites</li>
          {suites === null && (
            <li className="px-2.5 space-y-2 py-1">
              <span className="skeleton block h-4 w-3/4" />
              <span className="skeleton block h-4 w-1/2" />
            </li>
          )}
          {suites?.length === 0 && <li className="px-2.5 text-[13px] text-mist">No suites yet</li>}
          {suites?.slice(0, 12).map((s) =>
            link(
              `/suites/${s.id}`,
              path === `/suites/${s.id}`,
              <>
                <span className="flex-1 truncate">{s.name}</span>
                <span className={`text-[12.5px] num font-semibold ${scoreTone(s.last_run?.score)}`}>
                  {s.last_run?.score ?? (s.last_run ? "…" : "")}
                </span>
              </>,
              s.id,
            ),
          )}
        </ul>
      </nav>
      <div className="border-t border-rule px-3 py-3 space-y-0.5">
        <Link
          href="/ops"
          onClick={onNavigate}
          className="flex items-center gap-2.5 h-9 px-2.5 rounded-[7px] text-[13.5px] text-graphite hover:text-ink hover:bg-ink/[0.04]"
        >
          <span className="w-[17px] grid place-items-center">
            <span
              className={`w-2 h-2 rounded-full ${health === "ok" ? "bg-steel" : health === "degraded" ? "bg-fracture" : "bg-rule-strong pulse"}`}
            />
          </span>
          {health === "ok" ? "All systems ready" : health === "degraded" ? "Deployment degraded" : "Checking health"}
        </Link>
        <a
          href={REPO}
          target="_blank"
          rel="noreferrer"
          className="flex items-center gap-2.5 h-9 px-2.5 rounded-[7px] text-[13.5px] text-graphite hover:text-ink hover:bg-ink/[0.04]"
        >
          <Icon name="github" size={17} />
          Source on GitHub
        </a>
      </div>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="min-h-screen bg-canvas lg:grid lg:grid-cols-[248px_minmax(0,1fr)]">
      <aside className="hidden lg:block sticky top-0 h-screen border-r border-rule bg-paper/70">
        <Sidebar path={path} />
      </aside>

      {/* Mobile and tablet: top bar plus a slide-in drawer. */}
      <div className="lg:hidden sticky top-0 z-30 h-14 px-4 flex items-center justify-between border-b border-rule bg-paper/95 backdrop-blur-sm">
        <Link href="/" aria-label="Yieldpoint home">
          <Wordmark size={22} />
        </Link>
        <button className="btn btn-ghost btn-sm -mr-2" onClick={() => setOpen(true)} aria-label="Open navigation" aria-expanded={open}>
          <Icon name="menu" />
        </button>
      </div>
      <div className={`lg:hidden fixed inset-0 z-40 ${open ? "" : "pointer-events-none"}`} aria-hidden={!open}>
        <div
          className={`absolute inset-0 bg-ink/35 transition-opacity duration-300 ${open ? "opacity-100" : "opacity-0"}`}
          onClick={() => setOpen(false)}
        />
        <div
          className={`absolute inset-y-0 left-0 w-[280px] max-w-[85vw] bg-paper shadow-[var(--shadow-lg)] transition-transform duration-300 ease-[var(--ease-out)] ${
            open ? "translate-x-0" : "-translate-x-full"
          }`}
          role="dialog"
          aria-label="Navigation"
        >
          <button className="absolute right-3 top-4 btn btn-ghost btn-sm" onClick={() => setOpen(false)} aria-label="Close navigation">
            <Icon name="close" />
          </button>
          {open && <Sidebar path={path} onNavigate={() => setOpen(false)} />}
        </div>
      </div>

      <main className="min-w-0 px-5 sm:px-8 lg:px-10 pt-8 lg:pt-10 pb-24 max-w-[1280px] w-full mx-auto">{children}</main>
    </div>
  );
}
