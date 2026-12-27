import { prisma } from "@/lib/prisma";
import { D, calculateJewelleryPrice, formatINR, formatWeight, inferPurityPercent } from "@/lib/decimal";
import { computeInventoryAndSalesIntelligence, computeProductionPlan, evaluateJobCardVariance } from "@/lib/ai/intelligence";
import { writeAuditLog } from "@/lib/ledger";
import { fetchAhmedabadLiveRates } from "@/lib/rates/ahmedabad";
import { getOrAutoRefreshLiveRates } from "@/lib/rates/auto-live";
import { extractCleanPersonName, transliterateIndicToEnglish } from "@/lib/i18n/transliterate";
import { resolveAiIssues, runAiIssueDiagnostics } from "@/lib/ai/issue-resolver";
import { analyzeProfitLeakage } from "@/lib/bi/profit-leakage";
import { computeClosingReadiness } from "@/lib/movement/command-service";
import { checkWeightPromiseBreach, parseWeightPromise } from "@/lib/movement/section7";
import { JEWELLERY_CATEGORY_RULES } from "@/lib/ai/intent-parser";

export interface AiToolContext {
  companyId: string;
  userId: string;
  userName: string;
  enableShowroom: boolean;
  enableManufacturing: boolean;
}

export interface AiToolResult {
  toolName: string;
  summary: string;
  data: unknown;
  links?: Array<{ label: string; href: string }>;
  pendingConfirmation?: { id: string; title: string; summary: string };
}

export const CATEGORY_MAKING_DEFAULTS: Record<
  string,
  { makingChargeType: "PER_GRAM" | "FIXED" | "PERCENTAGE"; makingChargeVal: number; wastagePct: number; reason: string }
> = {
  Ring: { makingChargeType: "PER_GRAM", makingChargeVal: 650, wastagePct: 1.5, reason: "Standard ladies/gents ring casting & setting rate (₹650/g)" },
  Bangle: { makingChargeType: "PER_GRAM", makingChargeVal: 720, wastagePct: 1.5, reason: "CNC / Patla bangle labour rate (₹720/g)" },
  Necklace: { makingChargeType: "PERCENTAGE", makingChargeVal: 12, wastagePct: 2.0, reason: "Bridal / temple necklace craftsmanship (12%)" },
  Earring: { makingChargeType: "PER_GRAM", makingChargeVal: 800, wastagePct: 1.5, reason: "Intricate jhumka / stud work (₹800/g)" },
  Chain: { makingChargeType: "PER_GRAM", makingChargeVal: 520, wastagePct: 1.0, reason: "Machine/box link chain rate (₹520/g)" },
  Bracelet: { makingChargeType: "PER_GRAM", makingChargeVal: 680, wastagePct: 1.5, reason: "Bracelet link & lock assembly (₹680/g)" },
  Pendant: { makingChargeType: "PER_GRAM", makingChargeVal: 700, wastagePct: 1.5, reason: "Pendant casting & polish rate (₹700/g)" },
  Coin: { makingChargeType: "FIXED", makingChargeVal: 250, wastagePct: 0, reason: "Standard bullion coin minting charge (₹250 fixed)" },
};

/**
 * Approved, strictly company-scoped backend tools.
 * No raw SQL, no unpermitted mutations.
 */
export const APPROVED_AI_TOOLS: Record<
  string,
  (ctx: AiToolContext, args: Record<string, unknown>) => Promise<AiToolResult>
> = {
  async create_karigar(ctx, args) {
    if (!ctx.enableManufacturing) {
      return { toolName: "create_karigar", summary: "Manufacturing module is disabled.", data: null };
    }
    const name = extractCleanPersonName(String(args.name || ""));
    const phone = String(args.phone || "").trim();
    const specialty = transliterateIndicToEnglish(String(args.specialty || "General Gold Craft").trim()) || "General Gold Craft";
    const karigarType = String(args.karigarType || "Making").trim();
    const aadhaarNumber = args.aadhaarNumber ? String(args.aadhaarNumber).trim() : null;
    const panNumber = args.panNumber ? String(args.panNumber).trim().toUpperCase() : null;
    const city = args.city ? transliterateIndicToEnglish(String(args.city).trim()) : null;
    const state = args.state ? transliterateIndicToEnglish(String(args.state).trim()) : null;
    const pincode = args.pincode ? String(args.pincode).trim() : null;
    const wastageAllowancePct = Number(args.wastageAllowancePct ?? 1.5);

    if (!name || name.length < 2) {
      return {
        toolName: "create_karigar",
        summary: 'Please specify the karigar name, phone, and specialty (e.g., "Add karigar Sureshbhai Soni phone 9825012345 specialty Bangles").',
        data: null,
      };
    }

    const existing = await prisma.karigar.findFirst({
      where: { companyId: ctx.companyId, name: { equals: name, mode: "insensitive" } },
    });
    if (existing) {
      return {
        toolName: "create_karigar",
        summary: `Karigar "${existing.name}" (${existing.code}) already exists.`,
        data: existing,
        links: [{ label: "View Karigars", href: "/manufacturing/karigars" }],
      };
    }

    const count = await prisma.karigar.count({ where: { companyId: ctx.companyId } });
    const code = `KAR-${String(count + 1).padStart(3, "0")}`;
    const karigar = await prisma.karigar.create({
      data: {
        companyId: ctx.companyId,
        code,
        name,
        phone: phone || "9800000000",
        karigarType,
        specialty,
        aadhaarNumber,
        panNumber,
        city,
        state,
        pincode,
        wastageAllowancePct: D(wastageAllowancePct).toFixed(4),
        maxConcurrentJobs: 5,
      },
    });

    await writeAuditLog(prisma, {
      companyId: ctx.companyId,
      userId: ctx.userId,
      action: "AI_CREATE_KARIGAR",
      entityType: "Karigar",
      entityId: karigar.id,
      summary: `OrnaAI added new Karigar ${karigar.code} (${karigar.name}, ${karigar.karigarType}/${karigar.specialty}${phone ? `, phone ${phone}` : ""}${aadhaarNumber ? `, Aadhaar ${aadhaarNumber}` : ""}${city ? `, ${city}` : ""})`,
    });

    const parts = [
      `Added ${karigar.name} (${karigar.code})`,
      `Type: ${karigar.karigarType}`,
      `Phone: ${karigar.phone}`,
      aadhaarNumber ? `Aadhaar: ${aadhaarNumber}` : null,
      panNumber ? `PAN: ${panNumber}` : null,
      city ? `City: ${city}` : null,
      pincode ? `Pin: ${pincode}` : null,
    ].filter(Boolean);

    return {
      toolName: "create_karigar",
      summary: parts.join(" • ") + ".",
      data: karigar,
      links: [{ label: "Open Karigar Ledger", href: "/manufacturing/karigars" }],
    };
  },

  async update_karigar(ctx, args) {
    if (!ctx.enableManufacturing) {
      return { toolName: "update_karigar", summary: "Manufacturing module is disabled.", data: null };
    }
    const nameQuery = String(args.karigarName || args.name || "").trim();
    if (!nameQuery) {
      return {
        toolName: "update_karigar",
        summary: 'Please specify which karigar to edit (e.g., "Edit karigar Sureshbhai phone 9876543210 specialty Necklace").',
        data: null,
      };
    }

    const karigar = await prisma.karigar.findFirst({
      where: {
        companyId: ctx.companyId,
        isActive: true,
        OR: [
          { name: { contains: nameQuery, mode: "insensitive" } },
          { code: { equals: nameQuery, mode: "insensitive" } },
        ],
      },
    });
    if (!karigar) {
      return { toolName: "update_karigar", summary: `No active karigar found matching "${nameQuery}".`, data: null };
    }

    const updated = await prisma.karigar.update({
      where: { id: karigar.id },
      data: {
        ...(args.newName ? { name: String(args.newName).trim() } : {}),
        ...(args.phone ? { phone: String(args.phone).trim() } : {}),
        ...(args.specialty ? { specialty: String(args.specialty).trim() } : {}),
        ...(args.wastageAllowancePct !== undefined
          ? { wastageAllowancePct: D(Number(args.wastageAllowancePct)).toFixed(4) }
          : {}),
        ...(args.maxConcurrentJobs !== undefined ? { maxConcurrentJobs: Number(args.maxConcurrentJobs) } : {}),
      },
    });

    await writeAuditLog(prisma, {
      companyId: ctx.companyId,
      userId: ctx.userId,
      action: "AI_UPDATE_KARIGAR",
      entityType: "Karigar",
      entityId: updated.id,
      summary: `OrnaAI updated Karigar ${updated.code} (${updated.name}, ${updated.phone}, ${updated.specialty})`,
    });

    return {
      toolName: "update_karigar",
      summary: `Updated karigar ${updated.name} (${updated.code}) • Phone: ${updated.phone} • Specialty: ${updated.specialty}.`,
      data: updated,
      links: [{ label: "View Karigars", href: "/manufacturing/karigars" }],
    };
  },

  async delete_karigar(ctx, args) {
    if (!ctx.enableManufacturing) {
      return { toolName: "delete_karigar", summary: "Manufacturing module is disabled.", data: null };
    }
    const nameQuery = String(args.karigarName || args.name || "").trim();
    if (!nameQuery) {
      return { toolName: "delete_karigar", summary: 'Please specify which karigar to delete (e.g., "Delete karigar Sureshbhai").', data: null };
    }

    const karigar = await prisma.karigar.findFirst({
      where: {
        companyId: ctx.companyId,
        isActive: true,
        OR: [
          { name: { contains: nameQuery, mode: "insensitive" } },
          { code: { equals: nameQuery, mode: "insensitive" } },
        ],
      },
      include: { jobCards: { where: { currentStage: { not: "COMPLETED" } } } },
    });
    if (!karigar) {
      return { toolName: "delete_karigar", summary: `No active karigar found matching "${nameQuery}".`, data: null };
    }
    if (karigar.jobCards.length > 0) {
      return {
        toolName: "delete_karigar",
        summary: `Cannot delete ${karigar.name}: has ${karigar.jobCards.length} active job card(s). Complete or reassign them first.`,
        data: null,
        links: [{ label: "View Karigars", href: "/manufacturing/karigars" }],
      };
    }
    if (Math.abs(Number(karigar.goldBalanceFineG)) > 0.001) {
      return {
        toolName: "delete_karigar",
        summary: `Cannot delete ${karigar.name}: holds ${Number(karigar.goldBalanceFineG).toFixed(3)}g fine gold. Settle metal ledger first.`,
        data: null,
        links: [{ label: "Karigar Metal Ledger", href: "/manufacturing/karigars" }],
      };
    }

    const draft = await prisma.pendingConfirmation.create({
      data: {
        companyId: ctx.companyId,
        sourceType: "AI_DRAFT",
        title: `Delete Karigar: ${karigar.name} (${karigar.code})`,
        summary: `Remove ${karigar.name} (${karigar.specialty}, 0 active jobs, 0.000g gold balance). Historical audit records remain preserved.`,
        payloadJson: {
          action: "AI_DELETE_KARIGAR",
          karigarId: karigar.id,
          karigarName: karigar.name,
        },
        confidence: 100,
        requestedBy: ctx.userName,
      },
    });

    return {
      toolName: "delete_karigar",
      summary: `Prepared deletion request for ${karigar.name} (${karigar.code}). Confirm below to remove.`,
      data: { karigarId: karigar.id, code: karigar.code, name: karigar.name },
      links: [{ label: "View Karigars", href: "/manufacturing/karigars" }],
      pendingConfirmation: { id: draft.id, title: draft.title, summary: draft.summary },
    };
  },

  async find_free_karigars_and_assign(ctx, args) {
    if (!ctx.enableManufacturing) {
      return { toolName: "find_free_karigars_and_assign", summary: "Manufacturing module is disabled.", data: null };
    }

    const karigars = await prisma.karigar.findMany({
      where: { companyId: ctx.companyId, isActive: true },
      include: {
        jobCards: { where: { currentStage: { not: "COMPLETED" } }, select: { jobCardNo: true, currentStage: true } },
      },
    });

    const ranked = karigars
      .map((k) => ({
        id: k.id,
        code: k.code,
        name: k.name,
        specialty: k.specialty,
        activeJobs: k.jobCards.length,
        maxConcurrentJobs: k.maxConcurrentJobs,
        freeSlots: Math.max(0, k.maxConcurrentJobs - k.jobCards.length),
        goldBalanceFineG: k.goldBalanceFineG.toString(),
      }))
      .sort((a, b) => b.freeSlots - a.freeSlots || a.activeJobs - b.activeJobs);

    const completelyFree = ranked.filter((k) => k.activeJobs === 0);
    const hasCapacity = ranked.filter((k) => k.freeSlots > 0);
    const bestKarigar = ranked[0];

    const category = args.category ? String(args.category) : "Ring";
    const quantity = args.quantity ? Number(args.quantity) : null;
    const purityLabel = args.purityLabel ? String(args.purityLabel) : "22K (916)";
    const weightGrams = args.weightGrams ? Number(args.weightGrams) : quantity ? quantity * 2.5 : 25;

    let pendingConfirmation: { id: string; title: string; summary: string } | undefined;

    if (bestKarigar && (quantity || args.assignPending)) {
      const qty = quantity ?? 10;
      const draft = await prisma.pendingConfirmation.create({
        data: {
          companyId: ctx.companyId,
          sourceType: "AI_DRAFT",
          title: `Assign ${qty}x ${purityLabel} ${category} to Free Karigar ${bestKarigar.name}`,
          summary: `${bestKarigar.name} (${bestKarigar.freeSlots} free slot(s)) selected. Est. gold issue: ${weightGrams.toFixed(2)}g ${purityLabel}. Confirm to create Production Order + Job Card + Karigar Gold Issue.`,
          payloadJson: {
            action: "ASSIGN_WORK_TO_KARIGAR",
            karigarId: bestKarigar.id,
            karigarName: bestKarigar.name,
            title: `${qty}x ${purityLabel} ${category}`,
            category,
            purityLabel,
            purityPct: inferPurityPercent(purityLabel),
            quantity: qty,
            targetPieceWtG: Number((weightGrams / qty).toFixed(4)),
            issueGoldG: weightGrams,
          },
          confidence: 96,
          requestedBy: ctx.userName,
        },
      });
      pendingConfirmation = { id: draft.id, title: draft.title, summary: draft.summary };
    }

    // Also log an alert/recommendation if any karigar has 0 active jobs
    for (const fk of completelyFree.slice(0, 2)) {
      const key = `free-karigar-${fk.id}-${new Date().toISOString().slice(0, 10)}`;
      const exists = await prisma.alertRecord.findFirst({ where: { dedupeKey: key, isResolved: false } });
      if (!exists) {
        await prisma.alertRecord.create({
          data: {
            companyId: ctx.companyId,
            alertType: "KARIGAR_IDLE",
            severity: "INFO",
            title: `Free Karigar Available: ${fk.name} (${fk.specialty})`,
            message: `${fk.name} currently has 0 active job cards and ${fk.maxConcurrentJobs} free slot(s) ready for new work.`,
            entityType: "Karigar",
            entityId: fk.id,
            actionUrl: "/manufacturing/orders",
            dedupeKey: key,
          },
        });
      }
    }

    const summary = bestKarigar
      ? `${completelyFree.length} karigar(s) completely idle and ${hasCapacity.length} with free capacity. Best available: ${bestKarigar.name} (${bestKarigar.activeJobs}/${bestKarigar.maxConcurrentJobs} active jobs, ${bestKarigar.freeSlots} free slots).${
          pendingConfirmation ? " Prepared 1-click work assignment confirmation below." : ""
        }`
      : "No active karigars configured.";

    return {
      toolName: "find_free_karigars_and_assign",
      summary,
      data: { completelyFree, ranked },
      links: [
        { label: "Assign Work in Orders", href: "/manufacturing/orders" },
        { label: "Karigar Ledger", href: "/manufacturing/karigars" },
      ],
      pendingConfirmation,
    };
  },

  async audit_gold_loss_and_alert(ctx) {
    if (!ctx.enableManufacturing) {
      return { toolName: "audit_gold_loss_and_alert", summary: "Manufacturing module is disabled.", data: null };
    }
    const [company, jobs, karigars] = await Promise.all([
      prisma.company.findUnique({ where: { id: ctx.companyId } }),
      prisma.jobCard.findMany({
        where: { companyId: ctx.companyId, issuedFineGoldG: { gt: 0 } },
        include: { karigar: true, productionOrder: true },
      }),
      prisma.karigar.findMany({ where: { companyId: ctx.companyId, isActive: true } }),
    ]);

    const tolerancePct = company?.varianceTolerancePct.toString() ?? "1.5000";
    const flagged: Array<{
      jobCardNo: string;
      karigarName: string;
      stage: string;
      varianceFineG: string;
      variancePct: string;
      alertCreated: boolean;
    }> = [];

    for (const jc of jobs) {
      const v = evaluateJobCardVariance({
        issuedFineGoldG: jc.issuedFineGoldG.toString(),
        returnedProductG: jc.returnedProductG.toString(),
        recoveredScrapG: jc.recoveredScrapG.toString(),
        remainingGoldG: jc.remainingGoldG.toString(),
        purityPct: jc.purityPct.toString(),
        tolerancePct,
      });

      const pct = Number(v.variancePct);
      const lossG = Number(v.varianceFineG);
      // Flag any abnormal variance OR unrecovered gold loss beyond tolerance
      if (v.isAbnormal || (lossG > 0 && pct > Number(tolerancePct))) {
        const dedupeKey = `strong-gold-loss-${jc.id}-${jc.currentStage}`;
        const existing = await prisma.alertRecord.findFirst({ where: { dedupeKey, isResolved: false } });
        let alertCreated = false;
        if (!existing) {
          await prisma.alertRecord.create({
            data: {
              companyId: ctx.companyId,
              alertType: "METAL_VARIANCE",
              severity: "CRITICAL",
              title: `STRONG GOLD LOSS ALERT: ${jc.jobCardNo} (${v.varianceFineG}g fine / ${v.variancePct}%)`,
              message: `Job Card ${jc.jobCardNo} (${jc.karigar?.name ?? "Unassigned"}, stage ${jc.currentStage}) has ${v.varianceFineG}g unexplained fine-gold difference (tolerance ${v.tolerancePct}%). Inspect bench scrap & verify scale weight before approval.`,
              entityType: "JobCard",
              entityId: jc.id,
              actionUrl: "/manufacturing/job-cards",
              dedupeKey,
            },
          });
          alertCreated = true;
        }
        flagged.push({
          jobCardNo: jc.jobCardNo,
          karigarName: jc.karigar?.name ?? "Unassigned",
          stage: jc.currentStage,
          varianceFineG: v.varianceFineG,
          variancePct: v.variancePct,
          alertCreated,
        });
      }
    }

    const totalKarigarGold = karigars.reduce((a, k) => a.plus(D(k.goldBalanceFineG)), D(0));

    return {
      toolName: "audit_gold_loss_and_alert",
      summary:
        flagged.length > 0
          ? `STRONG GOLD LOSS ALERT: Detected ${flagged.length} job card(s) exceeding ${tolerancePct}% fine-gold tolerance! Alerts have been raised in AI Control Center.`
          : `Audited ${jobs.length} job card(s) and ${karigars.length} karigar(s) (${formatWeight(totalKarigarGold)} fine held). All variances are within ${tolerancePct}% tolerance.`,
      data: { tolerancePct, flagged, totalKarigarFineG: totalKarigarGold.toFixed(4) },
      links: [
        { label: "AI Control Center Alerts", href: "/ai-center" },
        { label: "Inspect Job Cards", href: "/manufacturing/job-cards" },
      ],
    };
  },

  async smart_price_autofill(ctx, args) {
    const category = String(args.category || "Ring");
    const weightGrams = Number(args.weightGrams || 5);
    const purityLabel = String(args.purityLabel || "22K (916)");

    const latestRate = await prisma.metalRate.findFirst({
      where: { companyId: ctx.companyId, purityLabel },
      orderBy: { effectiveAt: "desc" },
    });

    // Honor explicit user-supplied rate, making charge, GST, and wastage FIRST!
    const ratePerGram =
      typeof args.ratePerGram === "number" && args.ratePerGram > 0
        ? args.ratePerGram
        : latestRate
          ? Number(latestRate.ratePerGram)
          : 7200;
    const def = CATEGORY_MAKING_DEFAULTS[category] ?? CATEGORY_MAKING_DEFAULTS.Ring;
    const makingChargeType =
      args.makingChargeType === "FIXED" || args.makingChargeType === "PERCENTAGE" || args.makingChargeType === "PER_GRAM"
        ? args.makingChargeType
        : def.makingChargeType;
    const makingChargeVal =
      typeof args.makingChargeVal === "number" && args.makingChargeVal >= 0
        ? args.makingChargeVal
        : def.makingChargeVal;
    // Never inject hidden default wastage when user didn't specify one (BUG 01 & BUG 07 fix!)
    const wastagePct =
      typeof args.wastagePct === "number" && args.wastagePct >= 0
        ? args.wastagePct
        : 0;

    const company = await prisma.company.findUnique({ where: { id: ctx.companyId } });
    const gstPct =
      typeof args.gstPct === "number" && args.gstPct >= 0
        ? args.gstPct
        : Number(company?.defaultGstPct ?? 3);

    const calc = calculateJewelleryPrice({
      netWeightG: weightGrams,
      ratePerGram,
      makingChargeType,
      makingChargeVal,
      stoneCharges: typeof args.stoneCharges === "number" ? args.stoneCharges : 0,
      wastagePct,
      gstPct,
    });

    return {
      toolName: "smart_price_autofill",
      summary: `${weightGrams}g ${purityLabel} ${category} @ ${formatINR(ratePerGram)}/g → Metal ${formatINR(calc.metalValue)} + Making ${formatINR(calc.makingCharge)} (${makingChargeType}: ${makingChargeVal}) + GST ${gstPct}% (${formatINR(calc.gstAmount)}) = Total ${formatINR(calc.totalAmount)}.`,
      data: {
        category,
        weightGrams,
        purityLabel,
        liveRatePerGram: ratePerGram,
        suggestedMaking: { makingChargeType, makingChargeVal, wastagePct },
        gstPct,
        breakdown: calc,
      },
      links: [{ label: "Open POS Billing", href: "/showroom/pos" }],
    };
  },

  async sync_ahmedabad_live_rates(ctx) {
    const live = await fetchAhmedabadLiveRates();
    if (!live.ok) {
      return {
        toolName: "sync_ahmedabad_live_rates",
        summary: `Could not reach live Ahmedabad gold feed (${live.error}). Store continues using configured rates.`,
        data: live,
        links: [{ label: "Manage Rates", href: "/rates" }],
      };
    }

    const draft = await prisma.pendingConfirmation.create({
      data: {
        companyId: ctx.companyId,
        sourceType: "AI_DRAFT",
        title: `Apply Ahmedabad Live Gold Rates (24K: ₹${live.gold24kPerGram}/g, 22K: ₹${live.gold22kPerGram}/g)`,
        summary: `Fetched from ${live.source}: 24K ₹${live.gold24kPerGram}/g, 22K ₹${live.gold22kPerGram}/g, 18K ₹${live.gold18kPerGram}/g${live.silverPerGram ? `, Silver ₹${live.silverPerGram}/g` : ""}. Confirm to update store rates.`,
        payloadJson: { action: "APPLY_AHMEDABAD_RATES", live: JSON.parse(JSON.stringify(live)) },
        confidence: 100,
        requestedBy: ctx.userName,
      },
    });

    return {
      toolName: "sync_ahmedabad_live_rates",
      summary: `Live Ahmedabad Bullion Rates: 24K ₹${live.gold24kPerGram}/g • 22K ₹${live.gold22kPerGram}/g • 18K ₹${live.gold18kPerGram}/g${live.silverPerGram ? ` • Silver ₹${live.silverPerGram}/g` : ""}. Confirm below to apply to store.`,
      data: live,
      links: [{ label: "Gold & Silver Rates", href: "/rates" }],
      pendingConfirmation: { id: draft.id, title: draft.title, summary: draft.summary },
    };
  },

  async get_todays_sales(ctx) {
    if (!ctx.enableShowroom) {
      return { toolName: "get_todays_sales", summary: "Showroom module is disabled for this company.", data: null };
    }
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const invoices = await prisma.saleInvoice.findMany({
      where: { companyId: ctx.companyId, soldAt: { gte: start } },
      include: { customer: { select: { name: true } } },
      orderBy: { soldAt: "desc" },
    });
    const total = invoices.reduce((acc, i) => acc.plus(D(i.grandTotal)), D(0));
    return {
      toolName: "get_todays_sales",
      summary: `Found ${invoices.length} invoice(s) today totaling ${formatINR(total)}.`,
      data: {
        count: invoices.length,
        totalINR: total.toFixed(2),
        invoices: invoices.map((i) => ({
          invoiceNo: i.invoiceNo,
          customer: i.customer?.name ?? "Walk-in",
          grandTotal: i.grandTotal.toString(),
          paymentMode: i.paymentMode,
        })),
      },
      links: [{ label: "View Sales", href: "/showroom/sales" }],
    };
  },

  async get_pending_production_orders(ctx) {
    if (!ctx.enableManufacturing) {
      return { toolName: "get_pending_production_orders", summary: "Manufacturing module is disabled for this company.", data: null };
    }
    const orders = await prisma.productionOrder.findMany({
      where: { companyId: ctx.companyId, status: { in: ["PLANNED", "IN_PROGRESS"] } },
      include: { jobCards: { select: { jobCardNo: true, currentStage: true, karigar: { select: { name: true } } } } },
      orderBy: { dueDate: "asc" },
    });
    return {
      toolName: "get_pending_production_orders",
      summary: `There are ${orders.length} active/pending production order(s).`,
      data: orders.map((o) => ({
        orderNo: o.orderNo,
        title: o.title,
        quantity: o.quantity,
        purityLabel: o.purityLabel,
        totalGoldReqG: o.totalGoldReqG.toString(),
        dueDate: o.dueDate.toISOString().slice(0, 10),
        status: o.status,
        jobCards: o.jobCards,
      })),
      links: [{ label: "Production Orders", href: "/manufacturing/orders" }],
    };
  },

  async get_karigar_gold_balance(ctx, args) {
    if (!ctx.enableManufacturing) {
      return { toolName: "get_karigar_gold_balance", summary: "Manufacturing module is disabled.", data: null };
    }
    const nameQuery = String(args.karigarName ?? "").trim();
    const karigars = await prisma.karigar.findMany({
      where: {
        companyId: ctx.companyId,
        ...(nameQuery ? { name: { contains: nameQuery, mode: "insensitive" } } : {}),
      },
      orderBy: { goldBalanceFineG: "desc" },
    });
    return {
      toolName: "get_karigar_gold_balance",
      summary: karigars.length
        ? karigars.map((k) => `${k.name}: ${formatWeight(k.goldBalanceFineG)} fine gold`).join(" | ")
        : `No karigar matching "${nameQuery}" was found.`,
      data: karigars.map((k) => ({
        code: k.code,
        name: k.name,
        specialty: k.specialty,
        goldBalanceFineG: k.goldBalanceFineG.toString(),
      })),
      links: [{ label: "Karigar Metal Ledger", href: "/manufacturing/karigars" }],
    };
  },

  async search_products_under_budget(ctx, args) {
    if (!ctx.enableShowroom) {
      return { toolName: "search_products_under_budget", summary: "Showroom module is disabled.", data: null };
    }
    const maxPrice = Number(args.maxPrice ?? 5000000);
    const category = args.category ? String(args.category) : undefined;
    const gender = args.gender ? String(args.gender).toUpperCase() : undefined;
    const purityLabel = args.purityLabel ? String(args.purityLabel) : undefined;

    const [products, autoRates] = await Promise.all([
      prisma.product.findMany({
        where: {
          companyId: ctx.companyId,
          status: "IN_STOCK",
          stockQty: { gt: 0 },
        },
      }),
      getOrAutoRefreshLiveRates(ctx.companyId),
    ]);

    const catRule = category
      ? JEWELLERY_CATEGORY_RULES.find((r) => r.canonical.toLowerCase() === category.toLowerCase())
      : null;

    const filtered = products.filter((p) => {
      const text = `${p.category} ${p.name}`.toLowerCase();
      // Strict word-boundary category honesty: Ring MUST NEVER match Earring!
      if (category) {
        if (catRule) {
          if (!catRule.regex.test(text)) return false;
        } else if (!new RegExp(`\\b${category.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)) {
          return false;
        }
      }
      if (purityLabel && p.purityLabel !== purityLabel) return false;
      if (gender === "GENTS" && !/\b(gents?|men'?s?|male)\b/i.test(text)) return false;
      if (gender === "LADIES" && /\b(gents?|men'?s?|male|kids?)\b/i.test(text)) return false;
      return true;
    });

    const matches = filtered
      .map((p) => {
        const rate =
          autoRates.ratesMap[p.purityLabel] ??
          autoRates.ratesMap["22K (916)"] ??
          autoRates.ratesMap["24K (999)"] ??
          0;
        const calc = calculateJewelleryPrice({
          netWeightG: p.netWeightG,
          ratePerGram: rate,
          makingChargeType: p.makingChargeType,
          makingChargeVal: p.makingChargeVal,
          stoneCharges: p.stoneCharges,
          wastagePct: p.wastagePct,
          gstPct: 3,
        });
        return {
          code: p.code,
          name: p.name,
          category: p.category,
          purityLabel: p.purityLabel,
          netWeightG: p.netWeightG.toString(),
          locationTray: p.locationTray || "Main Counter",
          estimatedPriceINR: Math.round(Number(calc.totalAmount)),
        };
      })
      .filter((p) => p.estimatedPriceINR <= maxPrice)
      .sort((a, b) => a.estimatedPriceINR - b.estimatedPriceINR);

    const label = [gender, purityLabel, category ?? "jewellery"].filter(Boolean).join(" ");
    const budgetText = maxPrice < 5000000 ? ` under ${formatINR(maxPrice)}` : "";

    return {
      toolName: "search_products_under_budget",
      summary:
        matches.length > 0
          ? `Found ${matches.length} in-stock ${label} item(s)${budgetText}: ` +
            matches
              .slice(0, 5)
              .map((m) => `${m.name} (${m.code}, ${m.netWeightG}g, Tray: ${m.locationTray}, ${formatINR(m.estimatedPriceINR)})`)
              .join(" • ")
          : `No Stock Available — 0 in-stock ${label} item(s) matched${budgetText}.`,
      data: matches,
      links: [
        { label: "Smart AI Assistant", href: "/showroom/assistant" },
        { label: "Open Catalogue", href: "/showroom/catalogue" },
      ],
    };
  },

  async get_slow_moving_products(ctx, args) {
    const days = Number(args.days ?? 90);
    const intel = await computeInventoryAndSalesIntelligence(ctx.companyId);
    const filtered = intel.slowMoving.filter((p) => p.daysInStock >= days);
    return {
      toolName: "get_slow_moving_products",
      summary: `Found ${filtered.length} product(s) unsold for ${days}+ days.`,
      data: filtered,
      links: [{ label: "AI Control Center", href: "/ai-center" }],
    };
  },

  async draft_manufacturing_order(ctx, args) {
    if (!ctx.enableManufacturing) {
      return { toolName: "draft_manufacturing_order", summary: "Manufacturing module is disabled.", data: null };
    }
    const quantity = Number(args.quantity ?? 10);
    const category = String(args.category ?? "Ring");
    const purityLabel = String(args.purityLabel ?? "22K (916)");
    const targetPieceWtG = Number(args.targetPieceWtG ?? 2.5);
    const purityPct = inferPurityPercent(purityLabel);

    const plan = await computeProductionPlan({
      companyId: ctx.companyId,
      category,
      purityLabel,
      purityPct,
      quantity,
      targetPieceWtG,
    });

    const draft = await prisma.pendingConfirmation.create({
      data: {
        companyId: ctx.companyId,
        sourceType: "AI_DRAFT",
        title: `Production Order Draft: ${quantity}x ${purityLabel} ${category}`,
        summary: `Requires ${plan.fineGoldRequiredG}g fine gold (${plan.hasShortage ? `SHORTAGE: ${plan.shortageFineGoldG}g` : "Stock available"}). Recommended karigar: ${plan.rankedKarigars[0]?.name ?? "Unassigned"}.`,
        payloadJson: {
          action: "CREATE_PRODUCTION_ORDER",
          title: `${quantity}x ${purityLabel} ${category}`,
          category,
          purityLabel,
          purityPct,
          quantity,
          targetPieceWtG,
          dueDate: plan.estimatedDeliveryDate,
          recommendedKarigarId: plan.rankedKarigars[0]?.id ?? null,
        },
        confidence: 95,
        requestedBy: ctx.userName,
      },
    });

    return {
      toolName: "draft_manufacturing_order",
      summary: `Prepared manufacturing draft (${draft.title}) awaiting confirmation. Total gold needed: ${plan.grossWithAllowanceG}g gross (${plan.fineGoldRequiredG}g fine).`,
      data: { draftId: draft.id, plan },
      links: [
        { label: "Confirm in AI Control Center", href: "/ai-center" },
        { label: "Production Orders", href: "/manufacturing/orders" },
      ],
      pendingConfirmation: { id: draft.id, title: draft.title, summary: draft.summary },
    };
  },

  async get_daily_business_report(ctx) {
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    const alertEntities = [
      ...(ctx.enableShowroom ? ["Product", "SaleInvoice", "PurchaseEntry", "Customer", "Supplier", "CustomerOrder", "RepairOrder", "PaymentRecord", "MetalRate"] : []),
      ...(ctx.enableManufacturing ? ["JobCard", "ProductionOrder", "Karigar", "RawMaterial", "ScrapRecovery", "DispatchRecord"] : []),
    ];
    const [sales, purchases, activeJobs, openAlerts, karigars] = await Promise.all([
      ctx.enableShowroom
        ? prisma.saleInvoice.findMany({ where: { companyId: ctx.companyId, soldAt: { gte: start } } })
        : Promise.resolve([]),
      ctx.enableShowroom
        ? prisma.purchaseEntry.findMany({ where: { companyId: ctx.companyId, billDate: { gte: start } } })
        : Promise.resolve([]),
      ctx.enableManufacturing
        ? prisma.jobCard.count({ where: { companyId: ctx.companyId, currentStage: { not: "COMPLETED" } } })
        : Promise.resolve(0),
      prisma.alertRecord.count({
        where: {
          companyId: ctx.companyId,
          isResolved: false,
          ...(ctx.enableShowroom && ctx.enableManufacturing
            ? {}
            : { entityType: { in: alertEntities } }),
        },
      }),
      ctx.enableManufacturing
        ? prisma.karigar.findMany({ where: { companyId: ctx.companyId, isActive: true } })
        : Promise.resolve([]),
    ]);

    const salesTotal = sales.reduce((acc, s) => acc.plus(D(s.grandTotal)), D(0));
    const purchaseTotal = purchases.reduce((acc, p) => acc.plus(D(p.totalAmount)), D(0));
    const karigarGold = karigars.reduce((acc, k) => acc.plus(D(k.goldBalanceFineG)), D(0));

    return {
      toolName: "get_daily_business_report",
      summary: `Today's Report: ${sales.length} sale(s) (${formatINR(salesTotal)}), ${purchases.length} purchase(s) (${formatINR(purchaseTotal)}), ${activeJobs} active job card(s), ${formatWeight(karigarGold)} gold with karigars, ${openAlerts} open alert(s).`,
      data: {
        date: new Date().toISOString().slice(0, 10),
        salesCount: sales.length,
        salesTotalINR: salesTotal.toFixed(2),
        purchasesCount: purchases.length,
        purchaseTotalINR: purchaseTotal.toFixed(2),
        activeJobCards: activeJobs,
        karigarGoldFineG: karigarGold.toFixed(4),
        openAlerts,
      },
      links: [{ label: "Showroom Reports", href: "/showroom/reports" }],
    };
  },

  async resolve_business_issues(ctx, args) {
    const autoFix = Boolean(args.autoFix);
    if (autoFix) {
      const result = await resolveAiIssues({
        companyId: ctx.companyId,
        userId: ctx.userId,
        userName: ctx.userName,
        createAlertsForManual: true,
      });
      return {
        toolName: "resolve_business_issues",
        summary: `AI Issue Resolver completed: auto-fixed ${result.resolvedCount} sync/formula issue(s), queued ${result.alertedCount} manual-review alert(s). Current health score: ${result.reportAfter.healthScore}/100.`,
        data: result,
        links: [
          { label: "AI Control Center", href: "/ai-center" },
          { label: "Gold & Profit Hub", href: "/manufacturing/intelligence" },
        ],
      };
    }

    const report = await runAiIssueDiagnostics(ctx.companyId);
    return {
      toolName: "resolve_business_issues",
      summary: report.summary,
      data: report,
      links: [
        { label: "AI Control Center", href: "/ai-center" },
        { label: "Gold & Profit Hub", href: "/manufacturing/intelligence" },
      ],
    };
  },

  async create_customer(ctx, args) {
    if (!ctx.enableShowroom) {
      return { toolName: "create_customer", summary: "Showroom module is disabled.", data: null };
    }
    // BUG 04 fix: preserve full requested name including QA prefixes/codes (never truncate to "Qa Test"!)
    const rawName = String(args.name || "").replace(/\s+/g, " ").trim();
    const name = rawName.length >= 2 ? rawName : extractCleanPersonName(rawName);
    const phone = String(args.phone || "").replace(/\D/g, "").slice(-10);
    if (!name || name.length < 2 || phone.length < 10 || /^[0]/.test(phone) || /^(\d)\1{9}$/.test(phone)) {
      return {
        toolName: "create_customer",
        summary: 'Please provide customer name and valid 10-digit mobile (e.g., "Add customer Rajeshbhai Patel 9825012345 city Rajkot").',
        data: null,
      };
    }
    const existing = await prisma.customer.findFirst({
      where: { companyId: ctx.companyId, phone },
    });
    if (existing) {
      return {
        toolName: "create_customer",
        summary: `Customer "${existing.name}" (${existing.phone}${existing.city ? `, ${existing.city}` : ""}) already exists.`,
        data: existing,
        links: [{ label: "Open Customers", href: "/showroom/parties" }],
      };
    }
    const customer = await prisma.customer.create({
      data: {
        companyId: ctx.companyId,
        name,
        phone,
        city: args.city ? String(args.city).trim() : null,
      },
    });
    await writeAuditLog(prisma, {
      companyId: ctx.companyId,
      userId: ctx.userId,
      action: "AI_CREATE_CUSTOMER",
      entityType: "Customer",
      entityId: customer.id,
      summary: `OrnaAI added customer ${customer.name} (${customer.phone}${customer.city ? `, ${customer.city}` : ""})`,
    });
    return {
      toolName: "create_customer",
      summary: `Added new customer ${customer.name} (${customer.phone}${customer.city ? `, City: ${customer.city}` : ""}).`,
      data: customer,
      links: [{ label: "Open Customers", href: "/showroom/parties" }],
    };
  },

  async find_customer_balance(ctx, args) {
    if (!ctx.enableShowroom) {
      return { toolName: "find_customer_balance", summary: "Showroom module is disabled.", data: null };
    }
    const query = String(args.customerQuery || args.name || "").trim();
    if (!query) {
      return { toolName: "find_customer_balance", summary: "Please specify customer name or mobile number.", data: null };
    }
    const customers = await prisma.customer.findMany({
      where: {
        companyId: ctx.companyId,
        OR: [
          { name: { contains: query, mode: "insensitive" } },
          { phone: { contains: query.replace(/\D/g, "") || "__none__" } },
        ],
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    });
    if (customers.length === 0) {
      return {
        toolName: "find_customer_balance",
        summary: `No customer found matching "${query}".`,
        data: [],
        links: [{ label: "Open Customers", href: "/showroom/parties" }],
      };
    }
    return {
      toolName: "find_customer_balance",
      summary: customers
        .map((c) => `${c.name} (${c.phone}${c.city ? `, ${c.city}` : ""}) — Balance Due: ${formatINR(c.balanceDue)}`)
        .join(" • "),
      data: customers,
      links: [{ label: "Open Customers", href: "/showroom/parties" }],
    };
  },

  async get_repair_status(ctx) {
    if (!ctx.enableShowroom) {
      return { toolName: "get_repair_status", summary: "Showroom module is disabled.", data: null };
    }
    const repairs = await prisma.repairOrder.findMany({
      where: { companyId: ctx.companyId, status: { not: "DELIVERED" } },
      include: { customer: { select: { name: true, phone: true } } },
      orderBy: { dueDate: "asc" },
      take: 20,
    });
    const overdue = repairs.filter((r) => r.dueDate < new Date()).length;
    return {
      toolName: "get_repair_status",
      summary:
        repairs.length > 0
          ? `${repairs.length} open repair order(s) (${overdue} overdue): ` +
            repairs.slice(0, 5).map((r) => `${r.repairNo} ${r.customer.name} — ${r.itemDescription} [${r.status}]`).join(" • ")
          : "No pending customer repair orders right now.",
      data: repairs,
      links: [{ label: "Old Gold & Repairs", href: "/showroom/exchange-repairs" }],
    };
  },

  async get_stone_stock(ctx) {
    const stones = await prisma.stone.findMany({
      where: { companyId: ctx.companyId, currentStatus: { in: ["AVAILABLE", "ON_MEMO", "WITH_KARIGAR"] } },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    const avail = stones.filter((s) => s.currentStatus === "AVAILABLE");
    const totalCarat = avail.reduce((acc, s) => acc.plus(D(s.carat)), D(0));
    return {
      toolName: "get_stone_stock",
      summary: `Stone Store: ${avail.length} available stone(s) (${totalCarat.toFixed(2)} ct total), ${stones.length - avail.length} on memo/with karigar.`,
      data: { availableCount: avail.length, totalAvailableCarat: totalCarat.toFixed(4), sample: stones.slice(0, 10) },
      links: [{ label: "Open Stone Store", href: "/showroom/stone-store" }],
    };
  },

  async get_dead_stock_summary(ctx, args) {
    if (!ctx.enableShowroom) {
      return { toolName: "get_dead_stock_summary", summary: "Showroom module is disabled.", data: null };
    }
    const days = Number(args.days ?? 90);
    const cutoff = Date.now() - days * 86400000;
    const [products, autoRates] = await Promise.all([
      prisma.product.findMany({ where: { companyId: ctx.companyId, stockQty: { gt: 0 } } }),
      getOrAutoRefreshLiveRates(ctx.companyId),
    ]);
    const dead = products.filter((p) => new Date(p.createdAt).getTime() < cutoff);
    let tiedVal = D(0);
    let tiedWt = D(0);
    for (const p of dead) {
      const rate = autoRates.ratesMap[p.purityLabel] ?? autoRates.ratesMap["22K (916)"] ?? 0;
      const calc = calculateJewelleryPrice({
        netWeightG: p.netWeightG.toString(),
        ratePerGram: rate,
        makingChargeType: p.makingChargeType,
        makingChargeVal: p.makingChargeVal.toString(),
        stoneCharges: p.stoneCharges.toString(),
        gstPct: 3,
      });
      tiedVal = tiedVal.plus(D(calc.totalAmount).mul(p.stockQty));
      tiedWt = tiedWt.plus(D(p.netWeightG.toString()).mul(p.stockQty));
    }
    return {
      toolName: "get_dead_stock_summary",
      summary: `Dead Stock (${days}+ days): ${dead.length} SKU(s), ${tiedWt.toFixed(2)}g net weight, est. ${formatINR(tiedVal)} tied up at live rates.`,
      data: { days, count: dead.length, weightG: tiedWt.toFixed(3), valueINR: tiedVal.toFixed(2) },
      links: [{ label: "BI Intelligence Suite", href: "/bi/suite" }],
    };
  },

  async get_profit_leakage_summary(ctx) {
    const [autoRates, invoices, returns, repairs, jobCards, approvals] = await Promise.all([
      getOrAutoRefreshLiveRates(ctx.companyId),
      prisma.saleInvoice.findMany({ where: { companyId: ctx.companyId }, include: { items: true }, take: 200 }),
      prisma.salesReturn.findMany({ where: { companyId: ctx.companyId }, take: 100 }),
      prisma.repairOrder.findMany({ where: { companyId: ctx.companyId }, take: 100 }),
      prisma.jobCard.findMany({ where: { companyId: ctx.companyId }, take: 150 }),
      prisma.approvalRequest.findMany({ where: { companyId: ctx.companyId, status: "APPROVED" }, select: { entityId: true } }),
    ]);
    const summary = analyzeProfitLeakage({
      ratesMap: autoRates.ratesMap,
      approvedDiscountEntityIds: new Set(approvals.map((a) => a.entityId || "")),
      invoices: invoices.map((i) => ({
        ...i,
        subtotal: i.subtotal.toString(),
        discountAmount: i.discountAmount.toString(),
        gstAmount: i.gstAmount.toString(),
        grandTotal: i.grandTotal.toString(),
        items: i.items.map((it) => ({
          ...it,
          netWeightG: it.netWeightG.toString(),
          ratePerGram: it.ratePerGram.toString(),
          metalValue: it.metalValue.toString(),
          makingCharge: it.makingCharge.toString(),
          stoneCharge: it.stoneCharge.toString(),
          lineTotal: it.lineTotal.toString(),
        })),
      })),
      returns: returns.map((r) => ({ ...r, refundAmount: r.refundAmount.toString() })),
      repairs: repairs.map((r) => ({
        ...r,
        estimatedCharge: r.estimatedCharge.toString(),
        finalCharge: r.finalCharge ? r.finalCharge.toString() : null,
      })),
      jobCards: jobCards.map((j) => ({ ...j, varianceFineG: j.varianceFineG.toString() })),
    });
    return {
      toolName: "get_profit_leakage_summary",
      summary: `Profit Leakage Detector: ${summary.exceptions.length} exception(s) found — Potential: ${formatINR(summary.potentialLeakageINR)}, Confirmed: ${formatINR(summary.confirmedLeakageINR)}, Approved: ${formatINR(summary.approvedExceptionsINR)}.`,
      data: summary,
      links: [{ label: "Profit Leakage Detector", href: "/bi/profit-leakage" }],
    };
  },

  async check_movement_and_swaps(ctx, args) {
    const scanCode = String(args.scanCode || "").trim();
    if (scanCode) {
      const entity = await prisma.trackedEntity.findFirst({
        where: {
          companyId: ctx.companyId,
          OR: [
            { permanentCode: { equals: scanCode, mode: "insensitive" } },
            { barcodeValue: { equals: scanCode, mode: "insensitive" } },
          ],
        },
        include: { location: true, obligations: { where: { status: { in: ["OPEN", "DISPUTED"] } } } },
      });
      if (entity) {
        const hint = entity.obligations[0]?.gujaratiHint || entity.obligations[0]?.searchHint;
        return {
          toolName: "check_movement_and_swaps",
          summary: `${entity.displayName} (${entity.permanentCode}): Status=${entity.commercialStatus}, Location=${entity.location?.name ?? "Unassigned"}, Custodian=${entity.custodianName ?? "None"}, Fine=${entity.fineWeightG?.toString() ?? "PENDING"}.${hint ? ` ${hint}` : ""}`,
          data: entity,
          links: [{ label: "Movement Control", href: "/movement-control" }],
        };
      }
    }
    const readiness = await computeClosingReadiness(prisma, ctx.companyId);
    return {
      toolName: "check_movement_and_swaps",
      summary: readiness.cleanCloseAllowed
        ? "Clean Close Ready — 0 open obligations, 0 tray swap incidents, 0 offline stations."
        : `Clean Close BLOCKED: ${readiness.blockers.join("; ")}.${readiness.openObligations[0]?.gujaratiHint ? ` First gap: ${readiness.openObligations[0].gujaratiHint}` : ""}`,
      data: readiness,
      links: [{ label: "Movement Control", href: "/movement-control" }],
    };
  },

  async check_customer_promise(ctx, args) {
    const promiseText = String(args.promiseText || "");
    const actualWeightG = Number(args.actualWeightG ?? 20);
    const parsedPromise = parseWeightPromise(promiseText);
    const check = checkWeightPromiseBreach(parsedPromise, actualWeightG);
    return {
      toolName: "check_customer_promise",
      summary:
        check.status === "PASS"
          ? `Promise PASS: ${actualWeightG}g satisfies "${promiseText}" (${parsedPromise.comparator} ${parsedPromise.targetWeightG}g).`
          : check.status === "BREACH_REQUIRES_APPROVAL"
            ? `Promise BREACH: ${actualWeightG}g violates "${promiseText}" (${parsedPromise.comparator} ${parsedPromise.targetWeightG}g). Revised customer approval required before casting/billing.`
            : `No weight limit detected in "${promiseText}".`,
      data: { parsedPromise, check },
      links: [{ label: "Movement Control (Section 7)", href: "/movement-control" }],
    };
  },
};
