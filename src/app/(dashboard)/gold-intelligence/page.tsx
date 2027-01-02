"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShieldAlert, RefreshCw, Download, CheckCircle2, AlertTriangle, Scale, ArrowUpRight } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { sanitizeSpreadsheetCell } from "@/lib/security";
import { HisabEquationCard } from "@/components/shared/HisabEquationCard";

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

interface FixHistoryItem {
  id: string;
  action: string;
  summary: string;
  entityType: string;
  userName: string;
  createdAt: string;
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
  fixHistory?: FixHistoryItem[];
  disclaimer: string;
}

export default function GoldIntelligencePage() {
  const [report, setReport] = useState<GoldIntelReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [severityFilter, setSeverityFilter] = useState<"ALL" | "CRITICAL" | "HIGH" | "MEDIUM">("ALL");
  const [postingScope, setPostingScope] = useState<string | null>(null);
  const [actionMsg, setActionMsg] = useState("");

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

  const getFixHref = (entityType: string, entityRef: string): string => {
    const t = `${entityType} ${entityRef}`.toLowerCase();
    if (t.includes("karigar")) return `/manufacturing/karigars?highlight=${encodeURIComponent(entityRef)}`;
    if (t.includes("job")) return `/manufacturing/job-cards?code=${encodeURIComponent(entityRef)}`;
    if (t.includes("invoice") || t.includes("sale") || t.includes("return")) return "/showroom/sales";
    if (t.includes("old_gold") || t.includes("oldgold")) return "/showroom/exchange-repairs";
    if (t.includes("raw") || t.includes("vault") || t.includes("scrap")) return "/manufacturing/raw-materials";
    if (t.includes("showroom")) return "/showroom/catalogue";
    return "/showroom/catalogue";
  };

  async function postOpeningStock(scope: string, deficitFineG: number) {
    const fine = Math.abs(deficitFineG);
    if (!Number.isFinite(fine) || fine <= 0) return;
    if (!window.confirm(`Post verified OPENING STOCK IN entry of +${fine.toFixed(4)} g fine gold to "${scope}"? (Recorded permanently in MetalLedger & AuditLog)`)) {
      return;
    }
    setPostingScope(scope);
    setActionMsg("");
    setError("");
    try {
      const res = await fetch("/api/gold-intelligence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "POST_OPENING_STOCK",
          scope,
          fineWeightG: Number(fine.toFixed(4)),
          note: `Verified opening stock reconciliation for ${scope}`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json?.error === "string" ? json.error : "Could not post opening stock entry.");
      } else {
        setActionMsg(`Posted +${fine.toFixed(4)} g fine OPENING_STOCK IN to ${scope}. Re-scanned ledger!`);
        await load();
      }
    } finally {
      setPostingScope(null);
    }
  }

  const getScopeFixHref = (scope: string): string => {
    if (scope === "KARIGAR") return "/manufacturing/karigars";
    if (scope === "SHOWROOM_STOCK") return "/showroom/catalogue";
    if (scope === "OLD_GOLD") return "/showroom/exchange-repairs";
    if (scope === "RAW_VAULT" || scope === "SCRAP") return "/manufacturing/raw-materials";
    return "/ai-center";
  };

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
      {actionMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{actionMsg}</span>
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
                Clear Gold Balance Summary (24K Ref: ₹{Number(report.referenceRate24k).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/g)
              </CardTitle>
              <CardDescription className="text-xs">Plain-language custody balances — shortages are highlighted in red and never hidden.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {(() => {
                const LABELS: Record<string, string> = {
                  KARIGAR: "Karigar Gold (Workshop)",
                  SHOWROOM_STOCK: "Showroom Stock",
                  OLD_GOLD: "Old Gold Exchange",
                  RAW_VAULT: "Raw Gold Vault",
                  SCRAP: "Dust & Scrap Recovery",
                  CUSTOMER_DEPOSIT: "Customer Deposit Gold",
                };
                const scopes = report.scopes;
                if (scopes.length === 0) {
                  return <p className="text-xs text-slate-400 py-4 text-center">No MetalLedger entries recorded yet.</p>;
                }
                const firstNeg = scopes.find((s) => s.isNegative);
                const getFixHref = (entityType: string, entityRef: string): string => {
    const t = `${entityType} ${entityRef}`.toLowerCase();
    if (t.includes("karigar")) return `/manufacturing/karigars?highlight=${encodeURIComponent(entityRef)}`;
    if (t.includes("job")) return `/manufacturing/job-cards?code=${encodeURIComponent(entityRef)}`;
    if (t.includes("invoice") || t.includes("sale") || t.includes("return")) return "/showroom/sales";
    if (t.includes("old_gold") || t.includes("oldgold")) return "/showroom/exchange-repairs";
    if (t.includes("raw") || t.includes("vault") || t.includes("scrap")) return "/manufacturing/raw-materials";
    if (t.includes("showroom")) return "/showroom/catalogue";
    return "/showroom/catalogue";
  };

  async function postOpeningStock(scope: string, deficitFineG: number) {
    const fine = Math.abs(deficitFineG);
    if (!Number.isFinite(fine) || fine <= 0) return;
    if (!window.confirm(`Post verified OPENING STOCK IN entry of +${fine.toFixed(4)} g fine gold to "${scope}"? (Recorded permanently in MetalLedger & AuditLog)`)) {
      return;
    }
    setPostingScope(scope);
    setActionMsg("");
    setError("");
    try {
      const res = await fetch("/api/gold-intelligence", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "POST_OPENING_STOCK",
          scope,
          fineWeightG: Number(fine.toFixed(4)),
          note: `Verified opening stock reconciliation for ${scope}`,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(typeof json?.error === "string" ? json.error : "Could not post opening stock entry.");
      } else {
        setActionMsg(`Posted +${fine.toFixed(4)} g fine OPENING_STOCK IN to ${scope}. Re-scanned ledger!`);
        await load();
      }
    } finally {
      setPostingScope(null);
    }
  }

  const getScopeFixHref = (scope: string): string => {
    if (scope === "KARIGAR") return "/manufacturing/karigars";
    if (scope === "SHOWROOM_STOCK") return "/showroom/catalogue";
    if (scope === "OLD_GOLD") return "/showroom/exchange-repairs";
    if (scope === "RAW_VAULT" || scope === "SCRAP") return "/manufacturing/raw-materials";
    return "/ai-center";
  };

  return (
                  <div className="space-y-3">
                    {scopes.map((s) => (
                      <HisabEquationCard
                        key={s.scope}
                        title={LABELS[s.scope] ?? s.scope}
                        subtitle={`Estimated value at 24K live: ₹${Number(s.estimatedValueInr).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                        statusLabel={s.isNegative ? "Shortage Alert" : "Balanced / OK"}
                        statusTone={s.isNegative ? "danger" : "ok"}
                        boxes={[
                          { label: "Gold Received (IN)", value: `${Number(s.inFineG).toFixed(3)} g`, sublabel: "Fine grams added", tone: "neutral" },
                          { label: "Gold Issued / Out", value: `${Number(s.outFineG).toFixed(3)} g`, sublabel: "Fine grams moved out", tone: "neutral" },
                          { label: "24K Live Rate", value: `₹${Number(report.referenceRate24k).toLocaleString("en-IN")}/g`, sublabel: "Current reference rate", tone: "mint" },
                          {
                            label: "Net Balance (Fine)",
                            value: `${Number(s.netFineG).toFixed(4)} g`,
                            sublabel: "Received − Issued",
                            tone: s.isNegative ? "danger" : "gold",
                          },
                        ]}
                        proofText={s.isNegative ? "Missing opening stock / purchase IN entry — verify physical stock & post below." : "Matched entry: IN − OUT = Net Fine Balance"}
                        proofOk={!s.isNegative}
                        actionLabel={
                          s.isNegative
                            ? postingScope === s.scope
                              ? "Posting..."
                              : ["SHOWROOM_STOCK", "OLD_GOLD", "RAW_VAULT", "SCRAP"].includes(s.scope)
                                ? `Post Opening Stock (+${Math.abs(Number(s.netFineG)).toFixed(3)}g)`
                                : "Locate & Fix →"
                            : undefined
                        }
                        onAction={
                          s.isNegative && ["SHOWROOM_STOCK", "OLD_GOLD", "RAW_VAULT", "SCRAP"].includes(s.scope)
                            ? () => void postOpeningStock(s.scope, Number(s.netFineG))
                            : undefined
                        }
                        actionHref={
                          s.isNegative && !["SHOWROOM_STOCK", "OLD_GOLD", "RAW_VAULT", "SCRAP"].includes(s.scope)
                            ? getScopeFixHref(s.scope)
                            : undefined
                        }
                      />
                    ))}
                    {firstNeg && (
                      <p className="text-[11px] text-red-700 font-medium">
                        * Negative balance detected in {LABELS[firstNeg.scope] ?? firstNeg.scope} — inspect missing receipt or opening stock entry.
                      </p>
                    )}
                  </div>
                );
              })()}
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
                          <td className="py-2.5 text-slate-600">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                              <span>{f.recommendedAction}</span>
                              <Button asChild size="sm" variant="outline" className="h-7 shrink-0 text-[11px] border-indigo-200 text-[#4F46E5] hover:bg-indigo-50">
                                <Link href={getFixHref(f.entityType, f.entityRef)}>
                                  Locate &amp; Fix <ArrowUpRight className="h-3 w-3" />
                                </Link>
                              </Button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
          {/* Audited Fix & Reconciliation History */}
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                Fix &amp; Reconciliation History ({report.fixHistory?.length ?? 0})
              </CardTitle>
              <CardDescription className="text-xs">
                Exact audit trail of every opening stock fix, karigar balance sync, and manual ledger adjustment.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {!report.fixHistory || report.fixHistory.length === 0 ? (
                <p className="text-xs text-slate-400 py-4 text-center">No reconciliation fixes recorded yet.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-xs text-left">
                    <thead className="border-b border-slate-200 text-slate-500">
                      <tr>
                        <th className="py-2 pr-3">Date &amp; Time</th>
                        <th className="py-2 pr-3">Action</th>
                        <th className="py-2 pr-3">What Was Fixed (Details)</th>
                        <th className="py-2">Fixed By</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {report.fixHistory.map((h) => (
                        <tr key={h.id}>
                          <td className="py-2 pr-3 whitespace-nowrap text-slate-500 tabular-nums" data-no-translate>
                            {new Date(h.createdAt).toLocaleString("en-IN")}
                          </td>
                          <td className="py-2 pr-3 whitespace-nowrap">
                            <Badge variant={h.action === "POST_OPENING_STOCK" ? "success" : "default"}>
                              {h.action === "POST_OPENING_STOCK"
                                ? "Opening Stock IN"
                                : h.action === "RECONCILE_KARIGAR_BALANCE"
                                  ? "Balance Synced"
                                  : "Ledger Adjustment"}
                            </Badge>
                          </td>
                          <td className="py-2 pr-3 text-slate-800 font-medium">{h.summary}</td>
                          <td className="py-2 whitespace-nowrap text-slate-600">{h.userName}</td>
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
