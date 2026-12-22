import { redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function ShowroomLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (session.user.role !== "SUPERADMIN" && !hasModuleAccess(session.user, "SHOWROOM")) {
    return (
      <AccessDenied
        title="Showroom Access Restricted"
        message="You do not have access to the Showroom & Sales module. Contact your Organization Owner or Platform Superadmin to enable it."
      />
    );
  }
  return <>{children}</>;
}
