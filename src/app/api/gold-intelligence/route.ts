import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { runGoldIntelligenceAnalysis } from "@/lib/gold-intelligence/engine";

const ALLOWED_ROLES = ["SUPERADMIN", "OWNER", "MANAGER", "SUPERVISOR", "ACCOUNTANT"];

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ALLOWED_ROLES.includes(session.user.role)) {
    return NextResponse.json(
      { error: "Forbidden: Gold Intelligence requires Owner, Manager, Supervisor, or Accountant access." },
      { status: 403 }
    );
  }
  if (!hasModuleAccess(session.user, "MANUFACTURING") && !hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Module access required" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const allowedTabs = session.user.allowedTabs ?? [];
  const canSeeManufacturing =
    session.user.role === "SUPERADMIN" ||
    (hasModuleAccess(session.user, "MANUFACTURING") &&
      (allowedTabs.length === 0 || allowedTabs.some((t) => t.startsWith("/manufacturing"))));

  const [company, latest24k, ledgerEntries, karigars, jobCards, invoicesWithReturns] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { varianceTolerancePct: true } }),
    prisma.metalRate.findFirst({
      where: { companyId, metalType: "GOLD", purityLabel: { contains: "24K" } },
      orderBy: { effectiveAt: "desc" },
      select: { ratePerGram: true },
    }),
    prisma.metalLedgerEntry.findMany({
      where: {
        companyId,
        ...(canSeeManufacturing ? {} : { accountScope: { notIn: ["KARIGAR", "RAW_VAULT", "SCRAP"] } }),
      },
      select: { accountScope: true, karigarId: true, direction: true, grossWeightG: true, fineWeightG: true },
    }),
    canSeeManufacturing
      ? prisma.karigar.findMany({
          where: { companyId, isActive: true },
          select: { id: true, code: true, name: true, goldBalanceFineG: true, wastageAllowancePct: true },
        })
      : Promise.resolve([]),
    canSeeManufacturing
      ? prisma.jobCard.findMany({
          where: { companyId },
          select: {
            id: true,
            jobCardNo: true,
            currentStage: true,
            issuedGoldG: true,
            issuedFineGoldG: true,
            returnedProductG: true,
            recoveredScrapG: true,
            remainingGoldG: true,
            varianceFineG: true,
            purityPct: true,
            dueDate: true,
            karigar: { select: { name: true } },
          },
          orderBy: { dueDate: "asc" },
          take: 500,
        })
      : Promise.resolve([]),
    prisma.saleInvoice.findMany({
      where: { companyId, returns: { some: {} } },
      select: {
        id: true,
        invoiceNo: true,
        grandTotal: true,
        returns: { select: { returnNo: true, refundAmount: true } },
      },
      take: 200,
    }),
  ]);

  const report = runGoldIntelligenceAnalysis({
    referenceRate24k: latest24k?.ratePerGram.toString() ?? "0",
    varianceTolerancePct: company?.varianceTolerancePct.toString() ?? "1.5",
    ledgerEntries: ledgerEntries.map((e) => ({
      accountScope: e.accountScope,
      karigarId: e.karigarId,
      direction: e.direction,
      grossWeightG: e.grossWeightG.toString(),
      fineWeightG: e.fineWeightG.toString(),
    })),
    karigars: karigars.map((k) => ({
      id: k.id,
      code: k.code,
      name: k.name,
      goldBalanceFineG: k.goldBalanceFineG.toString(),
      wastageAllowancePct: k.wastageAllowancePct.toString(),
    })),
    jobCards: jobCards.map((j) => ({
      id: j.id,
      jobCardNo: j.jobCardNo,
      karigarName: j.karigar?.name ?? null,
      currentStage: j.currentStage,
      issuedGoldG: j.issuedGoldG.toString(),
      issuedFineGoldG: j.issuedFineGoldG.toString(),
      returnedProductG: j.returnedProductG.toString(),
      recoveredScrapG: j.recoveredScrapG.toString(),
      remainingGoldG: j.remainingGoldG.toString(),
      varianceFineG: j.varianceFineG.toString(),
      purityPct: j.purityPct.toString(),
      dueDate: j.dueDate,
    })),
    invoicesWithReturns: invoicesWithReturns.map((inv) => ({
      id: inv.id,
      invoiceNo: inv.invoiceNo,
      grandTotal: inv.grandTotal.toString(),
      returns: inv.returns.map((r) => ({ returnNo: r.returnNo, refundAmount: r.refundAmount.toString() })),
    })),
  });

  return NextResponse.json(report);
}
