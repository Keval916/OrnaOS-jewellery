import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

/**
 * Universal "Scan Anything" endpoint — resolves ANY barcode or QR across 9 OrnaOS entity types:
 * 1. Jewellery Barcode / SKU
 * 2. Job Card QR
 * 3. Karigar ID / Code
 * 4. Customer QR / Phone
 * 5. Repair Receipt
 * 6. Gold Packet / Raw Material
 * 7. Tray QR / Tray Count Session
 * 8. Stone Packet / Stone No
 * 9. Invoice QR / Invoice No
 * Strictly RBAC-scoped per logged-in user's module permissions.
 */
export async function GET(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const raw = (searchParams.get("code") || "").trim();
  if (!raw) return NextResponse.json({ error: "Please scan or enter a code." }, { status: 400 });

  const companyId = session.user.companyId;
  const canShowroom = hasModuleAccess(session.user, "SHOWROOM");
  const canMfg = hasModuleAccess(session.user, "MANUFACTURING");

  const results: Array<{
    type:
      | "PRODUCT"
      | "JOB_CARD"
      | "KARIGAR"
      | "CUSTOMER"
      | "REPAIR"
      | "GOLD_PACKET"
      | "TRAY"
      | "STONE"
      | "INVOICE";
    typeLabel: string;
    id: string;
    code: string;
    title: string;
    subtitle: string;
    status: string;
    href: string;
    details: Record<string, string | number | null>;
  }> = [];

  const [products, jobCards, karigars, customers, repairs, rawMaterials, trays, stones, invoices] = await Promise.all([
    canShowroom
      ? prisma.product.findMany({
          where: {
            companyId,
            OR: [
              { code: { equals: raw, mode: "insensitive" } },
              { barcodeValue: { equals: raw, mode: "insensitive" } },
              { name: { contains: raw, mode: "insensitive" } },
            ],
          },
          take: 5,
        })
      : Promise.resolve([]),
    canMfg
      ? prisma.jobCard.findMany({
          where: {
            companyId,
            OR: [
              { jobCardNo: { equals: raw, mode: "insensitive" } },
              { barcodeValue: { equals: raw, mode: "insensitive" } },
              { jobCardNo: { contains: raw, mode: "insensitive" } },
            ],
          },
          include: { karigar: { select: { name: true } }, productionOrder: { select: { title: true } } },
          take: 5,
        })
      : Promise.resolve([]),
    canMfg
      ? prisma.karigar.findMany({
          where: {
            companyId,
            OR: [
              { code: { equals: raw, mode: "insensitive" } },
              { phone: { contains: raw } },
              { name: { contains: raw, mode: "insensitive" } },
            ],
          },
          take: 5,
        })
      : Promise.resolve([]),
    canShowroom
      ? prisma.customer.findMany({
          where: {
            companyId,
            OR: [
              { phone: { contains: raw } },
              { name: { contains: raw, mode: "insensitive" } },
            ],
          },
          take: 5,
        })
      : Promise.resolve([]),
    canShowroom
      ? prisma.repairOrder.findMany({
          where: {
            companyId,
            OR: [
              { repairNo: { equals: raw, mode: "insensitive" } },
              { repairNo: { contains: raw, mode: "insensitive" } },
            ],
          },
          include: { customer: { select: { name: true } } },
          take: 5,
        })
      : Promise.resolve([]),
    canMfg
      ? prisma.rawMaterial.findMany({
          where: {
            companyId,
            OR: [
              { code: { equals: raw, mode: "insensitive" } },
              { name: { contains: raw, mode: "insensitive" } },
            ],
          },
          take: 5,
        })
      : Promise.resolve([]),
    canShowroom || canMfg
      ? prisma.trayCountSession.findMany({
          where: {
            companyId,
            trayCode: { contains: raw, mode: "insensitive" },
          },
          orderBy: { createdAt: "desc" },
          take: 3,
        })
      : Promise.resolve([]),
    canShowroom || canMfg
      ? prisma.stone.findMany({
          where: {
            companyId,
            OR: [
              { stoneNo: { equals: raw, mode: "insensitive" } },
              { certificateNo: { equals: raw, mode: "insensitive" } },
              { lotNo: { equals: raw, mode: "insensitive" } },
            ],
          },
          take: 5,
        })
      : Promise.resolve([]),
    canShowroom
      ? prisma.saleInvoice.findMany({
          where: {
            companyId,
            invoiceNo: { contains: raw, mode: "insensitive" },
          },
          include: { customer: { select: { name: true } } },
          take: 5,
        })
      : Promise.resolve([]),
  ]);

  for (const p of products) {
    results.push({
      type: "PRODUCT",
      typeLabel: "Jewellery Item",
      id: p.id,
      code: p.code,
      title: p.name,
      subtitle: `${p.category} • ${p.purityLabel} • Net ${Number(p.netWeightG).toFixed(3)} g`,
      status: p.stockQty > 0 ? `IN STOCK (${p.stockQty})` : "OUT OF STOCK",
      href: `/showroom/pos`,
      details: { Barcode: p.barcodeValue, Tray: p.locationTray || "Main Counter", Purity: p.purityLabel },
    });
  }
  for (const j of jobCards) {
    results.push({
      type: "JOB_CARD",
      typeLabel: "Job Card",
      id: j.id,
      code: j.jobCardNo,
      title: j.productionOrder.title,
      subtitle: `Karigar: ${j.karigar?.name || "Unassigned"} • Issued ${Number(j.issuedGoldG).toFixed(3)} g`,
      status: j.currentStage,
      href: `/manufacturing/job-cards?code=${encodeURIComponent(j.jobCardNo)}`,
      details: { Stage: j.currentStage, FineGoldG: Number(j.issuedFineGoldG).toFixed(3) },
    });
  }
  for (const k of karigars) {
    results.push({
      type: "KARIGAR",
      typeLabel: "Karigar",
      id: k.id,
      code: k.code,
      title: k.name,
      subtitle: `${k.specialty} • ${k.phone || "No phone"}`,
      status: `Held: ${Number(k.goldBalanceFineG).toFixed(3)} g`,
      href: `/manufacturing/karigars`,
      details: { Specialty: k.specialty, FineBalanceG: Number(k.goldBalanceFineG).toFixed(3) },
    });
  }
  for (const c of customers) {
    results.push({
      type: "CUSTOMER",
      typeLabel: "Customer",
      id: c.id,
      code: c.phone || c.id.slice(-6),
      title: c.name,
      subtitle: `${c.phone || "—"} ${c.city ? `• ${c.city}` : ""}`,
      status: Number(c.balanceDue) > 0 ? `Due ₹${Number(c.balanceDue).toLocaleString("en-IN")}` : "Clear",
      href: `/showroom/parties`,
      details: { Phone: c.phone, City: c.city, BalanceDue: Number(c.balanceDue) },
    });
  }
  for (const r of repairs) {
    results.push({
      type: "REPAIR",
      typeLabel: "Repair Receipt",
      id: r.id,
      code: r.repairNo,
      title: r.itemDescription,
      subtitle: `Customer: ${r.customer.name} • Wt: ${Number(r.receivedWeightG).toFixed(3)} g`,
      status: r.status,
      href: `/showroom/exchange-repairs`,
      details: { Due: new Date(r.dueDate).toLocaleDateString("en-IN"), Charge: Number(r.estimatedCharge) },
    });
  }
  for (const m of rawMaterials) {
    results.push({
      type: "GOLD_PACKET",
      typeLabel: "Gold / Material Packet",
      id: m.id,
      code: m.code,
      title: m.name,
      subtitle: `${m.materialType} • ${m.purityLabel || "—"}`,
      status: `${Number(m.stockQty).toFixed(3)} ${m.unit}`,
      href: `/manufacturing/raw-materials`,
      details: { Stock: Number(m.stockQty).toFixed(3), Unit: m.unit },
    });
  }
  for (const t of trays) {
    results.push({
      type: "TRAY",
      typeLabel: "Tray Verification",
      id: t.id,
      code: t.trayCode,
      title: `Tray ${t.trayCode} (${t.phase})`,
      subtitle: `Expected ${t.expectedCount} • Observed ${t.observedCount}`,
      status: t.mismatch ? "MISMATCH" : "VERIFIED",
      href: `/showroom/catalogue`,
      details: { Expected: t.expectedCount, Observed: t.observedCount },
    });
  }
  for (const s of stones) {
    results.push({
      type: "STONE",
      typeLabel: "Stone Packet",
      id: s.id,
      code: s.stoneNo,
      title: `${s.stoneType} ${Number(s.carat).toFixed(3)} ct`,
      subtitle: `${s.shape || "—"} • ${s.certificateNo || "No cert"}`,
      status: s.currentStatus,
      href: `/showroom/stone-store`,
      details: { Carat: Number(s.carat).toFixed(3), Cert: s.certificateNo },
    });
  }
  for (const inv of invoices) {
    results.push({
      type: "INVOICE",
      typeLabel: "Sales Invoice",
      id: inv.id,
      code: inv.invoiceNo,
      title: inv.customer?.name || "Walk-in Customer",
      subtitle: `Total ₹${Number(inv.grandTotal).toLocaleString("en-IN")}`,
      status: Number(inv.balanceDue) > 0 ? `Due ₹${Number(inv.balanceDue).toLocaleString("en-IN")}` : "PAID",
      href: `/api/sales/${inv.id}/pdf`,
      details: { GrandTotal: Number(inv.grandTotal), BalanceDue: Number(inv.balanceDue) },
    });
  }

  return NextResponse.json({
    query: raw,
    count: results.length,
    results,
  });
}
