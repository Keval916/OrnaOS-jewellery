import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

const createSchema = z.object({
  epcCode: z.string().min(4).max(48).optional(),
  productCode: z.string().min(1),
  itemName: z.string().min(1),
  purityLabel: z.string().default("22K (916)"),
  grossWeightG: z.number().nonnegative(),
  counterZone: z.string().default("Counter 1"),
  notes: z.string().optional(),
});

const auditSchema = z.object({
  action: z.literal("AUDIT_SCAN"),
  epcList: z.array(z.string().min(1)).min(1),
});

function generateEpc(seq: number): string {
  const ts = Date.now().toString(16).toUpperCase().slice(-8);
  const s = String(seq).padStart(4, "0");
  return `E280${ts}0000${s}`;
}

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return NextResponse.json({ error: "Access required" }, { status: 403 });
  }
  const companyId = session.user.companyId;
  const [tags, products] = await Promise.all([
    prisma.rfidTag.findMany({ where: { companyId }, orderBy: { createdAt: "desc" } }),
    prisma.product.findMany({
      where: { companyId, status: "IN_STOCK" },
      select: { id: true, code: true, name: true, purityLabel: true, grossWeightG: true },
      orderBy: { code: "asc" },
      take: 100,
    }),
  ]);
  return NextResponse.json({
    tags,
    products,
    hardwareNote:
      "Works immediately with any USB/Bluetooth HID keyboard-wedge UHF RFID reader or manual EPC entry. Live multi-antenna portal reading requires connected UHF RFID reader hardware.",
  });
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();

  if (body?.action === "AUDIT_SCAN") {
    const parsed = auditSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

    const scanned = new Set(parsed.data.epcList.map((e) => e.trim().toUpperCase()).filter(Boolean));
    const activeTags = await prisma.rfidTag.findMany({
      where: { companyId: session.user.companyId, status: "ACTIVE" },
    });

    const found: typeof activeTags = [];
    const missing: typeof activeTags = [];
    const knownEpcs = new Set<string>();

    for (const tag of activeTags) {
      const code = tag.epcCode.toUpperCase();
      knownEpcs.add(code);
      if (scanned.has(code)) {
        found.push(tag);
      } else {
        missing.push(tag);
      }
    }
    const extra = Array.from(scanned).filter((c) => !knownEpcs.has(c));

    if (found.length > 0) {
      await prisma.rfidTag.updateMany({
        where: { id: { in: found.map((f) => f.id) } },
        data: { lastScannedAt: new Date() },
      });
    }

    return NextResponse.json({
      audit: {
        scannedCount: scanned.size,
        foundCount: found.length,
        missingCount: missing.length,
        extraCount: extra.length,
        missing,
        extra,
      },
    });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const count = await prisma.rfidTag.count({ where: { companyId: session.user.companyId } });
  const epcCode = (parsed.data.epcCode?.trim() || generateEpc(count + 1)).toUpperCase();

  const tag = await prisma.rfidTag.create({
    data: {
      companyId: session.user.companyId,
      epcCode,
      productCode: parsed.data.productCode.toUpperCase(),
      itemName: parsed.data.itemName,
      purityLabel: parsed.data.purityLabel,
      grossWeightG: D(parsed.data.grossWeightG).toFixed(4),
      counterZone: parsed.data.counterZone,
      status: "ACTIVE",
      notes: parsed.data.notes || null,
      createdBy: session.user.name || session.user.email || "Staff",
    },
  });
  return NextResponse.json({ tag });
}

export async function PATCH(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await req.json();
  if (!body?.id || !["ACTIVE", "MISSING", "SOLD", "RETIRED"].includes(body.status)) {
    return NextResponse.json({ error: "Invalid tag status update" }, { status: 400 });
  }
  const updated = await prisma.rfidTag.update({
    where: { id: String(body.id), companyId: session.user.companyId },
    data: { status: body.status },
  });
  return NextResponse.json({ tag: updated });
}
