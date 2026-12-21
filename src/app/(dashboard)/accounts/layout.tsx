import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";
import { can } from "@/lib/permissions";

export default async function AccountsLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!can(session.permissions, "accounts.ledger.view") || !hasModuleAccess(session.user, "ACCOUNTS")) notFound();
  return children;
}
