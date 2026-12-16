import { setup, axes, line, css, db, label } from "./plot.js";
import { slider, row, canvas, button, out, h, select, plotSpectrum, n1, sig } from "./ui.js";
import { play } from "./synth.js";
import { mic, micButton } from "./mic.js";
import { fft, hann, welchPower, findPeak } from "../../js/dsp.js";
import { thicknessMm } from "../../js/calibration.js";

const SR = 48000;

// Build a sound from up to four sines.
export function fourier(el) {
  el.classList.add("w");
  const comps = [[200, 1], [400, 0], [600, 0], [1000, 0]];
  const presets = { "Pure tone": [[200, 1], [400, 0], [600, 0], [1000, 0]], "Tone + 3rd harmonic": [[200, 1], [400, 0], [600, 0.5], [1000, 0]],
    "Square-ish": [[200, 1], [600, 0.33], [1000, 0.2], [1400, 0.14]], "Two unrelated tones": [[200, 1], [317, 0.8], [600, 0], [1000, 0]] };
  const pr = row(el);
  const sliders = [];
  const grid = h(`<div></div>`); el.append(grid);
  comps.forEach(([f, a], i) => {
    const r = row(grid);
    sliders.push([slider(r, { label: `Tone ${i + 1} frequency`, min: 50, max: 2000, value: f, log: true, fmt: Math.round, unit: "Hz" }),
      slider(r, { label: "amplitude", min: 0, max: 1, value: a, fmt: (v) => v.toFixed(2) })]);
  });
  for (const [name, p] of Object.entries(presets)) {
    button(pr, name).addEventListener("click", () => { p.forEach(([f, a], i) => { sliders[i][0].value = f; sliders[i][1].value = a; }); draw(); });
  }
  const cw = canvas(el, 140, "Sum of the tones over 20 ms"), cs = canvas(el, 120, "Spectrum: one bar per tone");
  const pb = button(row(el), "▶ Listen (1 s)", "primary");
  const synth = (len) => { const x = new Float32Array(len); for (const [f, a] of sliders) for (let i = 0; i < len; i++) x[i] += a.value * Math.sin(2 * Math.PI * f.value * i / SR); return x; };
  const draw = () => {
    const x = synth(SR * 0.02); let mx = 0.1; for (const v of x) mx = Math.max(mx, Math.abs(v));
    let ctx = setup(cw);
    let ax = axes(ctx, { min: 0, max: 20, label: "time, ms" }, { min: -mx, max: mx, ticks: [0] });
    line(ctx.g, [...x].map((v, i) => [ax.X(i / SR * 1000), ax.Y(v)]), css("--accent"), 2);
    ctx = setup(cs);
    ax = axes(ctx, { min: 50, max: 2000, log: true, label: "Hz" }, { min: 0, max: 1.1, ticks: [0, 0.5, 1] });
    for (const [f, a] of sliders) if (a.value > 0) {
      ctx.g.fillStyle = css("--ice"); ctx.g.fillRect(ax.X(f.value) - 3, ax.Y(a.value), 6, ax.Y(0) - ax.Y(a.value));
    }
  };
  sliders.flat().forEach((s) => s.on(draw));
  pb.addEventListener("click", () => {
    const x = synth(SR); let mx = 0; for (const v of x) mx = Math.max(mx, Math.abs(v));
    for (let i = 0; i < x.length; i++) x[i] *= (0.4 / (mx || 1)) * Math.min(1, i / 400, (x.length - i) / 400);
    play(x, SR);
  });
  new ResizeObserver(draw).observe(cw); draw();
}

// FFT explorer: bins, leakage, windows, padding, two close tones.
export function fftlab(el) {
  el.classList.add("w");
  const r = row(el);
  const f0 = slider(r, { label: "Tone", min: 300, max: 500, step: 0.1, value: 410.3, fmt: (v) => v.toFixed(1), unit: "Hz" });
  const df = slider(r, { label: "Second tone, Hz above the first (0 = off)", min: 0, max: 60, step: 1, value: 0, fmt: (v) => v });
  const r2 = row(el);
  const N = select(r2, "Chunk length", [[256, "256"], [1024, "1024"], [4096, "4096 (app)"], [16384, "16384"]], 4096);
  const win = select(r2, "Window", [["hann", "Hann (app)"], ["none", "None"]], "hann");
  const pad = select(r2, "Zero padding", [[1, "none"], [4, "×4 (app: 4096 → 16,384)"]], 4);
  const c = canvas(el, 200, "Spectrum of the test signal around the tone");
  const o = out(el);
  const draw = () => {
    const n = +N.value, nfft = Math.min(65536, n * +pad.value);
    const re = new Float64Array(nfft), im = new Float64Array(nfft), w = hann(n);
    for (let i = 0; i < n; i++) {
      let x = Math.sin(2 * Math.PI * f0.value * i / SR);
      if (df.value) x += Math.sin(2 * Math.PI * (f0.value + df.value) * i / SR);
      re[i] = x * (win.value === "hann" ? w[i] : 1);
    }
    fft(re, im);
    const p = new Float64Array(nfft / 2 + 1); for (let k = 0; k < p.length; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    const ctx = setup(c), bin = SR / nfft;
    let mx = -Infinity; for (const v of p) mx = Math.max(mx, db(v));
    const ax = axes(ctx, { min: 250, max: 600, label: "Hz" }, { min: mx - 80, max: mx + 5, label: "dB" });
    const pts = []; for (let k = Math.floor(250 / bin); k <= 600 / bin; k++) pts.push([ax.X(k * bin), Math.min(ax.box.b, ax.Y(db(p[k])))]);
    line(ctx.g, pts, css("--accent"), 1.5);
    if (nfft <= 4096) { ctx.g.fillStyle = css("--accent"); for (const [x, y] of pts) { ctx.g.beginPath(); ctx.g.arc(x, y, 2.5, 0, 7); ctx.g.fill(); } }
    for (const f of [f0.value, df.value ? f0.value + df.value : null]) if (f) line(ctx.g, [[ax.X(f), ax.box.t], [ax.X(f), ax.box.b]], css("--warn"), 1, [3, 3]);
    o.innerHTML = `Bins are ${SR.toLocaleString("en-US")} / ${nfft.toLocaleString("en-US")} = <b>${sig(bin, 3)} Hz</b> apart. ` +
      `Resolution (set by the real chunk of ${n} samples, ${n1(n / SR * 1000)} ms): about ${sig(SR / n, 3)} Hz${win.value === "hann" ? " (the Hann window widens a peak to about twice that)" : ""}. Dashed: the true tone${df.value ? "s" : ""}.`;
  };
  [f0, df].forEach((s) => s.on(draw)); [N, win, pad].forEach((s) => s.addEventListener("change", draw));
  new ResizeObserver(draw).observe(c); draw();
}

// Parabolic interpolation between bins.
export function parabola(el) {
  el.classList.add("w");
  const n = 4096, nfft = 4096, bin = SR / nfft;
  const f = slider(row(el), { label: "True frequency", min: 400, max: 400 + 2 * bin, step: 0.1, value: 405, fmt: (v) => v.toFixed(1), unit: "Hz" });
  const c = canvas(el, 200, "Three FFT bins around a peak and the parabola through them");
  const o = out(el);
  const draw = () => {
    const re = new Float64Array(nfft), im = new Float64Array(nfft), w = hann(n);
    for (let i = 0; i < n; i++) re[i] = Math.sin(2 * Math.PI * f.value * i / SR) * w[i];
    fft(re, im);
    const p = new Float64Array(nfft / 2 + 1); for (let k = 0; k < p.length; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    const pk = findPeak(p, SR, nfft, 300, 600, 0);
    const kk = Math.round(pk.frequency / bin), dbs = [db(p[kk - 1]), db(p[kk]), db(p[kk + 1])];
    // reproduce the parabola
    const [a, b, cc] = dbs, den = a - 2 * b + cc, d = Math.max(-0.5, Math.min(0.5, 0.5 * (a - cc) / den));
    const ctx = setup(c);
    const ax = axes(ctx, { min: 370, max: 450, label: "Hz" }, { min: b - 20, max: b + 3, label: "dB" });
    const curve = []; for (let k = Math.floor(370 / bin); k <= 450 / bin; k++) curve.push([ax.X(k * bin), Math.min(ax.box.b, ax.Y(db(p[k])))]);
    const fine = []; for (let x = -1.3; x <= 1.3; x += 0.02) { const y = b + 0.5 * (cc - a) * x + 0.5 * (a - 2 * b + cc) * x * x; fine.push([ax.X((kk + x) * bin), ax.Y(y)]); }
    line(ctx.g, fine, css("--good"), 2);
    ctx.g.fillStyle = css("--accent");
    for (let k = Math.ceil(370 / bin); k <= 450 / bin; k++) { ctx.g.beginPath(); ctx.g.arc(ax.X(k * bin), Math.min(ax.box.b, ax.Y(db(p[k]))), k >= kk - 1 && k <= kk + 1 ? 5 : 3, 0, 7); ctx.g.fill(); }
    line(ctx.g, [[ax.X(f.value), ax.box.t], [ax.X(f.value), ax.box.b]], css("--warn"), 1.5, [4, 3]);
    line(ctx.g, [[ax.X(pk.frequency), ax.box.t], [ax.X(pk.frequency), ax.box.b]], css("--good"), 1.5);
    const nearest = kk * bin;
    o.innerHTML = `Bins ${sig(bin, 3)} Hz apart (no padding here, to show the idea). Highest bin: ${nearest.toFixed(1)} Hz, off by ${Math.abs(nearest - f.value).toFixed(1)} Hz. ` +
      `Parabola top (green): <b>${pk.frequency.toFixed(1)} Hz</b>, off by ${Math.abs(pk.frequency - f.value).toFixed(2)} Hz. δ = ${d.toFixed(2)} bins.`;
  };
  f.on(draw); new ResizeObserver(draw).observe(c); draw();
}

// Live spectrum with the app's Welch + peak picker.
export function livespec(el) {
  el.classList.add("w");
  const r = row(el);
  const b = button(r, "🎙 Start microphone", "primary");
  const o = out(r, "big-out"); o.textContent = "--";
  const c = canvas(el, 220, "Live spectrum of the microphone");
  const note = out(el, "small");
  note.textContent = "Spectrum of the last 0.25 s, computed with the app's welchPower (4096-sample Hann chunks, padded to 16,384). Shaded: the 100–3000 Hz band the app searches.";
  let raf = 0, t = 0;
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    if (now - t < 90) return; t = now;
    const sr = mic.sampleRate, x = mic.last(Math.round(sr * 0.25));
    const p = welchPower(x, 4096, 16384);
    const pk = findPeak(p, sr, 16384, 100, 3000);
    const ok = pk.prominenceDb >= 8;
    plotSpectrum(c, [{ power: p, sampleRate: sr, nfft: 16384, color: css("--accent"), fill: true }], { fMin: 50, fMax: 6000, dbRange: 70, band: [100, 3000],
      marks: ok ? [{ f: pk.frequency, text: Math.round(pk.frequency) + " Hz" }] : [] });
    o.innerHTML = ok ? `${Math.round(pk.frequency)} Hz <span class="small">prominence ${pk.prominenceDb.toFixed(0)} dB · if this were ice: ${Math.round(thicknessMm(pk.frequency))} mm</span>` : `<span class="small">no clear peak</span>`;
  };
  micButton(b, (on) => { cancelAnimationFrame(raf); if (on) raf = requestAnimationFrame(frame); });
}
