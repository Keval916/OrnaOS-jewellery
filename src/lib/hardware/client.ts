/**
 * Browser-side helpers for SmartWeigh. Only the Ornaos desktop app exposes `window.ornaDesktop.hardware`.
 * In a normal browser tab this returns null and the UI must not show a weight.
 */

export type HwResult<T> = { ok: true; data: T } | { ok: false; code: string; message: string };

export interface HwStatus {
  deviceId: string;
  running: boolean;
  connected?: boolean;
  simulated?: boolean;
  status?: string;
  grossG?: string | null;
  stable?: boolean;
  lastDataAt?: string | null;
}

export interface SignedReading {
  source: "HARDWARE" | "SIMULATED";
  deviceId: string;
  grossG: string;
  unit: "g";
  stable: true;
  measuredAt: string;
  nonce: string;
  raw: string;
  rawHash: string;
}

export interface DesktopHardware {
  listPorts(): Promise<HwResult<{ path: string; manufacturer?: string | null }[]>>;
  testDevice(config: Record<string, unknown>): Promise<HwResult<unknown>>;
  startDevice(config: Record<string, unknown>): Promise<HwResult<unknown>>;
  stopDevice(deviceId: string): Promise<HwResult<unknown>>;
  deviceStatus(deviceId: string): Promise<HwResult<HwStatus>>;
  captureStable(deviceId: string): Promise<HwResult<{ reading: SignedReading; signature: string }>>;
  printProgram(target: Record<string, unknown>, program: string): Promise<HwResult<unknown>>;
  onEvent(callback: (event: unknown) => void): () => void;
}

export function desktopHardware(): DesktopHardware | null {
  if (typeof window === "undefined") return null;
  const bridge = (window as unknown as { ornaDesktop?: { hardware?: DesktopHardware } }).ornaDesktop;
  return bridge?.hardware ?? null;
}

/** Fields the desktop manager needs to open a device. Taken from the stored device record. */
export interface StoredDevice {
  id: string;
  name: string;
  kind: "SCALE" | "LABEL_PRINTER" | "PURITY_TESTER";
  connection: "SERIAL" | "TCP" | "SIMULATED";
  protocolKey: string | null;
  serialPort: string | null;
  baudRate: number;
  dataBits: number;
  stopBits: number;
  parity: string;
  flowControl: string;
  tcpHost: string | null;
  tcpPort: number | null;
  unit: string;
  resolutionG: string;
  maxCapacityG: string;
  stabilityReadings: number;
  stabilityWindowMs: number;
  stabilityTolG: string;
  toleranceG: string;
  printLanguage: "ZPL" | "TSPL";
  labelWidthMm: number;
  labelHeightMm: number;
  enabled: boolean;
  autoReconnect: boolean;
}

/** The desktop manager's config shape. Only plain values cross the bridge. */
export function deviceConfig(d: StoredDevice): Record<string, unknown> {
  return {
    deviceId: d.id,
    name: d.name,
    connection: d.connection,
    protocolKey: d.protocolKey,
    serialPort: d.serialPort,
    baudRate: d.baudRate,
    dataBits: d.dataBits,
    stopBits: d.stopBits,
    parity: d.parity,
    flowControl: d.flowControl,
    tcpHost: d.tcpHost,
    tcpPort: d.tcpPort,
    unit: d.unit,
    resolutionG: Number(d.resolutionG),
    maxCapacityG: Number(d.maxCapacityG),
    stabilityReadings: d.stabilityReadings,
    stabilityWindowMs: d.stabilityWindowMs,
    stabilityTolG: Number(d.stabilityTolG),
    autoReconnect: d.autoReconnect,
  };
}
