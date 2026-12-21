# SmartWeigh hardware integration

SmartWeigh connects Ornaos to weighing scales and label printers so that a gold weight is read from the device, signed, stored once, and used to create a tagged product.

## What is implemented

- **Desktop bridge (Electron main process).** Owns all serial (RS-232 / USB-serial via `serialport`), TCP and simulated connections. The web app cannot open ports itself.
- **Protocol parsing.** Generic ASCII continuous and on-demand profiles. Frames are split on line endings and the weight is found anywhere in the line, so status prefixes such as `ST,GS` are handled. Values are converted to grams with exact decimal arithmetic.
- **Weight engine.** A reading is STABLE only when enough readings fall within the stability window and tolerance and the device does not report unstable. Overload, negative, invalid and stale readings are rejected. Reads below 0.05 g count as EMPTY, which re-arms continuous tagging.
- **Never fabricates weight.** When a device disconnects, its weight is cleared at once and capture is refused until it reconnects.
- **Signed readings.** The desktop app signs each captured stable reading with a per-run HMAC secret. The server accepts HARDWARE and SIMULATED readings only with a valid signature, and each nonce is stored once, so a reading cannot be replayed or edited.
- **Manual weights.** Recorded with a reason, marked `MANUAL`, never treated as a scale reading. Requires a separate permission.
- **Smart Tagging.** Capture → stone weight → verified purity → save. Creates the product, a unique tag and an opening stock movement in one transaction. Printing is a separate step, so a failed print never creates a second product.
- **Label printing.** ZPL and TSPL programs are built on the server from stored data. Free text is sanitised to remove printer control characters. Only programs of those two forms are accepted by the desktop printer function.
- **Audit.** Device events (connect, calibration, tag, print, void, reprint) are written to `DeviceAuditLog`; tags and corrections are also written to the general audit log.
- **Access control.** Every route uses `hardwareGuard`: signed-in user, a licensed module (Showroom or Manufacturing), and a `hardware.*` permission. The owner bypasses permission checks as elsewhere in the app.

## What is not implemented yet

- Purity analyser adapters. Only manual assay records and verification exist.
- AI camera and voice features. These are deliberately absent. No weight or purity is estimated from photos.
- Manufacturing (karigar issue/receipt, vault) and showroom (purchase inward, stock verification) integrations.
- A two-person approval flow for weight corrections. The approver currently acts in one step.
- Calibration against a certified weight set is recorded by hand; no automatic calibration routine.

## Running it

1. `npx prisma db push` against the database (the repo does not use migrations).
2. `npm run verify:hardware` runs the 28 offline checks (framing, parsing, engine, signing, printer safety, simulated capture).
3. Start the desktop app. Open **Hardware & Devices**, add a scale, press **Detect** for the port, then **Test connection** and check the raw reply.
4. Open **Showroom → Smart Tagging** and capture a weight.

## Legal and commercial use

Before using a scale for commercial billing, check the applicable legal metrology requirements in your jurisdiction, including calibration, approval and seal rules. Ornaos does not certify any device.

See also: `SUPPORTED_DEVICES.md`, `DEVICE_PROTOCOLS.md`, `HARDWARE_TEST_REPORT.md`.
