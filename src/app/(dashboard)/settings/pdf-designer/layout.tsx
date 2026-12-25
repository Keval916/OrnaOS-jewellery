import { redirect } from "next/navigation";
import { getActiveSession } from "@/lib/auth";
import { AccessDenied } from "@/components/security/AccessDenied";

export default async function PdfDesignerLayout({ children }: { children: React.ReactNode }) {
  const session = await getActiveSession();
  if (!session) redirect("/login");
  if (session.user.role !== "OWNER") {
    return (
      <AccessDenied
        title="Owner-Only Access"
        message="PDF Invoice Design & Company Logo can only be edited by the Company Owner. You can still print/download invoices using the Owner's saved design."
      />
    );
  }
  return <>{children}</>;
}
