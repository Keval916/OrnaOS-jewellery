"use client";

import { useEffect, useState } from "react";
import { Scale, Calculator, Printer, AlertTriangle, RefreshCw, TrendingUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { HisabEquationCard } from "@/components/shared/HisabEquationCard";

interface ReconciliationData {
  referenceRate24kPerGram: string;
  totalPendingKarigarFineG: string;
  totalExposureINR: string;
  scopeBreakdown: Array<{ scope: string; fineWeightG: string; estimatedValueINR: string }>;
  karigars: Array<{
    karigarId: string;
    code: string;
    name: string;
    specialty: string;
    outstandingFineG: string;
    estimatedExposureINR: string;
    activeJobsCount: number;
    overdueJobsCount: number;
    overdueDays: number;
    agingBucket: string;
  }>;
  disclaimer: string;
}

interface SimResult {
  metalOwnership: string;
  totalNetWeightG: string;
  totalFineMetalG: string;
  effectiveGoldRatePerGram: string;
  metalCostINR: string;
  expectedLossFineG: string;
  expectedLossCostINR: string;
  recoveryFineG: string;
  recoveryValueINR: string;
  stoneCostINR: string;
  labourCostINR: string;
  additionalExpensesINR: string;
  totalManufacturingCostINR: string;
  makingRevenueINR: string;
  stoneRevenueINR: string;
  metalRevenueINR: string;
  totalRevenueExGstINR: string;
  gstAmountINR: string;
  totalCustomerQuoteINR: string;
  estimatedContributionINR: string;
  contributionMarginPct: string;
  assumptions: string[];
}

export default function GoldIntelligenceAndProfitPage() {
  const [recon, setRecon] = useState<ReconciliationData | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedKarigarId, setSelectedKarigarId] = useState<string>("");

  const [simForm, setSimForm] = useState({
    quantity: "10",
    targetNetWeightG: "4.5",
    purityPct: "91.6",
    goldRate24kPerGram: "8000",
    stoneCostPerPiece: "0",
    labourChargeType: "PER_GRAM" as "PER_GRAM" | "PER_PIECE" | "FIXED",
    labourChargeVal: "0",
    expectedWastagePct: "0",
    expectedRecoveryPct: "50",
    additionalExpensesPerPiece: "0",
    quotedMakingChargePerGram: "680",
    quotedStoneChargePerPiece: "0",
    gstPct: "3",
  });
  const [companyResult, setCompanyResult] = useState<SimResult | null>(null);
  const [customerResult, setCustomerResult] = useState<SimResult | null>(null);
  const [simLoading, setSimLoading] = useState(false);

  async function loadRecon() {
    setLoading(true);
    try {
      const res = await fetch("/api/manufacturing/gold-reconciliation");
      if (res.ok) {
        const d = (await res.json()) as ReconciliationData;
        setRecon(d);
        if (Number(d.referenceRate24kPerGram) > 0) {
          setSimForm((f) => ({ ...f, goldRate24kPerGram: d.referenceRate24kPerGram }));
        }
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadRecon();
  }, []);

  async function runComparison() {
    setSimLoading(true);
    try {
      const base = {
        quantity: Number(simForm.quantity) || 1,
        targetNetWeightG: Number(simForm.targetNetWeightG) || 1,
        purityPct: Number(simForm.purityPct) || 91.6,
        goldRate24kPerGram: Number(simForm.goldRate24kPerGram) || 8000,
        stoneCostPerPiece: Number(simForm.stoneCostPerPiece) || 0,
        labourChargeType: simForm.labourChargeType,
        labourChargeVal: Number(simForm.labourChargeVal) || 0,
        expectedWastagePct: Number(simForm.expectedWastagePct) || 0,
        expectedRecoveryPct: Number(simForm.expectedRecoveryPct) || 0,
        additionalExpensesPerPiece: Number(simForm.additionalExpensesPerPiece) || 0,
        quotedMakingChargePerGram: Number(simForm.quotedMakingChargePerGram) || 0,
        quotedStoneChargePerPiece: Number(simForm.quotedStoneChargePerPiece) || 0,
        gstPct: Number(simForm.gstPct) || 3,
      };
      const [cRes, custRes] = await Promise.all([
        fetch("/api/manufacturing/profit-simulator", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...base, metalOwnership: "COMPANY_OWNED" }),
        }),
        fetch("/api/manufacturing/profit-simulator", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...base, metalOwnership: "CUSTOMER_OWNED" }),
        }),
      ]);
      if (cRes.ok) setCompanyResult((await cRes.json()).simulation);
      if (custRes.ok) setCustomerResult((await custRes.json()).simulation);
    } finally {
      setSimLoading(false);
    }
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D2AB62] to-[#B68938] text-white shadow-[0_4px_12px_rgba(200,159,83,0.3)]">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Gold Reconciliation &amp; Production Profit Simulator
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Audit fine-gold custody across vault &amp; karigars, track overdue aging &amp; simulate order margins deterministically.
            </p>
          </div>
        </div>
        <div className="flex gap-2 no-print">
          <Button size="sm" variant="outline" onClick={() => void loadRecon()}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh Ledger
          </Button>
          <Button size="sm" variant="outline" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print Karigar Statement
          </Button>
        </div>
      </div>

      <Tabs defaultValue="reconciliation" className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1">
          <TabsTrigger value="reconciliation">Gold Accountability &amp; Karigar Aging</TabsTrigger>
          <TabsTrigger value="simulator">Order Profit Simulator (Company vs Customer Gold)</TabsTrigger>
        </TabsList>

        <TabsContent value="reconciliation" className="space-y-4">
          {loading || !recon ? (
            <div className="p-8 text-xs text-slate-500 text-center">Loading authoritative metal ledger...</div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53] hover:shadow-[0_8px_22px_rgba(200,159,83,0.12)] transition-all">
                  <CardContent className="p-5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Total Pending Fine Gold (Karigars)</span>
                    <p className="mt-2 text-2xl font-extrabold text-[#9A7127] tabular-nums tracking-tight">
                      {Number(recon.totalPendingKarigarFineG).toFixed(4)} g
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">Authoritative ledger balance</p>
                  </CardContent>
                </Card>
                <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5] hover:shadow-[0_8px_22px_rgba(79,70,229,0.09)] transition-all">
                  <CardContent className="p-5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Estimated Exposure (24K Ref)</span>
                    <p className="mt-2 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                      ₹{Math.round(Number(recon.totalExposureINR)).toLocaleString("en-IN")}
                    </p>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-1">
                      <TrendingUp className="h-3 w-3 text-[#C9A35C]" /> @ ₹{Number(recon.referenceRate24kPerGram).toLocaleString("en-IN")}/g
                    </p>
                  </CardContent>
                </Card>
                <Card className="overflow-hidden border-t-[3px] border-t-amber-500 hover:shadow-[0_8px_22px_rgba(245,158,11,0.1)] transition-all">
                  <CardContent className="p-5">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Karigars with Overdue Jobs</span>
                    <p className="mt-2 text-2xl font-extrabold text-amber-600 tabular-nums tracking-tight">
                      {recon.karigars.filter((k) => k.overdueJobsCount > 0).length}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1">Require physical follow-up</p>
                  </CardContent>
                </Card>
              </div>

              {recon.karigars.length > 0 && (() => {
                const topKarigars = recon.karigars.slice(0, 6);
                const activeK = topKarigars.find((k) => k.karigarId === selectedKarigarId) ?? topKarigars[0];
                return (
                  <HisabEquationCard
                    pills={topKarigars.map((k) => ({
                      id: k.karigarId,
                      label: k.name,
                      badge: k.overdueJobsCount > 0 ? `${k.overdueDays}d late` : undefined,
                    }))}
                    activePillId={activeK.karigarId}
                    onSelectPill={setSelectedKarigarId}
                    title={activeK.name}
                    subtitle={`${activeK.specialty} • Code ${activeK.code} • Aging: ${activeK.agingBucket}`}
                    statusLabel={activeK.overdueJobsCount > 0 ? `${activeK.overdueDays} Day(s) Overdue` : "On Track"}
                    statusTone={activeK.overdueJobsCount > 0 ? "danger" : "ok"}
                    boxes={[
                      { label: "Pending Fine Gold", value: `${Number(activeK.outstandingFineG).toFixed(4)} g`, sublabel: "Authoritative ledger balance", tone: "gold" },
                      { label: "Est. Exposure (24K)", value: `₹${Number(activeK.estimatedExposureINR).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`, sublabel: `@ ₹${Number(recon.referenceRate24kPerGram).toLocaleString("en-IN")}/g`, tone: "neutral" },
                      { label: "Active Jobs", value: `${activeK.activeJobsCount}`, sublabel: "Currently with karigar", tone: "neutral" },
                      { label: "Overdue Jobs", value: `${activeK.overdueJobsCount}`, sublabel: activeK.overdueJobsCount > 0 ? `Oldest: ${activeK.overdueDays} day(s)` : "All within due date", tone: activeK.overdueJobsCount > 0 ? "danger" : "mint" },
                    ]}
                    proofText={`Matched authoritative MetalLedger balance • ${recon.disclaimer}`}
                    proofOk={activeK.overdueJobsCount === 0}
                    actionLabel="Prepare Karigar Statement"
                    onAction={() => window.print()}
                  />
                );
              })()}

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                <Card className="lg:col-span-2 overflow-hidden border border-slate-200/80">
                  <CardHeader>
                    <CardTitle>Karigar Aging &amp; Outstanding Gold Statement</CardTitle>
                    <CardDescription>Verified balances and active overdue job cards</CardDescription>
                  </CardHeader>
                  <CardContent className="p-0 overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-2">Karigar</th>
                            <th className="py-2">Specialty</th>
                            <th className="py-2 text-right">Fine Gold (g)</th>
                            <th className="py-2 text-right">Exposure (₹)</th>
                            <th className="py-2 text-center">Jobs (Overdue)</th>
                            <th className="py-2 text-right">Aging</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {recon.karigars.map((k) => (
                            <tr key={k.karigarId}>
                              <td className="py-2.5">
                                <span className="font-mono text-[#4F46E5] font-semibold mr-1.5">{k.code}</span>
                                <span className="font-medium text-slate-900">{k.name}</span>
                              </td>
                              <td className="py-2.5 text-slate-600">{k.specialty}</td>
                              <td className="py-2.5 text-right font-semibold tabular-nums text-[#967332]">
                                {Number(k.outstandingFineG).toFixed(4)}
                              </td>
                              <td className="py-2.5 text-right tabular-nums">
                                ₹{Math.round(Number(k.estimatedExposureINR)).toLocaleString("en-IN")}
                              </td>
                              <td className="py-2.5 text-center tabular-nums">
                                {k.activeJobsCount}{" "}
                                {k.overdueJobsCount > 0 && (
                                  <span className="text-red-600 font-semibold">({k.overdueJobsCount} overdue)</span>
                                )}
                              </td>
                              <td className="py-2.5 text-right">
                                <Badge
                                  variant={
                                    k.agingBucket === "30+ days" || k.agingBucket === "16-30 days"
                                      ? "destructive"
                                      : k.agingBucket === "Current"
                                      ? "success"
                                      : "warning"
                                  }
                                >
                                  {k.agingBucket}
                                </Badge>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                  </CardContent>
                </Card>

                <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53]">
                  <CardHeader>
                    <CardTitle>Custody by Ledger Scope</CardTitle>
                    <CardDescription>Fine gold (g) across accounts</CardDescription>
                  </CardHeader>
                  <CardContent className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={recon.scopeBreakdown.map((s) => ({ scope: s.scope, grams: Number(s.fineWeightG) }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                        <XAxis dataKey="scope" tick={{ fontSize: 10 }} />
                        <YAxis tick={{ fontSize: 10 }} />
                        <Tooltip />
                        <Bar dataKey="grams" fill="#C9A35C" radius={[6, 6, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </div>

              <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2 text-[11px] text-amber-900 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>{recon.disclaimer}</span>
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="simulator" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calculator className="h-4 w-4 text-[#4F46E5]" />
                Deterministic Order Profitability Inputs
              </CardTitle>
              <CardDescription>
                Uses exact Decimal.js math (pre-populated with your configured 24K gold rate). Compares company-owned vs customer-supplied gold side-by-side.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
                <div>
                  <label className="text-slate-600">Quantity (pcs)</label>
                  <Input type="number" value={simForm.quantity} onChange={(e) => setSimForm({ ...simForm, quantity: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Net Wt / Pc (g)</label>
                  <Input type="number" step="0.01" value={simForm.targetNetWeightG} onChange={(e) => setSimForm({ ...simForm, targetNetWeightG: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Purity (%)</label>
                  <Input type="number" step="0.1" value={simForm.purityPct} onChange={(e) => setSimForm({ ...simForm, purityPct: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">24K Rate (₹/g)</label>
                  <Input type="number" value={simForm.goldRate24kPerGram} onChange={(e) => setSimForm({ ...simForm, goldRate24kPerGram: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Wastage (%)</label>
                  <Input type="number" step="0.1" value={simForm.expectedWastagePct} onChange={(e) => setSimForm({ ...simForm, expectedWastagePct: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Recovery (%)</label>
                  <Input type="number" value={simForm.expectedRecoveryPct} onChange={(e) => setSimForm({ ...simForm, expectedRecoveryPct: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Labour Type</label>
                  <select
                    value={simForm.labourChargeType}
                    onChange={(e) => setSimForm({ ...simForm, labourChargeType: e.target.value as "PER_GRAM" | "PER_PIECE" | "FIXED" })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                  >
                    <option value="PER_GRAM">Per Gram</option>
                    <option value="PER_PIECE">Per Piece</option>
                    <option value="FIXED">Fixed</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-600">Labour Cost (₹)</label>
                  <Input type="number" value={simForm.labourChargeVal} onChange={(e) => setSimForm({ ...simForm, labourChargeVal: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Stone Cost/Pc (₹)</label>
                  <Input type="number" value={simForm.stoneCostPerPiece} onChange={(e) => setSimForm({ ...simForm, stoneCostPerPiece: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Quoted Making (₹/g)</label>
                  <Input type="number" value={simForm.quotedMakingChargePerGram} onChange={(e) => setSimForm({ ...simForm, quotedMakingChargePerGram: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">Quoted Stone/Pc (₹)</label>
                  <Input type="number" value={simForm.quotedStoneChargePerPiece} onChange={(e) => setSimForm({ ...simForm, quotedStoneChargePerPiece: e.target.value })} />
                </div>
                <div>
                  <label className="text-slate-600">GST (%)</label>
                  <Input type="number" step="0.5" value={simForm.gstPct} onChange={(e) => setSimForm({ ...simForm, gstPct: e.target.value })} />
                </div>
              </div>
              <Button onClick={runComparison} disabled={simLoading}>
                <Calculator className="h-3.5 w-3.5" />
                {simLoading ? "Calculating..." : "Simulate Both Scenarios"}
              </Button>
            </CardContent>
          </Card>

          {(companyResult || customerResult) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {[
                { title: "Company-Owned Gold Scenario", data: companyResult, accent: "border-indigo-200" },
                { title: "Customer-Supplied Gold Scenario", data: customerResult, accent: "border-amber-200" },
              ].map(({ title, data, accent }) =>
                data ? (
                  <Card key={title} className={accent}>
                    <CardHeader>
                      <CardTitle>{title}</CardTitle>
                      <CardDescription>
                        Total Net: {data.totalNetWeightG} g • Fine Gold: {data.totalFineMetalG} g
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-2 text-xs tabular-nums">
                      <div className="flex justify-between"><span>Metal Cost</span><span>₹{Number(data.metalCostINR).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between"><span>Labour + Stone + Misc</span><span>₹{(Number(data.labourCostINR) + Number(data.stoneCostINR) + Number(data.additionalExpensesINR)).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between"><span>Expected Loss ({data.expectedLossFineG}g)</span><span>₹{Number(data.expectedLossCostINR).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between text-emerald-700"><span>Scrap Recovery Credit ({data.recoveryFineG}g)</span><span>- ₹{Number(data.recoveryValueINR).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between border-t border-slate-200 pt-1.5 font-semibold"><span>Total Mfg Cost</span><span>₹{Number(data.totalManufacturingCostINR).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between"><span>Revenue Ex-GST</span><span>₹{Number(data.totalRevenueExGstINR).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between"><span>GST ({simForm.gstPct}%)</span><span>₹{Number(data.gstAmountINR).toLocaleString("en-IN")}</span></div>
                      <div className="flex justify-between font-bold text-[#4F46E5] border-t border-slate-200 pt-1.5 text-sm">
                        <span>Customer Quote</span><span>₹{Number(data.totalCustomerQuoteINR).toLocaleString("en-IN")}</span>
                      </div>
                      <div className="rounded-lg bg-slate-50 p-2.5 flex justify-between items-center">
                        <span className="font-semibold text-slate-700">Estimated Contribution</span>
                        <Badge variant={Number(data.estimatedContributionINR) >= 0 ? "success" : "destructive"}>
                          ₹{Number(data.estimatedContributionINR).toLocaleString("en-IN")} ({data.contributionMarginPct}%)
                        </Badge>
                      </div>
                    </CardContent>
                  </Card>
                ) : null
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
