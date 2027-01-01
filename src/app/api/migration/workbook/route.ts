import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { appendMetalLedger, writeAuditLog } from "@/lib/ledger";
import { buildMigrationTemplateWorkbook, validateMigrationWorkbook } from "@/lib/migration/workbook";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Owner or Superadmin access required" }, { status: 403 });
  }
  const buf = await buildMigrationTemplateWorkbook();
  return new NextResponse(new Uint8Array(buf), {
    status: 200,
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": 'attachment; filename="OrnaOS-OneClick-Migration-Template.xlsx"',
    },
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER"].includes(session.user.role)) {
    return NextResponse.json(
      { error: "Forbidden: Only Owner or Superadmin can import legacy software data." },
      { status: 403 }
    );
  }

  const formData = await req.formData().catch(() => null);
  const file = formData?.get("file");
  const mode = String(formData?.get("mode") || "DRY_RUN").toUpperCase();
  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Please upload a valid .xlsx Excel workbook." }, { status: 400 });
  }
  if (!/\.xlsx$/i.test(file.name)) {
    return NextResponse.json({ error: "Only .xlsx Excel workbooks are supported for One-Click Full Migration." }, { status: 400 });
  }
  if (file.size > 10 * 1024 * 1024) {
    return NextResponse.json({ error: "Workbook exceeds 10 MB limit. Split large migrations into batches." }, { status: 400 });
  }

  const buf = Buffer.from(await file.arrayBuffer());
  const checksum = createHash("sha256").update(buf).digest("hex").slice(0, 16);

  let report;
  try {
    report = await validateMigrationWorkbook(buf);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not read Excel workbook. Check file format." },
      { status: 400 }
    );
  }

  const summaryPayload = {
    checksum,
    fileName: file.name,
    strictPassed: report.strictPassed,
    totalRows: report.totalRows,
    validCount: report.validCount,
    rejectedCount: report.rejectedCount,
    controlMismatches: report.controlMismatches,
    sheetCounts: report.sheetCounts,
    totals: report.totals,
    errors: report.errors.slice(0, 200),
  };

  if (mode === "DRY_RUN") {
    return NextResponse.json({ mode: "DRY_RUN", ...summaryPayload });
  }

  // STRICT ALL-OR-NOTHING GATE: Even 1 bad row or 1 control total mismatch blocks COMMIT 100%!
  if (!report.strictPassed) {
    const msg =
      report.totalRows === 0
        ? "No recognized sheets or rows found in workbook. Download the template and try again."
        : `Import BLOCKED — ${report.rejectedCount} row error(s) and ${report.controlMismatches.length} hisab/control mismatch(es). Fix all issues before importing.`;
    return NextResponse.json({ error: msg, ...summaryPayload }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const actor = session.user.name || session.user.email || "Owner";

  let counts;
  try {
    counts = await prisma.$transaction(async (tx) => {
    const inserted = { suppliers: 0, customers: 0, karigars: 0, rawMaterials: 0, products: 0, sales: 0, purchases: 0, cashbook: 0 };
    const skipped = { suppliers: 0, customers: 0, karigars: 0, rawMaterials: 0, products: 0, sales: 0, purchases: 0, cashbook: 0 };

    // 1. Suppliers
    for (const s of report.data.suppliers) {
      const exists = await tx.supplier.findFirst({
        where: { companyId, name: { equals: s.name, mode: "insensitive" } },
        select: { id: true },
      });
      if (exists) { skipped.suppliers++; continue; }
      await tx.supplier.create({ data: { companyId, name: s.name, phone: s.phone, gstNumber: s.gstNumber, balancePayable: s.balancePayable } });
      inserted.suppliers++;
    }

    // 2. Customers
    for (const c of report.data.customers) {
      const exists = await tx.customer.findFirst({
        where: { companyId, name: { equals: c.name, mode: "insensitive" }, ...(c.phone ? { phone: c.phone } : {}) },
        select: { id: true },
      });
      if (exists) { skipped.customers++; continue; }
      await tx.customer.create({ data: { companyId, name: c.name, phone: c.phone, city: c.city, balanceDue: c.balanceDue } });
      inserted.customers++;
    }

    // 3. Karigars
    let kCount = await tx.karigar.count({ where: { companyId } });
    for (const k of report.data.karigars) {
      const exists = await tx.karigar.findFirst({
        where: { companyId, name: { equals: k.name, mode: "insensitive" } },
        select: { id: true },
      });
      if (exists) { skipped.karigars++; continue; }
      kCount += 1;
      const created = await tx.karigar.create({
        data: {
          companyId,
          code: `KAR-${String(kCount).padStart(3, "0")}`,
          name: k.name,
          phone: k.phone,
          specialty: k.specialty,
          goldBalanceFineG: "0.0000",
          wastageAllowancePct: k.wastageAllowancePct,
        },
      });
      if (D(k.goldBalanceFineG).gt(0)) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "KARIGAR",
          karigarId: created.id,
          metalType: "GOLD",
          direction: "IN",
          purityLabel: "24K (999)",
          purityPct: 100,
          grossWeightG: k.goldBalanceFineG,
          referenceType: "OPENING_BALANCE",
          referenceId: checksum,
          description: `Opening fine gold balance via One-Click Migration (${checksum})`,
          idempotencyKey: `mig-kar-${companyId}-${checksum}-${created.id}`,
          createdBy: actor,
        });
      }
      inserted.karigars++;
    }

    // 4. Raw Materials Vault
    for (const rm of report.data.rawMaterials) {
      const exists = await tx.rawMaterial.findFirst({
        where: { companyId, code: rm.materialCode },
        select: { id: true },
      });
      if (exists) { skipped.rawMaterials++; continue; }
      const rmMetalType = /silver/i.test(rm.purityLabel) ? "SILVER" : /platinum/i.test(rm.purityLabel) ? "PLATINUM" : "GOLD";
      await tx.rawMaterial.create({
        data: {
          companyId,
          code: rm.materialCode,
          name: rm.name,
          materialType: rm.materialType,
          metalType: rmMetalType,
          purityLabel: rm.purityLabel,
          purityPct: rm.purityPct,
          unit: "GRAM",
          stockQty: rm.weightG,
          avgCostPerUnit: rm.costPerGram,
        },
      });
      await appendMetalLedger(tx, {
        companyId,
        accountScope: "RAW_VAULT",
        metalType: rmMetalType,
        direction: "IN",
        purityLabel: rm.purityLabel,
        purityPct: rm.purityPct,
        grossWeightG: rm.weightG,
        referenceType: "OPENING_BALANCE",
        referenceId: checksum,
        description: `Opening vault lot ${rm.materialCode} via One-Click Migration (${checksum})`,
        idempotencyKey: `mig-rm-${companyId}-${checksum}-${rm.materialCode}`,
        createdBy: actor,
      });
      inserted.rawMaterials++;
    }

    // 5. Products / Showroom Catalogue
    for (const p of report.data.products) {
      const exists = await tx.product.findFirst({
        where: { companyId, code: p.code },
        select: { id: true },
      });
      if (exists) { skipped.products++; continue; }
      await tx.product.create({
        data: {
          companyId,
          code: p.code,
          barcodeValue: p.code,
          name: p.name,
          category: p.category,
          metalType: p.metalType,
          purityLabel: p.purityLabel,
          purityPct: p.purityPct,
          grossWeightG: p.grossWeightG,
          stoneWeightG: p.stoneWeightG,
          netWeightG: p.netWeightG,
          makingChargeType: "PER_GRAM",
          makingChargeVal: p.makingChargeVal,
          stockQty: p.stockQty,
          reorderLevel: 1,
          huidCode: p.huidCode,
          movements: {
            create: {
              movementType: "OPENING_STOCK",
              qtyDelta: p.stockQty,
              referenceType: "MIGRATION",
              referenceId: checksum,
              notes: `One-Click Migration batch ${checksum}`,
              createdBy: actor,
            },
          },
        },
      });
      if (p.stockQty > 0) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "SHOWROOM_STOCK",
          metalType: p.metalType,
          direction: "IN",
          purityLabel: p.purityLabel,
          purityPct: p.purityPct,
          grossWeightG: D(p.netWeightG).mul(p.stockQty),
          referenceType: "OPENING_BALANCE",
          referenceId: checksum,
          description: `Opening SKU ${p.code} (${p.stockQty} pcs) via One-Click Migration (${checksum})`,
          idempotencyKey: `mig-prod-${companyId}-${checksum}-${p.code}`,
          createdBy: actor,
        });
      }
      inserted.products++;
    }

    // 6. Historical Sales Invoices (powers Dashboard Charts, Sales Reports, GST & Period Profit!)
    for (const inv of report.data.sales) {
      const exists = await tx.saleInvoice.findFirst({
        where: { companyId, invoiceNo: inv.invoiceNo },
        select: { id: true },
      });
      if (exists) { skipped.sales++; continue; }
      const cust = inv.customerName
        ? await tx.customer.findFirst({
          where: { companyId, name: { equals: inv.customerName, mode: "insensitive" } },
          select: { id: true },
        })
        : null;
      const createdInv = await tx.saleInvoice.create({
        data: {
          companyId,
          invoiceNo: inv.invoiceNo,
          customerId: cust?.id ?? null,
          createdById: session.user.id,
          subtotal: inv.subtotal,
          discountAmount: inv.discountAmount,
          gstAmount: inv.gstAmount,
          oldGoldCredit: inv.oldGoldCredit,
          grandTotal: inv.grandTotal,
          paidAmount: inv.paidAmount,
          balanceDue: inv.balanceDue,
          paymentMode: inv.paymentMode,
          soldAt: new Date(inv.soldAt),
          notes: `Migrated from legacy software (batch ${checksum})`,
        },
      });
      if (D(inv.paidAmount).gt(0)) {
        await tx.financialLedgerEntry.create({
          data: {
            companyId,
            accountName: inv.paymentMode === "SPLIT" ? "CASH" : inv.paymentMode,
            direction: "IN",
            amount: inv.paidAmount,
            paymentMode: inv.paymentMode,
            referenceType: "SALE",
            referenceId: createdInv.id,
            description: `Migrated sale ${inv.invoiceNo} (batch ${checksum})`,
            idempotencyKey: `mig-sale-${companyId}-${checksum}-${inv.invoiceNo}`,
            createdBy: actor,
            createdAt: new Date(inv.soldAt),
          },
        });
      }
      inserted.sales++;
    }

    // 7. Historical Purchases (powers Purchase Register, GST Input & Period Profit!)
    for (const pur of report.data.purchases) {
      const exists = await tx.purchaseEntry.findFirst({
        where: { companyId, purchaseNo: pur.purchaseNo },
        select: { id: true },
      });
      if (exists) { skipped.purchases++; continue; }
      const sup = await tx.supplier.findFirst({
        where: { companyId, name: { equals: pur.supplierName, mode: "insensitive" } },
        select: { id: true },
      });
      if (!sup) {
        throw new Error(`Purchase ${pur.purchaseNo} references unknown supplier "${pur.supplierName}". Add it to the Suppliers sheet first.`);
      }
      const createdPur = await tx.purchaseEntry.create({
        data: {
          companyId,
          purchaseNo: pur.purchaseNo,
          supplierId: sup.id,
          supplierBillNo: pur.supplierBillNo,
          billDate: new Date(pur.billDate),
          subtotal: pur.subtotal,
          gstAmount: pur.gstAmount,
          totalAmount: pur.totalAmount,
          paidAmount: pur.paidAmount,
          notes: `Migrated from legacy software (batch ${checksum})`,
          createdBy: actor,
        },
      });
      if (D(pur.paidAmount).gt(0)) {
        await tx.financialLedgerEntry.create({
          data: {
            companyId,
            accountName: "BANK",
            direction: "OUT",
            amount: pur.paidAmount,
            paymentMode: "BANK_TRANSFER",
            referenceType: "PURCHASE",
            referenceId: createdPur.id,
            description: `Migrated purchase ${pur.purchaseNo} (batch ${checksum})`,
            idempotencyKey: `mig-pur-${companyId}-${checksum}-${pur.purchaseNo}`,
            createdBy: actor,
            createdAt: new Date(pur.billDate),
          },
        });
      }
      inserted.purchases++;
    }

    // 8. Historical Cashbook / Expense Vouchers
    for (const [idx, cb] of report.data.cashbook.entries()) {
      await tx.financialLedgerEntry.create({
        data: {
          companyId,
          accountName: cb.accountName,
          direction: cb.direction,
          amount: cb.amount,
          paymentMode: cb.paymentMode,
          referenceType: cb.referenceType,
          referenceId: checksum,
          description: `${cb.description} (batch ${checksum})`,
          idempotencyKey: `mig-cb-${companyId}-${checksum}-${idx}`,
          createdBy: actor,
          createdAt: new Date(cb.entryDate),
        },
      });
      inserted.cashbook++;
    }

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "ONE_CLICK_WORKBOOK_MIGRATION",
      entityType: "MigrationBatch",
      entityId: checksum,
      summary: `One-Click Excel Migration (${file.name}, batch ${checksum}): +${inserted.customers} cust, +${inserted.suppliers} sup, +${inserted.karigars} karigar, +${inserted.rawMaterials} lots, +${inserted.products} SKUs, +${inserted.sales} sales, +${inserted.purchases} purchases, +${inserted.cashbook} vouchers`,
      metadata: { checksum, fileName: file.name, inserted, skipped, totals: report.totals },
    });

    return { inserted, skipped };
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Migration transaction rolled back cleanly — zero rows were saved.", ...summaryPayload },
      { status: 400 }
    );
  }

  return NextResponse.json({ mode: "COMMIT", ...summaryPayload, ...counts });
}
