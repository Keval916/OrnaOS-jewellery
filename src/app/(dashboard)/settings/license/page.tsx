"use client";

import { useEffect, useState } from "react";
import { BadgeCheck, Copy, Download, KeyRound, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type LicenseOverview = {
  status: string;
  companyId: string;
  companyName: string;
  installationId: string;
  modules: string[];
  aiFeatures: string[];
  maxUsers: number | null;
  maxBranches: number | null;
  license: { licenseId?: string; edition?: string; expiresAt?: string | null; maintenanceExpiresAt?: string | null } | null;
  signedLicense: { keyId: string; payload: unknown; signature: string } | null;
  importedAt: string | null;
};

function formatLicenseError(error: unknown): string | null {
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return null;

  const details = error as { formErrors?: unknown; fieldErrors?: Record<string, unknown> };
  const messages: string[] = [];
  if (Array.isArray(details.formErrors)) {
    messages.push(...details.formErrors.filter((message): message is string => typeof message === "string"));
  }
  if (details.fieldErrors && typeof details.fieldErrors === "object") {
    for (const [field, fieldMessages] of Object.entries(details.fieldErrors)) {
      if (Array.isArray(fieldMessages)) {
        for (const message of fieldMessages) {
          if (typeof message === "string") messages.push(`${field}: ${message}`);
        }
      }
    }
  }
  return messages.length ? messages.join(" ") : null;
}

export default function LicensePage() {
  const [overview, setOverview] = useState<LicenseOverview | null>(null);
  const [licenseText, setLicenseText] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  async function load() {
    const response = await fetch("/api/settings/license");
    if (!response.ok) {
      setMessage(response.status === 403 ? "Owner access is required." : "Could not load license status.");
      return;
    }
    setOverview(await response.json());
  }

  useEffect(() => {
    void load();
  }, []);

  async function installLicense() {
    setMessage("");
    let license: unknown;
    try {
      license = JSON.parse(licenseText);
    } catch {
      setMessage("Choose a valid signed license JSON file or paste its contents.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/settings/license", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(license),
      });
      const result = await response.json();
      if (!response.ok) {
        setMessage(formatLicenseError(result.error) || "License was not accepted.");
        return;
      }
      setMessage("Signed license installed.");
      setLicenseText("");
      await load();
    } catch {
      setMessage("Could not reach the local OrnaOS server.");
    } finally {
      setLoading(false);
    }
  }

  async function handleFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) setLicenseText(await file.text());
  }

  async function copyIds() {
    const text = `Company: ${overview?.companyName}\nCompany ID: ${overview?.companyId}\nInstallation ID: ${overview?.installationId}`;
    await navigator.clipboard.writeText(text);
    setMessage("Copied Company ID & Installation ID — send these to Nexovio Superadmin for your signed license.");
  }

  async function copyInstalledLicense() {
    if (!overview?.signedLicense) return;
    await navigator.clipboard.writeText(JSON.stringify(overview.signedLicense, null, 2));
    setMessage("Copied installed signed license JSON to clipboard.");
  }

  function downloadInstalledLicense() {
    if (!overview?.signedLicense) return;
    const blob = new Blob([JSON.stringify(overview.signedLicense, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${overview.license?.licenseId || "ornaos-license"}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setMessage("Downloaded installed signed license JSON.");
  }

  if (!overview) {
    return <main className="p-6 text-sm text-slate-600">{message || "Loading license status..."}</main>;
  }

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header>
        <h1 className="flex items-center gap-2 text-xl font-bold text-slate-900">
          <KeyRound className="h-5 w-5 text-[#4F46E5]" /> License &amp; Editions
        </h1>
        <p className="mt-1 text-sm text-slate-600">License details are visible only to the business owner.</p>
      </header>

      {message && <div role="status" className="rounded-md border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700">{message}</div>}

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <BadgeCheck className="h-4 w-4" /> Current installation
          </CardTitle>
          <CardDescription>{overview.companyName}</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
          <div><span className="text-slate-500">Status</span><p className="font-medium">{overview.status}</p></div>
          <div><span className="text-slate-500">Edition</span><p className="font-medium">{overview.license?.edition || "Unlicensed"}</p></div>
          <div><span className="text-slate-500">License ID</span><p className="font-mono">{overview.license?.licenseId || "Not installed"}</p></div>
          <div><span className="text-slate-500">Users / branches</span><p className="font-medium">{overview.maxUsers ?? "-"} / {overview.maxBranches ?? "-"}</p></div>
          <div className="sm:col-span-2"><span className="text-slate-500">Company ID</span><p className="break-all font-mono">{overview.companyId}</p></div>
          <div className="sm:col-span-2"><span className="text-slate-500">Installation ID</span><p className="break-all font-mono">{overview.installationId}</p></div>
          <div className="sm:col-span-2"><span className="text-slate-500">Licensed modules</span><p>{overview.modules.length ? overview.modules.join(", ") : "None"}</p></div>
          <div className="sm:col-span-2"><span className="text-slate-500">AI features</span><p>{overview.aiFeatures.length ? overview.aiFeatures.join(", ") : "None"}</p></div>
          <div><span className="text-slate-500">Expires</span><p>{overview.license?.expiresAt || "No expiry"}</p></div>
          <div><span className="text-slate-500">Maintenance through</span><p>{overview.license?.maintenanceExpiresAt || "Not specified"}</p></div>
          <div className="sm:col-span-2 flex flex-wrap gap-2 pt-2 border-t border-slate-100">
            <Button type="button" variant="outline" size="sm" onClick={() => void copyIds()}>
              <Copy className="h-3.5 w-3.5" /> Copy Company &amp; Installation IDs
            </Button>
            {overview.signedLicense && (
              <>
                <Button type="button" variant="outline" size="sm" onClick={() => void copyInstalledLicense()}>
                  <Copy className="h-3.5 w-3.5" /> Copy License JSON
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={downloadInstalledLicense}>
                  <Download className="h-3.5 w-3.5" /> Download .json
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Install signed license</CardTitle>
          <CardDescription>Only a valid Ed25519 license for this company and installation is accepted.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <label className="block text-sm font-medium text-slate-700">
            License file
            <input className="mt-2 block w-full text-sm" type="file" accept="application/json,.json" onChange={handleFile} />
          </label>
          <label className="block text-sm font-medium text-slate-700">
            Signed license JSON
            <textarea className="mt-2 min-h-40 w-full rounded-md border border-slate-300 p-3 font-mono text-xs" value={licenseText} onChange={(event) => setLicenseText(event.target.value)} />
          </label>
          <Button onClick={installLicense} disabled={loading || !licenseText.trim()}>
            <Upload className="h-4 w-4" /> {loading ? "Verifying..." : "Verify and install"}
          </Button>
        </CardContent>
      </Card>
    </main>
  );
}
