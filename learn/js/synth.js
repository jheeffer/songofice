// Synthetic ice strikes, for listening and for feeding the app's own analyser.
//
// Model (idealised, for teaching; see chapter 5):
//  - bending waves in the ice are dispersive: phase speed c_B(f) = c_air * sqrt(f / f_c),
//    which equals the speed of sound in air at the coincidence frequency f_c;
//  - travelling a distance r along the ice, each frequency is delayed by r / c_g with group
//    speed c_g = 2 c_B, so high frequencies arrive first: the falling "pjiu" chirp;
//  - the ice radiates into the air most strongly near f_c, so a ringing tone at f_c remains;
//  - plus a short low thump from the impact itself, and background noise.
// The amplitudes, widths and decay times are illustrative picks, not measured values.

import { fft } from "../../js/dsp.js";

/** Simple seeded random numbers, so a given setting always sounds the same. */
export function rng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) / 4294967296); };
}

/**
 * One strike.
 * @param {object} p  { fc Hz, sr, dur s, r m (distance along ice), chirp 0..1, ring 0..1,
 *                      thump 0..1, decay s, cAir m/s, seed }
 */
export function strike(p) {
  const sr = p.sr ?? 48000, dur = p.dur ?? 0.5, n = 1 << Math.ceil(Math.log2(sr * dur * 2));
  const fc = p.fc, r = p.r ?? 20, cAir = p.cAir ?? 331, rand = rng(p.seed ?? 7);
  const re = new Float64Array(n), im = new Float64Array(n);
  const df = sr / n, lead = (r / (2 * cAir)) * Math.sqrt(1 / 40) - 0.02; // so the earliest arrival (~40 fc) lands near t = 20 ms
  // Dispersive chirp: band from ~0.5 fc up to ~12 fc, weighted toward fc.
  const chirp = p.chirp ?? 0.6;
  for (let k = 1; k < n / 2; k++) {
    const f = k * df;
    if (f < 0.3 * fc || f > Math.min(16 * fc, sr * 0.45)) continue;
    const x = Math.log2(f / fc);
    const amp = chirp * Math.exp(-0.5 * ((x - 0.8) / 1.2) ** 2) / Math.sqrt(f / fc);
    const cB = cAir * Math.sqrt(f / fc);
    // Travelling r along the ice: phase -k_B r with k_B = 2 pi f / c_B. Its slope in frequency is the
    // group delay r / (2 c_B). The lead term shifts the whole arrival earlier by a constant.
    const phase = -(2 * Math.PI * f * r) / cB + 2 * Math.PI * f * lead + rand() * 0.3;
    re[k] = amp * Math.cos(phase); im[k] = amp * Math.sin(phase);
    re[n - k] = re[k]; im[n - k] = -im[k];
  }
  // inverse FFT via conjugation
  for (let k = 0; k < n; k++) im[k] = -im[k];
  fft(re, im);
  const len = Math.round(sr * dur), out = new Float32Array(len);
  let mx = 0;
  for (let i = 0; i < len; i++) { out[i] = re[i] / n; mx = Math.max(mx, Math.abs(out[i])); }
  if (mx > 0) for (let i = 0; i < len; i++) out[i] *= 0.5 / mx;
  // Ringing tone at fc, starting when the fc component arrives.
  const t0 = Math.max(0, r / (2 * cAir) - lead), ring = p.ring ?? 0.7, decay = p.decay ?? 0.12;
  const ph = rand() * 6.28;
  for (let i = Math.round(t0 * sr); i < len; i++) {
    const t = i / sr - t0, env = Math.min(1, t / 0.004) * Math.exp(-t / decay);
    out[i] += 0.5 * ring * env * Math.sin(2 * Math.PI * fc * t + ph);
  }
  // Impact thump: decaying low noise burst (60-150 Hz region).
  const thump = p.thump ?? 0.3;
  let lp = 0;
  for (let i = 0; i < Math.min(len, sr * 0.08); i++) {
    lp += 0.02 * ((rand() * 2 - 1) - lp);
    out[i] += thump * 6 * lp * Math.exp(-i / (sr * 0.02));
  }
  return out;
}

/** White-ish background noise at an RMS level in dBFS, optionally with a hum. */
export function noise(len, dbfsLevel, seed = 3, humHz = 0, humDb = -60, sr = 48000) {
  const rand = rng(seed), a = 10 ** (dbfsLevel / 20) * Math.sqrt(3), out = new Float32Array(len);
  const h = 10 ** (humDb / 20) * Math.SQRT2;
  let lp = 0;
  for (let i = 0; i < len; i++) {
    lp += 0.3 * ((rand() * 2 - 1) - lp); // gentle low-pass: wind-like
    out[i] = a * 1.6 * lp + (humHz ? h * Math.sin(2 * Math.PI * humHz * i / sr) : 0);
  }
  return out;
}

/** Mix `src` into `dst` at time t (s) with gain. */
export function mix(dst, src, t, gain = 1, sr = 48000) {
  const o = Math.round(t * sr);
  for (let i = 0; i < src.length && o + i < dst.length; i++) if (o + i >= 0) dst[o + i] += gain * src[i];
  return dst;
}

/** A short click/knock: broadband, no tone. */
export function click(sr = 48000, seed = 5) {
  const rand = rng(seed), len = Math.round(sr * 0.03), out = new Float32Array(len);
  for (let i = 0; i < len; i++) out[i] = (rand() * 2 - 1) * Math.exp(-i / (sr * 0.003));
  return out;
}

let ctx = null;
export function audioCtx() {
  ctx ??= new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === "suspended") ctx.resume();
  return ctx;
}

/** Play a Float32Array (mono) at sample rate sr. */
export function play(samples, sr = 48000, gain = 0.8) {
  const c = audioCtx();
  const buf = c.createBuffer(1, samples.length, sr);
  buf.copyToChannel(samples instanceof Float32Array ? samples : Float32Array.from(samples), 0);
  const s = c.createBufferSource(), g = c.createGain();
  g.gain.value = gain; s.buffer = buf; s.connect(g).connect(c.destination); s.start();
  return s;
}
