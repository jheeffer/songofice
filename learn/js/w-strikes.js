import { setup, axes, line, css } from "./plot.js";
import { slider, row, canvas, button, out, h, select, n0 } from "./ui.js";
import { play } from "./synth.js";
import { mic, micButton } from "./mic.js";
import { scene, SR } from "./scenes.js";
import { IceAnalyzer, DEFAULTS } from "../../js/analyzer.js";

/** Run the app's IceAnalyzer hop by hop and record what it sees. */
export function trace(x, sr, opts) {
  const an = new IceAnalyzer(sr, opts), hop = an.o.hop, hops = [], events = [];
  for (let i = 0; i + hop <= x.length; i += hop) {
    const ev = an.push(x.subarray(i, i + hop));
    const s = an.state;
    hops.push({ t: (i + hop) / sr, level: s.levelDb, floor: s.floorDb, inEvent: s.inEvent });
    events.push(...ev);
  }
  events.push(...an.flush());
  return { hops, events, o: an.o };
}

/** Draw a level timeline: hop bars, background, threshold, event spans. */
export function drawTimeline(c, { hops, events, o }, { t0 = 0, t1 = 6, cursor = null, labels = null } = {}) {
  const ctx = setup(c), g = ctx.g;
  const ax = axes(ctx, { min: t0, max: t1, label: "time, s" }, { min: -90, max: 0, ticks: [-80, -60, -40, -20, 0], label: "dBFS" });
  for (const e of events) {
    const x0 = ax.X(Math.max(t0, e.time)), x1 = ax.X(Math.min(t1, e.time + e.duration));
    if (x1 < ax.box.l) continue;
    g.fillStyle = e.accepted ? css("--good") : css("--bad"); g.globalAlpha = 0.18; g.fillRect(x0, ax.box.t, Math.max(2, x1 - x0), ax.box.b - ax.box.t); g.globalAlpha = 1;
  }
  const bw = Math.max(1, (ax.X(t0 + o.hop / (hops.sr ?? SR)) - ax.X(t0)) - 0.3);
  for (const p of hops) {
    if (p.t < t0) continue;
    g.fillStyle = p.inEvent ? css("--accent") : css("--muted"); g.globalAlpha = p.inEvent ? 0.9 : 0.5;
    g.fillRect(ax.X(p.t) - bw, ax.Y(p.level), bw, ax.box.b - ax.Y(p.level));
  }
  g.globalAlpha = 1;
  const vis = hops.filter((p) => p.t >= t0 && p.floor != null);
  line(g, vis.map((p) => [ax.X(p.t), ax.Y(p.floor)]), css("--text"), 1.5);
  line(g, vis.map((p) => [ax.X(p.t), ax.Y(p.floor + o.onsetDb)]), css("--warn"), 1.5, [5, 3]);
  line(g, [[ax.box.l, ax.Y(o.minPeakDbfs)], [ax.box.r, ax.Y(o.minPeakDbfs)]], css("--bad"), 1, [2, 3]);
  if (labels) for (const l of labels) { g.fillStyle = css("--muted"); g.font = "11px system-ui"; g.textAlign = "center"; g.fillText(l.what, ax.X(l.t + 0.05), ax.box.t + 12); }
  if (cursor != null) line(g, [[ax.X(cursor), ax.box.t], [ax.X(cursor), ax.box.b]], css("--text"), 1);
}

export const legend = () => h(`<p class="legend"><i style="background:var(--muted)"></i>hop level <i style="background:var(--accent)"></i>inside an event
  <i style="background:var(--text)"></i>background <i style="border-top:2px dashed var(--warn)"></i>onset threshold <i style="border-top:2px dotted var(--bad)"></i>minimum peak level
  <i style="background:var(--good);opacity:.4;height:10px"></i>accepted <i style="background:var(--bad);opacity:.4;height:10px"></i>rejected</p>`);

function eventList(events, cal = DEFAULTS.calibration) {
  if (!events.length) return "<p class='small'>No events detected.</p>";
  return `<table><thead><tr><th>Time</th><th>Rise (SNR)</th><th>Tone</th><th>Thickness</th><th>Verdict</th></tr></thead><tbody>${events.map((e) =>
    `<tr><td>${e.time.toFixed(2)} s</td><td>${e.snrDb.toFixed(0)} dB</td><td>${isFinite(e.frequency) ? Math.round(e.frequency) + " Hz" : "–"}</td>` +
    `<td>${isFinite(e.thicknessMm) ? Math.round(e.thicknessMm) + " mm" : "–"}</td><td class="${e.accepted ? "good" : "bad"}">${e.accepted ? "strike" : e.reasons.join(", ")}</td></tr>`).join("")}</tbody></table>`;
}

export function strikes(el) {
  el.classList.add("w");
  const r = row(el);
  const onset = slider(r, { label: "Onset threshold", min: 3, max: 24, step: 1, value: DEFAULTS.onsetDb, unit: "dB" });
  const snr = slider(r, { label: "Minimum SNR", min: 5, max: 30, step: 1, value: DEFAULTS.minSnrDb, unit: "dB" });
  const r2 = row(el);
  const wind = slider(r2, { label: "Wind level", min: -75, max: -35, step: 1, value: -55, unit: "dBFS" });
  const sens = select(r2, "Sensitivity (minimum peak)", [[-35, "Low: −35 dBFS"], [-45, "Normal: −45 dBFS"], [-55, "High: −55 dBFS"]], -45);
  const c = canvas(el, 220, "Level of each hop over six seconds, with background, threshold and detected events");
  el.append(legend());
  const pr = row(el); const pb = button(pr, "▶ Listen to the recording", "primary");
  const list = h(`<div class="events"></div>`); el.append(list);
  let sc = null, tr = null, lastWind = null;
  const run = () => {
    if (wind.value !== lastWind) { sc = scene({ windDb: wind.value }); lastWind = wind.value; }
    tr = trace(sc.x, SR, { onsetDb: onset.value, minSnrDb: snr.value, minPeakDbfs: +sens.value });
    drawTimeline(c, tr, { labels: sc.events });
    list.innerHTML = eventList(tr.events);
  };
  [onset, snr, wind].forEach((s) => s.on(run)); sens.addEventListener("change", run);
  pb.addEventListener("click", () => {
    const src = play(sc.x, SR, 2), start = src.context.currentTime;
    const anim = () => { const t = src.context.currentTime - start; if (t > 6) return drawTimeline(c, tr, { labels: sc.events }); drawTimeline(c, tr, { cursor: t, labels: sc.events }); requestAnimationFrame(anim); };
    anim();
  });
  new ResizeObserver(() => tr && drawTimeline(c, tr, { labels: sc.events })).observe(c);
  run();
}

/** Live detector: the app's IceAnalyzer on the microphone, 6 s scrolling. */
export function livestrikes(el, { onEvent } = {}) {
  el.classList.add("w");
  const r = row(el);
  const b = button(r, "🎙 Start microphone", "primary");
  const c = canvas(el, 200, "Live level timeline with detected strikes");
  el.append(legend());
  const list = h(`<div class="events"></div>`); el.append(list);
  let an = null, hops = [], events = [], unsub = null, raf = 0;
  const frame = () => {
    raf = requestAnimationFrame(frame);
    const now = an.time;
    hops = hops.filter((p) => p.t > now - 6); hops.sr = mic.sampleRate;
    drawTimeline(c, { hops, events, o: an.o }, { t0: now - 6, t1: now });
  };
  micButton(b, (on) => {
    cancelAnimationFrame(raf); unsub?.();
    if (!on) return;
    an = new IceAnalyzer(mic.sampleRate, { warmupSec: 0.5 }); hops = []; events = [];
    unsub = mic.listen((chunk) => {
      const evs = an.push(chunk);
      const s = an.state; hops.push({ t: an.time, level: s.levelDb, floor: s.floorDb, inEvent: s.inEvent });
      if (evs.length) { events = [...evs, ...events].slice(0, 12); list.innerHTML = eventList(events); onEvent?.(evs); }
    });
    frame();
  });
}
