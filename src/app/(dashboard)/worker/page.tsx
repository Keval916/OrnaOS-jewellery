"use client";

import Link from "next/link";
import {
  QrCode,
  ClipboardList,
  Scale,
  ArrowDownToLine,
  ArrowUpFromLine,
  Play,
  CheckCircle2,
  PieChart,
  Camera,
  Wallet,
  Coins,
  Mic,
  ArrowRight,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface WorkerAction {
  label: string;
  sub: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  iconBg: string;
  accentBorder: string;
}

const WORKER_GROUPS: Array<{ title: string; subtitle: string; items: WorkerAction[] }> = [
  {
    title: "Quick Start & Jobs",
    subtitle: "Scan a QR tag, open active work & finish stages",
    items: [
      {
        label: "Scan Job Card",
        sub: "QR / Barcode Lookup",
        href: "/manufacturing/job-cards",
        icon: QrCode,
        iconBg: "bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.28)]",
        accentBorder: "hover:border-indigo-300 border-t-[#4F46E5]",
      },
      {
        label: "My Assigned Jobs",
        sub: "Active Stage Queue",
        href: "/manufacturing/board",
        icon: ClipboardList,
        iconBg: "bg-gradient-to-br from-blue-500 to-blue-600 text-white shadow-[0_4px_12px_rgba(37,99,235,0.25)]",
        accentBorder: "hover:border-blue-300 border-t-blue-500",
      },
      {
        label: "Start Work",
        sub: "Open Production Board",
        href: "/manufacturing/board",
        icon: Play,
        iconBg: "bg-gradient-to-br from-violet-500 to-violet-600 text-white shadow-[0_4px_12px_rgba(124,58,237,0.25)]",
        accentBorder: "hover:border-violet-300 border-t-violet-500",
      },
      {
        label: "Complete Work",
        sub: "Finish & QC Handoff",
        href: "/manufacturing/job-cards",
        icon: CheckCircle2,
        iconBg: "bg-gradient-to-br from-emerald-500 to-emerald-600 text-white shadow-[0_4px_12px_rgba(16,185,129,0.25)]",
        accentBorder: "hover:border-emerald-300 border-t-emerald-500",
      },
    ],
  },
  {
    title: "Gold & Weighing",
    subtitle: "Scale capture, gold issue/return & partial batches",
    items: [
      {
        label: "Record Weight",
        sub: "Orna SmartWeigh Scale",
        href: "/smartweigh",
        icon: Scale,
        iconBg: "bg-gradient-to-br from-[#D2AB62] to-[#B68938] text-white shadow-[0_4px_12px_rgba(200,159,83,0.3)]",
        accentBorder: "hover:border-amber-300 border-t-[#C89F53]",
      },
      {
        label: "Receive Gold",
        sub: "Issue / Vault Inward",
        href: "/manufacturing/karigars",
        icon: ArrowDownToLine,
        iconBg: "bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-[0_4px_12px_rgba(13,148,136,0.25)]",
        accentBorder: "hover:border-teal-300 border-t-teal-500",
      },
      {
        label: "Return Gold",
        sub: "Finished & Scrap Return",
        href: "/manufacturing/karigars",
        icon: ArrowUpFromLine,
        iconBg: "bg-gradient-to-br from-teal-500 to-cyan-600 text-white shadow-[0_4px_12px_rgba(6,182,212,0.25)]",
        accentBorder: "hover:border-cyan-300 border-t-cyan-500",
      },
      {
        label: "Partial Completion",
        sub: "Log Partial Batch Return",
        href: "/manufacturing/job-cards",
        icon: PieChart,
        iconBg: "bg-gradient-to-br from-sky-500 to-sky-600 text-white shadow-[0_4px_12px_rgba(2,132,199,0.25)]",
        accentBorder: "hover:border-sky-300 border-t-sky-500",
      },
    ],
  },
  {
    title: "QC, Balance & Voice AI",
    subtitle: "Photo inspection, worker passbook & voice entry",
    items: [
      {
        label: "Upload Photo",
        sub: "Quality Inspection / QC",
        href: "/vision",
        icon: Camera,
        iconBg: "bg-gradient-to-br from-rose-500 to-rose-600 text-white shadow-[0_4px_12px_rgba(225,29,72,0.25)]",
        accentBorder: "hover:border-rose-300 border-t-rose-500",
      },
      {
        label: "My Labour",
        sub: "Passbook & Settlements",
        href: "/manufacturing/karigars",
        icon: Wallet,
        iconBg: "bg-gradient-to-br from-slate-600 to-slate-800 text-white shadow-[0_4px_12px_rgba(51,65,85,0.25)]",
        accentBorder: "hover:border-slate-300 border-t-slate-600",
      },
      {
        label: "My Gold Balance",
        sub: "Fine-Metal Custody Ledger",
        href: "/manufacturing/intelligence",
        icon: Coins,
        iconBg: "bg-gradient-to-br from-amber-500 to-yellow-600 text-white shadow-[0_4px_12px_rgba(217,119,6,0.28)]",
        accentBorder: "hover:border-amber-300 border-t-amber-500",
      },
      {
        label: "Speak to Orna AI",
        sub: "Gujarati / Hindi / English",
        href: "/ai-center",
        icon: Mic,
        iconBg: "bg-gradient-to-br from-indigo-600 to-purple-700 text-white shadow-[0_4px_12px_rgba(79,70,229,0.3)]",
        accentBorder: "hover:border-indigo-300 border-t-indigo-600",
      },
    ],
  },
];

export default function SmartWorkerModePage() {
  return (
    <div className="space-y-6 animate-soft-in">
      {/* Clean Light Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Smart Worker Mode
            </h1>
            <Badge variant="gold">Touch-Friendly</Badge>
            <Badge variant="success">
              <span className="relative flex h-2 w-2 shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
              </span>
              Kiosk Ready
            </Badge>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            Simplified workshop touchscreen interface with large action buttons for karigars, bench workers &amp; QC staff.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button asChild size="sm">
            <Link href="/manufacturing/job-cards">
              <QrCode className="h-3.5 w-3.5" /> Scan Job QR
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/smartweigh">
              <Scale className="h-3.5 w-3.5 text-[#C9A35C]" /> SmartWeigh
            </Link>
          </Button>
        </div>
      </div>

      {/* Grouped Touch Action Grid */}
      <div className="space-y-6">
        {WORKER_GROUPS.map((group) => (
          <section key={group.title} className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 px-1">
              <h2 className="text-sm font-bold text-slate-900">{group.title}</h2>
              <p className="text-[11px] text-slate-500">{group.subtitle}</p>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
              {group.items.map((a) => {
                const Icon = a.icon;
                return (
                  <Link
                    key={a.label}
                    href={a.href}
                    className={`group relative flex flex-col justify-between rounded-2xl border border-slate-200/80 border-t-[3px] bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03),0_4px_14px_rgba(15,23,42,0.025)] transition-all duration-150 hover:-translate-y-0.5 hover:shadow-[0_10px_28px_rgba(15,23,42,0.08)] active:scale-[0.985] ${a.accentBorder}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        className={`flex h-13 w-13 items-center justify-center rounded-2xl transition-transform duration-150 group-hover:scale-105 ${a.iconBg}`}
                      >
                        <Icon className="h-6.5 w-6.5" />
                      </div>
                      <ArrowRight className="h-4 w-4 text-slate-300 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#4F46E5]" />
                    </div>
                    <div className="mt-4">
                      <p className="text-[15px] font-bold text-slate-900 leading-tight">{a.label}</p>
                      <p className="text-[11.5px] text-slate-500 mt-1">{a.sub}</p>
                    </div>
                  </Link>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
