// Frequency -> thickness models.  thickness_mm = (A / f) ^ (1 / b)
//
// GUESS / UNVALIDATED: both presets come from one recording
// (samples/ice-thickness-sounds.mp3, six labelled clips from 22 to 120 mm).
// We do not know where that recording was made, the ice type (black ice vs
// snow ice), temperature, or how the sound was excited. Treat every reading as
// uncalibrated until it is checked against drilled thickness measurements.

export const DEFAULT_CALIBRATION = "prototype";

export const CALIBRATIONS = {
  prototype: {
    label: "Prototype: 34300 / f (default)",
    A: 34300,
    b: 1,
    source: "Original index.html; matches the 22 mm clip, reads ~5-15% high on thicker clips",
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
