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
} from "lucide-react";
import { Badge } from "@/components/ui/badge";

const WORKER_ACTIONS = [
  { label: "Scan Job Card", sub: "QR / Barcode Lookup", href: "/manufacturing/job-cards", icon: QrCode, color: "bg-indigo-600 text-white" },
  { label: "My Assigned Jobs", sub: "Active Stage Queue", href: "/manufacturing/board", icon: ClipboardList, color: "bg-blue-600 text-white" },
  { label: "Record Weight", sub: "Orna SmartWeigh Scale", href: "/smartweigh", icon: Scale, color: "bg-amber-600 text-white" },
  { label: "Receive Gold", sub: "Issue / Vault Inward", href: "/manufacturing/karigars", icon: ArrowDownToLine, color: "bg-emerald-600 text-white" },
  { label: "Return Gold", sub: "Finished & Scrap Return", href: "/manufacturing/karigars", icon: ArrowUpFromLine, color: "bg-teal-600 text-white" },
  { label: "Start Work", sub: "Open Production Board", href: "/manufacturing/board", icon: Play, color: "bg-violet-600 text-white" },
  { label: "Complete Work", sub: "Finish & QC Handoff", href: "/manufacturing/job-cards", icon: CheckCircle2, color: "bg-green-600 text-white" },
  { label: "Partial Completion", sub: "Log Partial Batch Return", href: "/manufacturing/job-cards", icon: PieChart, color: "bg-cyan-600 text-white" },
  { label: "Upload Photo", sub: "Quality Inspection / QC", href: "/vision", icon: Camera, color: "bg-rose-600 text-white" },
  { label: "My Labour", sub: "Passbook & Settlements", href: "/manufacturing/karigars", icon: Wallet, color: "bg-slate-700 text-white" },
  { label: "My Gold Balance", sub: "Fine-Metal Custody Ledger", href: "/manufacturing/intelligence", icon: Coins, color: "bg-yellow-600 text-white" },
  { label: "Speak to Orna AI", sub: "Gujarati / Hindi / English", href: "/ai-center", icon: Mic, color: "bg-indigo-700 text-white" },
];

export default function SmartWorkerModePage() {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-slate-900">Smart Worker Mode</h1>
            <Badge variant="gold">Touch-Friendly</Badge>
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Simplified workshop kiosk interface with large action buttons for karigars, bench workers &amp; QC staff.
          </p>
        </div>
        <Badge variant="secondary">Manual + SmartWeigh + Voice Ready</Badge>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {WORKER_ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <Link
              key={a.label}
              href={a.href}
              className="group flex flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-2xs transition-all hover:border-[#4F46E5] hover:shadow-md active:scale-[0.98]"
            >
              <div className={`flex h-16 w-16 items-center justify-center rounded-2xl ${a.color} shadow-sm mb-3 transition-transform group-hover:scale-105`}>
                <Icon className="h-8 w-8" />
              </div>
              <p className="text-base font-bold text-slate-900">{a.label}</p>
              <p className="text-xs text-slate-500 mt-0.5">{a.sub}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
