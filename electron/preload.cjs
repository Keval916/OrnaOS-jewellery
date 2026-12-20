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
}));
