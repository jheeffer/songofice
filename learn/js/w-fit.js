import { setup, axes, line, css, label } from "./plot.js";
import { slider, row, canvas, button, out, h, n0, sig } from "./ui.js";
import { cAir, Cdry } from "./w-plate.js";

// Labelled points: tone the app reads (Hz) vs known thickness (mm). From the app's docs/calibration/fit.json.
const POINTS = [
  { set: "drilled", name: "Storvatnet", h: 180, f: 164.1 }, { set: "drilled", name: "Langvannet", h: 220, f: 130.3 },
  { set: "drilled", name: "Langvannet", h: 225, f: 128.8 }, { set: "drilled", name: "Kråkskarvatnet (layered)", h: 255, f: 131.2 },
  { set: "kärnis", name: "kärnis 22", h: 22, f: 1518.5 }, { set: "kärnis", name: "kärnis 35", h: 35, f: 965.0 },
  { set: "kärnis", name: "kärnis 45", h: 45, f: 681.6 }, { set: "kärnis", name: "kärnis 60", h: 60, f: 532.5 },
  { set: "kärnis", name: "kärnis 80", h: 80, f: 373.8 }, { set: "kärnis", name: "kärnis 120", h: 120, f: 259.8 },
  { set: "gauge", name: "gauge reading", h: 45, f: 761.0 },
];
const COLORS = { drilled: "--good", "kärnis": "--ice", gauge: "--warn" };

export function fit(el) {
  el.classList.add("w");
  const r = row(el);
  const C = slider(r, { label: "Your C", min: 25000, max: 40000, step: 50, value: 38000, fmt: n0, unit: "Hz·mm" });
  const best = button(r, "Show the best fit");
  const c = canvas(el, 280, "Known thickness against measured tone, log-log, with the line h = C / f");
  el.append(h(`<p class="legend"><i style="background:var(--good);height:8px"></i>drilled <i style="background:var(--ice);height:8px"></i>kärnis video labels <i style="background:var(--warn);height:8px"></i>gauge
    <i style="background:var(--accent)"></i>your line <i style="border-top:2px dashed var(--muted)"></i>34,300 (app default)</p>`));
  const o = out(el), tbl = h(`<div class="events"></div>`); el.append(tbl);
  const gm = Math.exp(POINTS.reduce((a, p) => a + Math.log(p.f * p.h), 0) / POINTS.length);
  const err = (k) => POINTS.map((p) => k / p.f / p.h - 1);
  const rms = (k) => Math.sqrt(err(k).reduce((a, e) => a + e * e, 0) / POINTS.length);
  const draw = () => {
    const ctx = setup(c), g = ctx.g;
    const ax = axes(ctx, { min: 100, max: 2000, log: true, label: "tone f, Hz" }, { min: 15, max: 400, log: true, label: "thickness h, mm" });
    const ln = (k, col, w, dash) => line(g, [[ax.X(100), ax.Y(k / 100)], [ax.X(2000), ax.Y(k / 2000)]].map(([x, y]) => [x, Math.max(ax.box.t, Math.min(ax.box.b, y))]), col, w, dash);
    ln(34300, css("--muted"), 1.5, [5, 4]);
    ln(C.value, css("--accent"), 2.5);
    for (const p of POINTS) {
      const y = ax.Y(p.h), ym = ax.Y(C.value / p.f), x = ax.X(p.f);
      line(g, [[x, y], [x, ym]], css("--bad"), 1);
      g.fillStyle = css(COLORS[p.set]); g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill();
    }
    const e = err(C.value);
    o.innerHTML = `RMS thickness error: <b>${(rms(C.value) * 100).toFixed(1)}%</b>. Your line reads ${e.filter((x) => x > 0).length} of 11 points too thick. ` +
      `Red ticks: each point's miss. (34,300 gives ${(rms(34300) * 100).toFixed(1)}%.)`;
    tbl.innerHTML = `<table><thead><tr><th>Point</th><th>h</th><th>f</th><th>f·h</th><th>C/f</th><th>Error</th></tr></thead><tbody>` +
      POINTS.map((p, i) => `<tr><td>${p.name}</td><td>${p.h}</td><td>${p.f.toFixed(0)}</td><td>${n0(p.f * p.h)}</td><td>${(C.value / p.f).toFixed(0)}</td><td class="${e[i] > 0 ? "bad" : "good"}">${e[i] > 0 ? "+" : ""}${(e[i] * 100).toFixed(0)}%</td></tr>`).join("") + "</tbody></table>";
  };
  C.on(draw);
  best.addEventListener("click", () => { C.value = Math.round(gm / 50) * 50; o.insertAdjacentHTML("beforeend", ` <b>Best fit: C = ${n0(gm)}</b>, the geometric mean of the f·h column.`); });
  new ResizeObserver(draw).observe(c); draw();
}

// Temperature and stiffness effects on C.
export function temperature(el) {
  el.classList.add("w");
  const r = row(el);
  const T = slider(r, { label: "Air temperature", min: -30, max: 5, step: 1, value: -15, unit: "°C" });
  const E = slider(r, { label: "Effective E", min: 1.5, max: 6, step: 0.1, value: 2.8, fmt: (v) => v.toFixed(1), unit: "GPa" });
  const o = out(el);
  const upd = () => {
    const c0 = cAir(0), ct = cAir(T.value), rel = (ct / c0) ** 2 * Math.sqrt(2.8 / E.value);
    const C = Cdry({ c: ct, E: E.value * 1e9 }) * 1000;
    o.innerHTML = `Speed of sound: ${ct.toFixed(1)} m/s (${c0.toFixed(1)} at 0 °C). C = <b>${n0(C)} Hz·mm</b>, which is ${((rel - 1) * 100).toFixed(1)}% from the value at 0 °C and E = 2.8 GPa. ` +
      `A tone of 343 Hz then means <b>${Math.round(C / 343)} mm</b>, against ${Math.round(Cdry({ c: c0 }) * 1000 / 343)} mm at 0 °C and 2.8 GPa.`;
  };
  T.on(upd); E.on(upd); upd();
}

/** f_c * h (Hz*m) with the water below as added mass. Our own model; see the text. */
export function Cwet({ E, nu = 0.33, rhoI = 917, rhoW = 1000, c = 331, cW = 1450, water = true }) {
  // At coincidence k = w/c. Let x = w*h; then  B x^3 / c^4 - rhoI x - rhoW c' = 0,  B = E / (12(1 - nu^2)), c' = c / sqrt(1 - (c/cW)^2).
  const B = E / (12 * (1 - nu * nu)), cp = c / Math.sqrt(1 - (c / cW) ** 2);
  let lo = 1, hi = 1e7;
  for (let i = 0; i < 200; i++) { const x = Math.sqrt(lo * hi); (B * x ** 3 / c ** 4 - rhoI * x - (water ? rhoW * cp : 0) > 0) ? (hi = x) : (lo = x); }
  return Math.sqrt(lo * hi) / (2 * Math.PI);
}

export function water(el) {
  el.classList.add("w");
  const r = row(el);
  const E = slider(r, { label: "Young's modulus E", min: 1, max: 12, step: 0.1, value: 9.2, fmt: (v) => v.toFixed(1), unit: "GPa" });
  const T = slider(r, { label: "Air temperature", min: -30, max: 5, step: 1, value: -5, unit: "°C" });
  const c = canvas(el, 230, "C against E, with and without the water");
  el.append(h(`<p class="legend"><i style="background:var(--ice)"></i>with water below <i style="background:var(--air)"></i>air on both sides
    <i style="border-top:2px dashed var(--muted)"></i>34,300 and 31,400</p>`));
  const o = out(el);
  const draw = () => {
    const ctx = setup(c), g = ctx.g, ca = cAir(T.value);
    const ax = axes(ctx, { min: 1, max: 12, label: "E, GPa" }, { min: 15000, max: 70000, label: "C, Hz·mm" });
    for (const k of [34300, 31400]) line(g, [[ax.box.l, ax.Y(k)], [ax.box.r, ax.Y(k)]], css("--muted"), 1, [5, 4]);
    const wet = [], dry = [];
    for (let e = 1; e <= 12.001; e += 0.1) { wet.push([ax.X(e), ax.Y(Cwet({ E: e * 1e9, c: ca }) * 1000)]); dry.push([ax.X(e), ax.Y(Cwet({ E: e * 1e9, c: ca, water: false }) * 1000)]); }
    line(g, wet.filter(([, y]) => y >= ax.box.t), css("--ice"), 2.5); line(g, dry.filter(([, y]) => y >= ax.box.t), css("--air"), 2.5);
    const cw = Cwet({ E: E.value * 1e9, c: ca }) * 1000, cd = Cwet({ E: E.value * 1e9, c: ca, water: false }) * 1000;
    g.fillStyle = css("--text"); g.beginPath(); g.arc(ax.X(E.value), ax.Y(cw), 5, 0, 7); g.fill(); g.beginPath(); g.arc(ax.X(E.value), ax.Y(cd), 5, 0, 7); g.fill();
    o.innerHTML = `At E = ${E.value.toFixed(1)} GPa (ρ = 917 kg/m³, ν = 0.33, c = ${ca.toFixed(0)} m/s, water 1000 kg/m³ with sound speed 1450 m/s): ` +
      `with water <b>C ≈ ${n0(cw)}</b>, without ${n0(cd)} Hz·mm. Without water, matching 31,400 takes E ≈ ${sig(findE(31400, ca, false), 2)} GPa; with water, E ≈ ${sig(findE(31400, ca, true), 2)} GPa.`;
  };
  [E, T].forEach((s) => s.on(draw)); new ResizeObserver(draw).observe(c); draw();
}
function findE(target, c, water) {
  let lo = 0.1, hi = 50;
  for (let i = 0; i < 80; i++) { const m = Math.sqrt(lo * hi); (Cwet({ E: m * 1e9, c, water }) * 1000 > target) ? (lo = m) : (hi = m); }
  return Math.sqrt(lo * hi);
}
