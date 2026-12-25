import { NextResponse } from "next/server";
import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { getActiveSession } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { writeAuditLog } from "@/lib/ledger";

const otpAttemptTracker = new Map<string, { count: number; lockedUntil: number }>();
const otpRequestTracker = new Map<string, { count: number; windowStart: number }>();
const MAX_OTP_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const REQUEST_LIMIT = 3;
const REQUEST_WINDOW_MS = 10 * 60 * 1000;

const requestOtpSchema = z.object({
  action: z.literal("REQUEST_OTP"),
  currentPassword: z.string().min(4).max(128),
});

const confirmSchema = z.object({
  action: z.literal("CONFIRM_CHANGE"),
  currentPassword: z.string().min(4).max(128),
  otp: z.string().regex(/^\d{6}$/, "Enter the 6-digit OTP code"),
  newPassword: z.string().min(8).max(128),
});

export async function POST(req: Request) {
  const session = await getActiveSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json();
  const user = await prisma.user.findUnique({ where: { id: session.user.id } });
  if (!user || !user.isActive) return NextResponse.json({ error: "Account not found" }, { status: 404 });

  if (body?.action === "REQUEST_OTP") {
    const parsed = requestOtpSchema.safeParse(body);
    if (!parsed.success) return NextResponse.json({ error: "Enter your current password." }, { status: 400 });

    const now = Date.now();
    const reqState = otpRequestTracker.get(user.id);
    if (reqState && now - reqState.windowStart < REQUEST_WINDOW_MS && reqState.count >= REQUEST_LIMIT) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait 10 minutes before requesting another code." },
        { status: 429 }
      );
    }

    const valid = await bcrypt.compare(parsed.data.currentPassword, user.passwordHash);
    if (!valid) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }

    const otp = String(randomInt(100000, 999999));
    const otpHash = await bcrypt.hash(otp, 10);
    const expiresAt = new Date(now + 10 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordOtpHash: otpHash, passwordOtpExpiresAt: expiresAt },
    });
    otpAttemptTracker.delete(user.id);
    otpRequestTracker.set(user.id, {
      count: reqState && now - reqState.windowStart < REQUEST_WINDOW_MS ? reqState.count + 1 : 1,
      windowStart: reqState && now - reqState.windowStart < REQUEST_WINDOW_MS ? reqState.windowStart : now,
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

  const now = Date.now();
  const attempt = otpAttemptTracker.get(user.id);
  if (attempt && attempt.lockedUntil > now) {
    return NextResponse.json(
      { error: "Too many incorrect OTP attempts. Request a new code after 15 minutes." },
      { status: 429 }
    );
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
    const nextCount = (attempt?.count ?? 0) + 1;
    if (nextCount >= MAX_OTP_ATTEMPTS) {
      otpAttemptTracker.set(user.id, { count: nextCount, lockedUntil: now + LOCK_MS });
      await prisma.user.update({
        where: { id: user.id },
        data: { passwordOtpHash: null, passwordOtpExpiresAt: null },
      });
      return NextResponse.json(
        { error: "Too many wrong OTP guesses. This code has been invalidated — please wait 15 minutes and request a new one." },
        { status: 429 }
      );
    }
    otpAttemptTracker.set(user.id, { count: nextCount, lockedUntil: 0 });
    return NextResponse.json(
      { error: `Invalid 6-digit OTP code (${MAX_OTP_ATTEMPTS - nextCount} attempts remaining).` },
      { status: 400 }
    );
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
  otpAttemptTracker.delete(user.id);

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
