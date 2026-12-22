import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const entries = await prisma.vaultRegisterEntry.findMany({
    where: { companyId: session.user.companyId },
    orderBy: { entryDate: "desc" },
    take: 60,
  });
  return NextResponse.json({ entries });
}

const createSchema = z.object({
  entryDate: z.string().min(4),
  openingGoldG: z.number().min(0),
  closingGoldG: z.number().min(0),
  openingCashINR: z.number().min(0).default(0),
  closingCashINR: z.number().min(0).default(0),
  closedBy: z.string().optional(),
  notes: z.string().optional(),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const parsed = createSchema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const d = parsed.data;
  const variance = D(d.closingGoldG).minus(D(d.openingGoldG));
  const cashMismatch = D(d.closingCashINR).minus(D(d.openingCashINR));
  const entry = await prisma.vaultRegisterEntry.create({
    data: {
      companyId: session.user.companyId,
      entryDate: new Date(`${d.entryDate}T00:00:00.000Z`),
      openingGoldG: D(d.openingGoldG).toFixed(4),
      closingGoldG: D(d.closingGoldG).toFixed(4),
      varianceGoldG: variance.toFixed(4),
      openingCashINR: D(d.openingCashINR).toFixed(2),
      closingCashINR: D(d.closingCashINR).toFixed(2),
      openedBy: session.user.name || "Owner",
      closedBy: d.closedBy || session.user.name || "Owner",
      notes: d.notes || null,
    },
  });

  // Automatically raise a real AlertRecord when gold or cash variance is detected at vault close
  let mismatchAlertCreated = false;
  if (variance.abs().gt(0.01) || cashMismatch.abs().gt(100)) {
    await prisma.alertRecord.create({
      data: {
        companyId: session.user.companyId,
        alertType: "VAULT_MISMATCH",
        severity: variance.abs().gt(1) ? "CRITICAL" : "WARNING",
        title: `Vault Close Mismatch (${d.entryDate})`,
        message: `Gold variance: ${variance.toFixed(4)}g (open ${D(d.openingGoldG).toFixed(3)}g → close ${D(d.closingGoldG).toFixed(3)}g). Cash delta: ₹${cashMismatch.toFixed(2)}.`,
        entityType: "VaultRegisterEntry",
        entityId: entry.id,
        actionUrl: "/showroom/schemes",
      },
    });
    mismatchAlertCreated = true;
  }

  return NextResponse.json({ entry, mismatchAlertCreated });
}
