import { createPrivateKey, createPublicKey, randomBytes, sign, type KeyObject } from "node:crypto";
import {
  LICENSE_AI_FEATURES,
  canonicalLicensePayload,
  getLicenseKeyId,
  licensePayloadSchema,
  signedLicenseSchema,
  type LicensePayload,
  type SignedLicense,
} from "@/lib/license";

export class LicenseIssueError extends Error {}

export type LicenseCompanyInput = {
  id: string;
  name: string;
  installationId: string;
  enableShowroom: boolean;
  enableManufacturing: boolean;
  aiEnabled: boolean;
};

// Limits written into every generated licence. Change here if plans differ.
const DEFAULT_MAX_USERS = 25;
const DEFAULT_MAX_BRANCHES = 1;

/**
 * Builds the licence payload from the company's current entitlements.
 * Each call gets a new licenseId and issuedAt, so every licence is unique.
 */
export function buildCompanyLicensePayload(company: LicenseCompanyInput, now: Date = new Date()): LicensePayload {
  if (!company.enableShowroom && !company.enableManufacturing) {
    throw new LicenseIssueError("Enable Showroom or Manufacturing for this company before generating a licence.");
  }

  const edition = company.enableShowroom && company.enableManufacturing
    ? "COMPLETE"
    : company.enableShowroom
      ? "SHOWROOM"
      : "MANUFACTURING";

  const modules: string[] = ["CORE", "INVENTORY", "ACCOUNTS", "REPORTS"];
  if (company.enableShowroom) modules.push("SHOWROOM");
  if (company.enableManufacturing) modules.push("MANUFACTURING", "KARIGAR", "CAD_DESIGN");
  if (company.aiEnabled) modules.push("AI_ASSISTANT", "AI_VOICE", "AI_AUTOMATION", "AI_VISION");

  const stamp = now.toISOString().slice(0, 10).replace(/-/g, "");
  const suffix = randomBytes(4).toString("hex").toUpperCase();

  const payload = {
    version: 1,
    licenseId: `LIC-${stamp}-${suffix}`,
    customerId: company.id,
    companyId: company.id,
    companyName: company.name,
    edition,
    modules,
    aiFeatures: company.aiEnabled ? [...LICENSE_AI_FEATURES] : [],
    maxUsers: DEFAULT_MAX_USERS,
    maxBranches: DEFAULT_MAX_BRANCHES,
    installationId: company.installationId,
    issuedAt: now.toISOString(),
    expiresAt: null,
    maintenanceExpiresAt: null,
  };

  const parsed = licensePayloadSchema.safeParse(payload);
  if (!parsed.success) {
    throw new LicenseIssueError(`Licence data is invalid: ${parsed.error.issues[0]?.message ?? "unknown error"}`);
  }
  return parsed.data;
}

function readPem(name: string): string {
  const value = process.env[name];
  if (!value) throw new LicenseIssueError(`${name} is not configured on the server.`);
  return value.replace(/\\n/g, "\n");
}

/**
 * Signs a payload with the server's private signing key.
 * Refuses to sign unless the key matches ORNAOS_LICENSE_PUBLIC_KEY, so it never issues a licence that installs cannot verify.
 */
export function signCompanyLicense(payload: LicensePayload): SignedLicense {
  let privateKey: KeyObject;
  let installedPublicKey: KeyObject;
  try {
    privateKey = createPrivateKey(readPem("LICENSE_SIGNING_PRIVATE_KEY"));
    installedPublicKey = createPublicKey(readPem("ORNAOS_LICENSE_PUBLIC_KEY"));
  } catch (error) {
    if (error instanceof LicenseIssueError) throw error;
    throw new LicenseIssueError("Licence signing keys on the server could not be read.");
  }

  const keyId = getLicenseKeyId(createPublicKey(privateKey));
  if (keyId !== getLicenseKeyId(installedPublicKey)) {
    throw new LicenseIssueError("The signing key does not match ORNAOS_LICENSE_PUBLIC_KEY. Licences would not install.");
  }

  const signature = sign(null, Buffer.from(canonicalLicensePayload(payload)), privateKey).toString("base64");
  return signedLicenseSchema.parse({ keyId, payload, signature });
}
