import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { can } from "@/lib/permissions";

export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim();
  if (q.length < 2) return NextResponse.json({ hits: [] });

  const companyId = session.user.companyId;
  const perms = session.permissions;
  const canUseShowroom = hasModuleAccess(session.user, "SHOWROOM");
  const canSeeProducts = canUseShowroom && (can(perms, "showroom.catalogue.view") || can(perms, "sales.pos.view"));
  const canSeeCustomers = canUseShowroom && can(perms, "showroom.parties.view");
  const canSeeInvoices = canUseShowroom && can(perms, "sales.invoices.view");
  const canUseManufacturing = hasModuleAccess(session.user, "MANUFACTURING") && can(perms, "workshop.job_cards.view");
  const [products, jobCards, customers, invoices] = await Promise.all([
    canSeeProducts ? prisma.product.findMany({
      where: {
        companyId,
        OR: [
          { code: { contains: q, mode: "insensitive" } },
          { name: { contains: q, mode: "insensitive" } },
          { category: { contains: q, mode: "insensitive" } },
        ],
      },
      take: 4,
    }) : Promise.resolve([]),
    canUseManufacturing ? prisma.jobCard.findMany({
      where: { companyId, jobCardNo: { contains: q, mode: "insensitive" } },
      take: 3,
    }) : Promise.resolve([]),
    canSeeCustomers ? prisma.customer.findMany({
      where: {
        companyId,
        OR: [{ name: { contains: q, mode: "insensitive" } }, { phone: { contains: q } }],
      },
      take: 3,
    }) : Promise.resolve([]),
    canSeeInvoices ? prisma.saleInvoice.findMany({
      where: { companyId, invoiceNo: { contains: q, mode: "insensitive" } },
      take: 3,
    }) : Promise.resolve([]),
  ]);

  const hits = [
    ...products.map((p) => ({
      type: "Product",
      label: `${p.code} — ${p.name}`,
      sublabel: `${p.purityLabel} • ${p.netWeightG}g`,
      href: "/showroom/catalogue",
    })),
    ...jobCards.map((j) => ({
      type: "JobCard",
      label: j.jobCardNo,
      sublabel: `Stage: ${j.currentStage} • ${j.issuedGoldG}g`,
      href: "/manufacturing/job-cards",
    })),
    ...customers.map((c) => ({
      type: "Customer",
      label: c.name,
      sublabel: c.phone,
      href: "/showroom/parties",
    })),
    ...invoices.map((i) => ({
      type: "Invoice",
      label: i.invoiceNo,
      sublabel: `₹${i.grandTotal}`,
      href: "/sales/invoices",
    })),
  ];

  return NextResponse.json({ hits });
}
