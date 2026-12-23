import { createHash, createPublicKey, verify as verifySignature, type KeyObject } from "node:crypto";
import { z } from "zod";

export const LICENSE_MODULES = [
  "CORE",
  "SHOWROOM",
  "MANUFACTURING",
  "KARIGAR",
  "INVENTORY",
  "ACCOUNTS",
  "REPORTS",
  "CAD_DESIGN",
  "AI_ASSISTANT",
  "AI_VOICE",
  "AI_AUTOMATION",
  "AI_VISION",
] as const;

export const LICENSE_AI_FEATURES = [
  "AI_TEXT",
  "AI_VOICE_INPUT",
  "AI_VOICE_OUTPUT",
  "AI_AUTOMATION",
  "AI_VISION",
  "AI_CAD_GENERATION",
  "AI_ADVANCED_ANALYTICS",
] as const;

export type LicenseModule = (typeof LICENSE_MODULES)[number];
export type LicenseAiFeature = (typeof LICENSE_AI_FEATURES)[number];
export type LicenseStatus = "VALID" | "EXPIRED" | "MISSING" | "INVALID" | "DEV_BYPASS" | "PLATFORM" | "MANUAL";

export const licensePayloadSchema = z.object({
  version: z.literal(1),
  licenseId: z.string().min(8).max(128),
  customerId: z.string().min(1).max(128),
  companyId: z.string().min(1),
  companyName: z.string().min(1).max(160),
  edition: z.enum(["SHOWROOM", "MANUFACTURING", "COMPLETE"]),
  modules: z.array(z.enum(LICENSE_MODULES)).min(1),
  aiFeatures: z.array(z.enum(LICENSE_AI_FEATURES)),
  maxUsers: z.number().int().min(1).max(100000),
  maxBranches: z.number().int().min(1).max(10000),
  installationId: z.string().min(1),
  issuedAt: z.string().datetime(),
  expiresAt: z.string().datetime().nullable().optional(),
  maintenanceExpiresAt: z.string().datetime().nullable().optional(),
}).strict().superRefine((payload, context) => {
  if (new Set(payload.modules).size !== payload.modules.length) {
    context.addIssue({ code: "custom", message: "License modules must be unique", path: ["modules"] });
  }
  if (new Set(payload.aiFeatures).size !== payload.aiFeatures.length) {
    context.addIssue({ code: "custom", message: "AI features must be unique", path: ["aiFeatures"] });
  }
  const requiredModules = payload.edition === "SHOWROOM"
    ? ["CORE", "SHOWROOM"]
    : payload.edition === "MANUFACTURING"
      ? ["CORE", "MANUFACTURING"]
      : ["CORE", "SHOWROOM", "MANUFACTURING"];
  if (requiredModules.some((module) => !payload.modules.includes(module as LicenseModule))) {
    context.addIssue({ code: "custom", message: "Edition does not include its required modules", path: ["modules"] });
  }
});

export const signedLicenseSchema = z.object({
  keyId: z.string().min(8).max(128),
  payload: licensePayloadSchema,
  signature: z.string().min(80).max(256),
}).strict();

export type LicensePayload = z.infer<typeof licensePayloadSchema>;
export type SignedLicense = z.infer<typeof signedLicenseSchema>;

export function canonicalLicensePayload(payload: LicensePayload): string {
  return JSON.stringify(Object.fromEntries(Object.entries(payload).sort(([left], [right]) => left.localeCompare(right))));
}

export function getLicenseKeyId(publicKey: KeyObject): string {
  const der = publicKey.export({ type: "spki", format: "der" });
  return createHash("sha256").update(der).digest("hex").slice(0, 24);
}

function configuredPublicKey() {
  const value = process.env.ORNAOS_LICENSE_PUBLIC_KEY;
  if (!value) return null;
  try {
    return createPublicKey(value.replace(/\\n/g, "\n"));
  } catch {
    return null;
  }
}

export type LicenseVerification = {
  status: LicenseStatus;
  modules: LicenseModule[];
  aiFeatures: LicenseAiFeature[];
  maxUsers: number | null;
  maxBranches: number | null;
  payload: LicensePayload | null;
};

export function verifyCompanyLicense(
  value: unknown,
  company: { id: string; name: string; installationId: string },
  now = new Date(),
): LicenseVerification {
  const parsed = signedLicenseSchema.safeParse(value);
  if (!parsed.success) return { status: "INVALID", modules: [], aiFeatures: [], maxUsers: null, maxBranches: null, payload: null };

  const license = parsed.data;
  const payload = license.payload;
  if (
    payload.companyId !== company.id ||
    payload.companyName !== company.name ||
    payload.installationId !== company.installationId ||
    new Date(payload.issuedAt).getTime() > now.getTime() + 5 * 60 * 1000
  ) {
    return { status: "INVALID", modules: [], aiFeatures: [], maxUsers: null, maxBranches: null, payload: null };
  }

  const publicKey = configuredPublicKey();
  if (!publicKey || getLicenseKeyId(publicKey) !== license.keyId) {
    return { status: "INVALID", modules: [], aiFeatures: [], maxUsers: null, maxBranches: null, payload: null };
  }

  let validSignature = false;
  try {
    validSignature = verifySignature(
      null,
      Buffer.from(canonicalLicensePayload(payload)),
      publicKey,
      Buffer.from(license.signature, "base64"),
    );
  } catch {
    validSignature = false;
  }
  if (!validSignature) return { status: "INVALID", modules: [], aiFeatures: [], maxUsers: null, maxBranches: null, payload: null };

  if (payload.expiresAt && new Date(payload.expiresAt).getTime() <= now.getTime()) {
    return {
      status: "EXPIRED",
      modules: ["CORE", "REPORTS"],
      aiFeatures: [],
      maxUsers: payload.maxUsers,
      maxBranches: payload.maxBranches,
      payload,
    };
  }

  return {
    status: "VALID",
    modules: payload.modules,
    aiFeatures: payload.aiFeatures,
    maxUsers: payload.maxUsers,
    maxBranches: payload.maxBranches,
    payload,
  };
}

/**
 * Decides what a company may use.
 * 1. Superadmin-granted menus (manual) apply when set. No licence key is needed.
 * 2. Otherwise a valid signed licence, if one is installed.
 * 3. Otherwise nothing (development only: full access).
 */
export function resolveCompanyLicense(
  value: unknown,
  company: { id: string; name: string; installationId: string },
  manual?: { modules: readonly string[]; aiFeatures: readonly string[] },
): LicenseVerification {
  const grantedModules = (manual?.modules ?? []).filter((m): m is LicenseModule => (LICENSE_MODULES as readonly string[]).includes(m));
  const grantedAi = (manual?.aiFeatures ?? []).filter((f): f is LicenseAiFeature => (LICENSE_AI_FEATURES as readonly string[]).includes(f));
  if (grantedModules.length > 0 || grantedAi.length > 0) {
    return {
      status: "MANUAL",
      modules: grantedModules,
      aiFeatures: grantedAi,
      maxUsers: null,
      maxBranches: null,
      payload: null,
    };
  }

  if (value == null && process.env.NODE_ENV !== "production") {
    return {
      status: "DEV_BYPASS",
      modules: [...LICENSE_MODULES],
      aiFeatures: [...LICENSE_AI_FEATURES],
      maxUsers: null,
      maxBranches: null,
      payload: null,
    };
  }
  if (value == null) return { status: "MISSING", modules: [], aiFeatures: [], maxUsers: null, maxBranches: null, payload: null };
  return verifyCompanyLicense(value, company);
}
