"use client";

import { useEffect, useState } from "react";
import { BookOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function AccountsAndAuditPage() {
  const [data, setData] = useState<{
    metalLedger: Array<{ id: string; accountScope: string; direction: string; purityLabel: string; grossWeightG: string; fineWeightG: string; description: string; createdAt: string }>;
    financialLedger: Array<{ id: string; accountName: string; direction: string; amount: string; referenceType: string; description: string; createdAt: string }>;
    auditLogs: Array<{ id: string; action: string; entityType: string; summary: string; createdAt: string; user: { name: string } | null }>;
  }>({ metalLedger: [], financialLedger: [], auditLogs: [] });

  useEffect(() => {
    fetch("/api/accounts")
      .then((r) => r.json())
      .then((d) => setData(d));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
          <BookOpen className="h-5 w-5 text-[#4F46E5]" />
          Metal Accounts, Financial Ledger &amp; Audit History
        </h1>
        <p className="text-xs text-slate-500">Immutable append-only metal &amp; financial ledgers with full audit history.</p>
      </div>

      <Tabs defaultValue="financial">
        <TabsList>
          <TabsTrigger value="financial">Financial Ledger ({data.financialLedger.length})</TabsTrigger>
          <TabsTrigger value="metal">Metal Ledger ({data.metalLedger.length})</TabsTrigger>
          <TabsTrigger value="audit">Audit History ({data.auditLogs.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="financial">
          <Card>
            <CardHeader><CardTitle>Append-Only Financial Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.financialLedger.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-semibold">{f.accountName} • {f.referenceType}</p>
                    <p className="text-slate-500">{f.description}</p>
                  </div>
                  <Badge variant={f.direction === "IN" ? "success" : "destructive"}>
                    {f.direction === "IN" ? "+" : "-"} ₹{Number(f.amount).toLocaleString("en-IN")}
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="metal">
          <Card>
            <CardHeader><CardTitle>Append-Only Metal Ledger</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.metalLedger.map((m) => (
                <div key={m.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-semibold">{m.accountScope} • {m.purityLabel}</p>
                    <p className="text-slate-500">{m.description}</p>
                  </div>
                  <Badge variant={m.direction === "IN" ? "gold" : "secondary"}>
                    {m.direction} {Number(m.grossWeightG).toFixed(3)}g ({Number(m.fineWeightG).toFixed(3)}g fine)
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader><CardTitle>Security &amp; Action Audit Log</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {data.auditLogs.map((a) => (
                <div key={a.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-2.5">
                  <div>
                    <p className="font-mono font-semibold text-[#4F46E5]">{a.action}</p>
                    <p className="text-slate-600">{a.summary}</p>
                  </div>
                  <span className="text-slate-400">{a.user?.name ?? "System"} • {new Date(a.createdAt).toLocaleString("en-IN")}</span>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
