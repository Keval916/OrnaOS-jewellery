import { execFile } from "child_process";
import fs from "fs/promises";
import path from "path";
import { promisify } from "util";
import { prisma } from "@/lib/prisma";
import { computeInventoryAndSalesIntelligence } from "@/lib/ai/intelligence";
import { getBackupRoot } from "@/lib/storage";
import { D } from "@/lib/decimal";
import { resolveCompanyLicense } from "@/lib/license";

const execFileAsync = promisify(execFile);

function dayBucket(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function quarterHourBucket(date = new Date()): string {
  const mins = Math.floor(date.getMinutes() / 15) * 15;
  return `${date.toISOString().slice(0, 13)}:${String(mins).padStart(2, "0")}`;
}

async function runDatabaseBackup(companyId: string, createdBy: string) {
  const backupRoot = getBackupRoot();
  await fs.mkdir(backupRoot, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const fileName = `ornaos-backup-${stamp}.sql`;
  const filePath = path.join(backupRoot, fileName);

  const pgBinDir = path.resolve(process.cwd(), process.env.PG_BIN_DIR || "./runtime/pgsql/bin");
  const pgDumpExe = process.platform === "win32" ? path.join(pgBinDir, "pg_dump.exe") : "pg_dump";

  try {
    if (process.platform === "win32") await fs.access(pgDumpExe);
    else await execFileAsync(pgDumpExe, ["--version"], { timeout: 10000 });
    const rawDbUrl = process.env.DATABASE_URL || "postgresql://postgres:ornaos_local@localhost:5432/ornaos";
    const dbUrl = rawDbUrl.split("?")[0];
    await execFileAsync(pgDumpExe, [dbUrl, "-f", filePath], { timeout: 60000 });
  } catch (error) {
    await fs.rm(filePath, { force: true });
    throw new Error(`Full PostgreSQL backup failed; no backup was recorded. ${error instanceof Error ? error.message : ""}`);
  }

  const stat = await fs.stat(filePath);
  const record = await prisma.backupRecord.create({
    data: {
      companyId,
      fileName,
      filePath,
      sizeBytes: BigInt(stat.size),
      status: "PG_DUMP_COMPLETED",
      createdBy,
    },
  });
  return record;
}

export async function runCompanyAutomations(companyId: string, options?: { force?: boolean; onlyRuleKey?: string }) {
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    include: { automationSettings: true, licenseRecord: true },
  });
  if (!company) return [];

  const license = resolveCompanyLicense(company.licenseRecord, {
    id: company.id,
    name: company.name,
    installationId: company.installationId,
  });
  if (!license.modules.includes("CORE")) return [];

  const results: Array<{ ruleKey: string; status: string; summary: string; itemsCount: number }> = [];
  const qBucket = options?.force ? `manual-${Date.now()}` : quarterHourBucket();
  const dBucket = options?.force ? `manual-${Date.now()}` : dayBucket();

  for (const setting of company.automationSettings) {
    if (options?.onlyRuleKey && setting.ruleKey !== options.onlyRuleKey) continue;
    const showroomRules = [
      "low_stock_alerts",
      "automatic_product_tagging",
      "outstanding_payment_reminders",
      "slow_moving_inventory_alerts",
      "customer_followup_drafts",
      "customer_occasion_reminders",
    ];
    const manufacturingRules = [
      "karigar_deadline_reminders",
      "production_delay_alerts",
      "metal_variance_alerts",
      "karigar_wastage_alerts",
    ];
    const eitherModuleRules = ["pending_order_reminders", "daily_business_summaries"];
    const moduleAvailable =
      (!showroomRules.includes(setting.ruleKey) || (company.enableShowroom && license.modules.includes("SHOWROOM"))) &&
      (!manufacturingRules.includes(setting.ruleKey) || (company.enableManufacturing && license.modules.includes("MANUFACTURING"))) &&
      (!eitherModuleRules.includes(setting.ruleKey) ||
        (company.enableShowroom && license.modules.includes("SHOWROOM")) ||
        (company.enableManufacturing && license.modules.includes("MANUFACTURING"))) &&
      (setting.ruleKey !== "daily_business_summaries" || license.modules.includes("REPORTS"));
    if (!moduleAvailable) {
      results.push({ ruleKey: setting.ruleKey, status: "SKIPPED", summary: "Required business module is not licensed", itemsCount: 0 });
      continue;
    }
    if (
      ["automatic_product_tagging", "customer_followup_drafts"].includes(setting.ruleKey) &&
      (!company.aiEnabled || !license.modules.includes("AI_AUTOMATION") || !license.aiFeatures.includes("AI_AUTOMATION"))
    ) {
      results.push({ ruleKey: setting.ruleKey, status: "SKIPPED", summary: "AI automation is not licensed", itemsCount: 0 });
      continue;
    }
    if (!setting.isEnabled && !options?.force) {
      results.push({ ruleKey: setting.ruleKey, status: "SKIPPED", summary: "Disabled by owner", itemsCount: 0 });
      continue;
    }

    const isDaily = [
      "daily_business_summaries",
      "automatic_database_backups",
      "customer_followup_drafts",
      "outstanding_payment_reminders",
      "slow_moving_inventory_alerts",
    ].includes(setting.ruleKey);
    const dedupeKey = `${companyId}:${setting.ruleKey}:${isDaily ? dBucket : qBucket}`;

    const alreadyRan = await prisma.automationLog.findUnique({ where: { dedupeKey } });
    if (alreadyRan) {
      results.push({ ruleKey: setting.ruleKey, status: "SKIPPED", summary: "Already executed in current window", itemsCount: 0 });
      continue;
    }

    let summary = "Checked — no action needed";
    let itemsCount = 0;

    try {
      if (setting.ruleKey === "low_stock_alerts" || setting.ruleKey === "slow_moving_inventory_alerts") {
        const intel = await computeInventoryAndSalesIntelligence(companyId);
        const list = setting.ruleKey === "low_stock_alerts" ? intel.lowStock : intel.slowMoving;
        itemsCount = list.length;
        for (const item of list) {
          const alertDedupe = `${companyId}:${setting.ruleKey}:${item.id}`;
          const exists = await prisma.alertRecord.findFirst({ where: { dedupeKey: alertDedupe, isResolved: false } });
          if (!exists) {
            await prisma.alertRecord.create({
              data: {
                companyId,
                alertType: setting.ruleKey === "low_stock_alerts" ? "LOW_STOCK" : "SLOW_MOVING",
                severity: setting.ruleKey === "low_stock_alerts" ? "WARNING" : "INFO",
                title:
                  setting.ruleKey === "low_stock_alerts"
                    ? `Low Stock: ${item.name} (${item.code})`
                    : `Slow Moving (>90d): ${item.name} (${item.code})`,
                message:
                  setting.ruleKey === "low_stock_alerts"
                    ? `Qty remaining: ${(item as { stockQty: number }).stockQty}`
                    : `Unsold for ${(item as { daysInStock: number }).daysInStock} days`,
                entityType: "Product",
                entityId: item.id,
                actionUrl: "/showroom/catalogue",
                dedupeKey: alertDedupe,
              },
            });
          }
        }
        summary = `Detected ${itemsCount} item(s)`;
      } else if (setting.ruleKey === "karigar_deadline_reminders") {
        const horizon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
        const [jobs, karigars] = await Promise.all([
          prisma.jobCard.findMany({
            where: { companyId, currentStage: { not: "COMPLETED" }, dueDate: { lte: horizon } },
            include: { karigar: true },
          }),
          prisma.karigar.findMany({
            where: { companyId, isActive: true },
            include: { jobCards: { where: { currentStage: { not: "COMPLETED" } } } },
          }),
        ]);
        const freeKarigars = karigars.filter((k) => k.jobCards.length === 0);
        for (const fk of freeKarigars) {
          const recExists = await prisma.aiRecommendation.findFirst({
            where: { companyId, category: "PRODUCTION", entityId: fk.id, status: "ACTIVE" },
          });
          if (!recExists) {
            await prisma.aiRecommendation.create({
              data: {
                companyId,
                category: "PRODUCTION",
                title: `Free Karigar Available: ${fk.name}`,
                reason: `${fk.name} (${fk.specialty}) has 0 active job cards and is free to take new work.`,
                entityType: "Karigar",
                entityId: fk.id,
                actionUrl: "/manufacturing/orders",
                severity: "INFO",
              },
            });
          }
        }
        itemsCount = jobs.length + freeKarigars.length;
        summary = `${jobs.length} due job(s), ${freeKarigars.length} free karigar(s) available`;
      } else if (setting.ruleKey === "production_delay_alerts") {
        const horizon = new Date();
        const jobs = await prisma.jobCard.findMany({
          where: { companyId, currentStage: { not: "COMPLETED" }, dueDate: { lte: horizon } },
          include: { karigar: true },
        });
        itemsCount = jobs.length;
        for (const jc of jobs) {
          const alertDedupe = `${companyId}:${setting.ruleKey}:${jc.id}:${dayBucket()}`;
          const exists = await prisma.alertRecord.findFirst({ where: { dedupeKey: alertDedupe } });
          if (!exists) {
            await prisma.alertRecord.create({
              data: {
                companyId,
                alertType: "DELAYED_ORDER",
                severity: "CRITICAL",
                title: `Delayed Job Card: ${jc.jobCardNo}`,
                message: `Stage: ${jc.currentStage}, Karigar: ${jc.karigar?.name ?? "Unassigned"}, Due: ${jc.dueDate.toISOString().slice(0, 10)}`,
                entityType: "JobCard",
                entityId: jc.id,
                actionUrl: "/manufacturing/board",
                dedupeKey: alertDedupe,
              },
            });
          }
        }
        summary = `Flagged ${itemsCount} job card(s)`;
      } else if (setting.ruleKey === "pending_order_reminders") {
        const soon = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
        const orders = await prisma.customerOrder.findMany({
          where: { companyId, status: { in: ["CONFIRMED", "IN_PRODUCTION"] }, dueDate: { lte: soon } },
          include: { customer: true },
        });
        itemsCount = orders.length;
        summary = `Checked pending customer orders: ${itemsCount} due soon`;
      } else if (setting.ruleKey === "metal_variance_alerts") {
        const jobs = await prisma.jobCard.findMany({
          where: { companyId, issuedFineGoldG: { gt: 0 } },
          include: { karigar: true },
        });
        const flagged = jobs.filter((j) => {
          const issued = D(j.issuedFineGoldG);
          const varFine = D(j.varianceFineG).abs();
          return issued.gt(0) && varFine.div(issued).mul(100).gt(D(company.varianceTolerancePct));
        });
        for (const jc of flagged) {
          const alertDedupe = `${companyId}:strong-gold-loss:${jc.id}:${jc.currentStage}`;
          const exists = await prisma.alertRecord.findFirst({ where: { dedupeKey: alertDedupe, isResolved: false } });
          if (!exists) {
            await prisma.alertRecord.create({
              data: {
                companyId,
                alertType: "METAL_VARIANCE",
                severity: "CRITICAL",
                title: `STRONG GOLD LOSS ALERT: ${jc.jobCardNo} (${Number(jc.varianceFineG).toFixed(3)}g fine)`,
                message: `Karigar: ${jc.karigar?.name ?? "Unassigned"} • Stage: ${jc.currentStage} • Exceeds ${company.varianceTolerancePct}% tolerance. Verify scrap recovery & scale weight.`,
                entityType: "JobCard",
                entityId: jc.id,
                actionUrl: "/manufacturing/job-cards",
                dedupeKey: alertDedupe,
              },
            });
          }
        }
        itemsCount = flagged.length;
        summary = `Scanned ${jobs.length} job cards; ${itemsCount} STRONG gold loss alert(s) beyond ${company.varianceTolerancePct}% tolerance`;
      } else if (setting.ruleKey === "karigar_wastage_alerts") {
        // Metal loss per karigar over the last 90 days, compared with that karigar's wastage allowance.
        const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
        const jobs = await prisma.jobCard.findMany({
          where: { companyId, karigarId: { not: null }, issuedFineGoldG: { gt: 0 }, updatedAt: { gte: since } },
          select: { karigarId: true, issuedFineGoldG: true, varianceFineG: true },
        });
        const totals = new Map<string, { issued: number; loss: number }>();
        for (const j of jobs) {
          if (!j.karigarId) continue;
          const t = totals.get(j.karigarId) ?? { issued: 0, loss: 0 };
          t.issued += Number(j.issuedFineGoldG);
          t.loss += Math.abs(Number(j.varianceFineG));
          totals.set(j.karigarId, t);
        }
        const karigars = await prisma.karigar.findMany({
          where: { companyId, id: { in: [...totals.keys()] } },
          select: { id: true, name: true, wastageAllowancePct: true },
        });
        let flaggedCount = 0;
        for (const k of karigars) {
          const t = totals.get(k.id);
          if (!t || t.issued <= 0) continue;
          const lossPct = (t.loss / t.issued) * 100;
          const allowance = Number(k.wastageAllowancePct);
          if (lossPct <= allowance) continue;
          flaggedCount++;
          const alertDedupe = `${companyId}:karigar-wastage:${k.id}:${dBucket}`;
          const exists = await prisma.alertRecord.findFirst({ where: { dedupeKey: alertDedupe, isResolved: false } });
          if (!exists) {
            await prisma.alertRecord.create({
              data: {
                companyId,
                alertType: "KARIGAR_WASTAGE",
                severity: lossPct > allowance * 2 ? "CRITICAL" : "WARNING",
                title: `Wastage above allowance: ${k.name} (${lossPct.toFixed(2)}%)`,
                message: `Allowed ${allowance}% • Loss ${t.loss.toFixed(3)}g on ${t.issued.toFixed(3)}g issued (last 90 days). Check scrap recovery and the scale weights.`,
                entityType: "Karigar",
                entityId: k.id,
                actionUrl: "/manufacturing/karigars",
                dedupeKey: alertDedupe,
              },
            });
          }
        }
        itemsCount = flaggedCount;
        summary = `Checked ${karigars.length} karigar(s) over 90 days; ${flaggedCount} above wastage allowance`;
      } else if (setting.ruleKey === "customer_occasion_reminders") {
        // Birthdays and anniversaries in the next 3 days (month/day match). Dates are stored as date-only (UTC).
        const now = new Date();
        const windowDays = [0, 1, 2, 3].map(
          (n) => new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + n)),
        );
        const monthDay = (d: Date) => `${d.getUTCMonth()}-${d.getUTCDate()}`;
        const windowIndex = new Map(windowDays.map((d, i) => [monthDay(d), i]));
        const customers = await prisma.customer.findMany({
          where: { companyId, OR: [{ birthDate: { not: null } }, { anniversaryDate: { not: null } }] },
          select: { id: true, name: true, phone: true, birthDate: true, anniversaryDate: true },
        });
        let occasionCount = 0;
        for (const c of customers) {
          const events: Array<{ label: string; date: Date | null }> = [
            { label: "birthday", date: c.birthDate },
            { label: "anniversary", date: c.anniversaryDate },
          ];
          for (const ev of events) {
            if (!ev.date) continue;
            const idx = windowIndex.get(monthDay(ev.date));
            if (idx === undefined) continue;
            occasionCount++;
            const when = idx === 0 ? "today" : `in ${idx} day${idx > 1 ? "s" : ""}`;
            const occasionYear = windowDays[idx].getUTCFullYear();
            const alertDedupe = `${companyId}:occasion:${c.id}:${ev.label}:${occasionYear}`;
            const exists = await prisma.alertRecord.findFirst({ where: { dedupeKey: alertDedupe } });
            if (!exists) {
              await prisma.alertRecord.create({
                data: {
                  companyId,
                  alertType: "CUSTOMER_OCCASION",
                  severity: "INFO",
                  title: `${ev.label[0].toUpperCase()}${ev.label.slice(1)} ${when}: ${c.name}`,
                  message: `${c.name}${c.phone ? ` (${c.phone})` : ""} has a ${ev.label} ${when}. Send a wish or a loyalty offer.`,
                  entityType: "Customer",
                  entityId: c.id,
                  actionUrl: "/enterprise",
                  dedupeKey: alertDedupe,
                },
              });
            }
          }
        }
        itemsCount = occasionCount;
        summary = `Found ${occasionCount} birthday/anniversary occasion(s) in the next 3 days`;
      } else if (setting.ruleKey === "automatic_product_tagging") {
        const untagged = await prisma.product.findMany({
          where: { companyId, aiTags: { isEmpty: true } },
          take: 10,
        });
        for (const p of untagged) {
          await prisma.product.update({
            where: { id: p.id },
            data: { aiTags: [p.category.toLowerCase(), p.purityLabel.toLowerCase(), "auto-tagged"] },
          });
        }
        itemsCount = untagged.length;
        summary = `Auto-tagged ${itemsCount} untagged product(s)`;
      } else if (setting.ruleKey === "daily_business_summaries") {
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const sales = await prisma.saleInvoice.findMany({ where: { companyId, soldAt: { gte: start } } });
        const total = sales.reduce((acc, s) => acc.plus(D(s.grandTotal)), D(0));
        itemsCount = sales.length;
        summary = `Daily summary: ${sales.length} sale(s) totaling INR ${total.toFixed(2)}`;
      } else if (setting.ruleKey === "automatic_database_backups") {
        const backup = await runDatabaseBackup(companyId, "AutomationWorker");
        itemsCount = 1;
        summary = `Created local backup ${backup.fileName}`;
      } else if (setting.ruleKey === "customer_followup_drafts") {
        const readyOrders = await prisma.customerOrder.findMany({
          where: { companyId, status: "READY" },
          include: { customer: true },
        });
        itemsCount = readyOrders.length;
        for (const o of readyOrders) {
          const exists = await prisma.pendingConfirmation.findFirst({
            where: { companyId, sourceType: "AI_DRAFT", title: { contains: o.orderNo }, status: "PENDING" },
          });
          if (!exists) {
            await prisma.pendingConfirmation.create({
              data: {
                companyId,
                sourceType: "AI_DRAFT",
                title: `Customer Ready Notification: ${o.orderNo}`,
                summary: `Draft follow-up for ${o.customer.name} (${o.customer.phone}): "${o.title}" is READY for pickup.`,
                payloadJson: { action: "CUSTOMER_FOLLOWUP", orderNo: o.orderNo, phone: o.customer.phone },
                confidence: 100,
                requestedBy: "AutomationWorker",
              },
            });
          }
        }
        summary = `Prepared ${itemsCount} ready-order follow-up draft(s)`;
      } else if (setting.ruleKey === "outstanding_payment_reminders") {
        const debtors = await prisma.customer.findMany({
          where: { companyId, balanceDue: { gt: 0 } },
        });
        itemsCount = debtors.length;
        summary = `Found ${itemsCount} customer(s) with outstanding balance`;
      }

      await prisma.automationLog.create({
        data: {
          companyId,
          ruleKey: setting.ruleKey,
          status: "SUCCESS",
          summary,
          itemsCount,
          dedupeKey,
        },
      });
      await prisma.automationSetting.update({
        where: { id: setting.id },
        data: { lastRunAt: new Date() },
      });
      results.push({ ruleKey: setting.ruleKey, status: "SUCCESS", summary, itemsCount });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Execution failed";
      await prisma.automationLog.create({
        data: {
          companyId,
          ruleKey: setting.ruleKey,
          status: "FAILED",
          summary: msg,
          itemsCount: 0,
          dedupeKey,
        },
      });
      results.push({ ruleKey: setting.ruleKey, status: "FAILED", summary: msg, itemsCount: 0 });
    }
  }

  return results;
}

export { runDatabaseBackup };
