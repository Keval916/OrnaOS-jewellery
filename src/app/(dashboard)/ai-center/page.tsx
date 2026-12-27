"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Play,
  Cpu,
  Mic,
  FileScan,
  TrendingUp,
  ArrowUpRight,
  Power,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface ControlCenterData {
  aiEnabled: boolean;
  models: {
    ollama: {
      reachable: boolean;
      baseUrl: string;
      models: string[];
      textModel: string;
      textModelReady: boolean;
      visionModel: string;
      visionModelReady: boolean;
      error?: string;
    };
    whisper: { available: boolean; binPath: string; modelPath: string };
    tesseract: { available: boolean; engine: string };
  };
  recommendations: Array<{
    id: string;
    category: string;
    title: string;
    reason: string;
    actionUrl: string | null;
    severity: string;
  }>;
  alerts: Array<{
    id: string;
    alertType: string;
    severity: string;
    title: string;
    message: string;
    actionUrl: string | null;
  }>;
  pendingConfirmations: Array<{
    id: string;
    sourceType: string;
    title: string;
    summary: string;
    confidence: string | null;
    requestedBy: string;
    createdAt: string;
  }>;
  automationSettings: Array<{
    id: string;
    ruleKey: string;
    label: string;
    description: string;
    isEnabled: boolean;
    cronHint: string;
    lastRunAt: string | null;
  }>;
  automationLogs: Array<{
    id: string;
    ruleKey: string;
    status: string;
    summary: string;
    itemsCount: number;
    executedAt: string;
  }>;
  intelligence: {
    lowStock: Array<{ id: string; code: string; name: string; stockQty: number; reorderLevel: number }>;
    slowMoving: Array<{ id: string; code: string; name: string; daysInStock: number; netWeightG: string }>;
    bestSellers: Array<{ productId: string; code: string; name: string; qty: number; revenue: number }>;
    replenishmentRecommendations: Array<{ productId: string; code: string; name: string; suggestedOrderQty: number; reason: string }>;
    forecastStatus: { reliable: boolean; message: string; projectedMonthlyUnits: number | null };
  };
}

interface DiagnosticIssue {
  id: string;
  category: string;
  severity: "CRITICAL" | "WARNING" | "INFO";
  title: string;
  summary: string;
  actionUrl: string;
  autoFixable: boolean;
  recommendedFix: string;
}

interface DiagnosticReport {
  scannedAt: string;
  healthScore: number;
  totalIssues: number;
  autoFixableCount: number;
  criticalCount: number;
  issues: DiagnosticIssue[];
  summary: string;
}

export default function AiControlCenterPage() {
  const [data, setData] = useState<ControlCenterData | null>(null);
  const [running, setRunning] = useState(false);
  const [statusMsg, setStatusMsg] = useState("");
  const [diagReport, setDiagReport] = useState<DiagnosticReport | null>(null);
  const [resolving, setResolving] = useState(false);

  async function loadDiagnostics() {
    const res = await fetch("/api/ai/issue-resolver");
    if (res.ok) setDiagReport(await res.json());
  }

  async function runAutoResolve(issueIds?: string[]) {
    setResolving(true);
    setStatusMsg("");
    try {
      const res = await fetch("/api/ai/issue-resolver", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ issueIds, createAlertsForManual: true }),
      });
      const json = await res.json();
      if (res.ok) {
        setDiagReport(json.reportAfter);
        setStatusMsg(
          `AI Issue Resolver: auto-fixed ${json.resolvedCount} issue(s), queued ${json.alertedCount} manual-review alert(s). Health score: ${json.reportAfter.healthScore}/100.`
        );
        await load();
      } else {
        setStatusMsg(json.error || "Unable to run AI Issue Resolver.");
      }
    } finally {
      setResolving(false);
    }
  }

  const [loadError, setLoadError] = useState("");

  async function load() {
    setLoadError("");
    try {
      const res = await fetch("/api/ai/control-center");
      if (res.ok) {
        setData(await res.json());
      } else {
        const j = await res.json().catch(() => ({}));
        setLoadError(j.error || `Failed to load AI Control Center (HTTP ${res.status}).`);
      }
    } catch {
      setLoadError("Network error while loading AI Control Center.");
    }
  }

  useEffect(() => {
    void load();
    void loadDiagnostics();
  }, []);

  async function postAction(body: Record<string, unknown>) {
    setRunning(true);
    try {
      const res = await fetch("/api/ai/control-center", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (res.ok) {
        await load();
      }
    } finally {
      setRunning(false);
    }
  }

  if (loadError) {
    return (
      <div className="rounded-2xl border border-red-200 bg-red-50/80 p-6 text-sm text-red-800 space-y-3">
        <p className="font-semibold">Unable to load AI Control Center</p>
        <p className="text-xs opacity-90">{loadError}</p>
        <Button size="sm" variant="outline" onClick={() => void load()}>Retry</Button>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-14 rounded-2xl bg-slate-200/70 w-full max-w-md" />
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="h-28 rounded-2xl bg-slate-200/60" />
          <div className="h-28 rounded-2xl bg-slate-200/60" />
          <div className="h-28 rounded-2xl bg-slate-200/60" />
        </div>
        <div className="h-64 rounded-2xl bg-slate-200/50" />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-soft-in">
      {/* Clean Light Header Banner */}
      <div className="rounded-2xl border border-slate-200/80 bg-white p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_4px_16px_rgba(15,23,42,0.03)]">
        <div className="flex items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#5B52F2] to-[#4338CA] text-white shadow-[0_4px_12px_rgba(79,70,229,0.25)]">
            <Sparkles className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-slate-900">
                AI Control Center &amp; Automation Hub
              </h1>
              <Badge variant={data.aiEnabled ? "success" : "secondary"}>
                {data.aiEnabled && (
                  <span className="relative flex h-2 w-2 shrink-0">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                    <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                  </span>
                )}
                {data.aiEnabled ? "Active" : "Paused"}
              </Badge>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Monitor AI models, resolve anomalies, approve pending drafts &amp; configure background automations.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/80 px-3.5 py-2 text-xs">
            <Power className={`h-3.5 w-3.5 ${data.aiEnabled ? "text-emerald-600" : "text-slate-400"}`} />
            <span className="font-semibold text-slate-700">AI Features</span>
            <Switch
              checked={data.aiEnabled}
              onCheckedChange={(checked) => postAction({ action: "TOGGLE_AI", aiEnabled: checked })}
            />
          </div>
          <Button
            size="sm"
            disabled={running}
            onClick={async () => {
              await postAction({ action: "RUN_AUTOMATIONS" });
              setStatusMsg("Background automations executed now.");
            }}
          >
            <Play className="h-3.5 w-3.5" /> Run Automations Now
          </Button>
        </div>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Local AI Model Connection Status */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="overflow-hidden border-t-[3px] border-t-[#4F46E5] hover:shadow-[0_8px_22px_rgba(79,70,229,0.08)] transition-all">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 text-[#4F46E5]">
                  <Cpu className="h-4 w-4" />
                </span>
                Ollama Local AI
              </span>
              <Badge variant={data.models.ollama.reachable ? "success" : "warning"}>
                {data.models.ollama.reachable ? "Connected" : "Fallback Active"}
              </Badge>
            </div>
            <div className="space-y-1 text-[11px] text-slate-600 rounded-xl bg-slate-50/80 border border-slate-100 p-2.5">
              <p>
                <span className="text-slate-500">Text:</span>{" "}
                <code className="font-semibold text-slate-800">{data.models.ollama.textModel || "—"}</code>{" "}
                <span className={data.models.ollama.textModelReady ? "text-emerald-600 font-semibold" : "text-amber-600"}>
                  {data.models.ollama.textModelReady ? "✓ Ready" : "(fallback)"}
                </span>
              </p>
              <p>
                <span className="text-slate-500">Vision:</span>{" "}
                <code className="font-semibold text-slate-800">{data.models.ollama.visionModel || "—"}</code>{" "}
                <span className={data.models.ollama.visionModelReady ? "text-emerald-600 font-semibold" : "text-amber-600"}>
                  {data.models.ollama.visionModelReady ? "✓ Ready" : "(fallback)"}
                </span>
              </p>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-blue-500 hover:shadow-[0_8px_22px_rgba(37,99,235,0.08)] transition-all">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <Mic className="h-4 w-4" />
                </span>
                Whisper.cpp Voice
              </span>
              <Badge variant={data.models.whisper.available ? "success" : "secondary"}>
                {data.models.whisper.available ? "Binary Ready" : "Browser Fallback"}
              </Badge>
            </div>
            <div className="space-y-1 text-[11px] text-slate-600 rounded-xl bg-slate-50/80 border border-slate-100 p-2.5">
              <p className="truncate"><span className="text-slate-500">Model:</span> <span className="font-medium text-slate-800">{data.models.whisper.modelPath ? data.models.whisper.modelPath.split(/[\\/]/).pop() || "Local Whisper Model" : "Browser Speech"}</span></p>
              <p className="text-slate-500">Gujarati, Hindi &amp; English extraction</p>
            </div>
          </CardContent>
        </Card>

        <Card className="overflow-hidden border-t-[3px] border-t-[#C89F53] hover:shadow-[0_8px_22px_rgba(200,159,83,0.12)] transition-all">
          <CardContent className="p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-2">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FBF6EB] text-[#9A7127]">
                  <FileScan className="h-4 w-4" />
                </span>
                Tesseract Local OCR
              </span>
              <Badge variant="success">
                <span className="relative flex h-2 w-2 shrink-0">
                  <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                  <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
                </span>
                Ready
              </Badge>
            </div>
            <div className="space-y-1 text-[11px] text-slate-600 rounded-xl bg-slate-50/80 border border-slate-100 p-2.5">
              <p className="font-medium text-slate-800">{data.models.tesseract.engine}</p>
              <p className="text-slate-500">Supplier bill &amp; job card scanning</p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="resolver">
        <TabsList>
          <TabsTrigger value="resolver">
            AI Issue Resolver {diagReport ? `(${diagReport.totalIssues})` : ""}
          </TabsTrigger>
          <TabsTrigger value="overview">
            Pending ({data.pendingConfirmations.length}) &amp; Alerts ({data.alerts.length})
          </TabsTrigger>
          <TabsTrigger value="intelligence">Inventory &amp; Sales Intelligence</TabsTrigger>
          <TabsTrigger value="automations">Automation Settings (11)</TabsTrigger>
          <TabsTrigger value="logs">Execution Logs ({data.automationLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="resolver" className="space-y-4">
          <Card>
            <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-[#4F46E5]" />
                  AI Gold &amp; Calculation Issue Resolver
                </CardTitle>
                <CardDescription>
                  Continuously scans Karigar ledger balances, job card gold formulas, invoice GST arithmetic, weight consistency, overdue jobs &amp; low stock.
                </CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" disabled={resolving} onClick={() => void loadDiagnostics()}>
                  Scan Now
                </Button>
                <Button size="sm" disabled={resolving || !diagReport?.totalIssues} onClick={() => void runAutoResolve()}>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {resolving ? "Resolving..." : "Auto-Resolve All Safe Issues"}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4 text-xs">
              {diagReport && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] text-slate-500">System Health Score</p>
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">{diagReport.healthScore}/100</p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <p className="text-[11px] text-slate-500">Total Issues Found</p>
                    <p className="text-2xl font-bold text-slate-900 tabular-nums">{diagReport.totalIssues}</p>
                  </div>
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3">
                    <p className="text-[11px] text-emerald-700">Auto-Fixable Sync/Math</p>
                    <p className="text-2xl font-bold text-emerald-900 tabular-nums">{diagReport.autoFixableCount}</p>
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50/60 p-3">
                    <p className="text-[11px] text-amber-700">Critical Attention</p>
                    <p className="text-2xl font-bold text-amber-900 tabular-nums">{diagReport.criticalCount}</p>
                  </div>
                </div>
              )}

              {diagReport && diagReport.issues.length > 0 ? (
                <div className="space-y-2.5">
                  {diagReport.issues.map((issue) => (
                    <div
                      key={issue.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900">{issue.title}</span>
                          <Badge variant={issue.severity === "CRITICAL" ? "destructive" : issue.severity === "WARNING" ? "warning" : "secondary"}>
                            {issue.severity}
                          </Badge>
                          {issue.autoFixable && <Badge variant="success">Auto-Fixable</Badge>}
                        </div>
                        <p className="text-slate-600">{issue.summary}</p>
                        <p className="text-[11px] text-slate-500">Recommended: {issue.recommendedFix}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <Button asChild size="sm" variant="outline">
                          <Link href={issue.actionUrl}>Open</Link>
                        </Button>
                        {issue.autoFixable && (
                          <Button size="sm" disabled={resolving} onClick={() => void runAutoResolve([issue.id])}>
                            Fix Now
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-6 text-center text-emerald-800">
                  <CheckCircle2 className="h-6 w-6 mx-auto mb-1 text-emerald-600" />
                  <p className="font-semibold">All scanned gold balances, formulas &amp; calculations look healthy!</p>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="overview" className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Pending Confirmations */}
            <Card>
              <CardHeader>
                <CardTitle>Pending Confirmations</CardTitle>
                <CardDescription>AI drafts and sensitive actions waiting for owner approval</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {data.pendingConfirmations.map((c) => (
                  <div key={c.id} className="rounded-lg border border-indigo-200 bg-indigo-50/40 p-3 space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-slate-900">{c.title}</span>
                      <Badge>{c.sourceType}</Badge>
                    </div>
                    <p className="text-slate-600">{c.summary}</p>
                    <div className="flex justify-end gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => postAction({ action: "HANDLE_CONFIRMATION", confirmationId: c.id, decision: "REJECTED" })}
                      >
                        <XCircle className="h-3.5 w-3.5 text-red-500" /> Reject
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => postAction({ action: "HANDLE_CONFIRMATION", confirmationId: c.id, decision: "CONFIRMED" })}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Confirm &amp; Create
                      </Button>
                    </div>
                  </div>
                ))}
                {data.pendingConfirmations.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No pending confirmations.</p>
                )}
              </CardContent>
            </Card>

            {/* Business Alerts */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <div>
                  <CardTitle className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-500" />
                    Active Business Alerts ({data.alerts.length})
                  </CardTitle>
                  <CardDescription>Stock, production delay, and metal variance alerts</CardDescription>
                </div>
                {data.alerts.length > 0 && (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={running}
                    onClick={async () => {
                      setRunning(true);
                      try {
                        for (const alert of data.alerts) {
                          await fetch("/api/ai/control-center", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({ action: "RESOLVE_ALERT", alertId: alert.id }),
                          });
                        }
                        setStatusMsg(`Resolved all ${data.alerts.length} active alert(s).`);
                        await load();
                        await loadDiagnostics();
                      } finally {
                        setRunning(false);
                      }
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> Resolve All
                  </Button>
                )}
              </CardHeader>
              <CardContent className="space-y-3">
                {data.alerts.map((a) => (
                  <div key={a.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900">{a.title}</span>
                      <Badge variant={a.severity === "CRITICAL" ? "destructive" : "warning"}>{a.severity}</Badge>
                    </div>
                    <p className="text-slate-600">{a.message}</p>
                    <div className="flex items-center justify-between pt-1">
                      {a.actionUrl ? (
                        <Link href={a.actionUrl} className="text-[#4F46E5] font-medium inline-flex items-center gap-1">
                          Open Record <ArrowUpRight className="h-3 w-3" />
                        </Link>
                      ) : (
                        <span />
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => postAction({ action: "RESOLVE_ALERT", alertId: a.id })}
                      >
                        Mark Resolved
                      </Button>
                    </div>
                  </div>
                ))}
                {data.alerts.length === 0 && (
                  <p className="text-xs text-slate-400 py-4 text-center">No open alerts.</p>
                )}
              </CardContent>
            </Card>
          </div>

          {/* AI Recommendations */}
          <Card>
            <CardHeader>
              <CardTitle>AI Recommendations</CardTitle>
              <CardDescription>Every recommendation explains why and links directly to the record</CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {data.recommendations.map((r) => (
                <div key={r.id} className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-900">{r.title}</span>
                    <Badge variant="gold">{r.category}</Badge>
                  </div>
                  <p className="text-slate-600">{r.reason}</p>
                  <div className="flex items-center justify-between pt-1">
                    <Link href={r.actionUrl || "/"} className="text-[#4F46E5] font-medium inline-flex items-center gap-1">
                      View Related Record <ArrowUpRight className="h-3 w-3" />
                    </Link>
                    <Button size="sm" variant="ghost" onClick={() => postAction({ action: "DISMISS_REC", recId: r.id })}>
                      Dismiss
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="intelligence" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-4 w-4 text-[#4F46E5]" />
                Demand Forecasting Status
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs">
              <Badge variant={data.intelligence.forecastStatus.reliable ? "success" : "warning"}>
                {data.intelligence.forecastStatus.reliable ? "Forecast Active" : "Insufficient Data"}
              </Badge>
              <p className="mt-2 text-slate-700">{data.intelligence.forecastStatus.message}</p>
            </CardContent>
          </Card>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Card>
              <CardHeader>
                <CardTitle>Low Stock ({data.intelligence.lowStock.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {data.intelligence.lowStock.map((p) => (
                  <div key={p.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span>{p.code} — {p.name}</span>
                    <Badge variant="warning">Qty {p.stockQty}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Slow Moving &gt;90d ({data.intelligence.slowMoving.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {data.intelligence.slowMoving.map((p) => (
                  <div key={p.id} className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span>{p.code} — {p.name}</span>
                    <Badge variant="secondary">{p.daysInStock}d</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Best Sellers ({data.intelligence.bestSellers.length})</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2 text-xs">
                {data.intelligence.bestSellers.map((p) => (
                  <div key={p.productId} className="flex justify-between border-b border-slate-100 pb-1.5">
                    <span>{p.code} — {p.name}</span>
                    <Badge variant="success">{p.qty} sold</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="automations">
          <Card>
            <CardHeader>
              <CardTitle>Background Automation Toggles</CardTitle>
              <CardDescription>Runs continuously in the Node.js background worker even when browser is closed</CardDescription>
            </CardHeader>
            <CardContent className="divide-y divide-slate-100">
              {data.automationSettings.map((s) => (
                <div key={s.id} className="flex items-center justify-between py-3 gap-4">
                  <div className="text-xs">
                    <p className="font-semibold text-slate-900">{s.label}</p>
                    <p className="text-slate-500">
                      {s.description} • <span className="text-slate-400">{s.cronHint}</span>
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={running}
                      onClick={() => postAction({ action: "RUN_AUTOMATIONS", onlyRuleKey: s.ruleKey })}
                    >
                      Run
                    </Button>
                    <Switch
                      checked={s.isEnabled}
                      onCheckedChange={(checked) =>
                        postAction({ action: "TOGGLE_RULE", ruleKey: s.ruleKey, isEnabled: checked })
                      }
                    />
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="logs">
          <Card>
            <CardHeader>
              <CardTitle>Automation Execution Logs</CardTitle>
              <CardDescription>Deduplicated history of background automation runs</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-slate-200 text-slate-500">
                    <tr>
                      <th className="py-2">Time</th>
                      <th className="py-2">Rule</th>
                      <th className="py-2">Status</th>
                      <th className="py-2">Summary</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {data.automationLogs.map((l) => (
                      <tr key={l.id}>
                        <td className="py-2 text-slate-500 whitespace-nowrap">
                          {new Date(l.executedAt).toLocaleString("en-IN")}
                        </td>
                        <td className="py-2 font-mono">{l.ruleKey}</td>
                        <td className="py-2">
                          <Badge variant={l.status === "SUCCESS" ? "success" : l.status === "FAILED" ? "destructive" : "secondary"}>
                            {l.status}
                          </Badge>
                        </td>
                        <td className="py-2">{l.summary}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
