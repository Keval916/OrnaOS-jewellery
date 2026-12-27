"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  Search,
  Mic,
  MicOff,
  Gem,
  HeartHandshake,
  ScanLine,
  Sun,
  Volume2,
  MapPin,
  ArrowRight,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface BudgetProduct {
  id: string;
  code: string;
  barcodeValue: string;
  name: string;
  category: string;
  purityLabel: string;
  netWeightG: string;
  stockQty: number;
  locationTray: string;
  imageUrl: string | null;
  liveRatePerGram: number;
  metalValue: string;
  makingCharge: string;
  stoneCharge: string;
  gstAmount: string;
  gstPct: number;
  estimatedTotal: string;
  estimatedTotalNum: number;
  budgetRemaining: number;
}

interface WeddingItem {
  id: string;
  code: string;
  name: string;
  category: string;
  purityLabel: string;
  netWeightG: string;
  locationTray: string;
  imageUrl: string | null;
  estimatedTotal: number;
}

interface WeddingSlot {
  category: string;
  label: string;
  pct: number;
  targetAllocation: number;
  recommended: WeddingItem | null;
  options: WeddingItem[];
  exactCategoryFound: boolean;
}

interface ScanHit {
  type: string;
  typeLabel: string;
  id: string;
  code: string;
  title: string;
  subtitle: string;
  status: string;
  href: string;
  details: Record<string, string | number | null>;
}

interface BriefingData {
  lang: "en" | "gu" | "hi";
  generatedAt: string;
  greeting: string;
  metrics: {
    yesterdaySalesINR: number;
    yesterdayInvoices: number;
    dueTodayOrders: number;
    delayedJobs: number;
    overToleranceJobs: number;
    slowStockGrams: number;
    lowStockCount: number;
    pendingApprovals: number;
  };
  lines: Array<{ label: string; href: string }>;
  speechText: string;
}

const fmtINR = (v: number | string) =>
  `₹${Math.round(Number(v)).toLocaleString("en-IN")}`;

export default function SmartAssistantPage() {
  // Feature #1: AI Budget Finder
  const [queryText, setQueryText] = useState("₹80,000 ની અંદર મંગળસૂત્ર");
  const [budgetMax, setBudgetMax] = useState("80000");
  const [listening, setListening] = useState(false);
  const [finderLoading, setFinderLoading] = useState(false);
  const [finderData, setFinderData] = useState<{
    parsedIntent: { budgetMax: number; category: string | null; purityLabel: string | null; gstPct: number };
    stockStatus?: "MATCHED" | "OUT_OF_STOCK";
    statusMessage?: string;
    exactMatches: BudgetProduct[];
    alternatives: BudgetProduct[];
    slightlyAbove: BudgetProduct[];
    totalInStockChecked: number;
  } | null>(null);

  // Feature #4: Wedding Package Builder
  const [weddingBudget, setWeddingBudget] = useState("500000");
  const [weddingLoading, setWeddingLoading] = useState(false);
  const [weddingSlots, setWeddingSlots] = useState<WeddingSlot[]>([]);
  const [chosenMap, setChosenMap] = useState<Record<string, WeddingItem | null>>({});

  // Feature #22: Universal Scan Anything
  const [scanCode, setScanCode] = useState("");
  const [scanLoading, setScanLoading] = useState(false);
  const [scanHits, setScanHits] = useState<ScanHit[] | null>(null);
  const [scanError, setScanError] = useState("");

  // Feature #25: AI Owner Daily Briefing
  const [briefLang, setBriefLang] = useState<"en" | "gu" | "hi">("gu");
  const [briefing, setBriefing] = useState<BriefingData | null>(null);
  const [briefLoading, setBriefLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  async function runBudgetFinder(overrideQuery?: string) {
    setFinderLoading(true);
    try {
      const q = overrideQuery ?? queryText;
      const resp = await fetch("/api/showroom/budget-finder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          query: q,
        }),
      });
      if (resp.ok) {
        const d = await resp.json();
        setFinderData(d);
        if (d?.parsedIntent?.budgetMax) setBudgetMax(String(d.parsedIntent.budgetMax));
      }
    } finally {
      setFinderLoading(false);
    }
  }

  function startVoiceFinder() {
    const win = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void;
        onend: () => void;
        onerror: () => void;
        start: () => void;
      };
    };
    const SR = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SR) {
      alert("Voice search works in Chrome/Edge. You can type your budget query anytime.");
      return;
    }
    const rec = new SR();
    rec.lang = "gu-IN";
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      const txt = e.results[0]?.[0]?.transcript || "";
      if (txt) {
        setQueryText(txt);
        void runBudgetFinder(txt);
      }
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  }

  async function runWeddingBuilder() {
    setWeddingLoading(true);
    try {
      const resp = await fetch("/api/showroom/wedding-builder", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ totalBudget: Number(weddingBudget) || 500000 }),
      });
      if (resp.ok) {
        const d = await resp.json();
        const slots = (d.slots || []) as WeddingSlot[];
        setWeddingSlots(slots);
        const initial: Record<string, WeddingItem | null> = {};
        for (const s of slots) initial[s.category] = s.recommended;
        setChosenMap(initial);
      }
    } finally {
      setWeddingLoading(false);
    }
  }

  async function runUniversalScan(e?: React.FormEvent) {
    e?.preventDefault();
    if (!scanCode.trim()) return;
    setScanLoading(true);
    setScanError("");
    try {
      const resp = await fetch(`/api/universal-scan?code=${encodeURIComponent(scanCode.trim())}`);
      const d = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setScanError(d.error || "Scan lookup failed.");
        setScanHits([]);
      } else {
        setScanHits(d.results || []);
      }
    } finally {
      setScanLoading(false);
    }
  }

  async function loadBriefing(lang = briefLang) {
    setBriefLoading(true);
    try {
      const resp = await fetch(`/api/owner/briefing?lang=${lang}`);
      if (resp.ok) setBriefing(await resp.json());
    } finally {
      setBriefLoading(false);
    }
  }

  async function listenBriefing() {
    if (!briefing) return;
    if (speaking && audioRef.current) {
      audioRef.current.pause();
      setSpeaking(false);
      return;
    }
    setSpeaking(true);
    try {
      const resp = await fetch("/api/ai/voice/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: briefing.speechText, lang: briefLang }),
      });
      if (resp.ok && resp.headers.get("content-type")?.includes("audio")) {
        const blob = await resp.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audioRef.current = audio;
        audio.onended = () => setSpeaking(false);
        audio.onerror = () => setSpeaking(false);
        await audio.play();
        return;
      }
      // Browser fallback if TTS key unavailable
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        const u = new SpeechSynthesisUtterance(briefing.speechText);
        u.lang = briefLang === "gu" ? "gu-IN" : briefLang === "hi" ? "hi-IN" : "en-IN";
        u.onend = () => setSpeaking(false);
        window.speechSynthesis.speak(u);
      } else {
        setSpeaking(false);
      }
    } catch {
      setSpeaking(false);
    }
  }

  useEffect(() => {
    void loadBriefing(briefLang);
  }, [briefLang]);

  const weddingTotal = Object.values(chosenMap).reduce((sum, item) => sum + (item?.estimatedTotal ?? 0), 0);
  const wBudgetNum = Number(weddingBudget) || 500000;
  const weddingRemaining = wBudgetNum - weddingTotal;

  return (
    <div className="space-y-6 animate-soft-in">
      {/* Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
                Smart AI Assistant Hub
              </h1>
              <Badge variant="gold">Phase 1 Flagship</Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              AI Budget Finder, Wedding Package Builder, Universal &ldquo;Scan Anything&rdquo; Scanner &amp; Owner Daily Voice Briefing.
            </p>
          </div>
        </div>
      </div>

      <Tabs defaultValue="budget" className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1 flex flex-wrap h-auto gap-1">
          <TabsTrigger value="budget">
            <Gem className="h-3.5 w-3.5" /> AI Budget Finder
          </TabsTrigger>
          <TabsTrigger value="wedding">
            <HeartHandshake className="h-3.5 w-3.5" /> Wedding Package Builder
          </TabsTrigger>
          <TabsTrigger value="scan">
            <ScanLine className="h-3.5 w-3.5" /> Scan Anything (9 Types)
          </TabsTrigger>
          <TabsTrigger value="briefing">
            <Sun className="h-3.5 w-3.5" /> Owner Daily Briefing
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: #1 AI Budget-Based Jewellery Finder */}
        <TabsContent value="budget" className="space-y-4">
          <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
            <CardHeader>
              <CardTitle>AI Budget-Based Jewellery Finder</CardTitle>
              <CardDescription>
                Speak or type in Gujarati, Hindi or English — e.g. &ldquo;મારે ₹80,000 ની અંદર મંગળસૂત્ર જોઈએ છે&rdquo; or &ldquo;under 50000 22k ring&rdquo;.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-2">
                <Input
                  value={queryText}
                  onChange={(e) => setQueryText(e.target.value)}
                  placeholder="Type budget & jewellery item..."
                  className="flex-1 min-w-[240px]"
                />
                <Input
                  type="number"
                  value={budgetMax}
                  onChange={(e) => setBudgetMax(e.target.value)}
                  placeholder="Max ₹"
                  className="w-36 tabular-nums"
                />
                <Button type="button" variant={listening ? "destructive" : "outline"} onClick={startVoiceFinder}>
                  {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-[#4F46E5]" />}
                  {listening ? "Listening..." : "Speak (GU/HI/EN)"}
                </Button>
                <Button onClick={() => void runBudgetFinder()} disabled={finderLoading}>
                  <Search className="h-3.5 w-3.5" /> {finderLoading ? "Finding..." : "Find Designs"}
                </Button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  "મારે ₹80,000 ની અંદર મંગળસૂત્ર જોઈએ છે",
                  "Under 50000 22K Ladies Ring",
                  "1.5 lakh necklace",
                  "Under 40000 Earring",
                ].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => {
                      setQueryText(sample);
                      void runBudgetFinder(sample);
                    }}
                    className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>

          {finderData && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Badge variant="default">Budget ≤ {fmtINR(finderData.parsedIntent.budgetMax)}</Badge>
                {finderData.parsedIntent.category && <Badge variant="gold">Category: {finderData.parsedIntent.category}</Badge>}
                {finderData.parsedIntent.purityLabel && <Badge variant="secondary">{finderData.parsedIntent.purityLabel}</Badge>}
                <Badge variant="success">{finderData.exactMatches.length} exact match(es)</Badge>
                <span className="text-slate-500">Checked {finderData.totalInStockChecked} in-stock item(s) • incl. {finderData.parsedIntent.gstPct}% GST</span>
              </div>

              {finderData.exactMatches.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {finderData.exactMatches.map((p) => (
                    <Card key={p.id} className="overflow-hidden border-t-[3px] border-t-emerald-500">
                      <CardContent className="p-4 space-y-2.5 text-xs">
                        <div className="flex justify-between items-start gap-2">
                          <div>
                            <p className="font-bold text-slate-900">{p.name}</p>
                            <p className="text-[11px] text-slate-500 font-mono">{p.code} • {p.purityLabel}</p>
                          </div>
                          <Badge variant="success">Match</Badge>
                        </div>
                        <div className="rounded-xl bg-slate-50 border border-slate-100 p-2.5 space-y-1 tabular-nums">
                          <div className="flex justify-between"><span className="text-slate-500">Net Weight</span><b>{Number(p.netWeightG).toFixed(3)} g</b></div>
                          <div className="flex justify-between"><span className="text-slate-500">Live Rate</span><span>{fmtINR(p.liveRatePerGram)}/g</span></div>
                          <div className="flex justify-between"><span className="text-slate-500">Making + GST</span><span>{fmtINR(Number(p.makingCharge) + Number(p.gstAmount))}</span></div>
                          <div className="flex justify-between border-t border-slate-200 pt-1 text-sm font-extrabold text-[#4338CA]">
                            <span>Est. Total</span><span>{fmtINR(p.estimatedTotal)}</span>
                          </div>
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="inline-flex items-center gap-1 font-semibold text-[#9A7127]">
                            <MapPin className="h-3.5 w-3.5" /> {p.locationTray}
                          </span>
                          <Link href="/showroom/pos" className="font-semibold text-[#4338CA] hover:underline">
                            Open in POS →
                          </Link>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              ) : (
                <Card className="border-amber-200 bg-amber-50/50">
                  <CardContent className="p-6 text-center space-y-1.5">
                    <AlertTriangle className="h-6 w-6 text-amber-600 mx-auto" />
                    <p className="text-sm font-bold text-slate-900">
                      No Stock Available
                    </p>
                    <p className="text-xs text-slate-600">
                      {finderData.statusMessage ||
                        `No ${finderData.parsedIntent.category || "matching jewellery"} available in stock under ${fmtINR(finderData.parsedIntent.budgetMax)}.`}
                    </p>
                  </CardContent>
                </Card>
              )}

              {finderData.slightlyAbove.length > 0 && (
                <Card className="overflow-hidden border-t-[3px] border-t-amber-500">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">
                      Same Category ({finderData.parsedIntent.category || "Item"}) Slightly Above Budget
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr>
                          <th className="text-left">Item</th>
                          <th className="text-left">Purity</th>
                          <th className="text-right">Net Wt</th>
                          <th className="text-right">Est. Total (incl. GST)</th>
                          <th className="text-left">Tray / Counter</th>
                        </tr>
                      </thead>
                      <tbody>
                        {finderData.slightlyAbove.map((a) => (
                          <tr key={a.id}>
                            <td className="font-semibold text-slate-900">{a.name} <span className="text-[10px] font-mono text-slate-400">({a.code})</span></td>
                            <td><Badge variant="gold">{a.purityLabel}</Badge></td>
                            <td className="text-right tabular-nums">{Number(a.netWeightG).toFixed(3)} g</td>
                            <td className="text-right font-bold tabular-nums text-amber-700">{fmtINR(a.estimatedTotal)}</td>
                            <td className="text-[#9A7127] font-medium">{a.locationTray}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}

              {finderData.alternatives.length > 0 && (
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Alternatives Within Your Budget</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr>
                          <th className="text-left">Item</th>
                          <th className="text-left">Category</th>
                          <th className="text-right">Net Wt</th>
                          <th className="text-right">Est. Total (incl. GST)</th>
                          <th className="text-left">Tray / Counter</th>
                        </tr>
                      </thead>
                      <tbody>
                        {finderData.alternatives.map((a) => (
                          <tr key={a.id}>
                            <td className="font-semibold text-slate-900">{a.name} <span className="text-[10px] font-mono text-slate-400">({a.code})</span></td>
                            <td><Badge variant="secondary">{a.category}</Badge></td>
                            <td className="text-right tabular-nums">{Number(a.netWeightG).toFixed(3)} g</td>
                            <td className="text-right font-bold tabular-nums text-[#4338CA]">{fmtINR(a.estimatedTotal)}</td>
                            <td className="text-[#9A7127] font-medium">{a.locationTray}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: #4 Wedding Jewellery Package Builder */}
        <TabsContent value="wedding" className="space-y-4">
          <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53]">
            <CardHeader>
              <CardTitle>Wedding Jewellery Package Builder</CardTitle>
              <CardDescription>
                Enter the total wedding budget — OrnaOS builds a balanced bridal combination from live stock and lets you swap any item while staying within budget.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-wrap items-center gap-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-700">Wedding Budget (₹):</span>
                <Input type="number" value={weddingBudget} onChange={(e) => setWeddingBudget(e.target.value)} className="w-44 tabular-nums font-bold" />
              </div>
              <Button onClick={() => void runWeddingBuilder()} disabled={weddingLoading}>
                <Sparkles className="h-3.5 w-3.5" /> {weddingLoading ? "Building..." : "Build Bridal Package"}
              </Button>
              {weddingSlots.length > 0 && (
                <div className="ml-auto flex flex-wrap items-center gap-2">
                  <Badge variant="gold">Package Total: {fmtINR(weddingTotal)}</Badge>
                  <Badge variant={weddingRemaining >= 0 ? "success" : "destructive"}>
                    {weddingRemaining >= 0 ? `Saves ${fmtINR(weddingRemaining)}` : `Over by ${fmtINR(Math.abs(weddingRemaining))}`}
                  </Badge>
                </div>
              )}
            </CardContent>
          </Card>

          {weddingSlots.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {weddingSlots.map((slot) => {
                const activeItem = chosenMap[slot.category];
                return (
                  <Card key={slot.category} className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
                    <CardHeader className="pb-2">
                      <div className="flex items-center justify-between gap-2">
                        <CardTitle className="text-sm">{slot.label}</CardTitle>
                        <Badge variant="gold">{slot.pct}% • Target {fmtINR(slot.targetAllocation)}</Badge>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3 text-xs">
                      {activeItem ? (
                        <div className="rounded-xl bg-indigo-50/60 border border-indigo-200/70 p-3 space-y-1">
                          <p className="font-bold text-slate-900">{activeItem.name}</p>
                          <p className="text-[11px] text-slate-600">{activeItem.code} • {activeItem.purityLabel} • {Number(activeItem.netWeightG).toFixed(3)} g</p>
                          <div className="flex justify-between items-center pt-1">
                            <span className="text-[#9A7127] font-medium flex items-center gap-1"><MapPin className="h-3 w-3" /> {activeItem.locationTray}</span>
                            <span className="text-sm font-extrabold text-[#4338CA] tabular-nums">{fmtINR(activeItem.estimatedTotal)}</span>
                          </div>
                        </div>
                      ) : (
                        <p className="text-slate-400 italic">No stock available for this slot.</p>
                      )}
                      {slot.options.length > 1 && (
                        <div>
                          <label className="block text-[10.5px] font-semibold text-slate-500 mb-1">Swap Design:</label>
                          <select
                            className="h-9 w-full rounded-xl border border-slate-200 bg-white px-2.5 text-xs"
                            value={activeItem?.id || ""}
                            onChange={(e) => {
                              const targetId = e.target.value;
                              const usedElsewhere = Object.entries(chosenMap).some(
                                ([cat, item]) => cat !== slot.category && item?.id === targetId,
                              );
                              if (usedElsewhere) return;
                              const found = slot.options.find((o) => o.id === targetId) || null;
                              setChosenMap((prev) => ({ ...prev, [slot.category]: found }));
                            }}
                          >
                            {slot.options.map((opt) => {
                              const usedElsewhere = Object.entries(chosenMap).some(
                                ([cat, item]) => cat !== slot.category && item?.id === opt.id,
                              );
                              return (
                                <option key={opt.id} value={opt.id} disabled={usedElsewhere}>
                                  {opt.name} — {fmtINR(opt.estimatedTotal)} ({Number(opt.netWeightG).toFixed(2)}g){usedElsewhere ? " [Already in package]" : ""}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* TAB 3: #22 Universal "Scan Anything" Scanner */}
        <TabsContent value="scan" className="space-y-4">
          <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5]">
            <CardHeader>
              <CardTitle>Scan Anything — Universal Scanner</CardTitle>
              <CardDescription>
                One box for all 9 QR/Barcode types: Jewellery, Job Card, Karigar, Customer, Repair, Gold Packet, Tray, Stone Packet &amp; Invoice (permission-scoped).
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <form onSubmit={(e) => void runUniversalScan(e)} className="flex flex-wrap gap-2">
                <Input
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  placeholder="Scan barcode / QR or type SKU, Job Card #, Karigar code, phone, stone #, invoice #..."
                  className="flex-1 min-w-[260px] font-mono"
                />
                <Button type="submit" disabled={scanLoading}>
                  <ScanLine className="h-3.5 w-3.5" /> {scanLoading ? "Scanning..." : "Lookup"}
                </Button>
              </form>
              {scanError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-red-700 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" /> {scanError}
                </div>
              )}
              {scanHits && scanHits.length === 0 && (
                <p className="text-slate-500 py-4 text-center">No matching record found for &ldquo;{scanCode}&rdquo;.</p>
              )}
              {scanHits && scanHits.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                  {scanHits.map((hit) => (
                    <Link
                      key={`${hit.type}-${hit.id}`}
                      href={hit.href}
                      className="group rounded-2xl border border-slate-200/90 bg-white p-4 flex items-center justify-between gap-3 hover:border-indigo-300 hover:shadow-md transition-all"
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <Badge variant="gold">{hit.typeLabel}</Badge>
                          <span className="font-mono font-bold text-[#4338CA] text-xs">{hit.code}</span>
                        </div>
                        <p className="font-bold text-slate-900 truncate">{hit.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{hit.subtitle}</p>
                      </div>
                      <div className="text-right shrink-0 space-y-1">
                        <Badge variant="secondary">{hit.status}</Badge>
                        <p className="text-[10.5px] font-semibold text-[#4338CA] flex items-center justify-end gap-1">
                          Open <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* TAB 4: #25 AI Owner's Daily Business Briefing */}
        <TabsContent value="briefing" className="space-y-4">
          <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53]">
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sun className="h-4 w-4 text-[#C89F53]" /> AI Owner&apos;s Daily Business Briefing
                </CardTitle>
                <CardDescription>Live clickable summary — listen in Gujarati, Hindi or English.</CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 text-xs">
                  {(["en", "gu", "hi"] as const).map((l) => (
                    <button
                      key={l}
                      type="button"
                      onClick={() => setBriefLang(l)}
                      className={`rounded-md px-2.5 py-1 font-semibold cursor-pointer ${
                        briefLang === l ? "bg-white text-[#4338CA] shadow-2xs" : "text-slate-600"
                      }`}
                    >
                      {l === "en" ? "EN" : l === "gu" ? "ગુજ" : "हिं"}
                    </button>
                  ))}
                </div>
                <Button size="sm" variant="outline" onClick={() => void loadBriefing(briefLang)} disabled={briefLoading}>
                  <RefreshCw className={`h-3.5 w-3.5 ${briefLoading ? "animate-spin" : ""}`} /> Refresh
                </Button>
                <Button size="sm" onClick={() => void listenBriefing()} disabled={!briefing}>
                  <Volume2 className="h-3.5 w-3.5" /> {speaking ? "Stop Audio" : "Listen Briefing"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {briefing ? (
                <>
                  <p className="text-base font-bold text-slate-900">{briefing.greeting}</p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {briefing.lines.map((line, i) => (
                      <Link
                        key={i}
                        href={line.href}
                        className="group flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 px-4 py-3 hover:border-indigo-300 hover:bg-indigo-50/40 transition-all"
                      >
                        <span className="flex items-center gap-2.5 text-slate-800 font-medium">
                          <CheckCircle2 className="h-4 w-4 text-[#4F46E5] shrink-0" />
                          {line.label}
                        </span>
                        <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-[#4F46E5] group-hover:translate-x-0.5 transition-all shrink-0" />
                      </Link>
                    ))}
                  </div>
                </>
              ) : (
                <p className="text-slate-400 py-6 text-center">Generating daily briefing...</p>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
