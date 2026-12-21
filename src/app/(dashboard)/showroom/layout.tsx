import { notFound, redirect } from "next/navigation";
import { getActiveSession } from "@/lib/auth";
import { hasAreaAccess } from "@/lib/access";

export default async function ShowroomLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!hasAreaAccess(session, "showroom")) notFound();
  return children;
}
