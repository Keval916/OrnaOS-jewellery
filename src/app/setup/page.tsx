"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowRight, Gem, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type SetupStatus = { needsSetup: boolean; authReady: boolean };

export default function SetupPage() {
  const router = useRouter();
  const [status, setStatus] = useState<SetupStatus | null>(null);
  const [companyName, setCompanyName] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    fetch("/api/setup")
      .then(async (response) => {
        if (!response.ok) throw new Error("Could not check installation status.");
        return (await response.json()) as SetupStatus;
      })
      .then((setupStatus) => {
        if (!setupStatus.needsSetup) {
          router.replace("/login");
          return;
        }
        setStatus(setupStatus);
      })
      .catch(() => setError("Could not check installation status. Confirm the local database is running."));
  }, [router]);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/setup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companyName, ownerName, ownerEmail, password }),
      });
      const result = await response.json();
      if (!response.ok) {
        setError(result.error || "Could not create the owner account.");
        setLoading(false);
        return;
      }

      const login = await signIn("credentials", { email: ownerEmail.trim(), password, redirect: false });
      if (login?.error) {
        router.replace("/login");
        return;
      }
      router.replace("/");
      router.refresh();
    } catch {
      setError("Could not connect to OrnaOS. Check the local database and try again.");
    } finally {
      setLoading(false);
    }
  }

  if (!status && !error) {
    return <main className="min-h-screen grid place-items-center text-sm text-slate-600">Checking installation...</main>;
  }

  return (
    <main className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <header className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-sm">
            <Gem className="h-6 w-6 text-[#F5E1B8]" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Set up OrnaOS</h1>
        </header>

        <Card>
          <CardHeader>
            <CardTitle>Create the business owner account</CardTitle>
            <CardDescription>This can only be done once on an empty installation.</CardDescription>
          </CardHeader>
          <CardContent>
            {!status?.authReady && (
              <div className="mb-4 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                Set a unique AUTH_SECRET of at least 32 characters in .env, then restart OrnaOS before setup.
              </div>
            )}
            {error && <div role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            <form onSubmit={handleSubmit} className="space-y-4">
              <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                Business name
                <Input value={companyName} onChange={(event) => setCompanyName(event.target.value)} minLength={2} maxLength={120} required />
              </label>
              <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                Owner name
                <Input value={ownerName} onChange={(event) => setOwnerName(event.target.value)} minLength={2} maxLength={120} required />
              </label>
              <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                Owner email
                <Input type="email" autoComplete="email" value={ownerEmail} onChange={(event) => setOwnerEmail(event.target.value)} maxLength={254} required />
              </label>
              <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                Password
                <Input type="password" autoComplete="new-password" value={password} onChange={(event) => setPassword(event.target.value)} minLength={12} maxLength={128} required />
              </label>
              <label className="block space-y-1.5 text-sm font-medium text-slate-700">
                Confirm password
                <Input type="password" autoComplete="new-password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} minLength={12} maxLength={128} required />
              </label>
              <Button type="submit" className="w-full" disabled={loading || !status?.needsSetup || !status.authReady}>
                {loading ? "Creating owner account..." : "Create owner account"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-[11px] text-slate-500">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          <Link href="/login" className="hover:text-[#4F46E5]">Return to sign in</Link>
        </div>
      </div>
    </main>
  );
}
