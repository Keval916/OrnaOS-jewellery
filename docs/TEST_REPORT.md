# OrnaOS Test Report

**Review date:** 2026-12-20

## Executed Checks

| Check | Result | Notes |
|---|---|---|
| TypeScript project check | Passed | `npm run typecheck` passed after Phase 1 route changes. |
| Production build | Passed | `npm run build` passed after Phase 1 route changes. |
| PostgreSQL startup preflight | Passed with caveat | Stopped/started bundled DB and confirmed readiness; stopping dev with Ctrl+C left DB up once. A later Windows 0xC000013A interruption was logged; signal source is not isolated, and preflight recovered the DB. |
| Prisma failing lookup | Passed after restart | `user.findUnique()` succeeds after preflight. |
| Authenticated dashboard API | Passed | Credentials flow returned 302 and `/api/dashboard` returned 200 before current route edits. |
| File endpoint authorization | Passed | Unauthenticated request 401; own company file 200/private; altered company path 404. |
| Showroom-only authorization | Passed | Seeded salesperson got 403 from `/api/manufacturing/orders`, 200 from `/api/products`, and no job-card search hits. |
| AI daily-report module isolation | Passed | Direct tool check with showroom-only context returned zero job-card and karigar-balance metrics. |
| First-run setup guard | Passed on populated DB | `/api/setup` returned `needsSetup: false`; POST returned 409 and did not create an account. Empty-database owner creation still needs an isolated integration test. |
| Default demo seed behavior | Passed | `npx tsx prisma/seed.ts` reported a safe skip when explicit demo mode/password were absent. |
| Persistent login throttling | Passed | Five invalid attempts for a disposable nonexistent email created an HMAC-keyed 15-minute lock; a sixth request did not increment the count. The test row was deleted afterward. |
| License signing/verifier | Passed | Temporary Ed25519 keys outside the repo signed the sample payload; matching company/install verified as `VALID`, a modified payload returned `INVALID`; temporary private keys were deleted. |
| License import and entitlement enforcement | Passed | Owner imported a valid SHOWROOM-only test license; showroom products returned 200, manufacturing and AI returned 403; the temporary LicenseRecord and test signing keys were removed. |
| Manufacturing rate access | Passed | Manufacturing-only user loaded `/manufacturing/rates` and `/api/rates` (200) while showroom product API returned 403 and showroom POS direct URL returned 404. |
| Production entitlement decisions | Passed | Pure policy check denied missing license modules, allowed signed module/features, and retained only CORE/REPORTS on an expired signed license. |
| Dependency audit | Failed release gate | `npm audit --omit=dev` reported 15 advisories (8 high, 7 moderate); no forced changes applied. |
| Lint | Not completed | `npm run lint` invokes Next's interactive ESLint setup prompt; interrupted without choosing or creating config. |

## Not Run

- Existing `scripts/verify-e2e.mjs` was not run against the user's live local DB because it creates products, sales, manufacturing orders and ledger records. It needs an isolated disposable test database.
- No unit or integration test files/framework were found in `src`, `prisma`, or `scripts`.
- Cross-company authorization, role matrix, simultaneous ledger posting, rollback, restore, AI-disabled and cloud-disabled tests remain outstanding.
- No Electron install/upgrade/uninstall, LAN/TLS, offline, model quality, accessibility or performance test has been executed.

## Required CI Gate

Add a disposable PostgreSQL test service; run Prisma schema setup, typecheck, configured noninteractive lint, unit/integration tests, Playwright flows, unauthorized direct API/module tests, cross-tenant tests, dependency/security scans and backup/restore verification. Test data must be isolated and cleaned up automatically.
