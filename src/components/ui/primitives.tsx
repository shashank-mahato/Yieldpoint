"use client";

import { useEffect, useLayoutEffect, useRef } from "react";

/* Tooltip: shows on hover and keyboard focus; text is also exposed to screen readers. */
export function Tip({
  text,
  children,
  className = "",
  align = "center",
}: {
  text: string;
  children: React.ReactNode;
  className?: string;
  align?: "center" | "start" | "end";
}) {
  return (
    <span className={`tip-host relative inline-flex ${className}`}>
      {children}
      <span role="tooltip" className="tip" data-align={align}>
        {text}
      </span>
    </span>
  );
}

/* Segmented control with a sliding thumb. */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: { value: T; label: React.ReactNode }[];
  value: T;
  onChange: (v: T) => void;
  label: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLSpanElement>(null);

  // Position the thumb directly on the DOM node: no extra render, no layout flash.
  useLayoutEffect(() => {
    const el = ref.current?.querySelector<HTMLButtonElement>(`button[data-value="${value}"]`);
    const t = thumbRef.current;
    if (el && t) {
      t.style.left = `${el.offsetLeft}px`;
      t.style.width = `${el.offsetWidth}px`;
      t.style.opacity = "1";
    }
  });

  return (
    <div ref={ref} className="seg" role="group" aria-label={label}>
      <span ref={thumbRef} className="seg-thumb" style={{ opacity: 0 }} />
      {options.map((o) => (
        <button key={o.value} type="button" data-value={o.value} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

/* Scroll reveal: adds .is-visible once the element enters the viewport. */
export function Reveal({
  as: Tag = "div",
  delay = 0,
  className = "",
  children,
}: {
  as?: "div" | "section" | "li" | "article" | "figure";
  delay?: number;
  className?: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    <Tag ref={ref as any} className={`reveal ${className}`} style={{ "--d": `${delay}ms` } as React.CSSProperties}>
      {children}
    </Tag>
  );
}

/* Confirmation dialog built on the native <dialog> element (focus trap and Esc for free). */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  busy,
  tone = "danger",
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  busy?: boolean;
  tone?: "danger" | "primary";
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      className="modal"
      onClose={onClose}
      onClick={(e) => e.target === ref.current && !busy && onClose()}
      aria-labelledby="confirm-title"
    >
      <div className="p-6">
        <h2 id="confirm-title" className="heading text-[18px]">
          {title}
        </h2>
        <div className="text-[14px] text-graphite mt-2">{body}</div>
      </div>
      <div className="px-6 py-4 bg-canvas border-t border-rule flex justify-end gap-2 rounded-b-[var(--radius-lg)]">
        <button className="btn btn-secondary btn-sm" onClick={onClose} disabled={busy} autoFocus>
          Cancel
        </button>
        <button className={`btn btn-sm ${tone === "danger" ? "btn-danger" : "btn-primary"}`} onClick={onConfirm} disabled={busy}>
          {busy && <span className="spinner" />}
          {confirmLabel}
        </button>
      </div>
    </dialog>
  );
}
