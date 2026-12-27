import { NextResponse } from "next/server";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { fetchAhmedabadLiveRates } from "@/lib/rates/ahmedabad";
import { extractStructuredVoiceEntry, transcribeAudioWithWhisper } from "@/lib/ai/whisper";
import { isAbusiveMessage } from "@/lib/ai/intent-parser";
import {
  geminiTranscribeAudio,
  geminiVoiceAgentTurn,
  isGeminiConfigured,
  type KarigarWorkloadSnapshot,
  type WorkshopContextSnapshot,
} from "@/lib/ai/gemini";

function detectLanguage(text: string): "Gujarati" | "Hindi" | "English" {
  if (
    /[\u0A80-\u0AFF]/.test(text) ||
    /\b(sonu|viti|banavava|aapo|aapvu|che|chhe|kri\s*do|karo|mate|haa|free\s*che|ketlu|kaam|kam|tamari|amari)\b/i.test(text)
  ) {
    return "Gujarati";
  }
  if (/[\u0900-\u097F]/.test(text) || /\b(sona|karigar|kitna|kaam|diya|karo|haan|nahi)\b/i.test(text)) {
    return "Hindi";
  }
  return "English";
}

function deterministicConfirmCheck(text: string): "YES" | "NO" | null {
  const t = text.trim().toLowerCase();
  if (/^(yes|yeah|yep|ok|okay|confirm|proceed|done|haa|ha|han|ji|હા|હા\s*કરી\s*દો|કરી\s*દો|કન્ફર્મ|हाँ|हां|कर\s*दो)$/i.test(t)) {
    return "YES";
  }
  if (/^(no|nope|cancel|stop|na|nahi|ના|રદ\s*કરો|નહીં|नहीं|रद्द)$/i.test(t)) {
    return "NO";
  }
  return null;
}

function deterministicSplitCheck(
  transcript: string,
  karigarNames: string[]
): {
  totalGoldGrams: number;
  weightGrams: number;
  accountCreditGrams: number;
  karigarName: string | null;
  purityLabel: string;
} | null {
  const norm = transcript
    .replace(/[\u0AE6-\u0AEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0ae6))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));

  const hasAccountWord = /\b(account|vault|credit|khata|खाता|ખાતા|ખાતે|અકાઉન્ટ|ઓફિસ|office|our\s+account)\b/i.test(norm);
  if (!hasAccountWord) return null;

  // Match all `<num> gram/g` occurrences
  const matches = [...norm.matchAll(/(\d+(?:\.\d+)?)\s*(?:(?:g|gm|gram|grams)\b|ગ્રામ|ग्राम)/gi)].map((m) =>
    parseFloat(m[1])
  );
  if (matches.length < 2) return null;

  const giveMatch = norm.match(
    /(?:give|given|issue|assign|to|આપ(?:ો|્યું|્યા)?|દિ(?:યા|ધું)?)\s*(?:(\d+(?:\.\d+)?)\s*(?:g|gm|grams?|ગ્રામ|ग्राम))/i
  );
  const creditMatch = norm.match(
    /(\d+(?:\.\d+)?)\s*(?:g|gm|grams?|ગ્રામ|ग्राम)\s*(?:credit|add|deposit|to\s+our\s+account|in\s+account|account|vault|ખાતે|ખાતા|जमा|खाते)/i
  );

  let total = matches[0];
  let toKarigar = giveMatch ? parseFloat(giveMatch[1]) : matches.length >= 3 ? matches[1] : matches[0];
  let toAccount = creditMatch ? parseFloat(creditMatch[1]) : matches.length >= 3 ? matches[2] : matches[1];

  if (matches.length === 2 && !giveMatch && !creditMatch) {
    toKarigar = matches[0];
    toAccount = matches[1];
    total = Number((toKarigar + toAccount).toFixed(4));
  } else if (Math.abs(toKarigar + toAccount - total) > 0.05) {
    total = Number((toKarigar + toAccount).toFixed(4));
  }

  const lower = norm.toLowerCase();
  const matchedKarigar =
    karigarNames.find((k) => {
      const first = k.toLowerCase().split(/\s+/)[0].replace(/bhai$/, "");
      return lower.includes(k.toLowerCase()) || (first.length >= 4 && lower.includes(first));
    }) ||
    (/રમેશ|रमेश|ramesh/i.test(norm) ? karigarNames.find((k) => /ramesh/i.test(k)) || "Rameshbhai" : null) ||
    (/મહેશ|महेश|mahesh/i.test(norm) ? karigarNames.find((k) => /mahesh/i.test(k)) || "Maheshbhai" : null);

  let purityLabel = "22K (916)";
  if (/24\s*k|999/i.test(norm)) purityLabel = "24K (999)";
  else if (/18\s*k|750/i.test(norm)) purityLabel = "18K (750)";
  else if (/14\s*k|585/i.test(norm)) purityLabel = "14K (585)";

  return {
    totalGoldGrams: total,
    weightGrams: toKarigar,
    accountCreditGrams: toAccount,
    karigarName: matchedKarigar,
    purityLabel,
  };
}

function buildDeterministicKarigarQueryReply(
  transcript: string,
  ctx: WorkshopContextSnapshot,
  lang: "Gujarati" | "Hindi" | "English"
): string {
  const lower = transcript.toLowerCase();
  const target =
    ctx.karigars.find((k) => {
      const first = k.name.toLowerCase().split(/\s+/)[0].replace(/bhai$/, "");
      return lower.includes(k.name.toLowerCase()) || (first.length >= 4 && lower.includes(first));
    }) ||
    (/રમેશ|रमेश/i.test(transcript) ? ctx.karigars.find((k) => /ramesh/i.test(k.name)) : undefined) ||
    (/મહેશ|महेश/i.test(transcript) ? ctx.karigars.find((k) => /mahesh/i.test(k.name)) : undefined);

  const freeList = ctx.karigars.filter((k) => k.isFree).map((k) => k.name);

  if (target) {
    if (lang === "Gujarati") {
      return `${target.name} હાલમાં ${target.isFree ? "ફ્રી છે" : "વ્યસ્ત છે"} (${target.activeJobCount}/${target.maxConcurrentJobs} એક્ટિવ જોબ, ${target.activePieces} પીસ). બાકી ફાઇન ગોલ્ડ: ${target.goldBalanceFineG.toFixed(2)}g.${target.activeJobsSummary ? ` ચાલુ કામ: ${target.activeJobsSummary}.` : ""}${!target.isFree && freeList.length > 0 ? ` ફ્રી કારીગર: ${freeList.join(", ")}.` : ""}`;
    }
    if (lang === "Hindi") {
      return `${target.name} अभी ${target.isFree ? "फ्री हैं" : "व्यस्त हैं"} (${target.activeJobCount}/${target.maxConcurrentJobs} एक्टिव जॉब, ${target.activePieces} पीस). बकाया फाइन गोल्ड: ${target.goldBalanceFineG.toFixed(2)}g.${!target.isFree && freeList.length > 0 ? ` फ्री कारीगर: ${freeList.join(", ")}.` : ""}`;
    }
    return `${target.name} is currently ${target.isFree ? "FREE" : "BUSY"} (${target.activeJobCount}/${target.maxConcurrentJobs} active jobs, ${target.activePieces} pcs). Outstanding fine gold: ${target.goldBalanceFineG.toFixed(2)}g.${target.activeJobsSummary ? ` Active: ${target.activeJobsSummary}.` : ""}${!target.isFree && freeList.length > 0 ? ` Free karigars: ${freeList.join(", ")}.` : ""}`;
  }

  if (lang === "Gujarati") {
    return `હાલમાં ${freeList.length > 0 ? `ફ્રી કારીગરો: ${freeList.join(", ")}` : "બધા કારીગરો વ્યસ્ત છે"}. પેન્ડિંગ ઓર્ડર: ${ctx.pendingOrdersCount}. વોલ્ટ ગોલ્ડ: ${ctx.vaultBalanceFineG.toFixed(2)}g. આજનું વેચાણ: ₹${ctx.todaySalesTotal.toFixed(0)}.`;
  }
  return `Currently ${freeList.length > 0 ? `free karigars: ${freeList.join(", ")}` : "all karigars are busy"}. Pending orders: ${ctx.pendingOrdersCount}. Vault balance: ${ctx.vaultBalanceFineG.toFixed(2)}g fine. Today's sales: ₹${ctx.todaySalesTotal.toFixed(0)}.`;
}

async function loadWorkshopContext(companyId: string): Promise<WorkshopContextSnapshot> {
  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [karigars, pendingOrdersCount, vaultEntries, todaySales] = await Promise.all([
    prisma.karigar.findMany({
      where: { companyId, isActive: true },
      include: {
        jobCards: {
          where: { currentStage: { not: "COMPLETED" } },
          select: { jobCardNo: true, currentStage: true, batchQty: true, remainingGoldG: true },
        },
      },
      orderBy: { name: "asc" },
    }),
    prisma.productionOrder.count({
      where: { companyId, status: { in: ["PLANNED", "IN_PROGRESS"] } },
    }),
    prisma.metalLedgerEntry.findMany({
      where: { companyId, accountScope: "RAW_VAULT" },
      select: { direction: true, fineWeightG: true },
    }),
    prisma.saleInvoice.findMany({
      where: { companyId, soldAt: { gte: startOfDay } },
      select: { grandTotal: true },
    }),
  ]);

  let vaultFine = D(0);
  for (const e of vaultEntries) {
    vaultFine = e.direction === "IN" ? vaultFine.plus(e.fineWeightG.toString()) : vaultFine.minus(e.fineWeightG.toString());
  }

  let todaySalesTotal = D(0);
  for (const s of todaySales) {
    todaySalesTotal = todaySalesTotal.plus(s.grandTotal.toString());
  }

  const karigarSnapshots: KarigarWorkloadSnapshot[] = karigars.map((k) => {
    const activeJobCount = k.jobCards.length;
    const activePieces = k.jobCards.reduce((sum, j) => sum + j.batchQty, 0);
    const activeJobsSummary = k.jobCards
      .slice(0, 4)
      .map((j) => `${j.jobCardNo} (${j.batchQty}pcs ${j.currentStage})`)
      .join(", ");
    return {
      id: k.id,
      name: k.name,
      karigarType: k.karigarType,
      maxConcurrentJobs: k.maxConcurrentJobs,
      activeJobCount,
      activePieces,
      isFree: activeJobCount < k.maxConcurrentJobs,
      goldBalanceFineG: Number(k.goldBalanceFineG.toString()),
      activeJobsSummary,
    };
  });

  return {
    karigars: karigarSnapshots,
    pendingOrdersCount,
    vaultBalanceFineG: Number(vaultFine.toFixed(4)),
    todaySalesTotal: Number(todaySalesTotal.toFixed(2)),
    todayInvoicesCount: todaySales.length,
  };
}

export async function POST(req: Request) {
  try {
    const session = await getActiveSession();
    if (!session) {
      return NextResponse.json({ error: "Session expired. Please sign in again." }, { status: 401 });
    }
    if (!session.user.aiEnabled) {
      return NextResponse.json({ error: "AI features are disabled for this company" }, { status: 403 });
    }
    if (!hasModuleAccess(session.user, "AI_VOICE") || !hasAiFeatureAccess(session.user, "AI_VOICE_INPUT")) {
      return NextResponse.json({ error: "AI voice input is not included in this license" }, { status: 403 });
    }
    if (!hasModuleAccess(session.user, "MANUFACTURING")) {
      return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
    }

    const companyId = session.user.companyId;
    const ctx = await loadWorkshopContext(companyId);
    const karigarNames = ctx.karigars.map((k) => k.name);

    let transcript = "";
    let sttWarning: string | undefined;
    let history: Array<{ role: "user" | "assistant"; text: string }> = [];
    let hasPendingConfirmation = false;

    const contentType = req.headers.get("content-type") || "";
    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const audio = form.get("audio");
      const langHint = typeof form.get("lang") === "string" ? String(form.get("lang")) : "Gujarati, Hindi, or English";
      const rawHistory = form.get("history");
      if (typeof rawHistory === "string") {
        try {
          history = JSON.parse(rawHistory) as Array<{ role: "user" | "assistant"; text: string }>;
        } catch {
          history = [];
        }
      }
      hasPendingConfirmation = form.get("hasPendingConfirmation") === "true";

      if (!(audio instanceof File)) {
        return NextResponse.json({ error: "No audio file uploaded" }, { status: 400 });
      }
      const buf = Buffer.from(await audio.arrayBuffer());

      if (isGeminiConfigured()) {
        const gemStt = await geminiTranscribeAudio(buf, audio.type || "audio/wav", langHint);
        if (gemStt.ok && gemStt.text) transcript = gemStt.text;
        else sttWarning = gemStt.error;
      }

      if (!transcript) {
        const whisperRes = await transcribeAudioWithWhisper(buf);
        if (whisperRes.ok && whisperRes.text) transcript = whisperRes.text;
        else if (!sttWarning) sttWarning = whisperRes.error;
      }

      if (!transcript) {
        return NextResponse.json({
          transcript: "",
          parsed: null,
          warning:
            sttWarning ||
            "Could not transcribe audio clearly. Please speak closer to the mic or type Gujarati/Hindi/English below.",
        });
      }
    } else {
      let body: {
        transcript?: string;
        history?: Array<{ role: "user" | "assistant"; text: string }>;
        hasPendingConfirmation?: boolean;
      };
      try {
        body = (await req.json()) as typeof body;
      } catch {
        return NextResponse.json({ error: "Invalid request payload" }, { status: 400 });
      }
      if (!body.transcript?.trim()) {
        return NextResponse.json({ error: "Please speak or enter a Gujarati/Hindi/English command first." }, { status: 400 });
      }
      transcript = body.transcript.trim();
      history = Array.isArray(body.history) ? body.history : [];
      hasPendingConfirmation = Boolean(body.hasPendingConfirmation);
    }

    const fallbackLang = detectLanguage(transcript);

    // 0. Strict profanity / bad-word guardrail (never process abusive voice input)
    if (isAbusiveMessage(transcript)) {
      return NextResponse.json({
        transcript,
        intent: "GUARDRAIL_BLOCKED",
        languageDetected: fallbackLang,
        reply:
          fallbackLang === "Gujarati"
            ? "મહેરબાની કરીને યોગ્ય ભાષાનો ઉપયોગ કરો. હું ફક્ત OrnaOS શોરૂમ અને વર્કશોપ સંબંધિત માન્ય પ્રશ્નોના જ જવાબ આપી શકું છું."
            : fallbackLang === "Hindi"
              ? "कृपया शालीन भाषा का उपयोग करें। मैं केवल OrnaOS शोरूम और वर्कशॉप से जुड़े वैध प्रश्नों के ही उत्तर दे सकता हूँ।"
              : "Please use respectful language. I can only answer valid OrnaOS showroom and workshop questions.",
        parsed: null,
        engineUsed: "guardrail",
      });
    }

    // 1. Immediate voice confirmation handling when a confirmation card is active
    if (hasPendingConfirmation) {
      const quickConfirm = deterministicConfirmCheck(transcript);
      if (quickConfirm === "YES") {
        return NextResponse.json({
          transcript,
          intent: "CONFIRM_YES",
          languageDetected: fallbackLang,
          reply: fallbackLang === "Gujarati" ? "જી, કન્ફર્મ કરી રહ્યો છું..." : fallbackLang === "Hindi" ? "जी, कन्फर्म कर रहा हूँ..." : "Confirmed, posting now...",
          parsed: null,
          engineUsed: "deterministic",
        });
      }
      if (quickConfirm === "NO") {
        return NextResponse.json({
          transcript,
          intent: "CONFIRM_NO",
          languageDetected: fallbackLang,
          reply: fallbackLang === "Gujarati" ? "ઠીક છે, આ એન્ટ્રી રદ કરી દીધી છે." : fallbackLang === "Hindi" ? "ठीक है, यह प्रविष्टि रद्द कर दी गई है।" : "Cancelled this pending entry.",
          parsed: null,
          engineUsed: "deterministic",
        });
      }
    }

    // 1.5. Instant Live Gold Rate voice query (available across ALL modules!)
    // Falls back cleanly to live Ahmedabad bullion feed if company rates table is empty.
    if (/gold\s*rate|silver\s*rate|live\s*rate|bhav|સોનાનો\s*ભાવ|આજનો\s*ભાવ|सोने\s*का\s*भाव|आज\s*का\s*रेट/i.test(transcript)) {
      const latestRates = await prisma.metalRate.findMany({
        where: { companyId },
        orderBy: { effectiveAt: "desc" },
        take: 25,
      });
      let r24 = latestRates.find((r) => r.purityLabel.includes("24K")) ? Number(latestRates.find((r) => r.purityLabel.includes("24K"))!.ratePerGram) : null;
      let r22 = latestRates.find((r) => r.purityLabel.includes("22K")) ? Number(latestRates.find((r) => r.purityLabel.includes("22K"))!.ratePerGram) : null;
      let r18 = latestRates.find((r) => r.purityLabel.includes("18K")) ? Number(latestRates.find((r) => r.purityLabel.includes("18K"))!.ratePerGram) : null;
      let sourceNote = "";

      if (!r24 && !r22) {
        const live = await fetchAhmedabadLiveRates();
        if (live.ok) {
          r24 = live.gold24kPerGram;
          r22 = live.gold22kPerGram;
          r18 = live.gold18kPerGram;
          sourceNote = fallbackLang === "Gujarati" ? " (અમદાવાદ લાઇવ)" : fallbackLang === "Hindi" ? " (अहमदाबाद लाइव)" : " (Ahmedabad live)";
        }
      }

      let reply: string;
      if (!r24 && !r22 && !r18) {
        reply =
          fallbackLang === "Gujarati"
            ? "હજુ સુધી તમારા સ્ટોરમાં સોનાના ભાવ સેટ નથી અને લાઇવ ફીડ પણ બંધ છે. કૃપા કરીને Gold & Silver Rates પેજ પર ભાવ અપડેટ કરો."
            : fallbackLang === "Hindi"
            ? "अभी आपके स्टोर में सोने के भाव सेट नहीं हैं और लाइव फीड उपलब्ध नहीं है। कृपया Gold & Silver Rates पेज पर भाव अपडेट करें।"
            : "No store gold rates are configured yet and the live feed is unreachable. Please open /rates to set today's rate.";
      } else {
        const f = (n: number | null) => (n ? `₹${Math.round(n).toLocaleString("en-IN")}` : "સેટ નથી");
        const fEn = (n: number | null) => (n ? `₹${Math.round(n).toLocaleString("en-IN")}` : "not set");
        reply =
          fallbackLang === "Gujarati"
            ? `હાલના સોનાના ભાવ${sourceNote} — 24 કેરેટ: ${f(r24)} પ્રતિ ગ્રામ, 22 કેરેટ: ${f(r22)} પ્રતિ ગ્રામ, 18 કેરેટ: ${f(r18)} પ્રતિ ગ્રામ.`
            : fallbackLang === "Hindi"
            ? `अभी के सोने के भाव${sourceNote} — 24K: ${fEn(r24)}/g, 22K: ${fEn(r22)}/g, 18K: ${fEn(r18)}/g.`
            : `Current gold rates${sourceNote} — 24K: ${fEn(r24)}/g, 22K: ${fEn(r22)}/g, 18K: ${fEn(r18)}/g.`;
      }

      return NextResponse.json({
        transcript,
        intent: "QUERY",
        languageDetected: fallbackLang,
        reply,
        parsed: null,
        engineUsed: sourceNote ? "ahmedabad-live" : "store-rates",
      });
    }

    // 1.6. 3D CAD Design Studio voice prompt handoff
    if (/\b(cad|3d|stl|blueprint)\b|ડિઝાઇન\s*બનાવ|डिज़ाइन\s*बना/i.test(transcript)) {
      const reply =
        fallbackLang === "Gujarati"
          ? `જી, "${transcript}" માટે 3D CAD ડિઝાઇન તૈયાર કરવા વર્કશોપ 3D CAD Studio (/manufacturing/designs) ખોલો — ત્યાંથી તરત જ STL અને બ્લુપ્રિન્ટ મળી જશે.`
          : `To generate the 3D CAD mesh and blueprint for "${transcript}", open Workshop → 3D CAD Studio (/manufacturing/designs). You can dictate directly inside the Voice Design Prompt tool there.`;
      return NextResponse.json({
        transcript,
        intent: "QUERY",
        languageDetected: fallbackLang,
        reply,
        parsed: null,
        engineUsed: "deterministic-cad",
      });
    }

    // 2. Check deterministic split-gold pattern first so numbers are always 100% exact
    const detSplit = deterministicSplitCheck(transcript, karigarNames);

    // 3. Conversational Google AI Studio Gemini Agent with REAL live DB snapshot
    if (isGeminiConfigured()) {
      const turn = await geminiVoiceAgentTurn(transcript, ctx, history, hasPendingConfirmation);
      if (turn.ok && turn.data) {
        const d = turn.data;
        if (d.intent === "CONFIRM_YES" || d.intent === "CONFIRM_NO") {
          return NextResponse.json({
            transcript,
            intent: d.intent,
            languageDetected: d.languageDetected || fallbackLang,
            reply: d.agentReply,
            parsed: null,
            engineUsed: "gemini",
          });
        }

        if (d.intent === "QUERY" && !detSplit) {
          return NextResponse.json({
            transcript,
            intent: "QUERY",
            languageDetected: d.languageDetected || fallbackLang,
            reply: d.agentReply,
            parsed: null,
            queryData: {
              karigars: ctx.karigars,
              pendingOrdersCount: ctx.pendingOrdersCount,
              vaultBalanceFineG: ctx.vaultBalanceFineG,
              todaySalesTotal: ctx.todaySalesTotal,
              todayInvoicesCount: ctx.todayInvoicesCount,
            },
            engineUsed: "gemini",
          });
        }

        if (d.intent === "SPLIT_GOLD_ENTRY" || detSplit) {
          const p = d.parsed;
          const total = detSplit?.totalGoldGrams ?? p?.totalGoldGrams ?? ((p?.weightGrams || 0) + (p?.accountCreditGrams || 0));
          const toKarigar = detSplit?.weightGrams ?? p?.weightGrams ?? null;
          const toAccount = detSplit?.accountCreditGrams ?? p?.accountCreditGrams ?? null;
          const karigarName = detSplit?.karigarName ?? p?.karigarName ?? null;
          const purityLabel = detSplit?.purityLabel ?? p?.purityLabel ?? "22K (916)";
          const lang = d.languageDetected || fallbackLang;

          const reply =
            d.agentReply ||
            (lang === "Gujarati"
              ? `કુલ ${total}g ${purityLabel} સોનામાંથી ${toKarigar}g ${karigarName || "કારીગર"} ને અને ${toAccount}g આપણા એકાઉન્ટમાં જમા કરું? કન્ફર્મ કરવા 'હા' કહો અથવા Confirm દબાવો.`
              : `Split ${total}g ${purityLabel} gold: issue ${toKarigar}g to ${karigarName || "Karigar"} and credit ${toAccount}g to our company account? Say "Yes" or click Confirm.`);

          return NextResponse.json({
            transcript,
            intent: "SPLIT_GOLD_ENTRY",
            languageDetected: lang,
            reply,
            parsed: {
              transactionType: "SPLIT_GOLD_ENTRY",
              karigarName,
              weightGrams: toKarigar,
              accountCreditGrams: toAccount,
              totalGoldGrams: total,
              purityLabel,
              productCategory: p?.productCategory ?? "Ring",
              productName: p?.productName ?? "Workshop Job",
              quantity: p?.quantity ?? 1,
              languageDetected: lang,
              transcript,
              confidence: Math.max(90, d.confidence || 90),
              notes: p?.notes || `Split ${total}g: ${toKarigar}g to ${karigarName || "karigar"}, ${toAccount}g to company vault`,
              agentReply: reply,
              engineUsed: "gemini",
            },
            engineUsed: "gemini",
          });
        }

        // Standard transaction intent
        const p = d.parsed;
        return NextResponse.json({
          transcript,
          intent: "TRANSACTION",
          languageDetected: d.languageDetected || fallbackLang,
          reply: d.agentReply,
          parsed: {
            transactionType: p?.transactionType || "KARIGAR_GOLD_ISSUE",
            karigarName: p?.karigarName ?? null,
            weightGrams: p?.weightGrams ?? null,
            accountCreditGrams: p?.accountCreditGrams ?? null,
            totalGoldGrams: p?.totalGoldGrams ?? p?.weightGrams ?? null,
            purityLabel: p?.purityLabel || "22K (916)",
            productCategory: p?.productCategory || "Ring",
            productName: p?.productName || "Ladies Ring",
            quantity: p?.quantity ?? 1,
            languageDetected: d.languageDetected || fallbackLang,
            transcript,
            confidence: d.confidence || 88,
            notes: p?.notes || "Parsed by OrnaOS Voice Agent",
            agentReply: d.agentReply,
            engineUsed: "gemini",
          },
          engineUsed: "gemini",
        });
      }
    }

    // 4. Deterministic fallback if Gemini is unreachable
    if (detSplit) {
      const reply =
        fallbackLang === "Gujarati"
          ? `કુલ ${detSplit.totalGoldGrams}g ${detSplit.purityLabel} સોનામાંથી ${detSplit.weightGrams}g ${detSplit.karigarName || "કારીગર"} ને અને ${detSplit.accountCreditGrams}g આપણા એકાઉન્ટમાં જમા કરું? 'હા' કહો અથવા Confirm દબાવો.`
          : `Split ${detSplit.totalGoldGrams}g ${detSplit.purityLabel} gold: issue ${detSplit.weightGrams}g to ${detSplit.karigarName || "Karigar"} and credit ${detSplit.accountCreditGrams}g to our company account? Say "Yes" or click Confirm.`;
      return NextResponse.json({
        transcript,
        intent: "SPLIT_GOLD_ENTRY",
        languageDetected: fallbackLang,
        reply,
        parsed: {
          transactionType: "SPLIT_GOLD_ENTRY",
          karigarName: detSplit.karigarName,
          weightGrams: detSplit.weightGrams,
          accountCreditGrams: detSplit.accountCreditGrams,
          totalGoldGrams: detSplit.totalGoldGrams,
          purityLabel: detSplit.purityLabel,
          productCategory: "Ring",
          productName: "Workshop Job",
          quantity: 1,
          languageDetected: fallbackLang,
          transcript,
          confidence: 92,
          notes: "Parsed via deterministic split-gold extractor",
          agentReply: reply,
          engineUsed: "heuristic",
        },
        engineUsed: "heuristic",
      });
    }

    const isQueryText = /free|ફ્રી|ફ્રિ|કેટલું|કામ|ચેક|કહો|बकाया|फ्री|कितना|काम|check|available|status|workload|how\s+much|who\s+is/i.test(transcript);
    if (isQueryText) {
      const reply = buildDeterministicKarigarQueryReply(transcript, ctx, fallbackLang);
      return NextResponse.json({
        transcript,
        intent: "QUERY",
        languageDetected: fallbackLang,
        reply,
        parsed: null,
        queryData: {
          karigars: ctx.karigars,
          pendingOrdersCount: ctx.pendingOrdersCount,
          vaultBalanceFineG: ctx.vaultBalanceFineG,
          todaySalesTotal: ctx.todaySalesTotal,
          todayInvoicesCount: ctx.todayInvoicesCount,
        },
        engineUsed: "heuristic",
      });
    }

    const fallbackParsed = await extractStructuredVoiceEntry(transcript, karigarNames);
    return NextResponse.json({
      transcript,
      intent: "TRANSACTION",
      languageDetected: fallbackParsed.languageDetected,
      reply: fallbackParsed.agentReply,
      parsed: fallbackParsed,
      engineUsed: fallbackParsed.engineUsed || "heuristic",
    });
  } catch (err) {
    console.error("Voice API error:", err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to process voice request" },
      { status: 500 }
    );
  }
}
