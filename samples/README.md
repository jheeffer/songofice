# Samples

| File | Ice | Thickness | Source |
| --- | --- | --- | --- |
| `ice-thickness-sounds.mp3` | kärnis (clear ice) | 22–120 mm | Audio of https://www.youtube.com/watch?v=GL1VewYZyTE |
| `22.wav`, `35.wav`, `45.wav`, `60.wav`, `80.wav`, `120.wav` | kärnis (clear ice) | the file name, in mm | Clips cut from `ice-thickness-sounds.mp3` |
| `laser-gun-noises-from-slightly-frozen-lake.mp3` | lake ice | unknown | Audio of https://www.youtube.com/watch?v=UiCOiWRxI0I |

The fitted calibration in `js/calibration.js` (`(38578 / f)^(1/1.046)`) is a least-squares fit to the six labelled clips,
so they all come from one video on one kind of ice. They are used by `npm test` and `npm run samples`, and are offered in the app under File → "Try an example".
