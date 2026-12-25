"use client";

import { useEffect, useState } from "react";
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

const fmt = (v?: string | number) => `₹${Number(v ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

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

  // Manual Tally Voucher Entry Modal
  const [newOpen, setNewOpen] = useState(false);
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
      const res = await fetch("/api/ornabooks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_VOUCHER",
          voucherType: form.voucherType,
          partyName: form.partyName,
          taxableAmount: Number(form.taxableAmount),
          gstPct: Number(form.gstPct || 0),
          goldFineG: Number(form.goldFineG || 0),
          stoneCarat: Number(form.stoneCarat || 0),
          narration: form.narration,
          voucherDate: form.voucherDate,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Could not create voucher.");
        return;
      }
      setMsg(`Posted balanced ${form.voucherType} voucher ${data.voucher.voucherNo} (Dr = Cr).`);
      setNewOpen(false);
      setForm({ ...form, partyName: "", taxableAmount: "", narration: "", goldFineG: "0", stoneCarat: "0" });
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

  // Live preview math for New Tally Voucher dialog
  const pvTaxable = Number(form.taxableAmount || 0);
  const pvGstPct = Number(form.gstPct || 0);
  const pvGst = (pvTaxable * pvGstPct) / 100;
  const pvCgst = pvGst / 2;
  const pvSgst = pvGst - pvCgst;
  const pvTotal = pvTaxable + pvGst;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#4F46E5]" />
            OrnaBooks — Full Tally Accounting Engine
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Double-entry vouchers (Dr = Cr), Trial Balance, Profit &amp; Loss, Balance Sheet, GST (CGST/SGST) reconciliation, Karigar Hisab &amp; Tally Prime XML.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => setNewOpen(true)}>
            <Plus className="h-3.5 w-3.5" />
            New Tally Voucher
          </Button>
          <Button variant="outline" size="sm" onClick={syncAutoVouchers} disabled={busy}>
            <RefreshCw className={`h-3.5 w-3.5 ${busy ? "animate-spin" : ""}`} />
            Sync Auto-Vouchers
          </Button>
          <a
            href="/api/ornabooks/tally"
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-700"
          >
            <Download className="h-3.5 w-3.5" />
            Export Tally XML ({approvedCount})
          </a>
        </div>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {/* Accountant KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Trial Balance</p>
            <p className={`text-lg font-bold mt-1 ${trialBalance?.isBalanced ? "text-emerald-700" : "text-red-700"}`}>
              {trialBalance?.isBalanced ? "Balanced ✓" : "Diff Found"}
            </p>
            <p className="text-[10px] text-slate-400 tabular-nums">Dr = {fmt(trialBalance?.totalDebit)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Net Profit / Loss</p>
            <p className={`text-lg font-bold mt-1 tabular-nums ${Number(pnl?.netProfit ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
              {fmt(pnl?.netProfit)}
            </p>
            <p className="text-[10px] text-slate-400">Sales {fmt(pnl?.netSales)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Net GST Payable</p>
            <p className="text-lg font-bold text-[#4F46E5] mt-1 tabular-nums">
              {Number(gst?.itcAvailable ?? 0) > 0 ? `ITC ${fmt(gst?.itcAvailable)}` : fmt(gst?.netPayable)}
            </p>
            <p className="text-[10px] text-slate-400">Out {fmt(gst?.outputTotal)} | In {fmt(gst?.inputTotal)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Pending Review</p>
            <p className="text-2xl font-bold text-amber-600 mt-1 tabular-nums">{pendingCount}</p>
            <p className="text-[10px] text-slate-400">Approved: {approvedCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-[11px] text-slate-500">Stone Valuation</p>
            <p className="text-lg font-bold text-slate-900 mt-1 tabular-nums">{fmt(valuation?.stoneTotalCostINR)}</p>
            <p className="text-[10px] text-slate-400">Avg {fmt(valuation?.stoneWeightedAvgPerCarat)}/ct</p>
          </CardContent>
        </Card>
      </div>

      {/* Month-End Checklist */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm flex items-center gap-2">
            <ClipboardCheck className="h-4 w-4 text-[#4F46E5]" /> Month-End Accountant Checklist
          </CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-2">
          {checklist.map((c) => (
            <div
              key={c.key}
              className={`rounded-lg border p-2.5 flex items-start gap-2 ${
                c.ok ? "border-emerald-200 bg-emerald-50/50" : "border-amber-200 bg-amber-50/50"
              }`}
            >
              {c.ok ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-slate-900 leading-tight">{c.label}</p>
                <p className="text-[10px] text-slate-600 mt-0.5">{c.detail}</p>
              </div>
            </div>
          ))}
        </CardContent>
      </Card>

      <Tabs defaultValue="vouchers" className="space-y-4">
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="vouchers">Day Book ({vouchers.length})</TabsTrigger>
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
            <Scale className="h-3.5 w-3.5 mr-1" /> Karigar Hisab
          </TabsTrigger>
          <TabsTrigger value="tally">
            <FileCode2 className="h-3.5 w-3.5 mr-1" /> Tally XML Import
          </TabsTrigger>
        </TabsList>

        {/* Day Book / Vouchers */}
        <TabsContent value="vouchers">
          <Card>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Voucher No</th>
                    <th className="px-3 py-2.5 text-left">Type / Source</th>
                    <th className="px-3 py-2.5 text-left">Party / Narration</th>
                    <th className="px-3 py-2.5 text-right">Amount</th>
                    <th className="px-3 py-2.5 text-right">GST</th>
                    <th className="px-3 py-2.5 text-center">Dr = Cr</th>
                    <th className="px-3 py-2.5 text-left">Status</th>
                    <th className="px-3 py-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-8 text-center text-slate-400">Loading day book...</td>
                    </tr>
                  ) : vouchers.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="px-3 py-8 text-center text-slate-400">
                        No vouchers yet. Click &ldquo;New Tally Voucher&rdquo; or &ldquo;Sync Auto-Vouchers&rdquo;.
                      </td>
                    </tr>
                  ) : (
                    vouchers.map((v) => (
                      <>
                        <tr
                          key={v.id}
                          className="hover:bg-slate-50/70 cursor-pointer"
                          onClick={() => setExpandedId(expandedId === v.id ? null : v.id)}
                        >
                          <td className="px-3 py-2.5 font-semibold text-slate-900">
                            {v.voucherNo}
                            <p className="text-[10px] font-normal text-slate-400">
                              {new Date(v.voucherDate).toLocaleDateString("en-IN")}
                            </p>
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge variant="secondary" className="text-[10px]">{v.voucherType}</Badge>
                            <p className="text-[10px] text-slate-400 mt-0.5">{v.sourceType}</p>
                          </td>
                          <td className="px-3 py-2.5">
                            <p className="text-slate-800 font-medium">{v.partyName}</p>
                            <p className="text-[10px] text-slate-500 max-w-xs truncate">{v.narration}</p>
                          </td>
                          <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{fmt(v.amountINR)}</td>
                          <td className="px-3 py-2.5 text-right text-slate-600 tabular-nums">{fmt(v.gstAmountINR)}</td>
                          <td className="px-3 py-2.5 text-center">
                            {v.isBalanced ? (
                              <span className="text-[10px] font-medium text-emerald-700">✓ Balanced</span>
                            ) : (
                              <span className="text-[10px] font-medium text-red-600">Diff!</span>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <Badge
                              variant={v.status === "APPROVED" ? "success" : v.status === "REJECTED" ? "destructive" : "warning"}
                              className="text-[10px]"
                            >
                              {v.status}
                            </Badge>
                          </td>
                          <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                            {v.status === "PENDING_APPROVAL" ? (
                              <>
                                <Button size="sm" variant="outline" className="h-7 text-[11px] text-emerald-700" disabled={busy} onClick={() => reviewVoucher(v.id, "APPROVED")}>
                                  <CheckCircle2 className="h-3 w-3" /> Approve
                                </Button>
                                <Button size="sm" variant="outline" className="h-7 text-[11px] text-red-600" disabled={busy} onClick={() => reviewVoucher(v.id, "REJECTED")}>
                                  <XCircle className="h-3 w-3" /> Reject
                                </Button>
                              </>
                            ) : (
                              <span className="text-[10px] text-slate-400">{v.approvedBy || "Done"}</span>
                            )}
                          </td>
                        </tr>
                        {expandedId === v.id && v.postings && (
                          <tr key={`${v.id}-postings`} className="bg-indigo-50/40">
                            <td colSpan={8} className="px-6 py-2.5">
                              <p className="text-[10px] font-semibold text-indigo-700 mb-1">Double-Entry Ledger Postings (Tally Format)</p>
                              <div className="grid grid-cols-3 gap-2 text-[11px]">
                                <span className="font-semibold text-slate-500">Ledger (Group)</span>
                                <span className="font-semibold text-slate-500 text-right">Debit (Dr)</span>
                                <span className="font-semibold text-slate-500 text-right">Credit (Cr)</span>
                                {v.postings.map((p, i) => (
                                  <>
                                    <span key={`n-${i}`} className="text-slate-800">{p.ledgerName} <span className="text-slate-400">({p.group})</span></span>
                                    <span key={`d-${i}`} className="text-right tabular-nums">{Number(p.debit) > 0 ? fmt(p.debit) : "—"}</span>
                                    <span key={`c-${i}`} className="text-right tabular-nums">{Number(p.credit) > 0 ? fmt(p.credit) : "—"}</span>
                                  </>
                                ))}
                              </div>
                            </td>
                          </tr>
                        )}
                      </>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Trial Balance */}
        <TabsContent value="trial">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-sm">Trial Balance (Double-Entry Verification)</CardTitle>
                <CardDescription className="text-xs">Every non-rejected voucher posted into Tally-standard ledger groups.</CardDescription>
              </div>
              <Badge variant={trialBalance?.isBalanced ? "success" : "destructive"}>
                {trialBalance?.isBalanced ? "Balanced (Diff ₹0.00)" : `Difference ${fmt(trialBalance?.difference)}`}
              </Badge>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Ledger Name</th>
                    <th className="px-3 py-2 text-left">Tally Group</th>
                    <th className="px-3 py-2 text-right">Total Debit (Dr)</th>
                    <th className="px-3 py-2 text-right">Total Credit (Cr)</th>
                    <th className="px-3 py-2 text-right">Closing Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(trialBalance?.rows ?? []).length === 0 ? (
                    <tr><td colSpan={5} className="px-3 py-8 text-center text-slate-400">No ledger postings yet.</td></tr>
                  ) : (
                    trialBalance?.rows.map((r) => (
                      <tr key={r.ledgerName}>
                        <td className="px-3 py-2 font-medium text-slate-900">{r.ledgerName}</td>
                        <td className="px-3 py-2 text-slate-500">{r.group}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmt(r.totalDebit)}</td>
                        <td className="px-3 py-2 text-right tabular-nums">{fmt(r.totalCredit)}</td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums">
                          {fmt(r.closingAmount)} <span className={r.closingSide === "Dr" ? "text-indigo-700" : "text-emerald-700"}>{r.closingSide}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot className="bg-slate-50 border-t font-bold text-xs">
                  <tr>
                    <td colSpan={2} className="px-3 py-2.5 text-slate-900">Grand Total</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(trialBalance?.totalDebit)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmt(trialBalance?.totalCredit)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums text-emerald-700">Diff: {fmt(trialBalance?.difference)}</td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Profit & Loss */}
        <TabsContent value="pnl">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm text-slate-800">Trading Account (Gross Profit)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between"><span>Sales (Gross)</span><span className="tabular-nums font-medium">{fmt(pnl?.salesGross)}</span></div>
                <div className="flex justify-between text-slate-500"><span>Less: Sales Returns (Credit Notes)</span><span className="tabular-nums">-{fmt(pnl?.salesReturns)}</span></div>
                <div className="flex justify-between border-t pt-2 font-semibold"><span>Net Sales</span><span className="tabular-nums">{fmt(pnl?.netSales)}</span></div>
                <div className="flex justify-between pt-2"><span>Purchases (Gross)</span><span className="tabular-nums font-medium">{fmt(pnl?.purchasesGross)}</span></div>
                <div className="flex justify-between text-slate-500"><span>Less: Purchase Returns (Debit Notes)</span><span className="tabular-nums">-{fmt(pnl?.purchaseReturns)}</span></div>
                <div className="flex justify-between"><span>Direct Expenses</span><span className="tabular-nums">{fmt(pnl?.directExpenses)}</span></div>
                <div className="flex justify-between border-t pt-2 font-bold text-sm text-[#4F46E5]">
                  <span>Gross Profit / (Loss)</span><span className="tabular-nums">{fmt(pnl?.grossProfit)}</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-sm text-slate-800">Profit &amp; Loss Account (Net Profit)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between"><span>Gross Profit Brought Forward</span><span className="tabular-nums font-medium">{fmt(pnl?.grossProfit)}</span></div>
                <div className="flex justify-between text-slate-500"><span>Less: Indirect Expenses (Rent, Salary, Misc)</span><span className="tabular-nums">-{fmt(pnl?.indirectExpenses)}</span></div>
                <div className={`flex justify-between border-t pt-3 font-bold text-base ${Number(pnl?.netProfit ?? 0) >= 0 ? "text-emerald-700" : "text-red-700"}`}>
                  <span>Net Profit / (Loss)</span><span className="tabular-nums">{fmt(pnl?.netProfit)}</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Balance Sheet */}
        <TabsContent value="bs">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <CardHeader><CardTitle className="text-sm">Liabilities &amp; Equity</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(balanceSheet?.liabilities ?? []).length === 0 ? (
                  <p className="text-slate-400">No liability entries yet.</p>
                ) : (
                  balanceSheet?.liabilities.map((l, i) => (
                    <div key={i} className="flex justify-between">
                      <span>{l.label} <span className="text-slate-400">({l.group})</span></span>
                      <span className="tabular-nums font-medium">{fmt(l.amount)}</span>
                    </div>
                  ))
                )}
                <div className="flex justify-between border-t pt-2 font-bold text-sm">
                  <span>Total Liabilities</span><span className="tabular-nums">{fmt(balanceSheet?.totalLiabilities)}</span>
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-sm">Assets</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                {(balanceSheet?.assets ?? []).length === 0 ? (
                  <p className="text-slate-400">No asset entries yet.</p>
                ) : (
                  balanceSheet?.assets.map((a, i) => (
                    <div key={i} className="flex justify-between">
                      <span>{a.label} <span className="text-slate-400">({a.group})</span></span>
                      <span className="tabular-nums font-medium">{fmt(a.amount)}</span>
                    </div>
                  ))
                )}
                <div className="flex justify-between border-t pt-2 font-bold text-sm">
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
            <Card>
              <CardHeader><CardTitle className="text-sm text-indigo-700">Output GST (Sales)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between"><span>CGST Output</span><span className="tabular-nums font-medium">{fmt(gst?.outputCgst)}</span></div>
                <div className="flex justify-between"><span>SGST Output</span><span className="tabular-nums font-medium">{fmt(gst?.outputSgst)}</span></div>
                <div className="flex justify-between border-t pt-2 font-bold"><span>Total Output Tax</span><span className="tabular-nums">{fmt(gst?.outputTotal)}</span></div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle className="text-sm text-emerald-700">Input Tax Credit (Purchases)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between"><span>CGST Input</span><span className="tabular-nums font-medium">{fmt(gst?.inputCgst)}</span></div>
                <div className="flex justify-between"><span>SGST Input</span><span className="tabular-nums font-medium">{fmt(gst?.inputSgst)}</span></div>
                <div className="flex justify-between border-t pt-2 font-bold"><span>Total Input Tax</span><span className="tabular-nums">{fmt(gst?.inputTotal)}</span></div>
              </CardContent>
            </Card>
            <Card className="border-indigo-200 bg-indigo-50/30">
              <CardHeader><CardTitle className="text-sm">Net GST Position (GSTR-3B)</CardTitle></CardHeader>
              <CardContent className="space-y-2 text-xs">
                <div className="flex justify-between"><span>Net Payable (Cash)</span><span className="tabular-nums font-bold text-indigo-700">{fmt(gst?.netPayable)}</span></div>
                <div className="flex justify-between"><span>ITC Carried Forward</span><span className="tabular-nums font-bold text-emerald-700">{fmt(gst?.itcAvailable)}</span></div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Karigar Hisab */}
        <TabsContent value="karigar">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Karigar Hisab in Grams &amp; Loss % vs Tolerance</CardTitle>
              <CardDescription className="text-xs">Loss % = (Issued − Returned − Scrap) ÷ Issued × 100 (Exact Decimal.js).</CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left">Karigar</th>
                    <th className="px-3 py-2.5 text-right">Issued (g)</th>
                    <th className="px-3 py-2.5 text-right">Returned (g)</th>
                    <th className="px-3 py-2.5 text-right">Scrap (g)</th>
                    <th className="px-3 py-2.5 text-right">Fine Bal (g)</th>
                    <th className="px-3 py-2.5 text-right">Loss % / Tol</th>
                    <th className="px-3 py-2.5 text-center">Stones (Held/Lost)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {karigarHisab.length === 0 ? (
                    <tr><td colSpan={7} className="px-3 py-8 text-center text-slate-400">No active karigars found.</td></tr>
                  ) : (
                    karigarHisab.map((k) => (
                      <tr key={k.karigarId} className={k.needsOwnerAlert ? "bg-red-50/40" : ""}>
                        <td className="px-3 py-2.5"><p className="font-semibold text-slate-900">{k.name}</p><p className="text-[10px] text-slate-400">{k.code}</p></td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{Number(k.issuedG).toFixed(3)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{Number(k.returnedG).toFixed(3)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{Number(k.scrapG).toFixed(3)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-[#967332] tabular-nums">{Number(k.goldBalanceFineG).toFixed(3)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          <span className={`font-semibold ${k.needsOwnerAlert ? "text-red-700" : "text-emerald-700"}`}>{k.lossPct}%</span>{" "}
                          <span className="text-slate-400">/ {k.tolerancePct}%</span>
                          {k.needsOwnerAlert && <p className="text-[10px] text-red-600 font-medium">Owner Alert</p>}
                        </td>
                        <td className="px-3 py-2.5 text-center">
                          <span className="text-indigo-700 font-medium">{k.stoneWithKarigar}</span> / <span className={k.stoneLost > 0 ? "text-red-700 font-bold" : "text-slate-400"}>{k.stoneLost}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Tally XML Import Preview */}
        <TabsContent value="tally" className="space-y-3">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Safe Tally Prime / ERP 9 XML Import Preview</CardTitle>
              <CardDescription className="text-xs">
                Always test Tally XML import/export in a staging Tally company before relying on it for live statutory books.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <Textarea rows={6} placeholder="Paste Tally XML content containing <VOUCHER>...</VOUCHER> blocks..." value={xmlInput} onChange={(e) => setXmlInput(e.target.value)} className="font-mono text-[11px]" />
              <Button size="sm" onClick={previewTallyXml} disabled={!xmlInput.trim()}>Parse &amp; Preview Vouchers</Button>
              {tallyNotice && <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800">{tallyNotice}</div>}
              {tallyPreview.length > 0 && (
                <div className="overflow-x-auto border border-slate-200 rounded-lg">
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
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New Tally Voucher Entry (Double-Entry)</DialogTitle>
            <DialogDescription className="text-xs">
              Auto-splits GST into CGST + SGST and verifies exact Dr = Cr balance before posting.
            </DialogDescription>
          </DialogHeader>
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
                <label className="font-medium text-slate-700">Party / Ledger Name *</label>
                <Input required value={form.partyName} onChange={(e) => setForm({ ...form, partyName: e.target.value })} placeholder="Customer / Supplier / Expense Party" />
              </div>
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

            {pvTaxable > 0 && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-2.5 text-[11px] space-y-1">
                <div className="flex justify-between"><span>Base Amount:</span><span className="tabular-nums font-medium">{fmt(pvTaxable)}</span></div>
                {pvGst > 0 && (
                  <>
                    <div className="flex justify-between text-slate-600"><span>CGST ({pvGstPct / 2}%):</span><span className="tabular-nums">{fmt(pvCgst)}</span></div>
                    <div className="flex justify-between text-slate-600"><span>SGST ({pvGstPct / 2}%):</span><span className="tabular-nums">{fmt(pvSgst)}</span></div>
                  </>
                )}
                <div className="flex justify-between border-t border-indigo-200 pt-1 font-bold text-indigo-800">
                  <span>Total (Dr = Cr Balanced):</span><span className="tabular-nums">{fmt(pvTotal)}</span>
                </div>
              </div>
            )}

            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Posting..." : "Post Balanced Tally Voucher"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
