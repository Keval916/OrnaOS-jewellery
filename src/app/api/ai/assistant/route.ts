import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { APPROVED_AI_TOOLS, type AiToolContext } from "@/lib/ai/tools";
import { ollamaChat } from "@/lib/ai/ollama";
import { inspectPromptSafety } from "@/lib/security";
import { extractCleanPersonName, transliterateIndicToEnglish } from "@/lib/i18n/transliterate";
import { detectIntentMultilingual, isAbusiveMessage } from "@/lib/ai/intent-parser";

const schema = z.object({
  message: z.string().min(1),
  preferredTool: z.enum(["create_karigar"]).optional(),
});

function normalizeIndicDigits(text: string): string {
  return text
    .replace(/[\u0AE6-\u0AEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0ae6))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));
}

function detectSpecialty(text: string): string | null {
  const rules: Array<[RegExp, string]> = [
    [/bangle|બંગડી|चूड़ी|कंगन/i, "Bangles"],
    [/ring|વીંટી|રિંગ|अंगूठी/i, "Rings"],
    [/necklace|choker|હાર|ચોકર|हार/i, "Necklace"],
    [/earring|jhumka|ઝુમકા|બુટ્ટી|झुमका/i, "Earrings"],
    [/chain|ચેન|चेन/i, "Chain"],
    [/bracelet|બ્રેસલેટ|ब्रेसलेट/i, "Bracelet"],
    [/pendant|પેન્ડન્ટ|पेंडेंट/i, "Pendant"],
    [/casting|કાસ્ટિંગ|कास्टिंग/i, "Casting"],
    [/polishing|polish|પોલિશ|पॉलिश/i, "Polishing"],
    [/setting|સેટિંગ|सेटिंग/i, "Setting"],
    [/filing|ફાઇલિંગ|फाइलिंग/i, "Filing"],
    [/meenakari|મીનાકારી|मीनाकारी/i, "Meenakari"],
    [/kundan|કુંદન|कुंदन/i, "Kundan"],
    [/hallmark|qc|quality/i, "QC / Hallmark"],
    [/making|મેકિંગ|मेकिंग/i, "Making"],
  ];
  for (const [rx, label] of rules) {
    if (rx.test(text)) return label;
  }
  return null;
}

const GUJARAT_CITIES = new Set([
  "Ahmedabad", "Rajkot", "Surat", "Vadodara", "Gandhinagar", "Bhavnagar",
  "Jamnagar", "Junagadh", "Anand", "Mehsana", "Morbi",
]);

function detectCity(text: string): string | null {
  const rules: Array<[RegExp, string]> = [
    [/ahmedabad|amdavad|amadavad|અમદાવાદ|अहमदाबाद/i, "Ahmedabad"],
    [/rajkot|રાજકોટ|राजकोट/i, "Rajkot"],
    [/surat|સુરત|सूरत/i, "Surat"],
    [/vadodara|baroda|વડોદરા|बड़ौदा|वडोदरा/i, "Vadodara"],
    [/gandhinagar|ગાંધીનગર|गांधीनगर/i, "Gandhinagar"],
    [/bhavnagar|ભાવનગર|भावनगर/i, "Bhavnagar"],
    [/jamnagar|જામનગર|जामनगर/i, "Jamnagar"],
    [/junagadh|જૂનાગઢ|जूनागढ़/i, "Junagadh"],
    [/anand|આણંદ|आनंद/i, "Anand"],
    [/mehsana|મહેસાણા|मेहसाणा/i, "Mehsana"],
    [/morbi|મોરબી|मोरबी/i, "Morbi"],
    [/mumbai|મુંબઈ|मुंबई/i, "Mumbai"],
    [/jaipur|જયપુર|जयपुर/i, "Jaipur"],
    [/delhi|દિલ્હી|दिल्ली/i, "Delhi"],
  ];
  for (const [rx, label] of rules) {
    if (rx.test(text)) return label;
  }
  return null;
}

function detectKarigarType(specialty: string | null): string {
  if (!specialty) return "Making";
  const s = specialty.toLowerCase();
  if (s.includes("setting")) return "Setting";
  if (s.includes("casting")) return "Casting";
  if (s.includes("filing")) return "Filing";
  if (s.includes("polish")) return "Polishing";
  if (s.includes("meenakari")) return "Meenakari";
  if (s.includes("kundan")) return "Kundan";
  if (s.includes("qc") || s.includes("hallmark")) return "QC / Hallmark";
  return "Making";
}

function parseCreateKarigarCommand(rawQuery: string): {
  name: string;
  phone: string;
  specialty: string;
  karigarType: string;
  aadhaarNumber?: string;
  panNumber?: string;
  city?: string;
  state?: string;
  pincode?: string;
} {
  const normalized = normalizeIndicDigits(rawQuery).replace(/\s+/g, " ").trim();

  // Merge spaced/dashed digit sequences so "98250 11122" or "1234 5678 9012" are captured intact
  const digitRuns: Array<{ raw: string; digits: string; index: number }> = [];
  const runRegex = /\d(?:[\d\s-]*\d)?/g;
  let m: RegExpExecArray | null;
  while ((m = runRegex.exec(normalized)) !== null) {
    const digits = m[0].replace(/\D/g, "");
    if (digits.length >= 6) {
      digitRuns.push({ raw: m[0], digits, index: m.index });
    }
  }

  let aadhaarNumber: string | undefined;
  let phone = "";
  let pincode: string | undefined;
  let workingText = normalized;

  // 1. Identify Aadhaar (12 digits, optionally preceded by aadhaar/adhar)
  for (const run of digitRuns) {
    const ctxBefore = normalized.slice(Math.max(0, run.index - 20), run.index).toLowerCase();
    const isAadhaarHint = /aadhaar|aadhar|adhar|આધાર|आधार/.test(ctxBefore);
    if (run.digits.length === 12 && (!aadhaarNumber || isAadhaarHint)) {
      aadhaarNumber = `${run.digits.slice(0, 4)} ${run.digits.slice(4, 8)} ${run.digits.slice(8, 12)}`;
      workingText = workingText.replace(run.raw, " ");
      continue;
    }
    // 2. Identify Phone (10 digits, or 12 digits starting with 91)
    if (run.digits.length === 12 && run.digits.startsWith("91") && !isAadhaarHint && !phone) {
      phone = run.digits.slice(2);
      workingText = workingText.replace(run.raw, " ");
      continue;
    }
    if (run.digits.length === 10 && !phone) {
      phone = run.digits;
      workingText = workingText.replace(run.raw, " ");
      continue;
    }
    // 3. Identify Pincode (6 digits)
    if (run.digits.length === 6 && !pincode) {
      pincode = run.digits;
      workingText = workingText.replace(run.raw, " ");
    }
  }

  // 4. Identify PAN (e.g. ABCDE1234F)
  const panMatch = normalized.match(/\b([A-Za-z]{5}\d{4}[A-Za-z])\b/);
  const panNumber = panMatch ? panMatch[1].toUpperCase() : undefined;
  if (panMatch) workingText = workingText.replace(panMatch[0], " ");

  // 5. Detect specialty, type, city & state
  const explicitSpec = workingText.match(
    /(?:specialty|speciality|specialist|work|craft|type)\s+(?:is\s+)?([A-Za-z\u0A80-\u0AFF\u0900-\u097F &]+?)(?:\s+phone|\s+mobile|\s+no|\s+number|\s+aadhaar|\s+pan|\s+city|\s+\d|$)/i
  );
  const detectedSpec = detectSpecialty(workingText);
  const rawSpecialty = explicitSpec?.[1]?.trim() || detectedSpec || "General Gold Craft";
  const englishSpecialty = transliterateIndicToEnglish(rawSpecialty) || "General Gold Craft";
  const karigarType = detectKarigarType(detectedSpec || englishSpecialty);

  const city = detectCity(workingText) ?? undefined;
  const state = city && GUJARAT_CITIES.has(city) ? "Gujarat" : undefined;

  // 6. Extract ONLY the clean English human name from remaining text
  const name = extractCleanPersonName(workingText);

  return {
    name,
    phone,
    specialty: englishSpecialty,
    karigarType,
    ...(aadhaarNumber ? { aadhaarNumber } : {}),
    ...(panNumber ? { panNumber } : {}),
    ...(city ? { city } : {}),
    ...(state ? { state } : {}),
    ...(pincode ? { pincode } : {}),
  };
}

function extractCategory(q: string): string {
  if (/bangle|બંગડી|चूड़ी|कंगन/i.test(q)) return "Bangle";
  if (/necklace|હાર|हार|ચોકર/i.test(q)) return "Necklace";
  if (/earring|ઝુમકા|झुमका|બુટ્ટી/i.test(q)) return "Earring";
  if (/chain|ચેન|चेन/i.test(q)) return "Chain";
  if (/bracelet/i.test(q)) return "Bracelet";
  if (/pendant/i.test(q)) return "Pendant";
  if (/coin/i.test(q)) return "Coin";
  return "Ring";
}

function extractPurity(q: string): string {
  if (/24\s*k|999/i.test(q)) return "24K (999)";
  if (/18\s*k|750/i.test(q)) return "18K (750)";
  if (/14\s*k|585/i.test(q)) return "14K (585)";
  return "22K (916)";
}

function detectToolDeterministic(query: string): { toolName: string; args: Record<string, unknown> } {
  const q = query.toLowerCase();

  if (/(?:add|create|new|register)\s+karigar|karigar\s+(?:add|create|new)|નવો\s*કારીગર|નવા\s*કારીગર|કારીગર\s*(?:ઉમેરો|એડ|નાખો|બનાવો)|नया\s*कारीगर|कारीगर\s*(?:जोड़|ऐड|बना)/i.test(q)) {
    return {
      toolName: "create_karigar",
      args: parseCreateKarigarCommand(query),
    };
  }

  if (/(?:edit|update|change|modify)\s+karigar|કારીગર\s*સુધારો|कारीगर\s*बदलें/i.test(q)) {
    const phoneMatch = query.match(/(\d{10})/);
    const specMatch = query.match(/(?:specialty|work)\s+([A-Za-z &]+)$/i);
    const nameMatch = query.match(/karigar\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F ]+?)(?:\s+phone|\s+mobile|\s+specialty|\s+to|\s+\d|$)/i);
    return {
      toolName: "update_karigar",
      args: {
        karigarName: nameMatch ? nameMatch[1].trim() : "",
        ...(phoneMatch ? { phone: phoneMatch[1] } : {}),
        ...(specMatch ? { specialty: specMatch[1].trim() } : {}),
      },
    };
  }

  if (/(?:delete|remove)\s+karigar|કારીગર\s*કાઢો|कारीगर\s*हटाएं/i.test(q)) {
    const nameMatch = query.match(/karigar\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F ]+)/i);
    return {
      toolName: "delete_karigar",
      args: {
        karigarName: nameMatch ? nameMatch[1].trim() : "",
      },
    };
  }

  if (/free\s*karigar|idle\s*karigar|any\s*karigar.*free|assign\s*work|give\s*work|ફ્રી\s*કારીગર|કારીગર\s*ફ્રી|खाली\s*कारीगर/i.test(q)) {
    const qtyMatch = q.match(/(\d+)\s*(?:pcs|ring|bangle|chain|earring|necklace)/i) || q.match(/\b(\d{1,3})\b/);
    const wtMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gram)/i);
    return {
      toolName: "find_free_karigars_and_assign",
      args: {
        category: extractCategory(q),
        purityLabel: extractPurity(q),
        quantity: qtyMatch ? Number(qtyMatch[1]) : 10,
        weightGrams: wtMatch ? Number(wtMatch[1]) : undefined,
        assignPending: /assign|give|બનાવવા|काम/i.test(q),
      },
    };
  }

  if (/gold\s*loss|loss\s*gold|variance|missing\s*gold|નુકસાન|ઘટ|सोने.*नुकसान/i.test(q)) {
    return { toolName: "audit_gold_loss_and_alert", args: {} };
  }

  if (/resolve\s*(?:all\s*)?(?:issue|problem|error|gold|calc)|fix\s*(?:gold|calc|balance|issue|error)|diagnose|health\s*check|auto.?fix|ઇશ્યુ|સમસ્યા\s*ઉકેલો|सही\s*करो|ठीक\s*करो/i.test(q)) {
    return {
      toolName: "resolve_business_issues",
      args: { autoFix: /resolve|fix|auto.?fix|ઉકેલો|ठीक\s*करो/i.test(q) },
    };
  }

  if (/ahmedabad.*rate|live.*gold\s*rate|live\s*rate|આજનો\s*ભાવ|અમદાવાદ.*ભાવ|लाइव\s*रेट/i.test(q)) {
    return { toolName: "sync_ahmedabad_live_rates", args: {} };
  }

  if (/calculate\s*price|making\s*charge|auto.?fill|price\s*for|કિંમત|ભાવ\s*ગણો|कीमत/i.test(q)) {
    const wtMatch = q.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gram)/i);
    return {
      toolName: "smart_price_autofill",
      args: {
        category: extractCategory(q),
        weightGrams: wtMatch ? Number(wtMatch[1]) : 5,
        purityLabel: extractPurity(q),
      },
    };
  }

  if (/today'?s?\s*business\s*report|daily\s*report|આજનો\s*રિપોર્ટ|आज\s*की\s*रिपोर्ट/i.test(q)) {
    return { toolName: "get_daily_business_report", args: {} };
  }
  if (/today'?s?\s*sale|sales\s*today|આજનું\s*વેચાણ|आज\s*की\s*बिक्री/i.test(q)) {
    return { toolName: "get_todays_sales", args: {} };
  }
  if (/pending\s*production|production\s*order|ચાલુ\s*ઓર્ડર|प्रोडक्शन\s*ऑर्डर/i.test(q)) {
    return { toolName: "get_pending_production_orders", args: {} };
  }
  if (/unsold|slow.?moving|90\s*days|ન વેચાયેલ|90\s*दिन/i.test(q)) {
    const daysMatch = q.match(/(\d+)\s*days/);
    return { toolName: "get_slow_moving_products", args: { days: daysMatch ? Number(daysMatch[1]) : 90 } };
  }
  if (/prepare.*manufacturing|create.*production|બનાવવા.*ઓર્ડર|मैन्युफैक्चरिंग\s*ऑर्डर/i.test(q)) {
    const qtyMatch = q.match(/(\d+)/);
    return {
      toolName: "draft_manufacturing_order",
      args: {
        quantity: qtyMatch ? Number(qtyMatch[1]) : 10,
        category: extractCategory(q),
        purityLabel: extractPurity(q),
      },
    };
  }
  if (/karigar|gold.*outstanding|outstanding.*gold|સોનું\s*બાકી|રમેશભાઈ|ramesh|mahesh|સોની|કારીગર|कारीगर/i.test(q)) {
    const nameMatch = query.match(/(?:with|of|પાસે|के\s*पास)\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F]+)/i);
    let karigarName = nameMatch ? nameMatch[1].replace(/[?.,!]/g, "") : "";
    if (!karigarName && /ramesh|રમેશ/i.test(query)) karigarName = "Rameshbhai";
    if (!karigarName && /mahesh|મહેશ/i.test(query)) karigarName = "Maheshbhai";
    return { toolName: "get_karigar_gold_balance", args: { karigarName } };
  }
  if (/find|under|budget|ring|necklace|bangle|earring|chain|₹|rs/i.test(q)) {
    const amtMatch = q.replace(/,/g, "").match(/(\d{3,7})/);
    const cat = /ring|રિંગ|necklace|bangle|earring|chain/i.test(q) ? extractCategory(q) : undefined;
    return {
      toolName: "search_products_under_budget",
      args: { maxPrice: amtMatch ? Number(amtMatch[1]) : 50000, category: cat },
    };
  }

  return { toolName: "get_daily_business_report", args: {} };
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!session.user.aiEnabled) {
    return NextResponse.json({ error: "AI is disabled by the company owner." }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "AI_ASSISTANT") || !hasAiFeatureAccess(session.user, "AI_TEXT")) {
    return NextResponse.json({ error: "AI assistant is not included in this license" }, { status: 403 });
  }

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Message required" }, { status: 400 });

  const safety = inspectPromptSafety(parsed.data.message);
  if (!safety.safe) {
    return NextResponse.json({ error: safety.reason }, { status: 400 });
  }
  const query = safety.sanitized;
  const isGujarati = /[\u0A80-\u0AFF]/.test(query);
  const isHindi = /[\u0900-\u097F]/.test(query);

  // Strict profanity / bad-word block — NEVER execute DB tools or reply with business data!
  if (isAbusiveMessage(query)) {
    return NextResponse.json({
      reply: isGujarati
        ? "મહેરબાની કરીને યોગ્ય ભાષાનો ઉપયોગ કરો. હું ફક્ત OrnaOS શોરૂમ અને વર્કશોપ સંબંધિત માન્ય પ્રશ્નોના જ જવાબ આપી શકું છું."
        : isHindi
          ? "कृपया शालीन भाषा का उपयोग करें। मैं केवल OrnaOS शोरूम और वर्कशॉप से जुड़े वैध प्रश्नों के ही उत्तर दे सकता हूँ।"
          : "Please use respectful language. I can only answer valid OrnaOS showroom and workshop questions.",
      toolUsed: "guardrail_blocked",
      data: null,
      links: [],
      pendingConfirmation: null,
    });
  }

  const ctx: AiToolContext = {
    companyId: session.user.companyId,
    userId: session.user.id,
    userName: session.user.name || "User",
    enableShowroom: hasModuleAccess(session.user, "SHOWROOM"),
    enableManufacturing: hasModuleAccess(session.user, "MANUFACTURING"),
  };

  let chosen =
    parsed.data.preferredTool === "create_karigar"
      ? { toolName: "create_karigar", args: parseCreateKarigarCommand(query) }
      : detectIntentMultilingual(query, parseCreateKarigarCommand);

  // Strict scope guardrail: refuse unknown / off-topic questions instead of returning Today's Report
  if (chosen.toolName === "unsupported_query") {
    const qLower = query.toLowerCase();
    // Deterministic expert training answers (0 hallucination, instant offline response)
    if (/(gross|fine|purity|916|શુદ્ધ|પ્યોરિટી|કેરેટ|22k.*fine|0\.084)/i.test(qLower)) {
      return NextResponse.json({
        reply: isGujarati
          ? "OrnaOS માં બધા Pending Balance હંમેશા **Fine Gold (24K = 100%)** માં હોય છે.\n• Formula: `Fine (g) = Gross (g) × Purity % ÷ 100`\n• ઉદાહરણ: `0.990 g` @ `22K (91.6%)` = **`0.9068 g` Fine** (એટલે `0.084 g` બાકી વધે).\n• જો exact `0.990 g` Fine clear કરવું હોય → **`24K (999)`** select કરો અથવા **`1.081 g` @ `22K`** નાખો."
          : isHindi
            ? "OrnaOS में सभी Pending Balance हमेशा **Fine Gold (24K = 100%)** में होते हैं।\n• Formula: `Fine (g) = Gross (g) × Purity % ÷ 100`\n• उदाहरण: `0.990 g` @ `22K (91.6%)` = **`0.9068 g` Fine** (`0.084 g` शेष रहता है)।"
            : "All OrnaOS Pending Balances are tracked in **Fine Gold (24K = 100%)**.\n• Formula: `Fine (g) = Gross (g) × Purity % ÷ 100`\n• Example: `0.990 g` @ `22K (91.6%)` = **`0.9068 g` Fine** (`0.084 g` left).\n• To clear `0.990 g` Fine exactly, select **24K (999)** or enter **1.081 g @ 22K**.",
        toolUsed: "training_qa",
        data: null,
        links: [
          { label: "Open User Guide & Calculators", href: "/guide" },
          ...(hasModuleAccess(session.user, "MANUFACTURING")
            ? [{ label: "Karigar Gold Ledger", href: "/manufacturing/karigars" }]
            : []),
        ],
        pendingConfirmation: null,
      });
    }
    if (/(check\s*diff|shortage|diff|minus|negative|resolve|how\s*to\s*fix|તફાવત|ઘટ|ઓછું|માઇનસ|કેવી\s*રીતે\s*ઠીક|कमी|अंतर|कैसे\s*ठीक)/i.test(qLower)) {
      return NextResponse.json({
        reply: isGujarati
          ? "**Diff / ઘટ / Error resolve કરવાના સીધા 3 રસ્તા:**\n1. **Karigar `Check Diff`:** `/manufacturing/karigars` → blinking `Check Diff` badge પર click કરો → **`Sync Balance from Ledger`** (1-click → `Diff: 0.0000 g`) અથવા **`Go to Ledger & Highlight Fix Form`**.\n2. **`SHORTAGE` (Gold Intelligence):** `/gold-intelligence` → લાલ card પર **`Locate & Fix →`** click કરો (સીધું exact source tab પર લઈ જશે).\n3. **Trial Balance `Diff Found`:** `/ornabooks` → pending vouchers approve કરો જેથી `Dr = Cr` થાય."
          : isHindi
            ? "**Diff / Shortage ठीक करने के 3 आसान रास्ते:**\n1. **Karigar `Check Diff`:** `/manufacturing/karigars` → blinking badge पर क्लिक करें → **`Sync Balance from Ledger`**।\n2. **`SHORTAGE`:** `/gold-intelligence` → **`Locate & Fix →`** पर क्लिक करें।\n3. **Trial Balance:** `/ornabooks` → pending vouchers approve करें (`Dr = Cr`)।"
            : "**How to resolve any Diff / Shortage in 3 steps:**\n1. **Karigar `Check Diff`:** Open `/manufacturing/karigars` → click the blinking badge → **Sync Balance from Ledger** or **Go to Ledger & Highlight Fix Form**.\n2. **`SHORTAGE` Alert:** Open `/gold-intelligence` → click **Locate & Fix →** to jump directly to the source page.\n3. **Trial Balance Diff:** Open `/ornabooks` → review & approve pending vouchers so `Dr = Cr`.",
        toolUsed: "training_qa",
        data: null,
        links: [
          { label: "Orna Gold Intelligence", href: "/gold-intelligence" },
          { label: "User Guide Playbook", href: "/guide" },
          ...(hasModuleAccess(session.user, "MANUFACTURING")
            ? [{ label: "Karigar Gold Ledger", href: "/manufacturing/karigars" }]
            : []),
        ],
        pendingConfirmation: null,
      });
    }
    return NextResponse.json({
      reply: isGujarati
        ? "હું ફક્ત OrnaOS સોફ્ટવેરમાં ઉપલબ્ધ માહિતી અને કાર્યો વિશે જ જવાબ આપી શકું છું — જેમ કે:\n• સ્ટોક / બજેટ શોધ (\"₹80,000 ની અંદર મંગળસૂત્ર\")\n• આજનું વેચાણ / રિપોર્ટ / લાઇવ સોનાના ભાવ\n• ગ્રાહક અથવા કારીગર ઉમેરવા\n• Gross vs Fine ગણતરી અને Diff / Shortage કેવી રીતે resolve કરવું\n• જોબ કાર્ડ, ફ્રી કારીગર, ગોલ્ડ લોસ, રિપેર, સ્ટોન સ્ટોર, ટ્રે સ્વેપ"
        : isHindi
          ? "मैं केवल OrnaOS सॉफ्टवेयर में उपलब्ध जानकारी और कार्यों के ही उत्तर दे सकता हूँ — जैसे:\n• स्टॉक / बजट खोज (\"₹80,000 के अंदर मंगलसूत्र\")\n• आज की बिक्री / रिपोर्ट / लाइव सोने के भाव\n• ग्राहक या कारीगर जोड़ना\n• जॉब कार्ड, फ्री कारीगर, गोल्ड लॉस, रिपेयर, स्टोन स्टोर\n• ट्रे स्वैप, शोरूम क्लोजिंग, प्रॉफिट लीकेज, डेड स्टॉक"
          : "I can only answer valid questions available in OrnaOS showroom & workshop modules — for example:\n• Stock / budget search (\"Mangalsutra under ₹80,000\")\n• Today's sales, daily report, or live gold/silver rates\n• Add customer or karigar\n• Job cards, free karigars, gold loss variance, repairs, stone store\n• Tray swap check, closing status, profit leakage, dead stock",
      toolUsed: "unsupported_query",
      data: null,
      links: [],
      pendingConfirmation: null,
    });
  }
  const routerPrompt = `Choose ONE approved OrnaOS tool for the user's request (English, Gujarati, Hindi, or Hinglish).
Tools:
- create_karigar { "name": string, "phone": string, "specialty": string }
- update_karigar { "karigarName": string, "phone": string|null, "specialty": string|null, "newName": string|null }
- delete_karigar { "karigarName": string }
- create_customer { "name": string, "phone": string, "city": string|null }
- find_customer_balance { "customerQuery": string }
- check_movement_and_swaps { "scanCode": string|null }
- check_customer_promise { "promiseText": string, "actualWeightG": number }
- get_profit_leakage_summary {}
- get_dead_stock_summary { "days": number }
- get_repair_status {}
- get_stone_stock {}
- find_free_karigars_and_assign { "category": string, "quantity": number, "purityLabel": string, "assignPending": boolean }
- audit_gold_loss_and_alert {}
- resolve_business_issues { "autoFix": boolean }
- smart_price_autofill { "category": string, "weightGrams": number, "purityLabel": string }
- sync_ahmedabad_live_rates {}
- get_todays_sales {}
- get_pending_production_orders {}
- get_karigar_gold_balance { "karigarName": string }
- search_products_under_budget { "maxPrice": number, "category": string|null, "gender": string|null, "purityLabel": string|null }
- get_slow_moving_products { "days": number }
- draft_manufacturing_order { "quantity": number, "category": string, "purityLabel": string }
- get_daily_business_report {}

STRICT RULE: Never guess a wrong category. Return JSON ONLY: { "toolName": string, "args": object }`;

  const aiRoute = await ollamaChat(
    [
      { role: "system", content: routerPrompt },
      { role: "user", content: query },
    ],
    { json: true, timeoutMs: 2500 }
  );

  if (aiRoute.ok && aiRoute.content) {
    try {
      const r = JSON.parse(aiRoute.content) as { toolName?: string; args?: Record<string, unknown> };
      if (r.toolName && r.toolName in APPROVED_AI_TOOLS) {
        // Keep deterministic args if LLM omitted required fields
        const mergedArgs = { ...chosen.args, ...(r.args ?? {}) };
        if (r.toolName === "create_karigar" && !mergedArgs.name && chosen.toolName === "create_karigar") {
          mergedArgs.name = chosen.args.name;
        }
        chosen = { toolName: r.toolName, args: mergedArgs };
      }
    } catch {
      // Keep deterministic choice
    }
  }

  const manufacturingTools = new Set([
    "create_karigar",
    "update_karigar",
    "delete_karigar",
    "find_free_karigars_and_assign",
    "audit_gold_loss_and_alert",
    "get_pending_production_orders",
    "get_karigar_gold_balance",
    "draft_manufacturing_order",
  ]);
  const showroomTools = new Set([
    "create_customer",
    "find_customer_balance",
    "get_repair_status",
    "get_dead_stock_summary",
    "smart_price_autofill",
    "get_todays_sales",
    "search_products_under_budget",
    "get_slow_moving_products",
  ]);
  if (chosen.toolName === "get_profit_leakage_summary" && !["SUPERADMIN", "OWNER", "ACCOUNTANT"].includes(session.user.role) && !session.user.allowedTabs?.includes("/bi/profit-leakage")) {
    return NextResponse.json({ error: "Profit Leakage Detector requires Owner, Accountant, or explicit tab access." }, { status: 403 });
  }
  if (manufacturingTools.has(chosen.toolName) && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
  }
  if (showroomTools.has(chosen.toolName) && !hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access is not enabled for this user" }, { status: 403 });
  }
  if (
    chosen.toolName === "get_daily_business_report" &&
    !hasModuleAccess(session.user, "SHOWROOM") &&
    !hasModuleAccess(session.user, "MANUFACTURING")
  ) {
    return NextResponse.json({ error: "No business module is enabled for this user" }, { status: 403 });
  }

  const toolFn = APPROVED_AI_TOOLS[chosen.toolName] ?? APPROVED_AI_TOOLS.get_daily_business_report;
  const toolResult = await toolFn(ctx, chosen.args);

  let reply = toolResult.summary;
  const targetLang = isGujarati ? "Gujarati" : isHindi ? "Hindi" : "English";

  const formatAi = await ollamaChat(
    [
      {
        role: "system",
        content: `You are OrnaAI, the OrnaOS jewellery assistant. Reply clearly in ${targetLang}.
STRICT RULE: Use ONLY facts and numbers from TOOL_RESULT. Never invent data or alter numbers.`,
      },
      {
        role: "user",
        content: `User Question: ${query}\nTOOL_RESULT (${toolResult.toolName}): ${JSON.stringify(toolResult)}`,
      },
    ],
    { timeoutMs: 4000 }
  );

  if (formatAi.ok && formatAi.content) {
    reply = formatAi.content;
  }

  return NextResponse.json({
    reply,
    toolUsed: toolResult.toolName,
    data: toolResult.data,
    links: toolResult.links ?? [],
    pendingConfirmation: toolResult.pendingConfirmation ?? null,
  });
}
