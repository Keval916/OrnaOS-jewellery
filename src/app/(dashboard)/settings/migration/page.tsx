"use client";

import { useState } from "react";
import { Database, UploadCloud, CheckCircle2, AlertTriangle, Download, Play, FileSpreadsheet, ShieldCheck } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { showToast } from "@/components/ui/toaster";
import { sanitizeSpreadsheetCell } from "@/lib/security";
import { AiSmartImporterPanel } from "@/components/migration/AiSmartImporterPanel";
import { MIGRATION_TEMPLATES, type MigrationEntityType } from "@/lib/migration/engine";

interface WorkbookSummary {
  checksum: string;
  fileName: string;
  strictPassed: boolean;
  totalRows: number;
  validCount: number;
  rejectedCount: number;
  controlMismatches: Array<{ metric: string; expected: string; actual: string; diff: string }>;
  sheetCounts: Record<string, { total: number; valid: number; rejected: number }>;
  totals: {
    customerDueInr: string;
    supplierPayableInr: string;
    karigarFineG: string;
    rawVaultNetG: string;
    rawVaultFineG: string;
    productNetG: string;
    productFineG: string;
    totalFineG: string;
  };
  errors: Array<{ sheet: string; rowNumber: number; reason: string }>;
}

interface DryRunResponse {
  checksum: string;
  preview: {
    entityType: MigrationEntityType;
    totalRows: number;
    validCount: number;
    rejectedCount: number;
    totalNetWeightG: string;
    totalFineWeightG: string;
    totalBalanceInr: string;
    rejectedRows: Array<{ rowNumber: number; reason: string }>;
  };
}

export default function SmartMigrationPage() {
  // One-Click Multi-Sheet Excel Workbook state
  const [wbFile, setWbFile] = useState<File | null>(null);
  const [wbReport, setWbReport] = useState<WorkbookSummary | null>(null);
  const [wbBusy, setWbBusy] = useState(false);

  // Single-entity CSV state
  const [entityType, setEntityType] = useState<MigrationEntityType>("PRODUCTS");
  const [csvText, setCsvText] = useState<string>(MIGRATION_TEMPLATES.PRODUCTS);
  const [dryRun, setDryRun] = useState<DryRunResponse | null>(null);
  const [busy, setBusy] = useState(false);

  async function verifyWorkbook(file: File) {
    setWbFile(file);
    setWbReport(null);
    setWbBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("mode", "DRY_RUN");
      const res = await fetch("/api/migration/workbook", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast.error(typeof json?.error === "string" ? json.error : "Could not validate workbook.", "Migration Validation Failed");
        return;
      }
      setWbReport(json);
      if (json.strictPassed) {
        showToast.success(
          `All ${json.totalRows} entries & calculations verified accurately (0 errors, 0 mismatches). Ready to import!`,
          "Hisab Verified ✓"
        );
      } else {
        showToast.error(
          `તમારો data / hisab સાચો નથી: ${json.rejectedCount} row error(s) અને ${json.controlMismatches.length} total mismatch(es). Fix કરીને ફરી upload કરો.`,
          "Import Blocked — Check Errors"
        );
      }
    } finally {
      setWbBusy(false);
    }
  }

  async function commitWorkbook() {
    if (!wbFile || !wbReport?.strictPassed) return;
    setWbBusy(true);
    try {
      const fd = new FormData();
      fd.append("file", wbFile);
      fd.append("mode", "COMMIT");
      const res = await fetch("/api/migration/workbook", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast.error(typeof json?.error === "string" ? json.error : "Import blocked due to validation mismatch.", "Import Blocked");
        return;
      }
      showToast.success(
        `Imported cleanly (Batch ${json.checksum}): +${json.inserted.customers} Cust, +${json.inserted.suppliers} Sup, +${json.inserted.karigars} Karigar, +${json.inserted.products} SKUs, +${json.inserted.sales} Sales, +${json.inserted.purchases} Purchases, +${json.inserted.cashbook} Cashbook.`,
        "One-Click Migration Complete ✓"
      );
      setWbReport(null);
      setWbFile(null);
    } finally {
      setWbBusy(false);
    }
  }

  function downloadErrorSheet() {
    if (!wbReport) return;
    const rows = [
      ["Sheet / Metric", "Row", "Error / Mismatch Reason"],
      ...wbReport.controlMismatches.map((m) => [m.metric, "CONTROL_TOTAL", `Expected ${m.expected}, Actual ${m.actual} (Diff ${m.diff})`]),
      ...wbReport.errors.map((e) => [e.sheet, String(e.rowNumber), e.reason]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${sanitizeSpreadsheetCell(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ornaos-migration-errors-${wbReport.checksum}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function downloadTemplate() {
    const blob = new Blob([MIGRATION_TEMPLATES[entityType]], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ornaos-migration-${entityType.toLowerCase()}-template.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function runPreview() {
    setBusy(true);
    setDryRun(null);
    try {
      const res = await fetch("/api/migration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "DRY_RUN", entityType, csvText }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast.error(typeof json?.error === "string" ? json.error : "Dry-run failed.");
        return;
      }
      setDryRun(json);
      if (json.preview.rejectedCount > 0) {
        showToast.error(`તમારો data સાચો નથી: ${json.preview.rejectedCount} rejected row(s). બધી error fix કરો.`, "Validation Error");
      } else {
        showToast.success(`All ${json.preview.validCount} row(s) passed calculation check!`, "Ready to Import");
      }
    } finally {
      setBusy(false);
    }
  }

  async function commitImport() {
    if (!dryRun || dryRun.preview.rejectedCount > 0 || dryRun.preview.validCount === 0) {
      showToast.error("Cannot import while rejected rows exist. Resolve every error first.");
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/migration", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "COMMIT", entityType, csvText }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        showToast.error(typeof json?.error === "string" ? json.error : "Migration commit failed.");
        return;
      }
      showToast.success(`Imported ${json.inserted} ${entityType} row(s). Skipped ${json.skipped} existing. Batch ${json.checksum}.`, "Migration Complete");
      setDryRun(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 animate-soft-in">
      {/* Header */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-700 text-white shadow-sm">
            <Database className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Orna Switch Pro — One-Click Migration
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Strict All-or-Nothing gate: imports ONLY when 100% of rows &amp; hisab calculations match exactly.
            </p>
          </div>
        </div>
        <Button asChild variant="outline" size="sm">
          <a href="/api/migration/workbook">
            <Download className="h-3.5 w-3.5" />
            Download Excel Template (.xlsx)
          </a>
        </Button>
      </div>

      {/* AI-Assisted Universal Import (Options 1–4: Tally XML, Auto-Mapper, Presets, Ask-First AI Fix) */}
      <AiSmartImporterPanel />

      {/* ONE-CLICK MULTI-SHEET EXCEL WORKBOOK */}
      <Card className="border-t-[3px] border-t-indigo-600">
        <CardHeader className="pb-2">
          <CardTitle className="text-base flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-indigo-600" />
            One-Click Full Software Import (.xlsx Multi-Sheet)
          </CardTitle>
          <CardDescription className="text-xs">
            Upload one Excel workbook containing <b>Customers, Suppliers, Karigars, Raw_Materials, Products</b> (+ optional <b>Control_Totals</b>). Zero rows are saved if even 1 calculation or row fails!
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <label className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-indigo-200 bg-indigo-50/30 px-6 py-8 text-center cursor-pointer hover:border-indigo-400 transition-colors">
            <UploadCloud className="h-7 w-7 text-indigo-600" />
            <p className="font-semibold text-slate-800">
              {wbBusy ? "Checking every row & hisab calculation..." : wbFile ? wbFile.name : "Click to upload legacy Excel workbook (.xlsx)"}
            </p>
            <p className="text-[11px] text-slate-500">Checks gross − stone = net, net × purity% = fine, duplicates &amp; Control_Totals</p>
            <input
              type="file"
              accept=".xlsx"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void verifyWorkbook(f);
              }}
            />
          </label>

          {wbReport && (
            <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <span className="font-bold text-slate-900 flex items-center gap-2">
                  <ShieldCheck className={`h-4 w-4 ${wbReport.strictPassed ? "text-emerald-600" : "text-red-600"}`} />
                  Verification Report — {wbReport.fileName} (Batch {wbReport.checksum})
                </span>
                <Badge variant={wbReport.strictPassed ? "success" : "destructive"}>
                  {wbReport.strictPassed ? "ALL CHECKS PASSED ✓" : `BLOCKED: ${wbReport.rejectedCount} ERRORS / ${wbReport.controlMismatches.length} MISMATCH`}
                </Badge>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] text-slate-500">Total Rows Checked</p>
                  <p className="text-base font-bold">{wbReport.totalRows} ({wbReport.validCount} OK)</p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] text-slate-500">Combined Fine Gold</p>
                  <p className="text-base font-bold text-amber-700">{Number(wbReport.totals.totalFineG).toFixed(4)} g</p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] text-slate-500">Customers Due</p>
                  <p className="text-base font-bold">₹{Number(wbReport.totals.customerDueInr).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
                </div>
                <div className="rounded-lg bg-white border border-slate-200 p-2.5">
                  <p className="text-[10px] text-slate-500">Suppliers Payable</p>
                  <p className="text-base font-bold">₹{Number(wbReport.totals.supplierPayableInr).toLocaleString("en-IN", { minimumFractionDigits: 2 })}</p>
                </div>
              </div>

              {wbReport.controlMismatches.length > 0 && (
                <div className="rounded-lg border border-red-300 bg-red-50 p-3 space-y-1 text-red-800">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" /> Control Total (Hisab) Mismatch — Import Blocked!
                  </p>
                  {wbReport.controlMismatches.map((m) => (
                    <p key={m.metric}>{m.metric}: Expected {m.expected}, Actual {m.actual} (Diff {m.diff})</p>
                  ))}
                </div>
              )}

              {wbReport.errors.length > 0 && (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 space-y-1 text-amber-900">
                  <p className="font-semibold flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5" /> Row Validation Errors ({wbReport.errors.length})
                  </p>
                  {wbReport.errors.slice(0, 15).map((e, i) => (
                    <p key={i}>[{e.sheet} • Row {e.rowNumber}] {e.reason}</p>
                  ))}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={() => void commitWorkbook()} disabled={wbBusy || !wbReport.strictPassed}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  One-Click Import All ({wbReport.validCount} Rows)
                </Button>
                {!wbReport.strictPassed && (
                  <Button variant="outline" onClick={downloadErrorSheet}>
                    <Download className="h-3.5 w-3.5" />
                    Download Error Report CSV
                  </Button>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Single-Entity CSV Fallback */}
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm">Single-Table CSV Import (Optional)</CardTitle>
          <CardDescription className="text-xs">All-or-nothing strict validation also applies — import unlocks only with 0 rejected rows.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            {(["PRODUCTS", "CUSTOMERS", "SUPPLIERS", "KARIGARS"] as MigrationEntityType[]).map((t) => (
              <Button
                key={t}
                size="sm"
                variant={entityType === t ? "default" : "outline"}
                onClick={() => {
                  setEntityType(t);
                  setCsvText(MIGRATION_TEMPLATES[t]);
                  setDryRun(null);
                }}
              >
                {t}
              </Button>
            ))}
            <Button variant="outline" size="sm" onClick={downloadTemplate}>
              <Download className="h-3.5 w-3.5" /> Template CSV
            </Button>
          </div>
          <textarea
            value={csvText}
            onChange={(e) => {
              setCsvText(e.target.value);
              setDryRun(null);
            }}
            rows={5}
            className="w-full rounded-xl border border-slate-200 bg-slate-50/50 p-3 font-mono text-xs"
          />
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => void runPreview()} disabled={busy || !csvText.trim()}>
              <Play className="h-3.5 w-3.5" /> Verify CSV
            </Button>
            {dryRun && (
              <Button onClick={() => void commitImport()} disabled={busy || dryRun.preview.rejectedCount > 0 || dryRun.preview.validCount === 0}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Import ({dryRun.preview.validCount} Rows)
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
