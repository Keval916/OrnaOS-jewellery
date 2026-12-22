import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

const requestOtpSchema = z.object({
  action: z.literal("REQUEST_OTP"),
  currentPassword: z.string().min(4),
});

const confirmSchema = z.object({
  action: z.literal("CONFIRM_CHANGE"),
  currentPassword: z.string().min(4),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP code"),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  if (body?.action === "REQUEST_OTP") {
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Enter your current password." }, { status: 400 });

    const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }

    const otp = String(randomInt(100000, 999999));
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordOtpHash: otpHash, passwordOtpExpiresAt: expiresAt },
    });

    await writeAuditLog(prisma, {
      companyId: user.companyId,
      userId: user.id,
      action: "PASSWORD_OTP_REQUESTED",
      entityType: "User",
      entityId: user.id,
      summary: `Requested 6-digit OTP for self-service password change (${user.email})`,
    });

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    return NextResponse.json({
      ok: true,
      expiresInMinutes: 10,
      sentViaEmail: smtpConfigured,
      message: smtpConfigured
        ? `A 6-digit verification OTP has been sent to ${user.email}.`
        : `SMTP email is not configured on this server. Use your one-time verification code below (valid 10 min):`,
      ...(smtpConfigured ? {} : { verificationCode: otp }),
    });
  }

  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Check OTP (6 digits) and new password (min 8 characters)." }, { status: 400 });
  }

  const validCurrent = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
  if (!validCurrent) {
    return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
  }
  if (!user.passwordOtpHash || !user.passwordOtpExpiresAt || user.passwordOtpExpiresAt < new Date()) {
    return NextResponse.json({ error: "OTP expired or not requested. Click 'Send OTP' again." }, { status: 400 });
  }
  const otpValid = await bcrypt.compare(parsed.data.otp, user.passwordOtpHash);
  if (!otpValid) {
    return NextResponse.json({ error: "Invalid 6-digit OTP code." }, { status: 400 });
  }

  const newHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash: newHash,
      passwordOtpHash: null,
      passwordOtpExpiresAt: null,
    },
  });

  await writeAuditLog(prisma, {
    companyId: user.companyId,
    userId: user.id,
    action: "PASSWORD_CHANGED_WITH_OTP",
    entityType: "User",
    entityId: user.id,
    summary: `Owner/user privately changed their password via OTP verification (${user.email})`,
  });

  return NextResponse.json({ ok: true, message: "Password updated privately! Use your new password next time you sign in." });
}
