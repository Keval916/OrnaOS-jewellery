import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, inferPurityPercent } from "@/lib/decimal";
import { generateDeterministicCode, generateDocNo } from "@/lib/utils";
import { appendFinancialLedger, appendMetalLedger, writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const [purchases, scannedDocs] = await Promise.all([
    prisma.purchaseEntry.findMany({
      where: { companyId: session.user.companyId },
      include: { supplier: true, items: true },
      orderBy: { billDate: "desc" },
      take: 60,
    }),
    prisma.scannedDocument.findMany({
      where: { companyId: session.user.companyId },
      orderBy: { createdAt: "desc" },
      take: 25,
    }),
  ]);

  return NextResponse.json({ purchases, scannedDocs });
}

const createPurchaseSchema = z.object({
  supplierId: z.string(),
  supplierBillNo: z.string().optional(),
  gstAmount: z.number().min(0).default(0),
  paidAmount: z.number().min(0).default(0),
  sourceDocId: z.string().optional(),
  addToCatalogue: z.boolean().default(true),
  notes: z.string().optional(),
  items: z.array(
    z.object({
      itemName: z.string().min(2),
      category: z.string().min(2),
      purityLabel: z.string().min(2),
      netWeightG: z.number().positive(),
      qty: z.number().int().min(1).default(1),
      ratePerGram: z.number().positive(),
      makingCharge: z.number().min(0).default(0),
    })
  ),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const parsed = createPurchaseSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;
  const supplier = await prisma.supplier.findFirst({ where: { id: d.supplierId, companyId }, select: { id: true } });
  if (!supplier) return NextResponse.json({ error: "Supplier not found" }, { status: 404 });
  if (d.sourceDocId) {
    const sourceDoc = await prisma.scannedDocument.findFirst({ where: { id: d.sourceDocId, companyId }, select: { id: true } });
    if (!sourceDoc) return NextResponse.json({ error: "Scanned document not found" }, { status: 404 });
  }

  let purchase;
  try {
    purchase = await prisma.$transaction(async (tx) => {
    const count = await tx.purchaseEntry.count({ where: { companyId } });
    const purchaseNo = generateDocNo("PUR", count + 1);

    let subtotal = D(0);
    const itemsToCreate: Array<{
      productId?: string;
      itemName: string;
      category: string;
      purityLabel: string;
      purityPct: string;
      netWeightG: string;
      qty: number;
      ratePerGram: string;
      makingCharge: string;
      lineTotal: string;
    }> = [];

    let prodCount = await tx.product.count({ where: { companyId } });

    for (const it of d.items) {
      const purityPct = inferPurityPercent(it.purityLabel);
      const lineTotal = D(it.netWeightG)
        .mul(it.ratePerGram)
        .plus(D(it.makingCharge))
        .mul(it.qty)
        .toDecimalPlaces(2);
      subtotal = subtotal.plus(lineTotal);

      let productId: string | undefined;
      if (d.addToCatalogue) {
        prodCount += 1;
        const code = generateDeterministicCode("ORN", it.category, prodCount);
        const inferredMetalType = /silver|925|999\s*silver/i.test(it.purityLabel)
          ? "SILVER"
          : /platinum/i.test(it.purityLabel)
            ? "PLATINUM"
            : "GOLD";
        const createdProd = await tx.product.create({
          data: {
            companyId,
            code,
            barcodeValue: code,
            name: it.itemName,
            category: it.category,
            metalType: inferredMetalType,
            purityLabel: it.purityLabel,
            purityPct: purityPct.toFixed(4),
            grossWeightG: D(it.netWeightG).toFixed(4),
            stoneWeightG: "0.0000",
            netWeightG: D(it.netWeightG).toFixed(4),
            makingChargeType: D(it.makingCharge).gt(0) ? "FIXED" : "PER_GRAM",
            makingChargeVal: D(it.makingCharge).gt(0) ? D(it.makingCharge).toFixed(2) : "0.00",
            stockQty: it.qty,
            reorderLevel: 1,
            movements: {
              create: {
                movementType: "PURCHASE",
                qtyDelta: it.qty,
                referenceType: "PURCHASE",
                referenceId: purchaseNo,
                notes: `Purchased via ${purchaseNo}`,
                createdBy: session.user.name || "Staff",
              },
            },
          },
        });
        productId = createdProd.id;
      }

      itemsToCreate.push({
        productId,
        itemName: it.itemName,
        category: it.category,
        purityLabel: it.purityLabel,
        purityPct: purityPct.toFixed(4),
        netWeightG: D(it.netWeightG).toFixed(4),
        qty: it.qty,
        ratePerGram: D(it.ratePerGram).toFixed(2),
        makingCharge: D(it.makingCharge).toFixed(2),
        lineTotal: lineTotal.toFixed(2),
      });
    }

    const gst = D(d.gstAmount).toDecimalPlaces(2);
    if (gst.gt(subtotal)) {
      throw new Error(`GST amount ₹${gst.toFixed(2)} cannot exceed purchase subtotal ₹${subtotal.toFixed(2)}.`);
    }
    const totalAmount = subtotal.plus(gst).toDecimalPlaces(2);
    const paid = D(d.paidAmount).toDecimalPlaces(2);
    if (paid.gt(totalAmount)) {
      throw new Error(`Paid amount ₹${paid.toFixed(2)} cannot exceed total purchase bill ₹${totalAmount.toFixed(2)}.`);
    }

    const created = await tx.purchaseEntry.create({
      data: {
        companyId,
        purchaseNo,
        supplierId: d.supplierId,
        supplierBillNo: d.supplierBillNo,
        subtotal: subtotal.toFixed(2),
        gstAmount: gst.toFixed(2),
        totalAmount: totalAmount.toFixed(2),
        paidAmount: paid.toFixed(2),
        sourceDocId: d.sourceDocId,
        notes: d.notes,
        createdBy: session.user.name || "Staff",
        items: { create: itemsToCreate },
      },
      include: { items: true, supplier: true },
    });

    if (d.sourceDocId) {
      await tx.scannedDocument.update({
        where: { id: d.sourceDocId },
        data: { status: "POSTED" },
      });
    }

    for (const [idx, it] of itemsToCreate.entries()) {
      await appendMetalLedger(tx, {
        companyId,
        accountScope: "SHOWROOM_STOCK",
        direction: "IN",
        purityLabel: it.purityLabel,
        purityPct: it.purityPct,
        grossWeightG: D(it.netWeightG).mul(it.qty),
        referenceType: "PURCHASE",
        referenceId: created.id,
        description: `Purchase ${purchaseNo}: ${it.itemName}`,
        idempotencyKey: `pur-metal-${created.id}-${idx}`,
        createdBy: session.user.name || "Staff",
      });
    }

    if (paid.gt(0)) {
      await appendFinancialLedger(tx, {
        companyId,
        accountName: "BANK",
        direction: "OUT",
        amount: paid,
        paymentMode: "BANK_TRANSFER",
        referenceType: "PURCHASE",
        referenceId: created.id,
        description: `Purchase payout ${purchaseNo}`,
        idempotencyKey: `pur-fin-${created.id}`,
        createdBy: session.user.name || "Staff",
      });
    }

    const unpaid = totalAmount.minus(paid);
    if (unpaid.gt(0)) {
      await tx.supplier.update({
        where: { id: d.supplierId },
        data: { balancePayable: { increment: Number(unpaid.toFixed(2)) } },
      });
    }

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "CREATE_PURCHASE",
      entityType: "PurchaseEntry",
      entityId: created.id,
      summary: `Recorded purchase ${purchaseNo} for INR ${totalAmount.toFixed(2)}`,
    });

    return created;
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save purchase entry" },
      { status: 400 }
    );
  }

  return NextResponse.json({ purchase });
}
