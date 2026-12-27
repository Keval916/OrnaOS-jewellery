import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { calculateJewelleryPrice } from "@/lib/decimal";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";

const requestSchema = z.object({
  query: z.string().max(400).optional(),
  budgetMax: z.number().positive().optional(),
  category: z.string().max(60).optional(),
  purityLabel: z.string().max(40).optional(),
  gstPct: z.number().min(0).max(28).optional(),
});

const CATEGORY_ALIASES: Array<{ category: string; keywords: string[] }> = [
  { category: "Mangalsutra", keywords: ["mangalsutra", "mangal sutra", "મંગળસૂત્ર", "મંગલસૂત્ર", "मंगलसूत्र"] },
  { category: "Bridal Set", keywords: ["bridal set", "wedding set", "dulhan set", "લગ્ન સેટ", "બ્રાઈડલ સેટ", "दुल्हन सेट", "ब्राइडल सेट"] },
  { category: "Necklace", keywords: ["necklace", "choker", "haram", "haar", "rani haar", "har", "હાર", "નેકલેસ", "ચોકર", "हार", "नेकलेस", "चोकर"] },
  { category: "Bracelet", keywords: ["bracelet", "bracelets", "બ્રેસલેટ", "ब्रेसलेट"] },
  { category: "Bangle", keywords: ["bangle", "bangles", "chudi", "chuda", "kangan", "kada", "bangdi", "બંગડી", "બંગડીઓ", "કડા", "કંગન", "चूड़ी", "चूड़ियाँ", "कड़ा", "कंगन"] },
  { category: "Earring", keywords: ["earring", "earrings", "jhumka", "jhumke", "jhumki", "stud", "studs", "bali", "tops", "butti", "બુટ્ટી", "ઝુમકા", "ઝુમકી", "ઝુમખાં", "ઇયરરિંગ", "इयररिंग", "झुमका", "झुमके", "झुमकों", "झुमकी", "बाली", "बालियां", "बालियाँ", "टॉप्स"] },
  { category: "Ring", keywords: ["ring", "rings", "solitaire", "anguthi", "vinti", "વીંટી", "વિંટી", "અંગૂઠી", "રિંગ", "रिंग", "अंगूठी", "अंगूठियां", "अंगूठियाँ"] },
  { category: "Chain", keywords: ["chain", "chains", "ચેઇન", "ચેન", "चेन"] },
  { category: "Pendant", keywords: ["pendant", "pendants", "locket", "પેન્ડન્ટ", "લોકેટ", "पेंडेंट", "लॉकेट"] },
  { category: "Anklet", keywords: ["anklet", "anklets", "payal", "pajeb", "ઝાંઝર", "પાયલ", "पायल", "पाजेब"] },
  { category: "Nose Pin", keywords: ["nose pin", "nosepin", "nath", "nathni", "નથ", "નથણી", "નોઝપિન", "नथ", "नथनी", "नोज पिन"] },
  { category: "Maang Tikka", keywords: ["maang tikka", "tikka", "mangtika", "ટીકો", "માંગ ટીકા", "टीका", "मांग टीका"] },
  { category: "Toe Ring", keywords: ["toe ring", "vichhiya", "bichhiya", "વિંછિયા", "बिछिया"] },
  { category: "Coin", keywords: ["coin", "coins", "sikka", "gold bar", "biscuit", "સિક્કો", "સિક્કા", "બિસ્કિટ", "सिक्का", "सिक्के", "बिस्किट"] },
];

function parseNaturalQuery(raw: string): {
  budgetMax: number | null;
  category: string | null;
  purityLabel: string | null;
  genderHint: "LADIES" | "GENTS" | "KIDS" | null;
} {
  const text = raw.toLowerCase().trim();

  // Extract budget (strip karat tokens like 22k/18k/24k/14k FIRST so "22k" is never misread as ₹22,000!)
  const budgetText = text.replace(/\b(?:24|22|18|14)\s*k\b/gi, " ").replace(/,/g, "").replace(/₹/g, " ");
  let budgetMax: number | null = null;
  const lakhMatch = budgetText.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|lakhs|લાખ|लाख)/i);
  const kMatch = budgetText.match(/(\d+(?:\.\d+)?)\s*(?:k|hazar|hazaar|thousand|હજાર|हजार|हज़ार)\b/i);
  if (lakhMatch) {
    budgetMax = Math.round(Number(lakhMatch[1]) * 100000);
  } else if (kMatch) {
    budgetMax = Math.round(Number(kMatch[1]) * 1000);
  } else {
    const nums = Array.from(budgetText.matchAll(/\b(\d{4,8})\b/g)).map((m) => Number(m[1]));
    if (nums.length > 0) budgetMax = nums[0];
  }

  let category: string | null = null;
  for (const item of CATEGORY_ALIASES) {
    if (item.keywords.some((kw) => text.includes(kw))) {
      category = item.category;
      break;
    }
  }

  let purityLabel: string | null = null;
  if (/\b24\s*k\b|999/.test(text)) purityLabel = "24K (999)";
  else if (/\b22\s*k\b|916/.test(text)) purityLabel = "22K (916)";
  else if (/\b18\s*k\b|750/.test(text)) purityLabel = "18K (750)";
  else if (/\b14\s*k\b|585/.test(text)) purityLabel = "14K (585)";
  else if (/silver|ચાંદી|चांदी/.test(text)) purityLabel = "Silver 999";

  let genderHint: "LADIES" | "GENTS" | "KIDS" | null = null;
  if (/gents|mens|men's|man|boy|જેન્ટ્સ|પુરુષ|जेंट्स|पुरुष/.test(text)) genderHint = "GENTS";
  else if (/ladies|women|woman|female|લેડીઝ|મહિલા|लेडीज़|महिला/.test(text)) genderHint = "LADIES";
  else if (/kids|baby|child|બાળ|બેબી|बच्चे|बेबी/.test(text)) genderHint = "KIDS";

  return { budgetMax, category, purityLabel, genderHint };
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }

  const parsed = requestSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
  }

  const companyId = session.user.companyId;
  const fromQuery = parseNaturalQuery(parsed.data.query || "");
  const budgetMax = parsed.data.budgetMax ?? fromQuery.budgetMax ?? 100000;
  const category = parsed.data.category || fromQuery.category || null;
  const purityLabel = parsed.data.purityLabel || fromQuery.purityLabel || null;

  const [company, autoRates, products] = await Promise.all([
    prisma.company.findUnique({ where: { id: companyId }, select: { defaultGstPct: true } }),
    getOrAutoRefreshLiveRates(companyId),
    prisma.product.findMany({
      where: { companyId, stockQty: { gt: 0 } },
      include: { images: { select: { filePath: true }, take: 1 } },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  const gstPct = parsed.data.gstPct ?? Number(company?.defaultGstPct ?? 3);

  const priced = products.map((p) => {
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

    const total = Number(calc.totalAmount);
    // Customer-safe payload: NEVER exposes internal cost or profit margin
    return {
      id: p.id,
      code: p.code,
      barcodeValue: p.barcodeValue,
      name: p.name,
      category: p.category,
      purityLabel: p.purityLabel,
      grossWeightG: p.grossWeightG.toString(),
      stoneWeightG: p.stoneWeightG.toString(),
      netWeightG: p.netWeightG.toString(),
      stockQty: p.stockQty,
      locationTray: p.locationTray || "Main Display Counter",
      imageUrl: p.images[0]?.filePath || null,
      liveRatePerGram: ratePerGram,
      metalValue: calc.metalValue,
      makingCharge: calc.makingCharge,
      stoneCharge: calc.stoneCharge,
      taxableAmount: calc.taxableAmount,
      gstAmount: calc.gstAmount,
      gstPct,
      estimatedTotal: calc.totalAmount,
      estimatedTotalNum: total,
      budgetRemaining: Number((budgetMax - total).toFixed(2)),
    };
  });

  const catKeywords = category
    ? (CATEGORY_ALIASES.find((c) => c.category.toLowerCase() === category.toLowerCase())?.keywords ?? [category.toLowerCase()])
    : [];

  const itemMatchesCategory = (pCat: string, pName: string) => {
    if (!category) return true;
    const lcCat = pCat.toLowerCase();
    const lcName = pName.toLowerCase();
    if (lcCat === category.toLowerCase() || new RegExp(`\\b${category.toLowerCase()}\\b`, "i").test(lcCat)) return true;
    // Prevent "Earring" matching "Ring" substring! Use word boundary for short English keywords.
    return catKeywords.some((kw) => {
      if (kw.length <= 4 && /^[a-z]+$/.test(kw)) {
        return new RegExp(`\\b${kw}\\b`, "i").test(lcCat) || new RegExp(`\\b${kw}\\b`, "i").test(lcName);
      }
      return lcCat.includes(kw) || lcName.includes(kw);
    });
  };

  const genderHint = fromQuery.genderHint;
  const itemMatchesGender = (pName: string) => {
    if (!genderHint) return true;
    const lc = pName.toLowerCase();
    if (genderHint === "GENTS") return /gents|men|male|boy/.test(lc);
    if (genderHint === "LADIES") return /ladies|women|female|bridal/.test(lc) || !/gents|men's|mens|kids|baby/.test(lc);
    if (genderHint === "KIDS") return /kids|baby|child/.test(lc);
    return true;
  };

  const purityMatch = (pPur: string) => !purityLabel || pPur === purityLabel;

  const exactMatches = priced
    .filter(
      (p) =>
        itemMatchesCategory(p.category, p.name) &&
        itemMatchesGender(p.name) &&
        purityMatch(p.purityLabel) &&
        p.estimatedTotalNum <= budgetMax,
    )
    .sort((a, b) => b.estimatedTotalNum - a.estimatedTotalNum);

  // Strict category honesty: if the user asked for ANY specific category,
  // NEVER return unrelated categories. Only return general items if NO category was requested.
  const alternatives = category
    ? []
    : priced
        .filter((p) => itemMatchesGender(p.name) && p.estimatedTotalNum <= budgetMax && !exactMatches.some((m) => m.id === p.id))
        .sort((a, b) => b.estimatedTotalNum - a.estimatedTotalNum)
        .slice(0, 8);

  const slightlyAbove = priced
    .filter(
      (p) =>
        itemMatchesCategory(p.category, p.name) &&
        itemMatchesGender(p.name) &&
        purityMatch(p.purityLabel) &&
        p.estimatedTotalNum > budgetMax &&
        p.estimatedTotalNum <= budgetMax * 1.25,
    )
    .sort((a, b) => a.estimatedTotalNum - b.estimatedTotalNum)
    .slice(0, 4);

  const sameCategoryCount = category
    ? priced.filter((p) => itemMatchesCategory(p.category, p.name) && itemMatchesGender(p.name)).length
    : priced.length;

  const statusMessage =
    exactMatches.length > 0
      ? `Found ${exactMatches.length} ${category || "jewellery"} item(s) within ₹${budgetMax.toLocaleString("en-IN")}.`
      : sameCategoryCount === 0
        ? `No ${category} stock available right now.`
        : `No ${category} available under ₹${budgetMax.toLocaleString("en-IN")} (${sameCategoryCount} higher-priced ${category} item(s) in stock).`;

  return NextResponse.json({
    parsedIntent: {
      rawQuery: parsed.data.query || "",
      budgetMax,
      category,
      purityLabel,
      gstPct,
    },
    stockStatus: exactMatches.length > 0 ? "MATCHED" : "OUT_OF_STOCK",
    statusMessage,
    ratesMap: autoRates.ratesMap,
    exactMatches,
    alternatives,
    slightlyAbove,
    totalInStockChecked: priced.length,
  });
}
