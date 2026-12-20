import { D, type NumericInput } from "@/lib/decimal";

export interface ProfitSimulatorInput {
  metalOwnership: "COMPANY_OWNED" | "CUSTOMER_OWNED";
  quantity: number;
  targetNetWeightG: NumericInput;
  purityPct: NumericInput;
  goldRate24kPerGram: NumericInput;
  stoneWeightG?: NumericInput;
  stoneCostPerPiece?: NumericInput;
  labourChargeType: "PER_GRAM" | "PER_PIECE" | "FIXED";
  labourChargeVal: NumericInput;
  expectedWastagePct: NumericInput;
  expectedRecoveryPct: NumericInput;
  additionalExpensesPerPiece?: NumericInput;
  quotedMakingChargePerGram: NumericInput;
  quotedStoneChargePerPiece?: NumericInput;
  gstPct?: NumericInput;
}

export interface ProfitSimulatorResult {
  metalOwnership: "COMPANY_OWNED" | "CUSTOMER_OWNED";
  totalNetWeightG: string;
  totalFineMetalG: string;
  effectiveGoldRatePerGram: string;
  metalCostINR: string;
  expectedLossFineG: string;
  expectedLossCostINR: string;
  recoveryFineG: string;
  recoveryValueINR: string;
  stoneCostINR: string;
  labourCostINR: string;
  additionalExpensesINR: string;
  totalManufacturingCostINR: string;
  makingRevenueINR: string;
  stoneRevenueINR: string;
  metalRevenueINR: string;
  totalRevenueExGstINR: string;
  gstAmountINR: string;
  totalCustomerQuoteINR: string;
  estimatedContributionINR: string;
  contributionMarginPct: string;
  assumptions: string[];
}

export function simulateOrderProfitability(input: ProfitSimulatorInput): ProfitSimulatorResult {
  const qty = Math.max(1, Math.floor(Number(input.quantity) || 1));
  const netWtPerPc = D(input.targetNetWeightG);
  const purityPct = D(input.purityPct);
  const rate24k = D(input.goldRate24kPerGram);
  const effectiveRate = rate24k.mul(purityPct).div(100);

  const totalNetWeightG = netWtPerPc.mul(qty);
  const totalFineMetalG = totalNetWeightG.mul(purityPct).div(100);

  const wastagePct = D(input.expectedWastagePct);
  const recoveryPct = D(input.expectedRecoveryPct);
  const expectedLossFineG = totalFineMetalG.mul(wastagePct).div(100);
  const recoveryFineG = expectedLossFineG.mul(recoveryPct).div(100);
  const netLossFineG = expectedLossFineG.minus(recoveryFineG);

  const expectedLossCostINR = expectedLossFineG.mul(rate24k);
  const recoveryValueINR = recoveryFineG.mul(rate24k);
  const netLossCostINR = netLossFineG.mul(rate24k);

  const metalCostINR =
    input.metalOwnership === "COMPANY_OWNED" ? totalFineMetalG.mul(rate24k) : D(0);

  const stoneCostINR = D(input.stoneCostPerPiece ?? 0).mul(qty);
  const additionalExpensesINR = D(input.additionalExpensesPerPiece ?? 0).mul(qty);

  let labourCostINR = D(0);
  if (input.labourChargeType === "PER_GRAM") {
    labourCostINR = totalNetWeightG.mul(D(input.labourChargeVal));
  } else if (input.labourChargeType === "PER_PIECE") {
    labourCostINR = D(input.labourChargeVal).mul(qty);
  } else {
    labourCostINR = D(input.labourChargeVal);
  }

  const totalManufacturingCostINR = metalCostINR
    .plus(netLossCostINR)
    .plus(stoneCostINR)
    .plus(labourCostINR)
    .plus(additionalExpensesINR);

  const makingRevenueINR = totalNetWeightG.mul(D(input.quotedMakingChargePerGram));
  const stoneRevenueINR = D(input.quotedStoneChargePerPiece ?? 0).mul(qty);
  const metalRevenueINR =
    input.metalOwnership === "COMPANY_OWNED" ? totalFineMetalG.mul(rate24k) : D(0);

  const totalRevenueExGstINR = metalRevenueINR.plus(makingRevenueINR).plus(stoneRevenueINR);
  const gstPct = D(input.gstPct ?? 3);
  const gstAmountINR = totalRevenueExGstINR.mul(gstPct).div(100);
  const totalCustomerQuoteINR = totalRevenueExGstINR.plus(gstAmountINR);

  const estimatedContributionINR = totalRevenueExGstINR.minus(totalManufacturingCostINR);
  const contributionMarginPct = totalRevenueExGstINR.gt(0)
    ? estimatedContributionINR.div(totalRevenueExGstINR).mul(100)
    : D(0);

  return {
    metalOwnership: input.metalOwnership,
    totalNetWeightG: totalNetWeightG.toFixed(4),
    totalFineMetalG: totalFineMetalG.toFixed(4),
    effectiveGoldRatePerGram: effectiveRate.toFixed(2),
    metalCostINR: metalCostINR.toFixed(2),
    expectedLossFineG: expectedLossFineG.toFixed(4),
    expectedLossCostINR: expectedLossCostINR.toFixed(2),
    recoveryFineG: recoveryFineG.toFixed(4),
    recoveryValueINR: recoveryValueINR.toFixed(2),
    stoneCostINR: stoneCostINR.toFixed(2),
    labourCostINR: labourCostINR.toFixed(2),
    additionalExpensesINR: additionalExpensesINR.toFixed(2),
    totalManufacturingCostINR: totalManufacturingCostINR.toFixed(2),
    makingRevenueINR: makingRevenueINR.toFixed(2),
    stoneRevenueINR: stoneRevenueINR.toFixed(2),
    metalRevenueINR: metalRevenueINR.toFixed(2),
    totalRevenueExGstINR: totalRevenueExGstINR.toFixed(2),
    gstAmountINR: gstAmountINR.toFixed(2),
    totalCustomerQuoteINR: totalCustomerQuoteINR.toFixed(2),
    estimatedContributionINR: estimatedContributionINR.toFixed(2),
    contributionMarginPct: contributionMarginPct.toFixed(2),
    assumptions: [
      `Scenario: ${input.metalOwnership === "COMPANY_OWNED" ? "Company-owned gold" : "Customer-supplied gold (pass-through)"}`,
      `Purity normalized at ${purityPct.toFixed(2)}% using 24K reference rate ₹${rate24k.toFixed(2)}/g`,
      `Expected process loss ${wastagePct.toFixed(2)}% with ${recoveryPct.toFixed(1)}% dust/scrap recovery assumption`,
      `GST modeled at ${gstPct.toFixed(2)}% on revenue excluding GST (verify applicable tax rules before invoicing)`,
      "Deterministic estimate only — commercial order acceptance requires authorized owner/manager review.",
    ],
  };
}
