import { IceSession, IceAnalyzer, DEFAULTS, AGGREGATE_DEFAULTS } from "./analyzer.js";
import { CALIBRATIONS, DEFAULT_CALIBRATION } from "./calibration.js";
import { MicSource, FileSource } from "./sources.js";
import { YouTubeSource, parseYouTubeUrl, parseTime, formatTime, rangeError, tabAudioUnsupportedReason } from "./youtube.js";
import { fft, hann } from "./dsp.js";
import { assessLoad, loadWarnings, ICE_TYPES, WATERS, RISKS, LOAD_DEFAULTS } from "./load.js";

const $ = (id) => document.getElementById(id);
const SETTINGS_KEY = "songofice.settings.v2"; // v2: default calibration changed to the prototype's

// ---------- settings ----------
const settings = { sensitivity: String(DEFAULTS.minPeakDbfs), calibration: DEFAULT_CALIBRATION, onsetDb: DEFAULTS.onsetDb, minSnrDb: DEFAULTS.minSnrDb,
  windowSec: AGGREGATE_DEFAULTS.windowSec, fMin: DEFAULTS.fMin, fMax: DEFAULTS.fMax };
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || "{}")); } catch {}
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
      $("calSource").textContent = "Calibration source: " + CALIBRATIONS[settings.calibration].source;
      render(session?.reading ?? null);
    });
  }
  $("calSource").textContent = "Calibration source: " + CALIBRATIONS[settings.calibration].source;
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
  const risk = RISKS[load.risk] ?? RISKS.cautious;
  set("loadSettings", `For ${Math.round(+load.weightKg || LOAD_DEFAULTS.weightKg)} kg with gear, ${risk.label.toLowerCase()}. Change these in Settings.`);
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

function fitCanvas(c) {
  const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.getAttribute("height");
  if (c.width !== Math.round(w * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
  const g = c.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
  return { g, w, h: +h };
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

function frame() { drawLevel(); drawSpectrum(); requestAnimationFrame(frame); }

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
async function toggleMic() {
  if (source?.kind === "mic") return stopSource();
  stopSource();
  const mic = new MicSource();
  try {
    source = mic;
    $("listen").textContent = "Stop"; $("listen").classList.add("on");
    const s = await mic.start(sink);
    const flags = ["echoCancellation", "noiseSuppression", "autoGainControl"]
      .map((k) => `${k.replace(/[A-Z]/g, (c) => " " + c.toLowerCase())}: ${s[k] === undefined ? "unknown" : s[k] ? "ON" : "off"}`);
    $("sourceInfo").textContent = `Microphone at ${sampleRate} Hz. ${flags.join(", ")}.` +
      (s.echoCancellation || s.noiseSuppression || s.autoGainControl ? " This browser ignored the request for raw audio; readings may suffer." : "");
    render(session.reading);
  } catch (err) {
    source = null; resetButton();
    $("sourceInfo").textContent = `Microphone unavailable: ${err.name}: ${err.message}`;
  }
}

function resetButton() { $("listen").textContent = "Listen"; $("listen").classList.remove("on"); }
function stopSource() {
  source?.stop(); source = null; resetButton();
  $("ytGo").textContent = "Listen to video"; $("ytGo").classList.remove("on");
  render(session?.reading ?? null);
}

// ---------- YouTube ----------
function ytFields() {
  const parsed = parseYouTubeUrl($("ytUrl").value);
  return { parsed, startSec: parseTime($("ytStart").value), endSec: parseTime($("ytEnd").value) };
}

async function toggleYouTube() {
  if (source?.kind === "youtube") return stopSource();
  const { parsed, startSec, endSec } = ytFields();
  const info = (t) => ($("ytInfo").textContent = t);
  if (!parsed) return info("Paste a YouTube link, for example https://youtu.be/VIDEO_ID?t=90");
  const err = rangeError(startSec, endSec);
  if (err) return info(err);
  stopSource();
  newSession();
  const yt = new YouTubeSource();
  source = yt;
  $("ytGo").textContent = "Stop"; $("ytGo").classList.add("on");
  const choice = $("ytCapture").value;
  const capture = choice === "tab" ? "tab" : { deviceId: choice.replace(/^input:/, "") || null };
  info(capture === "tab" ? "Choose \"This tab\" in the browser's dialog and keep \"Share tab audio\" on." : "Allow the audio input if the browser asks.");
  try {
    await yt.start(sink, {
      videoId: parsed.id, startSec, endSec, capture, container: $("ytPlayer"), onStatus: info,
      onEnd: (reason) => {
        if (source === yt) { source = null; $("ytGo").textContent = "Listen to video"; $("ytGo").classList.remove("on"); }
        const n = events.filter((e) => e.accepted).length;
        info(`${reason} ${n} strike${n === 1 ? "" : "s"} heard.`);
        render(session.reading);
      },
    });
    if (capture !== "tab") fillCaptureChoices(); // labels become visible after the first grant (Firefox)
    const heard = { monitor: "system audio (everything your computer plays)", input: `input "${yt.inputLabel || "default"}"` }[yt.surface] ?? "tab audio";
    $("sourceInfo").textContent = `YouTube video ${parsed.id}, ${heard} at ${sampleRate} Hz` +
      (startSec != null || endSec != null ? `, ${formatTime(startSec ?? 0)} to ${endSec != null ? formatTime(endSec) : "the end"}.` : ".");
  } catch (e) {
    if (source === yt) stopSource();
    yt.destroy();
    info(e.message);
  }
}

// How the app hears the video: the tab itself (Chromium) or an audio input (any browser).
const CAPTURE_KEY = "songofice.ytCapture.v1";
const CAPTURE_HELP = {
  tab: "The browser asks to share this tab: pick \"This tab\" and keep \"Share tab audio\" on.",
  input: "Firefox and Safari cannot share a tab's sound, so the app listens to an audio input instead. Best: a loopback input that carries " +
    "what your computer plays: \"Stereo Mix\" on Windows (Sound settings > More sound settings > Recording; enable it if your sound card has it), " +
    "VB-CABLE (free, Windows/macOS) or BlackHole (macOS). A microphone next to the speakers also works, less accurately, and hears the room too.",
};

async function fillCaptureChoices() {
  const sel = $("ytCapture"), keep = sel.value || (() => { try { return localStorage.getItem(CAPTURE_KEY); } catch { return null; } })();
  const opts = [];
  if (!tabAudioUnsupportedReason()) opts.push(new Option("This tab (best, Chrome and Edge)", "tab"));
  let inputs = [];
  try { inputs = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === "audioinput"); } catch {}
  const named = inputs.filter((d) => d.label && d.deviceId && d.deviceId !== "default" && d.deviceId !== "communications");
  if (named.length) for (const d of named) opts.push(new Option(`Input: ${d.label}${/stereo mix|cable|blackhole|loopback|what u hear/i.test(d.label) ? " (loopback)" : ""}`, `input:${d.deviceId}`));
  else opts.push(new Option("An audio input (the browser lets you pick it)", "input:"));
  sel.replaceChildren(...opts);
  if ([...sel.options].some((o) => o.value === keep)) sel.value = keep;
  $("ytCaptureHelp").textContent = CAPTURE_HELP[sel.value === "tab" ? "tab" : "input"];
}

function initYouTube() {
  fillCaptureChoices();
  $("ytCapture").addEventListener("change", () => {
    try { localStorage.setItem(CAPTURE_KEY, $("ytCapture").value); } catch {}
    $("ytCaptureHelp").textContent = CAPTURE_HELP[$("ytCapture").value === "tab" ? "tab" : "input"];
  });
  navigator.mediaDevices?.addEventListener?.("devicechange", fillCaptureChoices);
  // A ?t= in the link fills the start time, unless one was typed.
  $("ytUrl").addEventListener("change", () => {
    const p = parseYouTubeUrl($("ytUrl").value);
    if (p?.startSec != null && Number.isFinite(p.startSec) && !$("ytStart").value) $("ytStart").value = formatTime(p.startSec).replace(/\.0$/, "");
  });
  $("ytGo").addEventListener("click", toggleYouTube);
}

async function analyseFile(file) {
  stopSource();
  newSession();
  const fs = new FileSource(file);
  source = fs;
  $("sourceInfo").textContent = `Analysing ${file.name}…`;
  try {
    const info = await fs.start(sink, { onProgress: (p) => ($("sourceInfo").textContent = `Analysing ${file.name}… ${Math.round(p * 100)}%`) });
    $("sourceInfo").textContent = `${file.name}: ${info.duration.toFixed(1)} s at ${info.sampleRate} Hz, ${events.filter((e) => e.accepted).length} strikes.`;
  } catch (err) {
    $("sourceInfo").textContent = `Could not decode ${file.name} (${err.name}). Try a WAV, MP3, M4A or MP4 with an audio track.`;
  }
  if (source === fs) source = null;
  render(session.reading);
}

window.addEventListener("DOMContentLoaded", () => {
  initSettings();
  initLoad();
  initPopover("warn", "warnButton", "warnPopover");
  initPopover("strikes", "strikeHelp", "strikePopover");
  initYouTube();
  newSession();
  $("listen").addEventListener("click", toggleMic);
  $("saveRecording").addEventListener("click", saveRecording);
  $("reset").addEventListener("click", () => { session.aggregator.reset(); session.reading = null; events = []; render(null); });
  $("file").addEventListener("change", (e) => { const f = e.target.files[0]; if (f) analyseFile(f); e.target.value = ""; });
  requestAnimationFrame(frame);
  if ("serviceWorker" in navigator && location.protocol !== "file:") navigator.serviceWorker.register("sw.js").catch(() => {});
});

// for tests / debugging
window.songOfIce = { get session() { return session; }, get events() { return events; } };
