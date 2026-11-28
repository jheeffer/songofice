# Song of Ice app (v0.1, experimental)

Estimates ice thickness from the sound of a strike on the ice, from the live
microphone or from an audio/video file. Installable web app (PWA), no build step.

> **Not a safety device.** The thickness model is fitted to one recording and has
> never been checked against drilled measurements. See "What is a guess" below.

## Run it

```sh
cd app
npm start            # = python3 -m http.server 8123, any static server works
# open http://localhost:8123
```

The microphone needs a secure origin: `localhost`, or HTTPS when opened from a
phone. Any static HTTPS host works (GitHub Pages, Netlify, ...). Once loaded the
app works offline and can be installed ("Add to Home Screen" / "Install app").

Tests:

```sh
npm test             # unit tests: synthetic strikes, noise, knocks, sample clips (needs ffmpeg)
npm run samples      # per-file readings for everything in ../samples   (-v for the timeline)
node test/browser-mic.cjs some.wav   # headless Chromium, the wav played as the microphone
```

## Why a PWA (and not Flutter)

- The prototype is already Web Audio. A PWA keeps that and runs on Android,
  iOS, Windows, macOS and Linux from one codebase with nothing to install.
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
         -> Welch spectrum of the strike, most locally prominent peak in 100-3000 Hz
       ReadingAggregator: sum normalised spectra of strikes from the last 4 s
         -> most prominent peak = the reading
         -> "steady" only with >= 3 strikes, >= 8 dB prominence, >= 40% of strikes agreeing (within 8%)
  -> thickness = (A / f)^(1/b)                         js/calibration.js
```

Why several strikes: on the sample clips only about 60% of single strikes put
their strongest peak on the ice's tone; the rest land on the impact thump, a
click or a harmonic. The tone is what repeats between strikes, so summing the
spectra of a few strikes finds it reliably. A single strike is shown as
provisional.

The mic runs through an `AudioWorkletNode` (`js/capture-worklet.js`) into the
same `IceSession` a file uses, so mic and file readings are directly comparable.

## Changes from the prototype (`../index.html`)

| Prototype | Now |
| --- | --- |
| `ScriptProcessorNode` (deprecated) | `AudioWorklet` |
| Default `getUserMedia`: echo cancellation, noise suppression, auto gain on | All three requested off; applied values shown |
| Mic routed to the speakers (feedback risk) | Muted; nothing is played |
| Running mean of every pitch frame | Strike detection, per-strike SNR gate, multi-strike agreement, confidence |
| Pitches under 170 Hz dropped (caps at ~200 mm) | 100-3000 Hz, adjustable (~13-330 mm) |
| Labelled "cm", value was mm | mm |
| `34300 / f` | Same `34300 / f` by default; a power-law fit `(38578 / f)^(1/1.046)` is selectable in Settings |
| Load estimate `6 * t_cm^2` kg | "Will it hold?": k·h² with sourced k and minimum thicknesses, see below |
| aubiojs from unpkg, unpinned | No dependencies |

## "Will it hold?" (load estimate)

`js/load.js`. Capacity = k × h² (kg, cm), Gold's formula. A skater picks plain-language options and these choose k and a minimum thickness:

| Setting | Effect | Source |
| --- | --- | --- |
| Risk: cautious (default) / accepting some risk / high risk | lake k = 4 / 6 / 7; clear-ice minimum 10 / 5 / 4 cm; white-ice minimum 20 / 7 / 6 cm | Cautious: as below. k = 6: Trans Mountain "3.5 to 6 depending on overall risk tolerance". k = 7: top of "the range is from 3.5 to 7" in recent guidelines (NRC review p. 10-11). Higher values exist (CRREL 10; the Storsjöns Långfärdsskridskoklubb example works out to 10) but are not used. 5 cm: Syke. 4 cm: Storsjön. White-ice and river values at higher risk: my interpretation (scaled from cautious) |
| Lake / river | k = 4 / 3.5; minimum 10 / 11.5 cm (cautious) | Trans Mountain Ice Assessment & Safety Guideline (2025) p. 6, 8; k = 4 for a skater also in Iskunskap |
| Clear ice / white ice / not sure / spring ice | strength × 1 / 0.5 / 0.5 / no estimate; minimum 10 / 20 / 20 cm | Half strength: Syke (vesi.fi), NRC review (Barrette 2015). 10 and 20 cm: Swedish Lifesaving Society as quoted by Sportlabbet (secondhand). Spring ice: Syke |

The main result is the capacity k·h² in kg. Next to it a Yes / No icon compares it with your weight (Settings); "Yes, but" when the formula says yes but the ice is under the minimum thickness for that ice and risk level. Applicable warnings sit behind a warning icon. It never says "safe"; Sources disagree a lot on minimums (Syke says 5 cm clear ice for one person walking; the Swedish Lifesaving Society 10 cm); the defaults take the stricter value. Note that the minimums usually decide the outcome for one person, not k·h².

## Results on the bundled samples

| File | Label | Default (34300 / f) | Fitted power law | Tone |
| --- | --- | --- | --- | --- |
| 22.wav | 22 mm | 24 mm | 23 mm | 1456 Hz |
| 35.wav | 35 mm | 36 mm | 34 mm | 965 Hz |
| 45.wav | 45 mm | 50 mm | 47 mm | 682 Hz |
| 60.wav | 60 mm | 65 mm | 60 mm | 529 Hz |
| 80.wav | 80 mm | 93 mm | 85 mm | 369 Hz |
| 120.wav | 120 mm | 124 mm | 112 mm | 277 Hz |
| laser-gun-noises... | none | 55 mm | 51 mm | 627 Hz |

All readings are "steady". The default reads 3-16% high on these clips.

**This is not validation.** The calibration was fitted on these same six clips,
so its column only shows the detector finds the same peaks that went into the
fit. The prototype's 34300 was most likely set from the 22 mm clip alone.

## What is a guess

- **The calibration.** `34300 / f` (default) matches the 22 mm clip; the
  alternative `f = 38578 * t^-1.046` is a least-squares fit to six
  clips cut from one recording (`samples/ice-thickness-sounds.mp3`). Unknown:
  where it was recorded, ice type, temperature, how the ice was struck, how far
  the mic was from the strike. I don't have a verified physical model linking
  this tone to thickness; the relation here is purely empirical.
- **Every threshold marked `GUESS` in `js/analyzer.js`** (onset 12 dB, SNR 15 dB,
  prominence 8 dB, agreement 40%, 4 s window). Tuned by eye on the samples, not
  on field data.
- **The load estimate**: see the table above for which parts are sourced and which are my interpretation.
- **The confidence bar** is a heuristic (agreement × prominence × strike count),
  not a probability.

## Tuning with real recordings

Settings has "Save last 30 s of audio", which saves exactly what the app heard as a WAV. `node test/run-samples.mjs -v file.wav` replays it through the same analysis. Recordings of real strikes with drilled thickness, and of rooms or wind that cause false strikes, are what the thresholds most need.

## YouTube input

`js/youtube.js`, the "YouTube video" part of the "Analyse a recording" panel (which also holds file analysis). Paste a link, optionally a
start and end time (`90`, `1:30`, `1m30s`; a `?t=` in the link fills the start).

How it works: the video plays in YouTube's own embedded player (IFrame Player API)
inside the app, and the app captures this tab's sound with
`getDisplayMedia({ preferCurrentTab: true })`. Only audio heard while the player is
playing and its time is inside the range reaches the analyser. Strikes are listed
at their time in the video. Playback is real time: a 2-minute range takes 2 minutes.

**Firefox and Safari** can't share a tab's sound (Firefox: [bug 1541425](https://bugzilla.mozilla.org/show_bug.cgi?id=1541425),
open since 2019, P3, "low priority for us at the moment"; no pref enables it as far as I found).
There, "Hear the video through" offers audio inputs instead: the player plays as usual and the
app records an input with `getUserMedia` (echo cancellation, noise suppression and auto gain
requested off, since echo cancellation would remove exactly the page's own sound). Useful inputs:

- a loopback input carrying what the computer plays: "Stereo Mix" on Windows (only with sound
  cards whose driver offers it; disabled by default), [VB-CABLE](https://vb-audio.com/Cable/) (Windows, macOS) or
  BlackHole (macOS). Close to tab capture in quality, but also hears other sounds the computer plays.
- a microphone near the speakers: works with no setup, but speaker and mic colour the sound and
  the room is heard too. How much that shifts readings is untested.

Chrome and Edge get both choices; "This tab" is the default there.

Why this route, and the options rejected:

| Option | Verdict |
| --- | --- |
| Fetch the audio stream in the page | Not possible: YouTube's media servers send no CORS headers, and YouTube's terms allow content only through its player. |
| Server or local `yt-dlp` step, then analyse the file | Fast and exact, any browser. But it downloads the content, which the YouTube Terms of Service forbid without permission, and a server would need hosting (and YouTube increasingly blocks datacenter IPs: my understanding, not verified). Still works by hand with "Analyse a recording" > "Choose file" for videos you may download (your own, Creative Commons). |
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
- The input route was tested in headless Chromium with a fake input playing the clip (same readings as above).
  **Not tested in Firefox itself** (no Firefox on the build machine).
- `[CAPTURE=input:] node test/browser-youtube.cjs clip.wav 4 7.5` runs that end-to-end test (headless
  Chromium with `--headless=new`; the old headless shell has no `getDisplayMedia`).

## Next steps

1. Collect field recordings with drilled thickness (and ice type, temperature,
   strike method, mic distance), then refit `js/calibration.js` and the thresholds.
2. Test on real phones, especially iOS Safari mic constraints.
3. Try the YouTube panel against real YouTube videos (ads, buffering, embed errors).
4. Media URLs via `createMediaElementSource`, for same-origin or CORS-enabled files.
