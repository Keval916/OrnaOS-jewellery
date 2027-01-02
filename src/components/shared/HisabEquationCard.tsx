"use client";

import type { ReactNode } from "react";
import { CheckCircle2, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export type HisabCardTone = "neutral" | "mint" | "gold" | "danger";

export interface HisabPillItem {
  id: string;
  label: string;
  badge?: string;
}

export interface HisabBoxItem {
  label: string;
  value: string;
  sublabel?: string;
  tone?: HisabCardTone;
}

export interface HisabEquationCardProps {
  pills?: HisabPillItem[];
  activePillId?: string;
  onSelectPill?: (id: string) => void;
  title: string;
  subtitle?: string;
  statusLabel?: string;
  statusTone?: "ok" | "warning" | "danger" | "neutral";
  onStatusClick?: () => void;
  statusTitle?: string;
  boxes: [HisabBoxItem, HisabBoxItem, HisabBoxItem, HisabBoxItem];
  proofText?: string;
  proofOk?: boolean;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  extraRight?: ReactNode;
}

const BOX_STYLES: Record<HisabCardTone, string> = {
  neutral: "border-slate-200/90 bg-[#FAF7F2]",
  mint: "border-emerald-200/80 bg-[#ECFDF5]",
  gold: "border-[#C9A35C]/70 bg-[#FDF8EC]",
  danger: "border-red-200 bg-red-50/70",
};

const LABEL_STYLES: Record<HisabCardTone, string> = {
  neutral: "text-slate-600",
  mint: "text-emerald-700",
  gold: "text-[#9A7429]",
  danger: "text-red-700",
};

const VALUE_STYLES: Record<HisabCardTone, string> = {
  neutral: "text-slate-900",
  mint: "text-emerald-950",
  gold: "text-slate-900",
  danger: "text-red-800",
};

const STATUS_STYLES: Record<NonNullable<HisabEquationCardProps["statusTone"]>, string> = {
  ok: "bg-emerald-50 text-emerald-700 border-emerald-200",
  warning: "bg-amber-50 text-amber-800 border-amber-200",
  danger: "bg-red-50 text-red-700 border-red-200",
  neutral: "bg-slate-100 text-slate-700 border-slate-200",
};

export function HisabEquationCard({
  pills,
  activePillId,
  onSelectPill,
  title,
  subtitle,
  statusLabel,
  statusTone = "ok",
  onStatusClick,
  statusTitle,
  boxes,
  proofText,
  proofOk = true,
  actionLabel,
  onAction,
  actionHref,
  extraRight,
}: HisabEquationCardProps) {
  return (
    <div className="space-y-3">
      {pills && pills.length > 0 && onSelectPill && (
        <div className="flex flex-wrap items-center gap-2">
          {pills.map((pill) => {
            const active = pill.id === activePillId;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => onSelectPill(pill.id)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all cursor-pointer ${
                  active
                    ? "border-[#C9A35C] bg-[#FDF8EC] text-[#8A6620] shadow-xs"
                    : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                <span>{pill.label}</span>
                {pill.badge && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                      active ? "bg-[#C9A35C]/20 text-[#7A591B]" : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {pill.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border border-slate-200/90 bg-white p-4 sm:p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="text-base sm:text-lg font-bold tracking-[-0.015em] text-slate-900 truncate">
              {title}
            </h3>
            {subtitle && <p className="text-xs text-slate-500 mt-0.5">{subtitle}</p>}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {statusLabel &&
              (onStatusClick ? (
                <button
                  type="button"
                  onClick={onStatusClick}
                  title={statusTitle || "Click to see exact breakdown & how to fix"}
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold whitespace-nowrap cursor-pointer transition-transform hover:scale-[1.03] ${STATUS_STYLES[statusTone]} ${
                    statusTone === "danger"
                      ? "ring-2 ring-red-400/50 animate-pulse"
                      : statusTone === "warning"
                        ? "ring-2 ring-amber-400/50 animate-pulse"
                        : ""
                  }`}
                >
                  {(statusTone === "warning" || statusTone === "danger") && (
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          statusTone === "danger" ? "bg-red-500" : "bg-amber-500"
                        }`}
                      />
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          statusTone === "danger" ? "bg-red-600" : "bg-amber-600"
                        }`}
                      />
                    </span>
                  )}
                  <span data-no-translate>{statusLabel}</span>
                </button>
              ) : (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-semibold whitespace-nowrap ${STATUS_STYLES[statusTone]} ${
                    statusTone === "danger"
                      ? "ring-2 ring-red-400/50 animate-pulse"
                      : statusTone === "warning"
                        ? "ring-2 ring-amber-400/50 animate-pulse"
                        : ""
                  }`}
                >
                  {(statusTone === "warning" || statusTone === "danger") && (
                    <span className="relative flex h-2 w-2 shrink-0">
                      <span
                        className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${
                          statusTone === "danger" ? "bg-red-500" : "bg-amber-500"
                        }`}
                      />
                      <span
                        className={`relative inline-flex rounded-full h-2 w-2 ${
                          statusTone === "danger" ? "bg-red-600" : "bg-amber-600"
                        }`}
                      />
                    </span>
                  )}
                  <span data-no-translate>{statusLabel}</span>
                </span>
              ))}
            {extraRight}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {boxes.map((box, idx) => {
            const tone = box.tone ?? "neutral";
            return (
              <div
                key={`${box.label}-${idx}`}
                className={`rounded-xl border px-3.5 py-3 transition-colors ${BOX_STYLES[tone]}`}
              >
                <p className={`text-[11px] font-semibold ${LABEL_STYLES[tone]}`}>{box.label}</p>
                <p
                  data-no-translate
                  className={`mt-1 text-lg font-bold tabular-nums tracking-[-0.01em] ${VALUE_STYLES[tone]}`}
                >
                  {box.value}
                </p>
                {box.sublabel && <p className="mt-0.5 text-[10px] text-slate-500 truncate">{box.sublabel}</p>}
              </div>
            );
          })}
        </div>

        {(proofText || actionLabel) && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
            <div className="flex items-center gap-1.5 text-xs text-slate-600">
              {proofText && (
                <>
                  {proofOk ? (
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                  )}
                  <span>{proofText}</span>
                </>
              )}
            </div>
            {actionLabel &&
              (actionHref ? (
                <Button asChild size="sm">
                  <a href={actionHref} target="_blank" rel="noreferrer">
                    {actionLabel}
                  </a>
                </Button>
              ) : (
                <Button type="button" size="sm" onClick={onAction}>
                  {actionLabel}
                </Button>
              ))}
          </div>
        )}
      </div>
    </div>
  );
}
