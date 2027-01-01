/** Conservative policies for high-risk shared workflows.
 * Shared journal has no per-module partition: a manager must have every enabled module.
 * A narrower role-specific workflow needs a scoped record model before widening access.
 */
export function canManageSharedMovement(role: string, showroomEnabled: boolean, manufacturingEnabled: boolean, showroomAllowed: boolean, manufacturingAllowed: boolean): boolean {
  if (role === "SUPERADMIN") return true;
  return ["OWNER", "MANAGER"].includes(role) &&
    (showroomEnabled || manufacturingEnabled) &&
    (!showroomEnabled || showroomAllowed) &&
    (!manufacturingEnabled || manufacturingAllowed);
}

export function canManageTransfers(role: string, moduleAllowed: boolean): boolean {
  return moduleAllowed && ["SUPERADMIN", "OWNER", "MANAGER"].includes(role);
}

export function allowedTransferTransition(from: string, to: string): boolean {
  return from === "DISPATCHED" && to === "RECEIVED";
}

export function section7ExpectedStatus(next: string): string | null {
  if (next === "APPROVED" || next === "REJECTED") return "DRAFT";
  if (next === "REVERSED") return "APPROVED";
  return null;
}

export function draftEInvoiceStatus(irn?: string | null, ack?: string | null, eway?: string | null): "UNVERIFIED_EXTERNAL" | "JSON_EXPORTED" {
  // Manual references are not evidence of a government/provider acknowledgement.
  return [irn, ack, eway].some(v => Boolean(v?.trim())) ? "UNVERIFIED_EXTERNAL" : "JSON_EXPORTED";
}

export function canPopulateDemo(nodeEnv: string | undefined, explicitDemo: string | undefined): boolean {
  return nodeEnv === "development" && explicitDemo === "1";
}

export function idempotencyPayloadMatches(previous: readonly unknown[], next: readonly unknown[]): boolean {
  return previous.length === next.length && previous.every((v, i) => v === next[i]);
}
