"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ShieldAlert,
  RefreshCw,
  CheckCircle2,
  AlertTriangle,
  ArrowUpRight,
  SlidersHorizontal,
  Flag,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface ProfitExceptionItem {
  id: string;
  sourceType: string;
  referenceNo: string;
  date: string;
  department: "SHOWROOM" | "REPAIR" | "MANUFACTURING";
  category: string;
  bucket: "CONFIRMED_ERROR" | "APPROVED_EXCEPTION" | "POTENTIAL_DISCREPANCY" | "EXPECTED_COST";
  title: string;
  explanation: string;
  expectedAmount: string;
  actualAmount: string;
  leakageAmount: string;
  approved: boolean;
  href: string;
}

interface LeakageResponse {
  policy: { maxDiscountPct: number; maxRateDeviationPct: number; minGoldVarianceG: number };
  potentialLeakageINR: string;
  confirmedLeakageINR: string;
  approvedExceptionsINR: string;
  totalSalesAnalysedINR: string;
  invoiceCount: number;
  jobCardCount: number;
  repairCount: number;
  byDepartment: Record<"SHOWROOM" | "REPAIR" | "MANUFACTURING", string>;
  exceptions: ProfitExceptionItem[];
}

const fmtINR = (v: string | number) =>
  `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function ProfitLeakagePage() {
  const [data, setData] = useState<LeakageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [deptFilter, setDeptFilter] = useState<"ALL" | "SHOWROOM" | "REPAIR" | "MANUFACTURING">("ALL");
  const [maxDiscountPct, setMaxDiscountPct] = useState("5");
  const [maxRateDeviationPct, setMaxRateDeviationPct] = useState("3");
  const [minGoldVarianceG, setMinGoldVarianceG] = useState("0.05");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const qs = new URLSearchParams({
        maxDiscountPct,
        maxRateDeviationPct,
        minGoldVarianceG,
      });
      const resp = await fetch(`/api/bi/profit-leakage?${qs.toString()}`);
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setError(json.error || `Failed to analyse profit leakage (HTTP ${resp.status}).`);
        return;
      }
      setData(json as LeakageResponse);
    } catch {
      setError("Network error while loading Profit Leakage Detector.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function handleAction(item: ProfitExceptionItem, action: "MARK_REVIEWED" | "APPROVE_EXCEPTION" | "FLAG_INVESTIGATION") {
    setNotice("");
    const resp = await fetch("/api/bi/profit-leakage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        exceptionId: item.id,
        referenceNo: item.referenceNo,
        action,
      }),
    });
    if (resp.ok) {
      setNotice(`Logged ${action.replaceAll("_", " ")} for ${item.referenceNo} in Audit Log (no invoice/ledger modified).`);
    }
  }

  const visible = (data?.exceptions || []).filter(
    (ex) => deptFilter === "ALL" || ex.department === deptFilter,
  );

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
                Orna Profit Leakage Detector
              </h1>
              <Badge variant="gold">Decimal.js Verified</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Detects preventable margin reductions, unapproved discounts, missing making charges, repair gaps &amp; gold variance — read-only, never modifies posted bills.
            </p>
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Re-scan Live Data
        </Button>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="overflow-hidden border-t-[3px] border-t-amber-500">
          <CardContent className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Potential Discrepancy</p>
            <p className="mt-2 text-2xl font-extrabold text-amber-700 tabular-nums">
              {data ? fmtINR(data.potentialLeakageINR) : "—"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Needs verification</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-red-500">
          <CardContent className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Confirmed Errors</p>
            <p className="mt-2 text-2xl font-extrabold text-red-600 tabular-nums">
              {data ? fmtINR(data.confirmedLeakageINR) : "—"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Review source entries</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-emerald-500">
          <CardContent className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Approved Exceptions</p>
            <p className="mt-2 text-2xl font-extrabold text-emerald-700 tabular-nums">
              {data ? fmtINR(data.approvedExceptionsINR) : "—"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">Authorised discounts</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
          <CardContent className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Sales Analysed</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">
              {data ? fmtINR(data.totalSalesAnalysedINR) : "—"}
            </p>
            <p className="mt-1 text-[11px] text-slate-400">
              {data ? `${data.invoiceCount} bills • ${data.jobCardCount} jobs • ${data.repairCount} repairs` : ""}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Configurable Policy Bar */}
      <Card>
        <CardContent className="p-4 flex flex-wrap items-end justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-end gap-3">
            <span className="font-bold text-slate-700 flex items-center gap-1.5 self-center">
              <SlidersHorizontal className="h-4 w-4 text-[#4F46E5]" /> Threshold Policy:
            </span>
            <div>
              <label className="block text-[10.5px] text-slate-500 mb-1">Max Discount %</label>
              <Input type="number" step="0.5" value={maxDiscountPct} onChange={(e) => setMaxDiscountPct(e.target.value)} className="h-8.5 w-28 tabular-nums" />
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-500 mb-1">Rate Deviation %</label>
              <Input type="number" step="0.5" value={maxRateDeviationPct} onChange={(e) => setMaxRateDeviationPct(e.target.value)} className="h-8.5 w-28 tabular-nums" />
            </div>
            <div>
              <label className="block text-[10.5px] text-slate-500 mb-1">Min Gold Var (g)</label>
              <Input type="number" step="0.01" value={minGoldVarianceG} onChange={(e) => setMinGoldVarianceG(e.target.value)} className="h-8.5 w-28 tabular-nums" />
            </div>
            <Button size="sm" onClick={() => void load()}>Apply Policy</Button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(["ALL", "SHOWROOM", "REPAIR", "MANUFACTURING"] as const).map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDeptFilter(d)}
                className={`rounded-full px-3 py-1.5 text-[11px] font-semibold cursor-pointer ${
                  deptFilter === d ? "bg-[#4F46E5] text-white" : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Exceptions Table */}
      <Card className="overflow-hidden border border-slate-200/80">
        <CardHeader className="pb-2">
          <CardTitle>Transaction-Wise Verification Queue ({visible.length})</CardTitle>
          <CardDescription>Click any reference to inspect the supporting invoice, repair, or job card.</CardDescription>
        </CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr>
                <th className="text-left">Reference</th>
                <th className="text-left">Department</th>
                <th className="text-left">Finding &amp; Explanation</th>
                <th className="text-left">Classification</th>
                <th className="text-right">Amount (₹)</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={6} className="py-10 text-center text-slate-400">Analysing live business records...</td></tr>
              ) : visible.length === 0 ? (
                <tr><td colSpan={6} className="py-10 text-center text-emerald-700 font-medium">No profit discrepancies detected under current policy thresholds!</td></tr>
              ) : (
                visible.map((ex) => (
                  <tr key={ex.id}>
                    <td className="whitespace-nowrap">
                      <Link href={ex.href} className="font-mono font-bold text-[#4338CA] hover:underline inline-flex items-center gap-1">
                        {ex.referenceNo} <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </td>
                    <td><Badge variant="secondary">{ex.department}</Badge></td>
                    <td className="min-w-[260px]">
                      <p className="font-semibold text-slate-900">{ex.title}</p>
                      <p className="text-[11px] text-slate-500">{ex.explanation}</p>
                    </td>
                    <td>
                      <Badge
                        variant={
                          ex.bucket === "APPROVED_EXCEPTION"
                            ? "success"
                            : ex.bucket === "CONFIRMED_ERROR"
                              ? "destructive"
                              : "warning"
                        }
                      >
                        {ex.bucket.replaceAll("_", " ")}
                      </Badge>
                    </td>
                    <td className="text-right font-bold tabular-nums whitespace-nowrap">{fmtINR(ex.leakageAmount)}</td>
                    <td className="text-right whitespace-nowrap space-x-1">
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void handleAction(ex, "MARK_REVIEWED")}>
                        Reviewed
                      </Button>
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => void handleAction(ex, "FLAG_INVESTIGATION")}>
                        <Flag className="h-3 w-3 text-amber-600" /> Flag
                      </Button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
