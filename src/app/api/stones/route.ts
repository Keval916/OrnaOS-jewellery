import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { writeAuditLog, appendFinancialLedger } from "@/lib/ledger";
import { calculateWeightedAverageCost } from "@/lib/stones/calculations";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING") && !hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "INVENTORY")) {
    return NextResponse.json({ error: "Stone Store access requires Inventory, Showroom, or Manufacturing module" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const statusFilter = searchParams.get("status") || "";
  const companyId = session.user.companyId;

  const [stones, movements] = await Promise.all([
    prisma.stone.findMany({
      where: {
        companyId,
        ...(statusFilter && statusFilter !== "ALL" ? { status: statusFilter as never } : {}),
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    }),
    prisma.stoneMovement.findMany({
      where: { companyId },
      include: { stone: { select: { stockNo: true, certificateNo: true, carat: true, shape: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  // Exact Decimal.js Summary + Weighted Average Cost
  let totalCarat = D(0);
  let totalCostINR = D(0);
  const statusCounts: Record<string, number> = {
    IN_STOCK: 0,
    ON_MEMO: 0,
    WITH_KARIGAR: 0,
    SET: 0,
    RETURNED: 0,
    SOLD: 0,
    LOST: 0,
  };

  for (const s of stones) {
    statusCounts[s.status] = (statusCounts[s.status] ?? 0) + 1;
    if (s.status === "IN_STOCK" || s.status === "ON_MEMO" || s.status === "WITH_KARIGAR") {
      totalCarat = totalCarat.plus(D(s.carat));
      totalCostINR = totalCostINR.plus(D(s.costINR));
    }
  }

  const missingReport = stones
    .filter((s) => s.status === "LOST")
    .map((s) => ({
      stoneId: s.id,
      stockNo: s.stockNo,
      certificateNo: s.certificateNo,
      carat: s.carat.toString(),
      shape: s.shape,
      karigarName: s.karigarName || "Unknown",
      jobCardNo: s.jobCardNo || "—",
      costINR: s.costINR.toString(),
    }));

  return NextResponse.json({
    stones,
    movements,
    missingReport,
    summary: {
      totalStones: stones.length,
      statusCounts,
      activeCarat: totalCarat.toFixed(4),
      activeCostINR: totalCostINR.toFixed(2),
      weightedAvgCostPerCarat: calculateWeightedAverageCost(totalCostINR, totalCarat),
    },
  });
}

const stoneActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("INWARD"),
    stockNo: z.string().min(2).max(60).optional(),
    certificateNo: z.string().max(80).optional(),
    lab: z.string().max(30).default("IGI"),
    lotNo: z.string().max(60).optional(),
    branchName: z.string().max(80).default("Stone Store"),
    stoneType: z.string().max(50).default("Diamond"),
    shape: z.string().max(40).default("Round"),
    carat: z.number().positive(),
    colour: z.string().max(20).optional(),
    clarity: z.string().max(20).optional(),
    cut: z.string().max(30).optional(),
    designStyles: z.array(z.string()).default([]),
    costINR: z.number().min(0).default(0),
    sellingPriceINR: z.number().min(0).default(0),
    ownership: z.enum(["OWNED", "MEMO", "CUSTOMER"]).default("OWNED"),
    supplierName: z.string().max(120).optional(),
    notes: z.string().max(400).optional(),
  }),
  z.object({
    action: z.literal("ISSUE_TO_JOB"),
    stoneId: z.string().min(1),
    jobCardId: z.string().optional(),
    jobCardNo: z.string().min(1),
    karigarId: z.string().optional(),
    karigarName: z.string().min(1),
    notes: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("RETURN_FROM_JOB"),
    stoneId: z.string().min(1),
    notes: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("MARK_SET"),
    stoneId: z.string().min(1),
    productId: z.string().optional(),
    notes: z.string().max(300).optional(),
  }),
  z.object({
    action: z.literal("MARK_LOST"),
    stoneId: z.string().min(1),
    notes: z.string().min(2).max(300),
  }),
  z.object({
    action: z.literal("RETURN_TO_SUPPLIER"),
    stoneId: z.string().min(1),
    debitAmountINR: z.number().min(0).default(0),
    notes: z.string().max(300).optional(),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "MANUFACTURING") && !hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "INVENTORY")) {
    return NextResponse.json({ error: "Stone Store access denied" }, { status: 403 });
  }

  const parsed = stoneActionSchema.safeParse(await req.json());
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const actor = session.user.name || session.user.email || "Staff";
  const d = parsed.data;

  try {
    if (d.action === "INWARD") {
      const count = await prisma.stone.count({ where: { companyId } });
      const stockNo = d.stockNo?.trim() || `STN-${String(count + 1).padStart(5, "0")}`;
      const initialStatus = d.ownership === "MEMO" ? "ON_MEMO" : "IN_STOCK";
      const movementType =
        d.ownership === "MEMO" ? "MEMO_IN" : d.ownership === "CUSTOMER" ? "CUSTOMER_IN" : "PURCHASE_IN";

      const created = await prisma.$transaction(async (tx) => {
        const stone = await tx.stone.create({
          data: {
            companyId,
            stockNo,
            certificateNo: d.certificateNo || null,
            lab: d.lab,
            lotNo: d.lotNo || null,
            branchName: d.branchName,
            stoneType: d.stoneType,
            shape: d.shape,
            carat: D(d.carat).toFixed(4),
            colour: d.colour || null,
            clarity: d.clarity || null,
            cut: d.cut || null,
            designStyles: d.designStyles,
            costINR: D(d.costINR).toFixed(2),
            sellingPriceINR: D(d.sellingPriceINR).toFixed(2),
            ownership: d.ownership,
            status: initialStatus,
            supplierName: d.supplierName || null,
            notes: d.notes || null,
            createdBy: actor,
          },
        });

        await tx.stoneMovement.create({
          data: {
            companyId,
            stoneId: stone.id,
            movementType,
            fromStatus: null,
            toStatus: initialStatus,
            referenceType: "INWARD",
            referenceId: stockNo,
            notes: d.notes || `Inward (${d.ownership}): ${d.carat} ct ${d.shape}`,
            createdBy: actor,
          },
        });

        if (d.ownership === "OWNED" && d.costINR > 0) {
          const vNo = `VCH-STN-${Date.now().toString().slice(-6)}`;
          await tx.ornaVoucher.create({
            data: {
              companyId,
              voucherNo: vNo,
              voucherType: "PURCHASE",
              sourceType: "STONE_INWARD",
              sourceId: stone.id,
              partyName: d.supplierName || "Stone Supplier",
              amountINR: D(d.costINR).toFixed(2),
              stoneCarat: D(d.carat).toFixed(4),
              narration: `Auto voucher for stone ${stockNo} (${d.carat}ct ${d.shape}${d.certificateNo ? ` Cert:${d.certificateNo}` : ""})`,
            },
          });
        }

        await writeAuditLog(tx, {
          companyId,
          userId: session.user.id,
          action: "STONE_INWARD",
          entityType: "Stone",
          entityId: stone.id,
          summary: `Added stone ${stockNo} (${d.carat}ct ${d.shape}, ${d.ownership})`,
        });

        return stone;
      });

      return NextResponse.json({ ok: true, stone: created }, { status: 201 });
    }

    const stone = await prisma.stone.findFirst({ where: { id: d.stoneId, companyId } });
    if (!stone) return NextResponse.json({ error: "Stone not found" }, { status: 404 });

    if (d.action === "ISSUE_TO_JOB") {
      if (stone.status !== "IN_STOCK" && stone.status !== "ON_MEMO") {
        return NextResponse.json({ error: `Stone ${stone.stockNo} is currently ${stone.status} and cannot be issued.` }, { status: 400 });
      }
      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.stone.update({
          where: { id: stone.id },
          data: {
            status: "WITH_KARIGAR",
            jobCardId: d.jobCardId || null,
            jobCardNo: d.jobCardNo,
            karigarId: d.karigarId || null,
            karigarName: d.karigarName,
            holdCustomerName: null,
            holdCustomerPhone: null,
            holdExpiresAt: null,
          },
        });
        await tx.stoneMovement.create({
          data: {
            companyId,
            stoneId: stone.id,
            movementType: "ISSUE_TO_JOB",
            fromStatus: stone.status,
            toStatus: "WITH_KARIGAR",
            referenceType: "JOB_CARD",
            referenceId: d.jobCardNo,
            karigarName: d.karigarName,
            notes: d.notes || `Issued to ${d.karigarName} for ${d.jobCardNo}`,
            createdBy: actor,
          },
        });
        return s;
      });
      return NextResponse.json({ ok: true, stone: updated });
    }

    if (d.action === "RETURN_FROM_JOB") {
      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.stone.update({
          where: { id: stone.id },
          data: { status: "IN_STOCK", jobCardId: null, jobCardNo: null, karigarId: null, karigarName: null },
        });
        await tx.stoneMovement.create({
          data: {
            companyId,
            stoneId: stone.id,
            movementType: "RETURN_FROM_JOB",
            fromStatus: stone.status,
            toStatus: "IN_STOCK",
            referenceType: "JOB_CARD",
            referenceId: stone.jobCardNo || undefined,
            karigarName: stone.karigarName || undefined,
            notes: d.notes || "Unused stone returned from job",
            createdBy: actor,
          },
        });
        return s;
      });
      return NextResponse.json({ ok: true, stone: updated });
    }

    if (d.action === "MARK_SET") {
      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.stone.update({
          where: { id: stone.id },
          data: { status: "SET", productId: d.productId || null },
        });
        await tx.stoneMovement.create({
          data: {
            companyId,
            stoneId: stone.id,
            movementType: "SET_IN_JEWELLERY",
            fromStatus: stone.status,
            toStatus: "SET",
            referenceType: "JOB_CARD",
            referenceId: stone.jobCardNo || undefined,
            karigarName: stone.karigarName || undefined,
            notes: d.notes || "Stone set in finished jewellery",
            createdBy: actor,
          },
        });
        return s;
      });
      return NextResponse.json({ ok: true, stone: updated });
    }

    if (d.action === "MARK_LOST") {
      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.stone.update({ where: { id: stone.id }, data: { status: "LOST" } });
        await tx.stoneMovement.create({
          data: {
            companyId,
            stoneId: stone.id,
            movementType: "MARK_LOST",
            fromStatus: stone.status,
            toStatus: "LOST",
            referenceType: "MISSING_REPORT",
            referenceId: stone.jobCardNo || stone.stockNo,
            karigarName: stone.karigarName || "Unknown",
            notes: d.notes,
            createdBy: actor,
          },
        });
        await tx.alertRecord.create({
          data: {
            companyId,
            alertType: "STONE_MISSING",
            severity: "CRITICAL",
            title: `Missing Stone: ${stone.stockNo} (${stone.carat}ct)`,
            message: `Stone marked LOST while assigned to ${stone.karigarName || "Unknown"} (${stone.jobCardNo || "no job card"}). Reason: ${d.notes}`,
            entityType: "Stone",
            entityId: stone.id,
            actionUrl: "/stones",
          },
        });
        return s;
      });
      return NextResponse.json({ ok: true, stone: updated });
    }

    if (d.action === "RETURN_TO_SUPPLIER") {
      const debit = d.debitAmountINR > 0 ? D(d.debitAmountINR) : D(stone.costINR);
      const vNo = `DN-STN-${Date.now().toString().slice(-6)}`;
      const updated = await prisma.$transaction(async (tx) => {
        const s = await tx.stone.update({
          where: { id: stone.id },
          data: { status: "RETURNED", holdCustomerName: null, holdExpiresAt: null },
        });
        await tx.stoneMovement.create({
          data: {
            companyId,
            stoneId: stone.id,
            movementType: "RETURN_TO_SUPPLIER",
            fromStatus: stone.status,
            toStatus: "RETURNED",
            referenceType: "DEBIT_NOTE",
            referenceId: vNo,
            debitAmount: debit.toFixed(2),
            notes: d.notes || `Returned to wholesaler ${stone.supplierName || ""} — Debit Note ${vNo}`,
            createdBy: actor,
          },
        });
        await tx.ornaVoucher.create({
          data: {
            companyId,
            voucherNo: vNo,
            voucherType: "DEBIT_NOTE",
            sourceType: "STONE_RETURN",
            sourceId: stone.id,
            partyName: stone.supplierName || "Wholesaler",
            amountINR: debit.toFixed(2),
            stoneCarat: D(stone.carat).toFixed(4),
            narration: `Debit note for returned stone ${stone.stockNo} (${stone.carat}ct ${stone.shape})`,
          },
        });
        if (debit.gt(0)) {
          await appendFinancialLedger(tx, {
            companyId,
            accountName: "PAYABLE",
            direction: "IN",
            amount: debit,
            referenceType: "DEBIT_NOTE",
            referenceId: vNo,
            description: `Wholesaler debit note for returned stone ${stone.stockNo}`,
            idempotencyKey: `stone-dn-${vNo}`,
            createdBy: actor,
          });
        }
        return s;
      });
      return NextResponse.json({ ok: true, stone: updated, debitNoteNo: vNo });
    }

    return NextResponse.json({ error: "Unsupported action" }, { status: 400 });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Stone operation failed" }, { status: 500 });
  }
}
