import { D } from "@/lib/decimal";

export type SupportedWeightUnit = "g" | "mg" | "ct" | "tola" | "oz";

export interface ScaleProtocolPreset {
  key: string;
  name: string;
  manufacturer: string;
  modelFamily: string;
  baudRate: number;
  dataBits: number;
  stopBits: number;
  parity: "none" | "even" | "odd";
  flowControl: "none" | "hardware" | "software";
  lineTerminator: string;
  regexPattern: string;
  stableToken: string;
  unstableToken: string;
  overloadToken: string;
  defaultUnit: SupportedWeightUnit;
  resolutionG: number;
  sampleFrame: string;
  notes: string;
}

/**
 * Modular protocol presets.
 * Always confirm actual serial parameters against the device manufacturer's official manual
 * before marking a specific model commercially supported.
 */
export const SCALE_PROTOCOL_PRESETS: ScaleProtocolPreset[] = [
  {
    key: "SIMULATED_DEV",
    name: "Orna SmartWeigh Simulated Scale (Dev/Demo Only)",
    manufacturer: "OrnaOS Simulator",
    modelFamily: "SIM-600G",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    flowControl: "none",
    lineTerminator: "\\r\\n",
    regexPattern: "^(ST|US|OL),GS,([+-]?\\d+\\.\\d+)\\s*(g|mg|ct|tola|oz)$",
    stableToken: "ST",
    unstableToken: "US",
    overloadToken: "OL",
    defaultUnit: "g",
    resolutionG: 0.001,
    sampleFrame: "ST,GS,+12.450 g",
    notes: "For development & workflow testing only. Clearly flagged as SIMULATED_DEMO in database.",
  },
  {
    key: "GENERIC_ST_GS",
    name: "Generic RS232 ST/US,GS Continuous Frame",
    manufacturer: "Generic / Multi-Brand",
    modelFamily: "RS232-ST-GS",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    flowControl: "none",
    lineTerminator: "\\r\\n",
    regexPattern: "(ST|US|OL)\\s*,\\s*(?:GS|NT|TR)\\s*,\\s*([+-]?\\d+(?:\\.\\d+)?)\\s*(g|mg|ct|tola|oz)",
    stableToken: "ST",
    unstableToken: "US",
    overloadToken: "OL",
    defaultUnit: "g",
    resolutionG: 0.001,
    sampleFrame: "ST,GS,  10.250 g",
    notes: "Verify baud rate & frame format against your scale manual.",
  },
  {
    key: "METTLER_MT_SICS",
    name: "Mettler-Toledo MT-SICS (Verify Model Manual)",
    manufacturer: "Mettler-Toledo",
    modelFamily: "MT-SICS",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    flowControl: "none",
    lineTerminator: "\\r\\n",
    regexPattern: "^S\\s+([SD+I-])\\s+([+-]?\\d+(?:\\.\\d+)?)\\s*(g|mg|ct|oz)",
    stableToken: "S",
    unstableToken: "D",
    overloadToken: "+",
    defaultUnit: "g",
    resolutionG: 0.001,
    sampleFrame: "S S      10.250 g",
    notes: "Standard MT-SICS response format (requires real-hardware certification per model).",
  },
  {
    key: "AND_STANDARD",
    name: "A&D Standard Serial Format (Verify Model Manual)",
    manufacturer: "A&D Weighing",
    modelFamily: "FX-i / FZ-i Series",
    baudRate: 2400,
    dataBits: 7,
    stopBits: 1,
    parity: "even",
    flowControl: "none",
    lineTerminator: "\\r\\n",
    regexPattern: "^(ST|US|OL),([+-]?\\d+(?:\\.\\d+)?)\\s*(g|mg|ct|oz)",
    stableToken: "ST",
    unstableToken: "US",
    overloadToken: "OL",
    defaultUnit: "g",
    resolutionG: 0.001,
    sampleFrame: "ST,+00010.250 g",
    notes: "A&D commonly ships with 2400 baud / 7E1 — verify device settings.",
  },
  {
    key: "OHAUS_CITIZEN_GENERIC",
    name: "Ohaus / Citizen / Contech Generic ASCII",
    manufacturer: "Ohaus / Citizen / Contech",
    modelFamily: "ASCII Precision",
    baudRate: 9600,
    dataBits: 8,
    stopBits: 1,
    parity: "none",
    flowControl: "none",
    lineTerminator: "\\r\\n",
    regexPattern: "([+-]?\\d+(?:\\.\\d+)?)\\s*(g|mg|ct|tola|oz)",
    stableToken: "ST",
    unstableToken: "?",
    overloadToken: "OL",
    defaultUnit: "g",
    resolutionG: 0.001,
    sampleFrame: "   10.250 g",
    notes: "Fallback parser for plain ASCII weight lines; enable sample-count stability detection.",
  },
];

const UNIT_TO_GRAMS: Record<SupportedWeightUnit, string> = {
  g: "1",
  mg: "0.001",
  ct: "0.2",
  tola: "11.6638038",
  oz: "28.349523125",
};

export function convertToGrams(value: string | number, unit: SupportedWeightUnit): string {
  const factor = UNIT_TO_GRAMS[unit] ?? "1";
  return D(value).mul(D(factor)).toFixed(4);
}

export interface ParsedScaleFrame {
  ok: boolean;
  rawResponse: string;
  isStable: boolean;
  isOverload: boolean;
  unit: SupportedWeightUnit;
  originalValue: string;
  weightGrams: string;
  error?: string;
}

export function parseScaleResponse(
  rawInput: string,
  opts?: {
    regexPattern?: string;
    stableToken?: string | null;
    unstableToken?: string | null;
    overloadToken?: string | null;
    defaultUnit?: SupportedWeightUnit;
  }
): ParsedScaleFrame {
  const raw = String(rawInput ?? "").trim();
  const defaultUnit: SupportedWeightUnit = opts?.defaultUnit ?? "g";
  if (!raw) {
    return {
      ok: false,
      rawResponse: raw,
      isStable: false,
      isOverload: false,
      unit: defaultUnit,
      originalValue: "0",
      weightGrams: "0.0000",
      error: "Empty frame received from device.",
    };
  }

  const overloadToken = opts?.overloadToken ?? "OL";
  if (overloadToken && raw.toUpperCase().includes(overloadToken.toUpperCase()) && !/^\s*[+-]?\d/.test(raw)) {
    return {
      ok: false,
      rawResponse: raw,
      isStable: false,
      isOverload: true,
      unit: defaultUnit,
      originalValue: "0",
      weightGrams: "0.0000",
      error: "Overload detected on weighing scale. Remove excess weight.",
    };
  }

  const pattern = opts?.regexPattern || "(ST|US|OL)?\\s*,?\\s*(?:GS|NT|TR)?\\s*,?\\s*([+-]?\\d+(?:\\.\\d+)?)\\s*(g|mg|ct|tola|oz)?";
  let regex: RegExp;
  try {
    regex = new RegExp(pattern, "i");
  } catch {
    regex = /([+-]?\d+(?:\.\d+)?)\s*(g|mg|ct|tola|oz)?/i;
  }

  const match = raw.match(regex);
  if (!match) {
    return {
      ok: false,
      rawResponse: raw,
      isStable: false,
      isOverload: false,
      unit: defaultUnit,
      originalValue: "0",
      weightGrams: "0.0000",
      error: `Unrecognized device frame: "${raw}"`,
    };
  }

  // Extract token, numeric value, and unit safely regardless of capture-group order
  const groups = match.slice(1).filter((g): g is string => typeof g === "string" && g.length > 0);
  const numStr = groups.find((g) => /^[+-]?\d+(?:\.\d+)?$/.test(g));
  const unitCandidate = groups.find((g) => /^(g|mg|ct|tola|oz)$/i.test(g))?.toLowerCase() as SupportedWeightUnit | undefined;
  const statusCandidate = groups.find((g) => !/^[+-]?\d/.test(g) && !/^(g|mg|ct|tola|oz)$/i.test(g))?.toUpperCase();

  if (!numStr) {
    return {
      ok: false,
      rawResponse: raw,
      isStable: false,
      isOverload: false,
      unit: defaultUnit,
      originalValue: "0",
      weightGrams: "0.0000",
      error: `Numeric weight missing in frame: "${raw}"`,
    };
  }

  const unit: SupportedWeightUnit = unitCandidate ?? defaultUnit;
  const grams = convertToGrams(numStr, unit);
  const isUnstable =
    Boolean(opts?.unstableToken && statusCandidate === opts.unstableToken.toUpperCase()) ||
    raw.includes("?") ||
    /\bUS\b/i.test(raw);
  const isStable = !isUnstable;

  return {
    ok: true,
    rawResponse: raw,
    isStable,
    isOverload: false,
    unit,
    originalValue: D(numStr).toFixed(4),
    weightGrams: grams,
  };
}
