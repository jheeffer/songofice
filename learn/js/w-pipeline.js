import { css } from "./plot.js";
import { slider, row, canvas, button, out, h, select, plotSpectrum, n0 } from "./ui.js";
import { play, strike, noise, mix } from "./synth.js";
import { mic, micButton } from "./mic.js";
import { drawTimeline, legend } from "./w-strikes.js";
import { IceSession } from "../../js/analyzer.js";
import { CALIBRATIONS } from "../../js/calibration.js";
import { assessLoad, ICE_TYPES } from "../../js/load.js";

export function pipeline(el) {
  el.classList.add("w");
  const r = row(el);
  const mb = button(r, "🎙 Use the microphone", "primary");
  const sb = button(r, "▶ Built-in strikes");
  const hh = slider(r, { label: "Built-in ice thickness", min: 15, max: 250, value: 70, log: true, fmt: Math.round, unit: "mm" });
  const st = (n, title, note) => { const d = h(`<div class="stage"><h3><span class="n">${n}</span>${title}</h3><p class="small">${note}</p></div>`); el.append(d); return d; };
  const s1 = st(1, "Find strikes", "Chapter 3. Hop levels, background, onset threshold, accepted (green) and rejected (red) events.");
  const c1 = canvas(s1, 170); s1.append(legend());
  const s2 = st(2, "Spectrum of the last strike", "Chapters 2 and 4. Background subtracted; the marker is this strike's own peak.");
  const c2 = canvas(s2, 170); const o2 = out(s2);
  const s3 = st(3, "Combine strikes", "Chapter 4. Normalised spectra of the last 4 s, summed; the marker is the reading.");
  const c3 = canvas(s3, 170); const o3 = out(s3);
  const s4 = st(4, "Tone to thickness", "Chapters 5 and 6. h = C / f.");
  const o4 = out(s4, "big-out");
  const s5 = st(5, "Will it hold?", "Chapter 7. Cautious risk, lake, 100 kg.");
  const ice = select(s5, "Ice type", Object.entries(ICE_TYPES).map(([k, v]) => [k, v.label]), "clear");
  const o5 = out(s5);

  let session = null, hops = [], events = [], reading = null, last = null, raf = 0, unsub = null, timer = 0;
  const begin = (sr) => { session = new IceSession(sr); hops = []; events = []; reading = null; last = null; hops.sr = sr; };
  const feed = (chunk) => {
    const { events: ev, reading: rd } = session.push(chunk);
    const s = session.analyzer.state; hops.push({ t: session.analyzer.time, level: s.levelDb, floor: s.floorDb, inEvent: s.inEvent });
    const now = session.analyzer.time; while (hops.length && hops[0].t < now - 6) hops.shift();
    if (ev.length) { events = [...events, ...ev].filter((e) => e.time > now - 6); const acc = ev.filter((e) => e.accepted); if (acc.length) last = acc[acc.length - 1]; }
    if (rd) reading = rd;
  };
  const render = () => {
    if (!session) return;
    const now = session.analyzer.time, o = session.analyzer.o;
    drawTimeline(c1, { hops, events, o }, { t0: now - 6, t1: now });
    if (last) {
      plotSpectrum(c2, [{ ...last.spectrum, color: css("--accent"), fill: true }], { fMin: 60, fMax: 5000, dbRange: 60, band: [o.fMin, o.fMax], marks: [{ f: last.frequency, text: Math.round(last.frequency) + " Hz" }] });
      o2.innerHTML = `Peak ${Math.round(last.frequency)} Hz, prominence ${last.prominenceDb.toFixed(0)} dB, rise ${last.snrDb.toFixed(0)} dB.`;
    }
    if (reading) {
      plotSpectrum(c3, [{ ...reading.spectrum, color: css("--good"), fill: true }], { fMin: 60, fMax: 5000, dbRange: 60, band: [o.fMin, o.fMax], marks: [{ f: reading.frequency, text: Math.round(reading.frequency) + " Hz", color: css("--good") }] });
      o3.innerHTML = `${reading.events} strike(s), agreement ${Math.round(reading.agreement * 100)}%, prominence ${reading.prominenceDb.toFixed(0)} dB, confidence ${reading.confidence.toFixed(2)}: ` +
        (reading.steady ? `<b class="good">steady</b>` : `<b class="bad">not steady</b> (${reading.reasons.join(", ")})`);
      const f = reading.frequency, hd = CALIBRATIONS.iskunskap.A / f, hf = CALIBRATIONS["fit-labelled"].A / f;
      o4.innerHTML = `${Math.round(hd)} mm <span class="small">= 34,300 / ${Math.round(f)} Hz (default) · ${Math.round(hf)} mm with 31,400 / f</span>`;
      const res = assessLoad(hd, { risk: "cautious", water: "lake", ice: ice.value, weightKg: 100 });
      o5.innerHTML = res.status === "no-estimate" ? res.reasons.join(", ") :
        `P = ${res.k} × ${res.usedCm.toFixed(1)}² = <b>${n0(res.capacityKg)} kg</b>; minimum ${res.minCm} cm. ` +
        `<span class="verdict ${res.status === "meets-guidance" ? "yes" : res.holds ? "but" : "no"}">${res.status === "meets-guidance" ? "Yes" : res.holds ? "Yes, but" : "No"}</span>` +
        (reading.steady ? "" : " <span class='small'>(reading not steady yet)</span>");
    }
  };
  const loop = () => { render(); raf = requestAnimationFrame(loop); };
  const stopAll = () => { cancelAnimationFrame(raf); unsub?.(); unsub = null; clearInterval(timer); };
  ice.addEventListener("change", render);

  micButton(mb, (on) => {
    stopAll();
    if (!on) return;
    begin(mic.sampleRate); session.analyzer.setOptions({ warmupSec: 0.5 });
    unsub = mic.listen((chunk) => feed(chunk));
    loop();
  });
  sb.addEventListener("click", () => {
    if (mic.on) mic.stop();
    stopAll();
    const SR = 48000, x = noise(SR * 5, -58, 13), fc = 34300 / hh.value;
    for (let i = 0; i < 5; i++) mix(x, strike({ fc, seed: 50 + i, r: 2 + i, thump: 0.5 }), 0.6 + 0.85 * i, 0.35);
    begin(SR);
    const src = play(x, SR, 1.5), t0 = src.context.currentTime;
    let pos = 0;
    timer = setInterval(() => {
      const upto = Math.min(x.length, Math.round((src.context.currentTime - t0) * SR));
      while (pos + 2048 <= upto) { feed(x.subarray(pos, pos + 2048)); pos += 2048; }
      if (upto >= x.length) { feed(x.subarray(pos)); session.flush(); clearInterval(timer); setTimeout(() => cancelAnimationFrame(raf), 300); }
    }, 40);
    loop();
  });
  el.append(h(`<p class="small">The built-in strikes are made with the default formula's constant, so they read back the thickness you set: a check of the code, not of the physics.</p>`));
}
