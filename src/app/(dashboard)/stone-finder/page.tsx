"use client";

import { useEffect, useState } from "react";
import {
  Search,
  Sparkles,
  Clock,
  Share2,
  CheckCircle2,
  AlertTriangle,
  Unlock,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface FinderStone {
  id: string;
  stockNo: string;
  certificateNo: string | null;
  lab: string | null;
  stoneType: string;
  shape: string;
  carat: string;
  colour: string | null;
  clarity: string | null;
  cut: string | null;
  designStyles: string[];
  sellingPriceINR: string;
  isOnHold: boolean;
  holdCustomerName: string | null;
  holdCustomerPhone: string | null;
  holdRemainingMinutes: number;
}

export default function CustomerStoneFinderPage() {
  const [filters, setFilters] = useState({
    q: "",
    shape: "",
    colour: "",
    clarity: "",
    style: "",
    minCarat: "",
    maxCarat: "",
    minPrice: "",
    maxPrice: "",
  });
  const [matches, setMatches] = useState<FinderStone[]>([]);
  const [alternatives, setAlternatives] = useState<FinderStone[]>([]);
  const [totalAvailable, setTotalAvailable] = useState(0);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [holdStone, setHoldStone] = useState<FinderStone | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [consentGiven, setConsentGiven] = useState(false);
  const [saving, setSaving] = useState(false);

  async function search(nextFilters = filters) {
    setLoading(true);
    setErr("");
    try {
      const qs = new URLSearchParams();
      Object.entries(nextFilters).forEach(([k, v]) => {
        if (v.trim()) qs.set(k, v.trim());
      });
      const res = await fetch(`/api/stones/finder?${qs.toString()}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setErr(typeof j.error === "string" ? j.error : "Could not search stones.");
        return;
      }
      const data = await res.json();
      setMatches(data.matches || []);
      setAlternatives(data.alternatives || []);
      setTotalAvailable(data.totalAvailableCount ?? 0);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void search();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function buildWhatsAppUrl(s: FinderStone) {
    const phone = (s.holdCustomerPhone || "").replace(/\D/g, "");
    const lines = [
      `OrnaOS Certified Stone Details`,
      `Stock No: ${s.stockNo}`,
      s.certificateNo ? `Certificate (${s.lab || "Lab"}): ${s.certificateNo}` : "",
      `Specs: ${Number(s.carat).toFixed(3)} ct ${s.shape} ${[s.colour, s.clarity, s.cut].filter(Boolean).join(" / ")}`,
      `Price: ₹${Number(s.sellingPriceINR).toLocaleString("en-IN")}`,
      s.isOnHold ? `Hold Valid: ${s.holdRemainingMinutes} min remaining` : "Status: Available Now",
    ].filter(Boolean);
    const text = encodeURIComponent(lines.join("\n"));
    return phone ? `https://wa.me/${phone.length === 10 ? "91" + phone : phone}?text=${text}` : `https://wa.me/?text=${text}`;
  }

  async function submitHold(e: React.FormEvent) {
    e.preventDefault();
    if (!holdStone) return;
    setSaving(true);
    setMsg("");
    setErr("");
    try {
      const res = await fetch("/api/stones/finder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "HOLD_2H",
          stoneId: holdStone.id,
          customerName,
          customerPhone,
          consentGiven,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Could not hold stone.");
        return;
      }
      setMsg(`Placed ${holdStone.stockNo} on 2-hour hold for ${customerName}.`);
      setHoldStone(null);
      setCustomerName("");
      setCustomerPhone("");
      setConsentGiven(false);
      await search();
    } finally {
      setSaving(false);
    }
  }

  async function releaseHold(stone: FinderStone) {
    setSaving(true);
    try {
      const res = await fetch("/api/stones/finder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "RELEASE_HOLD", stoneId: stone.id }),
      });
      if (res.ok) {
        setMsg(`Released hold on ${stone.stockNo}.`);
        await search();
      }
    } finally {
      setSaving(false);
    }
  }

  function renderStoneCard(s: FinderStone, isAlternative = false) {
    return (
      <Card key={s.id} className={isAlternative ? "border-amber-200 bg-amber-50/20" : ""}>
        <CardContent className="p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="font-bold text-slate-900 text-sm">{s.stockNo}</p>
              <p className="text-[11px] text-slate-500">
                {s.certificateNo ? `${s.lab || "Lab"}: ${s.certificateNo}` : "Uncertified"}
              </p>
            </div>
            {s.isOnHold ? (
              <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-[10px]">
                <Clock className="h-3 w-3 mr-1" /> Hold {s.holdRemainingMinutes}m
              </Badge>
            ) : (
              <Badge className="bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]">
                Available
              </Badge>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 text-center rounded-lg bg-slate-50 p-2 text-[11px]">
            <div>
              <p className="text-slate-400">Carat</p>
              <p className="font-bold text-slate-900 tabular-nums">{Number(s.carat).toFixed(3)}</p>
            </div>
            <div>
              <p className="text-slate-400">Shape</p>
              <p className="font-semibold text-slate-800">{s.shape}</p>
            </div>
            <div>
              <p className="text-slate-400">Grade</p>
              <p className="font-semibold text-slate-800">{[s.colour, s.clarity].filter(Boolean).join("/") || "—"}</p>
            </div>
          </div>

          {s.designStyles.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {s.designStyles.map((ds) => (
                <span key={ds} className="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] text-[#4F46E5]">
                  {ds}
                </span>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between pt-1 border-t border-slate-100">
            <p className="text-base font-bold text-slate-900 tabular-nums">
              ₹{Number(s.sellingPriceINR).toLocaleString("en-IN")}
            </p>
            <div className="flex items-center gap-1.5">
              {s.isOnHold ? (
                <Button size="sm" variant="outline" className="h-7 text-[11px]" disabled={saving} onClick={() => releaseHold(s)}>
                  <Unlock className="h-3 w-3" /> Release
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-[11px]"
                  onClick={() => {
                    setHoldStone(s);
                    setConsentGiven(false);
                  }}
                >
                  <Clock className="h-3 w-3" /> 2h Hold
                </Button>
              )}
              <a
                href={buildWhatsAppUrl(s)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2.5 h-7 text-[11px] font-medium text-white hover:bg-emerald-700"
              >
                <Share2 className="h-3 w-3" /> WhatsApp
              </a>
            </div>
          </div>
          {s.isOnHold && s.holdCustomerName && (
            <p className="text-[10px] text-amber-700">Held for {s.holdCustomerName} ({s.holdCustomerPhone})</p>
          )}
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <Search className="h-5 w-5 text-[#4F46E5]" />
          Customer Stone Finder
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Strictly displays <span className="font-semibold text-emerald-700">IN_STOCK</span> stones only ({totalAvailable} live). Memo, karigar-held, sold, and lost stones are never shown.
        </p>
      </div>

      {msg && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{msg}</span>
        </div>
      )}
      {err && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Filter Available Stones</CardTitle>
          <CardDescription className="text-xs">Search by Stock No, Certificate, Shape, Carat, Colour, Clarity, Price or Design Style.</CardDescription>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void search();
            }}
            className="grid grid-cols-2 md:grid-cols-5 gap-2.5 text-xs"
          >
            <Input
              placeholder="Stock No or Cert #"
              value={filters.q}
              onChange={(e) => setFilters({ ...filters, q: e.target.value })}
            />
            <select
              className="h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
              value={filters.shape}
              onChange={(e) => setFilters({ ...filters, shape: e.target.value })}
            >
              <option value="">All Shapes</option>
              {["Round", "Princess", "Oval", "Emerald", "Pear", "Marquise", "Cushion", "Heart", "Radiant"].map((sh) => (
                <option key={sh} value={sh}>
                  {sh}
                </option>
              ))}
            </select>
            <Input placeholder="Colour (e.g. D, E)" value={filters.colour} onChange={(e) => setFilters({ ...filters, colour: e.target.value })} />
            <Input placeholder="Clarity (e.g. VVS1)" value={filters.clarity} onChange={(e) => setFilters({ ...filters, clarity: e.target.value })} />
            <Input placeholder="Design Style (Solitaire)" value={filters.style} onChange={(e) => setFilters({ ...filters, style: e.target.value })} />
            <Input type="number" step="0.01" placeholder="Min Carat" value={filters.minCarat} onChange={(e) => setFilters({ ...filters, minCarat: e.target.value })} />
            <Input type="number" step="0.01" placeholder="Max Carat" value={filters.maxCarat} onChange={(e) => setFilters({ ...filters, maxCarat: e.target.value })} />
            <Input type="number" placeholder="Min Price (₹)" value={filters.minPrice} onChange={(e) => setFilters({ ...filters, minPrice: e.target.value })} />
            <Input type="number" placeholder="Max Price (₹)" value={filters.maxPrice} onChange={(e) => setFilters({ ...filters, maxPrice: e.target.value })} />
            <div className="flex gap-1.5">
              <Button type="submit" size="sm" className="flex-1">
                Search
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const empty = { q: "", shape: "", colour: "", clarity: "", style: "", minCarat: "", maxCarat: "", minPrice: "", maxPrice: "" };
                  setFilters(empty);
                  void search(empty);
                }}
              >
                Reset
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {loading ? (
        <p className="text-xs text-slate-400 py-8 text-center">Searching live stone inventory...</p>
      ) : matches.length > 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {matches.map((s) => renderStoneCard(s, false))}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800">
            No exact matches found for your filters.
            {alternatives.length > 0 ? " Showing closest available IN_STOCK alternatives below:" : " Add stones in Stone Store to search live stock."}
          </div>
          {alternatives.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-[#C9A35C]" /> Closest Available Alternatives
              </p>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {alternatives.map((s) => renderStoneCard(s, true))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2-Hour Hold Modal */}
      <Dialog open={Boolean(holdStone)} onOpenChange={(o) => !o && setHoldStone(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Place 2-Hour Hold — {holdStone?.stockNo}</DialogTitle>
            <DialogDescription className="text-xs">
              Locks this stone for 2 hours and records explicit customer consent before sharing certificate details.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitHold} className="space-y-3 text-xs">
            <div>
              <label className="font-medium text-slate-700">Customer Name *</label>
              <Input required value={customerName} onChange={(e) => setCustomerName(e.target.value)} placeholder="Customer full name" />
            </div>
            <div>
              <label className="font-medium text-slate-700">WhatsApp / Phone Number *</label>
              <Input required value={customerPhone} onChange={(e) => setCustomerPhone(e.target.value)} placeholder="98XXXXXXXX" />
            </div>
            <label className="flex items-start gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={consentGiven}
                onChange={(e) => setConsentGiven(e.target.checked)}
                required
                className="mt-0.5"
              />
              <span className="text-[11px] text-slate-700">
                Customer consented to viewing/receiving certificate ({holdStone?.certificateNo || "stock"}) &amp; price details on WhatsApp.
              </span>
            </label>
            <Button type="submit" disabled={saving || !consentGiven} className="w-full">
              {saving ? "Holding..." : "Confirm 2-Hour Hold"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
