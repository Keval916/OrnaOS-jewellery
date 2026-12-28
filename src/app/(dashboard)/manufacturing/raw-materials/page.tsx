"use client";

import { useEffect, useState } from "react";
import { Package, Recycle, Plus, Pencil, Trash2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export default function RawMaterialsPage() {
  const [rawMaterials, setRawMaterials] = useState<Array<{ id: string; code: string; name: string; materialType: string; purityLabel: string | null; unit: string; stockQty: string; reorderLevel: string; avgCostPerUnit: string }>>([]);
  const [scrapRecoveries, setScrapRecoveries] = useState<Array<{ id: string; scrapType: string; grossWeightG: string; fineWeightG: string; recoveredAt: string; jobCard: { jobCardNo: string }; karigar: { name: string } | null }>>([]);
  const [jobs, setJobs] = useState<Array<{ id: string; jobCardNo: string }>>([]);
  const [ratesMap, setRatesMap] = useState<Record<string, number>>({});

  const [matForm, setMatForm] = useState({ id: "", name: "", materialType: "GOLD_BAR", purityLabel: "24K (999)", unit: "GRAM" as "GRAM" | "CARAT" | "PIECE", stockQty: "100", reorderLevel: "25", avgCostPerUnit: "7850" });
  const [scrapForm, setScrapForm] = useState({ jobCardId: "", scrapType: "FILING_DUST", grossWeightG: "1.250", purityPct: "91.6" });

  async function load() {
    const [mRes, jRes, rRes] = await Promise.all([
      fetch("/api/manufacturing/materials-designs"),
      fetch("/api/manufacturing/job-cards"),
      fetch("/api/rates"),
    ]);
    if (rRes.ok) {
      const r = await rRes.json();
      const map: Record<string, number> = {};
      for (const x of r.latest || []) map[x.purityLabel] = Number(x.ratePerGram);
      setRatesMap(map);
    }
    if (mRes.ok) {
      const m = await mRes.json();
      setRawMaterials(m.rawMaterials || []);
      setScrapRecoveries(m.scrapRecoveries || []);
    }
    if (jRes.ok) {
      const j = await jRes.json();
      setJobs(j.jobCards || []);
      if (j.jobCards?.[0]?.id && !scrapForm.jobCardId) {
        setScrapForm((f) => ({ ...f, jobCardId: j.jobCards[0].id }));
      }
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function post(body: Record<string, unknown>) {
    const res = await fetch("/api/manufacturing/materials-designs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) await load();
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D2AB62] to-[#B68938] text-white shadow-[0_4px_12px_rgba(200,159,83,0.3)]">
          <Package className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
            Raw Gold, Materials &amp; Scrap Recovery
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track bullion bars, alloys, loose stones &amp; bench scrap recovery in real time.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle>{matForm.id ? "Edit Raw Material" : "Add Raw Material"}</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <Input placeholder="Material Name *" value={matForm.name} onChange={(e) => setMatForm({ ...matForm, name: e.target.value })} />
            <div className="grid grid-cols-3 gap-2">
              <select className="h-9 rounded-lg border border-slate-200 bg-white px-2" value={matForm.materialType} onChange={(e) => setMatForm({ ...matForm, materialType: e.target.value })}>
                <option value="GOLD_BAR">Gold Bar</option>
                <option value="ALLOY">Alloy</option>
                <option value="STONE">Diamond / Stone</option>
                <option value="FINDING">Finding</option>
              </select>
              <Input placeholder="Purity" value={matForm.purityLabel} onChange={(e) => setMatForm({ ...matForm, purityLabel: e.target.value })} />
              <Input placeholder="Stock Qty" type="number" step="0.001" value={matForm.stockQty} onChange={(e) => setMatForm({ ...matForm, stockQty: e.target.value })} />
            </div>
            <div className="flex gap-2">
              {matForm.id && (
                <Button variant="outline" onClick={() => setMatForm({ id: "", name: "", materialType: "GOLD_BAR", purityLabel: "24K (999)", unit: "GRAM", stockQty: "100", reorderLevel: "25", avgCostPerUnit: "7850" })}>Cancel</Button>
              )}
              <Button
                onClick={async () => {
                  await post({
                    action: "UPSERT_RAW_MATERIAL",
                    ...(matForm.id ? { id: matForm.id } : {}),
                    name: matForm.name,
                    materialType: matForm.materialType,
                    purityLabel: matForm.purityLabel,
                    unit: matForm.unit,
                    stockQty: Number(matForm.stockQty),
                    reorderLevel: Number(matForm.reorderLevel),
                    avgCostPerUnit: Number(matForm.avgCostPerUnit),
                  });
                  setMatForm({ id: "", name: "", materialType: "GOLD_BAR", purityLabel: "24K (999)", unit: "GRAM", stockQty: "100", reorderLevel: "25", avgCostPerUnit: "7850" });
                }}
              >
                <Plus className="h-3.5 w-3.5" /> {matForm.id ? "Update Material" : "Add Material"}
              </Button>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-1.5"><Recycle className="h-4 w-4 text-emerald-600" /> Log Scrap / Chhilan Recovery</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={scrapForm.jobCardId} onChange={(e) => setScrapForm({ ...scrapForm, jobCardId: e.target.value })}>
              {jobs.map((j) => <option key={j.id} value={j.id}>{j.jobCardNo}</option>)}
            </select>
            <div className="grid grid-cols-3 gap-2">
              <Input placeholder="Scrap Type" value={scrapForm.scrapType} onChange={(e) => setScrapForm({ ...scrapForm, scrapType: e.target.value })} />
              <Input placeholder="Gross g" type="number" step="0.001" value={scrapForm.grossWeightG} onChange={(e) => setScrapForm({ ...scrapForm, grossWeightG: e.target.value })} />
              <Input placeholder="Purity %" type="number" step="0.1" value={scrapForm.purityPct} onChange={(e) => setScrapForm({ ...scrapForm, purityPct: e.target.value })} />
            </div>
            <Button variant="outline" onClick={() => post({ action: "RECORD_SCRAP", ...scrapForm, grossWeightG: Number(scrapForm.grossWeightG), purityPct: Number(scrapForm.purityPct) })}>
              Record Scrap Recovery
            </Button>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader><CardTitle>Raw Material Vault</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {rawMaterials.map((m) => {
              const liveRate =
                m.unit === "GRAM" && m.purityLabel && ratesMap[m.purityLabel]
                  ? ratesMap[m.purityLabel]
                  : Number(m.avgCostPerUnit || 0);
              const liveVal = Number(m.stockQty) * liveRate;
              return (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                  <div>
                    <p className="font-mono font-semibold text-[#4F46E5]">{m.code} — {m.name}</p>
                    <p className="text-slate-500">
                      {m.materialType} {m.purityLabel ? `• ${m.purityLabel}` : ""} • {m.unit === "GRAM" ? "Live Value" : "Stock Value"}: ₹{liveVal.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Badge variant={Number(m.stockQty) <= Number(m.reorderLevel) ? "warning" : "success"}>
                      {Number(m.stockQty).toFixed(3)} {m.unit}
                    </Badge>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() =>
                        setMatForm({
                          id: m.id,
                          name: m.name,
                          materialType: m.materialType,
                          purityLabel: m.purityLabel || "",
                          unit: m.unit as "GRAM" | "CARAT" | "PIECE",
                          stockQty: String(Number(Number(m.stockQty).toFixed(3))),
                          reorderLevel: String(Number(Number(m.reorderLevel).toFixed(3))),
                          avgCostPerUnit: String(Number(Number(m.avgCostPerUnit).toFixed(2))),
                        })
                      }
                    >
                      <Pencil className="h-3.5 w-3.5 text-slate-500" />
                    </Button>
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => post({ action: "DELETE_RAW_MATERIAL", id: m.id })}>
                      <Trash2 className="h-3.5 w-3.5 text-red-500" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Scrap Recovery Log</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-xs">
            {scrapRecoveries.map((s) => (
              <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                <div>
                  <p className="font-semibold">{s.jobCard.jobCardNo} • {s.scrapType}</p>
                  <p className="text-slate-500">{s.karigar?.name ?? "Workshop"} • {new Date(s.recoveredAt).toLocaleDateString("en-IN")}</p>
                </div>
                <span className="font-semibold tabular-nums">
                  {Number(s.grossWeightG).toFixed(3)}g ({Number(s.fineWeightG).toFixed(3)}g fine)
                </span>
              </div>
            ))}
            {scrapRecoveries.length === 0 && <p className="text-slate-400">No scrap recoveries recorded.</p>}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
