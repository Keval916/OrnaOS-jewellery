import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, inferPurityPercent } from "@/lib/decimal";
import { generateDocNo, generateJobCardNo } from "@/lib/utils";
import { appendMetalLedger, writeAuditLog } from "@/lib/ledger";

const schema = z.object({
  transactionType: z.string(),
  karigarName: z.string().nullable().optional(),
  weightGrams: z.number().min(0).nullable().optional(),
  accountCreditGrams: z.number().min(0).nullable().optional(),
  totalGoldGrams: z.number().min(0).nullable().optional(),
  purityLabel: z.string().nullable().optional(),
  productCategory: z.string().nullable().optional(),
  productName: z.string().nullable().optional(),
  quantity: z.number().int().min(1).nullable().optional(),
  transcript: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await getActiveSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (!session.user.aiEnabled || !hasModuleAccess(session.user, "MANUFACTURING")) {
      return NextResponse.json({ error: "Voice confirmation is not enabled for this user" }, { status: 403 });
    }
    if (!hasModuleAccess(session.user, "AI_VOICE") || !hasAiFeatureAccess(session.user, "AI_VOICE_INPUT")) {
      return NextResponse.json({ error: "AI voice input is not included in this license" }, { status: 403 });
    }
    if (!session.user.canApproveSensitive) {
      return NextResponse.json({ error: "Sensitive transaction approval is required" }, { status: 403 });
    }

    const parsed = schema.safeParse(await req.json());
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid confirmation payload." }, { status: 400 });
    }

    const companyId = session.user.companyId;
    const d = parsed.data;
    const purityLabel = d.purityLabel || "22K (916)";
    const purityPct = inferPurityPercent(purityLabel);
    const category = d.productCategory || "Ring";
    const qty = d.quantity ?? 1;

    const toKarigarG = Number(d.weightGrams || 0);
    const toAccountG = Number(d.accountCreditGrams || 0);
    const isSplit = d.transactionType === "SPLIT_GOLD_ENTRY" || (toKarigarG > 0 && toAccountG > 0);
    const isCreditOnly = d.transactionType === "COMPANY_GOLD_CREDIT" || (toKarigarG <= 0 && toAccountG > 0);

    if (toKarigarG <= 0 && toAccountG <= 0) {
      return NextResponse.json(
        { error: "Valid gold weight (>0g) is required to post this transaction." },
        { status: 400 }
      );
    }

    const allKarigars = await prisma.karigar.findMany({ where: { companyId, isActive: true } });
    const reqKarigar = (d.karigarName || "").trim().toLowerCase();
    let karigar = reqKarigar
      ? allKarigars.find((k) => {
          const kName = k.name.toLowerCase();
          const kFirst = kName.split(/\s+/)[0];
          const rFirst = reqKarigar.split(/\s+/)[0];
          return kName === reqKarigar || kName.includes(reqKarigar) || (rFirst.length >= 3 && kFirst === rFirst);
        })
      : undefined;
    if (!karigar && d.karigarName && /રમેશ|रमेश|ramesh/i.test(d.karigarName)) {
      karigar = allKarigars.find((k) => /ramesh/i.test(k.name));
    }
    if (!karigar && d.karigarName && /મહેશ|महेश|mahesh/i.test(d.karigarName)) {
      karigar = allKarigars.find((k) => /mahesh/i.test(k.name));
    }
    if (toKarigarG > 0 && !karigar) {
      return NextResponse.json(
        {
          error: reqKarigar
            ? `Karigar "${d.karigarName}" not found in active workshop directory. Please add the karigar first or choose an existing karigar.`
            : "Please specify which karigar should receive this gold before confirming.",
        },
        { status: reqKarigar ? 404 : 400 }
      );
    }

    const result = await prisma.$transaction(async (tx) => {
      let orderNo: string | null = null;
      let jobCardNo: string | null = null;
      let accountRef: string | null = null;
      let accountLedgerEntryId: string | null = null;

      // 1. Issue gold to karigar (single or split)
      if (toKarigarG > 0) {
        const poCount = await tx.productionOrder.count({ where: { companyId } });
        orderNo = generateDocNo("PO", poCount + 1);
        const title = `${qty}x ${purityLabel} ${d.productName || category}`;
        const dueDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);

        const po = await tx.productionOrder.create({
          data: {
            companyId,
            orderNo,
            title,
            category,
            purityLabel,
            purityPct: purityPct.toFixed(4),
            quantity: qty,
            targetPieceWtG: D(toKarigarG).div(qty).toFixed(4),
            totalGoldReqG: D(toKarigarG).toFixed(4),
            dueDate,
            status: "IN_PROGRESS",
            planningNotes: `Voice entry: ${d.transcript || ""}`,
            createdBy: session.user.name || "Voice AI",
          },
        });

        const jcCount = await tx.jobCard.count({ where: { companyId } });
        jobCardNo = generateJobCardNo(jcCount + 1);
        const fineG = D(toKarigarG).mul(purityPct).div(100).toDecimalPlaces(4);

        const jc = await tx.jobCard.create({
          data: {
            companyId,
            jobCardNo,
            barcodeValue: jobCardNo,
            productionOrderId: po.id,
            karigarId: karigar?.id ?? null,
            assignedById: session.user.id,
            batchQty: qty,
            purityLabel,
            purityPct: purityPct.toFixed(4),
            currentStage: "CASTING",
            issuedGoldG: D(toKarigarG).toFixed(4),
            issuedFineGoldG: fineG.toFixed(4),
            remainingGoldG: D(toKarigarG).toFixed(4),
            dueDate,
            notes: `Voice entry confirmed by ${session.user.name}`,
          },
        });

        await tx.materialMovement.create({
          data: {
            companyId,
            jobCardId: jc.id,
            karigarId: karigar?.id ?? null,
            movementType: "ISSUE_GOLD",
            materialName: `${purityLabel} Gold`,
            purityLabel,
            purityPct: purityPct.toFixed(4),
            grossWeightG: D(toKarigarG).toFixed(4),
            fineWeightG: fineG.toFixed(4),
            idempotencyKey: `voice-jc-${jc.id}`,
            recordedBy: session.user.name || "Staff",
            notes: d.transcript,
          },
        });

        if (karigar) {
          await appendMetalLedger(tx, {
            companyId,
            accountScope: "KARIGAR",
            karigarId: karigar.id,
            direction: "IN",
            purityLabel,
            purityPct,
            grossWeightG: toKarigarG,
            referenceType: isSplit ? "VOICE_SPLIT_ISSUE" : "JOB_ISSUE",
            referenceId: jobCardNo,
            description: `Voice Entry${isSplit ? " (Split)" : ""}: Issued ${toKarigarG}g ${purityLabel} for ${title}`,
            idempotencyKey: `voice-ledger-${jc.id}`,
            createdBy: session.user.name || "Staff",
          });
        }

        await writeAuditLog(tx, {
          companyId,
          userId: session.user.id,
          action: isSplit ? "VOICE_SPLIT_KARIGAR_ISSUE" : "VOICE_ENTRY_CONFIRMED",
          entityType: "JobCard",
          entityId: jc.id,
          summary: `Issued ${toKarigarG}g ${purityLabel} to ${karigar?.name ?? "Workshop"} -> ${jobCardNo}`,
        });
      }

      // 2. Credit gold to our Company Raw Vault Account (split or credit-only)
      if (toAccountG > 0) {
        accountRef = `VAULT-VC-${Date.now().toString().slice(-6)}`;
        const vaultEntry = await appendMetalLedger(tx, {
          companyId,
          accountScope: "RAW_VAULT",
          direction: "IN",
          purityLabel,
          purityPct,
          grossWeightG: toAccountG,
          referenceType: isSplit ? "VOICE_SPLIT_CREDIT" : "VOICE_VAULT_CREDIT",
          referenceId: accountRef,
          description: `Voice Entry${isSplit ? " (Split)" : ""}: Credited ${toAccountG}g ${purityLabel} to company account. ${d.transcript || ""}`.trim(),
          idempotencyKey: `voice-vault-${accountRef}`,
          createdBy: session.user.name || "Staff",
        });
        accountLedgerEntryId = vaultEntry.id;

        await writeAuditLog(tx, {
          companyId,
          userId: session.user.id,
          action: isSplit ? "VOICE_SPLIT_VAULT_CREDIT" : "VOICE_VAULT_CREDIT",
          entityType: "MetalLedgerEntry",
          entityId: vaultEntry.id,
          summary: `Credited ${toAccountG}g ${purityLabel} to company RAW_VAULT account (${accountRef})`,
        });
      }

      return {
        orderNo,
        jobCardNo,
        accountRef,
        accountLedgerEntryId,
        karigarName: karigar?.name ?? null,
        issuedToKarigarG: toKarigarG,
        creditedToAccountG: toAccountG,
        isSplit,
        isCreditOnly,
      };
    });

    const message = result.isSplit
      ? `Split completed: Issued ${toKarigarG}g to ${result.karigarName} (${result.jobCardNo}) & credited ${toAccountG}g to company account (${result.accountRef}).`
      : result.isCreditOnly
      ? `Credited ${toAccountG}g ${purityLabel} to company gold account (${result.accountRef}).`
      : `Created ${result.jobCardNo} (${result.orderNo}) & updated ${result.karigarName} gold ledger.`;

    return NextResponse.json({ ok: true, message, ...result });
  } catch (err) {
    console.error("Voice confirm error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to post confirmed entry" },
      { status: 500 }
    );
  }
}
