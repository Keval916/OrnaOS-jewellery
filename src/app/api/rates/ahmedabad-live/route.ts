import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { fetchAhmedabadLiveRates } from "@/lib/rates/ahmedabad";
import {
  computeDubaiLiveRatesFromUsdOz,
  DUBAI_DEFAULT_RETAIL_PREMIUM_PCT,
  USD_TO_AED_PEG,
} from "@/lib/region/uae";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

async function fetchDubaiSpot() {
  try {
    const [xauRes, xagRes] = await Promise.all([
      fetch("https://api.gold-api.com/price/XAU", { cache: "no-store" }),
      fetch("https://api.gold-api.com/price/XAG", { cache: "no-store" }),
    ]);
    if (xauRes.ok && xagRes.ok) {
      const xauJson = (await xauRes.json()) as { price?: number };
      const xagJson = (await xagRes.json()) as { price?: number };
      const xau = Number(xauJson.price);
      const xag = Number(xagJson.price);
      if (Number.isFinite(xau) && xau > 500 && Number.isFinite(xag) && xag > 5) {
        return { xau, xag, source: "Dubai Live Bullion (api.gold-api.com × 3.6725)" };
      }
    }
  } catch {
    // offline fallback
  }
  return { xau: 2650, xag: 31.5, source: "Dubai Reference Spot (offline)" };
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  // Live gold & silver rates are accessible across ALL OrnaOS modules (CORE).
  if (!hasModuleAccess(session.user, "CORE") && !hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Unauthorized module access" }, { status: 403 });
  }

  const company = await prisma.company.findUnique({
    where: { id: session.user.companyId },
    select: { region: true },
  });
  if (company?.region === "AE") {
    const spot = await fetchDubaiSpot();
    const rows = computeDubaiLiveRatesFromUsdOz(spot.xau, spot.xag, DUBAI_DEFAULT_RETAIL_PREMIUM_PCT);
    const byLabel = Object.fromEntries(rows.map((r) => [r.purityLabel, Number(r.ratePerGramAed)]));
    return NextResponse.json({
      ok: true,
      region: "AE",
      currency: "AED",
      source: spot.source,
      sourceUrl: "https://api.gold-api.com/price/XAU",
      fetchedAt: new Date().toISOString(),
      gold24kPerGram: byLabel["24K (999)"] ?? null,
      gold22kPerGram: byLabel["22K (916)"] ?? null,
      gold21kPerGram: byLabel["21K (875)"] ?? null,
      gold18kPerGram: byLabel["18K (750)"] ?? null,
      gold14kPerGram: byLabel["14K (585)"] ?? null,
      silverPerGram: byLabel["Silver 999"] ?? null,
      xauUsdSpot: spot.xau,
      usdToAedPeg: USD_TO_AED_PEG,
    });
  }

  const live = await fetchAhmedabadLiveRates();
  return NextResponse.json({ ...live, region: "IN", currency: "INR" });
}

export async function POST() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const canSyncRates =
    session.user.role === "OWNER" ||
    session.user.role === "SUPERADMIN" ||
    session.user.role === "MANAGER" ||
    hasModuleAccess(session.user, "SHOWROOM") ||
    hasModuleAccess(session.user, "MANUFACTURING") ||
    hasModuleAccess(session.user, "ACCOUNTS");
  if (!canSyncRates) {
    return NextResponse.json({ error: "You do not have permission to sync live metal rates" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { region: true },
  });

  if (company?.region === "AE") {
    const spot = await fetchDubaiSpot();
    const rows = computeDubaiLiveRatesFromUsdOz(spot.xau, spot.xag, DUBAI_DEFAULT_RETAIL_PREMIUM_PCT);
    const now = new Date();
    const recordedBy = `${session.user.name || "Owner"} (Dubai Live Sync)`;
    for (const r of rows) {
      await prisma.metalRate.create({
        data: {
          companyId,
          metalType: r.metalType,
          purityLabel: r.purityLabel,
          purityPct: String(r.purityPct),
          ratePerGram: r.ratePerGramAed,
          recordedBy,
          notes: `DUBAI_RETAIL_AED (+${DUBAI_DEFAULT_RETAIL_PREMIUM_PCT}% DGJG retail, ${spot.source})`,
          effectiveAt: now,
        },
      });
    }
    const byLabel = Object.fromEntries(rows.map((r) => [r.purityLabel, Number(r.ratePerGramAed)]));
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "SYNC_DUBAI_LIVE_RATES",
      entityType: "MetalRate",
      entityId: companyId,
      summary: `Synced Dubai live rates (24K: AED ${byLabel["24K (999)"]}/g, 21K: AED ${byLabel["21K (875)"]}/g)`,
    });
    return NextResponse.json({
      ok: true,
      appliedCount: rows.length,
      live: {
        ok: true,
        region: "AE",
        currency: "AED",
        source: spot.source,
        sourceUrl: "https://api.gold-api.com/price/XAU",
        fetchedAt: now.toISOString(),
        gold24kPerGram: byLabel["24K (999)"] ?? null,
        gold22kPerGram: byLabel["22K (916)"] ?? null,
        gold21kPerGram: byLabel["21K (875)"] ?? null,
        gold18kPerGram: byLabel["18K (750)"] ?? null,
        gold14kPerGram: byLabel["14K (585)"] ?? null,
        silverPerGram: byLabel["Silver 999"] ?? null,
        xauUsdSpot: spot.xau,
      },
    });
  }

  const live = await fetchAhmedabadLiveRates();
  if (!live.ok) {
    return NextResponse.json({ error: live.error || "Live Ahmedabad rate fetch failed", live }, { status: 502 });
  }

  const recordedBy = `${session.user.name || "Owner"} (Ahmedabad Live Sync)`;
  const updates: Array<{ metalType: "GOLD" | "SILVER"; purityLabel: string; purityPct: string; ratePerGram: string }> = [];

  if (live.gold24kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "24K (999)", purityPct: "99.9000", ratePerGram: live.gold24kPerGram.toFixed(2) });
  }
  if (live.gold22kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "22K (916)", purityPct: "91.6000", ratePerGram: live.gold22kPerGram.toFixed(2) });
  }
  if (live.gold18kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "18K (750)", purityPct: "75.0000", ratePerGram: live.gold18kPerGram.toFixed(2) });
  }
  if (live.gold14kPerGram) {
    updates.push({ metalType: "GOLD", purityLabel: "14K (585)", purityPct: "58.5000", ratePerGram: live.gold14kPerGram.toFixed(2) });
  }
  if (live.silverPerGram) {
    updates.push({ metalType: "SILVER", purityLabel: "Silver 999", purityPct: "99.9000", ratePerGram: live.silverPerGram.toFixed(2) });
  }

  for (const u of updates) {
    await prisma.metalRate.create({
      data: {
        companyId,
        ...u,
        recordedBy,
        notes: `Synced from ${live.source} at ${live.fetchedAt}`,
      },
    });
  }

  await writeAuditLog(prisma, {
    companyId,
    userId: session.user.id,
    action: "SYNC_AHMEDABAD_LIVE_RATES",
    entityType: "MetalRate",
    entityId: companyId,
    summary: `Synced Ahmedabad live rates (24K: ₹${live.gold24kPerGram}/g, 22K: ₹${live.gold22kPerGram}/g)`,
  });

  return NextResponse.json({ ok: true, live, appliedCount: updates.length });
}
