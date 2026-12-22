import { redirect } from "next/navigation";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function AiCenterLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  const isSuper = session.user.role === "SUPERADMIN";
  if (!isSuper && (!hasModuleAccess(session.user, "AI_AUTOMATION") || !hasAiFeatureAccess(session.user, "AI_AUTOMATION"))) {
    return (
      <AccessDenied
        title="AI Control Center Restricted"
        message="AI Automation is not enabled for your account or license. Contact your Platform Superadmin to activate this module."
      />
    );
  }
  return <>{children}</>;
}
