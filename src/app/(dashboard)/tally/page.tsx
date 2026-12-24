"use client";

import { useEffect, useMemo, useState } from "react";
import { BookOpen, AlertTriangle, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  buildPaymentLines,
  buildPurchaseLines,
  buildReceiptLines,
  buildSalesLines,
  validateVoucherLines,
  ACCOUNT_GROUPS,
  TALLY_VOUCHER_TYPES,
  type DraftLine,
  type TallyVoucherType,
} from "@/lib/tally/books";

type Account = { id: string; code: string; name: string; group: string; openingBalance: string; customerId: string | null; supplierId: string | null };
type VoucherRow = {
  id: string;
  voucherType: TallyVoucherType;
  voucherNo: string;
  voucherDate: string;
  narration: string | null;
  totalAmount: string;
  lines: Array<{ accountId: string; accountName: string; debit: string; credit: string }>;
};
type TrialRow = { accountId: string; code: string; name: string; group: string; debit: string; credit: string };
type Statement = {
  account: { id: string; code: string; name: string; group: string };
  rows: Array<{ date: string; voucherNo: string; narration: string; dr: string; cr: string; balance: string; side: string }>;
  closing: string;
  closingSide: string;
} | null;
type TallyData = {
  defaultGstPct: number;
  accounts: Account[];
  vouchers: VoucherRow[];
  voucherListLimit: number;
  trial: { rows: TrialRow[]; totalDebit: string; totalCredit: string; balanced: boolean; difference: string };
  statement: Statement;
  customers: Array<{ id: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
};

const TYPE_LABEL: Record<TallyVoucherType, string> = { PAYMENT: "Payment", RECEIPT: "Receipt", SALES: "Sales", PURCHASE: "Purchase" };
const TYPE_KEY: Record<TallyVoucherType, string> = { PAYMENT: "F5", RECEIPT: "F6", SALES: "F8", PURCHASE: "F9" };
const PARTY_PLACEHOLDER = "__party__";

const inr = (v: string | number) => `₹${Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const today = () => new Date().toISOString().slice(0, 10);

const selectClass = "h-9 w-full rounded-lg border border-slate-200 bg-white px-2 text-xs";
const labelClass = "text-[11px] font-medium text-slate-500";

type FormState = {
  type: TallyVoucherType;
  voucherDate: string;
  narration: string;
  partyKind: "CUSTOMER" | "SUPPLIER" | "NEW_LEDGER";
  partyId: string;
  newName: string;
  newGroup: "DEBTORS" | "CREDITORS" | "EXPENSE" | "OTHER";
  goods: string;
  making: string;
  gstPct: string;
  amount: string;
  cashOrBank: "CASH" | "BANK";
};

const EMPTY_FORM: FormState = {
  type: "SALES",
  voucherDate: today(),
  narration: "",
  partyKind: "CUSTOMER",
  partyId: "",
  newName: "",
  newGroup: "DEBTORS",
  goods: "",
  making: "",
  gstPct: "",
  amount: "",
  cashOrBank: "CASH",
};

export default function TallyBooksPage() {
  const [data, setData] = useState<TallyData | null>(null);
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [ledgerId, setLedgerId] = useState("");
  const [typeFilter, setTypeFilter] = useState<"ALL" | TallyVoucherType>("ALL");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [newLedger, setNewLedger] = useState({ name: "", group: "DEBTORS" as (typeof ACCOUNT_GROUPS)[number], opening: "" });

  async function load(accountId?: string) {
    const res = await fetch(`/api/tally${accountId ? `?accountId=${encodeURIComponent(accountId)}` : ""}`);
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(typeof json.error === "string" ? json.error : "Could not load Tally books");
      return;
    }
    setErr("");
    setData(json as TallyData);
  }

  useEffect(() => {
    void load();
  }, []);

  const accountById = useMemo(() => new Map((data?.accounts ?? []).map((a) => [a.id, a])), [data]);
  const byCode = (code: string) => data?.accounts.find((a) => a.code === code)?.id ?? "";
  const partyName =
    form.partyKind === "NEW_LEDGER"
      ? form.newName
      : form.partyKind === "CUSTOMER"
        ? data?.customers.find((c) => c.id === form.partyId)?.name ?? ""
        : data?.suppliers.find((s) => s.id === form.partyId)?.name ?? "";

  /** Live preview: the same builders and checks the server uses on save. */
  const preview = useMemo(() => {
    if (!data) return null;
    try {
      const gst = form.gstPct === "" ? data.defaultGstPct : Number(form.gstPct);
      const party = PARTY_PLACEHOLDER;
      let lines: DraftLine[];
      if (form.type === "SALES") {
        lines = buildSalesLines({
          partyAccountId: party,
          salesAccountId: byCode("SALES"),
          makingAccountId: byCode("MAKING"),
          gstOutAccountId: byCode("GST_OUT"),
          goods: form.goods || 0,
          making: form.making || 0,
          gstPct: gst,
        }).lines;
      } else if (form.type === "PURCHASE") {
        lines = buildPurchaseLines({ partyAccountId: party, purchaseAccountId: byCode("PURCHASE"), gstInAccountId: byCode("GST_IN"), amount: form.amount || 0, gstPct: gst }).lines;
      } else if (form.type === "PAYMENT") {
        lines = buildPaymentLines({ partyAccountId: party, paidFromAccountId: byCode(form.cashOrBank), amount: form.amount || 0 }).lines;
      } else {
        lines = buildReceiptLines({ partyAccountId: party, paidToAccountId: byCode(form.cashOrBank), amount: form.amount || 0 }).lines;
      }
      const checked = validateVoucherLines(lines);
      const rows = checked.lines.map((l) => ({
        name: l.accountId === party ? partyName || "Party (choose below)" : accountById.get(l.accountId)?.name ?? "—",
        dr: l.dr,
        cr: l.cr,
      }));
      return { rows, total: checked.total, error: null as string | null };
    } catch (e) {
      return { rows: [], total: "0.00", error: e instanceof Error ? e.message : "Check the entries" };
    }
  }, [data, form, partyName, accountById]);

  async function saveVoucher() {
    setErr("");
    setMsg("");
    if (!data) return;
    const party =
      form.partyKind === "NEW_LEDGER"
        ? { kind: "NEW_LEDGER", name: form.newName, group: form.newGroup }
        : { kind: form.partyKind, id: form.partyId };
    if (form.partyKind !== "NEW_LEDGER" && !form.partyId) {
      setErr("Choose the party first");
      return;
    }
    const body: Record<string, unknown> = {
      action: "CREATE_VOUCHER",
      type: form.type,
      voucherDate: form.voucherDate,
      narration: form.narration,
      party,
    };
    if (form.type === "SALES") {
      body.goods = Number(form.goods || 0);
      body.making = Number(form.making || 0);
      body.gstPct = form.gstPct === "" ? undefined : Number(form.gstPct);
    } else if (form.type === "PURCHASE") {
      body.amount = Number(form.amount);
      body.gstPct = form.gstPct === "" ? undefined : Number(form.gstPct);
    } else {
      body.amount = Number(form.amount);
      body.cashOrBank = form.cashOrBank;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/tally", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof json.error === "string" ? json.error : "Could not save voucher");
        return;
      }
      setMsg(`Saved ${json.voucher.voucherNo} for ${inr(json.voucher.totalAmount)}`);
      setForm({ ...EMPTY_FORM, type: form.type, voucherDate: form.voucherDate, partyKind: form.partyKind });
      await load(ledgerId || undefined);
    } finally {
      setSaving(false);
    }
  }

  // F5 Payment, F6 Receipt, F8 Sales, F9 Purchase, Ctrl+S save (only on the New Voucher tab).
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const typing = target?.tagName === "INPUT" || target?.tagName === "TEXTAREA" || target?.tagName === "SELECT";
      if (e.ctrlKey && (e.key === "s" || e.key === "S")) {
        e.preventDefault();
        if (!saving) void saveVoucher();
        return;
      }
      const map: Record<string, TallyVoucherType> = { F5: "PAYMENT", F6: "RECEIPT", F8: "SALES", F9: "PURCHASE" };
      const t = map[e.key];
      if (t && !typing) {
        e.preventDefault();
        setForm((f) => ({ ...f, type: t, partyKind: t === "PURCHASE" ? "SUPPLIER" : "CUSTOMER", partyId: "" }));
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  async function createLedger() {
    setErr("");
    setMsg("");
    const opening = newLedger.opening.trim() === "" ? 0 : Number(newLedger.opening);
    const res = await fetch("/api/tally", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "CREATE_LEDGER", name: newLedger.name, group: newLedger.group, openingBalance: opening }),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(typeof json.error === "string" ? json.error : "Could not create ledger");
      return;
    }
    setMsg(`Created ledger ${newLedger.name}`);
    setNewLedger({ name: "", group: "DEBTORS", opening: "" });
    await load(ledgerId || undefined);
  }

  if (!data && !err) return <p className="text-xs text-slate-500">Loading books…</p>;

  const visibleVouchers = (data?.vouchers ?? []).filter((v) => typeFilter === "ALL" || v.voucherType === typeFilter);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#4F46E5]" />
          Tally Books
        </h1>
        <p className="text-xs text-slate-500">
          Every voucher must balance (debit = credit). Saved vouchers cannot be edited or deleted. Correct a mistake with a new voucher.
        </p>
      </div>

      {err && <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}
      {msg && <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

      <Tabs defaultValue="new">
        <TabsList>
          <TabsTrigger value="new">New Voucher</TabsTrigger>
          <TabsTrigger value="daybook">Day Book ({data?.vouchers.length ?? 0})</TabsTrigger>
          <TabsTrigger value="ledgers">Ledgers</TabsTrigger>
          <TabsTrigger value="trial">Trial Balance</TabsTrigger>
        </TabsList>

        <TabsContent value="new" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Voucher entry</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {TALLY_VOUCHER_TYPES.map((t) => (
                  <Button key={t} size="sm" variant={form.type === t ? "default" : "outline"} onClick={() => setForm({ ...form, type: t, partyId: "" })}>
                    {TYPE_LABEL[t]} <span className="ml-1 opacity-70">{TYPE_KEY[t]}</span>
                  </Button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelClass}>Date</label>
                  <Input type="date" value={form.voucherDate} onChange={(e) => setForm({ ...form, voucherDate: e.target.value })} />
                </div>
                <div>
                  <label className={labelClass}>Narration</label>
                  <Input placeholder="Note / reference" value={form.narration} onChange={(e) => setForm({ ...form, narration: e.target.value })} />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className={labelClass}>Party type</label>
                  <select className={selectClass} value={form.partyKind} onChange={(e) => setForm({ ...form, partyKind: e.target.value as FormState["partyKind"], partyId: "" })}>
                    <option value="CUSTOMER">Customer</option>
                    <option value="SUPPLIER">Supplier</option>
                    <option value="NEW_LEDGER">New party / expense ledger</option>
                  </select>
                </div>
                {form.partyKind === "NEW_LEDGER" ? (
                  <>
                    <div>
                      <label className={labelClass}>Ledger name</label>
                      <Input placeholder="e.g. Karigar Bhikhabhai" value={form.newName} onChange={(e) => setForm({ ...form, newName: e.target.value })} />
                    </div>
                    <div className="col-span-2">
                      <label className={labelClass}>Group</label>
                      <select className={selectClass} value={form.newGroup} onChange={(e) => setForm({ ...form, newGroup: e.target.value as FormState["newGroup"] })}>
                        <option value="DEBTORS">Debtor (they owe us)</option>
                        <option value="CREDITORS">Creditor (we owe them)</option>
                        <option value="EXPENSE">Expense</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </div>
                  </>
                ) : (
                  <div className="col-span-2">
                    <label className={labelClass}>{form.partyKind === "CUSTOMER" ? "Customer" : "Supplier"}</label>
                    <select className={selectClass} value={form.partyId} onChange={(e) => setForm({ ...form, partyId: e.target.value })}>
                      <option value="">Select…</option>
                      {(form.partyKind === "CUSTOMER" ? data?.customers : data?.suppliers)?.map((p) => (
                        <option key={p.id} value={p.id}>{p.name}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {form.type === "SALES" ? (
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className={labelClass}>Goods value (₹)</label>
                    <Input type="number" step="0.01" value={form.goods} onChange={(e) => setForm({ ...form, goods: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelClass}>Making charge (₹)</label>
                    <Input type="number" step="0.01" value={form.making} onChange={(e) => setForm({ ...form, making: e.target.value })} />
                  </div>
                  <div>
                    <label className={labelClass}>GST %</label>
                    <Input type="number" step="0.01" placeholder={`${data?.defaultGstPct ?? 3}`} value={form.gstPct} onChange={(e) => setForm({ ...form, gstPct: e.target.value })} />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className={labelClass}>Amount (₹)</label>
                    <Input type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                  </div>
                  {form.type === "PURCHASE" ? (
                    <div>
                      <label className={labelClass}>GST % (input)</label>
                      <Input type="number" step="0.01" placeholder={`${data?.defaultGstPct ?? 3}`} value={form.gstPct} onChange={(e) => setForm({ ...form, gstPct: e.target.value })} />
                    </div>
                  ) : (
                    <div>
                      <label className={labelClass}>{form.type === "PAYMENT" ? "Paid from" : "Received into"}</label>
                      <select className={selectClass} value={form.cashOrBank} onChange={(e) => setForm({ ...form, cashOrBank: e.target.value as "CASH" | "BANK" })}>
                        <option value="CASH">Cash</option>
                        <option value="BANK">Bank</option>
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <p className="text-[11px] text-slate-500">Shortcuts: F5 Payment • F6 Receipt • F8 Sales • F9 Purchase • Ctrl+S Save</p>
                <Button disabled={saving || !!preview?.error} onClick={() => void saveVoucher()}>
                  {saving ? "Saving…" : "Save voucher (Ctrl+S)"}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Entries preview</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {preview?.error ? (
                <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-800">
                  <AlertTriangle className="h-4 w-4 mt-0.5" />
                  <span>{preview.error}</span>
                </div>
              ) : (
                <>
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th className="py-1 font-medium">Account</th>
                        <th className="py-1 text-right font-medium">Debit</th>
                        <th className="py-1 text-right font-medium">Credit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview?.rows.map((r, i) => (
                        <tr key={i} className="border-t border-slate-200">
                          <td className="py-1">{r.name}</td>
                          <td className="py-1 text-right">{Number(r.dr) > 0 ? inr(r.dr) : ""}</td>
                          <td className="py-1 text-right">{Number(r.cr) > 0 ? inr(r.cr) : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  <div className="flex items-center justify-between border-t border-slate-200 pt-2 font-semibold">
                    <span>Total</span>
                    <span className="inline-flex items-center gap-1 text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" /> {inr(preview?.total ?? 0)} balanced</span>
                  </div>
                </>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="daybook">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Day Book</CardTitle>
                <select className="h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value as "ALL" | TallyVoucherType)}>
                  <option value="ALL">All vouchers</option>
                  {TALLY_VOUCHER_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
                </select>
              </div>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <p className="text-[11px] text-slate-500">Showing the latest {data?.voucherListLimit ?? 300} vouchers. The trial balance includes all vouchers.</p>
              {visibleVouchers.map((v) => (
                <div key={v.id} className="rounded-lg border border-slate-200 p-2.5">
                  <button className="flex w-full items-center justify-between text-left" onClick={() => setExpanded({ ...expanded, [v.id]: !expanded[v.id] })}>
                    <div>
                      <p className="font-mono font-semibold">{v.voucherNo} • {TYPE_LABEL[v.voucherType]}</p>
                      <p className="text-slate-500">{v.voucherDate} {v.narration ? `• ${v.narration}` : ""}</p>
                    </div>
                    <Badge variant="secondary">{inr(v.totalAmount)}</Badge>
                  </button>
                  {expanded[v.id] && (
                    <table className="mt-2 w-full">
                      <tbody>
                        {v.lines.map((l, i) => (
                          <tr key={i} className="border-t border-slate-100">
                            <td className="py-1">{l.accountName}</td>
                            <td className="py-1 text-right">{Number(l.debit) > 0 ? inr(l.debit) : ""}</td>
                            <td className="py-1 text-right">{Number(l.credit) > 0 ? inr(l.credit) : ""}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
              {visibleVouchers.length === 0 && <p className="text-slate-500">No vouchers yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledgers" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="lg:col-span-2">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Ledger statement</CardTitle>
                <select
                  className="h-8 min-w-[220px] rounded-lg border border-slate-200 bg-white px-2 text-xs"
                  value={ledgerId}
                  onChange={(e) => {
                    setLedgerId(e.target.value);
                    void load(e.target.value || undefined);
                  }}
                >
                  <option value="">Choose a ledger…</option>
                  {ACCOUNT_GROUPS.map((g) => {
                    const items = (data?.accounts ?? []).filter((a) => a.group === g);
                    if (items.length === 0) return null;
                    return (
                      <optgroup key={g} label={g}>
                        {items.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                      </optgroup>
                    );
                  })}
                </select>
              </div>
            </CardHeader>
            <CardContent className="text-xs">
              {!data?.statement ? (
                <p className="text-slate-500">Choose a ledger to see its running balance.</p>
              ) : (
                <>
                  <div className="mb-2 flex items-center justify-between">
                    <p className="font-semibold">{data.statement.account.name} <span className="text-slate-500">({data.statement.account.group})</span></p>
                    <Badge variant="secondary">Closing {inr(data.statement.closing)} {data.statement.closingSide}</Badge>
                  </div>
                  <table className="w-full">
                    <thead>
                      <tr className="text-left text-slate-500">
                        <th className="py-1 font-medium">Date</th>
                        <th className="py-1 font-medium">Voucher</th>
                        <th className="py-1 font-medium">Particulars</th>
                        <th className="py-1 text-right font-medium">Debit</th>
                        <th className="py-1 text-right font-medium">Credit</th>
                        <th className="py-1 text-right font-medium">Balance</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.statement.rows.map((r, i) => (
                        <tr key={i} className="border-t border-slate-200">
                          <td className="py-1">{r.date}</td>
                          <td className="py-1 font-mono">{r.voucherNo}</td>
                          <td className="py-1">{r.narration}</td>
                          <td className="py-1 text-right">{Number(r.dr) > 0 ? inr(r.dr) : ""}</td>
                          <td className="py-1 text-right">{Number(r.cr) > 0 ? inr(r.cr) : ""}</td>
                          <td className="py-1 text-right">{inr(r.balance)} {r.side}</td>
                        </tr>
                      ))}
                      {data.statement.rows.length === 0 && (
                        <tr><td colSpan={6} className="py-2 text-slate-500">No entries yet. Opening balance is {inr(accountById.get(data.statement.account.id)?.openingBalance ?? 0)}.</td></tr>
                      )}
                    </tbody>
                  </table>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Create ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <Input placeholder="Ledger name" value={newLedger.name} onChange={(e) => setNewLedger({ ...newLedger, name: e.target.value })} />
              <select className={selectClass} value={newLedger.group} onChange={(e) => setNewLedger({ ...newLedger, group: e.target.value as (typeof ACCOUNT_GROUPS)[number] })}>
                {ACCOUNT_GROUPS.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
              <Input type="number" step="0.01" placeholder="Opening balance (+ Dr, − Cr)" value={newLedger.opening} onChange={(e) => setNewLedger({ ...newLedger, opening: e.target.value })} />
              <Button className="w-full" disabled={newLedger.name.trim().length < 2} onClick={() => void createLedger()}>Create ledger</Button>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="trial">
          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>Trial balance</CardTitle>
                {data?.trial.balanced ? <Badge variant="success">Debit = Credit</Badge> : <Badge variant="destructive">Difference {inr(data?.trial.difference ?? 0)}</Badge>}
              </div>
            </CardHeader>
            <CardContent className="text-xs">
              <table className="w-full">
                <thead>
                  <tr className="text-left text-slate-500">
                    <th className="py-1 font-medium">Code</th>
                    <th className="py-1 font-medium">Ledger</th>
                    <th className="py-1 font-medium">Group</th>
                    <th className="py-1 text-right font-medium">Debit</th>
                    <th className="py-1 text-right font-medium">Credit</th>
                  </tr>
                </thead>
                <tbody>
                  {data?.trial.rows.filter((r) => Number(r.debit) > 0 || Number(r.credit) > 0).map((r) => (
                    <tr key={r.accountId} className="border-t border-slate-200">
                      <td className="py-1 font-mono">{r.code}</td>
                      <td className="py-1">{r.name}</td>
                      <td className="py-1 text-slate-500">{r.group}</td>
                      <td className="py-1 text-right">{Number(r.debit) > 0 ? inr(r.debit) : ""}</td>
                      <td className="py-1 text-right">{Number(r.credit) > 0 ? inr(r.credit) : ""}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-400 font-bold">
                    <td className="py-1" colSpan={3}>Total</td>
                    <td className="py-1 text-right">{inr(data?.trial.totalDebit ?? 0)}</td>
                    <td className="py-1 text-right">{inr(data?.trial.totalCredit ?? 0)}</td>
                  </tr>
                </tfoot>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
