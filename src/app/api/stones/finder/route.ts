import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

/**
 * Customer Stone Finder API:
 * - Strictly returns ONLY available IN_STOCK stones (never memo, with-karigar, sold, or lost).
 * - Automatically ignores expired 2-hour holds.
 * - Returns closest alternatives if exact filters yield zero results.
 */
export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "INVENTORY") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Stone Finder access denied" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  const shape = (searchParams.get("shape") || "").trim();
  const colour = (searchParams.get("colour") || "").trim();
  const clarity = (searchParams.get("clarity") || "").trim();
  const designStyle = (searchParams.get("style") || "").trim();
  const minCarat = searchParams.get("minCarat") ? Number(searchParams.get("minCarat")) : null;
  const maxCarat = searchParams.get("maxCarat") ? Number(searchParams.get("maxCarat")) : null;
  const minPrice = searchParams.get("minPrice") ? Number(searchParams.get("minPrice")) : null;
  const maxPrice = searchParams.get("maxPrice") ? Number(searchParams.get("maxPrice")) : null;
  const companyId = session.user.companyId;
  const now = new Date();

  const available = await prisma.stone.findMany({
    where: {
      companyId,
      status: "IN_STOCK",
    },
    orderBy: { sellingPriceINR: "asc" },
  });

  const exactMatches = available.filter((s) => {
    if (q) {
      const ql = q.toLowerCase();
      const hit =
        s.stockNo.toLowerCase().includes(ql) ||
        (s.certificateNo || "").toLowerCase().includes(ql) ||
        s.shape.toLowerCase().includes(ql) ||
        (s.lab || "").toLowerCase().includes(ql);
      if (!hit) return false;
    }
    if (shape && s.shape.toLowerCase() !== shape.toLowerCase()) return false;
    if (colour && (s.colour || "").toLowerCase() !== colour.toLowerCase()) return false;
    if (clarity && (s.clarity || "").toLowerCase() !== clarity.toLowerCase()) return false;
    if (designStyle && !s.designStyles.some((ds) => ds.toLowerCase().includes(designStyle.toLowerCase()))) return false;
    const ct = Number(s.carat);
    if (minCarat !== null && ct < minCarat) return false;
    if (maxCarat !== null && ct > maxCarat) return false;
    const price = Number(s.sellingPriceINR);
    if (minPrice !== null && price < minPrice) return false;
    if (maxPrice !== null && price > maxPrice) return false;
    return true;
  });

  // If no exact match, rank closest available IN_STOCK alternatives by shape & carat proximity
  let alternatives: typeof available = [];
  if (exactMatches.length === 0 && available.length > 0) {
    const targetCarat = minCarat ?? maxCarat ?? 1;
    alternatives = [...available]
      .sort((a, b) => {
        const aShapeBonus = shape && a.shape.toLowerCase() === shape.toLowerCase() ? -10 : 0;
        const bShapeBonus = shape && b.shape.toLowerCase() === shape.toLowerCase() ? -10 : 0;
        return aShapeBonus + Math.abs(Number(a.carat) - targetCarat) - (bShapeBonus + Math.abs(Number(b.carat) - targetCarat));
      })
      .slice(0, 6);
  }

  const decorate = (s: (typeof available)[number]) => {
    const activeHold = Boolean(s.holdExpiresAt && s.holdExpiresAt > now);
    return {
      ...s,
      carat: D(s.carat).toFixed(4),
      costINR: D(s.costINR).toFixed(2),
      sellingPriceINR: D(s.sellingPriceINR).toFixed(2),
      isOnHold: activeHold,
      holdRemainingMinutes: activeHold && s.holdExpiresAt ? Math.max(0, Math.ceil((s.holdExpiresAt.getTime() - now.getTime()) / 60000)) : 0,
    };
  };

  return NextResponse.json({
    matches: exactMatches.map(decorate),
    alternatives: alternatives.map(decorate),
    totalAvailableCount: available.length,
  });
}

const holdSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("HOLD_2H"),
    stoneId: z.string().min(1),
    customerName: z.string().min(2).max(120),
    customerPhone: z.string().min(8).max(20),
    consentGiven: z.boolean().refine((v) => v === true, "Customer consent is required before sharing certificate details."),
  }),
  z.object({
    action: z.literal("RELEASE_HOLD"),
    stoneId: z.string().min(1),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = holdSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;
  const stone = await prisma.stone.findFirst({ where: { id: d.stoneId, companyId } });
  if (!stone) return NextResponse.json({ error: "Stone not found" }, { status: 404 });

  if (d.action === "HOLD_2H") {
    if (stone.status !== "IN_STOCK") {
      return NextResponse.json({ error: "Only available IN_STOCK stones can be placed on hold." }, { status: 400 });
    }
    const expiresAt = new Date(Date.now() + 2 * 60 * 60 * 1000);
    const updated = await prisma.stone.update({
      where: { id: stone.id },
      data: {
        holdCustomerName: d.customerName,
        holdCustomerPhone: d.customerPhone,
        holdExpiresAt: expiresAt,
        holdConsentGiven: true,
      },
    });
    return NextResponse.json({ ok: true, stone: updated, holdExpiresAt: expiresAt.toISOString() });
  }

  const updated = await prisma.stone.update({
    where: { id: stone.id },
    data: { holdCustomerName: null, holdCustomerPhone: null, holdExpiresAt: null, holdConsentGiven: false },
  });
  return NextResponse.json({ ok: true, stone: updated });
}
