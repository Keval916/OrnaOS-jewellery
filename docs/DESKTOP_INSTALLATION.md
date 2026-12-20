# OrnaOS Desktop Installation

## Current State

OrnaOS is currently a local web application, not an Electron desktop application. The repository has Windows batch and PowerShell setup/start/stop scripts plus a Linux start script. No Electron runtime, builder configuration, installer artifact, secure preload or IPC implementation was found.

For an existing local development installation:

1. Run `powershell -ExecutionPolicy Bypass -File scripts\setup-local.ps1` once if the PostgreSQL runtime/data are not initialized.
2. Start the application with `npm run dev` for development or `start-ornaos.bat` for the packaged local workflow.
3. Use `http://localhost:3000`.
4. Stop the application with Ctrl+C; the PostgreSQL preflight starts its server detached. Use `stop-ornaos.bat` for the full scripted shutdown.

## Customer Installation Blockers

- A web-based one-time owner setup is available at `/setup` on an empty database. The Electron installer and a native first-run wizard are not implemented.
- Demo data is no longer seeded during normal setup; isolated demo seeding requires explicit mode and a caller-supplied password.
- PostgreSQL setup uses a static local superuser credential and does not create a least-privilege application role.
- `.env` is local and Git-ignored; setup generates an Auth.js secret when creating a new `.env`. A signed license verification/import foundation exists, but key provisioning, offline renewal/migration and packaged activation are not complete.
- The current backup flow does not include attachments/configuration and has no verified restore UI.
- Runtime download provenance, checksums/signatures, commercial notices and model licenses require release engineering.
- Windows code signing, automatic update signing and installer tests are absent.

## Electron Target Design

Package the existing Next.js server and shared UI with an explicit local backend lifecycle; do not assume static export. Keep `nodeIntegration: false`, `contextIsolation: true`, sandbox enabled where compatible, strict CSP, allowlisted typed IPC, validated sender/origin, no arbitrary shell access and OS-backed secret storage. Bind local services to loopback by default. A LAN mode must require explicit configuration, TLS, firewall instructions and per-user authentication.

## Release Gate

Do not distribute an installer until first-run credentials, least-privilege database access, signed license validation, safe migrations, backup/restore, offline operation, accessibility, Windows clean install/upgrade/uninstall tests and third-party notices pass.
