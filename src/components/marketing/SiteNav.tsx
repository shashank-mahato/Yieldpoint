"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Wordmark } from "../Logo";
import { Icon } from "../ui/Icon";

const LINKS = [
  { href: "#how", label: "How it works" },
  { href: "#features", label: "Product" },
  { href: "#why", label: "Why Yieldpoint" },
  { href: "#use-cases", label: "Use cases" },
];

export function SiteNav() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    const raf = requestAnimationFrame(on);
    window.addEventListener("scroll", on, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("scroll", on);
    };
  }, []);

  return (
    <header
      className={`sticky top-0 z-30 transition-[background-color,border-color,box-shadow] duration-300 border-b ${
        scrolled || open ? "bg-paper/92 backdrop-blur-md border-rule" : "bg-transparent border-transparent"
      }`}
    >
      <div className="max-w-[1200px] mx-auto px-5 sm:px-8 h-16 flex items-center gap-8">
        <Link href="/" aria-label="Yieldpoint home" onClick={() => setOpen(false)}>
          <Wordmark />
        </Link>
        <nav className="hidden md:flex items-center gap-1 text-[14px]" aria-label="Sections">
          {LINKS.map((l) => (
            <a key={l.href} href={l.href} className="px-3 py-1.5 rounded-md text-graphite hover:text-ink transition-colors">
              {l.label}
            </a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <a
            href="https://github.com/shashank-mahato/Yieldpoint"
            target="_blank"
            rel="noreferrer"
            className="btn btn-ghost btn-sm hidden sm:inline-flex"
            aria-label="Source on GitHub"
          >
            <Icon name="github" size={17} />
          </a>
          <Link href="/dashboard" className="btn btn-primary btn-sm">
            Open the app
          </Link>
          <button className="btn btn-ghost btn-sm md:hidden -mr-2" onClick={() => setOpen((v) => !v)} aria-expanded={open} aria-label="Menu">
            <Icon name={open ? "close" : "menu"} />
          </button>
        </div>
      </div>
      <div className={`md:hidden grid transition-[grid-template-rows] duration-300 ease-[var(--ease-out)] ${open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"}`}>
        <nav className="overflow-hidden" aria-label="Sections">
          <div className="px-5 pb-4 pt-1 flex flex-col">
            {LINKS.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="py-2.5 text-[15px] border-b border-rule last:border-0">
                {l.label}
              </a>
            ))}
          </div>
        </nav>
      </div>
    </header>
  );
}
