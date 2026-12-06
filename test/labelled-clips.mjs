// Runs the app's analysis over every labelled clip in samples/ and writes
// docs/calibration/readings.json, the input for docs/calibration/fit.py.
// Usage: node test/labelled-clips.mjs   (needs ffmpeg on PATH; takes a few minutes)
//
// Romeyn clips are short single events, while the app needs several strikes for
// a reading. So the clips of one group (same original file, source type and
// microphone position, hence the same drilled thickness) are played back to back,
// the way strikes arrive in the field, and the group's value is the median of
// its steady readings. Per-event agreement with the author's frequency is also reported.
import { decode, analyze, samplesDir } from "./run-samples.mjs";
import fs from "node:fs";
import path from "node:path";

const median = (a) => { a = a.filter(Number.isFinite).sort((x, y) => x - y); return a.length ? a[a.length >> 1] : null; };
function readings(pcm) {
  const { events, readings } = analyze(pcm);
  // "Tone not repeated yet" only delays the steady flag in the app; for calibration such a reading counts.
  const steady = readings.filter((r) => r.steady || (r.reasons.length === 1 && r.reasons[0] === "tone not repeated yet")).map((r) => r.frequency);
  return { events, steadyCount: steady.length, frequency: median(steady), anyFrequency: median(readings.map((r) => r.frequency)) };
}
const concat = (parts) => { const n = parts.reduce((a, p) => a + p.length, 0), out = new Float32Array(n); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; } return out; };

const out = { generated: new Date().toISOString().slice(0, 10), points: [] };

// Romeyn 2023 (drilled).
const rdir = path.join(samplesDir, "romeyn2023");
const lines = fs.readFileSync(path.join(rdir, "manifest.csv"), "utf8").trim().split("\n");
const head = lines[0].split(",");
const rows = lines.slice(1).map((l) => Object.fromEntries(l.split(",").map((v, i) => [head[i], v])));
const groups = {};
for (const r of rows) (groups[`${r.source_file}|${r.source_type}|${r.mic_position}|${r.drilled_mm_at_mic}`] ??= []).push(r);
let evOk = 0, evN = 0;
for (const [key, g] of Object.entries(groups)) {
  const pcms = g.map((r) => decode(path.join(rdir, r.file)));
  // per-event agreement, clip by clip
  g.forEach((r, i) => {
    const { events } = analyze(pcms[i]);
    for (const e of events.filter((e) => e.accepted)) { evN++; if (Math.abs(e.frequency / +r.author_frequency_hz - 1) < 0.1) evOk++; }
  });
  const res = readings(concat(pcms));
  const [file, source, mic, mm] = key.split("|");
  out.points.push({ set: "romeyn2023", lake: g[0].file.split("_")[0], file, source, mic, thicknessMm: +mm,
    clips: g.length, authorFrequency: median(g.map((r) => +r.author_frequency_hz)),
    frequency: res.frequency, steadyReadings: res.steadyCount, useInFit: true });
  console.log(key, g.length, "author", median(g.map((r) => +r.author_frequency_hz)).toFixed(0), "app", res.frequency?.toFixed(0), "steady", res.steadyCount);
}
out.romeynEventAgreement = { accepted: evN, within10pct: evOk };
console.log(`per-event: ${evOk}/${evN} accepted events within 10% of the author's frequency`);

// Kärnis clips (on-screen labels, method unknown).
for (const t of [22, 35, 45, 60, 80, 120]) {
  const res = readings(decode(path.join(samplesDir, `${t}.wav`)));
  out.points.push({ set: "karnis", file: `${t}.wav`, thicknessMm: t, frequency: res.frequency ?? res.anyFrequency, steadyReadings: res.steadyCount, useInFit: true });
  console.log(`${t}.wav`, res.frequency?.toFixed(0), res.anyFrequency?.toFixed(0), res.steadyCount);
}
// External clips: NatGeo is measured (one spot); the others are approximate or derived from pitch.
const ext = [
  ["natgeo_45mm_v3O9vNi-dkA_0000-0252_full.opus", "natgeo", 45, null, true],
  ["klankbeeld_60-80mm-approx_freesound378200.mp3", "klankbeeld", 70, [60, 80], false],
  ["hiidenvesi_78mm-caption_biDStDeFI8k_0142-0158_a1-440Hz.opus", "hiidenvesi", 78, null, false],
  ["hiidenvesi_70mm-caption_biDStDeFI8k_0219-0228_b1-466Hz.opus", "hiidenvesi", 70, null, false],
  ["hiidenvesi_68mm-caption_biDStDeFI8k_0236-0241_h1-493Hz.opus", "hiidenvesi", 68, null, false],
  ["hiidenvesi_66mm-caption_biDStDeFI8k_0245-0250_c2-523Hz.opus", "hiidenvesi", 66, null, false],
];
for (const [f, set, mm, range, use] of ext) {
  const res = readings(decode(path.join(samplesDir, "external", f)));
  out.points.push({ set, file: f, thicknessMm: mm, rangeMm: range, frequency: res.frequency ?? res.anyFrequency, steadyReadings: res.steadyCount, useInFit: use });
  console.log(f, res.frequency?.toFixed(0), res.anyFrequency?.toFixed(0), res.steadyCount);
}
const dir = path.resolve(samplesDir, "../docs/calibration");
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "readings.json"), JSON.stringify(out, null, 1));
