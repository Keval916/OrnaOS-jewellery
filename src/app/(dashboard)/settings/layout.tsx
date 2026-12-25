import { redirect } from "next/navigation";
import { getActiveSession } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN") {
    return (
      <AccessDenied
        title="Settings Access Restricted"
        message="You do not have access to Administration & Settings. Only your Organization Owner or Platform Superadmin can manage users, permissions, and system configuration."
      />
    );
  }
  return <>{children}</>;
}
