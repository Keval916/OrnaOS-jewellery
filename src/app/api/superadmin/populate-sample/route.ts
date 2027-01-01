import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { canPopulateDemo } from "@/lib/mission-safety";
import { prisma } from "@/lib/prisma";
import { D, calculateJewelleryPrice, inferPurityPercent, toFineWeight } from "@/lib/decimal";
import { appendFinancialLedger, appendMetalLedger } from "@/lib/ledger";
import { createOrGetContainer, postMovementEvent, registerTrackedEntity } from "@/lib/movement/command-service";

export const maxDuration = 60;

const FIRST_NAMES = [
  "Aarav", "Vivaan", "Aditya", "Rohan", "Karan", "Meet", "Harsh", "Dhruv", "Parth", "Yash",
  "Jay", "Nikhil", "Kunal", "Sagar", "Mehul", "Tejas", "Chirag", "Dipak", "Hitesh", "Jignesh",
  "Kalpesh", "Manish", "Nilesh", "Prashant", "Rajesh", "Suresh", "Dinesh", "Mahesh", "Ramesh", "Bhavesh",
  "Priya", "Anjali", "Neha", "Pooja", "Kavita", "Kinjal", "Mital", "Nidhi", "Riddhi", "Shruti",
  "Swati", "Sneha", "Tanvi", "Urvashi", "Vaishali", "Komal", "Dimple", "Hetal", "Janki", "Krupa",
];
const LAST_NAMES = [
  "Patel", "Shah", "Mehta", "Desai", "Joshi", "Trivedi", "Bhatt", "Vyas", "Pandya", "Dave",
  "Soni", "Zaveri", "Choksi", "Parikh", "Kothari", "Sanghvi", "Doshi", "Gandhi", "Modi", "Parmar",
];
const BENGALI_KARIGARS = [
  "Subhash Das", "Biswajit Mondal", "Kartik Ghosh", "Suman Banerjee", "Ratan Saha",
  "Tapas Paul", "Prabir Roy", "Debashish Sen", "Bapi Halder", "Tapan Karmakar",
  "Mithun Sardar", "Santu Dutta", "Biplab Biswas", "Sujoy Mukherjee", "Dipankar Pal",
  "Goutam Patra", "Nirmal Santra", "Raju Bera", "Kajal Majumdar", "Sanjoy Manna",
  "Prasanta Maity", "Asit Barman", "Dilip Naskar", "Bimal Jana", "Swapan Dey",
  "Bikash Samanta", "Rabin Koley", "Soumen Chakraborty", "Haripada Dolui", "Pintu Mali",
  "Uttam Bhunia", "Sankar Adak", "Manoj Bag", "Subir Pramanik", "Apu Chowdhury",
];
const CITIES = ["Ahmedabad", "Rajkot", "Surat", "Vadodara", "Jamnagar", "Bhavnagar", "Junagadh", "Anand", "Gandhinagar", "Mehsana"];
const K_TYPES = ["Making", "Setting", "Casting", "Filing", "Polishing", "Meenakari", "Kundan", "QC"];
const STAGES = ["CASTING", "FILING", "STONE_SETTING", "POLISHING", "QUALITY_CHECK", "COMPLETED"] as const;
const PAY_MODES = ["UPI", "CASH", "CARD", "BANK_TRANSFER"] as const;
const PRODUCTS = [
  { name: "Royal Bridal Necklace", category: "Necklace", purity: "22K (916)", gross: 42.5, stone: 2.1, mType: "PERCENTAGE" as const, mVal: 12, sChg: 8500, tray: "T-01" },
  { name: "Classic Temple Haar", category: "Necklace", purity: "22K (916)", gross: 36.2, stone: 1.4, mType: "PERCENTAGE" as const, mVal: 11, sChg: 5200, tray: "T-01" },
  { name: "Traditional Mangalsutra", category: "Mangalsutra", purity: "22K (916)", gross: 14.8, stone: 2.2, mType: "PER_GRAM" as const, mVal: 680, sChg: 1800, tray: "T-02" },
  { name: "Diamond Pendant Mangalsutra", category: "Mangalsutra", purity: "18K (750)", gross: 9.6, stone: 1.1, mType: "PER_GRAM" as const, mVal: 820, sChg: 14500, tray: "T-02" },
  { name: "Solitaire Engagement Ring", category: "Ring", purity: "18K (750)", gross: 4.2, stone: 0.35, mType: "PER_GRAM" as const, mVal: 750, sChg: 18000, tray: "T-03" },
  { name: "Ladies Filigree Gold Ring", category: "Ring", purity: "22K (916)", gross: 3.4, stone: 0.1, mType: "PER_GRAM" as const, mVal: 650, sChg: 0, tray: "T-03" },
  { name: "Gents Signet Crown Ring", category: "Ring", purity: "22K (916)", gross: 6.8, stone: 0, mType: "PER_GRAM" as const, mVal: 620, sChg: 0, tray: "T-03" },
  { name: "Peacock Jhumka Earrings", category: "Earring", purity: "22K (916)", gross: 11.2, stone: 0.6, mType: "PER_GRAM" as const, mVal: 790, sChg: 2400, tray: "T-04" },
  { name: "Daily Gold Stud Tops", category: "Earring", purity: "22K (916)", gross: 3.8, stone: 0.15, mType: "PER_GRAM" as const, mVal: 720, sChg: 0, tray: "T-04" },
  { name: "Gents Box Link Bracelet", category: "Bracelet", purity: "22K (916)", gross: 18.6, stone: 0, mType: "PER_GRAM" as const, mVal: 640, sChg: 0, tray: "T-05" },
  { name: "CNC Carving Patla Bangle", category: "Bangle", purity: "22K (916)", gross: 24.5, stone: 0, mType: "PER_GRAM" as const, mVal: 720, sChg: 0, tray: "T-06" },
  { name: "Italian Rope Chain", category: "Chain", purity: "22K (916)", gross: 11.8, stone: 0, mType: "PER_GRAM" as const, mVal: 540, sChg: 0, tray: "T-07" },
  { name: "Om Gold Pendant", category: "Pendant", purity: "22K (916)", gross: 4.5, stone: 0.1, mType: "PER_GRAM" as const, mVal: 700, sChg: 0, tray: "T-08" },
  { name: "Bridal Silver Payal Pair", category: "Payal", purity: "Silver 999", gross: 85.0, stone: 0, mType: "FIXED" as const, mVal: 1200, sChg: 0, tray: "T-09" },
  { name: "Laxmi 24K Gold Coin 5g", category: "Coin", purity: "24K (999)", gross: 5.0, stone: 0, mType: "FIXED" as const, mVal: 250, sChg: 0, tray: "T-10" },
];

export async function POST(req: Request) {
  if (!canPopulateDemo(process.env.NODE_ENV, process.env.ORNAOS_ISOLATED_DEMO)) {
      return NextResponse.json({ error: "Population is disabled outside an explicitly configured local demo environment." }, { status: 403 });
    }
    const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (session.user.role !== "SUPERADMIN") {
    return NextResponse.json({ error: "Only Platform Superadmin can populate live sample data." }, { status: 403 });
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

  const rates = await prisma.metalRate.findMany({ where: { companyId }, orderBy: { effectiveAt: "desc" } });
  const ratesMap: Record<string, number> = {};
  for (const r of rates) if (!(r.purityLabel in ratesMap)) ratesMap[r.purityLabel] = Number(r.ratePerGram);
  const getRate = (p: string) => ratesMap[p] ?? (p.includes("24K") ? 12600 : p.includes("18K") ? 9451 : p.includes("Silver") ? 160 : 11550);

  // 1. 60 Customers (skip duplicate phones)
  const existingPhones = new Set((await prisma.customer.findMany({ where: { companyId }, select: { phone: true } })).map((c) => c.phone));
  const custBatch = [];
  for (let i = 0; i < 60; i++) {
    const phone = `9825${String(110000 + i * 97).slice(-6)}`;
    if (existingPhones.has(phone)) continue;
    const city = CITIES[i % CITIES.length];
    custBatch.push({
      companyId,
      name: `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`,
      phone,
      city,
      address: `Main Road, ${city}`,
      ...(i % 5 === 0 ? { priceList: "SHOWROOM", makingDiscountPct: "10.0000", rateAdjustmentPerGram: "-50.00" } : {}),
    });
  }
  if (custBatch.length > 0) await prisma.customer.createMany({ data: custBatch });
  const customers = await prisma.customer.findMany({ where: { companyId }, take: 80 });

  // 2. 6 Suppliers
  if ((await prisma.supplier.count({ where: { companyId } })) < 6) {
    await prisma.supplier.createMany({
      data: ["Shree Bullion Mart", "Rajkot Gold Refinery", "Zaveri Bazaar Jewels", "Ahmedabad Diamond House", "Surat Solitaire Exports", "Bharat Hallmark Bullion"].map((name, i) => ({
        companyId,
        name,
        phone: `9909${String(210000 + i * 111).slice(-6)}`,
        city: CITIES[i % CITIES.length],
      })),
    });
  }
  const suppliers = await prisma.supplier.findMany({ where: { companyId }, take: 10 });

  // 3. 35 Bengali / Kolkata Karigars
  const existingKCodes = new Set((await prisma.karigar.findMany({ where: { companyId }, select: { code: true } })).map((k) => k.code));
  const kBatch = [];
  for (let i = 0; i < BENGALI_KARIGARS.length; i++) {
    const code = `KAR-${String(i + 1).padStart(3, "0")}`;
    if (existingKCodes.has(code)) continue;
    kBatch.push({
      companyId,
      code,
      name: BENGALI_KARIGARS[i],
      phone: `9724${String(310000 + i * 89).slice(-6)}`,
      karigarType: K_TYPES[i % K_TYPES.length],
      specialty: `${K_TYPES[i % K_TYPES.length]} Specialist`,
      city: i % 2 === 0 ? "Kolkata" : CITIES[i % CITIES.length],
      state: i % 2 === 0 ? "West Bengal" : "Gujarat",
      wastageAllowancePct: "1.5000",
      maxConcurrentJobs: 5,
    });
  }
  if (kBatch.length > 0) await prisma.karigar.createMany({ data: kBatch });
  const karigars = await prisma.karigar.findMany({ where: { companyId, isActive: true }, orderBy: { code: "asc" } });

  // 4. 30 Products + Movement Journal + RFID Tags
  const vault = await createOrGetContainer(prisma, { companyId, containerKind: "VAULT", code: "MAIN-VAULT", name: "Main Showroom Vault" });
  const prodStart = await prisma.product.count({ where: { companyId } });
  const addedProds = [];
  for (let i = 0; i < PRODUCTS.length * 2; i++) {
    const tpl = PRODUCTS[i % PRODUCTS.length];
    const code = `HJ-${tpl.category.slice(0, 3).toUpperCase()}-${String(prodStart + i + 1).padStart(4, "0")}`;
    const already = await prisma.product.findUnique({ where: { companyId_code: { companyId, code } } });
    if (already) continue;
    const net = D(tpl.gross).minus(tpl.stone);
    const pPct = inferPurityPercent(tpl.purity);
    const qty: number = 3;
    const prod = await prisma.product.create({
      data: {
        companyId,
        code,
        barcodeValue: code,
        name: i >= PRODUCTS.length ? `${tpl.name} II` : tpl.name,
        category: tpl.category,
        metalType: tpl.purity.includes("Silver") ? "SILVER" : "GOLD",
        purityLabel: tpl.purity,
        purityPct: pPct.toFixed(4),
        grossWeightG: D(tpl.gross).toFixed(4),
        stoneWeightG: D(tpl.stone).toFixed(4),
        netWeightG: net.toFixed(4),
        makingChargeType: tpl.mType,
        makingChargeVal: D(tpl.mVal).toFixed(2),
        stoneCharges: D(tpl.sChg).toFixed(2),
        wastagePct: "0.0000",
        huidCode: `HUID${String(200000 + i * 41)}`,
        locationTray: tpl.tray,
        stockQty: qty,
        status: "IN_STOCK",
      },
    });
    const tray = await createOrGetContainer(prisma, { companyId, containerKind: "TRAY", code: tpl.tray, name: `Display Tray ${tpl.tray}`, parentContainerId: vault.id });
    const tracked = await registerTrackedEntity(prisma, {
      companyId,
      permanentCode: prod.code,
      displayName: prod.name,
      entityKind: "PIECE",
      granularity: qty === 1 ? "SERIALISED" : "LOT",
      ownershipType: "COMPANY",
      locationId: tray.id,
      category: prod.category,
      grossWeightG: tpl.gross,
      netMetalWeightG: net,
      stoneWeightG: tpl.stone,
      purityPpt: D(pPct).mul(10),
      purityBasis: "HALLMARK",
      purityVerified: true,
      qtyOnHand: qty,
      unit: "PCS",
      barcodeValue: prod.barcodeValue,
      legacyProductId: prod.id,
    });
    await postMovementEvent(prisma, {
      companyId,
      actorUserId: session.user.id,
      actorName: adminName,
      idempotencyKey: `live-open-${prod.id}`,
      eventKind: "OPENING",
      reason: "Live showroom opening stock",
      lines: [{ entityId: tracked.id, qtyDelta: 0, toLocationId: tray.id, nextCommercialStatus: "AVAILABLE" }],
    });
    await prisma.rfidTag.create({
      data: {
        companyId,
        epcCode: `E280${stamp}${String(1000 + i).padStart(4, "0")}`,
        productId: prod.id,
        productCode: prod.code,
        itemName: prod.name,
        purityLabel: prod.purityLabel,
        grossWeightG: prod.grossWeightG,
        counterZone: `Counter ${(i % 6) + 1}`,
        status: "ACTIVE",
        lastScannedAt: new Date(),
        createdBy: adminName,
      },
    });
    addedProds.push(prod);
  }
  const products = await prisma.product.findMany({ where: { companyId }, take: 60 });

  // 5. 30 Job Cards across all 6 stages & Bengali karigars (idempotent: only top up to 30)
  const poStart = await prisma.productionOrder.count({ where: { companyId } });
  const poToCreate = Math.max(0, Math.min(30, karigars.length) - poStart);
  for (let i = 0; i < poToCreate; i++) {
    const k = karigars[i];
    const prod = products[i % products.length];
    if (!prod) continue;
    const pPct = inferPurityPercent(prod.purityLabel);
    const issued = D(prod.grossWeightG).mul(2).toDecimalPlaces(4);
    const issuedFine = toFineWeight(issued, pPct);
    const stage = STAGES[i % STAGES.length];
    const done = stage === "COMPLETED";
    const dueDate = new Date(Date.now() + ((i % 10) - 2) * 86400000);
    const poNo = `PO-L-${stamp}-${String(poStart + i + 1).padStart(3, "0")}`;
    const jcNo = `JC-L-${stamp}-${String(poStart + i + 1).padStart(3, "0")}`;
    const po = await prisma.productionOrder.create({
      data: {
        companyId,
        orderNo: poNo,
        title: `2x ${prod.name}`,
        orderSource: i % 2 === 0 ? "STOCK" : "CUSTOMER_ORDER",
        category: prod.category,
        purityLabel: prod.purityLabel,
        purityPct: pPct.toFixed(4),
        quantity: 2,
        targetPieceWtG: prod.grossWeightG,
        totalGoldReqG: issued.toFixed(4),
        dueDate,
        priority: i % 4 === 0 ? "HIGH" : "NORMAL",
        status: done ? "COMPLETED" : "IN_PROGRESS",
        createdBy: adminName,
      },
    });
    const jc = await prisma.jobCard.create({
      data: {
        companyId,
        jobCardNo: jcNo,
        barcodeValue: jcNo,
        productionOrderId: po.id,
        karigarId: k.id,
        assignedById: session.user.id,
        batchQty: 2,
        purityLabel: prod.purityLabel,
        purityPct: pPct.toFixed(4),
        currentStage: stage,
        issuedGoldG: issued.toFixed(4),
        issuedFineGoldG: issuedFine.toFixed(4),
        returnedProductG: done ? issued.mul("0.97").toFixed(4) : "0.0000",
        recoveredScrapG: done ? issued.mul("0.02").toFixed(4) : "0.0000",
        remainingGoldG: done ? "0.0000" : issued.toFixed(4),
        dueDate,
        completedAt: done ? new Date() : null,
      },
    });
    await prisma.$transaction(async (tx) => {
      await appendMetalLedger(tx, {
        companyId,
        accountScope: "KARIGAR",
        karigarId: k.id,
        metalType: prod.metalType,
        direction: "IN",
        purityLabel: prod.purityLabel,
        purityPct: pPct,
        grossWeightG: issued,
        referenceType: "JOB_ISSUE",
        referenceId: jc.id,
        description: `Issued for ${jcNo}`,
        idempotencyKey: `live-jci-${jc.id}`,
        createdBy: adminName,
      });
      if (done) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "KARIGAR",
          karigarId: k.id,
          metalType: prod.metalType,
          direction: "OUT",
          purityLabel: prod.purityLabel,
          purityPct: pPct,
          grossWeightG: issued.mul("0.99"),
          referenceType: "JOB_RETURN",
          referenceId: jc.id,
          description: `Returned finished + scrap (${jcNo})`,
          idempotencyKey: `live-jcr-${jc.id}`,
          createdBy: adminName,
        });
      }
    });
  }

  // 6. 35 Completed Sales Invoices (10 today + 25 across last 30 days) (idempotent: only top up to 35)
  const invStart = await prisma.saleInvoice.count({ where: { companyId } });
  const invToCreate = Math.max(0, Math.min(35, customers.length) - invStart);
  for (let i = 0; i < invToCreate; i++) {
    const cust = customers[i];
    const prod = products[i % products.length];
    if (!prod) continue;
    const baseRate = getRate(prod.purityLabel);
    const effRate = Math.max(0, baseRate + Number(cust.rateAdjustmentPerGram ?? 0));
    const effMaking = Number(prod.makingChargeVal) * (1 - Number(cust.makingDiscountPct ?? 0) / 100);
    const calc = calculateJewelleryPrice({
      netWeightG: prod.netWeightG.toString(),
      ratePerGram: effRate,
      makingChargeType: prod.makingChargeType,
      makingChargeVal: effMaking,
      stoneCharges: prod.stoneCharges.toString(),
      wastagePct: prod.wastagePct.toString(),
      gstPct: 3,
    });
    const daysAgo = i < 10 ? 0 : (i % 25) + 1;
    const soldAt = new Date(Date.now() - daysAgo * 86400000);
    const invoiceNo = `INV-L-${stamp}-${String(invStart + i + 1).padStart(4, "0")}`;
    const paymentMode = PAY_MODES[i % PAY_MODES.length];
    await prisma.$transaction(async (tx) => {
      const inv = await tx.saleInvoice.create({
        data: {
          companyId,
          invoiceNo,
          customerId: cust.id,
          createdById: session.user.id,
          subtotal: calc.taxableAmount,
          discountAmount: "0.00",
          gstAmount: calc.gstAmount,
          grandTotal: calc.totalAmount,
          paidAmount: calc.totalAmount,
          balanceDue: "0.00",
          paymentMode,
          soldAt,
          items: {
            create: {
              productId: prod.id,
              productCode: prod.code,
              productName: prod.name,
              qty: 1,
              netWeightG: prod.netWeightG.toFixed(4),
              purityLabel: prod.purityLabel,
              ratePerGram: D(effRate).toFixed(2),
              metalValue: calc.metalValue,
              makingCharge: calc.makingCharge,
              stoneCharge: calc.stoneCharge,
              lineTotal: calc.totalAmount,
            },
          },
        },
      });
      await appendFinancialLedger(tx, {
        companyId,
        accountName: paymentMode === "CASH" ? "CASH" : paymentMode === "UPI" ? "UPI" : "BANK",
        direction: "IN",
        amount: calc.totalAmount,
        paymentMode,
        referenceType: "SALE",
        referenceId: inv.id,
        description: `Sale ${invoiceNo} — ${cust.name}`,
        idempotencyKey: `live-fl-${inv.id}`,
        createdBy: adminName,
      });
      await tx.paymentRecord.create({
        data: {
          companyId,
          receiptNo: `RCP-L-${stamp}-${String(invStart + i + 1).padStart(4, "0")}`,
          direction: "IN",
          partyType: "CUSTOMER",
          customerId: cust.id,
          amount: calc.totalAmount,
          paymentMode,
          referenceNote: `Payment for ${invoiceNo}`,
          paidAt: soldAt,
          createdBy: adminName,
        },
      });
    });
  }

  // 7. 15 Stones + 10 Purchases
  const sBase = await prisma.stone.count({ where: { companyId } });
  for (let i = 0; i < 15; i++) {
    const stoneNo = `ST-L-${stamp}-${String(sBase + i + 1).padStart(3, "0")}`;
    await prisma.stone.create({
      data: {
        companyId,
        stoneNo,
        stoneType: i % 3 === 0 ? "DIAMOND" : i % 3 === 1 ? "EMERALD" : "RUBY",
        certificateNo: `GIA-${3100000 + i * 97}`,
        labName: "GIA",
        carat: D(0.35 + i * 0.1).toFixed(4),
        shape: ["Round", "Oval", "Princess", "Pear"][i % 4],
        colorGrade: "E",
        clarityGrade: "VVS1",
        costInr: D(15000 + i * 2500).toFixed(2),
        currentStatus: "AVAILABLE",
        supplierId: suppliers[i % suppliers.length]?.id ?? null,
        createdBy: adminName,
      },
    });
  }
  const purStart = await prisma.purchaseEntry.count({ where: { companyId } });
  for (let i = 0; i < Math.min(10, suppliers.length * 2); i++) {
    const sup = suppliers[i % suppliers.length];
    if (!sup) break;
    const wt = D(20 + i * 5);
    const rate = D(getRate("22K (916)"));
    const sub = wt.mul(rate).toDecimalPlaces(2);
    const gst = sub.mul("0.03").toDecimalPlaces(2);
    await prisma.purchaseEntry.create({
      data: {
        companyId,
        purchaseNo: `PUR-L-${stamp}-${String(purStart + i + 1).padStart(3, "0")}`,
        supplierId: sup.id,
        subtotal: sub.toFixed(2),
        gstAmount: gst.toFixed(2),
        totalAmount: sub.plus(gst).toFixed(2),
        paidAmount: sub.plus(gst).toFixed(2),
        createdBy: adminName,
      },
    });
  }

  const [totC, totK, totJ, totS, totP, totSt, totR] = await Promise.all([
    prisma.customer.count({ where: { companyId } }),
    prisma.karigar.count({ where: { companyId } }),
    prisma.jobCard.count({ where: { companyId } }),
    prisma.saleInvoice.count({ where: { companyId } }),
    prisma.product.count({ where: { companyId } }),
    prisma.stone.count({ where: { companyId } }),
    prisma.rfidTag.count({ where: { companyId } }),
  ]);

  return NextResponse.json({
    ok: true,
    companyId,
    companyName: targetCompany.name,
    summary: { customers: totC, karigars: totK, jobCards: totJ, sales: totS, products: totP, stones: totSt, rfidTags: totR },
  });
}
