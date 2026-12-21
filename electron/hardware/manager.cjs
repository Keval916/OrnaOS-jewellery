"use strict";

/**
 * SmartWeigh hardware manager (Electron main process only).
 *
 * Owns every physical connection: serial (RS232 / USB-serial via serialport), TCP/IP scales and
 * printers, and a clearly labelled SIMULATED device for development. The renderer never touches
 * ports; it talks to this manager through the allowlisted IPC channels in main.cjs.
 */

const net = require("node:net");
const { EventEmitter } = require("node:events");
const { splitFrames, parseLine, resolveProfile, describeRaw } = require("./protocols.cjs");
const { WeightEngine } = require("./engine.cjs");
const { signReading, rawHash, newNonce } = require("./signing.cjs");

const PORT_PATTERN = /^(COM\d{1,3}|\/dev\/(tty|cu)[A-Za-z0-9._-]{1,40})$/;
const ALLOWED_BAUD = [1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200];
const MAX_PRINT_BYTES = 16 * 1024;
const DISCONNECT_MS = 5000;

class HardwareError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

/** Validate and normalize a device configuration coming from the renderer. */
function normalizeConfig(input) {
  if (!input || typeof input !== "object") throw new HardwareError("BAD_CONFIG", "Device configuration is missing");
  const cfg = {
    deviceId: String(input.deviceId || "").slice(0, 64),
    name: String(input.name || "Scale").slice(0, 80),
    connection: String(input.connection || "SERIAL"),
    protocolKey: input.protocolKey ? String(input.protocolKey) : "generic-ascii-continuous",
    customProfile: input.customProfile && typeof input.customProfile === "object" ? input.customProfile : null,
    serialPort: input.serialPort ? String(input.serialPort) : null,
    baudRate: Number(input.baudRate || 9600),
    dataBits: Number(input.dataBits || 8),
    stopBits: Number(input.stopBits || 1),
    parity: String(input.parity || "none"),
    flowControl: String(input.flowControl || "none"),
    tcpHost: input.tcpHost ? String(input.tcpHost) : null,
    tcpPort: input.tcpPort ? Number(input.tcpPort) : null,
    maxCapacityG: String(input.maxCapacityG ?? "1000"),
    stableTolG: String(input.stableTolG ?? "0.01"),
    stabilityReadings: Number(input.stabilityReadings || 5),
    stabilityWindowMs: Number(input.stabilityWindowMs || 1500),
    autoReconnect: input.autoReconnect !== false,
    simulation: input.simulation && typeof input.simulation === "object" ? input.simulation : null,
  };
  if (!cfg.deviceId) throw new HardwareError("BAD_CONFIG", "deviceId is required");
  if (!["SERIAL", "TCP", "SIMULATED"].includes(cfg.connection)) throw new HardwareError("BAD_CONFIG", "Unsupported connection type");
  if (cfg.connection === "SERIAL") {
    if (!cfg.serialPort || !PORT_PATTERN.test(cfg.serialPort)) throw new HardwareError("BAD_CONFIG", "Serial port must look like COM3 or /dev/ttyUSB0");
    if (!ALLOWED_BAUD.includes(cfg.baudRate)) throw new HardwareError("BAD_CONFIG", "Unsupported baud rate");
    if (![7, 8].includes(cfg.dataBits)) throw new HardwareError("BAD_CONFIG", "Data bits must be 7 or 8");
    if (![1, 2].includes(cfg.stopBits)) throw new HardwareError("BAD_CONFIG", "Stop bits must be 1 or 2");
    if (!["none", "even", "odd"].includes(cfg.parity)) throw new HardwareError("BAD_CONFIG", "Invalid parity");
    if (!["none", "hardware", "software"].includes(cfg.flowControl)) throw new HardwareError("BAD_CONFIG", "Invalid flow control");
  }
  if (cfg.connection === "TCP") {
    if (!cfg.tcpHost || !/^[A-Za-z0-9.-]{1,253}$/.test(cfg.tcpHost)) throw new HardwareError("BAD_CONFIG", "Invalid TCP host");
    if (!cfg.tcpPort || cfg.tcpPort < 1 || cfg.tcpPort > 65535) throw new HardwareError("BAD_CONFIG", "Invalid TCP port");
  }
  return cfg;
}

class HardwareManager extends EventEmitter {
  constructor({ secret }) {
    super();
    if (!secret) throw new Error("A signing secret is required");
    this.secret = secret;
    this.sessions = new Map();
  }

  /** Available serial ports on this computer. */
  async listPorts() {
    let SerialPort;
    try {
      ({ SerialPort } = require("serialport"));
    } catch {
      throw new HardwareError("DRIVER_MISSING", "The serial driver is not installed. Run npm install in the OrnaOS folder.");
    }
    const ports = await SerialPort.list();
    return ports.map((p) => ({
      path: p.path,
      manufacturer: p.manufacturer || null,
      serialNumber: p.serialNumber || null,
      vendorId: p.vendorId || null,
      productId: p.productId || null,
    }));
  }

  /** Open briefly, read raw output (sending the command for on-demand profiles), then close. */
  async testDevice(input) {
    const cfg = normalizeConfig({ ...input, deviceId: input.deviceId || "test" });
    const profile = resolveProfile(cfg.protocolKey, cfg.customProfile);
    const engine = new WeightEngine({ stableReadings: cfg.stabilityReadings, stabilityWindowMs: cfg.stabilityWindowMs, stableTolG: cfg.stableTolG, maxCapacityG: cfg.maxCapacityG });
    const rawChunks = [];
    let parsed = null;
    let buffer = "";

    const transport = await this._open(cfg, (chunk) => {
      rawChunks.push(chunk);
      buffer += chunk.toString("utf8");
      const { lines, rest } = splitFrames(buffer, profile.lineTerminator);
      buffer = rest;
      for (const line of lines) {
        const result = parseLine(line, profile);
        if (result.ok && !parsed) parsed = { ...result, grossG: result.grossG ? result.grossG.toFixed(4) : null, state: engine.ingest({ ...result, grossG: result.grossG, receivedAt: Date.now() }) };
      }
    });

    try {
      if (profile.mode === "on-demand" && profile.command) transport.write(profile.command);
      const deadline = Date.now() + 4000;
      while (!parsed && Date.now() < deadline) await sleep(100);
    } finally {
      await transport.close();
    }

    const raw = describeRaw(Buffer.concat(rawChunks));
    if (!parsed) {
      return { ok: false, error: rawChunks.length ? "NO_PARSABLE_RESPONSE" : "NO_RESPONSE", raw, message: rawChunks.length ? "The device responded, but the reply did not match the selected protocol profile." : "No data received. Check the port, baud rate and that the device is switched on." };
    }
    return { ok: true, raw, parsed: { grossG: parsed.grossG, unit: parsed.unit, reportedStable: parsed.reportedStable, overload: parsed.overload, status: parsed.state.status }, simulated: cfg.connection === "SIMULATED" };
  }

  /** Start continuous reading for a configured device. Emits "reading" and "status" events. */
  async start(input) {
    const cfg = normalizeConfig(input);
    if (this.sessions.has(cfg.deviceId)) await this.stop(cfg.deviceId);
    const profile = resolveProfile(cfg.protocolKey, cfg.customProfile);
    const engineOpts = { stableReadings: cfg.stabilityReadings, stabilityWindowMs: cfg.stabilityWindowMs, stableTolG: cfg.stableTolG, maxCapacityG: cfg.maxCapacityG };
    const session = {
      cfg,
      profile,
      engineOpts,
      engine: new WeightEngine(engineOpts),
      transport: null,
      buffer: "",
      lastDataAt: 0,
      active: true,
      attempts: 0,
      pendingStable: null,
      timers: [],
      lastRaw: null,
      lastState: null,
    };
    this.sessions.set(cfg.deviceId, session);
    await this._connect(session);
    return this.status(cfg.deviceId);
  }

  async stop(deviceId) {
    const session = this.sessions.get(deviceId);
    if (!session) return;
    session.active = false;
    session.timers.forEach((t) => clearInterval(t) || clearTimeout(t));
    if (session.transport) await session.transport.close().catch(() => {});
    this.sessions.delete(deviceId);
    this.emit("status", { deviceId, status: "STOPPED" });
  }

  async stopAll() {
    for (const id of [...this.sessions.keys()]) await this.stop(id);
  }

  status(deviceId) {
    const s = this.sessions.get(deviceId);
    if (!s) return { deviceId, running: false, status: "NOT_RUNNING" };
    return {
      deviceId,
      running: true,
      connected: Boolean(s.transport?.connected),
      simulated: s.cfg.connection === "SIMULATED",
      status: s.lastState?.status ?? (s.transport?.connected ? "CONNECTED" : "CONNECTING"),
      grossG: s.lastState?.grossG ?? null,
      stable: Boolean(s.lastState?.stable),
      lastDataAt: s.lastDataAt ? new Date(s.lastDataAt).toISOString() : null,
    };
  }

  /**
   * Capture one stable reading. Waits up to timeoutMs for a stable plateau that has not been
   * captured before, then returns a signed reading. Duplicate prevention: the same plateau
   * cannot be captured twice; the item must be removed (EMPTY) and placed again.
   */
  async captureStable(deviceId, timeoutMs = 10000) {
    const session = this.sessions.get(deviceId);
    if (!session) throw new HardwareError("NOT_RUNNING", "Start the scale before capturing a weight");
    if (!session.transport?.connected) {
      throw new HardwareError("NOT_CONNECTED", "The scale is not connected. Reconnecting or enter the weight manually with authorization.");
    }
    const deadline = Date.now() + Math.min(Math.max(timeoutMs, 1000), 30000);
    while (Date.now() < deadline) {
      if (!session.transport?.connected) {
        throw new HardwareError("NOT_CONNECTED", "The scale disconnected while capturing. No weight was recorded.");
      }
      const st = session.lastState;
      if (st && st.status === "STABLE" && st.stable) {
        if (session.engine.isCaptured(st.episode)) {
          throw new HardwareError("ALREADY_CAPTURED", "This item was already captured. Remove it and place it on the scale again.");
        }
        if (Date.now() - session.lastDataAt > DISCONNECT_MS) {
          throw new HardwareError("NO_DATA", "The scale stopped sending data. Check the connection.");
        }
        session.engine.markCaptured(st.episode);
        // The signed raw text is the exact device line that produced this stable state.
        const rawText = String(session.lastLine ?? "");
        const reading = {
          deviceId,
          grossG: st.grossG,
          unit: "g",
          stable: true,
          measuredAt: st.measuredAt,
          nonce: newNonce(),
          raw: rawText,
          source: session.cfg.connection === "SIMULATED" ? "SIMULATED" : "HARDWARE",
        };
        const signature = signReading(this.secret, reading);
        return { ok: true, reading: { ...reading, rawHash: rawHash(rawText) }, signature };
      }
      if (st && st.status === "OVERLOAD") throw new HardwareError("OVERLOAD", "Scale overloaded. Remove the item.");
      if (st && st.status === "NEGATIVE") throw new HardwareError("NEGATIVE", "Negative weight. Zero or tare the scale first.");
      await sleep(100);
    }
    throw new HardwareError("NOT_STABLE", "No stable reading within the time limit. Place the item steadily on the scale.");
  }

  /** Send raw bytes to a TCP or serial label printer. Only ZPL or TSPL programs are accepted. */
  async printRaw(target, payload) {
    const text = String(payload || "");
    if (Buffer.byteLength(text, "utf8") > MAX_PRINT_BYTES) throw new HardwareError("TOO_LARGE", "Label program is too large");
    const isZpl = text.trimStart().startsWith("^XA") && text.trimEnd().endsWith("^XZ");
    const isTspl = text.trimStart().startsWith("SIZE ") && text.includes("PRINT ");
    if (!isZpl && !isTspl) throw new HardwareError("BAD_PAYLOAD", "Only ZPL or TSPL label programs can be sent to a printer");
    if (target.connection === "SIMULATED") return { ok: true, simulated: true, bytes: Buffer.byteLength(text) };
    const cfg = normalizeConfig({ deviceId: target.deviceId || "printer", name: target.name, ...target });
    const transport = await this._open({ ...cfg, connection: cfg.connection }, () => {});
    try {
      transport.write(text);
      await sleep(300);
    } finally {
      await transport.close();
    }
    return { ok: true, simulated: false, bytes: Buffer.byteLength(text) };
  }

  // ---- internals -------------------------------------------------------------------------

  async _connect(session) {
    if (!session.active) return;
    try {
      session.transport = await this._open(session.cfg, (chunk) => this._onData(session, chunk), (err) => this._onDrop(session, err));
      session.attempts = 0;
      session.lastState = null;
      this.emit("status", { deviceId: session.cfg.deviceId, status: "CONNECTED", simulated: session.cfg.connection === "SIMULATED" });
      if (session.profile.mode === "on-demand" && session.profile.command) {
        session.timers.push(setInterval(() => session.active && session.transport?.connected && session.transport.write(session.profile.command), 400));
      }
      session.timers.push(setInterval(() => this._watchdog(session), 1000));
    } catch (err) {
      this.emit("status", { deviceId: session.cfg.deviceId, status: "CONNECT_FAILED", error: err.message });
      this._scheduleReconnect(session);
    }
  }

  _onDrop(session, err) {
    if (!session.active) return;
    session.transport = null;
    // Never keep showing or capturing the last weight once the link is gone.
    session.lastState = { status: "DISCONNECTED", grossG: null, stable: false, reason: "Scale disconnected", raw: "", measuredAt: new Date().toISOString() };
    session.engine = new WeightEngine(session.engineOpts);
    session.buffer = "";
    this.emit("status", { deviceId: session.cfg.deviceId, status: "DISCONNECTED", error: err ? err.message : null });
    this._scheduleReconnect(session);
  }

  _scheduleReconnect(session) {
    if (!session.active || !session.cfg.autoReconnect) return;
    session.attempts += 1;
    const delay = Math.min(30000, 1000 * 2 ** Math.min(session.attempts, 5));
    session.timers.push(setTimeout(() => this._connect(session), delay));
  }

  _watchdog(session) {
    if (!session.active || !session.transport?.connected) return;
    if (session.lastDataAt && Date.now() - session.lastDataAt > DISCONNECT_MS) {
      this.emit("status", { deviceId: session.cfg.deviceId, status: "NO_DATA" });
    }
  }

  _onData(session, chunk) {
    session.lastDataAt = Date.now();
    session.lastRaw = { ...describeRaw(chunk), rawText: chunk.toString("utf8") };
    session.buffer += chunk.toString("utf8");
    const { lines, rest } = splitFrames(session.buffer, session.profile.lineTerminator);
    session.buffer = rest.length > 4096 ? "" : rest;
    for (const line of lines) {
      const parsed = parseLine(line, session.profile);
      const reading = parsed.ok
        ? { ...parsed, receivedAt: Date.now() }
        : { ok: false, grossG: null, overload: false, reportedStable: null, raw: line, receivedAt: Date.now() };
      const state = session.engine.ingest(reading);
      session.lastState = state;
      session.lastLine = line;
      this.emit("reading", {
        deviceId: session.cfg.deviceId,
        simulated: session.cfg.connection === "SIMULATED",
        state,
        parseError: parsed.ok ? null : parsed.error,
        raw: { text: line.replace(/\r/g, "\\r"), bytes: Buffer.byteLength(line) },
      });
    }
  }

  async _open(cfg, onData, onClose) {
    if (cfg.connection === "SIMULATED") return this._openSimulated(cfg, onData);
    if (cfg.connection === "TCP") {
      return new Promise((resolve, reject) => {
        const socket = net.createConnection({ host: cfg.tcpHost, port: cfg.tcpPort, timeout: 5000 });
        const t = { connected: false, write: (s) => socket.write(s), close: () => new Promise((r) => { socket.destroy(); r(); }) };
        socket.on("connect", () => { t.connected = true; socket.setTimeout(0); resolve(t); });
        socket.on("data", (d) => onData(d));
        socket.on("error", (e) => { if (!t.connected) reject(e); else onClose && onClose(e); t.connected = false; });
        socket.on("close", () => { t.connected = false; if (onClose) onClose(null); });
        socket.on("timeout", () => socket.destroy(new Error("Connection timed out")));
      });
    }
    // SERIAL
    let SerialPort;
    try {
      ({ SerialPort } = require("serialport"));
    } catch {
      throw new HardwareError("DRIVER_MISSING", "The serial driver is not installed. Run npm install in the OrnaOS folder.");
    }
    return new Promise((resolve, reject) => {
      const port = new SerialPort({
        path: cfg.serialPort,
        baudRate: cfg.baudRate,
        dataBits: cfg.dataBits,
        stopBits: cfg.stopBits,
        parity: cfg.parity,
        rtscts: cfg.flowControl === "hardware",
        xon: cfg.flowControl === "software",
        xoff: cfg.flowControl === "software",
        autoOpen: false,
      });
      const t = { connected: false, write: (s) => port.write(s), close: () => new Promise((r) => (port.isOpen ? port.close(() => r()) : r())) };
      port.on("data", (d) => onData(d));
      port.on("error", (e) => { t.connected = false; if (onClose) onClose(e); });
      port.on("close", () => { t.connected = false; if (onClose) onClose(null); });
      port.open((err) => {
        if (err) return reject(new HardwareError("OPEN_FAILED", `Could not open ${cfg.serialPort}: ${err.message}`));
        t.connected = true;
        resolve(t);
      });
    });
  }

  /** Development device. Emits clearly labelled SIMULATED readings through the normal pipeline. */
  _openSimulated(cfg, onData) {
    const sim = cfg.simulation || {};
    const values = Array.isArray(sim.values) && sim.values.length ? sim.values.map(String) : ["7.2500", "7.2500", "7.2500", "7.2500", "7.2500", "0.0000"];
    let i = 0;
    const timer = setInterval(() => {
      const v = values[i % values.length];
      i += 1;
      const stable = !/^unstable/.test(v);
      onData(Buffer.from(`${stable ? "ST" : "US"},GS    ${v.replace(/^unstable/, "")} g\r\n`));
    }, Number(sim.intervalMs) || 250);
    const t = { connected: true, write: () => {}, close: () => new Promise((r) => { clearInterval(timer); t.connected = false; r(); }) };
    return Promise.resolve(t);
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

module.exports = { HardwareManager, HardwareError, normalizeConfig, PORT_PATTERN };
