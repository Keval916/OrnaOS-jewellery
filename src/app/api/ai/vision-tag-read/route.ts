import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";

const reqSchema = z.object({
  imageBase64: z.string().min(50),
});

export interface TagReadResult {
  tagVisible: boolean;
  barcode: string | null;
  sku: string | null;
  grossWeightG: string | null;
  netWeightG: string | null;
  stoneWeightG: string | null;
  purity: string | null;
  huid: string | null;
  makingCharge: string | null;
  rawText: string | null;
  notice: string;
}

/**
 * Reads printed jewellery barcode tags, paper labels, or digital weighing scale screens
 * using server-side Gemini Vision. Strictly NEVER guesses weight from metal appearance.
 */
export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = reqSchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) {
    return NextResponse.json({ error: "Valid imageBase64 is required." }, { status: 400 });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      {
        error: "GEMINI_API_KEY is not configured on the server — barcode/tag OCR reading requires Gemini Vision.",
      },
      { status: 503 },
    );
  }

  const raw = parsed.data.imageBase64;
  const mimeMatch = raw.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,/);
  const mimeType = mimeMatch?.[1] || "image/jpeg";
  const base64Data = raw.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, "");

  const prompt = [
    "You are an OCR reader for Indian jewellery barcode tags, paper price labels, and digital weighing scale displays.",
    "STRICT RULE: ONLY transcribe text and numbers that are LITERALLY PRINTED on a physical tag, barcode label, or glowing scale display inside this photo.",
    "If NO tag, label, barcode, or scale display is visible, set tagVisible to false and ALL other fields to null.",
    "NEVER estimate or guess weight, purity, HUID, or price from how the jewellery looks.",
    'Return ONLY valid JSON with keys: {"tagVisible": boolean, "barcode": string|null, "sku": string|null, "grossWeightG": string|null, "netWeightG": string|null, "stoneWeightG": string|null, "purity": string|null, "huid": string|null, "makingCharge": string|null, "rawText": string|null}',
  ].join("\n");

  const model = process.env.GEMINI_TEXT_MODEL || "gemini-3.5-flash-lite";
  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(apiKey)}`;

  try {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              { inline_data: { mime_type: mimeType, data: base64Data } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
        },
      }),
      signal: AbortSignal.timeout(20_000),
    });

    if (!res.ok) {
      return NextResponse.json({ error: `Gemini Vision returned HTTP ${res.status}.` }, { status: 502 });
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text || "{}";
    const data = JSON.parse(text) as Partial<TagReadResult>;

    const tagVisible = Boolean(data.tagVisible);
    return NextResponse.json({
      tagVisible,
      barcode: data.barcode ?? null,
      sku: data.sku ?? null,
      grossWeightG: data.grossWeightG ?? null,
      netWeightG: data.netWeightG ?? null,
      stoneWeightG: data.stoneWeightG ?? null,
      purity: data.purity ?? null,
      huid: data.huid ?? null,
      makingCharge: data.makingCharge ?? null,
      rawText: data.rawText ?? null,
      notice: tagVisible
        ? "Extracted from visible tag/scale text — always verify weight physically on a certified scale before billing."
        : "No printed barcode tag or weighing scale display was visible in this photo. Physical weight cannot be guessed from appearance.",
    } satisfies TagReadResult);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not read tag from image." },
      { status: 500 },
    );
  }
}
