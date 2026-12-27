import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const ninetyDaysAgo = Date.now() - 90 * 86400000;

  const products = await prisma.product.findMany({
    where: { companyId, stockQty: { gt: 0 } },
    include: { _count: { select: { saleItems: true } } },
  });

  const trayMap = new Map<string, { tray: string; items: number; units: number; ageingCount: number; salesHits: number }>();

  for (const p of products) {
    const tray = p.locationTray?.trim() || "Unassigned / Main Counter";
    const cur = trayMap.get(tray) || { tray, items: 0, units: 0, ageingCount: 0, salesHits: 0 };
    cur.items += 1;
    cur.units += p.stockQty;
    if (new Date(p.createdAt).getTime() < ninetyDaysAgo) cur.ageingCount += 1;
    cur.salesHits += p._count.saleItems;
    trayMap.set(tray, cur);
  }

  const trays = Array.from(trayMap.values()).sort((a, b) => b.ageingCount - a.ageingCount || b.units - a.units);
  const recommendations = trays
    .filter((t) => t.ageingCount > 0 || t.units > 15)
    .map((t) => ({
      tray: t.tray,
      issue:
        t.ageingCount > 0
          ? `${t.ageingCount} item(s) older than 90 days on this tray`
          : `Overcrowded tray (${t.units} pieces)`,
      suggestion:
        t.ageingCount > 0
          ? "Rotate ageing pieces to front eye-level counter & pair with lightweight fast-movers."
          : "Split into two trays for easier customer browsing and faster tray counts.",
    }));

  return NextResponse.json({
    totalTrays: trays.length,
    totalItems: products.length,
    trays,
    recommendations,
    note: "Display metrics are privacy-safe (inventory & sales based — zero customer surveillance).",
  });
}
