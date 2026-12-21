import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hardwareGuard, logDeviceEvent, bad } from "@/lib/hardware/api";
import { labelProgram, type LabelData } from "@/lib/hardware/labels";
import { weightBreakdown } from "@/lib/hardware/weight";
import { writeAuditLog } from "@/lib/ledger";

type Ctx = { params: Promise<{ id: string }> };

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("PREPARE_PRINT"),
    deviceId: z.string().min(1).optional(),
  }),
  z.object({
    action: z.literal("PRINT_RESULT"),
    jobId: z.string().min(1),
    ok: z.boolean(),
    error: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("REPRINT"),
    deviceId: z.string().min(1).optional(),
    reason: z.string().trim().min(10).max(300),
  }),
  z.object({
    action: z.literal("VOID"),
    reason: z.string().trim().min(10).max(300),
  }),
]);

/** Loads a tag with its product and measurement, scoped to the signed-in company. */
async function loadTag(id: string, companyId: string) {
  return prisma.jewelleryTag.findFirst({
    where: { id, companyId },
    include: {
      product: true,
      measurement: { select: { deviceId: true } },
    },
  });
}

/** Label size and language come from the chosen device, or from the default 50 x 25 mm ZPL profile. */
async function labelTarget(companyId: string, deviceId?: string) {
  if (!deviceId) return { language: "ZPL" as const, widthMm: 50, heightMm: 25, deviceId: null as string | null };
  const device = await prisma.hardwareDevice.findFirst({ where: { id: deviceId, companyId } });
  if (!device) return null;
  return { language: device.printLanguage, widthMm: device.labelWidthMm, heightMm: device.labelHeightMm, deviceId: device.id };
}

/** Builds the printable data from stored values only. Fine gold is derived from the stored weights and purity. */
function buildLabelData(tag: NonNullable<Awaited<ReturnType<typeof loadTag>>>, widthMm: number, heightMm: number): LabelData {
  const p = tag.product;
  const breakdown = weightBreakdown(p.grossWeightG.toString(), p.stoneWeightG.toString(), Number(p.purityPct.toString()));
  return {
    tagCode: tag.tagCode,
    productName: p.name,
    category: p.category,
    purityLabel: p.purityLabel,
    grossG: breakdown.grossG,
    stoneG: breakdown.stoneG,
    netMetalG: breakdown.netMetalG,
    fineGoldG: breakdown.fineGoldG,
    huid: p.huidCode,
    makingCharge: null,
    widthMm,
    heightMm,
  };
}

/** GET: the server-built label program for a tag. The browser previews it but never writes its own program. */
export async function GET(req: Request, ctx: Ctx) {
  const guard = await hardwareGuard("hardware.tags.print", "hardware.tags.create", "hardware.tags.reprint");
  if (!guard.ok) return guard.response;
  const { id } = await ctx.params;
  const url = new URL(req.url);
  const target = await labelTarget(guard.session.user.companyId, url.searchParams.get("deviceId") || undefined);
  if (!target) return bad("Printer not found", 404);

  const tag = await loadTag(id, guard.session.user.companyId);
  if (!tag) return bad("Tag not found", 404);

  const data = buildLabelData(tag, target.widthMm, target.heightMm);
  return NextResponse.json({
    tag: { id: tag.id, tagCode: tag.tagCode, status: tag.status, printCount: tag.printCount },
    language: target.language,
    labelSize: { widthMm: target.widthMm, heightMm: target.heightMm },
    program: labelProgram(target.language, data),
    data,
  });
}

/**
 * POST: print lifecycle.
 * - PREPARE_PRINT queues a job. The desktop app sends it to the printer, then reports back.
 * - PRINT_RESULT records PRINTED or FAILED. A failure never touches inventory, so nothing is duplicated.
 * - REPRINT queues an audited reprint with a reason.
 * - VOID retires the tag and removes the stock unit, with an audit trail.
 */
export async function POST(req: Request, ctx: Ctx) {
  const { id } = await ctx.params;
  const parsed = actionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid request", 400, { details: parsed.error.flatten() });
  const body = parsed.data;

  const perm =
    body.action === "REPRINT" ? "hardware.tags.reprint"
    : body.action === "VOID" ? "hardware.tags.void"
    : "hardware.tags.print";
  const guard = await hardwareGuard(perm);
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const companyId = session.user.companyId;
  const userName = session.user.name || session.user.id;

  if (body.action === "PRINT_RESULT") {
    const job = await prisma.printJob.findFirst({ where: { id: body.jobId, companyId, tagId: id } });
    if (!job) return bad("Print job not found", 404);
    if (job.status !== "QUEUED") return bad("This print job has already been recorded", 409, { code: "ALREADY_RECORDED" });

    if (body.ok) {
      await prisma.$transaction([
        prisma.printJob.update({ where: { id: job.id }, data: { status: "PRINTED", printedAt: new Date() } }),
        prisma.jewelleryTag.update({ where: { id }, data: { printCount: { increment: 1 } } }),
      ]);
    } else {
      await prisma.printJob.update({ where: { id: job.id }, data: { status: "FAILED", error: body.error || "Print failed" } });
    }
    await logDeviceEvent(companyId, body.ok ? "PRINT_OK" : "PRINT_FAILED", { jobId: job.id, error: body.error ?? null }, job.deviceId, session.user.id);
    return NextResponse.json({ ok: body.ok, jobId: job.id });
  }

  const tag = await loadTag(id, companyId);
  if (!tag) return bad("Tag not found", 404);

  if (body.action === "VOID") {
    if (tag.status === "VOID") return bad("This tag is already void", 409, { code: "ALREADY_VOID" });
    if (tag.product.status === "SOLD" || tag.product.status === "DISPATCHED") {
      return bad("A sold or dispatched item cannot be voided here. Reverse the sale first.", 409, { code: "NOT_VOIDABLE" });
    }
    await prisma.$transaction(async (tx) => {
      await tx.jewelleryTag.update({ where: { id: tag.id }, data: { status: "VOID" } });
      if (tag.product.stockQty > 0) {
        await tx.product.update({ where: { id: tag.product.id }, data: { stockQty: 0 } });
        await tx.inventoryMovement.create({
          data: {
            productId: tag.product.id,
            movementType: "ADJUSTMENT",
            qtyDelta: -tag.product.stockQty,
            referenceType: "SMARTWEIGH_VOID",
            referenceId: tag.id,
            notes: body.reason,
            createdBy: userName,
          },
        });
      }
    });
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "SMARTWEIGH_TAG_VOIDED",
      entityType: "JewelleryTag",
      entityId: tag.id,
      summary: `Voided ${tag.tagCode}: ${body.reason}`,
      metadata: { reason: body.reason, productId: tag.productId },
    });
    await logDeviceEvent(companyId, "TAG_VOIDED", { tagCode: tag.tagCode, reason: body.reason }, tag.measurement?.deviceId, session.user.id);
    return NextResponse.json({ ok: true, status: "VOID" });
  }

  if (tag.status === "VOID") return bad("A void tag cannot be printed", 409, { code: "TAG_VOID" });

  const target = await labelTarget(companyId, body.deviceId);
  if (!target) return bad("Printer not found", 404);
  const data = buildLabelData(tag, target.widthMm, target.heightMm);
  const program = labelProgram(target.language, data);

  const isReprint = body.action === "REPRINT";
  if (isReprint && tag.printCount === 0) {
    return bad("This tag has not been printed yet. Print it first.", 409, { code: "NOT_PRINTED" });
  }

  const job = await prisma.printJob.create({
    data: {
      companyId,
      tagId: tag.id,
      deviceId: target.deviceId,
      language: target.language,
      isReprint,
      reason: isReprint ? body.reason : null,
      requestedBy: userName,
    },
  });

  if (isReprint) {
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "SMARTWEIGH_TAG_REPRINT",
      entityType: "JewelleryTag",
      entityId: tag.id,
      summary: `Reprint ${tag.tagCode}: ${body.reason}`,
      metadata: { reason: body.reason, printJobId: job.id },
    });
  }

  return NextResponse.json({
    jobId: job.id,
    language: target.language,
    labelSize: { widthMm: target.widthMm, heightMm: target.heightMm },
    program,
    isReprint,
  });
}
