import NextAuth, { CredentialsSignin, type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { UserRole, LanguageCode } from "@prisma/client";
import {
  LICENSE_AI_FEATURES,
  LICENSE_MODULES,
  resolveCompanyLicense,
  type LicenseAiFeature,
  type LicenseModule,
  type LicenseStatus,
} from "@/lib/license";
import { isCompanyAccessBlocked } from "@/lib/trial";

declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      companyId: string;
      companyName: string;
      role: UserRole;
      preferredLanguage: LanguageCode;
      canUseShowroom: boolean;
      canUseManufacturing: boolean;
      canUseCadDesign?: boolean;
      allowedTabs?: string[];
      canApproveSensitive: boolean;
      enableShowroom: boolean;
      enableManufacturing: boolean;
      aiEnabled: boolean;
      enableTally?: boolean;
      region?: "IN" | "AE";
      currency?: "INR" | "AED";
      taxLabel?: string;
      licensedModules?: LicenseModule[];
      licensedAiFeatures?: LicenseAiFeature[];
      licenseStatus?: LicenseStatus;
      licenseMaxUsers?: number | null;
      licenseMaxBranches?: number | null;
      tokenVersion?: number;
    } & DefaultSession["user"];
  }
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

const LOGIN_ATTEMPT_LIMIT = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCK_MS = 15 * 60 * 1000;

class TrialExpiredError extends CredentialsSignin {
  code = "TRIAL_EXPIRED";
}

class AccountSuspendedError extends CredentialsSignin {
  code = "ACCOUNT_SUSPENDED";
}

function getLoginThrottleKey(email: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is required for login throttling");
  return createHmac("sha256", secret).update(email).digest("hex");
}

async function isLoginLocked(emailKey: string, now: Date): Promise<boolean> {
  const state = await prisma.loginThrottle.findUnique({ where: { emailKey } });
  if (!state) return false;
  if (state.lockedUntil && state.lockedUntil > now) return true;

  const windowExpired = now.getTime() - state.windowStartedAt.getTime() >= LOGIN_WINDOW_MS;
  const lockExpired = Boolean(state.lockedUntil && state.lockedUntil <= now);
  if (windowExpired || lockExpired) {
    await prisma.loginThrottle.update({
      where: { emailKey },
      data: { attemptCount: 0, windowStartedAt: now, lockedUntil: null, lastAttemptAt: now },
    });
    return false;
  }
  return state.attemptCount >= LOGIN_ATTEMPT_LIMIT;
}

async function recordFailedLogin(emailKey: string, now: Date) {
  await prisma.$transaction(
    async (tx) => {
      const state = await tx.loginThrottle.findUnique({ where: { emailKey } });
      if (!state) {
        await tx.loginThrottle.create({
          data: { emailKey, windowStartedAt: now, attemptCount: 1, lastAttemptAt: now },
        });
        return;
      }

      const windowExpired = now.getTime() - state.windowStartedAt.getTime() >= LOGIN_WINDOW_MS;
      const lockExpired = Boolean(state.lockedUntil && state.lockedUntil <= now);
      if (windowExpired || lockExpired) {
        await tx.loginThrottle.update({
          where: { emailKey },
          data: { windowStartedAt: now, attemptCount: 1, lockedUntil: null, lastAttemptAt: now },
        });
        return;
      }

      const attemptCount = state.attemptCount + 1;
      await tx.loginThrottle.update({
        where: { emailKey },
        data: {
          attemptCount,
          lastAttemptAt: now,
          lockedUntil: attemptCount >= LOGIN_ATTEMPT_LIMIT ? new Date(now.getTime() + LOGIN_LOCK_MS) : null,
        },
      });
    },
    { isolationLevel: "Serializable" },
  );
}

export const { handlers, signIn, signOut, auth } = NextAuth({
  session: { strategy: "jwt" },
  pages: {
    signIn: "/login",
  },
  providers: [
    Credentials({
      name: "OrnaOS Credentials",
      credentials: {
        email: { label: "Email", type: "email" },
        password: { label: "Password", type: "password" },
      },
      async authorize(credentials) {
        const parsed = loginSchema.safeParse(credentials);
        if (!parsed.success) return null;

        const email = parsed.data.email.toLowerCase().trim();
        const now = new Date();
        const emailKey = getLoginThrottleKey(email);
        if (await isLoginLocked(emailKey, now)) return null;

        const user = await prisma.user.findUnique({
          where: { email },
          include: { company: true },
        });

        const ok = user && user.isActive && (await bcrypt.compare(parsed.data.password, user.passwordHash));
        if (!ok) {
          await recordFailedLogin(emailKey, now);
          return null;
        }
        // High-security server-side trial expiry & suspension lock
        const access = isCompanyAccessBlocked(user.company, user.role, now);
        if (access.blocked) {
          // Force-invalidate any lingering sessions on all devices without touching customer data
          await prisma.user.updateMany({
            where: { companyId: user.companyId, role: { not: "SUPERADMIN" } },
            data: { tokenVersion: { increment: 1 } },
          });
          if (access.state === "TRIAL_EXPIRED") throw new TrialExpiredError();
          throw new AccountSuspendedError();
        }
        await prisma.loginThrottle.deleteMany({ where: { emailKey } });

        return {
          id: user.id,
          name: user.name,
          email: user.email,
          companyId: user.companyId,
          companyName: user.company.name,
          role: user.role,
          preferredLanguage: user.preferredLanguage,
          canUseShowroom: user.canUseShowroom,
          canUseManufacturing: user.canUseManufacturing,
          canApproveSensitive: user.canApproveSensitive,
          enableShowroom: user.company.enableShowroom,
          enableManufacturing: user.company.enableManufacturing,
          aiEnabled: user.company.aiEnabled,
          tokenVersion: user.tokenVersion ?? 0,
        } as never;
      },
    }),
  ],
  callbacks: {
    async jwt({ token, user, trigger }) {
      if (user) {
        const u = user as unknown as Record<string, unknown>;
        token.id = u.id;
        token.companyId = u.companyId;
        token.companyName = u.companyName;
        token.role = u.role;
        token.preferredLanguage = u.preferredLanguage;
        token.canUseShowroom = u.canUseShowroom;
        token.canUseManufacturing = u.canUseManufacturing;
        token.canApproveSensitive = u.canApproveSensitive;
        token.enableShowroom = u.enableShowroom;
        token.enableManufacturing = u.enableManufacturing;
        token.aiEnabled = u.aiEnabled;
        token.tokenVersion = typeof u.tokenVersion === "number" ? u.tokenVersion : 0;
      }
      if (trigger === "update" && token.id) {
        const dbUser = await prisma.user.findUnique({
          where: { id: String(token.id) },
          include: { company: true },
        });
        if (dbUser) {
          token.companyName = dbUser.company.name;
          token.role = dbUser.role;
          token.preferredLanguage = dbUser.preferredLanguage;
          token.canUseShowroom = dbUser.canUseShowroom;
          token.canUseManufacturing = dbUser.canUseManufacturing;
          token.canApproveSensitive = dbUser.canApproveSensitive;
          token.enableShowroom = dbUser.company.enableShowroom;
          token.enableManufacturing = dbUser.company.enableManufacturing;
          token.aiEnabled = dbUser.company.aiEnabled;
          token.tokenVersion = dbUser.tokenVersion ?? 0;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user && token.id) {
        session.user.id = String(token.id);
        session.user.companyId = String(token.companyId);
        session.user.companyName = String(token.companyName);
        session.user.role = token.role as UserRole;
        session.user.preferredLanguage = token.preferredLanguage as LanguageCode;
        session.user.canUseShowroom = Boolean(token.canUseShowroom);
        session.user.canUseManufacturing = Boolean(token.canUseManufacturing);
        session.user.canApproveSensitive = Boolean(token.canApproveSensitive);
        session.user.enableShowroom = Boolean(token.enableShowroom);
        session.user.enableManufacturing = Boolean(token.enableManufacturing);
        session.user.aiEnabled = Boolean(token.aiEnabled);
        session.user.tokenVersion = typeof token.tokenVersion === "number" ? token.tokenVersion : 0;
      }
      return session;
    },
  },
});

export async function getActiveSession() {
  const session = await auth();
  if (!session?.user?.companyId) return null;
  // Refresh company flags live from DB so module toggles apply immediately
  const [company, dbUser, licenseRecord] = await Promise.all([
    prisma.company.findUnique({
      where: { id: session.user.companyId },
      select: {
        id: true,
        name: true,
        installationId: true,
        enableShowroom: true,
        enableManufacturing: true,
        aiEnabled: true,
        enableTally: true,
        region: true,
        currency: true,
        taxLabel: true,
        accountStatus: true,
        isTrial: true,
        trialUsed: true,
        trialStartedAt: true,
        trialEndsAt: true,
        suspendedReason: true,
        primaryColor: true,
        accentColor: true,
        tagline: true,
        gstNumber: true,
        defaultGstPct: true,
        varianceTolerancePct: true,
      },
    }),
    prisma.user.findUnique({
      where: { id: session.user.id },
      select: {
        isActive: true,
        tokenVersion: true,
        preferredLanguage: true,
        role: true,
        canUseShowroom: true,
        canUseManufacturing: true,
        canUseCadDesign: true,
        allowedTabs: true,
        canApproveSensitive: true,
      },
    }),
    prisma.licenseRecord.findUnique({ where: { companyId: session.user.companyId } }),
  ]);
  if (!company || !dbUser || !dbUser.isActive) return null;
  // Auto-logout any active session the instant a 15-day free trial expires or account is suspended
  // Customer data remains 100% intact in PostgreSQL until Superadmin reactivates the account.
  const accessCheck = isCompanyAccessBlocked(company, dbUser.role);
  if (accessCheck.blocked) {
    return null;
  }
  // Enforce "Sign out all devices": reject stale tokens whose version < DB tokenVersion
  const sessionTokenVersion = (session.user as { tokenVersion?: number }).tokenVersion ?? 0;
  if (sessionTokenVersion < dbUser.tokenVersion) return null;
  const licenseEnvelope = licenseRecord
    ? { keyId: licenseRecord.keyId, payload: licenseRecord.payload, signature: licenseRecord.signature }
    : null;
  // Platform Superadmin accounts run without a licence key.
  // Cloud customer accounts managed directly via Superadmin toggles (ACTIVE / TRIAL) also honor live Company flags.
  const isOwnerManaged = dbUser.role === "OWNER";
  const license = dbUser.role === "SUPERADMIN"
    ? {
        status: "PLATFORM" as const,
        modules: [...LICENSE_MODULES],
        aiFeatures: [...LICENSE_AI_FEATURES],
        maxUsers: null,
        maxBranches: null,
        payload: null,
      }
    : resolveCompanyLicense(licenseEnvelope, {
        id: company.id,
        name: company.name,
        installationId: company.installationId,
      });
  // Ensure Superadmin live module toggles ALWAYS apply to the company Owner immediately
  const effectiveCanShowroom = isOwnerManaged ? company.enableShowroom : (dbUser?.canUseShowroom ?? session.user.canUseShowroom);
  const effectiveCanMfg = isOwnerManaged ? company.enableManufacturing : (dbUser?.canUseManufacturing ?? session.user.canUseManufacturing);
  const effectiveCanCad = isOwnerManaged ? company.enableManufacturing : (dbUser?.canUseCadDesign ?? false);
  const effectiveModules = new Set<LicenseModule>(license.modules);
  if (company.enableShowroom) effectiveModules.add("SHOWROOM");
  if (company.enableManufacturing) {
    effectiveModules.add("MANUFACTURING");
    effectiveModules.add("KARIGAR");
    effectiveModules.add("CAD_DESIGN");
  }
  if (company.aiEnabled) {
    effectiveModules.add("AI_ASSISTANT");
    effectiveModules.add("AI_VOICE");
    effectiveModules.add("AI_AUTOMATION");
    effectiveModules.add("AI_VISION");
  }
  effectiveModules.add("CORE");
  effectiveModules.add("REPORTS");
  effectiveModules.add("ACCOUNTS");
  effectiveModules.add("INVENTORY");
  const effectiveAiFeatures = company.aiEnabled
    ? [...LICENSE_AI_FEATURES]
    : license.aiFeatures;
  return {
    ...session,
    user: {
      ...session.user,
      preferredLanguage: dbUser?.preferredLanguage ?? session.user.preferredLanguage,
      role: dbUser?.role ?? session.user.role,
      canUseShowroom: effectiveCanShowroom,
      canUseManufacturing: effectiveCanMfg,
      canUseCadDesign: effectiveCanCad,
      allowedTabs: dbUser?.allowedTabs ?? [],
      canApproveSensitive: dbUser?.canApproveSensitive ?? session.user.canApproveSensitive,
      companyName: company.name,
      enableShowroom: company.enableShowroom,
      enableManufacturing: company.enableManufacturing,
      aiEnabled: company.aiEnabled,
      enableTally: company.enableTally,
      region: (company.region === "AE" ? "AE" : "IN") as "IN" | "AE",
      currency: (company.currency === "AED" ? "AED" : "INR") as "INR" | "AED",
      taxLabel: company.taxLabel || (company.region === "AE" ? "VAT" : "GST"),
      licensedModules: Array.from(effectiveModules),
      licensedAiFeatures: effectiveAiFeatures,
      licenseStatus: license.status === "MISSING" ? "PLATFORM" : license.status,
      licenseMaxUsers: license.maxUsers,
      licenseMaxBranches: license.maxBranches,
    },
    company,
  };
}

export function hasRole(role: UserRole, allowed: UserRole[]): boolean {
  return allowed.includes(role);
}

type ModuleAccessUser = {
  role?: UserRole;
  enableShowroom: boolean;
  canUseShowroom: boolean;
  enableManufacturing: boolean;
  canUseManufacturing: boolean;
  licensedModules?: readonly LicenseModule[];
  licenseStatus?: LicenseStatus;
};

export function hasModuleAccess(user: ModuleAccessUser, module: LicenseModule): boolean {
  if (user.role === "SUPERADMIN") return true;
  if (module === "SHOWROOM") return user.enableShowroom && user.canUseShowroom;
  if (module === "MANUFACTURING" || module === "KARIGAR") {
    return user.enableManufacturing && user.canUseManufacturing;
  }
  const licenseAllows = user.licenseStatus === "DEV_BYPASS" || user.licenseStatus === "PLATFORM" || user.licensedModules?.includes(module) === true;
  return licenseAllows;
}

/**
 * Tally books are switched on per company by the Platform Superadmin only.
 * The company owner cannot turn them on. Only owners, accountants and the superadmin can open them.
 */
export function hasTallyAccess(user: { role: UserRole; enableTally?: boolean }): boolean {
  if (user.enableTally !== true) return false;
  return user.role === "OWNER" || user.role === "ACCOUNTANT" || user.role === "SUPERADMIN";
}

export function hasAiFeatureAccess(user: ModuleAccessUser & { aiEnabled: boolean; licensedAiFeatures?: readonly LicenseAiFeature[] }, feature: LicenseAiFeature) {
  if (user.role === "SUPERADMIN") return true;
  if (!user.aiEnabled) return false;
  return (
    user.licenseStatus === "DEV_BYPASS" ||
    user.licenseStatus === "PLATFORM" ||
    user.licensedAiFeatures?.includes(feature) === true
  );
}
