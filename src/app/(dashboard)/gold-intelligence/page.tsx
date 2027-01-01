"use client";

import { useEffect, useState } from "react";
import { ShieldAlert, RefreshCw, Download, CheckCircle2, AlertTriangle, Scale } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { sanitizeSpreadsheetCell } from "@/lib/security";

interface GoldIntelScope {
  scope: string;
  inFineG: string;
  outFineG: string;
  netFineG: string;
  estimatedValueInr: string;
  isNegative: boolean;
}

interface GoldIntelFinding {
  id: string;
  category: string;
  severity: "CRITICAL" | "HIGH" | "MEDIUM";
  entityType: string;
  entityRef: string;
  title: string;
  evidence: string;
  impactFineG: string;
  impactInr: string;
  recommendedAction: string;
}

interface GoldIntelReport {
  generatedAt: string;
  referenceRate24k: string;
  healthScore: number;
  totalFindings: number;
  criticalCount: number;
  highCount: number;
  mediumCount: number;
  totalFineAtRiskG: string;
  totalInrAtRisk: string;
  scopes: GoldIntelScope[];
  findings: GoldIntelFinding[];
  disclaimer: string;
}

export default function GoldIntelligencePage() {
  const [report, setReport] = useState<GoldIntelReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [severityFilter, setSeverityFilter] = useState<"ALL" | "CRITICAL" | "HIGH" | "MEDIUM">("ALL");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/gold-intelligence");
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json?.error === "string" ? json.error : "Unable to run Gold Intelligence analysis.");
        setReport(null);
      } else {
        setReport(json);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  function exportCsv() {
    if (!report) return;
    const headers = ["ID", "Severity", "Category", "Entity", "Title", "Evidence", "Fine Risk (g)", "INR Risk", "Action"];
    const rows = report.findings.map((f) => [
      f.id, f.severity, f.category, `${f.entityType}:${f.entityRef}`, f.title, f.evidence, f.impactFineG, f.impactInr, f.recommendedAction,
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((c) => `"${sanitizeSpreadsheetCell(String(c ?? "")).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `orna-gold-intelligence-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const visibleFindings = (report?.findings ?? []).filter(
    (f) => severityFilter === "ALL" || f.severity === severityFilter
  );

  return (
    <div className="space-y-5 animate-soft-in">
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-amber-700 text-white shadow-sm">
            <ShieldAlert className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
              Orna Gold Intelligence
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Deterministic fine-gold reconciliation, leakage detection &amp; suspicious movement evidence.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Re-Scan Ledger
          </Button>
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={!report || report.findings.length === 0}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-800 flex items-center gap-2">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {report && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] text-slate-500">Gold Health Score</p>
                <p className={`text-2xl font-bold tabular-nums mt-1 ${report.healthScore >= 80 ? "text-emerald-700" : report.healthScore >= 50 ? "text-amber-700" : "text-red-700"}`}>
                  {report.healthScore}/100
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] text-slate-500">Total Flags</p>
                <p className="text-2xl font-bold tabular-nums mt-1 text-slate-900">{report.totalFindings}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] text-slate-500">Critical Flags</p>
                <p className="text-2xl font-bold tabular-nums mt-1 text-red-700">{report.criticalCount}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] text-slate-500">Fine Gold Flagged</p>
                <p className="text-lg font-bold tabular-nums mt-1 text-amber-800">{Number(report.totalFineAtRiskG).toFixed(3)} g</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-[11px] text-slate-500">Est. INR Exposure</p>
                <p className="text-lg font-bold tabular-nums mt-1 text-slate-900">
                  ₹{Number(report.totalInrAtRisk).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </p>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <Scale className="h-4 w-4 text-amber-600" />
                Fine-Gold Custody by Ledger Scope (24K Ref: ₹{Number(report.referenceRate24k).toLocaleString("en-IN")}/g)
              </CardTitle>
              <CardDescription className="text-xs">Signed balances — negative scopes are highlighted in red and never hidden.</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {report.scopes.map((s) => (
                <div
                  key={s.scope}
                  className={`rounded-xl border p-3 text-xs tabular-nums ${s.isNegative ? "border-red-300 bg-red-50/70" : "border-slate-200 bg-slate-50/50"}`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{s.scope}</span>
                    <Badge variant={s.isNegative ? "destructive" : "success"}>{s.isNegative ? "SHORTAGE" : "OK"}</Badge>
                  </div>
                  <p className={`text-base font-bold mt-1.5 ${s.isNegative ? "text-red-700" : "text-slate-900"}`}>
                    {Number(s.netFineG).toFixed(4)} g fine
                  </p>
                  <p className="text-[10px] text-slate-500 mt-0.5">
                    IN {Number(s.inFineG).toFixed(3)}g • OUT {Number(s.outFineG).toFixed(3)}g
                  </p>
                </div>
              ))}
              {report.scopes.length === 0 && (
                <p className="text-xs text-slate-400 col-span-full py-4 text-center">No MetalLedger entries recorded yet.</p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2">
              <div>
                <CardTitle className="text-sm">Suspicious Movements &amp; Reconciliation Queue</CardTitle>
                <CardDescription className="text-[11px]">{report.disclaimer}</CardDescription>
              </div>
              <div className="flex gap-1.5">
                {(["ALL", "CRITICAL", "HIGH", "MEDIUM"] as const).map((sev) => (
                  <Button
                    key={sev}
                    size="sm"
                    variant={severityFilter === sev ? "default" : "outline"}
                    onClick={() => setSeverityFilter(sev)}
                    className="h-7 text-[11px]"
                  >
                    {sev}
                  </Button>
                ))}
              </div>
            </CardHeader>
            <CardContent>
              {visibleFindings.length === 0 ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" /> No discrepancies found for this filter.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Severity</th>
                        <th className="py-2 pr-3">Finding</th>
                        <th className="py-2 pr-3">Evidence</th>
                        <th className="py-2 pr-3 text-right">Fine (g)</th>
                        <th className="py-2 pr-3 text-right">Est. INR</th>
                        <th className="py-2">Next Step</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleFindings.map((f) => (
                        <tr key={f.id}>
                          <td className="py-2.5 pr-3 whitespace-nowrap">
                            <Badge variant={f.severity === "CRITICAL" ? "destructive" : f.severity === "HIGH" ? "warning" : "secondary"}>
                              {f.severity}
                            </Badge>
                          </td>
                          <td className="py-2.5 pr-3 font-medium text-slate-900">{f.title}</td>
                          <td className="py-2.5 pr-3 text-slate-600">{f.evidence}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums whitespace-nowrap">{Number(f.impactFineG).toFixed(4)}</td>
                          <td className="py-2.5 pr-3 text-right tabular-nums whitespace-nowrap">
                            ₹{Number(f.impactInr).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </td>
                          <td className="py-2.5 text-slate-600">{f.recommendedAction}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
