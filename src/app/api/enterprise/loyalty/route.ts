import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const pointsSchema = z.object({
  customerId: z.string().min(1),
  direction: z.enum(["EARN", "REDEEM", "ADJUST"]),
  points: z.number().int().positive(),
  reason: z.string().min(2),
  reference: z.string().optional(),
});

const datesSchema = z.object({
  customerId: z.string().min(1),
  birthDate: z.string().nullable().optional(),
  anniversaryDate: z.string().nullable().optional(),
});

function daysUntilNext(date: Date | null): number | null {
  if (!date) return null;
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const next = new Date(now.getFullYear(), date.getMonth(), date.getDate());
  if (next < now) next.setFullYear(next.getFullYear() + 1);
  return Math.round((next.getTime() - now.getTime()) / 86_400_000);
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const [customers, transactions] = await Promise.all([
    prisma.customer.findMany({
      where: { companyId },
      select: {
        id: true,
        name: true,
        phone: true,
        city: true,
        loyaltyPoints: true,
        birthDate: true,
        anniversaryDate: true,
      },
      orderBy: { loyaltyPoints: "desc" },
    }),
    prisma.loyaltyTransaction.findMany({
      where: { companyId },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { createdAt: "desc" },
      take: 60,
    }),
  ]);

  const upcomingEvents: Array<{
    customerId: string;
    name: string;
    phone: string;
    eventType: "Birthday" | "Anniversary";
    date: string;
    daysUntil: number;
  }> = [];

  for (const c of customers) {
    const bd = daysUntilNext(c.birthDate);
    if (bd !== null && bd <= 30 && c.birthDate) {
      upcomingEvents.push({
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        eventType: "Birthday",
        date: c.birthDate.toISOString().slice(0, 10),
        daysUntil: bd,
      });
    }
    const ad = daysUntilNext(c.anniversaryDate);
    if (ad !== null && ad <= 30 && c.anniversaryDate) {
      upcomingEvents.push({
        customerId: c.id,
        name: c.name,
        phone: c.phone,
        eventType: "Anniversary",
        date: c.anniversaryDate.toISOString().slice(0, 10),
        daysUntil: ad,
      });
    }
  }
  upcomingEvents.sort((a, b) => a.daysUntil - b.daysUntil);

  const totalPoints = customers.reduce((sum, c) => sum + c.loyaltyPoints, 0);
  return NextResponse.json({ customers, transactions, upcomingEvents, totalPoints });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const parsed = pointsSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { customerId, direction, points, reason, reference } = parsed.data;
  try {
    const result = await prisma.$transaction(async (tx) => {
      const customer = await tx.customer.findFirst({
        where: { id: customerId, companyId: session.user.companyId },
      });
      if (!customer) throw new Error("NOT_FOUND:Customer not found");
      if (direction === "REDEEM" && points > customer.loyaltyPoints) {
        throw new Error(`INSUFFICIENT:Customer only has ${customer.loyaltyPoints} pts available to redeem.`);
      }
      const delta = direction === "REDEEM" ? -points : points;
      const nextBalance = customer.loyaltyPoints + delta;

      const updated = await tx.customer.update({
        where: { id: customerId },
        data: { loyaltyPoints: nextBalance },
      });
      const entry = await tx.loyaltyTransaction.create({
        data: {
          companyId: session.user.companyId,
          customerId,
          direction,
          points,
          balanceAfter: nextBalance,
          reason,
          reference: reference || null,
          createdBy: session.user.name || session.user.email || "Staff",
        },
      });
      return { updated, entry };
    });

    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Could not update loyalty points";
    if (message.startsWith("NOT_FOUND:")) {
      return NextResponse.json({ error: message.replace("NOT_FOUND:", "") }, { status: 404 });
    }
    if (message.startsWith("INSUFFICIENT:")) {
      return NextResponse.json({ error: message.replace("INSUFFICIENT:", "") }, { status: 400 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = datesSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { customerId, birthDate, anniversaryDate } = parsed.data;
  const updated = await prisma.customer.update({
    where: { id: customerId, companyId: session.user.companyId },
    data: {
      ...(birthDate !== undefined ? { birthDate: birthDate ? new Date(`${birthDate}T00:00:00.000Z`) : null } : {}),
      ...(anniversaryDate !== undefined ? { anniversaryDate: anniversaryDate ? new Date(`${anniversaryDate}T00:00:00.000Z`) : null } : {}),
    },
  });
  return NextResponse.json({ customer: updated });
}
