"use client";

import { useEffect, useState } from "react";
import { Gem } from "lucide-react";

export function WelcomeSplash({
  companyName,
  mode = "login",
}: {
  companyName?: string;
  userName?: string | null;
  mode?: "boot" | "login";
}) {
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);

  useEffect(() => {
    try {
      if (mode === "boot") {
        // Show once on every fresh app open (desktop PWA / browser tab / .exe)
        if (window.sessionStorage.getItem("ornaos_boot_done") === "1") return;
        window.sessionStorage.setItem("ornaos_boot_done", "1");
        setVisible(true);
        return;
      }
      // Show with shop name right after fresh login
      if (window.sessionStorage.getItem("ornaos_welcome_pending") === "1") {
        window.sessionStorage.removeItem("ornaos_welcome_pending");
        setVisible(true);
      }
    } catch {
      // Ignore storage errors
    }
  }, [mode]);

  useEffect(() => {
    if (!visible) return;
    // Guaranteed exit in 2.4 seconds max (immune to React Strict Mode double-mount)
    const fadeTimer = setTimeout(() => setFading(true), 2050);
    const hideTimer = setTimeout(() => setVisible(false), 2400);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(hideTimer);
    };
  }, [visible]);

  if (!visible) return null;

  return (
    <div
      onClick={() => {
        setFading(true);
        setTimeout(() => setVisible(false), 200);
      }}
      className={`fixed inset-0 z-[9999] flex flex-col items-center justify-center bg-gradient-to-br from-[#0F172A] via-[#1E1B4B] to-[#0F172A] text-white transition-opacity duration-300 cursor-pointer ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <div className="flex flex-col items-center text-center px-6 space-y-2.5 animate-[ornaWelcome_0.55s_ease-out_both]">
        <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#C9A35C]/50 bg-[#4F46E5]/30 shadow-lg">
          <Gem className="h-6 w-6 text-[#F5E1B8]" />
        </div>

        <p className="text-xs font-medium tracking-[0.18em] text-[#C9A35C]">
          Welcome to OrnaOS
        </p>

        {companyName && (
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
            {companyName}
          </h1>
        )}

        <div className="flex items-center gap-1.5 pt-1">
          <span className="h-1.5 w-1.5 rounded-full bg-[#F5E1B8] animate-bounce [animation-delay:0ms]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#C9A35C] animate-bounce [animation-delay:150ms]" />
          <span className="h-1.5 w-1.5 rounded-full bg-[#818CF8] animate-bounce [animation-delay:300ms]" />
        </div>

        <p className="pt-2 text-[10px] tracking-wide text-slate-400">
          By Nexovio Digital Solutions
        </p>
      </div>

      <style jsx>{`
        @keyframes ornaWelcome {
          0% {
            opacity: 0;
            transform: translateY(8px) scale(0.96);
          }
          100% {
            opacity: 1;
            transform: translateY(0) scale(1);
          }
        }
      `}</style>
    </div>
  );
}
