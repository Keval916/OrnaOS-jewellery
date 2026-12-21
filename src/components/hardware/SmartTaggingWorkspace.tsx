"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { desktopHardware, deviceConfig, type HwStatus, type SignedReading, type StoredDevice } from "@/lib/hardware/client";

interface PurityRow {
  id: string;
  instrument: string;
  purityPct: string;
  surfaceOnly: boolean;
  verifiedAt: string | null;
  verifiedBy: string | null;
}

interface Measurement {
  id: string;
  source: "HARDWARE" | "SIMULATED" | "MANUAL";
  grossG: string;
  effectiveGrossG: string;
  stable: boolean;
  status: string;
}

interface TagResponse {
  tag: { id: string; tagCode: string; qrValue: string; barcodeValue: string };
  product: { id: string; code: string; name: string; category: string };
  weights: { grossG: string; stoneG: string; netMetalG: string; fineGoldG: string };
  purityPct: string;
  valuation: { totalAmount?: string; metalValue?: string; gstAmount?: string } | null;
  valuationNote: string | null;
  source: string;
}

const CATEGORIES = ["Ring", "Necklace", "Earring", "Bangle", "Chain", "Pendant", "Bracelet", "Other"];
const PURITIES = ["24K", "22K", "18K", "14K"];

function errText(body: unknown, fallback: string): string {
  const b = body as { error?: string } | null;
  return b?.error || fallback;
}

async function api<T>(url: string, init?: RequestInit): Promise<{ ok: boolean; status: number; body: T & { error?: string } }> {
  const res = await fetch(url, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers || {}) },
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, status: res.status, body };
}

export default function SmartTaggingWorkspace() {
  const desk = typeof window !== "undefined" ? desktopHardware() : null;
  const [devices, setDevices] = useState<StoredDevice[]>([]);
  const [purity, setPurity] = useState<PurityRow[]>([]);
  const [deviceId, setDeviceId] = useState<string>("");
  const [printerId, setPrinterId] = useState<string>("");
  const [live, setLive] = useState<HwStatus | null>(null);
  const [measurement, setMeasurement] = useState<Measurement | null>(null);
  const [result, setResult] = useState<TagResponse | null>(null);
  const [printState, setPrintState] = useState<{ tagId: string; jobId?: string; status: string; program?: string; error?: string } | null>(null);
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [continuous, setContinuous] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "err" | "info"; text: string } | null>(null);
  const [manual, setManual] = useState({ grossG: "", reason: "" });
  const [form, setForm] = useState({
    name: "",
    category: "Ring",
    purityLabel: "22K",
    purityTestResultId: "",
    stoneWeightG: "0",
    makingChargeType: "PER_GRAM",
    makingChargeVal: "0",
    wastagePct: "0",
    gstPct: "3",
    huidCode: "",
    locationTray: "",
  });

  // Latest values for the polling loop, so it never reads stale state.
  const ref = useRef({ busy, continuous, measurement, awaitingRemoval: false });
  ref.current.busy = busy;
  ref.current.continuous = continuous;
  ref.current.measurement = measurement;

  const selected = devices.find((d) => d.id === deviceId) || null;
  const scales = devices.filter((d) => d.kind === "SCALE" && d.enabled);
  const printers = devices.filter((d) => d.kind === "LABEL_PRINTER" && d.enabled);
  const verifiedPurity = purity.filter((p) => p.verifiedAt && p.verifiedBy);

  const loadAll = useCallback(async () => {
    const [dev, pur] = await Promise.all([api<{ devices: StoredDevice[] }>("/api/hardware/devices"), api<{ results: PurityRow[] }>("/api/hardware/purity")]);
    if (dev.ok) {
      setDevices(dev.body.devices || []);
      setDeviceId((cur) => cur || (dev.body.devices || []).find((d) => d.kind === "SCALE" && d.enabled)?.id || "");
      setPrinterId((cur) => cur || (dev.body.devices || []).find((d) => d.kind === "LABEL_PRINTER" && d.enabled)?.id || "");
    } else setMessage({ kind: "err", text: errText(dev.body, "Could not load devices") });
    if (pur.ok) setPurity(pur.body.results || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Open the selected scale in the desktop app. Nothing is shown as a weight until the app reports one.
  useEffect(() => {
    if (!desk || !selected) return;
    desk.startDevice(deviceConfig(selected)).then((r) => {
      if (!r.ok) setMessage({ kind: "err", text: `${r.message || r.code}` });
    });
  }, [desk, selected]);

  // Poll the live status while the workspace is open.
  useEffect(() => {
    if (!desk || !deviceId) return;
    let cancelled = false;
    const tick = async () => {
      const r = await desk.deviceStatus(deviceId);
      if (cancelled) return;
      if (r.ok) setLive(r.data);
      else setLive(null);
      // Continuous mode: after a tag is saved, the next item is accepted only once the scale reads empty.
      const s = r.ok ? r.data : null;
      if (s?.status === "EMPTY") ref.current.awaitingRemoval = false;
      if (
        ref.current.continuous &&
        !ref.current.awaitingRemoval &&
        !ref.current.busy &&
        !ref.current.measurement &&
        s?.connected &&
        s.stable
      ) {
        void capture();
      }
    };
    const id = window.setInterval(tick, 800);
    tick();
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
    // capture is stable through refs; re-subscribe only when the device changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [desk, deviceId]);

  useEffect(() => {
    if (!result) {
      setQr(null);
      return;
    }
    QRCode.toDataURL(result.tag.qrValue, { margin: 1, width: 120 })
      .then(setQr)
      .catch(() => setQr(null));
  }, [result]);

  async function capture() {
    if (!desk || !deviceId || ref.current.busy) return;
    setBusy(true);
    setMessage(null);
    try {
      const r = await desk.captureStable(deviceId);
      if (!r.ok) {
        const text =
          r.code === "NOT_STABLE" ? "The weight did not settle. Wait for it to stop moving and try again."
          : r.code === "NOT_CONNECTED" ? "The scale is disconnected. No weight can be taken."
          : r.code === "ALREADY_CAPTURED" ? "This item has already been captured. Remove it, then place it again."
          : r.code === "OVERLOAD" ? "The scale is overloaded. Remove the item."
          : r.code === "NEGATIVE" ? "The scale reads below zero. Tare or clear the pan."
          : r.message || r.code;
        setMessage({ kind: "err", text });
        return;
      }
      const { reading, signature } = r.data;
      const posted = await api<{ measurement: Measurement }>("/api/hardware/measurements", {
        method: "POST",
        body: JSON.stringify({
          source: reading.source,
          deviceId: reading.deviceId,
          grossG: reading.grossG,
          unit: reading.unit,
          stable: reading.stable,
          measuredAt: reading.measuredAt,
          nonce: reading.nonce,
          raw: reading.raw,
          signature,
        } satisfies Partial<SignedReading> & { signature: string }),
      });
      if (!posted.ok) {
        setMessage({ kind: "err", text: errText(posted.body, "The weight was not accepted") });
        return;
      }
      setMeasurement(posted.body.measurement);
      setResult(null);
      setPrintState(null);
      setMessage({ kind: "ok", text: `Captured ${posted.body.measurement.grossG} g from ${reading.source === "SIMULATED" ? "the simulator" : "the scale"}.` });
    } finally {
      setBusy(false);
    }
  }

  async function recordManual(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    const res = await api<{ measurement: Measurement }>("/api/hardware/measurements", {
      method: "POST",
      body: JSON.stringify({ source: "MANUAL", grossG: manual.grossG, reason: manual.reason, deviceId: null }),
    });
    setBusy(false);
    if (!res.ok) return setMessage({ kind: "err", text: errText(res.body, "Manual weight was not accepted") });
    setMeasurement(res.body.measurement);
    setResult(null);
    setMessage({ kind: "info", text: "Manual weight recorded. It is marked MANUAL on the tag record and is not a scale reading." });
  }

  async function confirmTag(e: React.FormEvent) {
    e.preventDefault();
    if (!measurement) return;
    setBusy(true);
    setMessage(null);
    const res = await api<TagResponse>("/api/hardware/tags", {
      method: "POST",
      body: JSON.stringify({
        measurementId: measurement.id,
        ...form,
        stoneWeightG: form.stoneWeightG || "0",
        makingChargeVal: Number(form.makingChargeVal) || 0,
        wastagePct: Number(form.wastagePct) || 0,
        gstPct: Number(form.gstPct) || 0,
        huidCode: form.huidCode || undefined,
        locationTray: form.locationTray || undefined,
      }),
    });
    setBusy(false);
    if (!res.ok) return setMessage({ kind: "err", text: errText(res.body, "Tag was not created") });
    setResult(res.body);
    setMeasurement(null);
    ref.current.awaitingRemoval = true;
    setMessage({ kind: "ok", text: `Saved ${res.body.product.code}. Weights are stored exactly as measured.` });
    if (printerId) void printTag(res.body.tag.id, printerId);
  }

  async function printTag(tagId: string, targetPrinterId: string) {
    const printer = devices.find((d) => d.id === targetPrinterId);
    if (!desk || !printer) {
      setPrintState({ tagId, status: "NOT_PRINTED", error: "No label printer is set up. Print from the tag later." });
      return;
    }
    setPrintState({ tagId, status: "PREPARING" });
    const prep = await api<{ jobId: string; program: string }>(`/api/hardware/tags/${tagId}`, {
      method: "POST",
      body: JSON.stringify({ action: "PREPARE_PRINT", deviceId: printer.id }),
    });
    if (!prep.ok) {
      setPrintState({ tagId, status: "FAILED", error: errText(prep.body, "Could not queue the label") });
      return;
    }
    setPrintState({ tagId, jobId: prep.body.jobId, status: "PRINTING", program: prep.body.program });
    const sent = await desk.printProgram(
      { ...deviceConfig(printer), connection: printer.connection, serialPort: printer.serialPort, tcpHost: printer.tcpHost, tcpPort: printer.tcpPort, baudRate: printer.baudRate },
      prep.body.program,
    );
    const ok = sent.ok;
    const error = sent.ok ? undefined : sent.message || sent.code;
    await api(`/api/hardware/tags/${tagId}`, {
      method: "POST",
      body: JSON.stringify({ action: "PRINT_RESULT", jobId: prep.body.jobId, ok, error }),
    });
    setPrintState({ tagId, jobId: prep.body.jobId, status: ok ? "PRINTED" : "FAILED", program: prep.body.program, error });
    loadAll();
  }

  const canCapture = Boolean(desk && live?.connected && selected);
  const weightText = live?.connected && live.grossG ? `${live.grossG} g` : null;

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Smart Tagging</h1>
        <p className="mt-1 text-sm text-slate-600">
          Weigh an item, enter its stone weight and verified purity, then save it as one tagged product. The label prints separately, so a failed print never creates a second item.
        </p>
      </header>

      {!desk && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Live weights need the Ornaos desktop app with a scale connected. This browser tab cannot read a scale, so no weight is shown here.
        </div>
      )}

      {message && (
        <div
          className={`rounded-xl border p-3 text-sm ${
            message.kind === "err" ? "border-red-200 bg-red-50 text-red-800" : message.kind === "ok" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 bg-slate-50 text-slate-700"
          }`}
        >
          {message.text}
        </div>
      )}

      <section className="grid gap-4 md:grid-cols-[1fr_1fr]">
        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-medium text-slate-900">Scale</h2>
            <select className="rounded-lg border border-slate-300 px-2 py-1 text-sm" value={deviceId} onChange={(e) => setDeviceId(e.target.value)}>
              {scales.length === 0 && <option value="">No scale set up</option>}
              {scales.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} ({d.connection === "SIMULATED" ? "simulator" : d.connection.toLowerCase()})
                </option>
              ))}
            </select>
          </div>

          <div className="mt-4">
            {!desk ? (
              <p className="text-slate-500">Not available in this browser.</p>
            ) : !live?.connected ? (
              <p className="text-lg font-medium text-slate-500">Disconnected</p>
            ) : (
              <>
                <p className="text-4xl font-semibold tabular-nums text-slate-900">{weightText ?? "—"}</p>
                <p className="mt-1 text-sm text-slate-600">
                  {live.stable ? "Stable" : "Settling"}
                  {live.simulated ? " · SIMULATED source" : " · HARDWARE source"}
                  {live.status ? ` · ${live.status}` : ""}
                </p>
              </>
            )}
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!canCapture || busy}
              onClick={() => capture()}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
            >
              {busy ? "Working…" : "Capture stable weight"}
            </button>
            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input type="checkbox" checked={continuous} onChange={(e) => setContinuous(e.target.checked)} />
              Continuous tagging
            </label>
          </div>
          {continuous && <p className="mt-2 text-xs text-slate-500">Each new item is captured when it settles. Remove the item to re-arm the scale.</p>}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-medium text-slate-900">Captured item</h2>
          {measurement ? (
            <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-slate-500">Gross weight</dt>
              <dd className="tabular-nums">{measurement.grossG} g</dd>
              <dt className="text-slate-500">Source</dt>
              <dd>{measurement.source}</dd>
              <dt className="text-slate-500">Stable</dt>
              <dd>{measurement.stable ? "Yes" : "No (manual)"}</dd>
            </dl>
          ) : (
            <p className="mt-3 text-sm text-slate-500">Nothing captured yet. Place the item on the scale and capture it, or record a manual weight below.</p>
          )}

          <details className="mt-5">
            <summary className="cursor-pointer text-sm text-slate-700">Manual weight (not from the scale)</summary>
            <form onSubmit={recordManual} className="mt-3 space-y-2">
              <input className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Gross grams, e.g. 12.3450" value={manual.grossG} onChange={(e) => setManual({ ...manual, grossG: e.target.value })} required />
              <input className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="Reason (required)" value={manual.reason} onChange={(e) => setManual({ ...manual, reason: e.target.value })} required minLength={5} />
              <button type="submit" disabled={busy} className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Use manual weight</button>
            </form>
          </details>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-[1.4fr_1fr]">
        <form onSubmit={confirmTag} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-medium text-slate-900">Item details</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm">
              <span className="text-slate-600">Name</span>
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" required minLength={2} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Category</span>
              <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Purity</span>
              <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={form.purityLabel} onChange={(e) => setForm({ ...form, purityLabel: e.target.value })}>
                {PURITIES.map((p) => <option key={p}>{p}</option>)}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Verified purity result</span>
              <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" required value={form.purityTestResultId} onChange={(e) => setForm({ ...form, purityTestResultId: e.target.value })}>
                <option value="">Choose a verified result</option>
                {verifiedPurity.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.purityPct}% · {p.instrument}{p.surfaceOnly ? " (surface only)" : ""}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Stone weight (g)</span>
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" inputMode="decimal" value={form.stoneWeightG} onChange={(e) => setForm({ ...form, stoneWeightG: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Making charge</span>
              <div className="mt-1 flex gap-2">
                <select className="rounded-lg border border-slate-300 px-2 py-2" value={form.makingChargeType} onChange={(e) => setForm({ ...form, makingChargeType: e.target.value })}>
                  <option value="PER_GRAM">per g</option>
                  <option value="FIXED">fixed</option>
                  <option value="PERCENTAGE">%</option>
                </select>
                <input className="w-full rounded-lg border border-slate-300 px-3 py-2" inputMode="decimal" value={form.makingChargeVal} onChange={(e) => setForm({ ...form, makingChargeVal: e.target.value })} />
              </div>
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Wastage %</span>
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" inputMode="decimal" value={form.wastagePct} onChange={(e) => setForm({ ...form, wastagePct: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">HUID (optional)</span>
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" maxLength={12} value={form.huidCode} onChange={(e) => setForm({ ...form, huidCode: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Tray / location (optional)</span>
              <input className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" maxLength={40} value={form.locationTray} onChange={(e) => setForm({ ...form, locationTray: e.target.value })} />
            </label>
            <label className="text-sm">
              <span className="text-slate-600">Label printer</span>
              <select className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2" value={printerId} onChange={(e) => setPrinterId(e.target.value)}>
                <option value="">Print later</option>
                {printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
          </div>
          {verifiedPurity.length === 0 && (
            <p className="text-sm text-amber-700">No verified purity result yet. Record an assay in the purity panel and have an authorized person verify it before tagging.</p>
          )}
          <button
            type="submit"
            disabled={!measurement || busy || !form.purityTestResultId}
            className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white disabled:opacity-40"
          >
            Confirm and save tag
          </button>
          {!measurement && <p className="text-xs text-slate-500">Capture or record a weight first.</p>}
        </form>

        <div className="space-y-4">
          <PurityPanel onChanged={loadAll} />

          {result && (
            <div className="rounded-2xl border border-slate-200 bg-white p-5">
              <h2 className="font-medium text-slate-900">Tag saved</h2>
              <p className="mt-1 text-sm text-slate-600">{result.product.name} · {result.product.code}</p>
              <dl className="mt-3 grid grid-cols-2 gap-2 text-sm">
                <dt className="text-slate-500">Tag code</dt><dd className="font-mono">{result.tag.tagCode}</dd>
                <dt className="text-slate-500">Gross</dt><dd className="tabular-nums">{result.weights.grossG} g</dd>
                <dt className="text-slate-500">Stone</dt><dd className="tabular-nums">{result.weights.stoneG} g</dd>
                <dt className="text-slate-500">Net metal</dt><dd className="tabular-nums">{result.weights.netMetalG} g</dd>
                <dt className="text-slate-500">Fine gold</dt><dd className="tabular-nums">{result.weights.fineGoldG} g</dd>
                <dt className="text-slate-500">Valuation</dt><dd>{result.valuation?.totalAmount ? `₹ ${result.valuation.totalAmount}` : "Not valued"}</dd>
              </dl>
              {result.valuationNote && <p className="mt-2 text-xs text-amber-700">{result.valuationNote}</p>}
              {qr && <img src={qr} alt={`QR for ${result.tag.tagCode}`} className="mt-3 h-28 w-28" />}
              <p className="mt-2 text-sm">
                Print: <strong>{printState?.status ?? "not started"}</strong>
                {printState?.error && <span className="text-red-700"> — {printState.error}</span>}
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {printState?.status === "FAILED" && printers.length > 0 && (
                  <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" onClick={() => printTag(result.tag.id, printerId || printers[0].id)}>
                    Retry print
                  </button>
                )}
                {printState?.program && (
                  <details className="w-full">
                    <summary className="cursor-pointer text-xs text-slate-600">Label program (server-built)</summary>
                    <pre className="mt-2 overflow-x-auto rounded-lg bg-slate-50 p-2 text-xs">{printState.program}</pre>
                  </details>
                )}
              </div>
            </div>
          )}

          {continuous && result && <p className="text-xs text-slate-500">Remove the item to continue. The scale re-arms when it reads empty.</p>}
        </div>
      </section>
    </div>
  );
}

function PurityPanel({ onChanged }: { onChanged: () => void }) {
  const [f, setF] = useState({ instrument: "", instrumentId: "", method: "", operator: "", purityPct: "", limitations: "" });
  const [msg, setMsg] = useState<string | null>(null);

  async function record(e: React.FormEvent) {
    e.preventDefault();
    const res = await api<unknown>("/api/hardware/purity", {
      method: "POST",
      body: JSON.stringify({ action: "RECORD", ...f, purityPct: Number(f.purityPct), surfaceOnly: true }),
    });
    setMsg(res.ok ? "Result recorded. It stays unverified until an authorized person verifies it." : errText(res.body, "Not recorded"));
    if (res.ok) {
      setF({ instrument: "", instrumentId: "", method: "", operator: "", purityPct: "", limitations: "" });
      onChanged();
    }
  }

  return (
    <details className="rounded-2xl border border-slate-200 bg-white p-5">
      <summary className="cursor-pointer font-medium text-slate-900">Record purity assay</summary>
      <p className="mt-2 text-xs text-slate-500">Surface-only results do not prove whole-item purity. Verification is a separate step by an authorized person.</p>
      <form onSubmit={record} className="mt-3 grid gap-2">
        {(["instrument", "instrumentId", "method", "operator", "purityPct", "limitations"] as const).map((k) => (
          <input
            key={k}
            required
            placeholder={k === "purityPct" ? "Purity %, e.g. 91.60" : k === "limitations" ? "Limitations (min 10 chars)" : k}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            value={f[k]}
            onChange={(e) => setF({ ...f, [k]: e.target.value })}
          />
        ))}
        <button className="rounded-lg border border-slate-300 px-3 py-2 text-sm">Save assay</button>
        {msg && <p className="text-xs text-slate-600">{msg}</p>}
      </form>
    </details>
  );
}
