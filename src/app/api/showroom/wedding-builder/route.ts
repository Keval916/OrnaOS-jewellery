import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateJewelleryPrice } from "@/lib/decimal";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";

const schema = z.object({
  totalBudget: z.number().min(10000).max(100000000),
  purityLabel: z.string().optional(),
  categories: z
    .array(
      z.object({
        category: z.string(),
        label: z.string(),
        pct: z.number().min(1).max(100),
      }),
    )
    .optional(),
});

const DEFAULT_ALLOCATIONS = [
  { category: "Necklace", label: "Bridal Necklace", pct: 40 },
  { category: "Bangle", label: "Bangles", pct: 24 },
  { category: "Mangalsutra", label: "Mangalsutra", pct: 16 },
  { category: "Earring", label: "Earrings", pct: 10 },
  { category: "Ring", label: "Rings", pct: 10 },
];

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid wedding budget payload" }, { status: 400 });
  }

  const { totalBudget, purityLabel } = parsed.data;
  const allocations = parsed.data.categories?.length ? parsed.data.categories : DEFAULT_ALLOCATIONS;
  const totalPct = allocations.reduce((a, b) => a + b.pct, 0) || 100;
  const companyId = session.user.companyId;

  const [company, autoRates, products] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { defaultGstPct: true } }),
    getOrAutoRefreshLiveRates(companyId),
    prisma.product.findMany({
      where: { companyId, stockQty: { gt: 0 } },
      include: { images: { select: { filePath: true }, take: 1 } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const gstPct = Number(company?.defaultGstPct ?? 3);

  const priced = products
    .filter((p) => !purityLabel || p.purityLabel === purityLabel)
    .map((p) => {
      const ratePerGram =
        autoRates.ratesMap[p.purityLabel] ??
        autoRates.ratesMap["22K (916)"] ??
        autoRates.ratesMap["24K (999)"] ??
        0;
      const calc = calculateJewelleryPrice({
        netWeightG: p.netWeightG.toString(),
        ratePerGram,
        makingChargeType: p.makingChargeType,
        makingChargeVal: p.makingChargeVal.toString(),
        stoneCharges: p.stoneCharges.toString(),
        gstPct,
      });
      return {
        id: p.id,
        code: p.code,
        name: p.name,
        category: p.category,
        purityLabel: p.purityLabel,
        netWeightG: p.netWeightG.toString(),
        locationTray: p.locationTray || "Main Display Counter",
        imageUrl: p.images[0]?.filePath || null,
        estimatedTotal: Number(calc.totalAmount),
        taxableAmount: calc.taxableAmount,
        gstAmount: calc.gstAmount,
        makingCharge: calc.makingCharge,
      };
    });

  const usedIds = new Set<string>();
  const matchesSlotCategory = (productCategory: string, slotCategory: string) => {
    const p = productCategory.toLowerCase().trim();
    const s = slotCategory.toLowerCase().trim();
    if (p === s) return true;
    // Strict word-boundary match so "earring" NEVER matches "ring"!!
    const rx = new RegExp(`(?<!ear)(?<!toe)\\b${s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}s?\\b`, "i");
    return rx.test(p);
  };
  const slots = allocations.map((alloc) => {
    const targetAllocation = Math.round((totalBudget * alloc.pct) / totalPct);
    const matches = priced
      .filter((p) => matchesSlotCategory(p.category, alloc.category))
      .sort((a, b) => Math.abs(a.estimatedTotal - targetAllocation) - Math.abs(b.estimatedTotal - targetAllocation));

    // Strict category honesty & NO duplicate SKUs across slots!
    const available = matches.filter((p) => !usedIds.has(p.id));
    const withinBudget = available.filter((p) => p.estimatedTotal <= targetAllocation * 1.15);
    const recommended = withinBudget[0] ?? available[0] ?? null;
    if (recommended) usedIds.add(recommended.id);

    const options = (withinBudget.length > 0 ? withinBudget : available).slice(0, 6);

    return {
      category: alloc.category,
      label: alloc.label,
      pct: alloc.pct,
      targetAllocation,
      recommended,
      options,
      exactCategoryFound: available.length > 0,
    };
  });

  const packageTotal = Number(
    slots.reduce((sum, s) => sum + (s.recommended?.estimatedTotal ?? 0), 0).toFixed(2),
  );

  return NextResponse.json({
    totalBudget,
    gstPct,
    slots,
    packageTotal,
    remainingBudget: Number((totalBudget - packageTotal).toFixed(2)),
    withinBudget: packageTotal <= totalBudget,
  });
}
