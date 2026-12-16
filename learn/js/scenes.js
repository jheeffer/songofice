// Made-up recordings for the experiments. Seeded, so they are the same every time.
import { strike, noise, mix, click, rng } from "./synth.js";
export const SR = 48000;

/** Six seconds: four strikes on h mm ice, a knock, a cough-like burst, wind. */
export function scene({ hMm = 60, windDb = -55, strikeGain = 0.3, C = 34300 } = {}) {
  const x = noise(SR * 6, windDb, 21);
  const fc = C / hMm;
  [0.7, 1.9, 3.2, 4.5].forEach((t, i) => mix(x, strike({ fc, seed: 31 + i, r: 3 + i, thump: 0.4 }), t, strikeGain * (1 - 0.15 * i)));
  mix(x, click(SR, 8), 2.6, 0.25);                       // a knock on a boot: loud, short, no tone
  const rand = rng(77), cough = new Float32Array(SR * 0.25); let lp = 0;
  for (let i = 0; i < cough.length; i++) { lp += 0.15 * ((rand() * 2 - 1) - lp); cough[i] = lp * Math.sin(Math.PI * i / cough.length) ** 2; }
  mix(x, cough, 5.3, 0.35);
  return { x, events: [{ t: 0.7, what: "strike" }, { t: 1.9, what: "strike" }, { t: 2.6, what: "knock" }, { t: 3.2, what: "strike" }, { t: 4.5, what: "strike" }, { t: 5.3, what: "cough" }] };
}

/** n strikes on h mm ice, each with a 'striker ring' distractor at a random frequency. */
export function strikeSeries({ hMm = 80, n = 6, distractor = 0.6, windDb = -60, seed = 5, C = 34300 } = {}) {
  const rand = rng(seed), gap = 0.55;
  const x = noise(Math.round(SR * (0.6 + gap * n + 0.6)), windDb, seed + 1, 130, -52); // with a 130 Hz hum
  const fc = C / hMm, truth = [];
  for (let i = 0; i < n; i++) {
    const t = 0.6 + i * gap;
    mix(x, strike({ fc, seed: seed * 10 + i, r: 2 + rand() * 3, thump: 0.3 + rand() * 0.5, ring: 0.5 + rand() * 0.4 }), t, 0.3);
    const fd = 700 + rand() * 2000, d = new Float32Array(SR * 0.25), amp = distractor * (0.4 + rand() * 1.2);
    for (let k = 0; k < d.length; k++) d[k] = amp * Math.exp(-k / (SR * 0.04)) * Math.sin(2 * Math.PI * fd * k / SR);
    mix(x, d, t + 0.005, 0.3);
    truth.push({ t, fd });
  }
  return { x, fc, truth };
}
