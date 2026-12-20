import { NextResponse } from "next/server";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!["OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role)) {
    return NextResponse.json({ error: "Financial and audit records require an authorized role" }, { status: 403 });
  }
  if (!hasModuleAccess(session.user, "ACCOUNTS")) {
    return NextResponse.json({ error: "Accounts module is not licensed for this installation" }, { status: 403 });
  }

  const companyId = session.user.companyId;
  const [metalLedger, financialLedger, auditLogs] = await Promise.all([
    prisma.metalLedgerEntry.findMany({
      where: { companyId },
      include: { karigar: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.financialLedgerEntry.findMany({
      where: { companyId },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.auditLog.findMany({
      where: { companyId },
      include: { user: { select: { name: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);

  return NextResponse.json({ metalLedger, financialLedger, auditLogs });
}
