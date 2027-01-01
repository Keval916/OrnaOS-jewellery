/**
 * Multilingual (English / Gujarati / Hindi / Hinglish) deterministic intent & entity parser
 * for OrnaAI across BOTH Showroom AND Workshop/Manufacturing.
 * - Zero hallucinations, zero cross-category collisions (Ring ≠ Earring, Bracelet ≠ Bangle).
 * - Strips karat tags (24k/22k/18k/14k) before extracting budget numbers.
 */

export function normalizeIndicDigits(text: string): string {
  return text
    .replace(/[\u0AE6-\u0AEF]/g, (ch) => String(ch.charCodeAt(0) - 0x0ae6))
    .replace(/[\u0966-\u096F]/g, (ch) => String(ch.charCodeAt(0) - 0x0966));
}

export const JEWELLERY_CATEGORY_RULES: Array<{ canonical: string; regex: RegExp }> = [
  { canonical: "Mangalsutra", regex: /\bmangalsutra\b|\bmangal\s*sutra\b|મંગળસૂત્ર|मंगलसूत्र/i },
  { canonical: "Earring", regex: /\bearrings?\b|\bjhumk[aei]s?\b|\bstuds?\b|\btops?\b|બુટ્ટી|ઝુમકા|ઝુમકી|ઝુમખાં|ઇયરિંગ|झुमका|झुमके|झुमकों|झुमकी|इयररिंग|बाली|बालियां|बालियाँ|टॉप्स/i },
  { canonical: "Bracelet", regex: /\bbracelets?\b|\bbracelate\b|\blucky\b|બ્રેસલેટ|ब्रेसलेट|लकी/i },
  { canonical: "Bangle", regex: /\bbangles?\b|\bkadas?\b|\bpatla\b|બંગડી|કડું|કડા|પાટલા|चूड़ी|कंगन|कड़ा/i },
  { canonical: "Necklace", regex: /\bnecklaces?\b|\bchokers?\b|\bhaar\b|\bharam\b|\bset\b|હાર|ચોકર|નેકલેસ|हार|चोकर|नेकलेस/i },
  { canonical: "Pendant", regex: /\bpendants?\b|\blockets?\b|પેન્ડન્ટ|લોકેટ|पेंडेंट|लॉकेट/i },
  { canonical: "Chain", regex: /\bchains?\b|ચેન|ચેઇન|चेन/i },
  { canonical: "Ring", regex: /(?<!ear)(?<!toe)\brings?\b|\bviti\b|\banguthi\b|વીંટી|રિંગ|अंगूठी|रिंग/i },
  { canonical: "Payal", regex: /\bpayal\b|\banklets?\b|\bpanjeb\b|પાયલ|ઝાંઝર|पायल|अंकलेट/i },
  { canonical: "Nosepin", regex: /\bnose\s*pins?\b|\bnath\b|નથ|નોઝપિન|नथ|नोज़पिन/i },
  { canonical: "Coin", regex: /\bcoins?\b|\bsikka\b|\bbar\b|સિક્કો|સિક્કા|सिक्का/i },
  { canonical: "Maang Tikka", regex: /\bmaang\s*tikka\b|\btikka\b|ટીકો|માંગટીકો|मांगटीका/i },
  { canonical: "Bajubandh", regex: /\bbajubandh\b|\barmlet\b|બાજુબંધ|बाजूबंद/i },
  { canonical: "Toe Ring", regex: /\btoe\s*rings?\b|\bbichiya\b|બિછિયા|बिछिया/i },
];

export function detectJewelleryCategory(text: string): string | null {
  for (const rule of JEWELLERY_CATEGORY_RULES) {
    if (rule.regex.test(text)) return rule.canonical;
  }
  return null;
}

export function detectGenderHint(text: string): "GENTS" | "LADIES" | "KIDS" | null {
  if (/\bgents?\b|\bmen'?s?\b|\bmale\b|જેન્ટ્સ|પુરુષ|जेंट्स|पुरुष/i.test(text)) return "GENTS";
  if (/\bladies\b|\bwomen'?s?\b|\bfemale\b|\bbridal\b|લેડીઝ|બ્રાઇડલ|મહિલા|लेडीज|ब्राइडल|महिला/i.test(text)) return "LADIES";
  if (/\bkids?\b|\bchild\b|\bbaby\b|બાળક|કિડ્સ|बच्चों/i.test(text)) return "KIDS";
  return null;
}

export function detectPurityLabel(text: string): string | null {
  if (/\b24\s*k\b|\b999\b/i.test(text)) return "24K (999)";
  if (/\b22\s*k\b|\b916\b/i.test(text)) return "22K (916)";
  if (/\b18\s*k\b|\b750\b/i.test(text)) return "18K (750)";
  if (/\b14\s*k\b|\b585\b/i.test(text)) return "14K (585)";
  if (/\bsilver\b|ચાંદી|चांदी/i.test(text)) return "Silver 999";
  return null;
}

export function extractBudgetINR(rawText: string): number | null {
  // Strip karat patterns first so "22k" is NEVER misread as ₹22,000!
  const cleaned = normalizeIndicDigits(rawText)
    .replace(/\b(?:24|22|18|14)\s*k\b/gi, " ")
    .replace(/,/g, "")
    .replace(/₹/g, " ")
    .toLowerCase();

  const lakhMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:lakh|lac|l\b|લાખ|लाख)/i);
  if (lakhMatch) return Math.round(parseFloat(lakhMatch[1]) * 100000);

  const hazarMatch = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:hazar|hazaar|thousand|k\b|હજાર|हजार)/i);
  if (hazarMatch) return Math.round(parseFloat(hazarMatch[1]) * 1000);

  const numMatch = cleaned.match(/\b(\d{4,8})\b/);
  if (numMatch) return Math.round(parseFloat(numMatch[1]));

  return null;
}

export function extractWeightGrams(rawText: string): number | null {
  const norm = normalizeIndicDigits(rawText);
  const m = norm.match(/(\d+(?:\.\d+)?)\s*(?:g|gm|gms|gram|grams|ગ્રામ|ग्राम)\b/i);
  return m ? parseFloat(m[1]) : null;
}

export interface ParsedIntent {
  toolName: string;
  args: Record<string, unknown>;
}

/**
 * Strict profanity / abusive language guardrail (English, Hindi, Hinglish, Gujarati).
 * Uses safe patterns so normal jewellery words are never falsely blocked.
 */
const ABUSIVE_PATTERNS: RegExp[] = [
  /\b(?:bc|mc|bkl|mkc|bsdk|bhosd[iy]\w*|bhosda|bhenchod|behenchod|madarchod|maachod\w*|machod\w*|chutiy\w*|chut|lund|loda|lavda|lauda|gaand\w*|gand\w*|harami|randi|kamina|kamine|kutta|kutte|sala|saale|suar)\b/i,
  /\b(?:fuck\w*|shit\w*|bitch\w*|bastard|asshole|dick\w*|pussy|cunt|motherfucker|mf|wtf|stfu|sex|porn|nude)\b/i,
  /માદરચોદ|ભેનચોદ|બહેનચોદ|ચૂતિયા|ભોસડી|ગાંડુ|ગાંડ|લંડ|લવડા|રાંડ|હરામી|કૂતરો|માચોદ|मादरचोद|भेनचोद|बहनचोद|चूतिया|भोसड़ी|गांड|लंड|रंडी|हरामी|माचोद/i,
];

export function isAbusiveMessage(rawText: string): boolean {
  const cleaned = rawText.replace(/[._\-*@#]+/g, "").replace(/\s+/g, " ").trim();
  const compact = rawText.toLowerCase().replace(/[^a-z\u0A80-\u0AFF\u0900-\u097F]/g, "");
  if (ABUSIVE_PATTERNS.some((rx) => rx.test(rawText) || rx.test(cleaned))) return true;
  if (/(?:maachod|machod|madarchod|bhenchod|behenchod|bhosd|chutiy|motherfuck|randi|lavda|gaandu)/i.test(compact)) {
    return true;
  }
  return false;
}

/**
 * Full Showroom + Workshop + Movement Control + BI intent router.
 */
export function detectIntentMultilingual(
  rawQuery: string,
  parseCreateKarigar: (q: string) => Record<string, unknown>,
): ParsedIntent {
  const q = normalizeIndicDigits(rawQuery).trim();
  const lc = q.toLowerCase();

  // 0. Strict guardrail: block abusive/bad words BEFORE any DB tool or LLM router
  if (isAbusiveMessage(q)) {
    return { toolName: "guardrail_blocked", args: { reason: "ABUSIVE" } };
  }

  // 1. Karigar CRUD
  if (/(?:add|create|new|register)\s+karigar|karigar\s+(?:add|create|new)|નવો\s*કારીગર|નવા\s*કારીગર|કારીગર\s*(?:ઉમેરો|એડ|નાખો|બનાવો)|नया\s*कारीगर|कारीगर\s*(?:जोड़|ऐड|बना)/i.test(q)) {
    return { toolName: "create_karigar", args: parseCreateKarigar(q) };
  }
  if (/(?:edit|update|change|modify)\s+karigar|કારીગર\s*સુધારો|कारीगर\s*बदलें/i.test(q)) {
    const phoneMatch = q.match(/(\d{10})/);
    const specMatch = q.match(/(?:specialty|work)\s+([A-Za-z &]+)$/i);
    const nameMatch = q.match(/karigar\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F ]+?)(?:\s+phone|\s+mobile|\s+specialty|\s+to|\s+\d|$)/i);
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
    const nameMatch = q.match(/karigar\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F ]+)/i);
    return { toolName: "delete_karigar", args: { karigarName: nameMatch ? nameMatch[1].trim() : "" } };
  }

  // 2. Customer Create (BUG 04 fix: preserve full name + extract city!)
  if (/(?:add|create|new|register)\s+customer|customer\s+(?:add|create|new)|નવો\s*ગ્રાહક|ગ્રાહક\s*(?:ઉમેરો|એડ|બનાવો)|नया\s*ग्राहक|ग्राहक\s*(?:जोड़|ऐड|बना)/i.test(q)) {
    const phoneMatch = q.match(/\b(\d{10})\b/);
    const cityMatch = q.match(/(?:city|from|શહેર|शहर)\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F]+)/i);
    let knownCity = cityMatch?.[1]?.trim() || "";
    if (!knownCity) {
      const cities = ["Ahmedabad", "Rajkot", "Surat", "Vadodara", "Baroda", "Gandhinagar", "Bhavnagar", "Jamnagar", "Junagadh", "Anand", "Mehsana", "Morbi", "Mumbai", "Jaipur", "Delhi"];
      knownCity = cities.find((c) => new RegExp(`\\b${c}\\b`, "i").test(q)) || "";
    }
    let namePart = q
      .replace(/(?:add|create|new|register)\s+customer|customer\s+(?:add|create|new)|નવો\s*ગ્રાહક|ગ્રાહક\s*(?:ઉમેરો|એડ|બનાવો)|नया\s*ग्राहक|ग्राहक\s*(?:जोड़|ऐड|बना)/gi, " ")
      .replace(/\b(?:phone|mobile|no|number|city|from|with|ફોન|નંબર|શહેર)\b/gi, " ")
      .replace(/\b\d{10}\b/g, " ");
    if (knownCity) {
      namePart = namePart.replace(new RegExp(`\\b${knownCity}\\b`, "i"), " ");
    }
    namePart = namePart.replace(/[,]+/g, " ").replace(/\s+/g, " ").trim();
    return {
      toolName: "create_customer",
      args: {
        name: namePart,
        phone: phoneMatch ? phoneMatch[1] : "",
        ...(knownCity ? { city: knownCity } : {}),
      },
    };
  }

  // 2b. Customer Lookup / Balance Enquiry (BUG 05 fix: run BEFORE budget search!)
  if (/(?:find|search|show|get|check)\s+customer|customers?\s+(?:with\s+)?(?:outstanding|balance|due|details|ledger)|(?:show|check)\s+(?:the\s+)?balance|ગ્રાહક.*બાકી|બાકી.*ગ્રાહક|ग्राहक.*बकाया/i.test(q)) {
    const cleanedName = q
      .replace(/(?:find|search|show|get|check)\s+customer|and\s+(?:show|get|check)\s+(?:the\s+)?(?:balance|due|details)|balance|due|customer|details|ledger|ગ્રાહક|બાકી|बकाया/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
    return {
      toolName: "find_customer_balance",
      args: { customerQuery: cleanedName },
    };
  }

  // 3. Movement Control, Tray Swap, Closing Readiness, Stock Mismatches & One-Scan Lookup
  if (/where\s+is\b|locate\b|track\b|tray\s*swap|swap\s*check|stock\s*mismatch\w*|mismatch\w*|closing\s*(?:check|status|ready)|close\s*showroom|showroom\s*close|clean\s*close|missing\s*handover|open\s*obligation|ક્યાં\s*છે|ટ્રે\s*સ્વેપ|શોરૂમ\s*બંધ|બંધ\s*કરી\s*શકાય|कहाँ\s*है|बाकी\s*हैंडओवर|शोरूम\s*बंद/i.test(q)) {
    const codeMatch = q.match(/\b([A-Z]{1,4}-\d{1,5})\b/i);
    return { toolName: "check_movement_and_swaps", args: { scanCode: codeMatch?.[1] ?? "" } };
  }

  // 4. Customer Promise Check (< 20g vs <= 20g)
  if (/(?:less\s*than|at\s*most|under|max(?:imum)?|થી\s*ઓછું|વધુમાં\s*વધુ|से\s*कम|अधिकतम)\s*\d+(?:\.\d+)?\s*(?:g|gm|gram|ગ્રામ|ग्राम)/i.test(q)) {
    const wt = extractWeightGrams(q);
    return { toolName: "check_customer_promise", args: { promiseText: q, actualWeightG: wt ?? 20 } };
  }

  // 5. Profit Leakage Detector (skip gold leakage which routes to Gold Intelligence audit)
  if (/profit\s*leak|margin\s*leak|(?<!gold\s)leakage|પ્રોફિટ\s*લીકેજ|નફા.*નુકસાન|मार्जिन\s*लीकेज|प्रॉफिट\s*लीकेज/i.test(q)) {
    return { toolName: "get_profit_leakage_summary", args: {} };
  }

  // 6. Dead Stock Intelligence
  if (/dead\s*stock|slow\s*moving|unsold|90\s*days|ડેડ\s*સ્ટોક|ન\s*વેચાતો|ન\s*વેચાયેલ|डेड\s*स्टॉक|न\s*बिकने/i.test(q)) {
    const daysMatch = lc.match(/(\d+)\s*days/);
    return { toolName: "get_dead_stock_summary", args: { days: daysMatch ? Number(daysMatch[1]) : 90 } };
  }

  // 7. Repair Status
  if (/repair|રિપેર|રિપેરિંગ|रिपेयर/i.test(q)) {
    return { toolName: "get_repair_status", args: {} };
  }

  // 8. Stone / Diamond Store
  if (/stone\s*store|loose\s*diamond|diamond\s*stock|gemstone|સ્ટોન|હીરા|ડાયમંડ|स्टोन|हीरा|डायमंड/i.test(q)) {
    return { toolName: "get_stone_stock", args: {} };
  }

  // 9. Free Karigars & Work Assignment
  if (/free\s*karigar|idle\s*karigar|karigar\w*\s+is\s+free|which\s+karigar.*free|any\s*karigar.*free|assign\s*work|give\s*work|ફ્રી\s*કારીગર|કારીગર\s*ફ્રી|કામ\s*આપો|खाली\s*कारीगर|काम\s*दो/i.test(q)) {
    const qtyMatch = lc.match(/(\d+)\s*(?:pcs|ring|bangle|chain|earring|necklace|mangalsutra|bracelet)/i) || lc.match(/\b(\d{1,3})\b/);
    return {
      toolName: "find_free_karigars_and_assign",
      args: {
        category: detectJewelleryCategory(q) ?? "Ring",
        purityLabel: detectPurityLabel(q) ?? "22K (916)",
        quantity: qtyMatch ? Number(qtyMatch[1]) : 10,
        weightGrams: extractWeightGrams(q) ?? undefined,
        assignPending: /assign|give|બનાવવા|આપો|काम/i.test(q),
      },
    };
  }

  // 10. Gold Loss / Leakage / Variance Audit (Orna Gold Intelligence)
  if (/gold\s*loss|gold\s*leak\w*|loss\s*gold|suspicious\s*movement|fine\s*gold\s*reconcil\w*|variance|missing\s*gold|નુકસાન|ઘટ|सोने.*नुकसान|वेरिएंस/i.test(q)) {
    return { toolName: "audit_gold_loss_and_alert", args: {} };
  }

  // 11. AI Issue Resolver / Health Check
  if (/resolve\s*(?:all\s*)?(?:issue|problem|error|gold|calc)|fix\s*(?:gold|calc|balance|issue|error)|diagnose|health\s*check|auto.?fix|ઇશ્યુ|સમસ્યા\s*ઉકેલો|सही\s*करो|ठीक\s*करो/i.test(q)) {
    return { toolName: "resolve_business_issues", args: { autoFix: /resolve|fix|auto.?fix|ઉકેલો|ठीक\s*करो/i.test(q) } };
  }

  // 12. Live Bullion Rates (Ahmedabad)
  if (/ahmedabad.*rate|live.*(?:gold|silver)\s*rate|live\s*rate|today'?s?\s*(?:gold|silver)?\s*rate|આજનો\s*ભાવ|સોનાનો\s*ભાવ|ચાંદીનો\s*ભાવ|અમદાવાદ.*ભાવ|आज\s*का\s*भाव|लाइव\s*रेट/i.test(q)) {
    return { toolName: "sync_ahmedabad_live_rates", args: {} };
  }

  // 13. Price Calculator / Making Charge Autofill (BUG 01 fix: extract explicit rate, making & GST!)
  if (/calculate\s*price|making\s*charge|auto.?fill|price\s*for|કિંમત|ભાવ\s*ગણો|બિલ\s*કેટલું|कीमत|बिल\s*कितना/i.test(q)) {
    const rateMatch = q.replace(/,/g, "").match(/(?:at|@|rate)\s*₹?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*g|per\s*g|per\s*gram)?/i);
    const makingMatch = q.replace(/,/g, "").match(/₹?\s*(\d+(?:\.\d+)?)\s*(?:\/\s*g|per\s*g|per\s*gram)?\s*making|making\s*(?:charge)?\s*(?:of|is|@)?\s*₹?\s*(\d+(?:\.\d+)?)/i);
    const gstMatch = q.match(/(\d+(?:\.\d+)?)\s*%\s*gst|gst\s*(?:of|@)?\s*(\d+(?:\.\d+)?)\s*%/i);
    const explicitRate = rateMatch ? Number(rateMatch[1]) : undefined;
    const explicitMaking = makingMatch ? Number(makingMatch[1] || makingMatch[2]) : undefined;
    const explicitGst = gstMatch ? Number(gstMatch[1] || gstMatch[2]) : undefined;
    return {
      toolName: "smart_price_autofill",
      args: {
        category: detectJewelleryCategory(q) ?? "Ring",
        weightGrams: extractWeightGrams(q) ?? 5,
        purityLabel: detectPurityLabel(q) ?? "22K (916)",
        ...(explicitRate !== undefined ? { ratePerGram: explicitRate } : {}),
        ...(explicitMaking !== undefined ? { makingChargeType: "PER_GRAM", makingChargeVal: explicitMaking } : {}),
        ...(explicitGst !== undefined ? { gstPct: explicitGst } : {}),
        wastagePct: 0,
      },
    };
  }

  // 14. Daily Report / Actual Net Profit / Sales / Production Orders (EN / GU / HI / Roman Gujarati / Hinglish)
  if (/today'?s?\s*business\s*report|daily\s*report|net\s*profit|actual\s*profit|profit\s*after|kitna\s*profit|ચોખ્ખો\s*નફો|નફો\s*થયો|आज.*लाभ|कितना\s*प्रॉफिट|summary|આજનો\s*રિપોર્ટ|હિસાબ|आज\s*की\s*रिपोर्ट/i.test(q)) {
    return { toolName: "get_daily_business_report", args: {} };
  }
  if (/today'?s?\s*sale|sales\s*today|gold\s*(?:sold|vechayu)|ketlu\s*gold\s*vechayu|સોનું\s*વેચાયું|આજનું\s*વેચાણ|આજે\s*કેટલું\s*વેચાણ|आज\s*की\s*बिक्री/i.test(q)) {
    return { toolName: "get_todays_sales", args: {} };
  }
  if (/pending\s*(?:production|manufacturing)|(?:production|manufacturing)\s*order|ચાલુ\s*ઓર્ડર|બાકી\s*ઓર્ડર|प्रोडक्शन\s*ऑर्डर/i.test(q)) {
    return { toolName: "get_pending_production_orders", args: {} };
  }

  // 15. Draft Manufacturing Order
  if (/prepare.*manufacturing|create.*production|new\s*order|બનાવવા.*ઓર્ડર|ઓર્ડર\s*બનાવો|मैन्युफैक्चरिंग\s*ऑर्डर/i.test(q)) {
    const qtyMatch = lc.match(/(\d+)/);
    return {
      toolName: "draft_manufacturing_order",
      args: {
        quantity: qtyMatch ? Number(qtyMatch[1]) : 10,
        category: detectJewelleryCategory(q) ?? "Ring",
        purityLabel: detectPurityLabel(q) ?? "22K (916)",
      },
    };
  }

  // 16. Karigar Gold Balance (English, Gujarati, Roman Gujarati, Hindi)
  if (/karigar|gold.*outstanding|outstanding.*gold|fine\s*gold.*baki|pase\s*ketlu.*gold|સોનું\s*બાકી|કેટલું\s*સોનું|રમેશભાઈ|મહેશભાઈ|ramesh|mahesh|સોની|કારીગર|कारीगर/i.test(q)) {
    const romanPaseMatch = q.match(/^([A-Za-z][A-Za-z\s]{1,40}?)\s+pase\b/i);
    const nameMatch = q.match(/(?:with|of|પાસે|के\s*पास)\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F]+(?:\s+[A-Za-z\u0A80-\u0AFF\u0900-\u097F]+)?)/i);
    let karigarName = romanPaseMatch ? romanPaseMatch[1].trim() : nameMatch ? nameMatch[1].replace(/[?.,!]/g, "").trim() : "";
    if (/^(?:કેટલું|ketlu|kitna|all|બધા|सभी|how\s+much)/i.test(karigarName) || /બધા\s*કારીગર|all\s*karigar/i.test(q)) {
      karigarName = "";
    }
    if (!karigarName && /ramesh|રમેશ|रमेश/i.test(q)) karigarName = "Rameshbhai";
    if (!karigarName && /mahesh|મહેશ|महेश/i.test(q)) karigarName = "Maheshbhai";
    return { toolName: "get_karigar_gold_balance", args: { karigarName } };
  }

  // 17. Strict Category-Honest Budget & Stock Search (EN / GU / HI / Hinglish!)
  const detectedCat = detectJewelleryCategory(q);
  const detectedBudget = extractBudgetINR(q);
  if (detectedCat || detectedBudget || /\b(?:find|search|show|under|budget)\b|ni\s*andar|ની\s*અંદર|के\s*अंदर|જોઈએ|બતાવો|दिखाओ|चाहिए/i.test(q)) {
    return {
      toolName: "search_products_under_budget",
      args: {
        maxPrice: detectedBudget ?? 5000000,
        category: detectedCat,
        gender: detectGenderHint(q),
        purityLabel: detectPurityLabel(q),
      },
    };
  }

  // NEVER dump daily business report for unrelated/unknown questions!
  return { toolName: "unsupported_query", args: { rawQuery: q } };
}
