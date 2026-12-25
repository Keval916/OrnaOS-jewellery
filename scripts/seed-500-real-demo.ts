/**
 * OrnaOS High-Volume Real Workshop & Showroom Demo Seeder (500+ Entries)
 *
 * Adds realistic, fully interconnected records to the local PostgreSQL DB:
 * - 40 Karigars (diverse types, specializations, tolerances)
 * - 100+ Showroom Products (Rings, Necklaces, Bangles, Pendants, Earrings, Chains, etc.)
 * - 60 Certified Stones + 60+ Append-Only Stone Movements
 * - 60 Production Orders + 60 Job Cards (mix of Assigned, In-Progress, Completed & Over-Tolerance Alerts)
 * - 60 Double-Entry Tally OrnaVouchers (all 10 voucher types)
 * - Verifies exact Trial Balance (Dr = Cr, Diff = ₹0.00), P&L, Balance Sheet & GST Summary
 *
 * Safe & idempotent (prefix REAL-). Run: npx.cmd tsx scripts/seed-500-real-demo.ts
 */

import { prisma } from "../src/lib/prisma";
import { D, inferPurityPercent } from "../src/lib/decimal";
import { computeAccountingStatements, type TallyVoucherType } from "../src/lib/ornabooks/tally-engine";
import { calculateLossPercent } from "../src/lib/stones/calculations";

const FIRST_NAMES = [
  "Rameshbhai", "Sureshbhai", "Maheshbhai", "Dineshbhai", "Mehulbhai",
  "Kishorebhai", "Bharatbhai", "Ashokbhai", "Nileshbhai", "Pareshbhai",
  "Jitendrabhai", "Hiteshbhai", "Prakashbhai", "Mukeshbhai", "Rakeshbhai",
  "Vipulbhai", "Sanjaybhai", "Dilipbhai", "Harshadbhai", "Kantibhai",
  "Manojbhai", "Natvarbhai", "Pravinbhai", "Rajeshbhai", "Shaileshbhai",
  "Tusharbhai", "Umeshbhai", "Vinodbhai", "Yogeshbhai", "Anilbhai",
  "Bhaveshbhai", "Chiragbhai", "Deepakbhai", "Gopalbhai", "Hemantbhai",
  "Ishwarbhai", "Jagdishbhai", "Kamleshbhai", "Lalitbhai", "Narendra",
];

const LAST_NAMES = [
  "Patel", "Soni", "Shah", "Panchal", "Verma", "Mistry", "Gajjar", "Parmar",
  "Solanki", "Vaghela", "Rathod", "Zala", "Jadeja", "Chauhan", "Barot", "Desai",
];

const KARIGAR_TYPES = [
  { type: "Making", spec: "Ladies & Gents Rings", tol: "2.0000" },
  { type: "Setting", spec: "Micro Pave & Solitaire", tol: "1.5000" },
  { type: "Casting", spec: "Lost Wax Casting", tol: "2.5000" },
  { type: "Polishing", spec: "Mirror & Rhodium Finish", tol: "1.2000" },
  { type: "Filing", spec: "Precision Hand Filing", tol: "1.8000" },
  { type: "Bangle", spec: "Traditional Kundan Bangles", tol: "2.2000" },
  { type: "Chain", spec: "Machine & Hollow Chains", tol: "1.5000" },
  { type: "Enamelling", spec: "Meenakari Work", tol: "1.0000" },
];

const CATEGORIES = ["Ring", "Necklace", "Bangle", "Pendant", "Earring", "Chain", "Bracelet", "Mangalsutra", "Payal", "Nose Pin"];
const PURITIES = ["22K (916)", "18K (750)", "24K (999)", "Silver 999"];
const MC_TYPES: Array<"PER_GRAM" | "FIXED" | "PERCENTAGE"> = ["PER_GRAM", "FIXED", "PERCENTAGE"];
const SHAPES = ["Round", "Oval", "Princess", "Emerald", "Cushion", "Pear", "Marquise"];
const COLOURS = ["D", "E", "F", "G", "H"];
const CLARITIES = ["IF", "VVS1", "VVS2", "VS1", "VS2"];

async function main() {
  const company = await prisma.company.findFirst();
  if (!company) throw new Error("No company found in database. Complete /setup first.");
  const owner = await prisma.user.findFirst({ where: { companyId: company.id } });
  if (!owner) throw new Error("No user found in database.");
  const companyId = company.id;

  console.log(`\nSeeding 500+ real records for: ${company.name}`);

  // 1. Seed 40 Karigars
  const karigars: Array<{ id: string; name: string; code: string; tol: string }> = [];
  let newKar = 0;
  for (let i = 1; i <= 40; i++) {
    const code = `REAL-KAR-${String(i).padStart(3, "0")}`;
    const info = KARIGAR_TYPES[(i - 1) % KARIGAR_TYPES.length];
    const name = `${FIRST_NAMES[(i - 1) % FIRST_NAMES.length]} ${LAST_NAMES[(i * 3) % LAST_NAMES.length]}`;
    let k = await prisma.karigar.findFirst({ where: { companyId, code } });
    if (!k) {
      k = await prisma.karigar.create({
        data: {
          companyId,
          code,
          name,
          phone: `98251${String(10000 + i).slice(-5)}`,
          city: i % 3 === 0 ? "Rajkot" : i % 3 === 1 ? "Ahmedabad" : "Surat",
          state: "Gujarat",
          karigarType: info.type,
          specialty: info.spec,
          wastageAllowancePct: info.tol,
          maxConcurrentJobs: 5,
          isActive: true,
          isDemo: true,
        },
      });
      newKar++;
    }
    karigars.push({ id: k.id, name: k.name, code: k.code, tol: info.tol });
  }
  console.log(`  Karigars ready: 40 (new: ${newKar})`);

  // 2. Seed 100 Showroom Products
  let newProd = 0;
  for (let i = 1; i <= 100; i++) {
    const code = `REAL-ORN-${String(i).padStart(3, "0")}`;
    const exists = await prisma.product.findFirst({ where: { companyId, code } });
    if (exists) continue;
    const cat = CATEGORIES[i % CATEGORIES.length];
    const purity = PURITIES[i % PURITIES.length];
    const metalType = purity.includes("Silver") ? "SILVER" : "GOLD";
    const gross = D(2.5 + (i % 25) * 1.45);
    const stone = i % 3 === 0 ? D("0.3500") : D(0);
    const net = gross.minus(stone);
    const mcType = MC_TYPES[i % MC_TYPES.length];
    await prisma.product.create({
      data: {
        companyId,
        code,
        barcodeValue: code,
        name: `${purity.split(" ")[0]} ${cat} Design #${i}`,
        category: cat,
        metalType,
        purityLabel: purity,
        purityPct: inferPurityPercent(purity).toFixed(4),
        grossWeightG: gross.toFixed(4),
        stoneWeightG: stone.toFixed(4),
        netWeightG: net.toFixed(4),
        makingChargeType: mcType,
        makingChargeVal: mcType === "FIXED" ? "1600.00" : mcType === "PERCENTAGE" ? "11.00" : "580.00",
        stoneCharges: stone.gt(0) ? "3800.00" : "0.00",
        wastagePct: i % 5 === 0 ? "1.5000" : "0.0000",
        huidCode: `RH${String(i).padStart(4, "0")}`,
        locationTray: `Tray-R${(i % 8) + 1}`,
        stockQty: (i % 4) + 1,
        reorderLevel: 1,
        isDemo: true,
      },
    });
    newProd++;
  }
  console.log(`  Showroom Products added (new: ${newProd})`);

  // 3. Seed 60 Certified Stones + Append-Only Movements
  let newStones = 0;
  for (let i = 1; i <= 60; i++) {
    const stockNo = `REAL-STN-${String(i).padStart(3, "0")}`;
    const exists = await prisma.stone.findFirst({ where: { companyId, stockNo } });
    if (exists) continue;
    const statusPool: Array<"IN_STOCK" | "ON_MEMO" | "WITH_KARIGAR" | "SET" | "LOST" | "RETURNED"> = [
      "IN_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK",
      "WITH_KARIGAR", "WITH_KARIGAR", "SET", "ON_MEMO", "LOST",
    ];
    const st = statusPool[i % statusPool.length];
    const k = karigars[i % karigars.length];
    const ct = D(0.25 + (i % 12) * 0.15).toFixed(4);
    const cost = D(18000 + i * 1750).toFixed(2);
    const sell = D(25000 + i * 2450).toFixed(2);
    const s = await prisma.stone.create({
      data: {
        companyId,
        stockNo,
        certificateNo: `IGI-R-${20000 + i}`,
        lab: i % 3 === 0 ? "GIA" : "IGI",
        shape: SHAPES[i % SHAPES.length],
        carat: ct,
        colour: COLOURS[i % COLOURS.length],
        clarity: CLARITIES[i % CLARITIES.length],
        cut: "Excellent",
        designStyles: i % 2 === 0 ? ["Solitaire Ring", "Pendant"] : ["Halo Earring", "Bridal Set"],
        costINR: cost,
        sellingPriceINR: sell,
        ownership: st === "ON_MEMO" ? "MEMO" : "OWNED",
        status: st,
        supplierName: i % 2 === 0 ? "Surat Diamond Hub" : "Bhavnagar Gems",
        karigarId: st === "WITH_KARIGAR" || st === "LOST" ? k.id : null,
        karigarName: st === "WITH_KARIGAR" || st === "LOST" ? k.name : null,
        jobCardNo: st === "WITH_KARIGAR" || st === "LOST" ? `REAL-JC-${String(i).padStart(3, "0")}` : null,
        createdBy: "Real Demo Seed",
      },
    });
    await prisma.stoneMovement.create({
      data: {
        companyId,
        stoneId: s.id,
        movementType: st === "ON_MEMO" ? "MEMO_IN" : "PURCHASE_IN",
        fromStatus: null,
        toStatus: st,
        referenceType: "REAL_SEED",
        referenceId: stockNo,
        karigarName: st === "WITH_KARIGAR" || st === "LOST" ? k.name : null,
        notes: `Seeded real stone entry (${st})`,
        createdBy: "Real Demo Seed",
      },
    });
    newStones++;
  }
  console.log(`  Certified Stones + Movements added (new: ${newStones} each)`);

  // 4. Seed 60 Production Orders + 60 Job Cards across all 40 karigars
  let newOrders = 0;
  let newJobs = 0;
  let overTolAlerts = 0;
  for (let i = 1; i <= 60; i++) {
    const orderNo = `REAL-ORD-${String(i).padStart(3, "0")}`;
    const k = karigars[(i - 1) % karigars.length];
    const cat = CATEGORIES[i % CATEGORIES.length];
    let ord = await prisma.productionOrder.findFirst({ where: { companyId, orderNo } });
    if (!ord) {
      ord = await prisma.productionOrder.create({
        data: {
          companyId,
          orderNo,
          title: `Workshop ${cat} Order #${i} (${k.name})`,
          category: cat,
          purityLabel: "22K (916)",
          purityPct: "91.6000",
          quantity: (i % 5) + 1,
          targetPieceWtG: "20.0000",
          totalGoldReqG: "100.0000",
          priority: i % 7 === 0 ? "URGENT" : i % 3 === 0 ? "HIGH" : "NORMAL",
          dueDate: new Date(Date.now() + (i - 15) * 86400000),
          status: i <= 35 ? "COMPLETED" : i <= 50 ? "IN_PROGRESS" : "PLANNED",
          createdBy: "Real Demo Seed",
        },
      });
      newOrders++;
    }

    const jobCardNo = `REAL-JC-${String(i).padStart(3, "0")}`;
    const existingJc = await prisma.jobCard.findFirst({ where: { companyId, jobCardNo } });
    if (!existingJc) {
      const issued = 100;
      const isCompleted = i <= 35;
      const isOverTol = isCompleted && i % 9 === 0; // Deliberate over-tolerance alerts for Owner review
      const returned = !isCompleted ? 0 : isOverTol ? 93.5 : 96.8;
      const scrap = !isCompleted ? 0 : 2.0;
      const remaining = issued - returned - scrap;

      await prisma.jobCard.create({
        data: {
          companyId,
          jobCardNo,
          barcodeValue: jobCardNo,
          productionOrderId: ord.id,
          karigarId: k.id,
          assignedById: owner.id,
          batchQty: (i % 5) + 1,
          purityLabel: "22K (916)",
          purityPct: "91.6000",
          currentStage: isCompleted ? "COMPLETED" : i <= 45 ? "SETTING" : i <= 52 ? "POLISHING" : "CASTING",
          issuedGoldG: issued.toFixed(4),
          issuedFineGoldG: D(issued).mul("0.916").toFixed(4),
          returnedProductG: returned.toFixed(4),
          recoveredScrapG: scrap.toFixed(4),
          remainingGoldG: remaining.toFixed(4),
          varianceFineG: D(isCompleted ? remaining : 0).mul("0.916").toFixed(4),
          dueDate: new Date(Date.now() + (i - 15) * 86400000),
          completedAt: isCompleted ? new Date(Date.now() - (40 - i) * 3600000) : null,
        },
      });
      if (isCompleted) {
        const lossCheck = calculateLossPercent({ issuedG: issued, returnedG: returned, scrapG: scrap, tolerancePct: k.tol });
        if (lossCheck.needsOwnerAlert) overTolAlerts++;
      }
      newJobs++;
    }
  }
  console.log(`  Orders added: ${newOrders} | Job Cards added: ${newJobs} (deliberate over-tol alerts: ${overTolAlerts})`);

  // 5. Seed 60 Double-Entry Tally OrnaVouchers (covering ALL 10 voucher types)
  const vTypes: TallyVoucherType[] = [
    "SALES", "SALES", "SALES", "PURCHASE", "PURCHASE",
    "RECEIPT", "PAYMENT", "CONTRA", "JOURNAL", "DEBIT_NOTE", "CREDIT_NOTE", "JOB_ISSUE", "JOB_RETURN",
  ];
  let newVch = 0;
  for (let i = 1; i <= 60; i++) {
    const voucherNo = `REAL-VCH-${String(i).padStart(3, "0")}`;
    const exists = await prisma.ornaVoucher.findFirst({ where: { companyId, voucherNo } });
    if (exists) continue;
    const vt = vTypes[i % vTypes.length];
    const taxable = D(15000 + i * 2500);
    const hasGst = ["SALES", "PURCHASE", "DEBIT_NOTE", "CREDIT_NOTE"].includes(vt);
    const gst = hasGst ? taxable.mul("0.03").toDecimalPlaces(2) : D(0);
    const gross = taxable.plus(gst);
    const party =
      vt === "JOB_ISSUE" || vt === "JOB_RETURN"
        ? karigars[i % karigars.length].name
        : vt === "PURCHASE" || vt === "DEBIT_NOTE"
          ? i % 2 === 0 ? "Zaveri Bullion" : "Surat Diamond Hub"
          : vt === "JOURNAL"
            ? i % 2 === 0 ? "Showroom Rent & Utils" : "Staff Salary"
            : vt === "CONTRA"
              ? "HDFC Current A/c"
              : `${FIRST_NAMES[i % FIRST_NAMES.length]} ${LAST_NAMES[i % LAST_NAMES.length]}`;

    await prisma.ornaVoucher.create({
      data: {
        companyId,
        voucherNo,
        voucherType: vt,
        sourceType: "REAL_DEMO",
        sourceId: voucherNo,
        partyName: party,
        amountINR: gross.toFixed(2),
        gstAmountINR: gst.toFixed(2),
        goldFineG: vt === "JOB_ISSUE" || vt === "JOB_RETURN" ? "10.0000" : "0.0000",
        narration: `Real demo ${vt} voucher #${i} — ${party}`,
        status: i % 8 === 0 ? "PENDING_APPROVAL" : "APPROVED",
        approvedBy: i % 8 === 0 ? null : "Real Demo Seed",
        approvedAt: i % 8 === 0 ? null : new Date(),
        voucherDate: new Date(Date.now() - (60 - i) * 3600000 * 6),
      },
    });
    newVch++;
  }
  console.log(`  Tally OrnaVouchers added (new: ${newVch})`);

  // 6. Verify FULL LIVE DATABASE TOTALS & TALLY BALANCE
  const [totalKar, totalProd, totalStn, totalMv, totalOrd, totalJc, totalVch, allVouchers, allStones] = await Promise.all([
    prisma.karigar.count({ where: { companyId } }),
    prisma.product.count({ where: { companyId } }),
    prisma.stone.count({ where: { companyId } }),
    prisma.stoneMovement.count({ where: { companyId } }),
    prisma.productionOrder.count({ where: { companyId } }),
    prisma.jobCard.count({ where: { companyId } }),
    prisma.ornaVoucher.count({ where: { companyId } }),
    prisma.ornaVoucher.findMany({ where: { companyId } }),
    prisma.stone.findMany({ where: { companyId } }),
  ]);

  const stoneVal = allStones
    .filter((s) => ["IN_STOCK", "ON_MEMO", "WITH_KARIGAR"].includes(s.status))
    .reduce((a, s) => a.plus(D(s.costINR)), D(0));

  const stmt = computeAccountingStatements({
    vouchers: allVouchers.map((v) => ({
      ...v,
      amountINR: v.amountINR.toString(),
      gstAmountINR: v.gstAmountINR.toString(),
    })),
    stoneStockValueINR: stoneVal.toFixed(2),
  });

  const grandTotal = totalKar + totalProd + totalStn + totalMv + totalOrd + totalJc + totalVch;
  console.log("\n======================================================");
  console.log(`GRAND TOTAL LIVE DATABASE ENTRIES: ${grandTotal}`);
  console.log(`  Karigars:          ${totalKar}`);
  console.log(`  Showroom Products: ${totalProd}`);
  console.log(`  Certified Stones:  ${totalStn}`);
  console.log(`  Stone Movements:   ${totalMv}`);
  console.log(`  Production Orders: ${totalOrd}`);
  console.log(`  Job Cards:         ${totalJc}`);
  console.log(`  Tally Vouchers:    ${totalVch}`);
  console.log("------------------------------------------------------");
  console.log(`  Trial Balance: Dr ₹${stmt.trialBalance.totalDebit} | Cr ₹${stmt.trialBalance.totalCredit} | Diff ₹${stmt.trialBalance.difference} | Balanced: ${stmt.trialBalance.isBalanced}`);
  console.log(`  Profit & Loss: Net Sales ₹${stmt.profitAndLoss.netSales} | Gross Profit ₹${stmt.profitAndLoss.grossProfit} | Net Profit ₹${stmt.profitAndLoss.netProfit}`);
  console.log(`  GST Summary:   Output ₹${stmt.gstSummary.outputTotal} | Input ₹${stmt.gstSummary.inputTotal} | Net Payable ₹${stmt.gstSummary.netPayable} | ITC ₹${stmt.gstSummary.itcAvailable}`);
  console.log("======================================================");

  if (!stmt.trialBalance.isBalanced) {
    throw new Error(`Trial Balance IMBALANCE detected! Diff = ${stmt.trialBalance.difference}`);
  }
}

main()
  .catch((err) => {
    console.error("SEED FAILED:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
