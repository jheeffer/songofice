// End-to-end check in headless Chromium, with a recording played as the "microphone".
// Exercises getUserMedia constraints, the AudioWorklet path, file input and the service worker.
// Usage: serve the repo root on http://127.0.0.1:8123 (e.g. `python3 -m http.server 8123`), then
//   node test/browser-mic.cjs path/to/mono-48k.wav [screenshot-dir]
// Needs the `playwright` package and a Chromium it can launch.
const { chromium } = require("playwright");
const [wav, shots] = process.argv.slice(2);
const URL = "http://127.0.0.1:8123/";
(async () => {
  const b = await chromium.launch({ args: ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream",
    `--use-file-for-fake-audio-capture=${wav}`] });
  const ctx = await b.newContext({ viewport: { width: 420, height: 1100 } });
  await ctx.grantPermissions(["microphone"], { origin: URL });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.goto(URL);
  await p.click("#listen");
  await p.waitForTimeout(12000);
  const out = {
    mic: await p.textContent("#sourceInfo"),
    thicknessMm: await p.textContent("#thickness"),
    status: await p.textContent("#status"),
    strikes: await p.textContent("#strikes"),
    serviceWorker: await p.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state),
    errors,
  };
  if (shots) await p.screenshot({ path: `${shots}/mic.png`, fullPage: true });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
  process.exit(errors.length || out.strikes === "0" ? 1 : 0);
})();
