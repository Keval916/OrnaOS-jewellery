"use client";

import { useEffect, useState } from "react";
import { RefreshCw, Wrench, ClipboardList, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { calculateJewelleryPrice, D, toFineWeight } from "@/lib/decimal";

export default function ExchangeRepairsPage() {
  const [data, setData] = useState<{
    exchanges: Array<{ id: string; exchangeNo: string; itemDescription: string; grossWeightG: string; fineWeightG: string; creditValue: string; customer: { name: string } | null }>;
    orders: Array<{ id: string; orderNo: string; title: string; purityLabel: string; targetWeightG: string; estimatedPrice: string; status: string; dueDate: string; customer: { name: string } }>;
    repairs: Array<{ id: string; repairNo: string; itemDescription: string; issueNotes: string; receivedWeightG: string; estimatedCharge: string; status: string; dueDate: string; customer: { name: string } }>;
  }>({ exchanges: [], orders: [], repairs: [] });
  const [customers, setCustomers] = useState<Array<{ id: string; name: string }>>([]);
  const [ratesMap, setRatesMap] = useState<Record<string, number>>({});

  const [ogForm, setOgForm] = useState({ customerId: "", itemDescription: "Old 22K Bangles", grossWeightG: "12.500", meltedPurityPct: "90.0", deductionPct: "2.0", ratePerGram24k: "7850" });
  const [ordForm, setOrdForm] = useState({ customerId: "", title: "Custom Bridal Ring 6g", category: "Ring", purityLabel: "22K (916)", targetWeightG: "6.000", quantity: "1", estimatedPrice: "48000", advancePaid: "15000", dueDate: new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10) });
  const [repForm, setRepForm] = useState({ customerId: "", itemDescription: "Gold Necklace Hook", issueNotes: "Solder & polish", receivedWeightG: "18.400", estimatedCharge: "750", dueDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10) });

  async function load() {
    const [er, pt, rt] = await Promise.all([
      fetch("/api/exchange-repairs"),
      fetch("/api/parties"),
      fetch("/api/rates"),
    ]);
    if (er.ok) setData(await er.json());
    const map: Record<string, number> = {};
    if (rt.ok) {
      const rData = await rt.json();
      for (const r of rData.latest || []) map[r.purityLabel] = Number(r.ratePerGram);
      setRatesMap(map);
      if (map["24K (999)"]) {
        setOgForm((f) => ({ ...f, ratePerGram24k: String(map["24K (999)"]) }));
      }
      if (map["22K (916)"]) {
        setOrdForm((f) => {
          const rate = map[f.purityLabel] ?? map["22K (916)"];
          const wt = Math.max(0, Number(f.targetWeightG || 0)) * Math.max(1, Number(f.quantity || 1));
          const est = calculateJewelleryPrice({
            netWeightG: wt,
            ratePerGram: rate,
            makingChargeType: "PER_GRAM",
            makingChargeVal: 650,
            gstPct: 3,
          });
          return { ...f, estimatedPrice: est.totalAmount };
        });
      }
    }
    if (pt.ok) {
      const p = await pt.json();
      setCustomers(p.customers || []);
      const firstId = p.customers?.[0]?.id || "";
      setOgForm((f) => ({ ...f, customerId: f.customerId || firstId }));
      setOrdForm((f) => ({ ...f, customerId: f.customerId || firstId }));
      setRepForm((f) => ({ ...f, customerId: f.customerId || firstId }));
    }
  }

  useEffect(() => {
    void load();
    const onRates = (ev: Event) => {
      const detail = (ev as CustomEvent<{ latest?: Array<{ purityLabel: string; ratePerGram: string }> }>).detail;
      if (detail?.latest) {
        const map: Record<string, number> = {};
        for (const r of detail.latest) map[r.purityLabel] = Number(r.ratePerGram);
        setRatesMap(map);
        if (map["24K (999)"]) setOgForm((f) => ({ ...f, ratePerGram24k: String(map["24K (999)"]) }));
      }
    };
    window.addEventListener("ornaos:rates-updated", onRates);
    return () => window.removeEventListener("ornaos:rates-updated", onRates);
  }, []);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/exchange-repairs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <RefreshCw className="h-5 w-5 text-[#C9A35C]" />
          Old Gold Exchange, Customer Orders &amp; Repairs
        </h1>
        <p className="text-xs text-slate-500">Manage melted old gold intake, custom orders, and workshop repair jobs.</p>
      </div>

      <Tabs defaultValue="orders">
        <TabsList>
          <TabsTrigger value="orders">Customer Orders ({data.orders.length})</TabsTrigger>
          <TabsTrigger value="repairs">Repairs &amp; Alterations ({data.repairs.length})</TabsTrigger>
          <TabsTrigger value="oldgold">Old Gold Exchange ({data.exchanges.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="orders" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><ClipboardList className="h-4 w-4 text-[#4F46E5]" /> New Customer Order</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={ordForm.customerId} onChange={(e) => setOrdForm({ ...ordForm, customerId: e.target.value })}>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <Input placeholder="Title" value={ordForm.title} onChange={(e) => setOrdForm({ ...ordForm, title: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <select
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2"
                  value={ordForm.purityLabel}
                  onChange={(e) => {
                    const purityLabel = e.target.value;
                    const rate = ratesMap[purityLabel] ?? 7200;
                    const est = calculateJewelleryPrice({
                      netWeightG: Number(ordForm.targetWeightG || 0) * Number(ordForm.quantity || 1),
                      ratePerGram: rate,
                      makingChargeType: "PER_GRAM",
                      makingChargeVal: 650,
                      gstPct: 3,
                    });
                    setOrdForm({ ...ordForm, purityLabel, estimatedPrice: est.totalAmount });
                  }}
                >
                  {["24K (999)", "22K (916)", "18K (750)", "14K (585)"].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                <Input
                  placeholder="Target Wt (g)"
                  type="number"
                  step="0.001"
                  value={ordForm.targetWeightG}
                  onChange={(e) => {
                    const targetWeightG = e.target.value;
                    const rate = ratesMap[ordForm.purityLabel] ?? 7200;
                    const est = calculateJewelleryPrice({
                      netWeightG: Number(targetWeightG || 0) * Number(ordForm.quantity || 1),
                      ratePerGram: rate,
                      makingChargeType: "PER_GRAM",
                      makingChargeVal: 650,
                      gstPct: 3,
                    });
                    setOrdForm({ ...ordForm, targetWeightG, estimatedPrice: est.totalAmount });
                  }}
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Est. Price (Live Auto)" type="number" value={ordForm.estimatedPrice} onChange={(e) => setOrdForm({ ...ordForm, estimatedPrice: e.target.value })} />
                <Input placeholder="Advance Paid" type="number" value={ordForm.advancePaid} onChange={(e) => setOrdForm({ ...ordForm, advancePaid: e.target.value })} />
              </div>
              <Input type="date" value={ordForm.dueDate} onChange={(e) => setOrdForm({ ...ordForm, dueDate: e.target.value })} />
              <Button className="w-full" onClick={() => post({ action: "CREATE_CUSTOMER_ORDER", ...ordForm, targetWeightG: Number(ordForm.targetWeightG), quantity: Number(ordForm.quantity), estimatedPrice: Number(ordForm.estimatedPrice), advancePaid: Number(ordForm.advancePaid) })}>
                Save Customer Order
              </Button>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Active Customer Orders</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.orders.map((o) => (
                <div key={o.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-mono font-semibold text-[#4F46E5]">{o.orderNo} — {o.title}</p>
                    <p className="text-slate-500">{o.customer.name} • {o.purityLabel} • {Number(o.targetWeightG).toFixed(2)}g • Due {o.dueDate.slice(0, 10)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{o.status}</Badge>
                    {o.status !== "DELIVERED" && (
                      <Button size="sm" variant="outline" onClick={() => post({ action: "UPDATE_ORDER_STATUS", orderId: o.id, status: o.status === "READY" ? "DELIVERED" : "READY" })}>
                        {o.status === "READY" ? "Mark Delivered" : "Mark Ready"}
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => post({ action: "DELETE_CUSTOMER_ORDER", orderId: o.id })} title="Delete Order">
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="repairs" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-1.5"><Wrench className="h-4 w-4 text-[#4F46E5]" /> New Repair Ticket</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={repForm.customerId} onChange={(e) => setRepForm({ ...repForm, customerId: e.target.value })}>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <Input placeholder="Item description" value={repForm.itemDescription} onChange={(e) => setRepForm({ ...repForm, itemDescription: e.target.value })} />
              <Input placeholder="Issue / alteration notes" value={repForm.issueNotes} onChange={(e) => setRepForm({ ...repForm, issueNotes: e.target.value })} />
              <div className="grid grid-cols-2 gap-2">
                <Input placeholder="Received Wt (g)" type="number" step="0.001" value={repForm.receivedWeightG} onChange={(e) => setRepForm({ ...repForm, receivedWeightG: e.target.value })} />
                <Input placeholder="Est. Charge (₹)" type="number" value={repForm.estimatedCharge} onChange={(e) => setRepForm({ ...repForm, estimatedCharge: e.target.value })} />
              </div>
              <Input type="date" value={repForm.dueDate} onChange={(e) => setRepForm({ ...repForm, dueDate: e.target.value })} />
              <Button className="w-full" onClick={() => post({ action: "CREATE_REPAIR", ...repForm, receivedWeightG: Number(repForm.receivedWeightG), estimatedCharge: Number(repForm.estimatedCharge) })}>
                Create Repair Ticket
              </Button>
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Repair Register</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.repairs.map((r) => (
                <div key={r.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-mono font-semibold text-[#4F46E5]">{r.repairNo} — {r.itemDescription}</p>
                    <p className="text-slate-500">{r.customer.name} • {r.issueNotes} • In Wt: {Number(r.receivedWeightG).toFixed(3)}g</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge>{r.status}</Badge>
                    {r.status !== "DELIVERED" && (
                      <Button size="sm" variant="outline" onClick={() => post({ action: "UPDATE_REPAIR_STATUS", repairId: r.id, status: r.status === "READY" ? "DELIVERED" : "READY" })}>
                        {r.status === "READY" ? "Deliver" : "Mark Ready"}
                      </Button>
                    )}
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => post({ action: "DELETE_REPAIR", repairId: r.id })} title="Delete Repair">
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="oldgold" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader><CardTitle>Record Old Gold Intake</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={ogForm.customerId} onChange={(e) => setOgForm({ ...ogForm, customerId: e.target.value })}>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              <Input placeholder="Item description" value={ogForm.itemDescription} onChange={(e) => setOgForm({ ...ogForm, itemDescription: e.target.value })} />
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Gross g" type="number" step="0.001" value={ogForm.grossWeightG} onChange={(e) => setOgForm({ ...ogForm, grossWeightG: e.target.value })} />
                <Input placeholder="Purity %" type="number" step="0.1" min="0.1" max="100" value={ogForm.meltedPurityPct} onChange={(e) => setOgForm({ ...ogForm, meltedPurityPct: e.target.value })} />
                <Input placeholder="Deduct %" type="number" step="0.1" min="0" max="20" value={ogForm.deductionPct} onChange={(e) => setOgForm({ ...ogForm, deductionPct: e.target.value })} />
              </div>
              <Input placeholder="24K Rate/g" type="number" value={ogForm.ratePerGram24k} onChange={(e) => setOgForm({ ...ogForm, ratePerGram24k: e.target.value })} />
              {(() => {
                const rawPurity = Number(ogForm.meltedPurityPct || 0);
                const invalidPurity = rawPurity <= 0 || rawPurity > 100;
                const effPct = invalidPurity ? 0 : Math.min(100, Math.max(0, rawPurity - Number(ogForm.deductionPct || 0)));
                const fine = toFineWeight(ogForm.grossWeightG, effPct);
                const credit = fine.mul(D(ogForm.ratePerGram24k || 0)).toDecimalPlaces(2);
                return (
                  <>
                    {invalidPurity ? (
                      <div className="rounded border border-rose-300 bg-rose-50 px-2.5 py-1.5 text-[11px] font-semibold text-rose-700">
                        Purity must be between 0.1% and 100%. Credit cannot exceed physical gold weight.
                      </div>
                    ) : (
                      <div className="rounded bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px] tabular-nums flex justify-between">
                        <span>Fine Gold: <b>{fine.toFixed(3)}g</b></span>
                        <span className="text-emerald-700 font-semibold">Credit: ₹{Number(credit.toFixed(2)).toLocaleString("en-IN")}</span>
                      </div>
                    )}
                    <Button className="w-full" disabled={invalidPurity} onClick={() => post({ action: "CREATE_OLD_GOLD", ...ogForm, grossWeightG: Number(ogForm.grossWeightG), meltedPurityPct: Number(ogForm.meltedPurityPct), deductionPct: Number(ogForm.deductionPct), ratePerGram24k: Number(ogForm.ratePerGram24k) })}>
                      Record Old Gold Exchange
                    </Button>
                  </>
                );
              })()}
            </CardContent>
          </Card>
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Old Gold Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.exchanges.map((ex) => (
                <div key={ex.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-mono font-semibold">{ex.exchangeNo} — {ex.itemDescription}</p>
                    <p className="text-slate-500">{ex.customer?.name ?? "Walk-in"} • Gross {Number(ex.grossWeightG).toFixed(3)}g → Fine {Number(ex.fineWeightG).toFixed(3)}g</p>
                  </div>
                  <span className="font-semibold text-emerald-700">₹{Number(ex.creditValue).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
