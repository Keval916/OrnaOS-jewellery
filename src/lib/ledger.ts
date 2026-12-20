import { prisma } from "@/lib/prisma";
import { D, toFineWeight, type NumericInput } from "@/lib/decimal";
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
  if (params.idempotencyKey) {
    const existing = await tx.metalLedgerEntry.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });
    if (existing) return existing;
  }

  const gross = D(params.grossWeightG).toDecimalPlaces(4);
  const fine = toFineWeight(gross, params.purityPct);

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
    const karigar = await tx.karigar.findFirst({ where: { id: params.karigarId, companyId: params.companyId } });
    if (karigar) {
      const nextBal = D(karigar.goldBalanceFineG).plus(delta).toDecimalPlaces(4);
      await tx.karigar.update({
        where: { id: karigar.id },
        data: { goldBalanceFineG: nextBal.toFixed(4) },
      });
    }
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
  if (params.idempotencyKey) {
    const existing = await tx.financialLedgerEntry.findUnique({
      where: { idempotencyKey: params.idempotencyKey },
    });
    if (existing) return existing;
  }

  return tx.financialLedgerEntry.create({
    data: {
      companyId: params.companyId,
      accountName: params.accountName,
      direction: params.direction,
      amount: D(params.amount).toDecimalPlaces(2).toFixed(2),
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
