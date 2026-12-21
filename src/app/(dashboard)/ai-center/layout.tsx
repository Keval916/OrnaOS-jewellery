import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";

export default async function AiCenterLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!(can(session.permissions, "ai.automation.view") &&
    hasModuleAccess(session.user, "AI_AUTOMATION") &&
    hasAiFeatureAccess(session.user, "AI_AUTOMATION"))) {
    notFound();
  }
  return children;
}
