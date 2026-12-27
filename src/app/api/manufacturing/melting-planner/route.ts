import { NextResponse } from "next/server";
import { z } from "zod";
import Decimal from "decimal.js";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const planSchema = z.object({
  requiredFinishedWtG: z.number().positive().optional(),
  targetPurityPct: z.number().min(10).max(99.99).optional(),
  allowancePct: z.number().min(0).max(10).optional().default(2),
});

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const [rawMaterials, openOrders] = await Promise.all([
    prisma.rawMaterial.findMany({ where: { companyId }, orderBy: { stockQty: "desc" } }),
    prisma.productionOrder.findMany({
      where: { companyId, status: { not: "COMPLETED" } },
      orderBy: { dueDate: "asc" },
      take: 30,
    }),
  ]);

  const totalAvailableFineG = rawMaterials
    .filter((m) => m.unit === "GRAM" && m.purityPct !== null)
    .reduce((sum, m) => sum.plus(new Decimal(m.stockQty.toString()).mul(m.purityPct!.toString()).div(100)), new Decimal(0));

  const totalRequiredFineG = openOrders.reduce(
    (sum, o) => sum.plus(new Decimal(o.totalGoldReqG.toString()).mul(o.purityPct.toString()).div(100)),
    new Decimal(0),
  );

  return NextResponse.json({
    totalAvailableFineG: totalAvailableFineG.toFixed(4),
    totalRequiredFineG: totalRequiredFineG.toFixed(4),
    shortageFineG: totalRequiredFineG.gt(totalAvailableFineG)
      ? totalRequiredFineG.minus(totalAvailableFineG).toFixed(4)
      : "0.0000",
    batches: rawMaterials.map((m) => ({
      id: m.id,
      code: m.code,
      name: m.name,
      materialType: m.materialType,
      purityLabel: m.purityLabel,
      purityPct: m.purityPct ? m.purityPct.toString() : null,
      stockQty: m.stockQty.toString(),
      fineGoldG:
        m.unit === "GRAM" && m.purityPct
          ? new Decimal(m.stockQty.toString()).mul(m.purityPct.toString()).div(100).toFixed(4)
          : "0.0000",
      verified: m.purityPct !== null,
      unit: m.unit,
    })),
    openOrders: openOrders.map((o) => ({
      id: o.id,
      orderNo: o.orderNo,
      title: o.title,
      purityLabel: o.purityLabel,
      totalGoldReqG: o.totalGoldReqG.toString(),
      fineGoldReqG: new Decimal(o.totalGoldReqG.toString()).mul(o.purityPct.toString()).div(100).toFixed(4),
      dueDate: o.dueDate,
      priority: o.priority,
    })),
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access required" }, { status: 403 });
  }

  const parsed = planSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid melting plan payload" }, { status: 400 });

  const { requiredFinishedWtG = 50, targetPurityPct = 91.6, allowancePct } = parsed.data;
  const companyId = session.user.companyId;
  const rawMaterials = await prisma.rawMaterial.findMany({
    where: { companyId, unit: "GRAM", purityPct: { not: null }, stockQty: { gt: 0 } },
    orderBy: { purityPct: "desc" },
  });

  // Exact Decimal.js required fine gold including manufacturing allowance
  const requiredFineG = new Decimal(requiredFinishedWtG)
    .mul(new Decimal(targetPurityPct).div(100))
    .mul(new Decimal(1).plus(new Decimal(allowancePct).div(100)))
    .toDecimalPlaces(4);

  let remainingNeed = requiredFineG;
  const allocations: Array<{
    batchId: string;
    code: string;
    name: string;
    purityPct: string;
    allocateGrossG: string;
    allocateFineG: string;
    remainingBatchG: string;
  }> = [];

  for (const m of rawMaterials) {
    if (remainingNeed.lte(0)) break;
    // Only allocate verified owned raw batches (never allocate SCRAP/unverified blindly)
    if (m.materialType === "SCRAP") continue;
    const pur = new Decimal(m.purityPct!.toString());
    const availGross = new Decimal(m.stockQty.toString());
    const availFine = availGross.mul(pur).div(100);
    if (availFine.lte(0)) continue;

    const takeFine = Decimal.min(remainingNeed, availFine);
    const takeGross = takeFine.div(pur.div(100)).toDecimalPlaces(4);
    const remGross = Decimal.max(0, availGross.minus(takeGross)).toDecimalPlaces(4);
    remainingNeed = remainingNeed.minus(takeFine).toDecimalPlaces(4);

    allocations.push({
      batchId: m.id,
      code: m.code,
      name: m.name,
      purityPct: pur.toFixed(2),
      allocateGrossG: takeGross.toFixed(4),
      allocateFineG: takeFine.toFixed(4),
      remainingBatchG: remGross.toFixed(4),
    });
  }

  return NextResponse.json({
    requiredFinishedWtG: new Decimal(requiredFinishedWtG).toFixed(4),
    targetPurityPct: new Decimal(targetPurityPct).toFixed(2),
    allowancePct,
    requiredFineG: requiredFineG.toFixed(4),
    allocatedFineG: requiredFineG.minus(remainingNeed).toFixed(4),
    shortageFineG: remainingNeed.gt(0) ? remainingNeed.toFixed(4) : "0.0000",
    allocations,
    note: "Planning draft only — physical batch reservation & issue require authorised manager confirmation.",
  });
}
