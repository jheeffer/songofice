# Song of Ice (experimental)

Estimates ice thickness from the sound of a strike on the ice, from the live
microphone or from an audio/video file. Installable web app (PWA), no build step.
Live at https://jheeffer.github.io/songofice/.

> **Not a safety device.** The thickness model has been checked on only 11 labelled points, four of them
> drilled, nearly all on clear ice. See [docs/calibration](docs/calibration/README.md) and "What is a guess" below.

## Run it

```sh
npm start            # = python3 -m http.server 8123, any static server works
# open http://localhost:8123
```

The microphone needs a secure origin: `localhost`, or HTTPS when opened from a
phone. Any static HTTPS host works (GitHub Pages, Netlify, ...). Once loaded the
app works offline and can be installed ("Add to Home Screen" / "Install app").

Tests:

```sh
npm test             # unit tests: synthetic strikes, noise, knocks, sample clips (needs ffmpeg)
npm run samples      # per-file readings for everything in samples/   (-v for the timeline)
node test/browser-mic.cjs some.wav   # headless Chromium, the wav played as the microphone
```

## Course: how it works

[`learn/`](learn/) is an interactive course on the physics and calculations behind the app, from "what is a frequency"
to the coincidence formula and P = k·h². Live at https://jheeffer.github.io/songofice/learn/, linked from the app's footer.

- No build step and no dependencies, like the app. It imports the app's own `js/dsp.js`, `js/analyzer.js`,
  `js/calibration.js` and `js/load.js`, so every interactive runs the code the app runs (`localBackground` in `dsp.js`
  is exported for this).
- Method: predict-then-reveal before experiments, live microphone labs, faded worked examples with answer checks,
  spaced retrieval (each chapter opens with questions from earlier chapters, weighted toward ones answered wrong),
  confidence rating on every answer with a calibration summary, self-explanation prompts, interleaved final review,
  tap-for-definition glossary. Progress is kept in `localStorage`.
- Synthetic strikes (`learn/js/synth.js`): dispersive bending-wave chirp plus a ring at f_c. Illustrative; they are made
  with the default constant, so reading them back checks the code, not the physics.
- Text marks which steps are quoted from sources and which are our own calculations (the water-loading model in
  chapter 6, the Westergaard numbers in chapter 7, the salt effects in chapter 8).
- `learn/fonts/` holds Noto Sans Math (SIL OFL), so formulas (MathML) render on Android, which has no math font.
- `npm test` includes `test/learn.test.mjs`: synthetic strikes read back, and the constants the text quotes.

## Why a PWA (and not Flutter)

- A PWA runs on Android, iOS, Windows, macOS and Linux from one codebase with
  nothing to install.
- What the app needs (raw mic PCM, AudioWorklet, decoding audio and video
  files) is in the browser. In Flutter, raw PCM capture and file decoding come
  from third-party plugins per platform, and Flutter web runs on Web Audio anyway.
- If app-store presence or background recording is needed later, the same code
  can be wrapped with Capacitor.

Known PWA trade-offs, not yet tested on devices: iOS Safari may not honour
the request to turn off echo cancellation / noise suppression / auto gain
(the app reads back what the browser actually applied and shows it), and iOS
only allows the mic while the app is in the foreground.

## How it works

```
source (mic | file | YouTube via tab audio)          js/sources.js, js/youtube.js
  -> mono Float32 chunks -> IceSession                 js/analyzer.js
       IceAnalyzer: high-pass 60 Hz
         -> 512-sample hop levels
         -> background = 20th percentile of hop levels in the last 1 s
         -> strike onset when a hop jumps 12 dB above background
         -> strike ends on decay, a new onset, or 1 s
         -> reject if SNR < 15 dB, peak below -45 dBFS ("Sensitivity"), shorter than 60 ms, or no tonal peak
         -> Welch spectrum of the strike, minus the background spectrum (last 2 s without strikes)
         -> tone = best peak in 100-3000 Hz: prominence >= 4 dB, highest prominence + 0.7 x level
       ReadingAggregator: sum normalised spectra of strikes from the last 4 s
         -> best peak (same rule) = the reading
         -> "steady" only with >= 3 strikes, >= 8 dB prominence, >= 50% of strikes agreeing (within 8%),
            and a peak narrower than 210 Hz at -6 dB
  -> thickness = (A / f)^(1/b)                         js/calibration.js
```

**Prominence** is how far a spectral peak stands above its surroundings: the peak's level in dB minus the median
level of the spectrum from half an octave below to half an octave above it (leaving out the peak itself). A peak of
8 dB prominence is about 2.5 times the amplitude of the spectrum around it. A broad thump or noise has little
prominence; a ringing tone has a lot. The app requires some prominence before it treats a peak as a tone, and then
prefers the loudest of those peaks (`findPeak` in `js/dsp.js`).

Why several strikes: on the sample clips only about 60% of single strikes put
their strongest peak on the ice's tone; the rest land on the impact thump, a
click or a harmonic. The tone is what repeats between strikes, so summing the
spectra of a few strikes finds it reliably. A single strike is shown as
provisional.

Why the width check: stomping on the ice or skating, every stomp or stride makes a broadband burst (heel or blade, phone
moving in a pocket or cover) with a broad hump, on our recordings at 2.0–2.6 kHz and mostly 200–1000 Hz wide. It repeats
with every stomp, so it passed the other checks and read as 14–17 mm on ice that was 35–60 mm. Ice rings, so its tone is
a peak: at most 202 Hz wide on the labelled clips (thin ice rings briefly, so its peak is the widest).
See [samples/README.md](samples/README.md#field-2026-11-29-phone-recordings-while-skating-thickness-3560-mm-not-measured).

The mic runs through an `AudioWorkletNode` (`js/capture-worklet.js`) into the
same `IceSession` a file uses, so mic and file readings are directly comparable.

## Design choices

- `AudioWorklet` capture (not the deprecated `ScriptProcessorNode`).
- Echo cancellation, noise suppression and auto gain are requested off; the values the browser applied are shown.
- The mic is never played back, so there is no feedback.
- Strike detection with a per-strike SNR gate, multi-strike agreement and a confidence value, instead of averaging every pitch frame.
- Tones 100-3000 Hz by default, adjustable (~13-330 mm).
- Thickness `34300 / f` mm by default ("Iskunskap", see below). `31400 / f`, fitted to recordings of known thickness including drilled lake ice, is selectable in Settings; see [docs/calibration](docs/calibration/README.md).
- "Will it hold?": k·h² with sourced k and minimum thicknesses, see below.
- No dependencies.

## "Will it hold?" (load estimate)

`js/load.js`. Capacity = k × h² (kg, cm), Gold's formula. A skater picks plain-language options and these choose k and a minimum thickness:

| Setting | Effect | Source |
| --- | --- | --- |
| Risk: cautious (default) / accepting some risk / high risk | lake k = 4 / 6 / 7; clear-ice minimum 10 / 5 / 4 cm; white-ice minimum 20 / 7 / 6 cm | Cautious: as below. k = 6: Trans Mountain "3.5 to 6 depending on overall risk tolerance". k = 7: top of "the range is from 3.5 to 7" in recent guidelines (NRC review p. 10-11). Higher values exist (CRREL 10; the Storsjöns Långfärdsskridskoklubb example works out to 10) but are not used. 5 cm: Syke. 4 cm: Storsjön. White-ice and river values at higher risk: my interpretation (scaled from cautious) |
| Lake / river | k = 4 / 3.5; minimum 10 / 11.5 cm (cautious) | Trans Mountain Ice Assessment & Safety Guideline (2025) p. 6, 8; k = 4 for a skater also in Iskunskap |
| Clear ice / white ice / not sure / spring ice | strength × 1 / 0.5 / 0.5 / no estimate; minimum 10 / 20 / 20 cm | Half strength: Syke (vesi.fi), NRC review (Barrette 2015). 10 and 20 cm: Swedish Lifesaving Society as quoted by Sportlabbet (secondhand). Spring ice: Syke |

The main result is the capacity k·h² in kg. Next to it a Yes / No icon compares it with the weight you enter in the same section; "Yes, but" when the formula says yes but the ice is under the minimum thickness for that ice and risk level. Applicable warnings sit behind a warning icon. It never says "safe"; Sources disagree a lot on minimums (Syke says 5 cm clear ice for one person walking; the Swedish Lifesaving Society 10 cm); the defaults take the stricter value. Note that the minimums usually decide the outcome for one person, not k·h².

## Results on the bundled samples

The six kärnis clips in `samples/` are cut from the audio of [this video](https://www.youtube.com/watch?v=GL1VewYZyTE) of strikes on kärnis (clear ice) with on-screen thickness labels; see [samples/README.md](samples/README.md).

| File | Label | Default (34300 / f) | Fitted (31400 / f) | Tone | Status |
| --- | --- | --- | --- | --- | --- |
| 22.wav | 22 mm | 24 mm | 22 mm | 1454 Hz | strikes disagree |
| 35.wav | 35 mm | 36 mm | 33 mm | 965 Hz | steady |
| 45.wav | 45 mm | 50 mm | 46 mm | 682 Hz | steady |
| 60.wav | 60 mm | 63 mm | 58 mm | 545 Hz | 2 strikes only |
| 80.wav | 80 mm | 92 mm | 84 mm | 374 Hz | steady |
| 120.wav | 120 mm | 132 mm | 121 mm | 260 Hz | steady |
| laser-gun-noises... ([video](https://www.youtube.com/watch?v=UiCOiWRxI0I)) | none | 55 mm | 50 mm | 628 Hz | strikes disagree |

The clips are 0.5–1.4 s with two or three strikes each, so not all of them reach "steady" (three agreeing strikes).
On drilled lake ice (`samples/romeyn2023`, 18–25.5 cm), 25 of 25 clip groups read within 10% of the tone the
dataset's author measured. [docs/calibration](docs/calibration/README.md) has the scatter plot, the fit and the method.

## What is a guess

- **The calibration.** On 11 labelled points, `34300 / f` (default, "Iskunskap") reads 0–20% too thick (RMS 12%),
  and the fitted `31400 / f` is within 6% RMS. Both are covered in [docs/calibration](docs/calibration/README.md).
  [Iskunskap](https://www.pimpelforum.se/icesafe/Iskunskap.html) (section 4) explains the
  tone as coincidence between bending waves in the ice and sound in air,
  f·h = c²/2π · √(12ρ(1−ν²)/E). With its values (c 330 m/s, ρ ≈ 990 kg/m³, ν ≈ 0.3,
  apparent E 2.8 GPa that it fitted to two measurements) that gives ≈ 34,060 / f, 0.7% below
  34300. The site gives the inputs and a graph, not this constant; the arithmetic is mine.
  Iskunskap itself says measurements on different ice are needed before the
  relation can be trusted, and its E was tuned to fit, so this is a plausible
  model, not a validated one. The fitted `31400 / f` uses 4 drilled points from 3 Norwegian lakes, 6 kärnis
  clips with on-screen labels, and 1 gauge reading. Nearly all of it is clear ice. The literature puts the effective
  Young's modulus of field ice at about 2–4 GPa, which alone moves thickness by about ±10%. White or snow ice is
  expected to read too thin with a clear-ice model, but we have no labelled white-ice recording to say by how much.
- **Every threshold marked `GUESS` in `js/analyzer.js`** (onset 12 dB, SNR 15 dB,
  prominence 8 dB, agreement 40%, 4 s window). Tuned by eye on the samples. The peak choice (prominence + 0.7 × level)
  and the background subtraction were checked on the drilled Tromsø clips.
- **The load estimate**: see the table above for which parts are sourced and which are my interpretation.
- **The width check (210 Hz) and 50% agreement**, chosen on 9 stomp and skating recordings without measured thickness
  and checked against the labelled clips and drilled groups (25 of 25). A narrower noise hump (300–550 Hz) can still slip
  through now and then; one window in one of the 9 recordings still reads as steady 13 mm.
- **The confidence bar** is a heuristic (agreement × prominence × strike count × peak width),
  not a probability.

## Tuning with real recordings

Settings has "Save last 30 s of audio", which saves exactly what the app heard as a WAV. `node test/run-samples.mjs -v file.wav` replays it through the same analysis. Recordings of real strikes with drilled thickness, and of rooms or wind that cause false strikes, are what the thresholds most need.

## YouTube input

`js/youtube.js`, the YouTube option of the source picker (Live, File, YouTube; one Listen button). Where YouTube is unavailable the panel says why and lists alternatives. Paste a link, optionally a
start and end time (`90`, `1:30`, `1m30s`; a `?t=` in the link fills the start).

How it works: the video plays in YouTube's own embedded player (IFrame Player API)
inside the app, and the app captures this tab's sound with
`getDisplayMedia({ preferCurrentTab: true })`. Only audio heard while the player is
playing and its time is inside the range reaches the analyser. Strikes are listed
at their time in the video. Playback is real time: a 2-minute range takes 2 minutes.

**Chrome or Edge on a computer only** (decided 2026-11-29). Firefox can't share a tab's sound
([bug 1541425](https://bugzilla.mozilla.org/show_bug.cgi?id=1541425), open since 2019, "low priority for us at the moment"),
and no mobile browser, Chrome on Android included, has screen or tab capture. Tried and dropped: listening
through an audio input. Without a loopback device that means a phone mic hearing its own speaker; with the
sample clips high-passed at 500 Hz (my rough stand-in for a phone speaker), 22-60 mm still read about right
but 80 and 120 mm read 14-16 mm, because their tones (370, 277 Hz) were gone.

Why this route, and the options rejected:

| Option | Verdict |
| --- | --- |
| Fetch the audio stream in the page | Not possible: YouTube's media servers send no CORS headers, and YouTube's terms allow content only through its player. |
| Server or local `yt-dlp` step, then analyse the file | Fast and exact, any browser. But it downloads the content, which the YouTube Terms of Service forbid without permission, and a server would need hosting (and YouTube increasingly blocks datacenter IPs: my understanding, not verified). Still works by hand with the File source for videos you may download (your own, Creative Commons). |
| Embedded player + tab audio capture (chosen) | Static page, nothing downloaded or stored. Chrome/Edge desktop only, real time, the user must approve tab sharing. |

Limits and open points:

- **Browsers.** `preferCurrentTab` is Chromium-only (Chrome 94+, Edge 94+); Firefox and
  Safari don't support it, and no mobile browser does
  ([caniuse](https://caniuse.com/mdn-api_mediadevices_getdisplaymedia_prefercurrenttab_option)).
  `getDisplayMedia` must have a video track ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/MediaDevices/getDisplayMedia));
  the app stops it right away and keeps only audio. The panel is disabled on phones.
- **YouTube's API policies.** The [developer policies guide](https://developers.google.com/youtube/terms/developer-policies-guide)
  lists "Using YouTube's API to separate or isolate video or audio components from a video" as
  not allowed. Capturing the tab while the official player plays is not using the API
  to extract audio, the video stays visible and nothing is kept, but analysing the
  sound could still be read as isolating it. That reading is my interpretation, not
  settled. Fine for personal use in my view; check before publishing this widely.
- **Not stored.** For the same reason "Save last 30 s of audio" is turned off while a
  YouTube video is the source.
- **Ads, other sounds.** Anything the tab plays while the player reports "playing" and
  a time inside the range is analysed. What the player reports during an embedded ad is
  untested (YouTube was not reachable from the build machine), so an ad may be analysed.
- **Videos that block embedding** (player errors 101/150) cannot be used this way.
- **Accuracy vs. files.** In a headless test (fake player playing a sample clip, real tab
  capture), the 120 mm clip read the same as file analysis (122-127 mm per strike);
  on the short 22 mm clip 2 of 4 strikes read differently (304 and 94 mm instead of 23-24 mm),
  so tab audio is not bit-identical to decoding a file. Cause not investigated.
- `node test/browser-youtube.cjs clip.wav 4 7.5` runs that end-to-end test (headless
  Chromium with `--headless=new`; the old headless shell has no `getDisplayMedia`).

## Next steps

1. Collect field recordings with drilled thickness (and ice type, temperature,
   strike method, mic distance), then refit `js/calibration.js` and the thresholds.
2. Test on real phones, especially iOS Safari mic constraints.
3. Try the YouTube panel against real YouTube videos (ads, buffering, embed errors).
4. Media URLs via `createMediaElementSource`, for same-origin or CORS-enabled files.
