// Checks for the course in learn/: its synthetic strikes read back through the app's analyser,
// and the numbers its text quotes come out of its own code.
import test from "node:test";
import assert from "node:assert/strict";
import { strike, noise, mix } from "../learn/js/synth.js";
import { scene, strikeSeries, SR } from "../learn/js/scenes.js";
import { Cdry, cAir } from "../learn/js/w-plate.js";
import { Cwet } from "../learn/js/w-fit.js";
import { IceSession } from "../js/analyzer.js";

function read(x) {
  const s = new IceSession(SR); let r = null;
  for (let i = 0; i < x.length; i += 2048) r = s.push(x.subarray(i, i + 2048)).reading ?? r;
  return s.flush().reading ?? r;
}

test("synthetic strikes read back their thickness", () => {
  for (const h of [15, 40, 100, 250]) {
    const x = noise(SR * 4, -60, 9);
    for (let i = 0; i < 4; i++) mix(x, strike({ fc: 34300 / h, seed: 11 + i, r: 3 + i }), 0.6 + i * 0.8, 0.5);
    const r = read(x);
    assert.ok(r?.steady, `steady at ${h} mm`);
    assert.ok(Math.abs(r.thicknessMm / h - 1) < 0.02, `${h} mm read as ${r.thicknessMm}`);
  }
});

test("strike scene reads its 60 mm", () => {
  const r = read(scene().x);
  assert.ok(Math.abs(r.thicknessMm - 60) < 2);
});

test("aggregation demo: sum finds the tone though single strikes miss", () => {
  const s = strikeSeries({ distractor: 0.5 });
  const r = read(s.x);
  assert.ok(Math.abs(r.frequency / s.fc - 1) < 0.02);
  assert.ok(r.agreement < 1);
});

test("constants quoted in the course", () => {
  assert.ok(Math.abs(Cdry({}) * 1000 - 34056) < 5);                       // Iskunskap's inputs
  assert.ok(Math.abs(cAir(-20) / cAir(0) - 0.963) < 0.002);                 // -3.7 %
  assert.ok(Math.abs(Cwet({ E: 9e9 }) * 1000 - 31010) < 20);                // water-loaded, E 9 GPa
  const pts = [[180, 164.1], [220, 130.3], [225, 128.8], [255, 131.2], [22, 1518.5], [35, 965], [45, 681.6], [60, 532.5], [80, 373.8], [120, 259.8], [45, 761]];
  const gm = Math.exp(pts.reduce((a, [h, f]) => a + Math.log(h * f), 0) / pts.length);
  assert.ok(Math.abs(gm - 31373) < 10);
});
