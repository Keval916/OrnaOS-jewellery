"use client";

import { useEffect, useState } from "react";
import { Users, Wallet, Pencil, Trash2, ChevronDown, ChevronUp, Search } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomerPriceRulesEditor, EMPTY_PRICE_RULES, hasPriceRules, priceRulesFromCustomer, priceRulesPayload, validatePriceRules, type PriceRuleForm } from "@/components/parties/CustomerPriceRulesEditor";
import { HisabEquationCard } from "@/components/shared/HisabEquationCard";

function formatINR(value: string | number) {
  return Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function PartiesAndPaymentsPage() {
  const [customers, setCustomers] = useState<Array<{ id: string; name: string; phone: string; city: string | null; balanceDue: string } & Partial<Record<keyof PriceRuleForm, string | null>>>>([]);
  const [companyGstPct, setCompanyGstPct] = useState(3);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string; phone: string; city: string | null; balancePayable: string; metalPayableG: string }>>([]);
  const [payments, setPayments] = useState<Array<{ id: string; receiptNo: string; direction: string; partyType: string; amount: string; paymentMode: string; paidAt: string; customer: { name: string } | null; supplier: { name: string } | null }>>([]);

  const [custForm, setCustForm] = useState({ id: "", name: "", phone: "", city: "", rules: EMPTY_PRICE_RULES });
  const [showPriceRules, setShowPriceRules] = useState(false);
  const [custSearch, setCustSearch] = useState("");
  const [selectedPartyId, setSelectedPartyId] = useState("");
  const [supForm, setSupForm] = useState({ id: "", name: "", phone: "", city: "", gstNumber: "" });
  const [partyError, setPartyError] = useState("");
  const [payForm, setPayForm] = useState({ direction: "IN" as "IN" | "OUT", partyType: "CUSTOMER" as "CUSTOMER" | "SUPPLIER", customerId: "", supplierId: "", amount: "", paymentMode: "UPI" as "CASH" | "UPI" | "CARD" | "BANK_TRANSFER", referenceNote: "" });

  async function load() {
    const res = await fetch("/api/parties");
    if (res.ok) {
      const d = await res.json();
      setCustomers(d.customers || []);
      setSuppliers(d.suppliers || []);
      setPayments(d.payments || []);
      setCompanyGstPct(Number(d.defaultGstPct ?? 3));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function post(body: Record<string, unknown>) {
    setPartyError("");
    const res = await fetch("/api/parties", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setPartyError(typeof d.error === "string" ? d.error : "Action failed");
      return false;
    }
    await load();
    return true;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Users className="h-5 w-5 text-[#4F46E5]" />
          Customers, Suppliers &amp; Cash/Payment Records
        </h1>
      </div>

      {partyError && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{partyError}</div>
      )}

      <Tabs defaultValue="customers">
        <TabsList>
          <TabsTrigger value="customers">Customers ({customers.length})</TabsTrigger>
          <TabsTrigger value="suppliers">Suppliers ({suppliers.length})</TabsTrigger>
          <TabsTrigger value="payments">Cash &amp; Payment Records ({payments.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="customers" className="space-y-4">
          <Card>
            <CardHeader className="pb-3 flex flex-row items-center justify-between gap-2">
              <CardTitle>{custForm.id ? "Edit Customer" : "Add Customer"}</CardTitle>
              <button
                type="button"
                onClick={() => setShowPriceRules((s) => !s)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                {showPriceRules ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                {showPriceRules ? "Hide Price Rules" : "Custom Price Rules (Optional)"}
              </button>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
                <div className="md:col-span-4">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Full Name *</label>
                  <Input placeholder="e.g. Aarav Mehta" value={custForm.name} onChange={(e) => setCustForm({ ...custForm, name: e.target.value })} />
                </div>
                <div className="md:col-span-3">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">Phone / WhatsApp *</label>
                  <Input placeholder="10-digit number" value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-medium text-slate-600 mb-1">City</label>
                  <Input placeholder="Ahmedabad" value={custForm.city} onChange={(e) => setCustForm({ ...custForm, city: e.target.value })} />
                </div>
                <div className="md:col-span-3 flex gap-2">
                  {custForm.id && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        setCustForm({ id: "", name: "", phone: "", city: "", rules: EMPTY_PRICE_RULES });
                        setShowPriceRules(false);
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                  <Button
                    className="flex-1"
                    onClick={async () => {
                      const ruleError = validatePriceRules(custForm.rules);
                      if (ruleError) {
                        setPartyError(ruleError);
                        return;
                      }
                      const ok = await post({
                        action: custForm.id ? "UPDATE_CUSTOMER" : "CREATE_CUSTOMER",
                        ...(custForm.id ? { id: custForm.id } : {}),
                        name: custForm.name,
                        phone: custForm.phone,
                        city: custForm.city,
                        priceRules: priceRulesPayload(custForm.rules),
                      });
                      if (ok) {
                        setCustForm({ id: "", name: "", phone: "", city: "", rules: EMPTY_PRICE_RULES });
                        setShowPriceRules(false);
                      }
                    }}
                  >
                    {custForm.id ? "Update Customer" : "Save Customer"}
                  </Button>
                </div>
              </div>

              {showPriceRules && (
                <div className="border-t border-slate-200/80 pt-4 animate-soft-in">
                  <CustomerPriceRulesEditor
                    value={custForm.rules}
                    onChange={(rules) => setCustForm({ ...custForm, rules })}
                    companyGstPct={companyGstPct}
                  />
                </div>
              )}
            </CardContent>
          </Card>

          {customers.length > 0 && (() => {
            const withDueFirst = [...customers].sort((a, b) => Number(b.balanceDue) - Number(a.balanceDue)).slice(0, 6);
            const activeC = withDueFirst.find((c) => c.id === selectedPartyId) ?? withDueFirst[0];
            const cPaidTotal = payments
              .filter((p) => p.direction === "IN" && p.customer?.name === activeC.name)
              .reduce((sum, p) => sum + Number(p.amount), 0);
            const dueVal = Number(activeC.balanceDue);
            const waPhone = activeC.phone.replace(/\D/g, "");
            const waFull = waPhone.length === 10 ? `91${waPhone}` : waPhone;
            const waHref =
              dueVal > 0 && waFull.length >= 10
                ? `https://wa.me/${waFull}?text=${encodeURIComponent(
                    `Namaste ${activeC.name}, your current pending balance is ₹${formatINR(dueVal)}. Thank you for shopping with us!`
                  )}`
                : undefined;
            return (
              <HisabEquationCard
                pills={withDueFirst.map((c) => ({
                  id: c.id,
                  label: c.name,
                  badge: Number(c.balanceDue) > 0 ? "Due" : undefined,
                }))}
                activePillId={activeC.id}
                onSelectPill={setSelectedPartyId}
                title={activeC.name}
                subtitle={`${activeC.phone}${activeC.city ? ` • ${activeC.city}` : ""}${hasPriceRules(activeC) ? " • Custom Pricing Active" : ""}`}
                statusLabel={dueVal > 0 ? "Payment Pending" : "All Settled"}
                statusTone={dueVal > 0 ? "warning" : "ok"}
                boxes={[
                  { label: "Total Received (Recent)", value: `₹${formatINR(cPaidTotal)}`, sublabel: "From latest 50 payment rows", tone: "neutral" },
                  { label: "Pricing Mode", value: hasPriceRules(activeC) ? "Custom" : "Standard", sublabel: "Applied automatically in POS", tone: "mint" },
                  { label: "City", value: activeC.city || "—", sublabel: "Customer record", tone: "neutral" },
                  { label: "Pending Balance Due", value: `₹${formatINR(dueVal)}`, sublabel: "Authoritative customer ledger", tone: dueVal > 0 ? "gold" : "mint" },
                ]}
                proofText={dueVal > 0 ? "Send polite reminder or record payment under Cash & Payment Records tab." : "Matched entry: Customer account is clear (₹0.00 due)."}
                proofOk={dueVal === 0}
                actionLabel={waHref ? "Send WhatsApp Reminder" : undefined}
                actionHref={waHref}
              />
            );
          })()}

          {(() => {
            const q = custSearch.trim().toLowerCase();
            const visible = customers.filter(
              (c) =>
                !q ||
                c.name.toLowerCase().includes(q) ||
                c.phone.includes(q) ||
                (c.city || "").toLowerCase().includes(q),
            );
            return (
              <Card>
                <CardHeader className="pb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <CardTitle>
                    Customer Directory ({q ? `${visible.length} of ${customers.length}` : customers.length})
                  </CardTitle>
                  <div className="relative w-full sm:w-72">
                    <Search className="h-3.5 w-3.5 text-slate-400 absolute left-3 top-3" />
                    <Input
                      placeholder="Search name, phone or city..."
                      value={custSearch}
                      onChange={(e) => setCustSearch(e.target.value)}
                      className="pl-8 h-9 text-xs"
                    />
                  </div>
                </CardHeader>
                <CardContent className="text-xs">
                  {visible.length === 0 ? (
                    <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/50 py-10 text-center">
                      <Users className="h-7 w-7 text-slate-300 mx-auto mb-2" />
                      <p className="font-semibold text-slate-600">
                        {customers.length === 0 ? "No customers added yet" : "No matching customers found"}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {customers.length === 0
                          ? "Enter name & phone above and click Save Customer to get started."
                          : "Try clearing the search box."}
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {visible.map((c) => (
                        <div key={c.id} className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-4 py-3 hover:border-indigo-200 hover:shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              data-no-translate
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-[#4F46E5] font-bold text-xs overflow-hidden whitespace-nowrap"
                            >
                              {c.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 truncate">{c.name}</p>
                              <p className="text-[11px] text-slate-500 truncate">{c.phone}{c.city ? ` • ${c.city}` : ""}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {hasPriceRules(c) && <Badge variant="default">Custom</Badge>}
                            <Badge variant={Number(c.balanceDue) > 0 ? "warning" : "success"}>
                              ₹{formatINR(c.balanceDue)}
                            </Badge>
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8"
                              onClick={() => {
                                setCustForm({ id: c.id, name: c.name, phone: c.phone, city: c.city || "", rules: priceRulesFromCustomer(c) });
                                setShowPriceRules(true);
                                window.scrollTo({ top: 0, behavior: "smooth" });
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5 text-slate-500" />
                            </Button>
                            <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => post({ action: "DELETE_CUSTOMER", id: c.id })}>
                              <Trash2 className="h-3.5 w-3.5 text-red-500" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })()}
        </TabsContent>

        <TabsContent value="suppliers" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader><CardTitle>{supForm.id ? "Edit Supplier" : "Add Supplier"}</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <Input placeholder="Supplier Name *" value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
              <Input placeholder="Phone *" value={supForm.phone} onChange={(e) => setSupForm({ ...supForm, phone: e.target.value })} />
              <Input placeholder="City" value={supForm.city} onChange={(e) => setSupForm({ ...supForm, city: e.target.value })} />
              <Input placeholder="GSTIN" value={supForm.gstNumber} onChange={(e) => setSupForm({ ...supForm, gstNumber: e.target.value })} />
              <div className="flex gap-2">
                {supForm.id && (
                  <Button variant="outline" onClick={() => setSupForm({ id: "", name: "", phone: "", city: "", gstNumber: "" })}>Cancel</Button>
                )}
                <Button
                  className="flex-1"
                  onClick={async () => {
                    const ok = await post({
                      action: supForm.id ? "UPDATE_SUPPLIER" : "CREATE_SUPPLIER",
                      ...(supForm.id ? { id: supForm.id } : {}),
                      name: supForm.name,
                      phone: supForm.phone,
                      city: supForm.city,
                      gstNumber: supForm.gstNumber,
                    });
                    if (ok) setSupForm({ id: "", name: "", phone: "", city: "", gstNumber: "" });
                  }}
                >
                  {supForm.id ? "Update Supplier" : "Save Supplier"}
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Supplier Directory</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {suppliers.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold">{s.name}</p>
                    <p className="text-slate-500">{s.phone} {s.city ? `• ${s.city}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="text-right">
                      <p className="font-semibold">₹{formatINR(s.balancePayable)}</p>
                      <p className="text-slate-500">Metal: {Number(s.metalPayableG).toFixed(3)}g</p>
                    </div>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setSupForm({ id: s.id, name: s.name, phone: s.phone, city: s.city || "", gstNumber: "" })}>
                      <Pencil className="h-3.5 w-3.5 text-slate-500" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => post({ action: "DELETE_SUPPLIER", id: s.id })}>
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-1.5"><Wallet className="h-4 w-4 text-[#4F46E5]" /> Record Cash/Bank Receipt</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <div className="grid grid-cols-2 gap-2">
                <select className="h-9 rounded-lg border border-slate-200 bg-white px-2" value={payForm.direction} onChange={(e) => setPayForm({ ...payForm, direction: e.target.value as "IN" | "OUT" })}>
                  <option value="IN">Receipt (IN)</option>
                  <option value="OUT">Payout (OUT)</option>
                </select>
                <select className="h-9 rounded-lg border border-slate-200 bg-white px-2" value={payForm.paymentMode} onChange={(e) => setPayForm({ ...payForm, paymentMode: e.target.value as "CASH" | "UPI" | "CARD" | "BANK_TRANSFER" })}>
                  <option value="UPI">UPI</option>
                  <option value="CASH">Cash</option>
                  <option value="BANK_TRANSFER">Bank Transfer</option>
                  <option value="CARD">Card</option>
                </select>
              </div>
              <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={payForm.partyType} onChange={(e) => setPayForm({ ...payForm, partyType: e.target.value as "CUSTOMER" | "SUPPLIER" })}>
                <option value="CUSTOMER">Customer</option>
                <option value="SUPPLIER">Supplier</option>
              </select>
              {payForm.partyType === "CUSTOMER" ? (
                <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={payForm.customerId} onChange={(e) => setPayForm({ ...payForm, customerId: e.target.value })}>
                  <option value="">Select Customer</option>
                  {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              ) : (
                <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={payForm.supplierId} onChange={(e) => setPayForm({ ...payForm, supplierId: e.target.value })}>
                  <option value="">Select Supplier</option>
                  {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </select>
              )}
              <Input placeholder="Amount (₹)" type="number" value={payForm.amount} onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })} />
              <Input placeholder="Note / UTR" value={payForm.referenceNote} onChange={(e) => setPayForm({ ...payForm, referenceNote: e.target.value })} />
              <Button className="w-full" onClick={() => post({ action: "RECORD_PAYMENT", ...payForm, customerId: payForm.customerId || null, supplierId: payForm.supplierId || null, amount: Number(payForm.amount) })}>
                Post Payment Entry
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Payment Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {payments.map((p) => (
                <div key={p.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-mono font-semibold">{p.receiptNo} • {p.customer?.name || p.supplier?.name || p.partyType}</p>
                    <p className="text-slate-500">{p.paymentMode} • {new Date(p.paidAt).toLocaleDateString("en-IN")}</p>
                  </div>
                  <Badge variant={p.direction === "IN" ? "success" : "destructive"}>
                    {p.direction === "IN" ? "+" : "-"} ₹{formatINR(p.amount)}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
