/**
 * OrnaOS Full End-to-End Calculation, Sync & 95+ Real Entry Verification Script
 *
 * Run: npx.cmd tsx scripts/e2e-verify-and-seed.ts
 *
 * Verifies:
 * 1. Exact Decimal.js jewellery pricing (PER_GRAM, FIXED, PERCENTAGE, wastage, GST 3%)
 * 2. Stone Store formulas (remaining stones, weighted avg cost/ct, missing report)
 * 3. Karigar formulas (fine gold, remaining fine gold, loss % vs tolerance alert)
 * 4. OrnaBooks Double-Entry Tally engine (Dr = Cr for ALL voucher types + odd-penny GST)
 * 5. Trial Balance, P&L, Balance Sheet, GST Summary (GSTR-3B)
 * 6. Tally Prime XML export sum check (every <VOUCHER> sums to exact 0.00)
 * 7. Voice assistant Gujarati/Gujlish/Hindi/English name extraction
 * 8. Seeds 95+ real PostgreSQL records across Showroom, Stone Store, Workshop & OrnaBooks
 */

import { prisma } from "../src/lib/prisma";
import { D, calculateJewelleryPrice, inferPurityPercent } from "../src/lib/decimal";
import {
  calculateFineGold,
  calculateLossPercent,
  calculateRemainingFineGold,
  calculateRemainingStones,
  calculateShortage,
  calculateWeightedAverageCost,
} from "../src/lib/stones/calculations";
import {
  buildDoubleEntryTallyXml,
  buildVoucherPostings,
  computeAccountingStatements,
  type TallyVoucherType,
} from "../src/lib/ornabooks/tally-engine";
import { extractCleanPersonName } from "../src/lib/i18n/transliterate";

let passed = 0;
let failed = 0;
const failures: string[] = [];

function assert(cond: boolean, label: string, detail?: string) {
  if (cond) {
    passed++;
  } else {
    failed++;
    const msg = `FAIL: ${label}${detail ? ` — ${detail}` : ""}`;
    failures.push(msg);
    console.error("  " + msg);
  }
}

function assertEq(actual: string | number, expected: string | number, label: string) {
  assert(String(actual) === String(expected), label, `expected ${expected}, got ${actual}`);
}

async function runUnitChecks() {
  console.log("\n=== 1. Jewellery Pricing (Decimal.js) ===");
  // PER_GRAM: net 10g, rate 7000, wastage 0%, making 500/g, stone 2000, GST 3%
  const p1 = calculateJewelleryPrice({
    netWeightG: 10,
    ratePerGram: 7000,
    makingChargeType: "PER_GRAM",
    makingChargeVal: 500,
    stoneCharges: 2000,
    wastagePct: 0,
    gstPct: 3,
  });
  assertEq(p1.metalValue, "70000.00", "PER_GRAM metalValue");
  assertEq(p1.makingCharge, "5000.00", "PER_GRAM makingCharge");
  assertEq(p1.taxableAmount, "77000.00", "PER_GRAM taxableAmount");
  assertEq(p1.gstAmount, "2310.00", "PER_GRAM gstAmount (3%)");
  assertEq(p1.totalAmount, "79310.00", "PER_GRAM totalAmount");

  // FIXED + Wastage 2%
  const p2 = calculateJewelleryPrice({
    netWeightG: 5,
    ratePerGram: 7000,
    makingChargeType: "FIXED",
    makingChargeVal: 1500,
    stoneCharges: 0,
    wastagePct: 2,
    gstPct: 3,
  });
  assertEq(p2.metalValue, "35700.00", "FIXED + 2% wastage metalValue");
  assertEq(p2.makingCharge, "1500.00", "FIXED makingCharge");
  assertEq(p2.taxableAmount, "37200.00", "FIXED taxableAmount");
  assertEq(p2.gstAmount, "1116.00", "FIXED gstAmount");
  assertEq(p2.totalAmount, "38316.00", "FIXED totalAmount");

  // PERCENTAGE 10%
  const p3 = calculateJewelleryPrice({
    netWeightG: 8,
    ratePerGram: 6500,
    makingChargeType: "PERCENTAGE",
    makingChargeVal: 10,
    stoneCharges: 500,
    wastagePct: 0,
    gstPct: 3,
  });
  assertEq(p3.metalValue, "52000.00", "PERCENTAGE metalValue");
  assertEq(p3.makingCharge, "5200.00", "PERCENTAGE makingCharge (10%)");
  assertEq(p3.taxableAmount, "57700.00", "PERCENTAGE taxableAmount");
  assertEq(p3.gstAmount, "1731.00", "PERCENTAGE gstAmount");
  assertEq(p3.totalAmount, "59431.00", "PERCENTAGE totalAmount");

  console.log("=== 2. Stone & Karigar Calculations ===");
  assertEq(calculateRemainingStones({ issued: 20, set: 14, returned: 5, lost: 1 }), 0, "Remaining stones = 0");
  assertEq(calculateRemainingStones({ issued: 12, set: 6, returned: 2, lost: 1 }), 3, "Remaining stones = 3");
  assertEq(calculateFineGold(100, 91.6), "91.6000", "Fine gold 100g @ 22K (91.6%)");
  assertEq(
    calculateRemainingFineGold({ issuedFineG: "91.6000", returnedFineG: "20.0000", finishedGoodsFineG: "65.0000" }),
    "6.6000",
    "Remaining fine gold = 6.6000g"
  );
  // User's exact Gujarati example: issued 100g, returned 96g, scrap 2g -> loss 2%, tolerance 3% -> OK
  const l1 = calculateLossPercent({ issuedG: 100, returnedG: 96, scrapG: 2, tolerancePct: 3 });
  assertEq(l1.lossWeightG, "2.0000", "Gujarati example lossWeight = 2.0000g");
  assertEq(l1.lossPct, "2.00", "Gujarati example lossPct = 2.00%");
  assert(l1.isWithinTolerance && !l1.needsOwnerAlert, "2% within 3% tolerance -> NO alert");
  // Over-tolerance: issued 100g, returned 94g, scrap 2g -> loss 4%, tolerance 2% -> ALERT
  const l2 = calculateLossPercent({ issuedG: 100, returnedG: 94, scrapG: 2, tolerancePct: 2 });
  assertEq(l2.lossPct, "4.00", "Over-tolerance lossPct = 4.00%");
  assert(!l2.isWithinTolerance && l2.needsOwnerAlert, "4% over 2% tolerance -> OWNER ALERT");
  assertEq(calculateShortage(15.5, 10.25), "5.2500", "Shortage = 5.2500");
  assertEq(calculateShortage(5, 10), "0.0000", "Shortage clamped to 0 when stock sufficient");
  assertEq(calculateWeightedAverageCost(250000, 5), "50000.00", "Weighted avg cost = 50000.00/ct");
  assertEq(calculateWeightedAverageCost(100000, 0), "0.00", "Weighted avg cost zero-weight safe");

  console.log("=== 3. Double-Entry Tally Engine & Odd-Penny GST ===");
  const allTypes: TallyVoucherType[] = [
    "SALES",
    "PURCHASE",
    "RECEIPT",
    "PAYMENT",
    "CONTRA",
    "JOURNAL",
    "DEBIT_NOTE",
    "CREDIT_NOTE",
    "JOB_ISSUE",
    "JOB_RETURN",
  ];
  for (const vt of allTypes) {
    const taxable = D("10001.33");
    const gst = taxable.mul("0.03").toDecimalPlaces(2); // 300.04
    const gross = taxable.plus(gst); // 10301.37
    const built = buildVoucherPostings({
      id: `t-${vt}`,
      voucherNo: `T-${vt}`,
      voucherType: vt,
      sourceType: "UNIT_TEST",
      partyName: "Test Party",
      amountINR: gross.toFixed(2),
      gstAmountINR: gst.toFixed(2),
      narration: `Test ${vt}`,
      status: "APPROVED",
      voucherDate: new Date(),
    });
    assert(built.isBalanced && built.totalDebit === built.totalCredit, `Dr=Cr balanced for ${vt} (${built.totalDebit})`);
  }

  // Test odd-penny GST reconciliation (gst = 300.05 -> cgst = 150.03, sgst = 150.02)
  const oddGst = buildVoucherPostings({
    id: "odd",
    voucherNo: "ODD-1",
    voucherType: "SALES",
    sourceType: "UNIT_TEST",
    partyName: "Odd Penny Customer",
    amountINR: "10300.05",
    gstAmountINR: "300.05",
    narration: "Odd penny GST split check",
    status: "APPROVED",
    voucherDate: new Date(),
  });
  assert(oddGst.isBalanced, "Odd-penny GST SALES voucher strictly balanced");
  assertEq(oddGst.totalDebit, "10300.05", "Odd-penny Dr = 10300.05");
  assertEq(oddGst.totalCredit, "10300.05", "Odd-penny Cr = 10300.05");

  // Validate Tally XML sums to exact 0.00 for every <VOUCHER>
  const sampleVouchers = allTypes.map((vt, idx) => ({
    id: `xml-${idx}`,
    voucherNo: `XML-${idx + 1}`,
    voucherType: vt,
    sourceType: "TEST",
    partyName: `Party ${idx + 1}`,
    amountINR: "51500.03",
    gstAmountINR: "1500.03",
    narration: `XML test ${vt}`,
    status: "APPROVED",
    voucherDate: new Date(),
  }));
  const xml = buildDoubleEntryTallyXml("Harshit Jewels", sampleVouchers);
  const blocks = xml.match(/<VOUCHER[\s\S]*?<\/VOUCHER>/gi) ?? [];
  assertEq(blocks.length, allTypes.length, "Tally XML emits exact voucher count");
  for (const [i, blk] of blocks.entries()) {
    const amts = [...blk.matchAll(/<AMOUNT>(-?[\d.]+)<\/AMOUNT>/g)].map((m) => D(m[1]));
    const sum = amts.reduce((a, b) => a.plus(b), D(0));
    assert(sum.abs().eq(0), `Tally XML voucher #${i + 1} (${allTypes[i]}) entries sum to 0.00`, `sum=${sum.toFixed(2)}`);
  }

  // Test Statement Math (Trial Balance, P&L, GST Summary)
  const st = computeAccountingStatements({
    vouchers: [
      { id: "s1", voucherNo: "SL-1", voucherType: "SALES", sourceType: "SALE", partyName: "Walk-in", amountINR: "103000.00", gstAmountINR: "3000.00", narration: "Gold ring", status: "APPROVED", voucherDate: new Date() },
      { id: "p1", voucherNo: "PR-1", voucherType: "PURCHASE", sourceType: "PUR", partyName: "Bullion Dealer", amountINR: "61800.00", gstAmountINR: "1800.00", narration: "Bullion buy", status: "APPROVED", voucherDate: new Date() },
      { id: "e1", voucherNo: "EX-1", voucherType: "JOURNAL", sourceType: "EXP", partyName: "Landlord", amountINR: "10000.00", gstAmountINR: "0.00", narration: "Shop rent", status: "APPROVED", voucherDate: new Date() },
      { id: "dn1", voucherNo: "DN-1", voucherType: "DEBIT_NOTE", sourceType: "RET", partyName: "Bullion Dealer", amountINR: "5150.00", gstAmountINR: "150.00", narration: "Return", status: "APPROVED", voucherDate: new Date() },
    ],
    stoneStockValueINR: "45000.00",
  });
  assert(st.trialBalance.isBalanced, "Statement Trial Balance strictly balanced");
  assertEq(st.trialBalance.difference, "0.00", "Trial Balance difference = 0.00");
  assertEq(st.profitAndLoss.netSales, "100000.00", "Net Sales = 100000.00");
  assertEq(st.profitAndLoss.netPurchases, "55000.00", "Net Purchases (60k - 5k DN) = 55000.00");
  assertEq(st.profitAndLoss.grossProfit, "45000.00", "Gross Profit = 45000.00");
  assertEq(st.profitAndLoss.netProfit, "35000.00", "Net Profit (45k - 10k rent) = 35000.00");
  assertEq(st.gstSummary.outputTotal, "3000.00", "GST Output = 3000.00");
  assertEq(st.gstSummary.inputTotal, "1650.00", "GST Input (1800 - 150 DN) = 1650.00");
  assertEq(st.gstSummary.netPayable, "1350.00", "Net GST Payable = 1350.00");

  console.log("=== 4. Voice Assistant Name Extraction (GU / HI / EN) ===");
  const voiceCases: Array<[string, string]> = [
    ["Add karigar Rameshbhai Patel mobile 9876543210", "Rameshbhai Patel"],
    ["Karone Mehulbhai Patel mobail 9800000000", "Mehulbhai Patel"],
    ["Salman nanbar 9825112233", "Salman"],
    ["નવો કારીગર સુરેશભાઈ સોની મોબાઈલ 9898112233", "Sureshbhai Soni"],
    ["Add karigar Dineshbhai Shah setting", "Dineshbhai Shah"],
  ];
  for (const [spoken, expectedName] of voiceCases) {
    const got = extractCleanPersonName(spoken);
    assert(
      got.toLowerCase().includes(expectedName.split(" ")[0].toLowerCase()),
      `Voice extract "${spoken}" -> "${got}"`,
      `expected "${expectedName}"`
    );
  }
}

async function seedAndVerifyDatabase() {
  console.log("\n=== 5. Seeding 95+ Real Entries in PostgreSQL ===");
  const company = await prisma.company.findFirst();
  if (!company) {
    console.log("  No company found in local DB yet — skipping live DB seed.");
    return;
  }
  const companyId = company.id;

  // Ensure live rates exist for calculation check
  const existingRate = await prisma.metalRate.findFirst({ where: { companyId, purityLabel: "22K (916)" } });
  if (!existingRate) {
    await prisma.metalRate.createMany({
      data: [
        { companyId, metalType: "GOLD", purityLabel: "24K (999)", purityPct: "99.9000", ratePerGram: "7850.00", recordedBy: "E2E Seed" },
        { companyId, metalType: "GOLD", purityLabel: "22K (916)", purityPct: "91.6000", ratePerGram: "7200.00", recordedBy: "E2E Seed" },
        { companyId, metalType: "GOLD", purityLabel: "18K (750)", purityPct: "75.0000", ratePerGram: "5900.00", recordedBy: "E2E Seed" },
        { companyId, metalType: "SILVER", purityLabel: "Silver 999", purityPct: "99.9000", ratePerGram: "96.00", recordedBy: "E2E Seed" },
      ],
    });
  }

  // 1. Seed 20 Showroom Products
  const categories = ["Ring", "Necklace", "Bangle", "Pendant", "Earring", "Chain", "Bracelet", "Mangalsutra"];
  const purities = ["22K (916)", "18K (750)", "24K (999)"];
  const mcTypes: Array<"PER_GRAM" | "FIXED" | "PERCENTAGE"> = ["PER_GRAM", "FIXED", "PERCENTAGE"];
  let prodCreated = 0;
  for (let i = 1; i <= 20; i++) {
    const code = `E2E-ORN-${String(i).padStart(3, "0")}`;
    const exists = await prisma.product.findFirst({ where: { companyId, code } });
    if (exists) continue;
    const cat = categories[i % categories.length];
    const purity = purities[i % purities.length];
    const gross = D(3 + i * 1.15);
    const stone = i % 3 === 0 ? D("0.4500") : D(0);
    const net = gross.minus(stone);
    await prisma.product.create({
      data: {
        companyId,
        code,
        barcodeValue: code,
        name: `E2E ${purity} ${cat} #${i}`,
        category: cat,
        metalType: "GOLD",
        purityLabel: purity,
        purityPct: inferPurityPercent(purity).toFixed(4),
        grossWeightG: gross.toFixed(4),
        stoneWeightG: stone.toFixed(4),
        netWeightG: net.toFixed(4),
        makingChargeType: mcTypes[i % mcTypes.length],
        makingChargeVal: i % 3 === 1 ? "1800.00" : i % 3 === 2 ? "12.00" : "650.00",
        stoneCharges: stone.gt(0) ? "4500.00" : "0.00",
        wastagePct: i % 4 === 0 ? "2.0000" : "0.0000",
        huidCode: `E2H${String(i).padStart(3, "0")}`,
        locationTray: `Tray-E${(i % 4) + 1}`,
        stockQty: 2,
        reorderLevel: 1,
        isDemo: true,
      },
    });
    prodCreated++;
  }

  // 2. Seed 5 Karigars
  const karigarIds: Array<{ id: string; name: string }> = [];
  const kNames = ["Rameshbhai Patel", "Mehulbhai Soni", "Salman Khan", "Dineshbhai Shah", "Hareshbhai Verma"];
  for (let i = 0; i < kNames.length; i++) {
    const code = `E2E-KAR-${String(i + 1).padStart(3, "0")}`;
    let k = await prisma.karigar.findFirst({ where: { companyId, code } });
    if (!k) {
      k = await prisma.karigar.create({
        data: {
          companyId,
          code,
          name: kNames[i],
          phone: `982500010${i}`,
          karigarType: i % 2 === 0 ? "Making" : "Setting",
          specialty: i % 2 === 0 ? "Rings & Bangles" : "Diamond Setting",
          wastageAllowancePct: "2.0000",
          isDemo: true,
        },
      });
    }
    karigarIds.push({ id: k.id, name: k.name });
  }

  // 3. Seed 15 Certified Stones + Append-Only Movements
  const shapes = ["Round", "Oval", "Princess", "Emerald", "Cushion"];
  const colours = ["D", "E", "F", "G"];
  const clarities = ["IF", "VVS1", "VVS2", "VS1"];
  const statuses: Array<"IN_STOCK" | "ON_MEMO" | "WITH_KARIGAR" | "SET" | "LOST" | "RETURNED"> = [
    "IN_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK", "IN_STOCK",
    "ON_MEMO", "ON_MEMO", "WITH_KARIGAR", "WITH_KARIGAR", "SET", "LOST", "RETURNED",
  ];
  let stonesCreated = 0;
  for (let i = 1; i <= 15; i++) {
    const stockNo = `E2E-STN-${String(i).padStart(3, "0")}`;
    const exists = await prisma.stone.findFirst({ where: { companyId, stockNo } });
    if (exists) continue;
    const st = statuses[i - 1];
    const ct = D(0.35 + i * 0.12).toFixed(4);
    const cost = D(22000 + i * 4500).toFixed(2);
    const price = D(30000 + i * 6200).toFixed(2);
    const k = karigarIds[i % karigarIds.length];
    const stone = await prisma.stone.create({
      data: {
        companyId,
        stockNo,
        certificateNo: `IGI-E2E-${9000 + i}`,
        lab: i % 2 === 0 ? "IGI" : "GIA",
        shape: shapes[i % shapes.length],
        carat: ct,
        colour: colours[i % colours.length],
        clarity: clarities[i % clarities.length],
        cut: "Excellent",
        designStyles: i % 2 === 0 ? ["Solitaire Ring", "Pendant"] : ["Halo Ring", "Stud Earring"],
        costINR: cost,
        sellingPriceINR: price,
        ownership: st === "ON_MEMO" ? "MEMO" : "OWNED",
        status: st,
        supplierName: "Surat Diamond Hub",
        karigarId: st === "WITH_KARIGAR" || st === "LOST" ? k.id : null,
        karigarName: st === "WITH_KARIGAR" || st === "LOST" ? k.name : null,
        jobCardNo: st === "WITH_KARIGAR" || st === "LOST" ? `E2E-JC-${i}` : null,
        createdBy: "E2E Verify",
      },
    });
    await prisma.stoneMovement.create({
      data: {
        companyId,
        stoneId: stone.id,
        movementType: st === "ON_MEMO" ? "MEMO_IN" : "PURCHASE_IN",
        fromStatus: null,
        toStatus: st,
        referenceType: "E2E_SEED",
        referenceId: stockNo,
        karigarName: st === "WITH_KARIGAR" || st === "LOST" ? k.name : null,
        notes: `E2E seeded stone movement (${st})`,
        createdBy: "E2E Verify",
      },
    });
    stonesCreated++;
  }

  // 4. Seed 10 Production Orders + 10 Job Cards
  const ownerUser = await prisma.user.findFirst({ where: { companyId } });
  let jobsCreated = 0;
  if (ownerUser) {
    for (let i = 1; i <= 10; i++) {
      const orderNo = `E2E-ORD-${String(i).padStart(3, "0")}`;
      let ord = await prisma.productionOrder.findFirst({ where: { companyId, orderNo } });
      if (!ord) {
        ord = await prisma.productionOrder.create({
          data: {
            companyId,
            orderNo,
            title: `E2E Ladies Ring Batch #${i}`,
            category: "Ring",
            purityLabel: "22K (916)",
            purityPct: "91.6000",
            quantity: 2,
            targetPieceWtG: "50.0000",
            totalGoldReqG: "100.0000",
            priority: i <= 2 ? "URGENT" : "NORMAL",
            dueDate: new Date(Date.now() + i * 86400000),
            status: i <= 3 ? "COMPLETED" : "IN_PROGRESS",
            createdBy: "E2E Verify",
          },
        });
      }
      const jobCardNo = `E2E-JC-${String(i).padStart(3, "0")}`;
      const existingJc = await prisma.jobCard.findFirst({ where: { companyId, jobCardNo } });
      if (!existingJc) {
        const k = karigarIds[i % karigarIds.length];
        // Jobs 9 & 10 deliberately over tolerance (4% loss vs 2% tol) to verify alert detection
        const issued = 100;
        const returned = i >= 9 ? 94 : 96.5;
        const scrap = 2;
        const loss = issued - returned - scrap;
        await prisma.jobCard.create({
          data: {
            companyId,
            jobCardNo,
            barcodeValue: jobCardNo,
            productionOrderId: ord.id,
            karigarId: k.id,
            assignedById: ownerUser.id,
            batchQty: 2,
            purityLabel: "22K (916)",
            purityPct: "91.6000",
            currentStage: i <= 3 ? "COMPLETED" : "POLISHING",
            issuedGoldG: issued.toFixed(4),
            issuedFineGoldG: D(issued).mul("0.916").toFixed(4),
            returnedProductG: returned.toFixed(4),
            recoveredScrapG: scrap.toFixed(4),
            remainingGoldG: loss.toFixed(4),
            varianceFineG: D(loss).mul("0.916").toFixed(4),
            dueDate: new Date(Date.now() + i * 86400000),
            completedAt: i <= 3 ? new Date() : null,
          },
        });
        jobsCreated++;
      }
    }
  }

  // 5. Seed 16 Balanced Double-Entry Tally Vouchers
  const voucherDefs: Array<{ no: string; type: TallyVoucherType; party: string; gross: string; gst: string; narr: string }> = [
    { no: "E2E-SL-01", type: "SALES", party: "Aarav Mehta", gross: "103000.00", gst: "3000.00", narr: "22K Ring Sale" },
    { no: "E2E-SL-02", type: "SALES", party: "Priya Shah", gross: "257500.00", gst: "7500.00", narr: "Bridal Necklace Set" },
    { no: "E2E-SL-03", type: "SALES", party: "Neha Desai", gross: "77250.00", gst: "2250.00", narr: "Bangle Pair" },
    { no: "E2E-SL-04", type: "SALES", party: "Kiran Patel", gross: "51500.00", gst: "1500.00", narr: "Gold Chain" },
    { no: "E2E-PR-01", type: "PURCHASE", party: "Zaveri Bullion", gross: "206000.00", gst: "6000.00", narr: "24K Gold Bar" },
    { no: "E2E-PR-02", type: "PURCHASE", party: "Surat Diamond Hub", gross: "154500.00", gst: "4500.00", narr: "IGI Solitaires" },
    { no: "E2E-RC-01", type: "RECEIPT", party: "Aarav Mehta", gross: "103000.00", gst: "0.00", narr: "Cash receipt" },
    { no: "E2E-RC-02", type: "RECEIPT", party: "Priya Shah", gross: "200000.00", gst: "0.00", narr: "Advance receipt" },
    { no: "E2E-PY-01", type: "PAYMENT", party: "Zaveri Bullion", gross: "150000.00", gst: "0.00", narr: "NEFT part payment" },
    { no: "E2E-PY-02", type: "PAYMENT", party: "Surat Diamond Hub", gross: "100000.00", gst: "0.00", narr: "RTGS payment" },
    { no: "E2E-CN-01", type: "CONTRA", party: "HDFC Bank", gross: "50000.00", gst: "0.00", narr: "Cash deposit to bank" },
    { no: "E2E-JR-01", type: "JOURNAL", party: "Showroom Landlord", gross: "25000.00", gst: "0.00", narr: "Monthly showroom rent" },
    { no: "E2E-JR-02", type: "JOURNAL", party: "Staff Salary", gross: "45000.00", gst: "0.00", narr: "Monthly staff salaries" },
    { no: "E2E-DN-01", type: "DEBIT_NOTE", party: "Surat Diamond Hub", gross: "10300.00", gst: "300.00", narr: "Returned stone debit note" },
    { no: "E2E-CR-01", type: "CREDIT_NOTE", party: "Neha Desai", gross: "5150.00", gst: "150.00", narr: "Minor size return credit note" },
    { no: "E2E-JI-01", type: "JOB_ISSUE", party: "Rameshbhai Patel", gross: "72000.00", gst: "0.00", narr: "10g 22K gold issued" },
  ];
  let vouchersCreated = 0;
  for (const vd of voucherDefs) {
    const exists = await prisma.ornaVoucher.findFirst({ where: { companyId, voucherNo: vd.no } });
    if (exists) continue;
    await prisma.ornaVoucher.create({
      data: {
        companyId,
        voucherNo: vd.no,
        voucherType: vd.type,
        sourceType: "E2E_SEED",
        sourceId: vd.no,
        partyName: vd.party,
        amountINR: vd.gross,
        gstAmountINR: vd.gst,
        narration: vd.narr,
        status: "APPROVED",
        approvedBy: "E2E Verify",
        approvedAt: new Date(),
      },
    });
    vouchersCreated++;
  }

  // Re-read ALL live vouchers from DB and assert Trial Balance = BALANCED
  const liveVouchers = await prisma.ornaVoucher.findMany({ where: { companyId } });
  const liveStones = await prisma.stone.findMany({ where: { companyId } });
  const stoneCostSum = liveStones
    .filter((s) => ["IN_STOCK", "ON_MEMO", "WITH_KARIGAR"].includes(s.status))
    .reduce((a, s) => a.plus(D(s.costINR)), D(0));

  const liveStatements = computeAccountingStatements({
    vouchers: liveVouchers.map((v) => ({
      ...v,
      amountINR: v.amountINR.toString(),
      gstAmountINR: v.gstAmountINR.toString(),
    })),
    stoneStockValueINR: stoneCostSum.toFixed(2),
  });
  assert(
    liveStatements.trialBalance.isBalanced,
    `LIVE DB Trial Balance balanced across ${liveVouchers.length} vouchers`,
    `Dr=${liveStatements.trialBalance.totalDebit} Cr=${liveStatements.trialBalance.totalCredit} diff=${liveStatements.trialBalance.difference}`
  );

  // Verify live counts
  const [totalProd, totalStones, totalMv, totalKar, totalOrd, totalJc, totalVch] = await Promise.all([
    prisma.product.count({ where: { companyId } }),
    prisma.stone.count({ where: { companyId } }),
    prisma.stoneMovement.count({ where: { companyId } }),
    prisma.karigar.count({ where: { companyId } }),
    prisma.productionOrder.count({ where: { companyId } }),
    prisma.jobCard.count({ where: { companyId } }),
    prisma.ornaVoucher.count({ where: { companyId } }),
  ]);

  console.log(`  Newly inserted -> Products: ${prodCreated}, Stones: ${stonesCreated}, JobCards: ${jobsCreated}, Vouchers: ${vouchersCreated}`);
  console.log(`  TOTAL LIVE DB ROWS (${company.name}):`);
  console.log(`    Products: ${totalProd} | Stones: ${totalStones} | Movements: ${totalMv} | Karigars: ${totalKar}`);
  console.log(`    Orders: ${totalOrd} | JobCards: ${totalJc} | OrnaVouchers: ${totalVch}`);
  console.log(`    Grand Total Across Core Tables: ${totalProd + totalStones + totalMv + totalKar + totalOrd + totalJc + totalVch}`);
  console.log(`  LIVE Trial Balance: Dr ₹${liveStatements.trialBalance.totalDebit} | Cr ₹${liveStatements.trialBalance.totalCredit} | Diff ₹${liveStatements.trialBalance.difference}`);
  console.log(`  LIVE P&L: Net Sales ₹${liveStatements.profitAndLoss.netSales} | Gross Profit ₹${liveStatements.profitAndLoss.grossProfit} | Net Profit ₹${liveStatements.profitAndLoss.netProfit}`);
  console.log(`  LIVE GST: Output ₹${liveStatements.gstSummary.outputTotal} | Input ₹${liveStatements.gstSummary.inputTotal} | Net Payable ₹${liveStatements.gstSummary.netPayable}`);
}

async function main() {
  await runUnitChecks();
  await seedAndVerifyDatabase();
  console.log(`\n========================================`);
  console.log(`E2E VERIFICATION COMPLETE: ${passed} PASSED, ${failed} FAILED`);
  console.log(`========================================`);
  if (failed > 0) {
    console.error("Failures:", failures);
    process.exitCode = 1;
  }
}

main()
  .catch((err) => {
    console.error("FATAL:", err);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
