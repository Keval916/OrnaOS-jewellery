import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "OrnaOS — AI-Powered Jewellery Management",
  description: "Showroom & Manufacturing Software by Nexovio Digital Solutions",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#F8FAFC] text-slate-900 antialiased">{children}</body>
    </html>
  );
}
