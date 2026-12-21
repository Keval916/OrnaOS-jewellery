"use client";

import { useCallback, useEffect, useState } from "react";
import { desktopHardware, type StoredDevice } from "@/lib/hardware/client";

interface Profile {
  key: string;
  label: string;
  description?: string;
  verified?: boolean;
}

interface Calibration {
  id: string;
  testWeightG: string;
  readingG: string;
  errorG: string;
  result: "PASS" | "FAIL";
  performedAt: string;
}

interface DeviceRow extends StoredDevice {
  manufacturer: string;
  model: string;
  stationId: string | null;
  calibrations: Calibration[];
}

const EMPTY = {
  name: "",
  kind: "SCALE" as "SCALE" | "LABEL_PRINTER" | "PURITY_TESTER",
  manufacturer: "Generic",
  model: "Custom",
  connection: "SERIAL" as "SERIAL" | "TCP" | "SIMULATED",
  protocolKey: "generic-ascii-continuous",
  serialPort: "",
  baudRate: 9600,
  dataBits: 8,
  stopBits: 1,
  parity: "none",
  flowControl: "none",
  tcpHost: "",
  tcpPort: 9100,
  unit: "g",
  resolutionG: 0.001,
  maxCapacityG: 1000,
  stabilityReadings: 5,
  stabilityWindowMs: 1500,
  stabilityTolG: 0.01,
  toleranceG: 0.02,
  printLanguage: "ZPL" as "ZPL" | "TSPL",
  labelWidthMm: 50,
  labelHeightMm: 25,
  stationId: "" as string,
};

type Form = typeof EMPTY;

async function call<T>(url: string, init?: RequestInit) {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const body = (await res.json().catch(() => ({}))) as T & { error?: string };
  return { ok: res.ok, body };
}

export default function DevicesSettings() {
  const desk = typeof window !== "undefined" ? desktopHardware() : null;
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [stations, setStations] = useState<{ id: string; name: string; branch: string | null }[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [form, setForm] = useState<Form>(EMPTY);
  const [ports, setPorts] = useState<string[]>([]);
  const [testOut, setTestOut] = useState<Record<string, string>>({});
  const [calib, setCalib] = useState<Record<string, { testWeightG: string; readingG: string; certificateRef: string }>>({});
  const [msg, setMsg] = useState<{ kind: "ok" | "err"; text: string } | null>(null);

  const load = useCallback(async () => {
    const r = await call<{ devices: DeviceRow[]; stations: typeof stations; builtInProfiles: Profile[]; canManage: boolean }>("/api/hardware/devices");
    if (!r.ok) return setMsg({ kind: "err", text: r.body.error || "Could not load devices" });
    setDevices(r.body.devices);
    setStations(r.body.stations);
    setProfiles(r.body.builtInProfiles);
    setCanManage(r.body.canManage);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function detectPorts() {
    if (!desk) return setMsg({ kind: "err", text: "Port detection needs the Ornaos desktop app." });
    const r = await desk.listPorts();
    if (!r.ok) return setMsg({ kind: "err", text: r.message || r.code });
    setPorts(r.data.map((p) => p.path));
    if (!form.serialPort && r.data[0]) setForm((f) => ({ ...f, serialPort: r.data[0].path }));
  }

  function payload(f: Form) {
    return {
      ...f,
      stationId: f.stationId || null,
      serialPort: f.connection === "SERIAL" ? f.serialPort || null : null,
      tcpHost: f.connection === "TCP" ? f.tcpHost || null : null,
      tcpPort: f.connection === "TCP" ? f.tcpPort : null,
      protocolKey: f.kind === "SCALE" ? f.protocolKey : null,
    };
  }

  async function createDevice(e: React.FormEvent) {
    e.preventDefault();
    const r = await call<{ device: unknown }>("/api/hardware/devices", { method: "POST", body: JSON.stringify({ action: "CREATE_DEVICE", device: payload(form) }) });
    if (!r.ok) return setMsg({ kind: "err", text: r.body.error || "Device not saved" });
    setMsg({ kind: "ok", text: "Device saved. Test the connection before using it for tagging." });
    setForm(EMPTY);
    load();
  }

  async function test(d: DeviceRow) {
    if (!desk) return setTestOut((t) => ({ ...t, [d.id]: "Needs the Ornaos desktop app." }));
    setTestOut((t) => ({ ...t, [d.id]: "Testing for up to 4 seconds…" }));
    const cfg = { ...d, deviceId: d.id };
    const r = await desk.testDevice(cfg);
    if (!r.ok) return setTestOut((t) => ({ ...t, [d.id]: `${r.message || r.code}` }));
    const data = r.data as { ok: boolean; raw?: string; parsed?: { grossG: string; unit: string; status: string }; message?: string };
    if (!data.ok) return setTestOut((t) => ({ ...t, [d.id]: `${data.message ?? "No usable reply"}\nRaw: ${JSON.stringify(data.raw ?? "")}` }));
    setTestOut((t) => ({
      ...t,
      [d.id]: `Parsed ${data.parsed?.grossG} ${data.parsed?.unit} (${data.parsed?.status})\nRaw: ${JSON.stringify(data.raw)}`,
    }));
  }

  async function setEnabled(d: DeviceRow, enabled: boolean) {
    const r = await call("/api/hardware/devices", { method: "POST", body: JSON.stringify({ action: "SET_ENABLED", id: d.id, enabled }) });
    if (!r.ok) return setMsg({ kind: "err", text: r.body.error || "Not updated" });
    if (!enabled && desk) await desk.stopDevice(d.id);
    load();
  }

  async function removeDevice(d: DeviceRow) {
    const r = await call("/api/hardware/devices", { method: "POST", body: JSON.stringify({ action: "DELETE_DEVICE", id: d.id }) });
    if (!r.ok) return setMsg({ kind: "err", text: r.body.error || "Not deleted. Disable it instead." });
    load();
  }

  async function recordCalibration(d: DeviceRow, e: React.FormEvent) {
    e.preventDefault();
    const c = calib[d.id];
    if (!c) return;
    const r = await call<{ pass: boolean }>("/api/hardware/calibrations", {
      method: "POST",
      body: JSON.stringify({ deviceId: d.id, testWeightG: c.testWeightG, readingG: c.readingG, certificateRef: c.certificateRef || undefined }),
    });
    if (!r.ok) return setMsg({ kind: "err", text: r.body.error || "Calibration not saved" });
    setMsg({ kind: r.body.pass ? "ok" : "err", text: r.body.pass ? "Calibration check passed." : "Calibration check failed. Do not use this scale for billing until it is fixed." });
    load();
  }

  const input = "mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm";

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <h1 className="text-2xl font-semibold text-slate-900">Hardware &amp; Devices</h1>
        <p className="mt-1 text-sm text-slate-600">
          Connect scales and label printers. Only the built-in generic profiles are included. A device model is supported only after it has been tested on real hardware. Check legal metrology rules before using a scale for commercial billing.
        </p>
      </header>

      {msg && <div className={`rounded-xl border p-3 text-sm ${msg.kind === "err" ? "border-red-200 bg-red-50 text-red-800" : "border-emerald-200 bg-emerald-50 text-emerald-800"}`}>{msg.text}</div>}

      <section className="space-y-3">
        <h2 className="font-medium text-slate-900">Devices</h2>
        {devices.length === 0 && <p className="text-sm text-slate-500">No devices yet.</p>}
        {devices.map((d) => {
          const last = d.calibrations[0];
          return (
            <div key={d.id} className="rounded-2xl border border-slate-200 bg-white p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="font-medium text-slate-900">{d.name}</p>
                  <p className="text-xs text-slate-500">
                    {d.kind} · {d.connection}
                    {d.connection === "SERIAL" && d.serialPort ? ` · ${d.serialPort} @ ${d.baudRate}` : ""}
                    {d.connection === "TCP" && d.tcpHost ? ` · ${d.tcpHost}:${d.tcpPort}` : ""}
                    {d.protocolKey ? ` · profile ${d.protocolKey}` : ""}
                  </p>
                  <p className="text-xs text-slate-500">
                    {last ? `Last calibration ${last.result} (error ${last.errorG} g)` : "Not calibrated"}
                    {" · "}Tolerance ±{d.toleranceG} g
                  </p>
                </div>
                {canManage && (
                  <div className="flex flex-wrap gap-2">
                    <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" onClick={() => test(d)}>Test connection</button>
                    <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm" onClick={() => setEnabled(d, !d.enabled)}>{d.enabled ? "Disable" : "Enable"}</button>
                    <button className="rounded-lg border border-red-200 px-3 py-1.5 text-sm text-red-700" onClick={() => removeDevice(d)}>Delete</button>
                  </div>
                )}
              </div>
              {testOut[d.id] && <pre className="mt-3 whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs">{testOut[d.id]}</pre>}
              {canManage && d.kind === "SCALE" && (
                <form onSubmit={(e) => recordCalibration(d, e)} className="mt-3 grid gap-2 sm:grid-cols-4">
                  <input className={input} placeholder="Test weight g" inputMode="decimal" required onChange={(e) => setCalib((c) => ({ ...c, [d.id]: { testWeightG: e.target.value, readingG: c[d.id]?.readingG ?? "", certificateRef: c[d.id]?.certificateRef ?? "" } }))} />
                  <input className={input} placeholder="Scale reading g" inputMode="decimal" required onChange={(e) => setCalib((c) => ({ ...c, [d.id]: { testWeightG: c[d.id]?.testWeightG ?? "", readingG: e.target.value, certificateRef: c[d.id]?.certificateRef ?? "" } }))} />
                  <input className={input} placeholder="Certificate ref (optional)" onChange={(e) => setCalib((c) => ({ ...c, [d.id]: { testWeightG: c[d.id]?.testWeightG ?? "", readingG: c[d.id]?.readingG ?? "", certificateRef: e.target.value } }))} />
                  <button className="rounded-lg bg-slate-900 px-3 py-2 text-sm text-white">Record calibration</button>
                </form>
              )}
            </div>
          );
        })}
      </section>

      {canManage && (
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <h2 className="font-medium text-slate-900">Add device</h2>
          <form onSubmit={createDevice} className="mt-4 grid gap-3 sm:grid-cols-3">
            <label className="text-sm sm:col-span-2">Name<input className={input} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
            <label className="text-sm">Kind
              <select className={input} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value as Form["kind"] })}>
                <option value="SCALE">Scale</option>
                <option value="LABEL_PRINTER">Label printer</option>
                <option value="PURITY_TESTER">Purity tester</option>
              </select>
            </label>
            <label className="text-sm">Connection
              <select className={input} value={form.connection} onChange={(e) => setForm({ ...form, connection: e.target.value as Form["connection"] })}>
                <option value="SERIAL">Serial (RS-232 / USB-serial)</option>
                <option value="TCP">Network (TCP)</option>
                <option value="SIMULATED">Simulator (testing only)</option>
              </select>
            </label>
            {form.kind === "SCALE" && (
              <label className="text-sm">Protocol profile
                <select className={input} value={form.protocolKey} onChange={(e) => setForm({ ...form, protocolKey: e.target.value })}>
                  {profiles.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
                </select>
              </label>
            )}
            {form.connection === "SERIAL" && (
              <>
                <label className="text-sm">Port
                  <div className="mt-1 flex gap-2">
                    <input className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" placeholder="COM3 or /dev/ttyUSB0" value={form.serialPort} onChange={(e) => setForm({ ...form, serialPort: e.target.value })} />
                    <button type="button" onClick={detectPorts} className="rounded-lg border border-slate-300 px-2 text-xs">Detect</button>
                  </div>
                  {ports.length > 0 && <select className="mt-1 w-full rounded-lg border border-slate-300 px-2 py-1 text-xs" onChange={(e) => setForm({ ...form, serialPort: e.target.value })}>{ports.map((p) => <option key={p}>{p}</option>)}</select>}
                </label>
                <label className="text-sm">Baud rate
                  <select className={input} value={form.baudRate} onChange={(e) => setForm({ ...form, baudRate: Number(e.target.value) })}>
                    {[1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200].map((b) => <option key={b}>{b}</option>)}
                  </select>
                </label>
              </>
            )}
            {form.connection === "TCP" && (
              <>
                <label className="text-sm">Host / IP<input className={input} value={form.tcpHost} onChange={(e) => setForm({ ...form, tcpHost: e.target.value })} /></label>
                <label className="text-sm">Port<input className={input} type="number" value={form.tcpPort} onChange={(e) => setForm({ ...form, tcpPort: Number(e.target.value) })} /></label>
              </>
            )}
            {form.kind === "LABEL_PRINTER" ? (
              <>
                <label className="text-sm">Label language
                  <select className={input} value={form.printLanguage} onChange={(e) => setForm({ ...form, printLanguage: e.target.value as "ZPL" | "TSPL" })}>
                    <option value="ZPL">ZPL</option>
                    <option value="TSPL">TSPL</option>
                  </select>
                </label>
                <label className="text-sm">Label width mm<input className={input} type="number" value={form.labelWidthMm} onChange={(e) => setForm({ ...form, labelWidthMm: Number(e.target.value) })} /></label>
                <label className="text-sm">Label height mm<input className={input} type="number" value={form.labelHeightMm} onChange={(e) => setForm({ ...form, labelHeightMm: Number(e.target.value) })} /></label>
              </>
            ) : (
              <>
                <label className="text-sm">Tolerance g<input className={input} type="number" step="0.001" value={form.toleranceG} onChange={(e) => setForm({ ...form, toleranceG: Number(e.target.value) })} /></label>
                <label className="text-sm">Max capacity g<input className={input} type="number" value={form.maxCapacityG} onChange={(e) => setForm({ ...form, maxCapacityG: Number(e.target.value) })} /></label>
                <label className="text-sm">Resolution g<input className={input} type="number" step="0.0001" value={form.resolutionG} onChange={(e) => setForm({ ...form, resolutionG: Number(e.target.value) })} /></label>
              </>
            )}
            <label className="text-sm">Station (optional)
              <select className={input} value={form.stationId} onChange={(e) => setForm({ ...form, stationId: e.target.value })}>
                <option value="">None</option>
                {stations.map((s) => <option key={s.id} value={s.id}>{s.name}{s.branch ? ` · ${s.branch}` : ""}</option>)}
              </select>
            </label>
            <div className="sm:col-span-3">
              <button className="rounded-lg bg-slate-900 px-4 py-2 text-sm text-white">Save device</button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
