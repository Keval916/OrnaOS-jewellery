"use client";

import { useEffect, useState } from "react";
import { TrendingUp, Calculator, RefreshCw } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { calculateJewelleryPrice } from "@/lib/decimal";

interface LiveAhmedabadData {
  ok: boolean;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  gold24kPerGram: number | null;
  gold22kPerGram: number | null;
  gold21kPerGram?: number | null;
  gold18kPerGram: number | null;
  gold14kPerGram: number | null;
  silverPerGram: number | null;
  xauUsdSpot: number | null;
  region?: "IN" | "AE";
  currency?: "INR" | "AED";
  error?: string;
}

interface RateRow {
  id: string;
  metalType: string;
  purityLabel: string;
  purityPct: string;
  ratePerGram: string;
  recordedBy: string;
  effectiveAt: string;
  notes: string | null;
}

export default function RatesPage() {
  const [latest, setLatest] = useState<RateRow[]>([]);
  const [history, setHistory] = useState<RateRow[]>([]);
  const [liveFeed, setLiveFeed] = useState<LiveAhmedabadData | null>(null);
  const [syncingLive, setSyncingLive] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [region, setRegion] = useState<"IN" | "AE">("IN");
  const [defaultTaxPct, setDefaultTaxPct] = useState(3);
  const isUae = region === "AE";
  const curPrefix = isUae ? "AED " : "₹";
  const taxLabel = isUae ? "VAT" : "GST";
  const [form, setForm] = useState({
    metalType: "GOLD" as "GOLD" | "SILVER" | "PLATINUM",
    purityLabel: "22K (916)",
    ratePerGram: "7200",
    notes: "",
  });
  const [simWeight, setSimWeight] = useState("10.000");
  const [simMaking, setSimMaking] = useState("650");
  const [simStone, setSimStone] = useState("0");

  async function load() {
    const res = await fetch("/api/rates");
    if (res.ok) {
      const data = await res.json();
      setLatest(data.latest || []);
      setHistory(data.history || []);
      if (data.region === "AE" || data.region === "IN") setRegion(data.region);
      if (typeof data.defaultTaxPct === "number") setDefaultTaxPct(data.defaultTaxPct);
    }
  }

  async function fetchAhmedabadPreview() {
    setSyncingLive(true);
    setSyncMsg("");
    try {
      const r = await fetch("/api/rates/ahmedabad-live");
      const data = (await r.json()) as LiveAhmedabadData;
      setLiveFeed(data);
      if (!data.ok) setSyncMsg(data.error || "Live source offline");
    } finally {
      setSyncingLive(false);
    }
  }

  async function applyAhmedabadLive() {
    setSyncingLive(true);
    setSyncMsg("");
    try {
      const r = await fetch("/api/rates/ahmedabad-live", { method: "POST" });
      const data = await r.json();
      if (r.ok) {
        setLiveFeed(data.live);
        setSyncMsg(
          `Applied ${data.appliedCount} ${data.live?.region === "AE" ? "Dubai (AED)" : "Ahmedabad (INR)"} live rate(s) to store pricing!`
        );
        await load();
      } else {
        setSyncMsg(data.error || "Failed to apply live rates");
      }
    } finally {
      setSyncingLive(false);
    }
  }

  useEffect(() => {
    void load();
    void fetchAhmedabadPreview();
    const onRates = () => {
      void load();
      void fetchAhmedabadPreview();
    };
    window.addEventListener("ornaos:rates-updated", onRates);
    const timer = window.setInterval(onRates, 60_000);
    return () => {
      window.removeEventListener("ornaos:rates-updated", onRates);
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveRate(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/rates", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        metalType: form.metalType,
        purityLabel: form.purityLabel,
        ratePerGram: Number(form.ratePerGram),
        notes: form.notes || undefined,
      }),
    });
    if (res.ok) {
      setForm({ ...form, notes: "" });
      await load();
    }
  }

  async function syncFrom24k() {
    const r24 = Number(
      form.purityLabel === "24K (999)"
        ? form.ratePerGram
        : latest.find((r) => r.purityLabel === "24K (999)")?.ratePerGram ?? 7850
    );
    const derived = [
      { purityLabel: "24K (999)", ratePerGram: Number(r24.toFixed(2)) },
      { purityLabel: "22K (916)", ratePerGram: Number(((r24 * 91.6) / 99.9).toFixed(2)) },
      ...(isUae ? [{ purityLabel: "21K (875)", ratePerGram: Number(((r24 * 87.5) / 99.9).toFixed(2)) }] : []),
      { purityLabel: "18K (750)", ratePerGram: Number(((r24 * 75.0) / 99.9).toFixed(2)) },
      { purityLabel: "14K (585)", ratePerGram: Number(((r24 * 58.5) / 99.9).toFixed(2)) },
    ];
    for (const d of derived) {
      await fetch("/api/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metalType: "GOLD",
          purityLabel: d.purityLabel,
          ratePerGram: d.ratePerGram,
          notes: `Synced from 24K rate ${curPrefix}${r24}/g`,
        }),
      });
    }
    await load();
  }

  const activeRate = latest.find((r) => r.purityLabel === form.purityLabel)?.ratePerGram ?? form.ratePerGram;
  const sim = calculateJewelleryPrice({
    netWeightG: simWeight,
    ratePerGram: activeRate,
    makingChargeType: "PER_GRAM",
    makingChargeVal: simMaking,
    stoneCharges: simStone,
    gstPct: defaultTaxPct,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-[#C9A35C]" />
          {isUae
            ? "Gold & Silver Rate Management (Dubai Live AED Sync)"
            : "Gold & Silver Rate Management (Ahmedabad Live Sync)"}
        </h1>
        <p className="text-xs text-slate-500">
          {isUae
            ? "Live Dubai bullion AED/g rates (24K, 22K, 21K, 18K, 14K, Silver 999). All POS, Catalogue, Old Gold & Manufacturing calculations update in AED with 5% VAT."
            : "Fetch live Ahmedabad bullion rates or maintain store rates manually. All POS, Catalogue, Old Gold & Manufacturing calculations update immediately."}
        </p>
      </div>

      {/* Live Ahmedabad Bullion Reference Card */}
      <Card className="border-[#C9A35C]/40 bg-gradient-to-r from-[#FBF6EB] via-white to-[#FBF6EB] shadow-[0_2px_12px_rgba(200,159,83,0.08)]">
        <CardContent className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="gold">
                {isUae ? "Dubai Live Bullion Reference (AED/g)" : "Ahmedabad Live Bullion Reference"}
              </Badge>
              {liveFeed?.ok ? (
                <Badge variant="success">
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                  Live Feed Connected
                </Badge>
              ) : (
                <Badge variant="secondary">Checking / Offline</Badge>
              )}
              {liveFeed?.xauUsdSpot && (
                <span className="text-[11px] font-medium text-slate-500 tabular-nums">Spot XAU: ${liveFeed.xauUsdSpot}/oz</span>
              )}
            </div>
            {liveFeed?.ok ? (
              <p className="text-slate-700 tabular-nums text-[12.5px]">
                24K: <b className="text-slate-900">{curPrefix}{liveFeed.gold24kPerGram?.toLocaleString(isUae ? "en-AE" : "en-IN")}/g</b> • 22K:{" "}
                <b className="text-slate-900">{curPrefix}{liveFeed.gold22kPerGram?.toLocaleString(isUae ? "en-AE" : "en-IN")}/g</b>
                {isUae && liveFeed.gold21kPerGram ? (
                  <>
                    {" "}
                    • <span className="text-[#967332] font-semibold">21K (875):</span>{" "}
                    <b className="text-[#967332]">{curPrefix}{liveFeed.gold21kPerGram.toLocaleString("en-AE")}/g</b>
                  </>
                ) : null}{" "}
                • 18K:{" "}
                <b className="text-slate-900">{curPrefix}{liveFeed.gold18kPerGram?.toLocaleString(isUae ? "en-AE" : "en-IN")}/g</b>
                {liveFeed.silverPerGram ? (
                  <>
                    {" "}
                    • Silver 999: <b className="text-slate-900">{curPrefix}{liveFeed.silverPerGram}/g</b>
                  </>
                ) : null}{" "}
                <span className="text-[11px] text-slate-400">({liveFeed.source})</span>
              </p>
            ) : (
              <p className="text-slate-500">{syncMsg || `Click Refresh Live to check ${isUae ? "Dubai (AED)" : "Ahmedabad"} market rates.`}</p>
            )}
            {syncMsg && liveFeed?.ok && <p className="text-emerald-700 font-medium">{syncMsg}</p>}
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button size="sm" variant="outline" onClick={fetchAhmedabadPreview} disabled={syncingLive} className="bg-white">
              <RefreshCw className={`h-3.5 w-3.5 ${syncingLive ? "animate-spin" : ""}`} /> Refresh Live
            </Button>
            <Button size="sm" variant="gold" onClick={applyAhmedabadLive} disabled={syncingLive}>
              {isUae ? "Apply Dubai Live Rates (AED)" : "Apply Ahmedabad Live Rates to Store"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        {(() => {
          const orderedLabels = isUae
            ? ["24K (999)", "22K (916)", "21K (875)", "18K (750)", "14K (585)", "Silver 999"]
            : ["24K (999)", "22K (916)", "18K (750)", "14K (585)", "Silver 999"];
          const mapByLabel = new Map<string, RateRow>();
          for (const item of latest) mapByLabel.set(item.purityLabel, item);

          const cards: RateRow[] = [];
          for (const lbl of orderedLabels) {
            const existing = mapByLabel.get(lbl);
            if (existing) {
              cards.push(existing);
            } else if (lbl === "Silver 999" && liveFeed?.silverPerGram) {
              cards.push({
                id: "live-silver-999",
                metalType: "SILVER",
                purityLabel: "Silver 999",
                purityPct: "99.9",
                ratePerGram: String(liveFeed.silverPerGram),
                effectiveAt: new Date().toISOString(),
                recordedBy: "Live Feed",
                notes: liveFeed.source || null,
              });
            }
          }
          // Append any extra custom purities if present
          for (const item of latest) {
            if (!orderedLabels.includes(item.purityLabel)) cards.push(item);
          }

          return cards.map((r) => {
            const isSilver = r.metalType === "SILVER" || r.purityLabel.toLowerCase().includes("silver");
            const val = Number(r.ratePerGram);
            return (
              <Card
                key={r.id}
                className={`overflow-hidden border-t-[3px] hover:shadow-[0_8px_22px_rgba(15,23,42,0.06)] transition-all ${
                  isSilver ? "border-t-slate-400" : "border-t-[#C89F53]"
                }`}
              >
                <CardContent className="p-4 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={isSilver ? "secondary" : "gold"}>{r.purityLabel}</Badge>
                  </div>
                  <p className="mt-3 text-2xl font-extrabold text-slate-900 tabular-nums tracking-tight">
                    {curPrefix}{val.toLocaleString(isUae ? "en-AE" : "en-IN", isUae ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined)}
                  </p>
                  <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-500">
                    <span>per gram</span>
                    <span className="font-semibold text-slate-600 tabular-nums">
                      10g: {curPrefix}{(val * 10).toLocaleString(isUae ? "en-AE" : "en-IN", isUae ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : undefined)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            );
          });
        })()}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Update Today&apos;s Rate</CardTitle>
            <CardDescription>Appends a new effective rate record</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveRate} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Metal</label>
                  <select
                    value={form.metalType}
                    onChange={(e) => setForm({ ...form, metalType: e.target.value as "GOLD" | "SILVER" | "PLATINUM" })}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-900"
                  >
                    <option value="GOLD">Gold</option>
                    <option value="SILVER">Silver</option>
                    <option value="PLATINUM">Platinum</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Purity</label>
                  <select
                    value={form.purityLabel}
                    onChange={(e) => setForm({ ...form, purityLabel: e.target.value })}
                    className="h-9.5 w-full rounded-xl border border-slate-200/90 bg-white px-3 text-sm text-slate-900"
                  >
                    {(isUae
                      ? ["24K (999)", "22K (916)", "21K (875)", "18K (750)", "14K (585)", "Silver 999", "Silver 925"]
                      : ["24K (999)", "22K (916)", "18K (750)", "14K (585)", "Silver 999", "Silver 925"]
                    ).map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Rate per Gram ({isUae ? "AED" : "₹"})</label>
                  <Input
                    type="number"
                    step="0.01"
                    className="tabular-nums"
                    value={form.ratePerGram}
                    onChange={(e) => setForm({ ...form, ratePerGram: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-600 mb-1">Notes</label>
                  <Input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Morning IBJA board rate"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <Button type="submit">Save New Rate</Button>
                <Button type="button" variant="outline" onClick={syncFrom24k}>
                  Sync 22K / 18K / 14K from 24K
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-50 text-[#4F46E5]">
                <Calculator className="h-4 w-4" />
              </span>
              Weight &amp; Purity Price Simulator
            </CardTitle>
            <CardDescription>Exact Decimal.js breakdown for customer quotation</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3.5 text-xs">
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block font-medium text-slate-600 mb-1">Net Wt (g)</label>
                <Input type="number" step="0.001" className="tabular-nums" value={simWeight} onChange={(e) => setSimWeight(e.target.value)} />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Making ({isUae ? "AED" : "₹"}/g)</label>
                <Input type="number" className="tabular-nums" value={simMaking} onChange={(e) => setSimMaking(e.target.value)} />
              </div>
              <div>
                <label className="block font-medium text-slate-600 mb-1">Stone ({isUae ? "AED" : "₹"})</label>
                <Input type="number" className="tabular-nums" value={simStone} onChange={(e) => setSimStone(e.target.value)} />
              </div>
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200/80 bg-white tabular-nums">
              <div className="divide-y divide-slate-100">
                <div className="flex justify-between px-3.5 py-2.5 text-slate-700">
                  <span>Metal Value ({form.purityLabel} @ {curPrefix}{Number(activeRate).toLocaleString(isUae ? "en-AE" : "en-IN")}/g)</span>
                  <span className="font-semibold text-slate-900">{curPrefix}{Number(sim.metalValue).toLocaleString(isUae ? "en-AE" : "en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5 text-slate-700">
                  <span>Making + Stone</span>
                  <span className="font-semibold text-slate-900">{curPrefix}{(Number(sim.makingCharge) + Number(sim.stoneCharge)).toLocaleString(isUae ? "en-AE" : "en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
                <div className="flex justify-between px-3.5 py-2.5 text-slate-700">
                  <span>{taxLabel} ({defaultTaxPct}%)</span>
                  <span className="font-semibold text-slate-900">{curPrefix}{Number(sim.gstAmount).toLocaleString(isUae ? "en-AE" : "en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                </div>
              </div>
              <div className="flex justify-between items-center px-3.5 py-3 bg-indigo-50/75 border-t border-indigo-200/70 font-bold text-[#4338CA] text-sm">
                <span>Estimated Total</span>
                <span>{curPrefix}{Number(sim.totalAmount).toLocaleString(isUae ? "en-AE" : "en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Rate History</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto rounded-xl border border-slate-200/80">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Effective At</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Metal / Purity</th>
                  <th className="px-4 py-3 font-semibold text-right whitespace-nowrap">Rate ({isUae ? "AED" : "₹"}/g)</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Recorded By</th>
                  <th className="px-4 py-3 font-semibold whitespace-nowrap">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {history.map((h) => (
                  <tr key={h.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap tabular-nums">{new Date(h.effectiveAt).toLocaleString(isUae ? "en-AE" : "en-IN")}</td>
                    <td className="px-4 py-3 whitespace-nowrap"><Badge variant="gold">{h.purityLabel}</Badge></td>
                    <td className="px-4 py-3 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">{curPrefix}{Number(h.ratePerGram).toLocaleString(isUae ? "en-AE" : "en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="px-4 py-3 text-slate-700 whitespace-nowrap">{h.recordedBy}</td>
                    <td className="px-4 py-3 text-slate-500 min-w-[220px]">{h.notes || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
