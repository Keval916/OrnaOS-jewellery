import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const companyId = session.user.companyId;
  const [requests, company] = await Promise.all([
    prisma.approvalRequest.findMany({
      where: { companyId },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
      take: 100,
    }),
    prisma.company.findUnique({
      where: { id: companyId },
      select: {
        maxDiscountWithoutApproval: true,
        maxReturnWithoutApproval: true,
        rateLockAlertDaysBefore: true,
      },
    }),
  ]);

  return NextResponse.json({
    requests,
    thresholds: company,
    pendingCount: requests.filter((r) => r.status === "PENDING").length,
  });
}

const createSchema = z.object({
  requestType: z.enum(["DISCOUNT", "RETURN", "EARLY_SCHEME_REDEMPTION"]),
  entityId: z.string().optional(),
  referenceLabel: z.string().min(2).max(160),
  requestedAmount: z.number().nonnegative(),
  bonusForfeited: z.number().nonnegative().default(0),
  reason: z.string().min(3).max(400),
});

const decideSchema = z.object({
  id: z.string().min(1),
  decision: z.enum(["APPROVED", "REJECTED"]),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const created = await prisma.approvalRequest.create({
    data: {
      companyId: session.user.companyId,
      requestType: d.requestType,
      entityId: d.entityId || null,
      referenceLabel: d.referenceLabel,
      requestedAmount: D(d.requestedAmount).toFixed(2),
      bonusForfeited: D(d.bonusForfeited).toFixed(2),
      reason: d.reason,
      requestedById: session.user.id,
      requestedByName: session.user.name || session.user.email || "Staff",
      status: "PENDING",
    },
  });

  await writeAuditLog(prisma, {
    companyId: session.user.companyId,
    userId: session.user.id,
    action: `APPROVAL_REQUEST_${d.requestType}`,
    entityType: "ApprovalRequest",
    entityId: created.id,
    summary: `Requested approval for ${d.requestType} (${d.referenceLabel}) ₹${D(d.requestedAmount).toFixed(2)}`,
  });

  return NextResponse.json({ request: created }, { status: 201 });
}

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const canApprove =
    ["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role) || session.user.canApproveSensitive;
  if (!canApprove) {
    return NextResponse.json({ error: "Forbidden: Manager/Owner approval permission required." }, { status: 403 });
  }

  const parsed = decideSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const existing = await prisma.approvalRequest.findFirst({
    where: { id: parsed.data.id, companyId: session.user.companyId },
  });
  if (!existing) return NextResponse.json({ error: "Approval request not found" }, { status: 404 });

  const updated = await prisma.$transaction(async (tx) => {
    const reqRow = await tx.approvalRequest.update({
      where: { id: existing.id },
      data: {
        status: parsed.data.decision,
        decidedById: session.user.id,
        decidedByName: session.user.name || session.user.email || "Manager",
        decidedAt: new Date(),
      },
    });

    // If approved early scheme redemption, forfeit bonus month and mark REDEEMED
    if (
      parsed.data.decision === "APPROVED" &&
      existing.requestType === "EARLY_SCHEME_REDEMPTION" &&
      existing.entityId
    ) {
      const scheme = await tx.goldScheme.findFirst({
        where: { id: existing.entityId, companyId: session.user.companyId },
      });
      if (scheme) {
        await tx.goldScheme.update({
          where: { id: scheme.id },
          data: {
            bonusAmount: "0.00",
            maturityValue: scheme.totalPaidAmount,
            status: "REDEEMED",
            notes: `${scheme.notes ? `${scheme.notes} | ` : ""}Early redemption approved by ${session.user.name || "Owner"} — bonus forfeited.`,
          },
        });
      }
    }

    await writeAuditLog(tx, {
      companyId: session.user.companyId,
      userId: session.user.id,
      action: `APPROVAL_${parsed.data.decision}`,
      entityType: "ApprovalRequest",
      entityId: existing.id,
      summary: `${parsed.data.decision} ${existing.requestType} (${existing.referenceLabel})`,
    });
    return reqRow;
  });

  return NextResponse.json({ request: updated });
}
