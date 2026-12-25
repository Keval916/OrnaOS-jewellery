import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

const createSchema = z.object({
  saleInvoiceId: z.string().optional(),
  invoiceNo: z.string().min(2),
  buyerName: z.string().min(1),
  buyerGstin: z.string().optional(),
  hsnCode: z.string().default("7113"),
  taxableValue: z.number().nonnegative(),
  cgstAmount: z.number().nonnegative().default(0),
  sgstAmount: z.number().nonnegative().default(0),
  igstAmount: z.number().nonnegative().default(0),
  transporterName: z.string().optional(),
  vehicleNo: z.string().optional(),
  distanceKm: z.number().int().nonnegative().default(0),
  ewayBillNo: z.string().optional(),
  irnNumber: z.string().optional(),
  ackNumber: z.string().optional(),
});

const patchSchema = z.object({
  id: z.string().min(1),
  status: z.enum(["DRAFT", "JSON_EXPORTED", "SIGNED_LIVE"]).optional(),
  irnNumber: z.string().optional(),
  ackNumber: z.string().optional(),
  ewayBillNo: z.string().optional(),
  transporterName: z.string().optional(),
  vehicleNo: z.string().optional(),
  distanceKm: z.number().int().nonnegative().optional(),
});

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const [records, recentInvoices, company] = await Promise.all([
    prisma.eInvoiceRecord.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.saleInvoice.findMany({
      where: { companyId },
      include: { customer: { select: { name: true, gstNumber: true } } },
      orderBy: { soldAt: "desc" },
      take: 30,
    }),
    prisma.company.findUnique({
      where: { id: companyId },
      select: { name: true, gstNumber: true, address: true, city: true },
    }),
  ]);
  const gspConfigured = Boolean(process.env.GSP_API_KEY && process.env.GSP_CLIENT_ID);
  return NextResponse.json({
    records,
    recentInvoices,
    company,
    gspConfigured,
    complianceNote: gspConfigured
      ? "GSP API credentials detected."
      : "Generates NIC-compliant INV-01 / E-Way Bill JSON ready for GST portal/GSP upload. Live IRN signing requires approved GSP credentials (GSP_API_KEY / GSP_CLIENT_ID).",
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM")) {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const taxable = D(d.taxableValue);
  const cgst = D(d.cgstAmount);
  const sgst = D(d.sgstAmount);
  const igst = D(d.igstAmount);
  const total = taxable.plus(cgst).plus(sgst).plus(igst);

  const company = await prisma.company.findUnique({
    where: { id: session.user.companyId },
    select: { name: true, gstNumber: true, address: true, city: true },
  });

  // Official NIC INV-01 compliant JSON payload structure
  const nicPayload = {
    Version: "1.1",
    TranDtls: { TaxSch: "GST", SupTyp: d.buyerGstin ? "B2B" : "B2C", RegRev: "N" },
    DocDtls: { Typ: "INV", No: d.invoiceNo, Dt: new Date().toLocaleDateString("en-GB") },
    SellerDtls: {
      Gstin: company?.gstNumber || "UNREGISTERED",
      LglNm: company?.name || "OrnaOS Jewellers",
      Addr1: company?.address || "Showroom Address",
      Loc: company?.city || "Ahmedabad",
    },
    BuyerDtls: {
      Gstin: d.buyerGstin || "URP",
      LglNm: d.buyerName,
    },
    ItemList: [
      {
        SlNo: "1",
        PrdDesc: "Gold/Diamond Jewellery",
        HsnCd: d.hsnCode,
        TotAmt: Number(taxable.toFixed(2)),
        AssAmt: Number(taxable.toFixed(2)),
        GstRt: taxable.gt(0) ? Number(cgst.plus(sgst).plus(igst).div(taxable).mul(100).toFixed(2)) : 3,
        CgstAmt: Number(cgst.toFixed(2)),
        SgstAmt: Number(sgst.toFixed(2)),
        IgstAmt: Number(igst.toFixed(2)),
        TotItemVal: Number(total.toFixed(2)),
      },
    ],
    ValDtls: {
      AssVal: Number(taxable.toFixed(2)),
      CgstVal: Number(cgst.toFixed(2)),
      SgstVal: Number(sgst.toFixed(2)),
      IgstVal: Number(igst.toFixed(2)),
      TotInvVal: Number(total.toFixed(2)),
    },
    EwbDtls: d.distanceKm > 0 || d.vehicleNo
      ? {
          TransName: d.transporterName || "",
          Distance: d.distanceKm,
          VehNo: d.vehicleNo || "",
          VehType: "R",
        }
      : undefined,
  };

  const record = await prisma.eInvoiceRecord.upsert({
    where: { companyId_invoiceNo: { companyId: session.user.companyId, invoiceNo: d.invoiceNo } },
    update: {
      buyerName: d.buyerName,
      buyerGstin: d.buyerGstin || null,
      hsnCode: d.hsnCode,
      taxableValue: taxable.toFixed(2),
      cgstAmount: cgst.toFixed(2),
      sgstAmount: sgst.toFixed(2),
      igstAmount: igst.toFixed(2),
      totalValue: total.toFixed(2),
      transporterName: d.transporterName || null,
      vehicleNo: d.vehicleNo || null,
      distanceKm: d.distanceKm,
      ewayBillNo: d.ewayBillNo || null,
      irnNumber: d.irnNumber || null,
      ackNumber: d.ackNumber || null,
      payloadJson: nicPayload,
      status: d.irnNumber ? "SIGNED_LIVE" : "JSON_EXPORTED",
    },
    create: {
      companyId: session.user.companyId,
      saleInvoiceId: d.saleInvoiceId || null,
      invoiceNo: d.invoiceNo,
      buyerName: d.buyerName,
      buyerGstin: d.buyerGstin || null,
      hsnCode: d.hsnCode,
      taxableValue: taxable.toFixed(2),
      cgstAmount: cgst.toFixed(2),
      sgstAmount: sgst.toFixed(2),
      igstAmount: igst.toFixed(2),
      totalValue: total.toFixed(2),
      transporterName: d.transporterName || null,
      vehicleNo: d.vehicleNo || null,
      distanceKm: d.distanceKm,
      ewayBillNo: d.ewayBillNo || null,
      irnNumber: d.irnNumber || null,
      ackNumber: d.ackNumber || null,
      payloadJson: nicPayload,
      status: d.irnNumber ? "SIGNED_LIVE" : "DRAFT",
      createdBy: session.user.name || session.user.email || "Staff",
    },
  });

  return NextResponse.json({ record });
}

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = patchSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const { id, ...rest } = parsed.data;
  const updated = await prisma.eInvoiceRecord.update({
    where: { id, companyId: session.user.companyId },
    data: rest,
  });
  return NextResponse.json({ record: updated });
}
