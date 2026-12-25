import { prisma } from "@/lib/prisma";
import { fetchAhmedabadLiveRates } from "@/lib/rates/ahmedabad";
import { D } from "@/lib/decimal";

const AUTO_REFRESH_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes smart cache

/**
 * Prevents multiple concurrent fetches from hammering external live rate feeds.
 */
const lastAttemptByCompany = new Map<string, number>();

export interface AutoLiveRateMap {
  updated: boolean;
  source: string;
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

/**
 * Automatically checks & persists changed live Ahmedabad bullion rates into PostgreSQL
 * whenever cached rates are missing or older than 5 minutes — NO manual Sync button required!
 */
export async function getOrAutoRefreshLiveRates(companyId: string, force = false): Promise<AutoLiveRateMap> {
  let rates = await prisma.metalRate.findMany({
    where: { companyId },
    orderBy: { effectiveAt: "desc" },
    take: 50,
  });

  const latestMap = new Map<string, (typeof rates)[number]>();
  for (const r of rates) {
    if (!latestMap.has(r.purityLabel)) latestMap.set(r.purityLabel, r);
  }

  const newestTime = rates[0]?.effectiveAt?.getTime() ?? 0;
  const lastAttempt = lastAttemptByCompany.get(companyId) ?? 0;
  const now = Date.now();
  const isStale = latestMap.size === 0 || now - newestTime > AUTO_REFRESH_INTERVAL_MS;
  const canAttempt = force || now - lastAttempt > 60_000;

  let updated = false;
  let source = "store-cache";

  if (isStale && canAttempt) {
    lastAttemptByCompany.set(companyId, now);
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

  const latestList = Array.from(latestMap.values()).map((r) => ({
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

  return { updated, source, latest: latestList, ratesMap };
}
