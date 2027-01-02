"use client";

import { useEffect, useState } from "react";
import {
  PiggyBank,
  Lock,
  FileCheck2,
  ScanBarcode,
  ShieldCheck,
  MessageCircle,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { HisabEquationCard } from "@/components/shared/HisabEquationCard";

interface SchemeRow {
  id: string;
  schemeCode: string;
  customerName: string;
  customerPhone: string;
  monthlyAmount: string;
  durationMonths: number;
  bonusMonths: number;
  totalPaidAmount: string;
  paidInstallments: number;
  bonusAmount: string;
  maturityValue: string;
  status: string;
  maturityDate: string;
}

interface BookingRow {
  id: string;
  bookingNo: string;
  customerName: string;
  customerPhone: string;
  purityLabel: string;
  lockedRatePerG: string;
  bookedWeightG: string;
  totalBookedValue: string;
  advancePaid: string;
  balanceDue: string;
  expiresAt: string;
  effectiveStatus: string;
}

interface MemoRow {
  id: string;
  memoNo: string;
  partyName: string;
  partyPhone: string;
  partyType: string;
  itemDescription: string;
  purityLabel: string;
  grossWeightG: string;
  estimatedValue: string;
  returnDueAt: string;
  status: string;
  isOverdue: boolean;
}

interface VaultRow {
  id: string;
  entryDate: string;
  openingGoldG: string;
  closingGoldG: string;
  varianceGoldG: string;
  openingCashINR: string;
  closingCashINR: string;
  openedBy: string;
  closedBy: string | null;
}

interface StockProduct {
  code: string;
  barcodeValue: string;
  name: string;
  purityLabel: string;
  netWeightG: string;
  stockQty: number;
}

const cleanPhone = (p: string) => {
  const digits = p.replace(/\D/g, "");
  return digits.length === 10 ? `91${digits}` : digits;
};

export default function IndianJewellerOperationsPage() {
  const [schemes, setSchemes] = useState<SchemeRow[]>([]);
  const [liability, setLiability] = useState("0.00");
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [memos, setMemos] = useState<MemoRow[]>([]);
  const [vaults, setVaults] = useState<VaultRow[]>([]);
  const [products, setProducts] = useState<StockProduct[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [selectedSchemeId, setSelectedSchemeId] = useState("");

  // Forms
  const [schemeForm, setSchemeForm] = useState({ customerName: "", customerPhone: "", monthlyAmount: "", durationMonths: "", bonusMonths: "" });
  const [bookForm, setBookForm] = useState({ customerName: "", customerPhone: "", purityLabel: "22K (916)", lockedRatePerG: "", bookedWeightG: "", advancePaid: "", validDays: "" });
  const [memoForm, setMemoForm] = useState({ partyName: "", partyPhone: "", partyType: "CUSTOMER", itemDescription: "", purityLabel: "22K (916)", grossWeightG: "", estimatedValue: "", returnDays: "" });
  const [vaultForm, setVaultForm] = useState({ entryDate: new Date().toISOString().slice(0, 10), openingGoldG: "", closingGoldG: "", openingCashINR: "", closingCashINR: "", notes: "" });

  // Stock Audit Mode
  const [auditScan, setAuditScan] = useState("");
  const [scannedCodes, setScannedCodes] = useState<string[]>([]);

  async function loadAll() {
    const [s, b, m, v, p] = await Promise.all([
      fetch("/api/showroom/schemes").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/showroom/rate-locks").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/showroom/memos").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/vault-register").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/products").then((r) => (r.ok ? r.json() : null)),
    ]);
    setSchemes(s?.schemes || []);
    setLiability(s?.totalLiabilityINR || "0.00");
    setBookings(b?.bookings || []);
    setMemos(m?.memos || []);
    setVaults(v?.entries || []);
    setProducts((p?.products || []).filter((x: StockProduct) => x.stockQty > 0));
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function postJson(url: string, body: Record<string, unknown>, okText: string) {
    setMsg("");
    setErr("");
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(typeof d.error === "string" ? d.error : "Action failed — check fields.");
      return false;
    }
    setMsg(okText);
    await loadAll();
    return true;
  }

  // Stock Audit computations
  const stockCodes = new Set(products.map((p) => p.barcodeValue.toUpperCase()));
  const scannedSet = new Set(scannedCodes);
  const matched = products.filter((p) => scannedSet.has(p.barcodeValue.toUpperCase()));
  const missing = products.filter((p) => !scannedSet.has(p.barcodeValue.toUpperCase()));
  const extras = scannedCodes.filter((c) => !stockCodes.has(c));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Showroom Schemes, Rate Lock, Memos, Stock Audit &amp; Vault Register
        </h1>
        <p className="text-xs text-slate-500">
          Essential Indian jeweller workflows with exact decimal math, WhatsApp reminders &amp; insurance locker tracking.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      <Tabs defaultValue="schemes">
        <TabsList className="flex flex-wrap">
          <TabsTrigger value="schemes"><PiggyBank className="h-3.5 w-3.5 mr-1" /> Gold Schemes ({schemes.length})</TabsTrigger>
          <TabsTrigger value="ratelock"><Lock className="h-3.5 w-3.5 mr-1" /> Rate Lock ({bookings.length})</TabsTrigger>
          <TabsTrigger value="memos"><FileCheck2 className="h-3.5 w-3.5 mr-1" /> Approval Memos ({memos.length})</TabsTrigger>
          <TabsTrigger value="audit"><ScanBarcode className="h-3.5 w-3.5 mr-1" /> Stock Audit</TabsTrigger>
          <TabsTrigger value="vault"><ShieldCheck className="h-3.5 w-3.5 mr-1" /> Vault Register ({vaults.length})</TabsTrigger>
        </TabsList>

        {/* 1. 11+1 Gold Savings Scheme */}
        <TabsContent value="schemes" className="space-y-4 text-xs">
          <div className="rounded-xl border border-[#C9A35C]/40 bg-amber-50/50 p-3.5 flex items-center justify-between">
            <span className="font-medium text-slate-700">Total Active Scheme Liability (Paid + Bonus)</span>
            <span className="text-lg font-bold text-[#967332] tabular-nums">
              ₹{Number(liability).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </span>
          </div>
          {schemes.length > 0 && (() => {
            const topSchemes = schemes.slice(0, 6);
            const activeS = topSchemes.find((s) => s.id === selectedSchemeId) ?? topSchemes[0];
            const remaining = Math.max(0, Number(activeS.monthlyAmount) * activeS.durationMonths - Number(activeS.totalPaidAmount));
            const waText = encodeURIComponent(
              `Namaste ${activeS.customerName}, your Gold Savings Scheme (${activeS.schemeCode}) summary: Paid ${activeS.paidInstallments}/${activeS.durationMonths} (₹${Number(activeS.totalPaidAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}), Bonus ₹${Number(activeS.bonusAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}, Maturity Value ₹${Number(activeS.maturityValue).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}.`
            );
            return (
              <HisabEquationCard
                pills={topSchemes.map((s) => ({
                  id: s.id,
                  label: s.customerName,
                  badge: `${s.paidInstallments}/${s.durationMonths}`,
                }))}
                activePillId={activeS.id}
                onSelectPill={setSelectedSchemeId}
                title={`${activeS.customerName} — ${activeS.schemeCode}`}
                subtitle={`Monthly ₹${Number(activeS.monthlyAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} • ${activeS.durationMonths}+${activeS.bonusMonths} Plan • Maturity: ${new Date(activeS.maturityDate).toLocaleDateString("en-IN")}`}
                statusLabel={activeS.status}
                statusTone={activeS.status === "MATURED" ? "ok" : "warning"}
                boxes={[
                  { label: "Paid So Far", value: `₹${Number(activeS.totalPaidAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, sublabel: `${activeS.paidInstallments} of ${activeS.durationMonths} months`, tone: "neutral" },
                  { label: "Remaining to Pay", value: `₹${remaining.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, sublabel: `${Math.max(0, activeS.durationMonths - activeS.paidInstallments)} month(s) left`, tone: "neutral" },
                  { label: "Bonus Added", value: `₹${Number(activeS.bonusAmount).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, sublabel: `${activeS.bonusMonths} free bonus month(s)`, tone: "mint" },
                  { label: "Maturity Value", value: `₹${Number(activeS.maturityValue).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, sublabel: "Total Paid + Remaining + Bonus", tone: "gold" },
                ]}
                proofText="Exact 11+1 math: (Monthly × Duration) + Bonus = Maturity Value"
                proofOk
                actionLabel="Send WhatsApp Statement"
                actionHref={`https://wa.me/${cleanPhone(activeS.customerPhone)}?text=${waText}`}
              />
            );
          })()}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle>Enroll Customer (11+1 Scheme)</CardTitle></CardHeader>
              <CardContent>
                <form
                  className="space-y-2.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const ok = await postJson(
                      "/api/showroom/schemes",
                      {
                        action: "CREATE_SCHEME",
                        customerName: schemeForm.customerName,
                        customerPhone: schemeForm.customerPhone,
                        monthlyAmount: Number(schemeForm.monthlyAmount),
                        durationMonths: Number(schemeForm.durationMonths),
                        bonusMonths: Number(schemeForm.bonusMonths),
                      },
                      `Enrolled ${schemeForm.customerName} in gold savings scheme.`
                    );
                    if (ok) setSchemeForm({ ...schemeForm, customerName: "", customerPhone: "" });
                  }}
                >
                  <Input placeholder="Customer Name *" value={schemeForm.customerName} onChange={(e) => setSchemeForm({ ...schemeForm, customerName: e.target.value })} required />
                  <Input placeholder="WhatsApp Phone *" value={schemeForm.customerPhone} onChange={(e) => setSchemeForm({ ...schemeForm, customerPhone: e.target.value })} required />
                  <Input type="number" placeholder="Monthly Amount (₹)" value={schemeForm.monthlyAmount} onChange={(e) => setSchemeForm({ ...schemeForm, monthlyAmount: e.target.value })} required />
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="number" placeholder="Months (11)" value={schemeForm.durationMonths} onChange={(e) => setSchemeForm({ ...schemeForm, durationMonths: e.target.value })} />
                    <Input type="number" placeholder="Bonus Months (1)" value={schemeForm.bonusMonths} onChange={(e) => setSchemeForm({ ...schemeForm, bonusMonths: e.target.value })} />
                  </div>
                  <Button type="submit" className="w-full">Create Gold Scheme</Button>
                </form>
              </CardContent>
            </Card>

            <div className="lg:col-span-2 space-y-2.5">
              {schemes.map((s) => {
                const waText = encodeURIComponent(
                  `Namaste ${s.customerName}, reminder for your Gold Savings Scheme (${s.schemeCode}). Paid: ${s.paidInstallments}/${s.durationMonths} (₹${Number(s.totalPaidAmount).toLocaleString("en-IN")}). Monthly instalment: ₹${Number(s.monthlyAmount).toLocaleString("en-IN")}.`
                );
                return (
                  <Card key={s.id}>
                    <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-[#4F46E5]">{s.schemeCode}</span>
                          <span className="font-semibold text-slate-900">{s.customerName}</span>
                          <Badge variant={s.status === "MATURED" ? "success" : s.status === "REDEEMED" ? "secondary" : "gold"}>{s.status}</Badge>
                        </div>
                        <p className="text-slate-600">
                          {s.customerPhone} • Paid <b>{s.paidInstallments}/{s.durationMonths}</b> (₹{Number(s.totalPaidAmount).toLocaleString("en-IN")}) • Bonus ₹{Number(s.bonusAmount).toLocaleString("en-IN")} • Maturity ₹{Number(s.maturityValue).toLocaleString("en-IN")}
                        </p>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        <Button asChild size="sm" variant="outline">
                          <a href={`https://wa.me/${cleanPhone(s.customerPhone)}?text=${waText}`} target="_blank" rel="noreferrer">
                            <MessageCircle className="h-3.5 w-3.5 text-emerald-600" /> WhatsApp
                          </a>
                        </Button>
                        {s.status === "ACTIVE" && (
                          <Button
                            size="sm"
                            onClick={() =>
                              void postJson(
                                "/api/showroom/schemes",
                                { action: "PAY_INSTALLMENT", schemeId: s.id, amountPaid: Number(s.monthlyAmount) },
                                `Recorded instalment for ${s.schemeCode}.`
                              )
                            }
                          >
                            + Pay ₹{Number(s.monthlyAmount).toLocaleString("en-IN")}
                          </Button>
                        )}
                        {s.status === "MATURED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              void postJson("/api/showroom/schemes", { action: "REDEEM_SCHEME", schemeId: s.id }, `Redeemed ${s.schemeCode}.`)
                            }
                          >
                            Mark Redeemed
                          </Button>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              {schemes.length === 0 && <Card><CardContent className="p-8 text-center text-slate-400">No gold savings schemes enrolled yet.</CardContent></Card>}
            </div>
          </div>
        </TabsContent>

        {/* 2. Rate Lock & Advance Booking */}
        <TabsContent value="ratelock" className="text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle>New Rate Lock Booking</CardTitle></CardHeader>
              <CardContent>
                <form
                  className="space-y-2.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postJson(
                      "/api/showroom/rate-locks",
                      {
                        action: "CREATE_BOOKING",
                        customerName: bookForm.customerName,
                        customerPhone: bookForm.customerPhone,
                        purityLabel: bookForm.purityLabel,
                        lockedRatePerG: Number(bookForm.lockedRatePerG),
                        bookedWeightG: Number(bookForm.bookedWeightG),
                        advancePaid: Number(bookForm.advancePaid),
                        validDays: Number(bookForm.validDays),
                      },
                      `Locked rate for ${bookForm.customerName}.`
                    );
                  }}
                >
                  <Input placeholder="Customer Name *" value={bookForm.customerName} onChange={(e) => setBookForm({ ...bookForm, customerName: e.target.value })} required />
                  <Input placeholder="Phone *" value={bookForm.customerPhone} onChange={(e) => setBookForm({ ...bookForm, customerPhone: e.target.value })} required />
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="number" placeholder="Locked Rate ₹/g" value={bookForm.lockedRatePerG} onChange={(e) => setBookForm({ ...bookForm, lockedRatePerG: e.target.value })} required />
                    <Input type="number" step="0.001" placeholder="Weight (g)" value={bookForm.bookedWeightG} onChange={(e) => setBookForm({ ...bookForm, bookedWeightG: e.target.value })} required />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="number" placeholder="Advance Paid (₹)" value={bookForm.advancePaid} onChange={(e) => setBookForm({ ...bookForm, advancePaid: e.target.value })} required />
                    <Input type="number" placeholder="Valid Days" value={bookForm.validDays} onChange={(e) => setBookForm({ ...bookForm, validDays: e.target.value })} required />
                  </div>
                  <Button type="submit" className="w-full">Lock Gold Rate</Button>
                </form>
              </CardContent>
            </Card>
            <div className="lg:col-span-2 space-y-2.5">
              {bookings.map((b) => (
                <Card key={b.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">
                        <span className="font-mono text-[#4F46E5] mr-2">{b.bookingNo}</span>
                        {b.customerName} ({b.customerPhone})
                      </p>
                      <p className="text-slate-600 mt-0.5">
                        Locked <b>₹{Number(b.lockedRatePerG).toLocaleString("en-IN")}/g</b> × {Number(b.bookedWeightG).toFixed(3)}g = ₹{Number(b.totalBookedValue).toLocaleString("en-IN")} • Advance ₹{Number(b.advancePaid).toLocaleString("en-IN")} • Due ₹{Number(b.balanceDue).toLocaleString("en-IN")} • Expires {b.expiresAt.slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={b.effectiveStatus === "EXPIRED" ? "destructive" : b.effectiveStatus === "REDEEMED" ? "success" : "gold"}>
                        {b.effectiveStatus}
                      </Badge>
                      {b.effectiveStatus === "ACTIVE" && (
                        <Button size="sm" variant="outline" onClick={() => void postJson("/api/showroom/rate-locks", { action: "UPDATE_STATUS", bookingId: b.id, status: "REDEEMED" }, `Marked ${b.bookingNo} redeemed.`)}>
                          Redeem
                        </Button>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {bookings.length === 0 && <Card><CardContent className="p-8 text-center text-slate-400">No rate lock bookings yet.</CardContent></Card>}
            </div>
          </div>
        </TabsContent>

        {/* 3. Approval / Memo (Jangad) */}
        <TabsContent value="memos" className="text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle>Issue Approval / Memo</CardTitle></CardHeader>
              <CardContent>
                <form
                  className="space-y-2.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postJson(
                      "/api/showroom/memos",
                      {
                        action: "CREATE_MEMO",
                        partyName: memoForm.partyName,
                        partyPhone: memoForm.partyPhone,
                        partyType: memoForm.partyType,
                        itemDescription: memoForm.itemDescription,
                        purityLabel: memoForm.purityLabel,
                        grossWeightG: Number(memoForm.grossWeightG),
                        estimatedValue: Number(memoForm.estimatedValue),
                        returnDays: Number(memoForm.returnDays),
                      },
                      `Issued approval memo to ${memoForm.partyName}.`
                    );
                  }}
                >
                  <Input placeholder="Party Name *" value={memoForm.partyName} onChange={(e) => setMemoForm({ ...memoForm, partyName: e.target.value })} required />
                  <Input placeholder="Phone *" value={memoForm.partyPhone} onChange={(e) => setMemoForm({ ...memoForm, partyPhone: e.target.value })} required />
                  <Input placeholder="Item Description *" value={memoForm.itemDescription} onChange={(e) => setMemoForm({ ...memoForm, itemDescription: e.target.value })} required />
                  <div className="grid grid-cols-2 gap-2">
                    <Input type="number" step="0.001" placeholder="Gross Wt (g)" value={memoForm.grossWeightG} onChange={(e) => setMemoForm({ ...memoForm, grossWeightG: e.target.value })} required />
                    <Input type="number" placeholder="Est. Value (₹)" value={memoForm.estimatedValue} onChange={(e) => setMemoForm({ ...memoForm, estimatedValue: e.target.value })} required />
                  </div>
                  <Button type="submit" className="w-full">Issue Memo</Button>
                </form>
              </CardContent>
            </Card>
            <div className="lg:col-span-2 space-y-2.5">
              {memos.map((m) => (
                <Card key={m.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">
                        <span className="font-mono text-[#4F46E5] mr-2">{m.memoNo}</span>
                        {m.partyName} • {m.itemDescription}
                      </p>
                      <p className="text-slate-600 mt-0.5">
                        {Number(m.grossWeightG).toFixed(3)}g • ₹{Number(m.estimatedValue).toLocaleString("en-IN")} • Due {m.returnDueAt.slice(0, 10)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={m.isOverdue ? "destructive" : m.status === "RETURNED" ? "success" : "gold"}>
                        {m.isOverdue ? "OVERDUE" : m.status}
                      </Badge>
                      {m.status === "ON_APPROVAL" && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => void postJson("/api/showroom/memos", { action: "UPDATE_STATUS", memoId: m.id, status: "RETURNED" }, `Marked ${m.memoNo} returned.`)}>Returned</Button>
                          <Button size="sm" onClick={() => void postJson("/api/showroom/memos", { action: "UPDATE_STATUS", memoId: m.id, status: "CONVERTED_TO_SALE" }, `Converted ${m.memoNo} to sale.`)}>Sold</Button>
                        </>
                      )}
                    </div>
                  </CardContent>
                </Card>
              ))}
              {memos.length === 0 && <Card><CardContent className="p-8 text-center text-slate-400">No approval memos issued yet.</CardContent></Card>}
            </div>
          </div>
        </TabsContent>

        {/* 4. Stock Audit Mode */}
        <TabsContent value="audit" className="space-y-4 text-xs">
          <Card>
            <CardHeader>
              <CardTitle>Showroom Stock Audit Scanner</CardTitle>
              <CardDescription>Scan every tray barcode with a USB scanner (or type SKU + Enter) to spot Missing &amp; Extra items instantly.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                className="flex gap-2 max-w-md"
                onSubmit={(e) => {
                  e.preventDefault();
                  const code = auditScan.trim().toUpperCase();
                  if (code && !scannedCodes.includes(code)) setScannedCodes((prev) => [code, ...prev]);
                  setAuditScan("");
                }}
              >
                <Input placeholder="Scan barcode or SKU + Enter..." value={auditScan} onChange={(e) => setAuditScan(e.target.value)} className="font-mono" />
                <Button type="submit">Scan</Button>
                <Button type="button" variant="outline" onClick={() => setScannedCodes([])}>Reset</Button>
              </form>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/50 p-3 space-y-1.5">
                  <p className="font-semibold text-emerald-800">Matched ({matched.length})</p>
                  {matched.map((p) => <p key={p.code} className="font-mono">{p.code} — {p.name}</p>)}
                </div>
                <div className="rounded-lg border border-amber-200 bg-amber-50/50 p-3 space-y-1.5">
                  <p className="font-semibold text-amber-800">Missing ({missing.length})</p>
                  {missing.map((p) => <p key={p.code} className="font-mono">{p.code} — {p.name}</p>)}
                </div>
                <div className="rounded-lg border border-red-200 bg-red-50/50 p-3 space-y-1.5">
                  <p className="font-semibold text-red-800">Extra / Unknown ({extras.length})</p>
                  {extras.map((c) => <p key={c} className="font-mono">{c}</p>)}
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* 5. Daily Vault & Locker Register */}
        <TabsContent value="vault" className="text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card>
              <CardHeader><CardTitle>Daily Vault Opening / Closing</CardTitle></CardHeader>
              <CardContent>
                <form
                  className="space-y-2.5"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    await postJson(
                      "/api/vault-register",
                      {
                        entryDate: vaultForm.entryDate,
                        openingGoldG: Number(vaultForm.openingGoldG || 0),
                        closingGoldG: Number(vaultForm.closingGoldG || 0),
                        openingCashINR: Number(vaultForm.openingCashINR || 0),
                        closingCashINR: Number(vaultForm.closingCashINR || 0),
                        notes: vaultForm.notes || undefined,
                      },
                      "Logged daily vault & locker count."
                    );
                  }}
                >
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Entry Date *</label>
                    <Input type="date" value={vaultForm.entryDate} onChange={(e) => setVaultForm({ ...vaultForm, entryDate: e.target.value })} required />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Opening Gold (g) *</label>
                      <Input type="number" step="0.001" placeholder="e.g. 250.500" value={vaultForm.openingGoldG} onChange={(e) => setVaultForm({ ...vaultForm, openingGoldG: e.target.value })} required />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Closing Gold (g) *</label>
                      <Input type="number" step="0.001" placeholder="e.g. 248.200" value={vaultForm.closingGoldG} onChange={(e) => setVaultForm({ ...vaultForm, closingGoldG: e.target.value })} required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Opening Cash (₹)</label>
                      <Input type="number" placeholder="e.g. 50000" value={vaultForm.openingCashINR} onChange={(e) => setVaultForm({ ...vaultForm, openingCashINR: e.target.value })} />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">Closing Cash (₹)</label>
                      <Input type="number" placeholder="e.g. 68500" value={vaultForm.closingCashINR} onChange={(e) => setVaultForm({ ...vaultForm, closingCashINR: e.target.value })} />
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 mb-1">Notes / Locker Custodian</label>
                    <Input placeholder="e.g. Locker checked by owner" value={vaultForm.notes} onChange={(e) => setVaultForm({ ...vaultForm, notes: e.target.value })} />
                  </div>
                  <Button type="submit" className="w-full">Save Daily Entry</Button>
                </form>
              </CardContent>
            </Card>
            <div className="lg:col-span-2 space-y-2">
              {vaults.map((v) => (
                <Card key={v.id}>
                  <CardContent className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-semibold text-slate-900">{v.entryDate.slice(0, 10)} • Custodian: {v.openedBy}</p>
                      <p className="text-slate-600">
                        Gold: {Number(v.openingGoldG).toFixed(3)}g → {Number(v.closingGoldG).toFixed(3)}g (Δ {Number(v.varianceGoldG).toFixed(3)}g) • Cash: ₹{Number(v.openingCashINR).toLocaleString("en-IN")} → ₹{Number(v.closingCashINR).toLocaleString("en-IN")}
                      </p>
                    </div>
                    <Badge variant={Math.abs(Number(v.varianceGoldG)) > 0.01 ? "warning" : "success"}>
                      {Math.abs(Number(v.varianceGoldG)) > 0.01 ? "Variance" : "Balanced"}
                    </Badge>
                  </CardContent>
                </Card>
              ))}
              {vaults.length === 0 && <Card><CardContent className="p-8 text-center text-slate-400">No vault register entries yet.</CardContent></Card>}
            </div>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
