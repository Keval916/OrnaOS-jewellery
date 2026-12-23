import { createPrivateKey, createPublicKey, randomUUID, sign } from "node:crypto";
import {
  canonicalLicensePayload,
  getLicenseKeyId,
  LICENSE_AI_FEATURES,
  LICENSE_MODULES,
  licensePayloadSchema,
  signedLicenseSchema,
  type LicensePayload,
} from "@/lib/license";

function loadSigningKey() {
  const privatePem = process.env.ORNAOS_LICENSE_PRIVATE_KEY?.replace(/\\n/g, "\n");
  const publicPem = process.env.ORNAOS_LICENSE_PUBLIC_KEY?.replace(/\\n/g, "\n");
  if (!privatePem || !publicPem) {
    throw new Error("License signing is not configured. Set both ORNAOS_LICENSE_PRIVATE_KEY and ORNAOS_LICENSE_PUBLIC_KEY on the server.");
  }

  const privateKey = createPrivateKey(privatePem);
  const publicKey = createPublicKey(publicPem);
  const derivedPublicKey = createPublicKey(privateKey);
  if (!derivedPublicKey.export({ type: "spki", format: "der" }).equals(publicKey.export({ type: "spki", format: "der" }))) {
    throw new Error("The configured license private key does not match ORNAOS_LICENSE_PUBLIC_KEY.");
  }
  return { privateKey, keyId: getLicenseKeyId(publicKey) };
}

export function assertLicenseSigningConfigured() {
  loadSigningKey();
}

export function issueCompanyLicense(input: {
  companyId: string;
  companyName: string;
  installationId: string;
  edition: "COMBINED" | "SHOWROOM_ONLY" | "MANUFACTURING_ONLY";
  aiEnabled: boolean;
}) {
  const { privateKey, keyId } = loadSigningKey();
  const edition: LicensePayload["edition"] = input.edition === "COMBINED"
    ? "COMPLETE"
    : input.edition === "SHOWROOM_ONLY" ? "SHOWROOM" : "MANUFACTURING";
  const modules = [...LICENSE_MODULES];
  const payload = licensePayloadSchema.parse({
    version: 1,
    licenseId: `LIC-${randomUUID()}`,
    customerId: input.companyId,
    companyId: input.companyId,
    companyName: input.companyName,
    edition,
    modules,
    aiFeatures: input.aiEnabled ? [...LICENSE_AI_FEATURES] : [],
    maxUsers: 100000,
    maxBranches: 10000,
    installationId: input.installationId,
    issuedAt: new Date().toISOString(),
    expiresAt: null,
    maintenanceExpiresAt: null,
  });
  const envelope = {
    keyId,
    payload,
    signature: sign(null, Buffer.from(canonicalLicensePayload(payload)), privateKey).toString("base64"),
  };
  return signedLicenseSchema.parse(envelope);
}
