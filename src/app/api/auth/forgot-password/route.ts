import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

const requestSchema = z.object({
  action: z.literal("REQUEST_OTP"),
  email: z.string().email(),
});

const resetSchema = z.object({
  action: z.literal("CONFIRM_RESET"),
  email: z.string().email(),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP code"),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));

  if (body?.action === "REQUEST_OTP") {
    const parsed = requestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
    }
    const email = parsed.data.email.trim().toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    const isLocalDev = process.env.NODE_ENV !== "production";

    if (user && user.isActive) {
      const otp = String(randomInt(100000, 999999));
      const otpHash = await bcrypt.hash(otp, 10);
      const expiresAt = new Date(Date.now() + 10 * 60 * 1000);

      await prisma.user.update({
        where: { id: user.id },
        data: { passwordOtpHash: otpHash, passwordOtpExpiresAt: expiresAt },
      });
      await writeAuditLog(prisma, {
        companyId: user.companyId,
        userId: user.id,
        action: "FORGOT_PASSWORD_OTP_REQUESTED",
        entityType: "User",
        entityId: user.id,
        summary: `Forgot-password OTP requested for ${user.email}`,
      });

      if (isLocalDev && !smtpConfigured) {
        return NextResponse.json({
          ok: true,
          message: "Local dev mode (no SMTP configured). Use this 6-digit code (valid 10 min):",
          verificationCode: otp,
        });
      }
    }

    return NextResponse.json({
      ok: true,
      message: smtpConfigured
        ? "If that email is registered, a 6-digit reset OTP has been sent."
        : "Email OTP server is not configured in production yet. Employees: ask your Organization Owner to reset your password in Settings → Users. Owners: contact Platform Superadmin.",
    });
  }

  const parsed = resetSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Enter valid email, 6-digit OTP, and a new password (min 8 chars)." },
      { status: 400 }
    );
  }
  const email = parsed.data.email.trim().toLowerCase();
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !user.passwordOtpHash || !user.passwordOtpExpiresAt || user.passwordOtpExpiresAt < new Date()) {
    return NextResponse.json({ error: "OTP expired or invalid. Please request a new OTP." }, { status: 400 });
  }
  const otpOk = await bcrypt.compare(parsed.data.otp, user.passwordOtpHash);
  if (!otpOk) {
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
    action: "FORGOT_PASSWORD_RESET_COMPLETED",
    entityType: "User",
    entityId: user.id,
    summary: `Password reset via Forgot Password OTP for ${user.email}`,
  });

  return NextResponse.json({ ok: true, message: "Password reset successfully! Sign in with your new password." });
}
