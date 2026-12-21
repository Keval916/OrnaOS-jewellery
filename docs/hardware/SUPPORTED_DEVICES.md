# Supported devices

**No device model is marked commercially supported yet.** Universal hardware compatibility is not claimed.

| Category | Status |
|---|---|
| Generic ASCII continuous scale (serial) | Implemented; tested with a pseudo-terminal fake scale only |
| Generic ASCII on-demand scale (serial) | Implemented; tested with a pseudo-terminal fake scale only |
| Network (TCP) scale | Implemented; not tested on hardware |
| Simulated scale | Implemented and tested |
| ZPL label printer (raw, network or serial) | Implemented; program validation tested, no physical printer tested |
| TSPL label printer | Implemented; program validation tested, no physical printer tested |
| Purity analysers | Not implemented (manual assay records only) |

A brand or model moves to "supported" only after its protocol profile has been tested on the actual device, and the result is written into `HARDWARE_TEST_REPORT.md` with the firmware version, cable/adapter and settings used.
