"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Fingerprint, LayoutGrid, Shield, Network, CheckCircle2, ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function SmartOpsPage() {
  // Jewellery DNA
  const [dnaWt, setDnaWt] = useState("");
  const [dnaCat, setDnaCat] = useState("");
  const [dnaResults, setDnaResults] = useState<{ candidates: Array<{ id: string; code: string; name: string; grossWeightG: string; weightDiffG: number; matchScore: number; locationTray: string; matchingAttrs: string[] }>; disclaimer: string } | null>(null);

  // Display Planner
  const [displayData, setDisplayData] = useState<{ totalTrays: number; trays: Array<{ tray: string; items: number; units: number; ageingCount: number; salesHits: number }>; recommendations: Array<{ tray: string; issue: string; suggestion: string }> } | null>(null);

  // Business Continuity
  const [continuity, setContinuity] = useState<{ returnBriefing: { salesTodayINR: number; invoicesToday: number; pendingApprovals: number; openDiscrepancies: number; overdueOrders: number }; delegationHistory: Array<{ id: string; summary: string; createdAt: string }> } | null>(null);
  const [awayForm, setAwayForm] = useState({ managerName: "", startDate: new Date().toISOString().slice(0, 10), endDate: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), maxDiscountApprovalPct: 3, maxTransactionLimitINR: 100000 });
  const [awayMsg, setAwayMsg] = useState("");

  useEffect(() => {
    fetch("/api/showroom/display-planner").then((r) => (r.ok ? r.json() : null)).then((d) => d && setDisplayData(d));
    fetch("/api/owner/continuity").then((r) => (r.ok ? r.json() : null)).then((d) => d && setContinuity(d));
  }, []);

  async function runDnaMatch(e: React.FormEvent) {
    e.preventDefault();
    const r = await fetch("/api/showroom/jewellery-dna", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grossWeightG: Number(dnaWt), category: dnaCat || undefined }),
    });
    if (r.ok) setDnaResults(await r.json());
  }

  async function saveAway(e: React.FormEvent) {
    e.preventDefault();
    setAwayMsg("");
    const r = await fetch("/api/owner/continuity", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(awayForm),
    });
    if (r.ok) {
      setAwayMsg("Owner Away temporary delegation activated & logged in Audit Log.");
      const c = await fetch("/api/owner/continuity").then((x) => (x.ok ? x.json() : null));
      if (c) setContinuity(c);
    }
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
          <Fingerprint className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
            Smart Showroom Operations
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Jewellery DNA (Lost Tag Recovery), Smart Display Planner, Business Continuity (Owner Away Mode) &amp; optional B2B Network info.
          </p>
        </div>
      </div>

      <Tabs defaultValue="dna" className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1 flex flex-wrap h-auto gap-1">
          <TabsTrigger value="dna"><Fingerprint className="h-3.5 w-3.5" /> Jewellery DNA (Lost Tag)</TabsTrigger>
          <TabsTrigger value="display"><LayoutGrid className="h-3.5 w-3.5" /> Display Planner</TabsTrigger>
          <TabsTrigger value="continuity"><Shield className="h-3.5 w-3.5" /> Business Continuity</TabsTrigger>
          <TabsTrigger value="more"><Network className="h-3.5 w-3.5" /> Training, Recreation &amp; Network</TabsTrigger>
        </TabsList>

        <TabsContent value="dna" className="space-y-4">
          <Card className="border-t-[3px] border-t-[#4F46E5]">
            <CardHeader><CardTitle className="text-sm">Lost Tag Recovery Matcher</CardTitle><CardDescription>Enter the measured gross weight &amp; optional category to find matching SKU candidates.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={(e) => void runDnaMatch(e)} className="flex flex-wrap gap-2 text-xs">
                <Input required type="number" step="0.001" placeholder="Measured Gross Wt (g)" value={dnaWt} onChange={(e) => setDnaWt(e.target.value)} className="w-48 tabular-nums" />
                <Input placeholder="Optional Category (Ring, Bangle...)" value={dnaCat} onChange={(e) => setDnaCat(e.target.value)} className="w-56" />
                <Button type="submit">Find Matching Products</Button>
              </form>
            </CardContent>
          </Card>
          {dnaResults && (
            <Card className="overflow-hidden border border-slate-200/80">
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead><tr><th className="text-left">SKU / Product</th><th className="text-right">Recorded Wt</th><th className="text-right">Diff</th><th className="text-left">Match Score</th><th className="text-left">Tray</th></tr></thead>
                  <tbody>
                    {dnaResults.candidates.map((c) => (
                      <tr key={c.id}>
                        <td><b>{c.name}</b> <span className="font-mono text-slate-400">({c.code})</span></td>
                        <td className="text-right tabular-nums">{c.grossWeightG} g</td>
                        <td className="text-right tabular-nums">±{c.weightDiffG} g</td>
                        <td><Badge variant={c.matchScore >= 70 ? "success" : "warning"}>{c.matchScore}%</Badge></td>
                        <td>{c.locationTray}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="display" className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {(displayData?.recommendations || []).map((rec, i) => (
              <Card key={i} className="border-t-[3px] border-t-[#C89F53]">
                <CardContent className="p-4 text-xs space-y-1">
                  <p className="font-bold text-slate-900">{rec.tray}</p>
                  <p className="text-amber-700 font-medium">{rec.issue}</p>
                  <p className="text-slate-600">{rec.suggestion}</p>
                </CardContent>
              </Card>
            ))}
          </div>
          <Card className="overflow-hidden border border-slate-200/80">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr><th className="text-left">Display Tray / Counter</th><th className="text-right">SKUs</th><th className="text-right">Total Pieces</th><th className="text-right">90+ Day Ageing</th><th className="text-right">Sales Hits</th></tr></thead>
                <tbody>
                  {(displayData?.trays || []).map((t) => (
                    <tr key={t.tray}><td className="font-semibold">{t.tray}</td><td className="text-right tabular-nums">{t.items}</td><td className="text-right tabular-nums">{t.units}</td><td className="text-right tabular-nums">{t.ageingCount}</td><td className="text-right font-bold tabular-nums text-[#4338CA]">{t.salesHits}</td></tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="continuity" className="space-y-4">
          {awayMsg && <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs text-emerald-800 flex items-center gap-2"><CheckCircle2 className="h-4 w-4" />{awayMsg}</div>}
          {continuity && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Sales Today</p><p className="text-xl font-extrabold tabular-nums">₹{continuity.returnBriefing.salesTodayINR.toLocaleString("en-IN")}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Pending Approvals</p><p className="text-xl font-extrabold text-amber-700 tabular-nums">{continuity.returnBriefing.pendingApprovals}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Open Alerts</p><p className="text-xl font-extrabold text-red-600 tabular-nums">{continuity.returnBriefing.openDiscrepancies}</p></CardContent></Card>
              <Card><CardContent className="p-4"><p className="text-[11px] text-slate-500">Overdue Orders</p><p className="text-xl font-extrabold tabular-nums">{continuity.returnBriefing.overdueOrders}</p></CardContent></Card>
            </div>
          )}
          <Card className="border-t-[3px] border-t-[#4F46E5]">
            <CardHeader><CardTitle className="text-sm">Activate Owner Away Mode</CardTitle><CardDescription>Explicitly delegates time-bound limits — never bypasses high-risk owner approvals.</CardDescription></CardHeader>
            <CardContent>
              <form onSubmit={(e) => void saveAway(e)} className="grid grid-cols-1 md:grid-cols-5 gap-3 text-xs items-end">
                <label className="space-y-1">Manager Name<Input required value={awayForm.managerName} onChange={(e) => setAwayForm({ ...awayForm, managerName: e.target.value })} /></label>
                <label className="space-y-1">Start Date<Input type="date" value={awayForm.startDate} onChange={(e) => setAwayForm({ ...awayForm, startDate: e.target.value })} /></label>
                <label className="space-y-1">End Date<Input type="date" value={awayForm.endDate} onChange={(e) => setAwayForm({ ...awayForm, endDate: e.target.value })} /></label>
                <label className="space-y-1">Max Discount %<Input type="number" value={awayForm.maxDiscountApprovalPct} onChange={(e) => setAwayForm({ ...awayForm, maxDiscountApprovalPct: Number(e.target.value) })} /></label>
                <Button type="submit">Activate Delegation</Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="more" className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="border-t-[3px] border-t-[#4F46E5]">
            <CardHeader><CardTitle className="text-sm">Employee Training Mode</CardTitle><CardDescription>EN / ગુજ / हिं interactive 38-menu user guide &amp; live calculators.</CardDescription></CardHeader>
            <CardContent><Button asChild size="sm" variant="outline"><Link href="/guide">Open User Guide <ArrowRight className="h-3.5 w-3.5" /></Link></Button></CardContent>
          </Card>
          <Card className="border-t-[3px] border-t-[#C89F53]">
            <CardHeader><CardTitle className="text-sm">Missing Jewellery Recreation</CardTitle><CardDescription>Capture photo/dimensions &amp; build matching replacement in 3D CAD Studio.</CardDescription></CardHeader>
            <CardContent><Button asChild size="sm" variant="outline"><Link href="/manufacturing/designs">Open 3D CAD Studio <ArrowRight className="h-3.5 w-3.5" /></Link></Button></CardContent>
          </Card>
          <Card className="border-t-[3px] border-t-emerald-500">
            <CardHeader><CardTitle className="text-sm">B2B Jewellery Business Network</CardTitle><CardDescription>Offline-safe optional network service (separate DB/API — private ERP data never uploaded automatically).</CardDescription></CardHeader>
            <CardContent><Badge variant="secondary">Optional External Service</Badge></CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
