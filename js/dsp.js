// Pure DSP helpers. No DOM or Web Audio dependencies, so the same code runs in
// the browser (mic, files) and in Node (tests).

/** In-place iterative radix-2 complex FFT. re/im lengths must be a power of 2. */
export function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci;
        const xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi;
        re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const hannCache = new Map();
export function hann(n) {
  if (!hannCache.has(n)) {
    const w = new Float32Array(n);
    for (let i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (n - 1));
    hannCache.set(n, w);
  }
  return hannCache.get(n);
}

/**
 * Welch power spectrum of `x`: Hann frames of `frame` samples, 50% overlap,
 * each zero-padded to `nfft`. Returns Float64Array of nfft/2+1 power values.
 * Signals shorter than one frame are zero-padded.
 */
export function welchPower(x, frame, nfft) {
  const w = hann(frame);
  const out = new Float64Array(nfft / 2 + 1);
  const re = new Float64Array(nfft), im = new Float64Array(nfft);
  const step = frame >> 1;
  let count = 0;
  for (let start = 0; count === 0 || start + frame <= x.length; start += step) {
    re.fill(0); im.fill(0);
    for (let i = 0; i < frame && start + i < x.length; i++) re[i] = x[start + i] * w[i];
    fft(re, im);
    for (let k = 0; k <= nfft / 2; k++) out[k] += re[k] * re[k] + im[k] * im[k];
    count++;
    if (start + frame >= x.length) break;
  }
  for (let k = 0; k < out.length; k++) out[k] /= count;
  return out;
}

/**
 * The ice tone: the loudest tonal peak between fMin and fMax.
 *
 * Each local maximum is scored by its prominence: how far it stands above the
 * median dB level of the surrounding one-octave window (half an octave either
 * side, skipping +-6% around the peak itself). Among the peaks with at least
 * `minProminenceDb` of prominence, the loudest one wins; if none qualifies, the
 * most prominent one is returned (and its low prominence fails the callers' gates).
 *
 * Why the loudest and not the most prominent: on recordings with a drilled
 * thickness (samples/romeyn2023, 18-25 cm lake ice) the ice tone is usually the
 * loudest peak by 10-20 dB, while the most prominent peak was often a weaker,
 * narrow component (hammer ring, a click, 2 kHz rattle on jumps). Picking by
 * prominence found the labelled tone in 56% of those clips, and by loudness in 92%.
 * The prominence floor still stops a spectrum that merely rises toward fMin
 * (thumps, wind, handling noise) from winning, because a slope has no prominent
 * local maximum. The winner is refined by parabolic interpolation on the dB spectrum.
 */
export function findPeak(power, sampleRate, nfft, fMin, fMax, minProminenceDb = PEAK_MIN_PROMINENCE_DB) {
  const binHz = sampleRate / nfft;
  const n = power.length;
  const db = new Float64Array(n);
  for (let k = 0; k < n; k++) db[k] = 10 * Math.log10(power[k] + 1e-20);
  const k0 = Math.max(2, Math.ceil(fMin / binHz));
  const k1 = Math.min(n - 2, Math.floor(fMax / binHz));
  let loud = -1, loudProm = 0, prom = -1, bestProm = -Infinity;
  for (let k = k0; k <= k1; k++) {
    if (!(db[k] >= db[k - 1] && db[k] > db[k + 1])) continue;
    const p = db[k] - localBackground(db, k);
    if (p > bestProm) { bestProm = p; prom = k; }
    if (p >= minProminenceDb && (loud < 0 || p + PEAK_LEVEL_WEIGHT * db[k] > loudProm + PEAK_LEVEL_WEIGHT * db[loud])) { loud = k; loudProm = p; }
  }
  const best = loud >= 0 ? loud : prom;
  if (best < 0) return { frequency: NaN, peakDb: -Infinity, prominenceDb: 0 };
  const a = db[best - 1], b = db[best], c = db[best + 1];
  const denom = a - 2 * b + c;
  const delta = denom !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / denom)) : 0;
  return { frequency: (best + delta) * binHz, peakDb: b, prominenceDb: loud >= 0 ? loudProm : bestProm };
}

/** GUESS, checked on samples/romeyn2023 and the kärnis clips: see test/labelled-clips.mjs. */
export const PEAK_MIN_PROMINENCE_DB = 4;
export const PEAK_LEVEL_WEIGHT = 0.7;   // GUESS-ish: 0.7 kept all six kärnis clips right; 1.0 (pure loudness) lost 80.wav to a 130 Hz rumble.

export function localBackground(db, k) {
  const lo = Math.max(1, Math.floor(k / Math.SQRT2)), hi = Math.min(db.length - 1, Math.ceil(k * Math.SQRT2));
  const gap = Math.max(2, Math.round(k * 0.06));
  const vals = [];
  for (let j = lo; j <= hi; j++) if (Math.abs(j - k) > gap) vals.push(db[j]);
  vals.sort((a, b) => a - b);
  return vals[vals.length >> 1];
}

/** Biquad high-pass (RBJ cookbook), stateful so it can run across chunks. */
export class HighPass {
  constructor(sampleRate, cutoff, q = Math.SQRT1_2) {
    const w0 = (2 * Math.PI * cutoff) / sampleRate;
    const alpha = Math.sin(w0) / (2 * q), cos = Math.cos(w0), a0 = 1 + alpha;
    this.b0 = (1 + cos) / 2 / a0; this.b1 = -(1 + cos) / a0; this.b2 = this.b0;
    this.a1 = (-2 * cos) / a0; this.a2 = (1 - alpha) / a0;
    this.x1 = this.x2 = this.y1 = this.y2 = 0;
  }
  process(input, output = new Float32Array(input.length)) {
    for (let i = 0; i < input.length; i++) {
      const x = input[i];
      const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
      this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y;
      output[i] = y;
    }
    return output;
  }
}

/**
 * The quietest stretch of `sec` seconds in a recording, to pad a file with.
 * Padding with digital silence made the background -90 dBFS, so the file's own
 * steady noise looked like a loud "strike" at its first and last sample, and
 * there was no noise spectrum to subtract. Padding with the file's own quietest
 * stretch keeps the background realistic while a strike right at the start is
 * still detected. Files shorter than twice `sec` are padded with silence.
 */
export function quietPad(pcm, sampleRate, sec) {
  const n = Math.round(sec * sampleRate);
  const w = n;
  if (pcm.length < 2 * n) return new Float32Array(n);
  const step = Math.max(1, Math.round(0.01 * sampleRate));
  let best = 0, bestE = Infinity;
  for (let s = 0; s + w <= pcm.length; s += step) {
    let e = 0;
    for (let i = s; i < s + w; i += 4) e += pcm[i] * pcm[i];
    if (e < bestE) { bestE = e; best = s; }
  }
  return pcm.slice(best, best + w);
}

export const dbfs = (rms) => 20 * Math.log10(Math.max(rms, 1e-9));
