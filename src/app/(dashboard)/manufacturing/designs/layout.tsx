import { redirect } from "next/navigation";
import { AccessDenied } from "@/components/security/AccessDenied";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";

export default async function CadDesignLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");

  const allowedTabs = session.user.allowedTabs ?? [];
  const allowedByTabs = allowedTabs.length === 0 || allowedTabs.includes("/manufacturing/designs");
  const hasCadAccess =
    session.user.role === "SUPERADMIN" ||
    (hasModuleAccess(session.user, "MANUFACTURING") && Boolean(session.user.canUseCadDesign) && allowedByTabs);

  if (!hasCadAccess) {
    return (
      <AccessDenied
        title="3D CAD Access Restricted"
        message="You do not have access to 3D CAD & Designs. Contact your Organization Owner or Platform Superadmin to enable it."
      />
    );
  }

  return <>{children}</>;
}
