"use client";

import { useEffect, useState } from "react";
import { Users, Wallet, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CustomerPriceRulesEditor, EMPTY_PRICE_RULES, hasPriceRules, priceRulesFromCustomer, priceRulesPayload, validatePriceRules, type PriceRuleForm } from "@/components/parties/CustomerPriceRulesEditor";

export default function PartiesAndPaymentsPage() {
  const [customers, setCustomers] = useState<Array<{ id: string; name: string; phone: string; city: string | null; balanceDue: string } & Partial<Record<keyof PriceRuleForm, string | null>>>>([]);
  const [companyGstPct, setCompanyGstPct] = useState(3);
  const [suppliers, setSuppliers] = useState<Array<{ id: string; name: string; phone: string; city: string | null; balancePayable: string; metalPayableG: string }>>([]);
  const [payments, setPayments] = useState<Array<{ id: string; receiptNo: string; direction: string; partyType: string; amount: string; paymentMode: string; paidAt: string; customer: { name: string } | null; supplier: { name: string } | null }>>([]);

  const [custForm, setCustForm] = useState({ id: "", name: "", phone: "", city: "", rules: EMPTY_PRICE_RULES });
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

        <TabsContent value="customers" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader><CardTitle>{custForm.id ? "Edit Customer" : "Add Customer"}</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <Input placeholder="Full Name *" value={custForm.name} onChange={(e) => setCustForm({ ...custForm, name: e.target.value })} />
              <Input placeholder="Phone *" value={custForm.phone} onChange={(e) => setCustForm({ ...custForm, phone: e.target.value })} />
              <Input placeholder="City" value={custForm.city} onChange={(e) => setCustForm({ ...custForm, city: e.target.value })} />
              <CustomerPriceRulesEditor value={custForm.rules} onChange={(rules) => setCustForm({ ...custForm, rules })} companyGstPct={companyGstPct} />
              <div className="flex gap-2">
                {custForm.id && (
                  <Button variant="outline" onClick={() => setCustForm({ id: "", name: "", phone: "", city: "", rules: EMPTY_PRICE_RULES })}>Cancel</Button>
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
                    if (ok) setCustForm({ id: "", name: "", phone: "", city: "", rules: EMPTY_PRICE_RULES });
                  }}
                >
                  {custForm.id ? "Update Customer" : "Save Customer"}
                </Button>
              </div>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Customer Directory</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {customers.map((c) => (
                <div key={c.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-semibold">{c.name}</p>
                    <p className="text-slate-500">{c.phone} {c.city ? `• ${c.city}` : ""}</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {hasPriceRules(c) && <Badge variant="secondary">Custom price</Badge>}
                    <Badge variant={Number(c.balanceDue) > 0 ? "warning" : "success"}>
                      Due: ₹{Number(c.balanceDue).toLocaleString("en-IN")}
                    </Badge>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setCustForm({ id: c.id, name: c.name, phone: c.phone, city: c.city || "", rules: priceRulesFromCustomer(c) })}>
                      <Pencil className="h-3.5 w-3.5 text-slate-500" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => post({ action: "DELETE_CUSTOMER", id: c.id })}>
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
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
                      <p className="font-semibold">₹{Number(s.balancePayable).toLocaleString("en-IN")}</p>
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
                    {p.direction === "IN" ? "+" : "-"} ₹{Number(p.amount).toLocaleString("en-IN")}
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
