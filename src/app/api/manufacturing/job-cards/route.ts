import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, toFineWeight } from "@/lib/decimal";
import { evaluateJobCardVariance } from "@/lib/ai/intelligence";
import { generateDeterministicCode, generateJobCardNo } from "@/lib/utils";
import { appendMetalLedger, writeAuditLog } from "@/lib/ledger";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const code = (searchParams.get("code") || "").trim();
  const companyId = session.user.companyId;
  const isKarigar = session.user.role === "KARIGAR";
  const userName = (session.user.name || "").trim();

  const [rawJobCards, configuredStages] = await Promise.all([
    prisma.jobCard.findMany({
      where: {
        companyId,
        ...(code ? { OR: [{ jobCardNo: code }, { barcodeValue: code }] } : {}),
        ...(isKarigar
          ? { karigar: { name: { equals: userName || "__NONE__", mode: "insensitive" } } }
          : {}),
      },
      include: {
        productionOrder: true,
        karigar: true,
        stageLogs: { include: { worker: { select: { name: true } } }, orderBy: { completedAt: "desc" } },
        movements: { orderBy: { createdAt: "desc" } },
      },
      orderBy: { dueDate: "asc" },
    }),
    prisma.productionStageConfig.findMany({
      where: { companyId, isActive: true },
      orderBy: { sortOrder: "asc" },
    }),
  ]);

  const DEFAULT_STAGES = [
    { id: "default-casting", companyId, stageKey: "CASTING", stageName: "Casting", sortOrder: 1, isActive: true },
    { id: "default-filing", companyId, stageKey: "FILING", stageName: "Filing", sortOrder: 2, isActive: true },
    { id: "default-stone-setting", companyId, stageKey: "STONE_SETTING", stageName: "Stone Setting", sortOrder: 3, isActive: true },
    { id: "default-polishing", companyId, stageKey: "POLISHING", stageName: "Polishing", sortOrder: 4, isActive: true },
    { id: "default-qc", companyId, stageKey: "QUALITY_CHECK", stageName: "Quality Check", sortOrder: 5, isActive: true },
    { id: "default-completed", companyId, stageKey: "COMPLETED", stageName: "Completed", sortOrder: 6, isActive: true },
  ];
  const stages = configuredStages.length > 0 ? configuredStages : DEFAULT_STAGES;

  // High-security redaction: KARIGAR role cannot see gold weights held, variance, or cost totals
  const jobCards = isKarigar
    ? rawJobCards.map((jc) => ({
        ...jc,
        issuedGoldG: "0",
        issuedFineGoldG: "0",
        returnedProductG: "0",
        recoveredScrapG: "0",
        remainingGoldG: "0",
        varianceFineG: "0",
        makingCost: "0",
        stoneCost: "0",
        karigar: jc.karigar
          ? {
              ...jc.karigar,
              goldBalanceFineG: "0",
              aadhaarNumber: null,
              panNumber: null,
              bankAccount: null,
            }
          : null,
      }))
    : rawJobCards;

  return NextResponse.json({ jobCards, stages, restricted: isKarigar });
}

const advanceSchema = z.object({
  jobCardId: z.string(),
  toStage: z.string().min(2),
  moveQty: z.number().int().min(1).optional(),
  incomingWtG: z.number().min(0),
  outgoingWtG: z.number().min(0),
  scrapWtG: z.number().min(0).default(0),
  makingCost: z.number().min(0).default(0),
  stoneCost: z.number().min(0).default(0),
  notes: z.string().optional(),
  autoAddToShowroom: z.boolean().default(true),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }
  if (!["OWNER", "MANAGER", "SUPERVISOR"].includes(session.user.role)) {
    return NextResponse.json(
      { error: "Forbidden: Karigar accounts cannot move, drag-and-drop, edit, or complete job card stages." },
      { status: 403 }
    );
  }

  const parsed = advanceSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  const tolerancePct = company?.varianceTolerancePct.toString() ?? "1.5000";

  const result = await prisma.$transaction(async (tx) => {
    const jc = await tx.jobCard.findFirst({
      where: { id: d.jobCardId, companyId },
      include: { productionOrder: true, karigar: true },
    });
    if (!jc) throw new Error("Job Card not found");

    // Strict zero-tolerance validation: reject impossible weight gains (>0.1% above incoming weight)
    if (d.moveQty !== undefined && (d.moveQty < 1 || d.moveQty > jc.batchQty)) {
      throw new Error(`Invalid moveQty (${d.moveQty}): must be between 1 and batchQty (${jc.batchQty}).`);
    }
    const incomingWt = D(d.incomingWtG);
    const totalAccountedOut = D(d.outgoingWtG).plus(D(d.scrapWtG));
    if (incomingWt.gt(0) && totalAccountedOut.gt(incomingWt.mul(D("1.001")))) {
      throw new Error(
        `Weight mismatch blocked: outgoing (${D(d.outgoingWtG).toFixed(4)}g) + scrap (${D(d.scrapWtG).toFixed(4)}g) = ${totalAccountedOut.toFixed(4)}g exceeds incoming (${incomingWt.toFixed(4)}g) by >0.1%.`
      );
    }

    const moveQty = d.moveQty && d.moveQty < jc.batchQty ? d.moveQty : jc.batchQty;
    const isPartialSplit = moveQty < jc.batchQty;
    const isCompleted = d.toStage === "COMPLETED";
    if (isCompleted && d.autoAddToShowroom && D(d.outgoingWtG).lte(0)) {
      throw new Error("Cannot complete job card and add to showroom with 0g outgoing finished weight.");
    }

    if (isPartialSplit) {
      const ratio = D(moveQty).div(jc.batchQty);
      const splitIssuedG = D(jc.issuedGoldG).mul(ratio).toDecimalPlaces(4);
      const splitIssuedFineG = D(jc.issuedFineGoldG).mul(ratio).toDecimalPlaces(4);
      const remQty = jc.batchQty - moveQty;
      const remIssuedG = D(jc.issuedGoldG).minus(splitIssuedG).toDecimalPlaces(4);
      const remIssuedFineG = D(jc.issuedFineGoldG).minus(splitIssuedFineG).toDecimalPlaces(4);

      await tx.jobCard.update({
        where: { id: jc.id },
        data: {
          batchQty: remQty,
          issuedGoldG: remIssuedG.toFixed(4),
          issuedFineGoldG: remIssuedFineG.toFixed(4),
          remainingGoldG: remIssuedG.toFixed(4),
        },
      });

      const jcCount = await tx.jobCard.count({ where: { companyId } });
      const splitJobCardNo = generateJobCardNo(jcCount + 1);
      const returnedProductG = isCompleted ? D(d.outgoingWtG) : D(0);
      const remainingGoldG = isCompleted ? D(0) : D(d.outgoingWtG);

      const variance = evaluateJobCardVariance({
        issuedFineGoldG: splitIssuedFineG.toString(),
        returnedProductG: returnedProductG.toString(),
        recoveredScrapG: D(d.scrapWtG).toFixed(4),
        remainingGoldG: remainingGoldG.toString(),
        purityPct: jc.purityPct.toString(),
        tolerancePct,
      });

      const splitJc = await tx.jobCard.create({
        data: {
          companyId,
          jobCardNo: splitJobCardNo,
          barcodeValue: splitJobCardNo,
          productionOrderId: jc.productionOrderId,
          karigarId: jc.karigarId,
          assignedById: session.user.id,
          batchQty: moveQty,
          purityLabel: jc.purityLabel,
          purityPct: jc.purityPct,
          currentStage: d.toStage,
          issuedGoldG: splitIssuedG.toFixed(4),
          issuedFineGoldG: splitIssuedFineG.toFixed(4),
          returnedProductG: returnedProductG.toFixed(4),
          recoveredScrapG: D(d.scrapWtG).toFixed(4),
          remainingGoldG: remainingGoldG.toFixed(4),
          varianceFineG: variance.varianceFineG,
          makingCost: D(d.makingCost).toFixed(2),
          stoneCost: D(d.stoneCost).toFixed(2),
          dueDate: jc.dueDate,
          completedAt: isCompleted ? new Date() : null,
          notes: `Split ${moveQty}/${jc.batchQty} pcs from ${jc.jobCardNo} (${jc.currentStage} → ${d.toStage})${d.notes ? ` • ${d.notes}` : ""}`,
        },
      });

      await tx.jobCardStageLog.create({
        data: {
          jobCardId: splitJc.id,
          fromStage: jc.currentStage,
          toStage: d.toStage,
          workerId: session.user.id,
          karigarId: jc.karigarId,
          incomingWtG: D(d.incomingWtG).toFixed(4),
          outgoingWtG: D(d.outgoingWtG).toFixed(4),
          scrapWtG: D(d.scrapWtG).toFixed(4),
          notes: `Partial batch split (${moveQty} pcs from ${jc.jobCardNo})`,
        },
      });

      if (d.scrapWtG > 0) {
        const scrapFine = toFineWeight(d.scrapWtG, jc.purityPct);
        await tx.scrapRecovery.create({
          data: {
            companyId,
            jobCardId: splitJc.id,
            karigarId: jc.karigarId,
            scrapType: `${jc.currentStage}_SCRAP`,
            grossWeightG: D(d.scrapWtG).toFixed(4),
            purityPct: jc.purityPct,
            fineWeightG: scrapFine.toFixed(4),
            recordedBy: session.user.name || "Staff",
          },
        });
      }

      let finishedProductId: string | null = null;
      if (d.scrapWtG > 0) {
        const scrapFine = toFineWeight(d.scrapWtG, jc.purityPct);
        await tx.materialMovement.create({
          data: {
            companyId,
            jobCardId: splitJc.id,
            karigarId: jc.karigarId,
            movementType: "SCRAP_RECOVERY",
            materialName: `${jc.purityLabel} Scrap`,
            purityLabel: jc.purityLabel,
            purityPct: jc.purityPct,
            grossWeightG: D(d.scrapWtG).toFixed(4),
            fineWeightG: scrapFine.toFixed(4),
            recordedBy: session.user.name || "Staff",
          },
        });
        if (jc.karigarId) {
          await appendMetalLedger(tx, {
            companyId,
            accountScope: "KARIGAR",
            karigarId: jc.karigarId,
            direction: "OUT",
            purityLabel: jc.purityLabel,
            purityPct: jc.purityPct,
            grossWeightG: d.scrapWtG,
            referenceType: "SCRAP",
            referenceId: splitJobCardNo,
            description: `Scrap recovered at ${d.toStage} on split batch ${splitJobCardNo}`,
            idempotencyKey: `jc-split-scrap-${splitJc.id}-${d.toStage}`,
            createdBy: session.user.name || "Staff",
          });
        }
      }
      if (isCompleted && jc.karigarId && returnedProductG.gt(0)) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "KARIGAR",
          karigarId: jc.karigarId,
          direction: "OUT",
          purityLabel: jc.purityLabel,
          purityPct: jc.purityPct,
          grossWeightG: returnedProductG,
          referenceType: "JOB_RETURN",
          referenceId: splitJobCardNo,
          description: `Finished goods received from partial batch ${splitJobCardNo}`,
          idempotencyKey: `jc-split-return-${splitJc.id}`,
          createdBy: session.user.name || "Staff",
        });
      }
      if (isCompleted && d.autoAddToShowroom && returnedProductG.gt(0)) {
        const perPieceWtG = returnedProductG.div(moveQty).toDecimalPlaces(4);
        const perPieceMaking = D(d.makingCost).div(moveQty).toDecimalPlaces(2);
        const perPieceStone = D(d.stoneCost).div(moveQty).toDecimalPlaces(2);
        const prodCount = await tx.product.count({ where: { companyId } });
        const code = generateDeterministicCode("ORN", jc.productionOrder.category, prodCount + 1);
        const createdProduct = await tx.product.create({
          data: {
            companyId,
            code,
            barcodeValue: code,
            name: `${jc.productionOrder.title} (Batch ${splitJobCardNo})`,
            category: jc.productionOrder.category,
            metalType: "GOLD",
            purityLabel: jc.purityLabel,
            purityPct: jc.purityPct,
            grossWeightG: perPieceWtG.toFixed(4),
            stoneWeightG: "0.0000",
            netWeightG: perPieceWtG.toFixed(4),
            makingChargeType: "FIXED",
            makingChargeVal: perPieceMaking.toFixed(2),
            stoneCharges: perPieceStone.toFixed(2),
            stockQty: moveQty,
            reorderLevel: 1,
            sourceJobCardId: splitJc.id,
            description: `Finished partial batch (${moveQty} pcs, total ${returnedProductG.toFixed(4)}g, ${perPieceWtG.toFixed(4)}g/pc) from ${splitJobCardNo}`,
            aiTags: [jc.productionOrder.category.toLowerCase(), "in-house-crafted"],
            movements: {
              create: {
                movementType: "MANUFACTURING_IN",
                qtyDelta: moveQty,
                referenceType: "JOB_CARD",
                referenceId: splitJobCardNo,
                notes: `Auto-stocked partial completion ${splitJobCardNo} (${perPieceWtG.toFixed(4)}g/pc)`,
                idempotencyKey: `mfg-in-${splitJc.id}`,
                createdBy: session.user.name || "Staff",
              },
            },
          },
        });
        finishedProductId = createdProduct.id;
        await tx.jobCard.update({ where: { id: splitJc.id }, data: { finishedProductId } });
      }

      if (variance.isAbnormal) {
        await tx.alertRecord.create({
          data: {
            companyId,
            alertType: "METAL_VARIANCE",
            severity: "CRITICAL",
            title: `STRONG GOLD LOSS ALERT: ${splitJobCardNo} (${variance.variancePct}%)`,
            message: `Split batch ${splitJobCardNo} (${moveQty} pcs) variance: ${variance.varianceFineG}g fine (Tolerance ${variance.tolerancePct}%).`,
            entityType: "JobCard",
            entityId: splitJc.id,
            actionUrl: "/manufacturing/job-cards",
            dedupeKey: `var-${splitJc.id}-${d.toStage}`,
          },
        });
      }

      await writeAuditLog(tx, {
        companyId,
        userId: session.user.id,
        action: "PARTIAL_STAGE_SPLIT",
        entityType: "JobCard",
        entityId: splitJc.id,
        summary: `Split ${moveQty}/${jc.batchQty} pcs from ${jc.jobCardNo} (${jc.currentStage}) → ${splitJobCardNo} (${d.toStage})`,
      });

      return { jobCard: jc, splitJobCard: splitJc, variance, finishedProductId };
    }

    await tx.jobCardStageLog.create({
      data: {
        jobCardId: jc.id,
        fromStage: jc.currentStage,
        toStage: d.toStage,
        workerId: session.user.id,
        karigarId: jc.karigarId,
        incomingWtG: D(d.incomingWtG).toFixed(4),
        outgoingWtG: D(d.outgoingWtG).toFixed(4),
        scrapWtG: D(d.scrapWtG).toFixed(4),
        notes: d.notes,
      },
    });

    const newScrapTotal = D(jc.recoveredScrapG).plus(D(d.scrapWtG)).toDecimalPlaces(4);
    const returnedProductG = isCompleted ? D(d.outgoingWtG) : D(jc.returnedProductG);
    const remainingGoldG = isCompleted ? D(0) : D(d.outgoingWtG);

    const variance = evaluateJobCardVariance({
      issuedFineGoldG: jc.issuedFineGoldG.toString(),
      returnedProductG: returnedProductG.toString(),
      recoveredScrapG: newScrapTotal.toString(),
      remainingGoldG: remainingGoldG.toString(),
      purityPct: jc.purityPct.toString(),
      tolerancePct,
    });

    if (d.scrapWtG > 0) {
      const scrapFine = toFineWeight(d.scrapWtG, jc.purityPct);
      await tx.scrapRecovery.create({
        data: {
          companyId,
          jobCardId: jc.id,
          karigarId: jc.karigarId,
          scrapType: `${jc.currentStage}_SCRAP`,
          grossWeightG: D(d.scrapWtG).toFixed(4),
          purityPct: jc.purityPct,
          fineWeightG: scrapFine.toFixed(4),
          recordedBy: session.user.name || "Staff",
        },
      });
      await tx.materialMovement.create({
        data: {
          companyId,
          jobCardId: jc.id,
          karigarId: jc.karigarId,
          movementType: "SCRAP_RECOVERY",
          materialName: `${jc.purityLabel} Scrap`,
          purityLabel: jc.purityLabel,
          purityPct: jc.purityPct,
          grossWeightG: D(d.scrapWtG).toFixed(4),
          fineWeightG: scrapFine.toFixed(4),
          recordedBy: session.user.name || "Staff",
        },
      });
      if (jc.karigarId) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "KARIGAR",
          karigarId: jc.karigarId,
          direction: "OUT",
          purityLabel: jc.purityLabel,
          purityPct: jc.purityPct,
          grossWeightG: d.scrapWtG,
          referenceType: "SCRAP",
          referenceId: jc.jobCardNo,
          description: `Scrap recovered at ${d.toStage} on ${jc.jobCardNo}`,
          createdBy: session.user.name || "Staff",
        });
      }
    }

    let finishedProductId = jc.finishedProductId;
    if (isCompleted) {
      if (jc.karigarId && returnedProductG.gt(0)) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "KARIGAR",
          karigarId: jc.karigarId,
          direction: "OUT",
          purityLabel: jc.purityLabel,
          purityPct: jc.purityPct,
          grossWeightG: returnedProductG,
          referenceType: "JOB_RETURN",
          referenceId: jc.jobCardNo,
          description: `Finished goods received from ${jc.jobCardNo}`,
          idempotencyKey: `jc-complete-return-${jc.id}`,
          createdBy: session.user.name || "Staff",
        });
      }

      if (d.autoAddToShowroom && !jc.finishedProductId && returnedProductG.gt(0)) {
        const unitQty = Math.max(1, jc.batchQty);
        const perPieceWtG = returnedProductG.div(unitQty).toDecimalPlaces(4);
        const perPieceMaking = D(d.makingCost).div(unitQty).toDecimalPlaces(2);
        const perPieceStone = D(d.stoneCost).div(unitQty).toDecimalPlaces(2);
        const prodCount = await tx.product.count({ where: { companyId } });
        const code = generateDeterministicCode("ORN", jc.productionOrder.category, prodCount + 1);
        const createdProduct = await tx.product.create({
          data: {
            companyId,
            code,
            barcodeValue: code,
            name: jc.productionOrder.title,
            category: jc.productionOrder.category,
            metalType: "GOLD",
            purityLabel: jc.purityLabel,
            purityPct: jc.purityPct,
            grossWeightG: perPieceWtG.toFixed(4),
            stoneWeightG: "0.0000",
            netWeightG: perPieceWtG.toFixed(4),
            makingChargeType: "FIXED",
            makingChargeVal: perPieceMaking.toFixed(2),
            stoneCharges: perPieceStone.toFixed(2),
            stockQty: jc.batchQty,
            reorderLevel: 1,
            sourceJobCardId: jc.id,
            description: `Finished from Job Card ${jc.jobCardNo} (${unitQty} pcs, total ${returnedProductG.toFixed(4)}g, ${perPieceWtG.toFixed(4)}g/pc)`,
            aiTags: [jc.productionOrder.category.toLowerCase(), "in-house-crafted"],
            movements: {
              create: {
                movementType: "MANUFACTURING_IN",
                qtyDelta: jc.batchQty,
                referenceType: "JOB_CARD",
                referenceId: jc.jobCardNo,
                notes: `Auto-stocked upon QC completion of ${jc.jobCardNo} (${perPieceWtG.toFixed(4)}g/pc)`,
                idempotencyKey: `mfg-in-${jc.id}`,
                createdBy: session.user.name || "Staff",
              },
            },
          },
        });
        finishedProductId = createdProduct.id;
      }

      await tx.productionOrder.update({
        where: { id: jc.productionOrderId },
        data: { status: "COMPLETED" },
      });
    }

    if (variance.isAbnormal) {
      await tx.alertRecord.create({
        data: {
          companyId,
          alertType: "METAL_VARIANCE",
          severity: "CRITICAL",
          title: `Metal Variance Alert: ${jc.jobCardNo} (${variance.variancePct}%)`,
          message: `Issued fine: ${variance.issuedFineG}g, Accounted fine (finished+scrap+remaining): ${variance.accountedFineG}g, Unexplained variance: ${variance.varianceFineG}g (Tolerance: ${variance.tolerancePct}%).`,
          entityType: "JobCard",
          entityId: jc.id,
          actionUrl: "/manufacturing/board",
          dedupeKey: `var-${jc.id}-${d.toStage}`,
        },
      });
    }

    const updatedJc = await tx.jobCard.update({
      where: { id: jc.id },
      data: {
        currentStage: d.toStage,
        returnedProductG: returnedProductG.toFixed(4),
        recoveredScrapG: newScrapTotal.toFixed(4),
        remainingGoldG: remainingGoldG.toFixed(4),
        varianceFineG: variance.varianceFineG,
        makingCost: D(jc.makingCost).plus(D(d.makingCost)).toFixed(2),
        stoneCost: D(jc.stoneCost).plus(D(d.stoneCost)).toFixed(2),
        completedAt: isCompleted ? new Date() : null,
        finishedProductId,
      },
    });

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "STAGE_COMPLETION",
      entityType: "JobCard",
      entityId: jc.id,
      summary: `Moved ${jc.jobCardNo} from ${jc.currentStage} to ${d.toStage} (Out: ${d.outgoingWtG}g, Scrap: ${d.scrapWtG}g)`,
    });

    return { jobCard: updatedJc, variance, finishedProductId };
  });

  return NextResponse.json(result);
}
