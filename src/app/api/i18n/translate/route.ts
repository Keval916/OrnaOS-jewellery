import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";

const schema = z.object({
  lang: z.enum(["gu", "hi"]),
  texts: z.array(z.string().min(1).max(300)).min(1).max(80),
});

// In-memory server cache across requests so each unique UI string is translated once
const serverCache = new Map<string, string>();

async function translateSingle(text: string, targetLang: "gu" | "hi"): Promise<string> {
  const key = `${targetLang}::${text}`;
  const cached = serverCache.get(key);
  if (cached) return cached;

  // 1. Primary: MyMemory free translation API (verified working for en→gu & en→hi)
  try {
    const mmUrl = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|${targetLang}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4500);
    const res = await fetch(mmUrl, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { responseStatus?: number; responseData?: { translatedText?: string } };
      const tr = data?.responseData?.translatedText?.trim();
      if (tr && data?.responseStatus === 200 && !/MYMEMORY WARNING/i.test(tr) && tr !== text) {
        serverCache.set(key, tr);
        return tr;
      }
    }
  } catch {
    // Fall through to backup
  }

  // 2. Backup: Google gtx endpoint
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=${targetLang}&dt=t&q=${encodeURIComponent(text)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 4000);
    const res = await fetch(url, { signal: controller.signal, cache: "no-store" });
    clearTimeout(timer);
    if (!res.ok) return text;
    const data = (await res.json()) as Array<Array<[string, string]>>;
    const translated = Array.isArray(data?.[0])
      ? data[0].map((part) => (Array.isArray(part) ? part[0] : "")).join("").trim()
      : "";
    if (translated) {
      serverCache.set(key, translated);
      return translated;
    }
  } catch {
    // Offline-first fallback: gracefully return original English without crashing
  }
  return text;
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid translation request" }, { status: 400 });
  }

  const { lang, texts } = parsed.data;
  const unique = Array.from(new Set(texts.map((t) => t.trim()).filter(Boolean))).slice(0, 60);
  const translations: Record<string, string> = {};

  // Translate in small parallel chunks (fast, polite)
  const chunkSize = 8;
  for (let i = 0; i < unique.length; i += chunkSize) {
    const chunk = unique.slice(i, i + chunkSize);
    const results = await Promise.all(chunk.map((item) => translateSingle(item, lang)));
    chunk.forEach((orig, idx) => {
      translations[orig] = results[idx] || orig;
    });
  }

  return NextResponse.json({ lang, translations });
}
