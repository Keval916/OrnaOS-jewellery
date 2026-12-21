import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING") && !hasModuleAccess(session.user, "KARIGAR")) {
    return NextResponse.json({ error: "Manufacturing or Karigar module access is required" }, { status: 403 });
  }

  const companyId = session.user.companyId;

  // High-security isolation: KARIGAR role cannot view other karigars' names, aging, or gold custody totals
  if (session.user.role === "KARIGAR") {
    return NextResponse.json({
      referenceRate24kPerGram: "0.00",
      totalPendingKarigarFineG: "0.0000",
      totalExposureINR: "0.00",
      scopeBreakdown: [],
      karigars: [],
      restricted: true,
      disclaimer: "Gold reconciliation & company-wide karigar custody statements are visible only to authorized management.",
    });
  }

  const now = new Date();

  const [ledgerEntries, karigars, latest24k, activeJobs] = await Promise.all([
    prisma.metalLedgerEntry.findMany({
      where: { companyId },
      select: { accountScope: true, direction: true, fineWeightG: true },
    }),
    prisma.karigar.findMany({
      where: { companyId, isActive: true },
      orderBy: { goldBalanceFineG: "desc" },
    }),
    prisma.metalRate.findFirst({
      where: { companyId, metalType: "GOLD", purityLabel: { contains: "24K" } },
      orderBy: { effectiveAt: "desc" },
    }),
    prisma.jobCard.findMany({
      where: { companyId, currentStage: { not: "COMPLETED" } },
      select: { karigarId: true, dueDate: true, issuedGoldG: true, jobCardNo: true },
    }),
  ]);

  const refRate24k = D(latest24k?.ratePerGram ?? 0);

  const scopes = new Map<string, ReturnType<typeof D>>();
  for (const e of ledgerEntries) {
    const cur = scopes.get(e.accountScope) ?? D(0);
    scopes.set(e.accountScope, e.direction === "IN" ? cur.plus(D(e.fineWeightG)) : cur.minus(D(e.fineWeightG)));
  }

  const scopeBreakdown = Array.from(scopes.entries()).map(([scope, fineG]) => ({
    scope,
    fineWeightG: fineG.toFixed(4),
    estimatedValueINR: fineG.mul(refRate24k).toFixed(2),
  }));

  const karigarSummary = karigars.map((k) => {
    const fineBal = D(k.goldBalanceFineG);
    const jobs = activeJobs.filter((j) => j.karigarId === k.id);
    const overdueJobs = jobs.filter((j) => j.dueDate < now);
    const oldestDue = jobs.length > 0 ? jobs.reduce((min, j) => (j.dueDate < min ? j.dueDate : min), jobs[0].dueDate) : null;
    const overdueDays = oldestDue && oldestDue < now ? Math.floor((now.getTime() - oldestDue.getTime()) / 86_400_000) : 0;

    return {
      karigarId: k.id,
      code: k.code,
      name: k.name,
      specialty: k.specialty,
      outstandingFineG: fineBal.toFixed(4),
      estimatedExposureINR: fineBal.gt(0) ? fineBal.mul(refRate24k).toFixed(2) : "0.00",
      activeJobsCount: jobs.length,
      overdueJobsCount: overdueJobs.length,
      overdueDays,
      agingBucket:
        overdueDays > 30
          ? "30+ days"
          : overdueDays > 15
            ? "16-30 days"
            : overdueDays > 7
              ? "8-15 days"
              : overdueDays > 0
                ? "1-7 days"
                : "Current",
    };
  });

  const totalPendingFineG = karigars.reduce((acc, k) => {
    const bal = D(k.goldBalanceFineG);
    return bal.gt(0) ? acc.plus(bal) : acc;
  }, D(0));

  return NextResponse.json({
    referenceRate24kPerGram: refRate24k.toFixed(2),
    totalPendingKarigarFineG: totalPendingFineG.toFixed(4),
    totalExposureINR: totalPendingFineG.mul(refRate24k).toFixed(2),
    scopeBreakdown,
    karigars: karigarSummary,
    disclaimer:
      "Verified ledger totals and estimated exposure only. Variance or overdue balances require physical inspection and authorized reconciliation; OrnaOS never automatically writes off losses or assigns blame.",
  });
}
