import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";

export default async function AccountsLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (
    !["OWNER", "MANAGER", "ACCOUNTANT"].includes(session.user.role) ||
    !hasModuleAccess(session.user, "ACCOUNTS")
  ) {
    notFound();
  }
  return children;
}
