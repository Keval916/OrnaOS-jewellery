import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }
  if (session.user.role === "KARIGAR") {
    return NextResponse.json({ leaderboard: [], restricted: true });
  }

  const { searchParams } = new URL(req.url);
  const range = (searchParams.get("range") || "all").toLowerCase();
  const now = new Date();
  let gte: Date | undefined;
  if (range !== "all") {
    gte = new Date(now);
    if (range === "7d") gte.setDate(gte.getDate() - 6);
    else if (range === "1m") gte.setMonth(gte.getMonth() - 1);
    else if (range === "3m") gte.setMonth(gte.getMonth() - 3);
    else if (range === "6m") gte.setMonth(gte.getMonth() - 6);
    else if (range === "1y") gte.setFullYear(gte.getFullYear() - 1);
    else if (range === "3y") gte.setFullYear(gte.getFullYear() - 3);
  }

  const companyId = session.user.companyId;
  const [karigars, jobs] = await Promise.all([
    prisma.karigar.findMany({ where: { companyId, isActive: true }, orderBy: { code: "asc" } }),
    prisma.jobCard.findMany({
      where: { companyId, ...(gte ? { createdAt: { gte } } : {}) },
    }),
  ]);

  const leaderboard = karigars
    .map((k) => {
      const kJobs = jobs.filter((j) => j.karigarId === k.id);
      const completed = kJobs.filter((j) => j.currentStage === "COMPLETED");
      const active = kJobs.filter((j) => j.currentStage !== "COMPLETED");
      const overdue = active.filter((j) => j.dueDate < now);
      const piecesDone = completed.reduce((a, j) => a + j.batchQty, 0);
      const totalIssuedG = kJobs.reduce((a, j) => a.plus(D(j.issuedGoldG)), D(0));
      const avgDays =
        completed.length > 0
          ? completed.reduce((a, j) => {
              const end = j.completedAt ?? j.updatedAt;
              return a + Math.max(0.1, (end.getTime() - j.createdAt.getTime()) / 86_400_000);
            }, 0) / completed.length
          : null;

      return {
        karigarId: k.id,
        code: k.code,
        name: k.name,
        karigarType: k.karigarType,
        specialty: k.specialty,
        totalJobs: kJobs.length,
        completedJobs: completed.length,
        activeJobs: active.length,
        overdueJobs: overdue.length,
        piecesDone,
        issuedGoldG: totalIssuedG.toFixed(3),
        fineGoldBalanceG: D(k.goldBalanceFineG).toFixed(4),
        avgTurnaroundDays: avgDays !== null ? Number(avgDays.toFixed(1)) : null,
      };
    })
    .sort((a, b) => {
      if (b.piecesDone !== a.piecesDone) return b.piecesDone - a.piecesDone;
      if (b.totalJobs !== a.totalJobs) return b.totalJobs - a.totalJobs;
      return (a.avgTurnaroundDays ?? 999) - (b.avgTurnaroundDays ?? 999);
    });

  return NextResponse.json({ leaderboard, range });
}
