import { NextResponse } from "next/server";
import Decimal from "decimal.js";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";
import { calculateJewelleryPrice } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const now = Date.now();

  const [autoRates, products] = await Promise.all([
    getOrAutoRefreshLiveRates(companyId),
    prisma.product.findMany({
      where: { companyId, stockQty: { gt: 0 } },
      include: { _count: { select: { saleItems: true } } },
      orderBy: { createdAt: "asc" },
    }),
  ]);

  const buckets: Record<string, { count: number; weightG: Decimal; valueINR: Decimal }> = {
    "0-30": { count: 0, weightG: new Decimal(0), valueINR: new Decimal(0) },
    "31-60": { count: 0, weightG: new Decimal(0), valueINR: new Decimal(0) },
    "61-90": { count: 0, weightG: new Decimal(0), valueINR: new Decimal(0) },
    "91-180": { count: 0, weightG: new Decimal(0), valueINR: new Decimal(0) },
    "181-365": { count: 0, weightG: new Decimal(0), valueINR: new Decimal(0) },
    "365+": { count: 0, weightG: new Decimal(0), valueINR: new Decimal(0) },
  };

  const items = products.map((p) => {
    const ageDays = Math.max(0, Math.floor((now - new Date(p.createdAt).getTime()) / 86400000));
    const bucketKey =
      ageDays <= 30
        ? "0-30"
        : ageDays <= 60
          ? "31-60"
          : ageDays <= 90
            ? "61-90"
            : ageDays <= 180
              ? "91-180"
              : ageDays <= 365
                ? "181-365"
                : "365+";

    const rate =
      autoRates.ratesMap[p.purityLabel] ??
      autoRates.ratesMap["22K (916)"] ??
      autoRates.ratesMap["24K (999)"] ??
      0;

    const calc = calculateJewelleryPrice({
      netWeightG: p.netWeightG.toString(),
      ratePerGram: rate,
      makingChargeType: p.makingChargeType,
      makingChargeVal: p.makingChargeVal.toString(),
      stoneCharges: p.stoneCharges.toString(),
      gstPct: 3,
    });

    const totalVal = new Decimal(calc.totalAmount).mul(p.stockQty);
    const totalWt = new Decimal(p.netWeightG.toString()).mul(p.stockQty);

    buckets[bucketKey].count += p.stockQty;
    buckets[bucketKey].weightG = buckets[bucketKey].weightG.plus(totalWt);
    buckets[bucketKey].valueINR = buckets[bucketKey].valueINR.plus(totalVal);

    const recommendation =
      ageDays > 180
        ? "Remanufacture into lightweight design or apply owner-approved discount"
        : ageDays > 90
          ? "Change display tray, review making charge & share on WhatsApp"
          : ageDays > 60
            ? "Move to front display counter & bundle with seasonal offer"
            : "Retain in active display";

    return {
      id: p.id,
      code: p.code,
      name: p.name,
      category: p.category,
      purityLabel: p.purityLabel,
      locationTray: p.locationTray || "Main Counter",
      stockQty: p.stockQty,
      ageDays,
      bucket: bucketKey,
      netWeightG: totalWt.toFixed(3),
      estimatedValueINR: totalVal.toDecimalPlaces(2).toFixed(2),
      salesCount: p._count.saleItems,
      recommendation,
    };
  });

  const deadStockItems = items.filter((i) => i.ageDays > 90).sort((a, b) => Number(b.estimatedValueINR) - Number(a.estimatedValueINR));
  const tiedUpINR = deadStockItems.reduce((s, i) => s.plus(i.estimatedValueINR), new Decimal(0));
  const tiedUpGrams = deadStockItems.reduce((s, i) => s.plus(i.netWeightG), new Decimal(0));

  return NextResponse.json({
    totalProducts: items.length,
    deadStockCount: deadStockItems.length,
    tiedUpCapitalINR: tiedUpINR.toDecimalPlaces(2).toFixed(2),
    tiedUpWeightG: tiedUpGrams.toFixed(3),
    buckets: Object.entries(buckets).map(([range, v]) => ({
      range,
      count: v.count,
      weightG: v.weightG.toFixed(3),
      valueINR: v.valueINR.toDecimalPlaces(2).toFixed(2),
    })),
    items: items.sort((a, b) => b.ageDays - a.ageDays).slice(0, 100),
  });
}
