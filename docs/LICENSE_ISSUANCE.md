# OrnaOS Offline License Issuance

## Internal Issuer Setup

1. Run key generation with an output directory outside the repository and outside all customer installations:

   ```powershell
   npm run license:keygen -- "D:\OrnaOS-Keys\production-2026"
   ```

2. Keep `ornaos-license-private.pem` offline in a restricted backup location. Never copy it into a customer image, installer, Git repository, support bundle or customer database.
3. Configure the customer server with the corresponding public PEM as `ORNAOS_LICENSE_PUBLIC_KEY`. Preserve PEM newlines; escaped `\n` sequences are also accepted.
4. Copy `internal-tools/license-generator/license-payload.example.json` to an internal working directory and fill in the exact `companyId`, `companyName` and `installationId` shown on the owner's License page. Set customer ID, edition, modules, AI features, seat/branch limits, issue/expiry and maintenance dates.
5. Sign it using the private key held outside the repo:

   ```powershell
   npm run license:sign -- --payload "D:\OrnaOS-Keys\customer-payload.json" --private-key "D:\OrnaOS-Keys\production-2026\ornaos-license-private.pem" --output "D:\OrnaOS-Keys\customer-license.json"
   ```

6. The customer owner imports the signed JSON at `/settings/license`. The backend verifies signature, key ID, company identity, installation ID, dates, edition and schema before storing it.

## Security Notes

- The signing key is not included in the customer application. The checked-in example contains only fictional placeholder values.
- License module/feature visibility is enforced server-side for the reviewed APIs and worker paths; client navigation is only presentation.
- A valid signed license is bound to the exact company ID/name and installation ID. Copying it to a different installation fails verification.
- Expired licenses currently retain `CORE` and `REPORTS` for safe access/export, while business/AI modules are denied. Validate this policy against customer contracts before release.
- The verifier uses system time and local files/database; a customer with full OS/database administrator access can alter the application or clock. Offline licenses deter casual tampering but are not DRM against the machine owner.
- Renewal, device migration, public-key rotation/key revocation, lease/grace periods, maintenance policy enforcement and per-user AI grants are not implemented yet.
- Do not use the development-only no-license bypass in production. In production, a missing or invalid signed license fails closed for licensed routes.
