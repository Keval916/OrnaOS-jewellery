import "dotenv/config";
import Decimal from "decimal.js";
import { PrismaClient } from "@prisma/client";
import { D, calculateJewelleryPrice, inferPurityPercent, toFineWeight } from "../src/lib/decimal";
import { appendFinancialLedger, appendMetalLedger } from "../src/lib/ledger";

const prisma = new PrismaClient();
const COMPANY_ID = process.env.SEED_COMPANY_ID || "cmxxfzqn20000ud1gkrq2r9gn"; // Harshit Jwellers
const STAMP = Date.now().toString().slice(-5);

const EXTRA_FIRST = [
  "Arjun", "Siddharth", "Pratik", "Ritesh", "Nayan", "Sandeep", "Vivek", "Vikas", "Kishor", "Hemant",
  "Jayesh", "Paresh", "Mukesh", "Girish", "Ashish", "Amit", "Sumit", "Tarun", "Umesh", "Vipul",
  "Hina", "Bhavna", "Sheetal", "Rekha", "Sonal", "Sejal", "Nisha", "Pinal", "Kajal", "Payal",
  "Rina", "Meena", "Tejal", "Binal", "Krutika", "Mansi", "Nandini", "Roshni", "Dipti", "Foram",
];
const EXTRA_LAST = [
  "Vora", "Kotak", "Dholakia", "Kansara", "Prajapati", "Darji", "Mistry", "Suthar", "Lakhani", "Bhuva",
  "Kotecha", "Vithalani", "Tanna", "Popat", "Ruparel", "Majithia", "Badiani", "Unadkat", "Modha", "Raval",
];
const BENGALI_EXTRA = [
  "Anupam Mondal", "Sujit Ghosh", "Pramod Das", "Liton Roy", "Tarun Saha",
  "Parimal Paul", "Samar Biswas", "Ganesh Halder", "Ashok Karmakar", "Nikhil Dutta",
  "Ranjit Mukherjee", "Dipak Pal", "Sanjib Patra", "Kamal Santra", "Hari Bera",
];
const CITIES = ["Rajkot", "Ahmedabad", "Surat", "Vadodara", "Jamnagar", "Bhavnagar", "Junagadh", "Morbi", "Gondal", "Veraval"];
const STAGES = ["CASTING", "FILING", "STONE_SETTING", "POLISHING", "QUALITY_CHECK", "COMPLETED"] as const;
const PAY_MODES = ["UPI", "CASH", "CARD", "BANK_TRANSFER"] as const;

async function main() {
  const admin = await prisma.user.findFirst({ where: { companyId: COMPANY_ID, role: { in: ["SUPERADMIN", "OWNER"] } } });
  if (!admin) throw new Error("Admin not found");

  const [existingRates, products] = await Promise.all([
    prisma.metalRate.findMany({ where: { companyId: COMPANY_ID }, orderBy: { effectiveAt: "desc" } }),
    prisma.product.findMany({ where: { companyId: COMPANY_ID }, take: 100 }),
  ]);
  const ratesMap: Record<string, number> = {};
  for (const r of existingRates) if (!(r.purityLabel in ratesMap)) ratesMap[r.purityLabel] = Number(r.ratePerGram);
  const getRate = (p: string) => ratesMap[p] ?? (p.includes("24K") ? 12731 : p.includes("18K") ? 9549 : p.includes("Silver") ? 165 : 11670);

  // 1. +50 New Realistic Gujarati Customers
  const existingPhones = new Set((await prisma.customer.findMany({ where: { companyId: COMPANY_ID }, select: { phone: true } })).map((c) => c.phone));
  const newCustomers = [];
  for (let i = 0; i < 50; i++) {
    const fn = EXTRA_FIRST[i % EXTRA_FIRST.length];
    const ln = EXTRA_LAST[(i * 3 + Math.floor(i / 4)) % EXTRA_LAST.length];
    const phone = `9898${String(400100 + i * 137 + Number(STAMP.slice(-2))).slice(-6)}`;
    if (existingPhones.has(phone)) continue;
    const city = CITIES[i % CITIES.length];
    const c = await prisma.customer.create({
      data: {
        companyId: COMPANY_ID,
        name: `${fn} ${ln}`,
        phone,
        city,
        address: `Main Bazaar, ${city}`,
        ...(i % 4 === 0 ? { priceList: "SHOWROOM", makingDiscountPct: "8.0000", rateAdjustmentPerGram: "-40.00" } : {}),
      },
    });
    newCustomers.push(c);
    existingPhones.add(phone);
  }

  // 2. +15 More Authentic Bengali/Kolkata Karigars
  const kBase = await prisma.karigar.count({ where: { companyId: COMPANY_ID } });
  const kTypes = ["Making", "Setting", "Casting", "Filing", "Polishing", "Meenakari", "Kundan"];
  const newKarigars = [];
  for (let i = 0; i < BENGALI_EXTRA.length; i++) {
    const code = `KAR-${String(kBase + i + 1).padStart(3, "0")}`;
    const already = await prisma.karigar.findUnique({ where: { companyId_code: { companyId: COMPANY_ID, code } } });
    if (already) continue;
    const k = await prisma.karigar.create({
      data: {
        companyId: COMPANY_ID,
        code,
        name: BENGALI_EXTRA[i],
        phone: `9664${String(500100 + i * 113 + Number(STAMP.slice(-2))).slice(-6)}`,
        karigarType: kTypes[i % kTypes.length],
        specialty: `${kTypes[i % kTypes.length]} Specialist`,
        city: i % 2 === 0 ? "Kolkata" : "Rajkot",
        state: i % 2 === 0 ? "West Bengal" : "Gujarat",
        wastageAllowancePct: "1.5000",
        maxConcurrentJobs: 6,
      },
    });
    newKarigars.push(k);
  }
  const allKarigars = await prisma.karigar.findMany({ where: { companyId: COMPANY_ID, isActive: true } });

  // 3. +30 More Production Orders & Job Cards across all 6 stages
  const poBase = await prisma.productionOrder.count({ where: { companyId: COMPANY_ID } });
  for (let i = 0; i < 30; i++) {
    const k = allKarigars[i % allKarigars.length];
    const prod = products[i % products.length];
    if (!k || !prod) continue;
    const pPct = inferPurityPercent(prod.purityLabel);
    const issuedGross = D(prod.grossWeightG).mul(2).toDecimalPlaces(4);
    const issuedFine = toFineWeight(issuedGross, pPct);
    const stage = STAGES[i % STAGES.length];
    const isDone = stage === "COMPLETED";
    const retGross = isDone ? issuedGross.mul("0.97").toDecimalPlaces(4) : D(0);
    const scrGross = isDone ? issuedGross.mul("0.02").toDecimalPlaces(4) : D(0);
    const dueDate = new Date(Date.now() + ((i % 14) - 3) * 86400000);
    const poNo = `PO-M-${STAMP}-${String(poBase + i + 1).padStart(3, "0")}`;
    const jcNo = `JC-M-${STAMP}-${String(poBase + i + 1).padStart(3, "0")}`;

    const po = await prisma.productionOrder.create({
      data: {
        companyId: COMPANY_ID,
        orderNo: poNo,
        title: `2x ${prod.name}`,
        orderSource: i % 2 === 0 ? "STOCK" : "CUSTOMER_ORDER",
        category: prod.category,
        purityLabel: prod.purityLabel,
        purityPct: pPct.toFixed(4),
        quantity: 2,
        targetPieceWtG: prod.grossWeightG,
        totalGoldReqG: issuedGross.toFixed(4),
        dueDate,
        priority: i % 4 === 0 ? "URGENT" : i % 3 === 0 ? "HIGH" : "NORMAL",
        status: isDone ? "COMPLETED" : "IN_PROGRESS",
        createdBy: admin.name,
      },
    });
    const jc = await prisma.jobCard.create({
      data: {
        companyId: COMPANY_ID,
        jobCardNo: jcNo,
        barcodeValue: jcNo,
        productionOrderId: po.id,
        karigarId: k.id,
        assignedById: admin.id,
        batchQty: 2,
        purityLabel: prod.purityLabel,
        purityPct: pPct.toFixed(4),
        currentStage: stage,
        issuedGoldG: issuedGross.toFixed(4),
        issuedFineGoldG: issuedFine.toFixed(4),
        returnedProductG: retGross.toFixed(4),
        recoveredScrapG: scrGross.toFixed(4),
        remainingGoldG: isDone ? "0.0000" : issuedGross.toFixed(4),
        varianceFineG: isDone ? issuedFine.minus(toFineWeight(retGross.plus(scrGross), pPct)).toFixed(4) : "0.0000",
        dueDate,
        completedAt: isDone ? new Date(Date.now() - (i % 4) * 86400000) : null,
      },
    });
    await prisma.$transaction(async (tx) => {
      await appendMetalLedger(tx, {
        companyId: COMPANY_ID,
        accountScope: "KARIGAR",
        karigarId: k.id,
        metalType: prod.metalType,
        direction: "IN",
        purityLabel: prod.purityLabel,
        purityPct: pPct,
        grossWeightG: issuedGross,
        referenceType: "JOB_ISSUE",
        referenceId: jc.id,
        description: `Issued for ${jcNo}`,
        idempotencyKey: `mega-jci-${jc.id}`,
        createdBy: admin.name,
      });
      if (isDone) {
        await appendMetalLedger(tx, {
          companyId: COMPANY_ID,
          accountScope: "KARIGAR",
          karigarId: k.id,
          metalType: prod.metalType,
          direction: "OUT",
          purityLabel: prod.purityLabel,
          purityPct: pPct,
          grossWeightG: retGross.plus(scrGross),
          referenceType: "JOB_RETURN",
          referenceId: jc.id,
          description: `Returned finished + scrap (${jcNo})`,
          idempotencyKey: `mega-jcr-${jc.id}`,
          createdBy: admin.name,
        });
      }
    });
  }

  // 4. +50 Completed Sales Invoices for all new customers (spread across 90 days + today!)
  const invBase = await prisma.saleInvoice.count({ where: { companyId: COMPANY_ID } });
  let addedRev = new Decimal(0);
  for (let i = 0; i < newCustomers.length; i++) {
    const cust = newCustomers[i];
    const prod = products[(i * 2) % products.length];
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
    const daysAgo = i < 10 ? 0 : (i * 2) % 85;
    const soldAt = new Date(Date.now() - daysAgo * 86400000);
    const invoiceNo = `INV-M-${STAMP}-${String(invBase + i + 1).padStart(4, "0")}`;
    const paymentMode = PAY_MODES[i % PAY_MODES.length];
    await prisma.$transaction(async (tx) => {
      const inv = await tx.saleInvoice.create({
        data: {
          companyId: COMPANY_ID,
          invoiceNo,
          customerId: cust.id,
          createdById: admin.id,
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
        companyId: COMPANY_ID,
        accountName: paymentMode === "CASH" ? "CASH" : paymentMode === "UPI" ? "UPI" : "BANK",
        direction: "IN",
        amount: calc.totalAmount,
        paymentMode,
        referenceType: "SALE",
        referenceId: inv.id,
        description: `Invoice ${invoiceNo} — ${cust.name}`,
        idempotencyKey: `mega-fl-${inv.id}`,
        createdBy: admin.name,
      });
      await tx.paymentRecord.create({
        data: {
          companyId: COMPANY_ID,
          receiptNo: `RCP-M-${STAMP}-${String(invBase + i + 1).padStart(4, "0")}`,
          direction: "IN",
          partyType: "CUSTOMER",
          customerId: cust.id,
          amount: calc.totalAmount,
          paymentMode,
          referenceNote: `Payment for ${invoiceNo}`,
          paidAt: soldAt,
          createdBy: admin.name,
        },
      });
    });
    addedRev = addedRev.plus(calc.totalAmount);
  }

  // Final Grand Totals
  const [cTot, kTot, jTot, sTot, revAgg, stTot, pTot] = await Promise.all([
    prisma.customer.count({ where: { companyId: COMPANY_ID } }),
    prisma.karigar.count({ where: { companyId: COMPANY_ID } }),
    prisma.jobCard.count({ where: { companyId: COMPANY_ID } }),
    prisma.saleInvoice.count({ where: { companyId: COMPANY_ID } }),
    prisma.saleInvoice.aggregate({ where: { companyId: COMPANY_ID }, _sum: { grandTotal: true } }),
    prisma.stone.count({ where: { companyId: COMPANY_ID } }),
    prisma.purchaseEntry.count({ where: { companyId: COMPANY_ID } }),
  ]);
  console.log(`\n=== MEGA FILL COMPLETE FOR HARSHIT JWELLERS ===`);
  console.log(`Added: +${newCustomers.length} customers | +${newKarigars.length} Bengali karigars | +30 job cards | +${newCustomers.length} invoices (₹${addedRev.toFixed(2)})`);
  console.log(`GRAND TOTALS => Customers: ${cTot} | Karigars: ${kTot} | Job Cards: ${jTot} | Sales: ${sTot} (₹${Number(revAgg._sum.grandTotal ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}) | Stones: ${stTot} | Purchases: ${pTot}`);
}

main()
  .catch((e) => {
    console.error("Mega fill error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
