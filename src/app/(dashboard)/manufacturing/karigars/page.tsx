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
  const [voiceAddOpen, setVoiceAddOpen] = useState(false);
  const [voiceAddCmd, setVoiceAddCmd] = useState("");
  const [voiceAddBusy, setVoiceAddBusy] = useState(false);
  const [voiceAddReply, setVoiceAddReply] = useState("");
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
      setKarigars(d.karigars || []);
      setLedger(d.ledger || []);
      if (d.karigars?.[0]?.id && !txForm.karigarId) {
        setTxForm((f) => ({ ...f, karigarId: d.karigars[0].id }));
      }
    }
  }

  useEffect(() => {
    void load();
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Scale className="h-5 w-5 text-[#C9A35C]" />
            Karigar Directory &amp; Metal Ledger
          </h1>
          <p className="text-xs text-slate-500">
            Manage karigar list by work type (Making, Setting, Casting, Polishing, etc.) with Aadhaar, KYC, address &amp; gold balance.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {activeTab === "list" ? (
            <Button variant="outline" onClick={() => { setVoiceAddReply(""); setVoiceAddOpen(true); }} size="sm">
              <Mic className="h-3.5 w-3.5 text-[#4F46E5]" /> AI Voice Add Karigar
            </Button>
          ) : (
            <Button variant="outline" onClick={() => setVoiceOpen(true)} size="sm">
              <Mic className="h-3.5 w-3.5 text-[#4F46E5]" /> AI Voice Gold Issue
            </Button>
          )}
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

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v === "ledger" ? "ledger" : "list")}>
        <TabsList>
          <TabsTrigger value="list">Karigar List ({filteredKarigars.length})</TabsTrigger>
          <TabsTrigger value="ledger">Issue / Return &amp; Metal Ledger ({ledger.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="space-y-4">
          {/* Filter Bar */}
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-sm">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search name, code, phone, Aadhaar, city..."
                className="pl-8 h-9 text-xs"
              />
            </div>

            <div className="flex items-center gap-2 text-xs">
              <span className="font-medium text-slate-600">Karigar Type:</span>
              <select
                value={typeFilter}
                onChange={(e) => {
                  setTypeFilter(e.target.value);
                  void load(e.target.value);
                }}
                className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-800"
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
          <Card>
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
          <Card>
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

      <Dialog open={voiceAddOpen} onOpenChange={setVoiceAddOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Mic className="h-4 w-4 text-[#4F46E5]" /> AI Voice Add Karigar
            </DialogTitle>
            <DialogDescription>
              Speak or type in English, Gujarati, or Hindi — e.g. <i>&ldquo;Add karigar Sureshbhai Soni phone 9825099887 specialty Bangles&rdquo;</i>
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-3 text-xs"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!voiceAddCmd.trim()) return;
              setVoiceAddBusy(true);
              setVoiceAddReply("");
              try {
                const res = await fetch("/api/ai/assistant", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify({ message: voiceAddCmd }),
                });
                const d = await res.json();
                setVoiceAddReply(d.reply || d.error || "Processed.");
                if (res.ok) {
                  await load();
                  setVoiceAddCmd("");
                }
              } finally {
                setVoiceAddBusy(false);
              }
            }}
          >
            <Textarea
              rows={3}
              placeholder="Add karigar Sureshbhai Soni phone 9825099887 specialty Bangles"
              value={voiceAddCmd}
              onChange={(e) => setVoiceAddCmd(e.target.value)}
            />
            {voiceAddReply && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/70 p-2.5 text-slate-800">
                {voiceAddReply}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setVoiceAddOpen(false)}>Close</Button>
              <Button type="submit" disabled={voiceAddBusy || !voiceAddCmd.trim()}>
                {voiceAddBusy ? "Adding..." : "Run AI Add Karigar"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <VoiceEntryModal open={voiceOpen} onOpenChange={setVoiceOpen} onConfirmed={() => void load()} />
    </div>
  );
}
