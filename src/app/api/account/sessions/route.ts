import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

export async function GET() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const user = await prisma.user.findUnique({
    where: { id: session.user.id },
    select: { id: true, email: true, role: true, tokenVersion: true, updatedAt: true },
  });
  const recentSecurityLogs = await prisma.auditLog.findMany({
    where: {
      companyId: session.user.companyId,
      userId: session.user.id,
      action: { in: ["SIGN_OUT_ALL_DEVICES", "PASSWORD_CHANGED_WITH_OTP", "FORGOT_PASSWORD_RESET_COMPLETED"] },
    },
    orderBy: { createdAt: "desc" },
    take: 10,
  });

  return NextResponse.json({
    session: {
      userId: user?.id,
      email: user?.email,
      role: user?.role,
      tokenVersion: user?.tokenVersion ?? 0,
      lastSecurityUpdate: user?.updatedAt,
    },
    recentSecurityLogs,
  });
}

export async function POST() {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const updated = await prisma.user.update({
    where: { id: session.user.id },
    data: { tokenVersion: { increment: 1 } },
    select: { tokenVersion: true, email: true },
  });

  await writeAuditLog(prisma, {
    companyId: session.user.companyId,
    userId: session.user.id,
    action: "SIGN_OUT_ALL_DEVICES",
    entityType: "User",
    entityId: session.user.id,
    summary: `Revoked all active sessions for ${updated.email} (tokenVersion=${updated.tokenVersion})`,
  });

  return NextResponse.json({
    ok: true,
    tokenVersion: updated.tokenVersion,
    message: "All active sessions on every device have been signed out immediately.",
  });
}
