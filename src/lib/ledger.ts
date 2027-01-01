import { prisma } from "@/lib/prisma";
import { D, toFineWeight, type NumericInput } from "@/lib/decimal";
import { idempotencyPayloadMatches } from "@/lib/mission-safety";
import { redactSensitiveData } from "@/lib/security";
import type { LedgerDirection, MetalType, Prisma } from "@prisma/client";

type Tx = Prisma.TransactionClient;

export async function writeAuditLog(
  tx: Tx | typeof prisma,
  params: {
    companyId: string;
    userId?: string;
    action: string;
    entityType: string;
    entityId: string;
    summary: string;
    metadata?: Record<string, unknown>;
  }
) {
  return tx.auditLog.create({
    data: {
      companyId: params.companyId,
      userId: params.userId,
      action: params.action,
      entityType: params.entityType,
      entityId: params.entityId,
      summary: params.summary,
      metadata: redactSensitiveData(params.metadata ?? {}) as Prisma.InputJsonValue,
    },
  });
}

/**
 * Append-only Metal Ledger writer with deterministic fine-metal normalization
 * and automatic Karigar cached balance update inside the same transaction.
 */
export async function appendMetalLedger(
  tx: Tx,
  params: {
    companyId: string;
    accountScope: "SHOWROOM_STOCK" | "RAW_VAULT" | "KARIGAR" | "OLD_GOLD" | "SCRAP";
    karigarId?: string;
    metalType?: MetalType;
    direction: LedgerDirection;
    purityLabel: string;
    purityPct: NumericInput;
    grossWeightG: NumericInput;
    referenceType: string;
    referenceId: string;
    description: string;
    reversalOfId?: string;
    idempotencyKey?: string;
    createdBy: string;
  }
) {
  const gross = D(params.grossWeightG).toDecimalPlaces(4);
  const purity = D(params.purityPct).toDecimalPlaces(4);
  if (!gross.isFinite() || gross.lt(0) || !purity.isFinite() || purity.lt(0) || purity.gt(100)) {
    throw new Error("Invalid metal weight or purity");
  }
  const fine = toFineWeight(gross, purity);
  if (params.idempotencyKey) {
    const existing = await tx.metalLedgerEntry.findUnique({ where: { idempotencyKey: params.idempotencyKey } });
    if (existing) {
      if (!idempotencyPayloadMatches(
        [existing.companyId, existing.accountScope, existing.karigarId, existing.metalType, existing.direction, existing.purityLabel, existing.purityPct.toFixed(4), existing.grossWeightG.toFixed(4), existing.referenceType, existing.referenceId, existing.reversalOfId],
        [params.companyId, params.accountScope, params.karigarId ?? null, params.metalType ?? "GOLD", params.direction, params.purityLabel, purity.toFixed(4), gross.toFixed(4), params.referenceType, params.referenceId, params.reversalOfId ?? null]
      )) throw new Error("Ledger idempotency conflict");
      return existing;
    }
  }
  if (params.accountScope === "KARIGAR") {
    if (!params.karigarId || !await tx.karigar.findFirst({ where: { id: params.karigarId, companyId: params.companyId }, select: { id: true } })) {
      throw new Error("Invalid karigar ledger account");
    }
  } else if (params.karigarId) {
    if (!await tx.karigar.findFirst({ where: { id: params.karigarId, companyId: params.companyId }, select: { id: true } })) throw new Error("Invalid karigar ledger reference");
  }
  const entry = await tx.metalLedgerEntry.create({
    data: {
      companyId: params.companyId,
      accountScope: params.accountScope,
      karigarId: params.karigarId,
      metalType: params.metalType ?? "GOLD",
      direction: params.direction,
      purityLabel: params.purityLabel,
      purityPct: D(params.purityPct).toFixed(4),
      grossWeightG: gross.toFixed(4),
      fineWeightG: fine.toFixed(4),
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      description: params.description,
      reversalOfId: params.reversalOfId,
      idempotencyKey: params.idempotencyKey,
      createdBy: params.createdBy,
    },
  });

  if (params.karigarId && params.accountScope === "KARIGAR") {
    const delta = params.direction === "IN" ? fine : fine.negated();
    const changed = await tx.karigar.updateMany({
      where: { id: params.karigarId, companyId: params.companyId },
      data: { goldBalanceFineG: { increment: delta.toFixed(4) } },
    });
    if (changed.count !== 1) throw new Error("Karigar ledger account unavailable");
  }

  return entry;
}

/**
 * Append-only Financial Ledger writer with idempotency protection.
 */
export async function appendFinancialLedger(
  tx: Tx,
  params: {
    companyId: string;
    accountName: string;
    direction: LedgerDirection;
    amount: NumericInput;
    paymentMode?: string;
    referenceType: string;
    referenceId: string;
    description: string;
    reversalOfId?: string;
    idempotencyKey?: string;
    createdBy: string;
  }
) {
  const amount = D(params.amount).toDecimalPlaces(2);
  if (!amount.isFinite() || amount.lt(0)) throw new Error("Invalid financial amount");
  if (params.idempotencyKey) {
    const existing = await tx.financialLedgerEntry.findUnique({ where: { idempotencyKey: params.idempotencyKey } });
    if (existing) {
      if (!idempotencyPayloadMatches(
        [existing.companyId, existing.accountName, existing.direction, existing.amount.toFixed(2), existing.paymentMode, existing.referenceType, existing.referenceId, existing.reversalOfId],
        [params.companyId, params.accountName, params.direction, amount.toFixed(2), params.paymentMode ?? null, params.referenceType, params.referenceId, params.reversalOfId ?? null]
      )) throw new Error("Ledger idempotency conflict");
      return existing;
    }
  }
  return tx.financialLedgerEntry.create({
    data: {
      companyId: params.companyId,
      accountName: params.accountName,
      direction: params.direction,
      amount: amount.toFixed(2),
      paymentMode: params.paymentMode,
      referenceType: params.referenceType,
      referenceId: params.referenceId,
      description: params.description,
      reversalOfId: params.reversalOfId,
      idempotencyKey: params.idempotencyKey,
      createdBy: params.createdBy,
    },
  });
}
