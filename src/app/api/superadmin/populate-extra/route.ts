import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { canPopulateDemo } from "@/lib/mission-safety";
import { prisma } from "@/lib/prisma";
import { D, toFineWeight } from "@/lib/decimal";

export const maxDuration = 60;

const CITIES = ["Ahmedabad", "Rajkot", "Surat", "Vadodara", "Jamnagar", "Bhavnagar", "Junagadh", "Anand", "Gandhinagar", "Mehsana"];

export async function POST(req: Request) {
  try {
    if (!canPopulateDemo(process.env.NODE_ENV, process.env.ORNAOS_ISOLATED_DEMO)) {
      return NextResponse.json({ error: "Population is disabled outside an explicitly configured local demo environment." }, { status: 403 });
    }
    const session = await getActiveSession();
    if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    if (session.user.role !== "SUPERADMIN") {
      return NextResponse.json({ error: "Only Platform Superadmin can populate remaining tabs." }, { status: 403 });
    }

    const body = await req.json().catch(() => ({} as { companyId?: string }));
    const requestedId = typeof body?.companyId === "string" && body.companyId.trim() ? body.companyId.trim() : null;
    const targetCompany = await prisma.company.findUnique({
      where: { id: requestedId ?? session.user.companyId },
      select: { id: true, name: true },
    });
    if (!targetCompany) {
      return NextResponse.json({ error: "Target company not found." }, { status: 404 });
    }

    const companyId = targetCompany.id;
    const adminName = session.user.name || "Superadmin";
    const stamp = Date.now().toString().slice(-5);

    const [customers, products, invoices, existingRates, schBase, rlBase, mBase] = await Promise.all([
      prisma.customer.findMany({ where: { companyId }, take: 80 }),
      prisma.product.findMany({ where: { companyId }, take: 60 }),
      prisma.saleInvoice.findMany({ where: { companyId }, take: 30 }),
      prisma.metalRate.findMany({ where: { companyId }, orderBy: { effectiveAt: "desc" } }),
      prisma.goldScheme.count({ where: { companyId } }),
      prisma.rateLockBooking.count({ where: { companyId } }),
      prisma.approvalMemo.count({ where: { companyId } }),
    ]);

    const ratesMap: Record<string, number> = {};
    for (const r of existingRates) if (!(r.purityLabel in ratesMap)) ratesMap[r.purityLabel] = Number(r.ratePerGram);
    const rate24k = ratesMap["24K (999)"] ?? 12600;
    const rate22k = ratesMap["22K (916)"] ?? 11550;

    // 1. Raw Materials (10 batches) - batch insert with skipDuplicates
    const rawDefs = [
      ["RM-24K-BAR1", "24K Fine Gold Bar (MMTC)", "GOLD_BAR", "GOLD", "24K (999)", "99.9000", "GRAM", "250.0000", String(rate24k)],
      ["RM-22K-GRAIN", "22K Casting Grain (916)", "GOLD_BAR", "GOLD", "22K (916)", "91.6000", "GRAM", "480.0000", String(rate22k)],
      ["RM-18K-GRAIN", "18K Rose Gold Grain", "GOLD_BAR", "GOLD", "18K (750)", "75.0000", "GRAM", "185.0000", "9451.00"],
      ["RM-ALLOY-YEL", "Yellow Master Alloy", "ALLOY", null, "Alloy", null, "GRAM", "600.0000", "22.00"],
      ["RM-ALLOY-ROS", "Rose Copper Alloy", "ALLOY", null, "Alloy", null, "GRAM", "320.0000", "18.00"],
      ["RM-SIL-GRAIN", "Silver 999 Granules", "SILVER_GRAIN", "SILVER", "Silver 999", "99.9000", "GRAM", "2400.0000", "160.00"],
      ["RM-SCRAP-SPR", "Casting Sprue Return", "SCRAP", "GOLD", "22K (916)", "91.6000", "GRAM", "64.5000", String(rate22k)],
      ["RM-SCRAP-FIL", "Bench Filing Dust Lot", "SCRAP", "GOLD", "22K (916)", "88.0000", "GRAM", "28.4000", "11000.00"],
      ["RM-FIND-CLSP", "22K Lobster Clasps", "FINDING", "GOLD", "22K (916)", "91.6000", "PIECE", "120.0000", "1450.00"],
      ["RM-FIND-SCRW", "Earring Screw Backs", "FINDING", "GOLD", "22K (916)", "91.6000", "PIECE", "250.0000", "480.00"],
    ] as const;

    // 2. 3D CAD & Designs (12)
    const designDefs = [
      ["DES-NK-01", "Maharani Bridal Haar", "Necklace", "Temple", "42.5"],
      ["DES-NK-02", "Kundan Choker Royale", "Necklace", "Kundan", "34.0"],
      ["DES-MS-01", "Solitaire V-Mangalsutra", "Mangalsutra", "Modern", "11.5"],
      ["DES-RG-01", "Halo Engagement Ring", "Ring", "Modern", "4.4"],
      ["DES-RG-02", "Gents Lion Crest Ring", "Ring", "Antique", "7.8"],
      ["DES-ER-01", "Peacock Meenakari Jhumka", "Earring", "Traditional", "12.0"],
      ["DES-BG-01", "CNC Rajkot Patla", "Bangle", "Traditional", "26.0"],
      ["DES-BG-02", "Antique Nakshi Kada", "Bangle", "Antique", "32.5"],
      ["DES-BR-01", "Gents Box Link Lucky", "Bracelet", "Classic", "19.5"],
      ["DES-CH-01", "Italian Rope Chain", "Chain", "Modern", "13.0"],
      ["DES-PD-01", "Om Diamond Pendant", "Pendant", "Spiritual", "4.8"],
      ["DES-PY-01", "Bridal Silver Ghungroo Payal", "Payal", "Traditional", "82.0"],
    ];

    // 3. Branches (3)
    await Promise.all([
      prisma.rawMaterial.createMany({
        data: rawDefs.map(([code, name, mType, metal, pLabel, pPct, unit, qty, cost]) => ({
          companyId,
          code,
          name,
          materialType: mType,
          metalType: metal as "GOLD" | "SILVER" | null,
          purityLabel: pLabel,
          purityPct: pPct,
          unit,
          stockQty: qty,
          avgCostPerUnit: cost,
        })),
        skipDuplicates: true,
      }),
      prisma.designItem.createMany({
        data: designDefs.map(([code, name, category, style, wt]) => ({
          companyId,
          designCode: code,
          name,
          category,
          style,
          targetWeightG: D(wt).toFixed(4),
          purityLabel: category === "Payal" ? "Silver 999" : "22K (916)",
          estimatedHours: "14.00",
        })),
        skipDuplicates: true,
      }),
      prisma.branch.createMany({
        data: [
          { companyId, code: "RJK-01", name: "Rajkot Main Showroom", city: "Rajkot", isMain: true },
          { companyId, code: "AMD-02", name: "Ahmedabad CG Road Branch", city: "Ahmedabad", isMain: false },
          { companyId, code: "SRT-03", name: "Surat Ring Road Branch", city: "Surat", isMain: false },
        ],
        skipDuplicates: true,
      }),
    ]);

    const brRows = await prisma.branch.findMany({ where: { companyId }, orderBy: { code: "asc" } });

    // Prepare batch arrays
    const goldSchemes = [];
    for (let i = schBase; i < 8; i++) {
      const c = customers[i % customers.length];
      if (!c) break;
      const monthly = 5000 + i * 2500;
      const paid = (i % 7) + 2;
      goldSchemes.push({
        companyId,
        schemeCode: `SCH-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        customerName: c.name,
        customerPhone: c.phone,
        monthlyAmount: D(monthly).toFixed(2),
        durationMonths: 11,
        bonusMonths: 1,
        totalPaidAmount: D(monthly * paid).toFixed(2),
        paidInstallments: paid,
        bonusAmount: D(monthly).toFixed(2),
        maturityValue: D(monthly * 12).toFixed(2),
        status: "ACTIVE" as const,
        maturityDate: new Date(Date.now() + 180 * 86400000),
      });
    }

    const rateLocks = [];
    for (let i = rlBase; i < 6; i++) {
      const c = customers[(i + 3) % customers.length];
      if (!c) break;
      const wt = 10 + i * 5;
      const tot = wt * rate22k;
      const adv = Math.round(tot * 0.25);
      rateLocks.push({
        companyId,
        bookingNo: `RLK-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        customerName: c.name,
        customerPhone: c.phone,
        purityLabel: "22K (916)",
        lockedRatePerG: D(rate22k).toFixed(2),
        bookedWeightG: D(wt).toFixed(4),
        totalBookedValue: D(tot).toFixed(2),
        advancePaid: D(adv).toFixed(2),
        balanceDue: D(tot - adv).toFixed(2),
        expiresAt: new Date(Date.now() + (15 + i * 5) * 86400000),
        status: "ACTIVE" as const,
        createdBy: adminName,
      });
    }

    const approvalMemos = [];
    for (let i = mBase; i < 6; i++) {
      const c = customers[(i + 6) % customers.length];
      const p = products[i % products.length];
      if (!c || !p) break;
      approvalMemos.push({
        companyId,
        memoNo: `JGD-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        partyName: c.name,
        partyPhone: c.phone,
        partyType: (i % 2 === 0 ? "CUSTOMER" : "WHOLESALER") as "CUSTOMER" | "WHOLESALER",
        itemDescription: p.name,
        itemCode: p.code,
        purityLabel: p.purityLabel,
        grossWeightG: p.grossWeightG,
        estimatedValue: D(Number(p.netWeightG) * rate22k).toFixed(2),
        returnDueAt: new Date(Date.now() + (i < 2 ? -1 : i + 3) * 86400000),
        status: "ON_APPROVAL" as const,
        createdBy: adminName,
      });
    }

    const oldGolds = [];
    const repairs = [];
    for (let i = 0; i < 10; i++) {
      const c = customers[(i * 2) % customers.length];
      if (!c) break;
      const gross = D(8 + i * 2);
      const fine = toFineWeight(gross, 89.6);
      oldGolds.push({
        companyId,
        exchangeNo: `OGX-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        customerId: c.id,
        itemDescription: "Old 22K Family Jewellery",
        grossWeightG: gross.toFixed(4),
        meltedPurityPct: "91.6000",
        deductionPct: "2.0000",
        fineWeightG: fine.toFixed(4),
        ratePerGram24k: D(rate24k).toFixed(2),
        creditValue: fine.mul(rate24k).toDecimalPlaces(2).toFixed(2),
        receivedBy: adminName,
      });
      repairs.push({
        companyId,
        repairNo: `REP-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        customerId: c.id,
        itemDescription: i % 2 === 0 ? "Gold Chain Clasp Repair" : "Ring Resizing & Polish",
        issueNotes: i % 2 === 0 ? "Solder hook & ultrasonic polish" : "Resize +1 size & polish",
        receivedWeightG: D(6.5 + i * 1.1).toFixed(4),
        estimatedCharge: D(450 + i * 100).toFixed(2),
        dueDate: new Date(Date.now() + (i - 2) * 86400000),
        status: (i < 4 ? "DELIVERED" : i < 7 ? "IN_WORKSHOP" : "RECEIVED") as "DELIVERED" | "IN_WORKSHOP" | "RECEIVED",
        createdBy: adminName,
      });
    }

    const coStatuses = ["CONFIRMED", "IN_PRODUCTION", "READY", "DELIVERED"] as const;
    const customerOrders = [];
    for (let i = 0; i < Math.min(15, customers.length); i++) {
      const c = customers[i];
      const p = products[i % products.length];
      if (!c || !p) continue;
      const est = D(Number(p.netWeightG) * rate22k).toDecimalPlaces(2);
      customerOrders.push({
        companyId,
        orderNo: `CO-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        orderType: (i % 4 === 0 ? "WHOLESALE" : "RETAIL") as "WHOLESALE" | "RETAIL",
        customerId: c.id,
        title: `Custom ${p.name}`,
        category: p.category,
        purityLabel: p.purityLabel,
        targetWeightG: p.netWeightG,
        quantity: 1,
        estimatedPrice: est.toFixed(2),
        advancePaid: est.mul("0.25").toDecimalPlaces(2).toFixed(2),
        dueDate: new Date(Date.now() + (i - 3) * 86400000),
        status: coStatuses[i % coStatuses.length],
        createdBy: adminName,
      });
    }

    const salesReturns = invoices.slice(0, 5).map((inv, i) => ({
      companyId,
      returnNo: `SR-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
      saleInvoiceId: inv.id,
      reason: i % 2 === 0 ? "Size exchange requested" : "Upgrade to heavier design",
      refundAmount: D(inv.grandTotal).mul("0.2").toDecimalPlaces(2).toFixed(2),
      refundMode: "CREDIT_NOTE" as const,
      restocked: true,
      createdBy: adminName,
    }));

    const stockTransfers = brRows.length >= 2
      ? products.slice(0, 10).map((p, i) => ({
          companyId,
          challanNo: `TRF-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
          fromBranchId: brRows[i % brRows.length].id,
          toBranchId: brRows[(i + 1) % brRows.length].id,
          productCode: p.code,
          itemName: p.name,
          purityLabel: p.purityLabel,
          qty: 1,
          grossWeightG: p.grossWeightG,
          netWeightG: p.netWeightG,
          status: (i % 3 === 0 ? "DISPATCHED" : "RECEIVED") as "DISPATCHED" | "RECEIVED",
          dispatchedBy: adminName,
          receivedBy: i % 3 === 0 ? null : "Branch Manager",
        }))
      : [];

    const procs = ["HALLMARK_PREP", "PLATING", "SETTING", "POLISHING", "ENGRAVING"];
    const vendorJobs = Array.from({ length: 10 }, (_, i) => {
      const wt = D(16 + i * 4);
      return {
        companyId,
        challanNo: `VOS-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        vendorName: `${CITIES[i % CITIES.length]} ${procs[i % procs.length]} Hub`,
        processType: procs[i % procs.length],
        itemDescription: `Batch of ${i + 2} gold ornaments`,
        weightSentG: wt.toFixed(4),
        weightReceivedG: i % 3 === 0 ? "0.0000" : wt.minus("0.15").toFixed(4),
        processLossG: i % 3 === 0 ? "0.0000" : "0.1500",
        ratePerG: "45.00",
        totalChargeINR: wt.mul(45).toDecimalPlaces(2).toFixed(2),
        status: (i % 3 === 0 ? "SENT" : "RECEIVED") as "SENT" | "RECEIVED",
        dueAt: new Date(Date.now() + (i - 2) * 86400000),
        createdBy: adminName,
      };
    });

    const vaultEntries = Array.from({ length: 15 }, (_, idx) => {
      const d = 14 - idx;
      const entryDate = new Date();
      entryDate.setHours(0, 0, 0, 0);
      entryDate.setDate(entryDate.getDate() - d);
      const openG = D(1250 + d * 8);
      return {
        companyId,
        entryDate,
        openingGoldG: openG.toFixed(4),
        closingGoldG: openG.toFixed(4),
        varianceGoldG: "0.0000",
        openingCashINR: "250000.00",
        closingCashINR: "285000.00",
        openedBy: adminName,
        closedBy: adminName,
      };
    });

    const dispatches = Array.from({ length: 8 }, (_, i) => ({
      companyId,
      dispatchNo: `DSP-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
      recipientName: i % 2 === 0 ? "Ahmedabad CG Road Branch" : customers[i % customers.length]?.name || "Customer",
      dispatchType: (i % 2 === 0 ? "SHOWROOM_TRANSFER" : "CUSTOMER_DELIVERY") as "SHOWROOM_TRANSFER" | "CUSTOMER_DELIVERY",
      totalPieces: (i % 4) + 1,
      totalNetWeightG: D(14 + i * 5).toFixed(4),
      courierOrHandover: i % 2 === 0 ? "Internal Sealed Courier" : "Counter Handover",
      status: (i % 3 === 0 ? "DISPATCHED" : "RECEIVED") as "DISPATCHED" | "RECEIVED",
      dispatchedBy: adminName,
    }));

    const start = new Date();
    start.setDate(1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    const salesTargets = ["Amitbhai Shah", "Rohan Mehta", "Komal Desai", "Priya Joshi"].map((nm, idx) => ({
      companyId,
      salespersonName: nm,
      periodLabel: start.toISOString().slice(0, 7),
      periodStart: start,
      periodEnd: end,
      targetAmountINR: D(1500000 + idx * 500000).toFixed(2),
      commissionPct: "1.000",
      bonusAmountINR: "25000.00",
    }));

    const vouchers = invoices.slice(0, 12).map((inv, i) => ({
      companyId,
      voucherNo: `OV-L-${stamp}-${String(i + 1).padStart(4, "0")}`,
      voucherType: i % 3 === 0 ? "RECEIPT" : "SALES",
      sourceType: "SALE_INVOICE",
      sourceId: inv.id,
      partyName: customers[i % customers.length]?.name || "Customer",
      amountINR: inv.grandTotal,
      gstAmountINR: inv.gstAmount,
      narration: `Auto voucher for ${inv.invoiceNo}`,
      status: (i % 3 === 0 ? "PENDING_APPROVAL" : "APPROVED") as "PENDING_APPROVAL" | "APPROVED",
    }));

    const batchOps: Array<[string, Promise<unknown>]> = [];
    if (goldSchemes.length) batchOps.push(["Gold Schemes", prisma.goldScheme.createMany({ data: goldSchemes, skipDuplicates: true })]);
    if (rateLocks.length) batchOps.push(["Rate Locks", prisma.rateLockBooking.createMany({ data: rateLocks, skipDuplicates: true })]);
    if (approvalMemos.length) batchOps.push(["Approval Memos", prisma.approvalMemo.createMany({ data: approvalMemos, skipDuplicates: true })]);
    if (oldGolds.length) batchOps.push(["Old Gold", prisma.oldGoldExchange.createMany({ data: oldGolds, skipDuplicates: true })]);
    if (repairs.length) batchOps.push(["Repairs", prisma.repairOrder.createMany({ data: repairs, skipDuplicates: true })]);
    if (customerOrders.length) batchOps.push(["Customer Orders", prisma.customerOrder.createMany({ data: customerOrders, skipDuplicates: true })]);
    if (salesReturns.length) batchOps.push(["Sales Returns", prisma.salesReturn.createMany({ data: salesReturns, skipDuplicates: true })]);
    if (stockTransfers.length) batchOps.push(["Stock Transfers", prisma.stockTransfer.createMany({ data: stockTransfers, skipDuplicates: true })]);
    batchOps.push(["Vendor Outsource", prisma.vendorOutsourceJob.createMany({ data: vendorJobs, skipDuplicates: true })]);
    batchOps.push(["Vault Register", prisma.vaultRegisterEntry.createMany({ data: vaultEntries, skipDuplicates: true })]);
    batchOps.push(["Dispatches", prisma.dispatchRecord.createMany({ data: dispatches, skipDuplicates: true })]);
    batchOps.push(["Sales Targets", prisma.salesTarget.createMany({ data: salesTargets, skipDuplicates: true })]);
    if (vouchers.length) batchOps.push(["OrnaVouchers", prisma.ornaVoucher.createMany({ data: vouchers, skipDuplicates: true })]);

    const results = await Promise.allSettled(batchOps.map(([, p]) => p));
    const skipped: string[] = [];
    results.forEach((r, idx) => {
      if (r.status === "rejected") {
        skipped.push(batchOps[idx][0]);
        console.warn(`[populate-extra] skipped ${batchOps[idx][0]}:`, r.reason);
      }
    });

    for (const [station, dev, kind] of [
      ["COUNTER-1", "SCALE-01", "SCALE"],
      ["COUNTER-2", "RFID-01", "RFID"],
      ["WORKSHOP-1", "BARCODE-01", "BARCODE"],
    ] as const) {
      await prisma.stationHealthHeartbeat.upsert({
        where: { companyId_stationCode_deviceId: { companyId, stationCode: station, deviceId: dev } },
        create: { companyId, stationCode: station, deviceId: dev, deviceKind: kind, status: "HEALTHY", lastGoodAt: new Date() },
        update: { status: "HEALTHY", lastGoodAt: new Date() },
      }).catch((e) => {
        console.warn(`[populate-extra] skipped heartbeat ${station}:`, e);
        if (!skipped.includes("Station Heartbeats")) skipped.push("Station Heartbeats");
      });
    }

    const skippedNote = skipped.length ? ` (Skipped missing DB table(s): ${skipped.join(", ")})` : "";
    return NextResponse.json({
      ok: true,
      companyId,
      companyName: targetCompany.name,
      skipped,
      summary: `Remaining tabs populated for "${targetCompany.name}"! (Schemes: +${goldSchemes.length}, Rate Locks: +${rateLocks.length}, Memos: +${approvalMemos.length}, Old Gold: +${oldGolds.length}, Repairs: +${repairs.length}, Orders: +${customerOrders.length}, Returns: +${salesReturns.length}, Transfers: +${stockTransfers.length}, Outsource: +${vendorJobs.length}, Vault Days: +${vaultEntries.length}, Vouchers: +${vouchers.length})${skippedNote}`,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown server error while populating remaining tabs.";
    console.error("[populate-extra] error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
