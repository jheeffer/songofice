# Calibration: tone frequency → ice thickness

How the app's frequency-to-thickness model was checked and refitted on recordings of known thickness (2026-11-29;
rerun 2026-12-06 after the peak-width check was added and agreement raised to 50%, which moved k from 31,373 to 31,441
and brought file `221128_0120` back into the fit).

![Scatter of the tone the app reads against ice thickness, with the fitted line](fit.svg)

## Result

| Model | Formula | Thickness error on the 11 points (RMS) | Leave-one-out RMS |
| --- | --- | --- | --- |
| **Fitted, one parameter** | `h = 31400 / f` (k = 31,441; bootstrap 95% interval 30,289–32,608) | 6.3% | 7.0% |
| Fitted power law | `h = (38809 / f)^(1/1.047)` | 4.7% | 5.8% |
| Iskunskap (app default) | `h = 34300 / f` | 11.6%, always too thick (0–20%) | — |

h is in mm and f in Hz.

- `34300 / f` overestimates thickness on every point, by 16–20% on the drilled 18–22.5 cm ice. Overestimating is the
  unsafe direction. The default stays Iskunskap at Jasper's choice; the fit is selectable in Settings as
  "Fitted to known-thickness recordings: 31400 / f".
- The power law fits a little better, but its exponent (1.047) is close to the coincidence model's 1. With 11 points, the
  extra parameter is not clearly justified, so the one-parameter form is offered. (Its numbers are almost identical to the
  old fit `38578 / t^1.046`, which was made on the six kärnis clips only.)

## Data

Each point is the tone the **app itself** reads, using the analyser in `js/analyzer.js`, against a labelled thickness.
`node test/labelled-clips.mjs` produces `readings.json`; `python3 docs/calibration/fit.py` produces `fit.json` and
`fit.svg`.

| Points | Thickness label | How labelled | Used in fit |
| --- | --- | --- | --- |
| Romeyn 2023, Tromsø: 25 groups of clips, merged into 4 points (one per lake and drilled value) | 180, 220, 225, 255 mm | Drilled at the microphone | yes |
| Kärnis video, 6 clips | 22–120 mm | On-screen captions; method unknown | yes |
| National Geographic, whole video | 45 mm | Gauge reading on camera at one spot | yes |
| Freesound klankbeeld | "about 6-8cm" | Uploader's estimate | no: plotted as a range |
| Hiidenvesi captions, 4 clips | 66–78 mm | Probably derived from pitch | no: circular |
| Romeyn file `221128_0120` | 180 mm | Drilled | yes since 2026-12-06 (the app read 474 Hz before, now 165 Hz; author 163 Hz) |

Why the Romeyn groups are merged: 25 groups at four thicknesses would outweigh the seven other points 25 to 7. Within
one lake and thickness, the groups differ only in source (hammer, jump, skating) and microphone position. Their readings
agree within a few per cent (`readings.json`), so they are not independent measurements of the relation.

Fitting is least squares on log f against log h, so a 10% error counts the same at 22 mm and at 255 mm.

Per-point f·h (Hz·mm) and the fitted model's thickness error:

| Point | h (mm) | f (Hz) | f·h | Error with 31,441 / f |
| --- | --- | --- | --- | --- |
| Storvatnet (drilled) | 180 | 165 | 29,604 | +6% |
| Langvannet (drilled) | 220 | 130 | 28,659 | +10% |
| Langvannet (drilled) | 225 | 129 | 28,921 | +9% |
| Kråkskarvatnet (drilled, layered ice) | 255 | 131 | 33,460 | −6% |
| kärnis 22 | 22 | 1518 | 33,406 | −6% |
| kärnis 35 | 35 | 965 | 33,776 | −7% |
| kärnis 45 | 45 | 682 | 30,670 | +3% |
| kärnis 60 | 60 | 545 | 32,723 | −4% |
| kärnis 80 | 80 | 374 | 29,906 | +5% |
| kärnis 120 | 120 | 260 | 31,182 | +1% |
| National Geographic | 45 | 761 | 34,236 | −8% |

## Changes to the analyser that made this possible

Before these changes, the app read the drilled Tromsø clips at about 400 Hz (hammer) and about 2 kHz (jumps), while
their tone is about 130 Hz. Three changes, all in `js/dsp.js` and `js/analyzer.js`:

1. **Peak choice.** A peak's *prominence* is its level in dB minus the median level of the spectrum within half an
   octave either side of it, leaving out the peak itself: how far it sticks out of its surroundings. The app picked
   the *most prominent* spectral peak.
   On the Tromsø clips that was often a weak, narrow component such as hammer ring or rattle, while the ice tone was
   10–20 dB louder. Now each peak with at least 4 dB of prominence is scored as prominence + 0.7 × level, and the best
   score wins. Pure loudness (weight 1) found the tone in 92% of whole clips, but lost a kärnis clip to a steady 130 Hz
   rumble; 0.7 keeps all six kärnis clips right.
2. **Background spectrum subtracted.** The spectrum of the last 2 s of non-event audio is subtracted from each strike's
   spectrum, so a steady hum or rumble can't be chosen as the tone.
3. **Files padded with their own quietest 0.3 s, not digital silence.** With silence, the file's own background noise
   looked like a 50 dB "strike" at its first sample. That created fake events, and gave the kärnis clips a third "strike"
   they don't have.

Effect on the Tromsø groups: 24 of 25 now read within 10% of the author's own frequency (`readings.json`); 25 of 25
since the 50% agreement rule of 2026-12-06. Of the
single accepted events, 512 of 723 (71%) are within 10%; the aggregation over several strikes does the rest.

## Skating: is there a tone?

Yes, on the Storvatnet skating clips (18 cm): the app reads 165–177 Hz against the author's 164–166 Hz. On 18 cm ice the
tone is low, about an octave below the "pjiu" range of thin ice, so it sounds like a short hum or thud rather than the
laser-like sweep. That is our reading of the numbers, not a listening test.

On thin ice (35–60 mm, estimated, not measured; `samples/field-2026-11-29/`) the phone recordings made while skating hold
a narrow line at 590–640 Hz in 8 of 9 files. Recorded near another skater, it comes as "laser" sweeps that settle on
592–604 Hz, and the app reads 592 Hz (58 mm with `34300 / f`, 53 mm with `31400 / f`). In recordings of one's own
skating or stomping it is weak and the stomp noise dominates; the app gives no reading there. These recordings are not in the
fit: their thickness was not measured.

## Ice type and the relation: what the literature says

The coincidence model gives f · h = c²/(2π) · √(12 ρ (1 − ν²) / E). Thickness from the tone therefore depends on:

- **the ice's effective Young's modulus E**, as 1/√E;
- **the speed of sound in air c**, as c². Our arithmetic: c is about 331 m/s at 0 °C and 319 m/s at −20 °C, so f · h is
  about 7% lower at −20 °C;
- density and Poisson's ratio, much more weakly.

What the sources say. Stated facts are quoted or attributed; our interpretation is marked.

- Romeyn & Hanssen (2023), the source of the Tromsø recordings (https://doi.org/10.1016/j.coldregions.2023.103875):
  thickness comes from a closed-form expression in the measured frequency and assumed ice, air and water parameters.
  Estimates are typically within 5–10% of drilled thickness, and the uncertainty is smallest when ice type or a drilled
  thickness is available to constrain the assumed Young's modulus. That is from the abstract; we could not open the full
  text, so per-lake E values are not reported here.
- Nziengui-Bâ et al. (2023), Geophysical Journal International 233(2), https://doi.org/10.1093/gji/ggac504: DAS
  measurements on a frozen mountain lake give an effective E of 3.4 ± 0.1 GPa for 47 cm ice. They expected an effective
  modulus "lower than that of pure ice", and attribute it to porous or fractured ice and possibly snow ice on top. A
  second season gave about 2.2 GPa (from a summary of the paper, not verified in the text).
- Romeyn et al. (2021), The Cryosphere 15, https://doi.org/10.5194/tc-15-2939-2021: on sea ice, E = 2.5 ± 0.2 GPa.
- Zandi et al. (2026, preprint), https://doi.org/10.5194/egusphere-2026-2519: on sea ice, a soft, poorly consolidated
  bottom layer made the seismic thickness about 5 cm less than the drilled thickness. A summary of that paper also
  reports field E varying between 1 and 9 GPa (not verified in the text).
- Iskunskap (https://www.pimpelforum.se/icesafe/Iskunskap.html) uses an apparent E of 2.8 GPa fitted to two measurements.

Our interpretation:

- Assuming ρ = 917 kg/m³, ν = 0.33 and c = 331 m/s, the f·h values above imply an effective E of 3.6 GPa (Langvannet),
  3.4 GPa (Storvatnet), 2.7 GPa (Kråkskarvatnet, layered), 3.0 GPa (kärnis) and 2.5 GPa (National Geographic). These are
  in the same 2–4 GPa range as the field values above. The spread from 2.5 to 3.6 GPa alone moves thickness by about
  ±10%.
- Snow ice or white ice and layered ice should have a lower effective E than clear columnar ice. That raises f · h, so a
  model fitted on clear ice would read white ice too thin. We found no paper that quantifies this for air-coupled tones,
  and none of our labelled recordings is of white ice.
- A soft or layered part of the ice adds thickness to a drilled value without adding stiffness. So the tone can
  "see" less ice than the drill does; Zandi et al. report this effect for a soft basal layer.

## Limits

- 11 points from 3 Norwegian lakes, 1 Swedish video of unknown method, and 1 Swedish gauge reading. All of it is clear or
  columnar ice, except Kråkskarvatnet (layered).
- Nothing between 120 and 180 mm, and nothing over 255 mm.
- The kärnis points are also the clips the old calibration was fitted on.
- Air temperature is known only for Tromsø (−3 to −12 °C).
