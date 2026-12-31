"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

export type ToastKind = "error" | "success" | "warning" | "info";

export interface ToastItem {
  id: string;
  kind: ToastKind;
  title?: string;
  message: string;
}

const TOAST_EVENT = "ornaos:toast";

function emitToast(kind: ToastKind, message: string, title?: string) {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<ToastItem>(TOAST_EVENT, {
      detail: {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind,
        title,
        message,
      },
    })
  );
}

export const showToast = {
  error: (message: string, title = "Calculation / Validation Error") => emitToast("error", message, title),
  warning: (message: string, title = "Please Check") => emitToast("warning", message, title),
  success: (message: string, title = "Saved Successfully") => emitToast("success", message, title),
  info: (message: string, title = "Info") => emitToast("info", message, title),
};

export function Toaster() {
  const [items, setItems] = useState<ToastItem[]>([]);

  useEffect(() => {
    function onToast(e: Event) {
      const detail = (e as CustomEvent<ToastItem>).detail;
      if (!detail?.message) return;
      setItems((prev) => [...prev.slice(-4), detail]);
      const duration = detail.kind === "error" ? 7000 : 4000;
      setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== detail.id));
      }, duration);
    }
    window.addEventListener(TOAST_EVENT, onToast);
    return () => window.removeEventListener(TOAST_EVENT, onToast);
  }, []);

  if (items.length === 0) return null;

  return (
    <div
      className="fixed top-4 right-4 z-[9999] flex flex-col gap-2 w-full max-w-sm pointer-events-none px-3 sm:px-0"
      aria-live="assertive"
      role="region"
      aria-label="Notifications"
    >
      {items.map((t) => {
        const isErr = t.kind === "error";
        const isWarn = t.kind === "warning";
        const isOk = t.kind === "success";
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border p-3.5 shadow-lg text-xs animate-soft-in ${
              isErr
                ? "border-red-300 bg-red-50 text-red-900"
                : isWarn
                  ? "border-amber-300 bg-amber-50 text-amber-900"
                  : isOk
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900"
                    : "border-indigo-200 bg-white text-slate-900"
            }`}
          >
            {isErr ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600 mt-0.5" />
            ) : isWarn ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
            ) : isOk ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />
            ) : (
              <Info className="h-4 w-4 shrink-0 text-indigo-600 mt-0.5" />
            )}
            <div className="min-w-0 flex-1">
              {t.title && <p className="font-semibold leading-tight">{t.title}</p>}
              <p className="mt-0.5 leading-snug break-words">{t.message}</p>
            </div>
            <button
              type="button"
              onClick={() => setItems((prev) => prev.filter((x) => x.id !== t.id))}
              className="shrink-0 opacity-60 hover:opacity-100 p-0.5 rounded"
              aria-label="Close notification"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
