import { setup, axes, line, css, db } from "./plot.js";
import { slider, row, canvas, button, out, h, plotSpectrum, n0 } from "./ui.js";
import { play, strike, noise, mix } from "./synth.js";
import { strikeSeries, SR } from "./scenes.js";
import { IceAnalyzer, IceSession, DEFAULTS, AGGREGATE_DEFAULTS } from "../../js/analyzer.js";
import { findPeak, localBackground, PEAK_MIN_PROMINENCE_DB, PEAK_LEVEL_WEIGHT } from "../../js/dsp.js";

const NFFT = DEFAULTS.nfft;

function oneStrike(humDb) {
  const x = noise(SR * 3, -62, 4, 130, humDb);
  mix(x, strike({ fc: 600, seed: 12, r: 3, thump: 0.6, ring: 0.35 }), 2.0, 0.8);
  const d = new Float32Array(SR * 0.2); for (let k = 0; k < d.length; k++) d[k] = 0.25 * Math.exp(-k / (SR * 0.03)) * Math.sin(2 * Math.PI * 2210 * k / SR);
  mix(x, d, 2.004, 0.3);
  return x;
}
function analyse(x, subtract) {
  const an = new IceAnalyzer(SR, subtract ? {} : { backgroundSec: 0 });
  const evs = []; for (let i = 0; i < x.length; i += 2048) evs.push(...an.push(x.subarray(i, i + 2048)));
  evs.push(...an.flush());
  return evs.find((e) => e.duration > 0.1) ?? evs[0];
}

/** All peaks that compete (prominence >= 4 dB), scored exactly as findPeak does. */
function candidates(power) {
  const bin = SR / NFFT, dbs = Array.from(power, (p) => db(p)), out = [];
  for (let k = Math.max(2, Math.ceil(DEFAULTS.fMin / bin)); k <= Math.floor(DEFAULTS.fMax / bin); k++) {
    if (!(dbs[k] >= dbs[k - 1] && dbs[k] > dbs[k + 1])) continue;
    const bg = localBackground(dbs, k), prom = dbs[k] - bg;
    if (prom >= PEAK_MIN_PROMINENCE_DB) out.push({ k, f: k * bin, level: dbs[k], bg, prom, score: prom + PEAK_LEVEL_WEIGHT * dbs[k] });
  }
  return out;
}

export function prominence(el) {
  el.classList.add("w");
  const r = row(el);
  const sub = h(`<label class="small"><input type="checkbox" checked> Subtract the background spectrum</label>`); r.append(sub);
  const hum = slider(r, { label: "Hum at 130 Hz in the background", min: -60, max: -34, step: 1, value: -40, unit: "dBFS" });
  const pb = button(r, "▶ Hear the strike");
  const c = canvas(el, 240, "Spectrum of one strike, with the competing peaks marked");
  const info = out(el);
  let ev, cands, sel = null, ax, x;
  const draw = () => {
    const p = ev.spectrum.power;
    ax = plotSpectrum(c, [{ power: p, sampleRate: SR, nfft: NFFT, color: css("--accent"), fill: true }], { fMin: 80, fMax: 4000, dbRange: 70, band: [100, 3000] });
    const g = c.getContext("2d");
    const win = sel ?? cands.find((q) => Math.abs(q.f - ev.frequency) < 3);
    if (sel) {
      const lo = Math.floor(sel.k / Math.SQRT2), hi = Math.ceil(sel.k * Math.SQRT2), gap = Math.max(2, Math.round(sel.k * 0.06)), bin = SR / NFFT;
      g.fillStyle = css("--warn"); g.globalAlpha = 0.12;
      g.fillRect(ax.X(lo * bin), ax.box.t, ax.X((sel.k - gap) * bin) - ax.X(lo * bin), ax.box.b - ax.box.t);
      g.fillRect(ax.X((sel.k + gap) * bin), ax.box.t, ax.X(hi * bin) - ax.X((sel.k + gap) * bin), ax.box.b - ax.box.t);
      g.globalAlpha = 1;
      line(g, [[ax.X(lo * bin), ax.Y(sel.bg)], [ax.X(hi * bin), ax.Y(sel.bg)]], css("--warn"), 2);
      line(g, [[ax.X(sel.f), ax.Y(sel.bg)], [ax.X(sel.f), ax.Y(sel.level)]], css("--warn"), 2);
    }
    for (const q of cands) {
      const won = Math.abs(q.f - ev.frequency) < 3;
      g.fillStyle = won ? css("--good") : css("--text");
      g.beginPath(); g.arc(ax.X(q.f), ax.Y(q.level), won ? 6 : 4, 0, 7); g.fill();
    }
    const best = cands.reduce((a, b) => (b.score > a.score ? b : a), cands[0]);
    const show = sel ?? best;
    info.innerHTML = (show ? `<b>${sel ? "Selected" : "Winner"}: ${Math.round(show.f)} Hz.</b> Level ${show.level.toFixed(1)} dB; median of its neighbourhood ${show.bg.toFixed(1)} dB;
      prominence ${show.prom.toFixed(1)} dB; score ${show.prom.toFixed(1)} + 0.7 × (${show.level.toFixed(1)}) = <b>${show.score.toFixed(1)}</b>. ` : "") +
      `${cands.length} peaks have at least 4 dB prominence (dots). The app's findPeak picked <b class="good">${Math.round(ev.frequency)} Hz</b> (green), ` +
      `which with the default formula means ${Math.round(ev.thicknessMm)} mm. The strike was made on 57 mm ice, so the right answer is 600 Hz. Tap a dot to see its neighbourhood (orange) and median (orange line). Then switch the background subtraction off and watch the hum's peak at 130 Hz grow.`;
  };
  const run = () => {
    x = oneStrike(hum.value);
    ev = analyse(x, sub.querySelector("input").checked);
    cands = candidates(ev.spectrum.power); sel = null; draw();
  };
  c.addEventListener("click", (e) => {
    const rc = c.getBoundingClientRect(), px = e.clientX - rc.left, py = e.clientY - rc.top;
    let best = null, bd = 30;
    for (const q of cands) { const d = Math.hypot(ax.X(q.f) - px, ax.Y(q.level) - py); if (d < bd) { bd = d; best = q; } }
    sel = best; draw();
  });
  sub.addEventListener("change", run); hum.on(run);
  pb.addEventListener("click", () => play(x.subarray(Math.round(SR * 1.5)), SR, 2));
  new ResizeObserver(() => ev && draw()).observe(c);
  run();
}

export function aggregate(el) {
  el.classList.add("w");
  const r = row(el);
  const n = slider(r, { label: "Strikes", min: 1, max: 6, step: 1, value: 6 });
  const dist = slider(r, { label: "Distracting ring of the striker", min: 0, max: 1.2, step: 0.05, value: 0.5, fmt: (v) => v.toFixed(2) });
  const r2 = row(el); const pb = button(r2, "▶ Hear these strikes"); const nb = button(r2, "New random strikes");
  const c = canvas(el, 240, "Each strike's spectrum, thin, and their sum, thick");
  const res = out(el);
  const tbl = h(`<div class="events"></div>`); el.append(tbl);
  let seed = 5, x;
  const run = () => {
    const s = strikeSeries({ n: n.value, distractor: dist.value, seed });
    x = s.x;
    const ss = new IceSession(SR, {}, { windowSec: 30 });
    let reading = null; const evs = [];
    for (let i = 0; i < x.length; i += 2048) { const o = ss.push(x.subarray(i, i + 2048)); evs.push(...o.events); reading = o.reading ?? reading; }
    const o = ss.flush(); evs.push(...o.events); reading = o.reading ?? reading;
    const acc = evs.filter((e) => e.accepted);
    const series = acc.map((e) => {
      let tot = 0; const p = e.spectrum.power, bin = SR / NFFT;
      for (let k = Math.ceil(100 / bin); k <= 3000 / bin; k++) tot += p[k];
      const agree = reading && Math.abs(e.frequency / reading.frequency - 1) <= AGGREGATE_DEFAULTS.agreementTolerance;
      return { power: p.map((v) => v / tot), sampleRate: SR, nfft: NFFT, color: agree ? css("--good") : css("--bad"), width: 1 };
    });
    if (reading) series.push({ power: reading.spectrum.power, sampleRate: SR, nfft: NFFT, color: css("--accent"), width: 2.5, fill: true });
    plotSpectrum(c, series, { fMin: 80, fMax: 4000, dbRange: 60, band: [100, 3000],
      marks: reading ? [{ f: reading.frequency, text: Math.round(reading.frequency) + " Hz", color: css("--accent") }] : [] });
    if (!reading) { res.innerHTML = "No accepted strikes."; tbl.innerHTML = ""; return; }
    const cl = (v) => Math.max(0, Math.min(1, v));
    const pf = cl((reading.prominenceDb - 4) / 12), nf = cl(reading.events / 6);
    res.innerHTML = `Sum of ${reading.events} strike${reading.events > 1 ? "s" : ""}: <b>${Math.round(reading.frequency)} Hz → ${Math.round(reading.thicknessMm)} mm</b> (made on 80 mm ice: 429 Hz).
      Prominence ${reading.prominenceDb.toFixed(1)} dB, agreement ${Math.round(reading.agreement * 100)}%.
      <b class="${reading.steady ? "good" : "bad"}">${reading.steady ? "Steady." : "Not steady: " + reading.reasons.join(", ") + "."}</b><br>
      Confidence = ${reading.agreement.toFixed(2)} (agreement) × ${pf.toFixed(2)} (prominence factor: (${reading.prominenceDb.toFixed(1)} − 4)/12, capped at 1) × ${nf.toFixed(2)} (strikes/6, capped at 1) = <b>${reading.confidence.toFixed(2)}</b>`;
    tbl.innerHTML = `<table><thead><tr><th>Strike</th><th>Its own peak</th><th>Within 8% of ${Math.round(reading.frequency)} Hz?</th></tr></thead><tbody>` +
      acc.map((e, i) => { const ok = Math.abs(e.frequency / reading.frequency - 1) <= 0.08; return `<tr><td>${i + 1}</td><td>${Math.round(e.frequency)} Hz</td><td class="${ok ? "good" : "bad"}">${ok ? "yes" : "no"}</td></tr>`; }).join("") + "</tbody></table>";
  };
  n.on(run); dist.on(run);
  nb.addEventListener("click", () => { seed = (seed * 7 + 3) % 997; run(); });
  pb.addEventListener("click", () => play(x, SR, 2));
  new ResizeObserver(run).observe(c);
}
