// Frequency -> thickness models. `source` is HTML shown in Settings.  thickness_mm = (A / f) ^ (1 / b)
//
// Checked against 11 labelled points (docs/calibration/README.md): drilled lake ice 18-25.5 cm near
// Tromsø, on-screen labels from a kärnis video (22-120 mm), and one gauge reading (45 mm). That is still
// few lakes and mostly clear ice; treat readings as estimates, not measurements.

export const DEFAULT_CALIBRATION = "iskunskap"; // kept by Jasper's choice (2026-11-29), though the fit below is closer on our data

// Old stored keys -> current keys, so saved settings keep their choice.
export const CALIBRATION_ALIASES = { prototype: "iskunskap", "fit-samples": "fit-labelled" };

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
    source: '<a href="https://www.pimpelforum.se/icesafe/Iskunskap.html" target="_blank" rel="noopener">Iskunskap</a>: the tone comes from bending waves in the ice meeting sound in the air. Its values give ≈ 34,060 / f, rounded here to 34300 / f. On our labelled recordings it reads 0–20% too thick (12% on average), worst on drilled 18–22.5 cm ice.',
  },
  // Least-squares fit of f = k / h in log-log space to 11 labelled points; see docs/calibration/README.md.
  // k = 31,441 (bootstrap 95% interval 30,289-32,608), rounded to 31,400. RMS thickness error 6.3%
  // (7.0% leave-one-out). A free power law (38,809 / h^1.047) fits a little closer in-sample (4.7%,
  // 5.8% leave-one-out) but adds a parameter the coincidence model doesn't have.
  "fit-labelled": {
    label: "Fitted to known-thickness recordings: 31400 / f",
    A: 31400,
    b: 1,
    source: 'Fitted to recordings of known thickness: <a href="https://doi.org/10.18710/C2ONEX" target="_blank" rel="noopener">drilled lake ice near Tromsø</a> (18–25.5 cm), <a href="https://www.youtube.com/watch?v=GL1VewYZyTE" target="_blank" rel="noopener">a kärnis video</a> (22–120 mm) and <a href="https://www.youtube.com/watch?v=v3O9vNi-dkA" target="_blank" rel="noopener">a gauge reading of 45 mm</a>. Typical error about 6%, mostly on clear ice.',
  },
};

export function thicknessMm(frequencyHz, cal = CALIBRATIONS[DEFAULT_CALIBRATION]) {
  if (!(frequencyHz > 0)) return NaN;
  return Math.pow(cal.A / frequencyHz, 1 / cal.b);
}

export function frequencyFor(thickness, cal = CALIBRATIONS[DEFAULT_CALIBRATION]) {
  return cal.A / Math.pow(thickness, cal.b);
}
