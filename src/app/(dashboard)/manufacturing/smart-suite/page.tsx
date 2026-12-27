"use client";

import { useEffect, useState } from "react";
import { Flame, ShieldCheck, GitBranch, CheckCircle2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function SmartWorkshopSuitePage() {
  // Melting Planner
  const [reqWt, setReqWt] = useState("50");
  const [targetPur, setTargetPur] = useState("91.6");
  const [meltSummary, setMeltSummary] = useState<{ totalAvailableFineG: string; totalRequiredFineG: string; shortageFineG: string } | null>(null);
  const [meltPlan, setMeltPlan] = useState<{ requiredFineG: string; allocatedFineG: string; shortageFineG: string; allocations: Array<{ code: string; name: string; purityPct: string; allocateGrossG: string; allocateFineG: string; remainingBatchG: string }> } | null>(null);

  // Customer Gold Protection
  const [packets, setPackets] = useState<Array<{ id: string; packetNo: string; customerName: string; itemDescription: string; grossWeightG: string; purityPct: string; fineWeightG: string; arrangement: string }>>([]);
  const [cgForm, setCgForm] = useState({ packetNo: "", customerName: "", itemDescription: "", grossWeightG: "", purityPct: "91.6", sealRef: "", arrangement: "SEPARATE_CUSTODY" });
  const [cgMsg, setCgMsg] = useState("");

  // Defect DNA
  const [defectJobNo, setDefectJobNo] = useState("");
  const [defectText, setDefectText] = useState("");
  const [defectResult, setDefectResult] = useState<{
    source: { jobCardNo: string; karigarName: string; category: string; purityLabel: string };
    relatedInManufacturing: Array<{ jobCardNo: string; orderTitle: string; stage: string; karigarName: string; reason: string; priority: string }>;
    relatedInStockProducts: Array<{ code: string; name: string; stockQty: number; locationTray: string }>;
    disclaimer: string;
  } | null>(null);

  async function loadAll() {
    const [mRes, cRes] = await Promise.all([
      fetch("/api/manufacturing/melting-planner"),
      fetch("/api/manufacturing/customer-gold"),
    ]);
    if (mRes.ok) setMeltSummary(await mRes.json());
    if (cRes.ok) {
      const d = await cRes.json();
      setPackets(d.packets || []);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function runMeltingPlan() {
    const r = await fetch("/api/manufacturing/melting-planner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ requiredFinishedWtG: Number(reqWt) || 50, targetPurityPct: Number(targetPur) || 91.6 }),
    });
    if (r.ok) setMeltPlan(await r.json());
  }

  async function saveCustomerGold(e: React.FormEvent) {
    e.preventDefault();
    setCgMsg("");
    const r = await fetch("/api/manufacturing/customer-gold", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...cgForm, grossWeightG: Number(cgForm.grossWeightG), purityPct: Number(cgForm.purityPct) }),
    });
    const d = await r.json().catch(() => ({}));
    if (r.ok) {
      setCgMsg(`Saved restricted packet ${d.packetNo} (Fine ${d.fineWeightG} g).`);
      setCgForm({ ...cgForm, packetNo: "", customerName: "", itemDescription: "", grossWeightG: "", sealRef: "" });
      await loadAll();
    }
  }

  async function runDefectTrace(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/manufacturing/defect-dna", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jobCardNo: defectJobNo, defectSummary: defectText }),
    });
    if (r.ok) setDefectResult(await r.json());
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D2AB62] to-[#B68938] text-white shadow-[0_4px_12px_rgba(200,159,83,0.3)]">
          <Flame className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
            Smart Workshop Suite
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Smart Melting Planner (Decimal.js), Customer-Owned Gold Protection &amp; Manufacturing Defect DNA tracing.
          </p>
        </div>
      </div>

      <Tabs defaultValue="melting" className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1 flex flex-wrap h-auto gap-1">
          <TabsTrigger value="melting"><Flame className="h-3.5 w-3.5" /> Smart Melting Planner</TabsTrigger>
          <TabsTrigger value="custgold"><ShieldCheck className="h-3.5 w-3.5" /> Customer Gold Protection</TabsTrigger>
          <TabsTrigger value="defect"><GitBranch className="h-3.5 w-3.5" /> Defect DNA Tracer</TabsTrigger>
        </TabsList>

        <TabsContent value="melting" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-t-[3px] border-t-emerald-500"><CardContent className="p-4"><p className="text-[11px] font-semibold uppercase text-slate-500">Available Fine Gold</p><p className="mt-1 text-2xl font-extrabold text-emerald-700 tabular-nums">{meltSummary?.totalAvailableFineG ?? "0.0000"} g</p></CardContent></Card>
            <Card className="border-t-[3px] border-t-[#4F46E5]"><CardContent className="p-4"><p className="text-[11px] font-semibold uppercase text-slate-500">Open Orders Fine Req</p><p className="mt-1 text-2xl font-extrabold text-slate-900 tabular-nums">{meltSummary?.totalRequiredFineG ?? "0.0000"} g</p></CardContent></Card>
            <Card className="border-t-[3px] border-t-red-500"><CardContent className="p-4"><p className="text-[11px] font-semibold uppercase text-slate-500">Fine Shortage</p><p className="mt-1 text-2xl font-extrabold text-red-600 tabular-nums">{meltSummary?.shortageFineG ?? "0.0000"} g</p></CardContent></Card>
          </div>
          <Card>
            <CardHeader><CardTitle className="text-sm">Generate Batch Allocation Plan</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap items-end gap-3 text-xs">
              <label className="space-y-1">Required Finished Wt (g)<Input type="number" value={reqWt} onChange={(e) => setReqWt(e.target.value)} className="w-40 tabular-nums" /></label>
              <label className="space-y-1">Target Purity (%)<Input type="number" step="0.1" value={targetPur} onChange={(e) => setTargetPur(e.target.value)} className="w-36 tabular-nums" /></label>
              <Button size="sm" onClick={() => void runMeltingPlan()}>Calculate Batch Plan</Button>
            </CardContent>
          </Card>
          {meltPlan && (
            <Card className="overflow-hidden border border-slate-200/80">
              <CardHeader className="pb-2 flex flex-row justify-between items-center"><CardTitle className="text-sm">Suggested Verified Batch Allocation</CardTitle><Badge variant={Number(meltPlan.shortageFineG) > 0 ? "destructive" : "success"}>Shortage: {meltPlan.shortageFineG} g</Badge></CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr><th className="text-left">Batch</th><th className="text-right">Purity %</th><th className="text-right">Allocate Gross</th><th className="text-right">Allocate Fine</th><th className="text-right">Remaining</th></tr></thead>
                  <tbody>
                    {meltPlan.allocations.map((a) => (
                      <tr key={a.code}><td className="font-semibold">{a.name} ({a.code})</td><td className="text-right tabular-nums">{a.purityPct}%</td><td className="text-right tabular-nums">{a.allocateGrossG} g</td><td className="text-right font-bold tabular-nums text-[#4338CA]">{a.allocateFineG} g</td><td className="text-right tabular-nums">{a.remainingBatchG} g</td></tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="custgold" className="space-y-4">
          {cgMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800 flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />{cgMsg}</div>}
          <Card className="border-t-[3px] border-t-[#C89F53]">
            <CardHeader><CardTitle className="text-sm">Log Customer-Owned Gold Packet (Restricted Custody)</CardTitle><CardDescription>Prevents accidental allocation to unrelated production orders.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={(e) => void saveCustomerGold(e)} className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                <Input required placeholder="Packet # (e.g. CG-001)" value={cgForm.packetNo} onChange={(e) => setCgForm({ ...cgForm, packetNo: e.target.value })} />
                <Input required placeholder="Customer Name" value={cgForm.customerName} onChange={(e) => setCgForm({ ...cgForm, customerName: e.target.value })} />
                <Input required placeholder="Item Description" value={cgForm.itemDescription} onChange={(e) => setCgForm({ ...cgForm, itemDescription: e.target.value })} />
                <Input required type="number" step="0.001" placeholder="Gross Weight (g)" value={cgForm.grossWeightG} onChange={(e) => setCgForm({ ...cgForm, grossWeightG: e.target.value })} />
                <Input required type="number" step="0.1" placeholder="Purity %" value={cgForm.purityPct} onChange={(e) => setCgForm({ ...cgForm, purityPct: e.target.value })} />
                <Input placeholder="Seal Reference" value={cgForm.sealRef} onChange={(e) => setCgForm({ ...cgForm, sealRef: e.target.value })} />
                <select className="h-9.5 rounded-xl border border-slate-200 bg-white px-3" value={cgForm.arrangement} onChange={(e) => setCgForm({ ...cgForm, arrangement: e.target.value })}>
                  <option value="SEPARATE_CUSTODY">Keep Separate</option>
                  <option value="EQUIVALENT_SETTLEMENT">Equivalent Metal</option>
                  <option value="CUSTOMER_EXCHANGE">Approved Exchange</option>
                  <option value="REPAIR_NO_REPLACE">Repair (No Replace)</option>
                  <option value="ADD_GOLD_APPROVED">Add Gold Approved</option>
                </select>
                <Button type="submit">Log Protected Packet</Button>
              </form>
            </CardContent>
          </Card>
          <Card className="overflow-hidden border border-slate-200/80">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr><th className="text-left">Packet</th><th className="text-left">Customer</th><th className="text-left">Item</th><th className="text-right">Gross Wt</th><th className="text-right">Fine Wt</th><th className="text-left">Status</th></tr></thead>
                <tbody>
                  {packets.map((p) => (
                    <tr key={p.id}><td className="font-mono font-bold text-[#4338CA]">{p.packetNo}</td><td>{p.customerName}</td><td>{p.itemDescription}</td><td className="text-right tabular-nums">{p.grossWeightG} g</td><td className="text-right font-bold tabular-nums">{p.fineWeightG} g</td><td><Badge variant="gold">RESTRICTED</Badge></td></tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="defect" className="space-y-4">
          <Card className="border-t-[3px] border-t-red-500">
            <CardHeader><CardTitle className="text-sm">Manufacturing Defect DNA Tracer</CardTitle><CardDescription>Find potentially related jobs &amp; stock items sharing karigar, purity, or production window.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={(e) => void runDefectTrace(e)} className="flex flex-wrap gap-2 text-xs">
                <Input required placeholder="Job Card # (e.g. JC-202612-0001)" value={defectJobNo} onChange={(e) => setDefectJobNo(e.target.value)} className="w-56 font-mono" />
                <Input required placeholder="Describe quality defect (e.g. porosity / clasp crack)" value={defectText} onChange={(e) => setDefectText(e.target.value)} className="flex-1 min-w-[220px]" />
                <Button type="submit">Trace Related Items</Button>
              </form>
            </CardContent>
          </Card>
          {defectResult && (
            <div className="space-y-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Related Jobs In Manufacturing ({defectResult.relatedInManufacturing.length})</CardTitle></CardHeader><CardContent className="space-y-2 text-xs">{defectResult.relatedInManufacturing.map((j) => <div key={j.jobCardNo} className="rounded-lg border border-slate-200 p-2.5 flex justify-between"><div><p className="font-mono font-bold text-[#4338CA]">{j.jobCardNo}</p><p className="text-slate-500">{j.reason}</p></div><Badge variant={j.priority === "HIGH" ? "destructive" : "warning"}>{j.priority}</Badge></div>)}</CardContent></Card>
                <Card><CardHeader className="pb-2"><CardTitle className="text-sm">Related Stock Items ({defectResult.relatedInStockProducts.length})</CardTitle></CardHeader><CardContent className="space-y-2 text-xs">{defectResult.relatedInStockProducts.map((p) => <div key={p.code} className="rounded-lg border border-slate-200 p-2.5 flex justify-between"><span><b>{p.name}</b> ({p.code})</span><Badge variant="secondary">{p.locationTray}</Badge></div>)}</CardContent></Card>
              </div>
              <p className="text-[11px] text-slate-500">{defectResult.disclaimer}</p>
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
