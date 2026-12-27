import { NextResponse } from "next/server";
import { z } from "zod";
import Decimal from "decimal.js";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const companyId = session.user.companyId;

  const [exchanges, auditEvents] = await Promise.all([
    prisma.oldGoldExchange.findMany({
      where: { companyId },
      include: { customer: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
    prisma.auditLog.findMany({
      where: { companyId, entityType: "CustomerGoldBatch" },
      orderBy: { createdAt: "desc" },
      take: 50,
    }),
  ]);

  return NextResponse.json({
    packets: exchanges.map((e) => {
      const fineG = new Decimal(e.grossWeightG.toString())
        .mul(new Decimal(e.meltedPurityPct.toString()).div(100))
        .toDecimalPlaces(4);
      return {
        id: e.id,
        packetNo: e.exchangeNo,
        customerName: e.customer?.name || "Walk-in",
        customerPhone: e.customer?.phone || null,
        itemDescription: e.itemDescription,
        grossWeightG: e.grossWeightG.toString(),
        purityPct: e.meltedPurityPct.toString(),
        fineWeightG: fineG.toFixed(4),
        arrangement: "SEPARATE_CUSTODY",
        restricted: true,
        createdAt: e.createdAt,
      };
    }),
    custodyLogs: auditEvents,
  });
}

const intakeSchema = z.object({
  packetNo: z.string().min(2).max(40),
  customerName: z.string().min(2),
  itemDescription: z.string().min(2),
  grossWeightG: z.number().positive(),
  stoneWeightG: z.number().min(0).default(0),
  purityPct: z.number().min(10).max(99.99),
  sealRef: z.string().optional().default(""),
  arrangement: z.enum([
    "SEPARATE_CUSTODY",
    "EQUIVALENT_SETTLEMENT",
    "CUSTOMER_EXCHANGE",
    "REPAIR_NO_REPLACE",
    "ADD_GOLD_APPROVED",
  ]),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = intakeSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid customer gold packet data" }, { status: 400 });

  const d = parsed.data;
  const netG = new Decimal(d.grossWeightG).minus(d.stoneWeightG);
  if (netG.lte(0)) {
    return NextResponse.json({ error: "Net weight must be greater than zero." }, { status: 400 });
  }
  const fineG = netG.mul(new Decimal(d.purityPct).div(100)).toDecimalPlaces(4);

  await writeAuditLog(prisma, {
    companyId: session.user.companyId,
    userId: session.user.id,
    action: "CUSTOMER_GOLD_CUSTODY_LOGGED",
    entityType: "CustomerGoldBatch",
    entityId: d.packetNo,
    summary: `Customer-owned packet ${d.packetNo} (${d.customerName}) — ${d.itemDescription} | Net ${netG.toFixed(3)}g | Fine ${fineG.toFixed(4)}g | Rule: ${d.arrangement}${d.sealRef ? ` | Seal: ${d.sealRef}` : ""}`,
  });

  return NextResponse.json({
    ok: true,
    packetNo: d.packetNo,
    netWeightG: netG.toFixed(3),
    fineWeightG: fineG.toFixed(4),
    arrangement: d.arrangement,
    warning: "Customer-owned gold batch marked RESTRICTED — cannot be allocated to unrelated production orders.",
  });
}
