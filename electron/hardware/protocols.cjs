"use strict";

/**
 * SmartWeigh protocol adapters.
 *
 * Each adapter turns raw device bytes into structured readings. Devices do not share one
 * protocol, so every scale is described by a profile: framing (line terminator), a value
 * pattern, stability/overload tokens and the unit. Built-in profiles here are GENERIC.
 * Brand-specific profiles must be written from the manufacturer's manual and verified on
 * real hardware before being marked as supported (see docs/SUPPORTED_DEVICES.md).
 */

const { Decimal } = require("decimal.js");

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

/** Conversion factors to grams, exact. */
const UNIT_TO_GRAMS = {
  g: new Decimal(1),
  kg: new Decimal(1000),
  ct: new Decimal("0.2"),
  lb: new Decimal("453.59237"),
  oz: new Decimal("28.349523125"),
  mg: new Decimal("0.001"),
};

const BUILT_IN_PROFILES = {
  "generic-ascii-continuous": {
    key: "generic-ascii-continuous",
    label: "Generic ASCII, continuous output (one line per reading)",
    mode: "continuous",
    lineTerminator: "\r\n",
    // Matches e.g. "ST,GS    12.345 g", "+  0.000 g", "US  -0.012 g", "1.5kg"
    pattern: "(?<![\\w.])(?<sign>[-+]?)(?<value>\\d+(?:\\.\\d+)?)\\s*(?<unit>kg|mg|g|ct|lb|oz)?(?![A-Za-z])",
    stableTokens: ["ST", "S"],
    unstableTokens: ["US", "U"],
    overloadTokens: ["OL", "+OL", "-OL"],
    defaultUnit: "g",
  },
  "generic-ascii-on-demand": {
    key: "generic-ascii-on-demand",
    label: "Generic ASCII, on-demand (send a command, read one line)",
    mode: "on-demand",
    command: "P\r\n",
    lineTerminator: "\r\n",
    pattern: "(?<![\\w.])(?<sign>[-+]?)(?<value>\\d+(?:\\.\\d+)?)\\s*(?<unit>kg|mg|g|ct|lb|oz)?(?![A-Za-z])",
    stableTokens: ["ST", "S"],
    unstableTokens: ["US", "U"],
    overloadTokens: ["OL", "+OL", "-OL"],
    defaultUnit: "g",
  },
};

function listBuiltInProfiles() {
  return Object.values(BUILT_IN_PROFILES).map((p) => ({ key: p.key, label: p.label, mode: p.mode }));
}

/** Resolve a profile: built-in key, or a custom profile object from the database. */
function resolveProfile(protocolKey, customConfig) {
  if (customConfig) {
    const base = BUILT_IN_PROFILES["generic-ascii-continuous"];
    return {
      key: "custom",
      label: "Custom profile",
      mode: customConfig.mode === "on-demand" ? "on-demand" : "continuous",
      command: customConfig.command || undefined,
      lineTerminator: customConfig.lineTerminator || base.lineTerminator,
      pattern: customConfig.pattern || base.pattern,
      stableTokens: customConfig.stableTokens || base.stableTokens,
      unstableTokens: customConfig.unstableTokens || base.unstableTokens,
      overloadTokens: customConfig.overloadTokens || base.overloadTokens,
      defaultUnit: customConfig.defaultUnit || base.defaultUnit,
    };
  }
  const profile = BUILT_IN_PROFILES[protocolKey];
  if (!profile) throw new Error(`Unknown protocol profile: ${protocolKey}`);
  return profile;
}

/** Split a byte stream into complete lines. Keeps any trailing partial line in `rest`. */
function splitFrames(buffer, lineTerminator) {
  const text = buffer;
  const parts = text.split(/\r\n|\n|\r/);
  const rest = parts.pop() ?? "";
  // Only complete lines are returned; the last piece is kept until its terminator arrives.
  return { lines: parts.filter((l) => l.length > 0), rest };
}

/**
 * Parse one complete device line.
 * Returns { ok: true, grossG (Decimal), unit, reportedStable (true|false|null), overload, raw }
 *      or { ok: false, error, raw }.
 */
function parseLine(line, profile) {
  const raw = line;
  const trimmed = String(line).trim();
  if (!trimmed) return { ok: false, error: "EMPTY", raw };

  const tokens = trimmed.split(/[\s,;]+/).filter(Boolean);
  const overload = tokens.some((t) => profile.overloadTokens.includes(t.toUpperCase()));
  const stableTok = tokens.some((t) => profile.stableTokens.includes(t.toUpperCase()));
  const unstableTok = tokens.some((t) => profile.unstableTokens.includes(t.toUpperCase()));
  const reportedStable = stableTok && !unstableTok ? true : unstableTok && !stableTok ? false : null;

  if (overload) {
    return { ok: true, overload: true, grossG: null, unit: profile.defaultUnit, reportedStable: false, raw };
  }

  const match = new RegExp(profile.pattern, "i").exec(trimmed);
  if (!match || !match.groups || match.groups.value === undefined) {
    return { ok: false, error: "MALFORMED", raw };
  }

  const unitRaw = (match.groups.unit || profile.defaultUnit || "g").toLowerCase();
  const factor = UNIT_TO_GRAMS[unitRaw];
  if (!factor) return { ok: false, error: "UNKNOWN_UNIT", raw };

  let value;
  try {
    value = new Decimal(match.groups.value);
  } catch {
    return { ok: false, error: "BAD_NUMBER", raw };
  }
  if (match.groups.sign === "-") value = value.neg();
  if (!value.isFinite()) return { ok: false, error: "BAD_NUMBER", raw };

  return {
    ok: true,
    overload: false,
    grossG: value.mul(factor),
    unit: unitRaw,
    reportedStable,
    raw,
  };
}

/** Hex + printable text view of raw bytes, for the raw-response display. */
function describeRaw(buffer) {
  const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(String(buffer), "utf8");
  return {
    text: buf.toString("utf8").replace(/\r/g, "\\r").replace(/\n/g, "\\n"),
    hex: buf.toString("hex").match(/.{1,2}/g)?.join(" ") ?? "",
    bytes: buf.length,
  };
}

module.exports = {
  BUILT_IN_PROFILES,
  UNIT_TO_GRAMS,
  listBuiltInProfiles,
  resolveProfile,
  splitFrames,
  parseLine,
  describeRaw,
};
