"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download, Calendar, Receipt, Scale } from "lucide-react";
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
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BarChart3 className="h-5 w-5 text-[#4F46E5]" />
          Showroom, Invoices &amp; Accountant Reports (Date-Wise Excel)
        </h1>
        <p className="text-xs text-slate-500">
          Select any timeframe (up to 3 years or custom dates) to download exact-decimal Excel sheets with totals, CGST/SGST splits &amp; metal ledgers.
        </p>
      </div>

      {/* Date Range Filter Bar */}
      <Card>
        <CardContent className="p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="font-semibold text-slate-700 flex items-center gap-1.5 mr-2">
              <Calendar className="h-3.5 w-3.5 text-[#4F46E5]" /> Quick Period:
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
                className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
                  !fromDate && !toDate && range === key
                    ? "bg-[#4F46E5] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">From:</span>
              <Input type="date" className="h-8 w-40 text-xs" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500">To:</span>
              <Input type="date" className="h-8 w-40 text-xs" value={toDate} onChange={(e) => setToDate(e.target.value)} />
            </div>
            {(fromDate || toDate) && (
              <Badge variant="gold">Custom Date Range Active</Badge>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5"><Receipt className="h-4 w-4 text-[#4F46E5]" /> Sales &amp; Customer Invoices (.xlsx)</CardTitle>
            <CardDescription>
              {summary.invoicesCount} invoice(s) • ₹{summary.salesSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} total billing (exact totals row)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <a href={buildUrl("sales")}>
                <Download className="h-3.5 w-3.5" /> Download Sales Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5"><BarChart3 className="h-4 w-4 text-[#C9A35C]" /> Accountant GST &amp; Tax Summary (.xlsx)</CardTitle>
            <CardDescription>
              Exact CGST 1.5% + SGST 1.5% split • Total GST: ₹{summary.gstSum.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline">
              <a href={buildUrl("gst")}>
                <Download className="h-3.5 w-3.5" /> Download GST Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5"><Scale className="h-4 w-4 text-[#C9A35C]" /> Gold &amp; Silver Metal Ledger (.xlsx)</CardTitle>
            <CardDescription>
              Append-only date-wise IN/OUT movements, purity conversions &amp; net fine weight
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline">
              <a href={buildUrl("metal")}>
                <Download className="h-3.5 w-3.5" /> Download Metal Ledger Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Stock Valuation &amp; Inventory (.xlsx)</CardTitle>
            <CardDescription>
              {summary.productsCount} unit(s) in stock • {summary.totalNetWeightG.toFixed(3)} g net metal
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline">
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
