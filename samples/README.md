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
  "Comparing sounds when hitting the ice with the skate on different ice thinknesses." The thickness per strike is shown in
  the video; the video does not say how it was measured.
- `UiCOiWRxI0I` is "Laser gun noises from slightly frozen lake" by Brice Center (2010-12-13): rocks thrown onto "a thin crust
  of ice" on a pond. No thickness is stated, so it is useful only as an unlabelled test.

## External labelled recordings

Recordings found elsewhere that have a stated ice thickness. None of these files are in this repository. Only the first
source has a licence that allows copying, and its files are large (2–46 MB each), so it is linked rather than committed.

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
  https://www.youtube.com/watch?v=v3O9vNi-dkA (2018-02-09, 3:07), skater Mårten Ajne. Standard YouTube licence; do not
  download it.
- Label: the article https://www.nationalgeographic.com/adventure/article/skating-thin-black-ice-creates-sound-nordic-spd
  says Henrik Trygg "filmed Ajne skating on 45-millimeter-thick ice on Lissma Kvarnsjö". Kottke's write-up of the video
  (https://kottke.org/18/02/the-wonderful-sounds-of-black-ice-skating) says Ajne measures the ice with a caliper in the
  video. We have not found the timestamp of that measurement.
- Ice: black ice. PBS NewsHour's piece on the same skaters quotes Trygg calling it "two-, 2.5-day-old ice".
- Sounds: skating, not deliberate strikes, so there is no single onset to analyse.
- Independent check: Romeyn et al. (2021), https://doi.org/10.5194/tc-15-2939-2021, read about 725 Hz from this clip and
  estimated about 4.3 cm with their model. `34300 / 725` gives 47 mm and the fitted calibration 45 mm.
- Weakness: one value for the whole video, and the article does not say where on the lake it was measured. The article
  also says "Five centimeters [2 inches] is often the limit", which is a general rule, not this ice.

### C. Klankbeeld on Freesound, Kloosterwiel near Zaltbommel (NL), 6–8 cm

- Recording: "winter-fun ice-skating natural NL 170122_1081.wav", https://freesound.org/people/klankbeeld/sounds/378200
  (recorded 2017-01-22, 3:42). Licence CC BY 4.0, but the uploader adds conditions on the page, including no
  redistribution of the raw file, so we have not copied it.
- Label: the description says "The ice is about 6-8cm (2-3 inches) thick". No method is given.
- Sounds: recreational skating on a small lake, with crowd noise. Useful as a real-world test, weak as a calibration point.

### Reference values without a published recording

Lundmark, G. (2001), "Skating on thin ice - And the acoustics of infinite plates", Inter-Noise 2001, The Hague,
https://silentlistening.wordpress.com/wp-content/uploads/2010/01/skating-on-ice.pdf. Strikes with an axe on "hard, black
ice", recorded on MiniDisc. It gives two pairs, 440 Hz at 78 mm and 660 Hz at 52 mm, and calls its results preliminary.
It does not say how the thickness was measured, and we found no link to its recordings. Both pairs match `34300 / f`
exactly, so this is very likely where the constant comes from (our inference).

### Looked at and not used

| Source | Why not |
| --- | --- |
| PBS NewsHour, "When an adventurous skater bends thin ice, this frozen lake sings" (https://www.pbs.org/newshour/show/when-an-adventurous-skater-bends-thin-ice-this-frozen-lake-sings) | Only "less than two inches thick" |
| Peter Korfker, "The magnificent sound of thin ice" (https://www.youtube.com/watch?v=MFLNYaIQdKk) | Only says black ice "can be as thin as 1-2 inches", not a value for this ice |
| Jouni Kenttämies, "Jää laulaa Hiidenvedellä" (https://www.youtube.com/watch?v=biDStDeFI8k) | Shows pitch changing with thickness from 1:30, but gives no values |
| SVT Örebro, Dammsjön-Ämten (https://www.svt.se/nyheter/lokalt/orebro/har-smaller-isen-som-pistolskott-isexperten-is-ar-farskvara) and Yle (https://yle.fi/a/74-20062587) | Recordings with no thickness |
| Romeyn et al. 2021, Van Mijenfjorden sea ice (https://doi.org/10.5194/tc-15-2939-2021) | Drilled 20–80 cm, but geophones and explosive sources on sea ice, data only on request |
| Wetter et al., EGU23-10127, Lake St. Moritz (https://doi.org/10.5194/egusphere-egu23-10127) | Microphones and hammer strikes, but no thickness values or data published |
| NOAA student report "Acoustic Measurements of Ice Thickness" (https://repository.library.noaa.gov/view/noaa/46268) | 200 kHz echosounder in a lab tank, not strike sounds |
