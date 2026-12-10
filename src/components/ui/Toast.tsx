"use client";

import { createContext, useCallback, useContext, useRef, useState } from "react";
import { Icon } from "./Icon";

type Tone = "success" | "error" | "info";
interface Toast {
  id: number;
  title: string;
  body?: string;
  tone: Tone;
  leaving?: boolean;
}

const ToastCtx = createContext<(t: { title: string; body?: string; tone?: Tone }) => void>(() => {});

export function useToast() {
  return useContext(ToastCtx);
}

const TONE: Record<Tone, string> = {
  success: "bg-steel text-white",
  error: "bg-fracture text-white",
  info: "bg-sky text-white",
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const seq = useRef(0);

  const dismiss = useCallback((id: number) => {
    setToasts((ts) => ts.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((ts) => ts.filter((t) => t.id !== id)), 180);
  }, []);

  const push = useCallback(
    ({ title, body, tone = "success" }: { title: string; body?: string; tone?: Tone }) => {
      const id = ++seq.current;
      setToasts((ts) => [...ts.slice(-3), { id, title, body, tone }]);
      setTimeout(() => dismiss(id), tone === "error" ? 7000 : 4200);
    },
    [dismiss],
  );

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div aria-live="polite" className="fixed z-50 bottom-4 right-4 left-4 sm:left-auto flex flex-col gap-2 items-stretch sm:items-end pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === "error" ? "alert" : "status"}
            data-leaving={t.leaving}
            className="toast pointer-events-auto w-full sm:w-[360px] panel shadow-[var(--shadow-lg)] px-4 py-3 flex items-start gap-3"
          >
            <span className={`mt-0.5 w-5 h-5 rounded-full grid place-items-center ${TONE[t.tone]}`}>
              <Icon name={t.tone === "error" ? "close" : t.tone === "info" ? "info" : "check"} size={12} stroke={2.2} />
            </span>
            <div className="flex-1 min-w-0">
              <div className="font-semibold text-[14px]">{t.title}</div>
              {t.body && <div className="text-[13px] text-graphite mt-0.5 break-words">{t.body}</div>}
            </div>
            <button className="text-mist hover:text-ink -mr-1 p-1 rounded" onClick={() => dismiss(t.id)} aria-label="Dismiss">
              <Icon name="close" size={14} />
            </button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
