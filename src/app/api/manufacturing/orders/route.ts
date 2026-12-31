import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, inferPurityPercent } from "@/lib/decimal";
import { generateDocNo, generateJobCardNo } from "@/lib/utils";
import { computeProductionPlan } from "@/lib/ai/intelligence";
import { appendMetalLedger, writeAuditLog } from "@/lib/ledger";
import { ollamaChat } from "@/lib/ai/ollama";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }
  if (!["OWNER", "MANAGER", "SUPERVISOR", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ orders: [], designs: [], karigars: [], restricted: true });
  }

  const companyId = session.user.companyId;
  const [orders, designs, karigars] = await Promise.all([
    prisma.productionOrder.findMany({
      where: { companyId },
      include: {
        design: true,
        jobCards: { include: { karigar: { select: { name: true, code: true } } } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.designItem.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }),
    prisma.karigar.findMany({ where: { companyId, isActive: true }, orderBy: { name: "asc" } }),
  ]);

  return NextResponse.json({ orders, designs, karigars });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("PLAN_PREVIEW"),
    category: z.string().min(2),
    purityLabel: z.string().min(2),
    quantity: z.number().int().min(1),
    targetPieceWtG: z.number().positive(),
  }),
  z.object({
    action: z.literal("CREATE_ORDER"),
    title: z.string().min(2),
    orderSource: z.enum(["STOCK", "CUSTOMER_ORDER", "WHOLESALE"]).default("STOCK"),
    customerOrderId: z.string().optional().nullable(),
    designId: z.string().optional().nullable(),
    category: z.string().min(2),
    purityLabel: z.string().min(2),
    quantity: z.number().int().min(1),
    targetPieceWtG: z.number().positive(),
    dueDate: z.string(),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]).default("NORMAL"),
    karigarId: z.string().optional().nullable(),
    issueGoldG: z.number().min(0).default(0),
    planningNotes: z.string().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_ORDER"),
    orderId: z.string(),
    title: z.string().min(2),
    priority: z.enum(["LOW", "NORMAL", "HIGH", "URGENT"]),
    dueDate: z.string(),
    status: z.enum(["PLANNED", "IN_PROGRESS", "COMPLETED", "DISPATCHED"]),
  }),
  z.object({
    action: z.literal("DELETE_ORDER"),
    orderId: z.string(),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }
  if (!["OWNER", "MANAGER", "SUPERVISOR"].includes(session.user.role)) {
    return NextResponse.json(
      { error: "Forbidden: Only Owner, Manager, or Supervisor can add, edit, or delete production orders." },
      { status: 403 }
    );
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "PLAN_PREVIEW") {
    const purityPct = inferPurityPercent(d.purityLabel);
    const plan = await computeProductionPlan({
      companyId,
      category: d.category,
      purityLabel: d.purityLabel,
      purityPct,
      quantity: d.quantity,
      targetPieceWtG: d.targetPieceWtG,
    });

    let aiSummary =
      plan.hasShortage
        ? `Shortage alert: Need ${plan.shortageFineGoldG}g extra fine gold. Suggested ${plan.suggestedBatches} batch(es).`
        : `Material stock sufficient. Recommended Karigar: ${plan.rankedKarigars[0]?.name ?? "Assign in workshop"}.`;

    if (hasAiFeatureAccess(session.user, "AI_TEXT")) {
      const ai = await ollamaChat(
        [
          {
            role: "user",
            content: `Summarize this deterministic jewellery production plan in 2 concise sentences without changing any numbers: ${JSON.stringify(plan)}`,
          },
        ],
        { timeoutMs: 2000 }
      );
      if (ai.ok && ai.content) aiSummary = ai.content;
    }

    return NextResponse.json({ plan, aiSummary });
  }

  if (d.action === "UPDATE_ORDER") {
    const existing = await prisma.productionOrder.findFirst({ where: { id: d.orderId, companyId }, select: { id: true } });
    if (!existing) return NextResponse.json({ error: "Production order not found" }, { status: 404 });
    const order = await prisma.productionOrder.update({
      where: { id: d.orderId },
      data: {
        title: d.title,
        priority: d.priority,
        dueDate: new Date(d.dueDate),
        status: d.status,
      },
    });
    return NextResponse.json({ order });
  }

  if (d.action === "DELETE_ORDER") {
    const existing = await prisma.productionOrder.findFirst({
      where: { id: d.orderId, companyId },
      include: { jobCards: { where: { issuedGoldG: { gt: 0 } } } },
    });
    if (!existing) return NextResponse.json({ error: "Order not found" }, { status: 404 });
    if (existing.jobCards.length > 0) {
      return NextResponse.json(
        { error: `Cannot delete ${existing.orderNo}: has job cards with issued gold.` },
        { status: 400 }
      );
    }
    await prisma.productionOrder.delete({ where: { id: d.orderId } });
    return NextResponse.json({ ok: true });
  }

  if (d.customerOrderId && !(await prisma.customerOrder.findFirst({ where: { id: d.customerOrderId, companyId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Customer order not found" }, { status: 404 });
  }
  if (d.designId && !(await prisma.designItem.findFirst({ where: { id: d.designId, companyId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Design not found" }, { status: 404 });
  }
  if (d.karigarId && !(await prisma.karigar.findFirst({ where: { id: d.karigarId, companyId }, select: { id: true } }))) {
    return NextResponse.json({ error: "Karigar not found" }, { status: 404 });
  }

  const purityPct = inferPurityPercent(d.purityLabel);
  const totalGoldReqG = D(d.quantity).mul(D(d.targetPieceWtG)).toDecimalPlaces(4);

  const result = await prisma.$transaction(async (tx) => {
    const poCount = await tx.productionOrder.count({ where: { companyId } });
    const orderNo = generateDocNo("PO", poCount + 1);

    const order = await tx.productionOrder.create({
      data: {
        companyId,
        orderNo,
        title: d.title,
        orderSource: d.orderSource,
        customerOrderId: d.customerOrderId || null,
        designId: d.designId || null,
        category: d.category,
        purityLabel: d.purityLabel,
        purityPct: purityPct.toFixed(4),
        quantity: d.quantity,
        targetPieceWtG: D(d.targetPieceWtG).toFixed(4),
        totalGoldReqG: totalGoldReqG.toFixed(4),
        dueDate: new Date(d.dueDate),
        priority: d.priority,
        status: "IN_PROGRESS",
        planningNotes: d.planningNotes,
        createdBy: session.user.name || "Staff",
      },
    });

    const jcCount = await tx.jobCard.count({ where: { companyId } });
    const jobCardNo = generateJobCardNo(jcCount + 1);
    const issuedFine = D(d.issueGoldG).mul(purityPct).div(100).toDecimalPlaces(4);

    const jobCard = await tx.jobCard.create({
      data: {
        companyId,
        jobCardNo,
        barcodeValue: jobCardNo,
        productionOrderId: order.id,
        karigarId: d.karigarId || null,
        assignedById: session.user.id,
        batchQty: d.quantity,
        purityLabel: d.purityLabel,
        purityPct: purityPct.toFixed(4),
        currentStage: "CASTING",
        issuedGoldG: D(d.issueGoldG).toFixed(4),
        issuedFineGoldG: issuedFine.toFixed(4),
        remainingGoldG: D(d.issueGoldG).toFixed(4),
        dueDate: new Date(d.dueDate),
        notes: d.planningNotes,
      },
    });

    if (d.issueGoldG > 0) {
      await tx.materialMovement.create({
        data: {
          companyId,
          jobCardId: jobCard.id,
          karigarId: d.karigarId || null,
          movementType: "ISSUE_GOLD",
          materialName: `${d.purityLabel} Gold`,
          purityLabel: d.purityLabel,
          purityPct: purityPct.toFixed(4),
          grossWeightG: D(d.issueGoldG).toFixed(4),
          fineWeightG: issuedFine.toFixed(4),
          idempotencyKey: `po-issue-${jobCard.id}`,
          recordedBy: session.user.name || "Staff",
          notes: `Issued with Job Card ${jobCardNo}`,
        },
      });

      if (d.karigarId) {
        // Balanced double-entry gold transfer: RAW_MATERIAL OUT + KARIGAR IN
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "RAW_VAULT",
          metalType: "GOLD",
          direction: "OUT",
          purityLabel: d.purityLabel,
          purityPct,
          grossWeightG: d.issueGoldG,
          referenceType: "JOB_ISSUE",
          referenceId: jobCardNo,
          description: `Deducted ${d.issueGoldG}g ${d.purityLabel} from vault for ${jobCardNo}`,
          idempotencyKey: `jc-ledger-vault-out-${jobCard.id}`,
          createdBy: session.user.name || "Staff",
        });
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "KARIGAR",
          karigarId: d.karigarId,
          metalType: "GOLD",
          direction: "IN",
          purityLabel: d.purityLabel,
          purityPct,
          grossWeightG: d.issueGoldG,
          referenceType: "JOB_ISSUE",
          referenceId: jobCardNo,
          description: `Issued ${d.issueGoldG}g ${d.purityLabel} for ${jobCardNo}`,
          idempotencyKey: `jc-ledger-issue-${jobCard.id}`,
          createdBy: session.user.name || "Staff",
        });
      }
    }

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "CREATE_PRODUCTION_ORDER",
      entityType: "ProductionOrder",
      entityId: order.id,
      summary: `Created ${orderNo} & Job Card ${jobCardNo}`,
    });

    return { order, jobCard };
  });

  return NextResponse.json(result);
}
