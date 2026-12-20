# OrnaOS Test Report

**Updated:** 2026-12-20  
**Scope:** Automated core logic verification + TypeScript static check.

## Automated Suites Executed

### 1. Core Logic Verification (`npx tsx scripts/verify-core-logic.ts`)
Result: **PASS (9/9 suites)**
1. **Ed25519 Offline License Verification**: Valid signature accepted; tampered `maxUsers` rejected (`INVALID`); cross-company binding rejected (`INVALID`).
2. **Prompt Injection Defense (`inspectPromptSafety`)**: English and Gujarati business queries allowed; system-prompt extraction, SQL DDL (`DROP TABLE`), and license-bypass prompts blocked.
3. **Audit Log Secret Redaction (`redactSensitiveData`)**: Redacts top-level `password` and nested `apiKey` fields while preserving non-sensitive fields.
4. **CSV/Excel Formula Injection Sanitization (`sanitizeSpreadsheetCell`)**: Neutralizes leading `=` formula payloads.
5. **Upload Validation (`validateUploadFile`)**: Accepts valid PNG; rejects path traversal (`../`) and executable MIME types.
6. **Field-Level RBAC (`canViewSensitiveField`)**: Allows `OWNER` access to `profitMargin`; denies `SALESPERSON` (`profitMargin`) and `KARIGAR` (`goldPurchaseRate`).
7. **Production Profit Simulator (`simulateOrderProfitability`)**: Verifies exact Decimal.js math for both `COMPANY_OWNED` and `CUSTOMER_OWNED` gold scenarios.
8. **CAD Manufacturability Validation (`validateCadDesign`)**: Flags sub-0.8mm wall thickness as `ERROR` and requires expert approval.
9. **Roboflow Vision Safe Default (`runRoboflowInference`)**: Confirms external cloud inference is disabled by default (`provider: "disabled"`) when `ORNAOS_ROBOFLOW_ENABLED` is unset.

### 2. TypeScript Typecheck (`npm run typecheck`)
Result: **PASS (exit code 0)**

### 3. Live HTTP Security & Health Checks (`http://localhost:3000`)
- `GET /api/health` → `200` (PostgreSQL connected)
- `GET /api/rates` (unauth) → `401`
- `GET /api/rates/ahmedabad-live` (unauth) → `401`
- `GET /api/manufacturing/gold-reconciliation` (unauth) → `401`
- `GET /api/ai/vision` (unauth) → `401`
- `GET /api/settings` (unauth) → `401`

## Remaining Release Tests Required
- Live PostgreSQL multi-tenant RLS & concurrent gold-ledger stress tests.
- Full Playwright E2E suite across Showroom-only, Manufacturing-only, and Complete Business licenses.
- Windows `OrnaOS-Setup.exe` installer packaging and clean-VM offline installation test.
- Code-signing certificate validation (commercial cost applies).
- Gujarati speech-to-text accuracy benchmark using recorded workshop audio.
