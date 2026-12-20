
# OrnaOS Implementation Plan

**Status date:** 2026-12-20. Work in small, testable milestones; preserve the current stack and working user flows. The pre-Phase-1 Git checkpoint is `4558c8a`; database dump: `backups/pre-phase1-20261220-141210.sql`.

## Phase 1 - Audit and Security (In Progress)

- [x] Record repository/security audit, current feature status, architecture and test findings.
- [x] Add a local PostgreSQL startup preflight to dev/start/worker entrypoints; detach DB process and wait for readiness.
- [x] Add company-scoped, authenticated upload access and private response headers.
- [x] Add centralized current module-access predicate and apply it to reviewed showroom/manufacturing APIs, selected AI tools, dashboard/search, PDFs and exports.
- [x] Scope reviewed record-ID mutations and foreign-key references to the active company.
- [x] Restrict owner settings, financial ledger access, AI control actions and sensitive voice/AI confirmations by role.
- [x] Add one-time owner setup for an empty database; use a 12-character minimum password and make demo seeding explicit with a supplied password.
- [x] Add persistent HMAC-keyed per-account login throttling with timed lockout.
- [x] Add Ed25519 license payload verification/import, per-installation binding, internal key-generation/signing tools and module/AI feature checks on reviewed routes.
- [x] Add server-side route layouts that reject direct URLs for showroom, manufacturing, accounts, AI Center and owner settings without role/module entitlements.
- [x] Allow signed Manufacturing-only users to access shared gold/silver rates and Ahmedabad live sync without opening Showroom routes.
- [ ] Complete route-by-route tenant/module/role audit and add automated negative authorization tests.
- [ ] Implement TOTP MFA, IP/global throttling, detailed failed-login audit and reauthentication for sensitive operations.
- [ ] Add branches, custom roles/per-action permissions, per-user AI grants, public-key deployment/rotation, license renewal/device migration and PostgreSQL RLS evaluation.
- [ ] Replace static superuser DB credentials with a per-install least-privilege app account; add CSP/security headers, secret scanning and safe provider consent.
- [ ] Include attachments/configuration in backups, encrypt archives, add integrity/retention and test restore workflows (backup now fails rather than creating an incomplete fallback).
- [ ] Resolve dependency advisories without forced incompatible upgrades; make lint noninteractive.

## Phase 2 - Core Workshop Operations

- [ ] Make metal custody a single authoritative, balanced, append-only domain service for vault, karigar, WIP, finished stock, scrap, refining and customer-owned metal.
- [ ] Validate purity conversions and all stock/ledger posting invariants with unit/property/concurrency tests.
- [ ] Add material batches, physical locations, customer-owned metal, partial custody transfers, receipt verification, reconciliations and approved reversals.
- [ ] Complete karigar statements, aging, labour liabilities, rework/QC history, subcontractors and role-scoped worker access.
- [ ] Add production routes, BOM, reservation, full split/merge genealogy, quality/hallmarking, costing and dispatch traceability.

## Phase 3 - Showroom and Owner Experience

- [ ] Add role-specific dashboards, daily closing, field-level access, archive/restore and complete master-data dependency checks.
- [ ] Add validated GST/HUID configuration/workflows only after domain/legal review; do not claim regulatory certification.
- [ ] Add import previews/rollback, customer demand matching and consent-based customer communications.
- [ ] Complete responsive, accessible, keyboard-first POS workflows and test with showroom staff.

## Phase 4 - Desktop Application

- [ ] Package the existing server-rendered Next.js app with Electron and a controlled local backend lifecycle.
- [ ] Implement secure preload/IPC, first-run setup, signed offline activation, OS credential storage and least-privilege service accounts.
- [ ] Build/test signed Windows installer, upgrade/uninstall, offline operation, native printing and backups.
- [ ] Add opt-in LAN mode with TLS and firewall/user guidance; keep local services loopback-only by default.

## Phase 5 - AI Intelligence

- [ ] Add feature-specific entitlements and employee AI permissions for text, voice, vision, automation, analytics and CAD.
- [ ] Add typed tool policy, permission validation, evidence links, approval, auditing and prompt-injection evaluations.
- [ ] Disable cloud processing by default; add explicit consent, encrypted provider settings, usage budgets, alerts and emergency pause.
- [ ] Evaluate local Gujarati/Hindi/English voice quality and provide manual fallback for all workflows.

## Phase 6 - AI Automation

- [ ] Use a persistent job queue with locks, retries, dedupe, dead-letter recovery and worker health monitoring.
- [ ] Implement manual/assisted/autopilot policies, global stop and action-specific limits/approvals.
- [ ] Audit every automated action and test idempotency, retries, failure recovery and scheduled backup results.

## Phase 7 - Computer Vision

- [ ] Create consented data collection, annotation policy, versioned train/validation/test splits and leakage controls.
- [ ] Train/evaluate commercially licensed models and document class metrics and failure cases.
- [ ] Deploy optional local inference; do not infer weight, purity, hallmark or gemstone authenticity.

## Phase 8 - Parametric CAD

- [ ] Validate template-based geometry, wall thickness, intersections and export integrity.
- [ ] Add revisions, dimensions, material density estimates and expert approval before production.
- [ ] Evaluate STEP export and engineering libraries/licensing before adoption.

## Phase 9 - Commercial Readiness

- [ ] Complete independent security review, test matrix, dependency/model/runtime license review and customer acceptance.
- [ ] Prove full backup/restore including attachments, migration rollback, offline install and data export.
- [ ] Publish accurate privacy, retention, support, pricing, license and tax/hallmark limitation documents.
- [ ] Do not release until all critical/high findings have an owner, evidence and passing verification.

