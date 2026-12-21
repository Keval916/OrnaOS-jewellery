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
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";

interface DashboardData {
  company: {
    name: string;
    enableShowroom: boolean;
    enableManufacturing: boolean;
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
    openAlerts: number;
    pendingConfirmations: number;
  };
  rates: Array<{ purityLabel: string; ratePerGram: string; metalType: string }>;
  salesChart: Array<{ date: string; amount: number }>;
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

  async function loadDashboard() {
    const r = await fetch("/api/dashboard");
    if (r.ok) setData(await r.json());
  }

  useEffect(() => {
    loadDashboard().finally(() => setLoading(false));
  }, []);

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
    <div className="space-y-6">
      {/* Header + Demo Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-2xs">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold tracking-tight text-slate-900">{data.company.name}</h1>
            {data.company.isDemo && <Badge variant="gold">Demo Workspace</Badge>}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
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
              <Button asChild variant="outline" size="sm">
                <Link href="/manufacturing/designs">
                  <Palette className="h-3.5 w-3.5 text-[#C9A35C]" /> 3D CAD Studio
                </Link>
              </Button>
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
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[#C9A35C]/30 bg-white px-4 py-2.5">
        <span className="text-xs font-semibold text-[#967332] flex items-center gap-1.5 mr-2">
          <TrendingUp className="h-3.5 w-3.5" /> Configured Rates:
        </span>
        {data.rates.map((r) => (
          <div key={r.purityLabel} className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1 text-xs">
            <span className="text-slate-500">{r.purityLabel}:</span>{" "}
            <span className="font-semibold text-slate-900 tabular-nums">₹{Number(r.ratePerGram).toLocaleString("en-IN")}/g</span>
          </div>
        ))}
        <div className="ml-auto flex items-center gap-2">
          <Button size="sm" variant="outline" onClick={syncAhmedabadRates} disabled={syncingRate} className="h-7 text-[11px]">
            {syncingRate ? "Syncing..." : "Sync Ahmedabad Live"}
          </Button>
          <Link href="/rates" className="text-xs font-medium text-[#4F46E5] hover:underline">
            Update Rates →
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Today&apos;s Sales</span>
              <ShoppingBag className="h-4 w-4 text-[#4F46E5]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">
              ₹{Number(data.kpis.todaysSalesINR).toLocaleString("en-IN")}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{data.kpis.todaysSalesCount} invoice(s) today</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Showroom Inventory</span>
              <Gem className="h-4 w-4 text-[#C9A35C]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{data.kpis.inStockCount}</p>
            <p className="mt-1 text-[11px] text-amber-600">{data.kpis.lowStockCount} item(s) low stock</p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">Active Job Cards</span>
              <Factory className="h-4 w-4 text-[#4F46E5]" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{data.kpis.activeJobCards}</p>
            <p className="mt-1 text-[11px] text-slate-500">
              Gold with Karigars: <span className="font-semibold">{Number(data.kpis.karigarGoldFineG).toFixed(3)}g</span>{" "}
              (≈ ₹
              {Math.round(
                Number(data.kpis.karigarGoldFineG) *
                Number(data.rates.find((r) => r.purityLabel === "24K (999)")?.ratePerGram ?? 7850)
              ).toLocaleString("en-IN")}
              )
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-500">AI &amp; Alerts Queue</span>
              <AlertTriangle className="h-4 w-4 text-amber-500" />
            </div>
            <p className="mt-2 text-2xl font-bold text-slate-900 tabular-nums">{data.kpis.openAlerts}</p>
            <p className="mt-1 text-[11px] text-[#4F46E5]">
              <Link href="/ai-center" className="hover:underline">
                {data.kpis.pendingConfirmations} pending confirmation(s) →
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts + Alerts + AI Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>7-Day Sales Trend (INR)</CardTitle>
            <CardDescription>Actual recorded showroom invoices</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.salesChart}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="amount" fill="#4F46E5" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Sparkles className="h-4 w-4 text-[#C9A35C]" />
              AI Insights &amp; Alerts
            </CardTitle>
            <CardDescription>Explainable links to business records</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {data.alerts.slice(0, 3).map((a) => (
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
            {data.recommendations.slice(0, 2).map((r) => (
              <Link
                key={r.id}
                href={r.actionUrl || "/ai-center"}
                className="block rounded-lg border border-indigo-200/80 bg-indigo-50/40 p-2.5 text-xs hover:bg-indigo-50"
              >
                <p className="font-medium text-slate-900">{r.title}</p>
                <p className="text-[11px] text-slate-600 mt-0.5 line-clamp-2">{r.reason}</p>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>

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
            {POWERFUL_FEATURES.map((f) => {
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
