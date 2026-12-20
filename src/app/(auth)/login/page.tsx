"use client";

import { useEffect, useState } from "react";
import { signIn } from "next-auth/react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Gem, ShieldCheck, ArrowRight, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [needsSetup, setNeedsSetup] = useState(false);
  const demoPassword = process.env.NEXT_PUBLIC_DEMO_PASSWORD || "";
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true" && demoPassword.length >= 12;

  useEffect(() => {
    fetch("/api/setup")
      .then((response) => response.json())
      .then((status: { needsSetup?: boolean }) => setNeedsSetup(Boolean(status.needsSetup)))
      .catch(() => setNeedsSetup(false));
  }, []);

  async function checkDb() {
    try {
      const r = await fetch("/api/health");
      return r.ok;
    } catch {
      return false;
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError("");
    const dbOk = await checkDb();
    if (!dbOk) {
      setLoading(false);
      setError("Local PostgreSQL database is offline. Please start OrnaOS using start-ornaos.bat.");
      return;
    }
    const res = await signIn("credentials", {
      email: email.trim(),
      password,
      redirect: false,
    });
    setLoading(false);
    if (res?.error) {
      setError("Invalid email or password.");
      return;
    }
    router.push("/");
    router.refresh();
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md space-y-6">
        <div className="text-center space-y-2">
          <div className="inline-flex h-12 w-12 items-center justify-center rounded-xl bg-[#4F46E5] text-white shadow-sm">
            <Gem className="h-6 w-6 text-[#F5E1B8]" />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">OrnaOS</h1>
          <p className="text-xs text-slate-500">
            AI-Powered Jewellery Showroom &amp; Manufacturing •{" "}
            <span className="font-medium text-[#967332]">Nexovio Digital Solutions</span>
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Sign in to your workspace</CardTitle>
            <CardDescription>
              Local-first database &amp; AI. All operations stay on your machine.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              {needsSetup && (
                <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-900">
                  This installation has no owner yet. <Link href="/setup" className="font-semibold underline">Create the owner account</Link>.
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Email</label>
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-medium text-slate-700">Password</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign in"}
                <ArrowRight className="h-4 w-4" />
              </Button>
            </form>

            {demoMode && (
              <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                  <Sparkles className="h-3.5 w-3.5 text-[#C9A35C]" />
                  Isolated demo accounts (demo mode enabled)
                </div>
                <div className="grid grid-cols-1 gap-1 text-slate-600">
                  <button type="button" onClick={() => { setEmail("owner@ornaos.local"); setPassword(demoPassword); }} className="text-left hover:text-[#4F46E5] cursor-pointer">
                    <strong>Owner:</strong> owner@ornaos.local
                  </button>
                  <button type="button" onClick={() => { setEmail("sales@ornaos.local"); setPassword(demoPassword); }} className="text-left hover:text-[#4F46E5] cursor-pointer">
                    <strong>Salesperson:</strong> sales@ornaos.local
                  </button>
                  <button type="button" onClick={() => { setEmail("workshop@ornaos.local"); setPassword(demoPassword); }} className="text-left hover:text-[#4F46E5] cursor-pointer">
                    <strong>Workshop:</strong> workshop@ornaos.local
                  </button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        <div className="flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
          Zero paid APIs • Local PostgreSQL • Local Ollama AI
        </div>
      </div>
    </div>
  );
}
