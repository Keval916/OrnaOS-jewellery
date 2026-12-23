// Dependency-free lists shared by server code and client pages.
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
