import { notFound, redirect } from "next/navigation";
import { getActiveSession } from "@/lib/auth";

export default async function SettingsLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (session.user.role !== "OWNER" && session.user.role !== "SUPERADMIN") notFound();
  return children;
}
