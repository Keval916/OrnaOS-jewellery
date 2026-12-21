import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { validateAndComputeWeight } from "@/lib/smartweigh/weight-engine";
import { generateTsplLabel, generateZplLabel } from "@/lib/smartweigh/labels";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const [tags, printJobs] = await Promise.all([
    prisma.jewelleryTag.findMany({
      where: { companyId: session.user.companyId },
      include: { printJobs: { orderBy: { createdAt: "desc" }, take: 3 } },
      orderBy: { createdAt: "desc" },
      take: 40,
    }),
    prisma.printJob.findMany({
      where: { companyId: session.user.companyId },
      orderBy: { createdAt: "desc" },
      take: 30,
    }),
  ]);

  return NextResponse.json({ tags, printJobs });
}

const tagActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_TAG"),
    measurementId: z.string().optional(),
    category: z.string().min(1).max(60),
    itemName: z.string().min(1).max(160),
    purityLabel: z.string().min(1).max(40).default("22K (916)"),
    purityPct: z.number().min(1).max(100).default(91.6),
    grossWeightG: z.number().positive(),
    stoneWeightG: z.number().min(0).default(0),
    ratePerGram: z.number().min(0).default(7200),
    makingChargeVal: z.number().min(0).default(650),
    makingChargeType: z.enum(["PER_GRAM", "FIXED", "PERCENTAGE"]).default("PER_GRAM"),
    huid: z.string().max(40).optional(),
    source: z.enum(["HARDWARE_SCALE", "MANUAL_ENTRY", "SIMULATED_DEMO"]).default("MANUAL_ENTRY"),
    templateFormat: z.enum(["ZPL", "TSPL", "HTML_PDF"]).default("ZPL"),
  }),
  z.object({
    action: z.literal("REPRINT_TAG"),
    tagId: z.string().min(1),
    templateFormat: z.enum(["ZPL", "TSPL", "HTML_PDF"]).default("ZPL"),
    printerName: z.string().max(120).optional(),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = tagActionSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const actorName = session.user.name || session.user.email || "Operator";
  const d = parsed.data;

  if (d.action === "CREATE_TAG") {
    // Prevent duplicate tag for same measurement
    if (d.measurementId) {
      const existing = await prisma.jewelleryTag.findFirst({ where: { companyId, measurementId: d.measurementId } });
      if (existing) {
        return NextResponse.json({ tag: existing, duplicatePrevented: true });
      }
    }

    const calc = validateAndComputeWeight({
      grossWeight: d.grossWeightG,
      stoneWeight: d.stoneWeightG,
      purityPct: d.purityPct,
      ratePerGram: d.ratePerGram,
      makingChargeVal: d.makingChargeVal,
      makingChargeType: d.makingChargeType,
    });
    if (!calc.valid) {
      return NextResponse.json({ error: calc.errors.join(" ") }, { status: 400 });
    }

    const count = await prisma.jewelleryTag.count({ where: { companyId } });
    const prefix = d.category.slice(0, 3).toUpperCase().replace(/[^A-Z]/g, "X");
    const tagCode = `JW-${prefix}-${String(count + 1).padStart(5, "0")}`;
    const qrPayload = JSON.stringify({
      t: tagCode,
      p: d.purityLabel,
      g: calc.grossWeightG,
      n: calc.netWeightG,
      f: calc.fineGoldEqG,
      src: d.source,
    });

    const makingChargeText =
      d.makingChargeType === "FIXED"
        ? `MC:₹${d.makingChargeVal}`
        : d.makingChargeType === "PERCENTAGE"
          ? `MC:${d.makingChargeVal}%`
          : `MC:₹${d.makingChargeVal}/g`;

    const tag = await prisma.jewelleryTag.create({
      data: {
        companyId,
        measurementId: d.measurementId || null,
        tagCode,
        barcodeValue: tagCode,
        qrPayload,
        category: d.category,
        itemName: d.itemName,
        purityLabel: d.purityLabel,
        purityPct: d.purityPct.toFixed(4),
        grossWeightG: calc.grossWeightG,
        stoneWeightG: calc.stoneWeightG,
        netMetalWeightG: calc.netWeightG,
        fineGoldEqG: calc.fineGoldEqG,
        huid: d.huid || null,
        makingChargeText,
        estimatedValue: calc.estimatedValuationINR,
        source: d.source,
        createdBy: actorName,
      },
    });

    const labelData = {
      tagCode,
      barcodeValue: tagCode,
      itemName: d.itemName,
      category: d.category,
      purityLabel: d.purityLabel,
      grossWeightG: calc.grossWeightG,
      stoneWeightG: calc.stoneWeightG,
      netMetalWeightG: calc.netWeightG,
      fineGoldEqG: calc.fineGoldEqG,
      huid: d.huid,
      makingChargeText,
      companyName: session.user.companyName,
    };
    const payloadText =
      d.templateFormat === "TSPL" ? generateTsplLabel(labelData) : generateZplLabel(labelData);

    const printJob = await prisma.printJob.create({
      data: {
        companyId,
        tagId: tag.id,
        templateFormat: d.templateFormat,
        payloadText,
        status: "QUEUED",
        requestedBy: actorName,
      },
    });

    await prisma.deviceAuditLog.create({
      data: {
        companyId,
        action: "TAG_CREATED",
        summary: `Generated jewellery tag ${tag.tagCode} (${tag.netMetalWeightG}g net, ${d.source})`,
        actorName,
      },
    });

    return NextResponse.json({ tag, printJob, labelPreview: payloadText });
  }

  if (d.action === "REPRINT_TAG") {
    const tag = await prisma.jewelleryTag.findFirst({ where: { id: d.tagId, companyId } });
    if (!tag) return NextResponse.json({ error: "Tag not found" }, { status: 404 });

    const labelData = {
      tagCode: tag.tagCode,
      barcodeValue: tag.barcodeValue,
      itemName: tag.itemName,
      category: tag.category,
      purityLabel: tag.purityLabel,
      grossWeightG: tag.grossWeightG.toString(),
      stoneWeightG: tag.stoneWeightG.toString(),
      netMetalWeightG: tag.netMetalWeightG.toString(),
      fineGoldEqG: tag.fineGoldEqG.toString(),
      huid: tag.huid,
      makingChargeText: tag.makingChargeText,
      companyName: session.user.companyName,
    };
    const payloadText =
      d.templateFormat === "TSPL" ? generateTsplLabel(labelData) : generateZplLabel(labelData);

    const [updatedTag, printJob] = await prisma.$transaction([
      prisma.jewelleryTag.update({
        where: { id: tag.id },
        data: { reprintCount: { increment: 1 } },
      }),
      prisma.printJob.create({
        data: {
          companyId,
          tagId: tag.id,
          printerName: d.printerName || "Browser / Thermal Queue",
          templateFormat: d.templateFormat,
          payloadText,
          status: "REPRINTED",
          isReprint: true,
          requestedBy: actorName,
        },
      }),
    ]);

    await prisma.deviceAuditLog.create({
      data: {
        companyId,
        action: "TAG_REPRINTED",
        summary: `Reprint #${updatedTag.reprintCount} queued for tag ${tag.tagCode}`,
        actorName,
      },
    });

    return NextResponse.json({ tag: updatedTag, printJob, labelPreview: payloadText });
  }

  return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
}
