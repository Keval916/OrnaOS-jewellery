import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { computeDubaiLiveRatesFromUsdOz } from "@/lib/region/uae";
import { writeAuditLog } from "@/lib/ledger";

const UAE_TIMEZONES = new Set([
  "Asia/Dubai",
  "Asia/Muscat",
  "Asia/Qatar",
  "Asia/Bahrain",
]);

function detectFromTimezone(tz?: string | null): "AE" | "IN" | null {
  if (!tz) return null;
  if (UAE_TIMEZONES.has(tz)) return "AE";
  if (tz === "Asia/Kolkata" || tz === "Asia/Calcutta") return "IN";
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const tz = searchParams.get("tz");

  // 1. Edge proxy country headers (Vercel / Cloudflare) — instant, 0 latency
  const headerCountry = (
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("cf-ipcountry") ||
    ""
  ).toUpperCase();

  let region: "AE" | "IN" | null =
    headerCountry === "AE" ? "AE" : headerCountry === "IN" ? "IN" : null;
  let source = region ? `header:${headerCountry}` : "";

  // 2. Offline Windows/browser timezone (works 100% offline in Windows .exe!)
  if (!region) {
    const tzRegion = detectFromTimezone(tz);
    if (tzRegion) {
      region = tzRegion;
      source = `timezone:${tz}`;
    }
  }

  // 3. Fallback online IP check (1.5s timeout, no key needed)
  if (!region) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1500);
    try {
      const res = await fetch("https://ipapi.co/country/", {
        cache: "no-store",
        signal: controller.signal,
      });
      if (res.ok) {
        const c = (await res.text()).trim().toUpperCase();
        if (c === "AE" || c === "IN") {
          region = c;
          source = `ip:${c}`;
        }
      }
    } catch {
      // Offline — default to IN safely
    } finally {
      clearTimeout(timer);
    }
  }

  const finalRegion: "AE" | "IN" = region ?? "IN";
  return NextResponse.json({
    region: finalRegion,
    currency: finalRegion === "AE" ? "AED" : "INR",
    taxLabel: finalRegion === "AE" ? "VAT" : "GST",
    defaultTaxPct: finalRegion === "AE" ? 5 : 3,
    source: source || "default:IN",
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER"].includes(session.user.role)) {
    return NextResponse.json({ ok: false, skipped: "Not owner" });
  }

  const body = (await req.json().catch(() => ({}))) as { tz?: string };
  const detectedTz = detectFromTimezone(body.tz);
  const headerCountry = (
    req.headers.get("x-vercel-ip-country") ||
    req.headers.get("cf-ipcountry") ||
    ""
  ).toUpperCase();

  // Only auto-switch to UAE when clearly opened in Dubai/UAE (timezone or edge IP header)
  const target: "AE" | "IN" | null =
    headerCountry === "AE" || detectedTz === "AE"
      ? "AE"
      : headerCountry === "IN" || detectedTz === "IN"
        ? "IN"
        : null;

  if (!target) return NextResponse.json({ ok: true, changed: false, region: "IN" });

  const company = await prisma.company.findUnique({
    where: { id: session.user.companyId },
    select: { id: true, region: true },
  });
  if (!company || company.region === target) {
    return NextResponse.json({ ok: true, changed: false, region: company?.region ?? target });
  }

  const isUae = target === "AE";
  await prisma.company.update({
    where: { id: company.id },
    data: {
      region: target,
      currency: isUae ? "AED" : "INR",
      taxLabel: isUae ? "VAT" : "GST",
      defaultGstPct: isUae ? "5.0000" : "3.0000",
      enableUaeCompliance: isUae,
    },
  });

  if (isUae) {
    // Auto-pull live Dubai AED/g rates so every calculation immediately uses Dubai prices
    try {
      const [xauRes, xagRes] = await Promise.all([
        fetch("https://api.gold-api.com/price/XAU", { cache: "no-store" }),
        fetch("https://api.gold-api.com/price/XAG", { cache: "no-store" }),
      ]);
      if (xauRes.ok && xagRes.ok) {
        const xau = Number(((await xauRes.json()) as { price?: number }).price);
        const xag = Number(((await xagRes.json()) as { price?: number }).price);
        if (Number.isFinite(xau) && xau > 500 && Number.isFinite(xag) && xag > 5) {
          const rates = computeDubaiLiveRatesFromUsdOz(xau, xag, 0);
          const now = new Date();
          for (const r of rates) {
            await prisma.metalRate.create({
              data: {
                companyId: company.id,
                metalType: r.metalType,
                purityLabel: r.purityLabel,
                purityPct: String(r.purityPct),
                ratePerGram: r.ratePerGramAed,
                recordedBy: "Auto Region Detect",
                notes: "DUBAI_LIVE_AED (Auto-detected AE)",
                effectiveAt: now,
              },
            });
          }
        }
      }
    } catch {
      // Offline — user can sync Dubai rates once online
    }
  }

  await writeAuditLog(prisma, {
    companyId: company.id,
    userId: session.user.id,
    action: "AUTO_DETECT_REGION",
    entityType: "Company",
    entityId: company.id,
    summary: `Auto-switched region to ${isUae ? "Dubai / UAE (AED, 5% VAT)" : "India (INR, 3% GST)"} via ${headerCountry || body.tz}`,
  });

  return NextResponse.json({ ok: true, changed: true, region: target });
}
