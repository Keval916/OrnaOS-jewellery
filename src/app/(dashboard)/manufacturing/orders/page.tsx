"use client";

import { useEffect, useState } from "react";
import { ClipboardList, Sparkles, Truck, Plus, Mic, Trash2, Pencil } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VoiceEntryModal } from "@/components/ai/VoiceEntryModal";

interface PlanPreview {
  plan: {
    totalPieceGoldG: string;
    processAllowanceG: string;
    grossWithAllowanceG: string;
    fineGoldRequiredG: string;
    availableFineGoldG: string;
    shortageFineGoldG: string;
    hasShortage: boolean;
    suggestedBatches: number;
    recommendedBatchSize: number;
    estimatedDays: number;
    estimatedDeliveryDate: string;
    rankedKarigars: Array<{
      id: string;
      name: string;
      specialty: string;
      activeJobs: number;
      freeCapacity: number;
      goldBalanceFineG: string;
    }>;
  };
  aiSummary: string;
}

export default function ProductionOrdersPage() {
  const [orders, setOrders] = useState<Array<{ id: string; orderNo: string; title: string; category: string; purityLabel: string; quantity: number; totalGoldReqG: string; status: string; priority?: string; dueDate: string; jobCards: Array<{ jobCardNo: string; currentStage: string }> }>>([]);
  const [editOrder, setEditOrder] = useState<{ id: string; orderNo: string; title: string; priority: string; status: string; dueDate: string } | null>(null);
  const [karigars, setKarigars] = useState<Array<{ id: string; name: string; specialty: string }>>([]);
  const [dispatches, setDispatches] = useState<Array<{ id: string; dispatchNo: string; recipientName: string; dispatchType: string; totalPieces: number; totalNetWeightG: string; dispatchedAt: string }>>([]);
  const [ratesMap, setRatesMap] = useState<Record<string, number>>({});
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [planPreview, setPlanPreview] = useState<PlanPreview | null>(null);
  const [planning, setPlanning] = useState(false);
  const [orderErr, setOrderErr] = useState("");

  const [form, setForm] = useState({
    title: "25x 22K Ladies Filigree Rings",
    orderSource: "STOCK" as "STOCK" | "CUSTOMER_ORDER" | "WHOLESALE",
    category: "Ring",
    purityLabel: "22K (916)",
    quantity: "25",
    targetPieceWtG: "2.400",
    dueDate: new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10),
    priority: "NORMAL" as "LOW" | "NORMAL" | "HIGH" | "URGENT",
    karigarId: "",
    issueGoldG: "61.800",
  });

  const [dspForm, setDspForm] = useState({
    recipientName: "Main Showroom Vault",
    dispatchType: "SHOWROOM_TRANSFER" as "SHOWROOM_TRANSFER" | "WHOLESALE_CLIENT" | "CUSTOMER_DELIVERY",
    referenceOrderNo: "",
    totalPieces: "10",
    totalNetWeightG: "24.000",
    courierOrHandover: "Internal Vault Handover",
  });

  async function load() {
    const [oRes, mRes, rRes] = await Promise.all([
      fetch("/api/manufacturing/orders"),
      fetch("/api/manufacturing/materials-designs"),
      fetch("/api/rates"),
    ]);
    if (rRes.ok) {
      const r = await rRes.json();
      const map: Record<string, number> = {};
      for (const x of r.latest || []) map[x.purityLabel] = Number(x.ratePerGram);
      setRatesMap(map);
    }
    if (oRes.ok) {
      const o = await oRes.json();
      setOrders(o.orders || []);
      setKarigars(o.karigars || []);
      if (o.karigars?.[0]?.id && !form.karigarId) {
        setForm((f) => ({ ...f, karigarId: o.karigars[0].id }));
      }
    }
    if (mRes.ok) {
      const m = await mRes.json();
      setDispatches(m.dispatches || []);
    }
  }

  useEffect(() => {
    void load();
    const onRates = (ev: Event) => {
      const detail = (ev as CustomEvent<{ latest?: Array<{ purityLabel: string; ratePerGram: string }> }>).detail;
      if (detail?.latest) {
        const map: Record<string, number> = {};
        for (const x of detail.latest) map[x.purityLabel] = Number(x.ratePerGram);
        setRatesMap(map);
      }
    };
    window.addEventListener("ornaos:rates-updated", onRates);
    return () => window.removeEventListener("ornaos:rates-updated", onRates);
  }, []);

  async function runSmartPlan() {
    setPlanning(true);
    try {
      const res = await fetch("/api/manufacturing/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "PLAN_PREVIEW",
          category: form.category,
          purityLabel: form.purityLabel,
          quantity: Number(form.quantity),
          targetPieceWtG: Number(form.targetPieceWtG),
        }),
      });
      if (res.ok) {
        const data: PlanPreview = await res.json();
        setPlanPreview(data);
        setForm((f) => ({
          ...f,
          issueGoldG: data.plan.grossWithAllowanceG,
          dueDate: data.plan.estimatedDeliveryDate.slice(0, 10),
          karigarId: data.plan.rankedKarigars[0]?.id || f.karigarId,
        }));
      } else {
        const err = await res.json().catch(() => ({}));
        alert(err.error || `Smart Plan failed (${res.status}). Check category, purity, quantity, and weight.`);
      }
    } finally {
      setPlanning(false);
    }
  }

  async function createOrder(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/manufacturing/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_ORDER",
        title: form.title,
        orderSource: form.orderSource,
        category: form.category,
        purityLabel: form.purityLabel,
        quantity: Number(form.quantity),
        targetPieceWtG: Number(form.targetPieceWtG),
        dueDate: form.dueDate,
        priority: form.priority,
        karigarId: form.karigarId || null,
        issueGoldG: Number(form.issueGoldG || 0),
      }),
    });
    if (res.ok) {
      setPlanPreview(null);
      await load();
    }
  }

  async function createDispatch(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/manufacturing/materials-designs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "CREATE_DISPATCH",
        ...dspForm,
        totalPieces: Number(dspForm.totalPieces),
        totalNetWeightG: Number(dspForm.totalNetWeightG),
      }),
    });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
          <ClipboardList className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
            Production Orders, Smart Planning &amp; Dispatch
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Deterministic material &amp; shortage calculation, karigar workload ranking, auto job cards &amp; dispatch tracking.
          </p>
        </div>
      </div>

      <Tabs defaultValue="orders" className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1">
          <TabsTrigger value="orders">Production Orders ({orders.length})</TabsTrigger>
          <TabsTrigger value="dispatch">Dispatch Records ({dispatches.length})</TabsTrigger>
        </TabsList>

        {orderErr && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-900">
            <strong>Cannot delete:</strong> {orderErr} Return/close the issued gold on its job card(s) first so your fine-metal ledger stays accurate.
          </div>
        )}

        <TabsContent value="orders" className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <Card className="lg:col-span-5 overflow-hidden border-t-[3px] border-t-[#4F46E5]">
            <CardHeader className="flex flex-row items-start justify-between gap-2">
              <div>
                <CardTitle>Create Production Order + Job Card</CardTitle>
                <CardDescription>Click &quot;Smart Plan&quot; to compute BOM &amp; live gold cost</CardDescription>
              </div>
              <Button type="button" size="sm" variant="outline" onClick={() => setVoiceOpen(true)}>
                <Mic className="h-3.5 w-3.5 text-[#4F46E5]" /> Voice Fill
              </Button>
            </CardHeader>
            <CardContent>
              <form onSubmit={createOrder} className="space-y-3 text-xs">
                <Input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Order Title *" required />
                <div className="grid grid-cols-3 gap-2.5">
                  <select className="h-9.5 rounded-xl border border-slate-200/90 bg-white px-2.5" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    {["Ring", "Necklace", "Bangle", "Earring", "Chain"].map((c) => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select className="h-9.5 rounded-xl border border-slate-200/90 bg-white px-2.5" value={form.purityLabel} onChange={(e) => setForm({ ...form, purityLabel: e.target.value })}>
                    {["22K (916)", "24K (999)", "18K (750)", "14K (585)"].map((p) => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <select className="h-9.5 rounded-xl border border-slate-200/90 bg-white px-2.5" value={form.orderSource} onChange={(e) => setForm({ ...form, orderSource: e.target.value as "STOCK" | "CUSTOMER_ORDER" | "WHOLESALE" })}>
                    <option value="STOCK">Stock</option>
                    <option value="CUSTOMER_ORDER">Customer</option>
                    <option value="WHOLESALE">Wholesale</option>
                  </select>
                </div>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Qty</label>
                    <Input type="number" className="tabular-nums" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Piece Wt (g)</label>
                    <Input type="number" step="0.001" className="tabular-nums" value={form.targetPieceWtG} onChange={(e) => setForm({ ...form, targetPieceWtG: e.target.value })} required />
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Issue Gold (g)</label>
                    <Input type="number" step="0.001" className="tabular-nums" value={form.issueGoldG} onChange={(e) => setForm({ ...form, issueGoldG: e.target.value })} />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Assign Karigar</label>
                    <select className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-white px-2.5" value={form.karigarId} onChange={(e) => setForm({ ...form, karigarId: e.target.value })}>
                      <option value="">Unassigned</option>
                      {karigars.map((k) => <option key={k.id} value={k.id}>{k.name} ({k.specialty})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-600 mb-1">Due Date</label>
                    <Input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} required />
                  </div>
                </div>

                <div className="rounded-xl bg-gradient-to-r from-[#FBF6EB] via-white to-[#FBF6EB] border border-[#C89F53]/35 px-3.5 py-2.5 flex justify-between items-center tabular-nums">
                  <span className="font-medium text-slate-700">Live Metal Value ({form.purityLabel} @ ₹{ratesMap[form.purityLabel] ?? 7200}/g):</span>
                  <span className="font-extrabold text-[#8E6822] text-sm">
                    ₹{Math.round(Number(form.issueGoldG || 0) * (ratesMap[form.purityLabel] ?? 7200)).toLocaleString("en-IN")}
                  </span>
                </div>

                <div className="flex gap-2 pt-1">
                  <Button type="button" variant="outline" className="flex-1" onClick={runSmartPlan} disabled={planning}>
                    <Sparkles className="h-3.5 w-3.5 text-[#C9A35C]" /> {planning ? "Calculating..." : "Smart Plan"}
                  </Button>
                  <Button type="submit" className="flex-1">
                    <Plus className="h-3.5 w-3.5" /> Create Order &amp; Job Card
                  </Button>
                </div>
              </form>

              {planPreview && (
                <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-semibold text-slate-900">
                    <span>Smart Production Plan</span>
                    <Badge variant={planPreview.plan.hasShortage ? "destructive" : "success"}>
                      {planPreview.plan.hasShortage ? `Shortage ${planPreview.plan.shortageFineGoldG}g` : "Stock Sufficient"}
                    </Badge>
                  </div>
                  <p className="text-slate-700">{planPreview.aiSummary}</p>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] bg-white p-2 rounded-lg border border-slate-200">
                    <span>Required Fine Gold: <b>{planPreview.plan.fineGoldRequiredG}g</b></span>
                    <span>Available Fine Stock: <b>{planPreview.plan.availableFineGoldG}g</b></span>
                    <span>Suggested Batches: <b>{planPreview.plan.suggestedBatches}</b></span>
                    <span>Est. Lead Time: <b>{planPreview.plan.estimatedDays} days</b></span>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          <Card className="lg:col-span-7 overflow-hidden border-t-[3px] border-t-[#C89F53]">
            <CardHeader><CardTitle>Production Orders ({orders.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              {orders.map((o) => {
                const liveRate = ratesMap[o.purityLabel] ?? 7200;
                const liveVal = Math.round(Number(o.totalGoldReqG) * liveRate);
                return (
                  <div key={o.id} className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2 hover:border-indigo-200 hover:shadow-[0_2px_10px_rgba(15,23,42,0.04)] transition-all">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#4F46E5]">{o.orderNo} — {o.title}</span>
                      <div className="flex items-center gap-1.5">
                        <Badge>{o.status}</Badge>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          title="Edit Order"
                          onClick={() =>
                            setEditOrder({
                              id: o.id,
                              orderNo: o.orderNo,
                              title: o.title,
                              priority: o.priority || "NORMAL",
                              status: o.status,
                              dueDate: o.dueDate.slice(0, 10),
                            })
                          }
                        >
                          <Pencil className="h-3.5 w-3.5 text-[#4F46E5]" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-6 w-6"
                          title="Delete Order"
                          onClick={async () => {
                            setOrderErr("");
                            const r = await fetch("/api/manufacturing/orders", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "DELETE_ORDER", orderId: o.id }),
                            });
                            if (r.ok) {
                              await load();
                            } else {
                              const d = await r.json().catch(() => ({}));
                              setOrderErr(d.error || "Could not delete this production order.");
                            }
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-red-500" />
                        </Button>
                      </div>
                    </div>
                    <p className="text-slate-500">
                      {o.category} • {o.purityLabel} • Qty {o.quantity} • Total {Number(o.totalGoldReqG).toFixed(2)}g (≈ ₹
                      {liveVal.toLocaleString("en-IN")}) • Due {o.dueDate.slice(0, 10)}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {o.jobCards.map((jc) => (
                        <Badge key={jc.jobCardNo} variant="gold">{jc.jobCardNo} ({jc.currentStage})</Badge>
                      ))}
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="dispatch" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-1.5"><Truck className="h-4 w-4 text-[#4F46E5]" /> Record Dispatch</CardTitle></CardHeader>
            <CardContent>
              <form onSubmit={createDispatch} className="space-y-2 text-xs">
                <Input placeholder="Recipient / Showroom *" value={dspForm.recipientName} onChange={(e) => setDspForm({ ...dspForm, recipientName: e.target.value })} required />
                <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={dspForm.dispatchType} onChange={(e) => setDspForm({ ...dspForm, dispatchType: e.target.value as "SHOWROOM_TRANSFER" | "WHOLESALE_CLIENT" | "CUSTOMER_DELIVERY" })}>
                  <option value="SHOWROOM_TRANSFER">Showroom Transfer</option>
                  <option value="WHOLESALE_CLIENT">Wholesale Client</option>
                  <option value="CUSTOMER_DELIVERY">Customer Delivery</option>
                </select>
                <div className="grid grid-cols-2 gap-2">
                  <Input placeholder="Pieces" type="number" value={dspForm.totalPieces} onChange={(e) => setDspForm({ ...dspForm, totalPieces: e.target.value })} required />
                  <Input placeholder="Net Wt (g)" type="number" step="0.001" value={dspForm.totalNetWeightG} onChange={(e) => setDspForm({ ...dspForm, totalNetWeightG: e.target.value })} required />
                </div>
                <Input placeholder="Courier / Handover Person" value={dspForm.courierOrHandover} onChange={(e) => setDspForm({ ...dspForm, courierOrHandover: e.target.value })} required />
                <Button type="submit" className="w-full">Create Dispatch Record</Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Dispatch Register</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {dispatches.map((d) => (
                <div key={d.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-mono font-semibold">{d.dispatchNo} — {d.recipientName}</p>
                    <p className="text-slate-500">{d.dispatchType} • {d.totalPieces} pcs • {Number(d.totalNetWeightG).toFixed(3)}g</p>
                  </div>
                  <Badge variant="success">DISPATCHED</Badge>
                </div>
              ))}
              {dispatches.length === 0 && <p className="text-slate-400">No dispatches recorded yet.</p>}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
      <Dialog open={Boolean(editOrder)} onOpenChange={() => setEditOrder(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Production Order {editOrder?.orderNo}</DialogTitle>
            <DialogDescription>Update title, priority, status or due date.</DialogDescription>
          </DialogHeader>
          {editOrder && (
            <form
              className="space-y-3 text-xs"
              onSubmit={async (e) => {
                e.preventDefault();
                const r = await fetch("/api/manufacturing/orders", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({
                    action: "UPDATE_ORDER",
                    orderId: editOrder.id,
                    title: editOrder.title,
                    priority: editOrder.priority,
                    status: editOrder.status,
                    dueDate: editOrder.dueDate,
                  }),
                });
                if (r.ok) {
                  setEditOrder(null);
                  await load();
                }
              }}
            >
              <div>
                <label className="text-slate-600">Title</label>
                <Input value={editOrder.title} onChange={(e) => setEditOrder({ ...editOrder, title: e.target.value })} required />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-slate-600">Priority</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={editOrder.priority} onChange={(e) => setEditOrder({ ...editOrder, priority: e.target.value })}>
                    <option value="LOW">LOW</option>
                    <option value="NORMAL">NORMAL</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600">Status</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={editOrder.status} onChange={(e) => setEditOrder({ ...editOrder, status: e.target.value })}>
                    <option value="PLANNED">PLANNED</option>
                    <option value="IN_PROGRESS">IN_PROGRESS</option>
                    <option value="COMPLETED">COMPLETED</option>
                    <option value="DISPATCHED">DISPATCHED</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="text-slate-600">Due Date</label>
                <Input type="date" value={editOrder.dueDate} onChange={(e) => setEditOrder({ ...editOrder, dueDate: e.target.value })} required />
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setEditOrder(null)}>Cancel</Button>
                <Button type="submit">Save Order</Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <VoiceEntryModal
        open={voiceOpen}
        onOpenChange={setVoiceOpen}
        title="Voice Fill Production Order"
        onApplyToForm={(p) => {
          const qty = p.quantity ?? Number(form.quantity || 1);
          const wt = p.weightGrams ?? Number(form.issueGoldG || 10);
          const matchedKar = karigars.find(
            (k) => p.karigarName && k.name.toLowerCase().includes(p.karigarName.toLowerCase().slice(0, 4))
          );
          setForm((f) => ({
            ...f,
            title: `${qty}x ${p.purityLabel || f.purityLabel} ${p.productName || p.productCategory || f.category}`,
            category: p.productCategory || f.category,
            purityLabel: p.purityLabel || f.purityLabel,
            quantity: String(qty),
            targetPieceWtG: (wt / Math.max(1, qty)).toFixed(3),
            issueGoldG: wt.toFixed(3),
            ...(matchedKar ? { karigarId: matchedKar.id } : {}),
          }));
        }}
      />
    </div>
  );
}
