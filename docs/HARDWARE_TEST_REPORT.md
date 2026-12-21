# Orna SmartWeigh — Hardware Test Report

Date: 2026-12-21
Environment: Windows 11, PostgreSQL 18 (isolated project cluster, port `5433`), Next.js 15.5.31.

## Completed Automated & Schema Verifications
- **Database Migration (`npm run db:push`):** All 10 SmartWeigh tables synced cleanly in PostgreSQL (`DeviceProtocolProfile`, `WeighingStation`, `HardwareDevice`, `WeightMeasurement`, `CalibrationRecord`, `WeightOverride`, `JewelleryTag`, `PrintJob`, `PurityTestResult`, `DeviceAuditLog`).
- **TypeScript Strict Check (`npm run typecheck`):** Executed after full implementation (see final turn summary).
- **Electron Security Review:** Restricted `contextBridge` allowlist confirmed in `electron/preload.cjs`; no raw shell/serial access exposed to AI tool registry.

## Pending Physical Hardware Certification Tests
Before marking any commercial device model as officially supported:
1. Verify live RS232/USB serial cable capture with target scale brand/model.
2. Confirm continuous stability sample count & overload error frames.
3. Verify disconnect/reconnect recovery and Windows thermal printer raw ZPL/TSPL spooling.
4. Complete applicable Legal Metrology / BIS stamping compliance review for commercial billing stations.
