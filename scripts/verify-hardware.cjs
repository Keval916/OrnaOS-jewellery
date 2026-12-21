"use strict";
/* SmartWeigh verification: protocol parsing, stability engine, signing, simulated device. Run: node scripts/verify-hardware.cjs */
const assert = require("node:assert/strict");
const path = require("node:path");
const hw = path.join(__dirname, "..", "electron", "hardware");
const { BUILT_IN_PROFILES, splitFrames, parseLine, resolveProfile, describeRaw } = require(path.join(hw, "protocols.cjs"));
const { WeightEngine } = require(path.join(hw, "engine.cjs"));
const { signReading, canonicalReading, rawHash, newSecret } = require(path.join(hw, "signing.cjs"));
const { HardwareManager, normalizeConfig } = require(path.join(hw, "manager.cjs"));

const profile = BUILT_IN_PROFILES["generic-ascii-continuous"];
const results = [];
const check = (name, fn) => { try { fn(); results.push(["PASS", name]); } catch (e) { results.push(["FAIL", name + " :: " + e.message]); } };

// ---- framing
check("framing: complete lines split, partial kept", () => {
  const { lines, rest } = splitFrames("ST,GS 1.0 g\r\nUS,GS 2.0 g\r\nST,GS 3", "\r\n");
  assert.deepEqual(lines, ["ST,GS 1.0 g", "US,GS 2.0 g"]);
  assert.equal(rest, "ST,GS 3");
});

// ---- parsing
check("parse stable gram reading", () => {
  const r = parseLine("ST,GS    12.345 g", profile);
  assert.equal(r.ok, true); assert.equal(r.grossG.toFixed(4), "12.3450"); assert.equal(r.reportedStable, true);
});
check("parse unstable reading (US token)", () => {
  const r = parseLine("US,GS   -0.012 g", profile);
  assert.equal(r.ok, true); assert.equal(r.grossG.toFixed(4), "-0.0120"); assert.equal(r.reportedStable, false);
});
check("kg converts to grams exactly", () => {
  const r = parseLine("ST 1.2345 kg", profile);
  assert.equal(r.grossG.toFixed(4), "1234.5000");
});
check("carat and ounce conversions are exact decimals", () => {
  assert.equal(parseLine("ST 5 ct", profile).grossG.toFixed(4), "1.0000");
  assert.equal(parseLine("ST 1 oz", profile).grossG.toFixed(6), "28.349523");
});
check("overload token flagged", () => {
  const r = parseLine("OL", profile); assert.equal(r.ok, true); assert.equal(r.overload, true);
});
check("malformed line rejected", () => { assert.equal(parseLine("hello world", profile).ok, false); });
check("empty line rejected", () => { assert.equal(parseLine("   ", profile).ok, false); });
check("unknown profile key throws", () => { assert.throws(() => resolveProfile("nope")); });
check("raw description shows hex and escaped text", () => {
  const d = describeRaw(Buffer.from("ST 1\r\n")); assert.equal(d.bytes, 6); assert.match(d.text, /\\r\\n/);
});

// ---- engine
const mk = (g, t, rep = true) => ({ grossG: g === null ? null : require("decimal.js").Decimal(g), overload: false, reportedStable: rep, raw: "x", receivedAt: t });
check("engine: not stable until enough readings in window", () => {
  const e = new WeightEngine({ stableReadings: 4, stabilityWindowMs: 2000, stableTolG: "0.01", maxCapacityG: "100" });
  let t = Date.now(); let st;
  for (let i = 0; i < 3; i++) st = e.ingest(mk("5.0000", t + i * 100), t + i * 100);
  assert.equal(st.status, "UNSTABLE");
  st = e.ingest(mk("5.0000", t + 400), t + 400);
  assert.equal(st.status, "STABLE"); assert.equal(st.grossG, "5.0000");
});
check("engine: wide spread stays unstable", () => {
  const e = new WeightEngine({ stableReadings: 3, stabilityWindowMs: 2000, stableTolG: "0.01", maxCapacityG: "100" });
  const t = Date.now(); let st;
  for (const [i, v] of ["5.00", "5.20", "5.40"].entries()) st = e.ingest(mk(v, t + i * 100), t + i * 100);
  assert.equal(st.status, "UNSTABLE");
});
check("engine: device reporting US blocks stability", () => {
  const e = new WeightEngine({ stableReadings: 2, stabilityWindowMs: 2000, stableTolG: "0.01", maxCapacityG: "100" });
  const t = Date.now(); let st;
  e.ingest(mk("5.0", t, true), t); st = e.ingest(mk("5.0", t + 50, false), t + 50);
  assert.equal(st.status, "UNSTABLE");
});
check("engine: overload above capacity", () => {
  const e = new WeightEngine({ maxCapacityG: "100" }); const t = Date.now();
  assert.equal(e.ingest(mk("150", t), t).status, "OVERLOAD");
});
check("engine: negative weight never captured", () => {
  const e = new WeightEngine({ maxCapacityG: "100" }); const t = Date.now();
  assert.equal(e.ingest(mk("-0.5", t), t).status, "NEGATIVE");
});
check("engine: stale reading rejected", () => {
  const e = new WeightEngine({ maxCapacityG: "100", staleMs: 1000 }); const t = Date.now();
  assert.equal(e.ingest(mk("5", t - 5000), t).status, "STALE");
});
check("engine: zero/empty state re-arms capture (removal detection)", () => {
  const e = new WeightEngine({ stableReadings: 2, stabilityWindowMs: 2000, stableTolG: "0.01", maxCapacityG: "100" });
  const t = Date.now(); let s1, s2, s3;
  e.ingest(mk("5.0", t), t); s1 = e.ingest(mk("5.0", t + 50), t + 50);
  assert.equal(s1.status, "STABLE"); e.markCaptured(s1.episode);
  e.ingest(mk("0.0000", t + 100), t + 100);
  e.ingest(mk("7.5", t + 200), t + 200); s2 = e.ingest(mk("7.5", t + 250), t + 250);
  assert.equal(s2.status, "STABLE"); assert.equal(s2.alreadyCaptured, false);
  assert.notEqual(s2.episode, s1.episode);
});
check("engine: same plateau not re-captured without removal", () => {
  const e = new WeightEngine({ stableReadings: 2, stabilityWindowMs: 2000, stableTolG: "0.01", maxCapacityG: "100" });
  const t = Date.now();
  e.ingest(mk("5.0", t), t); const s1 = e.ingest(mk("5.0", t + 50), t + 50); e.markCaptured(s1.episode);
  const s2 = e.ingest(mk("5.0", t + 100), t + 100);
  assert.equal(s2.status, "STABLE"); assert.equal(s2.alreadyCaptured, true);
});

// ---- signing
check("signature verifies and changes when weight changes", () => {
  const secret = newSecret();
  const base = { deviceId: "d1", grossG: "7.2500", unit: "g", stable: true, measuredAt: "2026-12-21T10:00:00.000Z", nonce: "n1", raw: "ST,GS 7.25 g" };
  const s1 = signReading(secret, base);
  assert.equal(s1, signReading(secret, base));
  assert.notEqual(s1, signReading(secret, { ...base, grossG: "7.2600" }));
  assert.notEqual(s1, signReading(secret, { ...base, raw: "forged" }));
  assert.notEqual(s1, signReading(newSecret(), base));
  assert.match(canonicalReading({ ...base, rawHash: rawHash(base.raw) }), /^v1\|d1\|7.2500\|g\|1\|/);
});

// ---- config validation
check("config: serial port must look like a real port", () => {
  assert.throws(() => normalizeConfig({ deviceId: "d", connection: "SERIAL", serialPort: "COM3; rm -rf /", baudRate: 9600 }));
  assert.equal(normalizeConfig({ deviceId: "d", connection: "SERIAL", serialPort: "COM3", baudRate: 9600 }).serialPort, "COM3");
  assert.equal(normalizeConfig({ deviceId: "d", connection: "SERIAL", serialPort: "/dev/ttyUSB0", baudRate: 9600 }).serialPort, "/dev/ttyUSB0");
});
check("config: unsupported baud rejected", () => {
  assert.throws(() => normalizeConfig({ deviceId: "d", connection: "SERIAL", serialPort: "COM3", baudRate: 12345 }));
});
check("config: TCP host validated", () => {
  assert.throws(() => normalizeConfig({ deviceId: "d", connection: "TCP", tcpHost: "bad host!", tcpPort: 9100 }));
});

// ---- simulated device end-to-end through the manager pipeline
const run = async () => {
  const secret = newSecret();
  const m = new HardwareManager({ secret });
  const events = [];
  m.on("reading", (e) => events.push(e));
  await m.start({ deviceId: "sim1", name: "Sim", connection: "SIMULATED", stabilityReadings: 3, stabilityWindowMs: 1500, stableTolG: "0.01", maxCapacityG: "500", simulation: { values: ["7.2500", "7.2500", "7.2500", "7.2500", "7.2500", "0.0000"], intervalMs: 60 } });
  const cap = await m.captureStable("sim1", 8000);
  assert.equal(cap.ok, true);
  assert.equal(cap.reading.grossG, "7.2500");
  assert.equal(cap.reading.source, "SIMULATED");
  assert.equal(cap.reading.raw.startsWith("ST,GS"), true);
  assert.equal(cap.signature, signReading(secret, { ...cap.reading, raw: cap.reading.raw }));
  await m.stop("sim1");
  results.push(["PASS", "simulated device: stable capture signed with source SIMULATED"]);

  // Item held on the scale (no removal): the same plateau must not be captured twice.
  const held = new HardwareManager({ secret });
  await held.start({ deviceId: "held", name: "Held", connection: "SIMULATED", stabilityReadings: 3, stabilityWindowMs: 1500, stableTolG: "0.01", maxCapacityG: "500", simulation: { values: ["7.2500"], intervalMs: 60 } });
  await held.captureStable("held", 8000);
  await assert.rejects(held.captureStable("held", 3000), (e) => e.code === "ALREADY_CAPTURED");
  await held.stop("held");
  results.push(["PASS", "duplicate prevention: held plateau refused on second capture"]);

  // Removal re-arms: a scale that goes back to zero then a new item is captured again.
  const cycle = new HardwareManager({ secret });
  await cycle.start({ deviceId: "cyc", name: "Cyc", connection: "SIMULATED", stabilityReadings: 3, stabilityWindowMs: 1500, stableTolG: "0.01", maxCapacityG: "500", simulation: { values: ["7.2500", "7.2500", "7.2500", "7.2500", "7.2500", "0.0000", "3.1000", "3.1000", "3.1000", "3.1000"], intervalMs: 40 } });
  const c1 = await cycle.captureStable("cyc", 8000);
  // Operator removes the item and places the next one: retry until the new plateau is accepted.
  let c2 = null; const until = Date.now() + 8000;
  while (!c2 && Date.now() < until) {
    try { c2 = await cycle.captureStable("cyc", 1000); } catch (e) { if (e.code !== "ALREADY_CAPTURED" && e.code !== "NOT_STABLE") throw e; await new Promise((r) => setTimeout(r, 100)); }
  }
  assert.ok(c2, "second item was never accepted after removal");
  assert.equal(c1.reading.grossG, "7.2500"); assert.equal(c2.reading.grossG, "3.1000");
  await cycle.stop("cyc");
  results.push(["PASS", "removal detection re-arms capture for next item"]);

  // printRaw rejects arbitrary commands
  await assert.rejects(m.printRaw({ connection: "TCP", tcpHost: "127.0.0.1", tcpPort: 9100 }, "~HQ shutdown"), (e) => e.code === "BAD_PAYLOAD");
  results.push(["PASS", "printer refuses non-label payloads"]);
  const sim = await m.printRaw({ connection: "SIMULATED" }, "^XA^FO10,10^FDA^FS^XZ");
  assert.equal(sim.simulated, true);
  results.push(["PASS", "simulated printer accepts a ZPL program"]);

  // testDevice on simulated device
  const t = await m.testDevice({ deviceId: "t", connection: "SIMULATED", simulation: { values: ["3.1000"], intervalMs: 40 } });
  assert.equal(t.ok, true); assert.equal(t.parsed.grossG, "3.1000");
  results.push(["PASS", "test connection parses raw response on simulated device"]);

  for (const r of results) console.log(r[0].padEnd(5), r[1]);
  const fails = results.filter((r) => r[0] === "FAIL").length;
  console.log(`\n${results.length - fails} passed, ${fails} failed`);
  process.exit(fails ? 1 : 0);
};
run().catch((e) => { console.error("ERROR", e); process.exit(1); });
