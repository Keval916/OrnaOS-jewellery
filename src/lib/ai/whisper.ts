import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";
import { ollamaChat } from "@/lib/ai/ollama";
import { geminiExtractVoiceEntry, isGeminiConfigured } from "@/lib/ai/gemini";

const execFileAsync = promisify(execFile);

export interface VoiceStructuredEntry {
  transactionType: "KARIGAR_GOLD_ISSUE" | "PRODUCTION_ORDER" | "PURCHASE_DRAFT" | "CUSTOMER_ORDER" | "UNKNOWN";
  karigarName: string | null;
  weightGrams: number | null;
  purityLabel: string | null;
  productCategory: string | null;
  productName: string | null;
  quantity: number | null;
  languageDetected: string;
  transcript: string;
  confidence: number;
  notes: string;
  agentReply: string;
  engineUsed?: string;
}

export async function checkWhisperAvailable(): Promise<{ available: boolean; binPath: string; modelPath: string }> {
  const binPath = path.resolve(process.cwd(), process.env.WHISPER_BIN_PATH || "./runtime/whisper/whisper-cli.exe");
  const modelPath = path.resolve(process.cwd(), process.env.WHISPER_MODEL_PATH || "./runtime/whisper/ggml-tiny.bin");
  try {
    await fs.access(binPath);
    await fs.access(modelPath);
    return { available: true, binPath, modelPath };
  } catch {
    return { available: false, binPath, modelPath };
  }
}

export async function transcribeAudioWithWhisper(wavBuffer: Buffer): Promise<{ ok: boolean; text: string; error?: string }> {
  const status = await checkWhisperAvailable();
  if (!status.available) {
    return {
      ok: false,
      text: "",
      error: "whisper.cpp binary or model not found in runtime/whisper. Use browser microphone or text input.",
    };
  }

  if (wavBuffer.length < 44 || wavBuffer.toString("ascii", 0, 4) !== "RIFF") {
    return {
      ok: false,
      text: "",
      error: "Invalid WAV audio format. Please record using the microphone button or enter text directly.",
    };
  }

  const tmpDir = path.resolve(process.cwd(), "runtime", "tmp");
  await fs.mkdir(tmpDir, { recursive: true });
  const wavPath = path.join(tmpDir, `voice-${Date.now()}.wav`);
  await fs.writeFile(wavPath, wavBuffer);

  try {
    const { stdout } = await execFileAsync(
      status.binPath,
      ["-m", status.modelPath, "-f", wavPath, "-l", "auto", "-nt"],
      { timeout: 60000 }
    );
    const cleaned = stdout
      .replace(/\[BLANK_AUDIO\]/gi, "")
      .replace(/\(blank audio\)/gi, "")
      .trim();
    return { ok: true, text: cleaned };
  } catch (err) {
    return {
      ok: false,
      text: "",
      error: err instanceof Error ? err.message : "Whisper execution failed",
    };
  } finally {
    await fs.unlink(wavPath).catch(() => undefined);
  }
}

const NUMBER_WORDS: Array<[RegExp, number]> = [
  [/\b(?:ek|એક|एक)\b/gi, 1],
  [/\b(?:be|bay|nebe|બે|दो|do)\b/gi, 2],
  [/\b(?:tran|trun|ત્રણ|तीन|teen)\b/gi, 3],
  [/\b(?:char|ચાર|चार)\b/gi, 4],
  [/\b(?:panch|paanch|પાંચ|पांच)\b/gi, 5],
  [/\b(?:chha|chhe|છ|छह)\b/gi, 6],
  [/\b(?:sat|saat|sath|સાત|सात)\b/gi, 7],
  [/\b(?:aath|ath|આઠ|आठ)\b/gi, 8],
  [/\b(?:nav|nau|નવ|नौ)\b/gi, 9],
  [/\b(?:das|dus|દસ|दस)\b/gi, 10],
  [/\b(?:pandar|પંદર|पंद्रह)\b/gi, 15],
  [/\b(?:vis|vees|વીસ|बीस|bees)\b/gi, 20],
  [/\b(?:pachis|pachchis|પચીસ|पच्चीस)\b/gi, 25],
  [/\b(?:tris|trees|ત્રીસ|तीस|tees)\b/gi, 30],
  [/\b(?:chalis|ચાલીસ|चालीस)\b/gi, 40],
  [/\b(?:pachas|પચાસ|पचास)\b/gi, 50],
  [/\b(?:so|સો|सौ)\b/gi, 100],
];

const GUJARATI_HINDI_TRANSLIT: Array<[RegExp, string]> = [
  [/મહેશ|महेश/g, "mahesh"],
  [/રમેશ|रमेश/g, "ramesh"],
  [/સુરેશ|सुरेश/g, "suresh"],
  [/હરેશ|हरेश/g, "haresh"],
  [/કમલેશ|कमलेश/g, "kamlesh"],
  [/દિનેશ|दिनेश/g, "dinesh"],
  [/રાજેશ|राजेश/g, "rajesh"],
  [/વિજય|विजय/g, "vijay"],
  [/પંચાલ|पांचाल/g, "panchal"],
  [/સોની|सोनी/g, "soni"],
  [/પટેલ|पटेल/g, "patel"],
  [/ભાઈ|भाई/g, "bhai"],
];

function normalizeGujaratiHindiDigitsAndWords(input: string): string {
  let out = input
    .replace(/[\u0AE6-\u0AEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0ae6))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));

  out = out
    .replace(/(\d+)\s*(viti|vt|vinti|વીંટી|રિંગ)/gi, "$1 $2")
    .replace(/\bnebe\s+(?:vt|viti|vinti)\b/gi, "ne 2 viti")
    .replace(/\b(?:vt|viti|vinti)\b/gi, "viti");

  for (const [re, num] of NUMBER_WORDS) {
    out = out.replace(re, String(num));
  }
  return out;
}

function matchBestKarigar(transcript: string, karigarNames: string[]): string | null {
  if (karigarNames.length === 0) return null;
  let translit = transcript.toLowerCase();
  for (const [re, lat] of GUJARATI_HINDI_TRANSLIT) {
    translit = translit.replace(re, lat);
  }
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9\u0A80-\u0AFF\u0900-\u097F]/g, "");
  const cleanTranscript = norm(translit);

  let best: { name: string; score: number } | null = null;
  for (const k of karigarNames) {
    const parts = k.toLowerCase().split(/\s+/).filter((p) => p.length >= 3);
    const fullNorm = norm(k);
    if (cleanTranscript.includes(fullNorm)) {
      return k;
    }
    let score = 0;
    for (const p of parts) {
      if (cleanTranscript.includes(p)) score += 2;
      else if (cleanTranscript.includes(p.slice(0, 4))) score += 1;
    }
    const first = parts[0]?.replace(/bhai$/i, "") || "";
    if (first.length >= 4 && cleanTranscript.includes(first)) score += 2;

    if (score > 0 && (!best || score > best.score)) {
      best = { name: k, score };
    }
  }
  return best ? best.name : null;
}

function buildAgentReply(entry: Omit<VoiceStructuredEntry, "agentReply" | "engineUsed">): string {
  const karigar = entry.karigarName || "કારીગર";
  const karigarEn = entry.karigarName || "Karigar";
  const wt = entry.weightGrams ? `${entry.weightGrams} ગ્રામ` : "સોનું";
  const wtEn = entry.weightGrams ? `${entry.weightGrams}g` : "gold";
  const purity = entry.purityLabel || "22K (916)";
  const qty = entry.quantity ? `${entry.quantity} ` : "";
  const prod = entry.productCategory || entry.productName || "Jewellery";

  if (entry.languageDetected === "Gujarati") {
    return `હા, ${karigar} ને ${wt} ${purity} સોનું ${qty}${prod} બનાવવા માટે અસાઇન કરી દઉં? કન્ફર્મ કરવા 'Confirm' દબાવો.`;
  }
  if (entry.languageDetected === "Hindi") {
    const wtHi = entry.weightGrams ? `${entry.weightGrams} ग्राम` : "सोना";
    return `हाँ, ${entry.karigarName || "कारीगर"} को ${wtHi} ${purity} सोना ${qty}${prod} बनाने के लिए असाइन कर दूँ? कन्फर्म करने के लिए 'Confirm' दबाएँ।`;
  }
  return `Sure, shall I assign ${wtEn} ${purity} gold to ${karigarEn} for ${qty}${prod}? Click Confirm to post.`;
}

function heuristicParseVoice(transcript: string, karigarNames: string[]): VoiceStructuredEntry {
  const normalized = normalizeGujaratiHindiDigitsAndWords(transcript);
  const lower = normalized.toLowerCase();

  const wtMatch = normalized.match(/(\d+(?:\.\d+)?)\s*(?:(?:g|gm|gram|grams)\b|ગ્રામ|ग्राम)/i);
  const qtyMatch = normalized.match(
    /(\d+)\s*(?:[\w\u0A80-\u0AFF\u0900-\u097F]+\s+){0,2}(?:pcs|pieces|viti|ring|rings|bangle|bangles|chain|chains|earring|earrings|necklace|mangalsutra|વીંટી|રિંગ|બંગડી|અંગૂઠી|હાર|ચેન|अंगूठी|हार|चूड़ी|चेन|બનાવવા|बनाने)/i
  );
  const purityMatch = normalized.match(/(24\s*k|22\s*k|18\s*k|14\s*k|916|750|999|22\s*કેરેટ|22\s*कैरेट)/i);

  let purityLabel = "22K (916)";
  if (purityMatch) {
    const p = purityMatch[1];
    if (p.includes("24") || p.includes("999")) purityLabel = "24K (999)";
    else if (p.includes("18") || p.includes("750")) purityLabel = "18K (750)";
    else if (p.includes("14")) purityLabel = "14K (585)";
  }

  let productCategory: string | null = null;
  if (/ring|viti|રિંગ|વીંટી|अंगूठी/i.test(normalized)) productCategory = "Ring";
  else if (/mangalsutra|મંગળસૂત્ર|मंगलसूत्र/i.test(normalized)) productCategory = "Mangalsutra";
  else if (/bangle|bangdi|kada|બંગડી|કડું|चूड़ी|कंगन/i.test(normalized)) productCategory = "Bangle";
  else if (/necklace|haar|હાર|हार|ચોકર/i.test(normalized)) productCategory = "Necklace";
  else if (/earring|jhumka|ઝુમકા|झुमका|બુટ્ટી/i.test(normalized)) productCategory = "Earring";
  else if (/bracelet|બ્રેસલેટ|ब्रेसलेट/i.test(normalized)) productCategory = "Bracelet";
  else if (/chain|ચેન|चेन/i.test(normalized)) productCategory = "Chain";

  const matchedKarigar = matchBestKarigar(normalized, karigarNames);
  const karigarMatch = normalized.match(/([A-Za-z]+(?:\s*bhai)?|\S+ભાઈ|\S+भाई|\S+સોની|\S+सोनी)/i);

  const isGujarati =
    /[\u0A80-\u0AFF]/.test(transcript) ||
    /\b(sonu|viti|banavava|banavala|aapvu|apvu|chet|che|chhe|kri\s*do|karo|mate|haa|aapo)\b/i.test(lower);
  const isHindi = /[\u0900-\u097F]/.test(transcript);

  const isKarigarIssue =
    /assign|issue|karigar|આપ્યું|આપ્યા|આપવાનું|दिया|देना|કારીગર|कारीगर|બનાવવા|बनाने|sonu|sona|gold|સોનું|સોના/i.test(lower) ||
    Boolean(matchedKarigar || karigarMatch);

  const baseEntry: Omit<VoiceStructuredEntry, "agentReply" | "engineUsed"> = {
    transactionType: isKarigarIssue ? "KARIGAR_GOLD_ISSUE" : "PRODUCTION_ORDER",
    karigarName: matchedKarigar || (karigarMatch ? karigarMatch[1].replace(/(ને|को|ne|ko)$/iu, "").trim() : null),
    weightGrams: wtMatch ? parseFloat(wtMatch[1]) : null,
    purityLabel,
    productCategory,
    productName: productCategory ? `Ladies ${productCategory}` : null,
    quantity: qtyMatch ? parseInt(qtyMatch[1], 10) : null,
    languageDetected: isGujarati ? "Gujarati" : isHindi ? "Hindi" : "English",
    transcript,
    confidence: wtMatch && (matchedKarigar || karigarMatch) ? 92 : wtMatch ? 78 : 65,
    notes: "Parsed via Gujarati/Hindi/Romanized jewellery NLU",
  };

  return {
    ...baseEntry,
    agentReply: buildAgentReply(baseEntry),
    engineUsed: "heuristic",
  };
}

export async function extractStructuredVoiceEntry(
  transcript: string,
  karigarNames: string[]
): Promise<VoiceStructuredEntry> {
  const heuristic = heuristicParseVoice(transcript, karigarNames);
  const normalized = normalizeGujaratiHindiDigitsAndWords(transcript);

  // 1. Primary AI engine: Google AI Studio Gemini (fast, accurate Gujarati/Hindi/Romanized extraction + natural voice reply)
  if (isGeminiConfigured()) {
    const gem = await geminiExtractVoiceEntry(transcript, karigarNames, 9000);
    if (gem.ok && gem.data) {
      const p = gem.data;
      const mergedKarigar =
        (p.karigarName ? matchBestKarigar(p.karigarName, karigarNames) : null) ||
        heuristic.karigarName ||
        p.karigarName ||
        null;

      const mergedBase: Omit<VoiceStructuredEntry, "agentReply" | "engineUsed"> = {
        transactionType:
          p.transactionType && p.transactionType !== "UNKNOWN" ? p.transactionType : heuristic.transactionType,
        karigarName: mergedKarigar,
        weightGrams:
          heuristic.weightGrams ?? (typeof p.weightGrams === "number" && p.weightGrams > 0 ? p.weightGrams : null),
        purityLabel: heuristic.purityLabel || p.purityLabel || "22K (916)",
        productCategory: heuristic.productCategory ?? p.productCategory ?? null,
        productName: p.productName ?? heuristic.productName ?? null,
        quantity: heuristic.quantity ?? (typeof p.quantity === "number" && p.quantity > 0 ? p.quantity : null),
        languageDetected: heuristic.languageDetected === "Gujarati" ? "Gujarati" : p.languageDetected || heuristic.languageDetected,
        transcript,
        confidence: typeof p.confidence === "number" ? Math.max(p.confidence, heuristic.confidence) : Math.max(85, heuristic.confidence),
        notes: p.notes || "Extracted by Google AI Studio Gemini",
      };

      return {
        ...mergedBase,
        agentReply: p.agentReply?.trim() || buildAgentReply(mergedBase),
        engineUsed: "gemini",
      };
    }
  }

  // 2. Local offline fallback: Ollama
  const sysPrompt = `You extract jewellery workshop transactions from English, Gujarati, Hindi, or Romanized Gujarati/Hindi transcripts into strict JSON.
Note: "viti" / "vt" / "વીંટી" means Ring. "sonu" / "સોનું" means Gold. "sath" / "સાત" = 7, "be" / "બે" = 2.
Known karigars in this company: ${karigarNames.join(", ") || "None"}.
NEVER invent a weight if none is mentioned (use null if unsure).
Return ONLY valid JSON:
{"transactionType":"KARIGAR_GOLD_ISSUE"|"PRODUCTION_ORDER"|"PURCHASE_DRAFT"|"CUSTOMER_ORDER"|"UNKNOWN","karigarName":string|null,"weightGrams":number|null,"purityLabel":"22K (916)"|"24K (999)"|"18K (750)"|"14K (585)","productCategory":"Ring"|"Mangalsutra"|"Necklace"|"Bangle"|"Earring"|"Chain"|null,"productName":string|null,"quantity":number|null,"languageDetected":"Gujarati"|"Hindi"|"English","confidence":number,"notes":string}`;

  const ai = await ollamaChat(
    [
      { role: "system", content: sysPrompt },
      { role: "user", content: `Original: ${transcript}\nNormalized: ${normalized}` },
    ],
    { json: true, timeoutMs: 6000 }
  );

  if (ai.ok && ai.content) {
    try {
      const parsed = JSON.parse(ai.content) as Partial<VoiceStructuredEntry>;
      const mergedBase: Omit<VoiceStructuredEntry, "agentReply" | "engineUsed"> = {
        transactionType:
          parsed.transactionType && parsed.transactionType !== "UNKNOWN"
            ? parsed.transactionType
            : heuristic.transactionType,
        karigarName: heuristic.karigarName ?? parsed.karigarName ?? null,
        weightGrams:
          heuristic.weightGrams ??
          (typeof parsed.weightGrams === "number" && parsed.weightGrams > 0 ? parsed.weightGrams : null),
        purityLabel: heuristic.purityLabel ?? parsed.purityLabel ?? "22K (916)",
        productCategory: heuristic.productCategory ?? parsed.productCategory ?? null,
        productName: heuristic.productName ?? parsed.productName ?? null,
        quantity:
          heuristic.quantity ??
          (typeof parsed.quantity === "number" && parsed.quantity > 0 ? parsed.quantity : null),
        languageDetected: heuristic.languageDetected || parsed.languageDetected || "English",
        transcript,
        confidence: typeof parsed.confidence === "number" ? Math.max(parsed.confidence, heuristic.confidence) : heuristic.confidence,
        notes: parsed.notes ?? heuristic.notes,
      };
      return {
        ...mergedBase,
        agentReply: buildAgentReply(mergedBase),
        engineUsed: "ollama",
      };
    } catch {
      // Fall back to deterministic parser below
    }
  }

  return heuristic;
}
