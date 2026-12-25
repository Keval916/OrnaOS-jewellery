import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

/**
 * Customer Stone Finder API — strictly reads AVAILABLE stones from the canonical Stone table.
 */
export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "INVENTORY") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Stone Finder access denied" }, { status: 403 });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();
  const shape = (searchParams.get("shape") || "").trim().toLowerCase();
  const colour = (searchParams.get("colour") || "").trim().toLowerCase();
  const clarity = (searchParams.get("clarity") || "").trim().toLowerCase();
  const minCarat = searchParams.get("minCarat") ? Number(searchParams.get("minCarat")) : null;
  const maxCarat = searchParams.get("maxCarat") ? Number(searchParams.get("maxCarat")) : null;
  const minPrice = searchParams.get("minPrice") ? Number(searchParams.get("minPrice")) : null;
  const maxPrice = searchParams.get("maxPrice") ? Number(searchParams.get("maxPrice")) : null;

  const available = await prisma.stone.findMany({
    where: {
      companyId: session.user.companyId,
      currentStatus: "AVAILABLE",
    },
    orderBy: { costInr: "asc" },
  });

  const exactMatches = available.filter((s) => {
    if (q) {
      const hit =
        s.stoneNo.toLowerCase().includes(q) ||
        (s.certificateNo || "").toLowerCase().includes(q) ||
        (s.shape || "").toLowerCase().includes(q) ||
        (s.labName || "").toLowerCase().includes(q);
      if (!hit) return false;
    }
    if (shape && (s.shape || "").toLowerCase() !== shape) return false;
    if (colour && (s.colorGrade || "").toLowerCase() !== colour) return false;
    if (clarity && (s.clarityGrade || "").toLowerCase() !== clarity) return false;
    const ct = Number(s.carat);
    if (minCarat !== null && ct < minCarat) return false;
    if (maxCarat !== null && ct > maxCarat) return false;
    const price = Number(s.costInr);
    if (minPrice !== null && price < minPrice) return false;
    if (maxPrice !== null && price > maxPrice) return false;
    return true;
  });

  let alternatives: typeof available = [];
  if (exactMatches.length === 0 && available.length > 0) {
    const targetCarat = minCarat ?? maxCarat ?? 1;
    alternatives = [...available]
      .sort((a, b) => Math.abs(Number(a.carat) - targetCarat) - Math.abs(Number(b.carat) - targetCarat))
      .slice(0, 6);
  }

  const mapStone = (s: (typeof available)[number]) => ({
    id: s.id,
    stockNo: s.stoneNo,
    certificateNo: s.certificateNo,
    lab: s.labName,
    stoneType: s.stoneType,
    shape: s.shape || "Round",
    carat: D(s.carat).toFixed(4),
    colour: s.colorGrade,
    clarity: s.clarityGrade,
    cut: s.cutGrade,
    designStyles: [] as string[],
    costINR: D(s.costInr).toFixed(2),
    sellingPriceINR: D(s.costInr).toFixed(2),
    isOnHold: false,
    holdCustomerName: null,
    holdCustomerPhone: null,
    holdRemainingMinutes: 0,
  });

  return NextResponse.json({
    matches: exactMatches.map(mapStone),
    alternatives: alternatives.map(mapStone),
    totalAvailableCount: available.length,
  });
}

export async function POST() {
  return NextResponse.json(
    { error: "Stone holds are managed through /showroom/stone-store & approval memos." },
    { status: 410 },
  );
}
