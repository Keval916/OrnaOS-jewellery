import { notFound, redirect } from "next/navigation";
import { getActiveSession, hasModuleAccess } from "@/lib/auth";

export default async function VisionLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!hasModuleAccess(session.user, "SHOWROOM") && !hasModuleAccess(session.user, "MANUFACTURING")) {
    notFound();
  }
  return children;
}
