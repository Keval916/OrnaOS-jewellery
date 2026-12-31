"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Kanban, GripVertical, ArrowRight, CheckCircle2 } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { showToast } from "@/components/ui/toaster";

interface JobCardBoardItem {
  id: string;
  jobCardNo: string;
  batchQty: number;
  purityLabel: string;
  currentStage: string;
  issuedGoldG: string;
  remainingGoldG: string;
  varianceFineG: string;
  dueDate: string;
  productionOrder: { title: string; category: string };
  karigar: { name: string } | null;
}

export default function ProductionKanbanBoardPage() {
  const [jobs, setJobs] = useState<JobCardBoardItem[]>([]);
  const [stages, setStages] = useState<Array<{ stageKey: string; stageName: string }>>([]);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverStage, setDragOverStage] = useState<string | null>(null);
  const [banner, setBanner] = useState("");
  const [restricted, setRestricted] = useState(false);

  // Transfer / Quantity Split modal state
  const [transfer, setTransfer] = useState<{
    jobCard: JobCardBoardItem;
    toStage: string;
    moveQty: string;
    incomingWtG: string;
    outgoingWtG: string;
    scrapWtG: string;
    makingCost: string;
    stoneCost: string;
    notes: string;
    autoAddToShowroom: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    const res = await fetch("/api/manufacturing/job-cards");
    if (res.ok) {
      const d = await res.json();
      setJobs(d.jobCards || []);
      setStages(d.stages || []);
      setRestricted(Boolean(d.restricted));
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function openTransferModal(jobCard: JobCardBoardItem, toStage: string) {
    if (jobCard.currentStage === toStage) return;
    const baseWt = Number(jobCard.remainingGoldG) > 0 ? Number(jobCard.remainingGoldG) : Number(jobCard.issuedGoldG);
    setTransfer({
      jobCard,
      toStage,
      moveQty: String(jobCard.batchQty),
      incomingWtG: baseWt.toFixed(3),
      outgoingWtG: baseWt.toFixed(3),
      scrapWtG: "0.000",
      makingCost: "0",
      stoneCost: "0",
      notes: "",
      autoAddToShowroom: true,
    });
  }

  function updateMoveQty(nextQtyStr: string) {
    if (!transfer) return;
    const qty = Math.max(1, Math.min(transfer.jobCard.batchQty, Number(nextQtyStr || 1)));
    const baseWt =
      Number(transfer.jobCard.remainingGoldG) > 0
        ? Number(transfer.jobCard.remainingGoldG)
        : Number(transfer.jobCard.issuedGoldG);
    const propWt = ((baseWt * qty) / Math.max(1, transfer.jobCard.batchQty)).toFixed(3);
    setTransfer({
      ...transfer,
      moveQty: nextQtyStr,
      incomingWtG: propWt,
      outgoingWtG: propWt,
    });
  }

  async function submitTransfer(e: React.FormEvent) {
    e.preventDefault();
    if (!transfer) return;

    const rawQty = Number(transfer.moveQty || 0);
    if (!Number.isInteger(rawQty) || rawQty < 1 || rawQty > transfer.jobCard.batchQty) {
      showToast.error(`Move quantity must be between 1 and ${transfer.jobCard.batchQty} pcs. Please check before moving.`);
      return;
    }
    const incoming = Number(transfer.incomingWtG || 0);
    const outgoing = Number(transfer.outgoingWtG || 0);
    const scrap = Number(transfer.scrapWtG || 0);
    if (incoming < 0 || outgoing < 0 || scrap < 0) {
      showToast.error("Weights (Incoming, Outgoing, Scrap) cannot be negative.");
      return;
    }
    if (incoming > 0 && outgoing + scrap > incoming * 1.001) {
      showToast.error(
        `Weight mismatch: Outgoing (${outgoing.toFixed(3)}g) + Scrap (${scrap.toFixed(3)}g) = ${(outgoing + scrap).toFixed(3)}g exceeds Incoming (${incoming.toFixed(3)}g). Please resolve calculation first.`
      );
      return;
    }
    if (transfer.toStage === "COMPLETED" && transfer.autoAddToShowroom && outgoing <= 0) {
      showToast.error("Cannot complete job card and add to Showroom with 0g outgoing weight.");
      return;
    }

    setSubmitting(true);
    try {
      const moveQtyNum = rawQty;
      const res = await fetch("/api/manufacturing/job-cards", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          jobCardId: transfer.jobCard.id,
          toStage: transfer.toStage,
          moveQty: moveQtyNum,
          incomingWtG: incoming,
          outgoingWtG: outgoing,
          scrapWtG: scrap,
          makingCost: Number(transfer.makingCost || 0),
          stoneCost: Number(transfer.stoneCost || 0),
          notes: transfer.notes || undefined,
          autoAddToShowroom: transfer.autoAddToShowroom,
        }),
      });
      const d = await res.json().catch(() => ({}));
      if (res.ok) {
        const timeStr = new Date().toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
        const summaryMsg = d.splitJobCard
          ? `Moved ${moveQtyNum}/${transfer.jobCard.batchQty} pcs: ${transfer.jobCard.jobCardNo} (${transfer.jobCard.currentStage}) → ${d.splitJobCard.jobCardNo} (${transfer.toStage}) at ${timeStr}. Variance: ${d.variance.varianceFineG}g.`
          : `Moved ${transfer.jobCard.jobCardNo} (${moveQtyNum} pcs): ${transfer.jobCard.currentStage} → ${transfer.toStage} at ${timeStr}. Fine Variance: ${d.variance.varianceFineG}g (${d.variance.variancePct}%)${
              d.finishedProductId ? " • Auto-stocked in Showroom!" : ""
            }`;
        setBanner(summaryMsg);
        showToast.success(summaryMsg, "Stage Movement Logged");
        setTransfer(null);
        await load();
      } else {
        const errMsg = typeof d?.error === "string" ? d.error : "Could not move job card. Please verify weights and try again.";
        showToast.error(errMsg, "Movement Blocked");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex items-start gap-3.5 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
          <Kanban className="h-5 w-5" />
        </div>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
            Visual Production Kanban Board
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Drag &amp; drop any job card between stages (e.g., Casting → Filing) and log exact quantity &amp; weights.
          </p>
        </div>
      </div>

      {restricted && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 px-3 py-2 text-xs text-slate-700">
          Showing your assigned work progress.
        </div>
      )}

      {banner && (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{banner}</span>
        </div>
      )}

      <div className="flex gap-3.5 overflow-x-auto pb-4">
        {stages.map((st, stageIdx) => {
          const cards = jobs.filter((j) => j.currentStage === st.stageKey);
          const isOver = dragOverStage === st.stageKey;
          const nextStage = stages[stageIdx + 1];

          return (
            <div
              key={st.stageKey}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverStage(st.stageKey);
              }}
              onDragLeave={() => setDragOverStage((prev) => (prev === st.stageKey ? null : prev))}
              onDrop={(e) => {
                e.preventDefault();
                setDragOverStage(null);
                if (restricted) return;
                const id = e.dataTransfer.getData("text/plain") || draggingId;
                const jc = jobs.find((j) => j.id === id);
                if (jc) openTransferModal(jc, st.stageKey);
                setDraggingId(null);
              }}
              className={`min-w-[280px] w-[280px] shrink-0 rounded-2xl border p-3 space-y-2.5 min-h-[440px] transition-all ${
                isOver
                  ? "border-[#4F46E5] bg-indigo-50/75 ring-2 ring-[#4F46E5]/25 shadow-md"
                  : "border-slate-200/80 bg-slate-50/90 shadow-2xs"
              }`}
            >
              <div className="flex items-center justify-between px-1.5 pb-1.5 border-b border-slate-200/70">
                <span className="text-xs font-bold text-slate-800 whitespace-nowrap">{st.stageName}</span>
                <Badge variant={cards.length > 0 ? "default" : "secondary"}>{cards.length}</Badge>
              </div>
              <div className="space-y-2.5">
                {cards.map((jc) => {
                  const overdue = st.stageKey !== "COMPLETED" && new Date(jc.dueDate) < new Date();
                  const shortPurity = jc.purityLabel.split(" ")[0];
                  return (
                    <Card
                      key={jc.id}
                      draggable={!restricted}
                      onDragStart={(e) => {
                        if (restricted) {
                          e.preventDefault();
                          return;
                        }
                        setDraggingId(jc.id);
                        e.dataTransfer.setData("text/plain", jc.id);
                      }}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverStage(null);
                      }}
                      className={`${restricted ? "cursor-default" : "cursor-grab active:cursor-grabbing"} hover:border-[#4F46E5] transition-colors ${
                        draggingId === jc.id ? "opacity-50" : ""
                      }`}
                    >
                      <CardContent className="p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href={`/manufacturing/job-cards?code=${jc.jobCardNo}`}
                            className="font-mono font-semibold text-[#4F46E5] hover:underline flex items-center gap-1 whitespace-nowrap"
                          >
                            <GripVertical className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            {jc.jobCardNo}
                          </Link>
                          <div className="flex items-center gap-1 shrink-0">
                            <Badge variant="gold" className="whitespace-nowrap">{jc.batchQty} pcs</Badge>
                            {overdue && <Badge variant="destructive" className="whitespace-nowrap">Late</Badge>}
                          </div>
                        </div>
                        <p className="font-medium text-slate-900 line-clamp-2 leading-snug">{jc.productionOrder.title}</p>
                        <p className="text-[11px] text-slate-500 truncate">{jc.karigar?.name ?? "Unassigned"}</p>
                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600 pt-1.5 border-t border-slate-100 tabular-nums whitespace-nowrap">
                          <span>{restricted ? shortPurity : `${Number(jc.issuedGoldG).toFixed(2)}g • ${shortPurity}`}</span>
                          <span>Due {jc.dueDate.slice(5, 10)}</span>
                        </div>
                        {!restricted && nextStage && st.stageKey !== "COMPLETED" && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="w-full h-7 text-[11px] mt-1 whitespace-nowrap"
                            onClick={() => openTransferModal(jc, nextStage.stageKey)}
                          >
                            Move to {nextStage.stageName} <ArrowRight className="h-3 w-3 shrink-0" />
                          </Button>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Stage Transfer & Quantity Split Dialog */}
      <Dialog open={Boolean(transfer)} onOpenChange={() => setTransfer(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>
              Move Batch: {transfer?.jobCard.currentStage} → {transfer?.toStage}
            </DialogTitle>
            <DialogDescription>
              {transfer?.jobCard.jobCardNo} • {transfer?.jobCard.productionOrder.title} ({transfer?.jobCard.batchQty} pcs in{" "}
              {transfer?.jobCard.currentStage})
            </DialogDescription>
          </DialogHeader>

          {transfer && (
            <form onSubmit={submitTransfer} className="space-y-3 text-xs">
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-1.5">
                <label className="font-semibold text-slate-900 block">
                  How many pieces/rings to move to {transfer.toStage}? (Max {transfer.jobCard.batchQty})
                </label>
                <div className="flex items-center gap-3">
                  <Input
                    type="number"
                    min={1}
                    max={transfer.jobCard.batchQty}
                    value={transfer.moveQty}
                    onChange={(e) => updateMoveQty(e.target.value)}
                    required
                    className="w-28 font-semibold"
                  />
                  <span className="text-slate-600">
                    {Number(transfer.moveQty || 0) < transfer.jobCard.batchQty ? (
                      <>
                        <b>{transfer.jobCard.batchQty - Number(transfer.moveQty || 0)} pcs</b> will stay in{" "}
                        <b>{transfer.jobCard.currentStage}</b>
                      </>
                    ) : (
                      "Moving full batch"
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="font-medium">Incoming Wt (g)</label>
                  <Input
                    type="number"
                    step="0.001"
                    value={transfer.incomingWtG}
                    onChange={(e) => setTransfer({ ...transfer, incomingWtG: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="font-medium">Outgoing Wt (g)</label>
                  <Input
                    type="number"
                    step="0.001"
                    value={transfer.outgoingWtG}
                    onChange={(e) => setTransfer({ ...transfer, outgoingWtG: e.target.value })}
                    required
                  />
                </div>
                <div>
                  <label className="font-medium">Scrap (g)</label>
                  <Input
                    type="number"
                    step="0.001"
                    value={transfer.scrapWtG}
                    onChange={(e) => setTransfer({ ...transfer, scrapWtG: e.target.value })}
                  />
                </div>
              </div>

              {transfer.toStage === "COMPLETED" && (
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="font-medium">Making Cost (₹)</label>
                    <Input
                      type="number"
                      value={transfer.makingCost}
                      onChange={(e) => setTransfer({ ...transfer, makingCost: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="font-medium">Stone Cost (₹)</label>
                    <Input
                      type="number"
                      value={transfer.stoneCost}
                      onChange={(e) => setTransfer({ ...transfer, stoneCost: e.target.value })}
                    />
                  </div>
                </div>
              )}

              <Input
                placeholder="Notes (optional)"
                value={transfer.notes}
                onChange={(e) => setTransfer({ ...transfer, notes: e.target.value })}
              />

              <div className="flex justify-end gap-2 pt-1">
                <Button type="button" variant="outline" onClick={() => setTransfer(null)}>
                  Cancel
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Moving..." : `Confirm Move (${transfer.moveQty} pcs)`}
                </Button>
              </div>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
