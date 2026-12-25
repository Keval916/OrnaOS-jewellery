import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const schemes = await prisma.goldScheme.findMany({
    where: { companyId: session.user.companyId },
    include: { installments: { orderBy: { installmentNo: "asc" } } },
    orderBy: { createdAt: "desc" },
  });
  const totalLiability = schemes
    .filter((s) => s.status === "ACTIVE" || s.status === "MATURED")
    .reduce((acc, s) => acc.plus(D(s.totalPaidAmount)).plus(D(s.bonusAmount)), D(0));

  return NextResponse.json({
    schemes,
    totalLiabilityINR: totalLiability.toFixed(2),
  });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_SCHEME"),
    customerName: z.string().min(2),
    customerPhone: z.string().min(6),
    monthlyAmount: z.number().positive(),
    durationMonths: z.number().int().min(3).max(36).default(11),
    bonusMonths: z.number().int().min(0).max(6).default(1),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("PAY_INSTALLMENT"),
    schemeId: z.string().min(1),
    amountPaid: z.number().positive(),
    paymentMode: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER"]).default("UPI"),
  }),
  z.object({
    action: z.literal("REDEEM_SCHEME"),
    schemeId: z.string().min(1),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const actor = session.user.name || "Staff";
  const d = parsed.data;

  if (d.action === "CREATE_SCHEME") {
    const count = await prisma.goldScheme.count({ where: { companyId } });
    const schemeCode = `GS-${String(count + 1).padStart(4, "0")}`;
    const bonus = D(d.monthlyAmount).mul(d.bonusMonths);
    const maturityValue = D(d.monthlyAmount).mul(d.durationMonths).plus(bonus);
    const maturityDate = new Date();
    maturityDate.setMonth(maturityDate.getMonth() + d.durationMonths);
    const created = await prisma.goldScheme.create({
      data: {
        companyId,
        schemeCode,
        customerName: d.customerName,
        customerPhone: d.customerPhone,
        monthlyAmount: D(d.monthlyAmount).toFixed(2),
        durationMonths: d.durationMonths,
        bonusMonths: d.bonusMonths,
        bonusAmount: bonus.toFixed(2),
        maturityValue: maturityValue.toFixed(2),
        maturityDate,
        notes: d.notes || null,
      },
    });
    return NextResponse.json({ scheme: created });
  }

  if (d.action === "PAY_INSTALLMENT") {
    const s = await prisma.goldScheme.findFirst({
      where: { id: d.schemeId, companyId },
      include: { installments: true },
    });
    if (!s) return NextResponse.json({ error: "Scheme not found" }, { status: 404 });
    const nextNo = s.installments.length + 1;
    const newPaid = D(s.totalPaidAmount).plus(D(d.amountPaid));
    const status = nextNo >= s.durationMonths ? "MATURED" : "ACTIVE";
    const [inst, updated] = await prisma.$transaction([
      prisma.schemeInstallment.create({
        data: {
          schemeId: s.id,
          installmentNo: nextNo,
          amountPaid: D(d.amountPaid).toFixed(2),
          paymentMode: d.paymentMode,
          receivedBy: actor,
        },
      }),
      prisma.goldScheme.update({
        where: { id: s.id },
        data: {
          totalPaidAmount: newPaid.toFixed(2),
          paidInstallments: nextNo,
          status,
        },
      }),
    ]);
    return NextResponse.json({ installment: inst, scheme: updated });
  }

  if (d.action === "REDEEM_SCHEME") {
    const s = await prisma.goldScheme.findFirst({ where: { id: d.schemeId, companyId } });
    if (!s) return NextResponse.json({ error: "Scheme not found" }, { status: 404 });
    const isMature = s.paidInstallments >= s.durationMonths || s.status === "MATURED";
    if (!isMature) {
      // Create approval request for early redemption with explicit bonus forfeiture
      const pending = await prisma.approvalRequest.create({
        data: {
          companyId,
          requestType: "EARLY_SCHEME_REDEMPTION",
          entityId: s.id,
          referenceLabel: `${s.schemeCode} — ${s.customerName}`,
          requestedAmount: D(s.totalPaidAmount).toFixed(2),
          bonusForfeited: D(s.bonusAmount).toFixed(2),
          reason: `Early redemption at ${s.paidInstallments}/${s.durationMonths} months. Bonus ₹${D(s.bonusAmount).toFixed(2)} will be forfeited upon approval.`,
          requestedById: session.user.id,
          requestedByName: actor,
          status: "PENDING",
        },
      });
      return NextResponse.json(
        {
          error: `Scheme ${s.schemeCode} is not mature (${s.paidInstallments}/${s.durationMonths} months paid). Early redemption request sent for Manager/Owner approval (bonus ₹${D(s.bonusAmount).toFixed(2)} will be forfeited).`,
          approvalRequest: pending,
        },
        { status: 202 }
      );
    }
    const updated = await prisma.goldScheme.update({
      where: { id: s.id },
      data: { status: "REDEEMED" },
    });
    return NextResponse.json({ scheme: updated });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
