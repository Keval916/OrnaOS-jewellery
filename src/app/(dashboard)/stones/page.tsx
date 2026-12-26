"use client";

import { useEffect, useState } from "react";
import {
  Gem,
  Plus,
  AlertTriangle,
  ArrowUpRight,
  RotateCcw,
  CheckCircle2,
  XCircle,
  History,
  FileText,
  Scale,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";

interface StoneRow {
  id: string;
  stockNo: string;
  certificateNo: string | null;
  lab: string | null;
  lotNo: string | null;
  branchName: string;
  stoneType: string;
  shape: string;
  carat: string;
  colour: string | null;
  clarity: string | null;
  cut: string | null;
  designStyles: string[];
  costINR: string;
  sellingPriceINR: string;
  ownership: "OWNED" | "MEMO" | "CUSTOMER";
  status: "IN_STOCK" | "ON_MEMO" | "WITH_KARIGAR" | "SET" | "RETURNED" | "SOLD" | "LOST";
  supplierName: string | null;
  jobCardNo: string | null;
  karigarName: string | null;
  notes: string | null;
  createdAt: string;
}

interface MovementRow {
  id: string;
  movementType: string;
  fromStatus: string | null;
  toStatus: string;
  referenceType: string | null;
  referenceId: string | null;
  karigarName: string | null;
  debitAmount: string | null;
  notes: string | null;
  createdBy: string;
  createdAt: string;
  stone: { stockNo: string; certificateNo: string | null; carat: string; shape: string };
}

interface MissingRow {
  stoneId: string;
  stockNo: string;
  certificateNo: string | null;
  carat: string;
  shape: string;
  karigarName: string;
  jobCardNo: string;
  costINR: string;
}

interface Summary {
  totalStones: number;
  statusCounts: Record<string, number>;
  activeCarat: string;
  activeCostINR: string;
  weightedAvgCostPerCarat: string;
}

const STATUS_BADGE: Record<string, string> = {
  IN_STOCK: "bg-emerald-50 text-emerald-700 border-emerald-200",
  ON_MEMO: "bg-amber-50 text-amber-700 border-amber-200",
  WITH_KARIGAR: "bg-indigo-50 text-indigo-700 border-indigo-200",
  SET: "bg-purple-50 text-purple-700 border-purple-200",
  RETURNED: "bg-slate-100 text-slate-600 border-slate-200",
  SOLD: "bg-blue-50 text-blue-700 border-blue-200",
  LOST: "bg-red-50 text-red-700 border-red-200",
};

export default function StoneStorePage() {
  const [stones, setStones] = useState<StoneRow[]>([]);
  const [movements, setMovements] = useState<MovementRow[]>([]);
  const [missingReport, setMissingReport] = useState<MissingRow[]>([]);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // Inward modal
  const [inwardOpen, setInwardOpen] = useState(false);
  const [inwardForm, setInwardForm] = useState({
    stockNo: "",
    certificateNo: "",
    lab: "IGI",
    lotNo: "",
    branchName: "Stone Store",
    stoneType: "Diamond",
    shape: "Round",
    carat: "",
    colour: "E",
    clarity: "VS1",
    cut: "Excellent",
    designStyles: "",
    costINR: "",
    sellingPriceINR: "",
    ownership: "OWNED" as "OWNED" | "MEMO" | "CUSTOMER",
    supplierName: "",
    notes: "",
  });

  // Action modal (Issue / Lost / Supplier Return)
  const [activeStone, setActiveStone] = useState<StoneRow | null>(null);
  const [actionType, setActionType] = useState<"ISSUE_TO_JOB" | "MARK_LOST" | "RETURN_TO_SUPPLIER" | null>(null);
  const [jobCardNo, setJobCardNo] = useState("");
  const [karigarName, setKarigarName] = useState("");
  const [actionNotes, setActionNotes] = useState("");
  const [debitAmount, setDebitAmount] = useState("");

  async function load(filter = statusFilter) {
    setLoading(true);
    try {
      const res = await fetch(`/api/stones?status=${encodeURIComponent(filter)}`);
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        setErr(typeof j.error === "string" ? j.error : "Could not load Stone Store.");
        return;
      }
      const data = await res.json();
      setStones(data.stones || []);
      setMovements(data.movements || []);
      setMissingReport(data.missingReport || []);
      setSummary(data.summary || null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load(statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter]);

  async function submitInward(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/stones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "INWARD",
          stockNo: inwardForm.stockNo.trim() || undefined,
          certificateNo: inwardForm.certificateNo.trim() || undefined,
          lab: inwardForm.lab,
          lotNo: inwardForm.lotNo.trim() || undefined,
          branchName: inwardForm.branchName,
          stoneType: inwardForm.stoneType,
          shape: inwardForm.shape,
          carat: Number(inwardForm.carat),
          colour: inwardForm.colour || undefined,
          clarity: inwardForm.clarity || undefined,
          cut: inwardForm.cut || undefined,
          designStyles: inwardForm.designStyles
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          costINR: Number(inwardForm.costINR || 0),
          sellingPriceINR: Number(inwardForm.sellingPriceINR || 0),
          ownership: inwardForm.ownership,
          supplierName: inwardForm.supplierName || undefined,
          notes: inwardForm.notes || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Could not add stone.");
        return;
      }
      setMsg(`Added stone ${data.stone.stockNo} (${data.stone.carat} ct ${data.stone.shape}) with append-only movement log.`);
      setInwardOpen(false);
      setInwardForm({
        ...inwardForm,
        stockNo: "",
        certificateNo: "",
        carat: "",
        costINR: "",
        sellingPriceINR: "",
        notes: "",
      });
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function quickAction(action: "RETURN_FROM_JOB" | "MARK_SET", stone: StoneRow) {
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const res = await fetch("/api/stones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, stoneId: stone.id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Action failed.");
        return;
      }
      setMsg(`Stone ${stone.stockNo} updated to ${data.stone.status}.`);
      await load();
    } finally {
      setBusy(false);
    }
  }

  async function submitModalAction(e: React.FormEvent) {
    e.preventDefault();
    if (!activeStone || !actionType) return;
    setMsg("");
    setErr("");
    setBusy(true);
    try {
      const payload =
        actionType === "ISSUE_TO_JOB"
          ? { action: actionType, stoneId: activeStone.id, jobCardNo, karigarName, notes: actionNotes || undefined }
          : actionType === "MARK_LOST"
            ? { action: actionType, stoneId: activeStone.id, notes: actionNotes }
            : {
                action: actionType,
                stoneId: activeStone.id,
                debitAmountINR: Number(debitAmount || activeStone.costINR || 0),
                notes: actionNotes || undefined,
              };
      const res = await fetch("/api/stones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setErr(typeof data.error === "string" ? data.error : "Could not complete stone action.");
        return;
      }
      setMsg(
        actionType === "RETURN_TO_SUPPLIER"
          ? `Returned ${activeStone.stockNo} to wholesaler. Debit Note ${data.debitNoteNo} generated.`
          : `Updated ${activeStone.stockNo} successfully.`,
      );
      setActiveStone(null);
      setActionType(null);
      setJobCardNo("");
      setKarigarName("");
      setActionNotes("");
      setDebitAmount("");
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D2AB62] to-[#B68938] text-white shadow-[0_4px_12px_rgba(200,159,83,0.3)]">
            <Gem className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Stone Store &amp; Diamond Ledger
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Individual certified stone records with append-only movement log, job-card issue by Stone ID, missing report &amp; wholesaler debit notes.
            </p>
          </div>
        </div>
        <Button onClick={() => setInwardOpen(true)} size="sm">
          <Plus className="h-4 w-4" />
          Inward Stone (Purchase / Memo / Customer)
        </Button>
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

      {/* Elevated KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <Card className="overflow-hidden border-t-[3px] border-t-emerald-500 hover:shadow-[0_8px_22px_rgba(16,185,129,0.1)] transition-all">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">In Stock</p>
            <p className="text-2xl font-extrabold text-emerald-700 mt-2 tabular-nums tracking-tight">{summary?.statusCounts.IN_STOCK ?? 0}</p>
            <p className="text-[10.5px] text-slate-400 mt-1">Ready for finder &amp; jobs</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5] hover:shadow-[0_8px_22px_rgba(79,70,229,0.09)] transition-all">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">With Karigar</p>
            <p className="text-2xl font-extrabold text-[#4F46E5] mt-2 tabular-nums tracking-tight">{summary?.statusCounts.WITH_KARIGAR ?? 0}</p>
            <p className="text-[10.5px] text-slate-400 mt-1">Issued by Stone ID</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-amber-500 hover:shadow-[0_8px_22px_rgba(245,158,11,0.1)] transition-all">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">On Memo</p>
            <p className="text-2xl font-extrabold text-amber-600 mt-2 tabular-nums tracking-tight">{summary?.statusCounts.ON_MEMO ?? 0}</p>
            <p className="text-[10.5px] text-slate-400 mt-1">Hidden from finder</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-slate-500 hover:shadow-[0_8px_22px_rgba(15,23,42,0.06)] transition-all">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Active Carat</p>
            <p className="text-2xl font-extrabold text-slate-900 mt-2 tabular-nums tracking-tight">{summary?.activeCarat ?? "0.0000"} <span className="text-sm font-semibold text-slate-500">ct</span></p>
            <p className="text-[10.5px] text-slate-400 mt-1">Stock + Memo + Karigar</p>
          </CardContent>
        </Card>
        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53] hover:shadow-[0_8px_22px_rgba(200,159,83,0.12)] transition-all">
          <CardContent className="p-4 sm:p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 flex items-center gap-1">
              <Scale className="h-3 w-3 text-[#C89F53]" /> Avg / ct
            </p>
            <p className="text-xl font-extrabold text-slate-900 mt-2 tabular-nums tracking-tight">
              ₹{Number(summary?.weightedAvgCostPerCarat ?? 0).toLocaleString("en-IN")}
            </p>
            <p className="text-[10.5px] text-slate-400 mt-1 tabular-nums">
              Total ₹{Number(summary?.activeCostINR ?? 0).toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="inventory" className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1">
          <TabsTrigger value="inventory">Stone Inventory ({stones.length})</TabsTrigger>
          <TabsTrigger value="missing" className="data-[state=active]:text-red-700">
            Missing Report ({missingReport.length})
          </TabsTrigger>
          <TabsTrigger value="movements">
            <History className="h-3.5 w-3.5 mr-1" /> Movement Log ({movements.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="inventory" className="space-y-3.5">
          <div className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200/80 bg-white p-2.5 shadow-2xs">
            {["ALL", "IN_STOCK", "ON_MEMO", "WITH_KARIGAR", "SET", "RETURNED", "SOLD", "LOST"].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-full px-3.5 py-1.5 text-[11px] font-semibold cursor-pointer transition-all duration-150 ${
                  statusFilter === st
                    ? "bg-[#4F46E5] text-white shadow-[0_2px_8px_rgba(79,70,229,0.28)]"
                    : "bg-slate-100/80 text-slate-600 hover:bg-slate-200/80 hover:text-slate-900"
                }`}
              >
                {st.replace("_", " ")} {st !== "ALL" && summary?.statusCounts[st] ? `(${summary.statusCounts[st]})` : ""}
              </button>
            ))}
          </div>

          <Card className="overflow-hidden border border-slate-200/80">
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 text-left font-medium">Stock / Cert</th>
                    <th className="px-3 py-2.5 text-left font-medium">Specs</th>
                    <th className="px-3 py-2.5 text-right font-medium">Carat</th>
                    <th className="px-3 py-2.5 text-right font-medium">Cost / Price</th>
                    <th className="px-3 py-2.5 text-left font-medium">Ownership</th>
                    <th className="px-3 py-2.5 text-left font-medium">Status / Holder</th>
                    <th className="px-3 py-2.5 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                        Loading stone store...
                      </td>
                    </tr>
                  ) : stones.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-3 py-8 text-center text-slate-400">
                        No stone records found. Click &ldquo;Inward Stone&rdquo; to add certified diamonds or gemstones.
                      </td>
                    </tr>
                  ) : (
                    stones.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="px-3 py-2.5">
                          <p className="font-semibold text-slate-900">{s.stockNo}</p>
                          <p className="text-[10px] text-slate-500">
                            {s.certificateNo ? `${s.lab || "Cert"}: ${s.certificateNo}` : "No certificate"}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          <p className="text-slate-800">
                            {s.stoneType} • {s.shape}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            {[s.colour, s.clarity, s.cut].filter(Boolean).join(" / ") || "—"}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{Number(s.carat).toFixed(3)} ct</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          <p className="text-slate-500">Cost: ₹{Number(s.costINR).toLocaleString("en-IN")}</p>
                          <p className="font-semibold text-slate-900">Sell: ₹{Number(s.sellingPriceINR).toLocaleString("en-IN")}</p>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge variant="secondary" className="text-[10px]">
                            {s.ownership}
                          </Badge>
                          {s.supplierName && <p className="text-[10px] text-slate-400 mt-0.5">{s.supplierName}</p>}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-medium ${STATUS_BADGE[s.status] || ""}`}>
                            {s.status.replace("_", " ")}
                          </span>
                          {s.karigarName && (
                            <p className="text-[10px] text-slate-600 mt-0.5">
                              {s.karigarName} ({s.jobCardNo || "—"})
                            </p>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-right space-x-1 whitespace-nowrap">
                          {(s.status === "IN_STOCK" || s.status === "ON_MEMO") && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                disabled={busy}
                                onClick={() => {
                                  setActiveStone(s);
                                  setActionType("ISSUE_TO_JOB");
                                  setActionNotes("");
                                }}
                              >
                                <ArrowUpRight className="h-3 w-3" /> Issue
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                disabled={busy}
                                onClick={() => {
                                  setActiveStone(s);
                                  setActionType("RETURN_TO_SUPPLIER");
                                  setDebitAmount(s.costINR);
                                  setActionNotes("");
                                }}
                              >
                                <FileText className="h-3 w-3" /> Debit Note
                              </Button>
                            </>
                          )}
                          {s.status === "WITH_KARIGAR" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                disabled={busy}
                                onClick={() => quickAction("MARK_SET", s)}
                              >
                                <CheckCircle2 className="h-3 w-3 text-emerald-600" /> Set
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px]"
                                disabled={busy}
                                onClick={() => quickAction("RETURN_FROM_JOB", s)}
                              >
                                <RotateCcw className="h-3 w-3" /> Return
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-[11px] text-red-600"
                                disabled={busy}
                                onClick={() => {
                                  setActiveStone(s);
                                  setActionType("MARK_LOST");
                                  setActionNotes("");
                                }}
                              >
                                <XCircle className="h-3 w-3" /> Lost
                              </Button>
                            </>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="missing">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm text-red-700 flex items-center gap-2">
                <AlertTriangle className="h-4 w-4" /> Missing / Lost Stone Report (By Karigar)
              </CardTitle>
              <CardDescription className="text-xs">
                Every stone marked LOST automatically links back to the assigned karigar &amp; job card and creates a critical alert.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-red-50/70 border-b border-red-100 text-red-800">
                  <tr>
                    <th className="px-3 py-2 text-left">Stock No</th>
                    <th className="px-3 py-2 text-left">Cert No</th>
                    <th className="px-3 py-2 text-right">Carat</th>
                    <th className="px-3 py-2 text-left">Karigar Name</th>
                    <th className="px-3 py-2 text-left">Job Card</th>
                    <th className="px-3 py-2 text-right">Cost Exposure</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {missingReport.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-emerald-700">
                        Zero missing stones recorded. All stone counts reconciled.
                      </td>
                    </tr>
                  ) : (
                    missingReport.map((m) => (
                      <tr key={m.stoneId}>
                        <td className="px-3 py-2.5 font-semibold">{m.stockNo}</td>
                        <td className="px-3 py-2.5 text-slate-600">{m.certificateNo || "—"}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{Number(m.carat).toFixed(3)} ct</td>
                        <td className="px-3 py-2.5 font-semibold text-red-700">{m.karigarName}</td>
                        <td className="px-3 py-2.5">{m.jobCardNo}</td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums">₹{Number(m.costINR).toLocaleString("en-IN")}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movements">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Append-Only Stone Movement Log</CardTitle>
              <CardDescription className="text-xs">
                Immutable audit trail — entries can never be edited or deleted, preserving complete chain of custody.
              </CardDescription>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 text-left">Time</th>
                    <th className="px-3 py-2 text-left">Stone</th>
                    <th className="px-3 py-2 text-left">Movement</th>
                    <th className="px-3 py-2 text-left">Transition</th>
                    <th className="px-3 py-2 text-left">Karigar / Ref</th>
                    <th className="px-3 py-2 text-left">Notes / By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-3 py-8 text-center text-slate-400">
                        No stone movements recorded yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((mv) => (
                      <tr key={mv.id}>
                        <td className="px-3 py-2 text-[11px] text-slate-500 whitespace-nowrap">
                          {new Date(mv.createdAt).toLocaleString("en-IN")}
                        </td>
                        <td className="px-3 py-2 font-medium">{mv.stone.stockNo} ({Number(mv.stone.carat).toFixed(2)}ct)</td>
                        <td className="px-3 py-2">
                          <Badge variant="secondary" className="text-[10px]">
                            {mv.movementType}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-600">
                          {mv.fromStatus || "NEW"} → <span className="font-semibold text-slate-900">{mv.toStatus}</span>
                        </td>
                        <td className="px-3 py-2 text-[11px]">
                          {mv.karigarName || "—"} {mv.referenceId ? `(${mv.referenceId})` : ""}
                        </td>
                        <td className="px-3 py-2 text-[11px] text-slate-500">
                          {mv.notes || "—"} • <span className="text-slate-700">{mv.createdBy}</span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Inward Stone Dialog */}
      <Dialog open={inwardOpen} onOpenChange={setInwardOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Inward Certified Stone</DialogTitle>
            <DialogDescription className="text-xs">
              Owned purchases automatically generate an OrnaBooks purchase voucher for accountant review.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitInward} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="font-medium text-slate-700">Stock No (auto if blank)</label>
                <Input value={inwardForm.stockNo} onChange={(e) => setInwardForm({ ...inwardForm, stockNo: e.target.value })} placeholder="STN-00001" />
              </div>
              <div>
                <label className="font-medium text-slate-700">Ownership *</label>
                <select
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                  value={inwardForm.ownership}
                  onChange={(e) => setInwardForm({ ...inwardForm, ownership: e.target.value as "OWNED" | "MEMO" | "CUSTOMER" })}
                >
                  <option value="OWNED">Owned (Purchase)</option>
                  <option value="MEMO">On Memo (Approval)</option>
                  <option value="CUSTOMER">Customer Stone</option>
                </select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Certificate No</label>
                <Input value={inwardForm.certificateNo} onChange={(e) => setInwardForm({ ...inwardForm, certificateNo: e.target.value })} placeholder="IGI / GIA #" />
              </div>
              <div>
                <label className="font-medium text-slate-700">Lab</label>
                <Input value={inwardForm.lab} onChange={(e) => setInwardForm({ ...inwardForm, lab: e.target.value })} />
              </div>
              <div>
                <label className="font-medium text-slate-700">Shape *</label>
                <select
                  className="w-full h-9 rounded-md border border-slate-200 bg-white px-2 text-xs"
                  value={inwardForm.shape}
                  onChange={(e) => setInwardForm({ ...inwardForm, shape: e.target.value })}
                >
                  {["Round", "Princess", "Oval", "Emerald", "Pear", "Marquise", "Cushion", "Heart", "Radiant"].map((sh) => (
                    <option key={sh} value={sh}>
                      {sh}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-medium text-slate-700">Carat *</label>
                <Input type="number" step="0.0001" required value={inwardForm.carat} onChange={(e) => setInwardForm({ ...inwardForm, carat: e.target.value })} placeholder="0.500" />
              </div>
              <div>
                <label className="font-medium text-slate-700">Colour</label>
                <Input value={inwardForm.colour} onChange={(e) => setInwardForm({ ...inwardForm, colour: e.target.value })} placeholder="D, E, F, G..." />
              </div>
              <div>
                <label className="font-medium text-slate-700">Clarity</label>
                <Input value={inwardForm.clarity} onChange={(e) => setInwardForm({ ...inwardForm, clarity: e.target.value })} placeholder="IF, VVS1, VS1..." />
              </div>
              <div>
                <label className="font-medium text-slate-700">Cut</label>
                <Input value={inwardForm.cut} onChange={(e) => setInwardForm({ ...inwardForm, cut: e.target.value })} />
              </div>
              <div>
                <label className="font-medium text-slate-700">Supplier / Party</label>
                <Input value={inwardForm.supplierName} onChange={(e) => setInwardForm({ ...inwardForm, supplierName: e.target.value })} placeholder="Wholesaler name" />
              </div>
              <div>
                <label className="font-medium text-slate-700">Cost (INR)</label>
                <Input type="number" step="0.01" value={inwardForm.costINR} onChange={(e) => setInwardForm({ ...inwardForm, costINR: e.target.value })} placeholder="45000" />
              </div>
              <div>
                <label className="font-medium text-slate-700">Selling Price (INR)</label>
                <Input type="number" step="0.01" value={inwardForm.sellingPriceINR} onChange={(e) => setInwardForm({ ...inwardForm, sellingPriceINR: e.target.value })} placeholder="62000" />
              </div>
            </div>
            <div>
              <label className="font-medium text-slate-700">Compatible Design Styles (comma-separated)</label>
              <Input
                value={inwardForm.designStyles}
                onChange={(e) => setInwardForm({ ...inwardForm, designStyles: e.target.value })}
                placeholder="Solitaire Ring, Halo Pendant, Stud Earring"
              />
            </div>
            <div>
              <label className="font-medium text-slate-700">Notes</label>
              <Textarea value={inwardForm.notes} onChange={(e) => setInwardForm({ ...inwardForm, notes: e.target.value })} rows={2} />
            </div>
            <Button type="submit" disabled={busy} className="w-full">
              {busy ? "Saving..." : "Save Stone & Log Movement"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Action Dialog */}
      <Dialog open={Boolean(activeStone && actionType)} onOpenChange={(o) => !o && setActiveStone(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              {actionType === "ISSUE_TO_JOB"
                ? `Issue ${activeStone?.stockNo} to Job Card`
                : actionType === "MARK_LOST"
                  ? `Mark ${activeStone?.stockNo} as LOST`
                  : `Return ${activeStone?.stockNo} to Wholesaler (Debit Note)`}
            </DialogTitle>
            <DialogDescription className="text-xs">
              {activeStone?.carat} ct {activeStone?.shape} • Append-only movement entry will be recorded.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={submitModalAction} className="space-y-3 text-xs">
            {actionType === "ISSUE_TO_JOB" && (
              <>
                <div>
                  <label className="font-medium text-slate-700">Job Card No *</label>
                  <Input required value={jobCardNo} onChange={(e) => setJobCardNo(e.target.value)} placeholder="JC-001" />
                </div>
                <div>
                  <label className="font-medium text-slate-700">Karigar Name *</label>
                  <Input required value={karigarName} onChange={(e) => setKarigarName(e.target.value)} placeholder="Rameshbhai" />
                </div>
              </>
            )}
            {actionType === "RETURN_TO_SUPPLIER" && (
              <div>
                <label className="font-medium text-slate-700">Debit Note Amount (INR) *</label>
                <Input type="number" step="0.01" required value={debitAmount} onChange={(e) => setDebitAmount(e.target.value)} />
              </div>
            )}
            <div>
              <label className="font-medium text-slate-700">
                {actionType === "MARK_LOST" ? "Loss Reason / Details *" : "Notes"}
              </label>
              <Textarea
                required={actionType === "MARK_LOST"}
                value={actionNotes}
                onChange={(e) => setActionNotes(e.target.value)}
                placeholder={actionType === "MARK_LOST" ? "Describe when/how stone went missing..." : "Optional remark"}
              />
            </div>
            <Button
              type="submit"
              disabled={busy}
              variant={actionType === "MARK_LOST" ? "destructive" : "default"}
              className="w-full"
            >
              {busy ? "Processing..." : "Confirm & Record"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
