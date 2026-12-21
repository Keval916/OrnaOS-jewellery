# Orna SmartWeigh — Hardware Integration Guide

Orna SmartWeigh is the shared offline-first hardware integration service for **OrnaOS** (Showroom, Manufacturing, and Combined Editions).

## Architecture
- **Database Models (`prisma/schema.prisma`):** `DeviceProtocolProfile`, `WeighingStation`, `HardwareDevice`, `WeightMeasurement`, `CalibrationRecord`, `WeightOverride`, `JewelleryTag`, `PrintJob`, `PurityTestResult`, `DeviceAuditLog`.
- **Protocol & Validation Engine (`src/lib/smartweigh/`):**
  - `protocols.ts` — modular serial frame parser, unit conversions (`g`, `mg`, `ct`, `tola`, `oz`), overload & stability detection.
  - `weight-engine.ts` — exact `decimal.js` arithmetic, stale/zero/negative/capacity validation, fine-gold equivalent & valuation calculation.
  - `labels.ts` — thermal printer payload generators for **ZPL** (Zebra-compatible) and **TSPL** (TSC/Godex/Argox-compatible).
- **Electron IPC (`electron/preload.cjs`):** Restricted allowlisted `window.ornaDesktop.smartWeigh` bridge using `contextBridge` with strict context isolation. AI tools never have direct access to serial ports, OS commands, or printer ports.

## Operating Modes & Provenance
Every recorded measurement is permanently tagged with its exact source:
- `HARDWARE_SCALE` — verified serial/USB/HID/TCP reading from a connected physical device.
- `MANUAL_ENTRY` — operator-entered fallback reading when hardware is unavailable.
- `SIMULATED_DEMO` — clearly labeled simulated development scale for testing workflows.

OrnaOS **never** fabricates weights when a scale is disconnected and **never** infers physical weight, purity, or authenticity from photographs.

## API Endpoints
- `GET/POST /api/smartweigh/devices` — device configuration, weighing stations, calibration logs, live protocol frame testing.
- `GET/POST /api/smartweigh/measurements` — idempotent measurement capture with exact-decimal validation & audit logging.
- `GET/POST /api/smartweigh/tags` — unique tag creation, barcode/QR payload generation, ZPL/TSPL print job queueing & audited reprinting (zero stock duplication).
- `GET/POST /api/smartweigh/purity-tests` — optional XRF/Fire Assay/Touchstone readings with surface-limitation disclaimers.
