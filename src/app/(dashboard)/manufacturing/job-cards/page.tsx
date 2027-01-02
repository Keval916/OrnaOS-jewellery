"use client";

import { useEffect, useState } from "react";
import { QrCode, Printer, CheckCircle2, ArrowRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { BarcodeCanvas, QrCodeCanvas } from "@/components/printing/BarcodeLabel";
import { HisabEquationCard } from "@/components/shared/HisabEquationCard";
import { D } from "@/lib/decimal";

interface JobCardItem {
  id: string;
  jobCardNo: string;
  barcodeValue: string;
  batchQty: number;
  purityLabel: string;
  currentStage: string;
  issuedGoldG: string;
  issuedFineGoldG: string;
  returnedProductG: string;
  recoveredScrapG: string;
  varianceFineG: string;
  dueDate: string;
  productionOrder: { orderNo: string; title: string };
  karigar: { name: string } | null;
  stageLogs: Array<{ id: string; fromStage: string | null; toStage: string; incomingWtG: string; outgoingWtG: string; scrapWtG: string; completedAt: string; worker: { name: string } }>;
}

export default function JobCardsPage() {
  const [jobs, setJobs] = useState<JobCardItem[]>([]);
  const [stages, setStages] = useState<Array<{ stageKey: string; stageName: string }>>([]);
  const [scanInput, setScanInput] = useState("");
  const [selected, setSelected] = useState<JobCardItem | null>(null);
  const [form, setForm] = useState({
    toStage: "POLISHING",
    incomingWtG: "49.400",
    outgoingWtG: "48.800",
    scrapWtG: "0.450",
    makingCost: "0",
    stoneCost: "0",
    notes: "",
    autoAddToShowroom: true,
  });
  const [resultMsg, setResultMsg] = useState("");

  async function load() {
    const res = await fetch("/api/manufacturing/job-cards");
    if (res.ok) {
      const data = await res.json();
      setJobs(data.jobCards || []);
      setStages(data.stages || []);
      if (data.jobCards?.[0] && !selected) {
        selectJobCard(data.jobCards[0], data.stages || []);
      }
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function selectJobCard(jc: JobCardItem, stageList = stages) {
    setSelected(jc);
    const idx = stageList.findIndex((s) => s.stageKey === jc.currentStage);
    const nextStage = idx >= 0 && idx + 1 < stageList.length ? stageList[idx + 1].stageKey : "COMPLETED";
    setForm((f) => ({
      ...f,
      toStage: nextStage,
      incomingWtG: jc.issuedGoldG,
      outgoingWtG: jc.issuedGoldG,
      scrapWtG: "0.000",
    }));
  }

  function handleScan(e: React.FormEvent) {
    e.preventDefault();
    const match = jobs.find(
      (j) =>
        j.jobCardNo.toLowerCase() === scanInput.trim().toLowerCase() ||
        j.barcodeValue.toLowerCase() === scanInput.trim().toLowerCase()
    );
    if (match) {
      selectJobCard(match);
      setResultMsg(`Loaded ${match.jobCardNo}`);
    } else {
      setResultMsg(`Job card "${scanInput}" not found`);
    }
  }

  async function submitStageCompletion(e: React.FormEvent) {
    e.preventDefault();
    if (!selected) return;
    const res = await fetch("/api/manufacturing/job-cards", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        jobCardId: selected.id,
        toStage: form.toStage,
        incomingWtG: Number(form.incomingWtG),
        outgoingWtG: Number(form.outgoingWtG),
        scrapWtG: Number(form.scrapWtG || 0),
        makingCost: Number(form.makingCost || 0),
        stoneCost: Number(form.stoneCost || 0),
        notes: form.notes || undefined,
        autoAddToShowroom: form.autoAddToShowroom,
      }),
    });
    if (res.ok) {
      const data = await res.json();
      setResultMsg(
        `Updated ${selected.jobCardNo} → ${form.toStage}. Fine Variance: ${data.variance.varianceFineG}g (${data.variance.variancePct}%)${
          data.finishedProductId ? " • Auto-stocked finished jewellery in Showroom Catalogue!" : ""
        }`
      );
      await load();
    }
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <QrCode className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Job Cards &amp; Scan-to-Complete Stage Verification
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Scan a job card barcode/QR, record incoming/outgoing/scrap weights &amp; auto-stock finished goods on completion.
            </p>
          </div>
        </div>
      </div>

      <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
        <CardContent className="p-4 sm:p-5">
          <form onSubmit={handleScan} className="flex flex-wrap gap-2.5">
            <Input
              value={scanInput}
              onChange={(e) => setScanInput(e.target.value)}
              placeholder="Scan Job Card Barcode / QR (e.g. JC-202612-0001) + Enter..."
              className="max-w-md font-mono bg-slate-50/70"
            />
            <Button type="submit">Find Job Card</Button>
          </form>
          {resultMsg && <p className="mt-2.5 text-xs text-[#4338CA] font-semibold">{resultMsg}</p>}
        </CardContent>
      </Card>

      {selected && (() => {
        const issued = D(selected.issuedGoldG);
        const returned = D(selected.returnedProductG);
        const scrap = D(selected.recoveredScrapG);
        const pending = issued.minus(returned).minus(scrap);
        const overdue = selected.currentStage !== "COMPLETED" && new Date(selected.dueDate) < new Date();
        const lateDays = overdue ? Math.max(1, Math.floor((Date.now() - new Date(selected.dueDate).getTime()) / 86400000)) : 0;
        return (
          <HisabEquationCard
            title={`${selected.jobCardNo} — ${selected.productionOrder.title}`}
            subtitle={`${selected.purityLabel} • ${selected.karigar?.name ?? "Unassigned"} • ${selected.batchQty} pcs • Stage: ${selected.currentStage}`}
            statusLabel={selected.currentStage === "COMPLETED" ? "Completed" : overdue ? `${lateDays} Day(s) Overdue` : "On Track"}
            statusTone={selected.currentStage === "COMPLETED" ? "ok" : overdue ? "danger" : "neutral"}
            boxes={[
              { label: "Gold Issued", value: `${issued.toFixed(3)} g`, sublabel: `Fine: ${D(selected.issuedFineGoldG).toFixed(3)} g`, tone: "neutral" },
              { label: "Returned Ready", value: `${returned.toFixed(3)} g`, sublabel: "Finished pieces", tone: "neutral" },
              { label: "Dust / Scrap", value: `${scrap.toFixed(3)} g`, sublabel: "Recovered scrap", tone: "mint" },
              { label: "Pending Balance", value: `${pending.toFixed(3)} g`, sublabel: "Issued − Returned − Scrap", tone: pending.gt(0) ? "gold" : "mint" },
            ]}
            proofText={`Fine variance: ${D(selected.varianceFineG).toFixed(4)} g`}
            proofOk={D(selected.varianceFineG).abs().lte("0.05")}
            actionLabel="Print Job Card"
            onAction={() => window.print()}
          />
        );
      })()}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* List */}
        <div className="lg:col-span-5 space-y-2.5">
          {jobs.map((jc) => (
            <button
              key={jc.id}
              type="button"
              onClick={() => selectJobCard(jc)}
              className={`w-full text-left rounded-2xl border p-4 text-xs transition-all cursor-pointer ${
                selected?.id === jc.id
                  ? "border-[#4F46E5] bg-indigo-50/50 shadow-[0_4px_14px_rgba(79,70,229,0.1)] ring-1 ring-indigo-200/70"
                  : "border-slate-200/80 bg-white hover:border-indigo-200 hover:shadow-xs"
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-[#4F46E5]">{jc.jobCardNo}</span>
                <Badge>{jc.currentStage}</Badge>
              </div>
              <p className="mt-1 font-medium text-slate-900">{jc.productionOrder.title}</p>
              <p className="mt-0.5 text-slate-500">
                {jc.karigar?.name ?? "Unassigned"} • Issued: {Number(jc.issuedGoldG).toFixed(3)}g • Scrap:{" "}
                {Number(jc.recoveredScrapG).toFixed(3)}g
              </p>
            </button>
          ))}
        </div>

        {/* Selected Job Card Detail & Stage Transition */}
        <div className="lg:col-span-7">
          {selected ? (
            <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53]">
              <CardHeader className="flex flex-row items-start justify-between">
                <div>
                  <CardTitle className="font-mono text-[#4F46E5]">{selected.jobCardNo}</CardTitle>
                  <CardDescription>
                    {selected.productionOrder.title} • {selected.karigar?.name ?? "Unassigned"}
                  </CardDescription>
                </div>
                <Button size="sm" variant="outline" asChild>
                  <a href={`/api/manufacturing/job-cards/${selected.id}/pdf`} target="_blank" rel="noreferrer">
                    <Printer className="h-3.5 w-3.5" /> Print Job Card PDF
                  </a>
                </Button>
              </CardHeader>
              <CardContent className="space-y-4 text-xs">
                <div className="flex items-center gap-4 rounded-lg border border-slate-200 p-3 bg-slate-50">
                  <BarcodeCanvas value={selected.barcodeValue} height={34} />
                  <QrCodeCanvas value={selected.jobCardNo} size={64} />
                  <div className="space-y-1 tabular-nums">
                    <p>Issued: <b>{Number(selected.issuedGoldG).toFixed(3)}g</b> ({Number(selected.issuedFineGoldG).toFixed(3)}g fine)</p>
                    <p>Scrap Recovered: <b>{Number(selected.recoveredScrapG).toFixed(3)}g</b></p>
                    <p>Fine Variance: <b>{Number(selected.varianceFineG).toFixed(4)}g</b></p>
                  </div>
                </div>

                {selected.currentStage !== "COMPLETED" && (
                  <form onSubmit={submitStageCompletion} className="rounded-xl border border-indigo-200 bg-indigo-50/30 p-4 space-y-3">
                    <p className="font-semibold text-slate-900 flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-[#4F46E5]" />
                      Confirm Stage Completion ({selected.currentStage} <ArrowRight className="h-3 w-3 inline" /> {form.toStage})
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div>
                        <label className="font-medium">Next Stage</label>
                        <select
                          value={form.toStage}
                          onChange={(e) => setForm({ ...form, toStage: e.target.value })}
                          className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                        >
                          {stages.map((s) => (
                            <option key={s.stageKey} value={s.stageKey}>
                              {s.stageName}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="font-medium">Incoming Wt (g)</label>
                        <Input type="number" step="0.001" value={form.incomingWtG} onChange={(e) => setForm({ ...form, incomingWtG: e.target.value })} required />
                      </div>
                      <div>
                        <label className="font-medium">Outgoing Wt (g)</label>
                        <Input type="number" step="0.001" value={form.outgoingWtG} onChange={(e) => setForm({ ...form, outgoingWtG: e.target.value })} required />
                      </div>
                      <div>
                        <label className="font-medium">Scrap (g)</label>
                        <Input type="number" step="0.001" value={form.scrapWtG} onChange={(e) => setForm({ ...form, scrapWtG: e.target.value })} />
                      </div>
                    </div>
                    {form.toStage === "COMPLETED" && (
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="font-medium">Total Making Cost (₹)</label>
                          <Input type="number" value={form.makingCost} onChange={(e) => setForm({ ...form, makingCost: e.target.value })} />
                        </div>
                        <div>
                          <label className="font-medium">Stone Cost (₹)</label>
                          <Input type="number" value={form.stoneCost} onChange={(e) => setForm({ ...form, stoneCost: e.target.value })} />
                        </div>
                      </div>
                    )}
                    <label className="flex items-center gap-2">
                      <input type="checkbox" checked={form.autoAddToShowroom} onChange={(e) => setForm({ ...form, autoAddToShowroom: e.target.checked })} />
                      Automatically create finished product &amp; barcode tag in Showroom on Completion
                    </label>
                    <Button type="submit">Confirm Stage &amp; Update Weights</Button>
                  </form>
                )}

                <div>
                  <p className="font-semibold mb-2">Stage Verification Audit History</p>
                  <div className="space-y-1.5">
                    {selected.stageLogs.map((l) => (
                      <div key={l.id} className="flex items-center justify-between rounded border border-slate-200 px-3 py-2">
                        <span>
                          {l.fromStage ?? "START"} → <b>{l.toStage}</b> by {l.worker.name}
                        </span>
                        <span className="tabular-nums text-slate-500">
                          In {Number(l.incomingWtG).toFixed(3)}g → Out {Number(l.outgoingWtG).toFixed(3)}g (Scrap {Number(l.scrapWtG).toFixed(3)}g)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>
          ) : (
            <p className="text-xs text-slate-400">Select a job card.</p>
          )}
        </div>
      </div>
    </div>
  );
}
