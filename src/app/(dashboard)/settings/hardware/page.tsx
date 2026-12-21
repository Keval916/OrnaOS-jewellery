"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Scale,
  Plus,
  CheckCircle2,
  AlertTriangle,
  FlaskConical,
  History,
  Terminal,
  ArrowRight,
  Cpu,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface DeviceRow {
  id: string;
  name: string;
  deviceKind: string;
  manufacturer: string;
  model: string;
  connectionType: string;
  portPath: string | null;
  baudRate: number;
  defaultUnit: string;
  resolutionG: string;
  toleranceG: string;
  maxCapacityG: string;
  isEnabled: boolean;
  isSimulated: boolean;
  lastStatus: string;
  station: { code: string; name: string } | null;
}

interface StationRow {
  id: string;
  code: string;
  name: string;
  moduleScope: string;
  branchName: string;
  department: string;
}

interface PresetRow {
  key: string;
  name: string;
  manufacturer: string;
  modelFamily: string;
  baudRate: number;
  dataBits: number;
  stopBits: number;
  parity: string;
  sampleFrame: string;
  notes: string;
}

interface CalRow {
  id: string;
  referenceWeightG: string;
  measuredWeightG: string;
  deviationG: string;
  result: string;
  verifiedBy: string;
  calibratedAt: string;
  device: { name: string; model: string };
}

interface AuditRow {
  id: string;
  action: string;
  summary: string;
  actorName: string;
  createdAt: string;
}

export default function HardwareSettingsPage() {
  const [devices, setDevices] = useState<DeviceRow[]>([]);
  const [stations, setStations] = useState<StationRow[]>([]);
  const [calibrations, setCalibrations] = useState<CalRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditRow[]>([]);
  const [presets, setPresets] = useState<PresetRow[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  const [newDev, setNewDev] = useState({
    name: "",
    deviceKind: "WEIGHING_SCALE",
    manufacturer: "OrnaOS Simulator",
    model: "SIM-600G",
    connectionType: "SIMULATED_DEV",
    portPath: "SIMULATED",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    defaultUnit: "g",
    resolutionG: 0.001,
    toleranceG: 0.01,
    maxCapacityG: 600,
    stationId: "",
  });

  const [newStation, setNewStation] = useState({
    code: "",
    name: "",
    moduleScope: "COMBINED",
    branchName: "Main Branch",
    department: "Tagging Counter",
  });

  const [testPresetKey, setTestPresetKey] = useState("GENERIC_ST_GS");
  const [testFrame, setTestFrame] = useState("ST,GS,+12.450 g");
  const [testOutput, setTestOutput] = useState<{
    ok: boolean;
    weightGrams: string;
    isStable: boolean;
    isOverload: boolean;
    unit: string;
    error?: string;
  } | null>(null);

  const [calForm, setCalForm] = useState({
    deviceId: "",
    referenceWeightG: "100",
    measuredWeightG: "100.000",
    certificateNo: "",
    notes: "",
  });

  async function load() {
    const res = await fetch("/api/smartweigh/devices");
    if (res.ok) {
      const d = await res.json();
      setDevices(d.devices || []);
      setStations(d.stations || []);
      setCalibrations(d.calibrations || []);
      setAuditLogs(d.auditLogs || []);
      setPresets(d.presets || []);
      if (!calForm.deviceId && d.devices?.length > 0) {
        setCalForm((prev) => ({ ...prev, deviceId: d.devices[0].id }));
      }
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function postJson(payload: Record<string, unknown>, okText: string) {
    setMsg("");
    setErr("");
    const res = await fetch("/api/smartweigh/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErr(typeof data.error === "string" ? data.error : "Action failed. Check fields and permissions.");
      return null;
    }
    setMsg(okText);
    await load();
    return data;
  }

  async function addDevice(e: React.FormEvent) {
    e.preventDefault();
    const res = await postJson(
      {
        action: "CREATE_DEVICE",
        ...newDev,
        isSimulated: newDev.connectionType === "SIMULATED_DEV",
        stationId: newDev.stationId || undefined,
      },
      `Added hardware device "${newDev.name}".`
    );
    if (res) {
      setNewDev((prev) => ({ ...prev, name: "" }));
    }
  }

  async function addStation(e: React.FormEvent) {
    e.preventDefault();
    const res = await postJson({ action: "CREATE_STATION", ...newStation }, `Added station "${newStation.code}".`);
    if (res) setNewStation({ code: "", name: "", moduleScope: "COMBINED", branchName: "Main Branch", department: "Counter 1" });
  }

  async function runFrameTest() {
    const res = await fetch("/api/smartweigh/devices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "TEST_FRAME", presetKey: testPresetKey, rawFrame: testFrame }),
    });
    if (res.ok) setTestOutput(await res.json());
  }

  async function submitCalibration(e: React.FormEvent) {
    e.preventDefault();
    if (!calForm.deviceId) return;
    await postJson(
      {
        action: "LOG_CALIBRATION",
        deviceId: calForm.deviceId,
        referenceWeightG: Number(calForm.referenceWeightG),
        measuredWeightG: Number(calForm.measuredWeightG),
        certificateNo: calForm.certificateNo || undefined,
        notes: calForm.notes || undefined,
      },
      "Calibration record logged."
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#4F46E5]" />
            Orna SmartWeigh — Hardware &amp; Devices
          </h1>
          <p className="text-xs text-slate-500">
            Configure RS232/USB serial scales, protocol profiles, weighing stations, thermal printers, XRF instruments &amp; calibration logs.
          </p>
        </div>
        <Button asChild size="sm">
          <Link href="/smartweigh">
            Open Smart Tagging <ArrowRight className="h-3.5 w-3.5" />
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

      <Tabs defaultValue="devices">
        <TabsList>
          <TabsTrigger value="devices">Devices ({devices.length})</TabsTrigger>
          <TabsTrigger value="stations">Weighing Stations ({stations.length})</TabsTrigger>
          <TabsTrigger value="diagnostics">Protocol Tester</TabsTrigger>
          <TabsTrigger value="calibration">Calibration ({calibrations.length})</TabsTrigger>
          <TabsTrigger value="audit">Device Audit Log ({auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="devices">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-1.5">
                  <Plus className="h-4 w-4 text-[#4F46E5]" /> Add Hardware Device
                </CardTitle>
                <CardDescription>Use manufacturer docs for RS232 serial parameters</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={addDevice} className="space-y-2.5">
                  <Input placeholder="Device Name (e.g. Counter 1 Scale) *" value={newDev.name} onChange={(e) => setNewDev({ ...newDev, name: e.target.value })} required />
                  <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={newDev.deviceKind} onChange={(e) => setNewDev({ ...newDev, deviceKind: e.target.value })}>
                    <option value="WEIGHING_SCALE">Weighing Scale</option>
                    <option value="LABEL_PRINTER">Thermal Label Printer (ZPL/TSPL)</option>
                    <option value="XRF_ANALYZER">XRF / Gold Purity Analyzer</option>
                    <option value="BARCODE_SCANNER">Barcode / QR Scanner</option>
                  </select>
                  <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={newDev.connectionType} onChange={(e) => setNewDev({ ...newDev, connectionType: e.target.value })}>
                    <option value="SIMULATED_DEV">Simulated Scale (Dev / Testing Only)</option>
                    <option value="RS232_SERIAL">RS232 Serial (COM Port)</option>
                    <option value="USB_SERIAL">USB-to-Serial Adapter</option>
                    <option value="USB_HID">USB HID</option>
                    <option value="BLUETOOTH">Bluetooth</option>
                    <option value="TCP_IP">TCP/IP Network Device</option>
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Manufacturer" value={newDev.manufacturer} onChange={(e) => setNewDev({ ...newDev, manufacturer: e.target.value })} required />
                    <Input placeholder="Model" value={newDev.model} onChange={(e) => setNewDev({ ...newDev, model: e.target.value })} required />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <Input placeholder="Port (e.g. COM3)" value={newDev.portPath} onChange={(e) => setNewDev({ ...newDev, portPath: e.target.value })} />
                    <Input type="number" placeholder="Baud Rate" value={newDev.baudRate} onChange={(e) => setNewDev({ ...newDev, baudRate: Number(e.target.value) })} />
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <Input type="number" step="0.001" placeholder="Res (g)" value={newDev.resolutionG} onChange={(e) => setNewDev({ ...newDev, resolutionG: Number(e.target.value) })} />
                    <Input type="number" step="0.001" placeholder="Tol (g)" value={newDev.toleranceG} onChange={(e) => setNewDev({ ...newDev, toleranceG: Number(e.target.value) })} />
                    <Input type="number" placeholder="Max (g)" value={newDev.maxCapacityG} onChange={(e) => setNewDev({ ...newDev, maxCapacityG: Number(e.target.value) })} />
                  </div>
                  <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={newDev.stationId} onChange={(e) => setNewDev({ ...newDev, stationId: e.target.value })}>
                    <option value="">No Station Assigned</option>
                    {stations.map((s) => (
                      <option key={s.id} value={s.id}>{s.code} — {s.name} ({s.moduleScope})</option>
                    ))}
                  </select>
                  <Button type="submit" className="w-full">Save Device Configuration</Button>
                </form>
              </CardContent>
            </Card>

            <div className="lg:col-span-2 space-y-2.5">
              {devices.map((dev) => (
                <Card key={dev.id}>
                  <CardContent className="p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Cpu className="h-4 w-4 text-[#4F46E5]" />
                        <span className="font-semibold text-slate-900">{dev.name}</span>
                        <Badge variant={dev.isSimulated ? "gold" : "secondary"}>
                          {dev.isSimulated ? "SIMULATED DEV" : dev.connectionType}
                        </Badge>
                        <Badge variant={dev.isEnabled ? "success" : "destructive"}>
                          {dev.lastStatus}
                        </Badge>
                      </div>
                      <p className="text-slate-600">
                        {dev.manufacturer} {dev.model} • Port: <code>{dev.portPath || "—"}</code> • {dev.baudRate} baud • Res {Number(dev.resolutionG).toFixed(3)}g • Max {Number(dev.maxCapacityG).toFixed(0)}g
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Station: {dev.station ? `${dev.station.code} (${dev.station.name})` : "Unassigned"} • Tolerance: ±{Number(dev.toleranceG).toFixed(3)}g
                      </p>
                    </div>
                    <Switch
                      checked={dev.isEnabled}
                      onCheckedChange={(v) =>
                        void postJson(
                          { action: "TOGGLE_DEVICE", deviceId: dev.id, isEnabled: v },
                          `${v ? "Enabled" : "Disabled"} ${dev.name}.`
                        )
                      }
                    />
                  </CardContent>
                </Card>
              ))}
              {devices.length === 0 && (
                <Card>
                  <CardContent className="p-8 text-center text-slate-400">
                    No hardware devices added yet. Add a Simulated Dev Scale to test Smart Tagging immediately, or configure your RS232/USB serial scale.
                  </CardContent>
                </Card>
              )}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="stations">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <Card>
              <CardHeader><CardTitle>Add Weighing Station</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={addStation} className="space-y-2.5">
                  <Input placeholder="Station Code (e.g. WS-01) *" value={newStation.code} onChange={(e) => setNewStation({ ...newStation, code: e.target.value })} required />
                  <Input placeholder="Station Name *" value={newStation.name} onChange={(e) => setNewStation({ ...newStation, name: e.target.value })} required />
                  <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={newStation.moduleScope} onChange={(e) => setNewStation({ ...newStation, moduleScope: e.target.value })}>
                    <option value="COMBINED">Combined (Showroom + Workshop)</option>
                    <option value="SHOWROOM">Showroom Edition Only</option>
                    <option value="MANUFACTURING">Manufacturing Edition Only</option>
                  </select>
                  <Input placeholder="Branch Name" value={newStation.branchName} onChange={(e) => setNewStation({ ...newStation, branchName: e.target.value })} />
                  <Input placeholder="Department" value={newStation.department} onChange={(e) => setNewStation({ ...newStation, department: e.target.value })} />
                  <Button type="submit" className="w-full">Create Station</Button>
                </form>
              </CardContent>
            </Card>
            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {stations.map((s) => (
                <Card key={s.id}>
                  <CardContent className="p-4 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-semibold text-[#4F46E5]">{s.code}</span>
                      <Badge variant="secondary">{s.moduleScope}</Badge>
                    </div>
                    <p className="font-semibold text-slate-900">{s.name}</p>
                    <p className="text-slate-500">{s.branchName} • {s.department}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="diagnostics">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-1.5"><Terminal className="h-4 w-4 text-[#4F46E5]" /> Raw Serial Frame Parser &amp; Diagnostics</CardTitle>
              <CardDescription>Verify exact protocol parsing before deploying a physical scale model</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs max-w-2xl">
              <select
                className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2"
                value={testPresetKey}
                onChange={(e) => {
                  const key = e.target.value;
                  setTestPresetKey(key);
                  const found = presets.find((p) => p.key === key);
                  if (found) setTestFrame(found.sampleFrame);
                }}
              >
                {presets.map((p) => (
                  <option key={p.key} value={p.key}>{p.name} ({p.baudRate} baud)</option>
                ))}
              </select>
              <div className="flex gap-2">
                <Input value={testFrame} onChange={(e) => setTestFrame(e.target.value)} placeholder="Paste raw serial frame..." />
                <Button onClick={() => void runFrameTest()}>Test Parse</Button>
              </div>
              {testOutput && (
                <div className={`rounded-lg border p-3 ${testOutput.ok ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"}`}>
                  <p className="font-semibold">{testOutput.ok ? "Parsed Successfully" : "Frame Rejected"}</p>
                  <p className="mt-1 font-mono">
                    Weight: <b>{testOutput.weightGrams} g</b> • Unit: {testOutput.unit} • Stable: {String(testOutput.isStable)} • Overload: {String(testOutput.isOverload)}
                  </p>
                  {testOutput.error && <p className="mt-1 text-red-700">{testOutput.error}</p>}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="calibration">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
            <Card>
              <CardHeader><CardTitle className="flex items-center gap-1.5"><FlaskConical className="h-4 w-4 text-[#C9A35C]" /> Log Calibration Check</CardTitle></CardHeader>
              <CardContent>
                <form onSubmit={submitCalibration} className="space-y-2.5">
                  <select className="h-9 w-full rounded-lg border border-slate-200 bg-white px-2" value={calForm.deviceId} onChange={(e) => setCalForm({ ...calForm, deviceId: e.target.value })} required>
                    <option value="">Select Device</option>
                    {devices.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                  </select>
                  <Input type="number" step="0.001" placeholder="Reference Weight (g)" value={calForm.referenceWeightG} onChange={(e) => setCalForm({ ...calForm, referenceWeightG: e.target.value })} required />
                  <Input type="number" step="0.001" placeholder="Measured Weight (g)" value={calForm.measuredWeightG} onChange={(e) => setCalForm({ ...calForm, measuredWeightG: e.target.value })} required />
                  <Input placeholder="Certificate No. (optional)" value={calForm.certificateNo} onChange={(e) => setCalForm({ ...calForm, certificateNo: e.target.value })} />
                  <Input placeholder="Notes" value={calForm.notes} onChange={(e) => setCalForm({ ...calForm, notes: e.target.value })} />
                  <Button type="submit" className="w-full" disabled={!devices.length}>Record Calibration</Button>
                </form>
              </CardContent>
            </Card>
            <div className="lg:col-span-2 space-y-2">
              {calibrations.map((c) => (
                <div key={c.id} className="rounded-lg border border-slate-200 bg-white p-3 flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-slate-900">{c.device.name}</p>
                    <p className="text-slate-500">
                      Ref: {Number(c.referenceWeightG).toFixed(3)}g • Measured: {Number(c.measuredWeightG).toFixed(3)}g • Dev: {Number(c.deviationG).toFixed(4)}g • By {c.verifiedBy}
                    </p>
                  </div>
                  <Badge variant={c.result === "PASS" ? "success" : "destructive"}>{c.result}</Badge>
                </div>
              ))}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader><CardTitle className="flex items-center gap-1.5"><History className="h-4 w-4 text-[#4F46E5]" /> Hardware &amp; Measurement Audit Trail</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {auditLogs.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between border-b border-slate-100 py-2 gap-2">
                  <div>
                    <span className="font-mono text-[11px] text-[#4F46E5] mr-2">{a.action}</span>
                    <span className="text-slate-800">{a.summary}</span>
                  </div>
                  <span className="text-slate-400">{a.actorName} • {new Date(a.createdAt).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
