import { NextResponse } from "next/server";
import { z } from "zod";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { D } from "@/lib/decimal";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") || session.user.role === "KARIGAR") {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const now = new Date();
  const rows = await prisma.approvalMemo.findMany({
    where: { companyId: session.user.companyId },
    orderBy: { returnDueAt: "asc" },
  });
  return NextResponse.json({
    memos: rows.map((m) => ({
      ...m,
      isOverdue: m.status === "ON_APPROVAL" && m.returnDueAt < now,
    })),
  });
}

const schema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("CREATE_MEMO"),
    partyName: z.string().min(2),
    partyPhone: z.string().min(6),
    partyType: z.enum(["CUSTOMER", "WHOLESALER"]).default("CUSTOMER"),
    itemDescription: z.string().min(2),
    itemCode: z.string().optional(),
    purityLabel: z.string().default("22K (916)"),
    grossWeightG: z.number().positive(),
    estimatedValue: z.number().positive(),
    returnDays: z.number().int().min(1).max(90).default(7),
    notes: z.string().optional(),
  }),
  z.object({
    action: z.literal("UPDATE_STATUS"),
    memoId: z.string().min(1),
    status: z.enum(["RETURNED", "CONVERTED_TO_SALE"]),
  }),
]);

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!hasModuleAccess(session.user, "SHOWROOM") || session.user.role === "KARIGAR") {
    return NextResponse.json({ error: "Showroom access required" }, { status: 403 });
  }
  const parsed = schema.safeParse(await req.json());
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 });

  const companyId = session.user.companyId;
  const d = parsed.data;

  if (d.action === "CREATE_MEMO") {
    const count = await prisma.approvalMemo.count({ where: { companyId } });
    const memoNo = `MEMO-${String(count + 1).padStart(4, "0")}`;
    const returnDueAt = new Date(Date.now() + d.returnDays * 86_400_000);
    const memo = await prisma.approvalMemo.create({
      data: {
        companyId,
        memoNo,
        partyName: d.partyName,
        partyPhone: d.partyPhone,
        partyType: d.partyType,
        itemDescription: d.itemDescription,
        itemCode: d.itemCode || null,
        purityLabel: d.purityLabel,
        grossWeightG: D(d.grossWeightG).toFixed(4),
        estimatedValue: D(d.estimatedValue).toFixed(2),
        returnDueAt,
        notes: d.notes || null,
        createdBy: session.user.name || "Staff",
      },
    });
    return NextResponse.json({ memo });
  }

  const existing = await prisma.approvalMemo.findFirst({ where: { id: d.memoId, companyId } });
  if (!existing) return NextResponse.json({ error: "Memo not found" }, { status: 404 });
  const memo = await prisma.approvalMemo.update({
    where: { id: existing.id },
    data: { status: d.status },
  });
  return NextResponse.json({ memo });
}
