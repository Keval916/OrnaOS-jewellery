import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { buildExcelWorkbook } from "@/lib/excel/generators";
import { requireApiPermission } from "@/lib/access";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "stock";
  if (!["sales", "karigars", "production", "stock"].includes(type)) {
    return NextResponse.json({ error: "Unsupported report type" }, { status: 400 });
  }
  const requiredModule = type === "karigars" || type === "production" ? "MANUFACTURING" : "SHOWROOM";
  const exportPermission: Record<string, string[]> = {
    sales: ["sales.reports.export"],
    stock: ["showroom.inventory.view"],
    karigars: ["workshop.reports.export"],
    production: ["workshop.reports.export"],
  };
  const exportDenied = requireApiPermission(session, ...exportPermission[type]);
  if (exportDenied) return exportDenied;
  const userCanReadDataModule = requiredModule === "SHOWROOM"
    ? session.user.enableShowroom && session.user.canUseShowroom
    : session.user.enableManufacturing && session.user.canUseManufacturing;
  const expiredReadOnlyExport = session.user.licenseStatus === "EXPIRED" && userCanReadDataModule;
  if (!hasModuleAccess(session.user, "REPORTS") || (!hasModuleAccess(session.user, requiredModule) && !expiredReadOnlyExport)) {
    return NextResponse.json({ error: "This report is not enabled for this user" }, { status: 403 });
  }
  const companyId = session.user.companyId;

  let buffer: Buffer;
  let filename = `ornaos-${type}.xlsx`;

  if (type === "sales") {
    const invoices = await prisma.saleInvoice.findMany({
      where: { companyId },
      include: { customer: true },
      orderBy: { soldAt: "desc" },
    });
    buffer = await buildExcelWorkbook(
      "Sales Report",
      ["Invoice No", "Date", "Customer", "Payment Mode", "Subtotal", "GST", "Old Gold", "Grand Total", "Paid", "Due"],
      invoices.map((i) => [
        i.invoiceNo,
        i.soldAt.toISOString().slice(0, 10),
        i.customer?.name ?? "Walk-in",
        i.paymentMode,
        Number(i.subtotal),
        Number(i.gstAmount),
        Number(i.oldGoldCredit),
        Number(i.grandTotal),
        Number(i.paidAmount),
        Number(i.balanceDue),
      ])
    );
  } else if (type === "karigars") {
    const karigars = await prisma.karigar.findMany({ where: { companyId } });
    buffer = await buildExcelWorkbook(
      "Karigar Metal Ledger",
      ["Code", "Karigar Name", "Phone", "Specialty", "Wastage Allowance %", "Fine Gold Balance (g)"],
      karigars.map((k) => [
        k.code,
        k.name,
        k.phone,
        k.specialty,
        Number(k.wastageAllowancePct),
        Number(k.goldBalanceFineG),
      ])
    );
  } else if (type === "production") {
    const jobs = await prisma.jobCard.findMany({
      where: { companyId },
      include: { karigar: true, productionOrder: true },
      orderBy: { createdAt: "desc" },
    });
    buffer = await buildExcelWorkbook(
      "Production Report",
      ["Job Card", "Order No", "Karigar", "Stage", "Batch Qty", "Issued Gold (g)", "Returned (g)", "Scrap (g)", "Variance Fine (g)"],
      jobs.map((j) => [
        j.jobCardNo,
        j.productionOrder.orderNo,
        j.karigar?.name ?? "Unassigned",
        j.currentStage,
        j.batchQty,
        Number(j.issuedGoldG),
        Number(j.returnedProductG),
        Number(j.recoveredScrapG),
        Number(j.varianceFineG),
      ])
    );
  } else {
    const products = await prisma.product.findMany({ where: { companyId }, orderBy: { code: "asc" } });
    buffer = await buildExcelWorkbook(
      "Stock Report",
      ["Code", "Name", "Category", "Purity", "Gross Wt (g)", "Net Wt (g)", "Stock Qty", "Status", "Tray"],
      products.map((p) => [
        p.code,
        p.name,
        p.category,
        p.purityLabel,
        Number(p.grossWeightG),
        Number(p.netWeightG),
        p.stockQty,
        p.status,
        p.locationTray ?? "-",
      ])
    );
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
