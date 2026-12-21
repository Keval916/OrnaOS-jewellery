import { notFound, redirect } from "next/navigation";
import { getActiveSession } from "@/lib/auth";
import { hasAreaAccess } from "@/lib/access";

// The Workshop module keeps the /manufacturing URL so existing bookmarks keep working.
export default async function WorkshopLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (!hasAreaAccess(session, "workshop")) notFound();
  return children;
}
