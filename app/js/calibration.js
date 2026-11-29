// Frequency -> thickness models.  thickness_mm = (A / f) ^ (1 / b)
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
    source: "Iskunskap (pimpelforum.se), coincidence of bending waves in the ice with sound in air: ≈ 34,060 / f with its values, rounded here to 34300 / f. Matches the 22 mm sample, reads ~5-15% high on thicker samples",
  },
  "fit-samples": {
    label: "Power-law fit to the 6 sample clips",
    A: 38578,
    b: 1.046,
    source: "Log-log least-squares fit of the dominant peak of samples/22..120.wav",
  },
};

export function thicknessMm(frequencyHz, cal = CALIBRATIONS[DEFAULT_CALIBRATION]) {
  if (!(frequencyHz > 0)) return NaN;
  return Math.pow(cal.A / frequencyHz, 1 / cal.b);
}

export function frequencyFor(thickness, cal = CALIBRATIONS[DEFAULT_CALIBRATION]) {
  return cal.A / Math.pow(thickness, cal.b);
}
