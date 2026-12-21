"use strict";

/**
 * Weight engine: turns a stream of parsed readings into a validated, stable measurement.
 *
 * Rules (all exact decimal arithmetic):
 * - STABLE: at least `stableReadings` readings inside `stabilityWindowMs`, spanning no more than
 *   `stableTolG`, and the device does not report unstable.
 * - OVERLOAD: reading above `maxCapacityG` or an overload token from the device.
 * - NEGATIVE: negative net weight (reported, never captured).
 * - STALE: reading older than `staleMs` when it is evaluated. Such readings are rejected.
 * - EMPTY: weight back near zero. Continuous tagging re-arms only after EMPTY (removal detection).
 * - A stable episode is captured once; the same plateau cannot be captured twice.
 */

const { Decimal } = require("decimal.js");

const EMPTY_THRESHOLD_G = new Decimal("0.05");

class WeightEngine {
  constructor(opts = {}) {
    this.stableReadings = Math.max(2, Number(opts.stableReadings) || 5);
    this.stabilityWindowMs = Number(opts.stabilityWindowMs) || 1500;
    this.stableTolG = new Decimal(opts.stableTolG ?? "0.01");
    this.maxCapacityG = new Decimal(opts.maxCapacityG ?? "1000");
    this.emptyThresholdG = new Decimal(opts.emptyThresholdG ?? EMPTY_THRESHOLD_G);
    this.staleMs = Number(opts.staleMs) || 3000;
    this.window = [];
    this.episode = 0;
    this.captured = new Set();
    this.lastState = null;
  }

  /**
   * @param {object} reading { grossG: Decimal|null, overload: boolean, reportedStable: boolean|null,
   *                           raw: string, receivedAt: number (ms) }
   * @param {number} now ms timestamp used to evaluate staleness
   */
  ingest(reading, now = Date.now()) {
    const base = { raw: reading.raw ?? "", measuredAt: new Date(reading.receivedAt ?? now).toISOString() };

    if (now - (reading.receivedAt ?? now) > this.staleMs) {
      return this._set({ ...base, status: "STALE", grossG: null, stable: false, reason: "Reading is older than the freshness limit" });
    }
    if (reading.overload) {
      this.window = [];
      return this._set({ ...base, status: "OVERLOAD", grossG: null, stable: false, reason: "Scale reports overload" });
    }
    if (!reading.grossG) {
      return this._set({ ...base, status: "INVALID", grossG: null, stable: false, reason: "No weight in reading" });
    }

    const g = new Decimal(reading.grossG);
    if (g.gt(this.maxCapacityG)) {
      this.window = [];
      return this._set({ ...base, status: "OVERLOAD", grossG: g.toFixed(4), stable: false, reason: "Above maximum capacity" });
    }
    if (g.lt(0)) {
      return this._set({ ...base, status: "NEGATIVE", grossG: g.toFixed(4), stable: false, reason: "Negative weight. Tare or zero the scale." });
    }

    if (g.lte(this.emptyThresholdG)) {
      this.window = [];
      this.captured.clear();
      return this._set({ ...base, status: "EMPTY", grossG: g.toFixed(4), stable: false, reason: "Scale is empty" });
    }

    // Keep only readings inside the stability window.
    const receivedAt = reading.receivedAt ?? now;
    this.window.push({ g, receivedAt, reportedStable: reading.reportedStable });
    this.window = this.window.filter((r) => receivedAt - r.receivedAt <= this.stabilityWindowMs);

    const values = this.window.map((r) => r.g);
    const min = Decimal.min(...values);
    const max = Decimal.max(...values);
    const spanOk = max.minus(min).lte(this.stableTolG);
    const deviceSaysUnstable = this.window.some((r) => r.reportedStable === false);
    const enoughReadings = this.window.length >= this.stableReadings;

    if (enoughReadings && spanOk && !deviceSaysUnstable) {
      const stableG = values.reduce((a, b) => a.plus(b)).div(values.length).toDecimalPlaces(4, Decimal.ROUND_HALF_UP);
      if (this.lastState?.status !== "STABLE") this.episode += 1;
      return this._set({
        ...base,
        status: "STABLE",
        grossG: stableG.toFixed(4),
        stable: true,
        episode: this.episode,
        alreadyCaptured: this.captured.has(this.episode),
        reason: "Stable",
      });
    }

    return this._set({ ...base, status: "UNSTABLE", grossG: g.toFixed(4), stable: false, reason: "Waiting for the reading to settle" });
  }

  /** Mark a stable episode as captured, so it cannot be captured again. */
  markCaptured(episode) {
    this.captured.add(episode);
  }

  /** Live check. Use this, not a snapshot on an earlier state, before capturing. */
  isCaptured(episode) {
    return this.captured.has(episode);
  }

  _set(state) {
    this.lastState = state;
    return state;
  }
}

module.exports = { WeightEngine, EMPTY_THRESHOLD_G };
