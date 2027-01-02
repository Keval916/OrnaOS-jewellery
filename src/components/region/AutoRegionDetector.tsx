"use client";

import { useEffect } from "react";

/**
 * Automatically detects whether OrnaOS (.exe or Web) is opened in India (INR / 3% GST)
 * or Dubai / UAE (AED / 5% VAT / 21K) using:
 *   1. Edge Geo IP header (x-vercel-ip-country / cf-ipcountry)
 *   2. Offline Windows/OS timezone (Asia/Dubai vs Asia/Kolkata)
 * Respects manual override saved in localStorage ("ornaos_region_locked").
 */
export function AutoRegionDetector({
  currentRegion,
  role,
}: {
  currentRegion: "IN" | "AE";
  role: string;
}) {
  useEffect(() => {
    if (!["OWNER", "SUPERADMIN"].includes(role)) return;
    try {
      if (window.sessionStorage.getItem("ornaos_region_checked") === "1") return;
      if (window.localStorage.getItem("ornaos_region_locked") === "1") return;
      window.sessionStorage.setItem("ornaos_region_checked", "1");
    } catch {
      return;
    }

    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const localHint =
      tz === "Asia/Dubai" || tz === "Asia/Muscat" || tz === "Asia/Qatar" || tz === "Asia/Bahrain"
        ? "AE"
        : tz === "Asia/Kolkata" || tz === "Asia/Calcutta"
          ? "IN"
          : null;

    // Skip network call if local Windows timezone already matches the active region
    if (localHint && localHint === currentRegion) return;

    fetch("/api/region/detect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tz }),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { changed?: boolean } | null) => {
        if (data?.changed) {
          window.location.reload();
        }
      })
      .catch(() => {
        // Offline safe — stay on current region
      });
  }, [currentRegion, role]);

  return null;
}
