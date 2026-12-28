import "dotenv/config";
import { PrismaClient } from "@prisma/client";
import { D } from "../src/lib/decimal";

const prisma = new PrismaClient();
const COMPANY_ID = process.env.SEED_COMPANY_ID || "cmxxfzqn20000ud1gkrq2r9gn"; // Harshit Jwellers
const CITIES = ["Ahmedabad", "Rajkot", "Surat", "Vadodara", "Jamnagar", "Bhavnagar", "Junagadh", "Anand", "Gandhinagar", "Mehsana"];
const STAMP = Date.now().toString().slice(-5);

async function main() {
  const admin = await prisma.user.findFirst({ where: { companyId: COMPANY_ID, role: { in: ["SUPERADMIN", "OWNER"] } } });
  if (!admin) throw new Error("Admin not found");

  const [customers, suppliers, karigars, products, invoices, prodOrders] = await Promise.all([
    prisma.customer.findMany({ where: { companyId: COMPANY_ID }, take: 120 }),
    prisma.supplier.findMany({ where: { companyId: COMPANY_ID } }),
    prisma.karigar.findMany({ where: { companyId: COMPANY_ID }, take: 50 }),
    prisma.product.findMany({ where: { companyId: COMPANY_ID }, take: 100 }),
    prisma.saleInvoice.findMany({ where: { companyId: COMPANY_ID }, take: 40 }),
    prisma.productionOrder.findMany({ where: { companyId: COMPANY_ID }, take: 20 }),
  ]);

  // 1. Stone Store (+40 individual diamonds & gemstones + append-only movements)
  const stoneShapes = ["Round", "Princess", "Oval", "Pear", "Emerald", "Cushion", "Marquise"];
  const stoneColors = ["D", "E", "F", "G", "H"];
  const stoneClarities = ["IF", "VVS1", "VVS2", "VS1", "VS2"];
  const stoneTypes = ["DIAMOND", "DIAMOND", "EMERALD", "RUBY", "SAPPHIRE"];
  const stoneStatuses = ["AVAILABLE", "AVAILABLE", "AVAILABLE", "ON_MEMO", "WITH_KARIGAR", "SET", "SOLD"] as const;
  const stoneBase = await prisma.stone.count({ where: { companyId: COMPANY_ID } });
  for (let i = 0; i < 40; i++) {
    const stoneNo = `ST-HJ-${STAMP}-${String(stoneBase + i + 1).padStart(3, "0")}`;
    const status = stoneStatuses[i % stoneStatuses.length];
    const carat = D(0.25 + (i % 15) * 0.12).toFixed(4);
    const cost = D(12000 + i * 3800).toFixed(2);
    const st = await prisma.stone.create({
      data: {
        companyId: COMPANY_ID,
        stoneNo,
        stoneType: stoneTypes[i % stoneTypes.length],
        certificateNo: i % 2 === 0 ? `GIA-${2400000 + i * 113}` : `IGI-${5100000 + i * 97}`,
        labName: i % 2 === 0 ? "GIA" : "IGI",
        carat,
        shape: stoneShapes[i % stoneShapes.length],
        colorGrade: stoneColors[i % stoneColors.length],
        clarityGrade: stoneClarities[i % stoneClarities.length],
        cutGrade: i % 3 === 0 ? "Excellent" : "Very Good",
        lotNo: `LOT-${(i % 6) + 1}`,
        sourceType: "PURCHASE",
        ownershipType: "BUSINESS",
        supplierId: suppliers[i % suppliers.length]?.id ?? null,
        costInr: cost,
        currentStatus: status,
        createdBy: admin.name,
      },
    });
    await prisma.stoneMovement.create({
      data: {
        companyId: COMPANY_ID,
        stoneId: st.id,
        movementType: "PURCHASE_RECEIPT",
        toStatus: status,
        supplierId: suppliers[i % suppliers.length]?.id ?? null,
        costInr: cost,
        reference: stoneNo,
        notes: "Initial stone intake",
        recordedById: admin.id,
        idempotencyKey: `turbo-sm-${st.id}`,
      },
    });
  }
  console.log("Stone Store: +40 stones & movements added");

  // 2. Raw Materials (+10 batches: Gold Bars, Alloys, Silver Grain, Scrap)
  const rawDefs = [
    ["RM-24K-BAR1", "24K Fine Gold Bar (MMTC)", "GOLD_BAR", "GOLD", "24K (999)", "99.9000", "GRAM", "250.0000", "12731.00"],
    ["RM-22K-GRAIN", "22K Casting Grain (916)", "GOLD_BAR", "GOLD", "22K (916)", "91.6000", "GRAM", "480.0000", "11670.00"],
    ["RM-18K-GRAIN", "18K Rose Gold Grain", "GOLD_BAR", "GOLD", "18K (750)", "75.0000", "GRAM", "185.0000", "9549.00"],
    ["RM-ALLOY-YEL", "Yellow Master Alloy", "ALLOY", null, "Alloy", null, "GRAM", "600.0000", "22.00"],
    ["RM-ALLOY-ROS", "Rose Copper Alloy", "ALLOY", null, "Alloy", null, "GRAM", "320.0000", "18.00"],
    ["RM-SIL-GRAIN", "Silver 999 Granules", "SILVER_GRAIN", "SILVER", "Silver 999", "99.9000", "GRAM", "2400.0000", "165.00"],
    ["RM-SCRAP-SPR", "Casting Sprue Return", "SCRAP", "GOLD", "22K (916)", "91.6000", "GRAM", "64.5000", "11670.00"],
    ["RM-SCRAP-FIL", "Bench Filing Dust Lot", "SCRAP", "GOLD", "22K (916)", "88.0000", "GRAM", "28.4000", "11200.00"],
    ["RM-FIND-CLSP", "22K Lobster Clasps", "FINDING", "GOLD", "22K (916)", "91.6000", "PIECE", "120.0000", "1450.00"],
    ["RM-FIND-SCRW", "Earring Screw Backs", "FINDING", "GOLD", "22K (916)", "91.6000", "PIECE", "250.0000", "480.00"],
  ] as const;
  for (const [code, name, mType, metal, pLabel, pPct, unit, qty, cost] of rawDefs) {
    const exists = await prisma.rawMaterial.findUnique({ where: { companyId_code: { companyId: COMPANY_ID, code } } });
    if (exists) continue;
    await prisma.rawMaterial.create({
      data: {
        companyId: COMPANY_ID,
        code,
        name,
        materialType: mType,
        metalType: metal as "GOLD" | "SILVER" | null,
        purityLabel: pLabel,
        purityPct: pPct,
        unit,
        stockQty: qty,
        avgCostPerUnit: cost,
      },
    });
  }
  console.log("Raw Materials: ensured 10 realistic batches");

  // 3. 3D CAD & Design Catalogue (+15)
  const designNames = [
    ["DES-NK-01", "Maharani Bridal Haar", "Necklace", "Temple", "42.5"],
    ["DES-NK-02", "Kundan Choker Royale", "Necklace", "Kundan", "34.0"],
    ["DES-MS-01", "Solitaire V-Mangalsutra", "Mangalsutra", "Modern", "11.5"],
    ["DES-MS-02", "Black-Bead Classic Patti", "Mangalsutra", "Traditional", "14.2"],
    ["DES-RG-01", "Halo Engagement Ring", "Ring", "Modern", "4.4"],
    ["DES-RG-02", "Gents Lion Crest Ring", "Ring", "Antique", "7.8"],
    ["DES-ER-01", "Peacock Meenakari Jhumka", "Earring", "Traditional", "12.0"],
    ["DES-ER-02", "Diamond Drop Bali", "Earring", "Minimal", "5.2"],
    ["DES-BG-01", "CNC Rajkot Patla", "Bangle", "Traditional", "26.0"],
    ["DES-BG-02", "Antique Nakshi Kada", "Bangle", "Antique", "32.5"],
    ["DES-BR-01", "Gents Box Link Lucky", "Bracelet", "Classic", "19.5"],
    ["DES-BR-02", "Tennis Solitaire Bracelet", "Bracelet", "Luxury", "12.4"],
    ["DES-CH-01", "Italian Rope Chain", "Chain", "Modern", "13.0"],
    ["DES-PD-01", "Om Diamond Pendant", "Pendant", "Spiritual", "4.8"],
    ["DES-PY-01", "Bridal Silver Ghungroo Payal", "Payal", "Traditional", "82.0"],
  ];
  for (const [code, name, category, style, wt] of designNames) {
    const exists = await prisma.designItem.findUnique({ where: { companyId_designCode: { companyId: COMPANY_ID, designCode: code } } });
    if (exists) continue;
    await prisma.designItem.create({
      data: { companyId: COMPANY_ID, designCode: code, name, category, style, targetWeightG: D(wt).toFixed(4), purityLabel: category === "Payal" ? "Silver 999" : "22K (916)", estimatedHours: D(10 + Math.random() * 14).toFixed(2) },
    });
  }
  console.log("3D CAD Designs: ensured 15 catalogue designs");

  // 4. Purchases (+25 supplier bills)
  const purBase = await prisma.purchaseEntry.count({ where: { companyId: COMPANY_ID } });
  for (let i = 0; i < 25; i++) {
    const sup = suppliers[i % suppliers.length];
    if (!sup) break;
    const wt = D(15 + (i % 10) * 8);
    const rate = D(i % 4 === 0 ? 12731 : 11670);
    const sub = wt.mul(rate).toDecimalPlaces(2);
    const gst = sub.mul("0.03").toDecimalPlaces(2);
    const tot = sub.plus(gst);
    const billDate = new Date(Date.now() - (i % 28) * 86400000);
    await prisma.purchaseEntry.create({
      data: {
        companyId: COMPANY_ID,
        purchaseNo: `PUR-HJ-${STAMP}-${String(purBase + i + 1).padStart(4, "0")}`,
        supplierId: sup.id,
        supplierBillNo: `SB-${202600 + i}`,
        billDate,
        subtotal: sub.toFixed(2),
        gstAmount: gst.toFixed(2),
        totalAmount: tot.toFixed(2),
        paidAmount: i % 3 === 0 ? tot.div(2).toFixed(2) : tot.toFixed(2),
        createdBy: admin.name,
        items: {
          create: {
            itemName: i % 4 === 0 ? "24K Fine Gold Bullion" : "22K Jewellery Lot",
            category: i % 4 === 0 ? "Coin" : "Necklace",
            purityLabel: i % 4 === 0 ? "24K (999)" : "22K (916)",
            purityPct: i % 4 === 0 ? "99.9000" : "91.6000",
            netWeightG: wt.toFixed(4),
            qty: 1,
            ratePerGram: rate.toFixed(2),
            lineTotal: sub.toFixed(2),
          },
        },
      },
    });
  }
  console.log("Purchases: +25 supplier bills added");

  // 5. Customer Orders (+20)
  const ordBase = await prisma.customerOrder.count({ where: { companyId: COMPANY_ID } });
  const ordStatuses = ["CONFIRMED", "IN_PRODUCTION", "READY", "DELIVERED"];
  for (let i = 0; i < 20; i++) {
    const cust = customers[(i * 2) % customers.length];
    const prod = products[i % products.length];
    if (!cust || !prod) continue;
    const est = D(Number(prod.netWeightG) * 12400).toDecimalPlaces(2);
    await prisma.customerOrder.create({
      data: {
        companyId: COMPANY_ID,
        orderNo: `CO-HJ-${STAMP}-${String(ordBase + i + 1).padStart(4, "0")}`,
        orderType: i % 5 === 0 ? "WHOLESALE" : "RETAIL",
        customerId: cust.id,
        title: `Custom ${prod.name}`,
        category: prod.category,
        purityLabel: prod.purityLabel,
        targetWeightG: prod.netWeightG,
        quantity: 1,
        estimatedPrice: est.toFixed(2),
        advancePaid: est.mul("0.25").toDecimalPlaces(2).toFixed(2),
        dueDate: new Date(Date.now() + (i - 4) * 86400000),
        status: ordStatuses[i % ordStatuses.length],
        createdBy: admin.name,
      },
    });
  }
  console.log("Customer Orders: +20 added");

  // 6. Sales Returns (+6)
  const retBase = await prisma.salesReturn.count({ where: { companyId: COMPANY_ID } });
  for (let i = 0; i < Math.min(6, invoices.length); i++) {
    const inv = invoices[i];
    await prisma.salesReturn.create({
      data: {
        companyId: COMPANY_ID,
        returnNo: `SR-HJ-${STAMP}-${String(retBase + i + 1).padStart(3, "0")}`,
        saleInvoiceId: inv.id,
        reason: i % 2 === 0 ? "Size exchange requested" : "Upgrade to heavier design",
        refundAmount: D(inv.grandTotal).mul("0.2").toDecimalPlaces(2).toFixed(2),
        refundMode: "CREDIT_NOTE",
        restocked: true,
        createdBy: admin.name,
      },
    });
  }
  console.log("Sales Returns: +6 added");

  // 7. Branches (+3) & Stock Transfers (+12)
  const brDefs = [
    ["RJK-01", "Rajkot Main Showroom", "Rajkot", true],
    ["AMD-02", "Ahmedabad CG Road Branch", "Ahmedabad", false],
    ["SRT-03", "Surat Ring Road Branch", "Surat", false],
  ] as const;
  const branchRows = [];
  for (const [code, name, city, isMain] of brDefs) {
    const br = await prisma.branch.upsert({
      where: { companyId_code: { companyId: COMPANY_ID, code } },
      create: { companyId: COMPANY_ID, code, name, city, isMain },
      update: {},
    });
    branchRows.push(br);
  }
  const trfBase = await prisma.stockTransfer.count({ where: { companyId: COMPANY_ID } });
  for (let i = 0; i < 12; i++) {
    const prod = products[i % products.length];
    const fromBr = branchRows[i % branchRows.length];
    const toBr = branchRows[(i + 1) % branchRows.length];
    if (!prod) continue;
    await prisma.stockTransfer.create({
      data: {
        companyId: COMPANY_ID,
        challanNo: `TRF-HJ-${STAMP}-${String(trfBase + i + 1).padStart(3, "0")}`,
        fromBranchId: fromBr.id,
        toBranchId: toBr.id,
        productCode: prod.code,
        itemName: prod.name,
        purityLabel: prod.purityLabel,
        qty: 1,
        grossWeightG: prod.grossWeightG,
        netWeightG: prod.netWeightG,
        status: i % 3 === 0 ? "DISPATCHED" : "RECEIVED",
        dispatchedBy: admin.name,
        receivedBy: i % 3 === 0 ? null : "Branch Manager",
        receivedAt: i % 3 === 0 ? null : new Date(),
      },
    });
  }
  console.log("Branches: 3 • Stock Transfers: +12 added");

  // 8. Vendor Outsource Jobs (+12)
  const voBase = await prisma.vendorOutsourceJob.count({ where: { companyId: COMPANY_ID } });
  const procTypes = ["HALLMARK_PREP", "PLATING", "SETTING", "POLISHING", "ENGRAVING", "CAD"];
  const voStatuses = ["SENT", "PARTIAL", "RECEIVED", "SETTLED"];
  for (let i = 0; i < 12; i++) {
    const wt = D(18 + i * 4.5);
    await prisma.vendorOutsourceJob.create({
      data: {
        companyId: COMPANY_ID,
        challanNo: `VOS-HJ-${STAMP}-${String(voBase + i + 1).padStart(3, "0")}`,
        vendorName: `${CITIES[i % CITIES.length]} ${procTypes[i % procTypes.length]} Hub`,
        processType: procTypes[i % procTypes.length],
        itemDescription: `Batch of ${i + 2} gold ornaments`,
        weightSentG: wt.toFixed(4),
        weightReceivedG: i % 4 === 0 ? "0.0000" : wt.minus("0.15").toFixed(4),
        processLossG: i % 4 === 0 ? "0.0000" : "0.1500",
        ratePerG: "45.00",
        totalChargeINR: wt.mul(45).toDecimalPlaces(2).toFixed(2),
        status: voStatuses[i % voStatuses.length],
        dueAt: new Date(Date.now() + (i - 2) * 86400000),
        createdBy: admin.name,
      },
    });
  }
  console.log("Vendor Outsource Jobs: +12 added");

  // 9. Vault Register (+15 daily entries)
  for (let d = 14; d >= 0; d--) {
    const entryDate = new Date();
    entryDate.setHours(0, 0, 0, 0);
    entryDate.setDate(entryDate.getDate() - d);
    const openG = D(1250 + d * 8.5);
    const closeG = openG.minus(d % 5 === 0 ? 0.02 : 0);
    await prisma.vaultRegisterEntry.create({
      data: {
        companyId: COMPANY_ID,
        entryDate,
        openingGoldG: openG.toFixed(4),
        closingGoldG: closeG.toFixed(4),
        varianceGoldG: closeG.minus(openG).toFixed(4),
        openingCashINR: D(245000 + d * 12000).toFixed(2),
        closingCashINR: D(285000 + d * 15000).toFixed(2),
        openedBy: admin.name,
        closedBy: admin.name,
      },
    });
  }
  console.log("Vault Register: +15 days added");

  // 10. Dispatch Records (+10), Loyalty (+15), Family Gift Plans (+10), Sales Targets (+4), E-Invoices (+10)
  const dispBase = await prisma.dispatchRecord.count({ where: { companyId: COMPANY_ID } });
  for (let i = 0; i < 10; i++) {
    await prisma.dispatchRecord.create({
      data: {
        companyId: COMPANY_ID,
        dispatchNo: `DSP-HJ-${STAMP}-${String(dispBase + i + 1).padStart(3, "0")}`,
        recipientName: i % 2 === 0 ? "Ahmedabad CG Road Branch" : customers[i % customers.length]?.name || "Customer",
        dispatchType: i % 2 === 0 ? "SHOWROOM_TRANSFER" : "CUSTOMER_DELIVERY",
        totalPieces: (i % 4) + 1,
        totalNetWeightG: D(14.5 + i * 6.2).toFixed(4),
        courierOrHandover: i % 2 === 0 ? "Internal Sealed Courier" : "Counter Handover",
        status: i % 3 === 0 ? "DISPATCHED" : "RECEIVED",
        dispatchedBy: admin.name,
      },
    });
  }
  for (let i = 0; i < 15; i++) {
    const cust = customers[i % customers.length];
    if (!cust) continue;
    await prisma.loyaltyTransaction.create({
      data: {
        companyId: COMPANY_ID,
        customerId: cust.id,
        direction: "EARN",
        points: 250 + i * 50,
        balanceAfter: 250 + i * 50,
        reason: "Gold jewellery purchase reward",
        createdBy: admin.name,
      },
    });
  }
  const targetNames = ["Amitbhai Shah", "Rohan Mehta", "Komal Desai", "Priya Joshi"];
  for (let i = 0; i < targetNames.length; i++) {
    const start = new Date();
    start.setDate(1);
    const end = new Date(start.getFullYear(), start.getMonth() + 1, 0);
    await prisma.salesTarget.create({
      data: {
        companyId: COMPANY_ID,
        salespersonName: targetNames[i],
        periodLabel: start.toISOString().slice(0, 7),
        periodStart: start,
        periodEnd: end,
        targetAmountINR: D(1500000 + i * 500000).toFixed(2),
        commissionPct: "1.000",
        bonusAmountINR: "25000.00",
      },
    });
  }
  for (let i = 0; i < Math.min(10, invoices.length); i++) {
    const inv = invoices[i];
    const taxable = D(inv.subtotal);
    const halfGst = D(inv.gstAmount).div(2).toDecimalPlaces(2);
    const exists = await prisma.eInvoiceRecord.findUnique({ where: { companyId_invoiceNo: { companyId: COMPANY_ID, invoiceNo: inv.invoiceNo } } });
    if (exists) continue;
    await prisma.eInvoiceRecord.create({
      data: {
        companyId: COMPANY_ID,
        saleInvoiceId: inv.id,
        invoiceNo: inv.invoiceNo,
        buyerName: customers[i % customers.length]?.name || "Walk-in",
        taxableValue: taxable.toFixed(2),
        cgstAmount: halfGst.toFixed(2),
        sgstAmount: halfGst.toFixed(2),
        totalValue: D(inv.grandTotal).toFixed(2),
        status: i % 2 === 0 ? "JSON_EXPORTED" : "DRAFT",
        createdBy: admin.name,
      },
    });
  }
  console.log("Dispatch (+10), Loyalty (+15), Sales Targets (+4), E-Invoices (+10) added");

  // 11. Extra OrnaVouchers (+15)
  const vBase = await prisma.ornaVoucher.count({ where: { companyId: COMPANY_ID } });
  for (let i = 0; i < Math.min(15, invoices.length); i++) {
    const inv = invoices[i];
    await prisma.ornaVoucher.create({
      data: {
        companyId: COMPANY_ID,
        voucherNo: `OV-HJ-${STAMP}-${String(vBase + i + 1).padStart(4, "0")}`,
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

  console.log("\n=== ALL TABS TURBO-FILLED FOR HARSHIT JWELLERS! ===");
  console.log(`Karigars available: ${karigars.length} | Prod Orders: ${prodOrders.length}`);
}

main()
  .catch((e) => {
    console.error("Turbo fill error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
