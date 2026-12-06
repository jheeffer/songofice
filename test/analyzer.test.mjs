// node --test test/
import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
import { IceSession } from "../js/analyzer.js";
import { thicknessMm, frequencyFor, CALIBRATIONS } from "../js/calibration.js";
import { analyze, decode, samplesDir, SR } from "./run-samples.mjs";

// Deterministic noise so tests never flake.
function rng(seed = 1) { return () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32) * 2 - 1; }

/** Strikes: decaying tone + broadband click, on top of steady background noise. */
function strikes({ f, count = 6, spacing = 0.6, noise = 0.003, tone = 0.3, tau = 0.12, seconds }) {
  const n = Math.round((seconds ?? count * spacing + 1) * SR), x = new Float32Array(n), r = rng(7);
  for (let i = 0; i < n; i++) x[i] = noise * r();
  for (let s = 0; s < count; s++) {
    const t0 = Math.round((0.5 + s * spacing) * SR);
    for (let i = 0; i < SR * 0.5 && t0 + i < n; i++) {
      const t = i / SR;
      x[t0 + i] += tone * Math.exp(-t / tau) * Math.sin(2 * Math.PI * f * t) + (i < 200 ? 0.5 * r() : 0);
    }
  }
  return x;
}

test("calibration round-trips", () => {
  for (const t of [10, 50, 200]) assert.ok(Math.abs(thicknessMm(frequencyFor(t)) - t) < 1e-9);
});

test("repeated strikes give a steady reading at the tone frequency", () => {
  for (const f of [150, 400, 1500]) {
    const { reading } = analyze(strikes({ f }));
    assert.ok(reading?.steady, `no steady reading at ${f} Hz: ${JSON.stringify(reading?.reasons)}`);
    assert.ok(Math.abs(reading.frequency / f - 1) < 0.01, `${f} Hz read as ${reading.frequency}`);
  }
});

test("tones below the old 170 Hz cap are measured (thick ice)", () => {
  const { reading } = analyze(strikes({ f: 120 }));
  assert.ok(reading?.steady);
  assert.ok(reading.thicknessMm > 200, `got ${reading.thicknessMm}`); // old cap was ~200 mm
});

test("steady background noise produces no events (live mic, no padding)", () => {
  const r = rng(3), x = new Float32Array(SR * 5);
  for (let i = 0; i < x.length; i++) x[i] = 0.05 * r();
  const { events, reading } = analyze(x, {}, {}, 0);
  assert.equal(events.filter((e) => e.accepted).length, 0);
  assert.equal(reading, null);
});

test("broadband knocks with no tone do not give a steady reading", () => {
  const r = rng(5), x = new Float32Array(SR * 5);
  for (let i = 0; i < x.length; i++) x[i] = 0.002 * r();
  for (let s = 0; s < 7; s++) for (let i = 0; i < 2400; i++) x[Math.round((0.4 + s * 0.6) * SR) + i] += 0.4 * Math.exp(-i / 400) * r();
  const { reading } = analyze(x);
  assert.ok(!reading?.steady, `knocks read as ${reading?.thicknessMm} mm`);
});

test("one strike alone is not reported as steady", () => {
  const { reading } = analyze(strikes({ f: 400, count: 1 }));
  assert.ok(reading && !reading.steady);
});

test("chunk size does not change the result", () => {
  const x = strikes({ f: 600 });
  const run = (chunk) => {
    const s = new IceSession(SR);
    for (let i = 0; i < x.length; i += chunk) s.push(x.subarray(i, i + chunk));
    return s.flush().reading.frequency;
  };
  assert.equal(run(128), run(4096));
});

let haveFfmpeg = true;
try { execFileSync("ffmpeg", ["-version"]); } catch { haveFfmpeg = false; }

test("default calibration is Iskunskap's 34300 / f; the fitted one is 31400 / f", () => {
  assert.equal(Math.round(thicknessMm(343)), 100);
  assert.equal(Math.round(thicknessMm(314, CALIBRATIONS["fit-labelled"])), 100);
});

// NOTE: partly circular: these six clips are 6 of the 11 points the calibration was fitted on.
// The clips are 0.5-1.4 s with 2-3 strikes each, so a reading need not be "steady" (3 strikes);
// before files were padded with their own quiet stretch, a fake event at the silence/noise
// boundary made up the third strike.
test("labelled sample clips read within 10% of their label (fitted calibration)", { skip: !haveFfmpeg && "ffmpeg not installed" }, () => {
  for (const mm of [22, 35, 45, 60, 80, 120]) {
    const { reading } = analyze(decode(path.join(samplesDir, `${mm}.wav`)), { calibration: CALIBRATIONS["fit-labelled"] });
    assert.ok(reading, `${mm}.wav: no reading`);
    assert.ok(Math.abs(reading.thicknessMm / mm - 1) < 0.1, `${mm}.wav read as ${reading.thicknessMm.toFixed(1)} mm`);
  }
});

test("drilled lake ice (Romeyn 2023): hammer strikes on 22 cm ice read within 10%", { skip: !haveFfmpeg && "ffmpeg not installed" }, () => {
  const dir = path.join(samplesDir, "romeyn2023");
  const files = fs.readdirSync(dir).filter((f) => f.startsWith("langvannet_220mm_221122_0087_hammer")).sort();
  const pcm = files.map((f) => decode(path.join(dir, f)));
  const all = new Float32Array(pcm.reduce((a, p) => a + p.length, 0));
  let o = 0; for (const p of pcm) { all.set(p, o); o += p.length; }
  const { reading } = analyze(all, { calibration: CALIBRATIONS["fit-labelled"] });
  assert.ok(reading?.steady, JSON.stringify(reading?.reasons));
  assert.ok(Math.abs(reading.thicknessMm / 220 - 1) < 0.1, `read as ${reading.thicknessMm.toFixed(1)} mm`);
});

test("quiet room with fan noise and small clicks: no steady reading, nearly all ignored", () => {
  const r = rng(11), n = SR * 30, x = new Float32Array(n);
  let b = 0;
  for (let i = 0; i < n; i++) { b = 0.995 * b + 0.02 * r(); x[i] = 0.0003 * r() + 0.0004 * b * (1 + 0.5 * Math.sin(2 * Math.PI * 0.3 * i / SR)); }
  for (let k = 0; k < 25; k++) { // clicks and taps, -55..-40 dB re full-scale amplitude x3
    const t0 = Math.floor((0.5 + k * 1.15 + 0.3 * Math.abs(r())) * SR), a = Math.pow(10, (-55 + 15 * Math.abs(r())) / 20) * 3, f = 300 + 2000 * Math.abs(r());
    for (let i = 0; i < 4000 && t0 + i < n; i++) x[t0 + i] += a * Math.exp(-i / 600) * (0.6 * r() + 0.4 * Math.sin(2 * Math.PI * f * i / SR));
  }
  const { events, reading } = analyze(x, {}, {}, 0);
  assert.ok(events.filter((e) => e.accepted).length <= 5, `${events.filter((e) => e.accepted).length} accepted`);
  assert.ok(!reading?.steady);
});

test("live start: digital silence then room noise is not a strike", () => {
  const r = rng(21), x = new Float32Array(SR * 4);
  for (let i = Math.round(0.2 * SR); i < x.length; i++) x[i] = 0.003 * r(); // mic starts after 0.2 s of zeros
  const { events } = analyze(x, { warmupSec: 0.5 }, {}, 0);
  assert.equal(events.length, 0);
});

test("live start: a strike after the warm-up is still detected", () => {
  const x = strikes({ f: 500, count: 4 }); // first strike at 0.5 s; warm-up 0.3 s
  const { events } = analyze(x, { warmupSec: 0.3 }, {}, 0);
  assert.equal(events.filter((e) => e.accepted).length, 4);
});

/** Skating strides: broadband bursts with a broad hump (resonance near `fc`, Q ~2), like blade and cover noise. */
function strides({ fc = 2200, q = 4, count = 14, spacing = 0.35, seconds = 6 }) {
  const r = rng(13), n = Math.round(seconds * SR), x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = 0.002 * r();
  const w0 = (2 * Math.PI * fc) / SR, alpha = Math.sin(w0) / (2 * q), a0 = 1 + alpha;
  const b0 = alpha / a0, a1 = (-2 * Math.cos(w0)) / a0, a2 = (1 - alpha) / a0;
  for (let s = 0; s < count; s++) {
    const t0 = Math.round((0.4 + s * spacing + 0.05 * r()) * SR), amp = 0.3 * (1 + 0.3 * r());
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < 0.12 * SR && t0 + i < n; i++) {
      const v = amp * r() * Math.exp(-i / (0.04 * SR));
      const y = b0 * v - b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1; x1 = v; y2 = y1; y1 = y;
      x[t0 + i] += y + 0.2 * v;
    }
  }
  return x;
}

// Q 3: a hump ~700 Hz wide, like most stomp bursts on our recordings. A narrower hump (Q 4-5, 400-550 Hz)
// can still produce an occasional steady reading when only a few bursts are summed.
test("stomp bursts (broadband with a broad 2 kHz hump) give no steady reading and are called too broad", () => {
  for (const fc of [2100, 2500]) {
    const { readings, reading } = analyze(strides({ fc, q: 3 }));
    const steady = readings.filter((r) => r.steady);
    assert.equal(steady.length, 0, `${fc} Hz hump read steady at ${steady.map((r) => r.frequency.toFixed(0))}`);
    assert.ok(reading.reasons.includes("sound too broad for an ice tone"), reading.reasons.join(", "));
  }
});

test("a ringing tone among skating strides is still read", () => {
  const a = strides({ fc: 2200 }), b = strikes({ f: 600, count: 8, spacing: 0.7, tone: 0.15, seconds: 6 });
  const { reading } = analyze(a.map((v, i) => v + b[i]));
  assert.ok(Math.abs(reading?.frequency / 600 - 1) < 0.02, `read ${reading?.frequency}`);
});

// Phone recordings on ice of 35-60 mm (not measured exactly), mostly stomping, see samples/README.md.
// The ice tone in them is around 600 Hz. Before the width check, five of these files gave 38 steady
// readings of 14-17 mm from stomp noise at 2.0-2.6 kHz. One window in one file (2.6 kHz, a 64 Hz-wide
// peak) still passes every check; nothing we tried removes it without losing real tones.
test("stomp and skating recordings: at most one steady reading outside 30-75 mm", { skip: !haveFfmpeg && "ffmpeg not installed" }, () => {
  const dir = path.join(samplesDir, "field-2026-11-29");
  const wrong = [];
  for (const f of fs.readdirSync(dir).filter((f) => f.endsWith(".flac"))) {
    const { readings } = analyze(decode(path.join(dir, f)));
    for (const r of readings) if (r.steady && (r.thicknessMm < 30 || r.thicknessMm > 75)) wrong.push(`${f}: ${r.thicknessMm.toFixed(0)} mm`);
  }
  assert.ok(wrong.length <= 1, wrong.join("; "));
});
