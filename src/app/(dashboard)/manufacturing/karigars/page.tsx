"use client";

import { useEffect, useState } from "react";
import { Scale, Mic, Plus, Pencil, Trash2, AlertTriangle, Search, UserPlus } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { VoiceEntryModal } from "@/components/ai/VoiceEntryModal";
import { VoiceCommandDialog } from "@/components/ai/VoiceCommandDialog";
import { HisabEquationCard } from "@/components/shared/HisabEquationCard";
import { D } from "@/lib/decimal";

const KARIGAR_TYPES = [
  "Making",
  "Setting",
  "Casting",
  "Filing",
  "Polishing",
  "Meenakari",
  "Kundan",
  "QC / Hallmark",
] as const;

interface KarigarItem {
  id: string;
  code: string;
  name: string;
  phone: string;
  karigarType: string;
  specialty: string;
  aadhaarNumber: string | null;
  panNumber: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  pincode: string | null;
  emergencyContact: string | null;
  bankAccount: string | null;
  notes: string | null;
  wastageAllowancePct: string;
  maxConcurrentJobs: number;
  goldBalanceFineG: string;
  jobCards: Array<{ id: string }>;
  summary?: {
    issuedFineG: string;
    returnedFineG: string;
    scrapFineG: string;
    expectedPendingFineG: string;
    diffFineG: string;
    totalLedgerRows: number;
  };
}

interface LedgerRow {
  id: string;
  direction: string;
  purityLabel: string;
  grossWeightG: string;
  fineWeightG: string;
  referenceType: string;
  referenceId: string;
  description: string;
  createdAt: string;
  karigar: { name: string; code: string } | null;
}

const emptyKarigarForm = {
  name: "",
  phone: "",
  karigarType: "Making",
  specialty: "",
  aadhaarNumber: "",
  panNumber: "",
  address: "",
  city: "Ahmedabad",
  state: "Gujarat",
  pincode: "",
  emergencyContact: "",
  bankAccount: "",
  notes: "",
  wastageAllowancePct: "1.5",
  maxConcurrentJobs: "5",
};

export default function KarigarsPage() {
  const [karigars, setKarigars] = useState<KarigarItem[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [rate24k, setRate24k] = useState(7850);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<"list" | "ledger">("list");
  const [hisabKarigarId, setHisabKarigarId] = useState<string>("");
  const [highlightLedgerForm, setHighlightLedgerForm] = useState(false);
  const [diffDialogKarigar, setDiffDialogKarigar] = useState<{
    karigar: KarigarItem;
    issued: string;
    returned: string;
    scrap: string;
    expected: string;
    ledgerBalance: string;
    diff: string;
    rowCount: number;
  } | null>(null);
  const [voiceAddOpen, setVoiceAddOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [karForm, setKarForm] = useState(emptyKarigarForm);
  const [deleteTarget, setDeleteTarget] = useState<KarigarItem | null>(null);

  const [txForm, setTxForm] = useState({
    karigarId: "",
    direction: "IN" as "IN" | "OUT",
    purityLabel: "22K (916)",
    grossWeightG: "25.000",
    referenceType: "JOB_ISSUE" as "JOB_ISSUE" | "JOB_RETURN" | "SCRAP" | "ADJUSTMENT",
    description: "Gold issued to karigar",
  });

  async function load(filter = typeFilter) {
    const [res, rRes] = await Promise.all([
      fetch(`/api/manufacturing/karigars?type=${encodeURIComponent(filter)}`),
      fetch("/api/rates"),
    ]);
    if (rRes.ok) {
      const r = await rRes.json();
      const found = (r.latest || []).find((x: { purityLabel: string; ratePerGram: string }) => x.purityLabel === "24K (999)");
      if (found) setRate24k(Number(found.ratePerGram));
    }
    if (res.ok) {
      const d = await res.json();
      const loaded: KarigarItem[] = d.karigars || [];
      setKarigars(loaded);
      setLedger(d.ledger || []);
      if (loaded.length > 0 && !txForm.karigarId) {
        setTxForm((f) => ({ ...f, karigarId: loaded[0].id }));
      }
      if (typeof window !== "undefined") {
        const hl = new URLSearchParams(window.location.search).get("highlight")?.trim().toLowerCase();
        if (hl) {
          const match = loaded.find(
            (k) => k.code.toLowerCase() === hl || k.id.toLowerCase() === hl || k.name.toLowerCase().includes(hl)
          );
          if (match) setHisabKarigarId(match.id);
        }
      }
    }
  }

  useEffect(() => {
    void load();
    const onRates = (ev: Event) => {
      const detail = (ev as CustomEvent<{ latest?: Array<{ purityLabel: string; ratePerGram: string }> }>).detail;
      const found = (detail?.latest || []).find((x) => x.purityLabel === "24K (999)");
      if (found) setRate24k(Number(found.ratePerGram));
    };
    window.addEventListener("ornaos:rates-updated", onRates);
    return () => window.removeEventListener("ornaos:rates-updated", onRates);
  }, []);

  async function post(body: Record<string, unknown>) {
    setErrorMsg("");
    const res = await fetch("/api/manufacturing/karigars", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setErrorMsg(typeof data.error === "string" ? data.error : "Operation failed");
      return false;
    }
    await load();
    return true;
  }

  function openAddModal() {
    setEditingId(null);
    setKarForm(emptyKarigarForm);
    setErrorMsg("");
    setFormOpen(true);
  }

  function openEditModal(k: KarigarItem) {
    setEditingId(k.id);
    setKarForm({
      name: k.name,
      phone: k.phone,
      karigarType: k.karigarType || "Making",
      specialty: k.specialty,
      aadhaarNumber: k.aadhaarNumber || "",
      panNumber: k.panNumber || "",
      address: k.address || "",
      city: k.city || "",
      state: k.state || "",
      pincode: k.pincode || "",
      emergencyContact: k.emergencyContact || "",
      bankAccount: k.bankAccount || "",
      notes: k.notes || "",
      wastageAllowancePct: String(Number(k.wastageAllowancePct)),
      maxConcurrentJobs: String(k.maxConcurrentJobs),
    });
    setErrorMsg("");
    setFormOpen(true);
  }

  async function saveKarigar(e: React.FormEvent) {
    e.preventDefault();
    const ok = await post({
      action: editingId ? "UPDATE_KARIGAR" : "CREATE_KARIGAR",
      ...(editingId ? { karigarId: editingId } : {}),
      name: karForm.name,
      phone: karForm.phone,
      karigarType: karForm.karigarType,
      specialty: karForm.specialty || `${karForm.karigarType} Craft`,
      aadhaarNumber: karForm.aadhaarNumber || null,
      panNumber: karForm.panNumber || null,
      address: karForm.address || null,
      city: karForm.city || null,
      state: karForm.state || null,
      pincode: karForm.pincode || null,
      emergencyContact: karForm.emergencyContact || null,
      bankAccount: karForm.bankAccount || null,
      notes: karForm.notes || null,
      wastageAllowancePct: Number(karForm.wastageAllowancePct || 1.5),
      maxConcurrentJobs: Number(karForm.maxConcurrentJobs || 5),
    });
    if (ok) setFormOpen(false);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    const ok = await post({ action: "DELETE_KARIGAR", karigarId: deleteTarget.id });
    if (ok) setDeleteTarget(null);
  }

  const filteredKarigars = karigars.filter((k) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      k.name.toLowerCase().includes(q) ||
      k.code.toLowerCase().includes(q) ||
      k.phone.includes(q) ||
      (k.aadhaarNumber || "").includes(q) ||
      (k.city || "").toLowerCase().includes(q) ||
      k.karigarType.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-6 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D2AB62] to-[#B68938] text-white shadow-[0_4px_12px_rgba(200,159,83,0.3)]">
            <Scale className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Karigar Directory &amp; Metal Ledger
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage karigar list by work type (Making, Setting, Casting, Polishing) with Aadhaar, KYC, address &amp; fine gold balance.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setVoiceAddOpen(true)} size="sm">
            <Mic className="h-3.5 w-3.5 text-[#4F46E5]" /> AI Voice Add Karigar
          </Button>
          <Button variant="outline" onClick={() => setVoiceOpen(true)} size="sm" className="border-indigo-200 bg-indigo-50/50 text-[#4F46E5] hover:bg-indigo-50">
            <Mic className="h-3.5 w-3.5" /> AI Voice Assign Work &amp; Gold
          </Button>
          <Button onClick={openAddModal} size="sm">
            <UserPlus className="h-3.5 w-3.5" /> Add Karigar
          </Button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v === "ledger" ? "ledger" : "list")} className="space-y-4">
        <TabsList className="bg-white border border-slate-200/80 shadow-2xs p-1">
          <TabsTrigger value="list">Karigar List ({filteredKarigars.length})</TabsTrigger>
          <TabsTrigger value="ledger">Issue / Return &amp; Metal Ledger ({ledger.length})</TabsTrigger>
        </TabsList>

        {karigars.length > 0 && (() => {
          const activeK = karigars.find((k) => k.id === hisabKarigarId) ?? karigars[0];
          const kEntries = ledger.filter((l) => l.karigar?.code === activeK.code);
          const issuedFine = activeK.summary
            ? D(activeK.summary.issuedFineG)
            : kEntries.filter((l) => l.direction === "IN").reduce((a, l) => a.plus(D(l.fineWeightG)), D(0));
          const returnedFine = activeK.summary
            ? D(activeK.summary.returnedFineG)
            : kEntries.filter((l) => l.direction === "OUT" && l.referenceType !== "SCRAP").reduce((a, l) => a.plus(D(l.fineWeightG)), D(0));
          const scrapFine = activeK.summary
            ? D(activeK.summary.scrapFineG)
            : kEntries.filter((l) => l.direction === "OUT" && l.referenceType === "SCRAP").reduce((a, l) => a.plus(D(l.fineWeightG)), D(0));
          const ledgerBalance = D(activeK.goldBalanceFineG);
          const diffFine = activeK.summary
            ? D(activeK.summary.diffFineG)
            : ledgerBalance.minus(issuedFine.minus(returnedFine).minus(scrapFine));
          const rowCount = activeK.summary ? activeK.summary.totalLedgerRows : kEntries.length;
          const isMatched = diffFine.abs().lte("0.001");
          return (
            <HisabEquationCard
              pills={karigars.slice(0, 6).map((k) => ({
                id: k.id,
                label: k.name,
                badge: k.summary && D(k.summary.diffFineG).abs().gt("0.001") ? "!" : undefined,
              }))}
              activePillId={activeK.id}
              onSelectPill={setHisabKarigarId}
              title={activeK.name}
              subtitle={`${activeK.karigarType} • ${activeK.city || "Workshop"} • Code ${activeK.code} • ${activeK.jobCards.length} active job(s)`}
              statusLabel={isMatched ? `Diff: ${diffFine.toFixed(4)} g` : `Check Diff: ${diffFine.toFixed(4)} g`}
              statusTone={isMatched ? "ok" : diffFine.abs().gt("0.5") ? "danger" : "warning"}
              onStatusClick={
                !isMatched
                  ? () =>
                      setDiffDialogKarigar({
                        karigar: activeK,
                        issued: issuedFine.toFixed(4),
                        returned: returnedFine.toFixed(4),
                        scrap: scrapFine.toFixed(4),
                        expected: issuedFine.minus(returnedFine).minus(scrapFine).toFixed(4),
                        ledgerBalance: ledgerBalance.toFixed(4),
                        diff: diffFine.toFixed(4),
                        rowCount,
                      })
                  : undefined
              }
              statusTitle="Click to understand this diff & fix it in 1 click"
              boxes={[
                { label: "Gold Issued (Fine)", value: `${issuedFine.toFixed(3)} g`, tone: "neutral", sublabel: "Vault Out = Karigar In (All-time)" },
                { label: "Returned Ready (Fine)", value: `${returnedFine.toFixed(3)} g`, tone: "neutral", sublabel: "Finished jewellery received" },
                { label: "Dust / Scrap (Fine)", value: `${scrapFine.toFixed(3)} g`, tone: "mint", sublabel: "Recoverable filing/chhilan" },
                {
                  label: "Pending Balance (Fine)",
                  value: `${ledgerBalance.toFixed(3)} g`,
                  tone: !isMatched ? "danger" : ledgerBalance.gt(0) ? "gold" : "mint",
                  sublabel: `≈ ₹${Math.round(Number(ledgerBalance.mul(rate24k))).toLocaleString("en-IN")} at 24K live`,
                },
              ]}
              proofText={
                rowCount === 0
                  ? "No ledger entries recorded for this karigar yet."
                  : isMatched
                    ? `Matched ALL ${rowCount} ledger rows: Issued − Returned − Scrap = ${ledgerBalance.toFixed(4)} g`
                    : `Mismatch across ALL ${rowCount} rows: Expected ${issuedFine.minus(returnedFine).minus(scrapFine).toFixed(4)} g vs Ledger ${ledgerBalance.toFixed(4)} g (Diff ${diffFine.toFixed(4)} g — check loss/unlogged scrap)`
              }
              proofOk={isMatched}
              actionLabel="Prepare Karigar Statement"
              onAction={() => window.print()}
            />
          );
        })()}

        <TabsContent value="list" className="space-y-4">
          {/* Clean Filter Bar Card */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-2xs">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, code, phone, Aadhaar, city..."
                className="pl-9 h-9 text-xs bg-slate-50/70"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-semibold text-slate-600">Karigar Type:</span>
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  void load(e.target.value);
                }}
                className="h-9 rounded-xl border border-slate-200/90 bg-white px-3 text-xs font-medium text-slate-800"
              >
                <option value="ALL">All Types</option>
                {KARIGAR_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Karigar List Table */}
          <Card className="overflow-hidden border border-slate-200/80">
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 bg-slate-50/80 text-slate-600">
                    <tr>
                      <th className="px-4 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Karigar &amp; Contact</th>
                      <th className="px-4 py-3 font-medium">Type</th>
                      <th className="px-4 py-3 font-medium">Aadhaar / PAN</th>
                      <th className="px-4 py-3 font-medium">Address</th>
                      <th className="px-4 py-3 font-medium text-center">Jobs</th>
                      <th className="px-4 py-3 font-medium text-right">Fine Gold Held</th>
                      <th className="px-4 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredKarigars.map((k) => (
                      <tr key={k.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 font-mono font-semibold text-[#4F46E5] whitespace-nowrap">{k.code}</td>
                        <td className="px-4 py-3">
                          <p className="font-semibold text-slate-900">{k.name}</p>
                          <p className="text-[11px] text-slate-500">{k.phone}</p>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Badge variant="gold">{k.karigarType || "Making"}</Badge>
                          <p className="text-[11px] text-slate-500 mt-0.5">{k.specialty}</p>
                        </td>
                        <td className="px-4 py-3 tabular-nums">
                          <p className="text-slate-800">{k.aadhaarNumber ? `Aadhaar: ${k.aadhaarNumber}` : "—"}</p>
                          {k.panNumber && <p className="text-[11px] text-slate-500">PAN: {k.panNumber}</p>}
                        </td>
                        <td className="px-4 py-3 max-w-[200px]">
                          <p className="truncate text-slate-700">{k.address || "—"}</p>
                          {(k.city || k.state) && (
                            <p className="text-[11px] text-slate-500">
                              {[k.city, k.state, k.pincode].filter(Boolean).join(", ")}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-center whitespace-nowrap">
                          <Badge variant="secondary">
                            {k.jobCards.length} / {k.maxConcurrentJobs}
                          </Badge>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums whitespace-nowrap">
                          <p className="font-bold text-[#967332]">{Number(k.goldBalanceFineG).toFixed(3)} g</p>
                          <p className="text-[11px] text-slate-500">
                            ≈ ₹{Math.round(Number(k.goldBalanceFineG) * rate24k).toLocaleString("en-IN")}
                          </p>
                        </td>
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <Button type="button" size="icon" variant="ghost" className="h-7 w-7" onClick={() => openEditModal(k)} title="Edit Karigar">
                            <Pencil className="h-3.5 w-3.5 text-slate-600" />
                          </Button>
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            className="h-7 w-7"
                            title="Delete Karigar"
                            onClick={() => {
                              setErrorMsg("");
                              setDeleteTarget(k);
                            }}
                          >
                            <Trash2 className="h-3.5 w-3.5 text-red-500" />
                          </Button>
                        </td>
                      </tr>
                    ))}
                    {filteredKarigars.length === 0 && (
                      <tr>
                        <td colSpan={8} className="py-10 text-center text-slate-400">
                          No karigars found for this filter. Click &quot;Add Karigar&quot; to create one.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="ledger" className="space-y-4">
          <Card
            id="karigar-ledger-fix-form"
            className={`transition-all ${
              highlightLedgerForm
                ? "ring-4 ring-amber-400/70 border-amber-500 shadow-[0_0_24px_rgba(245,158,11,0.35)] animate-pulse"
                : ""
            }`}
          >
            <CardHeader>
              <CardTitle>Issue / Return Gold (Append-Only)</CardTitle>
              <CardDescription>Automatically converts gross weight &amp; purity into fine-gold equivalents</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2.5 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2"
                  value={txForm.karigarId}
                  onChange={(e) => setTxForm({ ...txForm, karigarId: e.target.value })}
                >
                  {karigars.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.name} ({k.karigarType})
                    </option>
                  ))}
                </select>
                <select
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2"
                  value={txForm.direction}
                  onChange={(e) => setTxForm({ ...txForm, direction: e.target.value as "IN" | "OUT" })}
                >
                  <option value="IN">Issue Gold to Karigar (IN)</option>
                  <option value="OUT">Receive Gold from Karigar (OUT)</option>
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2"
                  value={txForm.purityLabel}
                  onChange={(e) => setTxForm({ ...txForm, purityLabel: e.target.value })}
                >
                  {["24K (999)", "22K (916)", "18K (750)", "14K (585)"].map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <Input
                  type="number"
                  step="0.001"
                  placeholder="Gross g"
                  value={txForm.grossWeightG}
                  onChange={(e) => setTxForm({ ...txForm, grossWeightG: e.target.value })}
                />
                <select
                  className="h-9 rounded-lg border border-slate-200 bg-white px-2"
                  value={txForm.referenceType}
                  onChange={(e) =>
                    setTxForm({
                      ...txForm,
                      referenceType: e.target.value as "JOB_ISSUE" | "JOB_RETURN" | "SCRAP" | "ADJUSTMENT",
                    })
                  }
                >
                  <option value="JOB_ISSUE">Job Issue</option>
                  <option value="JOB_RETURN">Job Return</option>
                  <option value="SCRAP">Scrap</option>
                  <option value="ADJUSTMENT">Adjustment</option>
                </select>
              </div>
              <Input
                placeholder="Description"
                value={txForm.description}
                onChange={(e) => setTxForm({ ...txForm, description: e.target.value })}
              />
              <Button onClick={() => post({ action: "METAL_LEDGER_TX", ...txForm, grossWeightG: Number(txForm.grossWeightG) })}>
                <Plus className="h-3.5 w-3.5" /> Post Ledger Entry
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Append-Only Karigar Metal Ledger</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2">Date</th>
                      <th className="py-2">Karigar</th>
                      <th className="py-2">Type</th>
                      <th className="py-2">Purity</th>
                      <th className="py-2 text-right">Gross (g)</th>
                      <th className="py-2 text-right">Fine (g)</th>
                      <th className="py-2">Description</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {ledger.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 text-slate-500">{new Date(l.createdAt).toLocaleDateString("en-IN")}</td>
                        <td className="py-2 font-medium">{l.karigar?.name ?? "—"}</td>
                        <td className="py-2">
                          <Badge variant={l.direction === "IN" ? "warning" : "success"}>
                            {l.direction === "IN" ? "ISSUED" : "RETURNED"}
                          </Badge>
                        </td>
                        <td className="py-2">{l.purityLabel}</td>
                        <td className="py-2 text-right tabular-nums">{Number(l.grossWeightG).toFixed(3)}</td>
                        <td className="py-2 text-right font-semibold tabular-nums">{Number(l.fineWeightG).toFixed(3)}</td>
                        <td className="py-2 text-slate-600">{l.description}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Add / Edit Karigar Modal with Type Dropdown + Aadhaar + Personal Details */}
      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Karigar Details" : "Add New Karigar"}</DialogTitle>
            <DialogDescription>
              Select Karigar Type (Making, Setting, Casting, etc.) and fill in Aadhaar, KYC, address &amp; workshop limits.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={saveKarigar} className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="sm:col-span-2">
                <label className="font-medium text-slate-700">Full Name *</label>
                <Input
                  placeholder="e.g. Rameshbhai Soni"
                  value={karForm.name}
                  onChange={(e) => setKarForm({ ...karForm, name: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="font-medium text-slate-700">Karigar Type *</label>
                <select
                  value={karForm.karigarType}
                  onChange={(e) => setKarForm({ ...karForm, karigarType: e.target.value })}
                  className="mt-1 h-9 w-full rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium"
                >
                  {KARIGAR_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="font-medium text-slate-700">Mobile Phone *</label>
                <Input
                  placeholder="10-digit mobile"
                  value={karForm.phone}
                  onChange={(e) => setKarForm({ ...karForm, phone: e.target.value })}
                  required
                />
              </div>
              <div>
                <label className="font-medium text-slate-700">Emergency Contact</label>
                <Input
                  placeholder="Family / alternate phone"
                  value={karForm.emergencyContact}
                  onChange={(e) => setKarForm({ ...karForm, emergencyContact: e.target.value })}
                />
              </div>
              <div>
                <label className="font-medium text-slate-700">Craft Specialty</label>
                <Input
                  placeholder="e.g. Ladies Rings, Kundan"
                  value={karForm.specialty}
                  onChange={(e) => setKarForm({ ...karForm, specialty: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="font-medium text-slate-700">Aadhaar Number</label>
                <Input
                  placeholder="12-digit Aadhaar (e.g. 1234 5678 9012)"
                  value={karForm.aadhaarNumber}
                  onChange={(e) => setKarForm({ ...karForm, aadhaarNumber: e.target.value })}
                />
              </div>
              <div>
                <label className="font-medium text-slate-700">PAN Number</label>
                <Input
                  placeholder="e.g. ABCDE1234F"
                  value={karForm.panNumber}
                  onChange={(e) => setKarForm({ ...karForm, panNumber: e.target.value })}
                />
              </div>
              <div>
                <label className="font-medium text-slate-700">Bank Account / UPI</label>
                <Input
                  placeholder="Account / UPI ID for labour"
                  value={karForm.bankAccount}
                  onChange={(e) => setKarForm({ ...karForm, bankAccount: e.target.value })}
                />
              </div>
            </div>

            <div>
              <label className="font-medium text-slate-700">Full Residential / Workshop Address</label>
              <Textarea
                rows={2}
                placeholder="House/Shop no, Street, Area..."
                value={karForm.address}
                onChange={(e) => setKarForm({ ...karForm, address: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <div className="sm:col-span-2">
                <label className="font-medium text-slate-700">City</label>
                <Input value={karForm.city} onChange={(e) => setKarForm({ ...karForm, city: e.target.value })} />
              </div>
              <div>
                <label className="font-medium text-slate-700">State</label>
                <Input value={karForm.state} onChange={(e) => setKarForm({ ...karForm, state: e.target.value })} />
              </div>
              <div>
                <label className="font-medium text-slate-700">Pincode</label>
                <Input value={karForm.pincode} onChange={(e) => setKarForm({ ...karForm, pincode: e.target.value })} />
              </div>
              <div>
                <label className="font-medium text-slate-700">Wastage %</label>
                <Input
                  type="number"
                  step="0.1"
                  value={karForm.wastageAllowancePct}
                  onChange={(e) => setKarForm({ ...karForm, wastageAllowancePct: e.target.value })}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="font-medium text-slate-700">Max Concurrent Jobs</label>
                <Input
                  type="number"
                  value={karForm.maxConcurrentJobs}
                  onChange={(e) => setKarForm({ ...karForm, maxConcurrentJobs: e.target.value })}
                />
              </div>
              <div className="sm:col-span-2">
                <label className="font-medium text-slate-700">Notes</label>
                <Input
                  placeholder="Optional verification or labour rate notes"
                  value={karForm.notes}
                  onChange={(e) => setKarForm({ ...karForm, notes: e.target.value })}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancel
              </Button>
              <Button type="submit">{editingId ? "Save Changes" : "Save Karigar"}</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Guided Diff Explainer & 1-Click Fix Dialog */}
      <Dialog open={Boolean(diffDialogKarigar)} onOpenChange={(o) => !o && setDiffDialogKarigar(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-base">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Why is there a Diff? ({diffDialogKarigar?.karigar.name})
            </DialogTitle>
            <DialogDescription className="text-xs">
              Simple breakdown of all {diffDialogKarigar?.rowCount ?? 0} ledger entries and how to resolve it safely.
            </DialogDescription>
          </DialogHeader>
          {diffDialogKarigar && (
            <div className="space-y-3 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5 tabular-nums" data-no-translate>
                <div className="flex justify-between">
                  <span className="text-slate-600">Gold Issued (IN)</span>
                  <span className="font-semibold">{diffDialogKarigar.issued} g</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">− Returned Ready (OUT)</span>
                  <span className="font-semibold">{diffDialogKarigar.returned} g</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">− Dust / Scrap</span>
                  <span className="font-semibold text-emerald-700">{diffDialogKarigar.scrap} g</span>
                </div>
                <div className="flex justify-between border-t border-slate-200 pt-1.5">
                  <span className="font-semibold text-slate-800">= Expected Balance</span>
                  <span className="font-bold text-slate-900">{diffDialogKarigar.expected} g</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-600">Cached Karigar Balance</span>
                  <span className="font-semibold">{diffDialogKarigar.ledgerBalance} g</span>
                </div>
                <div className="flex justify-between border-t border-amber-200 bg-amber-50/80 -mx-3 px-3 py-1.5 rounded-b-xl">
                  <span className="font-bold text-amber-800">Difference</span>
                  <span className="font-bold text-red-700">{diffDialogKarigar.diff} g</span>
                </div>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed">
                This usually happens when an old job/entry was deleted or adjusted outside the append-only ledger. Use <b>Sync Balance from Ledger</b> to match the cached balance to the exact sum of all recorded entries (fully audited), OR jump to the ledger form to post a missing scrap/return entry.
              </p>
              <div className="flex flex-col gap-2 pt-1">
                <Button
                  type="button"
                  onClick={async () => {
                    const ok = await post({
                      action: "RECONCILE_KARIGAR_BALANCE",
                      karigarId: diffDialogKarigar.karigar.id,
                    });
                    if (ok) setDiffDialogKarigar(null);
                  }}
                >
                  Sync Balance from Ledger (Set Diff to 0.0000 g)
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const target = diffDialogKarigar;
                    setDiffDialogKarigar(null);
                    setActiveTab("ledger");
                    setTxForm((f) => ({
                      ...f,
                      karigarId: target.karigar.id,
                      direction: Number(target.diff) < 0 ? "OUT" : "IN",
                      grossWeightG: Math.abs(Number(target.diff)).toFixed(3),
                      referenceType: "ADJUSTMENT",
                      description: `Reconcile diff (${target.diff}g) for ${target.karigar.name}`,
                    }));
                    setHighlightLedgerForm(true);
                    window.setTimeout(() => {
                      document.getElementById("karigar-ledger-fix-form")?.scrollIntoView({ behavior: "smooth", block: "center" });
                    }, 120);
                    window.setTimeout(() => setHighlightLedgerForm(false), 4500);
                  }}
                >
                  Go to Ledger &amp; Highlight Fix Form
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Delete Karigar Confirmation Dialog */}
      <Dialog open={Boolean(deleteTarget)} onOpenChange={() => setDeleteTarget(null)}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Karigar?</DialogTitle>
            <DialogDescription>
              Are you sure you want to remove <b>{deleteTarget?.name}</b> ({deleteTarget?.code})? Historical ledger records remain audited.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => setDeleteTarget(null)}>
              Cancel
            </Button>
            <Button type="button" variant="destructive" onClick={confirmDelete}>
              Confirm Delete
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <VoiceCommandDialog
        open={voiceAddOpen}
        onOpenChange={setVoiceAddOpen}
        title="AI Voice Add Karigar"
        description="Speak naturally in Gujarati, Hindi, or English (name, optional phone & specialty) — e.g. 'રમેશભાઈ સોની 9825011122' or 'Mahesh Patel casting'."
        placeholder="e.g. Rameshbhai Soni 9825099887 Bangles  OR  નવો કારીગર રમેશભાઈ સોની 9825011122"
        submitLabel="Add Karigar"
        preferredTool="create_karigar"
        examples={[
          "Add karigar Sureshbhai Soni phone 9825099887 specialty Bangles",
          "Maheshbhai Patel 9898012345 Casting",
          "નવો કારીગર રમેશભાઈ સોની 9825011122",
        ]}
        onResult={async () => {
          await load();
        }}
      />

      <VoiceEntryModal open={voiceOpen} onOpenChange={setVoiceOpen} onConfirmed={() => void load()} />
    </div>
  );
}
