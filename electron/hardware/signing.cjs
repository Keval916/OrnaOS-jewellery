"use strict";

/**
 * Reading signatures. The desktop bridge signs every stable reading with a per-run secret that
 * only the Electron main process and the OrnaOS server it starts share (passed as an env var).
 * The server accepts HARDWARE-source measurements only when the signature verifies, so the
 * browser cannot forge a physical weight. Without the secret the server refuses hardware readings.
 *
 * The same canonical string is built in src/lib/hardware/signing.ts. Keep them identical.
 */

const crypto = require("node:crypto");

function canonicalReading(r) {
  return [
    "v1",
    r.deviceId,
    r.grossG,
    r.unit,
    r.stable ? "1" : "0",
    r.measuredAt,
    r.nonce,
    r.rawHash,
  ].join("|");
}

function rawHash(raw) {
  return crypto.createHash("sha256").update(String(raw ?? ""), "utf8").digest("hex");
}

function signReading(secret, reading) {
  const payload = canonicalReading({ ...reading, rawHash: rawHash(reading.raw) });
  return crypto.createHmac("sha256", secret).update(payload).digest("hex");
}

function newSecret() {
  return crypto.randomBytes(32).toString("hex");
}

function newNonce() {
  return crypto.randomUUID();
}

module.exports = { canonicalReading, rawHash, signReading, newSecret, newNonce };
