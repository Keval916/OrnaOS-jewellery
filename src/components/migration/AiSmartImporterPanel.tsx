"use client";

import { useState } from "react";
import {
  Sparkles,
  UploadCloud,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  CheckSquare,
  Wand2,
  OctagonAlert,
  Loader2,
  ArrowRight,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { showToast } from "@/components/ui/toaster";
import { SOFTWARE_PRESETS, type SoftwarePresetKey } from "@/lib/migration/presets";

interface SmartFixProposal {
  id: string;
  kind: "FORMATTING" | "CALCULATION";
  sheet: string;
  rowIndex: number;
  rowNumber: number;
  field: string;
  oldValue: string;
  suggestedValue: string;
  diff?: string;
  formula?: string;
  reason: string;
}

interface HumanReviewIssue {
  id: string;
  severity: "BLOCKER" | "WARNING";
  sheet: string;
  rowIndex: number;
  rowNumber: number;
  field: string;
  value: string;
  reason: string;
  guidance: string;
}

interface HeaderMapping {
  sheet: string;
  from: string;
  to: string;
}

interface CrossCheckItem {
  type: "cross_check";
  label: string;
  status: "OK" | "WARNING" | "BLOCKER";
  detail: string;
}

interface LiveLogEntry {
  key: string;
  sheet: string;
  rowNumber?: number;
  label: string;
  status: "OK" | "FIX_PROPOSED" | "NEEDS_REVIEW" | "WARNING" | "BLOCKER";
  detail: string;
  checksRun?: string[];
}

interface AnalyzeResult {
  fileName: string;
  checksum: string;
  detectedSheets: Array<{ name: string; rowCount: number }>;
  headerMappings: HeaderMapping[];
  totalSheets: number;
  totalRows: number;
  okRows: number;
  fixProposedRows: number;
  issueRows: number;
  formattingFixes: SmartFixProposal[];
  calculationFixes: SmartFixProposal[];
  humanReviewIssues: HumanReviewIssue[];
  crossChecks: CrossCheckItem[];
  autoImportReady: boolean;
  verdictMessage: string;
  strictPassed: boolean;
  rejectedCount: number;
  errors: Array<{ sheet: string; rowNumber: number; reason: string }>;
  totals: {
    customerDueInr: string;
    supplierPayableInr: string;
    totalFineG: string;
    salesGrossInr: string;
    purchasesTotalInr: string;
  };
  verifiedWorkbookBase64: string | null;
}

interface VerifiedResult {
  fileName: string;
  checksum: string;
  appliedCount: number;
  strictPassed: boolean;
  totalRows: number;
  validCount: number;
  rejectedCount: number;
  errors: Array<{ sheet: string; rowNumber: number; reason: string }>;
  verifiedWorkbookBase64: string | null;
  totals: AnalyzeResult["totals"];
}

interface AutoImportedSummary {
  fileName: string;
  totalRows: number;
  totalSheets: number;
  inserted: Record<string, number>;
  skipped: Record<string, number>;
  totals: AnalyzeResult["totals"];
}

export function AiSmartImporterPanel() {
  const [presetKey, setPresetKey] = useState<SoftwarePresetKey>("TALLY");
  const [file, setFile] = useState<File | null>(null);
  const [analysis, setAnalysis] = useState<AnalyzeResult | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [verified, setVerified] = useState<VerifiedResult | null>(null);
  const [autoImported, setAutoImported] = useState<AutoImportedSummary | null>(null);
  const [busy, setBusy] = useState(false);

  // Live row-by-row inspection progress state
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ checked: 0, total: 0, currentSheet: "", currentLabel: "" });
  const [liveLogs, setLiveLogs] = useState<LiveLogEntry[]>([]);

  const preset = SOFTWARE_PRESETS.find((p) => p.key === presetKey) ?? SOFTWARE_PRESETS[0];

  async function commitBase64Workbook(base64: string, checksum: string): Promise<{ ok: boolean; json: Record<string, unknown> }> {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const cleanFile = new File([bytes], `verified-${checksum}.xlsx`, {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const fd = new FormData();
    fd.append("file", cleanFile);
    fd.append("mode", "COMMIT");
    const res = await fetch("/api/migration/workbook", { method: "POST", body: fd });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, json };
  }

  async function onUpload(f: File) {
    setFile(f);
    setAnalysis(null);
    setVerified(null);
    setAutoImported(null);
    setLiveLogs([]);
    setProgress({ checked: 0, total: 0, currentSheet: "", currentLabel: "Reading file..." });
    setBusy(true);
    setScanning(true);

    try {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("mode", "ANALYZE_STREAM");
      const res = await fetch("/api/migration/smart-import", { method: "POST", body: fd });

      if (!res.ok || !res.body) {
        const json = await res.json().catch(() => ({}));
        showToast.error(typeof json?.error === "string" ? json.error : "Could not analyze file.");
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buf = "";
      let finalResult: AnalyzeResult | null = null;
      const logs: LiveLogEntry[] = [];

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += decoder.decode(value, { stream: true });
        const lines = buf.split("\n");
        buf = lines.pop() ?? "";

        for (const rawLine of lines) {
          const line = rawLine.trim();
          if (!line) continue;
          let evt: Record<string, unknown>;
          try {
            evt = JSON.parse(line) as Record<string, unknown>;
          } catch {
            continue;
          }

          if (evt.type === "error") {
            showToast.error(typeof evt.error === "string" ? evt.error : "AI inspection error.");
            return;
          }

          if (evt.type === "sheet_start") {
            setProgress((p) => ({
              ...p,
              currentSheet: String(evt.sheet || ""),
              currentLabel: `Opening sheet ${String(evt.sheet)} (${String(evt.totalRowsInSheet)} rows)...`,
            }));
          } else if (evt.type === "row_check") {
            const checked = Number(evt.checkedSoFar || 0);
            const total = Number(evt.totalRowsAllSheets || 0);
            const entry: LiveLogEntry = {
              key: `r-${String(evt.sheet)}-${String(evt.rowNumber)}-${checked}`,
              sheet: String(evt.sheet),
              rowNumber: Number(evt.rowNumber),
              label: String(evt.label || ""),
              status: evt.status as LiveLogEntry["status"],
              detail: String(evt.findingsSummary || ""),
              checksRun: Array.isArray(evt.checksRun) ? evt.checksRun.map(String) : undefined,
            };
            logs.push(entry);
            setProgress({
              checked,
              total,
              currentSheet: entry.sheet,
              currentLabel: `Checking Row ${entry.rowNumber}: ${entry.label}`,
            });
            // Keep latest 120 rows in view so large imports stay super fast
            setLiveLogs(logs.slice(-120));
          } else if (evt.type === "cross_check") {
            logs.push({
              key: `x-${String(evt.label)}-${logs.length}`,
              sheet: "Cross-Sheet Audit",
              label: String(evt.label || ""),
              status: evt.status as LiveLogEntry["status"],
              detail: String(evt.detail || ""),
            });
            setLiveLogs(logs.slice(-120));
          } else if (evt.type === "result") {
            finalResult = evt as unknown as AnalyzeResult;
          }
        }
      }

      if (!finalResult) {
        showToast.error("AI inspection ended without a result. Please try again.");
        return;
      }

      setAnalysis(finalResult);
      // Pre-select safe FORMATTING fixes; NEVER auto-select CALCULATION (hisab) fixes!
      setSelectedIds(finalResult.formattingFixes.map((x) => x.id));

      if (finalResult.autoImportReady && finalResult.verifiedWorkbookBase64) {
        // 0 mistakes across every single row -> AI automatically imports cleanly!
        setProgress((p) => ({
          ...p,
          currentLabel: "0 mistakes found! Auto-importing verified data into OrnaOS...",
        }));
        const commitRes = await commitBase64Workbook(finalResult.verifiedWorkbookBase64, finalResult.checksum);
        if (!commitRes.ok) {
          showToast.error(
            typeof commitRes.json?.error === "string" ? commitRes.json.error : "Auto-import blocked by server safety check."
          );
          return;
        }
        const inserted = (commitRes.json.inserted as Record<string, number>) ?? {};
        const skipped = (commitRes.json.skipped as Record<string, number>) ?? {};
        setAutoImported({
          fileName: finalResult.fileName,
          totalRows: finalResult.totalRows,
          totalSheets: finalResult.totalSheets,
          inserted,
          skipped,
          totals: finalResult.totals,
        });
        showToast.success(
          `AI checked all ${finalResult.totalRows} rows — 0 issues! Data automatically imported into OrnaOS.`,
          "Clean Data Auto-Imported ✓"
        );
      } else {
        const blockers = finalResult.humanReviewIssues.filter((i) => i.severity === "BLOCKER").length;
        showToast.warning(
          `AI stopped before importing: ${blockers} issue(s) need human decision, ${finalResult.calculationFixes.length} hisab mismatch(es), ${finalResult.formattingFixes.length} format fix(es).`,
          "AI Found Issues — Review Required"
        );
      }
    } finally {
      setScanning(false);
      setBusy(false);
    }
  }

  function toggleId(id: string) {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  async function applyAndVerify() {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mode", "APPLY_AND_VERIFY");
      fd.append("approvedFixIds", JSON.stringify(selectedIds));
      const res = await fetch("/api/migration/smart-import", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast.error(typeof json?.error === "string" ? json.error : "Verification failed.");
        return;
      }
      setVerified(json);
      if (json.strictPassed) {
        showToast.success(`Applied ${json.appliedCount} approved fix(es). 0 errors left — ready for One-Click Import!`, "Hisab Clean ✓");
      } else {
        showToast.error(`Still ${json.rejectedCount} error(s) remaining. Fix blockers in source file or approve required fixes.`, "Import Still Blocked");
      }
    } finally {
      setBusy(false);
    }
  }

  async function commitVerified() {
    if (!verified?.verifiedWorkbookBase64) return;
    setBusy(true);
    try {
      const commitRes = await commitBase64Workbook(verified.verifiedWorkbookBase64, verified.checksum);
      if (!commitRes.ok) {
        showToast.error(typeof commitRes.json?.error === "string" ? commitRes.json.error : "Import blocked.");
        return;
      }
      const ins = (commitRes.json.inserted as Record<string, number>) ?? {};
      showToast.success(
        `One-Click Imported! +${ins.customers ?? 0} Cust, +${ins.suppliers ?? 0} Sup, +${ins.karigars ?? 0} Karigar, +${ins.products ?? 0} SKUs, +${ins.sales ?? 0} Sales, +${ins.purchases ?? 0} Purchases, +${ins.cashbook ?? 0} Cashbook.`,
        "Smart Migration Complete ✓"
      );
      setAutoImported({
        fileName: verified.fileName,
        totalRows: verified.totalRows,
        totalSheets: analysis?.totalSheets ?? 1,
        inserted: ins,
        skipped: (commitRes.json.skipped as Record<string, number>) ?? {},
        totals: verified.totals,
      });
      setAnalysis(null);
      setVerified(null);
      setFile(null);
    } finally {
      setBusy(false);
    }
  }

  const pct = progress.total > 0 ? Math.min(100, Math.round((progress.checked / progress.total) * 100)) : 0;
  const blockers = analysis?.humanReviewIssues.filter((i) => i.severity === "BLOCKER") ?? [];
  const warnings = analysis?.humanReviewIssues.filter((i) => i.severity === "WARNING") ?? [];

  return (
    <Card className="border-t-[3px] border-t-violet-600 shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle className="text-base flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-violet-600" />
          AI Accountant Smart Import (Checks Every Row 1-by-1)
        </CardTitle>
        <CardDescription className="text-xs">
          No template required! AI checks every row, purity, weight, GST split, duplicate &amp; cross-sheet link like a real accountant.{" "}
          <b>If 0 mistakes are found, it imports automatically.</b> If any issue is found, it stops and asks you — it never guesses.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-xs">
        {/* Preset Selector */}
        <div className="flex flex-wrap gap-2">
          {SOFTWARE_PRESETS.map((p) => (
            <Button
              key={p.key}
              size="sm"
              variant={presetKey === p.key ? "default" : "outline"}
              onClick={() => {
                setPresetKey(p.key);
                setAnalysis(null);
                setVerified(null);
                setAutoImported(null);
                setLiveLogs([]);
              }}
            >
              {p.label}
            </Button>
          ))}
        </div>
        <div className="rounded-lg border border-violet-200 bg-violet-50/50 px-3 py-2 text-violet-900">
          <p className="font-semibold">How to export from {preset.label}:</p>
          <p className="mt-0.5">
            {preset.exportGuide} <span className="text-violet-700">({preset.tip})</span>
          </p>
        </div>

        {/* Upload Zone */}
        <label className="flex flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-violet-300 bg-violet-50/20 px-5 py-7 text-center cursor-pointer hover:border-violet-500 transition-colors">
          {scanning ? (
            <Loader2 className="h-6 w-6 text-violet-600 animate-spin" />
          ) : (
            <UploadCloud className="h-6 w-6 text-violet-600" />
          )}
          <p className="font-semibold text-slate-800">
            {scanning
              ? `AI Assistant checking all rows 1-by-1 (${progress.checked}/${progress.total || "..."})...`
              : file
                ? file.name
                : `Upload ${preset.label} file (${preset.acceptedExt})`}
          </p>
          <p className="text-[11px] text-slate-500">
            {scanning
              ? progress.currentLabel
              : "Clean data auto-imports immediately • Any mistake pauses for your decision."}
          </p>
          <input
            type="file"
            accept=".xml,.xlsx,.csv"
            disabled={busy}
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void onUpload(f);
              e.target.value = "";
            }}
          />
        </label>

        {/* Real-time Row-by-Row AI Inspection Log */}
        {(scanning || liveLogs.length > 0) && (
          <div className="rounded-xl border border-slate-800 bg-slate-950 text-slate-100 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <span className="font-semibold flex items-center gap-1.5 text-violet-300">
                {scanning ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                )}
                {scanning ? "AI Assistant Live Audit (1-by-1)" : "AI Row-by-Row Audit Complete"}
              </span>
              <span className="tabular-nums text-slate-300">
                {progress.checked} / {progress.total} rows ({pct}%)
              </span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-violet-500 to-emerald-400 transition-all duration-150"
                style={{ width: `${pct}%` }}
              />
            </div>
            <div className="max-h-44 overflow-y-auto space-y-1 font-mono text-[10px] pr-1">
              {liveLogs.map((log) => (
                <div
                  key={log.key}
                  className={`flex items-start justify-between gap-2 rounded px-2 py-1 ${
                    log.status === "NEEDS_REVIEW" || log.status === "BLOCKER"
                      ? "bg-red-950/60 text-red-200"
                      : log.status === "FIX_PROPOSED" || log.status === "WARNING"
                        ? "bg-amber-950/50 text-amber-200"
                        : "bg-slate-900/80 text-emerald-200"
                  }`}
                >
                  <div className="min-w-0">
                    <span className="text-slate-400">
                      [{log.sheet}
                      {log.rowNumber ? ` R${log.rowNumber}` : ""}]
                    </span>{" "}
                    <span className="font-semibold text-white">{log.label}</span>
                    <span className="text-slate-300"> — {log.detail}</span>
                  </div>
                  <span className="shrink-0 font-bold">
                    {log.status === "OK"
                      ? "✓ OK"
                      : log.status === "FIX_PROPOSED"
                        ? "≈ FIX"
                        : log.status === "WARNING"
                          ? "⚠ WARN"
                          : "✕ ISSUE"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Auto-Imported Clean Success Certificate */}
        {autoImported && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2.5">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <p className="font-bold text-emerald-900 flex items-center gap-1.5 text-sm">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Verified &amp; Imported Successfully — {autoImported.fileName}
              </p>
              <Badge variant="success">
                {autoImported.totalRows} rows • {autoImported.totalSheets} sheet(s)
              </Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
              <div className="rounded bg-white border border-emerald-200 p-2">
                <p className="text-[10px] text-slate-500">Customers / Suppliers</p>
                <p className="font-bold">
                  +{autoImported.inserted.customers ?? 0} / +{autoImported.inserted.suppliers ?? 0}
                </p>
              </div>
              <div className="rounded bg-white border border-emerald-200 p-2">
                <p className="text-[10px] text-slate-500">Products / Karigars</p>
                <p className="font-bold">
                  +{autoImported.inserted.products ?? 0} / +{autoImported.inserted.karigars ?? 0}
                </p>
              </div>
              <div className="rounded bg-white border border-emerald-200 p-2">
                <p className="text-[10px] text-slate-500">Sales / Purchases</p>
                <p className="font-bold">
                  +{autoImported.inserted.sales ?? 0} / +{autoImported.inserted.purchases ?? 0}
                </p>
              </div>
              <div className="rounded bg-white border border-emerald-200 p-2">
                <p className="text-[10px] text-slate-500">Fine Gold Total</p>
                <p className="font-bold">{autoImported.totals.totalFineG} g</p>
              </div>
            </div>
          </div>
        )}

        {/* Analysis & AI Review Box (only shown when issues/fixes exist!) */}
        {analysis && !autoImported && (
          <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2 font-bold text-slate-900">
                <Wand2 className="h-4 w-4 text-violet-600" />
                {analysis.detectedSheets.map((s) => `${s.name} (${s.rowCount})`).join(" • ")}
              </div>
              <div className="flex flex-wrap gap-1.5">
                <Badge variant="success">{analysis.okRows} Clean</Badge>
                {blockers.length > 0 && <Badge variant="destructive">{blockers.length} Blocker(s)</Badge>}
                {analysis.calculationFixes.length > 0 && (
                  <Badge variant="warning">{analysis.calculationFixes.length} Hisab</Badge>
                )}
                {analysis.formattingFixes.length > 0 && (
                  <Badge variant="secondary">{analysis.formattingFixes.length} Format</Badge>
                )}
              </div>
            </div>

            <p className="text-[11px] font-medium text-slate-700">{analysis.verdictMessage}</p>

            {/* Transparent Header Mapping Info */}
            {analysis.headerMappings.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-white p-2.5 text-[11px] text-slate-700">
                <p className="font-semibold text-slate-900 mb-1">Auto-Mapped Columns (from old software):</p>
                <div className="flex flex-wrap gap-1.5">
                  {analysis.headerMappings.slice(0, 12).map((m, i) => (
                    <span
                      key={i}
                      className="inline-flex items-center gap-1 rounded bg-slate-100 border border-slate-200 px-1.5 py-0.5 font-mono text-[10px]"
                    >
                      {m.from} <ArrowRight className="h-2.5 w-2.5 text-slate-400" /> <b>{m.to}</b>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* 1. Blockers & Human Review Issues (AI refuses to guess!) */}
            {blockers.length > 0 && (
              <div className="rounded-lg border border-red-300 bg-red-50 p-3 space-y-1.5">
                <p className="font-semibold text-red-900 flex items-center gap-1.5">
                  <OctagonAlert className="h-3.5 w-3.5" />
                  Cannot Auto-Fix — Needs Your Correction (AI Refuses to Guess)
                </p>
                {blockers.slice(0, 25).map((iss) => (
                  <div key={iss.id} className="rounded bg-white p-2 border border-red-200 space-y-0.5">
                    <p className="font-semibold text-red-900">
                      [{iss.sheet} • Row {iss.rowNumber}] <b>{iss.field}</b>
                      {iss.value ? `: "${iss.value}"` : ""}
                    </p>
                    <p className="text-[11px] text-red-800">{iss.reason}</p>
                    <p className="text-[10px] text-slate-600">How to fix: {iss.guidance}</p>
                  </div>
                ))}
              </div>
            )}

            {/* 2. Calculation / Hisab Mismatches */}
            {analysis.calculationFixes.length > 0 && (
              <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="font-semibold text-amber-900 flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" /> Calculation / Hisab Mismatches — Tick to Approve AI Fix
                  </p>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 text-[10px]"
                    onClick={() =>
                      setSelectedIds((prev) =>
                        Array.from(new Set([...prev, ...analysis.calculationFixes.map((x) => x.id)]))
                      )
                    }
                  >
                    <CheckSquare className="h-3 w-3" /> Agree All Hisab Fixes
                  </Button>
                </div>
                {analysis.calculationFixes.slice(0, 25).map((p) => (
                  <label
                    key={p.id}
                    className="flex items-start gap-2 rounded bg-white/90 p-2 border border-amber-200 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(p.id)}
                      onChange={() => toggleId(p.id)}
                      className="mt-0.5"
                    />
                    <div className="space-y-0.5">
                      <p className="font-medium text-slate-900">
                        [{p.sheet} • Row {p.rowNumber}] <b>{p.field}</b>:{" "}
                        <span className="line-through text-red-600">{p.oldValue}</span> →{" "}
                        <span className="text-emerald-700 font-bold">{p.suggestedValue}</span>
                        {p.diff && <span className="ml-1.5 text-[10px] text-amber-800">({p.diff})</span>}
                      </p>
                      <p className="text-[11px] text-slate-600">
                        {p.formula ? <b>Formula: {p.formula} • </b> : null}
                        {p.reason}
                      </p>
                    </div>
                  </label>
                ))}
              </div>
            )}

            {/* 3. Safe Formatting Cleanups */}
            {analysis.formattingFixes.length > 0 && (
              <div className="rounded-lg border border-indigo-200 bg-indigo-50/50 p-3 space-y-1">
                <p className="font-semibold text-indigo-900">
                  Formatting Cleanups Pre-Selected (
                  {analysis.formattingFixes.filter((f) => selectedIds.includes(f.id)).length}/
                  {analysis.formattingFixes.length})
                </p>
                {analysis.formattingFixes.slice(0, 15).map((f) => (
                  <label key={f.id} className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(f.id)}
                      onChange={() => toggleId(f.id)}
                    />
                    <span>
                      [{f.sheet} R{f.rowNumber}] {f.field}: <code>{f.oldValue}</code> →{" "}
                      <b className="text-indigo-700">{f.suggestedValue}</b>
                    </span>
                  </label>
                ))}
              </div>
            )}

            {/* 4. Non-blocking Warnings */}
            {warnings.length > 0 && (
              <div className="rounded-lg border border-slate-300 bg-white p-3 space-y-1">
                <p className="font-semibold text-slate-800">Accountant Notes / Warnings ({warnings.length})</p>
                {warnings.slice(0, 10).map((w) => (
                  <p key={w.id} className="text-[11px] text-slate-600">
                    • [{w.sheet} R{w.rowNumber}] {w.reason} <i>({w.guidance})</i>
                  </p>
                ))}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <Button onClick={() => void applyAndVerify()} disabled={busy}>
                <ShieldCheck className="h-3.5 w-3.5" />
                {busy ? "Verifying..." : `Apply ${selectedIds.length} Approved Fix(es) & Re-Verify`}
              </Button>
            </div>
          </div>
        )}

        {/* Final Verified Clean Box */}
        {verified && (
          <div
            className={`rounded-xl border p-4 space-y-2.5 ${
              verified.strictPassed ? "border-emerald-300 bg-emerald-50/60" : "border-red-300 bg-red-50/60"
            }`}
          >
            <div className="flex items-center justify-between flex-wrap gap-2">
              <span className="font-bold text-slate-900">
                {verified.strictPassed
                  ? "All Data & Hisab Clean — Ready to Import ✓"
                  : `Still Blocked: ${verified.rejectedCount} Unresolved Error(s)`}
              </span>
              <Badge variant={verified.strictPassed ? "success" : "destructive"}>
                {verified.validCount}/{verified.totalRows} Valid • {verified.appliedCount} Fixed
              </Badge>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
              <div className="rounded bg-white border p-2">
                <p className="text-[10px] text-slate-500">Fine Gold</p>
                <p className="font-bold">{verified.totals.totalFineG} g</p>
              </div>
              <div className="rounded bg-white border p-2">
                <p className="text-[10px] text-slate-500">Sales Gross</p>
                <p className="font-bold">₹{Number(verified.totals.salesGrossInr).toLocaleString("en-IN")}</p>
              </div>
              <div className="rounded bg-white border p-2">
                <p className="text-[10px] text-slate-500">Purchases</p>
                <p className="font-bold">₹{Number(verified.totals.purchasesTotalInr).toLocaleString("en-IN")}</p>
              </div>
              <div className="rounded bg-white border p-2">
                <p className="text-[10px] text-slate-500">Cust Due</p>
                <p className="font-bold">₹{Number(verified.totals.customerDueInr).toLocaleString("en-IN")}</p>
              </div>
            </div>
            {verified.errors.length > 0 && (
              <div className="text-[11px] text-red-800 space-y-0.5">
                {verified.errors.slice(0, 10).map((e, i) => (
                  <p key={i}>
                    [{e.sheet} R{e.rowNumber}] {e.reason}
                  </p>
                ))}
              </div>
            )}
            <Button onClick={() => void commitVerified()} disabled={busy || !verified.strictPassed}>
              <CheckCircle2 className="h-3.5 w-3.5" />
              One-Click Import Clean Data into OrnaOS
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
