import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { createHmac } from "node:crypto";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { UserRole, LanguageCode } from "@prisma/client";
import { resolvePermissions } from "@/lib/permissions";
import {
  resolveCompanyLicense,
  type LicenseAiFeature,
  type LicenseModule,
  type LicenseStatus,
} from "@/lib/license";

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
      canApproveSensitive: boolean;
      enableShowroom: boolean;
      enableManufacturing: boolean;
      aiEnabled: boolean;
      licensedModules?: LicenseModule[];
      licensedAiFeatures?: LicenseAiFeature[];
      licenseStatus?: LicenseStatus;
      licenseMaxUsers?: number | null;
      licenseMaxBranches?: number | null;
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
        preferredLanguage: true,
        role: true,
        isActive: true,
        companyId: true,
        canUseShowroom: true,
        canUseManufacturing: true,
        canApproveSensitive: true,
        grantedPermissions: true,
        deniedPermissions: true,
        customRole: { select: { permissions: true } },
      },
    }),
    prisma.licenseRecord.findUnique({ where: { companyId: session.user.companyId } }),
  ]);
  if (!company) return null;
  // Role and permission changes by the owner apply on the next request, and
  // deactivated users lose access immediately instead of when their JWT expires.
  if (!dbUser || !dbUser.isActive || dbUser.companyId !== company.id) return null;
  const permissions = resolvePermissions({
    role: dbUser.role,
    customRolePermissions: dbUser.customRole?.permissions ?? null,
    grantedPermissions: dbUser.grantedPermissions,
    deniedPermissions: dbUser.deniedPermissions,
    canUseShowroom: dbUser.canUseShowroom,
    canUseManufacturing: dbUser.canUseManufacturing,
  });
  const licenseEnvelope = licenseRecord
    ? { keyId: licenseRecord.keyId, payload: licenseRecord.payload, signature: licenseRecord.signature }
    : null;
  const license = resolveCompanyLicense(licenseEnvelope, {
    id: company.id,
    name: company.name,
    installationId: company.installationId,
  });
  return {
    ...session,
    permissions,
    user: {
      ...session.user,
      role: dbUser.role,
      canUseShowroom: dbUser.canUseShowroom,
      canUseManufacturing: dbUser.canUseManufacturing,
      canApproveSensitive: dbUser.canApproveSensitive,
      preferredLanguage: dbUser.preferredLanguage ?? session.user.preferredLanguage,
      companyName: company.name,
      enableShowroom: company.enableShowroom,
      enableManufacturing: company.enableManufacturing,
      aiEnabled: company.aiEnabled,
      licensedModules: license.modules,
      licensedAiFeatures: license.aiFeatures,
      licenseStatus: license.status,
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
  enableShowroom: boolean;
  canUseShowroom: boolean;
  enableManufacturing: boolean;
  canUseManufacturing: boolean;
  licensedModules?: readonly LicenseModule[];
  licenseStatus?: LicenseStatus;
};

export function hasModuleAccess(user: ModuleAccessUser, module: LicenseModule): boolean {
  const licenseAllows = user.licenseStatus === "DEV_BYPASS" || user.licensedModules?.includes(module) === true;
  if (!licenseAllows) return false;
  if (module === "SHOWROOM") return user.enableShowroom && user.canUseShowroom;
  if (module === "MANUFACTURING" || module === "KARIGAR") {
    return user.enableManufacturing && user.canUseManufacturing;
  }
  return true;
}

export function hasAiFeatureAccess(user: ModuleAccessUser & { aiEnabled: boolean; licensedAiFeatures?: readonly LicenseAiFeature[] }, feature: LicenseAiFeature) {
  return user.aiEnabled && (user.licenseStatus === "DEV_BYPASS" || user.licensedAiFeatures?.includes(feature) === true);
}
