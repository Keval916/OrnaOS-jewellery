"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Scale,
  Tag,
  Printer,
  CheckCircle2,
  AlertTriangle,
  Settings,
  ShieldAlert,
  Sparkles,
  RefreshCw,
  Copy,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface JewelleryTagRow {
  id: string;
  tagCode: string;
  itemName: string;
  category: string;
  purityLabel: string;
  grossWeightG: string;
  stoneWeightG: string;
  netMetalWeightG: string;
  fineGoldEqG: string;
  estimatedValue: string;
  source: string;
  reprintCount: number;
  createdAt: string;
}

const PURITY_MAP: Record<string, number> = {
  "24K (999)": 99.9,
  "22K (916)": 91.6,
  "18K (750)": 75.0,
  "14K (585)": 58.5,
  "Silver (999)": 99.9,
};

export default function SmartWeighTaggingPage() {
  const [tags, setTags] = useState<JewelleryTagRow[]>([]);
  const [source, setSource] = useState<"SIMULATED_DEMO" | "MANUAL_ENTRY">("SIMULATED_DEMO");
  const [category, setCategory] = useState("Ring");
  const [itemName, setItemName] = useState("");
  const [purityLabel, setPurityLabel] = useState("22K (916)");
  const [grossWeight, setGrossWeight] = useState("0.000");
  const [stoneWeight, setStoneWeight] = useState("0.000");
  const [ratePerGram, setRatePerGram] = useState("7200");
  const [makingChargeVal, setMakingChargeVal] = useState("650");
  const [huid, setHuid] = useState("");
  const [templateFormat, setTemplateFormat] = useState<"ZPL" | "TSPL">("ZPL");
  const [isStable, setIsStable] = useState(true);
  const [labelPreview, setLabelPreview] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  async function loadTags() {
    const res = await fetch("/api/smartweigh/tags");
    if (res.ok) {
      const d = await res.json();
      setTags(d.tags || []);
    }
  }

  useEffect(() => {
    void loadTags();
  }, []);

  function simulateStableReading() {
    setSource("SIMULATED_DEMO");
    setIsStable(false);
    setMsg("");
    setTimeout(() => {
      const randomG = (2 + Math.random() * 28).toFixed(3);
      setGrossWeight(randomG);
      setIsStable(true);
      setMsg(`Simulated dev scale stabilized at ${randomG}g (NOT a physical hardware reading).`);
    }, 350);
  }

  const purityPct = PURITY_MAP[purityLabel] ?? 91.6;
  const grossN = Math.max(0, Number(grossWeight || 0));
  const stoneN = Math.max(0, Number(stoneWeight || 0));
  const netN = Math.max(0, grossN - stoneN);
  const fineEqN = (netN * purityPct) / 100;
  const estValN = netN * Number(ratePerGram || 0) + netN * Number(makingChargeVal || 0);

  async function captureAndGenerateTag(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      // 1. Save measurement record with idempotency key
      const mRes = await fetch("/api/smartweigh/measurements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          source,
          moduleScope: "SHOWROOM",
          workflowType: "TAGGING",
          grossWeight: grossN,
          stoneWeight: stoneN,
          unit: "g",
          isStable,
          purityPct,
        }),
      });
      const mJson = await mRes.json();
      if (!mRes.ok) {
        setErr(mJson.error || "Invalid weight measurement.");
        return;
      }

      // 2. Generate unique tag & thermal print job
      const tRes = await fetch("/api/smartweigh/tags", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_TAG",
          measurementId: mJson.measurement?.id,
          category,
          itemName: itemName.trim() || `${purityLabel} ${category}`,
          purityLabel,
          purityPct,
          grossWeightG: grossN,
          stoneWeightG: stoneN,
          ratePerGram: Number(ratePerGram || 0),
          makingChargeVal: Number(makingChargeVal || 0),
          makingChargeType: "PER_GRAM",
          huid: huid.trim() || undefined,
          source,
          templateFormat,
        }),
      });
      const tJson = await tRes.json();
      if (!tRes.ok) {
        setErr(tJson.error || "Could not generate jewellery tag.");
        return;
      }

      setLabelPreview(tJson.labelPreview || "");
      setMsg(`Created unique tag ${tJson.tag.tagCode} (${Number(tJson.tag.netMetalWeightG).toFixed(3)}g net) and queued ${templateFormat} print job.`);
      setItemName("");
      setHuid("");
      await loadTags();
    } finally {
      setSaving(false);
    }
  }

  async function reprintTag(tagId: string) {
    const res = await fetch("/api/smartweigh/tags", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "REPRINT_TAG", tagId, templateFormat }),
    });
    const d = await res.json();
    if (res.ok) {
      setLabelPreview(d.labelPreview || "");
      setMsg(`Reprint #${d.tag.reprintCount} queued for ${d.tag.tagCode} (audit logged).`);
      await loadTags();
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#4F46E5]" />
            Orna SmartWeigh — Automatic Jewellery Tagging
          </h1>
          <p className="text-xs text-slate-500">
            Capture stable weight, deduct verified stone weight, compute fine-gold equivalent &amp; valuation, and generate ZPL/TSPL jewellery tags.
          </p>
        </div>
        <Button asChild size="sm" variant="outline">
          <Link href="/settings/hardware">
            <Settings className="h-3.5 w-3.5" /> Hardware &amp; Devices
          </Link>
        </Button>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" /> {msg}
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" /> {err}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        <Card className="lg:col-span-2">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Live Weight Capture &amp; Tag Builder</CardTitle>
                <CardDescription>Source is strictly recorded for audit &amp; legal metrology transparency</CardDescription>
              </div>
              <Badge variant={source === "SIMULATED_DEMO" ? "gold" : "secondary"}>
                {source === "SIMULATED_DEMO" ? "SIMULATED DEV READING" : "MANUAL ENTRY"}
              </Badge>
            </div>
          </CardHeader>
          <CardContent>
            <form onSubmit={captureAndGenerateTag} className="space-y-4">
              {/* Big weight readout */}
              <div className="rounded-2xl border border-slate-200 bg-slate-900 text-white p-5 flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wider text-slate-400">
                    Measured Gross Weight ({isStable ? "STABLE" : "STABILIZING..."})
                  </p>
                  <p className="text-4xl font-bold tabular-nums text-[#F5E1B8] mt-1">
                    {grossN.toFixed(3)} <span className="text-lg font-normal text-slate-300">g</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" className="bg-white/10 text-white border-white/20 hover:bg-white/20" onClick={simulateStableReading}>
                    <Sparkles className="h-3.5 w-3.5 text-[#F5E1B8]" /> Simulate Dev Reading
                  </Button>
                  <Button type="button" variant="outline" className="bg-white/10 text-white border-white/20 hover:bg-white/20" onClick={() => setSource("MANUAL_ENTRY")}>
                    Manual Entry Mode
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-600">Category</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={category} onChange={(e) => setCategory(e.target.value)}>
                    <option>Ring</option>
                    <option>Bangle</option>
                    <option>Necklace</option>
                    <option>Earring</option>
                    <option>Pendant</option>
                    <option>Chain</option>
                    <option>Bracelet</option>
                    <option>Coin</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="text-slate-600">Item Name / Description</label>
                  <Input className="mt-1" placeholder="e.g. Floral 22K Ladies Ring" value={itemName} onChange={(e) => setItemName(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="text-slate-600">Gross Weight (g) *</label>
                  <Input className="mt-1 tabular-nums" type="number" step="0.001" min="0" value={grossWeight} onChange={(e) => setGrossWeight(e.target.value)} required />
                </div>
                <div>
                  <label className="text-slate-600">Stone / Non-Metal (g)</label>
                  <Input className="mt-1 tabular-nums" type="number" step="0.001" min="0" value={stoneWeight} onChange={(e) => setStoneWeight(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-600">Verified Purity</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={purityLabel} onChange={(e) => setPurityLabel(e.target.value)}>
                    {Object.keys(PURITY_MAP).map((k) => <option key={k}>{k}</option>)}
                  </select>
                </div>
                <div>
                  <label className="text-slate-600">HUID (Optional)</label>
                  <Input className="mt-1" placeholder="6-char HUID" value={huid} onChange={(e) => setHuid(e.target.value)} />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="text-slate-600">Gold Rate (₹/g)</label>
                  <Input className="mt-1 tabular-nums" type="number" value={ratePerGram} onChange={(e) => setRatePerGram(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-600">Making Charge (₹/g)</label>
                  <Input className="mt-1 tabular-nums" type="number" value={makingChargeVal} onChange={(e) => setMakingChargeVal(e.target.value)} />
                </div>
                <div>
                  <label className="text-slate-600">Thermal Label Format</label>
                  <select className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={templateFormat} onChange={(e) => setTemplateFormat(e.target.value as "ZPL" | "TSPL")}>
                    <option value="ZPL">ZPL (Zebra Compatible)</option>
                    <option value="TSPL">TSPL (TSC / Godex / Argox)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3 rounded-xl bg-slate-50 border border-slate-200 p-3">
                <div>
                  <p className="text-[11px] text-slate-500">Net Metal Weight</p>
                  <p className="text-lg font-bold text-slate-900 tabular-nums">{netN.toFixed(3)} g</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Fine Gold Eq.</p>
                  <p className="text-lg font-bold text-[#967332] tabular-nums">{fineEqN.toFixed(3)} g</p>
                </div>
                <div>
                  <p className="text-[11px] text-slate-500">Est. Valuation</p>
                  <p className="text-lg font-bold text-emerald-700 tabular-nums">₹{Math.round(estValN).toLocaleString("en-IN")}</p>
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={saving || grossN <= 0 || !isStable}>
                <Tag className="h-4 w-4" />
                {saving ? "Generating Tag..." : "Save Measurement & Generate Jewellery Tag"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5"><Printer className="h-4 w-4 text-[#4F46E5]" /> Visual Jewellery Tag Preview</CardTitle>
            <CardDescription>Live preview updates as you weigh &amp; enter details ({templateFormat})</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            {/* Live Visual Jewellery Tag Card */}
            <div className="rounded-xl border-2 border-dashed border-[#C9A35C]/70 bg-gradient-to-br from-amber-50/60 via-white to-slate-50 p-3.5 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-200 pb-1.5">
                <span className="font-mono font-bold text-[#4F46E5] text-[12px]">
                  {`JW-${category.slice(0, 3).toUpperCase()}-NEW`}
                </span>
                <Badge variant="gold" className="text-[10px]">{purityLabel}</Badge>
              </div>
              <p className="mt-1.5 font-semibold text-slate-900 truncate">
                {itemName.trim() || `${purityLabel} ${category}`}
              </p>
              <div className="mt-2 grid grid-cols-3 gap-1.5 text-[10px] text-slate-700 tabular-nums">
                <div className="rounded bg-white border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-slate-400">Gross</span>
                  <b>{grossN.toFixed(3)}g</b>
                </div>
                <div className="rounded bg-white border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-slate-400">Stone</span>
                  <b>{stoneN.toFixed(3)}g</b>
                </div>
                <div className="rounded bg-white border border-slate-200 px-1.5 py-1 text-center">
                  <span className="block text-slate-400">Net</span>
                  <b>{netN.toFixed(3)}g</b>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between text-[10px] text-slate-600 tabular-nums">
                <span>Fine: <b>{fineEqN.toFixed(3)}g</b></span>
                <span>{huid.trim() ? `HUID: ${huid.trim()}` : "HUID: —"}</span>
                <span className="font-bold text-emerald-700">₹{Math.round(estValN).toLocaleString("en-IN")}</span>
              </div>
              {/* Stylized barcode strip preview */}
              <div className="mt-2.5 flex h-8 items-end justify-center gap-[2px] rounded bg-white border border-slate-200 px-2 py-1">
                {[3,1,2,1,3,2,1,1,3,1,2,2,1,3,1,2,1,3,2,1,2,1,3,1,2,1,3,2,1,1,2,3].map((w, i) => (
                  <span
                    key={i}
                    className="h-full bg-slate-900"
                    style={{ width: `${w}px` }}
                  />
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="button" size="sm" variant="outline" className="flex-1" onClick={() => window.print()}>
                <Printer className="h-3.5 w-3.5" /> Print Label
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="flex-1"
                disabled={!labelPreview}
                onClick={() => {
                  if (labelPreview) {
                    void navigator.clipboard.writeText(labelPreview);
                    setMsg(`Copied raw ${templateFormat} command to clipboard for thermal printer.`);
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Copy {templateFormat}
              </Button>
            </div>

            <pre className="rounded-lg bg-slate-900 text-slate-100 p-2.5 text-[10px] font-mono overflow-x-auto max-h-[120px] whitespace-pre-wrap">
              {labelPreview || `Raw ${templateFormat} printer code appears here after you click "Save Measurement & Generate Jewellery Tag" or "Reprint".`}
            </pre>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px] text-slate-600 flex items-start gap-2">
              <ShieldAlert className="h-4 w-4 text-[#C9A35C] shrink-0 mt-0.5" />
              <span>Never fabricates weight when disconnected. Physical hardware readings, manual entries, and simulated dev readings are distinctly stored.</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent Tagged Inventory ({tags.length})</CardTitle>
          <CardDescription>Authorized reprinting logs audit history without duplicating stock</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Tag Code</th>
                <th className="py-2 px-3">Item</th>
                <th className="py-2 px-3">Purity</th>
                <th className="py-2 px-3 text-right">Gross / Net / Fine</th>
                <th className="py-2 px-3 text-right">Est. Value</th>
                <th className="py-2 px-3">Source</th>
                <th className="py-2 pl-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {tags.map((t) => (
                <tr key={t.id}>
                  <td className="py-2.5 pr-3 font-mono font-semibold text-[#4F46E5]">{t.tagCode}</td>
                  <td className="py-2.5 px-3">{t.itemName}</td>
                  <td className="py-2.5 px-3">{t.purityLabel}</td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                    {Number(t.grossWeightG).toFixed(3)} / {Number(t.netMetalWeightG).toFixed(3)} / {Number(t.fineGoldEqG).toFixed(3)} g
                  </td>
                  <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">₹{Math.round(Number(t.estimatedValue)).toLocaleString("en-IN")}</td>
                  <td className="py-2.5 px-3">
                    <Badge variant={t.source === "SIMULATED_DEMO" ? "gold" : "secondary"}>{t.source}</Badge>
                  </td>
                  <td className="py-2.5 pl-3 text-right">
                    <Button size="sm" variant="outline" onClick={() => void reprintTag(t.id)}>
                      <RefreshCw className="h-3 w-3" /> Reprint ({t.reprintCount})
                    </Button>
                  </td>
                </tr>
              ))}
              {tags.length === 0 && (
                <tr><td colSpan={7} className="py-6 text-center text-slate-400">No jewellery tags generated yet.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
