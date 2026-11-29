import { IceSession, IceAnalyzer, DEFAULTS, AGGREGATE_DEFAULTS } from "./analyzer.js";
import { CALIBRATIONS, CALIBRATION_ALIASES, DEFAULT_CALIBRATION } from "./calibration.js";
import { MicSource, FileSource } from "./sources.js";
import { YouTubeSource, parseYouTubeUrl, parseTime, formatTime, rangeError, tabAudioUnsupportedReason } from "./youtube.js";
// Shown at the bottom of the page. Keep in step with VERSION in sw.js.
const APP_VERSION = "13";
import { fft, hann } from "./dsp.js";
import { assessLoad, loadWarnings, ICE_TYPES, WATERS, RISKS, LOAD_DEFAULTS } from "./load.js";

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = "songofice.settings.v2"; // v2: default calibration changed to the prototype's

// ---------- settings ----------
const settings = { sensitivity: String(DEFAULTS.minPeakDbfs), calibration: DEFAULT_CALIBRATION, onsetDb: DEFAULTS.onsetDb, minSnrDb: DEFAULTS.minSnrDb,
  windowSec: AGGREGATE_DEFAULTS.windowSec, fMin: DEFAULTS.fMin, fMax: DEFAULTS.fMax };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")); } catch {}
settings.calibration = CALIBRATION_ALIASES[settings.calibration] ?? settings.calibration;
if (!CALIBRATIONS[settings.calibration]) settings.calibration = DEFAULT_CALIBRATION;
const analyzerOptions = () => ({ minPeakDbfs: +settings.sensitivity, onsetDb: +settings.onsetDb, minSnrDb: +settings.minSnrDb, fMin: +settings.fMin,
  fMax: +settings.fMax, calibration: CALIBRATIONS[settings.calibration] });
const aggregateOptions = () => ({ windowSec: +settings.windowSec });

function initSettings() {
  for (const [key, cal] of Object.entries(CALIBRATIONS)) $("calibration").add(new Option(cal.label, key));
  for (const key of Object.keys(settings)) {
    const el = $(key);
    el.value = settings[key];
    el.addEventListener("change", () => {
      settings[key] = el.value;
      try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {}
      session?.analyzer.setOptions(analyzerOptions());
      session?.aggregator.setOptions(aggregateOptions());
      $("calSource").innerHTML = "Source: " + CALIBRATIONS[settings.calibration].source; // static strings from calibration.js
      render(session?.reading ?? null);
      reanalyseFile(); // a file's result follows the settings right away
    });
  }
  $("calSource").innerHTML = "Source: " + CALIBRATIONS[settings.calibration].source; // static strings from calibration.js
}

// ---------- load settings ("Will it hold?") ----------
const LOAD_KEY = "songofice.load.v1";
const load = { ...LOAD_DEFAULTS };
try { Object.assign(load, JSON.parse(localStorage.getItem(LOAD_KEY) || "{}")); } catch {}
const loadFields = { loadRisk: ["risk", RISKS], loadIce: ["ice", ICE_TYPES], loadWater: ["water", WATERS],
  loadWeight: ["weightKg"] };

function initLoad() {
  for (const [id, [key, options]] of Object.entries(loadFields)) {
    const el = $(id);
    if (options) for (const [value, o] of Object.entries(options)) el.add(new Option(o.label, value));
    if (el.type === "checkbox") el.checked = !!load[key]; else el.value = load[key];
    el.addEventListener("change", () => {
      load[key] = el.type === "checkbox" ? el.checked : el.value;
      try { localStorage.setItem(LOAD_KEY, JSON.stringify(load)); } catch {}
      renderLoad(lastReading);
    });
  }
}

const ICONS = {
  yes: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  no: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/></svg>',
};

function renderLoad(reading) {
  const set = (id, v) => ($(id).textContent = v);
  const verdict = $("verdict");
  if (!reading?.steady) {
    set("loadCapacity", "--"); set("loadSub", reading ? "Needs a steady reading first" : "Measure the ice first");
    verdict.hidden = true; renderWarnings([]);
    return;
  }
  const r = assessLoad(reading.thicknessMm, load);
  renderWarnings(loadWarnings(load, reading, r));
  verdict.hidden = false;
  const w = Math.round(r.loadKg);
  let cls, icon, word, title;
  if (r.status === "no-estimate") {
    set("loadCapacity", "--"); set("loadSub", `No estimate: ${r.reasons.join(", ")}`);
    [cls, icon, word, title] = ["no", ICONS.no, "No", "No estimate for this ice"];
  } else {
    set("loadCapacity", `≈ ${Math.round(r.capacityKg / 10) * 10}`);
    const k = +r.k.toFixed(2);
    set("loadSub", `k × thickness² = ${k} × (${r.usedCm.toFixed(1)} cm)², with k = ${k} for this ice and risk level`);
    if (!r.holds) [cls, icon, word, title] = ["no", ICONS.no, "No", `Does not hold your ${w} kg`];
    else if (r.belowMinimum) [cls, icon, word, title] = ["caution", ICONS.yes, "Yes, but",
      `Holds your ${w} kg by the formula, but is thinner than the ${r.minCm} cm minimum. See the warnings.`];
    else [cls, icon, word, title] = ["yes", ICONS.yes, "Yes", `Holds your ${w} kg by the formula. Still check the ice yourself.`];
  }
  verdict.className = `verdict ${cls}`;
  verdict.innerHTML = `${icon}<span>${word}</span>`;
  verdict.title = title;
  verdict.setAttribute("aria-label", title);
}

function renderWarnings(list) {
  const btn = $("warnButton");
  btn.hidden = list.length === 0;
  $("warnCount").textContent = list.length > 1 ? list.length : "";
  btn.setAttribute("aria-label", `${list.length} warning${list.length === 1 ? "" : "s"}`);
  $("warnList").replaceChildren(...list.map((t) => { const li = document.createElement("li"); li.textContent = t; return li; }));
  if (!list.length) popovers.warn?.(false);
}

// Hover (mouse) or tap (touch) a small icon to show a popover; tap elsewhere or Escape closes it.
const popovers = {};
function initPopover(name, buttonId, popoverId) {
  const btn = $(buttonId), pop = $(popoverId), wrap = btn.parentElement;
  let pinned = false;
  const show = (on) => { pop.hidden = !on; btn.setAttribute("aria-expanded", String(on)); if (!on) pinned = false; };
  popovers[name] = show;
  wrap.addEventListener("mouseenter", () => show(true));
  wrap.addEventListener("mouseleave", () => { if (!pinned) show(false); });
  btn.addEventListener("click", () => { pinned = !pinned; pop.hidden = !pinned; btn.setAttribute("aria-expanded", String(pinned)); });
  btn.addEventListener("keydown", (e) => { if (e.key === "Escape") show(false); });
  document.addEventListener("click", (e) => { if (!wrap.contains(e.target)) show(false); });
}

// ---------- the sink every source feeds ----------
let session = null, source = null, sampleRate = 48000;
let events = [];
const tail = new Float32Array(4096); // most recent raw samples, for the live spectrum
let clip = null, clipPos = 0, clipFull = false, clipSkipped = false; // last 30 s of raw audio, for "Save recording"

const sink = {
  begin(sr) {
    sampleRate = sr;
    // Each mic start re-learns the room: no strikes for the first 0.5 s of real background.
    if (session && source?.kind === "mic") session.analyzer = new IceAnalyzer(sr, { ...analyzerOptions(), warmupSec: 0.5 });
    // YouTube audio is analysed live and not kept (YouTube's terms forbid storing copies).
    clipSkipped = source?.kind === "youtube";
    clip = clipSkipped ? null : new Float32Array(sr * 30); clipPos = 0; clipFull = false;
    if (!session || session.analyzer.sampleRate !== sr) newSession();
  },
  push(chunk) {
    if (clip) for (let i = 0; i < chunk.length; i++) { clip[clipPos++] = chunk[i]; if (clipPos === clip.length) { clipPos = 0; clipFull = true; } }
    if (chunk.length >= tail.length) tail.set(chunk.subarray(chunk.length - tail.length));
    else { tail.copyWithin(0, chunk.length); tail.set(chunk, tail.length - chunk.length); }
    const { events: ev, reading } = session.push(chunk);
    for (const e of ev) e.mediaTime = source?.mediaTime?.(e.time) ?? null;
    if (ev.length) { events.push(...ev); events = events.slice(-50); render(reading); }
  },
  end() {
    const { events: ev, reading } = session.flush();
    for (const e of ev) e.mediaTime = source?.mediaTime?.(e.time) ?? null;
    events.push(...ev); render(reading); },
};

function newSession() {
  session = new IceSession(sampleRate, analyzerOptions(), aggregateOptions());
  events = [];
  render(null);
}

// ---------- rendering ----------
function render(reading) {
  const card = document.querySelector(".reading");
  card.classList.toggle("steady", !!reading?.steady);
  card.classList.toggle("provisional", !!reading && !reading.steady);
  $("thickness").textContent = reading ? Math.round(reading.thicknessMm) : "--";
  $("frequency").textContent = reading ? `${Math.round(reading.frequency)} Hz` : "--";
  $("range").textContent = reading?.rangeMm ? `${Math.round(reading.rangeMm[0])}–${Math.round(reading.rangeMm[1])} mm` : "--";
  $("strikes").textContent = reading?.events ?? 0;
  $("agreement").textContent = reading ? `${Math.round(reading.agreement * 100)}%` : "--";
  $("confidence").style.width = `${Math.round((reading?.confidence ?? 0) * 100)}%`;
  $("status").textContent = !reading
    ? (source ? "Listening. Strike the ice a few times." : "Press Listen, then strike the ice (a stone, a pole, a skate).")
    : reading.steady ? "Steady reading" : "Provisional: " + reading.reasons.join(", ");
  lastReading = reading;
  renderLoad(reading);

  const tol = AGGREGATE_DEFAULTS.agreementTolerance;
  const ignored = events.filter((e) => !e.accepted).length;
  $("ignored").textContent = ignored ? `${ignored} other sound${ignored === 1 ? "" : "s"} ignored (too quiet, too short or no tone).` : "";
  const used = new Set(session?.aggregator.events ?? []);
  for (const el of document.querySelectorAll(".win-sec")) el.textContent = settings.windowSec;
  $("events").replaceChildren(...events.filter((e) => e.accepted).slice(-15).reverse().map((e) => {
    const li = document.createElement("li");
    const inUse = used.has(e);
    const agrees = reading && inUse && Math.abs(e.frequency / reading.frequency - 1) <= tol;
    li.className = !inUse ? "old" : agrees ? "agree" : "";
    li.title = !inUse ? "Older than the reading window: no longer used" : agrees ? "Used, and agrees with the reading" : "Used, but its own tone differs from the reading";
    li.innerHTML = `<span>${e.mediaTime != null ? formatTime(e.mediaTime) : `${e.time.toFixed(1)} s`}</span><span>${Math.round(e.frequency)} Hz</span>` +
      `<span>${Math.round(e.thicknessMm)} mm</span><span>${e.accepted ? `SNR ${Math.round(e.snrDb)} dB` : e.reasons.join(", ")}</span>`;
    return li;
  }));
}

let lastReading = null;
const css = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

// Size the backing store to CSS size × devicePixelRatio and draw in CSS pixels.
// The CSS height comes from the markup's height attribute, read once: setting c.height
// rewrites that attribute, so reading it again would return the scaled value and the
// drawing would land off-canvas on any screen with devicePixelRatio > 1 (phones).
function fitCanvas(c) {
  if (!c.dataset.cssHeight) { c.dataset.cssHeight = c.getAttribute("height"); c.style.height = `${c.dataset.cssHeight}px`; }
  const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = +c.dataset.cssHeight;
  const bw = Math.round(w * dpr), bh = Math.round(h * dpr);
  if (c.width !== bw || c.height !== bh) { c.width = bw; c.height = bh; }
  const g = c.getContext("2d"); g.setTransform(bw / w || dpr, 0, 0, bh / h || dpr, 0, 0);
  return { g, w, h };
}

function drawLevel() {
  const { g, w, h } = fitCanvas($("level"));
  g.clearRect(0, 0, w, h);
  const st = session?.analyzer.state;
  const x = (db) => Math.max(0, Math.min(w, ((db + 90) / 90) * w)); // -90..0 dBFS
  g.fillStyle = css("--line"); g.fillRect(0, h / 2 - 6, w, 12);
  if (st && source) {
    g.fillStyle = st.inEvent ? css("--accent") : css("--accent-2");
    g.fillRect(0, h / 2 - 6, x(st.levelDb), 12);
    if (st.floorDb != null) {
      g.fillStyle = css("--muted"); g.fillRect(x(st.floorDb) - 1, h / 2 - 10, 2, 20);
      g.fillStyle = css("--warn"); g.fillRect(x(st.floorDb + +settings.onsetDb) - 1, h / 2 - 14, 2, 28);
    }
  }
  g.fillStyle = css("--muted"); g.font = "10px system-ui";
  for (const db of [-80, -60, -40, -20, 0]) g.fillText(`${db}`, Math.min(x(db), w - 12), h - 1);
}

const re = new Float64Array(4096), im = new Float64Array(4096);
function drawSpectrum() {
  const { g, w, h } = fitCanvas($("spectrum"));
  g.clearRect(0, 0, w, h);
  const fLo = 50, fHi = 5000;
  const fx = (f) => (Math.log(f / fLo) / Math.log(fHi / fLo)) * w;
  // grid
  g.strokeStyle = css("--line"); g.fillStyle = css("--muted"); g.font = "10px system-ui"; g.lineWidth = 1;
  for (const f of [100, 200, 500, 1000, 2000, 4000]) {
    g.beginPath(); g.moveTo(fx(f), 0); g.lineTo(fx(f), h - 12); g.stroke();
    g.fillText(f >= 1000 ? `${f / 1000}k` : `${f}`, fx(f) + 2, h - 2);
  }
  // shaded excluded bands
  g.fillStyle = css("--line"); g.globalAlpha = 0.5;
  g.fillRect(0, 0, fx(+settings.fMin), h - 12); g.fillRect(fx(+settings.fMax), 0, w, h - 12); g.globalAlpha = 1;

  const plot = (power, binHz, norm, style, fill) => {
    let max = -Infinity;
    for (let k = 1; k < power.length; k++) max = Math.max(max, power[k]);
    const y = (p) => (h - 12) * (1 - Math.max(0, (10 * Math.log10(p / max + 1e-12) + norm) / norm));
    g.beginPath();
    let first = true;
    for (let px = 0; px < w; px++) {
      const f0 = fLo * Math.pow(fHi / fLo, px / w), f1 = fLo * Math.pow(fHi / fLo, (px + 1) / w);
      let p = 0;
      for (let k = Math.floor(f0 / binHz); k <= Math.ceil(f1 / binHz) && k < power.length; k++) p = Math.max(p, power[k]);
      first ? g.moveTo(px, y(p)) : g.lineTo(px, y(p)); first = false;
    }
    if (fill) { g.lineTo(w, h - 12); g.lineTo(0, h - 12); g.closePath(); g.fillStyle = style; g.globalAlpha = 0.35; g.fill(); g.globalAlpha = 1; }
    else { g.strokeStyle = style; g.stroke(); }
  };
  if (lastReading) {
    const s = lastReading.spectrum;
    plot(s.power, s.sampleRate / s.nfft, 40, css("--accent"), true);
    g.fillStyle = lastReading.steady ? css("--good") : css("--warn");
    g.fillRect(fx(lastReading.frequency) - 1, 0, 3, h - 12);
  }
  if (source) {
    const win = hann(tail.length); re.fill(0); im.fill(0);
    for (let i = 0; i < tail.length; i++) re[i] = tail[i] * win[i];
    fft(re, im);
    const p = new Float64Array(tail.length / 2);
    for (let k = 0; k < p.length; k++) p[k] = re[k] * re[k] + im[k] * im[k];
    plot(p, sampleRate / tail.length, 60, css("--text"), false);
  }
}

// A drawing error must not stop the loop; the last one is shown in the ?debug readout.
let drawError = null, debugAt = 0;
function frame(t) {
  try { drawLevel(); drawSpectrum(); } catch (e) { drawError = e; }
  if (location.search.includes("debug") && t - debugAt > 500) { debugAt = t; showDebug(); }
  requestAnimationFrame(frame);
}
function showDebug() {
  const el = $("debugInfo"); el.hidden = false;
  const lines = [`devicePixelRatio ${window.devicePixelRatio}`, `viewport ${innerWidth}×${innerHeight}`, navigator.userAgent];
  for (const id of ["level", "spectrum"]) {
    const c = $(id), r = c.getBoundingClientRect();
    lines.push(`${id}: attr height ${c.getAttribute("height")}, css height ${c.dataset.cssHeight}, backing ${c.width}×${c.height}, ` +
      `client ${c.clientWidth}×${c.clientHeight}, rect ${r.width.toFixed(1)}×${r.height.toFixed(1)}`);
  }
  lines.push(`service worker: ${navigator.serviceWorker?.controller ? "controlling" : "none"}`);
  if (drawError) lines.push(`draw error: ${drawError.name}: ${drawError.message}`);
  el.textContent = lines.join("\n");
}

// ---------- save the last 30 s as WAV (for tuning with real recordings) ----------
function saveRecording() {
  if (!clip || (!clipFull && clipPos === 0)) { $("saveInfo").textContent = clipSkipped
    ? "Not available for YouTube audio, which is analysed live and not kept." : "Nothing recorded yet. Press Listen first."; return; }
  const pcm = clipFull ? new Float32Array([...clip.subarray(clipPos), ...clip.subarray(0, clipPos)]) : clip.subarray(0, clipPos);
  const buf = new ArrayBuffer(44 + pcm.length * 2), v = new DataView(buf);
  const str = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); str(8, "WAVE"); str(12, "fmt ");
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); str(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 32767, true);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([buf], { type: "audio/wav" }));
  a.download = `songofice-${new Date().toISOString().replace(/[:.]/g, "-")}.wav`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  $("saveInfo").textContent = `Saved ${(pcm.length / sampleRate).toFixed(0)} s.`;
}

// ---------- controls ----------
// ---------- source picker + one Listen button ----------
// Live mic, a file, or a YouTube video. Each has its own options; Listen starts or stops the chosen one.
const SOURCE_KEY = "songofice.source.v1";
let chosen = "mic", lastFile = null;

function setRunning(on) {
  $("listen").textContent = on ? "Stop" : LISTEN_LABEL[chosen];
  $("listen").classList.toggle("on", on);
}
const LISTEN_LABEL = { mic: "Listen", file: "Listen", youtube: "Listen to video" };

function chooseSource(kind) {
  if (source && source.kind !== kind) stopSource();
  chosen = kind;
  try { localStorage.setItem(SOURCE_KEY, kind); } catch {}
  for (const r of document.querySelectorAll('input[name="source"]')) r.checked = r.value === kind;
  for (const el of document.querySelectorAll("[data-source]")) el.hidden = el.dataset.source !== kind;
  const blocked = kind === "youtube" ? tabAudioUnsupportedReason() : null;
  $("listen").disabled = !!blocked;
  $("listen").hidden = kind === "file"; // choosing a file analyses it right away
  setRunning(!!source && source.kind === chosen);
}

function listen() {
  if (source && source.kind === chosen) return stopSource();
  if (chosen === "mic") return startMic();
  if (chosen === "youtube") return startYouTube();
}

async function startMic() {
  stopSource();
  newSession(); // each Listen starts a fresh reading
  const mic = new MicSource();
  try {
    source = mic; setRunning(true);
    const s = await mic.start(sink);
    const flags = ["echoCancellation", "noiseSuppression", "autoGainControl"]
      .map((k) => `${k.replace(/[A-Z]/g, (c) => " " + c.toLowerCase())}: ${s[k] === undefined ? "unknown" : s[k] ? "ON" : "off"}`);
    $("sourceInfo").textContent = `Microphone at ${sampleRate} Hz. ${flags.join(", ")}.` +
      (s.echoCancellation || s.noiseSuppression || s.autoGainControl ? " This browser ignored the request for raw audio; readings may suffer." : "");
    render(session.reading);
  } catch (err) {
    source = null; setRunning(false);
    $("sourceInfo").textContent = `Microphone unavailable: ${err.name}: ${err.message}`;
  }
}

function stopSource() {
  source?.stop(); source = null; setRunning(false);
  render(session?.reading ?? null);
}

// ---------- YouTube ----------
function ytFields() {
  const parsed = parseYouTubeUrl($("ytUrl").value);
  return { parsed, startSec: parseTime($("ytStart").value), endSec: parseTime($("ytEnd").value) };
}

async function startYouTube() {
  const { parsed, startSec, endSec } = ytFields();
  const info = (t) => ($("sourceInfo").textContent = t);
  if (!parsed) return info("Paste a YouTube link, for example https://youtu.be/VIDEO_ID?t=90");
  const err = rangeError(startSec, endSec);
  if (err) return info(err);
  stopSource();
  newSession();
  const yt = new YouTubeSource();
  source = yt; setRunning(true);
  info("Choose \"This tab\" in the browser's dialog and keep \"Share tab audio\" on.");
  try {
    await yt.start(sink, {
      videoId: parsed.id, startSec, endSec, container: $("ytPlayer"), onStatus: info,
      onEnd: (reason) => {
        if (source === yt) { source = null; setRunning(false); }
        const n = events.filter((e) => e.accepted).length;
        info(`${reason} ${n} strike${n === 1 ? "" : "s"} heard.`);
        render(session.reading);
      },
    });
    if (yt.surface === "monitor") info("Listening to system audio (everything your computer plays), not just this tab.");
  } catch (e) {
    if (source === yt) stopSource();
    yt.destroy();
    info(e.message);
  }
}

// ---------- example recordings (samples/) ----------
const KARNIS = '<a href="https://www.youtube.com/watch?v=GL1VewYZyTE" target="_blank" rel="noopener">this video</a> of strikes on kärnis (clear ice)';
const EXAMPLES = [
  ...[22, 35, 45, 60, 80, 120].map((mm) => ({ file: `${mm}.wav`, label: `Kärnis, ${mm} mm`, source: `A ${mm} mm clip cut from ${KARNIS}.` })),
  { file: "ice-thickness-sounds.mp3", label: "Kärnis, whole video (22–120 mm)", source: `The full sound of ${KARNIS}, several thicknesses from 22 to 120 mm. The reading follows the most recent strikes.` },
  { file: "laser-gun-noises-from-slightly-frozen-lake.mp3", label: "\u201cLaser gun\u201d sounds, lake ice (thickness unknown)", source: 'From <a href="https://www.youtube.com/watch?v=UiCOiWRxI0I" target="_blank" rel="noopener">this video</a> of a slightly frozen lake. Thickness unknown.' },
];

async function analyseExample(ex) {
  $("exampleSource").hidden = false; $("exampleSource").innerHTML = ex.source; // static strings above
  $("fileName").textContent = "WAV, MP3, M4A, MP4 or anything else your browser can play.";
  try {
    const res = await fetch(`samples/${encodeURIComponent(ex.file)}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    lastFile = new File([await res.blob()], ex.file);
  } catch (err) {
    $("sourceInfo").textContent = `Could not load the example (${err.message}). It needs a connection the first time.`;
    return;
  }
  lastFile.displayName = ex.label;
  analyseFile(lastFile);
}

// ---------- file ----------
function reanalyseFile() {
  if (chosen === "file" && lastFile && !source) analyseFile(lastFile);
}

async function analyseFile(file) {
  stopSource();
  newSession();
  const fs = new FileSource(file), name = file.displayName || file.name;
  source = fs; setRunning(true);
  $("sourceInfo").textContent = `Analysing ${name}…`;
  try {
    const info = await fs.start(sink, { onProgress: (p) => ($("sourceInfo").textContent = `Analysing ${name}… ${Math.round(p * 100)}%`) });
    $("sourceInfo").textContent = `${name}: ${info.duration.toFixed(1)} s at ${info.sampleRate} Hz, ${events.filter((e) => e.accepted).length} strikes.`;
  } catch (err) {
    $("sourceInfo").textContent = `Could not decode ${name} (${err.name}). Try a WAV, MP3, M4A or MP4 with an audio track.`;
  }
  if (source === fs) { source = null; setRunning(false); }
  render(session.reading);
}

function initSources() {
  // Feature test for YouTube: tab audio needs getDisplayMedia and a desktop Chromium browser.
  const ytBlocked = tabAudioUnsupportedReason();
  if (ytBlocked) {
    $("ytUnavailable").hidden = false; $("ytWhy").textContent = ytBlocked;
    $("ytForm").hidden = true; $("ytHowTo").hidden = true;
  }
  for (const r of document.querySelectorAll('input[name="source"]')) r.addEventListener("change", () => chooseSource(r.value));
  $("file").addEventListener("change", (e) => {
    const f = e.target.files[0];
    if (!f) return;
    lastFile = f; $("fileName").textContent = f.name; e.target.value = "";
    $("example").value = ""; $("exampleSource").hidden = true;
    chooseSource("file");
    analyseFile(f); // picking a file is the intent to analyse it
  });
  for (const [i, ex] of EXAMPLES.entries()) $("example").add(new Option(ex.label, i));
  $("example").addEventListener("change", (e) => {
    const ex = EXAMPLES[e.target.value];
    if (!ex) return;
    chooseSource("file");
    analyseExample(ex);
  });
  // A ?t= in the link fills the start time, unless one was typed.
  $("ytUrl").addEventListener("change", () => {
    const p = parseYouTubeUrl($("ytUrl").value);
    if (p?.startSec != null && Number.isFinite(p.startSec) && !$("ytStart").value) $("ytStart").value = formatTime(p.startSec).replace(/\.0$/, "");
  });
  $("listen").addEventListener("click", listen);
  let saved = "mic";
  try { saved = localStorage.getItem(SOURCE_KEY) || "mic"; } catch {}
  chooseSource(saved === "file" ? "mic" : saved); // a file can't be remembered across visits
}

window.addEventListener("DOMContentLoaded", () => {
  initSettings();
  initLoad();
  initPopover("warn", "warnButton", "warnPopover");
  initPopover("strikes", "strikeHelp", "strikePopover");
  newSession();
  initSources();
  $("saveRecording").addEventListener("click", saveRecording);
  $("version").textContent = APP_VERSION;
  requestAnimationFrame(frame);
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
});

// for tests / debugging
window.songOfIce = { get session() { return session; }, get events() { return events; } };
