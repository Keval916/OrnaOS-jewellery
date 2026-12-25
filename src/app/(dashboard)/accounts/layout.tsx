import { redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function AccountsLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  const isSuper = session.user.role === "SUPERADMIN";
  if (!isSuper && (!["OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role) || !hasModuleAccess(session.user, "ACCOUNTS"))) {
    return (
      <AccessDenied
        title="Accounts Access Restricted"
        message="You do not have access to Accounts, Cashbook & GST Summary. Contact your Organization Owner or Platform Superadmin."
      />
    );
  }
  return <>{children}</>;
}
