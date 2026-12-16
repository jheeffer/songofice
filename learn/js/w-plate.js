import { setup, axes, line, css, label } from "./plot.js";
import { slider, row, canvas, button, out, h, select, n0, sig, whileVisible } from "./ui.js";
import { play, strike, noise, mix } from "./synth.js";
import { IceSession } from "../../js/analyzer.js";
import { CALIBRATIONS } from "../../js/calibration.js";

const SR = 48000;
export const cAir = (T) => 331.3 * Math.sqrt(1 + T / 273.15);
/** f_c * h in Hz*m from the dry coincidence formula. */
export const Cdry = ({ c = 330, rho = 990, nu = 0.3, E = 2.8e9 }) => (c * c / (2 * Math.PI)) * Math.sqrt(12 * rho * (1 - nu * nu) / E);

// Two planks under the same weight.
export function stiffness(el) {
  el.classList.add("w");
  const s = slider(row(el), { label: "Thickness of plank B, × plank A", min: 0.5, max: 3, step: 0.1, value: 2, fmt: (v) => v.toFixed(1) });
  const c = canvas(el, 170, "Two planks bending under the same weight");
  const o = out(el);
  const draw = () => {
    const { g, w } = setup(c), k = s.value;
    const plank = (y0, t, sag, name) => {
      const x0 = 30, x1 = w - 30, pts = [];
      for (let i = 0; i <= 60; i++) { const u = i / 60, x = x0 + u * (x1 - x0); pts.push([x, y0 + sag * Math.sin(Math.PI * u)]); }
      g.fillStyle = css("--ice"); g.globalAlpha = 0.7; g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); [...pts].reverse().forEach(([x, y]) => g.lineTo(x, y + t)); g.fill(); g.globalAlpha = 1;
      g.fillStyle = css("--text"); g.fillRect(x0 - 8, y0 - 2, 8, t + 14); g.fillRect(x1, y0 - 2, 8, t + 14);
      const mx = (x0 + x1) / 2; g.fillStyle = css("--bad"); g.fillRect(mx - 9, y0 + sag - 16, 18, 14);
      label(g, name, 4, y0 - 6, css("--muted"));
    };
    plank(30, 6, 36, "A");
    plank(110, 6 * k, Math.min(60, 36 / k ** 3), "B");
    o.innerHTML = `Plank B is ${k.toFixed(1)}× as thick, so ${k.toFixed(1)}³ = <b>${(k ** 3).toFixed(2)}×</b> as stiff, and sags ${(k ** 3).toFixed(2)}× less under the same weight.`;
  };
  s.on(draw); new ResizeObserver(draw).observe(c); draw();
}

// Phase speed of bending waves vs frequency, with the speed of sound in air.
export function dispersion(el) {
  el.classList.add("w");
  const r = row(el);
  const hh = slider(r, { label: "Ice thickness", min: 10, max: 300, value: 60, log: true, fmt: Math.round, unit: "mm" });
  const T = slider(r, { label: "Air temperature", min: -30, max: 5, step: 1, value: -5, unit: "°C" });
  const E = slider(r, { label: "Young's modulus E", min: 1, max: 10, step: 0.1, value: 2.8, fmt: (v) => v.toFixed(1), unit: "GPa" });
  const c = canvas(el, 240, "Speed of bending waves and of sound in air, against frequency");
  el.append(h(`<p class="legend"><i style="background:var(--ice)"></i>bending wave in the ice <i style="background:var(--air)"></i>sound in air</p>`));
  const o = out(el);
  const draw = () => {
    const ctx = setup(c), g = ctx.g, hm = hh.value / 1000, rho = 990, nu = 0.3, Em = E.value * 1e9, ca = cAir(T.value);
    const D = Em * hm ** 3 / (12 * (1 - nu * nu)), q = Math.pow(D / (rho * hm), 0.25);
    const cb = (f) => Math.sqrt(2 * Math.PI * f) * q;
    const ax = axes(ctx, { min: 20, max: 10000, log: true, label: "frequency, Hz" }, { min: 20, max: 2000, log: true, label: "speed, m/s" });
    const pts = []; for (let i = 0; i <= 200; i++) { const f = 20 * Math.pow(500, i / 200); pts.push([ax.X(f), ax.Y(cb(f))]); }
    line(g, pts.filter(([, y]) => y >= ax.box.t && y <= ax.box.b), css("--ice"), 2.5);
    line(g, [[ax.box.l, ax.Y(ca)], [ax.box.r, ax.Y(ca)]], css("--air"), 2.5);
    const fc = ca * ca / (2 * Math.PI * q * q);
    g.fillStyle = css("--text"); g.beginPath(); g.arc(ax.X(fc), ax.Y(ca), 6, 0, 7); g.fill();
    label(g, `f_c ≈ ${n0(fc)} Hz`, ax.X(fc) + 8, ax.Y(ca) - 8, css("--text"));
    const C = fc * hh.value;
    o.innerHTML = `Sound in air at ${T.value} °C: ${ca.toFixed(1)} m/s. The lines cross at <b>f<sub>c</sub> ≈ ${n0(fc)} Hz</b>. ` +
      `f<sub>c</sub> × h = ${n0(C)} Hz·mm (ρ = 990 kg/m³, ν = 0.3). Change the thickness: the crossing moves, but f<sub>c</sub> × h stays put. Change E or the temperature: it doesn't.`;
  };
  [hh, T, E].forEach((s) => s.on(draw)); new ResizeObserver(draw).observe(c); draw();
}

// Pressure field above a bending wave: radiating or not.
export function coincidence(el) {
  el.classList.add("w");
  const s = slider(row(el), { label: "Frequency, as a multiple of f_c", min: 0.3, max: 3, step: 0.01, value: 0.5, fmt: (v) => v.toFixed(2) + " × f_c" });
  const c = canvas(el, 220, "Air pressure above the bending ice: dark and light bands are sound waves");
  const o = out(el);
  let raf = 0, t = 0, img = null;
  const draw = () => {
    const { g, w, h: H } = setup(c), r = s.value;
    // units: air wavelength at f_c = 1. Bending phase speed c_B = c*sqrt(r) -> lambda_B = sqrt(r)/r, lambda_air = 1/r
    const kAir = 2 * Math.PI * r, kB = 2 * Math.PI * r / Math.sqrt(r), iceH = 28;
    const W = 160, Hh = 70, sc = 3.2 / W; // show 3.2 air wavelengths (at f_c) across
    img ??= g.createImageData(W, Hh);
    const kz2 = kAir * kAir - kB * kB, rad = kz2 > 0, kz = Math.sqrt(Math.abs(kz2));
    const ic = css("--ice"), ac = hexToRgb(css("--air")), bg = hexToRgb(css("--bg"));
    for (let j = 0; j < Hh; j++) for (let i = 0; i < W; i++) {
      const x = i * sc, z = (Hh - j) * sc;
      const ph = kB * x - t, v = rad ? Math.cos(ph - kz * z) : Math.exp(-kz * z) * Math.cos(ph);
      const a = 0.5 + 0.5 * v, idx = 4 * (j * W + i);
      for (let ch = 0; ch < 3; ch++) img.data[idx + ch] = bg[ch] + (ac[ch] - bg[ch]) * a * 0.9;
      img.data[idx + 3] = 255;
    }
    const off = new OffscreenCanvasOr(W, Hh); off.ctx.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(off.canvas, 0, 0, w, H - iceH);
    // ice
    const pts = []; for (let i = 0; i <= 200; i++) { const x = i / 200 * w, xx = i / 200 * W * sc; pts.push([x, H - iceH + 6 + 5 * Math.sin(kB * xx - t)]); }
    g.fillStyle = ic; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.lineTo(w, H); g.lineTo(0, H); g.fill();
    label(g, "ice", 6, H - 4, css("--panel"));
    label(g, "air", 6, 14, css("--text"));
    const ang = rad ? Math.asin(Math.min(1, kB / kAir)) * 180 / Math.PI : null;
    o.innerHTML = r < 0.995 ? `<b>Below f<sub>c</sub>:</b> the ice wave (speed ${Math.sqrt(r).toFixed(2)} × the speed of sound) is slower than sound. The pressure pattern fades within a fraction of a wavelength above the ice: no sound leaves.`
      : r < 1.03 ? `<b>At f<sub>c</sub>:</b> ice and air waves match. The sound runs along the surface (grazing), strongly: this is the tone a listener on the ice hears.`
      : `<b>Above f<sub>c</sub>:</b> the ice wave is ${Math.sqrt(r).toFixed(2)} × as fast as sound. Sound leaves at ${ang.toFixed(0)}° from straight up, away from a listener on the ice, and less efficiently.`;
  };
  const loop = () => { t += 0.12; draw(); raf = requestAnimationFrame(loop); };
  whileVisible(c, () => { cancelAnimationFrame(raf); if (!matchMedia("(prefers-reduced-motion: reduce)").matches) loop(); else draw(); }, () => cancelAnimationFrame(raf));
  s.on(() => { img = null; draw(); });
  draw();
}

function OffscreenCanvasOr(w, h) {
  const canvas = document.createElement("canvas"); canvas.width = w; canvas.height = h;
  return { canvas, ctx: canvas.getContext("2d") };
}
function hexToRgb(c) {
  const m = c.match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  return m ? [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] : [128, 128, 128];
}

/** Synthetic strikes: listen, and let the app's analyser read them back. */
export function hear(el) {
  el.classList.add("w");
  if (el.dataset.mode === "pair") {
    const p = h(`<div class="pair"></div>`); el.append(p);
    button(p, "▶ Strike A").addEventListener("click", () => play(strike({ fc: 34300 / 30, r: 25, seed: 3, dur: 0.7 }), SR, 0.7));
    button(p, "▶ Strike B").addEventListener("click", () => play(strike({ fc: 34300 / 120, r: 25, seed: 4, dur: 0.7 }), SR, 0.7));
    return;
  }
  const r = row(el);
  const hh = slider(r, { label: "Thickness", min: 10, max: 300, value: 40, log: true, fmt: Math.round, unit: "mm" });
  const dist = slider(r, { label: "Distance to the strike", min: 1, max: 60, value: 25, log: true, fmt: Math.round, unit: "m" });
  const r2 = row(el);
  const T = slider(r2, { label: "Air temperature", min: -30, max: 5, step: 1, value: -5, unit: "°C" });
  const E = slider(r2, { label: "Effective E", min: 1, max: 10, step: 0.1, value: 2.8, fmt: (v) => v.toFixed(1), unit: "GPa" });
  const r3 = row(el);
  const pb = button(r3, "▶ Strike", "primary"), lb = button(r3, "Let the app listen to 4 strikes");
  const o = out(el), res = out(el);
  const fc = () => Cdry({ c: cAir(T.value), E: E.value * 1e9 }) * 1000 / hh.value;
  const upd = () => {
    const C = Cdry({ c: cAir(T.value), E: E.value * 1e9 }) * 1000;
    o.innerHTML = `C = c²/2π · √(12ρ(1 − ν²)/E) = <b>${n0(C)} Hz·mm</b> (c = ${cAir(T.value).toFixed(1)} m/s, ρ = 990, ν = 0.3). Tone: ${n0(C)} / ${Math.round(hh.value)} = <b>${n0(fc())} Hz</b>.`;
    res.textContent = "";
  };
  [hh, T, E].forEach((s) => s.on(upd)); upd();
  pb.addEventListener("click", () => play(strike({ fc: fc(), r: dist.value, seed: 9, dur: 0.8, cAir: cAir(T.value) }), SR, 0.7));
  lb.addEventListener("click", () => {
    const x = noise(SR * 3.4, -60, 2);
    for (let i = 0; i < 4; i++) mix(x, strike({ fc: fc(), r: Math.min(dist.value, 4) + i, seed: 20 + i, cAir: cAir(T.value) }), 0.5 + 0.7 * i, 0.4);
    const ss = new IceSession(SR); let rd = null;
    for (let i = 0; i < x.length; i += 2048) rd = ss.push(x.subarray(i, i + 2048)).reading ?? rd;
    rd = ss.flush().reading ?? rd;
    play(x, SR, 0.7);
    const fit = rd ? 31400 / rd.frequency : NaN;
    res.innerHTML = rd ? `The app heard <b>${Math.round(rd.frequency)} Hz</b>: ${Math.round(rd.thicknessMm)} mm with its default formula (34300 / f), ${Math.round(fit)} mm with the fitted one (31400 / f). ` +
      `The true thickness here is ${Math.round(hh.value)} mm. With T = −5 °C and E = 2.8 GPa, the sound model and the default formula agree within about 2%; change either and they part, ` +
      `which is exactly the uncertainty of reading thickness from sound.` : "No steady reading.";
  });
}
