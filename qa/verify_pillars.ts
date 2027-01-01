import { runGoldIntelligenceAnalysis } from "../src/lib/gold-intelligence/engine";
import { detectIntentMultilingual } from "../src/lib/ai/intent-parser";
import { MIGRATION_TEMPLATES, validateMigrationCsv } from "../src/lib/migration/engine";

let passed = 0;
function check(name: string, cond: boolean, detail: string) {
  if (!cond) {
    console.error(`FAIL [${name}]: ${detail}`);
    process.exit(1);
  }
  passed++;
  console.log(`PASS [${passed}]: ${name} | ${detail}`);
}

// =========================================================================
// PILLAR 1: ORNA GOLD INTELLIGENCE
// =========================================================================
{
  const clean = runGoldIntelligenceAnalysis({
    referenceRate24k: "12000",
    varianceTolerancePct: "1.5",
    ledgerEntries: [
      { accountScope: "KARIGAR", karigarId: "k1", direction: "IN", grossWeightG: "10", fineWeightG: "9.1600" },
      { accountScope: "SHOWROOM_STOCK", karigarId: null, direction: "IN", grossWeightG: "20", fineWeightG: "18.3200" },
    ],
    karigars: [{ id: "k1", code: "KAR-001", name: "Dev Soni", goldBalanceFineG: "9.1600", wastageAllowancePct: "1.5" }],
    jobCards: [],
    invoicesWithReturns: [],
  });
  check("GoldIntel Clean Score", clean.healthScore === 100 && clean.totalFindings === 0, `score=${clean.healthScore}`);

  const dirty = runGoldIntelligenceAnalysis({
    referenceRate24k: "12000",
    varianceTolerancePct: "1.5",
    now: new Date("2027-01-10T00:00:00Z"),
    ledgerEntries: [
      { accountScope: "SHOWROOM_STOCK", karigarId: null, direction: "OUT", grossWeightG: "10", fineWeightG: "9.1600" },
      { accountScope: "KARIGAR", karigarId: "k1", direction: "IN", grossWeightG: "12", fineWeightG: "11.0000" },
    ],
    karigars: [{ id: "k1", code: "KAR-001", name: "Dev Soni", goldBalanceFineG: "10.0000", wastageAllowancePct: "1.5" }],
    jobCards: [
      {
        id: "j1", jobCardNo: "JC-001", karigarName: "Dev Soni", currentStage: "CASTING",
        issuedGoldG: "10.0000", issuedFineGoldG: "9.1600", returnedProductG: "9.5000",
        recoveredScrapG: "0.7000", remainingGoldG: "0", varianceFineG: "0.5000", purityPct: "91.6",
        dueDate: new Date("2027-01-01T00:00:00Z"),
      },
    ],
    invoicesWithReturns: [
      {
        id: "inv1", invoiceNo: "INV-001", grandTotal: "100000.00",
        returns: [
          { returnNo: "R1", refundAmount: "60000.00" },
          { returnNo: "R2", refundAmount: "50000.00" },
        ],
      },
    ],
  });
  const cats = new Set(dirty.findings.map((f) => f.category));
  check("GoldIntel Negative Scope", cats.has("NEGATIVE_SCOPE"), "flagged SHOWROOM_STOCK shortage");
  check("GoldIntel Balance Drift", cats.has("KARIGAR_BALANCE_DRIFT"), "flagged 1.0000g drift");
  check("GoldIntel Impossible Gain", cats.has("IMPOSSIBLE_WEIGHT_GAIN"), "flagged 10.2g > 10.0g");
  check("GoldIntel Excess Wastage", cats.has("EXCESS_WASTAGE"), "flagged 0.5000g variance");
  check("GoldIntel Overdue Custody", cats.has("OVERDUE_CUSTODY"), "flagged 9d overdue");
  check("GoldIntel Repeat Return", cats.has("REPEAT_SALES_RETURN"), "flagged ₹110k > ₹100k");
  check("GoldIntel Score Penalized", dirty.healthScore < 50, `score=${dirty.healthScore}`);
}

// =========================================================================
// PILLAR 2: ORNA AI WORKFORCE (EN / GU / HI / Roman Gujarati / Hinglish)
// =========================================================================
{
  const noop = (q: string) => ({ raw: q });
  const cases: Array<[string, string, (args: Record<string, unknown>) => boolean]> = [
    ["Show today's actual net profit.", "get_daily_business_report", () => true],
    ["આજે કેટલું સોનું વેચાયું?", "get_todays_sales", () => true],
    ["Aaje ketlu gold vechayu?", "get_todays_sales", () => true],
    ["આજે કેટલો ચોખ્ખો નફો થયો?", "get_daily_business_report", () => true],
    ["Kal kitna profit hua tha?", "get_daily_business_report", () => true],
    ["મારા બધા કારીગર પાસે કેટલું સોનું છે?", "get_karigar_gold_balance", () => true],
    ["Dev Soni pase ketlu fine gold baki che?", "get_karigar_gold_balance", (a) => String(a.karigarName).includes("Dev Soni")],
    ["आज कितने ग्राम सोने का नुकसान हुआ?", "audit_gold_loss_and_alert", () => true],
    ["Show gold leakage check", "audit_gold_loss_and_alert", () => true],
    ["Show customers with outstanding payments.", "find_customer_balance", () => true],
    ["Add customer QA-TEST 2712 Priya Desai, phone 0000002725, city Vadodara.", "create_customer", (a) => a.phone === "0000002725" && a.city === "Vadodara"],
    ["Show pending manufacturing orders.", "get_pending_production_orders", () => true],
    ["Which karigar is free?", "find_free_karigars_and_assign", () => true],
    ["Show all stock mismatches.", "check_movement_and_swaps", () => true],
    ["Find a 22K ring under ₹50000.", "search_products_under_budget", (a) => a.category === "Ring" && a.maxPrice === 50000],
    ["મારે 40000ની અંદર વીંટી જોઈએ છે.", "search_products_under_budget", (a) => a.category === "Ring" && a.maxPrice === 40000],
    ["मुझे 150000 रुपये के अंदर झुमके चाहिए.", "search_products_under_budget", (a) => a.category === "Earring" && a.maxPrice === 150000],
    ["Calculate price for 8g 22K bangle at ₹11670/g with ₹500/g making and 3% GST.", "smart_price_autofill", (a) => a.ratePerGram === 11670 && a.makingChargeVal === 500],
  ];

  for (const [prompt, expTool, argCheck] of cases) {
    const res = detectIntentMultilingual(prompt, noop);
    check(`AI Intent: ${prompt}`, res.toolName === expTool && argCheck(res.args), `tool=${res.toolName} args=${JSON.stringify(res.args)}`);
  }
}

// =========================================================================
// PILLAR 3: ORNA SMART MIGRATION
// =========================================================================
{
  for (const t of ["CUSTOMERS", "SUPPLIERS", "KARIGARS", "PRODUCTS"] as const) {
    const r = validateMigrationCsv(t, MIGRATION_TEMPLATES[t]);
    check(`Migration Template ${t}`, r.validCount > 0 && r.rejectedCount === 0, `valid=${r.validCount}, fine=${r.totalFineWeightG}, inr=${r.totalBalanceInr}`);
  }

  const badProdCsv = [
    "code,name,category,purity_label,gross_weight_g,net_weight_g,qty,making_charge_val",
    'GOOD-1,"Ring, Bridal Floral",Ring,22K (916),10.0000,9.0000,2,500.00',
    "BAD-PUR,Unknown Alloy,Ring,10K (UNKNOWN),5.0000,5.0000,1,200.00",
    "BAD-WT,Impossible Weight,Ring,22K (916),4.0000,5.0000,1,200.00",
    "GOOD-1,Duplicate SKU,Ring,22K (916),5.0000,5.0000,1,200.00",
  ].join("\n");
  const badRes = validateMigrationCsv("PRODUCTS", badProdCsv);
  check("Migration Quarantine Rejections", badRes.validCount === 1 && badRes.rejectedCount === 3, `valid=${badRes.validCount}, rejected=${badRes.rejectedCount}`);
  check("Migration Exact Fine Gold", badRes.totalFineWeightG === "16.4880", `fine=${badRes.totalFineWeightG} (18g * 0.916)`);
}

console.log(`\nALL ${passed} ORNA PILLAR ASSERTIONS PASSED!`);
