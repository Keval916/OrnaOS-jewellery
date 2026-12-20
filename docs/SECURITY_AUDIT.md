# OrnaOS Security Audit

**Review date:** 2026-12-20  
**Assessment type:** Source/configuration review; no claim of ASVS compliance or complete security.

## Findings

| ID | Priority | Finding | Remediation/status |
|---|---|---|---|
| SEC-01 | High | Upload-serving API previously returned files without authentication or company ownership checks. | Fixed: requires a signed-in session, exact company ID, and expected directory/file path shape. Responses are private and use `nosniff`; SVG responses have a sandbox CSP. Verified unauthenticated 401, own-company 200, other-company 404. |
| SEC-02 | High | Several routes mutated records using IDs without validating `companyId` or validating related records. | Fixed in reviewed routes for sales/returns, purchases, customer orders/repairs, raw materials/designs, production orders and AI alert/recommendation handling. Full route-by-route cross-tenant tests remain required. |
| SEC-03 | High | Module/user permissions were inconsistently checked by APIs. | A centralized current-module predicate now requires both company module enablement and the user's module flag for reviewed showroom/workshop APIs and outputs. Signed license entitlements and complete endpoint coverage remain absent. |
| SEC-04 | High | Manager access to owner settings allowed owner creation and company-wide configuration changes. | Fixed: settings API is owner-only. AI settings/automation controls are restricted to owner/manager; sensitive confirmations require approval permission. |
| SEC-05 | High | Local PostgreSQL was tied to app startup/console lifetime, causing repeat `PrismaClientInitializationError`. | Fixed: `scripts/ensure-local-postgres.mjs` starts local PostgreSQL detached, checks readiness, and is used by dev/start/worker scripts. Verified Ctrl+C on dev leaves database running and Prisma lookup succeeds. |
| SEC-06 | High | NPM production dependency scan reported 15 advisories: 8 high and 7 moderate, including Next/PostCSS, Zod, Prisma transitive dependencies and ExcelJS transitive dependencies. | Open. Review direct/transitive fixes and run regression tests; `npm audit fix --force` proposes breaking changes and was not run. |
| SEC-07 | High | Production key provisioning/rotation, renewal/device migration, branch quotas and complete entitlement coverage are not yet production-ready. Company booleans alone are not a commercial license. | Partially fixed: Ed25519 payload verification, installation/company binding, an owner-only import/status API, internal key generation/signing utilities and module/AI feature checks are present. No public key or customer license is configured in this workspace; production module APIs therefore deny access until a valid license is installed. |
| SEC-08 | High | DB setup uses the PostgreSQL `postgres` superuser with a static local password in setup defaults. | Open. Create a least-privilege app account, rotate credentials per installation, and limit database networking. |
| SEC-09 | High | No login rate limit, failed-login monitoring or MFA was found. Existing credentials retain a four-character compatibility minimum. | Partially fixed: persistent HMAC-keyed per-account throttling permits five failures per 15-minute window and locks for 15 minutes; first-run owner password requires 12 characters; Owner Control Center create/reset password enforces 8+ characters with bcrypt cost 12 and audit logging. IP/global throttles, failed-login event history, MFA and reauthentication remain open. |
| SEC-10 | High | Gemini voice/TTS integration can send user-provided data externally when configured; there is no explicit per-company consent, budget or usage control. Note: local `.env` contains an untracked provider API key (`git ls-files .env` verified empty). | Open. Rotate local provider key before commercial distribution, disable cloud use by default, and add explicit provider consent, encrypted secret storage, quotas, audit and data disclosure. |
| SEC-11 | Medium | Login screen exposed a shared demo password and prefilled credentials. | Fixed for new installs: blank login defaults, demo quick-login behind explicit build flags, demo seed requires a supplied 12+ character password, and a one-time owner setup endpoint is available only on an empty database. Existing demo accounts are not automatically deleted. |
| SEC-12 | Medium | Attachment backup, encryption/retention and verified restore flow are missing. | Partial fix: a missing/failed `pg_dump` now produces an explicit backup error; the incomplete JSON snapshot is no longer recorded as a database backup. Add attachments/configuration, integrity checks, encryption/retention and restore drills. |
| SEC-13 | Medium | API file upload handling lacks complete type/size/content validation; filenames/extensions are derived from supplied names. | Partially mitigated by opaque generated filenames and path checks; content validation, upload limits and malware/scanner policy remain open. |
| SEC-14 | Medium | No CSP baseline, request rate limiting, comprehensive security headers, secret scanning or dependency automation were found. | Open. Add production header policy, throttling, CI scans and security tests. |
| SEC-15 | Medium | No branch scope or PostgreSQL RLS exists. Company filtering is enforced in application code and is vulnerable to missed call sites. | Open. Add automated tenant tests and evaluate RLS with a non-superuser runtime account. |
| SEC-16 | Low | Lint script opens an interactive setup prompt; there is no deterministic lint CI gate. | Open. Configure ESLint and make lint noninteractive. |
| SEC-17 | High | Route-group pages previously relied on sidebar visibility for module access. | Fixed for direct URL access on showroom, manufacturing, accounts, AI Center and owner settings route subtrees using server layouts. API-level checks remain required and are retained. |

## Verified Checks

- Unauthorized file request returned 401; authenticated company file returned 200; altered company path returned 404.
- Authenticated dashboard API returned 200 after credentials sign-in.
- PostgreSQL remained active after stopping the dev process; the Prisma `user.findUnique()` query succeeded.
- `npm run typecheck` and production build passed after the prior database-start change. Re-run after all current edits before release.

## Limitations

This audit is a code review, not a penetration test. It does not validate production hosting, customer isolation under concurrency, legal compliance, dependency exploitability in deployed conditions, operating-system hardening, or commercial rights to bundled models/binaries. Do not market the application as fully secure until open findings are resolved and independently tested.
