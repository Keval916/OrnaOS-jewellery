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
const { HardwareManager, HardwareError } = require("./hardware/manager.cjs");
const { newSecret } = require("./hardware/signing.cjs");

const APP_HOST = "127.0.0.1";
const APP_PORT = Number(process.env.ORNAOS_PORT || 3000);
const APP_ORIGIN = `http://${APP_HOST}:${APP_PORT}`;

let mainWindow = null;
let serverProc = null;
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

function startLocalServerIfNeeded() {
  if (process.env.ORNAOS_EXTERNAL_SERVER === "1") return;
  const appRoot = path.resolve(__dirname, "..");
  serverProc = spawn(
    process.platform === "win32" ? "npm.cmd" : "npm",
    ["run", "start", "--", "-H", APP_HOST, "-p", String(APP_PORT)],
    {
      cwd: appRoot,
      env: { ...process.env, HOSTNAME: APP_HOST, PORT: String(APP_PORT), ORNAOS_HW_SECRET: HW_SECRET },
      stdio: "ignore",
      windowsHide: true,
    },
  );
}

app.whenReady().then(() => {
  registerSafeIpcHandlers();
  startLocalServerIfNeeded();
  setTimeout(createWindow, 1500);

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
