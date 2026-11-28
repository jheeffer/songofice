import test from "node:test";
import assert from "node:assert/strict";
import { assessLoad, loadWarnings, LOAD_DEFAULTS } from "../js/load.js";

const s = (o) => ({ ...LOAD_DEFAULTS, ...o });

test("k*h^2 with the lake value and clear ice", () => {
  // 200 mm read -> 17 cm used -> 4 * 17^2 = 1156 kg
  const r = assessLoad(200, s({ ice: "clear" }));
  assert.equal(r.k, 4);
  assert.ok(Math.abs(r.capacityKg - 1156) < 1e-6);
  assert.equal(r.status, "meets-guidance");
});

test("defaults are conservative: unknown ice counts as white ice", () => {
  const r = assessLoad(150, s({}));
  assert.equal(r.k, 2);
  assert.equal(r.minCm, 20);
  assert.equal(r.status, "below-minimum");
});

test("below the 10 cm clear-ice minimum is flagged even when capacity is enough", () => {
  const r = assessLoad(100, s({ ice: "clear" })); // 8.5 cm used -> 289 kg > 100 kg
  assert.ok(r.capacityKg > r.loadKg);
  assert.equal(r.status, "below-minimum");
});

test("spring ice never gets an estimate", () => {
  assert.equal(assessLoad(400, s({ ice: "spring" })).status, "no-estimate");
});

test("river and staying put raise the bar", () => {
  assert.equal(assessLoad(130, s({ ice: "clear", water: "river" })).minCm, 11.5);
  assert.equal(assessLoad(130, s({ ice: "clear", stationary: true })).minCm, 15);
});

test("load is the weight entered", () => {
  // 190 mm read -> 16.15 cm used -> 4 * 16.15^2 = 1043 kg
  assert.equal(assessLoad(190, s({ ice: "clear", weightKg: 1100 })).status, "over-capacity");
  assert.equal(assessLoad(190, s({ ice: "clear", weightKg: 1000 })).status, "meets-guidance");
});

test("warnings only list what applies", () => {
  const base = loadWarnings(s({ ice: "clear" }), { confidence: 0.9 });
  assert.equal(base.length, 1); // the general disclaimer
  assert.ok(loadWarnings(s({ ice: "clear", risk: "high" })).length > 1);
  assert.ok(loadWarnings(s({ ice: "unknown" })).some((t) => t.includes("half strength")));
  assert.ok(loadWarnings(s({ ice: "clear" }), { confidence: 0.2 }).some((t) => t.includes("low confidence")));
});

test("risk levels: k 4 / 6 / 10 on lakes and lower minimums", () => {
  const at = (risk) => assessLoad(200, s({ ice: "clear", risk }));
  assert.deepEqual([at("cautious").k, at("accepted").k, at("high").k], [4, 6, 10]);
  assert.deepEqual([at("cautious").minCm, at("accepted").minCm, at("high").minCm], [10, 5, 4]);
});

test("70 kg skater on 3.5 cm clear ice is flagged at every risk level", () => {
  // 3.5 cm true -> about 41 mm read if the reading is ~16% high; still flagged
  for (const risk of ["cautious", "accepted", "high"])
    assert.notEqual(assessLoad(41, s({ ice: "clear", risk, weightKg: 70 })).status, "meets-guidance", risk);
});

test("default risk level is cautious", () => {
  assert.equal(LOAD_DEFAULTS.risk, "cautious");
});
