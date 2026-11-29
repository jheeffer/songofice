import { setup, axes, line, css } from "./plot.js";
import { slider, row, canvas, button, out, h, n1, whileVisible } from "./ui.js";
import { audioCtx } from "./synth.js";
import { mic, micButton } from "./mic.js";
import { dbfs } from "../../js/dsp.js";

// Tone generator with a picture of the wave.
export function tone(el) {
  el.classList.add("w");
  const r = row(el);
  const f = slider(r, { label: "Frequency", min: 50, max: 4000, value: 220, log: true, fmt: (v) => Math.round(v), unit: "Hz" });
  const a = slider(r, { label: "Amplitude", min: 0, max: 1, value: 0.5, fmt: (v) => v.toFixed(2) });
  const c = canvas(el, 160, "The waveform of the tone over 10 milliseconds");
  const r2 = row(el); const play = button(r2, "▶ Play tone", "primary");
  const o = out(r2);
  let osc = null, gain = null;
  const draw = () => {
    const ctx = setup(c);
    const ax = axes(ctx, { min: 0, max: 10, label: "time, ms" }, { min: -1.1, max: 1.1, ticks: [-1, 0, 1] });
    const pts = [];
    for (let i = 0; i <= 800; i++) { const t = (i / 800) * 10; pts.push([ax.X(t), ax.Y(a.value * Math.sin(2 * Math.PI * f.value * t / 1000))]); }
    line(ctx.g, pts, css("--accent"), 2);
    const T = 1000 / f.value;
    if (T < 9) { // mark one period
      const t0 = 0.25 / f.value * 1000, y = ax.Y(a.value) - 6;
      line(ctx.g, [[ax.X(t0), y], [ax.X(t0 + T), y]], css("--warn"), 2);
      ctx.g.fillStyle = css("--warn"); ctx.g.font = "12px system-ui"; ctx.g.fillText("T", ax.X(t0 + T / 2) - 3, y - 4);
    }
    o.innerHTML = `T = 1 / ${Math.round(f.value)} Hz = <b>${T.toFixed(T < 1 ? 3 : 2)} ms</b> · wavelength in air ≈ ${(331 / f.value).toFixed(2)} m`;
    if (osc) { osc.frequency.setTargetAtTime(f.value, audioCtx().currentTime, 0.02); gain.gain.setTargetAtTime(0.3 * a.value, audioCtx().currentTime, 0.02); }
  };
  f.on(draw); a.on(draw);
  play.addEventListener("click", () => {
    if (osc) { gain.gain.setTargetAtTime(0, audioCtx().currentTime, 0.02); const o2 = osc; setTimeout(() => o2.stop(), 100); osc = null; play.textContent = "▶ Play tone"; play.classList.remove("on"); return; }
    const ctx = audioCtx();
    osc = new OscillatorNode(ctx, { frequency: f.value }); gain = new GainNode(ctx, { gain: 0 });
    osc.connect(gain).connect(ctx.destination); osc.start(); gain.gain.setTargetAtTime(0.3 * a.value, ctx.currentTime, 0.02);
    play.textContent = "■ Stop"; play.classList.add("on");
  });
  new ResizeObserver(draw).observe(c);
  draw();
}

// Amplitude <-> dBFS.
export function decibel(el) {
  el.classList.add("w");
  const r = row(el);
  const a = slider(r, { label: "Amplitude (1 = full scale)", min: 0.001, max: 1, value: 0.1, log: true, fmt: (v) => v < 0.01 ? v.toFixed(4) : v.toFixed(3) });
  const big = out(el, "big-out");
  const c = canvas(el, 110, "A sine wave of the chosen amplitude between the full-scale limits");
  const tbl = h(`<table><thead><tr><th>Amplitude ratio</th><th>×2</th><th>×4</th><th>×10</th><th>×100</th><th>×1000</th></tr></thead>
    <tbody><tr><td>Change in dB</td><td>+6.0</td><td>+12.0</td><td>+20</td><td>+40</td><td>+60</td></tr></tbody></table>`);
  el.append(tbl);
  const draw = () => {
    const L = 20 * Math.log10(a.value);
    big.innerHTML = `${L.toFixed(1)} dBFS <span class="small">= 20 · log₁₀(${a.value.toPrecision(3)})</span>`;
    const ctx = setup(c);
    const ax = axes(ctx, { min: 0, max: 4, ticks: [] }, { min: -1.1, max: 1.1, ticks: [-1, 0, 1] }, { l: 30, r: 10, t: 6, b: 8 });
    line(ctx.g, [[ax.X(0), ax.Y(1)], [ax.X(4), ax.Y(1)]], css("--bad"), 1, [4, 3]);
    line(ctx.g, [[ax.X(0), ax.Y(-1)], [ax.X(4), ax.Y(-1)]], css("--bad"), 1, [4, 3]);
    const pts = []; for (let i = 0; i <= 400; i++) pts.push([ax.X(i / 100), ax.Y(a.value * Math.sin(i / 100 * 2 * Math.PI))]);
    line(ctx.g, pts, css("--accent"), 2);
  };
  a.on(draw); new ResizeObserver(draw).observe(c); draw();
}

// Live oscilloscope + level meter.
export function scope(el) {
  el.classList.add("w");
  const r = row(el);
  const b = button(r, "🎙 Start microphone", "primary");
  const lvl = out(r, "big-out"); lvl.textContent = "-- dBFS";
  const c = canvas(el, 160, "Live microphone waveform");
  const note = out(el, "small");
  let raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const sr = mic.sampleRate, span = Math.round(sr * 0.03), x = mic.last(span * 2);
    // trigger on an upward zero crossing so the trace stands still
    let s0 = 0; for (let i = 1; i < span; i++) if (x[i - 1] < 0 && x[i] >= 0) { s0 = i; break; }
    let mx = 0.02; for (let i = 0; i < x.length; i++) mx = Math.max(mx, Math.abs(x[i]));
    const ctx = setup(c);
    const ax = axes(ctx, { min: 0, max: 30, label: "time, ms" }, { min: -mx, max: mx, ticks: [0] });
    const pts = []; for (let i = 0; i < span; i++) pts.push([ax.X((i / sr) * 1000), ax.Y(x[s0 + i])]);
    line(ctx.g, pts, css("--accent"), 1.5);
    const last = mic.last(512); let ss = 0; for (const v of last) ss += v * v;
    lvl.textContent = dbfs(Math.sqrt(ss / 512)).toFixed(0) + " dBFS";
  };
  micButton(b, (on) => {
    cancelAnimationFrame(raf);
    if (on) { frame(); const s = mic.settings || {}; note.textContent = `Sample rate ${mic.sampleRate} Hz. Echo cancellation ${s.echoCancellation ? "on" : "off"}, noise suppression ${s.noiseSuppression ? "on" : "off"}, auto gain ${s.autoGainControl ? "on" : "off"} (the app asks for all three off). The vertical scale adapts to the loudest sound.`; }
  });
}
