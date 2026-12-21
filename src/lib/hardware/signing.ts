import { createHash, createHmac, timingSafeEqual } from "node:crypto";

/**
 * Verifies readings signed by the desktop bridge (electron/hardware/signing.cjs).
 * The canonical string here MUST match signing.cjs exactly.
 */
export interface SignedReadingBody {
  deviceId: string;
  grossG: string;
  unit: string;
  stable: boolean;
  measuredAt: string;
  nonce: string;
  raw: string;
}

export function canonicalReading(r: SignedReadingBody, rawHash: string): string {
  return ["v1", r.deviceId, r.grossG, r.unit, r.stable ? "1" : "0", r.measuredAt, r.nonce, rawHash].join("|");
}

export function rawHashOf(raw: string): string {
  return createHash("sha256").update(raw, "utf8").digest("hex");
}

/** Returns the bridge secret, or null when the app is not running under the desktop bridge. */
export function bridgeSecret(): string | null {
  const s = process.env.ORNAOS_HW_SECRET;
  return s && s.length >= 32 ? s : null;
}

export function verifyReadingSignature(secret: string, body: SignedReadingBody, signatureHex: string): boolean {
  const expected = createHmac("sha256", secret)
    .update(canonicalReading(body, rawHashOf(body.raw)))
    .digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(signatureHex || ""), "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
