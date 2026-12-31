"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BookOpen,
  Download,
  Plus,
  IndianRupee,
  Scale,
  TrendingUp,
  AlertCircle,
  CheckCircle2,
  ArrowDownLeft,
  ArrowUpRight,
  FileSpreadsheet,
  Pencil,
  Calendar,
  RotateCcw,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { sanitizeSpreadsheetCell } from "@/lib/security";
import { showToast } from "@/components/ui/toaster";

interface AccountsSummary {
  totalSalesRevenue: string;
  totalGstCollected: string;
  cgstCollected: string;
  sgstCollected: string;
  totalPurchases: string;
  totalExpenses: string;
  totalReceivables: string;
  totalPayables: string;
  netContribution: string;
  invoiceCount: number;
  accountBalances: Array<{ accountName: string; balance: string }>;
  metalBalances: Array<{ accountScope: string; grossWeightG: string; fineWeightG: string }>;
}

const QUICK_PRESETS: Array<{
  label: string;
  voucherType: "EXPENSE" | "RECEIPT" | "PAYMENT";
  accountName: "CASH" | "BANK" | "UPI" | "CARD" | "EXPENSE" | "RENT" | "SALARY" | "ELECTRICITY" | "HALLMARKING" | "MISC";
  paymentMode: "CASH" | "UPI" | "CARD" | "BANK_TRANSFER";
  description: string;
}> = [
  { label: "Shop Rent", voucherType: "EXPENSE", accountName: "RENT", paymentMode: "BANK_TRANSFER", description: "Monthly showroom rent" },
  { label: "Staff Salary", voucherType: "EXPENSE", accountName: "SALARY", paymentMode: "BANK_TRANSFER", description: "Staff monthly salary" },
  { label: "Electricity Bill", voucherType: "EXPENSE", accountName: "ELECTRICITY", paymentMode: "UPI", description: "Showroom electricity bill" },
  { label: "Hallmarking Fee", voucherType: "EXPENSE", accountName: "HALLMARKING", paymentMode: "CASH", description: "BIS HUID hallmarking charges" },
  { label: "Customer Payment In", voucherType: "RECEIPT", accountName: "CASH", paymentMode: "UPI", description: "Customer balance payment received" },
  { label: "Tea / Misc Expense", voucherType: "EXPENSE", accountName: "MISC", paymentMode: "CASH", description: "Daily showroom misc expense" },
];

export default function AccountsAndAuditPage() {
  const [data, setData] = useState<{
    summary?: AccountsSummary;
    periodProfit?: {
      periodLabel: string;
      invoiceCount: number;
      grossSalesInclGst: string;
      salesReturns: string;
      outputGst: string;
      netSalesExGst: string;
      purchasesExGst: string;
      inputGst: string;
      netGstPayable: string;
      operatingExpenses: string;
      netProfit: string;
    };
    filteredSummary?: {
      periodLabel: string;
      entryCount: number;
      totalIn: string;
      totalOut: string;
      netCashflow: string;
    };
    canEditEntries?: boolean;
    metalLedger: Array<{ id: string; accountScope: string; direction: string; purityLabel: string; grossWeightG: string; fineWeightG: string; description: string; createdAt: string }>;
    financialLedger: Array<{ id: string; accountName: string; direction: string; amount: string; referenceType: string; description: string; createdAt: string }>;
    auditLogs: Array<{ id: string; action: string; entityType: string; summary: string; createdAt: string; user: { name: string } | null }>;
  }>({ metalLedger: [], financialLedger: [], auditLogs: [] });

  const [filterMonth, setFilterMonth] = useState<string>("");
  const [filterFrom, setFilterFrom] = useState<string>("");
  const [filterTo, setFilterTo] = useState<string>("");
  const [editEntry, setEditEntry] = useState<{
    id: string;
    accountName: string;
    direction: "IN" | "OUT";
    amount: string;
    description: string;
  } | null>(null);

  const [voucher, setVoucher] = useState({
    voucherType: "EXPENSE" as "EXPENSE" | "RECEIPT" | "PAYMENT",
    accountName: "RENT" as "CASH" | "BANK" | "UPI" | "CARD" | "EXPENSE" | "RENT" | "SALARY" | "ELECTRICITY" | "HALLMARKING" | "MISC",
    paymentMode: "CASH" as "CASH" | "UPI" | "CARD" | "BANK_TRANSFER",
    amount: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load(opts?: { month?: string; from?: string; to?: string }) {
    const sp = new URLSearchParams();
    const m = opts?.month !== undefined ? opts.month : filterMonth;
    const f = opts?.from !== undefined ? opts.from : filterFrom;
    const t = opts?.to !== undefined ? opts.to : filterTo;
    if (f || t) {
      if (f) sp.set("from", f);
      if (t) sp.set("to", t);
    } else if (m) {
      sp.set("month", m);
    }
    const qs = sp.toString();
    const res = await fetch(`/api/accounts${qs ? `?${qs}` : ""}`);
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveEditedEntry(e: React.FormEvent) {
    e.preventDefault();
    if (!editEntry) return;
    setMsg("");
    setErr("");
    const res = await fetch("/api/accounts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id: editEntry.id,
        accountName: editEntry.accountName,
        direction: editEntry.direction,
        amount: Number(editEntry.amount),
        description: editEntry.description,
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      const m = typeof json.error === "string" ? json.error : "Could not update entry.";
      setErr(m);
      showToast.error(m);
      return;
    }
    setMsg("Entry updated & recorded in Audit Log.");
    showToast.success("Entry updated & recorded in Audit Log.");
    setEditEntry(null);
    await load();
  }

  async function postVoucher(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    setSaving(true);
    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...voucher, amount: Number(voucher.amount) }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        const m = typeof json.error === "string" ? json.error : "Could not save entry.";
        setErr(m);
        showToast.error(m);
        return;
      }
      const okMsg = `Saved ${voucher.voucherType === "RECEIPT" ? "Money In" : "Money Out"} entry of ₹${Number(voucher.amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} (${voucher.accountName}).`;
      setMsg(okMsg);
      showToast.success(okMsg);
      setVoucher({ ...voucher, amount: "", description: "" });
      await load();
    } finally {
      setSaving(false);
    }
  }

  function exportCsv(filename: string, headers: string[], rows: string[][]) {
    const lines = [
      headers.map(sanitizeSpreadsheetCell).join(","),
      ...rows.map((r) => r.map((c) => `"${sanitizeSpreadsheetCell(c).replace(/"/g, '""')}"`).join(",")),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const s = data.summary;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#4F46E5]" />
            Accounts, Cashbook &amp; GST Summary
          </h1>
          <p className="text-xs text-slate-500">
            Track daily money in/out, shop expenses, GST tax for your CA, and gold held by karigars — all in one simple place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" asChild>
            <Link href="/showroom/reports">
              <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" /> Date-Wise Excel Reports
            </Link>
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportCsv(
                "OrnaOS_Money_Ledger.csv",
                ["Date", "Category", "Type", "Direction", "Amount (INR)", "Description"],
                data.financialLedger.map((f) => [
                  new Date(f.createdAt).toLocaleString("en-IN"),
                  f.accountName,
                  f.referenceType,
                  f.direction,
                  f.amount,
                  f.description,
                ])
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> Money CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportCsv(
                "OrnaOS_Gold_Ledger.csv",
                ["Date", "Where", "Direction", "Purity", "Gross (g)", "Fine (g)", "Description"],
                data.metalLedger.map((m) => [
                  new Date(m.createdAt).toLocaleString("en-IN"),
                  m.accountScope,
                  m.direction,
                  m.purityLabel,
                  m.grossWeightG,
                  m.fineWeightG,
                  m.description,
                ])
              )
            }
          >
            <Download className="h-3.5 w-3.5" /> Gold CSV
          </Button>
        </div>
      </div>

      {/* Simple 3-Step Workflow Guide */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
        <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-3 flex items-start gap-2.5">
          <span className="h-6 w-6 shrink-0 rounded-full bg-[#4F46E5] text-white font-bold flex items-center justify-center text-[11px]">1</span>
          <div>
            <p className="font-semibold text-slate-900">Record Daily Cash or Expense</p>
            <p className="text-slate-600 text-[11px]">Tap a quick button below (Rent, Salary, Electricity) and enter the amount.</p>
          </div>
        </div>
        <div className="rounded-xl border border-emerald-100 bg-emerald-50/50 p-3 flex items-start gap-2.5">
          <span className="h-6 w-6 shrink-0 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-[11px]">2</span>
          <div>
            <p className="font-semibold text-slate-900">Check Sales, GST &amp; Gold Balance</p>
            <p className="text-slate-600 text-[11px]">Sales invoices &amp; karigar gold automatically update the cards below.</p>
          </div>
        </div>
        <div className="rounded-xl border border-amber-200 bg-amber-50/50 p-3 flex items-start gap-2.5">
          <span className="h-6 w-6 shrink-0 rounded-full bg-[#C9A35C] text-white font-bold flex items-center justify-center text-[11px]">3</span>
          <div>
            <p className="font-semibold text-slate-900">Share Reports With Your CA</p>
            <p className="text-slate-600 text-[11px]">Use Money CSV, Gold CSV, or Date-Wise Excel Reports anytime.</p>
          </div>
        </div>
      </div>

      {/* Live Plain-English Summary Cards */}
      {s && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <Card className="border-emerald-200/80 bg-emerald-50/20">
            <CardContent className="p-3.5">
              <span className="text-emerald-800 font-medium">Total Sales (In)</span>
              <p className="mt-1 text-base font-bold tabular-nums text-emerald-700">₹{Number(s.totalSalesRevenue).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-[10px] text-slate-500">From {s.invoiceCount} bill(s)</p>
            </CardContent>
          </Card>
          <Card className="border-indigo-200/80 bg-indigo-50/20">
            <CardContent className="p-3.5">
              <span className="text-indigo-800 font-medium">GST Collected</span>
              <p className="mt-1 text-base font-bold tabular-nums text-[#4F46E5]">₹{Number(s.totalGstCollected).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-[10px] text-slate-500">
                CGST ₹{Number(s.cgstCollected).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} + SGST ₹{Number(s.sgstCollected).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <span className="text-slate-600 font-medium">Purchases</span>
              <p className="mt-1 text-base font-bold tabular-nums text-slate-900">₹{Number(s.totalPurchases).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-[10px] text-slate-500">Supplier due: ₹{Number(s.totalPayables).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </CardContent>
          </Card>
          <Card className="border-red-200/80 bg-red-50/20">
            <CardContent className="p-3.5">
              <span className="text-red-700 font-medium">Shop Expenses (Out)</span>
              <p className="mt-1 text-base font-bold tabular-nums text-red-600">₹{Number(s.totalExpenses).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-[10px] text-slate-500">Rent, salary, bills, etc.</p>
            </CardContent>
          </Card>
          <Card className="border-amber-200/80 bg-amber-50/20">
            <CardContent className="p-3.5">
              <span className="text-amber-800 font-medium">To Collect (Due)</span>
              <p className="mt-1 text-base font-bold tabular-nums text-amber-700">₹{Number(s.totalReceivables).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
              <p className="text-[10px] text-slate-500">Pending from customers</p>
            </CardContent>
          </Card>
          <Card className="border-slate-300 bg-slate-50/60">
            <CardContent className="p-3.5">
              <span className="text-slate-700 font-medium flex items-center gap-1"><TrendingUp className="h-3 w-3 text-emerald-600" /> Net Profit Est.</span>
              <p className={`mt-1 text-base font-bold tabular-nums ${Number(s.netContribution) >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                ₹{Number(s.netContribution).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
              <p className="text-[10px] text-slate-500">Net sales (ex-GST &amp; returns) − purchases − expenses</p>
            </CardContent>
          </Card>
        </div>
      )}

      {data.periodProfit && (
        <Card className="border-indigo-200 bg-indigo-50/30">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm flex items-center justify-between gap-2 flex-wrap">
              <span className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-indigo-600" />
                Calculator-Exact Profit &amp; GST ({data.periodProfit.periodLabel})
              </span>
              <span className={`text-base font-bold tabular-nums ${Number(data.periodProfit.netProfit) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                Net Profit: ₹{Number(data.periodProfit.netProfit).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </span>
            </CardTitle>
            <CardDescription className="text-[11px]">
              Formula: (Gross Sales − Output GST − Sales Returns) − Purchases (ex-GST) − Operating Expenses = Net Profit (cash basis)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 text-xs tabular-nums">
              <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                <p className="text-[10px] text-slate-500">Gross Sales ({data.periodProfit.invoiceCount})</p>
                <p className="font-semibold text-slate-900">₹{Number(data.periodProfit.grossSalesInclGst).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                <p className="text-[10px] text-slate-500">− Output GST</p>
                <p className="font-semibold text-slate-900">₹{Number(data.periodProfit.outputGst).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                <p className="text-[10px] text-slate-500">− Sales Returns</p>
                <p className="font-semibold text-red-700">₹{Number(data.periodProfit.salesReturns).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                <p className="text-[10px] text-slate-500">= Net Sales (ex-GST)</p>
                <p className="font-semibold text-indigo-700">₹{Number(data.periodProfit.netSalesExGst).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                <p className="text-[10px] text-slate-500">− Purchases (ex-GST)</p>
                <p className="font-semibold text-slate-900">₹{Number(data.periodProfit.purchasesExGst).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                <p className="text-[10px] text-slate-500">− Expenses | Net GST</p>
                <p className="font-semibold text-slate-900">₹{Number(data.periodProfit.operatingExpenses).toLocaleString("en-IN", { minimumFractionDigits: 2 })} | ₹{Number(data.periodProfit.netGstPayable).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      <Tabs defaultValue="summary">
        <TabsList>
          <TabsTrigger value="summary">Daily Cashbook &amp; Add Entry</TabsTrigger>
          <TabsTrigger value="financial">All Money Entries ({data.financialLedger.length})</TabsTrigger>
          <TabsTrigger value="metal">All Gold Entries ({data.metalLedger.length})</TabsTrigger>
          <TabsTrigger value="audit">Activity Log ({data.auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="grid grid-cols-1 lg:grid-cols-12 gap-4 text-xs mt-3">
          {/* LEFT: Add Daily Entry Form with One-Click Presets */}
          <Card className="lg:col-span-5">
            <CardHeader className="pb-3">
              <CardTitle className="flex items-center gap-1.5 text-sm">
                <IndianRupee className="h-4 w-4 text-[#4F46E5]" /> Add Daily Money Entry
              </CardTitle>
              <CardDescription>Click a quick button below or fill manually to record money in/out</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div>
                <p className="text-[11px] font-medium text-slate-500 mb-1.5">Quick Fill (1-Click)</p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PRESETS.map((p) => (
                    <button
                      key={p.label}
                      type="button"
                      onClick={() =>
                        setVoucher({
                          ...voucher,
                          voucherType: p.voucherType,
                          accountName: p.accountName,
                          paymentMode: p.paymentMode,
                          description: p.description,
                        })
                      }
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-medium cursor-pointer transition-colors ${
                        voucher.accountName === p.accountName && voucher.voucherType === p.voucherType
                          ? "bg-[#4F46E5] text-white border-[#4F46E5]"
                          : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-200"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={postVoucher} className="space-y-2.5 border-t border-slate-100 pt-3">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-600 font-medium">Is Money Coming In or Out?</label>
                    <select
                      value={voucher.voucherType}
                      onChange={(e) => setVoucher({ ...voucher, voucherType: e.target.value as "EXPENSE" | "RECEIPT" | "PAYMENT" })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    >
                      <option value="EXPENSE">Money Out — Shop Expense</option>
                      <option value="PAYMENT">Money Out — Pay Someone</option>
                      <option value="RECEIPT">Money In — Received</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium">Category</label>
                    <select
                      value={voucher.accountName}
                      onChange={(e) => setVoucher({ ...voucher, accountName: e.target.value as typeof voucher.accountName })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    >
                      {["RENT", "SALARY", "ELECTRICITY", "HALLMARKING", "EXPENSE", "CASH", "BANK", "UPI", "CARD", "MISC"].map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-600 font-medium">Amount (₹) *</label>
                    <Input type="number" step="0.01" min="1" placeholder="e.g. 15000" value={voucher.amount} onChange={(e) => setVoucher({ ...voucher, amount: e.target.value })} required />
                  </div>
                  <div>
                    <label className="text-slate-600 font-medium">Payment Method</label>
                    <select
                      value={voucher.paymentMode}
                      onChange={(e) => setVoucher({ ...voucher, paymentMode: e.target.value as typeof voucher.paymentMode })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    >
                      <option value="CASH">Cash</option>
                      <option value="UPI">UPI</option>
                      <option value="BANK_TRANSFER">Bank Transfer</option>
                      <option value="CARD">Card</option>
                    </select>
                  </div>
                </div>
                <div>
                  <label className="text-slate-600 font-medium">Note / Reason *</label>
                  <Input placeholder="e.g. December shop rent paid" value={voucher.description} onChange={(e) => setVoucher({ ...voucher, description: e.target.value })} required />
                </div>
                <Button type="submit" disabled={saving} className="w-full">
                  <Plus className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save Entry to Cashbook"}
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* RIGHT: Simple Plain-English Summaries */}
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm">Money Summary by Category</CardTitle>
                  <CardDescription>Total received vs spent in each category</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(s?.accountBalances || []).map((a) => {
                    const num = Number(a.balance);
                    const isPositive = num >= 0;
                    return (
                      <div key={a.accountName} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2.5 bg-slate-50/40">
                        <div>
                          <p className="font-semibold text-slate-900">{a.accountName}</p>
                          <p className="text-[10px] text-slate-500">{isPositive ? "Received (Money In)" : "Spent / Paid (Money Out)"}</p>
                        </div>
                        <Badge variant={isPositive ? "success" : "destructive"} className="tabular-nums font-bold">
                          {isPositive ? "+" : "-"} ₹{Math.abs(num).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </Badge>
                      </div>
                    );
                  })}
                  {(!s || s.accountBalances.length === 0) && (
                    <p className="text-slate-400 text-center py-4">No money entries recorded yet.</p>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="flex items-center gap-1.5 text-sm">
                    <Scale className="h-4 w-4 text-[#C9A35C]" /> Gold Held by Workshop
                  </CardTitle>
                  <CardDescription>Live gold balance issued to karigars / vault</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2">
                  {(s?.metalBalances || []).map((m) => {
                    const fine = Number(m.fineWeightG);
                    const gross = Number(m.grossWeightG);
                    const isNeg = fine < 0;
                    return (
                      <div key={m.accountScope} className={`rounded-lg border p-3 ${isNeg ? "border-red-300 bg-red-50/60" : "border-amber-200 bg-amber-50/40"}`}>
                        <div className="flex items-center justify-between">
                          <span className="font-semibold text-slate-900">{m.accountScope}</span>
                          <span className={`font-bold tabular-nums ${isNeg ? "text-red-700" : "text-[#967332]"}`}>
                            {fine.toFixed(3)}g fine
                          </span>
                        </div>
                        <p className={`text-[10px] mt-1 ${isNeg ? "text-red-700 font-medium" : "text-slate-600"}`}>
                          {isNeg
                            ? `NEGATIVE / SHORTAGE (${gross.toFixed(3)}g gross). Verify opening stock or missing METAL IN entry in ${m.accountScope}.`
                            : `Available balance (${gross.toFixed(3)}g gross weight in ${m.accountScope.toLowerCase()}).`}
                        </p>
                      </div>
                    );
                  })}
                  {(!s || s.metalBalances.length === 0) && (
                    <p className="text-slate-400 text-center py-4">No gold movements recorded yet.</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Recent Cashbook Entries with Month-wise, Date-wise Filters, Totals & Owner Edit */}
            <Card>
              <CardHeader className="pb-3 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <CardTitle className="text-sm">Recent Entries (Cashbook)</CardTitle>
                    <CardDescription>
                      Showing: <strong>{data.filteredSummary?.periodLabel || "All Time"}</strong> • Filter month-wise or date-wise &amp; edit anytime
                    </CardDescription>
                  </div>
                  {(filterMonth || filterFrom || filterTo) && (
                    <Button
                      size="sm"
                      variant="outline"
                      type="button"
                      onClick={() => {
                        setFilterMonth("");
                        setFilterFrom("");
                        setFilterTo("");
                        void load({ month: "", from: "", to: "" });
                      }}
                    >
                      <RotateCcw className="h-3 w-3" /> Reset
                    </Button>
                  )}
                </div>

                {/* Month & Custom Date Filter Bar */}
                <div className="flex flex-wrap items-end gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 text-[11px]">
                  <div>
                    <label className="block text-slate-500 font-medium mb-0.5">Month-wise</label>
                    <Input
                      type="month"
                      value={filterMonth}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFilterMonth(val);
                        setFilterFrom("");
                        setFilterTo("");
                        void load({ month: val, from: "", to: "" });
                      }}
                      className="h-8 w-36 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 font-medium mb-0.5">From Date</label>
                    <Input
                      type="date"
                      value={filterFrom}
                      onChange={(e) => {
                        setFilterFrom(e.target.value);
                        setFilterMonth("");
                      }}
                      className="h-8 w-36 bg-white text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 font-medium mb-0.5">To Date</label>
                    <Input
                      type="date"
                      value={filterTo}
                      onChange={(e) => {
                        setFilterTo(e.target.value);
                        setFilterMonth("");
                      }}
                      className="h-8 w-36 bg-white text-xs"
                    />
                  </div>
                  <Button
                    size="sm"
                    type="button"
                    onClick={() => void load()}
                    disabled={!filterFrom && !filterTo && !filterMonth}
                  >
                    <Calendar className="h-3.5 w-3.5" /> Apply
                  </Button>
                </div>

                {/* Period Totals Strip */}
                {data.filteredSummary && (
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                    <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-2">
                      <p className="text-[10px] text-slate-500">Entries</p>
                      <p className="font-bold text-slate-900 tabular-nums">{data.filteredSummary.entryCount}</p>
                    </div>
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-2.5 py-2">
                      <p className="text-[10px] text-emerald-700">Total Money In</p>
                      <p className="font-bold text-emerald-800 tabular-nums">+ ₹{Number(data.filteredSummary.totalIn).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    </div>
                    <div className="rounded-lg border border-red-200 bg-red-50/70 px-2.5 py-2">
                      <p className="text-[10px] text-red-700">Total Money Out</p>
                      <p className="font-bold text-red-700 tabular-nums">- ₹{Number(data.filteredSummary.totalOut).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
                    </div>
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 px-2.5 py-2">
                      <p className="text-[10px] text-indigo-700">Net Cashflow</p>
                      <p className={`font-bold tabular-nums ${Number(data.filteredSummary.netCashflow) >= 0 ? "text-emerald-800" : "text-red-700"}`}>
                        ₹{Number(data.filteredSummary.netCashflow).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </p>
                    </div>
                  </div>
                )}
              </CardHeader>
              <CardContent className="space-y-2">
                {data.financialLedger.map((f) => (
                  <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/50 px-3 py-2">
                    <div className="flex items-center gap-2.5">
                      <span className={`h-7 w-7 shrink-0 rounded-full flex items-center justify-center ${f.direction === "IN" ? "bg-emerald-100 text-emerald-700" : "bg-red-100 text-red-700"}`}>
                        {f.direction === "IN" ? <ArrowDownLeft className="h-3.5 w-3.5" /> : <ArrowUpRight className="h-3.5 w-3.5" />}
                      </span>
                      <div>
                        <p className="font-semibold text-slate-800">{f.accountName} — {f.description}</p>
                        <p className="text-[10px] text-slate-400">{new Date(f.createdAt).toLocaleString("en-IN")}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className={`font-bold tabular-nums ${f.direction === "IN" ? "text-emerald-700" : "text-red-600"}`}>
                        {f.direction === "IN" ? "+" : "-"} ₹{Number(f.amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      {data.canEditEntries && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            setEditEntry({
                              id: f.id,
                              accountName: f.accountName,
                              direction: f.direction === "IN" ? "IN" : "OUT",
                              amount: String(Number(f.amount)),
                              description: f.description,
                            })
                          }
                        >
                          <Pencil className="h-3 w-3" /> Edit
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
                {data.financialLedger.length === 0 && (
                  <p className="text-slate-400 text-center py-4">No entries found for this period.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="financial">
          <Card>
            <CardHeader>
              <CardTitle>All Money Entries</CardTitle>
              <CardDescription>Every saved payment, receipt &amp; expense cannot be deleted for full audit safety</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.financialLedger.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-semibold">{f.accountName} • {f.referenceType}</p>
                    <p className="text-slate-500">{f.description} • {new Date(f.createdAt).toLocaleString("en-IN")}</p>
                  </div>
                  <Badge variant={f.direction === "IN" ? "success" : "destructive"}>
                    {f.direction === "IN" ? "IN +" : "OUT -"} ₹{Number(f.amount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                  </Badge>
                </div>
              ))}
              {data.financialLedger.length === 0 && <p className="text-slate-400 text-center py-6">No money entries yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metal">
          <Card>
            <CardHeader>
              <CardTitle>All Gold &amp; Silver Entries</CardTitle>
              <CardDescription>Complete history of gold issued to or received from karigars and vault</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.metalLedger.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-semibold">{m.accountScope} • {m.purityLabel}</p>
                    <p className="text-slate-500">{m.description} • {new Date(m.createdAt).toLocaleString("en-IN")}</p>
                  </div>
                  <Badge variant={m.direction === "IN" ? "gold" : "secondary"}>
                    {m.direction} {Number(m.grossWeightG).toFixed(3)}g ({Number(m.fineWeightG).toFixed(3)}g fine)
                  </Badge>
                </div>
              ))}
              {data.metalLedger.length === 0 && <p className="text-slate-400 text-center py-6">No gold entries yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle>Activity &amp; Security Log</CardTitle>
              <CardDescription>Who changed or saved what, with exact timestamp</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.auditLogs.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-mono font-semibold text-[#4F46E5]">{a.action}</p>
                    <p className="text-slate-600">{a.summary}</p>
                  </div>
                  <span className="text-slate-400">{a.user?.name ?? "System"} • {new Date(a.createdAt).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Owner Edit Entry Dialog (Audit Logged) */}
      <Dialog open={Boolean(editEntry)} onOpenChange={(open) => !open && setEditEntry(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="text-sm">Edit Cashbook Entry (Audit Logged)</DialogTitle>
          </DialogHeader>
          {editEntry && (
            <form onSubmit={saveEditedEntry} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-medium text-slate-600">Type</label>
                  <select
                    value={editEntry.direction}
                    onChange={(e) => setEditEntry({ ...editEntry, direction: e.target.value as "IN" | "OUT" })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                  >
                    <option value="IN">Money In (+)</option>
                    <option value="OUT">Money Out (-)</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-600">Category</label>
                  <select
                    value={editEntry.accountName}
                    onChange={(e) => setEditEntry({ ...editEntry, accountName: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                  >
                    {["RENT", "SALARY", "ELECTRICITY", "HALLMARKING", "EXPENSE", "CASH", "BANK", "UPI", "CARD", "MISC"].map((a) => (
                      <option key={a} value={a}>{a}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="font-medium text-slate-600">Amount (₹)</label>
                <Input
                  type="number"
                  step="0.01"
                  min="1"
                  required
                  value={editEntry.amount}
                  onChange={(e) => setEditEntry({ ...editEntry, amount: e.target.value })}
                />
              </div>
              <div>
                <label className="font-medium text-slate-600">Note / Description</label>
                <Input
                  required
                  value={editEntry.description}
                  onChange={(e) => setEditEntry({ ...editEntry, description: e.target.value })}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditEntry(null)}>Cancel</Button>
                <Button type="submit" size="sm">Save Changes</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
