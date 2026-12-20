import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";

export default async function ManufacturingLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!hasModuleAccess(session.user, "MANUFACTURING")) notFound();
  return children;
}
