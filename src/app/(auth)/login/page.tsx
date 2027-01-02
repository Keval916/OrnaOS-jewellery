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
  const [forgotOpen, setForgotOpen] = useState(false);
  const [fp, setFp] = useState({
    email: "",
    otp: "",
    newPassword: "",
    sent: false,
    previewCode: "",
    msg: "",
    err: "",
    busy: false,
  });
  const demoPassword = process.env.NEXT_PUBLIC_DEMO_PASSWORD || "";
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === "true" && demoPassword.length >= 12;

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("reason") === "trial_expired") {
      setError(
        "Your 15-day free trial has expired or your session ended. Please contact owner to activate your account. (Your data is 100% safe.)"
      );
    }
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
      const code = (res as { code?: string }).code || "";
      if (code === "TRIAL_EXPIRED" || res.error.includes("TRIAL_EXPIRED")) {
        setError(
          "Your 15-day free trial has expired. Please contact owner to activate your account. (Your data is 100% safe.)"
        );
      } else if (code === "ACCOUNT_SUSPENDED" || res.error.includes("ACCOUNT_SUSPENDED")) {
        setError(
          "Your account is currently locked. Please contact owner to activate your account. (Your data is 100% safe.)"
        );
      } else {
        setError(
          "Invalid email or password. For security, accounts temporarily lock for 15 minutes after 5 consecutive failed attempts."
        );
      }
      return;
    }
    try {
      window.sessionStorage.setItem("ornaos_welcome_pending", "1");
    } catch {
      // Ignore storage errors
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
                <div className="flex items-center justify-between">
                  <label className="text-xs font-medium text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotOpen((v) => !v);
                      setFp((s) => ({ ...s, email: s.email || email, err: "", msg: "" }));
                    }}
                    className="text-[11px] font-medium text-[#4F46E5] hover:underline cursor-pointer"
                  >
                    {forgotOpen ? "Back to Sign In" : "Forgot Password?"}
                  </button>
                </div>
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

            {forgotOpen && (
              <div className="mt-4 rounded-xl border border-indigo-200 bg-indigo-50/40 p-3.5 space-y-2.5 text-xs">
                <p className="font-semibold text-slate-900">Reset Password via 6-Digit OTP</p>
                {fp.msg && (
                  <div className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-emerald-800">
                    {fp.msg}
                    {fp.previewCode && (
                      <span className="ml-2 rounded bg-white border border-emerald-300 px-1.5 py-0.5 font-mono font-bold tracking-widest">
                        {fp.previewCode}
                      </span>
                    )}
                  </div>
                )}
                {fp.err && (
                  <div className="rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700">{fp.err}</div>
                )}
                <div className="flex gap-2">
                  <Input
                    type="email"
                    placeholder="Registered email *"
                    value={fp.email}
                    onChange={(e) => setFp({ ...fp, email: e.target.value })}
                    className="bg-white h-8 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={fp.busy || !fp.email}
                    onClick={async () => {
                      setFp((s) => ({ ...s, busy: true, err: "", msg: "", previewCode: "" }));
                      const r = await fetch("/api/auth/forgot-password", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "REQUEST_OTP", email: fp.email }),
                      });
                      const d = await r.json().catch(() => ({}));
                      if (r.ok) {
                        setFp((s) => ({
                          ...s,
                          busy: false,
                          sent: true,
                          msg: d.message || "OTP sent.",
                          previewCode: d.verificationCode || "",
                        }));
                      } else {
                        setFp((s) => ({ ...s, busy: false, err: d.error || "Could not request OTP." }));
                      }
                    }}
                  >
                    Send OTP
                  </Button>
                </div>
                {fp.sent && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <Input
                      placeholder="6-Digit OTP"
                      maxLength={6}
                      value={fp.otp}
                      onChange={(e) => setFp({ ...fp, otp: e.target.value.replace(/\D/g, "") })}
                      className="bg-white h-8 font-mono tracking-widest text-xs"
                    />
                    <Input
                      type="password"
                      placeholder="New Password (8+)"
                      value={fp.newPassword}
                      onChange={(e) => setFp({ ...fp, newPassword: e.target.value })}
                      className="bg-white h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      disabled={fp.busy || fp.otp.length !== 6 || fp.newPassword.length < 8}
                      onClick={async () => {
                        setFp((s) => ({ ...s, busy: true, err: "", msg: "" }));
                        const r = await fetch("/api/auth/forgot-password", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({
                            action: "CONFIRM_RESET",
                            email: fp.email,
                            otp: fp.otp,
                            newPassword: fp.newPassword,
                          }),
                        });
                        const d = await r.json().catch(() => ({}));
                        if (r.ok) {
                          setEmail(fp.email);
                          setPassword("");
                          setForgotOpen(false);
                          setError("");
                        } else {
                          setFp((s) => ({ ...s, busy: false, err: d.error || "Reset failed." }));
                        }
                      }}
                    >
                      Reset
                    </Button>
                  </div>
                )}
              </div>
            )}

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
