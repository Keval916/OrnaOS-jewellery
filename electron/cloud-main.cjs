"use strict";

/**
 * OrnaOS Cloud Desktop Wrapper (Zero-Setup Windows .exe)
 * Powered by Nexovio Digital Solutions
 *
 * Connects directly to https://orna-os-jewellery.vercel.app with
 * desktop shortcut, native printing, and offline license file import.
 */

const { app, BrowserWindow, Menu, dialog, shell, ipcMain } = require("electron");
const path = require("node:path");
const fs = require("node:fs");

const CLOUD_URL = process.env.ORNAOS_CLOUD_URL || "https://orna-os-jewellery.vercel.app";
let mainWindow = null;

function getLicenseStorePath() {
  return path.join(app.getPath("userData"), "ornaos-license.json");
}

function buildAppMenu() {
  const template = [
    {
      label: "OrnaOS",
      submenu: [
        {
          label: "Reload App",
          accelerator: "CmdOrCtrl+R",
          click: () => mainWindow?.reload(),
        },
        {
          label: "Import License File (.json)",
          click: async () => {
            const res = await dialog.showOpenDialog(mainWindow, {
              title: "Select OrnaOS License File (.json)",
              filters: [{ name: "License JSON", extensions: ["json"] }],
              properties: ["openFile"],
            });
            if (res.canceled || !res.filePaths[0]) return;
            try {
              const raw = fs.readFileSync(res.filePaths[0], "utf8");
              JSON.parse(raw); // validate JSON
              fs.writeFileSync(getLicenseStorePath(), raw, "utf8");
              dialog.showMessageBox(mainWindow, {
                type: "info",
                title: "License Attached",
                message: "OrnaOS license file attached successfully to this PC.",
              });
            } catch {
              dialog.showErrorBox("Invalid License", "The selected file is not a valid JSON license file.");
            }
          },
        },
        {
          label: "Print Current Page / PDF",
          accelerator: "CmdOrCtrl+P",
          click: () => mainWindow?.webContents.print({ silent: false, printBackground: true }),
        },
        { type: "separator" },
        {
          label: "Exit OrnaOS",
          role: "quit",
        },
      ],
    },
    {
      label: "View",
      submenu: [
        { role: "resetZoom" },
        { role: "zoomIn" },
        { role: "zoomOut" },
        { type: "separator" },
        { role: "togglefullscreen" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 700,
    title: "OrnaOS — Jewellery Business Operating System",
    backgroundColor: "#F8FAFC",
    icon: path.join(__dirname, "..", "public", "icons", "icon-512.png"),
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      webSecurity: true,
    },
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://wa.me/") || url.startsWith("https://api.whatsapp.com/")) {
      void shell.openExternal(url);
      return { action: "deny" };
    }
    if (url.startsWith(CLOUD_URL)) {
      return { action: "allow" };
    }
    if (url.startsWith("https://")) {
      void shell.openExternal(url);
    }
    return { action: "deny" };
  });

  void mainWindow.loadURL(CLOUD_URL);
  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

ipcMain.handle("ornaos:app-info", () => ({
  name: "OrnaOS Desktop (Cloud)",
  version: app.getVersion(),
  platform: process.platform,
  isDesktop: true,
  hasLocalLicense: fs.existsSync(getLicenseStorePath()),
}));

app.whenReady().then(() => {
  buildAppMenu();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
