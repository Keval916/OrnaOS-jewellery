import { redirect } from "next/navigation";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { hasAreaAccess } from "@/lib/access";
import { can, canAny } from "@/lib/permissions";
import { AppShell } from "@/components/layout/AppShell";
import type { Lang } from "@/lib/i18n/dictionaries";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) {
    redirect("/login");
  }

  const perms = session.permissions;
  const user = session.user;

  return (
    <AppShell
      user={{
        id: user.id,
        name: user.name,
        email: user.email,
        companyName: user.companyName,
        role: user.role,
        preferredLanguage: (user.preferredLanguage as Lang) || "en",
        aiEnabled: user.aiEnabled,
        isSuperAdmin: perms.isSuperAdmin,
        permissions: [...perms.keys],
        showShowroom: hasAreaAccess(session, "showroom"),
        showSales: hasAreaAccess(session, "sales"),
        showManufacturing: hasAreaAccess(session, "workshop"),
        showReports: hasModuleAccess(user, "REPORTS"),
        showAccounts: can(perms, "accounts.ledger.view") && hasModuleAccess(user, "ACCOUNTS"),
        showAiAssistant: user.aiEnabled && can(perms, "ai.assistant.use") && hasModuleAccess(user, "AI_ASSISTANT") && hasAiFeatureAccess(user, "AI_TEXT"),
        showAiAutomation: user.aiEnabled && can(perms, "ai.automation.view") && hasModuleAccess(user, "AI_AUTOMATION") && hasAiFeatureAccess(user, "AI_AUTOMATION"),
        showVoice: user.aiEnabled && can(perms, "ai.voice.use") && hasModuleAccess(user, "AI_VOICE") && hasAiFeatureAccess(user, "AI_VOICE_INPUT"),
        showVision:
          user.aiEnabled &&
          canAny(perms, ["ai.vision.use", "workshop.quality.view"]) &&
          hasModuleAccess(user, "AI_VISION") &&
          hasAiFeatureAccess(user, "AI_VISION"),
      }}
    >
      {children}
    </AppShell>
  );
}
