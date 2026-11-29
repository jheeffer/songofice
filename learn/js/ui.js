// Small UI helpers shared by the interactives.
import { setup, axes, line, css, db } from "./plot.js";
import { findPeak } from "../../js/dsp.js";

export function h(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstElementChild; }

/**
 * A labelled range slider. log: true maps the slider linearly onto log(value).
 * Returns { input, get value(), set value(v), on(fn) }.
 */
export function slider(parent, { label, min, max, step = 0, value, log = false, fmt = (v) => v, unit = "" }) {
  const el = h(`<label class="sl"><span>${label}: <b></b> ${unit}</span><input type="range"></label>`);
  const input = el.querySelector("input"), out = el.querySelector("b");
  const N = 1000;
  const toPos = (v) => log ? (Math.log(v / min) / Math.log(max / min)) * N : ((v - min) / (max - min)) * N;
  const fromPos = (p) => { let v = log ? min * Math.pow(max / min, p / N) : min + (p / N) * (max - min); if (step) v = Math.round(v / step) * step; return +v.toFixed(10); };
  input.min = 0; input.max = N; input.step = 1;
  let v = value; input.value = toPos(v); out.textContent = fmt(v);
  const fns = [];
  input.addEventListener("input", () => { v = fromPos(+input.value); out.textContent = fmt(v); fns.forEach((f) => f(v)); });
  parent.append(el);
  return { input, get value() { return v; }, set value(x) { v = x; input.value = toPos(x); out.textContent = fmt(x); fns.forEach((f) => f(v)); }, on(f) { fns.push(f); return this; } };
}

export function row(parent) { const r = h(`<div class="row"></div>`); parent.append(r); return r; }
export function canvas(parent, height = 180, aria = "") {
  const c = document.createElement("canvas"); c.dataset.h = height; if (aria) { c.setAttribute("role", "img"); c.setAttribute("aria-label", aria); }
  parent.append(c); return c;
}
export function button(parent, text, cls = "") { const b = h(`<button type="button" class="${cls}">${text}</button>`); parent.append(b); return b; }
export function select(parent, label, options, value) {
  const el = h(`<label class="small">${label} <select></select></label>`);
  const s = el.querySelector("select");
  for (const [v, t] of options) s.add(new Option(t, v));
  s.value = value; parent.append(el); return s;
}
export function out(parent, cls = "out") { const p = h(`<p class="${cls}"></p>`); parent.append(p); return p; }

/** Run fn only while el is on screen (for animations). */
export function whileVisible(el, start, stop) {
  const io = new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()));
  io.observe(el);
}

export const n0 = (v) => Math.round(v).toLocaleString("en-US");
export const n1 = (v) => (Math.round(v * 10) / 10).toLocaleString("en-US");
export const sig = (v, d = 3) => Number(v.toPrecision(d)).toLocaleString("en-US");

/**
 * Plot a power spectrum (as dB) on a log-frequency axis.
 * series: [{power, sampleRate, nfft, color, width, fill?}], marks: [{f, color, text}]
 */
export function plotSpectrum(c, series, { fMin = 50, fMax = 5000, dbRange = 60, band = null, marks = [], top = null, height } = {}) {
  const ctx = setup(c, height);
  let mx = -Infinity;
  for (const s of series) {
    const bin = s.sampleRate / s.nfft;
    for (let k = Math.ceil(fMin / bin); k <= Math.min(s.power.length - 1, fMax / bin); k++) mx = Math.max(mx, db(s.power[k]));
  }
  if (top != null) mx = top;
  if (!isFinite(mx)) mx = 0;
  const yTop = Math.ceil(mx / 10) * 10 + 5;
  const a = axes(ctx, { min: fMin, max: fMax, log: true, label: "Hz" }, { min: yTop - dbRange, max: yTop, label: "dB" });
  const { g } = ctx;
  if (band) { g.fillStyle = css("--soft"); g.globalAlpha = 0.6; g.fillRect(a.X(band[0]), a.box.t, a.X(band[1]) - a.X(band[0]), a.box.b - a.box.t); g.globalAlpha = 1; }
  for (const s of series) {
    const bin = s.sampleRate / s.nfft, pts = [];
    for (let k = Math.max(1, Math.ceil(fMin / bin)); k <= Math.min(s.power.length - 1, fMax / bin); k++)
      pts.push([a.X(k * bin), Math.max(a.box.t, Math.min(a.box.b, a.Y(db(s.power[k]))))]);
    if (s.fill) {
      g.save(); g.fillStyle = s.color; g.globalAlpha = 0.25; g.beginPath(); g.moveTo(pts[0][0], a.box.b);
      for (const p of pts) g.lineTo(p[0], p[1]); g.lineTo(pts[pts.length - 1][0], a.box.b); g.fill(); g.restore();
    }
    line(g, pts, s.color, s.width ?? 1.5, s.dash);
  }
  for (const m of marks) {
    if (!(m.f > 0)) continue;
    const x = a.X(m.f);
    line(g, [[x, a.box.t], [x, a.box.b]], m.color ?? css("--bad"), 1.5, [4, 3]);
    if (m.text) { g.fillStyle = m.color ?? css("--bad"); g.font = "12px system-ui"; g.textAlign = x > (a.box.l + a.box.r) / 2 ? "right" : "left"; g.fillText(m.text, x + (g.textAlign === "left" ? 4 : -4), a.box.t + 12); }
  }
  return a;
}

export { findPeak };
