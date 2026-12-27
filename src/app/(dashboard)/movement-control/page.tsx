"use client";

import { useEffect, useState } from "react";
import {
  ShieldCheck,
  QrCode,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  ArrowLeftRight,
  Clock,
  Activity,
  Sparkles,
  Lock,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface OverviewData {
  readiness: {
    cleanCloseAllowed: boolean;
    provisionalCloseAllowed: boolean;
    blockers: string[];
    openObligations: Array<{
      id: string;
      obligationKind: string;
      accountableRef: string;
      destinationRef: string | null;
      status: string;
      searchHint: string | null;
      gujaratiHint: string | null;
      entity: { permanentCode: string; displayName: string };
    }>;
    swapIncidents: Array<{ id: string; trayCode: string; status: string; missingIds: string[]; extraIds: string[] }>;
    offlineStations: Array<{ id: string; stationCode: string; deviceId: string; status: string; unsyncedCount: number; missingSeqCount: number }>;
    openTransfers: number;
  };
  coverage: {
    totalEntities: number;
    totalContainers: number;
    unknownPurityCount: number;
    offlineStations: number;
    unsyncedObservations: number;
    missingSequenceCount: number;
    denominatorNote: string;
  };
  stations: Array<{ id: string; stationCode: string; deviceId: string; deviceKind: string; status: string; failedReadings: number; unsyncedCount: number; missingSeqCount: number; lastGoodAt: string }>;
}

interface ScanResult {
  found: boolean;
  mode: "KNOWN_THEN" | "CORRECTED_NOW";
  entity?: {
    permanentCode: string;
    displayName: string;
    entityKind: string;
    granularity: string;
    ownershipType: string;
    custodianName: string | null;
    location: { code: string; name: string; kind: string; isSealed: boolean } | null;
    reservationState: string;
    qualityHoldState: string;
    commercialStatus: string;
    paymentState: string;
    qtyOnHand: string;
    unit: string;
    grossWeightG: string;
    netMetalWeightG: string;
    stoneWeightG: string;
    purityPpt: string | null;
    purityVerified: boolean;
    fineWeightG: string | null;
    version: number;
    lastVerifiedAt: string | null;
    lastVerificationMethod: string | null;
  };
  openObligations?: Array<{ id: string; obligationKind: string; searchHint: string | null; gujaratiHint: string | null }>;
  timeline?: Array<{
    sequenceNo: number;
    eventKind: string;
    postedAt: string;
    isObservationOnly: boolean;
    qtyDelta: string;
    lineStatus: string;
    reason?: string | null;
    actorName?: string;
  }>;
}

export default function MovementControlPage() {
  const [overview, setOverview] = useState<OverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // One-Scan
  const [scanCode, setScanCode] = useState("");
  const [timelineMode, setTimelineMode] = useState<"KNOWN_THEN" | "CORRECTED_NOW">("CORRECTED_NOW");
  const [customerSafe, setCustomerSafe] = useState(false);
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanErr, setScanErr] = useState<string | null>(null);

  // Tray swap check
  const [trayAExpected, setTrayAExpected] = useState("A1,A2");
  const [trayAObserved, setTrayAObserved] = useState("A1,B2");
  const [trayBExpected, setTrayBExpected] = useState("B1,B2");
  const [trayBObserved, setTrayBObserved] = useState("B1,A2");
  const [trayRuns, setTrayRuns] = useState<Array<{ trayCode: string; status: string; countMatches: boolean; swapDetected: boolean; missingIds: string[]; extraIds: string[]; crossTraySwapMatches: Array<{ id: string; foundInTray: string }> }>>([]);

  // Section 7 quick workbench
  const [promiseText, setPromiseText] = useState("Less than 20g bridal mangalsutra");
  const [promiseWt, setPromiseWt] = useState("20.0");
  const [s7Output, setS7Output] = useState<string | null>(null);

  async function loadOverview() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/movement/journal");
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setError(j.error || "Unable to load Movement Control overview (ensure migration is applied).");
        return;
      }
      setOverview(await res.json());
    } catch {
      setError("Network error while loading Movement Control.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
  }, []);

  async function runScan() {
    if (!scanCode.trim()) return;
    setScanErr(null);
    const res = await fetch(`/api/movement/journal?scan=${encodeURIComponent(scanCode.trim())}&mode=${timelineMode}&customerSafe=${customerSafe}`);
    const j = await res.json();
    if (!res.ok) {
      setScanResult(null);
      setScanErr(j.message || j.error || "Item not found.");
      return;
    }
    setScanResult(j);
  }

  async function runTraySwapCheck() {
    const split = (s: string) => s.split(",").map((x) => x.trim()).filter(Boolean);
    const res = await fetch("/api/movement/journal", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "RECONCILE_TRAYS",
        phase: "CLOSE",
        trays: [
          { trayCode: "TRAY-A", expectedIds: split(trayAExpected), observedIds: split(trayAObserved), expectedWeightG: 20, observedWeightG: 20 },
          { trayCode: "TRAY-B", expectedIds: split(trayBExpected), observedIds: split(trayBObserved), expectedWeightG: 20, observedWeightG: 20 },
        ],
      }),
    });
    const j = await res.json();
    if (res.ok) {
      setTrayRuns(j.runs || []);
      loadOverview();
    } else {
      setError(j.error || "Tray check failed");
    }
  }

  async function runPromiseCheck() {
    const res = await fetch("/api/movement/section7", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "PROMISE_CHECK",
        title: `Promise Check: ${promiseText.slice(0, 40)}`,
        promiseText,
        actualWeightG: Number(promiseWt) || 0,
      }),
    });
    const j = await res.json();
    setS7Output(JSON.stringify(j.decision ?? j, null, 2));
  }

  return (
    <div className="space-y-6 p-4 md:p-6">
      <div className="flex flex-wrap justify-between items-center gap-3">
        <div>
          <h1 className="flex items-center gap-2 font-bold text-slate-900 text-2xl">
            <ShieldCheck className="w-6 h-6 text-[#4F46E5]" />
            Movement Control & Custody Journal
          </h1>
          <p className="text-slate-600 text-sm">
            Append-only piece, container & fine-metal ledger • Swap detection • Closing gate • Offline-safe Section 7 tools
          </p>
        </div>
        <Button variant="outline" onClick={loadOverview} disabled={loading}>
          <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {error && (
        <Card className="border-amber-300 bg-amber-50">
          <CardContent className="flex items-center gap-2 p-4 text-amber-900 text-sm">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </CardContent>
        </Card>
      )}

      {/* KPI Strip */}
      <div className="gap-4 grid grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Tracked Entities</CardDescription>
            <CardTitle className="text-2xl">{overview?.coverage.totalEntities ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Open Obligations</CardDescription>
            <CardTitle className="text-2xl text-amber-700">{overview?.readiness.openObligations.length ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Unknown Purity Lots</CardDescription>
            <CardTitle className="text-2xl">{overview?.coverage.unknownPurityCount ?? 0}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardDescription>Clean Close Status</CardDescription>
            <CardTitle className="flex items-center gap-1.5 text-lg">
              {overview?.readiness.cleanCloseAllowed ? (
                <><CheckCircle2 className="w-5 h-5 text-emerald-600" /> READY</>
              ) : (
                <><Lock className="w-5 h-5 text-rose-600" /> BLOCKED</>
              )}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <Tabs defaultValue="scan" className="space-y-4">
        <TabsList className="flex flex-wrap gap-1">
          <TabsTrigger value="scan"><QrCode className="w-4 h-4 mr-1.5" />One-Scan Timeline</TabsTrigger>
          <TabsTrigger value="swap"><ArrowLeftRight className="w-4 h-4 mr-1.5" />Tray Swap Check</TabsTrigger>
          <TabsTrigger value="close"><AlertTriangle className="w-4 h-4 mr-1.5" />Obligations & Close</TabsTrigger>
          <TabsTrigger value="coverage"><Activity className="w-4 h-4 mr-1.5" />Capture Coverage</TabsTrigger>
          <TabsTrigger value="section7"><Sparkles className="w-4 h-4 mr-1.5" />Section 7 Workbench</TabsTrigger>
        </TabsList>

        <TabsContent value="scan" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>One-Scan Identity & Timeline</CardTitle>
              <CardDescription>Scan a permanent piece ID, barcode, RFID EPC, or SKU to inspect ownership, custody, purity basis, obligations, and history.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <Input
                  placeholder="Enter permanent ID / Barcode / RFID EPC..."
                  value={scanCode}
                  onChange={(e) => setScanCode(e.target.value)}
                  className="max-w-sm"
                />
                <Button onClick={runScan} className="bg-[#4F46E5] hover:bg-[#4338CA] text-white">Scan & Inspect</Button>
                <Button
                  variant={timelineMode === "KNOWN_THEN" ? "default" : "outline"}
                  onClick={() => setTimelineMode(timelineMode === "KNOWN_THEN" ? "CORRECTED_NOW" : "KNOWN_THEN")}
                >
                  <Clock className="w-4 h-4 mr-1.5" />
                  {timelineMode === "KNOWN_THEN" ? "Mode: Known Then" : "Mode: Corrected Now"}
                </Button>
                <Button variant={customerSafe ? "default" : "outline"} onClick={() => setCustomerSafe((v) => !v)}>
                  {customerSafe ? "Customer-Safe Copy" : "Internal View"}
                </Button>
              </div>
              {scanErr && <p className="text-rose-600 text-sm">{scanErr}</p>}
              {scanResult?.entity && (
                <div className="space-y-3 border border-slate-200 rounded-xl p-4 bg-slate-50/70">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-slate-900">{scanResult.entity.displayName}</span>
                    <Badge variant="secondary">{scanResult.entity.permanentCode}</Badge>
                    <Badge>{scanResult.entity.commercialStatus}</Badge>
                    <Badge variant="secondary">Owner: {scanResult.entity.ownershipType}</Badge>
                    <Badge variant="warning">Hold: {scanResult.entity.qualityHoldState}</Badge>
                  </div>
                  <p className="text-slate-600 text-xs">
                    Location: <strong>{scanResult.entity.location?.name ?? "Unassigned"}</strong> • Custodian: <strong>{scanResult.entity.custodianName ?? "None"}</strong> • Fine Wt: <strong>{scanResult.entity.fineWeightG ?? "PENDING (unverified purity)"}</strong> • Version: v{scanResult.entity.version}
                  </p>
                  {scanResult.openObligations && scanResult.openObligations.length > 0 && (
                    <div className="space-y-1 bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-900 text-xs">
                      {scanResult.openObligations.map((ob) => (
                        <p key={ob.id}><strong>[OPEN]</strong> {ob.gujaratiHint || ob.searchHint}</p>
                      ))}
                    </div>
                  )}
                  <div className="space-y-1 text-xs">
                    {(scanResult.timeline ?? []).map((ev) => (
                      <div key={ev.sequenceNo} className="flex flex-wrap justify-between gap-2 bg-white border border-slate-200 rounded-lg px-3 py-2">
                        <span><strong>#{ev.sequenceNo}</strong> {ev.eventKind} {ev.isObservationOnly ? "[OBSERVED]" : "[VERIFIED]"}</span>
                        <span className="text-slate-500">Δ {ev.qtyDelta} • {ev.lineStatus} {ev.reason ? `• ${ev.reason}` : ""}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="swap" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Equal-Count Tray Swap Detector (T01)</CardTitle>
              <CardDescription>Bidirectional ID-set check catches mutually swapped items even when counts and total weights match.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="gap-4 grid md:grid-cols-2">
                <div className="space-y-2">
                  <p className="font-semibold text-sm">Tray A</p>
                  <Input value={trayAExpected} onChange={(e) => setTrayAExpected(e.target.value)} placeholder="Expected IDs (comma separated)" />
                  <Input value={trayAObserved} onChange={(e) => setTrayAObserved(e.target.value)} placeholder="Observed IDs (comma separated)" />
                </div>
                <div className="space-y-2">
                  <p className="font-semibold text-sm">Tray B</p>
                  <Input value={trayBExpected} onChange={(e) => setTrayBExpected(e.target.value)} placeholder="Expected IDs (comma separated)" />
                  <Input value={trayBObserved} onChange={(e) => setTrayBObserved(e.target.value)} placeholder="Observed IDs (comma separated)" />
                </div>
              </div>
              <Button onClick={runTraySwapCheck} className="bg-[#4F46E5] hover:bg-[#4338CA] text-white">Reconcile Both Trays</Button>
              {trayRuns.length > 0 && (
                <div className="space-y-2">
                  {trayRuns.map((r) => (
                    <div key={r.trayCode} className="border rounded-xl p-3 text-sm bg-white">
                      <div className="flex items-center gap-2 font-semibold">
                        <span>{r.trayCode}</span>
                        <Badge variant={r.status === "MATCHED" ? "default" : "destructive"}>{r.status}</Badge>
                        {r.countMatches && r.status !== "MATCHED" && <span className="text-rose-700 text-xs">(Equal count — hidden swap!)</span>}
                      </div>
                      <p className="text-slate-600 text-xs mt-1">Missing: {r.missingIds.join(", ") || "None"} • Extra: {r.extraIds.join(", ") || "None"}</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="close" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Closing Gate & First Missing Handover (T14)</CardTitle>
              <CardDescription>Clean close is blocked on any open custody obligation, swap incident, in-transit transfer, or offline/unsynced station.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {overview?.readiness.blockers.length ? (
                <ul className="space-y-1 text-rose-700 list-disc pl-5">
                  {overview.readiness.blockers.map((b, i) => <li key={i}>{b}</li>)}
                </ul>
              ) : (
                <p className="text-emerald-700 font-medium">No blockers — Clean Close Ready.</p>
              )}
              {overview?.readiness.openObligations.map((ob) => (
                <div key={ob.id} className="bg-amber-50 border border-amber-200 rounded-xl p-3 text-xs text-amber-950">
                  <p className="font-semibold">[OPEN • {ob.obligationKind}] {ob.entity.displayName} ({ob.entity.permanentCode})</p>
                  <p className="mt-1">{ob.gujaratiHint || ob.searchHint}</p>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="coverage" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Station Capture Coverage & Health</CardTitle>
              <CardDescription>{overview?.coverage.denominatorNote}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              {(overview?.stations ?? []).length === 0 ? (
                <p className="text-slate-500">No station heartbeats recorded yet. Unmonitored stations are blind spots — never shown as 100%.</p>
              ) : (
                overview?.stations.map((s) => (
                  <div key={s.id} className="flex flex-wrap justify-between gap-2 border rounded-lg p-3 bg-white text-xs">
                    <span><strong>{s.stationCode}</strong> / {s.deviceId} ({s.deviceKind})</span>
                    <span>Status: <strong>{s.status}</strong> • Failed: {s.failedReadings} • Unsynced: {s.unsyncedCount} • Seq Gaps: {s.missingSeqCount}</span>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="section7" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Section 7 Deterministic Capabilities — Customer Promises (#15)</CardTitle>
              <CardDescription>Strictly distinguishes &quot;less than 20g&quot; (&lt;) from &quot;at most 20g&quot; (≤). Persists decision evidence without cloud AI or phantom postings.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="gap-2 grid md:grid-cols-3">
                <Input value={promiseText} onChange={(e) => setPromiseText(e.target.value)} placeholder="e.g. Less than 20g mangalsutra" className="md:col-span-2" />
                <Input value={promiseWt} onChange={(e) => setPromiseWt(e.target.value)} placeholder="Actual weight (g)" />
              </div>
              <Button onClick={runPromiseCheck} className="bg-[#4F46E5] hover:bg-[#4338CA] text-white">Check Promise & Persist Evidence</Button>
              {s7Output && (
                <Textarea readOnly value={s7Output} rows={8} className="font-mono text-xs bg-slate-50" />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
