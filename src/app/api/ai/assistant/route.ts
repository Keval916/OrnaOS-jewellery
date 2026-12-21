import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { APPROVED_AI_TOOLS, type AiToolContext } from "@/lib/ai/tools";
import { ollamaChat } from "@/lib/ai/ollama";
import { inspectPromptSafety } from "@/lib/security";
import { requireApiPermission } from "@/lib/access";

const schema = z.object({
  message: z.string().min(1),
});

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

  if (/(?:add|create|new)\s+karigar|નવો\s*કારીગર|नया\s*कारीगर/i.test(q)) {
    const phoneMatch = query.match(/(\d{10})/);
    const specMatch = query.match(/(?:specialty|for|work)\s+([A-Za-z &]+)$/i);
    const nameMatch = query.match(/karigar\s+([A-Za-z\u0A80-\u0AFF\u0900-\u097F ]+?)(?:\s+phone|\s+mobile|\s+specialty|\s+\d|$)/i);
    return {
      toolName: "create_karigar",
      args: {
        name: nameMatch ? nameMatch[1].trim() : "",
        phone: phoneMatch ? phoneMatch[1] : "",
        specialty: specMatch ? specMatch[1].trim() : "General Gold Craft",
      },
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
  const assistantDenied = requireApiPermission(session, "ai.assistant.use");
  if (assistantDenied) return assistantDenied;

  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: "Message required" }, { status: 400 });

  const safety = inspectPromptSafety(parsed.data.message);
  if (!safety.safe) {
    return NextResponse.json({ error: safety.reason }, { status: 400 });
  }
  const query = safety.sanitized;
  const ctx: AiToolContext = {
    companyId: session.user.companyId,
    userId: session.user.id,
    userName: session.user.name || "User",
    enableShowroom: hasModuleAccess(session.user, "SHOWROOM"),
    enableManufacturing: hasModuleAccess(session.user, "MANUFACTURING"),
  };

  let chosen = detectToolDeterministic(query);
  const routerPrompt = `Choose ONE approved OrnaOS tool for the user's request (English, Gujarati, or Hindi).
Tools:
- create_karigar { "name": string, "phone": string, "specialty": string }
- update_karigar { "karigarName": string, "phone": string|null, "specialty": string|null, "newName": string|null }
- delete_karigar { "karigarName": string }
- find_free_karigars_and_assign { "category": string, "quantity": number, "purityLabel": string, "assignPending": boolean }
- audit_gold_loss_and_alert {}
- smart_price_autofill { "category": string, "weightGrams": number, "purityLabel": string }
- sync_ahmedabad_live_rates {}
- get_todays_sales {}
- get_pending_production_orders {}
- get_karigar_gold_balance { "karigarName": string }
- search_products_under_budget { "maxPrice": number, "category": string|null }
- get_slow_moving_products { "days": number }
- draft_manufacturing_order { "quantity": number, "category": string, "purityLabel": string }
- get_daily_business_report {}

Return JSON ONLY: { "toolName": string, "args": object }`;

  const aiRoute = await ollamaChat(
    [
      { role: "system", content: routerPrompt },
      { role: "user", content: query },
    ],
    { json: true, timeoutMs: 10000 }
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

  // The assistant must never do more than the signed-in user could do by hand.
  // Deny by default: a tool missing from this map cannot run.
  const TOOL_PERMISSIONS: Record<string, string[]> = {
    create_karigar: ["workshop.karigars.create"],
    update_karigar: ["workshop.karigars.edit"],
    delete_karigar: ["workshop.karigars.edit"],
    find_free_karigars_and_assign: ["workshop.orders.create"],
    audit_gold_loss_and_alert: ["workshop.gold_ledger.view"],
    smart_price_autofill: ["showroom.catalogue.view", "sales.pos.view"],
    sync_ahmedabad_live_rates: ["rates.board.update"],
    get_todays_sales: ["sales.invoices.view"],
    get_pending_production_orders: ["workshop.orders.view"],
    get_karigar_gold_balance: ["workshop.karigars.view_ledger"],
    search_products_under_budget: ["showroom.catalogue.view", "sales.pos.view"],
    get_slow_moving_products: ["showroom.inventory.view"],
    draft_manufacturing_order: ["workshop.orders.create"],
    get_daily_business_report: ["sales.reports.view", "workshop.reports.view", "accounts.ledger.view"],
  };
  const toolDenied = requireApiPermission(session, ...(TOOL_PERMISSIONS[chosen.toolName] ?? []));
  if (toolDenied) return toolDenied;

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
    "smart_price_autofill",
    "get_todays_sales",
    "search_products_under_budget",
    "get_slow_moving_products",
  ]);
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
  const isGujarati = /[\u0A80-\u0AFF]/.test(query);
  const isHindi = /[\u0900-\u097F]/.test(query);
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
    { timeoutMs: 15000 }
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
