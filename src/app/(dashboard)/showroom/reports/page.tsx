"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download, Calendar, Receipt, Scale, Gem, FileSpreadsheet } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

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

export default function ShowroomReportsPage() {
  const [range, setRange] = useState<string>("3y");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [summary, setSummary] = useState({
    productsCount: 0,
    totalNetWeightG: 0,
    invoicesCount: 0,
    salesSum: 0,
    gstSum: 0,
  });

  useEffect(() => {
    Promise.all([fetch("/api/products").then((r) => r.json()), fetch("/api/sales").then((r) => r.json())]).then(
      ([p, s]) => {
        const prods = p.products || [];
        const invs = s.invoices || [];
        setSummary({
          productsCount: prods.reduce((a: number, x: { stockQty: number }) => a + x.stockQty, 0),
          totalNetWeightG: prods.reduce((a: number, x: { netWeightG: string; stockQty: number }) => a + Number(x.netWeightG) * x.stockQty, 0),
          invoicesCount: invs.length,
          salesSum: invs.reduce((a: number, x: { grandTotal: string }) => a + Number(x.grandTotal), 0),
          gstSum: invs.reduce((a: number, x: { gstAmount: string }) => a + Number(x.gstAmount), 0),
        });
      }
    );
  }, []);

  const buildUrl = (type: string) => {
    if (fromDate || toDate) {
      const qs = new URLSearchParams({ type });
      if (fromDate) qs.set("from", fromDate);
      if (toDate) qs.set("to", toDate);
      return `/api/reports/export?${qs.toString()}`;
    }
    return `/api/reports/export?type=${type}&range=${range}`;
  };

  return (
    <div className="space-y-6 animate-soft-in">
      {/* Clean Light Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Showroom, Invoices &amp; Accountant Reports
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Select any timeframe (up to 3 years or custom dates) to download exact-decimal Excel sheets with totals, CGST/SGST splits &amp; metal ledgers.
            </p>
          </div>
        </div>
        <Badge variant="gold" className="shrink-0 self-start lg:self-center">
          <FileSpreadsheet className="h-3.5 w-3.5" /> Date-Wise Excel (.xlsx)
        </Badge>
      </div>

      {/* Live Summary KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Billing</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              ₹{summary.salesSum.toLocaleString("en-IN", { minimumFractionDigits: 0, maximumFractionDigits: 0 })}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{summary.invoicesCount} invoice(s)</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53]">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total GST</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              ₹{summary.gstSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">CGST 1.5% + SGST 1.5%</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-emerald-500">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">In-Stock Units</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {summary.productsCount}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Showroom pieces</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-amber-500">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Net Metal Weight</p>
            <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
              {summary.totalNetWeightG.toFixed(3)} g
            </p>
            <p className="mt-1 text-[11px] text-slate-500">Across current stock</p>
          </CardContent>
        </Card>
      </div>

      {/* Date Range Filter Bar */}
      <Card>
        <CardContent className="p-4 sm:p-5 space-y-3.5 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-bold text-slate-700 flex items-center gap-1.5 mr-2">
              <Calendar className="h-4 w-4 text-[#4F46E5]" /> Quick Period:
            </span>
            {PRESETS.map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setRange(key);
                }}
                className={`rounded-full px-3.5 py-1.5 font-semibold transition-all duration-150 cursor-pointer ${
                  !fromDate && !toDate && range === key
                    ? "bg-[#4F46E5] text-white shadow-[0_2px_8px_rgba(79,70,229,0.28)]"
                    : "bg-slate-100/90 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-100">
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-600">From:</span>
              <Input type="date" className="h-9 w-44 text-xs" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <span className="font-medium text-slate-600">To:</span>
              <Input type="date" className="h-9 w-44 text-xs" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
            {(fromDate || toDate) && (
              <Badge variant="gold">Custom Date Range Active</Badge>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Downloadable Excel Report Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5] hover:shadow-[0_8px_24px_rgba(79,70,229,0.08)] transition-all">
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                <Receipt className="h-4 w-4" />
              </span>
              Sales &amp; Customer Invoices (.xlsx)
            </CardTitle>
            <CardDescription className="pt-1">
              {summary.invoicesCount} invoice(s) • ₹{summary.salesSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} total billing (exact totals row)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" className="w-full sm:w-auto">
              <a href={buildUrl("sales")}>
                <Download className="h-3.5 w-3.5" /> Download Sales Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53] hover:shadow-[0_8px_24px_rgba(200,159,83,0.12)] transition-all">
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FBF6EB] text-[#9A7127]">
                <BarChart3 className="h-4 w-4" />
              </span>
              Accountant GST &amp; Tax Summary (.xlsx)
            </CardTitle>
            <CardDescription className="pt-1">
              Exact CGST 1.5% + SGST 1.5% split • Total GST: ₹{summary.gstSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="gold" className="w-full sm:w-auto">
              <a href={buildUrl("gst")}>
                <Download className="h-3.5 w-3.5" /> Download GST Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-amber-500 hover:shadow-[0_8px_24px_rgba(245,158,11,0.1)] transition-all">
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                <Scale className="h-4 w-4" />
              </span>
              Gold &amp; Silver Metal Ledger (.xlsx)
            </CardTitle>
            <CardDescription className="pt-1">
              Append-only date-wise IN/OUT movements, purity conversions &amp; net fine weight
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline" className="w-full sm:w-auto">
              <a href={buildUrl("metal")}>
                <Download className="h-3.5 w-3.5" /> Download Metal Ledger Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-emerald-500 hover:shadow-[0_8px_24px_rgba(16,185,129,0.1)] transition-all">
          <CardHeader>
            <CardTitle className="flex items-center gap-2.5">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
                <Gem className="h-4 w-4" />
              </span>
              Stock Valuation &amp; Inventory (.xlsx)
            </CardTitle>
            <CardDescription className="pt-1">
              {summary.productsCount} unit(s) in stock • {summary.totalNetWeightG.toFixed(3)} g net metal
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline" className="w-full sm:w-auto">
              <a href={buildUrl("stock")}>
                <Download className="h-3.5 w-3.5" /> Download Stock Excel
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
