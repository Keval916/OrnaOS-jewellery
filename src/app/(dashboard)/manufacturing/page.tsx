"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Factory,
  ClipboardList,
  QrCode,
  Kanban,
  Scale,
  AlertTriangle,
  Palette,
  Calculator,
  Camera,
  TrendingUp,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";

export default function ManufacturingDashboardPage() {
  const [orders, setOrders] = useState<Array<{ id: string; orderNo: string; title: string; quantity: number; totalGoldReqG: string; status: string; dueDate: string }>>([]);
  const [jobs, setJobs] = useState<Array<{ id: string; jobCardNo: string; currentStage: string; issuedGoldG: string; varianceFineG: string; dueDate: string; karigar: { name: string } | null }>>([]);
  const [karigars, setKarigars] = useState<Array<{ id: string; name: string; goldBalanceFineG: string }>>([]);
  const [rate24k, setRate24k] = useState<number>(0);

  useEffect(() => {
    Promise.all([
      fetch("/api/manufacturing/orders").then((r) => r.json()),
      fetch("/api/manufacturing/job-cards").then((r) => r.json()),
      fetch("/api/manufacturing/karigars").then((r) => r.json()),
      fetch("/api/rates").then((r) => (r.ok ? r.json() : null)),
    ]).then(([o, j, k, rData]) => {
      setOrders(o.orders || []);
      setJobs(j.jobCards || []);
      setKarigars(k.karigars || []);
      const r24 = (rData?.latest || []).find((x: { purityLabel: string; ratePerGram: string }) => x.purityLabel.includes("24K"));
      if (r24) setRate24k(Number(r24.ratePerGram));
    });
    const onRates = (ev: Event) => {
      const detail = (ev as CustomEvent<{ latest?: Array<{ purityLabel: string; ratePerGram: string }> }>).detail;
      const r24 = (detail?.latest || []).find((x) => x.purityLabel.includes("24K"));
      if (r24) setRate24k(Number(r24.ratePerGram));
    };
    window.addEventListener("ornaos:rates-updated", onRates);
    return () => window.removeEventListener("ornaos:rates-updated", onRates);
  }, []);

  const activeJobs = jobs.filter((j) => j.currentStage !== "COMPLETED");
  const delayedJobs = activeJobs.filter((j) => new Date(j.dueDate) < new Date());
  const wipFineGold = karigars.reduce((a, k) => a + Math.max(0, Number(k.goldBalanceFineG)), 0);

  const stageCountsMap = new Map<string, number>();
  for (const j of activeJobs) {
    stageCountsMap.set(j.currentStage, (stageCountsMap.get(j.currentStage) ?? 0) + 1);
  }
  const stageChartData = Array.from(stageCountsMap.entries()).map(([stage, count]) => ({ stage, count }));

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <Factory className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Manufacturing Workshop Command Center
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Track job cards, karigar fine-gold exposure, 3D CAD studio, Vision QC &amp; production profitability.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm" variant="outline">
            <Link href="/manufacturing/designs">
              <Palette className="h-3.5 w-3.5 text-[#C9A35C]" /> 3D CAD Studio
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/manufacturing/intelligence">
              <Calculator className="h-3.5 w-3.5 text-[#4F46E5]" /> Gold &amp; Profit Hub
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/vision">
              <Camera className="h-3.5 w-3.5 text-emerald-600" /> Vision QC
            </Link>
          </Button>
          <Button asChild size="sm" variant="outline">
            <Link href="/manufacturing/board">
              <Kanban className="h-3.5 w-3.5" /> Kanban Board
            </Link>
          </Button>
          <Button asChild size="sm">
            <Link href="/manufacturing/orders">
              <ClipboardList className="h-3.5 w-3.5" /> New Order
            </Link>
          </Button>
        </div>
      </div>

      {/* Live 24K Rate Ribbon for Workshop */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-[#C89F53]/35 bg-gradient-to-r from-[#FBF6EB] via-white to-[#FBF6EB] px-4 py-3 text-xs shadow-[0_2px_10px_rgba(200,159,83,0.08)]">
        <div className="flex flex-wrap items-center gap-2">
          <span className="relative flex h-2.5 w-2.5 shrink-0">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500" />
          </span>
          <TrendingUp className="h-4 w-4 text-[#9A7127]" />
          <span className="font-bold text-[#8E6822]">Workshop Gold Valuation Rate (24K):</span>
          <span className="rounded-lg bg-white border border-[#C89F53]/25 px-2.5 py-0.5 font-extrabold text-slate-900 tabular-nums shadow-2xs">
            {rate24k > 0 ? `₹${rate24k.toLocaleString("en-IN")}/g` : "Not configured"}
          </span>
          {rate24k > 0 && wipFineGold > 0 && (
            <span className="text-slate-600">
              • Karigar Exposure: <b className="text-slate-900 tabular-nums">≈ ₹{Math.round(wipFineGold * rate24k).toLocaleString("en-IN")}</b>
            </span>
          )}
        </div>
        <Link href="/rates" className="font-semibold text-[#4338CA] hover:underline">
          View / Sync Live Rates →
        </Link>
      </div>

      {/* Elevated KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5] hover:shadow-[0_8px_24px_rgba(79,70,229,0.09)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Production Orders</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                <ClipboardList className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">{orders.length}</p>
            <p className="mt-1.5 text-[11px] font-medium text-slate-500">{orders.filter((o) => o.status !== "COMPLETED").length} open orders</p>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-emerald-500 hover:shadow-[0_8px_24px_rgba(16,185,129,0.1)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Active Job Cards</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <QrCode className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">{activeJobs.length}</p>
            <p className="mt-1.5 text-[11px] font-semibold text-amber-700">{delayedJobs.length} overdue</p>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53] hover:shadow-[0_8px_24px_rgba(200,159,83,0.12)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Gold with Karigars</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBF6EB] text-[#9A7127]">
                <Scale className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">{wipFineGold.toFixed(3)} g</p>
            <p className="mt-1.5 text-[11px] font-medium text-slate-500">Fine gold equivalent</p>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-red-500 hover:shadow-[0_8px_24px_rgba(239,68,68,0.1)] transition-all">
          <CardContent className="p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-500 uppercase tracking-wide">Non-Zero Variances</span>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <AlertTriangle className="h-4 w-4" />
              </span>
            </div>
            <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {jobs.filter((j) => Math.abs(Number(j.varianceFineG)) > 0.05).length}
            </p>
            <p className="mt-1.5 text-[11px] font-semibold text-[#4338CA]">
              <Link href="/manufacturing/intelligence" className="hover:underline">
                Review in Gold Hub →
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2 overflow-hidden border-t-[3px] border-t-[#4F46E5]">
          <CardHeader>
            <CardTitle>Active Job Cards Overview</CardTitle>
            <CardDescription>Scan barcodes on Job Cards page to advance stages</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2.5 text-xs max-h-80 overflow-y-auto pr-1">
              {activeJobs.slice(0, 12).map((j) => (
                <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200/80 bg-white px-4 py-3 hover:border-indigo-200 hover:shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all">
                  <div className="flex items-center gap-2.5">
                    <span className="rounded-lg bg-indigo-50 px-2 py-1 font-mono font-bold text-[#4338CA]">{j.jobCardNo}</span>
                    <span className="font-medium text-slate-700">{j.karigar?.name ?? "Unassigned"}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-semibold text-slate-900 tabular-nums">{Number(j.issuedGoldG).toFixed(3)} g</span>
                    <Badge>{j.currentStage}</Badge>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/manufacturing/job-cards?code=${j.jobCardNo}`}>Scan / Update</Link>
                    </Button>
                  </div>
                </div>
              ))}
              {activeJobs.length === 0 && (
                <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center space-y-2">
                  <QrCode className="h-7 w-7 text-slate-300 mx-auto" />
                  <p className="font-semibold text-slate-600">No active job cards right now</p>
                  <p className="text-[11px] text-slate-400">Create a production order to assign work to karigars.</p>
                  <Button asChild size="sm" className="mt-1">
                    <Link href="/manufacturing/orders">+ Create Production Order</Link>
                  </Button>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53]">
          <CardHeader>
            <CardTitle>Stage Distribution</CardTitle>
            <CardDescription>Active jobs by workshop stage</CardDescription>
          </CardHeader>
          <CardContent className="h-72 flex items-center justify-center">
            {stageChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={stageChartData} layout="vertical" margin={{ left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                  <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                  <YAxis type="category" dataKey="stage" width={90} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#4F46E5" radius={[0, 6, 6, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="text-center space-y-2">
                <Kanban className="h-8 w-8 text-slate-300 mx-auto" />
                <p className="text-xs font-medium text-slate-500">No active stage data</p>
                <p className="text-[11px] text-slate-400">Charts appear once job cards are active.</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
