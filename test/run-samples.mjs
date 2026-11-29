// Run the app's analysis over recordings, exactly as the app would.
// Usage: node test/run-samples.mjs [file ...]   (needs ffmpeg on PATH)
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { IceSession } from "../js/analyzer.js";
import { quietPad } from "../js/dsp.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const samplesDir = path.resolve(here, "../samples");
export const SR = 48000;

export function decode(file) {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-ac", "1", "-ar", String(SR), "-f", "f32le", "-"],
    { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
}

/** Same padding and chunking as the app's file source (js/sources.js). */
export function analyze(pcm, analyzerOptions = {}, aggregateOptions = {}, padSec = 0.3) {
  const s = new IceSession(SR, analyzerOptions, aggregateOptions);
  const events = [], readings = [];
  const take = ({ events: ev, reading }) => { events.push(...ev); if (ev.length && reading) readings.push({ time: ev.at(-1).time, ...reading }); };
  const pad = quietPad(pcm, SR, padSec);
  take(s.push(pad));
  for (let i = 0; i < pcm.length; i += 2048) take(s.push(pcm.subarray(i, i + 2048)));
  take(s.push(pad));
  take(s.flush());
  return { events, readings, reading: s.reading };
}

const fmt = (r) => `${r.thicknessMm.toFixed(0)} mm @ ${r.frequency.toFixed(0)} Hz, prom ${r.prominenceDb.toFixed(1)} dB, ` +
  `${r.events} strikes, agree ${(r.agreement * 100).toFixed(0)}%, conf ${r.confidence.toFixed(2)} ` +
  (r.steady ? "STEADY" : `(${r.reasons.join(", ")})`);

if (import.meta.url === `file://${process.argv[1]}`) {
  const verbose = process.argv.includes("-v");
  const args = process.argv.slice(2).filter((a) => a !== "-v");
  const files = args.length ? args
    : ["22", "35", "45", "60", "80", "120"].map((n) => path.join(samplesDir, `${n}.wav`))
        .concat(["ice-thickness-sounds.mp3", "laser-gun-noises-from-slightly-frozen-lake.mp3"].map((f) => path.join(samplesDir, f)));
  for (const f of files) {
    const { events, readings, reading } = analyze(decode(f));
    console.log(`\n${path.basename(f)}: ${events.length} events, ${events.filter((e) => e.accepted).length} accepted`);
    if (verbose) for (const r of readings) console.log(`  t=${r.time.toFixed(2)}s  ${fmt(r)}`);
    console.log(reading ? `  final: ${fmt(reading)}` : "  final: no reading");
  }
}
