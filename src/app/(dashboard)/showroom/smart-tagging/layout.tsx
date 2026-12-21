import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { canAny } from "@/lib/permissions";

export default async function SmartTaggingLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  const licensed = hasModuleAccess(session.user, "SHOWROOM") || hasModuleAccess(session.user, "MANUFACTURING");
  if (!licensed) notFound();
  if (!canAny(session.permissions, ["hardware.tags.create", "hardware.scale.view"])) notFound();
  return children;
}
