/**
 * Built-in protocol profiles offered in the UI. The actual parsing runs in the desktop bridge
 * (electron/hardware/protocols.cjs). Keep the keys identical.
 */
export const BUILT_IN_PROFILE_LIST = [
  { key: "generic-ascii-continuous", label: "Generic ASCII, continuous output (one line per reading)", mode: "continuous" },
  { key: "generic-ascii-on-demand", label: "Generic ASCII, on-demand (command then one line)", mode: "on-demand" },
] as const;

export function listBuiltInProfiles() {
  return BUILT_IN_PROFILE_LIST.map((p) => ({ ...p }));
}
