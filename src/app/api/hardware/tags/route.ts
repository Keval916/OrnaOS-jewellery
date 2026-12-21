import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { hardwareGuard, logDeviceEvent, bad } from "@/lib/hardware/api";
import { writeAuditLog } from "@/lib/ledger";
import { D, calculateJewelleryPrice, inferPurityPercent } from "@/lib/decimal";
import { generateDeterministicCode } from "@/lib/utils";
import { weightBreakdown, validateTaggableWeights } from "@/lib/hardware/weight";
import { can } from "@/lib/permissions";

const createSchema = z.object({
  measurementId: z.string().min(1),
  name: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(40),
  purityLabel: z.string().trim().min(2).max(20),
  purityTestResultId: z.string().min(1),
  stoneWeightG: z.string().regex(/^\d{1,8}(\.\d{1,4})?$/).default("0"),
  makingChargeType: z.enum(["PER_GRAM", "FIXED", "PERCENTAGE"]).default("PER_GRAM"),
  makingChargeVal: z.number().min(0).default(0),
  stoneCharges: z.number().min(0).default(0),
  wastagePct: z.number().min(0).max(100).default(0),
  huidCode: z.string().trim().max(12).optional(),
  locationTray: z.string().trim().max(40).optional(),
  description: z.string().trim().max(300).optional(),
  gstPct: z.number().min(0).max(28).default(3),
});

export async function GET() {
  const guard = await hardwareGuard("hardware.tags.create", "hardware.tags.reprint", "hardware.tags.print");
  if (!guard.ok) return guard.response;
  const tags = await prisma.jewelleryTag.findMany({
    where: { companyId: guard.session.user.companyId },
    orderBy: { createdAt: "desc" },
    take: 50,
    include: {
      product: { select: { id: true, code: true, name: true, category: true, purityLabel: true, grossWeightG: true, stoneWeightG: true, netWeightG: true, status: true } },
      measurement: { select: { source: true, status: true, grossG: true, effectiveGrossG: true, measuredAt: true } },
      printJobs: { orderBy: { createdAt: "desc" }, take: 3 },
    },
  });
  return NextResponse.json({ tags });
}

/**
 * Confirms a measured item: creates the product, its unique tag and marks the measurement as used.
 * Runs in one transaction. Printing is separate, so a failed print never creates a second product.
 */
export async function POST(req: Request) {
  const guard = await hardwareGuard("hardware.tags.create");
  if (!guard.ok) return guard.response;
  const { session } = guard;
  const companyId = session.user.companyId;

  const parsed = createSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return bad("Invalid tag details", 400, { details: parsed.error.flatten() });
  const d = parsed.data;

  const measurement = await prisma.weightMeasurement.findFirst({ where: { id: d.measurementId, companyId } });
  if (!measurement) return bad("Weight measurement not found", 404);
  if (measurement.consumedByTagId) return bad("This weight has already been used for a tag. Place the item again to weigh it.", 409, { code: "ALREADY_TAGGED" });
  if (measurement.source === "MANUAL" && !can(session.permissions, "hardware.scale.manual_weight")) {
    return bad("Manual weights need the manual-weight permission", 403);
  }
  if (measurement.source !== "MANUAL" && !measurement.stable) {
    return bad("Only a stable weight can be tagged. Capture it again.", 422, { code: "NOT_STABLE" });
  }
  if (measurement.status === "OVERRIDDEN" && !can(session.permissions, "hardware.overrides.approve")) {
    return bad("Corrected weights need an approver", 403);
  }

  const gross = measurement.effectiveGrossG.toString();
  const weightError = validateTaggableWeights(gross, d.stoneWeightG);
  if (weightError) return bad(weightError, 422, { code: "INVALID_WEIGHT" });

  // Purity must be independently verified: a recorded result that an authorized person has signed off.
  const purity = await prisma.purityTestResult.findFirst({ where: { id: d.purityTestResultId, companyId } });
  if (!purity) return bad("Purity test not found", 404, { code: "PURITY_MISSING" });
  if (!purity.verifiedAt || !purity.verifiedBy) {
    return bad("This purity result has not been verified by an authorized person yet", 422, { code: "PURITY_UNVERIFIED" });
  }
  const purityPct = inferPurityPercent(d.purityLabel);
  if (Math.abs(Number(purity.purityPct.toString()) - purityPct) > 0.5) {
    return bad(`Verified test (${purity.purityPct.toString()}%) does not match ${d.purityLabel}`, 422, { code: "PURITY_MISMATCH" });
  }

  const breakdown = weightBreakdown(gross, d.stoneWeightG, purityPct);

  // Valuation uses the latest stored rate for this purity. No rate means no valuation, not a guessed one.
  const rate = await prisma.metalRate.findFirst({
    where: { companyId, metalType: "GOLD", purityLabel: d.purityLabel },
    orderBy: { effectiveAt: "desc" },
  });
  const valuation = rate
    ? calculateJewelleryPrice({
        netWeightG: breakdown.netMetalG,
        ratePerGram: rate.ratePerGram.toString(),
        makingChargeType: d.makingChargeType,
        makingChargeVal: d.makingChargeVal,
        stoneCharges: d.stoneCharges,
        wastagePct: d.wastagePct,
        gstPct: d.gstPct,
      })
    : null;

  let product;
  let tag;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const result = await prisma.$transaction(async (tx) => {
        // Consume the measurement only if nobody else did in the meantime.
        const claimed = await tx.weightMeasurement.updateMany({
          where: { id: measurement.id, consumedByTagId: null },
          data: { consumedAt: new Date() },
        });
        if (claimed.count !== 1) throw Object.assign(new Error("ALREADY_TAGGED"), { code: "ALREADY_TAGGED" });

        const count = await tx.product.count({ where: { companyId } });
        const code = generateDeterministicCode("ORN", d.category, count + 1 + attempt);
        const p = await tx.product.create({
          data: {
            companyId,
            code,
            barcodeValue: code,
            name: d.name,
            category: d.category,
            metalType: "GOLD",
            purityLabel: d.purityLabel,
            purityPct: purityPct.toFixed(4),
            grossWeightG: breakdown.grossG,
            stoneWeightG: breakdown.stoneG,
            netWeightG: breakdown.netMetalG,
            makingChargeType: d.makingChargeType,
            makingChargeVal: D(d.makingChargeVal).toFixed(2),
            stoneCharges: D(d.stoneCharges).toFixed(2),
            wastagePct: D(d.wastagePct).toFixed(4),
            huidCode: d.huidCode || null,
            locationTray: d.locationTray || null,
            stockQty: 1,
            description: d.description || null,
            movements: {
              create: {
                movementType: "OPENING",
                qtyDelta: 1,
                referenceType: "SMARTWEIGH_TAG",
                referenceId: measurement.id,
                notes: `Tagged from ${measurement.source} weight ${gross} g`,
                createdBy: session.user.name || "Staff",
              },
            },
          },
        });
        const t = await tx.jewelleryTag.create({
          data: {
            companyId,
            productId: p.id,
            measurementId: measurement.id,
            tagCode: code,
            barcodeValue: code,
            qrValue: `ORNA:${code}`,
            createdBy: session.user.name || session.user.id,
          },
        });
        await tx.weightMeasurement.update({ where: { id: measurement.id }, data: { consumedByTagId: t.id } });
        return { product: p, tag: t };
      });
      product = result.product;
      tag = result.tag;
      break;
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code === "ALREADY_TAGGED") return bad("This weight has already been used for a tag.", 409, { code: "ALREADY_TAGGED" });
      if (code === "P2002" && attempt < 2) continue; // code collision: try the next sequence
      throw err;
    }
  }
  if (!product || !tag) return bad("Could not create the tag. Try again.", 500);

  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: "SMARTWEIGH_TAG_CREATED",
    entityType: "JewelleryTag",
    entityId: tag.id,
    summary: `Tagged ${product.code} (${d.name}) net ${breakdown.netMetalG} g, fine gold ${breakdown.fineGoldG} g`,
    metadata: { measurementId: measurement.id, source: measurement.source, ...breakdown },
  });
  await logDeviceEvent(companyId, "TAG_CREATED", { tagCode: tag.tagCode, source: measurement.source, grossG: gross }, measurement.deviceId, session.user.id);

  return NextResponse.json({
    tag: { id: tag.id, tagCode: tag.tagCode, qrValue: tag.qrValue, barcodeValue: tag.barcodeValue },
    product: { id: product.id, code: product.code, name: product.name, category: product.category },
    weights: breakdown,
    purityPct: purityPct.toFixed(2),
    valuation,
    valuationNote: rate ? null : `No ${d.purityLabel} gold rate is set. Set today's rate to value this item.`,
    source: measurement.source,
  });
}
