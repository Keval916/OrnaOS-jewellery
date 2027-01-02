import { prisma } from "@/lib/prisma";
import { fetchAhmedabadLiveRates } from "@/lib/rates/ahmedabad";
import {
  computeDubaiLiveRatesFromUsdOz,
  DUBAI_DEFAULT_RETAIL_PREMIUM_PCT,
  USD_TO_AED_PEG,
} from "@/lib/region/uae";
import { D } from "@/lib/decimal";

const AUTO_REFRESH_INTERVAL_MS = 60 * 1000; // 60 seconds live auto-sync

/**
 * Prevents multiple concurrent fetches from hammering external live rate feeds.
 */
const lastAttemptByCompany = new Map<string, number>();

export interface AutoLiveRateMap {
  updated: boolean;
  source: string;
  region: "IN" | "AE";
  currency: "INR" | "AED";
  taxLabel: string;
  defaultTaxPct: number;
  latest: Array<{
    id: string;
    metalType: string;
    purityLabel: string;
    purityPct: string;
    ratePerGram: string;
    effectiveAt: Date;
    recordedBy: string;
    notes: string | null;
  }>;
  ratesMap: Record<string, number>;
}

async function fetchDubaiSpotUsd(): Promise<{ xau: number; xag: number; source: string }> {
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
        return { xau, xag, source: "Dubai Live Bullion (api.gold-api.com XAU/USD × 3.6725)" };
      }
    }
  } catch {
    // Offline fallback below
  }
  return { xau: 2650, xag: 31.5, source: "Dubai Reference Spot (offline fallback)" };
}

/**
 * Automatically checks & persists changed live bullion rates into PostgreSQL
 * whenever cached rates are missing or older than 5 minutes — NO manual Sync button required!
 * - India (`region === "IN"`): Ahmedabad live INR/g rates
 * - Dubai / UAE (`region === "AE"`): Live Dubai AED/g rates (24K, 22K, 21K, 18K, 14K, Silver 999)
 */
export async function getOrAutoRefreshLiveRates(companyId: string, force = false): Promise<AutoLiveRateMap> {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { region: true, currency: true, taxLabel: true, defaultGstPct: true },
  });
  const region: "IN" | "AE" = company?.region === "AE" ? "AE" : "IN";
  const currency: "INR" | "AED" = region === "AE" ? "AED" : "INR";
  const taxLabel = company?.taxLabel || (region === "AE" ? "VAT" : "GST");
  const defaultTaxPct = Number(company?.defaultGstPct ?? (region === "AE" ? 5 : 3));

  const rates = await prisma.metalRate.findMany({
    where: { companyId },
    orderBy: { effectiveAt: "desc" },
    take: 60,
  });

  const latestMap = new Map<string, (typeof rates)[number]>();
  for (const r of rates) {
    // In India mode, completely hide Dubai-only 21K (875) & DUBAI_* rates from active pricing
    if (region === "IN" && (r.purityLabel.includes("21K") || (r.notes || "").includes("DUBAI_"))) {
      continue;
    }
    if (!latestMap.has(r.purityLabel)) latestMap.set(r.purityLabel, r);
  }

  const newestTime = Array.from(latestMap.values())[0]?.effectiveAt?.getTime() ?? 0;
  const lastAttempt = lastAttemptByCompany.get(companyId) ?? 0;
  const now = Date.now();
  const sample24 = latestMap.get("24K (999)");
  const wrongCurrencyCache =
    region === "AE"
      ? !sample24 ||
        !latestMap.has("21K (875)") ||
        Number(sample24.ratePerGram) > 2000 ||
        !(sample24.notes || "").includes("DUBAI_RETAIL_AED")
      : !sample24 || Number(sample24.ratePerGram) < 2000;

  const isStale = latestMap.size === 0 || wrongCurrencyCache || now - newestTime > AUTO_REFRESH_INTERVAL_MS;
  const canAttempt = force || wrongCurrencyCache || now - lastAttempt > 55_000;

  let updated = false;
  let source = region === "AE" ? "dubai-store-cache" : "store-cache";

  if (isStale && canAttempt) {
    lastAttemptByCompany.set(companyId, now);

    if (region === "AE") {
      const spot = await fetchDubaiSpotUsd();
      source = spot.source;
      const dubaiRates = computeDubaiLiveRatesFromUsdOz(spot.xau, spot.xag, DUBAI_DEFAULT_RETAIL_PREMIUM_PCT);
      const effectiveAt = new Date();
      for (const item of dubaiRates) {
        const existing = latestMap.get(item.purityLabel);
        const changed =
          !existing ||
          !D(existing.ratePerGram).eq(D(item.ratePerGramAed)) ||
          !(existing.notes || "").includes("DUBAI_RETAIL_AED");
        if (changed) {
          const created = await prisma.metalRate.create({
            data: {
              companyId,
              metalType: item.metalType,
              purityLabel: item.purityLabel,
              purityPct: item.purityPct.toFixed(4),
              ratePerGram: item.ratePerGramAed,
              recordedBy: "Dubai Auto Live Feed",
              notes: `DUBAI_RETAIL_AED (+${DUBAI_DEFAULT_RETAIL_PREMIUM_PCT}% DGJG retail, XAU $${spot.xau.toFixed(2)}/oz, USD→AED ${USD_TO_AED_PEG})`,
              effectiveAt,
            },
          });
          latestMap.set(item.purityLabel, created);
          updated = true;
        }
      }
    } else {
      const live = await fetchAhmedabadLiveRates();
      if (live.ok) {
        source = live.source;
        const incoming: Array<{
          metalType: "GOLD" | "SILVER";
          purityLabel: string;
          purityPct: string;
          ratePerGram: number;
        }> = [];
        if (live.gold24kPerGram) {
          incoming.push({ metalType: "GOLD", purityLabel: "24K (999)", purityPct: "99.9000", ratePerGram: live.gold24kPerGram });
        }
        if (live.gold22kPerGram) {
          incoming.push({ metalType: "GOLD", purityLabel: "22K (916)", purityPct: "91.6000", ratePerGram: live.gold22kPerGram });
        }
        if (live.gold18kPerGram) {
          incoming.push({ metalType: "GOLD", purityLabel: "18K (750)", purityPct: "75.0000", ratePerGram: live.gold18kPerGram });
        }
        if (live.gold14kPerGram) {
          incoming.push({ metalType: "GOLD", purityLabel: "14K (585)", purityPct: "58.5000", ratePerGram: live.gold14kPerGram });
        }
        if (live.silverPerGram) {
          incoming.push({ metalType: "SILVER", purityLabel: "Silver 999", purityPct: "99.9000", ratePerGram: live.silverPerGram });
        }

        // Persist ONLY when rate actually changed (keeps rate history clean!)
        for (const item of incoming) {
          const existing = latestMap.get(item.purityLabel);
          const changed = !existing || !D(existing.ratePerGram).eq(D(item.ratePerGram));
          if (changed) {
            const created = await prisma.metalRate.create({
              data: {
                companyId,
                metalType: item.metalType,
                purityLabel: item.purityLabel,
                purityPct: item.purityPct,
                ratePerGram: item.ratePerGram.toFixed(2),
                recordedBy: "Auto Live Feed",
                notes: `Auto-updated from ${live.source} at ${live.fetchedAt}`,
              },
            });
            latestMap.set(item.purityLabel, created);
            updated = true;
          }
        }
      }
    }
  }

  const latestList = Array.from(latestMap.values())
    .filter((r) =>
      region === "AE"
        ? Number(r.ratePerGram) < 2000
        : !r.purityLabel.includes("21K") && !(r.notes || "").includes("DUBAI_") && Number(r.ratePerGram) >= 50
    )
    .map((r) => ({
      id: r.id,
      metalType: r.metalType,
      purityLabel: r.purityLabel,
      purityPct: r.purityPct.toString(),
      ratePerGram: r.ratePerGram.toString(),
      effectiveAt: r.effectiveAt,
      recordedBy: r.recordedBy,
      notes: r.notes,
    }));

  const ratesMap: Record<string, number> = {};
  for (const r of latestList) {
    ratesMap[r.purityLabel] = Number(r.ratePerGram);
  }

  return { updated, source, region, currency, taxLabel, defaultTaxPct, latest: latestList, ratesMap };
}
