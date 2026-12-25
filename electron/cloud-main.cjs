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
let splashWindow = null;

function createSplashWindow() {
  splashWindow = new BrowserWindow({
    width: 420,
    height: 270,
    frame: false,
    transparent: false,
    alwaysOnTop: true,
    resizable: false,
    center: true,
    backgroundColor: "#0F172A",
    icon: path.join(__dirname, "..", "public", "icons", "icon-512.png"),
  });

  const html = `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    height: 100vh;
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    background: linear-gradient(135deg, #0F172A 0%, #1E1B4B 55%, #0F172A 100%);
    color: #fff;
    user-select: none;
    overflow: hidden;
  }
  .logo {
    width: 48px; height: 48px;
    border-radius: 12px;
    border: 1px solid rgba(201,163,92,0.5);
    background: rgba(79,70,229,0.28);
    display: flex; align-items: center; justify-content: center;
    margin-bottom: 14px;
    animation: pop 0.55s ease-out both;
  }
  .title {
    font-size: 13px; letter-spacing: 0.2em; color: #C9A35C; font-weight: 600;
    animation: pop 0.65s ease-out both;
  }
  .brand {
    font-size: 24px; font-weight: 800; margin-top: 4px; color: #F5E1B8;
    animation: pop 0.75s ease-out both;
  }
  .dots { display: flex; gap: 6px; margin-top: 14px; }
  .dot {
    width: 6px; height: 6px; border-radius: 50%; background: #C9A35C;
    animation: bounce 0.9s infinite ease-in-out;
  }
  .dot:nth-child(2) { animation-delay: 0.15s; background: #F5E1B8; }
  .dot:nth-child(3) { animation-delay: 0.3s; background: #818CF8; }
  .foot { font-size: 10px; color: #94A3B8; margin-top: 16px; letter-spacing: 0.04em; }
  @keyframes pop {
    from { opacity: 0; transform: translateY(8px) scale(0.96); }
    to { opacity: 1; transform: translateY(0) scale(1); }
  }
  @keyframes bounce {
    0%, 80%, 100% { transform: translateY(0); opacity: 0.5; }
    40% { transform: translateY(-6px); opacity: 1; }
  }
</style>
</head>
<body>
  <div class="logo">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#F5E1B8" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M11 3 8 9l4 13 4-13-3-6"/><path d="M2 9h20"/>
    </svg>
  </div>
  <div class="title">WELCOME TO</div>
  <div class="brand">OrnaOS</div>
  <div class="dots"><div class="dot"></div><div class="dot"></div><div class="dot"></div></div>
  <div class="foot">By Nexovio Digital Solutions</div>
</body>
</html>`;

  void splashWindow.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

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
    show: false,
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

  const revealMain = () => {
    if (splashWindow && !splashWindow.isDestroyed()) {
      splashWindow.close();
      splashWindow = null;
    }
    if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.isVisible()) {
      mainWindow.show();
      mainWindow.focus();
    }
  };
  // Always switch from splash -> login screen within 2.5s
  const splashTimer = setTimeout(revealMain, 2500);
  mainWindow.once("ready-to-show", () => {
    setTimeout(() => {
      clearTimeout(splashTimer);
      revealMain();
    }, 1800);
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
  createSplashWindow();
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
