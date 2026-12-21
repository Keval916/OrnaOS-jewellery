"use strict";

/**
 * OrnaOS Secure Electron Main Process
 * Nexovio Digital Solutions
 *
 * Security baseline:
 * - nodeIntegration: false
 * - contextIsolation: true
 * - sandbox: true
 * - Strict IPC allowlist & sender origin validation
 * - Loopback-only local server binding (127.0.0.1)
 */

const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const path = require("node:path");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const { HardwareManager, HardwareError } = require("./hardware/manager.cjs");
const { newSecret } = require("./hardware/signing.cjs");

const APP_HOST = "127.0.0.1";
const APP_PORT = Number(process.env.ORNAOS_PORT || 3000);
const APP_ORIGIN = `http://${APP_HOST}:${APP_PORT}`;

let mainWindow = null;
let serverProc = null;
let serverExitCode;
// Per-run secret shared only with the OrnaOS server this process starts. Signs every physical reading.
const HW_SECRET = newSecret();
const hardware = new HardwareManager({ secret: HW_SECRET });

function sendHardwareEvent(payload) {
  if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send("ornaos:hw-event", payload);
}
hardware.on("reading", (e) => sendHardwareEvent({ type: "reading", ...e }));
hardware.on("status", (e) => sendHardwareEvent({ type: "status", ...e }));

/** Run a hardware call and return a structured result instead of throwing across IPC. */
async function hwCall(event, fn) {
  if (!isTrustedSender(event)) return { ok: false, code: "UNTRUSTED_SENDER", message: "Untrusted IPC sender" };
  try {
    return { ok: true, data: await fn() };
  } catch (err) {
    const code = err instanceof HardwareError ? err.code : err && err.code ? String(err.code) : "ERROR";
    return { ok: false, code, message: err?.message || "Hardware error" };
  }
}

function isTrustedSender(event) {
  const frameUrl = event?.senderFrame?.url || "";
  return frameUrl.startsWith(APP_ORIGIN);
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "OrnaOS — Jewellery Business Operating System",
    backgroundColor: "#F8FAFC",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
    },
  });

  // Restrict navigation strictly to loopback OrnaOS origin
  mainWindow.webContents.on("will-navigate", (event, targetUrl) => {
    if (!targetUrl.startsWith(APP_ORIGIN)) {
      event.preventDefault();
    }
  });

  // Deny unexpected popups; open safe external HTTPS links in OS browser only when explicitly allowed
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  void mainWindow.loadURL(APP_ORIGIN);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

function registerSafeIpcHandlers() {
  ipcMain.handle("ornaos:app-info", (event) => {
    if (!isTrustedSender(event)) throw new Error("Untrusted IPC sender");
    return {
      name: "OrnaOS",
      version: app.getVersion(),
      platform: process.platform,
      isDesktop: true,
    };
  });

  ipcMain.handle("ornaos:select-backup-folder", async (event) => {
    if (!isTrustedSender(event)) throw new Error("Untrusted IPC sender");
    const result = await dialog.showOpenDialog(mainWindow, {
      title: "Select OrnaOS Backup Destination",
      properties: ["openDirectory", "createDirectory"],
    });
    if (result.canceled || !result.filePaths[0]) return null;
    return result.filePaths[0];
  });

  // ---- SmartWeigh hardware (allowlisted; every call is sender-checked and input-validated)
  ipcMain.handle("ornaos:hw-list-ports", (event) => hwCall(event, () => hardware.listPorts()));
  ipcMain.handle("ornaos:hw-test", (event, cfg) => hwCall(event, () => hardware.testDevice(cfg)));
  ipcMain.handle("ornaos:hw-start", (event, cfg) => hwCall(event, () => hardware.start(cfg)));
  ipcMain.handle("ornaos:hw-stop", (event, deviceId) => hwCall(event, () => hardware.stop(String(deviceId || "").slice(0, 64))));
  ipcMain.handle("ornaos:hw-status", (event, deviceId) => hwCall(event, () => hardware.status(String(deviceId || "").slice(0, 64))));
  ipcMain.handle("ornaos:hw-capture", (event, deviceId) =>
    hwCall(event, () => hardware.captureStable(String(deviceId || "").slice(0, 64), 10000)),
  );
  ipcMain.handle("ornaos:hw-print", (event, payload) =>
    hwCall(event, () => {
      if (!payload || typeof payload !== "object") throw new HardwareError("BAD_PAYLOAD", "Print request is missing");
      return hardware.printRaw(payload.target || {}, String(payload.program || ""));
    }),
  );

  ipcMain.handle("ornaos:print-current-page", (event) => {
    if (!isTrustedSender(event)) throw new Error("Untrusted IPC sender");
    mainWindow?.webContents.print({ silent: false, printBackground: true });
    return { ok: true };
  });
}

function serverDir() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "server", "standalone")
    : path.join(__dirname, "..", ".next-prod", "standalone");
}

function setupScriptPath() {
  return app.isPackaged
    ? path.join(process.resourcesPath, "setup", "setup-windows-install.ps1")
    : path.join(__dirname, "..", "scripts", "setup-windows-install.ps1");
}

function serverLogPath() {
  return path.join(app.getPath("userData"), "server.log");
}

function fail(title, message) {
  dialog.showErrorBox(title, message);
  app.exit(1);
}

/** Starts the bundled Next.js server with Electron's own runtime, so no Node or npm install is needed. */
function startLocalServer() {
  if (process.env.ORNAOS_EXTERNAL_SERVER === "1") return true;
  const dir = serverDir();
  const entry = path.join(dir, "server.js");
  if (!fs.existsSync(entry)) {
    fail("OrnaOS could not start", `The app files are missing (${entry}). Reinstall OrnaOS.`);
    return false;
  }
  if (!process.env.DATABASE_URL) {
    fail(
      "Database not set up",
      `Run this once, then open OrnaOS again:\n${setupScriptPath()}`,
    );
    return false;
  }
  const log = fs.openSync(serverLogPath(), "a");
  serverProc = spawn(process.execPath, [entry], {
    cwd: dir,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      HOSTNAME: APP_HOST,
      PORT: String(APP_PORT),
      ORNAOS_HW_SECRET: HW_SECRET,
    },
    stdio: ["ignore", log, log],
    windowsHide: true,
  });
  serverProc.on("exit", (code) => {
    serverExitCode = code ?? -1;
    serverProc = null;
  });
  return true;
}

/** Resolves once the local server answers. Rejects if it exits or does not answer in time. */
function waitForServer(timeoutMs = 120000) {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const attempt = () => {
      if (serverExitCode !== undefined) return reject(new Error(`The OrnaOS server stopped (code ${serverExitCode}).`));
      const req = http.get(`${APP_ORIGIN}/login`, (res) => {
        res.resume();
        resolve();
      });
      req.setTimeout(3000, () => req.destroy());
      req.on("error", () => {
        if (Date.now() - started > timeoutMs) return reject(new Error("The OrnaOS server did not start in time."));
        setTimeout(attempt, 500);
      });
    };
    attempt();
  });
}

app.on("before-quit", () => {
  if (serverProc) {
    serverProc.kill();
    serverProc = null;
  }
});

app.whenReady().then(async () => {
  registerSafeIpcHandlers();
  if (!startLocalServer()) return;
  try {
    await waitForServer();
  } catch (err) {
    fail(
      "OrnaOS could not start",
      `${err.message}\n\nDetails are in:\n${serverLogPath()}\n\nIf the database is not set up, run:\n${setupScriptPath()}`,
    );
    return;
  }
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  void hardware.stopAll();
  if (serverProc) {
    serverProc.kill();
    serverProc = null;
  }
  if (process.platform !== "darwin") app.quit();
});
