# ROUTE_PERMISSION_MATRIX — OrnaOS Mission No. 1 (Baseline `6cbb6f9`)

- **Audit Date:** 2027-01-01
- **Commit:** `6cbb6f95972db955b2e2cb009df53bda73853267` (`main`, clean working tree)
- **Total API Route Files:** **93**
- **Summary Counts:** `noAuth=6`, `noTenant=10`, `noModuleGate=38`, `noRoleCheck=55`, `mutationsWithoutTx=53`, `mutationsWithoutIdempotency=59`

> Static source scan (read-only). Presence of `companyId`, `hasModuleAccess`, or `$transaction` in a file does **not** prove every HTTP method or branch inside that file enforces it (see F01, F02, F03, F07, F08 in `RISK_REGISTER.md`).

| Route | Methods | Auth | Module Gate | Role Check | Tenant (`companyId`) | `$transaction` | Idempotency | Audit |
|---|---|---|---|---|---|---|---|---|
| `/api/account/password-otp` | POST | SESSION | NO | NO | YES | NO | NO | YES |
| `/api/account/sessions` | GET,POST | SESSION | NO | YES | YES | NO | NO | YES |
| `/api/accounts` | GET,POST,PATCH | SESSION | YES | YES | YES | YES | YES | YES |
| `/api/ai/assistant` | POST | SESSION | YES | YES | YES | NO | NO | NO |
| `/api/ai/control-center` | GET,POST | SESSION | YES | YES | YES | NO | YES | NO |
| `/api/ai/image-recognize` | POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/ai/issue-resolver` | GET,POST | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/ai/ocr-scan` | POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/ai/price-autofill` | POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/ai/vision-tag-read` | POST | SESSION | NO | NO | NO | NO | NO | NO |
| `/api/ai/vision` | GET,POST | SESSION | YES | NO | NO | NO | NO | NO |
| `/api/ai/voice/confirm` | POST | SESSION | YES | NO | YES | YES | YES | YES |
| `/api/ai/voice` | POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/ai/voice/tts` | POST | SESSION | YES | NO | NO | NO | NO | NO |
| `/api/approvals` | GET,POST,PATCH | SESSION | NO | YES | YES | YES | NO | YES |
| `/api/auth/[...nextauth]` | — | PUBLIC/NONE | NO | NO | NO | NO | NO | NO |
| `/api/auth/forgot-password` | POST | PUBLIC/NONE | NO | NO | YES | NO | NO | YES |
| `/api/bi/business-simulator` | POST | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/bi/dead-stock` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/bi/profit-leakage` | GET,POST | SESSION | NO | YES | YES | NO | NO | YES |
| `/api/bi/settlement-scanner` | POST | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/cron/automations` | GET | CRON | NO | NO | YES | NO | NO | NO |
| `/api/customer-experience/lineage/[token]` | GET | PUBLIC/NONE | NO | NO | NO | NO | NO | NO |
| `/api/customer-experience/public` | GET,POST | PUBLIC/NONE | NO | NO | YES | NO | NO | NO |
| `/api/customer-experience` | GET,POST | SESSION | YES | YES | YES | YES | YES | YES |
| `/api/customer-experience/stone-certificate` | POST,PATCH | SESSION | YES | YES | YES | NO | NO | NO |
| `/api/dashboard` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/enterprise/einvoice` | GET,POST,PATCH | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/enterprise/loyalty` | GET,POST,PATCH | SESSION | YES | NO | YES | YES | NO | NO |
| `/api/enterprise/outsourcing` | GET,POST,PATCH | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/enterprise/rfid` | GET,POST,PATCH | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/enterprise/targets` | GET,POST,DELETE | SESSION | YES | YES | YES | NO | NO | NO |
| `/api/enterprise/transfers` | GET,POST,PATCH | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/exchange-repairs` | GET,POST | SESSION | YES | NO | YES | YES | YES | NO |
| `/api/files/[...path]` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/health` | GET | PUBLIC/NONE | NO | NO | NO | NO | NO | NO |
| `/api/i18n/translate` | POST | SESSION | NO | NO | NO | NO | NO | NO |
| `/api/manufacturing/customer-gold` | GET,POST | SESSION | NO | NO | YES | NO | NO | YES |
| `/api/manufacturing/defect-dna` | POST | SESSION | YES | NO | YES | NO | NO | YES |
| `/api/manufacturing/gold-reconciliation` | GET | SESSION | YES | YES | YES | NO | NO | NO |
| `/api/manufacturing/job-cards/[id]/pdf` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/manufacturing/job-cards` | GET,POST | SESSION | YES | YES | YES | YES | YES | YES |
| `/api/manufacturing/karigar-performance` | GET | SESSION | YES | YES | YES | NO | NO | NO |
| `/api/manufacturing/karigar-routing` | GET,POST | SESSION | YES | YES | YES | YES | NO | YES |
| `/api/manufacturing/karigars` | GET,POST | SESSION | YES | YES | YES | YES | NO | YES |
| `/api/manufacturing/materials-designs` | GET,POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/manufacturing/melting-planner` | GET,POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/manufacturing/orders` | GET,POST | SESSION | YES | YES | YES | YES | YES | YES |
| `/api/manufacturing/profit-simulator` | POST | SESSION | YES | NO | NO | NO | NO | NO |
| `/api/movement/journal` | GET,POST | SESSION | NO | YES | YES | NO | YES | NO |
| `/api/movement/section7` | GET,POST | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/ornabooks` | GET,POST | SESSION | YES | YES | YES | NO | NO | YES |
| `/api/ornabooks/tally` | GET,POST | SESSION | YES | YES | YES | NO | NO | NO |
| `/api/owner/briefing` | GET | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/owner/continuity` | GET,POST | SESSION | NO | YES | YES | NO | NO | YES |
| `/api/parties` | GET,POST | SESSION | YES | NO | YES | YES | YES | YES |
| `/api/pdf/preview` | POST | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/products` | GET,POST,PATCH,DELETE | SESSION | YES | NO | YES | NO | YES | YES |
| `/api/products/tags-pdf` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/purchases` | GET,POST | SESSION | YES | NO | YES | YES | YES | YES |
| `/api/rates/ahmedabad-live` | GET,POST | SESSION | YES | YES | YES | NO | NO | YES |
| `/api/rates` | GET,POST | SESSION | YES | YES | YES | NO | NO | YES |
| `/api/reports/export` | GET | SESSION | YES | YES | YES | NO | NO | NO |
| `/api/sales/[id]/pdf` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/sales` | GET,POST | SESSION | YES | YES | YES | YES | YES | YES |
| `/api/search` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/settings/backups/[id]` | GET | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/settings/language` | POST | SESSION | NO | NO | NO | NO | NO | NO |
| `/api/settings/license` | GET,POST | SESSION | NO | YES | YES | NO | NO | YES |
| `/api/settings` | GET,POST | SESSION | NO | YES | YES | YES | NO | YES |
| `/api/setup` | GET,POST | PUBLIC/NONE | NO | NO | YES | YES | NO | YES |
| `/api/showroom/budget-finder` | POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/showroom/display-planner` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/showroom/jewellery-dna` | POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/showroom/memos` | GET,POST | SESSION | NO | NO | YES | NO | NO | NO |
| `/api/showroom/rate-locks` | GET,POST | SESSION | NO | NO | YES | NO | NO | NO |
| `/api/showroom/schemes` | GET,POST | SESSION | NO | NO | YES | YES | NO | NO |
| `/api/showroom/stones` | GET,POST | SESSION | YES | YES | YES | YES | YES | YES |
| `/api/showroom/wedding-builder` | POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/smartweigh/devices` | GET,POST | SESSION | NO | YES | YES | NO | NO | YES |
| `/api/smartweigh/measurements` | GET,POST | SESSION | NO | NO | YES | NO | YES | YES |
| `/api/smartweigh/purity-tests` | GET,POST | SESSION | NO | NO | YES | NO | NO | YES |
| `/api/smartweigh/tags` | GET,POST | SESSION | NO | NO | YES | YES | NO | YES |
| `/api/stones/finder` | GET,POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/stones` | GET,POST | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/superadmin/license` | GET | SESSION | NO | YES | YES | NO | NO | YES |
| `/api/superadmin/populate-extra` | POST | SESSION | NO | YES | YES | NO | NO | NO |
| `/api/superadmin/populate-sample` | POST | SESSION | NO | YES | YES | YES | YES | NO |
| `/api/superadmin` | GET,POST,PATCH,DELETE | SESSION | NO | YES | YES | YES | NO | YES |
| `/api/tally` | GET,POST | SESSION | YES | NO | YES | YES | NO | YES |
| `/api/universal-scan` | GET | SESSION | YES | NO | YES | NO | NO | NO |
| `/api/vault-register` | GET,POST | SESSION | NO | NO | YES | NO | NO | NO |
| `/api/whatsapp/send` | GET,POST | SESSION | YES | NO | NO | NO | NO | NO |