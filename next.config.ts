import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";

const securityHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "media-src 'self' data: blob:",
      "font-src 'self' data:",
      "connect-src 'self' https://www.goodreturns.in https://api.gold-api.com",
      "frame-ancestors 'none'",
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

export default function nextConfig(phase: string): NextConfig {
  return {
    // Vercel always expects ".next"; ".next-prod" is only for local/desktop builds.
    distDir:
      phase === PHASE_DEVELOPMENT_SERVER || process.env.VERCEL ? ".next" : ".next-prod",
    serverExternalPackages: ["pdfkit", "tesseract.js", "exceljs", "bcryptjs"],
    images: {
      unoptimized: true,
    },
    async headers() {
      return [
        {
          source: "/:path*",
          headers: securityHeaders,
        },
      ];
    },
  };
}
