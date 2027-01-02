import { redirect } from "next/navigation";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess, hasTallyAccess } from "@/lib/auth";
import { AppShell } from "@/components/layout/AppShell";
import type { Lang } from "@/lib/i18n/dictionaries";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) {
    redirect("/login");
  }

  const isKarigar = session.user.role === "KARIGAR";
  return (
    <AppShell
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        companyName: session.user.companyName,
        role: session.user.role,
        preferredLanguage: (session.user.preferredLanguage as Lang) || "en",
        aiEnabled: session.user.aiEnabled,
        showShowroom: !isKarigar && hasModuleAccess(session.user, "SHOWROOM"),
        showManufacturing: hasModuleAccess(session.user, "MANUFACTURING"),
        showCadDesign:
          session.user.role === "SUPERADMIN" ||
          (hasModuleAccess(session.user, "MANUFACTURING") &&
            Boolean(session.user.canUseCadDesign) &&
            ((session.user.allowedTabs ?? []).length === 0 || (session.user.allowedTabs ?? []).includes("/manufacturing/designs"))),
        allowedTabs: session.user.allowedTabs ?? [],
        showReports: !isKarigar && hasModuleAccess(session.user, "REPORTS"),
        showAccounts:
          session.user.role === "SUPERADMIN" ||
          (["OWNER", "ACCOUNTANT"].includes(session.user.role) && hasModuleAccess(session.user, "ACCOUNTS")),
        showTally: hasTallyAccess(session.user),
        region: session.user.region ?? "IN",
        currency: session.user.currency ?? "INR",
        taxLabel: session.user.taxLabel ?? "GST",
        showAiAssistant: !isKarigar && session.user.aiEnabled && hasModuleAccess(session.user, "AI_ASSISTANT") && hasAiFeatureAccess(session.user, "AI_TEXT"),
        showAiAutomation: !isKarigar && session.user.aiEnabled && hasModuleAccess(session.user, "AI_AUTOMATION") && hasAiFeatureAccess(session.user, "AI_AUTOMATION"),
        showVoice: !isKarigar && session.user.aiEnabled && hasModuleAccess(session.user, "AI_VOICE") && hasAiFeatureAccess(session.user, "AI_VOICE_INPUT"),
        showVision: !isKarigar && session.user.aiEnabled && hasModuleAccess(session.user, "AI_VISION") && hasAiFeatureAccess(session.user, "AI_VISION"),
      }}
    >
      {children}
    </AppShell>
  );
}
