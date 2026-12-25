"use client";

import { useEffect, useState } from "react";

export interface LiveRateEntry {
  purityLabel: string;
  ratePerGram: string;
  metalType: string;
}

/**
 * React hook that stays automatically synchronized with the latest live gold/silver rates
 * broadcasted by AppShell every 60 seconds — zero manual Sync clicks needed!
 */
export function useLiveRates() {
  const [rates, setRates] = useState<LiveRateEntry[]>([]);
  const [ratesMap, setRatesMap] = useState<Record<string, number>>({});
  const [lastUpdated, setLastUpdated] = useState<string>("");

  function apply(latest: LiveRateEntry[]) {
    setRates(latest);
    const map: Record<string, number> = {};
    for (const r of latest) map[r.purityLabel] = Number(r.ratePerGram);
    setRatesMap(map);
    setLastUpdated(new Date().toLocaleTimeString("en-IN"));
  }

  useEffect(() => {
    fetch("/api/rates")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.latest) apply(d.latest);
      })
      .catch(() => undefined);

    const onUpdate = (ev: Event) => {
      const detail = (ev as CustomEvent<{ latest?: LiveRateEntry[] }>).detail;
      if (detail?.latest) apply(detail.latest);
    };
    window.addEventListener("ornaos:rates-updated", onUpdate);
    return () => window.removeEventListener("ornaos:rates-updated", onUpdate);
  }, []);

  return { rates, ratesMap, lastUpdated };
}
