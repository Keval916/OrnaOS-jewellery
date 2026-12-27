"use client";

import { useEffect, useState } from "react";
import { BarChart3, Clock, FileCheck2, Sliders, RefreshCw, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const fmtINR = (v: string | number) =>
  `₹${Math.round(Number(v)).toLocaleString("en-IN")}`;

export default function BiIntelligenceSuitePage() {
  // Dead Stock
  const [deadStock, setDeadStock] = useState<{
    deadStockCount: number;
    tiedUpCapitalINR: string;
    tiedUpWeightG: string;
    buckets: Array<{ range: string; count: number; weightG: string; valueINR: string }>;
    items: Array<{ id: string; code: string; name: string; category: string; ageDays: number; netWeightG: string; estimatedValueINR: string; recommendation: string }>;
  } | null>(null);
  const [loadingDead, setLoadingDead] = useState(false);

  // Settlement Scanner
  const [partyType, setPartyType] = useState<"SUPPLIER" | "KARIGAR">("KARIGAR");
  const [csvText, setCsvText] = useState("2026-12-20,JC-001,Issued gold,25.000,0,OUT\n2026-12-22,INV-101,Gold bar,10.000,72000,IN");
  const [scanResult, setScanResult] = useState<{
    matchedCount: number;
    toleranceDiffCount: number;
    missingInOrnaosCount: number;
    missingInStatementCount: number;
    matches: Array<{
      externalRow: { date: string; reference: string; fineWeightG: number; amountINR: number };
      internalMatch: { reference: string; fineWeightG: number; amountINR: number } | null;
      status: string;
      weightDiffG: string;
      amountDiffINR: string;
      reason: string;
    }>;
  } | null>(null);

  // Business Simulator
  const [sim, setSim] = useState({
    goldRateChangePct: 5,
    makingChargeChangePct: 0,
    discountChangePct: 0,
    wastageReductionPct: 0.5,
    deadStockRecoveryPct: 20,
    extraMonthlyExpenseINR: 0,
  });
  const [simResult, setSimResult] = useState<{
    baseline: { invoicesAnalysed: number; baseRevenueINR: string; deadStockGrams: string };
    scenarios: Record<"base" | "conservative" | "expected" | "optimistic", {
      projectedRevenueINR: string;
      estimatedProfitINR: string;
      marginPct: string;
      deadStockCashUnlockedINR: string;
    }>;
    disclaimer: string;
  } | null>(null);

  async function loadDeadStock() {
    setLoadingDead(true);
    try {
      const r = await fetch("/api/bi/dead-stock");
      if (r.ok) setDeadStock(await r.json());
    } finally {
      setLoadingDead(false);
    }
  }

  async function runSettlementScan() {
    const rows = csvText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line) => {
        const [date = "", reference = "", description = "", wt = "0", amt = "0", dir = "IN"] = line.split(",").map((s) => s.trim());
        return {
          date: date || new Date().toISOString().slice(0, 10),
          reference,
          description,
          fineWeightG: Number(wt) || 0,
          amountINR: Number(amt) || 0,
          direction: dir.toUpperCase() === "OUT" ? "OUT" : "IN",
        };
      });
    const r = await fetch("/api/bi/settlement-scanner", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ partyType, rows }),
    });
    if (r.ok) setScanResult(await r.json());
  }

  async function runSimulator() {
    const r = await fetch("/api/bi/business-simulator", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sim),
    });
    if (r.ok) setSimResult(await r.json());
  }

  useEffect(() => {
    void loadDeadStock();
    void runSimulator();
  }, []);

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
          <BarChart3 className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
            Business Intelligence Suite
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Dead Stock Intelligence, Gold Settlement Statement Scanner &amp; 4-Scenario Business Simulator — all deterministic Decimal.js on real records.
          </p>
        </div>
      </div>

      <Tabs defaultValue="deadstock" className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1 flex flex-wrap h-auto gap-1">
          <TabsTrigger value="deadstock"><Clock className="h-3.5 w-3.5" /> Dead Stock Intelligence</TabsTrigger>
          <TabsTrigger value="settlement"><FileCheck2 className="h-3.5 w-3.5" /> Gold Settlement Scanner</TabsTrigger>
          <TabsTrigger value="simulator"><Sliders className="h-3.5 w-3.5" /> Business Simulator</TabsTrigger>
        </TabsList>

        <TabsContent value="deadstock" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card className="border-t-[3px] border-t-amber-500">
              <CardContent className="p-5">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Ageing Items (90+ Days)</p>
                <p className="mt-2 text-2xl font-extrabold text-amber-700 tabular-nums">{deadStock?.deadStockCount ?? 0}</p>
              </CardContent>
            </Card>
            <Card className="border-t-[3px] border-t-[#C89F53]">
              <CardContent className="p-5">
                <p className="text-[11px] font-semibold uppercase text-slate-500">Weight Tied Up</p>
                <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums">{deadStock?.tiedUpWeightG ?? "0.000"} g</p>
              </CardContent>
            </Card>
            <Card className="border-t-[3px] border-t-[#4F46E5]">
              <CardContent className="p-5 flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase text-slate-500">Capital Tied Up</p>
                  <p className="mt-2 text-2xl font-extrabold text-[#4338CA] tabular-nums">{deadStock ? fmtINR(deadStock.tiedUpCapitalINR) : "₹0"}</p>
                </div>
                <Button size="sm" variant="outline" onClick={() => void loadDeadStock()} disabled={loadingDead}>
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingDead ? "animate-spin" : ""}`} />
                </Button>
              </CardContent>
            </Card>
          </div>

          {deadStock && (
            <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
              {deadStock.buckets.map((b) => (
                <Card key={b.range}>
                  <CardContent className="p-3.5 text-center text-xs">
                    <Badge variant={b.range.includes("181") || b.range.includes("365") ? "destructive" : "secondary"}>{b.range} days</Badge>
                    <p className="mt-2 text-lg font-extrabold text-slate-900 tabular-nums">{b.count}</p>
                    <p className="text-[10.5px] text-slate-500 tabular-nums">{b.weightG} g</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          <Card className="overflow-hidden border border-slate-200/80">
            <CardHeader className="pb-2"><CardTitle className="text-sm">Ageing Inventory &amp; Recovery Recommendations</CardTitle></CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr>
                    <th className="text-left">Item</th>
                    <th className="text-right">Age (Days)</th>
                    <th className="text-right">Net Wt</th>
                    <th className="text-right">Est. Value</th>
                    <th className="text-left">Recommended Action</th>
                  </tr>
                </thead>
                <tbody>
                  {(deadStock?.items || []).slice(0, 25).map((item) => (
                    <tr key={item.id}>
                      <td><p className="font-semibold text-slate-900">{item.name}</p><p className="text-[10.5px] font-mono text-slate-400">{item.code} • {item.category}</p></td>
                      <td className="text-right tabular-nums"><Badge variant={item.ageDays > 90 ? "warning" : "secondary"}>{item.ageDays}d</Badge></td>
                      <td className="text-right tabular-nums">{item.netWeightG} g</td>
                      <td className="text-right font-bold tabular-nums">{fmtINR(item.estimatedValueINR)}</td>
                      <td className="text-slate-600">{item.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="settlement" className="space-y-4">
          <Card className="border-t-[3px] border-t-[#4F46E5]">
            <CardHeader>
              <CardTitle>Gold Settlement Statement Scanner</CardTitle>
              <CardDescription>Paste CSV statement lines (`date,reference,description,fineWeightG,amountINR,IN/OUT`) to reconcile side-by-side against OrnaOS without mutating ledgers.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select className="h-9 rounded-xl border border-slate-200 bg-white px-3 text-xs" value={partyType} onChange={(e) => setPartyType(e.target.value as "SUPPLIER" | "KARIGAR")}>
                  <option value="KARIGAR">Karigar Metal Ledger</option>
                  <option value="SUPPLIER">Supplier Purchase Ledger</option>
                </select>
                <Button size="sm" onClick={() => void runSettlementScan()}>Compare Against OrnaOS Ledger</Button>
              </div>
              <Textarea rows={4} className="font-mono text-xs" value={csvText} onChange={(e) => setCsvText(e.target.value)} />
            </CardContent>
          </Card>

          {scanResult && (
            <Card className="overflow-hidden border border-slate-200/80">
              <CardHeader className="pb-2 flex flex-row flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm">Reconciliation Results</CardTitle>
                <div className="flex gap-1.5">
                  <Badge variant="success">Matched: {scanResult.matchedCount}</Badge>
                  <Badge variant="warning">Diff: {scanResult.toleranceDiffCount}</Badge>
                  <Badge variant="destructive">Missing in OrnaOS: {scanResult.missingInOrnaosCount}</Badge>
                </div>
              </CardHeader>
              <CardContent className="p-0 overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr>
                      <th className="text-left">Statement Ref</th>
                      <th className="text-right">Ext Wt / Amt</th>
                      <th className="text-left">OrnaOS Match</th>
                      <th className="text-left">Status</th>
                      <th className="text-left">Explanation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {scanResult.matches.map((m, i) => (
                      <tr key={i}>
                        <td className="font-mono font-semibold">{m.externalRow.reference || "—"}</td>
                        <td className="text-right tabular-nums">{m.externalRow.fineWeightG}g / {fmtINR(m.externalRow.amountINR)}</td>
                        <td className="font-mono">{m.internalMatch?.reference || "Not Found"}</td>
                        <td><Badge variant={m.status === "MATCHED" ? "success" : m.status === "TOLERANCE_DIFF" ? "warning" : "destructive"}>{m.status}</Badge></td>
                        <td className="text-slate-600">{m.reason}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="simulator" className="space-y-4">
          <Card className="border-t-[3px] border-t-[#C89F53]">
            <CardHeader>
              <CardTitle>4-Scenario Business Simulator</CardTitle>
              <CardDescription>Deterministic estimates using your real historical invoices — never modifies live data.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="grid grid-cols-2 md:grid-cols-6 gap-3">
                <label className="space-y-1">Gold Rate ±%<Input type="number" value={sim.goldRateChangePct} onChange={(e) => setSim({ ...sim, goldRateChangePct: Number(e.target.value) })} /></label>
                <label className="space-y-1">Making ±%<Input type="number" value={sim.makingChargeChangePct} onChange={(e) => setSim({ ...sim, makingChargeChangePct: Number(e.target.value) })} /></label>
                <label className="space-y-1">Discount ±%<Input type="number" value={sim.discountChangePct} onChange={(e) => setSim({ ...sim, discountChangePct: Number(e.target.value) })} /></label>
                <label className="space-y-1">Wastage Cut %<Input type="number" step="0.1" value={sim.wastageReductionPct} onChange={(e) => setSim({ ...sim, wastageReductionPct: Number(e.target.value) })} /></label>
                <label className="space-y-1">Dead Stock %<Input type="number" value={sim.deadStockRecoveryPct} onChange={(e) => setSim({ ...sim, deadStockRecoveryPct: Number(e.target.value) })} /></label>
                <label className="space-y-1">Extra Expense ₹<Input type="number" value={sim.extraMonthlyExpenseINR} onChange={(e) => setSim({ ...sim, extraMonthlyExpenseINR: Number(e.target.value) })} /></label>
              </div>
              <Button size="sm" onClick={() => void runSimulator()}>Run 4-Scenario Simulation</Button>
            </CardContent>
          </Card>

          {simResult && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {(["base", "conservative", "expected", "optimistic"] as const).map((key) => {
                  const sc = simResult.scenarios[key];
                  return (
                    <Card key={key} className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
                      <CardContent className="p-4 space-y-2 text-xs">
                        <Badge variant={key === "optimistic" ? "success" : key === "base" ? "secondary" : "gold"}>{key.toUpperCase()}</Badge>
                        <div className="space-y-1 tabular-nums">
                          <div className="flex justify-between"><span className="text-slate-500">Revenue</span><b>{fmtINR(sc.projectedRevenueINR)}</b></div>
                          <div className="flex justify-between"><span className="text-slate-500">Est. Profit</span><b className="text-emerald-700">{fmtINR(sc.estimatedProfitINR)}</b></div>
                          <div className="flex justify-between"><span className="text-slate-500">Margin</span><b>{sc.marginPct}%</b></div>
                          <div className="flex justify-between"><span className="text-slate-500">Dead Stock Cash</span><b className="text-[#4338CA]">{fmtINR(sc.deadStockCashUnlockedINR)}</b></div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5"><AlertTriangle className="h-3.5 w-3.5 text-amber-500" /> {simResult.disclaimer}</p>
            </>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
