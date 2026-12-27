import "dotenv/config";
import Decimal from "decimal.js";
import { PrismaClient } from "@prisma/client";
import { D, calculateJewelleryPrice, inferPurityPercent, toFineWeight } from "../src/lib/decimal";
import { appendFinancialLedger, appendMetalLedger } from "../src/lib/ledger";
import { createOrGetContainer, postMovementEvent, registerTrackedEntity } from "../src/lib/movement/command-service";

const prisma = new PrismaClient();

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
  "Rathod", "Solanki", "Jadeja", "Gohil", "Chauhan", "Makwana", "Vaghela", "Thakkar", "Panchal", "Lohana",
];
const BENGALI_KARIGAR_NAMES = [
  "Subhash Das", "Biswajit Mondal", "Kartik Ghosh", "Suman Banerjee", "Ratan Saha",
  "Tapas Paul", "Prabir Roy", "Debashish Sen", "Bapi Halder", "Tapan Karmakar",
  "Mithun Sardar", "Santu Dutta", "Biplab Biswas", "Sujoy Mukherjee", "Dipankar Pal",
  "Goutam Patra", "Nirmal Santra", "Raju Bera", "Kajal Majumdar", "Sanjoy Manna",
  "Prasanta Maity", "Asit Barman", "Dilip Naskar", "Bimal Jana", "Swapan Dey",
  "Bikash Samanta", "Rabin Koley", "Soumen Chakraborty", "Haripada Dolui", "Pintu Mali",
  "Uttam Bhunia", "Sankar Adak", "Manoj Bag", "Subir Pramanik", "Apu Chowdhury",
  "Tushar Shaw", "Babulal Hazra", "Kanai Pakira", "Kishore Guria", "Nitin Parui",
];
const CITIES = ["Ahmedabad", "Rajkot", "Surat", "Vadodara", "Jamnagar", "Bhavnagar", "Junagadh", "Anand", "Gandhinagar", "Mehsana", "Morbi"];
const KARIGAR_TYPES = [
  { type: "Making", spec: "Gold Ring & Bridal Necklace Craft" },
  { type: "Setting", spec: "Diamond & Polki Stone Setting" },
  { type: "Casting", spec: "Lost-Wax Tree Casting" },
  { type: "Filing", spec: "Precision Finishing & Filing" },
  { type: "Polishing", spec: "High-Gloss Buffing & Rhodium" },
  { type: "Meenakari", spec: "Traditional Enamel Artwork" },
  { type: "Kundan", spec: "Jadau & Bridal Kundan Setting" },
  { type: "QC", spec: "Hallmark Prep & Pair Verification" },
];
const PRODUCT_TEMPLATES = [
  { name: "Royal Bridal Necklace", category: "Necklace", purity: "22K (916)", gross: 42.5, stone: 2.1, mType: "PERCENTAGE" as const, mVal: 12, sChg: 8500, tray: "T-01" },
  { name: "Classic Temple Haar", category: "Necklace", purity: "22K (916)", gross: 36.2, stone: 1.4, mType: "PERCENTAGE" as const, mVal: 11, sChg: 5200, tray: "T-01" },
  { name: "Antique Choker Set", category: "Necklace", purity: "22K (916)", gross: 28.4, stone: 1.8, mType: "PER_GRAM" as const, mVal: 780, sChg: 6800, tray: "T-02" },
  { name: "Traditional Black-Bead Mangalsutra", category: "Mangalsutra", purity: "22K (916)", gross: 14.8, stone: 2.2, mType: "PER_GRAM" as const, mVal: 680, sChg: 1800, tray: "T-03" },
  { name: "Diamond Pendant Mangalsutra", category: "Mangalsutra", purity: "18K (750)", gross: 9.6, stone: 1.1, mType: "PER_GRAM" as const, mVal: 820, sChg: 14500, tray: "T-03" },
  { name: "Daily Wear Short Mangalsutra", category: "Mangalsutra", purity: "22K (916)", gross: 7.4, stone: 0.9, mType: "PER_GRAM" as const, mVal: 620, sChg: 950, tray: "T-03" },
  { name: "Solitaire Engagement Ring", category: "Ring", purity: "18K (750)", gross: 4.2, stone: 0.35, mType: "PER_GRAM" as const, mVal: 750, sChg: 18000, tray: "T-04" },
  { name: "Ladies Filigree Gold Ring", category: "Ring", purity: "22K (916)", gross: 3.4, stone: 0.1, mType: "PER_GRAM" as const, mVal: 650, sChg: 0, tray: "T-04" },
  { name: "Gents Signet Crown Ring", category: "Ring", purity: "22K (916)", gross: 6.8, stone: 0.0, mType: "PER_GRAM" as const, mVal: 620, sChg: 0, tray: "T-04" },
  { name: "Peacock Jhumka Earrings", category: "Earring", purity: "22K (916)", gross: 11.2, stone: 0.6, mType: "PER_GRAM" as const, mVal: 790, sChg: 2400, tray: "T-05" },
  { name: "Daily Gold Stud Tops", category: "Earring", purity: "22K (916)", gross: 3.8, stone: 0.15, mType: "PER_GRAM" as const, mVal: 720, sChg: 0, tray: "T-05" },
  { name: "Diamond Bali Hoops", category: "Earring", purity: "18K (750)", gross: 5.4, stone: 0.4, mType: "PER_GRAM" as const, mVal: 850, sChg: 12000, tray: "T-05" },
  { name: "Gents Box Link Bracelet", category: "Bracelet", purity: "22K (916)", gross: 18.6, stone: 0.0, mType: "PER_GRAM" as const, mVal: 640, sChg: 0, tray: "T-06" },
  { name: "Ladies Tennis Diamond Bracelet", category: "Bracelet", purity: "18K (750)", gross: 12.1, stone: 0.9, mType: "PER_GRAM" as const, mVal: 800, sChg: 28000, tray: "T-06" },
  { name: "CNC Carving Patla Bangle", category: "Bangle", purity: "22K (916)", gross: 24.5, stone: 0.0, mType: "PER_GRAM" as const, mVal: 720, sChg: 0, tray: "T-07" },
  { name: "Rajkot Antique Kada Pair", category: "Bangle", purity: "22K (916)", gross: 32.0, stone: 0.8, mType: "PER_GRAM" as const, mVal: 740, sChg: 3200, tray: "T-07" },
  { name: "Navratna Designer Chain", category: "Chain", purity: "22K (916)", gross: 16.4, stone: 0.0, mType: "PER_GRAM" as const, mVal: 520, sChg: 0, tray: "T-08" },
  { name: "Italian Rope Chain", category: "Chain", purity: "22K (916)", gross: 11.8, stone: 0.0, mType: "PER_GRAM" as const, mVal: 540, sChg: 0, tray: "T-08" },
  { name: "Om Gold Pendant", category: "Pendant", purity: "22K (916)", gross: 4.5, stone: 0.1, mType: "PER_GRAM" as const, mVal: 700, sChg: 0, tray: "T-09" },
  { name: "Bridal Silver Payal Pair", category: "Payal", purity: "Silver 999", gross: 85.0, stone: 0.0, mType: "FIXED" as const, mVal: 1200, sChg: 0, tray: "T-10" },
  { name: "Laxmi 24K Gold Coin 5g", category: "Coin", purity: "24K (999)", gross: 5.0, stone: 0.0, mType: "FIXED" as const, mVal: 250, sChg: 0, tray: "T-11" },
  { name: "Laxmi 24K Gold Coin 10g", category: "Coin", purity: "24K (999)", gross: 10.0, stone: 0.0, mType: "FIXED" as const, mVal: 400, sChg: 0, tray: "T-11" },
];

async function main() {
  const targetCompanyId = process.env.SEED_COMPANY_ID;
  const company = targetCompanyId
    ? await prisma.company.findUnique({ where: { id: targetCompanyId } })
    : await prisma.company.findFirst({
        where: { OR: [{ name: { contains: "Harshit", mode: "insensitive" } }] },
        orderBy: { createdAt: "asc" },
      });
  if (!company) throw new Error("Harshit Jewels company not found in database.");
  const companyId = company.id;
  const adminUser = await prisma.user.findFirst({
    where: { companyId, role: { in: ["SUPERADMIN", "OWNER"] } },
    orderBy: { createdAt: "asc" },
  });
  if (!adminUser) throw new Error("No OWNER/SUPERADMIN user found for Harshit Jewels.");

  const rates = await prisma.metalRate.findMany({ where: { companyId }, orderBy: { effectiveAt: "desc" } });
  const ratesMap: Record<string, number> = {};
  for (const r of rates) {
    if (!(r.purityLabel in ratesMap)) ratesMap[r.purityLabel] = Number(r.ratePerGram);
  }
  const rate24k = ratesMap["24K (999)"] ?? 12731;
  const rate22k = ratesMap["22K (916)"] ?? 11670;
  const rate18k = ratesMap["18K (750)"] ?? 9549;
  const rateSilver = ratesMap["Silver 999"] ?? 165;
  const getRate = (p: string) => ratesMap[p] ?? (p.includes("24K") ? rate24k : p.includes("18K") ? rate18k : p.includes("Silver") ? rateSilver : rate22k);

  console.log(`Seeding realistic live operations for: ${company.name} (${companyId})`);
  console.log(`Using rates => 24K: ₹${rate24k}, 22K: ₹${rate22k}, 18K: ₹${rate18k}, Silver: ₹${rateSilver}`);

  // 1. Create 75 Realistic Customers
  const existingPhones = new Set((await prisma.customer.findMany({ where: { companyId }, select: { phone: true } })).map((c) => c.phone));
  const createdCustomers = [];
  for (let i = 0; i < 75; i++) {
    const fn = FIRST_NAMES[i % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i * 7 + Math.floor(i / 5)) % LAST_NAMES.length];
    const phone = `9825${String(100100 + i * 73).slice(-6)}`;
    if (existingPhones.has(phone)) continue;
    const city = CITIES[i % CITIES.length];
    const isVip = i % 5 === 0;
    const cust = await prisma.customer.create({
      data: {
        companyId,
        name: `${fn} ${ln}`,
        phone,
        city,
        address: `Station Road, ${city}`,
        ...(isVip
          ? {
              priceList: "SHOWROOM",
              makingDiscountPct: (i % 10 === 0 ? 10 : 5).toFixed(4),
              rateAdjustmentPerGram: i % 10 === 0 ? "-50.00" : "-25.00",
            }
          : {}),
      },
    });
    createdCustomers.push(cust);
    existingPhones.add(phone);
  }
  const allCustomers = await prisma.customer.findMany({ where: { companyId }, take: 120 });
  console.log(`Customers: +${createdCustomers.length} added (total in company: ${allCustomers.length})`);

  // 2. Create 10 Realistic Suppliers
  const existingSup = await prisma.supplier.count({ where: { companyId } });
  const supNames = [
    "Shree Bullion Mart", "Rajkot Gold Refinery", "Zaveri Bazaar Jewels", "Ahmedabad Diamond House",
    "Surat Solitaire Exports", "Kundan Heritage Wholesale", "Surya Casting Works", "Navkar Gemstones",
    "Bharat Hallmark Bullion", "Gujarat Silver Syndicate",
  ];
  for (let i = existingSup; i < supNames.length; i++) {
    await prisma.supplier.create({
      data: {
        companyId,
        name: supNames[i],
        phone: `9909${String(200100 + i * 111).slice(-6)}`,
        city: CITIES[i % CITIES.length],
      },
    });
  }

  // 3. Create 35 Realistic Karigars
  const existingKarigars = await prisma.karigar.findMany({ where: { companyId } });
  const karigarStart = existingKarigars.length;
  const targetKarigars = 35;
  for (let i = karigarStart; i < targetKarigars; i++) {
    const kName = BENGALI_KARIGAR_NAMES[i % BENGALI_KARIGAR_NAMES.length];
    const kt = KARIGAR_TYPES[i % KARIGAR_TYPES.length];
    await prisma.karigar.create({
      data: {
        companyId,
        code: `KAR-${String(i + 1).padStart(3, "0")}`,
        name: kName,
        phone: `9724${String(300100 + i * 89).slice(-6)}`,
        karigarType: kt.type,
        specialty: kt.spec,
        city: i % 2 === 0 ? "Kolkata" : CITIES[i % CITIES.length],
        state: i % 2 === 0 ? "West Bengal" : "Gujarat",
        wastageAllowancePct: "1.5000",
        maxConcurrentJobs: 5,
      },
    });
  }
  const allKarigars = await prisma.karigar.findMany({ where: { companyId, isActive: true }, orderBy: { code: "asc" } });
  console.log(`Karigars: total active ${allKarigars.length}`);

  // 4. Create 44 Realistic Jewellery Products + Sync into Movement Control Journal
  const vault = await createOrGetContainer(prisma, { companyId, containerKind: "VAULT", code: "MAIN-VAULT", name: "Main Showroom Vault" });
  const existingProductsCount = await prisma.product.count({ where: { companyId } });
  const addedProducts = [];
  for (let i = 0; i < PRODUCT_TEMPLATES.length * 2; i++) {
    const tpl = PRODUCT_TEMPLATES[i % PRODUCT_TEMPLATES.length];
    const code = `HJ-${tpl.category.slice(0, 3).toUpperCase()}-${String(existingProductsCount + i + 1).padStart(4, "0")}`;
    const already = await prisma.product.findUnique({ where: { companyId_code: { companyId, code } } });
    if (already) continue;
    const net = D(tpl.gross).minus(tpl.stone);
    const pPct = inferPurityPercent(tpl.purity);
    const qty: number = i % 3 === 0 ? 3 : 2;
    const prod = await prisma.product.create({
      data: {
        companyId,
        code,
        barcodeValue: code,
        name: i >= PRODUCT_TEMPLATES.length ? `${tpl.name} II` : tpl.name,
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
        huidCode: `HUID${String(100000 + i * 37)}`,
        locationTray: tpl.tray,
        stockQty: qty,
        reorderLevel: 1,
        status: "IN_STOCK",
        movements: {
          create: {
            movementType: "OPENING",
            qtyDelta: qty,
            referenceType: "CATALOGUE_OPENING",
            referenceId: code,
            notes: "Opening showroom stock",
            createdBy: adminUser.name,
          },
        },
      },
    });
    const trayContainer = await createOrGetContainer(prisma, { companyId, containerKind: "TRAY", code: tpl.tray, name: `Display Tray ${tpl.tray}`, parentContainerId: vault.id });
    const tracked = await registerTrackedEntity(prisma, {
      companyId,
      permanentCode: prod.code,
      displayName: prod.name,
      entityKind: "PIECE",
      granularity: qty === 1 ? "SERIALISED" : "LOT",
      ownershipType: "COMPANY",
      locationId: trayContainer.id,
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
      actorUserId: adminUser.id,
      actorName: adminUser.name,
      idempotencyKey: `seed-open-${prod.id}`,
      eventKind: "OPENING",
      reason: "Showroom catalogue opening manifest",
      documentType: "PRODUCT",
      documentId: prod.id,
      lines: [{ entityId: tracked.id, qtyDelta: 0, toLocationId: trayContainer.id, nextCommercialStatus: "AVAILABLE" }],
    });
    addedProducts.push(prod);
  }
  const allProducts = await prisma.product.findMany({ where: { companyId, stockQty: { gt: 0 }, status: "IN_STOCK" }, take: 200 });
  console.log(`Products: +${addedProducts.length} added & synced to Movement Control (in-stock pool: ${allProducts.length})`);

  // 5. Workshop Full Lifecycle: Assign Work to ALL 35 Karigars (25 COMPLETED + 10 IN_PROGRESS)
  const existingPO = await prisma.productionOrder.count({ where: { companyId } });
  let jobsCreated = 0;
  let jobsCompleted = 0;
  const runStamp = Date.now().toString().slice(-5);

  for (let i = 0; i < allKarigars.length; i++) {
    const k = allKarigars[i];
    const tpl = PRODUCT_TEMPLATES[i % PRODUCT_TEMPLATES.length];
    const pPct = inferPurityPercent(tpl.purity);
    const issuedGross = D(tpl.gross).mul(2).toDecimalPlaces(4);
    const issuedFine = toFineWeight(issuedGross, pPct);
    const completeThis = i < 25;
    const dueDate = new Date(Date.now() + (completeThis ? -((i % 10) + 1) : (i % 7) + 2) * 86400000);
    const orderNo = `PO-HJ-${runStamp}-${String(existingPO + i + 1).padStart(3, "0")}`;
    const jcNo = `JC-HJ-${runStamp}-${String(existingPO + i + 1).padStart(3, "0")}`;

    const prodOrder = await prisma.productionOrder.create({
      data: {
        companyId,
        orderNo,
        title: `2x ${tpl.purity} ${tpl.name}`,
        orderSource: i % 3 === 0 ? "CUSTOMER_ORDER" : "STOCK",
        category: tpl.category,
        purityLabel: tpl.purity,
        purityPct: pPct.toFixed(4),
        quantity: 2,
        targetPieceWtG: D(tpl.gross).toFixed(4),
        totalGoldReqG: issuedGross.toFixed(4),
        dueDate,
        priority: i % 5 === 0 ? "HIGH" : "NORMAL",
        status: completeThis ? "COMPLETED" : "IN_PROGRESS",
        createdBy: adminUser.name,
      },
    });

    const returnedGross = completeThis ? issuedGross.mul("0.97").toDecimalPlaces(4) : D(0);
    const scrapGross = completeThis ? issuedGross.mul("0.02").toDecimalPlaces(4) : D(0);
    const remGross = completeThis ? D(0) : issuedGross;
    const retFine = toFineWeight(returnedGross, pPct);
    const scrFine = toFineWeight(scrapGross, pPct);
    const varFine = completeThis ? issuedFine.minus(retFine).minus(scrFine).toDecimalPlaces(4) : D(0);

    const jc = await prisma.jobCard.create({
      data: {
        companyId,
        jobCardNo: jcNo,
        barcodeValue: jcNo,
        productionOrderId: prodOrder.id,
        karigarId: k.id,
        assignedById: adminUser.id,
        batchQty: 2,
        purityLabel: tpl.purity,
        purityPct: pPct.toFixed(4),
        currentStage: completeThis ? "COMPLETED" : (["CASTING", "FILING", "STONE_SETTING", "POLISHING", "QUALITY_CHECK"][i % 5]),
        issuedGoldG: issuedGross.toFixed(4),
        issuedFineGoldG: issuedFine.toFixed(4),
        returnedProductG: returnedGross.toFixed(4),
        recoveredScrapG: scrapGross.toFixed(4),
        remainingGoldG: remGross.toFixed(4),
        varianceFineG: varFine.toFixed(4),
        makingCost: D(tpl.gross).mul(2).mul(320).toFixed(2),
        dueDate,
        completedAt: completeThis ? new Date(Date.now() - (i % 6) * 86400000) : null,
      },
    });

    await prisma.$transaction(async (tx) => {
      await appendMetalLedger(tx, {
        companyId,
        accountScope: "RAW_VAULT",
        metalType: tpl.purity.includes("Silver") ? "SILVER" : "GOLD",
        direction: "OUT",
        purityLabel: tpl.purity,
        purityPct: pPct,
        grossWeightG: issuedGross,
        referenceType: "JOB_ISSUE",
        referenceId: jc.id,
        description: `Issued to ${k.name} (${jcNo})`,
        idempotencyKey: `seed-jci-v-${jc.id}`,
        createdBy: adminUser.name,
      });
      await appendMetalLedger(tx, {
        companyId,
        accountScope: "KARIGAR",
        karigarId: k.id,
        metalType: tpl.purity.includes("Silver") ? "SILVER" : "GOLD",
        direction: "IN",
        purityLabel: tpl.purity,
        purityPct: pPct,
        grossWeightG: issuedGross,
        referenceType: "JOB_ISSUE",
        referenceId: jc.id,
        description: `Gold issued for ${jcNo}`,
        idempotencyKey: `seed-jci-k-${jc.id}`,
        createdBy: adminUser.name,
      });
      await tx.materialMovement.create({
        data: {
          companyId,
          jobCardId: jc.id,
          karigarId: k.id,
          movementType: "ISSUE_GOLD",
          materialName: `${tpl.purity} Metal`,
          purityLabel: tpl.purity,
          purityPct: pPct.toFixed(4),
          grossWeightG: issuedGross.toFixed(4),
          fineWeightG: issuedFine.toFixed(4),
          idempotencyKey: `seed-mm-i-${jc.id}`,
          recordedBy: adminUser.name,
        },
      });
      if (completeThis) {
        await appendMetalLedger(tx, {
          companyId,
          accountScope: "KARIGAR",
          karigarId: k.id,
          metalType: tpl.purity.includes("Silver") ? "SILVER" : "GOLD",
          direction: "OUT",
          purityLabel: tpl.purity,
          purityPct: pPct,
          grossWeightG: returnedGross.plus(scrapGross),
          referenceType: "JOB_RETURN",
          referenceId: jc.id,
          description: `Finished + scrap return (${jcNo})`,
          idempotencyKey: `seed-jcr-k-${jc.id}`,
          createdBy: adminUser.name,
        });
        await tx.scrapRecovery.create({
          data: {
            companyId,
            jobCardId: jc.id,
            karigarId: k.id,
            scrapType: "FILING_DUST",
            grossWeightG: scrapGross.toFixed(4),
            purityPct: pPct.toFixed(4),
            fineWeightG: scrFine.toFixed(4),
            recordedBy: adminUser.name,
          },
        });
        await tx.jobCardStageLog.create({
          data: {
            jobCardId: jc.id,
            fromStage: "POLISHING",
            toStage: "COMPLETED",
            workerId: adminUser.id,
            karigarId: k.id,
            incomingWtG: issuedGross.toFixed(4),
            outgoingWtG: returnedGross.toFixed(4),
            scrapWtG: scrapGross.toFixed(4),
            notes: "QC passed & returned to showroom vault",
          },
        });
        jobsCompleted++;
      }
    });
    jobsCreated++;
  }
  console.log(`Workshop: ${jobsCreated} Job Cards created (${jobsCompleted} COMPLETED, ${jobsCreated - jobsCompleted} IN_PROGRESS)`);

  // 6. 30 Completed Sales Invoices (exact Decimal.js pricing + customer discounts + ledgers!)
  const existingInvCount = await prisma.saleInvoice.count({ where: { companyId } });
  const payModes = ["UPI", "CASH", "CARD", "BANK_TRANSFER"];
  let salesPosted = 0;
  let totalRevenue = new Decimal(0);

  for (let i = 0; i < 30; i++) {
    const cust = allCustomers[i % allCustomers.length];
    const prod = allProducts[i % allProducts.length];
    if (!prod || prod.stockQty <= 0) continue;

    const baseRate = getRate(prod.purityLabel);
    const rateAdj = Number(cust.rateAdjustmentPerGram ?? 0);
    const effRate = Math.max(0, baseRate + rateAdj);
    const discPct = Number(cust.makingDiscountPct ?? 0);
    const effMakingVal = Number(prod.makingChargeVal) * (1 - discPct / 100);

    const calc = calculateJewelleryPrice({
      netWeightG: prod.netWeightG.toString(),
      ratePerGram: effRate,
      makingChargeType: prod.makingChargeType,
      makingChargeVal: effMakingVal,
      stoneCharges: prod.stoneCharges.toString(),
      wastagePct: prod.wastagePct.toString(),
      gstPct: 3,
    });

    const daysAgo = i < 5 ? 0 : (i % 28);
    const soldAt = new Date(Date.now() - daysAgo * 86400000);
    const invoiceNo = `INV-HJ-${runStamp}-${String(existingInvCount + i + 1).padStart(4, "0")}`;
    const paymentMode = payModes[i % payModes.length];

    await prisma.$transaction(async (tx) => {
      const inv = await tx.saleInvoice.create({
        data: {
          companyId,
          invoiceNo,
          customerId: cust.id,
          createdById: adminUser.id,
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
      await tx.inventoryMovement.create({
        data: {
          productId: prod.id,
          movementType: "SALE",
          qtyDelta: -1,
          referenceType: "SALE_INVOICE",
          referenceId: inv.id,
          notes: `Sold via ${invoiceNo} to ${cust.name}`,
          idempotencyKey: `seed-sale-im-${inv.id}`,
          createdBy: adminUser.name,
        },
      });
      await appendMetalLedger(tx, {
        companyId,
        accountScope: "SHOWROOM_STOCK",
        metalType: prod.metalType,
        direction: "OUT",
        purityLabel: prod.purityLabel,
        purityPct: prod.purityPct,
        grossWeightG: prod.netWeightG,
        referenceType: "SALE",
        referenceId: inv.id,
        description: `Sale ${invoiceNo} (${prod.code})`,
        idempotencyKey: `seed-sale-ml-${inv.id}`,
        createdBy: adminUser.name,
      });
      await appendFinancialLedger(tx, {
        companyId,
        accountName: paymentMode === "CASH" ? "CASH" : paymentMode === "UPI" ? "UPI" : "BANK",
        direction: "IN",
        amount: calc.totalAmount,
        paymentMode,
        referenceType: "SALE",
        referenceId: inv.id,
        description: `Invoice ${invoiceNo} — ${cust.name}`,
        idempotencyKey: `seed-sale-fl-${inv.id}`,
        createdBy: adminUser.name,
      });
      await tx.paymentRecord.create({
        data: {
          companyId,
          receiptNo: `RCP-HJ-${runStamp}-${String(existingInvCount + i + 1).padStart(4, "0")}`,
          direction: "IN",
          partyType: "CUSTOMER",
          customerId: cust.id,
          amount: calc.totalAmount,
          paymentMode,
          referenceNote: `Payment for ${invoiceNo}`,
          paidAt: soldAt,
          createdBy: adminUser.name,
        },
      });
    });

    totalRevenue = totalRevenue.plus(calc.totalAmount);
    salesPosted++;
  }
  console.log(`Sales Invoices: +${salesPosted} completed invoices posted (Total Revenue: ₹${totalRevenue.toDecimalPlaces(2).toFixed(2)})`);

  // 7. Old Gold Exchanges (10) & Customer Repair Orders (10)
  for (let i = 0; i < 10; i++) {
    const cust = allCustomers[(i * 3) % allCustomers.length];
    const gross = D(8 + i * 2.5);
    const fine = toFineWeight(gross, 89.6);
    const credit = fine.mul(rate24k).toDecimalPlaces(2);
    await prisma.oldGoldExchange.create({
      data: {
        companyId,
        exchangeNo: `OGX-HJ-${runStamp}-${String(i + 1).padStart(3, "0")}`,
        customerId: cust.id,
        itemDescription: "Old 22K Family Jewellery",
        grossWeightG: gross.toFixed(4),
        meltedPurityPct: "91.6000",
        deductionPct: "2.0000",
        fineWeightG: fine.toFixed(4),
        ratePerGram24k: D(rate24k).toFixed(2),
        creditValue: credit.toFixed(2),
        receivedBy: adminUser.name,
      },
    });
    await prisma.repairOrder.create({
      data: {
        companyId,
        repairNo: `REP-HJ-${runStamp}-${String(i + 1).padStart(3, "0")}`,
        customerId: cust.id,
        itemDescription: i % 2 === 0 ? "Gold Chain Clasp Repair" : "Ring Resizing & Polish",
        issueNotes: i % 2 === 0 ? "Solder hook & ultrasonic polish" : "Resize +1 size & rhodium finish",
        receivedWeightG: D(6.5 + i * 1.2).toFixed(4),
        estimatedCharge: D(450 + i * 100).toFixed(2),
        dueDate: new Date(Date.now() + (i - 2) * 86400000),
        status: i < 4 ? "DELIVERED" : i < 7 ? "IN_WORKSHOP" : "RECEIVED",
        createdBy: adminUser.name,
      },
    });
  }
  console.log("Old Gold Exchanges: +10 • Repair Orders: +10");
  console.log("\n=== REALISTIC HARSHIT JEWELS OPERATIONS SEED COMPLETE ===");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
