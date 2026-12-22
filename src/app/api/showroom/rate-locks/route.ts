import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  const rows = await prisma.rateLockBooking.findMany({
    where: { companyId: session.user.companyId },
    orderBy: { createdAt: "desc" },
  });
  // Auto-mark expired status cleanly for display
  const bookings = rows.map((b) => ({
    ...b,
    effectiveStatus: b.status === "ACTIVE" && b.expiresAt < now ? "EXPIRED" : b.status,
  }));
  return NextResponse.json({ bookings });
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

  const existing = await prisma.rateLockBooking.findFirst({ where: { id: d.bookingId, companyId } });
  if (!existing) return NextResponse.json({ error: "Booking not found" }, { status: 404 });
  const booking = await prisma.rateLockBooking.update({
    where: { id: existing.id },
    data: { status: d.status },
  });
  return NextResponse.json({ booking });
}
