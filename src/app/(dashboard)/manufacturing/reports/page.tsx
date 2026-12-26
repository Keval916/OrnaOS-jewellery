"use client";

import { useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  Calendar,
  Trophy,
  Clock,
  AlertTriangle,
  Scale,
  Factory,
  RotateCcw,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface KarigarPerfRow {
  karigarId: string;
  code: string;
  name: string;
  karigarType: string;
  specialty: string;
  totalJobs: number;
  completedJobs: number;
  activeJobs: number;
  overdueJobs: number;
  piecesDone: number;
  issuedGoldG: string;
  returnedProductG: string;
  recoveredScrapG: string;
  varianceFineG: string;
  wastageAllowancePct: string;
  fineGoldBalanceG: string;
  avgTurnaroundDays: number | null;
}

interface ProductionRow {
  id: string;
  jobCardNo: string;
  date: string;
  orderNo: string;
  karigarName: string;
  currentStage: string;
  batchQty: number;
  issuedGoldG: string;
  returnedProductG: string;
  recoveredScrapG: string;
  varianceFineG: string;
}

interface MetalLedgerRow {
  id: string;
  date: string;
  accountScope: string;
  metalType: string;
  direction: string;
  karigarName: string;
  purityLabel: string;
  grossWeightG: string;
  fineWeightG: string;
  referenceType: string;
  description: string;
}

interface ReportResponse {
  range: string;
  dateLabel: string;
  leaderboard: KarigarPerfRow[];
  productionRows: ProductionRow[];
  productionTotals?: {
    jobCount: number;
    totalQty: number;
    issuedGoldG: string;
    returnedProductG: string;
    recoveredScrapG: string;
    varianceFineG: string;
  };
  metalRows: MetalLedgerRow[];
  metalTotals?: {
    entryCount: number;
    grossInG: string;
    grossOutG: string;
    fineInG: string;
    fineOutG: string;
    netFineG: string;
  };
}

const PRESETS = [
  ["today", "Today"],
  ["7d", "7 Days"],
  ["1m", "1 Month"],
  ["3m", "3 Months"],
  ["6m", "6 Months"],
  ["1y", "1 Year"],
  ["3y", "3 Years"],
  ["all", "All Time"],
] as const;

export default function ManufacturingReportsPage() {
  const [range, setRange] = useState<string>("all");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [appliedFrom, setAppliedFrom] = useState<string>("");
  const [appliedTo, setAppliedTo] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<string>("karigars");
  const [report, setReport] = useState<ReportResponse | null>(null);

  const queryString = useMemo(() => {
    if (appliedFrom || appliedTo) {
      const sp = new URLSearchParams();
      if (appliedFrom) sp.set("from", appliedFrom);
      if (appliedTo) sp.set("to", appliedTo);
      return sp.toString();
    }
    return `range=${range}`;
  }, [range, appliedFrom, appliedTo]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/manufacturing/karigar-performance?${queryString}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: ReportResponse | null) => {
        if (!cancelled && d) setReport(d);
      })
      .catch(() => undefined)
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [queryString]);

  function selectPreset(key: string) {
    setAppliedFrom("");
    setAppliedTo("");
    setFromDate("");
    setToDate("");
    setRange(key);
  }

  function applyCustomDates() {
    if (!fromDate && !toDate) return;
    setAppliedFrom(fromDate);
    setAppliedTo(toDate);
  }

  function resetFilters() {
    setFromDate("");
    setToDate("");
    setAppliedFrom("");
    setAppliedTo("");
    setRange("all");
  }

  const leaderboard = report?.leaderboard ?? [];
  const productionRows = report?.productionRows ?? [];
  const metalRows = report?.metalRows ?? [];
  const prodTotals = report?.productionTotals;
  const metalTotals = report?.metalTotals;
  const periodLabel =
    report?.dateLabel ||
    (appliedFrom || appliedTo
      ? `Custom Range: ${appliedFrom || "Start"} to ${appliedTo || "Today"}`
      : PRESETS.find((p) => p[0] === range)?.[1] || "All Time");

  return (
    <div className="space-y-6">
      {/* Clean Light Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-start justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Manufacturing Reports &amp; Karigar Performance
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              View live sheets anytime or export Excel for Production &amp; Variance, Karigar Work Reports &amp; Metal Ledger using any custom dates.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 text-xs">
          {PRESETS.map(([key, label]) => {
            const isActive = !appliedFrom && !appliedTo && range === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => selectPreset(key)}
                className={`rounded-lg px-3 py-1.5 font-semibold cursor-pointer transition-all ${
                  isActive ? "bg-[#4F46E5] text-white shadow-[0_2px_8px_rgba(79,70,229,0.28)]" : "text-slate-600 hover:bg-white hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Custom Date Range Bar */}
      <Card className="border-indigo-200/70 bg-gradient-to-r from-indigo-50/40 via-white to-indigo-50/40">
        <CardContent className="p-4 sm:p-5 flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">From Date</label>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-8 w-40 bg-white text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">To Date</label>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-8 w-40 bg-white text-xs"
              />
            </div>
            <Button
              size="sm"
              type="button"
              onClick={applyCustomDates}
              disabled={!fromDate && !toDate}
            >
              <Calendar className="h-3.5 w-3.5" /> Apply Custom Dates
            </Button>
            {(appliedFrom || appliedTo || range !== "all") && (
              <Button size="sm" variant="outline" type="button" onClick={resetFilters}>
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </Button>
            )}
          </div>
          <div className="text-right">
            <Badge variant={appliedFrom || appliedTo ? "gold" : "secondary"}>
              {loading ? "Loading..." : periodLabel}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Download Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Factory className="h-4 w-4 text-[#4F46E5]" />
              Production &amp; Variance Sheet
            </CardTitle>
            <CardDescription className="text-xs">
              {prodTotals ? `${prodTotals.jobCount} jobs • ${prodTotals.issuedGoldG}g issued • ${prodTotals.varianceFineG}g fine var.` : "Job cards, issued/returned/scrap & fine variance"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button asChild size="sm">
              <a href={`/api/reports/export?type=production&${queryString}`}>
                <Download className="h-3.5 w-3.5" /> Export Excel
              </a>
            </Button>
            <Button size="sm" variant="outline" type="button" onClick={() => setActiveTab("production")}>
              View Sheet
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Trophy className="h-4 w-4 text-[#C9A35C]" />
              Karigar Work Report
            </CardTitle>
            <CardDescription className="text-xs">
              {leaderboard.length} karigar(s) • Pieces completed, speed, gold held &amp; variance
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button asChild size="sm">
              <a href={`/api/reports/export?type=karigars&${queryString}`}>
                <Download className="h-3.5 w-3.5" /> Export Excel
              </a>
            </Button>
            <Button size="sm" variant="outline" type="button" onClick={() => setActiveTab("karigars")}>
              View Sheet
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Scale className="h-4 w-4 text-emerald-600" />
              Gold &amp; Silver Metal Ledger
            </CardTitle>
            <CardDescription className="text-xs">
              {metalTotals ? `${metalTotals.entryCount} entries • IN ${metalTotals.fineInG}g • OUT ${metalTotals.fineOutG}g` : "Date-wise IN/OUT fine-metal accounting ledger"}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex gap-2">
            <Button asChild size="sm">
              <a href={`/api/reports/export?type=metal&${queryString}`}>
                <Download className="h-3.5 w-3.5" /> Export Excel
              </a>
            </Button>
            <Button size="sm" variant="outline" type="button" onClick={() => setActiveTab("metal")}>
              View Sheet
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Live On-Screen Tabbed Sheets */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-4">
        <TabsList>
          <TabsTrigger value="karigars">Karigar Work Report ({leaderboard.length})</TabsTrigger>
          <TabsTrigger value="production">Production &amp; Variance ({productionRows.length})</TabsTrigger>
          <TabsTrigger value="metal">Gold &amp; Silver Metal Ledger ({metalRows.length})</TabsTrigger>
        </TabsList>

        {/* TAB 1: KARIGAR WORK REPORT */}
        <TabsContent value="karigars">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Trophy className="h-4 w-4 text-[#C9A35C]" />
                  Karigar Work Monitoring &amp; Fastest Worker Ranking
                </CardTitle>
                <CardDescription>
                  Showing {periodLabel} • Which karigar completed how much work, metal handled, variance &amp; turnaround speed
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/reports/export?type=karigars&${queryString}`}>
                  <Download className="h-3.5 w-3.5" /> Download Sheet (.xlsx)
                </a>
              </Button>
            </CardHeader>
            <CardContent className="overflow-x-auto text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Rank</th>
                    <th className="py-2 px-3">Karigar</th>
                    <th className="py-2 px-3">Work Type</th>
                    <th className="py-2 px-3 text-center">Jobs (Done/Active)</th>
                    <th className="py-2 px-3 text-center">Pieces Made</th>
                    <th className="py-2 px-3 text-right">Issued (g)</th>
                    <th className="py-2 px-3 text-right">Returned (g)</th>
                    <th className="py-2 px-3 text-right">Scrap (g)</th>
                    <th className="py-2 px-3 text-right">Variance (g)</th>
                    <th className="py-2 px-3 text-center">Avg Speed</th>
                    <th className="py-2 pl-3 text-right">Gold Held (g)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {leaderboard.map((k, idx) => (
                    <tr key={k.karigarId} className="hover:bg-slate-50/60">
                      <td className="py-2.5 pr-3 font-bold">
                        {idx === 0 ? <Badge variant="gold">#1 Top</Badge> : `#${idx + 1}`}
                      </td>
                      <td className="py-2.5 px-3">
                        <p className="font-semibold text-slate-900">{k.name}</p>
                        <p className="text-[11px] font-mono text-[#4F46E5]">{k.code}</p>
                      </td>
                      <td className="py-2.5 px-3">
                        <Badge variant="secondary">{k.karigarType}</Badge>
                        <p className="text-[10px] text-slate-500 mt-0.5">{k.specialty}</p>
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        {k.completedJobs} / {k.activeJobs}
                        {k.overdueJobs > 0 && (
                          <span className="ml-1 inline-flex items-center gap-0.5 text-red-600 font-semibold">
                            <AlertTriangle className="h-3 w-3" /> {k.overdueJobs}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-center font-bold text-slate-900 tabular-nums">{k.piecesDone}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{k.issuedGoldG}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{k.returnedProductG}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{k.recoveredScrapG}</td>
                      <td className={`py-2.5 px-3 text-right font-mono tabular-nums ${Number(k.varianceFineG) > 0 ? "text-amber-700 font-semibold" : "text-slate-600"}`}>
                        {k.varianceFineG}
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">
                        {k.avgTurnaroundDays !== null ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                            <Clock className="h-3 w-3" /> {k.avgTurnaroundDays}d/job
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-mono font-semibold tabular-nums">{k.fineGoldBalanceG} g</td>
                    </tr>
                  ))}
                  {leaderboard.length === 0 && (
                    <tr>
                      <td colSpan={11} className="py-8 text-center text-slate-400">
                        No karigar work records found for {periodLabel}.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 2: PRODUCTION & VARIANCE SHEET */}
        <TabsContent value="production">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Factory className="h-4 w-4 text-[#4F46E5]" />
                  Production &amp; Variance Sheet
                </CardTitle>
                <CardDescription>
                  Showing {periodLabel} • Every job card, stage, gold issued, returned, scrap &amp; fine variance
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/reports/export?type=production&${queryString}`}>
                  <Download className="h-3.5 w-3.5" /> Download Sheet (.xlsx)
                </a>
              </Button>
            </CardHeader>
            <CardContent className="overflow-x-auto text-xs">
              <table className="w-full text-left">
                <thead className="border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="py-2 pr-3">Job Card</th>
                    <th className="py-2 px-3">Date</th>
                    <th className="py-2 px-3">Order No</th>
                    <th className="py-2 px-3">Karigar</th>
                    <th className="py-2 px-3">Stage</th>
                    <th className="py-2 px-3 text-center">Qty</th>
                    <th className="py-2 px-3 text-right">Issued (g)</th>
                    <th className="py-2 px-3 text-right">Returned (g)</th>
                    <th className="py-2 px-3 text-right">Scrap (g)</th>
                    <th className="py-2 pl-3 text-right">Variance Fine (g)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {productionRows.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/60">
                      <td className="py-2 pr-3 font-mono font-semibold text-[#4F46E5]">{p.jobCardNo}</td>
                      <td className="py-2 px-3 whitespace-nowrap text-slate-600">{p.date}</td>
                      <td className="py-2 px-3 font-mono text-slate-700">{p.orderNo}</td>
                      <td className="py-2 px-3">{p.karigarName}</td>
                      <td className="py-2 px-3">
                        <Badge variant={p.currentStage === "COMPLETED" ? "success" : "secondary"}>
                          {p.currentStage}
                        </Badge>
                      </td>
                      <td className="py-2 px-3 text-center tabular-nums">{p.batchQty}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{p.issuedGoldG}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{p.returnedProductG}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums">{p.recoveredScrapG}</td>
                      <td className={`py-2 pl-3 text-right font-mono tabular-nums ${Number(p.varianceFineG) > 0 ? "text-amber-700 font-semibold" : "text-slate-600"}`}>
                        {p.varianceFineG}
                      </td>
                    </tr>
                  ))}
                  {productionRows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-8 text-center text-slate-400">
                        No production job cards found for {periodLabel}.
                      </td>
                    </tr>
                  )}
                </tbody>
                {prodTotals && productionRows.length > 0 && (
                  <tfoot className="border-t-2 border-slate-300 bg-amber-50/70 font-bold text-slate-900">
                    <tr>
                      <td className="py-2.5 pr-3" colSpan={5}>
                        TOTAL ({prodTotals.jobCount} job cards)
                      </td>
                      <td className="py-2.5 px-3 text-center tabular-nums">{prodTotals.totalQty}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{prodTotals.issuedGoldG}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{prodTotals.returnedProductG}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums">{prodTotals.recoveredScrapG}</td>
                      <td className="py-2.5 pl-3 text-right font-mono tabular-nums">{prodTotals.varianceFineG}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 3: GOLD & SILVER METAL LEDGER */}
        <TabsContent value="metal">
          <Card>
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Scale className="h-4 w-4 text-emerald-600" />
                  Gold &amp; Silver Metal Ledger
                </CardTitle>
                <CardDescription>
                  Showing {periodLabel} • Append-only exact-decimal fine metal ledger
                </CardDescription>
              </div>
              <Button asChild size="sm" variant="outline">
                <a href={`/api/reports/export?type=metal&${queryString}`}>
                  <Download className="h-3.5 w-3.5" /> Download Sheet (.xlsx)
                </a>
              </Button>
            </CardHeader>
            <CardContent className="space-y-4">
              {metalTotals && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-slate-500">Entries</p>
                    <p className="text-base font-bold text-slate-900">{metalTotals.entryCount}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3">
                    <p className="text-emerald-700">Fine IN</p>
                    <p className="text-base font-bold font-mono text-emerald-800">{metalTotals.fineInG} g</p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                    <p className="text-amber-700">Fine OUT</p>
                    <p className="text-base font-bold font-mono text-amber-800">{metalTotals.fineOutG} g</p>
                  </div>
                  <div className="rounded-lg border border-indigo-200 bg-indigo-50 p-3">
                    <p className="text-indigo-700">Net Fine Balance</p>
                    <p className="text-base font-bold font-mono text-indigo-900">{metalTotals.netFineG} g</p>
                  </div>
                </div>
              )}

              <div className="overflow-x-auto text-xs">
                <table className="w-full text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2 pr-3">Date</th>
                      <th className="py-2 px-3">Scope</th>
                      <th className="py-2 px-3">Metal</th>
                      <th className="py-2 px-3">Dir</th>
                      <th className="py-2 px-3">Karigar</th>
                      <th className="py-2 px-3">Purity</th>
                      <th className="py-2 px-3 text-right">Gross (g)</th>
                      <th className="py-2 px-3 text-right">Fine Eq (g)</th>
                      <th className="py-2 px-3">Ref Type</th>
                      <th className="py-2 pl-3">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {metalRows.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/60">
                        <td className="py-2 pr-3 whitespace-nowrap text-slate-600">{m.date}</td>
                        <td className="py-2 px-3">{m.accountScope}</td>
                        <td className="py-2 px-3 font-medium">{m.metalType}</td>
                        <td className="py-2 px-3">
                          <Badge variant={m.direction === "IN" ? "success" : "warning"}>
                            {m.direction}
                          </Badge>
                        </td>
                        <td className="py-2 px-3">{m.karigarName}</td>
                        <td className="py-2 px-3">{m.purityLabel}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums">{m.grossWeightG}</td>
                        <td className="py-2 px-3 text-right font-mono font-semibold tabular-nums">{m.fineWeightG}</td>
                        <td className="py-2 px-3 text-slate-500">{m.referenceType}</td>
                        <td className="py-2 pl-3 text-slate-600 max-w-xs truncate">{m.description}</td>
                      </tr>
                    ))}
                    {metalRows.length === 0 && (
                      <tr>
                        <td colSpan={10} className="py-8 text-center text-slate-400">
                          No metal ledger entries found for {periodLabel}.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}