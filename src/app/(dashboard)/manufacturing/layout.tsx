import { redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function ManufacturingLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (session.user.role !== "SUPERADMIN" && !hasModuleAccess(session.user, "MANUFACTURING")) {
    return (
      <AccessDenied
        title="Manufacturing Access Restricted"
        message="You do not have access to the Manufacturing & Workshop module. Contact your Organization Owner or Platform Superadmin to enable it."
      />
    );
  }
  return <>{children}</>;
}
