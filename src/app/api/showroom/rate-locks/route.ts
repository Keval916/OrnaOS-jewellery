import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  const [rows, company] = await Promise.all([
    prisma.rateLockBooking.findMany({
      where: { companyId: session.user.companyId },
      orderBy: { createdAt: "desc" },
    }),
    prisma.company.findUnique({
      where: { id: session.user.companyId },
      select: { rateLockAlertDaysBefore: true },
    }),
  ]);
  const alertWindowDays = company?.rateLockAlertDaysBefore ?? 3;
  const bookings = rows.map((b) => {
    const daysRemaining = Math.ceil((b.expiresAt.getTime() - now.getTime()) / 86_400_000);
    const effectiveStatus = b.status === "ACTIVE" && b.expiresAt < now ? "EXPIRED" : b.status;
    const expiringSoon = effectiveStatus === "ACTIVE" && daysRemaining >= 0 && daysRemaining <= alertWindowDays;
    return { ...b, effectiveStatus, daysRemaining, expiringSoon };
  });
  return NextResponse.json({
    bookings,
    alertWindowDays,
    expiringSoonCount: bookings.filter((b) => b.expiringSoon).length,
  });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_BOOKING"),
    customerName: z.string().min(2),
    customerPhone: z.string().min(6),
    purityLabel: z.string().default("22K (916)"),
    lockedRatePerG: z.number().positive(),
    bookedWeightG: z.number().positive(),
    advancePaid: z.number().min(0),
    validDays: z.number().int().min(1).max(365).default(30),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_STATUS"),
    bookingId: z.string().min(1),
    status: z.enum(["REDEEMED", "CANCELLED", "EXPIRED"]),
  }),
  z.object({
    action: z.literal("CHECK_EXPIRY_ALERTS"),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "CREATE_BOOKING") {
    const count = await prisma.rateLockBooking.count({ where: { companyId } });
    const bookingNo = `RL-${String(count + 1).padStart(4, "0")}`;
    const totalVal = D(d.lockedRatePerG).mul(D(d.bookedWeightG));
    const balanceDue = D(totalVal).minus(D(d.advancePaid));
    const expiresAt = new Date(Date.now() + d.validDays * 86_400_000);
    const booking = await prisma.rateLockBooking.create({
      data: {
        companyId,
        bookingNo,
        customerName: d.customerName,
        customerPhone: d.customerPhone,
        purityLabel: d.purityLabel,
        lockedRatePerG: D(d.lockedRatePerG).toFixed(2),
        bookedWeightG: D(d.bookedWeightG).toFixed(4),
        totalBookedValue: totalVal.toFixed(2),
        advancePaid: D(d.advancePaid).toFixed(2),
        balanceDue: balanceDue.lt(0) ? "0.00" : balanceDue.toFixed(2),
        expiresAt,
        notes: d.notes || null,
        createdBy: session.user.name || "Staff",
      },
    });
    return NextResponse.json({ booking });
  }

  if (d.action === "CHECK_EXPIRY_ALERTS") {
    const company = await prisma.company.findUnique({
      where: { id: companyId },
      select: { rateLockAlertDaysBefore: true },
    });
    const days = company?.rateLockAlertDaysBefore ?? 3;
    const cutoff = new Date(Date.now() + days * 86_400_000);
    const soon = await prisma.rateLockBooking.findMany({
      where: { companyId, status: "ACTIVE", expiresAt: { lte: cutoff, gte: new Date() } },
    });
    for (const b of soon) {
      const exists = await prisma.alertRecord.findFirst({
        where: { companyId, entityId: b.id, isResolved: false, alertType: "RATE_LOCK_EXPIRING" },
      });
      if (!exists) {
        await prisma.alertRecord.create({
          data: {
            companyId,
            alertType: "RATE_LOCK_EXPIRING",
            severity: "WARNING",
            title: `Rate Lock Expiring Soon: ${b.bookingNo}`,
            message: `${b.customerName}'s ${b.purityLabel} rate lock (${b.bookedWeightG}g @ ₹${b.lockedRatePerG}/g) expires on ${b.expiresAt.toISOString().slice(0, 10)}. Follow up before expiry.`,
            entityType: "RateLockBooking",
            entityId: b.id,
            actionUrl: "/showroom/schemes",
          },
        });
      }
    }
    return NextResponse.json({ createdOrChecked: soon.length });
  }

  const existing = await prisma.rateLockBooking.findFirst({ where: { id: d.bookingId, companyId } });
  if (!existing) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  const booking = await prisma.rateLockBooking.update({
    where: { id: existing.id },
    data: { status: d.status },
  });
  return NextResponse.json({ booking });
}
