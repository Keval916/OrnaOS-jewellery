import type { Prisma } from "@prisma/client";
import type { prisma } from "@/lib/prisma";

export const DEFAULT_PRODUCTION_STAGES = [
  { stageKey: "CASTING", stageName: "Casting", sortOrder: 1 },
  { stageKey: "FILING", stageName: "Filing", sortOrder: 2 },
  { stageKey: "STONE_SETTING", stageName: "Stone Setting", sortOrder: 3 },
  { stageKey: "POLISHING", stageName: "Polishing", sortOrder: 4 },
  { stageKey: "QUALITY_CHECK", stageName: "Quality Check", sortOrder: 5 },
  { stageKey: "COMPLETED", stageName: "Completed", sortOrder: 6 },
] as const;

export const DEFAULT_AUTOMATION_RULES = [
  { ruleKey: "low_stock_alerts", label: "Low-stock alerts", description: "Detect products at or below reorder level", cronHint: "Every 15 min" },
  { ruleKey: "pending_order_reminders", label: "Pending order reminders", description: "Flag customer & wholesale orders due within 48h", cronHint: "Every 30 min" },
  { ruleKey: "karigar_deadline_reminders", label: "Karigar deadline reminders", description: "Remind when job card due date approaches", cronHint: "Every 30 min" },
  { ruleKey: "production_delay_alerts", label: "Production delay alerts", description: "Alert on overdue active job cards", cronHint: "Every 15 min" },
  { ruleKey: "metal_variance_alerts", label: "Metal variance alerts", description: "Detect abnormal fine-gold discrepancies beyond tolerance", cronHint: "Every 15 min" },
  { ruleKey: "automatic_product_tagging", label: "Automatic product tagging", description: "Queue AI tags for untagged catalogue products", cronHint: "Every 60 min" },
  { ruleKey: "daily_business_summaries", label: "Daily business summaries", description: "Prepare end-of-day sales & workshop summary", cronHint: "Daily 20:30" },
  { ruleKey: "automatic_database_backups", label: "Automatic database backups", description: "Run local PostgreSQL pg_dump backup", cronHint: "Daily 23:00" },
  { ruleKey: "customer_followup_drafts", label: "Customer follow-up drafts", description: "Draft pending approval follow-ups for orders/repairs ready", cronHint: "Daily 10:00" },
  { ruleKey: "outstanding_payment_reminders", label: "Outstanding payment reminders", description: "Identify overdue customer balances", cronHint: "Daily 11:00" },
  { ruleKey: "slow_moving_inventory_alerts", label: "Slow-moving inventory alerts", description: "Highlight items unsold for 90+ days", cronHint: "Daily 09:00" },
  { ruleKey: "karigar_wastage_alerts", label: "Karigar wastage alerts", description: "Flag karigars whose metal loss exceeds their wastage allowance (last 90 days)", cronHint: "Every 30 min" },
  { ruleKey: "customer_occasion_reminders", label: "Customer birthday & anniversary reminders", description: "Alert staff about customer birthdays and anniversaries in the next 3 days so they can send a wish or offer", cronHint: "Daily 09:00" },
] as const;

/**
 * Idempotently provisions default production stages and background AI automation rules
 * for a company so fresh installations work out-of-the-box without manual setup.
 */
export async function ensureCompanyDefaults(
  client: Prisma.TransactionClient | typeof prisma,
  companyId: string,
) {
  await Promise.all([
    ...DEFAULT_PRODUCTION_STAGES.map((stage) =>
      client.productionStageConfig.upsert({
        where: { companyId_stageKey: { companyId, stageKey: stage.stageKey } },
        update: {},
        create: {
          companyId,
          stageKey: stage.stageKey,
          stageName: stage.stageName,
          sortOrder: stage.sortOrder,
          isActive: true,
        },
      }),
    ),
    ...DEFAULT_AUTOMATION_RULES.map((rule) =>
      client.automationSetting.upsert({
        where: { companyId_ruleKey: { companyId, ruleKey: rule.ruleKey } },
        update: {},
        create: {
          companyId,
          ruleKey: rule.ruleKey,
          label: rule.label,
          description: rule.description,
          cronHint: rule.cronHint,
          isEnabled: true,
        },
      }),
    ),
  ]);
}
