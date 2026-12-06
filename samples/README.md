# Samples

| File | Ice | Thickness | Source |
| --- | --- | --- | --- |
| `ice-thickness-sounds.mp3` | kärnis (clear ice) | 22–120 mm | Audio of https://www.youtube.com/watch?v=GL1VewYZyTE |
| `22.wav`, `35.wav`, `45.wav`, `60.wav`, `80.wav`, `120.wav` | kärnis (clear ice) | the file name, in mm | Clips cut from `ice-thickness-sounds.mp3` |
| `laser-gun-noises-from-slightly-frozen-lake.mp3` | lake ice | unknown | Audio of https://www.youtube.com/watch?v=UiCOiWRxI0I |

The fitted calibration in `js/calibration.js` (`(38578 / f)^(1/1.046)`) is a least-squares fit to the six labelled clips,
so they all come from one video on one kind of ice. They are used by `npm test` and `npm run samples`, and are not published on the site.

How the files above were labelled (checked 2026-11-29):

- `GL1VewYZyTE` is "Ice thickness sounds" by Krister Valtonen (uploaded 2018-11-04, 25 s). The description says only
  "Comparing sounds when hitting the ice with the skate on different ice thinknesses." The video opens with an
  "ISMANNASKAP / ICEMANSHIP" title and "Istjockleksljud – Ice thickness sounds". Each scene then carries a burned-in caption
  "Istjocklek: 2,2 cm" (about 0:06–0:08), "3,5 cm" (0:09), "4,5 cm" (0:10–0:11), "6,0 cm" (0:12–0:13), "8,0 cm" (0:14) and
  "12,0 cm" (0:15–0:16). After 0:16 the 12 cm scene continues with no caption. No measurement is shown on screen, and the
  video does not say how the values were obtained.
- Each value is a different scene, possibly on a different lake or day. The 2.2–4.5 cm and 12 cm scenes show dark,
  clear-looking ice. The 6.0 cm scene has a white frosted surface and the 8.0 cm scene is snow-dusted, so "kärnis" may not
  hold for those two clips. This is our reading of the frames, not a statement in the video.
- `UiCOiWRxI0I` is "Laser gun noises from slightly frozen lake" by Brice Center (2010-12-13): rocks thrown onto "a thin crust
  of ice" on a pond. No thickness is stated, so it is useful only as an unlabelled test.

In frames sampled every second, `UiCOiWRxI0I` shows no on-screen text or measurement.

## `romeyn2023/`: 349 labelled clips (CC0)

Cut from 17 of the FLAC files of the Romeyn 2023 dataset (section A below), https://doi.org/10.18710/C2ONEX, licence CC0 1.0.
Credit: Romeyn, Rowan, 2023, "Replication Data for Microphone recording of flexural waves for estimation of lake ice
thickness", DataverseNO.

- One clip per event in the dataset's `MergedEventTable.txt`: every hammer, jump and skating event that has a drilled
  thickness at the microphone. Each clip runs from the event's start time minus 0.3 s to its end time plus 0.3 s.
  The audio is mono, 44.1 kHz, 16-bit FLAC, downmixed from the 24-bit stereo original.
- The file name is `<lake>_<drilled mm at microphone>_<original file>_<source>_e<EventID>.flac`.
  `romeyn2023/manifest.csv` has, per clip: the original file; clip and event times; source type; microphone position
  (`ice` = resting on the ice, `land` = on the shore); drilled thickness at the microphone and at the source; water depth;
  air temperature; microphone height; the frequency the author measured; and the ice type from the dataset readme.
- Contents:

  | Lake | Drilled | Ice type | Mic on ice | Mic on land |
  | --- | --- | --- | --- | --- |
  | Langvannet | 220 mm | clear columnar | 55 hammer, 50 jump | 28 hammer, 19 jump |
  | Langvannet | 225 mm | clear columnar | 64 hammer, 65 jump | none |
  | Storvatnet | 180 mm | not described | 20 hammer, 20 skating | 7 hammer, 15 skating |
  | Kråkskarvatnet | 255 mm | layered, with water lenses | 6 hammer | none |

  The Storvatnet and Kråkskarvatnet hammer events are 8–10 s windows that hold several strikes each.
- Icequakes are left out because their source position is unknown. The original FLAC files (about 300 MB for 17 files)
  are not committed.
- Before the analyser fix of 2026-11-29, the app read these clips far too thin: about 400 Hz for hammer strikes and
  about 2 kHz for jumps, against the author's about 130 Hz. Since the fix, 24 of 25 clip groups read within 10% of the
  author's frequency (25 of 25 since 2026-12-06). See [docs/calibration](../docs/calibration/README.md).

## `field-2026-11-29/`: phone recordings while skating (thickness 35–60 mm, not measured)

Recorded by Jasper on 2026-11-29 between 11:26 and 12:19 with the app's "Save last 30 s" on a phone, while skating,
sometimes in a waterproof cover. Seven are of him stomping the ice; one is of another skater nearby and one of his own
skating (named so in the file name). Clear ice, at times with a very thin layer of snow. The ice was 3.5–6 cm thick by estimate; nothing was measured or drilled, so the label is a range, not ground truth. Which files were made
in the cover is not recorded. Converted from the saved 48 kHz mono WAV to FLAC without other
changes. `manifest.csv` has one row per file; the columns below summarise it.

| File | Ice tone (~600 Hz) | Main noise | App before / after the width check |
| --- | --- | --- | --- |
| `…T11-26-11…` | weak | bursts with a 2.6 kHz hump, a voice-like harmonic sweep | none / none |
| `…T11-27-24…` | weak | bursts with a 2.0–2.6 kHz hump, a 164 Hz hum | 6 steady at ~2.5 kHz / 1 at 2.6 kHz |
| `…T11-28-17…` | not found | bursts with a 2.1–2.2 kHz hump | 4 steady at ~2.1 kHz / none |
| `…T11-28-56…` | weak | bursts with a 2.1–2.2 kHz hump | none / none |
| `…T11-51-55…` | weak | dense bursts, 2.5 kHz hump | 4 steady at ~2.5 kHz / none |
| `…T11-52-59…` | clear | sharp clicks, quietest file | 7 steady at ~2.2 kHz / none |
| `…T12-03-09…` | moderate | regular sharp clicks every ~0.45 s | 17 steady at ~2.1 kHz / none |
| `…T12-18-17…_other-skater` | strong: "laser" sweeps that settle on 592–604 Hz | steady background | 15 steady at 592 Hz / 10 at 592 Hz |
| `…T12-19-51…_own-skating` | moderate | bursts with a 2.1–2.2 kHz hump | none / none |

How the ice tone was found: a spectrogram of each file, each frame whitened against its ±20% frequency neighbourhood,
keeping only lines that last at least two frames (~170 ms), counted over the whole file. A narrow, stable line at
590–640 Hz shows up in 8 of 9 files; with the default `34300 / f` that is 54–58 mm, with `31400 / f` 49–53 mm, both inside
the 35–60 mm estimate. That is consistent, not a check: the thickness was not measured.

What the "steady" readings at 2.0–2.6 kHz were: the bursts of stomping and skating (heel or blade on the ice, phone moving) are broadband with a
hump 200–1000 Hz wide that wanders by about ±5% from burst to burst. They repeat with every stomp, so they agreed with each
other and passed the old checks, giving readings of 14–17 mm on ice that was 35–60 mm. The app now requires the reading's
peak to be narrower than 210 Hz at −6 dB, and half of the strikes to agree instead of 40% (`js/analyzer.js`,
`test/analyzer.test.mjs`). One window at 1.7 s in `…T11-27-24…` (2.6 kHz, a 64 Hz-wide peak, 4 of 6 strikes agreeing)
still reads as steady.

Not yet read: the ~600 Hz ring after each stomp. Tried on 2026-12-06: whitened spectra of the 0.4–0.5 s after each stomp,
summed over the last 4 s, with and without leaving out frames that overlap the next stomp, and with and without removing
lines that are there all the time. Depending on those choices, 3 to 5 of the 9 files read ~600 Hz and the rest 1.6–2.4 kHz,
with no setting good on all. Not in the app. Recordings with a measured thickness and clearly marked stomps would show
whether a better reader exists.

## `external/`: clips from YouTube and Freesound (not openly licensed)

Committed at Jasper's request (2026-11-29). These are copyrighted: standard YouTube licence, and a Freesound upload whose
uploader forbids redistribution. They are not deployed to the site; the Pages workflow copies only the app files.
YouTube audio was fetched with yt-dlp 2026.11.23 (best audio stream, Opus) and cut without re-encoding.

| File | Label | Ice type | How labelled | Grade |
| --- | --- | --- | --- | --- |
| `natgeo_45mm_v3O9vNi-dkA_0050-0090_gauge-scene.opus` | 45 mm | black ice, 2–2.5 days old | Gauge reading on camera at about 1:20 ("Forty...five millimeters") | B |
| `natgeo_45mm_v3O9vNi-dkA_0000-0252_full.opus` | 45 mm at one spot | as above | Whole video without the outro; skating scenes from several places on the lake | B− |
| `hiidenvesi_78mm-caption_…_0142-0158_a1-440Hz.opus` | 78 mm (caption) | not stated; recorded 29 March | Caption "a1 = 440 Hz = 7,8 cm jäätä", 1:42–1:58 | C, probably derived from pitch |
| `hiidenvesi_70mm-caption_…_0219-0228_b1-466Hz.opus` | 70 mm (caption) | as above | Caption "b1 = 466 Hz = 7,0 cm", 2:19–2:28 | C |
| `hiidenvesi_68mm-caption_…_0236-0241_h1-493Hz.opus` | 68 mm (caption) | as above | Caption "h1 = 493 Hz = 6,8 cm", 2:36–2:41 | C |
| `hiidenvesi_66mm-caption_…_0245-0250_c2-523Hz.opus` | 66 mm (caption) | as above | Caption "c2 = 523 Hz = 6,6 cm", 2:45–2:50 | C |
| `klankbeeld_60-80mm-approx_freesound378200.mp3` | "about 6-8cm" | natural ice on a small lake, type not stated | Uploader's description; whole 3:42 recording (Freesound HQ preview MP3, not the original WAV) | C |

The caption windows were found by scanning the frames every second for caption text. The Hiidenvesi clips are group
skating, not single strikes. The kärnis clips and the laser-gun recording at the top of this file were already in the
repository and were not downloaded again.

## Ice type and the sound-to-thickness relationship

The literature on this, and the effective stiffness implied by our own data, is in
[docs/calibration](../docs/calibration/README.md#ice-type-and-the-relation-what-the-literature-says).

Why it matters, in theory: the coincidence frequency of a thin plate is f_c = (c² / 2π h) · √(12 ρ (1 − ν²) / E), where
c is the speed of sound in air. This is the standard result for bending waves in a plate. Iskunskap's model is this formula, and Lundmark's paper is
built on the same infinite-plate coincidence idea. So the constant in `k / f` scales as √(ρ / E). Halving the effective Young's modulus E raises f · h by √2, about
41%; that is our arithmetic. The Romeyn dataset description says the ice's Young's modulus is constrained by "physical
observation of ice type or drilled thickness", so its author also treats ice type as a factor.

What changes with ice type. These points are our interpretation; none of these sources quantifies them:

- **Clear (black, columnar) ice versus white or snow ice:** white ice has air bubbles, which lowers both E and ρ. Its E
  is generally reported as lower (we have not sourced a figure), which would shift its tone relative to clear ice of the same thickness. We have no
  labelled white-ice recording to measure the size of that shift.
- **Layered ice** (a thin crust over water lenses, as at Kråkskarvatnet, or snow ice on top of clear ice): the stiffest
  continuous layer dominates the bending, so a drill-through thickness can overstate the "acoustic" thickness.
- **Temperature and age:** the Iskunskap model tunes E to fit, and Lundmark notes that spring ice behaves differently. The
  Hiidenvesi recording is from 29 March.
- **Water underneath:** Iskunskap notes that water loading raises f_c. Langvannet hole 1 had only 10 cm of water under the
  ice, against 176–278 cm at holes 2–6; the depths are in the manifest.

Ice type per source:

| Source | Ice type | Source of that statement |
| --- | --- | --- |
| Kärnis clips (`GL1VewYZyTE`) | 2.2–4.5 cm and 12 cm scenes look like clear ice; the 6.0 cm scene has a frosted surface and the 8.0 cm scene is snow-dusted | our reading of the frames |
| Langvannet | "Clear columnar ice with closed cracks every few meters" | dataset readme |
| Storvatnet | not described | — |
| Kråkskarvatnet | "Thin layer of ice (~1 cm) over lenses of water over ~24-26cm columnar basal accumulated ice" | dataset readme |
| National Geographic | black ice, "two-, 2.5-day-old ice" | NatGeo article, PBS |
| Hiidenvesi | not stated (late March) | video description |
| Klankbeeld | natural ice on a small lake | Freesound description |
| Lundmark 2001 | "hard, black ice" | paper |

## How the YouTube clips were checked

For each YouTube clip we read the title and description, and stepped through frames in a browser: every 1–7 s, then
every 1–3 s around any caption. We read burned-in captions and looked for on-screen measurements. YouTube captions were
not used: the only track found, on the National Geographic video, came back empty. We did not analyse the audio of any
clip, so none of the labels below has been checked against the pitch actually heard. Short captions shown for less than
the sampling interval could have been missed.

## External labelled recordings

Recordings found elsewhere that have a stated ice thickness. Clips cut from them are in `romeyn2023/` and `external/`
(above); the full originals are not committed.

Reliability grades are our judgement, not the sources' own claims:

- **A**: thickness drilled at a known spot, the recording and strikes are documented per file with timestamps, open licence.
- **B**: thickness measured (for example with a caliper) and shown or stated, but only one value and no per-strike timing.
- **C**: thickness stated by the uploader as an approximation, method unknown.

### A. Romeyn 2023, three lakes near Tromsø (DataverseNO, CC0)

- Dataset: Romeyn, R. (2023), "Replication Data for Microphone recording of flexural waves for estimation of lake ice
  thickness", DataverseNO, https://doi.org/10.18710/C2ONEX. Licence CC0 1.0 (public domain dedication), stated in the
  dataset's `00_README.txt`.
- Paper: Romeyn, R. & Hanssen, A. (2023), "Microphone recording of flexural waves for estimation of lake ice thickness",
  Cold Regions Science and Technology 211, 103875, https://doi.org/10.1016/j.coldregions.2023.103875 (open access according
  to the dataset README; we have not read the paper itself).
- Recorder: Olympus LS-P4, mostly resting on the ice (5–10 cm above it), some takes handheld at 130 cm or on land.
  60 FLAC files.
- Labelling: thickness was drilled at each microphone position and written in per-lake readme files with GPS coordinates.
  `MergedEventTable.txt` lists 935 events, each with file name, start and end time in seconds, source type (hammer, jump,
  skating, tapping with a skate, icequake), drilled thickness at microphone and source, water depth, air temperature, and
  the air-coupled flexural wave frequency the author measured. The dataset says its acoustic estimates are "typically
  within 5-10%" of the drilled thickness.

| Lake, date | Ice (per the dataset readme) | Drilled | Strikes | Median measured frequency |
| --- | --- | --- | --- | --- |
| [Langvannet](https://doi.org/10.18710/C2ONEX), Tromsøya, 2022-11-23, −12 °C | "Clear columnar ice with closed cracks every few meters" | 22–22.5 cm at 6 holes, water 10–278 cm | 147 hammer, 134 jumps in files `221122_0081`–`0088` | hammer 127.5–132.6 Hz, jumps 128.9–131.9 Hz (by hole pair) |
| [Storvatnet](https://doi.org/10.18710/C2ONEX), Tromvik, 2022-11-28, −3 to −4 °C | not described | 18 cm at 3 holes (location 1) | 27 hammer, 35 skating in `221128_0120`–`0127`, plus icequakes | hammer 164.3 Hz, skating 164.3 Hz, icequakes 163.3 Hz |
| [Kråkskarvatnet](https://doi.org/10.18710/C2ONEX), Kvaløya, 2022-12-02, −2 to −4.5 °C | "Thin layer of ice (~1 cm) over lenses of water over ~24-26cm columnar basal accumulated ice" | 24.5 and 25.5 cm | only 6 hammer strikes (`221202_0162`), mostly icequakes | 130.7 Hz (hammer), about 131 Hz (icequakes) |

Notes, which are our reading of the event table rather than statements by the author:

- The best files to start with are Langvannet `221122_0083`–`0087` (microphone on the ice at a drilled hole, hammer
  strikes and jumps at other drilled holes) and Storvatnet `221128_0121`–`0124` (hammer strikes, 18 cm). The event table
  gives the time of each strike, for example Langvannet `221122_0085.flac` hammer at 44.3–44.9 s, 129.5 Hz, on 22.5 cm ice.
- Storvatnet files `221128_0128`–`0140` were recorded at other spots with "thinner ice near shoreline" and have no drilled
  thickness. Most of their events are at 255–282 Hz and must not be labelled 18 cm.
- Kråkskarvatnet is layered ice over water lenses, so its single drilled number is a weaker label than Langvannet's.
- This ice is 18–25 cm, thicker than our own clips (22–120 mm), and the frequencies sit at 115–180 Hz, which is inside the
  analyser's default `fMin` of 100 Hz. Applying our two calibrations to the medians: at Langvannet (about 130 Hz, 22 cm)
  `34300 / f` gives about 263 mm and the fitted calibration about 231 mm; at Storvatnet (164 Hz, 18 cm) they give about 209
  and 185 mm. So on this ice `34300 / f` reads 16–20% high and the fitted curve 3–5% high. Arctic lake ice may differ in
  stiffness from Swedish kärnis, so this is one data set, not proof that either constant is wrong.
- Romeyn's method uses a frequency-thickness model with elastic constants, not a single constant, so the `f × h` products
  here (about 28,600–29,600 Hz·mm for Langvannet and Storvatnet) are our arithmetic, not his.

### B. National Geographic, Lissma Kvarnsjö near Stockholm, 45 mm (YouTube)

- Video: "Hear the Otherworldly Sounds of Skating on Thin Ice | National Geographic",
  https://www.youtube.com/watch?v=v3O9vNi-dkA (2018-02-09, 3:07), skater Mårten Ajne. Standard YouTube licence.
- Label: the article https://www.nationalgeographic.com/adventure/article/skating-thin-black-ice-creates-sound-nordic-spd
  says Henrik Trygg "filmed Ajne skating on 45-millimeter-thick ice on Lissma Kvarnsjö".
- On screen (checked frame by frame): from about 0:54 to 1:18 a small hole is made with an ice pick and a white hook-style
  gauge is lowered through it. At about 1:20 a burned-in subtitle reads "Forty...five millimeters." At about 1:26 the
  subtitle reads "Same as before ... still more than enough", which suggests an earlier measurement that is not shown.
  So the 45 mm is measured, at one spot, at that moment.
- Ice: black ice. PBS NewsHour's piece on the same skaters quotes Trygg calling it "two-, 2.5-day-old ice".
- Sounds: skating, not deliberate strikes, so there is no single onset to analyse.
- Independent check: Romeyn et al. (2021), https://doi.org/10.5194/tc-15-2939-2021, read about 725 Hz from this clip and
  estimated about 4.3 cm with their model. `34300 / 725` gives 47 mm and the fitted calibration 45 mm.
- Weakness: one value for the whole video. The skating scenes are cut from several places on the lake (wide shots, aerial
  shots and shoreline), and it is not shown which of them are near the measured hole. The article
  also says "Five centimeters [2 inches] is often the limit", which is a general rule, not this ice.

### C. Klankbeeld on Freesound, Kloosterwiel near Zaltbommel (NL), 6–8 cm

- Recording: "winter-fun ice-skating natural NL 170122_1081.wav", https://freesound.org/people/klankbeeld/sounds/378200
  (recorded 2017-01-22, 3:42). Licence CC BY 4.0, but the uploader adds conditions on the page, including no
  redistribution of the raw file, so we have not copied it.
- Label: the description says "The ice is about 6-8cm (2-3 inches) thick". No method is given.
- Sounds: recreational skating on a small lake, with crowd noise. Useful as a real-world test, weak as a calibration point.

### C. Jouni Kenttämies, Hiidenvesi (Finland), 6.6–7.8 cm, labels probably derived from pitch

- Video: "Jää laulaa Hiidenvedellä", https://www.youtube.com/watch?v=biDStDeFI8k (uploaded 2014-07-03, 2:56). The
  description gives the date 29.3.2014 and the place "Hiidenvesi, Papinsaaren jälkeen kohti Veikkolansalmea", and says the
  effect of ice thickness on pitch is shown "kohdasta 1´30 alkaen" (from 1:30).
- On screen (checked frame by frame), burned-in captions:
  "Taajuus a1 = 440 Hz = 7,8 cm jäätä" (1:42–1:57), "b1 = 466 Hz = 7,0 cm" (2:19–2:27),
  "h1 = 493 Hz = 6,8 cm" (2:36–2:40) and "c2 = 523 Hz = 6,6 cm" (2:45–2:49). These times come from scanning the frames
  every second for caption text. "Taajuus" means frequency and "jäätä"
  means "of ice". The frequencies are musical note names (a1, b1, h1, c2).
- No drilling or measuring is shown, and the captions don't say how the thickness was obtained. Our reading: the note names
  and the exact Lundmark pair (440 Hz at 78 mm) suggest the thickness was computed from the heard pitch, not measured.
  b1 and h1 don't fit `34300 / f` (it gives 74 and 70 mm), so the conversion used is unknown. Using these labels to
  calibrate would risk being circular.
- Sounds: group skating, not single strikes. Standard YouTube licence.

### Reference values without a published recording

Lundmark, G. (2001), "Skating on thin ice - And the acoustics of infinite plates", Inter-Noise 2001, The Hague,
https://silentlistening.wordpress.com/wp-content/uploads/2010/01/skating-on-ice.pdf. Strikes with an axe on "hard, black
ice", recorded on MiniDisc. It gives two pairs, 440 Hz at 78 mm and 660 Hz at 52 mm, and calls its results preliminary.
It does not say how the thickness was measured, and we found no link to its recordings. Both pairs match `34300 / f`
exactly, so this is very likely where the constant comes from (our inference).

### Looked at and not used

| Source | Why not |
| --- | --- |
| PBS NewsHour, "When an adventurous skater bends thin ice, this frozen lake sings" (https://www.youtube.com/watch?v=oUTrA8M6f40) | Re-uses the National Geographic footage, including the gauge shot at about 1:12–1:21, but with no subtitle; the narration says "less than two inches thick". Use the National Geographic video instead |
| Peter Korfker, "The magnificent sound of thin ice" (https://www.youtube.com/watch?v=MFLNYaIQdKk) | The description only says black ice "can be as thin as 1-2 inches". No caption or measurement in frames sampled every 7 s over 1:54 |
| SVT Örebro, Dammsjön-Ämten (https://www.svt.se/nyheter/lokalt/orebro/har-smaller-isen-som-pistolskott-isexperten-is-ar-farskvara) and Yle (https://yle.fi/a/74-20062587) | Recordings with no thickness |
| Romeyn et al. 2021, Van Mijenfjorden sea ice (https://doi.org/10.5194/tc-15-2939-2021) | Drilled 20–80 cm, but geophones and explosive sources on sea ice, data only on request |
| Wetter et al., EGU23-10127, Lake St. Moritz (https://doi.org/10.5194/egusphere-egu23-10127) | Microphones and hammer strikes, but no thickness values or data published |
| NOAA student report "Acoustic Measurements of Ice Thickness" (https://repository.library.noaa.gov/view/noaa/46268) | 200 kHz echosounder in a lab tank, not strike sounds |
