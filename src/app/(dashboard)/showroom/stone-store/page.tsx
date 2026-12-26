"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowLeftRight, Gem, History, PackagePlus, RefreshCw, Search, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type StoneStatus = "AVAILABLE" | "ON_MEMO" | "WITH_KARIGAR" | "SET" | "RETURNED" | "SOLD" | "LOST" | "RETURNED_TO_SUPPLIER";
type MoveType = "JOB_ISSUE" | "JOB_RETURN" | "STONE_SET" | "MEMO_OUT" | "MEMO_RETURN" | "SALE" | "LOSS" | "SUPPLIER_RETURN" | "BRANCH_TRANSFER";

interface StoneMovement {
  id: string;
  movementType: string;
  fromStatus: StoneStatus | null;
  toStatus: StoneStatus;
  notes: string | null;
  reference: string | null;
  createdAt: string;
  jobCard: { id: string; jobCardNo: string } | null;
  recordedBy: { name: string };
}

interface Stone {
  id: string;
  stoneNo: string;
  stoneType: string;
  certificateNo: string | null;
  carat: string;
  shape: string | null;
  colorGrade: string | null;
  clarityGrade: string | null;
  cutGrade: string | null;
  labName: string | null;
  lotNo: string | null;
  sourceType: string;
  ownershipType: string;
  costInr: string;
  currentStatus: StoneStatus;
  supplier: { id: string; name: string } | null;
  customer: { id: string; name: string } | null;
  branch: { id: string; name: string; code: string } | null;
  currentJobCard: { id: string; jobCardNo: string } | null;
  movements: StoneMovement[];
}

interface Party { id: string; name: string; phone?: string }
interface Branch { id: string; name: string; code: string }
interface JobCard { id: string; jobCardNo: string }

const statuses: StoneStatus[] = ["AVAILABLE", "ON_MEMO", "WITH_KARIGAR", "SET", "RETURNED", "SOLD", "LOST", "RETURNED_TO_SUPPLIER"];
const statusLabels: Record<StoneStatus, string> = {
  AVAILABLE: "In stock",
  ON_MEMO: "On memo",
  WITH_KARIGAR: "With karigar",
  SET: "Set in job",
  RETURNED: "Returned",
  SOLD: "Sold",
  LOST: "Lost",
  RETURNED_TO_SUPPLIER: "Returned to supplier",
};
const allowedMoves: Record<StoneStatus, MoveType[]> = {
  AVAILABLE: ["JOB_ISSUE", "MEMO_OUT", "SALE", "LOSS", "SUPPLIER_RETURN", "BRANCH_TRANSFER"],
  ON_MEMO: ["MEMO_RETURN", "SUPPLIER_RETURN", "BRANCH_TRANSFER"],
  WITH_KARIGAR: ["JOB_RETURN", "STONE_SET", "LOSS"],
  SET: ["SALE"],
  RETURNED: ["JOB_ISSUE", "MEMO_OUT", "SALE", "LOSS", "SUPPLIER_RETURN", "BRANCH_TRANSFER"],
  SOLD: [],
  LOST: [],
  RETURNED_TO_SUPPLIER: [],
};
const moveLabels: Record<MoveType, string> = {
  JOB_ISSUE: "Issue to job card",
  JOB_RETURN: "Return from job card",
  STONE_SET: "Mark set in job",
  MEMO_OUT: "Send on memo",
  MEMO_RETURN: "Receive memo return",
  SALE: "Record sale",
  LOSS: "Record missing / lost",
  SUPPLIER_RETURN: "Return to supplier",
  BRANCH_TRANSFER: "Transfer branch",
};

function statusVariant(status: StoneStatus): "success" | "warning" | "destructive" | "secondary" | "default" {
  if (["AVAILABLE", "RETURNED"].includes(status)) return "success";
  if (["ON_MEMO", "WITH_KARIGAR", "SET"].includes(status)) return "warning";
  if (status === "LOST") return "destructive";
  if (status === "SOLD" || status === "RETURNED_TO_SUPPLIER") return "secondary";
  return "default";
}

function movementLabel(type: string) {
  const labels: Record<string, string> = {
    PURCHASE_RECEIPT: "Purchase received",
    MEMO_RECEIPT: "Memo received",
    CUSTOMER_RECEIPT: "Customer stone received",
    OPENING_BALANCE: "Opening balance",
    ...moveLabels,
  };
  return labels[type] ?? type.replaceAll("_", " ");
}

export default function StoneStorePage() {
  const [stones, setStones] = useState<Stone[]>([]);
  const [suppliers, setSuppliers] = useState<Party[]>([]);
  const [customers, setCustomers] = useState<Party[]>([]);
  const [branches, setBranches] = useState<Branch[]>([]);
  const [jobCards, setJobCards] = useState<JobCard[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [receipt, setReceipt] = useState({
    stoneNo: "",
    stoneType: "DIAMOND",
    sourceType: "PURCHASE",
    carat: "",
    certificateNo: "",
    shape: "",
    colorGrade: "",
    clarityGrade: "",
    cutGrade: "",
    labName: "",
    lotNo: "",
    customerId: "",
    supplierId: "",
    branchId: "",
    costInr: "0",
    reference: "",
    notes: "",
  });
  const [move, setMove] = useState({
    stoneId: "",
    movementType: "JOB_ISSUE" as MoveType,
    jobCardId: "",
    branchId: "",
    supplierId: "",
    reference: "",
    notes: "",
  });

  async function load(search = query) {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/showroom/stones${search ? `?q=${encodeURIComponent(search)}` : ""}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : `Could not load stones (HTTP ${res.status}).`);
      const loadedStones = (data.stones ?? []) as Stone[];
      setStones(loadedStones);
      setSuppliers(data.suppliers ?? []);
      setCustomers(data.customers ?? []);
      setBranches(data.branches ?? []);
      setJobCards(data.jobCards ?? []);
      setMove((current) => {
        const selected = loadedStones.find((stone) => stone.id === current.stoneId) ?? loadedStones[0];
        if (!selected) return current;
        const options = allowedMoves[selected.currentStatus];
        return {
          ...current,
          stoneId: selected.id,
          movementType: options.includes(current.movementType) ? current.movementType : (options[0] ?? "SALE"),
          jobCardId: selected.currentJobCard?.id ?? "",
          supplierId: selected.supplier?.id ?? "",
          branchId: "",
        };
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to load stone inventory.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => void load(query), query ? 250 : 0);
    return () => window.clearTimeout(timer);
  }, [query]);

  const summary = useMemo(() => {
    const stockStatuses = new Set(["AVAILABLE", "RETURNED"]);
    const stock = stones.filter((stone) => stockStatuses.has(stone.currentStatus)).length;
    const memo = stones.filter((stone) => stone.currentStatus === "ON_MEMO").length;
    const workshop = stones.filter((stone) => ["WITH_KARIGAR", "SET"].includes(stone.currentStatus)).length;
    const missing = stones.filter((stone) => stone.currentStatus === "LOST").length;
    return { stock, memo, workshop, missing };
  }, [stones]);

  const selectedStone = stones.find((stone) => stone.id === move.stoneId) ?? null;
  const movementOptions = selectedStone ? allowedMoves[selectedStone.currentStatus] : [];
  const needsJob = ["JOB_ISSUE", "JOB_RETURN", "STONE_SET"].includes(move.movementType) || (move.movementType === "LOSS" && selectedStone?.currentStatus === "WITH_KARIGAR");
  const needsSupplier = ["MEMO_OUT", "SUPPLIER_RETURN"].includes(move.movementType);
  const showSupplier = needsSupplier || move.movementType === "MEMO_RETURN";

  async function submit(payload: Record<string, unknown>, reset?: () => void) {
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const res = await fetch("/api/showroom/stones", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(typeof data.error === "string" ? data.error : `Save failed (HTTP ${res.status}).`);
      reset?.();
      setMessage(data.replayed ? "This request was already saved." : "Stone inventory updated.");
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Unable to save stone movement.");
    } finally {
      setSaving(false);
    }
  }

  function changeSelectedStone(stoneId: string) {
    const stone = stones.find((item) => item.id === stoneId);
    const options = stone ? allowedMoves[stone.currentStatus] : [];
    setMove((current) => ({
      ...current,
      stoneId,
      movementType: options[0] ?? "SALE",
      jobCardId: stone?.currentJobCard?.id ?? "",
      supplierId: stone?.supplier?.id ?? "",
      branchId: "",
      notes: "",
    }));
  }

  return (
    <div className="space-y-6 animate-soft-in">
      <header className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-wrap justify-between items-center gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#D2AB62] to-[#B68938] text-white shadow-[0_4px_12px_rgba(200,159,83,0.3)]">
            <Gem className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-bold text-slate-900 text-xl sm:text-2xl tracking-[-0.02em]">Stone Store</h1>
            <p className="mt-0.5 text-slate-500 text-xs">Individually tagged stones, certificates, locations &amp; traceable movement history.</p>
          </div>
        </div>
        <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </header>

      {error && <div role="alert" className="bg-red-50 px-4 py-3 border border-red-200 rounded-xl text-red-700 text-xs font-medium">{error}</div>}
      {message && <div role="status" className="bg-emerald-50 px-4 py-3 border border-emerald-200 rounded-xl text-emerald-700 text-xs font-medium">{message}</div>}

      <div className="gap-4 grid grid-cols-2 xl:grid-cols-4">
        {[
          { label: "In Stock", count: summary.stock, tone: "text-emerald-700", bar: "border-t-emerald-500", sub: "Available for finder & jobs" },
          { label: "On Memo", count: summary.memo, tone: "text-amber-700", bar: "border-t-amber-500", sub: "Out on customer/dealer memo" },
          { label: "With Workshop", count: summary.workshop, tone: "text-[#4F46E5]", bar: "border-t-[#4F46E5]", sub: "Issued to active job cards" },
          { label: "Missing / Lost", count: summary.missing, tone: "text-red-600", bar: "border-t-red-500", sub: "Needs review / recovery" },
        ].map((item) => (
          <Card key={item.label} className={`overflow-hidden border-t-[3px] ${item.bar} hover:shadow-[0_8px_22px_rgba(15,23,42,0.06)] transition-all`}>
            <CardContent className="p-5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
              <p className={`mt-2 text-3xl font-extrabold tabular-nums tracking-tight ${item.tone}`}>{item.count}</p>
              <p className="mt-1 text-[11px] text-slate-400">{item.sub}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="gap-4 grid xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#FBF6EB] text-[#9A7127]">
                <PackagePlus className="w-4 h-4" />
              </span>
              Receive and Tag a Stone
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="gap-3 grid sm:grid-cols-2" onSubmit={(event) => {
              event.preventDefault();
              void submit({
                action: "RECEIVE_STONE",
                ...receipt,
                carat: Number(receipt.carat),
                costInr: Number(receipt.costInr),
                idempotencyKey: crypto.randomUUID(),
              }, () => setReceipt((current) => ({ ...current, stoneNo: "", carat: "", certificateNo: "", lotNo: "", reference: "", notes: "" })));
            }}>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Internal stone / tag no. *
                <Input required maxLength={40} value={receipt.stoneNo} onChange={(e) => setReceipt({ ...receipt, stoneNo: e.target.value })} placeholder="e.g. ST-0001" />
              </label>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Intake source *
                <select required className="bg-white px-3 border border-slate-200/90 rounded-xl w-full h-9.5 text-sm text-slate-900" value={receipt.sourceType} onChange={(e) => setReceipt({ ...receipt, sourceType: e.target.value, customerId: e.target.value === "CUSTOMER" ? receipt.customerId : "" })}>
                  <option value="PURCHASE">Purchase</option><option value="MEMO">Received on memo</option><option value="CUSTOMER">Customer-owned stone</option><option value="OPENING_BALANCE">Opening stock</option>
                </select>
              </label>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Stone type
                <select className="bg-white px-3 border border-slate-200/90 rounded-xl w-full h-9.5 text-sm text-slate-900" value={receipt.stoneType} onChange={(e) => setReceipt({ ...receipt, stoneType: e.target.value })}>
                  <option value="DIAMOND">Diamond</option><option value="GEMSTONE">Gemstone</option><option value="OTHER">Other</option>
                </select>
              </label>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Carat *
                <Input required type="number" min="0.0001" step="0.0001" value={receipt.carat} onChange={(e) => setReceipt({ ...receipt, carat: e.target.value })} placeholder="0.5000" />
              </label>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Certificate no.
                <Input value={receipt.certificateNo} onChange={(e) => setReceipt({ ...receipt, certificateNo: e.target.value })} placeholder="Lab report number" />
              </label>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Lab
                <Input value={receipt.labName} onChange={(e) => setReceipt({ ...receipt, labName: e.target.value })} placeholder="GIA / IGI / other" />
              </label>
              <div className="gap-2 grid grid-cols-2">
                <label className="space-y-1 font-medium text-slate-600 text-xs">Shape
                  <Input value={receipt.shape} onChange={(e) => setReceipt({ ...receipt, shape: e.target.value })} placeholder="Round" />
                </label>
                <label className="space-y-1 font-medium text-slate-600 text-xs">Lot no.
                  <Input value={receipt.lotNo} onChange={(e) => setReceipt({ ...receipt, lotNo: e.target.value })} />
                </label>
              </div>
              <div className="gap-2 grid grid-cols-3">
                <label className="space-y-1 font-medium text-slate-600 text-xs">Colour
                  <Input value={receipt.colorGrade} onChange={(e) => setReceipt({ ...receipt, colorGrade: e.target.value })} placeholder="D" />
                </label>
                <label className="space-y-1 font-medium text-slate-600 text-xs">Clarity
                  <Input value={receipt.clarityGrade} onChange={(e) => setReceipt({ ...receipt, clarityGrade: e.target.value })} placeholder="VS1" />
                </label>
                <label className="space-y-1 font-medium text-slate-600 text-xs">Cut
                  <Input value={receipt.cutGrade} onChange={(e) => setReceipt({ ...receipt, cutGrade: e.target.value })} placeholder="Excellent" />
                </label>
              </div>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Supplier{receipt.sourceType === "MEMO" ? " *" : ""}
                <select required={receipt.sourceType === "MEMO"} className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={receipt.supplierId} onChange={(e) => setReceipt({ ...receipt, supplierId: e.target.value })}>
                  <option value="">Not linked</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                </select>
              </label>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Branch / location
                <select className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={receipt.branchId} onChange={(e) => setReceipt({ ...receipt, branchId: e.target.value })}>
                  <option value="">Not assigned</option>{branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.code} — {branch.name}</option>)}
                </select>
              </label>
              {receipt.sourceType === "CUSTOMER" && <label className="space-y-1 sm:col-span-2 font-medium text-slate-600 text-xs">Owner customer *
                <select required className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={receipt.customerId} onChange={(e) => setReceipt({ ...receipt, customerId: e.target.value })}>
                  <option value="">Choose customer</option>{customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.name}{customer.phone ? ` — ${customer.phone}` : ""}</option>)}
                </select>
              </label>}
              <label className="space-y-1 font-medium text-slate-600 text-xs">Cost (₹)
                <Input type="number" min="0" step="0.01" value={receipt.costInr} onChange={(e) => setReceipt({ ...receipt, costInr: e.target.value })} />
              </label>
              <label className="space-y-1 font-medium text-slate-600 text-xs">Invoice / reference
                <Input value={receipt.reference} onChange={(e) => setReceipt({ ...receipt, reference: e.target.value })} />
              </label>
              <label className="space-y-1 sm:col-span-2 font-medium text-slate-600 text-xs">Notes
                <Input value={receipt.notes} onChange={(e) => setReceipt({ ...receipt, notes: e.target.value })} maxLength={1000} />
              </label>
              <Button className="sm:col-span-2" type="submit" disabled={saving}>
                <PackagePlus className="mr-2 w-4 h-4" /> {saving ? "Saving…" : "Receive stone"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2"><ArrowLeftRight className="w-4 h-4" /> Record a stock movement</CardTitle></CardHeader>
          <CardContent>
            {stones.length === 0 ? <p className="bg-slate-50 p-4 rounded-lg text-slate-500 text-sm">Receive a stone first, then its movements will be recorded here.</p> : (
              <form className="space-y-3" onSubmit={(event) => {
                event.preventDefault();
                void submit({
                  action: "MOVE_STONE",
                  ...move,
                  jobCardId: needsJob ? move.jobCardId : undefined,
                  branchId: move.movementType === "BRANCH_TRANSFER" ? move.branchId : undefined,
                  supplierId: showSupplier ? move.supplierId : undefined,
                  idempotencyKey: crypto.randomUUID(),
                }, () => setMove((current) => ({ ...current, notes: "", reference: "" })));
              }}>
                <label className="block space-y-1 font-medium text-slate-600 text-xs">Stone
                  <select className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={move.stoneId} onChange={(e) => changeSelectedStone(e.target.value)}>
                    {stones.filter((stone) => allowedMoves[stone.currentStatus].length > 0).map((stone) => <option key={stone.id} value={stone.id}>{stone.stoneNo} • {Number(stone.carat).toFixed(4)} ct • {statusLabels[stone.currentStatus]}</option>)}
                  </select>
                </label>
                <label className="block space-y-1 font-medium text-slate-600 text-xs">Movement
                  <select className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={move.movementType} onChange={(e) => setMove({ ...move, movementType: e.target.value as MoveType, jobCardId: selectedStone?.currentJobCard?.id ?? "" })}>
                    {movementOptions.map((option) => <option key={option} value={option}>{moveLabels[option]}</option>)}
                  </select>
                </label>
                {needsJob && <label className="block space-y-1 font-medium text-slate-600 text-xs">Job card *
                  <select required className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={move.jobCardId} onChange={(e) => setMove({ ...move, jobCardId: e.target.value })}>
                    <option value="">Choose open job card</option>{jobCards.map((job) => <option key={job.id} value={job.id}>{job.jobCardNo}</option>)}
                  </select>
                </label>}
                {move.movementType === "BRANCH_TRANSFER" && <label className="block space-y-1 font-medium text-slate-600 text-xs">Destination branch *
                  <select required className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={move.branchId} onChange={(e) => setMove({ ...move, branchId: e.target.value })}>
                    <option value="">Choose destination</option>{branches.filter((branch) => branch.id !== selectedStone?.branch?.id).map((branch) => <option key={branch.id} value={branch.id}>{branch.code} — {branch.name}</option>)}
                  </select>
                </label>}
                {showSupplier && <label className="block space-y-1 font-medium text-slate-600 text-xs">{move.movementType === "MEMO_OUT" ? "Memo supplier *" : move.movementType === "MEMO_RETURN" ? "Memo supplier" : "Return to supplier *"}
                  <select required={needsSupplier} className="bg-white px-2 border border-slate-200 rounded-lg w-full h-9 text-sm" value={move.supplierId} onChange={(e) => setMove({ ...move, supplierId: e.target.value })}>
                    <option value="">Choose supplier</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}
                  </select>
                </label>}
                {move.movementType === "LOSS" && <p className="flex items-start gap-2 bg-amber-50 p-3 border border-amber-200 rounded-lg text-amber-800 text-xs"><TriangleAlert className="mt-0.5 w-4 h-4 shrink-0" /> A reason is required and the event is permanently added to the movement history.</p>}
                <div className="gap-3 grid sm:grid-cols-2">
                  <label className="space-y-1 font-medium text-slate-600 text-xs">Reference
                    <Input value={move.reference} onChange={(e) => setMove({ ...move, reference: e.target.value })} />
                  </label>
                  <label className="space-y-1 font-medium text-slate-600 text-xs">Notes{move.movementType === "LOSS" ? " *" : ""}
                    <Input required={move.movementType === "LOSS"} value={move.notes} onChange={(e) => setMove({ ...move, notes: e.target.value })} maxLength={1000} />
                  </label>
                </div>
                <Button type="submit" disabled={saving || !selectedStone || movementOptions.length === 0}>
                  <ArrowLeftRight className="mr-2 w-4 h-4" /> {saving ? "Saving…" : "Record movement"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row flex-wrap justify-between items-center gap-3">
          <CardTitle>Individual stone inventory</CardTitle>
          <div className="relative w-full sm:max-w-xs">
            <Search className="top-2.5 left-2.5 absolute w-4 h-4 text-slate-400" />
            <Input className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tag, certificate, lab, lot…" />
          </div>
        </CardHeader>
        <CardContent>
          {loading && stones.length === 0 ? <p className="py-8 text-slate-500 text-sm text-center">Loading stones…</p> : stones.length === 0 ? <p className="py-8 text-slate-500 text-sm text-center">No individually tagged stones yet.</p> : (
            <div className="space-y-3">
              {stones.map((stone) => (
                <details key={stone.id} className="group bg-white open:shadow-sm border border-slate-200 rounded-xl">
                  <summary className="[&::-webkit-details-marker]:hidden flex flex-wrap justify-between items-center gap-3 p-4 cursor-pointer list-none">
                    <div className="flex-1 min-w-55">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono font-semibold text-indigo-700">{stone.stoneNo}</span>
                        <Badge variant={statusVariant(stone.currentStatus)}>{statusLabels[stone.currentStatus]}</Badge>
                        {stone.ownershipType === "CUSTOMER" && <Badge variant="secondary">Customer-owned</Badge>}
                      </div>
                      <p className="mt-1 text-slate-500 text-xs">{stone.stoneType} · {Number(stone.carat).toFixed(4)} ct · {stone.shape || "Shape not set"} · {stone.colorGrade || "—"}/{stone.clarityGrade || "—"}/{stone.cutGrade || "—"}</p>
                    </div>
                    <div className="text-slate-500 text-xs text-right">
                      <p>{stone.certificateNo ? `${stone.labName || "Certificate"} ${stone.certificateNo}` : "No certificate recorded"}</p>
                      <p>{stone.branch?.name || "No branch"}{stone.currentJobCard ? ` · ${stone.currentJobCard.jobCardNo}` : ""}</p>
                    </div>
                  </summary>
                  <div className="gap-4 grid md:grid-cols-[1fr_2fr] p-4 border-slate-100 border-t">
                    <div className="space-y-1 text-slate-600 text-xs">
                      <p>Source: <span className="font-medium">{stone.sourceType.replaceAll("_", " ")}</span></p>
                      <p>Supplier: <span className="font-medium">{stone.supplier?.name || "—"}</span></p>
                      {stone.customer && <p>Owner: <span className="font-medium">{stone.customer.name}</span></p>}
                      <p>Lot: <span className="font-medium">{stone.lotNo || "—"}</span></p>
                      <p>Cost: <span className="font-medium">₹{Number(stone.costInr).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span></p>
                    </div>
                    <div>
                      <p className="flex items-center gap-1.5 mb-2 font-semibold text-slate-700 text-xs"><History className="w-3.5 h-3.5" /> Append-only movement history</p>
                      <div className="space-y-2">
                        {stone.movements.map((event) => (
                          <div key={event.id} className="flex flex-wrap justify-between items-start gap-2 pl-3 border-indigo-200 border-l-2 text-xs">
                            <div>
                              <p className="font-medium text-slate-800">{movementLabel(event.movementType)}{event.jobCard ? ` · ${event.jobCard.jobCardNo}` : ""}</p>
                              <p className="text-slate-500">{event.fromStatus ? `${statusLabels[event.fromStatus]} → ` : ""}{statusLabels[event.toStatus]}{event.notes ? ` · ${event.notes}` : ""}</p>
                            </div>
                            <span className="text-slate-400">{new Date(event.createdAt).toLocaleString("en-IN")} · {event.recordedBy.name}</span>
                          </div>
                        ))}
                        {stone.movements.length === 0 && <p className="text-slate-400 text-xs">No movement history.</p>}
                      </div>
                    </div>
                  </div>
                </details>
              ))}
              {stones.length === 500 && <p className="text-slate-500 text-xs text-center">Showing the latest 500 records. Search by tag, certificate or lot for older records.</p>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}