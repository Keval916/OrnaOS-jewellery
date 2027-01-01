"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  TrendingUp,
  Gem,
  Factory,
  Scale,
  AlertTriangle,
  Sparkles,
  ShoppingBag,
  QrCode,
  ArrowUpRight,
  Palette,
  Camera,
  Calculator,
  Box,
  ImagePlus,
  Hammer,
  ClipboardList,
  Recycle,
  Mic,
  Users,
  BarChart3,
  ShieldCheck,
  Monitor,
  DatabaseBackup,
  Crown,
} from "lucide-react";
import { POWERFUL_FEATURES, type OrnaFeatureItem } from "@/lib/features/catalog";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  ComposedChart,
  Area,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Cell,
  Legend,
} from "recharts";

interface DashboardData {
  company: {
    name: string;
    enableShowroom: boolean;
    enableManufacturing: boolean;
    canUseCadDesign?: boolean;
    aiEnabled: boolean;
    isDemo: boolean;
  };
  kpis: {
    todaysSalesINR: string;
    todaysSalesCount: number;
    inStockCount: number;
    lowStockCount: number;
    activeJobCards: number;
    karigarGoldFineG: string;
    karigarIssuedGrossG?: string;
    openAlerts: number;
    pendingConfirmations: number;
    totalQueueCount?: number;
  };
  rates: Array<{ purityLabel: string; ratePerGram: string; metalType: string }>;
  salesRange?: "7d" | "1m" | "3m" | "6m" | "1y";
  rangeTotalRevenue?: number;
  salesChart: Array<{ date: string; amount: number; invoices?: number; cumulative?: number }>;
  karigarChart?: Array<{ name: string; fullName: string; issuedGoldG: number; ledgerFineG: number; activeJobs: number }>;
  stageChart?: Array<{ stage: string; jobs: number; goldG: number }>;
  aiMonitor?: {
    healthScore: number;
    totalIssues: number;
    criticalCount: number;
    autoFixableCount: number;
    summary: string;
    topIssues: Array<{ id: string; title: string; severity: string; category: string; actionUrl: string }>;
  } | null;
  alerts: Array<{ id: string; title: string; severity: string; actionUrl: string | null }>;
  recommendations: Array<{ id: string; title: string; reason: string; actionUrl: string | null }>;
  recentJobs: Array<{
    jobCardNo: string;
    currentStage: string;
    karigarName: string;
    issuedGoldG: string;
    dueDate: string;
  }>;
}

export default function ExecutiveDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [syncingRate, setSyncingRate] = useState(false);
  const [salesRange, setSalesRange] = useState<"7d" | "1m" | "3m" | "6m" | "1y">("7d");

  async function loadDashboard(range = salesRange) {
    const r = await fetch(`/api/dashboard?range=${range}`);
    if (r.ok) setData(await r.json());
  }

  useEffect(() => {
    loadDashboard(salesRange).finally(() => setLoading(false));
  }, [salesRange]);

  async function syncAhmedabadRates() {
    setSyncingRate(true);
    try {
      const r = await fetch("/api/rates/ahmedabad-live", { method: "POST" });
      if (r.ok) await loadDashboard();
    } finally {
      setSyncingRate(false);
    }
  }

  if (loading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-64 rounded-lg bg-slate-200 animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 rounded-xl bg-white border border-slate-200 animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-soft-in">
      {/* Refined Light Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">{data.company.name}</h1>
            {data.company.isDemo && <Badge variant="gold">Demo Workspace</Badge>}
          </div>
          <p className="text-xs text-slate-500 mt-1">
            AI-first jewellery showroom &amp; workshop operating system • Powered by Nexovio Digital Solutions
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {data.company.enableShowroom && (
            <Button asChild size="sm">
              <Link href="/showroom/pos">
                <ShoppingBag className="h-3.5 w-3.5" /> Open POS Billing
              </Link>
            </Button>
          )}
          {data.company.enableManufacturing && (
            <>
              {data.company.canUseCadDesign && (
                <Button asChild variant="outline" size="sm">
                  <Link href="/manufacturing/designs">
                    <Palette className="h-3.5 w-3.5 text-[#C9A35C]" /> 3D CAD Studio
                  </Link>
                </Button>
              )}
              <Button asChild variant="outline" size="sm">
                <Link href="/manufacturing/intelligence">
                  <Calculator className="h-3.5 w-3.5 text-[#4F46E5]" /> Gold &amp; Profit Hub
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/manufacturing/board">
                  <QrCode className="h-3.5 w-3.5" /> Production Board
                </Link>
              </Button>
            </>
          )}
          {(data.company.enableShowroom || data.company.enableManufacturing) && (
            <Button asChild variant="outline" size="sm">
              <Link href="/vision">
                <Camera className="h-3.5 w-3.5 text-emerald-600" /> Vision QC
              </Link>
            </Button>
          )}
        </div>
      </div>

      {/* Live Gold & Silver Rate Strip */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-[#C89F53]/35 bg-gradient-to-r from-[#FBF6EB] via-white to-[#FBF6EB] px-4 py-3 shadow-[0_2px_10px_rgba(200,159,83,0.08)]">
        <span className="text-xs font-bold text-[#8E6822] flex items-center gap-2 mr-1">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          <TrendingUp className="h-4 w-4" /> Live Bullion Rates:
        </span>
        {data.rates.map((r) => (
          <div key={r.purityLabel} className="rounded-xl bg-white border border-[#C89F53]/25 px-3 py-1.5 text-xs shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
            <span className="text-slate-500 font-medium">{r.purityLabel}:</span>{" "}
            <span className="font-bold text-slate-900 tabular-nums">₹{Number(r.ratePerGram).toLocaleString("en-IN")}/g</span>
          </div>
        ))}
        <div className="ml-auto flex items-center gap-2.5">
          <Button size="sm" variant="outline" onClick={syncAhmedabadRates} disabled={syncingRate} className="h-8 text-[11px] bg-white">
            {syncingRate ? "Syncing..." : "Sync Ahmedabad Live"}
          </Button>
          <Link href="/rates" className="text-xs font-semibold text-[#4338CA] hover:underline">
            Update Rates →
          </Link>
        </div>
      </div>

      {/* Elevated KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5] hover:shadow-[0_8px_24px_rgba(79,70,229,0.09)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Today&apos;s Sales</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                <ShoppingBag className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              ₹{Number(data.kpis.todaysSalesINR).toLocaleString("en-IN")}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-slate-500">{data.kpis.todaysSalesCount} invoice(s) today</p>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53] hover:shadow-[0_8px_24px_rgba(200,159,83,0.12)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Showroom Inventory</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBF6EB] text-[#9A7127]">
                <Gem className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">{data.kpis.inStockCount}</p>
            <p className="mt-1.5 text-[11px] font-semibold text-amber-700">{data.kpis.lowStockCount} item(s) low stock</p>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-emerald-500 hover:shadow-[0_8px_24px_rgba(16,185,129,0.1)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Active Job Cards</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Factory className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">{data.kpis.activeJobCards}</p>
            <p className="mt-1.5 text-[11px] text-slate-500">
              Fine: <span className="font-semibold text-slate-800">{Number(data.kpis.karigarGoldFineG).toFixed(3)}g</span>
              {data.kpis.karigarIssuedGrossG && Number(data.kpis.karigarIssuedGrossG) > 0 && (
                <> • Issued: <span className="font-medium text-slate-700">{Number(data.kpis.karigarIssuedGrossG).toFixed(2)}g</span></>
              )}{" "}
              (≈ ₹
              {Math.round(
                Number(data.kpis.karigarGoldFineG) *
                Number(data.rates.find((r) => r.purityLabel === "24K (999)")?.ratePerGram ?? 7850)
              ).toLocaleString("en-IN")}
              )
            </p>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-amber-500 hover:shadow-[0_8px_24px_rgba(245,158,11,0.12)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                {data.company.aiEnabled && data.aiMonitor ? "AI & Alerts Queue" : "Pending Alerts"}
              </span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <AlertTriangle className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {data.company.aiEnabled && data.aiMonitor
                ? (data.kpis.totalQueueCount ?? (data.kpis.openAlerts + data.kpis.pendingConfirmations))
                : data.kpis.openAlerts}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#4338CA]">
              {data.company.aiEnabled && data.aiMonitor ? (
                <Link href="/ai-center" className="hover:underline">
                  {data.kpis.openAlerts} alert(s) • {data.kpis.pendingConfirmations} pending confirmation(s) →
                </Link>
              ) : (
                <span className="text-slate-500 font-medium">{data.kpis.openAlerts} open alert(s)</span>
              )}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts + 24/7 AI Gold Monitor (only shown when AI Control Center is assigned & enabled) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className={data.company.aiEnabled && data.aiMonitor ? "lg:col-span-2" : "lg:col-span-3"}>
          <CardHeader>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <span>Sales Revenue &amp; Cumulative Trend (INR)</span>
                  <Badge variant="gold" className="text-[11px] tabular-nums">
                    ₹{(data.rangeTotalRevenue ?? 0).toLocaleString("en-IN")}
                  </Badge>
                </CardTitle>
                <CardDescription>
                  {{
                    "7d": "Last 7 Days",
                    "1m": "Last 30 Days (Monthly)",
                    "3m": "Last 3 Months (Weekly)",
                    "6m": "Last 6 Months",
                    "1y": "Last 12 Months (Yearly)",
                  }[salesRange]} • Indigo area (period) vs champagne gold line (cumulative)
                </CardDescription>
              </div>
              <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1">
                {([
                  ["7d", "7 Days"],
                  ["1m", "Monthly"],
                  ["3m", "3 Months"],
                  ["6m", "6 Months"],
                  ["1y", "Yearly"],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setSalesRange(key)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer ${salesRange === key
                        ? "bg-[#4F46E5] text-white shadow-2xs"
                        : "text-slate-600 hover:bg-white hover:text-slate-900"
                      }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </CardHeader>
          <CardContent className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={data.salesChart}>
                <defs>
                  <linearGradient id="ornaSalesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#4F46E5" stopOpacity={0.35} />
                    <stop offset="95%" stopColor="#4F46E5" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area type="monotone" dataKey="amount" name="Daily Sales (₹)" stroke="#4F46E5" strokeWidth={2.5} fill="url(#ornaSalesGrad)" />
                <Line type="monotone" dataKey="cumulative" name="Cumulative (₹)" stroke="#C9A35C" strokeWidth={2.5} dot={{ r: 3 }} />
              </ComposedChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {data.company.aiEnabled && data.aiMonitor && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4 text-[#C9A35C]" />
                24/7 AI Gold Monitor
              </span>
              <Badge variant={data.aiMonitor.healthScore >= 85 ? "success" : "warning"}>
                {data.aiMonitor.healthScore}/100
              </Badge>
            </CardTitle>
            <CardDescription>Continuous ledger, worker &amp; overdue checks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
              <div className="rounded-lg bg-slate-50 border border-slate-200 py-1.5">
                <p className="text-slate-500">Issues</p>
                <p className="font-bold text-slate-900 tabular-nums">{data.aiMonitor.totalIssues}</p>
              </div>
              <div className="rounded-lg bg-emerald-50 border border-emerald-200 py-1.5">
                <p className="text-emerald-700">Auto-Fix</p>
                <p className="font-bold text-emerald-900 tabular-nums">{data.aiMonitor.autoFixableCount}</p>
              </div>
              <div className="rounded-lg bg-amber-50 border border-amber-200 py-1.5">
                <p className="text-amber-700">Critical</p>
                <p className="font-bold text-amber-900 tabular-nums">{data.aiMonitor.criticalCount}</p>
              </div>
            </div>
            {(data.aiMonitor?.topIssues ?? []).map((i) => (
              <Link
                key={i.id}
                href={i.actionUrl || "/ai-center"}
                className={`block rounded-lg border p-2.5 text-xs ${i.severity === "CRITICAL"
                  ? "border-red-200 bg-red-50/60 hover:bg-red-50"
                  : i.severity === "WARNING"
                    ? "border-amber-200 bg-amber-50/60 hover:bg-amber-50"
                    : "border-indigo-200 bg-indigo-50/50 hover:bg-indigo-50"
                  }`}
              >
                <div className="flex items-center justify-between font-medium text-slate-900">
                  <span className="truncate">{i.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                </div>
              </Link>
            ))}
            {data.aiMonitor.topIssues.length === 0 &&
              data.alerts.slice(0, 3).map((a) => (
                <Link
                  key={a.id}
                  href={a.actionUrl || "/ai-center"}
                  className="block rounded-lg border border-amber-200/80 bg-amber-50/50 p-2.5 text-xs hover:bg-amber-50"
                >
                  <div className="flex items-center justify-between font-medium text-slate-900">
                    <span className="truncate">{a.title}</span>
                    <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                  </div>
                </Link>
              ))}
            <Button asChild size="sm" variant="outline" className="w-full">
              <Link href="/ai-center">Open AI Issue Resolver →</Link>
            </Button>
          </CardContent>
        </Card>
        )}
      </div>

      {/* Karigar Gold Distribution & Production Stage Charts */}
      {data.company.enableManufacturing && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>Karigar Gold Custody (Grams)</CardTitle>
              <CardDescription>Real issued gold &amp; ledger exposure across active karigars</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.karigarChart ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="issuedGoldG" name="Issued Gold (g)" fill="#C9A35C" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="ledgerFineG" name="Ledger Fine (g)" fill="#4F46E5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Workshop Pipeline by Stage</CardTitle>
              <CardDescription>Live active job cards &amp; gold weight moving between stages</CardDescription>
            </CardHeader>
            <CardContent className="h-60">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.stageChart ?? []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis dataKey="stage" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="goldG" name="Gold in Stage (g)" radius={[6, 6, 0, 0]}>
                    {(data.stageChart ?? []).map((_, idx) => (
                      <Cell key={idx} fill={["#4F46E5", "#C9A35C", "#10B981", "#0EA5E9", "#F59E0B"][idx % 5]} />
                    ))}
                  </Bar>
                  <Bar dataKey="jobs" name="Active Jobs" fill="#0F172A" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Active Job Cards Table */}
      {data.company.enableManufacturing && (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Scale className="h-4 w-4 text-[#4F46E5]" />
                Active Production Job Cards
              </CardTitle>
              <CardDescription>Live stage status &amp; assigned karigar</CardDescription>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/manufacturing/job-cards">Manage All</Link>
            </Button>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2">Job Card</th>
                    <th className="py-2">Karigar</th>
                    <th className="py-2">Stage</th>
                    <th className="py-2 text-right">Issued Gold</th>
                    <th className="py-2 text-right">Due Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.recentJobs.map((j) => (
                    <tr key={j.jobCardNo}>
                      <td className="py-2.5 font-mono font-medium text-[#4F46E5]">{j.jobCardNo}</td>
                      <td className="py-2.5">{j.karigarName}</td>
                      <td className="py-2.5">
                        <Badge>{j.currentStage}</Badge>
                      </td>
                      <td className="py-2.5 text-right tabular-nums">{Number(j.issuedGoldG).toFixed(3)} g</td>
                      <td className="py-2.5 text-right tabular-nums">{j.dueDate}</td>
                    </tr>
                  ))}
                  {data.recentJobs.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-slate-400">
                        No active job cards.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Powerful Features — Clean Two-Column Layout */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[#4F46E5]" />
              Powerful Features
            </CardTitle>
            <CardDescription>
              All 18 AI-automated &amp; manual modules across Showroom, Workshop, Sales, Vision QC &amp; Owner Control
            </CardDescription>
          </div>
          <Button asChild variant="outline" size="sm">
            <Link href="/features">
              Explore All <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {POWERFUL_FEATURES.filter((f) => {
              if (f.href === "/manufacturing/designs") return Boolean(data.company.canUseCadDesign);
              if (f.href.startsWith("/manufacturing")) return data.company.enableManufacturing;
              if (f.href.startsWith("/showroom")) return data.company.enableShowroom;
              return true;
            }).map((f) => {
              const iconMap: Record<OrnaFeatureItem["iconName"], React.ComponentType<{ className?: string }>> = {
                Box,
                ImagePlus,
                Factory,
                ShoppingBag,
                Scale,
                Hammer,
                QrCode,
                ClipboardList,
                Recycle,
                Mic,
                Sparkles,
                Camera,
                Users,
                BarChart3,
                ShieldCheck,
                Monitor,
                DatabaseBackup,
                Crown,
              };
              const Icon = iconMap[f.iconName];
              return (
                <Link
                  key={f.id}
                  href={f.href}
                  className="group flex items-center gap-3.5 rounded-xl border border-slate-200/80 bg-slate-50/40 px-4 py-3 transition-all hover:border-[#4F46E5]/40 hover:bg-white hover:shadow-xs"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br ${f.accent} text-white shadow-2xs`}
                  >
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-slate-900 truncate group-hover:text-[#4F46E5]">
                      {f.title}
                    </p>
                    <p className="text-[11px] text-slate-500 truncate">{f.module} • {f.modeLabel}</p>
                  </div>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0 text-slate-400 group-hover:text-[#4F46E5]" />
                </Link>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
