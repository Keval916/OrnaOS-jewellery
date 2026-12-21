import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { writeAuditLog } from "@/lib/ledger";

export type DiagnosticSeverity = "CRITICAL" | "WARNING" | "INFO";

export interface DiagnosticIssue {
  id: string;
  category:
    | "KARIGAR_BALANCE_DRIFT"
    | "GOLD_VARIANCE_EXPOSURE"
    | "INVOICE_TOTAL_CHECK"
    | "PRODUCT_WEIGHT_CALC"
    | "OVERDUE_JOB_CARD"
    | "FREE_KARIGAR_AVAILABLE"
    | "LOW_STOCK_ALERT";
  severity: DiagnosticSeverity;
  title: string;
  summary: string;
  entityType: string;
  entityId: string;
  actionUrl: string;
  autoFixable: boolean;
  recommendedFix: string;
  metadata?: Record<string, string | number>;
}

export interface DiagnosticReport {
  scannedAt: string;
  companyId: string;
  healthScore: number;
  totalIssues: number;
  autoFixableCount: number;
  criticalCount: number;
  issues: DiagnosticIssue[];
  summary: string;
}

export interface ResolveResult {
  resolvedCount: number;
  alertedCount: number;
  skippedCount: number;
  actionsTaken: string[];
  reportAfter: DiagnosticReport;
}

export async function runAiIssueDiagnostics(companyId: string): Promise<DiagnosticReport> {
  const now = new Date();
  const company = await prisma.company.findUnique({
    where: { id: companyId },
    select: { varianceTolerancePct: true, enableShowroom: true, enableManufacturing: true },
  });
  const tolerancePct = D(company?.varianceTolerancePct ?? 1.5);

  const [karigars, ledgerEntries, latest24k, jobCards, products, invoices, pendingOrdersCount] = await Promise.all([
    prisma.karigar.findMany({
      where: { companyId, isActive: true },
      select: { id: true, code: true, name: true, goldBalanceFineG: true, maxConcurrentJobs: true, specialty: true },
    }),
    prisma.metalLedgerEntry.findMany({
      where: { companyId, karigarId: { not: null } },
      select: { karigarId: true, direction: true, fineWeightG: true },
    }),
    prisma.metalRate.findFirst({
      where: { companyId, metalType: "GOLD", purityLabel: { contains: "24K" } },
      orderBy: { effectiveAt: "desc" },
    }),
    prisma.jobCard.findMany({
      where: { companyId },
      include: { karigar: { select: { name: true, code: true } } },
      orderBy: { dueDate: "asc" },
      take: 100,
    }),
    prisma.product.findMany({
      where: { companyId, status: "IN_STOCK" },
      select: {
        id: true,
        code: true,
        name: true,
        grossWeightG: true,
        netWeightG: true,
        stoneWeightG: true,
        stockQty: true,
        reorderLevel: true,
      },
      take: 250,
    }),
    prisma.saleInvoice.findMany({
      where: { companyId },
      select: {
        id: true,
        invoiceNo: true,
        subtotal: true,
        gstAmount: true,
        discountAmount: true,
        oldGoldCredit: true,
        grandTotal: true,
      },
      orderBy: { soldAt: "desc" },
      take: 100,
    }),
    prisma.productionOrder.count({
      where: { companyId, status: { in: ["PLANNED", "IN_PROGRESS"] } },
    }),
  ]);

  const refRate24k = D(latest24k?.ratePerGram ?? 7850);
  const issues: DiagnosticIssue[] = [];

  // 1. Karigar cached balance vs append-only MetalLedgerEntry sum
  const ledgerByKarigar = new Map<string, ReturnType<typeof D>>();
  for (const e of ledgerEntries) {
    if (!e.karigarId) continue;
    const prev = ledgerByKarigar.get(e.karigarId) ?? D(0);
    // For karigar custody: OUT from vault/company = gold issued to karigar; IN back = returned/recovered
    ledgerByKarigar.set(e.karigarId, e.direction === "OUT" ? prev.plus(D(e.fineWeightG)) : prev.minus(D(e.fineWeightG)));
  }

  for (const k of karigars) {
    const cached = D(k.goldBalanceFineG);
    const ledgerComputed = ledgerByKarigar.get(k.id);
    if (!ledgerComputed) continue;
    const diff = cached.minus(ledgerComputed).abs();
    if (diff.gt(0.005)) {
      issues.push({
        id: `drift-${k.id}`,
        category: "KARIGAR_BALANCE_DRIFT",
        severity: diff.gt(1) ? "CRITICAL" : "WARNING",
        title: `Karigar Balance Sync Drift: ${k.name} (${k.code})`,
        summary: `Cached balance is ${cached.toFixed(4)}g fine, while append-only ledger total is ${ledgerComputed.toFixed(4)}g fine (delta ${diff.toFixed(4)}g).`,
        entityType: "Karigar",
        entityId: k.id,
        actionUrl: "/manufacturing/karigars",
        autoFixable: true,
        recommendedFix: `Recompute ${k.name}'s cached fine gold balance directly from the immutable Metal Ledger (${ledgerComputed.toFixed(4)}g).`,
        metadata: {
          cachedG: cached.toFixed(4),
          ledgerG: ledgerComputed.toFixed(4),
          deltaG: diff.toFixed(4),
        },
      });
    }
  }

  // 2. Job Card Gold Variance & Overdue checks
  for (const j of jobCards) {
    const issued = D(j.issuedGoldG);
    const returned = D(j.returnedProductG);
    const scrap = D(j.recoveredScrapG);
    const remaining = D(j.remainingGoldG);
    const expectedBalance = issued.minus(returned).minus(scrap);
    const pct = issued.gt(0) && j.currentStage === "COMPLETED" ? expectedBalance.div(issued).mul(100) : D(0);

    if (j.currentStage === "COMPLETED" && pct.gt(tolerancePct)) {
      const valueInr = expectedBalance.mul(refRate24k);
      issues.push({
        id: `var-${j.id}`,
        category: "GOLD_VARIANCE_EXPOSURE",
        severity: pct.gt(tolerancePct.mul(2)) ? "CRITICAL" : "WARNING",
        title: `Gold Variance on ${j.jobCardNo} (${j.karigar?.name ?? "Unassigned"})`,
        summary: `Unaccounted fine difference: ${expectedBalance.toFixed(4)}g (${pct.toFixed(2)}% vs tolerance ${tolerancePct.toFixed(2)}%, est. ₹${valueInr.toFixed(0)}).`,
        entityType: "JobCard",
        entityId: j.id,
        actionUrl: "/manufacturing/intelligence",
        autoFixable: false,
        recommendedFix: "Inspect physical scrap/dust recovery and post an authorized reconciliation entry after owner verification.",
        metadata: {
          varianceG: expectedBalance.toFixed(4),
          variancePct: pct.toFixed(2),
          exposureInr: valueInr.toFixed(2),
        },
      });
    } else if (j.currentStage !== "COMPLETED" && remaining.minus(expectedBalance).abs().gt(0.005)) {
      issues.push({
        id: `jc-calc-${j.id}`,
        category: "GOLD_VARIANCE_EXPOSURE",
        severity: "WARNING",
        title: `Job Card Remaining Gold Formula Drift: ${j.jobCardNo}`,
        summary: `Stored remainingGoldG is ${remaining.toFixed(4)}g, while (issued - returned - scrap) = ${expectedBalance.toFixed(4)}g.`,
        entityType: "JobCard",
        entityId: j.id,
        actionUrl: "/manufacturing/job-cards",
        autoFixable: true,
        recommendedFix: `Recalculate remainingGoldG on ${j.jobCardNo} to ${expectedBalance.toFixed(4)}g.`,
        metadata: {
          storedG: remaining.toFixed(4),
          computedG: expectedBalance.toFixed(4),
        },
      });
    }

    if (j.currentStage !== "COMPLETED" && j.dueDate < now) {
      const daysOver = Math.max(1, Math.floor((now.getTime() - j.dueDate.getTime()) / 86_400_000));
      issues.push({
        id: `overdue-${j.id}`,
        category: "OVERDUE_JOB_CARD",
        severity: daysOver > 7 ? "CRITICAL" : "WARNING",
        title: `Overdue Job Card: ${j.jobCardNo} (${daysOver}d late)`,
        summary: `Assigned to ${j.karigar?.name ?? "Unassigned"} at stage ${j.currentStage}. Due date passed ${daysOver} day(s) ago.`,
        entityType: "JobCard",
        entityId: j.id,
        actionUrl: "/manufacturing/board",
        autoFixable: false,
        recommendedFix: "Reassign to a free karigar or escalate stage follow-up on Production Board.",
      });
    }
  }

  // 2b. Free / Idle Karigar Notification Watchdog
  const activeCountByKarigar = new Map<string, number>();
  for (const j of jobCards) {
    if (j.currentStage !== "COMPLETED" && j.karigarId) {
      activeCountByKarigar.set(j.karigarId, (activeCountByKarigar.get(j.karigarId) ?? 0) + 1);
    }
  }
  for (const k of karigars) {
    const activeCount = activeCountByKarigar.get(k.id) ?? 0;
    const freeSlots = Math.max(0, k.maxConcurrentJobs - activeCount);
    if (activeCount === 0 || (pendingOrdersCount > 0 && freeSlots > 0)) {
      issues.push({
        id: `free-${k.id}`,
        category: "FREE_KARIGAR_AVAILABLE",
        severity: "INFO",
        title: `Free Karigar Available: ${k.name} (${k.code})`,
        summary: `${k.name} (${k.specialty}) has ${freeSlots} open slot(s) (${activeCount}/${k.maxConcurrentJobs} active jobs).${pendingOrdersCount > 0 ? ` ${pendingOrdersCount} production order(s) waiting.` : ""}`,
        entityType: "Karigar",
        entityId: k.id,
        actionUrl: "/manufacturing/karigars",
        autoFixable: false,
        recommendedFix: "Assign a pending production order or ask Orna AI to assign work.",
        metadata: {
          activeJobs: activeCount,
          freeSlots,
          pendingOrders: pendingOrdersCount,
        },
      });
    }
  }

  // 3. Product weight & low-stock checks
  for (const p of products) {
    const gross = D(p.grossWeightG);
    const net = D(p.netWeightG);
    const stone = D(p.stoneWeightG);
    if (net.gt(gross.plus(0.005))) {
      issues.push({
        id: `wt-${p.id}`,
        category: "PRODUCT_WEIGHT_CALC",
        severity: "WARNING",
        title: `Weight Mismatch: ${p.code} (${p.name})`,
        summary: `Net weight (${net.toFixed(3)}g) exceeds gross weight (${gross.toFixed(3)}g). Stone weight: ${stone.toFixed(3)}g.`,
        entityType: "Product",
        entityId: p.id,
        actionUrl: "/showroom/catalogue",
        autoFixable: false,
        recommendedFix: "Re-weigh item physically and update gross/net/stone weights in Showroom Catalogue.",
      });
    }
    if (p.stockQty <= p.reorderLevel) {
      issues.push({
        id: `stock-${p.id}`,
        category: "LOW_STOCK_ALERT",
        severity: p.stockQty === 0 ? "CRITICAL" : "INFO",
        title: `Low Stock: ${p.code} (${p.name})`,
        summary: `Current stock is ${p.stockQty} (reorder level: ${p.reorderLevel}).`,
        entityType: "Product",
        entityId: p.id,
        actionUrl: "/showroom/catalogue",
        autoFixable: false,
        recommendedFix: "Create a replenishment production order or supplier purchase entry.",
      });
    }
  }

  // 4. Sale Invoice arithmetic check
  for (const inv of invoices) {
    const expectedTotal = D(inv.subtotal)
      .plus(D(inv.gstAmount))
      .minus(D(inv.discountAmount))
      .minus(D(inv.oldGoldCredit));
    const actual = D(inv.grandTotal);
    const delta = actual.minus(expectedTotal).abs();
    if (delta.gt(1)) {
      issues.push({
        id: `inv-${inv.id}`,
        category: "INVOICE_TOTAL_CHECK",
        severity: delta.gt(100) ? "CRITICAL" : "WARNING",
        title: `Invoice Total Check: ${inv.invoiceNo}`,
        summary: `Recorded total ₹${actual.toFixed(2)} differs from subtotal+GST-discount-exchange (₹${expectedTotal.toFixed(2)}) by ₹${delta.toFixed(2)}.`,
        entityType: "SaleInvoice",
        entityId: inv.id,
        actionUrl: "/showroom/sales",
        autoFixable: false,
        recommendedFix: "Review invoice line items, round-off, old gold exchange credit, and GST breakdown with Accountant/Owner.",
      });
    }
  }

  const criticalCount = issues.filter((i) => i.severity === "CRITICAL").length;
  const warningCount = issues.filter((i) => i.severity === "WARNING").length;
  const autoFixableCount = issues.filter((i) => i.autoFixable).length;
  const healthScore = Math.max(0, Math.min(100, 100 - criticalCount * 15 - warningCount * 5));

  const summary =
    issues.length === 0
      ? "All scanned gold balances, job card formulas, invoice totals, weights, and stock thresholds look healthy (100/100)."
      : `Found ${issues.length} issue(s): ${criticalCount} critical, ${autoFixableCount} auto-fixable formula/sync issues. System health score: ${healthScore}/100.`;

  return {
    scannedAt: now.toISOString(),
    companyId,
    healthScore,
    totalIssues: issues.length,
    autoFixableCount,
    criticalCount,
    issues,
    summary,
  };
}

export async function resolveAiIssues(params: {
  companyId: string;
  userId: string;
  userName: string;
  issueIds?: string[];
  createAlertsForManual?: boolean;
}): Promise<ResolveResult> {
  const report = await runAiIssueDiagnostics(params.companyId);
  const targets =
    params.issueIds && params.issueIds.length > 0
      ? report.issues.filter((i) => params.issueIds!.includes(i.id))
      : report.issues;

  let resolvedCount = 0;
  let alertedCount = 0;
  let skippedCount = 0;
  const actionsTaken: string[] = [];

  for (const issue of targets) {
    if (issue.category === "KARIGAR_BALANCE_DRIFT" && issue.metadata?.ledgerG) {
      const ledgerVal = D(String(issue.metadata.ledgerG));
      await prisma.karigar.update({
        where: { id: issue.entityId },
        data: { goldBalanceFineG: ledgerVal.toFixed(4) },
      });
      await writeAuditLog(prisma, {
        companyId: params.companyId,
        userId: params.userId,
        action: "AI_AUTO_FIX_KARIGAR_BALANCE",
        entityType: "Karigar",
        entityId: issue.entityId,
        summary: `AI Issue Resolver synced balance from ${issue.metadata.cachedG}g to authoritative ledger ${ledgerVal.toFixed(4)}g`,
      });
      resolvedCount += 1;
      actionsTaken.push(`Synced ${issue.title} → ${ledgerVal.toFixed(4)}g fine.`);
      continue;
    }

    if (issue.id.startsWith("jc-calc-") && issue.metadata?.computedG) {
      const computedVal = D(String(issue.metadata.computedG));
      await prisma.jobCard.update({
        where: { id: issue.entityId },
        data: { remainingGoldG: computedVal.toFixed(4) },
      });
      await writeAuditLog(prisma, {
        companyId: params.companyId,
        userId: params.userId,
        action: "AI_AUTO_FIX_JOBCARD_FORMULA",
        entityType: "JobCard",
        entityId: issue.entityId,
        summary: `AI Issue Resolver corrected remainingGoldG from ${issue.metadata.storedG}g to ${computedVal.toFixed(4)}g`,
      });
      resolvedCount += 1;
      actionsTaken.push(`Corrected ${issue.title} → ${computedVal.toFixed(4)}g.`);
      continue;
    }

    if (params.createAlertsForManual !== false) {
      const existingAlert = await prisma.alertRecord.findFirst({
        where: {
          companyId: params.companyId,
          isResolved: false,
          title: issue.title,
        },
      });
      if (!existingAlert) {
        await prisma.alertRecord.create({
          data: {
            companyId: params.companyId,
            alertType: issue.category,
            severity: issue.severity,
            title: issue.title,
            message: `${issue.summary} Recommended: ${issue.recommendedFix}`,
            entityType: issue.entityType,
            entityId: issue.entityId,
            actionUrl: issue.actionUrl,
          },
        });
        alertedCount += 1;
        actionsTaken.push(`Queued manual-review alert for ${issue.title}.`);
      } else {
        skippedCount += 1;
      }
    } else {
      skippedCount += 1;
    }
  }

  const reportAfter = await runAiIssueDiagnostics(params.companyId);
  return {
    resolvedCount,
    alertedCount,
    skippedCount,
    actionsTaken,
    reportAfter,
  };
}
