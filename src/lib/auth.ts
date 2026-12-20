import NextAuth, { type DefaultSession } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import type { UserRole, LanguageCode } from "@prisma/client";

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
    } & DefaultSession["user"];
  }
}

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(4),
});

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

        const user = await prisma.user.findUnique({
          where: { email: parsed.data.email.toLowerCase().trim() },
          include: { company: true },
        });

        if (!user || !user.isActive) return null;
        const ok = await bcrypt.compare(parsed.data.password, user.passwordHash);
        if (!ok) return null;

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
  const [company, dbUser] = await Promise.all([
    prisma.company.findUnique({
      where: { id: session.user.companyId },
      select: {
        name: true,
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
      select: { preferredLanguage: true },
    }),
  ]);
  if (!company) return null;
  return {
    ...session,
    user: {
      ...session.user,
      preferredLanguage: dbUser?.preferredLanguage ?? session.user.preferredLanguage,
      companyName: company.name,
      enableShowroom: company.enableShowroom,
      enableManufacturing: company.enableManufacturing,
      aiEnabled: company.aiEnabled,
    },
    company,
  };
}

export function hasRole(role: UserRole, allowed: UserRole[]): boolean {
  return allowed.includes(role);
}

export type BusinessModule = "SHOWROOM" | "MANUFACTURING";

export function hasModuleAccess(
  user: Pick<NonNullable<Awaited<ReturnType<typeof getActiveSession>>>["user"],
    "enableShowroom" | "canUseShowroom" | "enableManufacturing" | "canUseManufacturing"
  >,
  module: BusinessModule,
): boolean {
  return module === "SHOWROOM"
    ? user.enableShowroom && user.canUseShowroom
    : user.enableManufacturing && user.canUseManufacturing;
}
