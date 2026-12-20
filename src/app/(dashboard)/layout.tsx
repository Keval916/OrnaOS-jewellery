import { redirect } from "next/navigation";
import { getActiveSession } from "@/lib/auth";
import { AppShell } from "@/components/layout/AppShell";
import type { Lang } from "@/lib/i18n/dictionaries";

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) {
    redirect("/login");
  }

  return (
    <AppShell
      user={{
        id: session.user.id,
        name: session.user.name,
        email: session.user.email,
        companyName: session.user.companyName,
        role: session.user.role,
        preferredLanguage: (session.user.preferredLanguage as Lang) || "en",
        enableShowroom: session.user.enableShowroom,
        enableManufacturing: session.user.enableManufacturing,
        canUseShowroom: session.user.canUseShowroom,
        canUseManufacturing: session.user.canUseManufacturing,
        aiEnabled: session.user.aiEnabled,
        licenseStatus: session.user.licenseStatus || "MISSING",
        licensedModules: session.user.licensedModules || [],
        licensedAiFeatures: session.user.licensedAiFeatures || [],
      }}
    >
      {children}
    </AppShell>
  );
}
