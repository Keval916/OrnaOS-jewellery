import "dotenv/config";
import Decimal from "decimal.js";
import { PrismaClient } from "@prisma/client";
import { D, calculateJewelleryPrice } from "../src/lib/decimal";
import { appendFinancialLedger, appendMetalLedger } from "../src/lib/ledger";

const prisma = new PrismaClient();
const COMPANY_ID = process.env.SEED_COMPANY_ID || "cmxxfzqn20000ud1gkrq2r9gn"; // Harshit Jwellers

const STAGES = ["CASTING", "FILING", "STONE_SETTING", "POLISHING", "QUALITY_CHECK", "COMPLETED"] as const;
const PAY_MODES = ["UPI", "CASH", "CARD", "BANK_TRANSFER"] as const;

async function main() {
  const admin = await prisma.user.findFirst({ where: { companyId: COMPANY_ID, role: { in: ["SUPERADMIN", "OWNER"] } } });
  if (!admin) throw new Error("Admin user not found for Harshit Jwellers.");

  const [customers, karigars, products, existingRates, existingJobs, existingSales] = await Promise.all([
    prisma.customer.findMany({ where: { companyId: COMPANY_ID }, orderBy: { createdAt: "asc" } }),
    prisma.karigar.findMany({ where: { companyId: COMPANY_ID, isActive: true }, orderBy: { code: "asc" } }),
    prisma.product.findMany({ where: { companyId: COMPANY_ID }, orderBy: { code: "asc" } }),
    prisma.metalRate.findMany({ where: { companyId: COMPANY_ID }, orderBy: { effectiveAt: "desc" } }),
    prisma.jobCard.findMany({ where: { companyId: COMPANY_ID }, orderBy: { createdAt: "asc" } }),
    prisma.saleInvoice.findMany({ where: { companyId: COMPANY_ID }, select: { customerId: true } }),
  ]);

  const ratesMap: Record<string, number> = {};
  for (const r of existingRates) if (!(r.purityLabel in ratesMap)) ratesMap[r.purityLabel] = Number(r.ratePerGram);
  const getRate = (p: string) => ratesMap[p] ?? (p.includes("24K") ? 12731 : p.includes("18K") ? 9549 : p.includes("Silver") ? 165 : 11670);

  // 1. Spread all existing job cards evenly across all 6 stages so every Kanban column is rich!
  for (let i = 0; i < existingJobs.length; i++) {
    const stage = STAGES[i % STAGES.length];
    const k = karigars[i % karigars.length];
    await prisma.jobCard.update({
      where: { id: existingJobs[i].id },
      data: {
        karigarId: k.id,
        currentStage: stage,
        completedAt: stage === "COMPLETED" ? new Date(Date.now() - (i % 5) * 86400000) : null,
      },
    });
  }
  console.log(`Updated ${existingJobs.length} job cards across all 6 stages (${STAGES.join(", ")})`);

  // 2. Ensure EVERY customer has at least 1 completed POS SaleInvoice (real live rates + discounts!)
  const billedCustomerIds = new Set(existingSales.map((s) => s.customerId).filter(Boolean));
  const stamp = Date.now().toString().slice(-5);
  const existingInvCount = existingSales.length;
  let newInvoices = 0;
  let newRev = new Decimal(0);

  for (let i = 0; i < customers.length; i++) {
    const cust = customers[i];
    if (billedCustomerIds.has(cust.id)) continue;
    const prod = products[i % products.length];
    if (!prod) continue;

    const baseRate = getRate(prod.purityLabel);
    const rateAdj = Number(cust.rateAdjustmentPerGram ?? 0);
    const effRate = Math.max(0, baseRate + rateAdj);
    const discPct = Number(cust.makingDiscountPct ?? 0);
    const effMaking = Number(prod.makingChargeVal) * (1 - discPct / 100);

    const calc = calculateJewelleryPrice({
      netWeightG: prod.netWeightG.toString(),
      ratePerGram: effRate,
      makingChargeType: prod.makingChargeType,
      makingChargeVal: effMaking,
      stoneCharges: prod.stoneCharges.toString(),
      wastagePct: prod.wastagePct.toString(),
      gstPct: 3,
    });

    // Put ~12 invoices TODAY so Today's Sales KPI pops, rest spread across 30 days
    const daysAgo = newInvoices < 12 ? 0 : (i % 29) + 1;
    const soldAt = new Date(Date.now() - daysAgo * 86400000);
    const invoiceNo = `INV-POS-${stamp}-${String(existingInvCount + newInvoices + 1).padStart(4, "0")}`;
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
      await tx.inventoryMovement.create({
        data: {
          productId: prod.id,
          movementType: "SALE",
          qtyDelta: -1,
          referenceType: "SALE_INVOICE",
          referenceId: inv.id,
          notes: `POS billing ${invoiceNo} — ${cust.name}`,
          idempotencyKey: `pos-im-${inv.id}`,
          createdBy: admin.name,
        },
      });
      await appendMetalLedger(tx, {
        companyId: COMPANY_ID,
        accountScope: "SHOWROOM_STOCK",
        metalType: prod.metalType,
        direction: "OUT",
        purityLabel: prod.purityLabel,
        purityPct: prod.purityPct,
        grossWeightG: prod.netWeightG,
        referenceType: "SALE",
        referenceId: inv.id,
        description: `POS Sale ${invoiceNo} (${prod.code})`,
        idempotencyKey: `pos-ml-${inv.id}`,
        createdBy: admin.name,
      });
      await appendFinancialLedger(tx, {
        companyId: COMPANY_ID,
        accountName: paymentMode === "CASH" ? "CASH" : paymentMode === "UPI" ? "UPI" : "BANK",
        direction: "IN",
        amount: calc.totalAmount,
        paymentMode,
        referenceType: "SALE",
        referenceId: inv.id,
        description: `POS Invoice ${invoiceNo} — ${cust.name}`,
        idempotencyKey: `pos-fl-${inv.id}`,
        createdBy: admin.name,
      });
      await tx.paymentRecord.create({
        data: {
          companyId: COMPANY_ID,
          receiptNo: `RCP-POS-${stamp}-${String(existingInvCount + newInvoices + 1).padStart(4, "0")}`,
          direction: "IN",
          partyType: "CUSTOMER",
          customerId: cust.id,
          amount: calc.totalAmount,
          paymentMode,
          referenceNote: `POS Payment ${invoiceNo}`,
          paidAt: soldAt,
          createdBy: admin.name,
        },
      });
    });

    newRev = newRev.plus(calc.totalAmount);
    newInvoices++;
  }
  console.log(`POS Billing: +${newInvoices} invoices added (ALL ${customers.length} customers billed! New Revenue: ₹${newRev.toDecimalPlaces(2).toFixed(2)})`);

  // 3. Register RFID Tags for ALL active products
  const existingEpcs = new Set((await prisma.rfidTag.findMany({ where: { companyId: COMPANY_ID }, select: { productCode: true } })).map((t) => t.productCode));
  let rfidAdded = 0;
  for (let i = 0; i < products.length; i++) {
    const prod = products[i];
    if (existingEpcs.has(prod.code)) continue;
    const epc = `E2801160${String(10000000 + i * 97 + Number(stamp.slice(-3)))}`;
    await prisma.rfidTag.create({
      data: {
        companyId: COMPANY_ID,
        epcCode: epc,
        productId: prod.id,
        productCode: prod.code,
        itemName: prod.name,
        purityLabel: prod.purityLabel,
        grossWeightG: prod.grossWeightG,
        counterZone: `Counter ${(i % 6) + 1}`,
        status: "ACTIVE",
        lastScannedAt: new Date(Date.now() - (i % 12) * 3600000),
        createdBy: admin.name,
      },
    });
    rfidAdded++;
  }
  console.log(`RFID Tags: +${rfidAdded} active tags registered`);

  // 4. Add Gold Schemes (11+1), Rate Locks, Approval Memos (Jangad) & Station Heartbeats
  const existingSchemes = await prisma.goldScheme.count({ where: { companyId: COMPANY_ID } });
  if (existingSchemes < 8) {
    for (let i = existingSchemes; i < 8; i++) {
      const cust = customers[i % customers.length];
      const monthly = 5000 + i * 2500;
      const paidInst = (i % 7) + 2;
      await prisma.goldScheme.create({
        data: {
          companyId: COMPANY_ID,
          schemeCode: `SCH-HJ-${String(i + 1).padStart(3, "0")}`,
          customerName: cust.name,
          customerPhone: cust.phone,
          monthlyAmount: D(monthly).toFixed(2),
          durationMonths: 11,
          bonusMonths: 1,
          totalPaidAmount: D(monthly * paidInst).toFixed(2),
          paidInstallments: paidInst,
          bonusAmount: D(monthly).toFixed(2),
          maturityValue: D(monthly * 12).toFixed(2),
          status: "ACTIVE",
          maturityDate: new Date(Date.now() + 180 * 86400000),
        },
      });
    }
  }
  const existingLocks = await prisma.rateLockBooking.count({ where: { companyId: COMPANY_ID } });
  if (existingLocks < 6) {
    for (let i = existingLocks; i < 6; i++) {
      const cust = customers[(i + 5) % customers.length];
      const wt = 10 + i * 5;
      const rate = getRate("22K (916)");
      const total = wt * rate;
      const adv = Math.round(total * 0.25);
      await prisma.rateLockBooking.create({
        data: {
          companyId: COMPANY_ID,
          bookingNo: `RLK-HJ-${String(i + 1).padStart(3, "0")}`,
          customerName: cust.name,
          customerPhone: cust.phone,
          purityLabel: "22K (916)",
          lockedRatePerG: D(rate).toFixed(2),
          bookedWeightG: D(wt).toFixed(4),
          totalBookedValue: D(total).toFixed(2),
          advancePaid: D(adv).toFixed(2),
          balanceDue: D(total - adv).toFixed(2),
          expiresAt: new Date(Date.now() + (15 + i * 5) * 86400000),
          status: "ACTIVE",
          createdBy: admin.name,
        },
      });
    }
  }
  const existingMemos = await prisma.approvalMemo.count({ where: { companyId: COMPANY_ID } });
  if (existingMemos < 6) {
    for (let i = existingMemos; i < 6; i++) {
      const cust = customers[(i + 10) % customers.length];
      const prod = products[i % products.length];
      await prisma.approvalMemo.create({
        data: {
          companyId: COMPANY_ID,
          memoNo: `JGD-HJ-${String(i + 1).padStart(3, "0")}`,
          partyName: cust.name,
          partyPhone: cust.phone,
          partyType: i % 2 === 0 ? "CUSTOMER" : "WHOLESALER",
          itemDescription: prod.name,
          itemCode: prod.code,
          purityLabel: prod.purityLabel,
          grossWeightG: prod.grossWeightG,
          estimatedValue: D(Number(prod.netWeightG) * getRate(prod.purityLabel)).toFixed(2),
          returnDueAt: new Date(Date.now() + (i < 2 ? -1 : i + 3) * 86400000),
          status: "ON_APPROVAL",
          createdBy: admin.name,
        },
      });
    }
  }

  // Station health heartbeats for Movement Control Capture Coverage tab
  for (const [station, dev, kind, status] of [
    ["COUNTER-1", "SCALE-01", "SCALE", "HEALTHY"],
    ["COUNTER-2", "RFID-01", "RFID", "HEALTHY"],
    ["WORKSHOP-1", "BARCODE-01", "BARCODE", "HEALTHY"],
  ] as const) {
    await prisma.stationHealthHeartbeat.upsert({
      where: { companyId_stationCode_deviceId: { companyId: COMPANY_ID, stationCode: station, deviceId: dev } },
      create: { companyId: COMPANY_ID, stationCode: station, deviceId: dev, deviceKind: kind, status, lastGoodAt: new Date() },
      update: { status, lastGoodAt: new Date() },
    });
  }

  // Final summary counts
  const [totCust, totKar, totProd, totSales, totRfid, totJobs] = await Promise.all([
    prisma.customer.count({ where: { companyId: COMPANY_ID } }),
    prisma.karigar.count({ where: { companyId: COMPANY_ID } }),
    prisma.product.count({ where: { companyId: COMPANY_ID } }),
    prisma.saleInvoice.count({ where: { companyId: COMPANY_ID } }),
    prisma.rfidTag.count({ where: { companyId: COMPANY_ID } }),
    prisma.jobCard.count({ where: { companyId: COMPANY_ID } }),
  ]);
  const allSalesRev = await prisma.saleInvoice.aggregate({ where: { companyId: COMPANY_ID }, _sum: { grandTotal: true } });

  console.log("\n=== HARSHIT JWELLERS LIVE DASHBOARD FULL ===");
  console.log(`Customers: ${totCust} | Karigars: ${totKar} | Job Cards: ${totJobs}`);
  console.log(`Products: ${totProd} | RFID Tags: ${totRfid}`);
  console.log(`Sales Invoices: ${totSales} | Total Revenue: ₹${Number(allSalesRev._sum.grandTotal ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}`);
}

main()
  .catch((e) => {
    console.error("Error:", e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
