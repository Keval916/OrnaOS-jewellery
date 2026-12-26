import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { checkOllamaHealth } from "@/lib/ai/ollama";
import { checkWhisperAvailable } from "@/lib/ai/whisper";
import { computeInventoryAndSalesIntelligence } from "@/lib/ai/intelligence";
import { runCompanyAutomations } from "@/lib/worker/engine";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
    return NextResponse.json({ error: "AI control center access requires an authorized role" }, { status: 403 });
  }
  if (!session.user.aiEnabled && session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN") {
    return NextResponse.json({ error: "AI features are disabled for this company" }, { status: 403 });
  }
  if (
    session.user.role !== "SUPERADMIN" &&
    (!hasModuleAccess(session.user, "AI_AUTOMATION") || !hasAiFeatureAccess(session.user, "AI_AUTOMATION"))
  ) {
    return NextResponse.json({ error: "AI automation is not included in this license" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const fastOllamaHealth = Promise.race([
    checkOllamaHealth().catch((err) => ({
      reachable: false,
      baseUrl: "http://127.0.0.1:11434",
      models: [] as string[],
      textModel: "",
      textModelReady: false,
      visionModel: "",
      visionModelReady: false,
      error: err instanceof Error ? err.message : "Ollama unreachable",
    })),
    new Promise<Awaited<ReturnType<typeof checkOllamaHealth>>>((resolve) =>
      setTimeout(
        () =>
          resolve({
            reachable: false,
            baseUrl: "http://127.0.0.1:11434",
            models: [],
            textModel: "",
            textModelReady: false,
            visionModel: "",
            visionModelReady: false,
            error: "Timed out (local Ollama not running)",
          }),
        1200,
      ),
    ),
  ]);

  const [company, recommendations, alerts, pendingConfirmations, automationSettings, automationLogs, ollama, whisper, intelligence] =
    await Promise.all([
      prisma.company.findUnique({ where: { id: companyId }, select: { aiEnabled: true } }),
      prisma.aiRecommendation.findMany({ where: { companyId, status: "ACTIVE" }, orderBy: { createdAt: "desc" } }),
      prisma.alertRecord.findMany({ where: { companyId, isResolved: false }, orderBy: { createdAt: "desc" } }),
      prisma.pendingConfirmation.findMany({ where: { companyId, status: "PENDING" }, orderBy: { createdAt: "desc" } }),
      prisma.automationSetting.findMany({ where: { companyId }, orderBy: { ruleKey: "asc" } }),
      prisma.automationLog.findMany({ where: { companyId }, orderBy: { executedAt: "desc" }, take: 30 }),
      fastOllamaHealth,
      checkWhisperAvailable().catch(() => ({ available: false, binPath: "", modelPath: "" })),
      computeInventoryAndSalesIntelligence(companyId),
    ]);

  return NextResponse.json({
    aiEnabled: company?.aiEnabled ?? true,
    models: { ollama, whisper, tesseract: { available: true, engine: "Tesseract.js (Local WASM)" } },
    recommendations,
    alerts,
    pendingConfirmations,
    automationSettings,
    automationLogs,
    intelligence,
  });
}

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("TOGGLE_AI"), aiEnabled: z.boolean() }),
  z.object({ action: z.literal("TOGGLE_RULE"), ruleKey: z.string(), isEnabled: z.boolean() }),
  z.object({ action: z.literal("RUN_AUTOMATIONS"), onlyRuleKey: z.string().optional() }),
  z.object({ action: z.literal("RESOLVE_ALERT"), alertId: z.string() }),
  z.object({ action: z.literal("DISMISS_REC"), recId: z.string() }),
  z.object({ action: z.literal("HANDLE_CONFIRMATION"), confirmationId: z.string(), decision: z.enum(["CONFIRMED", "REJECTED"]) }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER", "MANAGER"].includes(session.user.role)) {
    return NextResponse.json({ error: "AI control center access requires an authorized role" }, { status: 403 });
  }

  const parsed = actionSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "TOGGLE_AI" && session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN") {
    return NextResponse.json({ error: "Only the owner can change company AI settings" }, { status: 403 });
  }
  if (
    d.action !== "TOGGLE_AI" &&
    session.user.role !== "SUPERADMIN" &&
    (!hasModuleAccess(session.user, "AI_AUTOMATION") || !hasAiFeatureAccess(session.user, "AI_AUTOMATION"))
  ) {
    return NextResponse.json({ error: "AI automation is not included in this license" }, { status: 403 });
  }
  if (d.action !== "TOGGLE_AI" && !session.user.aiEnabled) {
    return NextResponse.json({ error: "AI features are disabled for this company" }, { status: 403 });
  }
  if (["TOGGLE_RULE", "RUN_AUTOMATIONS"].includes(d.action) && session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN") {
    return NextResponse.json({ error: "Only the owner can manage automations" }, { status: 403 });
  }
  if (d.action === "HANDLE_CONFIRMATION" && !session.user.canApproveSensitive) {
    return NextResponse.json({ error: "Sensitive transaction approval is required" }, { status: 403 });
  }

  if (d.action === "TOGGLE_AI") {
    await prisma.company.update({ where: { id: companyId }, data: { aiEnabled: d.aiEnabled } });
    return NextResponse.json({ ok: true, aiEnabled: d.aiEnabled });
  }

  if (d.action === "TOGGLE_RULE") {
    await prisma.automationSetting.update({
      where: { companyId_ruleKey: { companyId, ruleKey: d.ruleKey } },
      data: { isEnabled: d.isEnabled },
    });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "RUN_AUTOMATIONS") {
    const results = await runCompanyAutomations(companyId, { force: true, onlyRuleKey: d.onlyRuleKey });
    return NextResponse.json({ results });
  }

  if (d.action === "RESOLVE_ALERT") {
    const updated = await prisma.alertRecord.updateMany({
      where: { id: d.alertId, companyId },
      data: { isResolved: true, resolvedAt: new Date() },
    });
    if (!updated.count) return NextResponse.json({ error: "Alert not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "DISMISS_REC") {
    const updated = await prisma.aiRecommendation.updateMany({
      where: { id: d.recId, companyId },
      data: { status: "DISMISSED" },
    });
    if (!updated.count) return NextResponse.json({ error: "Recommendation not found" }, { status: 404 });
    return NextResponse.json({ ok: true });
  }

  if (d.action === "HANDLE_CONFIRMATION") {
    const conf = await prisma.pendingConfirmation.findFirst({
      where: { id: d.confirmationId, companyId, status: "PENDING" },
    });
    if (!conf) return NextResponse.json({ error: "Not found" }, { status: 404 });

    const pendingPayload = conf.payloadJson as Record<string, unknown>;
    if (
      (["CREATE_PRODUCTION_ORDER", "ASSIGN_WORK_TO_KARIGAR", "AI_DELETE_KARIGAR"].includes(String(pendingPayload.action))) &&
      !hasModuleAccess(session.user, "MANUFACTURING")
    ) {
      return NextResponse.json({ error: "Manufacturing access is not enabled for this user" }, { status: 403 });
    }
    if (pendingPayload.action === "ASSIGN_WORK_TO_KARIGAR" && pendingPayload.karigarId) {
      const karigar = await prisma.karigar.findFirst({
        where: { id: String(pendingPayload.karigarId), companyId },
        select: { id: true },
      });
      if (!karigar) return NextResponse.json({ error: "Karigar not found" }, { status: 404 });
    }

    if (d.decision === "CONFIRMED") {
      const payload = pendingPayload;
      if (payload.action === "CREATE_PRODUCTION_ORDER" || payload.action === "ASSIGN_WORK_TO_KARIGAR") {
        const count = await prisma.productionOrder.count({ where: { companyId } });
        const orderNo = `PO-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(count + 1).padStart(4, "0")}`;
        const qty = Number(payload.quantity ?? 10);
        const wt = Number(payload.targetPieceWtG ?? 2.5);
        const purityLabel = String(payload.purityLabel || "22K (916)");
        const purityPct = Number(payload.purityPct ?? 91.6);
        const dueDate = payload.dueDate ? new Date(String(payload.dueDate)) : new Date(Date.now() + 7 * 86400000);

        const order = await prisma.productionOrder.create({
          data: {
            companyId,
            orderNo,
            title: String(payload.title || conf.title),
            category: String(payload.category || "Ring"),
            purityLabel,
            purityPct: purityPct.toFixed(4),
            quantity: qty,
            targetPieceWtG: wt.toFixed(4),
            totalGoldReqG: (qty * wt).toFixed(4),
            dueDate,
            status: payload.action === "ASSIGN_WORK_TO_KARIGAR" ? "IN_PROGRESS" : "PLANNED",
            createdBy: session.user.name || "AI Confirmed",
          },
        });

        if (payload.action === "ASSIGN_WORK_TO_KARIGAR" && payload.karigarId) {
          const jcCount = await prisma.jobCard.count({ where: { companyId } });
          const jobCardNo = `JC-${new Date().getFullYear()}${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(jcCount + 1).padStart(4, "0")}`;
          const issueG = Number(payload.issueGoldG ?? qty * wt);
          const fineG = (issueG * purityPct) / 100;
          const karigarId = String(payload.karigarId);

          const jc = await prisma.jobCard.create({
            data: {
              companyId,
              jobCardNo,
              barcodeValue: jobCardNo,
              productionOrderId: order.id,
              karigarId,
              assignedById: session.user.id,
              batchQty: qty,
              purityLabel,
              purityPct: purityPct.toFixed(4),
              currentStage: "CASTING",
              issuedGoldG: issueG.toFixed(4),
              issuedFineGoldG: fineG.toFixed(4),
              remainingGoldG: issueG.toFixed(4),
              dueDate,
              notes: "Auto-assigned to free karigar via OrnaAI",
            },
          });

          await prisma.materialMovement.create({
            data: {
              companyId,
              jobCardId: jc.id,
              karigarId,
              movementType: "ISSUE_GOLD",
              materialName: `${purityLabel} Gold`,
              purityLabel,
              purityPct: purityPct.toFixed(4),
              grossWeightG: issueG.toFixed(4),
              fineWeightG: fineG.toFixed(4),
              idempotencyKey: `ai-assign-${jc.id}`,
              recordedBy: session.user.name || "OrnaAI",
              notes: `Assigned via OrnaAI confirmation ${conf.id}`,
            },
          });

          const karigar = await prisma.karigar.findFirst({ where: { id: karigarId, companyId } });
          if (karigar) {
            await prisma.metalLedgerEntry.create({
              data: {
                companyId,
                accountScope: "KARIGAR",
                karigarId,
                metalType: "GOLD",
                direction: "IN",
                purityLabel,
                purityPct: purityPct.toFixed(4),
                grossWeightG: issueG.toFixed(4),
                fineWeightG: fineG.toFixed(4),
                referenceType: "JOB_ISSUE",
                referenceId: jobCardNo,
                description: `OrnaAI assigned ${issueG}g ${purityLabel} to ${karigar.name} (${jobCardNo})`,
                idempotencyKey: `ai-assign-ledger-${jc.id}`,
                createdBy: session.user.name || "OrnaAI",
              },
            });
            await prisma.karigar.update({
              where: { id: karigarId },
              data: { goldBalanceFineG: (Number(karigar.goldBalanceFineG) + fineG).toFixed(4) },
            });
          }
        }
      } else if (payload.action === "APPLY_AHMEDABAD_RATES") {
        const live = payload.live as {
          source?: string;
          fetchedAt?: string;
          gold24kPerGram?: number | null;
          gold22kPerGram?: number | null;
          gold18kPerGram?: number | null;
          gold14kPerGram?: number | null;
          silverPerGram?: number | null;
        };
        const entries = [
          live.gold24kPerGram ? { metalType: "GOLD" as const, purityLabel: "24K (999)", purityPct: "99.9000", ratePerGram: live.gold24kPerGram.toFixed(2) } : null,
          live.gold22kPerGram ? { metalType: "GOLD" as const, purityLabel: "22K (916)", purityPct: "91.6000", ratePerGram: live.gold22kPerGram.toFixed(2) } : null,
          live.gold18kPerGram ? { metalType: "GOLD" as const, purityLabel: "18K (750)", purityPct: "75.0000", ratePerGram: live.gold18kPerGram.toFixed(2) } : null,
          live.gold14kPerGram ? { metalType: "GOLD" as const, purityLabel: "14K (585)", purityPct: "58.5000", ratePerGram: live.gold14kPerGram.toFixed(2) } : null,
          live.silverPerGram ? { metalType: "SILVER" as const, purityLabel: "Silver 999", purityPct: "99.9000", ratePerGram: live.silverPerGram.toFixed(2) } : null,
        ].filter(Boolean);

        for (const e of entries) {
          if (e) {
            await prisma.metalRate.create({
              data: {
                companyId,
                ...e,
                recordedBy: `${session.user.name || "Owner"} (OrnaAI Ahmedabad Sync)`,
                notes: `Synced from ${live.source || "Ahmedabad Live"}`,
              },
            });
          }
        }
      } else if (payload.action === "AI_DELETE_KARIGAR" && payload.karigarId) {
        const karigarId = String(payload.karigarId);
        const existing = await prisma.karigar.findFirst({
          where: { id: karigarId, companyId },
          include: { metalLedger: { take: 1 } },
        });
        if (existing) {
          if (existing.metalLedger.length > 0) {
            await prisma.karigar.update({ where: { id: karigarId }, data: { isActive: false } });
          } else {
            await prisma.karigar.delete({ where: { id: karigarId } });
          }
        }
      }
    }

    await prisma.pendingConfirmation.update({
      where: { id: conf.id },
      data: { status: d.decision, reviewedBy: session.user.name || "Owner", reviewedAt: new Date() },
    });
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Unsupported" }, { status: 400 });
}
