import Link from "next/link";
import { ShieldAlert, ArrowLeft } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function AccessDenied({
  title = "Access Restricted",
  message = "You do not have permission to view this menu or perform this action. If you believe you need access, please contact your Organization Owner or Platform Superadmin.",
}: {
  title?: string;
  message?: string;
}) {
  return (
    <div className="flex min-h-[60vh] items-center justify-center p-6">
      <Card className="w-full max-w-md border-amber-200 bg-amber-50/40 shadow-sm">
        <CardContent className="p-8 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-lg font-bold text-slate-900">{title}</h1>
            <p className="text-xs leading-relaxed text-slate-600">{message}</p>
          </div>
          <Button asChild size="sm" variant="default">
            <Link href="/">
              <ArrowLeft className="h-3.5 w-3.5" /> Return to Dashboard
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
