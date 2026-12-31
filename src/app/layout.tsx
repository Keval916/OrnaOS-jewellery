import type { Metadata, Viewport } from "next";
import "./globals.css";
import { WelcomeSplash } from "@/components/layout/WelcomeSplash";
import { Toaster } from "@/components/ui/toaster";

export const metadata: Metadata = {
  title: "OrnaOS — AI-Powered Jewellery Management",
  description: "Showroom & Manufacturing Software by Nexovio Digital Solutions",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "OrnaOS",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#4F46E5",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8FAFC] text-slate-900 antialiased">
        <WelcomeSplash mode="boot" />
        <Toaster />
        {children}
      </body>
    </html>
  );
}
