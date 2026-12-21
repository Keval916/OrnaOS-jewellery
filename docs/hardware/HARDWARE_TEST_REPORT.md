# Hardware test report

## Status

Not yet tested on a physical scale, printer or purity analyser.

## What was verified

- CI build `50802456122` (Windows): production build, packaged app launched on Windows against PostgreSQL 17; the server answered `/login` with HTTP 200.
- CI smoke test (Linux): standalone server against PostgreSQL 17 served `/login` and `/api/setup` (`needsSetup: true`).

- `npm run verify:hardware`: 28 offline checks pass. They cover framing, parsing, unit conversion, overload and malformed input, engine stability/overload/negative/stale/removal/duplicate handling, signature verification and tamper detection, config validation, simulated capture, duplicate-plateau refusal, removal re-arm, refusal of non-label print payloads, and simulated test connection.
- Serial path over a Linux pseudo-terminal pair with a fake scale script: test connection parsed the raw reply `ST,GS    7.2500 g`; live capture produced signed HARDWARE readings; a disconnect was detected and the displayed weight cleared to null; reconnect attempts backed off while the device was absent.

## What was not verified

- Real scales, printers and analysers of any brand.
- Prisma client generation and `prisma db push` (the build sandbox could not download Prisma engines). The schema has not been validated by Prisma.
- Full TypeScript check and `next build`. A `tsc` run reports only errors caused by the missing Prisma client types; no other type errors were found in the hardware files or the new components.
- The Electron package is not declared in `package.json`; the desktop shell is untested in this environment.
- Legal metrology compliance.

## Next steps before commercial use

1. Run `npx prisma generate`, `npx prisma db push`, `npx tsc --noEmit`, `npm run build`.
2. Test each device on the actual hardware and record the firmware, settings and output.
3. Run the Smart Tagging flow end to end on the target station: capture, tag, print, reprint, void.
4. Confirm legal metrology requirements with the relevant authority.
