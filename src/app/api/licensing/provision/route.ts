import { NextResponse } from "next/server";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { computeTrialExpiry } from "@/lib/trial";
import { writeAuditLog } from "@/lib/ledger";

const provisionSchema = z.object({
  companyName: z.string().trim().min(2).max(160),
  city: z.string().trim().max(80).optional(),
  phone: z.string().trim().max(30).optional(),
  ownerName: z.string().trim().min(2).max(120),
  ownerEmail: z.string().trim().email(),
  planId: z.enum(["retail", "factory", "complete"]).default("complete"),
  region: z.enum(["IN", "AE"]).default("IN"),
  mode: z.enum(["PAID", "TRIAL_15D"]).default("PAID"),
  paymentRef: z.string().trim().max(120).optional(),
});

function verifyProvisionSecret(req: Request): boolean {
  const configured = process.env.ORNAOS_PROVISION_SECRET || "";
  const supplied = req.headers.get("x-ornaos-provision-secret") || "";
  if (!configured || configured.length < 16 || !supplied) return false;
  const a = createHash("sha256").update(configured).digest();
  const b = createHash("sha256").update(supplied).digest();
  return timingSafeEqual(a, b);
}

function generateTempPassword(): string {
  // 12-char readable strong password (mixed case + digits + symbol)
  const raw = randomBytes(9).toString("base64url");
  return `Orna@${raw}`;
}

function modulesForPlan(planId: "retail" | "factory" | "complete") {
  if (planId === "retail") {
    return { enableShowroom: true, enableManufacturing: false, aiEnabled: true, enableTally: false };
  }
  if (planId === "factory") {
    return { enableShowroom: false, enableManufacturing: true, aiEnabled: true, enableTally: false };
  }
  return { enableShowroom: true, enableManufacturing: true, aiEnabled: true, enableTally: true };
}

/**
 * Server-to-server provisioning webhook called by Nexovio Website
 * AFTER Razorpay/Stripe payment signature verification (or 15-day free trial request).
 * Creates the isolated Company + Owner login with exact purchased modules & region.
 */
export async function POST(req: Request) {
  if (!verifyProvisionSecret(req)) {
    return NextResponse.json({ error: "Forbidden: invalid provisioning secret" }, { status: 403 });
  }

  const parsed = provisionSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid provisioning payload", details: parsed.error.flatten() }, { status: 400 });
  }

  const d = parsed.data;
  const email = d.ownerEmail.toLowerCase();
  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true, companyId: true } });
  if (existingUser) {
    return NextResponse.json(
      { error: `An OrnaOS account already exists for ${email}. Please contact support to upgrade or reset your license.` },
      { status: 409 }
    );
  }

  const mods = modulesForPlan(d.planId);
  const isUae = d.region === "AE";
  const isTrial = d.mode === "TRIAL_15D";
  const now = new Date();
  const trialEndsAt = isTrial ? computeTrialExpiry(now) : null;
  const tempPassword = generateTempPassword();
  const passwordHash = await bcrypt.hash(tempPassword, 12);

  const created = await prisma.$transaction(async (tx) => {
    const company = await tx.company.create({
      data: {
        name: d.companyName,
        city: d.city || null,
        phone: d.phone || null,
        enableShowroom: mods.enableShowroom,
        enableManufacturing: mods.enableManufacturing,
        aiEnabled: mods.aiEnabled,
        enableTally: mods.enableTally,
        region: isUae ? "AE" : "IN",
        currency: isUae ? "AED" : "INR",
        taxLabel: isUae ? "VAT" : "GST",
        defaultGstPct: isUae ? "5.0000" : "3.0000",
        enableUaeCompliance: isUae,
        accountStatus: isTrial ? "TRIAL" : "ACTIVE",
        isTrial,
        trialUsed: isTrial,
        trialStartedAt: isTrial ? now : null,
        trialEndsAt,
      },
      select: {
        id: true,
        installationId: true,
        name: true,
        region: true,
        currency: true,
        accountStatus: true,
        trialEndsAt: true,
      },
    });

    const owner = await tx.user.create({
      data: {
        companyId: company.id,
        name: d.ownerName,
        email,
        passwordHash,
        role: "OWNER",
        canUseShowroom: mods.enableShowroom,
        canUseManufacturing: mods.enableManufacturing,
        canUseCadDesign: mods.enableManufacturing,
        canApproveSensitive: true,
        isActive: true,
      },
      select: { id: true, email: true, name: true },
    });

    await writeAuditLog(tx, {
      companyId: company.id,
      userId: owner.id,
      action: isTrial ? "NEXOVIO_PROVISION_TRIAL_15D" : "NEXOVIO_PROVISION_PAID",
      entityType: "Company",
      entityId: company.id,
      summary: isTrial
        ? `Provisioned 15-day free trial (${d.planId}, ${d.region}) via Nexovio website`
        : `Provisioned PAID license (${d.planId}, ${d.region}, ref: ${d.paymentRef || "n/a"}) via Nexovio website`,
    });

    return { company, owner };
  });

  const appBase = process.env.NEXT_PUBLIC_APP_URL || "https://orna-os-jewellery.vercel.app";

  return NextResponse.json(
    {
      ok: true,
      companyId: created.company.id,
      installationId: created.company.installationId,
      companyName: created.company.name,
      ownerEmail: created.owner.email,
      tempPassword,
      loginUrl: `${appBase.replace(/\/$/, "")}/login`,
      planId: d.planId,
      region: created.company.region,
      currency: created.company.currency,
      modules: mods,
      accountStatus: created.company.accountStatus,
      trialEndsAt: created.company.trialEndsAt,
    },
    { status: 201 }
  );
}
