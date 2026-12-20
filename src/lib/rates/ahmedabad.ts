export interface AhmedabadLiveRates {
  ok: boolean;
  source: string;
  sourceUrl: string;
  fetchedAt: string;
  gold24kPerGram: number | null;
  gold22kPerGram: number | null;
  gold18kPerGram: number | null;
  gold14kPerGram: number | null;
  silverPerGram: number | null;
  xauUsdSpot: number | null;
  error?: string;
}

function parseInr(raw: string | undefined): number | null {
  if (!raw) return null;
  const cleaned = raw.replace(/[^0-9.]/g, "");
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export async function fetchAhmedabadLiveRates(): Promise<AhmedabadLiveRates> {
  const fetchedAt = new Date().toISOString();
  const sourceUrl = "https://www.goodreturns.in/gold-rates/ahmedabad.html";

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);

    const [goldRes, silverRes, xauRes] = await Promise.allSettled([
      fetch(sourceUrl, {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
        cache: "no-store",
      }),
      fetch("https://www.goodreturns.in/silver-rates/ahmedabad.html", {
        signal: controller.signal,
        headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64)" },
        cache: "no-store",
      }),
      fetch("https://api.gold-api.com/price/XAU", { signal: controller.signal, cache: "no-store" }),
    ]);
    clearTimeout(timer);

    let gold24k: number | null = null;
    let gold22k: number | null = null;
    let gold18k: number | null = null;
    let silver1g: number | null = null;
    let xauUsdSpot: number | null = null;

    if (goldRes.status === "fulfilled" && goldRes.value.ok) {
      const html = await goldRes.value.text();
      const m24 = html.match(/id=["']?24K-price["']?[^>]*>(?:&#x20b9;|₹|\s)*([\d,]+(?:\.\d+)?)/i);
      const m22 = html.match(/id=["']?22K-price["']?[^>]*>(?:&#x20b9;|₹|\s)*([\d,]+(?:\.\d+)?)/i);
      const m18 = html.match(/id=["']?18K-price["']?[^>]*>(?:&#x20b9;|₹|\s)*([\d,]+(?:\.\d+)?)/i);
      gold24k = parseInr(m24?.[1]);
      gold22k = parseInr(m22?.[1]);
      gold18k = parseInr(m18?.[1]);
    }

    if (silverRes.status === "fulfilled" && silverRes.value.ok) {
      const sHtml = await silverRes.value.text();
      const ms = sHtml.match(/id=["']?silver-1g-price["']?[^>]*>(?:&#x20b9;|₹|\s)*([\d,]+(?:\.\d+)?)/i) ||
        sHtml.match(/1\s*gram[^₹]{0,80}(?:&#x20b9;|₹)\s*([\d,]+(?:\.\d+)?)/i);
      silver1g = parseInr(ms?.[1]);
    }

    if (xauRes.status === "fulfilled" && xauRes.value.ok) {
      const xJson = (await xauRes.value.json()) as { price?: number };
      if (typeof xJson.price === "number") xauUsdSpot = Math.round(xJson.price * 100) / 100;
    }

    if (!gold24k && !gold22k) {
      return {
        ok: false,
        source: "GoodReturns Ahmedabad",
        sourceUrl,
        fetchedAt,
        gold24kPerGram: null,
        gold22kPerGram: null,
        gold18kPerGram: null,
        gold14kPerGram: null,
        silverPerGram: silver1g,
        xauUsdSpot,
        error: "Could not parse Ahmedabad live bullion rates from source.",
      };
    }

    const gold14k = gold24k ? Math.round((gold24k * 58.5) / 99.9) : null;

    return {
      ok: true,
      source: "GoodReturns Ahmedabad Live Bullion",
      sourceUrl,
      fetchedAt,
      gold24kPerGram: gold24k,
      gold22kPerGram: gold22k,
      gold18kPerGram: gold18k,
      gold14kPerGram: gold14k,
      silverPerGram: silver1g,
      xauUsdSpot,
    };
  } catch (err) {
    return {
      ok: false,
      source: "GoodReturns Ahmedabad",
      sourceUrl,
      fetchedAt,
      gold24kPerGram: null,
      gold22kPerGram: null,
      gold18kPerGram: null,
      gold14kPerGram: null,
      silverPerGram: null,
      xauUsdSpot: null,
      error: err instanceof Error ? err.message : "Live fetch offline",
    };
  }
}
