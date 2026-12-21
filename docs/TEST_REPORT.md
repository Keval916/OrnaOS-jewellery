# OrnaOS Comprehensive A-to-Z Verification Report

**Updated:** 2026-12-21  
**Environment:** Windows local (`localhost:3000`, PostgreSQL 17.12 on `localhost:5432`)

## Bugs Found & Fixed During This Audit

1. **Missing default stages & automation rules on fresh setups (`CRITICAL`)**
   - `POST /api/setup` previously created only `Company` + `User` + `AuditLog`, leaving `ProductionStageConfig` and `AutomationSetting` empty (`0` rules across both companies).
   - **Fix:** Added [bootstrap.ts](file:///c:/Users/keval/Desktop/OrnaOS-jewellery/src/lib/bootstrap.ts) (`ensureCompanyDefaults`), wired into `POST /api/setup`, and backfilled existing companies (`12` stages, `22` automation rules).
2. **Wrong-karigar fallback on voice gold confirmation (`CRITICAL`)**
   - `POST /api/ai/voice/confirm` previously fell back to `allKarigars[0]` if a spoken karigar name wasn't matched.
   - **Fix:** Strict name/first-token matching; returns `404` if a named karigar is not found or `400` if omitted.
3. **Simulated weight acceptance on SmartWeigh backend (`HIGH`)**
   - Removed `"SIMULATED_DEMO"` from both `POST /api/smartweigh/tags` and `POST /api/smartweigh/measurements` Zod enums (and removed `Simulate Dev Reading` UI). Only real `"HARDWARE_SCALE"` and `"MANUAL_ENTRY"` readings are accepted.
4. **Transient `HTTP 503` resilience in Gemini Voice Agent (`MEDIUM`)**
   - Added fallback chain in `geminiVoiceAgentTurn()` (`textModel` → `gemini-3.1-flash-lite` → `gemini-2.5-flash-lite` → `gemini-3-flash-preview`).
   - Added automatic fallback to live Ahmedabad bullion rates (`fetchAhmedabadLiveRates()`) inside `/api/ai/voice` when company `MetalRate` rows are empty.
5. **Roboflow classification probability cutoff (`HIGH`)**
   - `ornaos-jewellery-types/2` (10-class ViT trained on ~108 images) returned `top: "Gents Ring"` (`13.2%`), which was previously hidden by `minConfidence: 0.35`. Fixed to query `?confidence=1` and always show Top-5 ranked predictions with honest low-confidence guidance.

## Live End-to-End Verification Results

| Suite / Check | Result | Evidence |
|---|---|---|
| **DB Defaults Backfill** | **PASS** | `2` companies, `12` production stages (`6` each), `22` automation rules (`11` each) |
| **Exact Decimal Calculations** | **PASS** | Purity (`9.1600g`, `19.1250g`), GST (`₹82,400.00`), SmartWeigh net/fine/valuation (`10.0000g`, `9.1600g`, `₹78,500.00`), rejects `stone > gross` |
| **Indic → English Name Extraction** | **PASS** | `Salman`, `Mehulbhai Patel`, strips `nanbar`, `karone`, `mobail`, KYC & city words |
| **Pure Gujarati Gemini TTS → STT** | **PASS** | `gemini-3.8-flash-lite-tts` (`Aoede`, `213,200` bytes WAV) → STT: `નમસ્તે, સલમાને 5 ગ્રામ 22 કેરેટ સોનું આયપૂછે?` |
| **Gemini Voice Agent Live Turn** | **PASS** | `QUERY` → `સલમાન ફ્રી છે (active jobs: 0/5, 0 pieces, બાકી સોનું: 0.00g).` |
| **Automation Engine Execution** | **PASS** | `low_stock_alerts` executed on `Harshit Jwellers` (`status: SUCCESS`) |
| **Roboflow Live Classification** | **PASS** | `ornaos-jewellery-types/2` → `#1 Gents Ring (13.2%)` |
| **Core Security/Logic Suite** | **PASS** | `npx tsx scripts/verify-core-logic.ts` → **9/9 suites passed** |
| **TypeScript Static Check** | **PASS** | `npm run typecheck` → exit code `0` |

## Honest Remaining Commercial / External Items (Cannot Be Automated Without Real Data/Hardware)

- **Roboflow Custom Datasets Needed:** Only `ornaos-jewellery-types/2` (classification, 108 images) is custom trained. **Component Detection**, **Quality Inspection (QC)**, and **Production Tray Counting** still require real labeled workshop photographs uploaded to `app.roboflow.com` before they can detect scratches, damaged prongs, missing stones, or tray counts. Adding more photos per class to `ornaos-jewellery-types` will also raise classification confidence well above `13%`.
- **Key Rotation:** Both `ROBOFLOW_API_KEY` and `GEMINI_API_KEY` in `.env.local` were pasted in chat during debugging — rotate both before commercial deployment.
- **Physical Scale Hardware Test:** Web Serial (`HARDWARE_SCALE`) requires testing against your exact physical USB/Bluetooth weighing scale model (baud rate/output string format).
- **Desktop Installer & Code Signing:** Clean Windows VM install test for `OrnaOS-Setup.exe` and commercial Authenticode certificate remain required before shipping.
- **Background Worker Lifetime:** For continuous 24/7 background automations when the browser is closed, run `npm run worker` as a Windows service/startup task (or via `start-ornaos.bat`).
