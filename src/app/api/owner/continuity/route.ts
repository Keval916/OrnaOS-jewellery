import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

const ALLOWED = ["SUPERADMIN", "OWNER", "MANAGER"];

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!ALLOWED.includes(session.user.role)) {
    return NextResponse.json({ error: "Owner or Manager role required." }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [sessions, todaySales, pendingApprovals, openDiscrepancies, overdueOrders] = await Promise.all([
    prisma.auditLog.findMany({
      where: { companyId, entityType: "OwnerAwaySession" },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.saleInvoice.findMany({
      where: { companyId, createdAt: { gte: startOfDay } },
      select: { grandTotal: true },
    }),
    prisma.approvalRequest.count({ where: { companyId, status: "PENDING" } }),
    prisma.alertRecord.count({ where: { companyId, isResolved: false } }),
    prisma.productionOrder.count({ where: { companyId, status: { not: "COMPLETED" }, dueDate: { lt: startOfDay } } }),
  ]);

  const salesTodayINR = todaySales.reduce((s, inv) => s + Number(inv.grandTotal), 0);

  return NextResponse.json({
    returnBriefing: {
      salesTodayINR: Math.round(salesTodayINR),
      invoicesToday: todaySales.length,
      pendingApprovals,
      openDiscrepancies,
      overdueOrders,
    },
    delegationHistory: sessions,
  });
}

const awaySchema = z.object({
  managerName: z.string().min(2),
  startDate: z.string().min(4),
  endDate: z.string().min(4),
  maxDiscountApprovalPct: z.number().min(0).max(15).default(3),
  maxTransactionLimitINR: z.number().min(0).default(100000),
  notes: z.string().max(400).optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Only Owner can activate Owner Away Mode." }, { status: 403 });
  }
  const parsed = awaySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid delegation payload" }, { status: 400 });

  const d = parsed.data;
  await writeAuditLog(prisma, {
    companyId: session.user.companyId,
    userId: session.user.id,
    action: "OWNER_AWAY_DELEGATION_ACTIVATED",
    entityType: "OwnerAwaySession",
    entityId: `away-${Date.now()}`,
    summary: `Delegated to ${d.managerName} (${d.startDate} → ${d.endDate}) | Max Discount ${d.maxDiscountApprovalPct}% | Limit ₹${d.maxTransactionLimitINR.toLocaleString("en-IN")}${d.notes ? ` | ${d.notes}` : ""}`,
  });

  return NextResponse.json({
    ok: true,
    note: "Temporary delegation recorded in Audit Log. High-risk actions remain blocked without Owner approval.",
  });
}
