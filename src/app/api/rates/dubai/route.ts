import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  computeDubaiLiveRatesFromUsdOz,
  computeDubaiRawSpot24kAed,
  DUBAI_DEFAULT_RETAIL_PREMIUM_PCT,
  isValidUaeTrn,
  USD_TO_AED_PEG,
} from "@/lib/region/uae";
import { writeAuditLog } from "@/lib/ledger";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";

async function fetchSpotUsd(): Promise<{ xau: number; xag: number; source: string }> {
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
        return { xau, xag, source: "api.gold-api.com (Live Spot)" };
      }
    }
  } catch {
    // Offline fallback below
  }
  return { xau: 2650, xag: 31.5, source: "Fallback Reference Spot (offline)" };
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const company = await prisma.company.findUnique({
    where: { id: session.user.companyId },
    select: {
      id: true,
      name: true,
      gstNumber: true,
      defaultGstPct: true,
      region: true,
      currency: true,
      taxLabel: true,
      enableUaeCompliance: true,
    },
  });

  const spot = await fetchSpotUsd();
  const rates = computeDubaiLiveRatesFromUsdOz(spot.xau, spot.xag, DUBAI_DEFAULT_RETAIL_PREMIUM_PCT);
  const rawSpot24kAed = computeDubaiRawSpot24kAed(spot.xau);

  return NextResponse.json({
    company: company
      ? {
          ...company,
          defaultGstPct: Number(company.defaultGstPct),
        }
      : null,
    spot: {
      xauUsdPerOz: spot.xau,
      xagUsdPerOz: spot.xag,
      usdToAedPeg: USD_TO_AED_PEG,
      rawSpot24kAed,
      retailPremiumPct: DUBAI_DEFAULT_RETAIL_PREMIUM_PCT,
      source: spot.source,
    },
    rates,
  });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("SWITCH_REGION"),
    region: z.enum(["IN", "AE"]),
    trn: z.string().optional(),
  }),
  z.object({
    action: z.literal("SYNC_DUBAI_RATES"),
    marginPct: z.number().min(0).max(15).default(DUBAI_DEFAULT_RETAIL_PREMIUM_PCT),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
    return NextResponse.json({ error: "Owner, Manager, or Superadmin access required." }, { status: 403 });
  }

  const parsed = actionSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "SWITCH_REGION") {
    if (d.region === "AE" && d.trn && d.trn.trim() && !isValidUaeTrn(d.trn)) {
      return NextResponse.json(
        { error: "Invalid UAE TRN. Enter a 15-digit number starting with 100 (e.g. 100123456789003)." },
        { status: 400 }
      );
    }
    const isUae = d.region === "AE";
    const updated = await prisma.company.update({
      where: { id: companyId },
      data: {
        region: isUae ? "AE" : "IN",
        currency: isUae ? "AED" : "INR",
        taxLabel: isUae ? "VAT" : "GST",
        defaultGstPct: isUae ? "5.0000" : "3.0000",
        enableUaeCompliance: isUae,
        ...(isUae && d.trn?.trim() ? { gstNumber: d.trn.replace(/\D/g, "") } : {}),
      },
      select: { region: true, currency: true, taxLabel: true, defaultGstPct: true, enableUaeCompliance: true, gstNumber: true },
    });
    if (isUae) {
      // Automatically pull & save live Dubai Retail AED/g board rates on switch
      const spot = await fetchSpotUsd();
      const dubaiRates = computeDubaiLiveRatesFromUsdOz(spot.xau, spot.xag, DUBAI_DEFAULT_RETAIL_PREMIUM_PCT);
      const now = new Date();
      for (const r of dubaiRates) {
        await prisma.metalRate.create({
          data: {
            companyId,
            metalType: r.metalType,
            purityLabel: r.purityLabel,
            purityPct: String(r.purityPct),
            ratePerGram: r.ratePerGramAed,
            recordedBy: session.user.name || "Owner",
            notes: `DUBAI_RETAIL_AED (+${DUBAI_DEFAULT_RETAIL_PREMIUM_PCT}% DGJG retail, ${spot.source})`,
            effectiveAt: now,
          },
        });
      }
    } else {
      // Immediately auto-restore Ahmedabad live INR/g rates on switch back to India
      await getOrAutoRefreshLiveRates(companyId, true);
    }
    await writeAuditLog(prisma, {
      companyId,
      userId: session.user.id,
      action: "SWITCH_REGION",
      entityType: "Company",
      entityId: companyId,
      summary: `Switched region preset to ${isUae ? "Dubai / UAE (AED, 5% VAT)" : "India (INR, 3% GST)"}`,
    });
    return NextResponse.json({ ok: true, company: { ...updated, defaultGstPct: Number(updated.defaultGstPct) } });
  }

  // SYNC_DUBAI_RATES
  const spot = await fetchSpotUsd();
  const rates = computeDubaiLiveRatesFromUsdOz(spot.xau, spot.xag, d.marginPct);
  const now = new Date();
  await prisma.$transaction(async (tx) => {
    for (const r of rates) {
      await tx.metalRate.create({
        data: {
          companyId,
          metalType: r.metalType,
          purityLabel: r.purityLabel,
          purityPct: String(r.purityPct),
          ratePerGram: r.ratePerGramAed,
          recordedBy: session.user.name || "Owner",
          notes: `DUBAI_RETAIL_AED (+${d.marginPct}% DGJG retail, ${spot.source})`,
          effectiveAt: now,
        },
      });
    }
    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "SYNC_DUBAI_RATES",
      entityType: "MetalRate",
      entityId: companyId,
      summary: `Synced 6 Dubai live AED/g rates (24K ${rates[0].ratePerGramAed} AED/g, 21K ${rates[2].ratePerGramAed} AED/g)`,
    });
  });

  return NextResponse.json({ ok: true, spot, rates });
}
