import { redirect } from "next/navigation";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function VisionLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  const isSuper = session.user.role === "SUPERADMIN";
  if (!isSuper && (!hasModuleAccess(session.user, "AI_VISION") || !hasAiFeatureAccess(session.user, "AI_VISION"))) {
    return (
      <AccessDenied
        title="Vision & QC Access Restricted"
        message="AI Vision & Quality Inspection is not enabled for your account or license. Contact your Platform Superadmin to activate it."
      />
    );
  }
  return <>{children}</>;
}
