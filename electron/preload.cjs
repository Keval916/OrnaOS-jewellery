"use strict";

const { contextBridge, ipcRenderer } = require("electron");

/**
 * Restricted preload bridge for OrnaOS desktop.
 * Only explicitly allowlisted IPC channels are exposed to the renderer.
 */
contextBridge.exposeInMainWorld("ornaDesktop", Object.freeze({
  getAppInfo: () => ipcRenderer.invoke("ornaos:app-info"),
  selectBackupFolder: () => ipcRenderer.invoke("ornaos:select-backup-folder"),
  printCurrentPage: () => ipcRenderer.invoke("ornaos:print-current-page"),
  // Restricted SmartWeigh hardware bridge (allowlisted commands only; never exposed to AI tools)
  smartWeigh: Object.freeze({
    listSerialPorts: () => ipcRenderer.invoke("ornaos:smartweigh:list-ports"),
    connectScale: (config) => ipcRenderer.invoke("ornaos:smartweigh:connect", config),
    readWeight: (deviceId) => ipcRenderer.invoke("ornaos:smartweigh:read", deviceId),
    disconnectScale: (deviceId) => ipcRenderer.invoke("ornaos:smartweigh:disconnect", deviceId),
    sendRawPrinterJob: (payload) => ipcRenderer.invoke("ornaos:smartweigh:print", payload),
  }),
}));
