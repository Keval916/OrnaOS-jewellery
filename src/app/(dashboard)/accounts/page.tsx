"use client";

import { useEffect, useState } from "react";
import { BookOpen, Download, Plus, IndianRupee, Scale, TrendingUp, AlertCircle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { sanitizeSpreadsheetCell } from "@/lib/security";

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

export default function AccountsAndAuditPage() {
  const [data, setData] = useState<{
    summary?: AccountsSummary;
    metalLedger: Array<{ id: string; accountScope: string; direction: string; purityLabel: string; grossWeightG: string; fineWeightG: string; description: string; createdAt: string }>;
    financialLedger: Array<{ id: string; accountName: string; direction: string; amount: string; referenceType: string; description: string; createdAt: string }>;
    auditLogs: Array<{ id: string; action: string; entityType: string; summary: string; createdAt: string; user: { name: string } | null }>;
  }>({ metalLedger: [], financialLedger: [], auditLogs: [] });

  const [voucher, setVoucher] = useState({
    voucherType: "EXPENSE" as "EXPENSE" | "RECEIPT" | "PAYMENT",
    accountName: "EXPENSE" as "CASH" | "BANK" | "UPI" | "CARD" | "EXPENSE" | "RENT" | "SALARY" | "ELECTRICITY" | "HALLMARKING" | "MISC",
    paymentMode: "CASH" as "CASH" | "UPI" | "CARD" | "BANK_TRANSFER",
    amount: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function load() {
    const res = await fetch("/api/accounts");
    if (res.ok) setData(await res.json());
  }

  useEffect(() => {
    void load();
  }, []);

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
        setErr(typeof json.error === "string" ? json.error : "Could not post voucher.");
        return;
      }
      setMsg(`Posted ${voucher.voucherType} voucher of ₹${Number(voucher.amount).toLocaleString("en-IN")}.`);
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BookOpen className="h-5 w-5 text-[#4F46E5]" />
            Accounting, GST Summary &amp; Append-Only Ledgers
          </h1>
          <p className="text-xs text-slate-500">
            Exact Decimal.js trial summary, CGST/SGST totals, expense/receipt vouchers, metal ledger &amp; audit trail.
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportCsv(
                "OrnaOS_Financial_Ledger.csv",
                ["Date", "Account", "Type", "Direction", "Amount (INR)", "Description"],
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
            <Download className="h-3.5 w-3.5" /> Export Financial CSV
          </Button>
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              exportCsv(
                "OrnaOS_Metal_Ledger.csv",
                ["Date", "Scope", "Direction", "Purity", "Gross (g)", "Fine (g)", "Description"],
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
            <Download className="h-3.5 w-3.5" /> Export Metal CSV
          </Button>
        </div>
      </div>

      {/* Live Accounting KPIs */}
      {s && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
          <Card>
            <CardContent className="p-3.5">
              <span className="text-slate-500">Sales Revenue</span>
              <p className="mt-1 text-base font-bold tabular-nums text-slate-900">₹{Number(s.totalSalesRevenue).toLocaleString("en-IN")}</p>
              <p className="text-[10px] text-slate-400">{s.invoiceCount} invoice(s)</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <span className="text-slate-500">GST Collected</span>
              <p className="mt-1 text-base font-bold tabular-nums text-[#4F46E5]">₹{Number(s.totalGstCollected).toLocaleString("en-IN")}</p>
              <p className="text-[10px] text-slate-400">CGST ₹{s.cgstCollected} | SGST ₹{s.sgstCollected}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <span className="text-slate-500">Purchases</span>
              <p className="mt-1 text-base font-bold tabular-nums text-slate-900">₹{Number(s.totalPurchases).toLocaleString("en-IN")}</p>
              <p className="text-[10px] text-slate-400">Payable ₹{Number(s.totalPayables).toLocaleString("en-IN")}</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <span className="text-slate-500">Expenses</span>
              <p className="mt-1 text-base font-bold tabular-nums text-red-600">₹{Number(s.totalExpenses).toLocaleString("en-IN")}</p>
              <p className="text-[10px] text-slate-400">Posted vouchers</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <span className="text-slate-500">Receivables</span>
              <p className="mt-1 text-base font-bold tabular-nums text-amber-600">₹{Number(s.totalReceivables).toLocaleString("en-IN")}</p>
              <p className="text-[10px] text-slate-400">Due from customers</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="p-3.5">
              <span className="text-slate-500 flex items-center gap-1"><TrendingUp className="h-3 w-3 text-emerald-600" /> Net Position</span>
              <p className={`mt-1 text-base font-bold tabular-nums ${Number(s.netContribution) >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                ₹{Number(s.netContribution).toLocaleString("en-IN")}
              </p>
              <p className="text-[10px] text-slate-400">Ex-GST basis</p>
            </CardContent>
          </Card>
        </div>
      )}

      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">{msg}</div>}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      <Tabs defaultValue="summary">
        <TabsList>
          <TabsTrigger value="summary">Daybook &amp; Vouchers</TabsTrigger>
          <TabsTrigger value="financial">Financial Ledger ({data.financialLedger.length})</TabsTrigger>
          <TabsTrigger value="metal">Metal Ledger ({data.metalLedger.length})</TabsTrigger>
          <TabsTrigger value="audit">Audit History ({data.auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="summary" className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><IndianRupee className="h-4 w-4 text-[#4F46E5]" /> Record Accounting Voucher</CardTitle>
              <CardDescription>Immutable entry for expenses, receipts &amp; payments</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={postVoucher} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-600">Voucher Type</label>
                    <select
                      value={voucher.voucherType}
                      onChange={(e) => setVoucher({ ...voucher, voucherType: e.target.value as "EXPENSE" | "RECEIPT" | "PAYMENT" })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    >
                      <option value="EXPENSE">Expense (OUT)</option>
                      <option value="PAYMENT">Payment (OUT)</option>
                      <option value="RECEIPT">Receipt (IN)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-600">Account Head</label>
                    <select
                      value={voucher.accountName}
                      onChange={(e) => setVoucher({ ...voucher, accountName: e.target.value as typeof voucher.accountName })}
                      className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                    >
                      {["EXPENSE", "RENT", "SALARY", "ELECTRICITY", "HALLMARKING", "CASH", "BANK", "UPI", "CARD", "MISC"].map((a) => (
                        <option key={a} value={a}>{a}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-600">Amount (₹)</label>
                    <Input type="number" step="0.01" min="1" value={voucher.amount} onChange={(e) => setVoucher({ ...voucher, amount: e.target.value })} required />
                  </div>
                  <div>
                    <label className="text-slate-600">Mode</label>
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
                  <label className="text-slate-600">Narration / Description</label>
                  <Input placeholder="e.g. Monthly shop rent or hallmarking charges" value={voucher.description} onChange={(e) => setVoucher({ ...voucher, description: e.target.value })} required />
                </div>
                <Button type="submit" disabled={saving} className="w-full">
                  <Plus className="h-3.5 w-3.5" /> {saving ? "Posting..." : "Post Voucher"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Trial Account Balances (INR)</CardTitle>
              <CardDescription>Net IN minus OUT per account head</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {(s?.accountBalances || []).map((a) => (
                <div key={a.accountName} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span className="font-semibold text-slate-800">{a.accountName}</span>
                  <span className={`font-bold tabular-nums ${Number(a.balance) >= 0 ? "text-emerald-700" : "text-red-600"}`}>
                    ₹{Number(a.balance).toLocaleString("en-IN")}
                  </span>
                </div>
              ))}
              {(!s || s.accountBalances.length === 0) && <p className="text-slate-400 text-center py-4">No financial entries yet.</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><Scale className="h-4 w-4 text-[#C9A35C]" /> Metal Position (By Scope)</CardTitle>
              <CardDescription>Live gross &amp; fine gold balances</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {(s?.metalBalances || []).map((m) => (
                <div key={m.accountScope} className="flex items-center justify-between rounded-lg border border-slate-200 px-3 py-2">
                  <span className="font-semibold text-slate-800">{m.accountScope}</span>
                  <div className="text-right tabular-nums">
                    <p className="font-bold text-[#967332]">{Number(m.fineWeightG).toFixed(3)}g fine</p>
                    <p className="text-[10px] text-slate-400">{Number(m.grossWeightG).toFixed(3)}g gross</p>
                  </div>
                </div>
              ))}
              {(!s || s.metalBalances.length === 0) && <p className="text-slate-400 text-center py-4">No metal movements yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="financial">
          <Card>
            <CardHeader><CardTitle>Append-Only Financial Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.financialLedger.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-semibold">{f.accountName} • {f.referenceType}</p>
                    <p className="text-slate-500">{f.description}</p>
                  </div>
                  <Badge variant={f.direction === "IN" ? "success" : "destructive"}>
                    {f.direction === "IN" ? "+" : "-"} ₹{Number(f.amount).toLocaleString("en-IN")}
                  </Badge>
                </div>
              ))}
              {data.financialLedger.length === 0 && <p className="text-slate-400 text-center py-6">No financial ledger entries yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metal">
          <Card>
            <CardHeader><CardTitle>Append-Only Metal Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.metalLedger.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-semibold">{m.accountScope} • {m.purityLabel}</p>
                    <p className="text-slate-500">{m.description}</p>
                  </div>
                  <Badge variant={m.direction === "IN" ? "gold" : "secondary"}>
                    {m.direction} {Number(m.grossWeightG).toFixed(3)}g ({Number(m.fineWeightG).toFixed(3)}g fine)
                  </Badge>
                </div>
              ))}
              {data.metalLedger.length === 0 && <p className="text-slate-400 text-center py-6">No metal ledger entries yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader><CardTitle>Security &amp; Action Audit Log</CardTitle></CardHeader>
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
    </div>
  );
}
