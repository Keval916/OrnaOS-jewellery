const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

export const ALLOWED_GEMINI_VOICES = [
  "gu-in-concierge-1",
  "gu-in-techagent-1",
  "Aoede",
  "Zephyr",
  "Leda",
  "Kore",
  "Puck",
  "Charon",
  "Sulafat",
  "Vindemiatrix",
] as const;

export type GeminiVoiceName = (typeof ALLOWED_GEMINI_VOICES)[number];

export function getGeminiConfig() {
  const apiKey = process.env.GEMINI_API_KEY?.trim() || "";
  const textModel = process.env.GEMINI_TEXT_MODEL?.trim() || "gemini-3.5-flash-lite";
  const ttsModel = process.env.GEMINI_TTS_MODEL?.trim() || "gemini-3.8-flash-tts";
  const voiceName = process.env.GEMINI_TTS_VOICE?.trim() || "Aoede";
  return { apiKey, textModel, ttsModel, voiceName };
}

export function isGeminiConfigured(): boolean {
  return Boolean(getGeminiConfig().apiKey);
}

/**
 * Wraps raw 16-bit signed linear PCM (e.g. audio/L16; rate=24000; channels=1) into a standard playable RIFF WAV buffer.
 */
function wrapPcmAsWav(pcmBuffer: Buffer, sampleRate = 24000, channels = 1, bitsPerSample = 16): Buffer {
  if (pcmBuffer.length >= 4 && pcmBuffer.toString("ascii", 0, 4) === "RIFF") {
    return pcmBuffer;
  }
  const byteRate = (sampleRate * channels * bitsPerSample) / 8;
  const blockAlign = (channels * bitsPerSample) / 8;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + pcmBuffer.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // PCM format
  header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32);
  header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(pcmBuffer.length, 40);
  return Buffer.concat([header, pcmBuffer]);
}

function parseSampleRateFromMime(mimeType?: string): number {
  if (!mimeType) return 24000;
  const m = mimeType.match(/rate=(\d+)/i);
  return m ? Number(m[1]) || 24000 : 24000;
}

export interface GeminiVoiceExtraction {
  transactionType: "KARIGAR_GOLD_ISSUE" | "PRODUCTION_ORDER" | "PURCHASE_DRAFT" | "CUSTOMER_ORDER" | "UNKNOWN";
  karigarName: string | null;
  weightGrams: number | null;
  purityLabel: string | null;
  productCategory: string | null;
  productName: string | null;
  quantity: number | null;
  languageDetected: "Gujarati" | "Hindi" | "English";
  confidence: number;
  notes: string;
  agentReply: string;
}

/**
 * Extracts structured jewellery workshop transactions from Gujarati, Hindi, English, or Romanized text using Gemini.
 */
export async function geminiExtractVoiceEntry(
  transcript: string,
  karigarNames: string[],
  timeoutMs = 10000
): Promise<{ ok: boolean; data?: GeminiVoiceExtraction; error?: string }> {
  const { apiKey, textModel } = getGeminiConfig();
  if (!apiKey) return { ok: false, error: "GEMINI_API_KEY not configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const prompt = `You are OrnaOS Voice Agent, a friendly, concise jewellery workshop assistant speaking Gujarati, Hindi, or English.
Parse the user's spoken or typed command into strict JSON.
Known karigars in this company: ${karigarNames.join(", ") || "None"}.
Gujarati/Hindi vocabulary hints:
- "viti", "vt", "vinti", "વીંટી" = Ring
- "sonu", "sona", "સોનું", "सोना" = Gold
- "sath", "saat", "sat", "સાત", "सात" = 7
- "be", "bay", "nebe", "બે", "दो" = 2 ("nebe" often means "ne be" = "to [karigar] 2")
- "banavava", "banavala", "બનાવવા" = to make
- "mangalsutra", "મંગળસૂત્ર" = Mangalsutra
- "bangle", "bangdi", "kada", "બંગડી", "કડું" = Bangle
- "jhumka", "ઝુમકા", "earring" = Earring
- "haar", "necklace", "હાર" = Necklace

Rules:
- Match karigarName closely to one of the Known karigars when similar (e.g. "Mahesh Bhai Panchan" -> "Maheshbhai Panchal").
- NEVER invent a weightGrams if no weight is spoken (return null).
- Default purityLabel to "22K (916)" only when gold/sonu is mentioned without a karat.
- Set languageDetected to "Gujarati" if Gujarati script OR Romanized Gujarati words (sonu, viti, ne, che, kri do, aapvu, mate, haa, banavava) are used.
- Write a natural, short conversational "agentReply" in the SAME language asking for confirmation BEFORE posting (do NOT say it is already assigned/posted!).

Return ONLY valid JSON with these exact keys:
{
  "transactionType": "KARIGAR_GOLD_ISSUE" | "PRODUCTION_ORDER" | "PURCHASE_DRAFT" | "CUSTOMER_ORDER" | "UNKNOWN",
  "karigarName": string | null,
  "weightGrams": number | null,
  "purityLabel": "22K (916)" | "24K (999)" | "18K (750)" | "14K (585)" | null,
  "productCategory": "Ring" | "Mangalsutra" | "Necklace" | "Bangle" | "Earring" | "Chain" | "Bracelet" | null,
  "productName": string | null,
  "quantity": number | null,
  "languageDetected": "Gujarati" | "Hindi" | "English",
  "confidence": number,
  "notes": string,
  "agentReply": string
}

User command: """${transcript}"""`;

    const res = await fetch(`${GEMINI_BASE}/${textModel}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          responseMimeType: "application/json",
          temperature: 0.1,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, error: `Gemini HTTP ${res.status}` };
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return { ok: false, error: "Empty Gemini response" };

    const parsed = JSON.parse(rawText) as GeminiVoiceExtraction;
    return { ok: true, data: parsed };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : "Gemini request failed" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Transcribes recorded audio (WAV / WebM / MP4 / OGG) accurately in Gujarati, Hindi, or English via Gemini.
 */
export async function geminiTranscribeAudio(
  audioBuffer: Buffer,
  mimeType = "audio/wav",
  preferredLangHint = "Gujarati, Hindi, or English",
  timeoutMs = 15000
): Promise<{ ok: boolean; text: string; error?: string }> {
  const { apiKey, textModel } = getGeminiConfig();
  if (!apiKey) return { ok: false, text: "", error: "GEMINI_API_KEY not configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const cleanMime = mimeType.split(";")[0] || "audio/wav";
    const res = await fetch(`${GEMINI_BASE}/${textModel}:generateContent?key=${encodeURIComponent(apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              {
                text: `Transcribe this jewellery workshop voice command accurately. Expected language: ${preferredLangHint}. Preserve numbers as digits (e.g., 7, 2, 22K). Output ONLY the plain transcript text with no quotes or extra commentary.`,
              },
              {
                inlineData: {
                  mimeType: cleanMime,
                  data: audioBuffer.toString("base64"),
                },
              },
            ],
          },
        ],
        generationConfig: { temperature: 0.0 },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, text: "", error: `Gemini STT HTTP ${res.status}` };
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const text = json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";
    return { ok: Boolean(text), text };
  } catch (err) {
    return { ok: false, text: "", error: err instanceof Error ? err.message : "Gemini STT failed" };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Synthesizes natural Gujarati, Hindi, or English speech via Google AI Studio Gemini TTS.
 * Automatically tries fallback TTS models & wraps raw L16 PCM into playable audio/wav.
 */
export async function geminiSynthesizeSpeech(
  text: string,
  requestedVoice?: string,
  timeoutMs = 15000
): Promise<{ ok: boolean; audioBuffer?: Buffer; mimeType?: string; modelUsed?: string; voiceUsed?: string; error?: string }> {
  const { apiKey, ttsModel, voiceName: defaultVoice } = getGeminiConfig();
  if (!apiKey) return { ok: false, error: "GEMINI_API_KEY not configured" };

  // Validate against Google AI Studio supported voice names; fall back gracefully (e.g. if user requests unsupported "Tavi")
  const normalizedReq = requestedVoice?.trim().toLowerCase();
  const matchedVoice = ALLOWED_GEMINI_VOICES.find((v) => v.toLowerCase() === normalizedReq);
  const voiceToUse = matchedVoice || (ALLOWED_GEMINI_VOICES.find((v) => v.toLowerCase() === defaultVoice.toLowerCase()) ?? "Aoede");

  const modelsToTry = Array.from(
    new Set([ttsModel, "gemini-3.8-flash-tts", "gemini-3.8-flash-lite-tts", "gemini-3.1-flash-tts-preview", "gemini-2.5-flash-preview-tts"])
  );

  // Normalize mixed English jewellery terms & units for pure, natural Gujarati pronunciation
  const isGujarati = /[\u0A80-\u0AFF]/.test(text);
  const spokenText = isGujarati
    ? text
        .replace(/₹\s*([\d,]+(?:\.\d+)?)/g, "$1 રૂપિયા")
        .replace(/(\d+(?:\.\d+)?)\s*(?:gm|g)\b/gi, "$1 ગ્રામ")
        .replace(/\bpcs\b/gi, "પીસ")
        .replace(/\b22K\b/gi, "22 કેરેટ")
        .replace(/\b24K\b/gi, "24 કેરેટ")
        .replace(/\b18K\b/gi, "18 કેરેટ")
        .replace(/\b14K\b/gi, "14 કેરેટ")
        .replace(/\bOrnaOS\b/gi, "ઓર્નાઓએસ")
        .replace(/\bOrnaAI\b/gi, "ઓર્ના એઆઈ")
        .replace(/\bJob\s*Card\b/gi, "જોબ કાર્ડ")
        .replace(/\bKarigar\b/gi, "કારીગર")
        .replace(/\bGold\b/gi, "સોનું")
        .replace(/\bSilver\b/gi, "ચાંદી")
        .replace(/\bConfirm\b/gi, "કન્ફર્મ")
        .replace(/\bCancel\b/gi, "રદ")
        .replace(/\bAccount\b/gi, "ખાતું")
        .replace(/\bInvoice\b/gi, "બિલ")
        .replace(/\bOrder\b/gi, "ઓર્ડર")
        .replace(/\bShowroom\b/gi, "શોરૂમ")
        .replace(/\bStock\b/gi, "સ્ટોક")
        .replace(/\bRate\b/gi, "ભાવ")
        .replace(/\bPending\b/gi, "બાકી")
        .replace(/\bCompleted\b/gi, "પૂર્ણ")
        .replace(/\bYes\b/gi, "હા")
        .replace(/\bFree\b/gi, "ફ્રી")
        .replace(/\bBusy\b/gi, "વ્યસ્ત")
        .replace(/\bActive\b/gi, "ચાલુ")
        .replace(/\(916\)|\(999\)|\(750\)|\(585\)/g, "")
        .replace(/\s+/g, " ")
        .trim()
    : text;

  const isHindi = !isGujarati && /[\u0900-\u097F]/.test(text);
  const speechLangCode = isGujarati ? "gu-IN" : isHindi ? "hi-IN" : "en-IN";
  // Prefer Google's official native Gujarati voices (gu-in-concierge-1 / gu-in-techagent-1) for pure Gujarati accent
  const interactionsVoice =
    isGujarati && !voiceToUse.startsWith("gu-in-")
      ? "gu-in-concierge-1"
      : voiceToUse;
  const styleInstruction = isGujarati
    ? "Native Gujarati speaker from Gujarat, India. Warm, clear, natural, polite conversational tone with pure authentic Gujarati pronunciation, rhythm, and intonation."
    : isHindi
      ? "Native Hindi speaker from India. Warm, clear, natural, polite conversational tone with authentic Indian Hindi pronunciation and intonation."
      : "Warm, clear, natural, polite Indian English conversational tone.";

  let lastError = "TTS failed";

  // 1. Primary: Official Gemini 3.8 Flash-Lite TTS (fast, high quota) then Flash TTS via v1beta/interactions
  const interactionsModels = Array.from(new Set(["gemini-3.8-flash-lite-tts", ttsModel, "gemini-3.8-flash-tts"]));
  for (const model of interactionsModels) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
        method: "POST",
        headers: {
          "x-goog-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          input: [
            {
              type: "user_input",
              content: [
                {
                  type: "text",
                  text: spokenText,
                  annotations: [
                    {
                      type: "speech_metadata",
                      style: styleInstruction,
                    },
                  ],
                },
              ],
            },
          ],
          response_format: { type: "audio" },
          generation_config: {
            speech_config: [{ voice: interactionsVoice, language: speechLangCode }],
          },
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        const errBody = await res.text().catch(() => "");
        lastError = `${model} interactions HTTP ${res.status}${errBody ? `: ${errBody.slice(0, 120)}` : ""}`;
        continue;
      }

      const json = (await res.json()) as {
        steps?: Array<{
          type?: string;
          content?: Array<{ type?: string; data?: string; mime_type?: string }>;
        }>;
      };
      let audioPart: { data?: string; mime_type?: string } | undefined;
      for (const step of json.steps || []) {
        if (step.type !== "model_output") continue;
        for (const item of step.content || []) {
          if (item.type === "audio" && item.data) audioPart = item;
        }
      }
      if (!audioPart?.data) {
        lastError = `${model} interactions returned no audio`;
        continue;
      }

      const rawBuf = Buffer.from(audioPart.data, "base64");
      const sampleRate = parseSampleRateFromMime(audioPart.mime_type);
      const wavBuf = wrapPcmAsWav(rawBuf, sampleRate, 1, 16);

      return {
        ok: true,
        audioBuffer: wavBuf,
        mimeType: "audio/wav",
        modelUsed: `${model} (${speechLangCode})`,
        voiceUsed: interactionsVoice,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : `${model} interactions error`;
    } finally {
      clearTimeout(timer);
    }
  }

  // 2. Fallback: Classic generateContent endpoint (older preview TTS models only accept prebuilt voice names)
  const classicVoice = voiceToUse.startsWith("gu-in-") ? "Aoede" : voiceToUse;
  const ttsPrompt = spokenText;
  for (const model of modelsToTry) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(`${GEMINI_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: ttsPrompt }] }],
          generationConfig: {
            responseModalities: ["AUDIO"],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: classicVoice },
              },
            },
          },
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        lastError = `${model} HTTP ${res.status}`;
        continue;
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
        }>;
      };
      const inline = json.candidates?.[0]?.content?.parts?.[0]?.inlineData;
      if (!inline?.data) {
        lastError = `${model} returned no audio`;
        continue;
      }

      const rawBuf = Buffer.from(inline.data, "base64");
      const sampleRate = parseSampleRateFromMime(inline.mimeType);
      const wavBuf = wrapPcmAsWav(rawBuf, sampleRate, 1, 16);

      return {
        ok: true,
        audioBuffer: wavBuf,
        mimeType: "audio/wav",
        modelUsed: model,
        voiceUsed: voiceToUse,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : `${model} error`;
    } finally {
      clearTimeout(timer);
    }
  }

  return { ok: false, error: lastError };
}

export interface KarigarWorkloadSnapshot {
  id: string;
  name: string;
  karigarType: string;
  maxConcurrentJobs: number;
  activeJobCount: number;
  activePieces: number;
  isFree: boolean;
  goldBalanceFineG: number;
  activeJobsSummary: string;
}

export interface WorkshopContextSnapshot {
  karigars: KarigarWorkloadSnapshot[];
  pendingOrdersCount: number;
  vaultBalanceFineG: number;
  todaySalesTotal: number;
  todayInvoicesCount: number;
}

export interface VoiceAgentTurnResult {
  intent: "QUERY" | "TRANSACTION" | "SPLIT_GOLD_ENTRY" | "CONFIRM_YES" | "CONFIRM_NO";
  languageDetected: "Gujarati" | "Hindi" | "English";
  agentReply: string;
  confidence: number;
  parsed?: {
    transactionType: "KARIGAR_GOLD_ISSUE" | "SPLIT_GOLD_ENTRY" | "PRODUCTION_ORDER" | "COMPANY_GOLD_CREDIT";
    karigarName: string | null;
    weightGrams: number | null;
    accountCreditGrams: number | null;
    totalGoldGrams: number | null;
    purityLabel: string | null;
    productCategory: string | null;
    productName: string | null;
    quantity: number | null;
    notes: string;
  };
}

/**
 * Unified multi-turn conversational AI Voice Agent backed by Google AI Studio Gemini.
 * Receives REAL live PostgreSQL context (karigar workloads, pending jobs, fine gold balances, vault, sales)
 * and NEVER invents business numbers.
 */
export async function geminiVoiceAgentTurn(
  transcript: string,
  context: WorkshopContextSnapshot,
  history: Array<{ role: "user" | "assistant"; text: string }> = [],
  hasPendingConfirmation = false,
  timeoutMs = 11000
): Promise<{ ok: boolean; data?: VoiceAgentTurnResult; error?: string }> {
  const { apiKey, textModel } = getGeminiConfig();
  if (!apiKey) return { ok: false, error: "GEMINI_API_KEY not configured" };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  const karigarContextText = context.karigars
    .map(
      (k) =>
        `- ${k.name} (${k.karigarType}): ${k.isFree ? "FREE" : "BUSY"} | activeJobs=${k.activeJobCount}/${k.maxConcurrentJobs} | activePieces=${k.activePieces} | fineGoldOutstanding=${k.goldBalanceFineG.toFixed(2)}g | jobs=[${k.activeJobsSummary || "none"}]`
    )
    .join("\n");

  const historyText = history
    .slice(-6)
    .map((m) => `${m.role === "user" ? "User" : "Assistant"}: ${m.text}`)
    .join("\n");

  const prompt = `You are OrnaOS Voice Agent, a smart, polite, concise jewellery workshop assistant speaking Gujarati, Hindi, or English.

LIVE DATABASE SNAPSHOT (TRUTH — DO NOT INVENT NUMBERS):
Karigars:
${karigarContextText || "- No active karigars"}
Pending Production Orders: ${context.pendingOrdersCount}
Company Raw Gold Vault Balance (fine): ${context.vaultBalanceFineG.toFixed(2)}g
Today's Sales: ₹${context.todaySalesTotal.toFixed(2)} (${context.todayInvoicesCount} invoices)
Pending Confirmation Card Visible Right Now: ${hasPendingConfirmation ? "YES" : "NO"}

Recent conversation:
${historyText || "(none)"}

User's latest message: """${transcript}"""

Classify intent strictly into one of:
1. "CONFIRM_YES" — ONLY if Pending Confirmation Card is YES and user approves (e.g. "yes", "ok", "confirm", "haa", "હા", "કરી દો", "हाँ", "कर दो", "proceed", "ha").
2. "CONFIRM_NO" — ONLY if Pending Confirmation Card is YES and user cancels (e.g. "no", "cancel", "na", "ના", "રદ કરો", "नहीं").
3. "SPLIT_GOLD_ENTRY" — User wants to split gold between a karigar AND company account in one command (e.g. "i have 7 gram gold, give 3g to rameshbhai and 4g credit to our account").
   - totalGoldGrams = 7, weightGrams (to karigar) = 3, accountCreditGrams (to RAW_VAULT account) = 4.
4. "TRANSACTION" — User wants to issue/assign gold to a karigar OR credit gold to company account OR create a production order.
5. "QUERY" — User is asking a question to CHECK karigar availability/workload/gold balance/free karigars/sales/orders (e.g. "રમેશભાઈ માટે આપણી પાસે કામ છે જો એ ફ્રી હોય ને તો મને કહો ને...", "who is free?", "today's sales", "how much gold is with Rameshbhai?").

Vocabulary hints:
- "viti", "vt", "vinti", "વીંટી" = Ring; "sonu", "sona", "સોનું" = Gold; "sath", "સાત" = 7; "be", "nebe", "બે" = 2; "tran", "ત્રણ" = 3; "char", "ચાર" = 4.
- Match karigarName to the EXACT name from LIVE DATABASE SNAPSHOT when similar (e.g. "રમેશભાઈ" -> "Rameshbhai Soni", "મહેશભાઈ" -> "Maheshbhai Panchal").
- For "QUERY": answer clearly and concisely using EXACT live DB numbers in the SAME language as the user (say whether the karigar is free or busy, exact active job count, pieces, stages, and fine gold outstanding; mention a free karigar if busy).
- ORNAOS DOMAIN TRUTH RULES (ACT LIKE A REAL EXPERT JEWELLER & ACCOUNTANT):
  1. Gross vs Fine: All balances & Pending Balance cards are in FINE GOLD (24K = 100%). Entry forms take GROSS weight × Purity% ÷ 100 = Fine. Example: 0.990 g entered at 22K (91.6%) = 0.9068 g fine (leaves 0.084 g). To clear 0.990 g fine exactly, use 24K (999) or enter 1.081 g at 22K.
  2. No-Negative Balance Rule: Never suggest receiving/deducting (OUT) more gold than a karigar's current pending balance.
  3. How to fix Check Diff / Shortage / Trial Balance:
     - Karigar Check Diff: Open /manufacturing/karigars -> click the blinking "Check Diff" badge -> click "Sync Balance from Ledger" or "Go to Ledger & Highlight Fix Form".
     - Gold Intelligence SHORTAGE: Open /gold-intelligence -> click "Locate & Fix →" to jump directly to the source page.
     - OrnaBooks Trial Balance: Open /ornabooks -> review & approve pending vouchers so Dr = Cr.
     - Full training: Open /guide -> Calculators tab.
  4. Pricing: Total = (Net Wt × (1 + Wastage%) × Live Rate) + Making + Stone + 3% GST (1.5% CGST + 1.5% SGST).
  5. Strict Honesty: NEVER invent numbers, weights, rates, karigar names, or balances. If unsure, ask the user clearly or tell them the exact menu to check.
- For "TRANSACTION" or "SPLIT_GOLD_ENTRY": NEVER claim it is already posted! Write a short polite confirmation question in the SAME language asking the user to say "Yes / હા" or click Confirm.
- NEVER invent weights. Use null if no weight was spoken.

Return ONLY valid JSON:
{
  "intent": "QUERY" | "TRANSACTION" | "SPLIT_GOLD_ENTRY" | "CONFIRM_YES" | "CONFIRM_NO",
  "languageDetected": "Gujarati" | "Hindi" | "English",
  "agentReply": string,
  "confidence": number,
  "parsed": {
    "transactionType": "KARIGAR_GOLD_ISSUE" | "SPLIT_GOLD_ENTRY" | "PRODUCTION_ORDER" | "COMPANY_GOLD_CREDIT",
    "karigarName": string | null,
    "weightGrams": number | null,
    "accountCreditGrams": number | null,
    "totalGoldGrams": number | null,
    "purityLabel": "22K (916)" | "24K (999)" | "18K (750)" | "14K (585)" | null,
    "productCategory": "Ring" | "Mangalsutra" | "Necklace" | "Bangle" | "Earring" | "Chain" | "Bracelet" | null,
    "productName": string | null,
    "quantity": number | null,
    "notes": string
  } | null
}`;

  const modelsToTry = Array.from(new Set([textModel, "gemini-3.1-flash-lite", "gemini-2.5-flash-lite", "gemini-3-flash-preview"]));
  let lastError = "Gemini agent error";
  for (const model of modelsToTry) {
    const attemptController = new AbortController();
    const attemptTimer = setTimeout(() => attemptController.abort(), timeoutMs);
    try {
      const res = await fetch(`${GEMINI_BASE}/${model}:generateContent?key=${encodeURIComponent(apiKey)}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.15,
          },
        }),
        signal: attemptController.signal,
      });

      if (!res.ok) {
        lastError = `${model} HTTP ${res.status}`;
        continue;
      }
      const json = (await res.json()) as {
        candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      };
      const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!rawText) {
        lastError = `${model} empty response`;
        continue;
      }
      return { ok: true, data: JSON.parse(rawText) as VoiceAgentTurnResult };
    } catch (err) {
      lastError = err instanceof Error ? err.message : `${model} error`;
    } finally {
      clearTimeout(attemptTimer);
    }
  }
  clearTimeout(timer);
  return { ok: false, error: lastError };
}
