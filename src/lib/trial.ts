export const FREE_TRIAL_DAYS = 15;
export const FREE_TRIAL_MS = FREE_TRIAL_DAYS * 24 * 60 * 60 * 1000;

export interface TrialCompanyState {
  accountStatus?: string | null;
  isTrial?: boolean | null;
  trialUsed?: boolean | null;
  trialStartedAt?: Date | string | null;
  trialEndsAt?: Date | string | null;
  suspendedReason?: string | null;
}

export type EffectiveAccessState =
  | "ACTIVE"
  | "TRIAL_ACTIVE"
  | "TRIAL_EXPIRED"
  | "SUSPENDED";

export function computeTrialExpiry(from = new Date()): Date {
  return new Date(from.getTime() + FREE_TRIAL_MS);
}

export function getEffectiveAccessState(
  company: TrialCompanyState,
  now = new Date()
): EffectiveAccessState {
  if (company.accountStatus === "SUSPENDED") return "SUSPENDED";
  if (company.isTrial || company.accountStatus === "TRIAL") {
    if (!company.trialEndsAt) return "TRIAL_EXPIRED";
    const end = new Date(company.trialEndsAt);
    return now.getTime() > end.getTime() ? "TRIAL_EXPIRED" : "TRIAL_ACTIVE";
  }
  return "ACTIVE";
}

export function getTrialDaysRemaining(
  trialEndsAt?: Date | string | null,
  now = new Date()
): number {
  if (!trialEndsAt) return 0;
  const diffMs = new Date(trialEndsAt).getTime() - now.getTime();
  if (diffMs <= 0) return 0;
  return Math.ceil(diffMs / (24 * 60 * 60 * 1000));
}

export function isCompanyAccessBlocked(
  company: TrialCompanyState,
  role: string,
  now = new Date()
): { blocked: boolean; state: EffectiveAccessState; reason: string | null } {
  // Platform Superadmin is NEVER locked out
  if (role === "SUPERADMIN") {
    return { blocked: false, state: "ACTIVE", reason: null };
  }
  const state = getEffectiveAccessState(company, now);
  if (state === "TRIAL_EXPIRED") {
    return {
      blocked: true,
      state,
      reason:
        "Your 15-day free trial has expired. Please contact owner to activate your account. (Your business data is 100% safe.)",
    };
  }
  if (state === "SUSPENDED") {
    return {
      blocked: true,
      state,
      reason:
        company.suspendedReason ||
        "Your account is locked. Please contact owner to activate your account. (Your business data is 100% safe.)",
    };
  }
  return { blocked: false, state, reason: null };
}
