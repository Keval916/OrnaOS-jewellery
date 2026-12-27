import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const BRIEFING_ROLES = ["SUPERADMIN", "OWNER", "MANAGER", "ACCOUNTANT"];

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!BRIEFING_ROLES.includes(session.user.role)) {
    return NextResponse.json(
      { error: "Owner daily briefing requires Owner, Manager, or Accountant role." },
      { status: 403 },
    );
  }

  const { searchParams } = new URL(req.url);
  const lang = (searchParams.get("lang") || "en") as "en" | "gu" | "hi";
  const companyId = session.user.companyId;
  const ownerName = session.user.name?.split(" ")[0] || "Owner";

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfYesterday = new Date(startOfToday.getTime() - 86400000);
  const endOfToday = new Date(startOfToday.getTime() + 86400000);
  const ninetyDaysAgo = new Date(now.getTime() - 90 * 86400000);

  const [
    yesterdaySales,
    dueTodayOrders,
    delayedJobs,
    overToleranceJobs,
    slowStockProducts,
    lowStockProducts,
    pendingConfirmations,
    pendingApprovals,
  ] = await Promise.all([
    prisma.saleInvoice.findMany({
      where: { companyId, createdAt: { gte: startOfYesterday, lt: startOfToday } },
      select: { grandTotal: true },
    }),
    prisma.productionOrder.count({
      where: { companyId, status: { not: "COMPLETED" }, dueDate: { gte: startOfToday, lt: endOfToday } },
    }),
    prisma.jobCard.count({
      where: { companyId, currentStage: { not: "COMPLETED" }, dueDate: { lt: startOfToday } },
    }),
    prisma.jobCard.count({
      where: { companyId, currentStage: { not: "COMPLETED" }, varianceFineG: { gt: 0.05 } },
    }),
    prisma.product.findMany({
      where: { companyId, stockQty: { gt: 0 }, createdAt: { lt: ninetyDaysAgo } },
      select: { netWeightG: true, stockQty: true },
    }),
    prisma.product.findMany({
      where: { companyId, stockQty: { lte: 1 } },
      select: { name: true, category: true, stockQty: true },
      take: 5,
    }),
    prisma.pendingConfirmation.count({ where: { companyId, status: "PENDING" } }),
    prisma.approvalRequest.count({ where: { companyId, status: "PENDING" } }),
  ]);

  const ySalesTotal = Math.round(yesterdaySales.reduce((s, inv) => s + Number(inv.grandTotal), 0));
  const ySalesCount = yesterdaySales.length;
  const slowGrams = Number(
    slowStockProducts.reduce((s, p) => s + Number(p.netWeightG) * p.stockQty, 0).toFixed(2),
  );
  const totalApprovals = pendingConfirmations + pendingApprovals;
  const topLowCat = lowStockProducts[0]?.category || "";

  const fmtINR = (n: number) => `₹${n.toLocaleString("en-IN")}`;

  const lines =
    lang === "gu"
      ? [
          { label: `ગઈકાલનું વેચાણ: ${fmtINR(ySalesTotal)} (${ySalesCount} બિલ)`, href: "/showroom/sales" },
          { label: `${dueTodayOrders} ઓર્ડર આજે due છે • ${delayedJobs} job cards overdue છે`, href: "/manufacturing/orders" },
          { label: `${overToleranceJobs} કારીગર હિસાબમાં verification બાકી છે`, href: "/manufacturing/intelligence" },
          { label: `આશરે ${slowGrams} ગ્રામ slow-moving stock 90+ દિવસથી વેચાયો નથી`, href: "/showroom/catalogue" },
          { label: `${lowStockProducts.length} design low/unavailable છે${topLowCat ? ` (${topLowCat})` : ""}`, href: "/showroom/catalogue" },
          { label: `તમારી પાસે ${totalApprovals} approvals pending છે`, href: "/ai-center" },
        ]
      : lang === "hi"
        ? [
            { label: `कल की बिक्री: ${fmtINR(ySalesTotal)} (${ySalesCount} बिल)`, href: "/showroom/sales" },
            { label: `${dueTodayOrders} ऑर्डर आज ड्यू हैं • ${delayedJobs} जॉब कार्ड ओवरड्यू हैं`, href: "/manufacturing/orders" },
            { label: `${overToleranceJobs} कारीगर हिसाब में सत्यापन बाकी है`, href: "/manufacturing/intelligence" },
            { label: `लगभग ${slowGrams} ग्राम धीमा स्टॉक 90+ दिनों से अनबिका है`, href: "/showroom/catalogue" },
            { label: `${lowStockProducts.length} डिज़ाइन कम/अनुपलब्ध हैं${topLowCat ? ` (${topLowCat})` : ""}`, href: "/showroom/catalogue" },
            { label: `आपके पास ${totalApprovals} स्वीकृतियाँ लंबित हैं`, href: "/ai-center" },
          ]
        : [
            { label: `Yesterday's sales were ${fmtINR(ySalesTotal)} across ${ySalesCount} invoice(s).`, href: "/showroom/sales" },
            { label: `${dueTodayOrders} production order(s) are due today; ${delayedJobs} job card(s) are overdue.`, href: "/manufacturing/orders" },
            { label: `${overToleranceJobs} karigar balance(s) have variance requiring verification.`, href: "/manufacturing/intelligence" },
            { label: `Approximately ${slowGrams} grams of inventory has remained unsold for 90+ days.`, href: "/showroom/catalogue" },
            { label: `${lowStockProducts.length} product(s) are low/unavailable${topLowCat ? ` (top: ${topLowCat})` : ""}.`, href: "/showroom/catalogue" },
            { label: `You have ${totalApprovals} approval(s) pending review.`, href: "/ai-center" },
          ];

  const greeting =
    lang === "gu"
      ? `શુભ સવાર, ${ownerName}.`
      : lang === "hi"
        ? `सुप्रभात, ${ownerName}.`
        : `Good morning, ${ownerName}.`;

  const speechText = `${greeting} ${lines.map((l) => l.label).join(" ")}`;

  return NextResponse.json({
    lang,
    generatedAt: now.toISOString(),
    greeting,
    metrics: {
      yesterdaySalesINR: ySalesTotal,
      yesterdayInvoices: ySalesCount,
      dueTodayOrders,
      delayedJobs,
      overToleranceJobs,
      slowStockGrams: slowGrams,
      lowStockCount: lowStockProducts.length,
      pendingApprovals: totalApprovals,
    },
    lines,
    speechText,
  });
}
