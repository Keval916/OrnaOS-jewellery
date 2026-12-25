import { redirect } from "next/navigation";
import { getActiveSession, hasTallyAccess } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function TallyLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!hasTallyAccess(session.user)) {
    return (
      <AccessDenied
        title="Tally Books Not Enabled"
        message="Tally books are switched on by the Platform Superadmin for each company. Contact the Platform Superadmin to enable them."
      />
    );
  }
  return <>{children}</>;
}
