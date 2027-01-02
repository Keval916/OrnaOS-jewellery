import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { runGoldIntelligenceAnalysis } from "@/lib/gold-intelligence/engine";
import { D } from "@/lib/decimal";
import { appendMetalLedger, writeAuditLog } from "@/lib/ledger";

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

  const [company, latest24k, ledgerEntries, karigars, jobCards, invoicesWithReturns, fixHistory] = await Promise.all([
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
    prisma.auditLog.findMany({
      where: {
        companyId,
        action: {
          in: canSeeManufacturing
            ? ["POST_OPENING_STOCK", "RECONCILE_KARIGAR_BALANCE", "KARIGAR_METAL_LEDGER"]
            : ["POST_OPENING_STOCK"],
        },
      },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 25,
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

  return NextResponse.json({
    ...report,
    fixHistory: fixHistory.map((h) => ({
      id: h.id,
      action: h.action,
      summary: h.summary,
      entityType: h.entityType,
      userName: h.user?.name || "System",
      createdAt: h.createdAt,
    })),
  });
}

const openingSchema = z.object({
  action: z.literal("POST_OPENING_STOCK"),
  scope: z.enum(["SHOWROOM_STOCK", "OLD_GOLD", "RAW_VAULT", "SCRAP"]),
  fineWeightG: z.number().positive(),
  note: z.string().min(2).max(240),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
    return NextResponse.json(
      { error: "Only Owner, Manager, or Superadmin can post an opening stock reconciliation entry." },
      { status: 403 }
    );
  }
  const parsed = openingSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid scope, positive fine weight, and note are required." }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const d = parsed.data;
  const allowedTabs = session.user.allowedTabs ?? [];
  const canSeeManufacturing =
    session.user.role === "SUPERADMIN" ||
    (hasModuleAccess(session.user, "MANUFACTURING") &&
      (allowedTabs.length === 0 || allowedTabs.some((t) => t.startsWith("/manufacturing"))));

  if (!canSeeManufacturing && (d.scope === "RAW_VAULT" || d.scope === "SCRAP")) {
    return NextResponse.json({ error: "Manufacturing access required for this scope." }, { status: 403 });
  }

  const entry = await prisma.$transaction(async (tx) => {
    const created = await appendMetalLedger(tx, {
      companyId,
      accountScope: d.scope,
      metalType: "GOLD",
      direction: "IN",
      purityLabel: "24K (999)",
      purityPct: 100,
      grossWeightG: D(d.fineWeightG).toFixed(4),
      referenceType: "OPENING_STOCK",
      referenceId: `OPEN-${d.scope}-${Date.now()}`,
      description: d.note,
      createdBy: session.user.name || "Owner",
    });

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "POST_OPENING_STOCK",
      entityType: "MetalLedgerEntry",
      entityId: created.id,
      summary: `Posted verified opening stock IN ${D(d.fineWeightG).toFixed(4)}g fine for ${d.scope}: ${d.note}`,
    });

    return created;
  });

  return NextResponse.json({ ok: true, entry });
}
