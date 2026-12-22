"use client";

import { useEffect, useState } from "react";
import { BarChart3, Download, Calendar, Trophy, Clock, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface KarigarPerfRow {
  karigarId: string;
  code: string;
  name: string;
  karigarType: string;
  specialty: string;
  totalJobs: number;
  completedJobs: number;
  activeJobs: number;
  overdueJobs: number;
  piecesDone: number;
  issuedGoldG: string;
  fineGoldBalanceG: string;
  avgTurnaroundDays: number | null;
}

const PRESETS = [
  ["7d", "7 Days"],
  ["1m", "1 Month"],
  ["3m", "3 Months"],
  ["6m", "6 Months"],
  ["1y", "1 Year"],
  ["3y", "3 Years"],
  ["all", "All Time"],
] as const;

export default function ManufacturingReportsPage() {
  const [range, setRange] = useState<string>("1y");
  const [leaderboard, setLeaderboard] = useState<KarigarPerfRow[]>([]);

  useEffect(() => {
    fetch(`/api/manufacturing/karigar-performance?range=${range}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.leaderboard) setLeaderboard(d.leaderboard);
      })
      .catch(() => undefined);
  }, [range]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#4F46E5]" />
            Manufacturing Reports &amp; Karigar Performance
          </h1>
          <p className="text-xs text-slate-500">
            Track who completed the most pieces, fastest turnaround work type for increment reviews, and export date-wise Excel reports.
          </p>
        </div>
        <div className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1 text-xs">
          {PRESETS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`rounded-md px-2.5 py-1 font-medium cursor-pointer ${
                range === key ? "bg-[#4F46E5] text-white" : "text-slate-600 hover:bg-white"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Download Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Production &amp; Variance</CardTitle>
            <CardDescription>Job cards, issued/returned/scrap &amp; fine variance totals</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm">
              <a href={`/api/reports/export?type=production&range=${range}`}>
                <Download className="h-3.5 w-3.5" /> Export Production Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Karigar Increment Ranking</CardTitle>
            <CardDescription>Ranked by pieces completed, speed &amp; overdue count</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline">
              <a href={`/api/reports/export?type=karigars&range=${range}`}>
                <Download className="h-3.5 w-3.5" /> Export Performance Excel
              </a>
            </Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Gold &amp; Silver Metal Ledger</CardTitle>
            <CardDescription>Date-wise IN/OUT fine-metal accounting ledger</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild size="sm" variant="outline">
              <a href={`/api/reports/export?type=metal&range=${range}`}>
                <Download className="h-3.5 w-3.5" /> Export Metal Ledger Excel
              </a>
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Karigar Work Monitoring & Fastest Worker Leaderboard */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-[#C9A35C]" />
            Karigar Work Monitoring &amp; Fastest Worker Ranking
          </CardTitle>
          <CardDescription className="flex items-center gap-1.5">
            <Calendar className="h-3.5 w-3.5" /> Period: {PRESETS.find((p) => p[0] === range)?.[1]} • Use for fair increment &amp; workload decisions
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto text-xs">
          <table className="w-full text-left">
            <thead className="border-b border-slate-200 text-slate-500">
              <tr>
                <th className="py-2 pr-3">Rank</th>
                <th className="py-2 px-3">Karigar</th>
                <th className="py-2 px-3">Work Type</th>
                <th className="py-2 px-3 text-center">Completed</th>
                <th className="py-2 px-3 text-center">Pieces Made</th>
                <th className="py-2 px-3 text-center">Active / Overdue</th>
                <th className="py-2 px-3 text-center">Avg Speed</th>
                <th className="py-2 pl-3 text-right">Gold Held (g)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {leaderboard.map((k, idx) => (
                <tr key={k.karigarId} className="hover:bg-slate-50/60">
                  <td className="py-2.5 pr-3 font-bold">
                    {idx === 0 ? <Badge variant="gold">#1 Top</Badge> : `#${idx + 1}`}
                  </td>
                  <td className="py-2.5 px-3">
                    <p className="font-semibold text-slate-900">{k.name}</p>
                    <p className="text-[11px] font-mono text-[#4F46E5]">{k.code}</p>
                  </td>
                  <td className="py-2.5 px-3">
                    <Badge variant="secondary">{k.karigarType}</Badge>
                    <p className="text-[10px] text-slate-500 mt-0.5">{k.specialty}</p>
                  </td>
                  <td className="py-2.5 px-3 text-center tabular-nums">{k.completedJobs}</td>
                  <td className="py-2.5 px-3 text-center font-bold text-slate-900 tabular-nums">{k.piecesDone}</td>
                  <td className="py-2.5 px-3 text-center tabular-nums">
                    {k.activeJobs}
                    {k.overdueJobs > 0 && (
                      <span className="ml-1 inline-flex items-center gap-0.5 text-red-600 font-semibold">
                        <AlertTriangle className="h-3 w-3" /> {k.overdueJobs}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-center tabular-nums">
                    {k.avgTurnaroundDays !== null ? (
                      <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                        <Clock className="h-3 w-3" /> {k.avgTurnaroundDays}d/job
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="py-2.5 pl-3 text-right font-mono tabular-nums">{k.fineGoldBalanceG} g</td>
                </tr>
              ))}
              {leaderboard.length === 0 && (
                <tr><td colSpan={8} className="py-6 text-center text-slate-400">No karigar performance records in this period.</td></tr>
              )}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
