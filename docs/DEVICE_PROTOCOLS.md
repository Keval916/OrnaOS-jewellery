# Orna SmartWeigh — Device Protocol Reference

Test any raw serial frame in **Settings → Hardware & Scales → Protocol Tester** (`POST /api/smartweigh/devices` with `action: "TEST_FRAME"`).

## Built-In Protocol Presets
1. **`SIMULATED_DEV`** — `9600 8N1`, sample: `ST,GS,+12.450 g`
2. **`GENERIC_ST_GS`** — `9600 8N1`, sample: `ST,GS,  10.250 g`
3. **`METTLER_MT_SICS`** — `9600 8N1`, sample: `S S      10.250 g`
4. **`AND_STANDARD`** — `2400 7E1`, sample: `ST,+00010.250 g`
5. **`OHAUS_CITIZEN_GENERIC`** — `9600 8N1`, sample: `   10.250 g`

## Supported Weight Units (Exact Decimal Conversion to Grams)
- `g` → × `1`
- `mg` → × `0.001`
- `ct` → × `0.2`
- `tola` → × `11.6638038`
- `oz` → × `28.349523125`

## Validation Rules
- Overload token (`OL`) → rejected with explicit error.
- Unstable frame (`US`, `?`, `D`) → rejected until stable.
- Stale readings (>30s old) → rejected.
- Zero / negative gross weight → rejected.
- Negative net weight (`stone + tare > gross`) → rejected.
- Exceeding device `maxCapacityG` → rejected.
