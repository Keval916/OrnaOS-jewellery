import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

const createSchema = z.object({
  userId: z.string().optional(),
  salespersonName: z.string().min(1),
  periodLabel: z.string().min(3),
  periodStart: z.string(),
  periodEnd: z.string(),
  targetAmountINR: z.number().positive(),
  commissionPct: z.number().min(0).max(50).default(1),
  flatPerInvoiceINR: z.number().min(0).default(0),
  bonusAmountINR: z.number().min(0).default(0),
  bonusMinAchievePct: z.number().min(1).default(100),
  notes: z.string().optional(),
});

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const [targets, users, invoices] = await Promise.all([
    prisma.salesTarget.findMany({
      where: { companyId },
      orderBy: { periodStart: "desc" },
    }),
    prisma.user.findMany({
      where: { companyId, isActive: true },
      select: { id: true, name: true, role: true },
      orderBy: { name: "asc" },
    }),
    prisma.saleInvoice.findMany({
      where: { companyId },
      select: { id: true, createdById: true, grandTotal: true, gstAmount: true, soldAt: true, returns: { select: { refundAmount: true } } },
    }),
  ]);

  const enriched = targets
    .map((t) => {
      // Strict salesperson attribution: NEVER credit unlinked targets with 100% of store invoices!
      const matched = t.userId
        ? invoices.filter(
            (inv) =>
              inv.soldAt >= t.periodStart &&
              inv.soldAt <= t.periodEnd &&
              inv.createdById === t.userId
          )
        : [];
      // Commission base is ex-GST net sales proportionally adjusted for any SalesReturn refunds.
      const achieved = matched.reduce((acc, inv) => {
        const gross = D(inv.grandTotal);
        if (gross.lte(0)) return acc;
        const netExGst = gross.minus(D(inv.gstAmount));
        const returned = inv.returns.reduce((rs, r) => rs.plus(D(r.refundAmount)), D(0));
        const remainingRatio = gross.minus(returned).div(gross);
        if (remainingRatio.lte(0)) return acc;
        return acc.plus(netExGst.mul(remainingRatio).toDecimalPlaces(2));
      }, D(0));
      const targetAmt = D(t.targetAmountINR);
      const achievePct = targetAmt.gt(0) ? achieved.div(targetAmt).mul(100) : D(0);
      const pctCommission = achieved.mul(D(t.commissionPct)).div(100);
      const flatCommission = D(t.flatPerInvoiceINR).mul(matched.length);
      const bonusEarned = achievePct.gte(D(t.bonusMinAchievePct)) ? D(t.bonusAmountINR) : D(0);
      const totalCommission = pctCommission.plus(flatCommission).plus(bonusEarned);

      return {
        ...t,
        targetAmountINR: targetAmt.toFixed(2),
        invoiceCount: matched.length,
        achievedAmountINR: achieved.toFixed(2),
        achievePct: Number(achievePct.toFixed(1)),
        pctCommissionINR: pctCommission.toFixed(2),
        flatCommissionINR: flatCommission.toFixed(2),
        bonusEarnedINR: bonusEarned.toFixed(2),
        totalCommissionINR: totalCommission.toFixed(2),
      };
    })
    .sort((a, b) => Number(b.achievedAmountINR) - Number(a.achievedAmountINR));

  return NextResponse.json({ targets: enriched, users });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Owner or Manager access required" }, { status: 403 });
  }
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const target = await prisma.salesTarget.create({
    data: {
      companyId: session.user.companyId,
      userId: d.userId || null,
      salespersonName: d.salespersonName,
      periodLabel: d.periodLabel,
      periodStart: new Date(`${d.periodStart}T00:00:00.000Z`),
      periodEnd: new Date(`${d.periodEnd}T23:59:59.999Z`),
      targetAmountINR: D(d.targetAmountINR).toFixed(2),
      commissionPct: D(d.commissionPct).toFixed(3),
      flatPerInvoiceINR: D(d.flatPerInvoiceINR).toFixed(2),
      bonusAmountINR: D(d.bonusAmountINR).toFixed(2),
      bonusMinAchievePct: D(d.bonusMinAchievePct).toFixed(2),
      notes: d.notes || null,
    },
  });
  return NextResponse.json({ target });
}

export async function DELETE(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Owner or Manager access required" }, { status: 403 });
  }
  const { searchParams } = new URL(req.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "Target id required" }, { status: 400 });
  await prisma.salesTarget.delete({ where: { id, companyId: session.user.companyId } });
  return NextResponse.json({ ok: true });
}
