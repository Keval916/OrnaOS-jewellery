"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import {
  BookOpen,
  RefreshCw,
  Download,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  FileCode2,
  Scale,
  ClipboardCheck,
  Plus,
  Calculator,
  Landmark,
  ReceiptIndianRupee,
  Printer,
  Search,
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  ShieldCheck,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface LedgerPosting {
  ledgerName: string;
  group: string;
  debit: string;
  credit: string;
}

interface VoucherRow {
  id: string;
  voucherNo: string;
  voucherType: string;
  sourceType: string;
  partyName: string;
  amountINR: string;
  gstAmountINR: string;
  goldFineG: string;
  stoneCarat: string;
  narration: string;
  status: "PENDING_APPROVAL" | "APPROVED" | "REJECTED";
  approvedBy: string | null;
  voucherDate: string;
  postings?: LedgerPosting[];
  totalDebit?: string;
  totalCredit?: string;
  isBalanced?: boolean;
}

interface TrialBalanceData {
  rows: Array<{
    ledgerName: string;
    group: string;
    totalDebit: string;
    totalCredit: string;
    closingAmount: string;
    closingSide: "Dr" | "Cr";
  }>;
  totalDebit: string;
  totalCredit: string;
  difference: string;
  isBalanced: boolean;
}

interface ProfitAndLossData {
  salesGross: string;
  salesReturns: string;
  netSales: string;
  purchasesGross: string;
  purchaseReturns: string;
  netPurchases: string;
  directExpenses: string;
  grossProfit: string;
  indirectExpenses: string;
  netProfit: string;
}

interface BalanceSheetData {
  assets: Array<{ label: string; group: string; amount: string }>;
  liabilities: Array<{ label: string; group: string; amount: string }>;
  totalAssets: string;
  totalLiabilities: string;
  difference: string;
  note: string;
}

interface GstSummaryData {
  outputCgst: string;
  outputSgst: string;
  outputTotal: string;
  inputCgst: string;
  inputSgst: string;
  inputTotal: string;
  netPayable: string;
  itcAvailable: string;
}

interface KarigarHisabRow {
  karigarId: string;
  code: string;
  name: string;
  issuedG: string;
  returnedG: string;
  scrapG: string;
  goldBalanceFineG: string;
  lossWeightG: string;
  lossPct: string;
  tolerancePct: string;
  needsOwnerAlert: boolean;
  stoneWithKarigar: number;
  stoneLost: number;
}

interface ChecklistItem {
  key: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface TallyPreviewRow {
  index: number;
  voucherNo: string;
  voucherType: string;
  partyName: string;
  date: string;
  amount: string;
}

const fmt = (v?: string | number) =>
  `₹${Number(v ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const VOUCHER_TYPES = ["ALL", "SALES", "PURCHASE", "RECEIPT", "PAYMENT", "CONTRA", "JOURNAL", "DEBIT_NOTE", "CREDIT_NOTE", "JOB_ISSUE", "JOB_RETURN"];

const VOUCHER_TYPE_STYLE: Record<string, string> = {
  SALES: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PURCHASE: "bg-indigo-50 text-indigo-700 border-indigo-200",
  RECEIPT: "bg-teal-50 text-teal-700 border-teal-200",
  PAYMENT: "bg-amber-50 text-amber-700 border-amber-200",
  CONTRA: "bg-slate-100 text-slate-700 border-slate-200",
  JOURNAL: "bg-purple-50 text-purple-700 border-purple-200",
  DEBIT_NOTE: "bg-orange-50 text-orange-700 border-orange-200",
  CREDIT_NOTE: "bg-rose-50 text-rose-700 border-rose-200",
  JOB_ISSUE: "bg-yellow-50 text-yellow-800 border-yellow-200",
  JOB_RETURN: "bg-cyan-50 text-cyan-800 border-cyan-200",
};

export default function OrnaBooksPage() {
  const [vouchers, setVouchers] = useState<VoucherRow[]>([]);
  const [trialBalance, setTrialBalance] = useState<TrialBalanceData | null>(null);
  const [pnl, setPnl] = useState<ProfitAndLossData | null>(null);
  const [balanceSheet, setBalanceSheet] = useState<BalanceSheetData | null>(null);
  const [gst, setGst] = useState<GstSummaryData | null>(null);
  const [karigarHisab, setKarigarHisab] = useState<KarigarHisabRow[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItem[]>([]);
  const [valuation, setValuation] = useState<{
    stoneCount: number;
    stoneTotalCarat: string;
    stoneTotalCostINR: string;
    stoneWeightedAvgPerCarat: string;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Easy Search & Filter controls
  const [voucherSearch, setVoucherSearch] = useState("");
  const [voucherTypeFilter, setVoucherTypeFilter] = useState("ALL");
  const [karigarOnlyAlerts, setKarigarOnlyAlerts] = useState(false);

  // Manual Tally Voucher Entry Modal
  const [newOpen, setNewOpen] = useState(false);
  const [entryMode, setEntryMode] = useState<"QUICK" | "MANUAL">("QUICK");
  const [manualLines, setManualLines] = useState<Array<{ ledgerName: string; side: "Dr" | "Cr"; amount: string }>>([
    { ledgerName: "Cash", side: "Dr", amount: "" },
    { ledgerName: "Sales Account", side: "Cr", amount: "" },
  ]);
  const [form, setForm] = useState({
    voucherType: "RECEIPT" as "SALES" | "PURCHASE" | "RECEIPT" | "PAYMENT" | "CONTRA" | "JOURNAL" | "DEBIT_NOTE" | "CREDIT_NOTE",
    partyName: "",
    taxableAmount: "",
    gstPct: "0",
    goldFineG: "0",
    stoneCarat: "0",
    narration: "",
    voucherDate: new Date().toISOString().slice(0, 10),
  });

  // Tally XML Import Preview
  const [xmlInput, setXmlInput] = useState("");
  const [tallyPreview, setTallyPreview] = useState<TallyPreviewRow[]>([]);
  const [tallyNotice, setTallyNotice] = useState("");

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/ornabooks");
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setErr(typeof j.error === "string" ? j.error : "Could not load OrnaBooks.");
        return;
      }
      const data = await res.json();
      setVouchers(data.vouchers || []);
      setTrialBalance(data.trialBalance || null);
      setPnl(data.profitAndLoss || null);
      setBalanceSheet(data.balanceSheet || null);
      setGst(data.gstSummary || null);
      setKarigarHisab(data.karigarHisab || []);
      setChecklist(data.checklist || []);
      setValuation(data.stockValuation || null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const filteredVouchers = useMemo(() => {
    const q = voucherSearch.trim().toLowerCase();
    return vouchers.filter((v) => {
      if (voucherTypeFilter !== "ALL" && v.voucherType !== voucherTypeFilter) return false;
      if (!q) return true;
      return (
        v.voucherNo.toLowerCase().includes(q) ||
        v.partyName.toLowerCase().includes(q) ||
        v.narration.toLowerCase().includes(q) ||
        v.voucherType.toLowerCase().includes(q)
      );
    });
  }, [vouchers, voucherSearch, voucherTypeFilter]);

  const filteredKarigars = useMemo(
    () => (karigarOnlyAlerts ? karigarHisab.filter((k) => k.needsOwnerAlert) : karigarHisab),
    [karigarHisab, karigarOnlyAlerts],
  );

  async function syncAutoVouchers() {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/ornabooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "SYNC_AUTO_VOUCHERS" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Sync failed.");
        return;
      }
      setMsg(`Synced ${data.createdCount} new auto-voucher(s) from Sales & Purchases.`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function createVoucher(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const payload =
        entryMode === "MANUAL"
          ? {
              action: "CREATE_VOUCHER",
              voucherType: form.voucherType,
              partyName: form.partyName || manualLines[0]?.ledgerName || "Manual Entry",
              taxableAmount: 0,
              gstPct: 0,
              goldFineG: Number(form.goldFineG || 0),
              stoneCarat: Number(form.stoneCarat || 0),
              narration: form.narration,
              voucherDate: form.voucherDate,
              manualLines: manualLines
                .filter((l) => l.ledgerName.trim() && Number(l.amount) > 0)
                .map((l) => ({
                  ledgerName: l.ledgerName.trim(),
                  side: l.side,
                  amount: Number(l.amount),
                })),
            }
          : {
              action: "CREATE_VOUCHER",
              voucherType: form.voucherType,
              partyName: form.partyName,
              taxableAmount: Number(form.taxableAmount),
              gstPct: Number(form.gstPct || 0),
              goldFineG: Number(form.goldFineG || 0),
              stoneCarat: Number(form.stoneCarat || 0),
              narration: form.narration,
              voucherDate: form.voucherDate,
            };

      const res = await fetch("/api/ornabooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Could not create voucher.");
        return;
      }
      setMsg(`Posted balanced ${form.voucherType} voucher ${data.voucher.voucherNo} (Dr = Cr).`);
      setNewOpen(false);
      setForm({ ...form, partyName: "", taxableAmount: "", narration: "", goldFineG: "0", stoneCarat: "0" });
      setManualLines([
        { ledgerName: "Cash", side: "Dr", amount: "" },
        { ledgerName: "Sales Account", side: "Cr", amount: "" },
      ]);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function reviewVoucher(voucherId: string, decision: "APPROVED" | "REJECTED") {
    setBusy(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/ornabooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "REVIEW_VOUCHER", voucherId, decision }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Could not update voucher.");
        return;
      }
      setMsg(`Voucher ${data.voucher.voucherNo} marked ${decision}.`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function previewTallyXml() {
    setErr("");
    setTallyNotice("");
    setTallyPreview([]);
    const res = await fetch("/api/ornabooks/tally", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ xmlContent: xmlInput }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(typeof data.error === "string" ? data.error : "Invalid Tally XML.");
      return;
    }
    setTallyPreview(data.preview || []);
    setTallyNotice(data.notice || "");
  }

  const pendingCount = vouchers.filter((v) => v.status === "PENDING_APPROVAL").length;
  const approvedCount = vouchers.filter((v) => v.status === "APPROVED").length;
  const alertKarigarCount = karigarHisab.filter((k) => k.needsOwnerAlert).length;

  const pvTaxable = Number(form.taxableAmount || 0);
  const pvGstPct = Number(form.gstPct || 0);
  const pvGst = (pvTaxable * pvGstPct) / 100;
  const pvCgst = pvGst / 2;
  const pvSgst = pvGst - pvCgst;
  const pvTotal = pvTaxable + pvGst;

  // Live Manual Dr/Cr Totals
  const manualDr = manualLines.reduce((sum, l) => sum + (l.side === "Dr" ? Number(l.amount || 0) : 0), 0);
  const manualCr = manualLines.reduce((sum, l) => sum + (l.side === "Cr" ? Number(l.amount || 0) : 0), 0);
  const manualDiff = Math.abs(manualDr - manualCr);
  const manualBalanced = manualDr > 0 && manualDiff < 0.01 && manualLines.filter((l) => l.ledgerName.trim() && Number(l.amount) > 0).length >= 2;

  return (
    <div className="space-y-5">
      {/* Premium Header */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4 no-print">
        <div className="flex items-start gap-3.5">
          <div className="h-11 w-11 rounded-xl bg-gradient-to-br from-[#4F46E5] to-indigo-700 text-white flex items-center justify-center shrink-0 shadow-sm">
            <BookOpen className="h-5 w-5 text-[#F5E1B8]" />
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-xl font-bold text-slate-900 tracking-tight">OrnaBooks — Tally Accountant</h1>
              <Badge
                variant={
                  Number(trialBalance?.totalDebit ?? 0) === 0 && Number(trialBalance?.totalCredit ?? 0) === 0
                    ? "warning"
                    : trialBalance?.isBalanced
                      ? "success"
                      : "destructive"
                }
                className="text-[10px]"
              >
                <ShieldCheck className="h-3 w-3 mr-1" />
                {Number(trialBalance?.totalDebit ?? 0) === 0 && Number(trialBalance?.totalCredit ?? 0) === 0
                  ? "No Vouchers Synced — Click Sync Auto-Vouchers"
                  : trialBalance?.isBalanced
                    ? "Books Balanced (Diff ₹0.00)"
                    : "Check Balance"}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-1">
              Easy double-entry accounting: click any voucher to see exact <span className="font-semibold text-indigo-700">Debit (Dr)</span> &amp; <span className="font-semibold text-emerald-700">Credit (Cr)</span> postings, live GST, Profit &amp; Loss, and Karigar Gold Hisab.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setNewOpen(true)} className="shadow-xs">
            <Plus className="h-3.5 w-3.5" />
            New Voucher
          </Button>
          <Button variant="outline" size="sm" onClick={syncAutoVouchers} disabled={busy}>
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Sync Auto-Vouchers
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print
          </Button>
          <a
            href="/api/ornabooks/tally"
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700 transition-colors shadow-xs"
          >
            <Download className="h-3.5 w-3.5" />
            Export Tally XML ({approvedCount})
          </a>
        </div>
      </div>

      {msg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {/* One-Glance Financial Health Cards with Plain-English Explanations */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        <Card className="border-slate-200 shadow-xs hover:border-indigo-200 transition-colors">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-slate-500">Trial Balance</span>
              <span
                className={`h-2 w-2 rounded-full ${
                  Number(trialBalance?.totalDebit ?? 0) === 0 && Number(trialBalance?.totalCredit ?? 0) === 0
                    ? "bg-amber-500"
                    : trialBalance?.isBalanced
                      ? "bg-emerald-500"
                      : "bg-red-500"
                }`}
              />
            </div>
            <p
              className={`text-lg font-bold mt-1.5 tabular-nums ${
                Number(trialBalance?.totalDebit ?? 0) === 0 && Number(trialBalance?.totalCredit ?? 0) === 0
                  ? "text-amber-700"
                  : trialBalance?.isBalanced
                    ? "text-emerald-700"
                    : "text-red-700"
              }`}
            >
              {Number(trialBalance?.totalDebit ?? 0) === 0 && Number(trialBalance?.totalCredit ?? 0) === 0
                ? "Not Synced"
                : trialBalance?.isBalanced
                  ? "Balanced ✓"
                  : "Diff Found"}
            </p>
            <p className="text-[10px] text-slate-400 mt-1 tabular-nums">Total Dr = {fmt(trialBalance?.totalDebit)}</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs hover:border-indigo-200 transition-colors">
          <CardContent className="p-4">
            <span className="text-[11px] font-medium text-slate-500">Gross Profit (Trading)</span>
            <p className="text-lg font-bold text-[#4F46E5] mt-1.5 tabular-nums">{fmt(pnl?.grossProfit)}</p>
            <p className="text-[10px] text-slate-400 mt-1">Net Sales − Net Purchases</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs hover:border-indigo-200 transition-colors">
          <CardContent className="p-4">
            <span className="text-[11px] font-medium text-slate-500">Net Profit / (Loss)</span>
            <p className={`text-lg font-bold mt-1.5 tabular-nums ${Number(pnl?.netProfit ?? 0) >= 0 ? "text-emerald-700" : "text-rose-700"}`}>
              {fmt(pnl?.netProfit)}
            </p>
            <p className="text-[10px] text-slate-400 mt-1">After rent, salary &amp; expenses</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs hover:border-indigo-200 transition-colors">
          <CardContent className="p-4">
            <span className="text-[11px] font-medium text-slate-500">Net GST (GSTR-3B)</span>
            <p className="text-lg font-bold text-slate-900 mt-1.5 tabular-nums">
              {Number(gst?.itcAvailable ?? 0) > 0 ? `ITC ${fmt(gst?.itcAvailable)}` : fmt(gst?.netPayable)}
            </p>
            <p className="text-[10px] text-slate-400 mt-1 tabular-nums">Out {fmt(gst?.outputTotal)} − In {fmt(gst?.inputTotal)}</p>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-xs hover:border-amber-200 transition-colors">
          <CardContent className="p-4">
            <span className="text-[11px] font-medium text-slate-500">Action Needed</span>
            <p className="text-lg font-bold text-amber-600 mt-1.5 tabular-nums">
              {pendingCount} Vch • {alertKarigarCount} Alert{alertKarigarCount === 1 ? "" : "s"}
            </p>
            <p className="text-[10px] text-slate-400 mt-1">Pending review &amp; loss alerts</p>
          </CardContent>
        </Card>
      </div>

      {/* Month-End Checklist */}
      <Card className="border-slate-200 shadow-xs">
        <CardHeader className="pb-2.5">
          <CardTitle className="text-sm flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#4F46E5]" />
            Month-End Closing Checklist
          </CardTitle>
          <CardDescription className="text-[11px]">
            Quick green/amber status so you know immediately if anything needs attention before filing GST or exporting to Tally.
          </CardDescription>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-2">
          {checklist.map((c) => (
            <div
              key={c.key}
              className={`rounded-xl border p-3 flex items-start gap-2 transition-colors ${
                c.ok ? "border-emerald-200/80 bg-emerald-50/50" : "border-amber-200 bg-amber-50/60"
              }`}
            >
              {c.ok ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-900 leading-tight">{c.label}</p>
                <p className="text-[10px] text-slate-600 mt-1 leading-snug">{c.detail}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Tabs defaultValue="vouchers" className="space-y-4">
        <TabsList className="flex-wrap h-auto bg-white border border-slate-200 p-1 rounded-xl shadow-xs">
          <TabsTrigger value="vouchers">Day Book ({filteredVouchers.length})</TabsTrigger>
          <TabsTrigger value="trial">
            <Calculator className="h-3.5 w-3.5 mr-1" /> Trial Balance
          </TabsTrigger>
          <TabsTrigger value="pnl">Profit &amp; Loss</TabsTrigger>
          <TabsTrigger value="bs">
            <Landmark className="h-3.5 w-3.5 mr-1" /> Balance Sheet
          </TabsTrigger>
          <TabsTrigger value="gst">
            <ReceiptIndianRupee className="h-3.5 w-3.5 mr-1" /> GST Summary
          </TabsTrigger>
          <TabsTrigger value="karigar">
            <Scale className="h-3.5 w-3.5 mr-1" /> Karigar Hisab {alertKarigarCount > 0 ? `(${alertKarigarCount} Alert)` : ""}
          </TabsTrigger>
          <TabsTrigger value="tally">
            <FileCode2 className="h-3.5 w-3.5 mr-1" /> Tally XML Import
          </TabsTrigger>
        </TabsList>

        {/* Day Book / Vouchers */}
        <TabsContent value="vouchers" className="space-y-3">
          <div className="flex flex-col sm:flex-row gap-2 no-print">
            <div className="relative flex-1 max-w-sm">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-2.5" />
              <Input
                value={voucherSearch}
                onChange={(e) => setVoucherSearch(e.target.value)}
                placeholder="Search party, voucher no, narration..."
                className="pl-8 h-9 text-xs bg-white"
              />
            </div>
            <div className="flex flex-wrap gap-1">
              {VOUCHER_TYPES.map((vt) => (
                <button
                  key={vt}
                  type="button"
                  onClick={() => setVoucherTypeFilter(vt)}
                  className={`rounded-lg px-2.5 py-1.5 text-[10px] font-semibold border transition-colors cursor-pointer ${
                    voucherTypeFilter === vt
                      ? "bg-[#4F46E5] text-white border-[#4F46E5]"
                      : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                  }`}
                >
                  {vt.replace("_", " ")}
                </button>
              ))}
            </div>
          </div>

          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left w-7" />
                    <th className="px-3 py-2.5 text-left">Voucher No &amp; Date</th>
                    <th className="px-3 py-2.5 text-left">Type</th>
                    <th className="px-3 py-2.5 text-left">Party / Description</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-3 py-2.5 text-right">GST</th>
                    <th className="px-3 py-2.5 text-center">Dr = Cr</th>
                    <th className="px-3 py-2.5 text-left">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr><td colSpan={9} className="px-3 py-10 text-center text-slate-400">Loading day book...</td></tr>
                  ) : filteredVouchers.length === 0 ? (
                    <tr><td colSpan={9} className="px-3 py-10 text-center text-slate-400">No matching vouchers found.</td></tr>
                  ) : (
                    filteredVouchers.map((v) => {
                      const isExp = expandedId === v.id;
                      return (
                        <Fragment key={v.id}>
                          <tr
                            className={`transition-colors cursor-pointer ${isExp ? "bg-indigo-50/40" : "hover:bg-slate-50/80"}`}
                            onClick={() => setExpandedId(isExp ? null : v.id)}
                          >
                            <td className="px-3 py-2.5 text-slate-400">
                              {isExp ? <ChevronDown className="h-3.5 w-3.5 text-[#4F46E5]" /> : <ChevronRight className="h-3.5 w-3.5" />}
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="font-semibold text-slate-900">{v.voucherNo}</p>
                              <p className="text-[10px] text-slate-400">{new Date(v.voucherDate).toLocaleDateString("en-IN")}</p>
                            </td>
                            <td className="px-3 py-2.5">
                              <span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold ${VOUCHER_TYPE_STYLE[v.voucherType] || "bg-slate-100 text-slate-700 border-slate-200"}`}>
                                {v.voucherType.replace("_", " ")}
                              </span>
                            </td>
                            <td className="px-3 py-2.5">
                              <p className="text-slate-900 font-medium">{v.partyName}</p>
                              <p className="text-[10px] text-slate-500 max-w-xs truncate">{v.narration}</p>
                            </td>
                            <td className="px-3 py-2.5 text-right font-semibold text-slate-900 tabular-nums">{fmt(v.amountINR)}</td>
                            <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">{Number(v.gstAmountINR) > 0 ? fmt(v.gstAmountINR) : "—"}</td>
                            <td className="px-3 py-2.5 text-center">
                              {v.isBalanced ? (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                  ✓ OK
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-red-600">Diff!</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <Badge
                                variant={v.status === "APPROVED" ? "success" : v.status === "REJECTED" ? "destructive" : "warning"}
                                className="text-[10px]"
                              >
                                {v.status === "PENDING_APPROVAL" ? "Pending" : v.status}
                              </Badge>
                            </td>
                            <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                              {v.status === "PENDING_APPROVAL" ? (
                                <>
                                  <Button size="sm" variant="outline" className="h-7 text-[11px] text-emerald-700 hover:bg-emerald-50" disabled={busy} onClick={() => reviewVoucher(v.id, "APPROVED")}>
                                    <CheckCircle2 className="h-3 w-3" /> Approve
                                  </Button>
                                  <Button size="sm" variant="outline" className="h-7 text-[11px] text-red-600 hover:bg-red-50" disabled={busy} onClick={() => reviewVoucher(v.id, "REJECTED")}>
                                    <XCircle className="h-3 w-3" /> Reject
                                  </Button>
                                </>
                              ) : (
                                <span className="text-[10px] text-slate-400">{v.approvedBy || "Done"}</span>
                              )}
                            </td>
                          </tr>
                          {isExp && v.postings && (
                            <tr className="bg-indigo-50/30">
                              <td colSpan={9} className="px-8 py-3">
                                <div className="rounded-xl border border-indigo-200/70 bg-white p-3">
                                  <div className="flex items-center justify-between mb-2">
                                    <p className="text-[11px] font-bold text-[#4F46E5]">Double-Entry Ledger Breakdown (Tally Format)</p>
                                    <span className="text-[10px] text-slate-500">
                                      Total Dr <strong className="text-indigo-700">{fmt(v.totalDebit)}</strong> = Total Cr <strong className="text-emerald-700">{fmt(v.totalCredit)}</strong>
                                    </span>
                                  </div>
                                  <div className="grid grid-cols-3 gap-y-1.5 text-[11px]">
                                    <span className="font-semibold text-slate-400 uppercase text-[10px]">Ledger (Tally Group)</span>
                                    <span className="font-semibold text-indigo-600 uppercase text-[10px] text-right">Debit (Dr)</span>
                                    <span className="font-semibold text-emerald-600 uppercase text-[10px] text-right">Credit (Cr)</span>
                                    {v.postings.map((p, i) => (
                                      <Fragment key={i}>
                                        <span className="text-slate-800 flex items-center gap-1.5">
                                          {Number(p.debit) > 0 ? (
                                            <ArrowDownLeft className="h-3 w-3 text-indigo-500" />
                                          ) : (
                                            <ArrowUpRight className="h-3 w-3 text-emerald-500" />
                                          )}
                                          <span className="font-medium">{p.ledgerName}</span>
                                          <span className="text-[10px] text-slate-400">({p.group})</span>
                                        </span>
                                        <span className={`text-right tabular-nums ${Number(p.debit) > 0 ? "font-semibold text-indigo-700" : "text-slate-300"}`}>
                                          {Number(p.debit) > 0 ? fmt(p.debit) : "—"}
                                        </span>
                                        <span className={`text-right tabular-nums ${Number(p.credit) > 0 ? "font-semibold text-emerald-700" : "text-slate-300"}`}>
                                          {Number(p.credit) > 0 ? fmt(p.credit) : "—"}
                                        </span>
                                      </Fragment>
                                    ))}
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Trial Balance */}
        <TabsContent value="trial">
          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardHeader className="flex flex-row items-center justify-between bg-slate-50/70 border-b border-slate-100">
              <div>
                <CardTitle className="text-sm">Trial Balance (Debit vs Credit Proof)</CardTitle>
                <CardDescription className="text-xs">If Total Debit equals Total Credit (Diff ₹0.00), every voucher in your books is mathematically sound.</CardDescription>
              </div>
              <Badge variant={trialBalance?.isBalanced ? "success" : "destructive"}>
                {trialBalance?.isBalanced ? "Balanced (Diff ₹0.00)" : `Difference ${fmt(trialBalance?.difference)}`}
              </Badge>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Ledger Name</th>
                    <th className="px-4 py-2.5 text-left">Tally Group</th>
                    <th className="px-4 py-2.5 text-right text-indigo-700">Total Debit (Dr)</th>
                    <th className="px-4 py-2.5 text-right text-emerald-700">Total Credit (Cr)</th>
                    <th className="px-4 py-2.5 text-right">Closing Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(trialBalance?.rows ?? []).length === 0 ? (
                    <tr><td colSpan={5} className="px-4 py-8 text-center text-slate-400">No ledger postings yet.</td></tr>
                  ) : (
                    trialBalance?.rows.map((r) => (
                      <tr key={r.ledgerName} className="hover:bg-slate-50/70">
                        <td className="px-4 py-2.5 font-medium text-slate-900">{r.ledgerName}</td>
                        <td className="px-4 py-2.5 text-slate-500">{r.group}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-indigo-700">{fmt(r.totalDebit)}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums text-emerald-700">{fmt(r.totalCredit)}</td>
                        <td className="px-4 py-2.5 text-right font-semibold tabular-nums">
                          {fmt(r.closingAmount)}{" "}
                          <span className={`ml-1 rounded px-1.5 py-0.5 text-[10px] ${r.closingSide === "Dr" ? "bg-indigo-50 text-indigo-700" : "bg-emerald-50 text-emerald-700"}`}>
                            {r.closingSide}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-slate-900 text-white font-bold text-xs">
                  <tr>
                    <td colSpan={2} className="px-4 py-3">Grand Total (Double-Entry Check)</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt(trialBalance?.totalDebit)}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{fmt(trialBalance?.totalCredit)}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-emerald-300">Diff: {fmt(trialBalance?.difference)}</td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Profit & Loss */}
        <TabsContent value="pnl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-slate-200 shadow-xs">
              <CardHeader className="bg-slate-50/60 border-b border-slate-100">
                <CardTitle className="text-sm text-slate-900">1. Trading Account (Gross Profit)</CardTitle>
                <CardDescription className="text-xs">Core buying &amp; selling margin before showroom rent &amp; salaries.</CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-2.5 text-xs">
                <div className="flex justify-between"><span>Sales (Gross)</span><span className="tabular-nums font-medium">{fmt(pnl?.salesGross)}</span></div>
                <div className="flex justify-between text-rose-600"><span>Less: Sales Returns (Credit Notes)</span><span className="tabular-nums">-{fmt(pnl?.salesReturns)}</span></div>
                <div className="flex justify-between border-t pt-2 font-semibold text-slate-900"><span>Net Sales</span><span className="tabular-nums">{fmt(pnl?.netSales)}</span></div>
                <div className="flex justify-between pt-2"><span>Purchases (Gross)</span><span className="tabular-nums font-medium">{fmt(pnl?.purchasesGross)}</span></div>
                <div className="flex justify-between text-emerald-700"><span>Less: Purchase Returns (Debit Notes)</span><span className="tabular-nums">-{fmt(pnl?.purchaseReturns)}</span></div>
                <div className="flex justify-between"><span>Direct Expenses</span><span className="tabular-nums">{fmt(pnl?.directExpenses)}</span></div>
                <div className="flex justify-between border-t pt-2.5 font-bold text-sm text-[#4F46E5]">
                  <span>Gross Profit / (Loss)</span><span className="tabular-nums">{fmt(pnl?.grossProfit)}</span>
                </div>
              </CardContent>
            </Card>
            <Card className="border-slate-200 shadow-xs">
              <CardHeader className="bg-slate-50/60 border-b border-slate-100">
                <CardTitle className="text-sm text-slate-900">2. Profit &amp; Loss Account (Net Result)</CardTitle>
                <CardDescription className="text-xs">Your actual bottom-line profit after monthly operating expenses.</CardDescription>
              </CardHeader>
              <CardContent className="p-4 space-y-2.5 text-xs">
                <div className="flex justify-between"><span>Gross Profit Brought Forward</span><span className="tabular-nums font-medium">{fmt(pnl?.grossProfit)}</span></div>
                <div className="flex justify-between text-rose-600"><span>Less: Indirect Expenses (Rent, Salary, Misc)</span><span className="tabular-nums">-{fmt(pnl?.indirectExpenses)}</span></div>
                <div className={`mt-3 rounded-xl border p-3.5 flex justify-between items-center font-bold text-base ${Number(pnl?.netProfit ?? 0) >= 0 ? "bg-emerald-50 border-emerald-200 text-emerald-700" : "bg-rose-50 border-rose-200 text-rose-700"}`}>
                  <span>Net Profit / (Loss)</span>
                  <span className="tabular-nums">{fmt(pnl?.netProfit)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Balance Sheet */}
        <TabsContent value="bs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card className="border-slate-200 shadow-xs">
              <CardHeader className="bg-indigo-50/40 border-b border-indigo-100">
                <CardTitle className="text-sm text-indigo-900">Liabilities &amp; Equity (What You Owe)</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2 text-xs">
                {(balanceSheet?.liabilities ?? []).length === 0 ? (
                  <p className="text-slate-400">No liability entries yet.</p>
                ) : (
                  balanceSheet?.liabilities.map((l, i) => (
                    <div key={i} className="flex justify-between py-1 border-b border-slate-50">
                      <span>{l.label} <span className="text-[10px] text-slate-400">({l.group})</span></span>
                      <span className="tabular-nums font-medium">{fmt(l.amount)}</span>
                    </div>
                  ))
                )}
                <div className="flex justify-between pt-2.5 font-bold text-sm text-slate-900">
                  <span>Total Liabilities</span><span className="tabular-nums">{fmt(balanceSheet?.totalLiabilities)}</span>
                </div>
              </CardContent>
            </Card>
            <Card className="border-slate-200 shadow-xs">
              <CardHeader className="bg-emerald-50/40 border-b border-emerald-100">
                <CardTitle className="text-sm text-emerald-900">Assets (What You Own)</CardTitle>
              </CardHeader>
              <CardContent className="p-4 space-y-2 text-xs">
                {(balanceSheet?.assets ?? []).length === 0 ? (
                  <p className="text-slate-400">No asset entries yet.</p>
                ) : (
                  balanceSheet?.assets.map((a, i) => (
                    <div key={i} className="flex justify-between py-1 border-b border-slate-50">
                      <span>{a.label} <span className="text-[10px] text-slate-400">({a.group})</span></span>
                      <span className="tabular-nums font-medium">{fmt(a.amount)}</span>
                    </div>
                  ))
                )}
                <div className="flex justify-between pt-2.5 font-bold text-sm text-slate-900">
                  <span>Total Assets</span><span className="tabular-nums">{fmt(balanceSheet?.totalAssets)}</span>
                </div>
              </CardContent>
            </Card>
            <p className="md:col-span-2 text-[11px] text-slate-500">{balanceSheet?.note}</p>
          </div>
        </TabsContent>

        {/* GST Summary */}
        <TabsContent value="gst">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card className="border-slate-200 shadow-xs">
              <CardHeader><CardTitle className="text-sm text-indigo-700">Output GST (Collected on Sales)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between"><span>CGST Output (1.5%)</span><span className="tabular-nums font-medium">{fmt(gst?.outputCgst)}</span></div>
                <div className="flex justify-between"><span>SGST Output (1.5%)</span><span className="tabular-nums font-medium">{fmt(gst?.outputSgst)}</span></div>
                <div className="flex justify-between border-t pt-2 font-bold"><span>Total Output Tax</span><span className="tabular-nums">{fmt(gst?.outputTotal)}</span></div>
              </CardContent>
            </Card>
            <Card className="border-slate-200 shadow-xs">
              <CardHeader><CardTitle className="text-sm text-emerald-700">Input Tax Credit (Paid on Purchases)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between"><span>CGST Input (1.5%)</span><span className="tabular-nums font-medium">{fmt(gst?.inputCgst)}</span></div>
                <div className="flex justify-between"><span>SGST Input (1.5%)</span><span className="tabular-nums font-medium">{fmt(gst?.inputSgst)}</span></div>
                <div className="flex justify-between border-t pt-2 font-bold"><span>Total Input Credit</span><span className="tabular-nums">{fmt(gst?.inputTotal)}</span></div>
              </CardContent>
            </Card>
            <Card className="border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white shadow-xs">
              <CardHeader><CardTitle className="text-sm text-slate-900">Net GST Position (GSTR-3B)</CardTitle></CardHeader>
              <CardContent className="space-y-2.5 text-xs">
                <div className="flex justify-between items-center">
                  <span>Net Cash Payable</span>
                  <span className="tabular-nums text-base font-bold text-[#4F46E5]">{fmt(gst?.netPayable)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span>ITC Carried Forward</span>
                  <span className="tabular-nums font-bold text-emerald-700">{fmt(gst?.itcAvailable)}</span>
                </div>
                <p className="text-[10px] text-slate-500 pt-1 border-t border-indigo-100">
                  Formula: Output GST − Input GST Credit = Net Payable (or ITC if negative).
                </p>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Karigar Hisab with Visual Loss Bars */}
        <TabsContent value="karigar" className="space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="text-xs text-slate-500">
              Formula: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px]">Loss % = (Issued − Returned − Scrap) ÷ Issued × 100</code>
            </p>
            <Button
              size="sm"
              variant={karigarOnlyAlerts ? "default" : "outline"}
              onClick={() => setKarigarOnlyAlerts((v) => !v)}
              className="text-xs"
            >
              <AlertTriangle className="h-3.5 w-3.5" />
              {karigarOnlyAlerts ? "Showing Alerts Only" : `Filter Over-Tolerance (${alertKarigarCount})`}
            </Button>
          </div>
          <Card className="border-slate-200 shadow-xs overflow-hidden">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 text-left">Karigar</th>
                    <th className="px-4 py-2.5 text-right">Issued (g)</th>
                    <th className="px-4 py-2.5 text-right">Returned (g)</th>
                    <th className="px-4 py-2.5 text-right">Scrap (g)</th>
                    <th className="px-4 py-2.5 text-right">Fine Bal (g)</th>
                    <th className="px-4 py-2.5 text-left w-52">Loss % vs Tolerance</th>
                    <th className="px-4 py-2.5 text-center">Stones (Held/Lost)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredKarigars.length === 0 ? (
                    <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">No matching karigars.</td></tr>
                  ) : (
                    filteredKarigars.map((k) => {
                      const pct = Math.max(0, Number(k.lossPct));
                      const tol = Math.max(0.1, Number(k.tolerancePct));
                      const barW = Math.min(100, (pct / (tol * 1.5)) * 100);
                      return (
                        <tr key={k.karigarId} className={k.needsOwnerAlert ? "bg-rose-50/40 hover:bg-rose-50/70" : "hover:bg-slate-50/70"}>
                          <td className="px-4 py-2.5">
                            <p className="font-semibold text-slate-900">{k.name}</p>
                            <p className="text-[10px] text-slate-400">{k.code}</p>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{Number(k.issuedG).toFixed(3)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{Number(k.returnedG).toFixed(3)}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{Number(k.scrapG).toFixed(3)}</td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#967332] tabular-nums">{Number(k.goldBalanceFineG).toFixed(3)}</td>
                          <td className="px-4 py-2.5">
                            <div className="flex items-center justify-between text-[11px] mb-1 tabular-nums">
                              <span className={`font-bold ${k.needsOwnerAlert ? "text-rose-700" : "text-emerald-700"}`}>{k.lossPct}%</span>
                              <span className="text-slate-400">Tol {k.tolerancePct}%</span>
                            </div>
                            <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${k.needsOwnerAlert ? "bg-rose-500" : "bg-emerald-500"}`}
                                style={{ width: `${barW}%` }}
                              />
                            </div>
                            {k.needsOwnerAlert && <p className="text-[10px] text-rose-600 font-semibold mt-0.5">Owner Review Needed</p>}
                          </td>
                          <td className="px-4 py-2.5 text-center tabular-nums">
                            <span className="text-indigo-700 font-semibold">{k.stoneWithKarigar}</span>
                            <span className="text-slate-400"> / </span>
                            <span className={k.stoneLost > 0 ? "text-rose-700 font-bold" : "text-slate-400"}>{k.stoneLost}</span>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tally XML Import Preview */}
        <TabsContent value="tally" className="space-y-3">
          <Card className="border-slate-200 shadow-xs">
            <CardHeader>
              <CardTitle className="text-sm">Safe Tally Prime / ERP 9 XML Import Preview</CardTitle>
              <CardDescription className="text-xs">
                Always test Tally XML import/export in a staging Tally company before relying on it for live statutory books.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <Textarea rows={6} placeholder="Paste Tally XML content containing <VOUCHER>...</VOUCHER> blocks..." value={xmlInput} onChange={(e) => setXmlInput(e.target.value)} className="font-mono text-[11px]" />
              <Button size="sm" onClick={previewTallyXml} disabled={!xmlInput.trim()}>Parse &amp; Preview Vouchers</Button>
              {tallyNotice && <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{tallyNotice}</div>}
              {tallyPreview.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 border-b">
                      <tr><th className="px-3 py-2 text-left">#</th><th className="px-3 py-2 text-left">Voucher No</th><th className="px-3 py-2 text-left">Type</th><th className="px-3 py-2 text-left">Party</th><th className="px-3 py-2 text-left">Date</th><th className="px-3 py-2 text-right">Amount</th></tr>
                    </thead>
                    <tbody className="divide-y">
                      {tallyPreview.map((r) => (
                        <tr key={r.index}><td className="px-3 py-2">{r.index}</td><td className="px-3 py-2 font-medium">{r.voucherNo}</td><td className="px-3 py-2">{r.voucherType}</td><td className="px-3 py-2">{r.partyName}</td><td className="px-3 py-2">{r.date}</td><td className="px-3 py-2 text-right tabular-nums">{fmt(r.amount)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* New Tally Voucher Modal */}
      <Dialog open={newOpen} onOpenChange={setNewOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New Tally Voucher Entry</DialogTitle>
            <DialogDescription className="text-xs">
              Choose <strong>Quick GST</strong> for automatic CGST/SGST splitting or <strong>Manual Dr/Cr (Tally)</strong> to enter multiple custom Debit &amp; Credit ledger lines.
            </DialogDescription>
          </DialogHeader>

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => setEntryMode("QUICK")}
              className={`rounded-lg py-1.5 font-semibold transition-colors cursor-pointer ${entryMode === "QUICK" ? "bg-white text-[#4F46E5] shadow-xs" : "text-slate-600"}`}
            >
              Quick GST Auto-Split
            </button>
            <button
              type="button"
              onClick={() => setEntryMode("MANUAL")}
              className={`rounded-lg py-1.5 font-semibold transition-colors cursor-pointer ${entryMode === "MANUAL" ? "bg-white text-[#4F46E5] shadow-xs" : "text-slate-600"}`}
            >
              Manual Dr / Cr (Tally Style)
            </button>
          </div>

          <datalist id="tally-ledger-suggestions">
            <option value="Cash" />
            <option value="Bank / UPI Account" />
            <option value="Sales Account" />
            <option value="Sales Return Account" />
            <option value="Purchase Account" />
            <option value="Purchase Return Account" />
            <option value="CGST Output" />
            <option value="SGST Output" />
            <option value="CGST Input" />
            <option value="SGST Input" />
            <option value="Direct Expenses" />
            <option value="Indirect Expenses" />
            <option value="Capital Account" />
          </datalist>

          <form onSubmit={createVoucher} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="font-medium text-slate-700">Voucher Type *</label>
                <select
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                  value={form.voucherType}
                  onChange={(e) => setForm({ ...form, voucherType: e.target.value as typeof form.voucherType })}
                >
                  <option value="RECEIPT">F6 — Receipt</option>
                  <option value="PAYMENT">F5 — Payment</option>
                  <option value="CONTRA">F4 — Contra (Cash ↔ Bank)</option>
                  <option value="JOURNAL">F7 — Journal / Expense</option>
                  <option value="SALES">F8 — Sales</option>
                  <option value="PURCHASE">F9 — Purchase</option>
                  <option value="DEBIT_NOTE">Debit Note (Purchase Return)</option>
                  <option value="CREDIT_NOTE">Credit Note (Sales Return)</option>
                </select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Voucher Date *</label>
                <Input type="date" required value={form.voucherDate} onChange={(e) => setForm({ ...form, voucherDate: e.target.value })} />
              </div>
              <div className="col-span-2">
                <label className="font-medium text-slate-700">Primary Party / Reference *</label>
                <Input required value={form.partyName} onChange={(e) => setForm({ ...form, partyName: e.target.value })} placeholder="Customer / Supplier / Expense Party" />
              </div>
            </div>

            {entryMode === "QUICK" ? (
              <>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="font-medium text-slate-700">Taxable / Base Amount (₹) *</label>
                    <Input type="number" step="0.01" required value={form.taxableAmount} onChange={(e) => setForm({ ...form, taxableAmount: e.target.value })} placeholder="100000" />
                  </div>
                  <div>
                    <label className="font-medium text-slate-700">GST % (3% Gold, 0% Exempt)</label>
                    <select
                      className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                      value={form.gstPct}
                      onChange={(e) => setForm({ ...form, gstPct: e.target.value })}
                    >
                      <option value="0">0% (No GST)</option>
                      <option value="3">3% (Gold / Silver Jewellery — 1.5% + 1.5%)</option>
                      <option value="5">5% (Making / Job Work)</option>
                      <option value="12">12%</option>
                      <option value="18">18%</option>
                    </select>
                  </div>
                </div>
                {pvTaxable > 0 && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-3 text-[11px] space-y-1">
                    <div className="flex justify-between"><span>Base Amount:</span><span className="tabular-nums font-medium">{fmt(pvTaxable)}</span></div>
                    {pvGst > 0 && (
                      <>
                        <div className="flex justify-between text-slate-600"><span>CGST ({pvGstPct / 2}%):</span><span className="tabular-nums">{fmt(pvCgst)}</span></div>
                        <div className="flex justify-between text-slate-600"><span>SGST ({pvGstPct / 2}%):</span><span className="tabular-nums">{fmt(pvSgst)}</span></div>
                      </>
                    )}
                    <div className="flex justify-between border-t border-indigo-200 pt-1.5 font-bold text-indigo-800">
                      <span>Total (Dr = Cr Balanced):</span><span className="tabular-nums">{fmt(pvTotal)}</span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-[11px] font-semibold text-slate-700">Manual Debit (Dr) &amp; Credit (Cr) Ledger Lines</p>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 text-[11px]"
                    onClick={() => setManualLines((prev) => [...prev, { ledgerName: "", side: "Cr", amount: "" }])}
                  >
                    <Plus className="h-3 w-3" /> Add Line
                  </Button>
                </div>

                {manualLines.map((line, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <select
                      className={`col-span-2 h-9 rounded-md border px-2 text-xs font-semibold ${
                        line.side === "Dr" ? "border-indigo-300 bg-indigo-50 text-indigo-700" : "border-emerald-300 bg-emerald-50 text-emerald-700"
                      }`}
                      value={line.side}
                      onChange={(e) =>
                        setManualLines((prev) => prev.map((r, i) => (i === idx ? { ...r, side: e.target.value as "Dr" | "Cr" } : r)))
                      }
                    >
                      <option value="Dr">Dr</option>
                      <option value="Cr">Cr</option>
                    </select>
                    <Input
                      list="tally-ledger-suggestions"
                      required
                      className="col-span-6 h-9 bg-white text-xs"
                      placeholder="Ledger name (e.g. Cash, Rent, Party...)"
                      value={line.ledgerName}
                      onChange={(e) =>
                        setManualLines((prev) => prev.map((r, i) => (i === idx ? { ...r, ledgerName: e.target.value } : r)))
                      }
                    />
                    <Input
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      className="col-span-3 h-9 bg-white text-xs text-right tabular-nums"
                      placeholder="Amount"
                      value={line.amount}
                      onChange={(e) =>
                        setManualLines((prev) => prev.map((r, i) => (i === idx ? { ...r, amount: e.target.value } : r)))
                      }
                    />
                    <button
                      type="button"
                      disabled={manualLines.length <= 2}
                      onClick={() => setManualLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 h-9 rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-30 cursor-pointer"
                      title="Remove line"
                    >
                      ✕
                    </button>
                  </div>
                ))}

                <div className={`rounded-lg border p-2.5 flex items-center justify-between text-[11px] font-semibold ${
                  manualBalanced ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-amber-200 bg-amber-50 text-amber-800"
                }`}>
                  <span>Dr: <strong className="text-indigo-700 tabular-nums">{fmt(manualDr)}</strong></span>
                  <span>Cr: <strong className="text-emerald-700 tabular-nums">{fmt(manualCr)}</strong></span>
                  <span className="tabular-nums">
                    {manualBalanced ? "Balanced ✓ (Diff ₹0.00)" : `Diff: ${fmt(manualDiff)}`}
                  </span>
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="font-medium text-slate-700">Gold Fine (g) (Optional)</label>
                <Input type="number" step="0.0001" value={form.goldFineG} onChange={(e) => setForm({ ...form, goldFineG: e.target.value })} />
              </div>
              <div>
                <label className="font-medium text-slate-700">Stone Carat (Optional)</label>
                <Input type="number" step="0.0001" value={form.stoneCarat} onChange={(e) => setForm({ ...form, stoneCarat: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="font-medium text-slate-700">Narration *</label>
              <Textarea required rows={2} value={form.narration} onChange={(e) => setForm({ ...form, narration: e.target.value })} placeholder="Being..." />
            </div>

            <Button type="submit" disabled={busy || (entryMode === "MANUAL" && !manualBalanced)} className="w-full">
              {busy ? "Posting..." : entryMode === "MANUAL" ? "Post Manual Dr/Cr Tally Voucher" : "Post Balanced Tally Voucher"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
