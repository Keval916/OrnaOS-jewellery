import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D, toFineWeight } from "@/lib/decimal";

export const maxDuration = 60;

const CITIES = ["Ahmedabad", "Rajkot", "Surat", "Vadodara", "Jamnagar", "Bhavnagar", "Junagadh", "Anand", "Gandhinagar", "Mehsana"];

export async function POST(req: Request) {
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

  const [customers, products, invoices, existingRates] = await Promise.all([
    prisma.customer.findMany({ where: { companyId }, take: 80 }),
    prisma.product.findMany({ where: { companyId }, take: 60 }),
    prisma.saleInvoice.findMany({ where: { companyId }, take: 30 }),
    prisma.metalRate.findMany({ where: { companyId }, orderBy: { effectiveAt: "desc" } }),
  ]);

  const ratesMap: Record<string, number> = {};
  for (const r of existingRates) if (!(r.purityLabel in ratesMap)) ratesMap[r.purityLabel] = Number(r.ratePerGram);
  const rate24k = ratesMap["24K (999)"] ?? 12600;
  const rate22k = ratesMap["22K (916)"] ?? 11550;

  // 1. Raw Materials (10 batches)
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
  for (const [code, name, mType, metal, pLabel, pPct, unit, qty, cost] of rawDefs) {
    const exists = await prisma.rawMaterial.findUnique({ where: { companyId_code: { companyId, code } } });
    if (exists) continue;
    await prisma.rawMaterial.create({
      data: { companyId, code, name, materialType: mType, metalType: metal as "GOLD" | "SILVER" | null, purityLabel: pLabel, purityPct: pPct, unit, stockQty: qty, avgCostPerUnit: cost },
    });
  }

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
  for (const [code, name, category, style, wt] of designDefs) {
    const exists = await prisma.designItem.findUnique({ where: { companyId_designCode: { companyId, designCode: code } } });
    if (exists) continue;
    await prisma.designItem.create({
      data: { companyId, designCode: code, name, category, style, targetWeightG: D(wt).toFixed(4), purityLabel: category === "Payal" ? "Silver 999" : "22K (916)", estimatedHours: "14.00" },
    });
  }

  // 3. Gold Schemes (8), Rate Locks (6), Approval Memos (6)
  const schBase = await prisma.goldScheme.count({ where: { companyId } });
  for (let i = schBase; i < 8; i++) {
    const c = customers[i % customers.length];
    if (!c) break;
    const monthly = 5000 + i * 2500;
    const paid = (i % 7) + 2;
    await prisma.goldScheme.create({
      data: {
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
        status: "ACTIVE",
        maturityDate: new Date(Date.now() + 180 * 86400000),
      },
    });
  }
  const rlBase = await prisma.rateLockBooking.count({ where: { companyId } });
  for (let i = rlBase; i < 6; i++) {
    const c = customers[(i + 3) % customers.length];
    if (!c) break;
    const wt = 10 + i * 5;
    const tot = wt * rate22k;
    const adv = Math.round(tot * 0.25);
    await prisma.rateLockBooking.create({
      data: {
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
        status: "ACTIVE",
        createdBy: adminName,
      },
    });
  }
  const mBase = await prisma.approvalMemo.count({ where: { companyId } });
  for (let i = mBase; i < 6; i++) {
    const c = customers[(i + 6) % customers.length];
    const p = products[i % products.length];
    if (!c || !p) break;
    await prisma.approvalMemo.create({
      data: {
        companyId,
        memoNo: `JGD-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        partyName: c.name,
        partyPhone: c.phone,
        partyType: i % 2 === 0 ? "CUSTOMER" : "WHOLESALER",
        itemDescription: p.name,
        itemCode: p.code,
        purityLabel: p.purityLabel,
        grossWeightG: p.grossWeightG,
        estimatedValue: D(Number(p.netWeightG) * rate22k).toFixed(2),
        returnDueAt: new Date(Date.now() + (i < 2 ? -1 : i + 3) * 86400000),
        status: "ON_APPROVAL",
        createdBy: adminName,
      },
    });
  }

  // 4. Old Gold Exchanges (10), Repairs (10), Customer Orders (15), Sales Returns (5)
  for (let i = 0; i < 10; i++) {
    const c = customers[(i * 2) % customers.length];
    if (!c) break;
    const gross = D(8 + i * 2);
    const fine = toFineWeight(gross, 89.6);
    await prisma.oldGoldExchange.create({
      data: {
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
      },
    });
    await prisma.repairOrder.create({
      data: {
        companyId,
        repairNo: `REP-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        customerId: c.id,
        itemDescription: i % 2 === 0 ? "Gold Chain Clasp Repair" : "Ring Resizing & Polish",
        issueNotes: i % 2 === 0 ? "Solder hook & ultrasonic polish" : "Resize +1 size & polish",
        receivedWeightG: D(6.5 + i * 1.1).toFixed(4),
        estimatedCharge: D(450 + i * 100).toFixed(2),
        dueDate: new Date(Date.now() + (i - 2) * 86400000),
        status: i < 4 ? "DELIVERED" : i < 7 ? "IN_WORKSHOP" : "RECEIVED",
        createdBy: adminName,
      },
    });
  }
  const coStatuses = ["CONFIRMED", "IN_PRODUCTION", "READY", "DELIVERED"];
  for (let i = 0; i < Math.min(15, customers.length); i++) {
    const c = customers[i];
    const p = products[i % products.length];
    if (!c || !p) continue;
    const est = D(Number(p.netWeightG) * rate22k).toDecimalPlaces(2);
    await prisma.customerOrder.create({
      data: {
        companyId,
        orderNo: `CO-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        orderType: i % 4 === 0 ? "WHOLESALE" : "RETAIL",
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
      },
    });
  }
  for (let i = 0; i < Math.min(5, invoices.length); i++) {
    const inv = invoices[i];
    await prisma.salesReturn.create({
      data: {
        companyId,
        returnNo: `SR-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        saleInvoiceId: inv.id,
        reason: i % 2 === 0 ? "Size exchange requested" : "Upgrade to heavier design",
        refundAmount: D(inv.grandTotal).mul("0.2").toDecimalPlaces(2).toFixed(2),
        refundMode: "CREDIT_NOTE",
        restocked: true,
        createdBy: adminName,
      },
    });
  }

  // 5. Branches (3), Stock Transfers (10), Vendor Outsource (10), Vault Register (15 days), Dispatches (8), Sales Targets (4), Vouchers (12), Station Heartbeats (3)
  const brRows = [];
  for (const [code, name, city, isMain] of [
    ["RJK-01", "Rajkot Main Showroom", "Rajkot", true],
    ["AMD-02", "Ahmedabad CG Road Branch", "Ahmedabad", false],
    ["SRT-03", "Surat Ring Road Branch", "Surat", false],
  ] as const) {
    brRows.push(await prisma.branch.upsert({ where: { companyId_code: { companyId, code } }, create: { companyId, code, name, city, isMain }, update: {} }));
  }
  for (let i = 0; i < Math.min(10, products.length); i++) {
    const p = products[i];
    await prisma.stockTransfer.create({
      data: {
        companyId,
        challanNo: `TRF-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        fromBranchId: brRows[i % 3].id,
        toBranchId: brRows[(i + 1) % 3].id,
        productCode: p.code,
        itemName: p.name,
        purityLabel: p.purityLabel,
        qty: 1,
        grossWeightG: p.grossWeightG,
        netWeightG: p.netWeightG,
        status: i % 3 === 0 ? "DISPATCHED" : "RECEIVED",
        dispatchedBy: adminName,
        receivedBy: i % 3 === 0 ? null : "Branch Manager",
      },
    });
  }
  const procs = ["HALLMARK_PREP", "PLATING", "SETTING", "POLISHING", "ENGRAVING"];
  for (let i = 0; i < 10; i++) {
    const wt = D(16 + i * 4);
    await prisma.vendorOutsourceJob.create({
      data: {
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
        status: i % 3 === 0 ? "SENT" : "RECEIVED",
        dueAt: new Date(Date.now() + (i - 2) * 86400000),
        createdBy: adminName,
      },
    });
  }
  for (let d = 14; d >= 0; d--) {
    const entryDate = new Date();
    entryDate.setHours(0, 0, 0, 0);
    entryDate.setDate(entryDate.getDate() - d);
    const openG = D(1250 + d * 8);
    await prisma.vaultRegisterEntry.create({
      data: { companyId, entryDate, openingGoldG: openG.toFixed(4), closingGoldG: openG.toFixed(4), varianceGoldG: "0.0000", openingCashINR: "250000.00", closingCashINR: "285000.00", openedBy: adminName, closedBy: adminName },
    });
  }
  for (let i = 0; i < 8; i++) {
    await prisma.dispatchRecord.create({
      data: {
        companyId,
        dispatchNo: `DSP-L-${stamp}-${String(i + 1).padStart(3, "0")}`,
        recipientName: i % 2 === 0 ? "Ahmedabad CG Road Branch" : customers[i % customers.length]?.name || "Customer",
        dispatchType: i % 2 === 0 ? "SHOWROOM_TRANSFER" : "CUSTOMER_DELIVERY",
        totalPieces: (i % 4) + 1,
        totalNetWeightG: D(14 + i * 5).toFixed(4),
        courierOrHandover: i % 2 === 0 ? "Internal Sealed Courier" : "Counter Handover",
        status: i % 3 === 0 ? "DISPATCHED" : "RECEIVED",
        dispatchedBy: adminName,
      },
    });
  }
  const start = new Date();
  start.setDate(1);
  const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
  for (const [idx, nm] of ["Amitbhai Shah", "Rohan Mehta", "Komal Desai", "Priya Joshi"].entries()) {
    await prisma.salesTarget.create({
      data: { companyId, salespersonName: nm, periodLabel: start.toISOString().slice(0, 7), periodStart: start, periodEnd: end, targetAmountINR: D(1500000 + idx * 500000).toFixed(2), commissionPct: "1.000", bonusAmountINR: "25000.00" },
    });
  }
  for (let i = 0; i < Math.min(12, invoices.length); i++) {
    const inv = invoices[i];
    await prisma.ornaVoucher.create({
      data: {
        companyId,
        voucherNo: `OV-L-${stamp}-${String(i + 1).padStart(4, "0")}`,
        voucherType: i % 3 === 0 ? "RECEIPT" : "SALES",
        sourceType: "SALE_INVOICE",
        sourceId: inv.id,
        partyName: customers[i % customers.length]?.name || "Customer",
        amountINR: inv.grandTotal,
        gstAmountINR: inv.gstAmount,
        narration: `Auto voucher for ${inv.invoiceNo}`,
        status: i % 3 === 0 ? "PENDING_APPROVAL" : "APPROVED",
      },
    });
  }
  for (const [station, dev, kind] of [
    ["COUNTER-1", "SCALE-01", "SCALE"],
    ["COUNTER-2", "RFID-01", "RFID"],
    ["WORKSHOP-1", "BARCODE-01", "BARCODE"],
  ] as const) {
    await prisma.stationHealthHeartbeat.upsert({
      where: { companyId_stationCode_deviceId: { companyId, stationCode: station, deviceId: dev } },
      create: { companyId, stationCode: station, deviceId: dev, deviceKind: kind, status: "HEALTHY", lastGoodAt: new Date() },
      update: { status: "HEALTHY", lastGoodAt: new Date() },
    });
  }

  return NextResponse.json({
    ok: true,
    companyId,
    companyName: targetCompany.name,
    summary: `All remaining tabs populated for "${targetCompany.name}" (Raw Materials, 3D CAD, Gold Schemes, Rate Locks, Jangad Memos, Old Gold, Repairs, Customer Orders, Sales Returns, 3 Branches, Transfers, Outsource Jobs, 15-Day Vault Register, Dispatches, Sales Targets, OrnaVouchers & Station Heartbeats)!`,
  });
}
