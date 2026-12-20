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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Factory className="h-5 w-5 text-[#4F46E5]" />
            Manufacturing Workshop Command Center
          </h1>
          <p className="text-xs text-slate-500">
            Track job cards, karigar fine-gold exposure, 3D CAD studio, Vision QC &amp; production profitability.
          </p>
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
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#C9A35C]/30 bg-amber-50/40 px-4 py-2 text-xs">
        <div className="flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-[#C9A35C]" />
          <span className="font-semibold text-slate-800">Workshop Gold Valuation Rate (24K):</span>
          <span className="font-bold text-[#967332] tabular-nums">
            {rate24k > 0 ? `₹${rate24k.toLocaleString("en-IN")}/g` : "Not configured"}
          </span>
          {rate24k > 0 && wipFineGold > 0 && (
            <span className="text-slate-500">
              • Karigar Exposure: <b>≈ ₹{Math.round(wipFineGold * rate24k).toLocaleString("en-IN")}</b>
            </span>
          )}
        </div>
        <Link href="/rates" className="font-medium text-[#4F46E5] hover:underline">
          View / Sync Live Rates →
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500">Production Orders</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{orders.length}</p>
            <p className="text-[11px] text-slate-500">{orders.filter((o) => o.status !== "COMPLETED").length} open</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500 flex items-center gap-1"><QrCode className="h-3.5 w-3.5" /> Active Job Cards</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{activeJobs.length}</p>
            <p className="text-[11px] text-amber-600">{delayedJobs.length} overdue</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500 flex items-center gap-1"><Scale className="h-3.5 w-3.5 text-[#C9A35C]" /> Gold with Karigars</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">{wipFineGold.toFixed(3)} g</p>
            <p className="text-[11px] text-slate-500">Fine gold equivalent</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <span className="text-xs text-slate-500 flex items-center gap-1"><AlertTriangle className="h-3.5 w-3.5 text-red-500" /> Non-Zero Variances</span>
            <p className="mt-1 text-2xl font-bold tabular-nums">
              {jobs.filter((j) => Math.abs(Number(j.varianceFineG)) > 0.05).length}
            </p>
            <p className="text-[11px] text-slate-500">Review in Gold Hub</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Active Job Cards Overview</CardTitle>
            <CardDescription>Scan barcodes on Job Cards page to advance stages</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2 text-xs max-h-80 overflow-y-auto pr-1">
              {activeJobs.slice(0, 12).map((j) => (
                <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                  <div>
                    <span className="font-mono font-semibold text-[#4F46E5]">{j.jobCardNo}</span>
                    <span className="ml-2 text-slate-600">{j.karigar?.name ?? "Unassigned"}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums">{Number(j.issuedGoldG).toFixed(3)} g</span>
                    <Badge>{j.currentStage}</Badge>
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/manufacturing/job-cards?code=${j.jobCardNo}`}>Scan / Update</Link>
                    </Button>
                  </div>
                </div>
              ))}
              {activeJobs.length === 0 && (
                <p className="text-center text-slate-400 py-8">No active job cards right now.</p>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stage Distribution</CardTitle>
            <CardDescription>Active jobs by workshop stage</CardDescription>
          </CardHeader>
          <CardContent className="h-72">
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
              <p className="text-xs text-slate-400 text-center py-12">No active stage data.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
