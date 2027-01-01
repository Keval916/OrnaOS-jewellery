import { NextResponse } from "next/server";
import { z } from "zod";
import { createHash } from "node:crypto";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";
import { validateMigrationCsv } from "@/lib/migration/engine";

const migrationSchema = z.object({
  mode: z.enum(["DRY_RUN", "COMMIT"]),
  entityType: z.enum(["CUSTOMERS", "SUPPLIERS", "PRODUCTS", "KARIGARS"]),
  csvText: z.string().min(5).max(2_000_000),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["SUPERADMIN", "OWNER"].includes(session.user.role)) {
    return NextResponse.json(
      { error: "Forbidden: Only Owner or Superadmin can run Orna Smart Migration." },
      { status: 403 }
    );
  }

  const parsed = migrationSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid migration payload", details: parsed.error.flatten() }, { status: 400 });
  }

  const { mode, entityType, csvText } = parsed.data;
  let preview;
  try {
    preview = validateMigrationCsv(entityType, csvText);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "CSV validation failed" }, { status: 400 });
  }

  const checksum = createHash("sha256").update(`${entityType}:${csvText}`).digest("hex").slice(0, 16);
  if (mode === "DRY_RUN") {
    return NextResponse.json({ mode: "DRY_RUN", checksum, preview });
  }

  if (preview.rejectedCount > 0 || preview.validCount === 0) {
    return NextResponse.json(
      {
        error: `Import BLOCKED — ${preview.rejectedCount} invalid row(s) detected. Resolve every error before importing.`,
        rejectedCount: preview.rejectedCount,
        rejectedRows: preview.rejectedRows,
      },
      { status: 400 }
    );
  }

  const companyId = session.user.companyId;
  const result = await prisma.$transaction(async (tx) => {
    let inserted = 0;
    let skipped = 0;

    if (entityType === "CUSTOMERS") {
      for (const r of preview.validRows as Array<{ name: string; phone: string | null; city: string | null; balanceDue: string }>) {
        const exists = await tx.customer.findFirst({
          where: { companyId, name: { equals: r.name, mode: "insensitive" }, ...(r.phone ? { phone: r.phone } : {}) },
          select: { id: true },
        });
        if (exists) { skipped++; continue; }
        await tx.customer.create({
          data: { companyId, name: r.name, phone: r.phone || "", city: r.city, balanceDue: r.balanceDue },
        });
        inserted++;
      }
    } else if (entityType === "SUPPLIERS") {
      for (const r of preview.validRows as Array<{ name: string; phone: string | null; gstNumber: string | null; balancePayable: string }>) {
        const exists = await tx.supplier.findFirst({
          where: { companyId, name: { equals: r.name, mode: "insensitive" } },
          select: { id: true },
        });
        if (exists) { skipped++; continue; }
        await tx.supplier.create({
          data: { companyId, name: r.name, phone: r.phone || "", gstNumber: r.gstNumber, balancePayable: r.balancePayable },
        });
        inserted++;
      }
    } else if (entityType === "KARIGARS") {
      let count = await tx.karigar.count({ where: { companyId } });
      for (const r of preview.validRows as Array<{ name: string; phone: string; specialty: string; goldBalanceFineG: string; wastageAllowancePct: string }>) {
        const exists = await tx.karigar.findFirst({
          where: { companyId, name: { equals: r.name, mode: "insensitive" } },
          select: { id: true },
        });
        if (exists) { skipped++; continue; }
        count += 1;
        await tx.karigar.create({
          data: {
            companyId,
            code: `KAR-${String(count).padStart(3, "0")}`,
            name: r.name,
            phone: r.phone,
            specialty: r.specialty,
            goldBalanceFineG: r.goldBalanceFineG,
            wastageAllowancePct: r.wastageAllowancePct,
          },
        });
        inserted++;
      }
    } else if (entityType === "PRODUCTS") {
      for (const r of preview.validRows as Array<{
        code: string;
        name: string;
        category: string;
        metalType: "GOLD" | "SILVER" | "PLATINUM";
        purityLabel: string;
        purityPct: string;
        grossWeightG: string;
        stoneWeightG: string;
        netWeightG: string;
        stockQty: number;
        makingChargeVal: string;
      }>) {
        const exists = await tx.product.findFirst({
          where: { companyId, code: r.code },
          select: { id: true },
        });
        if (exists) { skipped++; continue; }
        await tx.product.create({
          data: {
            companyId,
            code: r.code,
            barcodeValue: r.code,
            name: r.name,
            category: r.category,
            metalType: r.metalType,
            purityLabel: r.purityLabel,
            purityPct: r.purityPct,
            grossWeightG: r.grossWeightG,
            stoneWeightG: r.stoneWeightG,
            netWeightG: r.netWeightG,
            makingChargeType: "PER_GRAM",
            makingChargeVal: r.makingChargeVal,
            stockQty: r.stockQty,
            reorderLevel: 1,
            movements: {
              create: {
                movementType: "OPENING_STOCK",
                qtyDelta: r.stockQty,
                referenceType: "MIGRATION",
                referenceId: checksum,
                notes: `Orna Smart Migration batch ${checksum}`,
                createdBy: session.user.name || "Owner",
              },
            },
          },
        });
        inserted++;
      }
    }

    await writeAuditLog(tx, {
      companyId,
      userId: session.user.id,
      action: "SMART_MIGRATION_IMPORT",
      entityType: entityType,
      entityId: checksum,
      summary: `Migrated ${inserted} ${entityType} row(s), skipped ${skipped} existing, rejected ${preview.rejectedCount} invalid (batch ${checksum})`,
      metadata: {
        checksum,
        entityType,
        inserted,
        skipped,
        rejectedCount: preview.rejectedCount,
        totalNetWeightG: preview.totalNetWeightG,
        totalFineWeightG: preview.totalFineWeightG,
        totalBalanceInr: preview.totalBalanceInr,
      },
    });

    return { inserted, skipped };
  });

  return NextResponse.json({
    mode: "COMMIT",
    checksum,
    inserted: result.inserted,
    skipped: result.skipped,
    rejectedCount: preview.rejectedCount,
  });
}
