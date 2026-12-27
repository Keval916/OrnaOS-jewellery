import { NextResponse } from "next/server";
import { z } from "zod";
import Decimal from "decimal.js";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

const ALLOWED = ["SUPERADMIN", "OWNER", "ACCOUNTANT"];

function canAccessBiSuite(user: { role: string; allowedTabs?: string[] | null }) {
  return ALLOWED.includes(user.role) || Boolean(user.allowedTabs?.includes("/bi/suite"));
}

const rowSchema = z.object({
  date: z.string().min(1),
  reference: z.string().optional().default(""),
  description: z.string().optional().default(""),
  fineWeightG: z.number().optional().default(0),
  amountINR: z.number().optional().default(0),
  direction: z.enum(["IN", "OUT"]).optional().default("IN"),
});

const requestSchema = z.object({
  partyType: z.enum(["SUPPLIER", "KARIGAR"]),
  partyId: z.string().optional(),
  weightToleranceG: z.number().min(0).max(5).optional().default(0.05),
  amountToleranceINR: z.number().min(0).max(10000).optional().default(10),
  rows: z.array(rowSchema).min(1).max(200),
});

function normRef(s: string) {
  return s.toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!canAccessBiSuite(session.user)) {
    return NextResponse.json({ error: "Owner, Accountant, or explicit BI Suite tab access required." }, { status: 403 });
  }

  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid statement rows" }, { status: 400 });

  const { partyType, partyId, weightToleranceG, amountToleranceINR, rows } = parsed.data;
  const companyId = session.user.companyId;

  const internalEntries =
    partyType === "SUPPLIER"
      ? (
          await prisma.purchaseEntry.findMany({
            where: { companyId, ...(partyId ? { supplierId: partyId } : {}) },
            include: { supplier: { select: { name: true } } },
            orderBy: { createdAt: "asc" },
            take: 250,
          })
        ).map((p) => ({
          id: p.id,
          date: p.createdAt.toISOString().slice(0, 10),
          reference: p.supplierBillNo || p.purchaseNo,
          description: `${p.supplier.name} — Purchase ${p.purchaseNo}`,
          fineWeightG: 0,
          amountINR: Number(p.totalAmount),
          direction: "IN" as const,
        }))
      : (
          await prisma.metalLedgerEntry.findMany({
            where: { companyId, ...(partyId ? { karigarId: partyId } : {}), karigarId: partyId ? partyId : { not: null } },
            include: { karigar: { select: { name: true } } },
            orderBy: { createdAt: "asc" },
            take: 250,
          })
        ).map((m) => ({
          id: m.id,
          date: m.createdAt.toISOString().slice(0, 10),
          reference: m.referenceId || m.referenceType,
          description: `${m.karigar?.name || "Karigar"} — ${m.description}`,
          fineWeightG: Number(m.fineWeightG),
          amountINR: 0,
          direction: m.direction === "IN" ? ("IN" as const) : ("OUT" as const),
        }));

  const usedInternal = new Set<string>();
  const matches: Array<{
    externalRow: z.infer<typeof rowSchema>;
    internalMatch: (typeof internalEntries)[number] | null;
    status: "MATCHED" | "TOLERANCE_DIFF" | "MISSING_IN_ORNAOS";
    weightDiffG: string;
    amountDiffINR: string;
    reason: string;
  }> = [];

  for (const ext of rows) {
    const extRef = normRef(ext.reference);
    let found = internalEntries.find(
      (i) => !usedInternal.has(i.id) && extRef && normRef(i.reference) === extRef,
    );
    let reason = found ? "Exact document reference match" : "";

    if (!found) {
      found = internalEntries.find((i) => {
        if (usedInternal.has(i.id)) return false;
        const wDiff = Math.abs(i.fineWeightG - ext.fineWeightG);
        const aDiff = Math.abs(i.amountINR - ext.amountINR);
        if (partyType === "KARIGAR" && ext.fineWeightG > 0 && wDiff <= weightToleranceG) return true;
        if (partyType === "SUPPLIER" && ext.amountINR > 0 && aDiff <= amountToleranceINR) return true;
        return false;
      });
      if (found) reason = "Matched within configured tolerance";
    }

    if (found) {
      usedInternal.add(found.id);
      const wDiff = new Decimal(ext.fineWeightG).minus(found.fineWeightG).toDecimalPlaces(4);
      const aDiff = new Decimal(ext.amountINR).minus(found.amountINR).toDecimalPlaces(2);
      const exact = wDiff.abs().lte(weightToleranceG) && aDiff.abs().lte(amountToleranceINR);
      matches.push({
        externalRow: ext,
        internalMatch: found,
        status: exact ? "MATCHED" : "TOLERANCE_DIFF",
        weightDiffG: wDiff.toFixed(4),
        amountDiffINR: aDiff.toFixed(2),
        reason,
      });
    } else {
      matches.push({
        externalRow: ext,
        internalMatch: null,
        status: "MISSING_IN_ORNAOS",
        weightDiffG: new Decimal(ext.fineWeightG).toFixed(4),
        amountDiffINR: new Decimal(ext.amountINR).toFixed(2),
        reason: "No matching record found in OrnaOS",
      });
    }
  }

  const missingInStatement = internalEntries.filter((i) => !usedInternal.has(i.id)).slice(0, 50);
  const earliestDiff = matches.find((m) => m.status !== "MATCHED") ?? null;

  return NextResponse.json({
    partyType,
    totalExternalRows: rows.length,
    totalInternalRows: internalEntries.length,
    matchedCount: matches.filter((m) => m.status === "MATCHED").length,
    toleranceDiffCount: matches.filter((m) => m.status === "TOLERANCE_DIFF").length,
    missingInOrnaosCount: matches.filter((m) => m.status === "MISSING_IN_ORNAOS").length,
    missingInStatementCount: missingInStatement.length,
    earliestDifference: earliestDiff,
    matches,
    missingInStatement,
  });
}
