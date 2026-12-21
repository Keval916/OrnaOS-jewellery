# Orna SmartWeigh — Supported Devices & Certification Status

> **Important:** OrnaOS does **not** claim universal hardware compatibility. Every physical scale, thermal printer, or XRF analyzer model must be tested with real hardware and verified against applicable Legal Metrology regulations before commercial deployment.

| Category | Profile / Standard | Connection | Status |
|---|---|---|---|
| Dev Simulator | `OrnaOS SIM-600G` | `SIMULATED_DEV` | **Implemented (Testing/Demo Only)** |
| RS232 Weighing Scales | Generic ST/US,GS Continuous ASCII | `RS232_SERIAL` / `USB_SERIAL` | **Protocol Adapter Ready — Hardware Cert Required** |
| RS232 Weighing Scales | Mettler-Toledo MT-SICS | `RS232_SERIAL` / `USB_SERIAL` | **Protocol Adapter Ready — Verify Per Model** |
| RS232 Weighing Scales | A&D FX-i / FZ-i Standard | `RS232_SERIAL` / `USB_SERIAL` | **Protocol Adapter Ready — Verify Per Model** |
| RS232 Weighing Scales | Ohaus / Citizen / Contech Generic ASCII | `RS232_SERIAL` / `USB_SERIAL` | **Protocol Adapter Ready — Verify Per Model** |
| Thermal Label Printers | ZPL (Zebra-compatible, 203 dpi) | Windows Print / Raw | **Template Generator Implemented** |
| Thermal Label Printers | TSPL (TSC / Godex / Argox) | Windows Print / Raw | **Template Generator Implemented** |
| Barcode / QR Scanners | USB HID Keyboard Wedge | `USB_HID` | **Supported in POS, Job Cards & Worker Mode** |
| Gold Purity Analyzers | XRF / Fire Assay / Touchstone | Manual / Import Adapter | **Record & Verification Workflow Implemented** |
