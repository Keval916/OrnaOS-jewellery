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
  gold18kPerGram: number | null;
  gold14kPerGram: number | null;
  silverPerGram: number | null;
  xauUsdSpot: number | null;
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
        setSyncMsg(`Applied ${data.appliedCount} Ahmedabad live rate(s) to store pricing!`);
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
      { purityLabel: "24K (999)", ratePerGram: r24 },
      { purityLabel: "22K (916)", ratePerGram: Math.round((r24 * 91.6) / 99.9) },
      { purityLabel: "18K (750)", ratePerGram: Math.round((r24 * 75.0) / 99.9) },
      { purityLabel: "14K (585)", ratePerGram: Math.round((r24 * 58.5) / 99.9) },
    ];
    for (const d of derived) {
      await fetch("/api/rates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          metalType: "GOLD",
          purityLabel: d.purityLabel,
          ratePerGram: d.ratePerGram,
          notes: `Synced from 24K rate ₹${r24}/g`,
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
    gstPct: 3,
  });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-[#C9A35C]" />
          Gold &amp; Silver Rate Management (Ahmedabad Live Sync)
        </h1>
        <p className="text-xs text-slate-500">
          Fetch live Ahmedabad bullion rates or maintain store rates manually. All POS, Catalogue, Old Gold &amp; Manufacturing calculations update immediately.
        </p>
      </div>

      {/* Live Ahmedabad Bullion Reference Card */}
      <Card className="border-[#C9A35C]/40 bg-amber-50/20">
        <CardContent className="p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-xs">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Badge variant="gold">Ahmedabad Live Bullion Reference</Badge>
              {liveFeed?.ok ? (
                <Badge variant="success">Live Feed Connected</Badge>
              ) : (
                <Badge variant="secondary">Checking / Offline</Badge>
              )}
              {liveFeed?.xauUsdSpot && (
                <span className="text-[11px] text-slate-500">Spot XAU: ${liveFeed.xauUsdSpot}/oz</span>
              )}
            </div>
            {liveFeed?.ok ? (
              <p className="text-slate-700 tabular-nums">
                24K: <b>₹{liveFeed.gold24kPerGram?.toLocaleString("en-IN")}/g</b> • 22K:{" "}
                <b>₹{liveFeed.gold22kPerGram?.toLocaleString("en-IN")}/g</b> • 18K:{" "}
                <b>₹{liveFeed.gold18kPerGram?.toLocaleString("en-IN")}/g</b>
                {liveFeed.silverPerGram ? (
                  <>
                    {" "}
                    • Silver 999: <b>₹{liveFeed.silverPerGram}/g</b>
                  </>
                ) : null}{" "}
                <span className="text-slate-400">({liveFeed.source})</span>
              </p>
            ) : (
              <p className="text-slate-500">{syncMsg || "Click Fetch Live to check Ahmedabad market rates."}</p>
            )}
            {syncMsg && liveFeed?.ok && <p className="text-emerald-700 font-medium">{syncMsg}</p>}
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <Button size="sm" variant="outline" onClick={fetchAhmedabadPreview} disabled={syncingLive}>
              <RefreshCw className={`h-3.5 w-3.5 ${syncingLive ? "animate-spin" : ""}`} /> Refresh Live
            </Button>
            <Button size="sm" variant="gold" onClick={applyAhmedabadLive} disabled={syncingLive}>
              Apply Ahmedabad Live Rates to Store
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {latest.map((r) => (
          <Card key={r.id}>
            <CardContent className="p-3.5 text-xs">
              <Badge variant="gold">{r.purityLabel}</Badge>
              <p className="mt-2 text-lg font-bold text-slate-900 tabular-nums">
                ₹{Number(r.ratePerGram).toLocaleString("en-IN")}
              </p>
              <p className="text-[11px] text-slate-400">per gram</p>
            </CardContent>
          </Card>
        ))}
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
                  <label className="font-medium text-slate-700">Metal</label>
                  <select
                    value={form.metalType}
                    onChange={(e) => setForm({ ...form, metalType: e.target.value as "GOLD" | "SILVER" | "PLATINUM" })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5"
                  >
                    <option value="GOLD">Gold</option>
                    <option value="SILVER">Silver</option>
                    <option value="PLATINUM">Platinum</option>
                  </select>
                </div>
                <div>
                  <label className="font-medium text-slate-700">Purity</label>
                  <select
                    value={form.purityLabel}
                    onChange={(e) => setForm({ ...form, purityLabel: e.target.value })}
                    className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5"
                  >
                    {["24K (999)", "22K (916)", "18K (750)", "14K (585)", "Silver 999", "Silver 925"].map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="font-medium text-slate-700">Rate per Gram (₹)</label>
                  <Input
                    type="number"
                    step="0.01"
                    value={form.ratePerGram}
                    onChange={(e) => setForm({ ...form, ratePerGram: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Notes</label>
                  <Input
                    value={form.notes}
                    onChange={(e) => setForm({ ...form, notes: e.target.value })}
                    placeholder="Morning IBJA board rate"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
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
              <Calculator className="h-4 w-4 text-[#4F46E5]" />
              Weight &amp; Purity Price Simulator
            </CardTitle>
            <CardDescription>Exact Decimal.js breakdown for customer quotation</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-xs">
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="text-slate-600">Net Wt (g)</label>
                <Input type="number" step="0.001" value={simWeight} onChange={(e) => setSimWeight(e.target.value)} />
              </div>
              <div>
                <label className="text-slate-600">Making (₹/g)</label>
                <Input type="number" value={simMaking} onChange={(e) => setSimMaking(e.target.value)} />
              </div>
              <div>
                <label className="text-slate-600">Stone (₹)</label>
                <Input type="number" value={simStone} onChange={(e) => setSimStone(e.target.value)} />
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 p-3 space-y-1 tabular-nums">
              <div className="flex justify-between">
                <span>Metal Value ({form.purityLabel} @ ₹{activeRate}/g)</span>
                <span>₹{sim.metalValue}</span>
              </div>
              <div className="flex justify-between">
                <span>Making + Stone</span>
                <span>₹{(Number(sim.makingCharge) + Number(sim.stoneCharge)).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>GST (3%)</span>
                <span>₹{sim.gstAmount}</span>
              </div>
              <div className="flex justify-between font-bold text-[#4F46E5] border-t border-slate-200 pt-1">
                <span>Estimated Total</span>
                <span>₹{sim.totalAmount}</span>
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
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="py-2">Effective At</th>
                  <th className="py-2">Metal / Purity</th>
                  <th className="py-2 text-right">Rate (₹/g)</th>
                  <th className="py-2">Recorded By</th>
                  <th className="py-2">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-2 text-slate-500">{new Date(h.effectiveAt).toLocaleString("en-IN")}</td>
                    <td className="py-2 font-medium">{h.purityLabel}</td>
                    <td className="py-2 text-right font-semibold tabular-nums">₹{Number(h.ratePerGram).toFixed(2)}</td>
                    <td className="py-2">{h.recordedBy}</td>
                    <td className="py-2 text-slate-500">{h.notes || "—"}</td>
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
