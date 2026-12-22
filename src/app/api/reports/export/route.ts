import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";
import { buildExcelWorkbook } from "@/lib/excel/generators";

function resolveDateFilter(searchParams: URLSearchParams): {
  gte?: Date;
  lte?: Date;
  label: string;
} {
  const fromParam = searchParams.get("from");
  const toParam = searchParams.get("to");
  const range = (searchParams.get("range") || "all").toLowerCase();

  if (fromParam || toParam) {
    const gte = fromParam ? new Date(`${fromParam}T00:00:00.000Z`) : undefined;
    const lte = toParam ? new Date(`${toParam}T23:59:59.999Z`) : undefined;
    return {
      gte: gte && !Number.isNaN(gte.getTime()) ? gte : undefined,
      lte: lte && !Number.isNaN(lte.getTime()) ? lte : undefined,
      label: `Date Range: ${fromParam || "Start"} to ${toParam || "Today"}`,
    };
  }

  const now = new Date();
  const start = new Date(now);
  start.setHours(0, 0, 0, 0);

  if (range === "today") return { gte: start, lte: now, label: "Period: Today" };
  if (range === "7d") {
    start.setDate(start.getDate() - 6);
    return { gte: start, lte: now, label: "Period: Last 7 Days" };
  }
  if (range === "1m") {
    start.setMonth(start.getMonth() - 1);
    return { gte: start, lte: now, label: "Period: Last 1 Month" };
  }
  if (range === "3m") {
    start.setMonth(start.getMonth() - 3);
    return { gte: start, lte: now, label: "Period: Last 3 Months" };
  }
  if (range === "6m") {
    start.setMonth(start.getMonth() - 6);
    return { gte: start, lte: now, label: "Period: Last 6 Months" };
  }
  if (range === "1y") {
    start.setFullYear(start.getFullYear() - 1);
    return { gte: start, lte: now, label: "Period: Last 1 Year" };
  }
  if (range === "3y") {
    start.setFullYear(start.getFullYear() - 3);
    return { gte: start, lte: now, label: "Period: Last 3 Years" };
  }
  return { label: "Period: All Time" };
}

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const type = searchParams.get("type") || "stock";
  if (!["sales", "gst", "metal", "karigars", "production", "stock"].includes(type)) {
    return NextResponse.json({ error: "Unsupported report type" }, { status: 400 });
  }
  const requiredModule = type === "karigars" || type === "production" || type === "metal" ? "MANUFACTURING" : "SHOWROOM";
  if (!["SUPERADMIN", "OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "Report exports require an authorized role" }, { status: 403 });
  }
  const userCanReadDataModule = requiredModule === "SHOWROOM"
    ? session.user.enableShowroom && session.user.canUseShowroom
    : session.user.enableManufacturing && session.user.canUseManufacturing;
  const expiredReadOnlyExport = session.user.licenseStatus === "EXPIRED" && userCanReadDataModule;
  if (!hasModuleAccess(session.user, "REPORTS") || (!hasModuleAccess(session.user, requiredModule) && !expiredReadOnlyExport)) {
    return NextResponse.json({ error: "This report is not enabled for this user" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const dateFilter = resolveDateFilter(searchParams);
  const dateClause =
    dateFilter.gte || dateFilter.lte
      ? {
          ...(dateFilter.gte ? { gte: dateFilter.gte } : {}),
          ...(dateFilter.lte ? { lte: dateFilter.lte } : {}),
        }
      : undefined;

  let buffer: Buffer;
  const suffix = searchParams.get("range") || (searchParams.get("from") ? `${searchParams.get("from")}_to_${searchParams.get("to") || "now"}` : "all");
  const filename = `ornaos-${type}-${suffix}.xlsx`;

  if (type === "sales") {
    const invoices = await prisma.saleInvoice.findMany({
      where: { companyId, ...(dateClause ? { soldAt: dateClause } : {}) },
      include: { customer: true },
      orderBy: { soldAt: "desc" },
    });
    let sumSub = D(0), sumDisc = D(0), sumGst = D(0), sumOld = D(0), sumGrand = D(0), sumPaid = D(0), sumDue = D(0);
    const rows = invoices.map((i) => {
      sumSub = sumSub.plus(D(i.subtotal));
      sumDisc = sumDisc.plus(D(i.discountAmount));
      sumGst = sumGst.plus(D(i.gstAmount));
      sumOld = sumOld.plus(D(i.oldGoldCredit));
      sumGrand = sumGrand.plus(D(i.grandTotal));
      sumPaid = sumPaid.plus(D(i.paidAmount));
      sumDue = sumDue.plus(D(i.balanceDue));
      return [
        i.invoiceNo,
        i.soldAt.toISOString().slice(0, 10),
        i.customer?.name ?? "Walk-in",
        i.paymentMode,
        Number(D(i.subtotal).toFixed(2)),
        Number(D(i.discountAmount).toFixed(2)),
        Number(D(i.gstAmount).toFixed(2)),
        Number(D(i.oldGoldCredit).toFixed(2)),
        Number(D(i.grandTotal).toFixed(2)),
        Number(D(i.paidAmount).toFixed(2)),
        Number(D(i.balanceDue).toFixed(2)),
      ];
    });
    buffer = await buildExcelWorkbook(
      "Sales & Invoices Report",
      ["Invoice No", "Date", "Customer", "Payment Mode", "Subtotal (₹)", "Discount (₹)", "GST (₹)", "Old Gold (₹)", "Grand Total (₹)", "Paid (₹)", "Due (₹)"],
      rows,
      {
        subtitle: `${dateFilter.label} • ${invoices.length} invoice(s) • Exact decimal calculation`,
        totalsRow: [
          "TOTAL",
          "",
          `${invoices.length} invoice(s)`,
          "",
          Number(sumSub.toFixed(2)),
          Number(sumDisc.toFixed(2)),
          Number(sumGst.toFixed(2)),
          Number(sumOld.toFixed(2)),
          Number(sumGrand.toFixed(2)),
          Number(sumPaid.toFixed(2)),
          Number(sumDue.toFixed(2)),
        ],
      }
    );
  } else if (type === "gst") {
    const invoices = await prisma.saleInvoice.findMany({
      where: { companyId, ...(dateClause ? { soldAt: dateClause } : {}) },
      include: { customer: true },
      orderBy: { soldAt: "desc" },
    });
    let sumTaxable = D(0), sumCgst = D(0), sumSgst = D(0), sumGst = D(0), sumGrand = D(0);
    const rows = invoices.map((i) => {
      const taxable = D(i.subtotal).minus(D(i.discountAmount));
      const gst = D(i.gstAmount);
      const cgst = gst.div(2);
      const sgst = gst.minus(cgst);
      sumTaxable = sumTaxable.plus(taxable);
      sumCgst = sumCgst.plus(cgst);
      sumSgst = sumSgst.plus(sgst);
      sumGst = sumGst.plus(gst);
      sumGrand = sumGrand.plus(D(i.grandTotal));
      return [
        i.invoiceNo,
        i.soldAt.toISOString().slice(0, 10),
        i.customer?.name ?? "Walk-in",
        Number(taxable.toFixed(2)),
        Number(cgst.toFixed(2)),
        Number(sgst.toFixed(2)),
        Number(gst.toFixed(2)),
        Number(D(i.oldGoldCredit).toFixed(2)),
        Number(D(i.grandTotal).toFixed(2)),
      ];
    });
    buffer = await buildExcelWorkbook(
      "Accountant GST Summary",
      ["Invoice No", "Date", "Customer", "Taxable Value (₹)", "CGST 1.5% (₹)", "SGST 1.5% (₹)", "Total GST 3% (₹)", "Old Gold Credit (₹)", "Grand Total (₹)"],
      rows,
      {
        subtitle: `${dateFilter.label} • Exact Decimal CGST + SGST Split`,
        totalsRow: [
          "TOTAL",
          "",
          `${invoices.length} invoice(s)`,
          Number(sumTaxable.toFixed(2)),
          Number(sumCgst.toFixed(2)),
          Number(sumSgst.toFixed(2)),
          Number(sumGst.toFixed(2)),
          "",
          Number(sumGrand.toFixed(2)),
        ],
      }
    );
  } else if (type === "metal") {
    const entries = await prisma.metalLedgerEntry.findMany({
      where: { companyId, ...(dateClause ? { createdAt: dateClause } : {}) },
      include: { karigar: { select: { name: true, code: true } } },
      orderBy: { createdAt: "desc" },
    });
    let netFineIn = D(0), netFineOut = D(0);
    const rows = entries.map((e) => {
      if (e.direction === "IN") netFineIn = netFineIn.plus(D(e.fineWeightG));
      else netFineOut = netFineOut.plus(D(e.fineWeightG));
      return [
        e.createdAt.toISOString().slice(0, 10),
        e.accountScope,
        e.metalType,
        e.direction,
        e.karigar ? `${e.karigar.code} ${e.karigar.name}` : "-",
        e.purityLabel,
        Number(D(e.grossWeightG).toFixed(4)),
        Number(D(e.fineWeightG).toFixed(4)),
        e.referenceType,
        e.description,
      ];
    });
    buffer = await buildExcelWorkbook(
      "Gold & Silver Metal Ledger",
      ["Date", "Account Scope", "Metal", "Direction", "Karigar", "Purity", "Gross (g)", "Fine Eq (g)", "Ref Type", "Description"],
      rows,
      {
        subtitle: `${dateFilter.label} • Append-Only Fine Metal Accounting`,
        totalsRow: [
          "TOTAL",
          "",
          "",
          `IN:${netFineIn.toFixed(4)}g`,
          `OUT:${netFineOut.toFixed(4)}g`,
          `NET:${netFineIn.minus(netFineOut).toFixed(4)}g`,
          "",
          Number(netFineIn.minus(netFineOut).toFixed(4)),
          "",
          "",
        ],
      }
    );
  } else if (type === "karigars") {
    const [karigars, jobs] = await Promise.all([
      prisma.karigar.findMany({ where: { companyId, isActive: true }, orderBy: { code: "asc" } }),
      prisma.jobCard.findMany({
        where: { companyId, ...(dateClause ? { createdAt: dateClause } : {}) },
      }),
    ]);
    const now = new Date();
    const perfRows = karigars.map((k) => {
      const kJobs = jobs.filter((j) => j.karigarId === k.id);
      const completed = kJobs.filter((j) => j.currentStage === "COMPLETED");
      const active = kJobs.filter((j) => j.currentStage !== "COMPLETED");
      const overdue = active.filter((j) => j.dueDate < now);
      const piecesDone = completed.reduce((acc, j) => acc + j.batchQty, 0);
      const avgDays =
        completed.length > 0
          ? completed.reduce((acc, j) => {
              const end = j.completedAt ?? j.updatedAt;
              return acc + Math.max(0.1, (end.getTime() - j.createdAt.getTime()) / 86_400_000);
            }, 0) / completed.length
          : null;
      return {
        code: k.code,
        name: k.name,
        type: k.karigarType,
        specialty: k.specialty,
        completedCount: completed.length,
        activeCount: active.length,
        overdueCount: overdue.length,
        piecesDone,
        avgDays: avgDays !== null ? Number(avgDays.toFixed(2)) : 0,
        fineGoldBalance: Number(D(k.goldBalanceFineG).toFixed(4)),
        wastagePct: Number(D(k.wastageAllowancePct).toFixed(2)),
      };
    });
    perfRows.sort((a, b) => b.piecesDone - a.piecesDone || a.avgDays - b.avgDays);

    buffer = await buildExcelWorkbook(
      "Karigar Performance & Increment Report",
      ["Rank", "Code", "Karigar Name", "Work Type", "Specialty", "Completed Jobs", "Pieces Done", "Active Jobs", "Overdue Jobs", "Avg Days / Job", "Wastage Allow %", "Fine Gold Held (g)"],
      perfRows.map((p, idx) => [
        idx + 1,
        p.code,
        p.name,
        p.type,
        p.specialty,
        p.completedCount,
        p.piecesDone,
        p.activeCount,
        p.overdueCount,
        p.avgDays || "-",
        p.wastagePct,
        p.fineGoldBalance,
      ]),
      { subtitle: `${dateFilter.label} • Ranked by Pieces Completed & Turnaround Speed` }
    );
  } else if (type === "production") {
    const jobs = await prisma.jobCard.findMany({
      where: { companyId, ...(dateClause ? { createdAt: dateClause } : {}) },
      include: { karigar: true, productionOrder: true },
      orderBy: { createdAt: "desc" },
    });
    let sumIssued = D(0), sumRet = D(0), sumScrap = D(0), sumVar = D(0);
    const rows = jobs.map((j) => {
      sumIssued = sumIssued.plus(D(j.issuedGoldG));
      sumRet = sumRet.plus(D(j.returnedProductG));
      sumScrap = sumScrap.plus(D(j.recoveredScrapG));
      sumVar = sumVar.plus(D(j.varianceFineG));
      return [
        j.jobCardNo,
        j.createdAt.toISOString().slice(0, 10),
        j.productionOrder.orderNo,
        j.karigar?.name ?? "Unassigned",
        j.currentStage,
        j.batchQty,
        Number(D(j.issuedGoldG).toFixed(4)),
        Number(D(j.returnedProductG).toFixed(4)),
        Number(D(j.recoveredScrapG).toFixed(4)),
        Number(D(j.varianceFineG).toFixed(4)),
      ];
    });
    buffer = await buildExcelWorkbook(
      "Production & Variance Report",
      ["Job Card", "Date", "Order No", "Karigar", "Stage", "Batch Qty", "Issued Gold (g)", "Returned (g)", "Scrap (g)", "Variance Fine (g)"],
      rows,
      {
        subtitle: `${dateFilter.label} • ${jobs.length} job card(s)`,
        totalsRow: [
          "TOTAL",
          "",
          "",
          `${jobs.length} jobs`,
          "",
          jobs.reduce((a, j) => a + j.batchQty, 0),
          Number(sumIssued.toFixed(4)),
          Number(sumRet.toFixed(4)),
          Number(sumScrap.toFixed(4)),
          Number(sumVar.toFixed(4)),
        ],
      }
    );
  } else {
    const products = await prisma.product.findMany({ where: { companyId }, orderBy: { code: "asc" } });
    let sumGross = D(0), sumNet = D(0), sumQty = 0;
    const rows = products.map((p) => {
      sumGross = sumGross.plus(D(p.grossWeightG).mul(p.stockQty));
      sumNet = sumNet.plus(D(p.netWeightG).mul(p.stockQty));
      sumQty += p.stockQty;
      return [
        p.code,
        p.name,
        p.category,
        p.purityLabel,
        Number(D(p.grossWeightG).toFixed(4)),
        Number(D(p.netWeightG).toFixed(4)),
        p.stockQty,
        p.status,
        p.locationTray ?? "-",
      ];
    });
    buffer = await buildExcelWorkbook(
      "Stock & Weight Report",
      ["Code", "Name", "Category", "Purity", "Gross Wt (g)", "Net Wt (g)", "Stock Qty", "Status", "Tray"],
      rows,
      {
        subtitle: `Snapshot as of ${new Date().toISOString().slice(0, 10)} • ${products.length} SKU(s)`,
        totalsRow: [
          "TOTAL",
          `${products.length} SKU(s)`,
          "",
          "",
          Number(sumGross.toFixed(4)),
          Number(sumNet.toFixed(4)),
          sumQty,
          "",
          "",
        ],
      }
    );
  }

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
