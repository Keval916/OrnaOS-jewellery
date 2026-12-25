import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

function resolveDateFilter(searchParams: URLSearchParams): {
  gte?: Date;
  lte?: Date;
  label: string;
} {
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const range = (searchParams.get("range") || "all").toLowerCase();

  if (fromParam || toParam) {
    const gte = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : undefined;
    const lte = toParam ? new Date(`${toParam}T23:59:59.999Z`) : undefined;
    return {
      gte: gte && !Number.isNaN(gte.getTime()) ? gte : undefined,
      lte: lte && !Number.isNaN(lte.getTime()) ? lte : undefined,
      label: `Custom Range: ${fromParam || "Start"} to ${toParam || "Today"}`,
    };
  }

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (range === "today") return { gte: start, lte: now, label: "Today" };
  if (range === "7d") {
    start.setDate(start.getDate() - 6);
    return { gte: start, lte: now, label: "Last 7 Days" };
  }
  if (range === "1m") {
    start.setMonth(start.getMonth() - 1);
    return { gte: start, lte: now, label: "Last 1 Month" };
  }
  if (range === "3m") {
    start.setMonth(start.getMonth() - 3);
    return { gte: start, lte: now, label: "Last 3 Months" };
  }
  if (range === "6m") {
    start.setMonth(start.getMonth() - 6);
    return { gte: start, lte: now, label: "Last 6 Months" };
  }
  if (range === "1y") {
    start.setFullYear(start.getFullYear() - 1);
    return { gte: start, lte: now, label: "Last 1 Year" };
  }
  if (range === "3y") {
    start.setFullYear(start.getFullYear() - 3);
    return { gte: start, lte: now, label: "Last 3 Years" };
  }
  return { label: "All Time" };
}

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }
  if (session.user.role === "KARIGAR") {
    return NextResponse.json({
      leaderboard: [],
      productionRows: [],
      metalRows: [],
      restricted: true,
    });
  }

  const { searchParams } = new URL(req.url);
  const range = (searchParams.get("range") || "all").toLowerCase();
  const dateFilter = resolveDateFilter(searchParams);
  const dateClause =
    dateFilter.gte || dateFilter.lte
      ? {
          ...(dateFilter.gte ? { gte: dateFilter.gte } : {}),
          ...(dateFilter.lte ? { lte: dateFilter.lte } : {}),
        }
      : undefined;

  const now = new Date();
  const companyId = session.user.companyId;
  const [karigars, jobs, ledgerEntries] = await Promise.all([
    prisma.karigar.findMany({ where: { companyId, isActive: true }, orderBy: { code: "asc" } }),
    prisma.jobCard.findMany({
      where: { companyId, ...(dateClause ? { createdAt: dateClause } : {}) },
      include: {
        karigar: { select: { name: true, code: true } },
        productionOrder: { select: { orderNo: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.metalLedgerEntry.findMany({
      where: { companyId, ...(dateClause ? { createdAt: dateClause } : {}) },
      include: { karigar: { select: { name: true, code: true } } },
      orderBy: { createdAt: "desc" },
      take: 500,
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
      const totalReturnedG = kJobs.reduce((a, j) => a.plus(D(j.returnedProductG)), D(0));
      const totalScrapG = kJobs.reduce((a, j) => a.plus(D(j.recoveredScrapG)), D(0));
      const totalVarianceFineG = kJobs.reduce((a, j) => a.plus(D(j.varianceFineG)), D(0));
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
        returnedProductG: totalReturnedG.toFixed(3),
        recoveredScrapG: totalScrapG.toFixed(3),
        varianceFineG: totalVarianceFineG.toFixed(4),
        wastageAllowancePct: D(k.wastageAllowancePct).toFixed(2),
        fineGoldBalanceG: D(k.goldBalanceFineG).toFixed(4),
        avgTurnaroundDays: avgDays !== null ? Number(avgDays.toFixed(1)) : null,
      };
    })
    .sort((a, b) => {
      if (b.piecesDone !== a.piecesDone) return b.piecesDone - a.piecesDone;
      if (b.totalJobs !== a.totalJobs) return b.totalJobs - a.totalJobs;
      return (a.avgTurnaroundDays ?? 999) - (b.avgTurnaroundDays ?? 999);
    });

  let sumIssued = D(0),
    sumReturned = D(0),
    sumScrap = D(0),
    sumVariance = D(0),
    sumQty = 0;
  const productionRows = jobs.map((j) => {
    sumIssued = sumIssued.plus(D(j.issuedGoldG));
    sumReturned = sumReturned.plus(D(j.returnedProductG));
    sumScrap = sumScrap.plus(D(j.recoveredScrapG));
    sumVariance = sumVariance.plus(D(j.varianceFineG));
    sumQty += j.batchQty;
    return {
      id: j.id,
      jobCardNo: j.jobCardNo,
      date: j.createdAt.toISOString().slice(0, 10),
      orderNo: j.productionOrder.orderNo,
      karigarName: j.karigar ? `${j.karigar.code} ${j.karigar.name}` : "Unassigned",
      currentStage: j.currentStage,
      batchQty: j.batchQty,
      issuedGoldG: D(j.issuedGoldG).toFixed(4),
      returnedProductG: D(j.returnedProductG).toFixed(4),
      recoveredScrapG: D(j.recoveredScrapG).toFixed(4),
      varianceFineG: D(j.varianceFineG).toFixed(4),
    };
  });

  let netFineIn = D(0),
    netFineOut = D(0),
    sumGrossIn = D(0),
    sumGrossOut = D(0);
  const metalRows = ledgerEntries.map((e) => {
    if (e.direction === "IN") {
      netFineIn = netFineIn.plus(D(e.fineWeightG));
      sumGrossIn = sumGrossIn.plus(D(e.grossWeightG));
    } else {
      netFineOut = netFineOut.plus(D(e.fineWeightG));
      sumGrossOut = sumGrossOut.plus(D(e.grossWeightG));
    }
    return {
      id: e.id,
      date: e.createdAt.toISOString().slice(0, 10),
      accountScope: e.accountScope,
      metalType: e.metalType,
      direction: e.direction,
      karigarName: e.karigar ? `${e.karigar.code} ${e.karigar.name}` : "-",
      purityLabel: e.purityLabel,
      grossWeightG: D(e.grossWeightG).toFixed(4),
      fineWeightG: D(e.fineWeightG).toFixed(4),
      referenceType: e.referenceType,
      description: e.description,
    };
  });

  return NextResponse.json({
    range,
    dateLabel: dateFilter.label,
    leaderboard,
    productionRows,
    productionTotals: {
      jobCount: jobs.length,
      totalQty: sumQty,
      issuedGoldG: sumIssued.toFixed(4),
      returnedProductG: sumReturned.toFixed(4),
      recoveredScrapG: sumScrap.toFixed(4),
      varianceFineG: sumVariance.toFixed(4),
    },
    metalRows,
    metalTotals: {
      entryCount: ledgerEntries.length,
      grossInG: sumGrossIn.toFixed(4),
      grossOutG: sumGrossOut.toFixed(4),
      fineInG: netFineIn.toFixed(4),
      fineOutG: netFineOut.toFixed(4),
      netFineG: netFineIn.minus(netFineOut).toFixed(4),
    },
  });
}
