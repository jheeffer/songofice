// Frequency -> thickness models. `source` is HTML shown in Settings.  thickness_mm = (A / f) ^ (1 / b)
//
// GUESS / UNVALIDATED: both presets come from one recording
// (samples/ice-thickness-sounds.mp3, six labelled clips from 22 to 120 mm).
// We do not know where that recording was made, the ice type (black ice vs
// snow ice), temperature, or how the sound was excited. Treat every reading as
// uncalibrated until it is checked against drilled thickness measurements.

export const DEFAULT_CALIBRATION = "iskunskap";

// Old stored keys -> current keys, so saved settings keep their choice.
export const CALIBRATION_ALIASES = { prototype: "iskunskap" };

export const CALIBRATIONS = {
  // Iskunskap (pimpelforum.se/icesafe/Iskunskap.html, section 4) explains the tone as coincidence
  // between bending waves in the ice and sound in air: f·h = c²/2π · √(12ρ(1−ν²)/E). With its values
  // (c 330 m/s, ρ ≈ 990 kg/m³, ν ≈ 0.3, apparent E 2.8 GPa fitted to two measurements) that gives
  // ≈ 34,060 Hz·mm. The site states the inputs, not this constant; 34300 (the original prototype's
  // value) is 0.7% higher and kept so earlier readings don't shift.
  iskunskap: {
    label: "Iskunskap: 34300 / f (default)",
    A: 34300,
    b: 1,
    source: '<a href="https://www.pimpelforum.se/icesafe/Iskunskap.html" target="_blank" rel="noopener">Iskunskap</a>: the tone comes from bending waves in the ice meeting sound in the air. Its values give ≈ 34,060 / f, rounded here to 34300 / f. On <a href="https://github.com/jheeffer/songofice/blob/main/samples/ice-thickness-sounds.mp3" target="_blank" rel="noopener">a recording of strikes on ice of known thickness</a> (22–120 mm) it reads 3–16% high.',
  },
  "fit-samples": {
    label: "Fitted to a test recording",
    A: 38578,
    b: 1.046,
    source: 'Power law (38578 / f)^(1/1.046), fitted to the tones in '+'<a href="https://github.com/jheeffer/songofice/blob/main/samples/ice-thickness-sounds.mp3" target="_blank" rel="noopener">a recording of strikes on ice of known thickness</a>'+' (22–120 mm). Only one recording, of unknown ice and conditions.',
  },
};

export function thicknessMm(frequencyHz, cal = CALIBRATIONS[DEFAULT_CALIBRATION]) {
  if (!(frequencyHz > 0)) return NaN;
  return Math.pow(cal.A / frequencyHz, 1 / cal.b);
}

export function frequencyFor(thickness, cal = CALIBRATIONS[DEFAULT_CALIBRATION]) {
  return cal.A / Math.pow(thickness, cal.b);
}
