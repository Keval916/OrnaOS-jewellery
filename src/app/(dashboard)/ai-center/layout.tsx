import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasAiFeatureAccess, hasModuleAccess } from "@/lib/auth";

export default async function AiCenterLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!(["OWNER", "MANAGER"].includes(session.user.role) &&
    hasModuleAccess(session.user, "AI_AUTOMATION") &&
    hasAiFeatureAccess(session.user, "AI_AUTOMATION"))) {
    notFound();
  }
  return children;
}
