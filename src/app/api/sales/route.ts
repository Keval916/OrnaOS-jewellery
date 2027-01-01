import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, toFineWeight } from "@/lib/decimal";
import { computeInvoiceTotals, customerPriceRuleFrom, priceLine, resolveGstPct, type CustomerPriceRule, type LinePriceResult } from "@/lib/pricing/engine";
import { generateDocNo } from "@/lib/utils";
import { appendFinancialLedger, appendMetalLedger, writeAuditLog } from "@/lib/ledger";
import { Prisma } from "@prisma/client";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role === "KARIGAR") {
    return NextResponse.json({ error: "Forbidden: Karigar accounts cannot access sales invoices" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const [invoices, returns] = await Promise.all([
    prisma.saleInvoice.findMany({
      where: { companyId },
      include: { customer: true, items: true },
      orderBy: { soldAt: "desc" },
      take: 100,
    }),
    prisma.salesReturn.findMany({
      where: { companyId },
      include: { saleInvoice: { select: { invoiceNo: true } } },
      orderBy: { returnedAt: "desc" },
      take: 50,
    }),
  ]);

  return NextResponse.json({ invoices, returns });
}

const createSaleSchema = z.object({
  action: z.enum(["CREATE_SALE", "CREATE_RETURN"]).default("CREATE_SALE"),
  customerId: z.string().optional().nullable(),
  paymentMode: z.enum(["CASH", "UPI", "CARD", "BANK_TRANSFER", "SPLIT"]).default("UPI"),
  discountAmount: z.number().min(0).default(0),
  paidAmount: z.number().min(0),
  notes: z.string().optional(),
  items: z
    .array(
      z.object({
        productId: z.string(),
        qty: z.number().int().min(1).default(1),
        ratePerGram: z.number().positive(),
      })
    )
    .optional(),
  oldGold: z
    .object({
      itemDescription: z.string().min(2),
      grossWeightG: z.number().positive(),
      meltedPurityPct: z.number().positive().max(100),
      deductionPct: z.number().min(0).max(20).default(2),
      ratePerGram24k: z.number().positive(),
    })
    .optional()
    .nullable(),
  walletRedemption: z.object({ fineGrams: z.number().positive().max(100000), waiveMakingCharges: z.boolean().default(false) }).optional().nullable(),
  returnData: z
    .object({
      saleInvoiceId: z.string(),
      productId: z.string().optional(),
      reason: z.string().min(2),
      refundAmount: z.number().positive(),
      refundMode: z.enum(["CASH", "BANK_TRANSFER", "CREDIT_NOTE"]).default("CASH"),
      restock: z.boolean().default(true),
    })
    .optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role === "KARIGAR") {
    return NextResponse.json({ error: "Forbidden: Karigar accounts cannot access sales invoices" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }

  const parsed = createSaleSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "CREATE_RETURN" && d.returnData) {
    const canApprove =
      ["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role) || session.user.canApproveSensitive;
    if (!canApprove) {
      const comp = await prisma.company.findUnique({
        where: { id: companyId },
        select: { maxReturnWithoutApproval: true },
      });
      const limit = D(comp?.maxReturnWithoutApproval ?? 10000);
      if (D(d.returnData.refundAmount).gt(limit)) {
        const reqRow = await prisma.approvalRequest.create({
          data: {
            companyId,
            requestType: "RETURN",
            entityId: d.returnData.saleInvoiceId,
            referenceLabel: `Return ₹${D(d.returnData.refundAmount).toFixed(2)}`,
            requestedAmount: D(d.returnData.refundAmount).toFixed(2),
            reason: d.returnData.reason,
            requestedById: session.user.id,
            requestedByName: session.user.name || "Staff",
          },
        });
        return NextResponse.json(
          {
            error: `Refund ₹${D(d.returnData.refundAmount).toFixed(2)} exceeds your approval limit (₹${limit.toFixed(2)}). Approval request #${reqRow.id.slice(-5)} sent to Manager/Owner.`,
            approvalRequired: true,
          },
          { status: 403 }
        );
      }
    }
    const rData = d.returnData;
    const invoice = await prisma.saleInvoice.findFirst({
      where: { id: rData.saleInvoiceId, companyId },
      select: {
        id: true,
        invoiceNo: true,
        customerId: true,
        grandTotal: true,
        balanceDue: true,
        items: { select: { productId: true, qty: true, netWeightG: true, purityLabel: true } },
      },
    });
    if (!invoice) return NextResponse.json({ error: "Sale invoice not found" }, { status: 404 });
    if (rData.productId && !invoice.items.some((item) => item.productId === rData.productId)) {
      return NextResponse.json({ error: "Product was not included in this sale" }, { status: 400 });
    }

    let result;
    try {
      result = await prisma.$transaction(async (tx) => {
      // Serialize sale/return numbering and return caps for this company.
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`);
      if (rData.restock && rData.productId) {
        const soldQty = invoice.items.filter(i => i.productId === rData.productId).reduce((n, i) => n + i.qty, 0);
        const priorRestocks = await tx.salesReturn.count({ where: { companyId, saleInvoiceId: invoice.id, productId: rData.productId, restocked: true } });
        if (priorRestocks >= soldQty) throw new Error("Returned quantity exceeds sold quantity.");
      }
      // Re-check refund cap while holding the lock.
      const priorRefundAgg = await tx.salesReturn.aggregate({
        where: { companyId, saleInvoiceId: invoice.id },
        _sum: { refundAmount: true },
      });
      const priorRefunded = D(priorRefundAgg._sum.refundAmount ?? 0);
      const maxRefundable = D(invoice.grandTotal).minus(priorRefunded);
      if (D(rData.refundAmount).gt(maxRefundable)) {
        throw new Error(
          `Refund ₹${D(rData.refundAmount).toFixed(2)} exceeds remaining refundable amount ₹${maxRefundable.gt(0) ? maxRefundable.toFixed(2) : "0.00"} on ${invoice.invoiceNo}.`
        );
      }

      const freshInv = await tx.saleInvoice.findFirst({
        where: { id: invoice.id, companyId },
        select: { id: true, balanceDue: true, customerId: true },
      });
      const count = await tx.salesReturn.count({ where: { companyId } });
      const returnNo = generateDocNo("RET", count + 1);
      const sr = await tx.salesReturn.create({
        data: {
          companyId,
          returnNo,
          saleInvoiceId: rData.saleInvoiceId,
          productId: rData.productId,
          reason: rData.reason,
          refundAmount: D(rData.refundAmount).toFixed(2),
          refundMode: rData.refundMode,
          restocked: rData.restock,
          createdBy: session.user.name || "Staff",
        },
      });

      if (rData.restock && rData.productId) {
        const product = await tx.product.findFirst({ where: { id: rData.productId, companyId } });
        if (!product) throw new Error("Product not found");
        await tx.product.update({
          where: { id: product.id },
          data: { stockQty: { increment: 1 }, status: "IN_STOCK" },
        });
        await tx.inventoryMovement.create({
          data: {
            productId: rData.productId,
            movementType: "RETURN_IN",
            qtyDelta: 1,
            referenceType: "SALES_RETURN",
            referenceId: sr.id,
            notes: rData.reason,
            createdBy: session.user.name || "Staff",
          },
        });
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "SHOWROOM_STOCK",
          direction: "IN",
          purityLabel: product.purityLabel,
          purityPct: product.purityPct,
          grossWeightG: product.netWeightG,
          referenceType: "RETURN",
          referenceId: sr.id,
          description: `Returned ${product.code} on ${returnNo} (${invoice.invoiceNo})`,
          idempotencyKey: `return-metal-${sr.id}`,
          createdBy: session.user.name || "Staff",
        });
      }

      // Apply refund to unpaid credit balance FIRST; only post actual cash/bank OUT for the excess.
      let dueReduction = D(0);
      if (freshInv && D(freshInv.balanceDue).gt(0)) {
        dueReduction = D(rData.refundAmount).gt(D(freshInv.balanceDue))
          ? D(freshInv.balanceDue)
          : D(rData.refundAmount);
        await tx.saleInvoice.update({
          where: { id: freshInv.id },
          data: { balanceDue: { decrement: Number(dueReduction.toFixed(2)) } },
        });
        if (freshInv.customerId) {
          const cust = await tx.customer.findFirst({ where: { id: freshInv.customerId, companyId }, select: { balanceDue: true } });
          if (cust && D(cust.balanceDue).gt(0)) {
            const custDec = dueReduction.gt(D(cust.balanceDue)) ? D(cust.balanceDue) : dueReduction;
            await tx.customer.update({
              where: { id: freshInv.customerId },
              data: { balanceDue: { decrement: Number(custDec.toFixed(2)) } },
            });
          }
        }
      }

      const cashRefundOut = D(rData.refundAmount).minus(dueReduction).toDecimalPlaces(2);
      if (cashRefundOut.gt(0)) {
        await appendFinancialLedger(tx, {
          companyId,
          accountName: rData.refundMode === "CASH" ? "CASH" : "BANK",
          direction: "OUT",
          amount: cashRefundOut,
          paymentMode: rData.refundMode,
          referenceType: "RETURN",
          referenceId: sr.id,
          description: `Sales Return ${returnNo} (cash/bank payout after ₹${dueReduction.toFixed(2)} due offset): ${rData.reason}`,
          idempotencyKey: `return-${sr.id}`,
          createdBy: session.user.name || "Staff",
        });
      }

      return sr;
      });
    } catch (err) {
      return NextResponse.json(
        { error: err instanceof Error ? err.message : "Failed to process sales return" },
        { status: 400 }
      );
    }
    return NextResponse.json({ salesReturn: result });
  }

  // Enforce Manager/Owner approval for large discounts above configured threshold
  if (d.discountAmount > 0) {
    const canApprove =
      ["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role) || session.user.canApproveSensitive;
    if (!canApprove) {
      const comp = await prisma.company.findUnique({
        where: { id: companyId },
        select: { maxDiscountWithoutApproval: true },
      });
      const limit = D(comp?.maxDiscountWithoutApproval ?? 5000);
      if (D(d.discountAmount).gt(limit)) {
        const reqRow = await prisma.approvalRequest.create({
          data: {
            companyId,
            requestType: "DISCOUNT",
            referenceLabel: `POS Discount ₹${D(d.discountAmount).toFixed(2)}`,
            requestedAmount: D(d.discountAmount).toFixed(2),
            reason: d.notes || "Discount exceeds salesperson limit",
            requestedById: session.user.id,
            requestedByName: session.user.name || "Staff",
          },
        });
        return NextResponse.json(
          {
            error: `Discount ₹${D(d.discountAmount).toFixed(2)} exceeds your limit (₹${limit.toFixed(2)}). Sent for Manager/Owner approval (#${reqRow.id.slice(-5)}).`,
            approvalRequired: true,
          },
          { status: 403 }
        );
      }
    }
  }

  if (!d.items || d.items.length === 0) {
    return NextResponse.json({ error: "At least one product item is required" }, { status: 400 });
  }

  const company = await prisma.company.findUnique({ where: { id: companyId } });
  if (d.walletRedemption && !d.customerId) {
    return NextResponse.json({ error: "Select a customer before redeeming fine grams from their wallet." }, { status: 400 });
  }

  try {
    const invoice = await prisma.$transaction(async (tx) => {
      await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Company" WHERE "id" = ${companyId} FOR UPDATE`);
      const invCount = await tx.saleInvoice.count({ where: { companyId } });
      const invoiceNo = generateDocNo("INV", invCount + 1);

      let customerRule: CustomerPriceRule | null = null;
      if (d.customerId) {
        const customer = await tx.customer.findFirst({
          where: { id: d.customerId, companyId },
          select: {
            id: true,
            priceList: true,
            makingDiscountPct: true,
            makingOverrideType: true,
            makingOverrideVal: true,
            wastageOverridePct: true,
            rateAdjustmentPerGram: true,
            gstOverridePct: true,
          },
        });
        if (!customer) throw new Error("Customer not found");
        customerRule = customerPriceRuleFrom(customer);
      }
      const pricedLines: LinePriceResult[] = [];
      let walletGrams = D(0);
      let walletValueInr = D(0);
      let walletRatePerGram = D(0);
      if (d.walletRedemption) {
        // Lock the customer row so concurrent invoices cannot spend the same grams.
        await tx.$queryRaw(Prisma.sql`SELECT "id" FROM "Customer" WHERE "id" = ${d.customerId!} AND "companyId" = ${companyId} FOR UPDATE`);
        const balance = await tx.goldWalletEntry.aggregate({ where: { companyId, customerId: d.customerId! }, _sum: { fineGrams: true } });
        walletGrams = D(d.walletRedemption.fineGrams).toDecimalPlaces(4);
        if (walletGrams.gt(D(balance._sum.fineGrams ?? 0))) throw new Error(`Wallet balance is only ${D(balance._sum.fineGrams ?? 0).toFixed(4)} fine grams.`);
        const liveRate = await tx.metalRate.findFirst({ where: { companyId, metalType: "GOLD", purityPct: { gte: 99 } }, orderBy: { effectiveAt: "desc" } });
        if (!liveRate) throw new Error("A current 24K gold rate is required to redeem wallet grams.");
        walletRatePerGram = D(liveRate.ratePerGram);
        walletValueInr = walletGrams.mul(walletRatePerGram).toDecimalPlaces(2);
      }
      const preparedItems: Array<{
        productId: string;
        productCode: string;
        productName: string;
        qty: number;
        netWeightG: string;
        purityLabel: string;
        purityPct: string;
        ratePerGram: string;
        metalValue: string;
        makingCharge: string;
        stoneCharge: string;
        lineTotal: string;
      }> = [];

      for (const line of d.items!) {
        const product = await tx.product.findFirst({
          where: { id: line.productId, companyId },
        });
        if (!product || product.stockQty < line.qty) {
          throw new Error(`Insufficient stock for ${product?.code ?? line.productId}`);
        }

        const priced = priceLine({
          product: {
            netWeightG: product.netWeightG,
            makingChargeType: product.makingChargeType,
            makingChargeVal: product.makingChargeVal,
            stoneCharges: product.stoneCharges,
            wastagePct: product.wastagePct,
          },
          qty: line.qty,
          marketRatePerGram: line.ratePerGram,
          rule: customerRule,
          waiveMaking: Boolean(d.walletRedemption?.waiveMakingCharges),
        });
        pricedLines.push(priced);

        preparedItems.push({
          productId: product.id,
          productCode: product.code,
          productName: product.name,
          qty: line.qty,
          netWeightG: product.netWeightG.toString(),
          purityLabel: product.purityLabel,
          purityPct: product.purityPct.toString(),
          ratePerGram: priced.ratePerGram,
          metalValue: D(priced.metalValue).mul(line.qty).toFixed(2),
          makingCharge: D(priced.makingCharge).mul(line.qty).toFixed(2),
          stoneCharge: D(priced.stoneCharge).mul(line.qty).toFixed(2),
          lineTotal: priced.lineTaxable,
        });

        const nextQty = product.stockQty - line.qty;
        const reserved = await tx.product.updateMany({
          where: { id: product.id, companyId, stockQty: product.stockQty },
          data: {
            stockQty: { decrement: line.qty },
            status: nextQty <= 0 ? "SOLD" : "IN_STOCK",
            lastSoldAt: new Date(),
          },
        });
        if (reserved.count !== 1) throw new Error("Stock changed while billing. Refresh and retry.");

        await tx.inventoryMovement.create({
          data: {
            productId: product.id,
            movementType: "SALE",
            qtyDelta: -line.qty,
            referenceType: "SALE_INVOICE",
            referenceId: invoiceNo,
            notes: `Sold on ${invoiceNo}`,
            createdBy: session.user.name || "Staff",
          },
        });
      }

      let oldGoldCredit = D(0);
      if (d.oldGold) {
        if (d.oldGold.deductionPct >= d.oldGold.meltedPurityPct) {
          throw new Error(`Old gold deduction (${d.oldGold.deductionPct}%) must be strictly less than purity (${d.oldGold.meltedPurityPct}%).`);
        }
        const effectivePct = Math.max(0, d.oldGold.meltedPurityPct - d.oldGold.deductionPct);
        const fineWt = toFineWeight(d.oldGold.grossWeightG, effectivePct);
        oldGoldCredit = fineWt.mul(D(d.oldGold.ratePerGram24k)).toDecimalPlaces(2);
      }

      // Discount reduces the taxable value before GST; old gold and wallet settle after tax.
      const totals = computeInvoiceTotals({
        lines: pricedLines,
        discount: d.discountAmount,
        gstPct: resolveGstPct(company?.defaultGstPct ?? 3, customerRule),
        oldGoldCredit,
        walletValue: walletValueInr,
      });
      if (D(totals.creditDue).gt(0)) {
        throw new Error(d.walletRedemption
          ? "Wallet redemption cannot exceed the remaining invoice total. Reduce the grams used."
          : `Old gold credit exceeds this bill by ₹${totals.creditDue}. Reduce the old gold value or record the excess as a refund.`);
      }
      const discount = D(totals.discount);
      const payable = D(totals.payable);
      const paid = D(d.paidAmount).toDecimalPlaces(2);
      if (paid.gt(payable)) {
        throw new Error(`Paid amount ₹${paid.toFixed(2)} cannot exceed payable bill total ₹${payable.toFixed(2)}. Return change to the customer.`);
      }
      const balanceDue = payable.minus(paid).gt(0) ? payable.minus(paid) : D(0);

      const createdInv = await tx.saleInvoice.create({
        data: {
          companyId,
          invoiceNo,
          customerId: d.customerId || null,
          createdById: session.user.id,
          subtotal: totals.taxableBeforeDiscount,
          discountAmount: discount.toFixed(2),
          gstAmount: totals.gstAmount,
          oldGoldCredit: oldGoldCredit.toFixed(2),
          walletGramsUsed: walletGrams.toFixed(4),
          walletRatePerGram: walletRatePerGram.toFixed(2),
          walletMakingWaived: Boolean(d.walletRedemption?.waiveMakingCharges),
          grandTotal: payable.toFixed(2),
          paidAmount: paid.toFixed(2),
          balanceDue: balanceDue.toFixed(2),
          paymentMode: d.paymentMode,
          notes: d.notes,
          items: {
            create: preparedItems.map(({ purityPct: _p, ...rest }) => rest),
          },
        },
        include: { items: true, customer: true },
      });

      if (d.walletRedemption) {
        await tx.goldWalletEntry.create({ data: { companyId, customerId: d.customerId!, saleInvoiceId: createdInv.id, entryType: "SALE_REDEMPTION", fineGrams: walletGrams.negated().toFixed(4), ratePerGram24k: walletRatePerGram.toFixed(2), valueInr: walletValueInr.toFixed(2), makingChargeWaived: d.walletRedemption.waiveMakingCharges, note: `Redeemed on ${invoiceNo}`, createdBy: session.user.name || "Staff" } });
      }

      if (d.oldGold) {
        const exCount = await tx.oldGoldExchange.count({ where: { companyId } });
        const exchangeNo = generateDocNo("OGX", exCount + 1);
        const effectivePct = Math.max(0, d.oldGold.meltedPurityPct - d.oldGold.deductionPct);
        const fineWt = toFineWeight(d.oldGold.grossWeightG, effectivePct);

        await tx.oldGoldExchange.create({
          data: {
            companyId,
            exchangeNo,
            customerId: d.customerId || null,
            saleInvoiceId: createdInv.id,
            itemDescription: d.oldGold.itemDescription,
            grossWeightG: D(d.oldGold.grossWeightG).toFixed(4),
            meltedPurityPct: D(d.oldGold.meltedPurityPct).toFixed(4),
            deductionPct: D(d.oldGold.deductionPct).toFixed(4),
            fineWeightG: fineWt.toFixed(4),
            ratePerGram24k: D(d.oldGold.ratePerGram24k).toFixed(2),
            creditValue: oldGoldCredit.toFixed(2),
            receivedBy: session.user.name || "Staff",
          },
        });

        await appendMetalLedger(tx, {
          companyId,
          accountScope: "OLD_GOLD",
          direction: "IN",
          purityLabel: `${effectivePct.toFixed(1)}% Melted`,
          purityPct: effectivePct,
          grossWeightG: d.oldGold.grossWeightG,
          referenceType: "OLD_GOLD",
          referenceId: createdInv.id,
          description: `Old gold exchange on ${invoiceNo}`,
          idempotencyKey: `ogx-${createdInv.id}`,
          createdBy: session.user.name || "Staff",
        });
      }

      // Metal ledger out for sold items
      for (const [lineIndex, item] of preparedItems.entries()) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "SHOWROOM_STOCK",
          direction: "OUT",
          purityLabel: item.purityLabel,
          purityPct: item.purityPct,
          grossWeightG: D(item.netWeightG).mul(item.qty),
          referenceType: "SALE",
          referenceId: createdInv.id,
          description: `Sold ${item.productCode} on ${invoiceNo}`,
          idempotencyKey: `sale-metal-${createdInv.id}-${lineIndex}-${item.productId}`,
          createdBy: session.user.name || "Staff",
        });
      }

      // Financial ledger entry for paid amount
      if (paid.gt(0)) {
        await appendFinancialLedger(tx, {
          companyId,
          accountName: d.paymentMode === "SPLIT" ? "CASH" : d.paymentMode,
          direction: "IN",
          amount: paid,
          paymentMode: d.paymentMode,
          referenceType: "SALE",
          referenceId: createdInv.id,
          description: `POS Sale ${invoiceNo}`,
          idempotencyKey: `sale-fin-${createdInv.id}`,
          createdBy: session.user.name || "Staff",
        });
      }

      if (d.customerId && balanceDue.gt(0)) {
        await tx.customer.update({
          where: { id: d.customerId },
          data: { balanceDue: { increment: Number(balanceDue.toFixed(2)) } },
        });
      }

      await writeAuditLog(tx, {
        companyId,
        userId: session.user.id,
        action: "CREATE_SALE_INVOICE",
        entityType: "SaleInvoice",
        entityId: createdInv.id,
        summary: `Created POS Invoice ${invoiceNo} for INR ${payable.toFixed(2)}`,
      });

      return createdInv;
    });

    return NextResponse.json({ invoice });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create sale" },
      { status: 400 }
    );
  }
}
