"use strict";

const { contextBridge, ipcRenderer } = require("electron");

/**
 * Restricted preload bridge for OrnaOS desktop.
 * Only explicitly allowlisted IPC channels are exposed to the renderer.
 */
/**
 * SmartWeigh bridge. The renderer never receives ipcRenderer or any port object: it can only
 * list ports, test/start/stop devices, capture a stable reading, and send a ZPL/TSPL program.
 */
const hardware = Object.freeze({
  listPorts: () => ipcRenderer.invoke("ornaos:hw-list-ports"),
  testDevice: (config) => ipcRenderer.invoke("ornaos:hw-test", config),
  startDevice: (config) => ipcRenderer.invoke("ornaos:hw-start", config),
  stopDevice: (deviceId) => ipcRenderer.invoke("ornaos:hw-stop", deviceId),
  deviceStatus: (deviceId) => ipcRenderer.invoke("ornaos:hw-status", deviceId),
  captureStable: (deviceId) => ipcRenderer.invoke("ornaos:hw-capture", deviceId),
  printProgram: (target, program) => ipcRenderer.invoke("ornaos:hw-print", { target, program }),
  onEvent: (callback) => {
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("ornaos:hw-event", listener);
    return () => ipcRenderer.removeListener("ornaos:hw-event", listener);
  },
});

contextBridge.exposeInMainWorld("ornaDesktop", Object.freeze({
  getAppInfo: () => ipcRenderer.invoke("ornaos:app-info"),
  selectBackupFolder: () => ipcRenderer.invoke("ornaos:select-backup-folder"),
  printCurrentPage: () => ipcRenderer.invoke("ornaos:print-current-page"),
  hardware,
}));
