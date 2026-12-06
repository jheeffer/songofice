// Source-agnostic ice "ping" detector.
//
// Feed it mono PCM chunks of any length with push(); it returns the events it
// finished detecting in that chunk. Mic (AudioWorklet), decoded audio files and
// video soundtracks all go through this same code path.
//
// Pipeline per hop (default 512 samples):
//   high-pass -> hop RMS -> local background (min over last 0.5 s) -> onset
//   when RMS jumps onsetDb above it -> collect samples until the sound decays,
//   a new onset arrives, or maxEventSec -> Welch spectrum of the event, minus the spectrum of the
//   recent background -> tone = best peak in [fMin, fMax] (see findPeak) -> gate on SNR and
//   peak prominence -> thickness.
//
// Thresholds marked GUESS were picked by listening to the sample clips, not
// tuned on field data.

import { HighPass, welchPower, findPeak, dbfs } from "./dsp.js";
import { CALIBRATIONS, DEFAULT_CALIBRATION, thicknessMm } from "./calibration.js";

export const DEFAULTS = {
  hop: 512,
  fMin: 100,           // Hz. ~330 mm with the default calibration. Prototype capped at 170 Hz (~200 mm).
  fMax: 3000,          // Hz. ~13 mm. Clicks and impact noise above this won too often at 5 kHz.
  highPassHz: 60,
  onsetDb: 12,         // GUESS: hop RMS must jump this far above the background to start an event.
  floorWindowSec: 1.0, // background = a low percentile of hop levels in this window. Short,
  floorPercentile: 0.2,// so continuous "singing" lakes still yield onsets on each new impact;
                       // a percentile, not the minimum, so one quiet hop doesn't make every
                       // small sound look like a big jump.
  releaseDb: 4,        // GUESS: event ends when RMS stays within this of the background...
  releaseHops: 6,      // ...for this many hops (~64 ms at 48 kHz),
  decayDb: 30,         // ...or has decayed this far below its peak,
  maxEventSec: 1.0,    // ...or is this long, or a new onset arrives.
  minEventSec: 0.06,
  preRollSec: 0.01,
  absoluteFloorDbfs: -90,
  warmupSec: 0,        // no strikes until this much non-silent background has been heard.
                       // The mic uses 0.5 s (js/app.js); files are padded with silence instead.
  minSnrDb: 15,        // GUESS: event peak RMS vs background.
  minPeakDbfs: -45,    // GUESS: a strike must reach this absolute level. Stops quiet-room
                       // sounds (clicks, taps, breathing) from counting. Set by "Sensitivity".
  minStrikeProminenceDb: 6, // GUESS: the strike's own spectrum must have some tonal peak.
  frame: 4096,
  nfft: 16384,
  backgroundSec: 2,    // spectrum of the last this-many seconds of non-event audio is subtracted
                       // from each event's spectrum, so steady noise (wind, hum, a 130 Hz rumble)
                       // can't be picked as the tone. Checked on the labelled clips, see README.
  calibration: CALIBRATIONS[DEFAULT_CALIBRATION],
};

export class IceAnalyzer {
  constructor(sampleRate, options = {}) {
    this.sampleRate = sampleRate;
    this.o = { ...DEFAULTS, ...options };
    this.hp = new HighPass(sampleRate, this.o.highPassHz);
    this.pending = new Float32Array(0);
    this.preRoll = [];          // recent hops, for the start of an event
    this.event = null;          // { chunks, startTime, maxDb, quietHops }
    this.floorDb = null;
    this.history = [];          // recent hop levels (dB) for the background estimate
    this.time = 0;              // seconds of audio consumed
    this.levelDb = -Infinity;   // last hop level, for meters
    this.quiet = [];            // recent non-event hops, for the background spectrum
  }

  setOptions(options) { this.o = { ...this.o, ...options }; }

  /** @returns {Array} events completed during this chunk */
  push(chunk) {
    const filtered = this.hp.process(chunk);
    let buf = filtered;
    if (this.pending.length) {
      buf = new Float32Array(this.pending.length + filtered.length);
      buf.set(this.pending); buf.set(filtered, this.pending.length);
    }
    const { hop } = this.o;
    const events = [];
    let i = 0;
    for (; i + hop <= buf.length; i += hop) {
      const e = this.#hop(buf.subarray(i, i + hop));
      if (e) events.push(e);
    }
    this.pending = buf.slice(i);
    return events;
  }

  /** Close any open event (end of file). */
  flush() {
    return this.event ? [this.#finish()].filter(Boolean) : [];
  }

  get state() {
    return { floorDb: this.floorDb, levelDb: this.levelDb, inEvent: !!this.event,
             onsetThresholdDb: this.floorDb == null ? null : this.floorDb + this.o.onsetDb };
  }

  #hop(x) {
    const o = this.o, hopSec = x.length / this.sampleRate;
    let s = 0;
    for (let k = 0; k < x.length; k++) s += x[k] * x[k];
    const level = Math.max(dbfs(Math.sqrt(s / x.length)), o.absoluteFloorDbfs);
    this.levelDb = level;
    this.time += hopSec;
    // Local background: low percentile of hop levels over the last floorWindowSec, *before* this hop.
    let floor = level;
    if (this.history.length) {
      const sorted = [...this.history].sort((a, b) => a - b);
      floor = sorted[Math.floor(o.floorPercentile * (sorted.length - 1))];
    }
    this.floorDb = floor;
    // Digital silence (e.g. the first buffers of a starting mic) is not background:
    // counting it would make the first real noise look like a strike.
    // (Files are padded with silence on purpose, so there it does count: warmupSec 0.)
    const silent = o.warmupSec > 0 && level <= o.absoluteFloorDbfs + 0.1;
    if (!silent) this.history.push(level);
    const keep = Math.max(1, Math.round((o.floorWindowSec * this.sampleRate) / x.length));
    while (this.history.length > keep) this.history.shift();
    const warmHops = Math.round((o.warmupSec * this.sampleRate) / x.length);

    let done = null;
    if (this.event) {
      const ev = this.event;
      const dur = this.time - ev.startTime;
      // A new impact inside a ringing event: sharp rise above the dip since the peak.
      if (level >= ev.minSincePeak + o.onsetDb && dur >= o.minEventSec) {
        done = this.#finish();
        this.#start(x, level, ev.minSincePeak, hopSec);
        return done;
      }
      ev.chunks.push(x.slice());
      if (level > ev.maxDb) { ev.maxDb = level; ev.minSincePeak = level; }
      else ev.minSincePeak = Math.min(ev.minSincePeak, level);
      ev.quietHops = level < ev.floorDb + o.releaseDb ? ev.quietHops + 1 : 0;
      if (ev.quietHops >= o.releaseHops || level <= ev.maxDb - o.decayDb || dur >= o.maxEventSec)
        done = this.#finish();
    } else if (!silent && this.history.length > warmHops && level >= floor + o.onsetDb) {
      this.#start(x, level, floor, hopSec);
    } else {
      if (!silent) {
        this.quiet.push(x.slice());
        const q = Math.max(1, Math.round((o.backgroundSec * this.sampleRate) / x.length));
        while (this.quiet.length > q) this.quiet.shift();
      }
      this.preRoll.push(x.slice());
      const n = Math.max(1, Math.ceil((o.preRollSec * this.sampleRate) / x.length));
      while (this.preRoll.length > n) this.preRoll.shift();
    }
    return done;
  }

  #start(x, level, floorDb, hopSec) {
    this.event = { chunks: [...this.preRoll, x.slice()], startTime: this.time - hopSec,
                   maxDb: level, minSincePeak: level, quietHops: 0, floorDb };
    this.preRoll = [];
  }

  #finish() {
    const ev = this.event, o = this.o;
    this.event = null;
    const n = ev.chunks.reduce((a, c) => a + c.length, 0);
    const duration = n / this.sampleRate;
    const samples = new Float32Array(n);
    let off = 0;
    for (const c of ev.chunks) { samples.set(c, off); off += c.length; }

    const frame = Math.min(o.frame, 1 << Math.floor(Math.log2(Math.max(256, n))));
    const power = welchPower(samples, frame, o.nfft);
    // Subtract the background spectrum: what the event adds on top of the steady noise.
    if (this.quiet.length * this.o.hop >= frame) {
      const q = new Float32Array(this.quiet.length * this.o.hop);
      this.quiet.forEach((c, i) => q.set(c, i * this.o.hop));
      const bg = welchPower(q, frame, o.nfft);
      for (let k = 0; k < power.length; k++) power[k] = Math.max(power[k] - bg[k], power[k] * 1e-3);
    }
    const peak = findPeak(power, this.sampleRate, o.nfft, o.fMin, o.fMax);
    const snrDb = ev.maxDb - ev.floorDb;
    const reasons = [];
    if (duration < o.minEventSec) reasons.push("too short");
    if (snrDb < o.minSnrDb) reasons.push(`too quiet (SNR ${snrDb.toFixed(1)} dB < ${o.minSnrDb})`);
    if (ev.maxDb < o.minPeakDbfs) reasons.push(`too quiet (${ev.maxDb.toFixed(0)} dBFS < ${o.minPeakDbfs})`);
    if (peak.prominenceDb < o.minStrikeProminenceDb) reasons.push("no tone");
    return {
      time: ev.startTime, duration, snrDb,
      frequency: peak.frequency, prominenceDb: peak.prominenceDb,
      thicknessMm: thicknessMm(peak.frequency, o.calibration),
      accepted: reasons.length === 0, reasons,
      spectrum: { power, sampleRate: this.sampleRate, nfft: o.nfft },
    };
  }
}

/**
 * Full width of a spectral peak where it falls to a quarter of its power (-6 dB), in Hz.
 * A ringing tone is about as narrow as the analysis allows (two bins of the
 * strike's frame: ~25 Hz for a 4096-sample frame at 48 kHz, ~50 Hz for the
 * 2048-sample frames of short strikes).
 */
export function peakWidthHz(power, f, binHz) {
  const k = Math.round(f / binHz);
  if (!(k > 0 && k < power.length - 1)) return Infinity;
  const top = power[k] / 4;
  let a = k, b = k;
  while (a > 1 && power[a - 1] > top) a--;
  while (b < power.length - 2 && power[b + 1] > top) b++;
  return (b - a + 1) * binHz;
}

// One strike on its own is unreliable: the short spectrum of a single impact
// often has its strongest peak on the thump, a harmonic, or a click (checked on
// the sample clips: only ~60% of single events land within 15% of the label).
// The ice's own tone, though, is the one component that repeats from strike to
// strike. So the reading combines the recent accepted events: each event's
// in-band spectrum is normalised to unit power, they are summed, and the most
// prominent peak of the sum is the reading. On the sample clips this got all
// six labels within 6% (but see calibration.js: the calibration was fitted on
// the same clips, so this is not an independent check).
export const AGGREGATE_DEFAULTS = {
  windowSec: 4,          // GUESS: long enough for a few strikes, short enough to track walking.
  maxEvents: 24,
  minEvents: 3,
  minProminenceDb: 8,    // GUESS
  minAgreement: 0.4,     // GUESS: share of window events whose own peak is within 8% of the reading
  agreementTolerance: 0.08,
  maxToneWidthHz: 120,   // the reading's peak must be narrower than this at -6 dB. See below.
  repeatTolerance: 0.03, // GUESS: steady also needs the previous reading within 3%, so one lucky
                         // window of skating noise doesn't show as steady (seen once on our skating recordings).
};

export class ReadingAggregator {
  constructor(options = {}) {
    this.o = { ...AGGREGATE_DEFAULTS, ...options };
    this.events = [];
  }

  setOptions(options) { this.o = { ...this.o, ...options }; }
  reset() { this.events = []; this.previous = null; }

  /** Add an accepted event; returns the current reading (or null). */
  add(event, analyzerOptions) {
    if (!event.accepted) return this.reading;
    this.events.push(event);
    const { windowSec, maxEvents } = this.o;
    while (this.events.length > maxEvents || event.time - this.events[0].time > windowSec) this.events.shift();
    const r = this.#compute(analyzerOptions);
    const prev = this.previous;
    this.previous = r.frequency;
    if (r.reasons.length === 0 && !(Math.abs(prev / r.frequency - 1) <= this.o.repeatTolerance)) {
      r.reasons.push("tone not repeated yet"); r.steady = false;
    }
    this.reading = r;
    return this.reading;
  }

  #compute(ao) {
    const o = this.o, win = this.events;
    const { sampleRate, nfft } = win[win.length - 1].spectrum;
    const binHz = sampleRate / nfft;
    const k0 = Math.ceil(ao.fMin / binHz), k1 = Math.floor(ao.fMax / binHz);
    const sum = new Float64Array(nfft / 2 + 1);
    for (const e of win) {
      const p = e.spectrum.power;
      if (p.length !== sum.length) continue; // sample rate / settings changed mid-window
      let tot = 0;
      for (let k = k0; k <= k1; k++) tot += p[k];
      if (tot > 0) for (let k = 0; k < sum.length; k++) sum[k] += p[k] / tot;
    }
    const peak = findPeak(sum, sampleRate, nfft, ao.fMin, ao.fMax);
    const agreeing = win.filter((e) => Math.abs(e.frequency / peak.frequency - 1) <= o.agreementTolerance);
    const agreement = agreeing.length / win.length;
    const reasons = [];
    if (win.length < o.minEvents) reasons.push(`need ${o.minEvents - win.length} more strike(s)`);
    if (peak.prominenceDb < o.minProminenceDb) reasons.push("no clear tone yet");
    if (agreement < o.minAgreement) reasons.push("strikes disagree");
    // Ice rings: its tone is a narrow peak. Recorded while skating, the strides,
    // blade scrapes and a phone moving in a pocket or cover make broadband bursts
    // with a broad hump (on our skating recordings around 2.0-2.6 kHz, 200-1000 Hz
    // wide), which repeat from stride to stride and so passed every other check.
    const widthHz = peakWidthHz(sum, peak.frequency, binHz);
    if (widthHz > o.maxToneWidthHz) reasons.push("sound too broad for an ice tone");
    // Heuristic 0..1, not a probability.
    const clamp = (v) => Math.max(0, Math.min(1, v));
    const confidence = clamp(agreement) * clamp((peak.prominenceDb - 4) / 12) * clamp(win.length / 6)
      * clamp((2 * o.maxToneWidthHz - widthHz) / o.maxToneWidthHz);
    // Spread: thickness from the agreeing events only.
    const t = agreeing.map((e) => e.thicknessMm).sort((a, b) => a - b);
    return {
      frequency: peak.frequency, prominenceDb: peak.prominenceDb,
      thicknessMm: thicknessMm(peak.frequency, ao.calibration),
      rangeMm: t.length ? [t[0], t[t.length - 1]] : null,
      events: win.length, agreement, confidence, widthHz,
      steady: reasons.length === 0, reasons,
      spectrum: { power: sum, sampleRate, nfft },
    };
  }
}

/** Analyzer + aggregator, the unit every source feeds. */
export class IceSession {
  constructor(sampleRate, analyzerOptions = {}, aggregateOptions = {}) {
    this.analyzer = new IceAnalyzer(sampleRate, analyzerOptions);
    this.aggregator = new ReadingAggregator(aggregateOptions);
    this.reading = null;
  }
  /** @returns {{events: object[], reading: object|null}} */
  push(chunk) { return this.#take(this.analyzer.push(chunk)); }
  flush() { return this.#take(this.analyzer.flush()); }
  #take(events) {
    for (const e of events) this.reading = this.aggregator.add(e, this.analyzer.o) ?? this.reading;
    return { events, reading: this.reading };
  }
}
