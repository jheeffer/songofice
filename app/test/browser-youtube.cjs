// End-to-end check of the YouTube source in headless Chromium, without YouTube:
// https://www.youtube.com/iframe_api is replaced by a fake player that plays a
// local WAV in an <audio> element, so the real path is exercised from tab audio
// capture (getDisplayMedia, auto-accepted) through the time-range gate to the readings.
// Usage: serve app/ on http://127.0.0.1:8123, then
//   [CAPTURE=input:] node test/browser-youtube.cjs clip.wav startSec endSec [screenshot-dir]
// Prints the readings and the video times of the strikes heard.
const { chromium } = require("playwright");
const fs = require("fs");
const [wav, start, end, shots] = process.argv.slice(2);
const URL = "http://127.0.0.1:8123/";

const FAKE_API = `
window.YT = { Player: class {
  constructor(el, o) {
    this.a = new Audio("/__clip.wav"); this.state = -1; this.o = o;
    this.a.onplaying = () => { this.state = 1; o.events.onStateChange?.({ data: 1 }); };
    this.a.onpause = () => { this.state = 2; };
    this.a.onended = () => { this.state = 0; o.events.onStateChange?.({ data: 0 }); };
    this.a.onloadedmetadata = () => o.events.onReady?.({ target: this });
    el.replaceWith(Object.assign(document.createElement("iframe"), { title: "fake player" }));
  }
  getDuration() { return this.a.duration; } getCurrentTime() { return this.a.currentTime; }
  getPlayerState() { return this.state; } seekTo(t) { this.a.currentTime = t; }
  playVideo() { this.a.play(); } pauseVideo() { this.a.pause(); } destroy() { this.a.pause(); }
} };
window.onYouTubeIframeAPIReady();`;

(async () => {
  // The old headless shell has no getDisplayMedia ("Not supported"); --headless=new does.
  const b = await chromium.launch({ headless: false, args: ["--headless=new", "--auto-accept-this-tab-capture", "--autoplay-policy=no-user-gesture-required",
    // CAPTURE=input: hears the clip through a fake audio input instead, like a loopback device in Firefox.
    ...(process.env.CAPTURE ? ["--use-fake-ui-for-media-stream", "--use-fake-device-for-media-stream", `--use-file-for-fake-audio-capture=${wav}%noloop`] : [])] });
  const ctx = await b.newContext({ viewport: { width: 420, height: 1400 }, serviceWorkers: "block" }); // so routes see every request
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await p.route("https://www.youtube.com/iframe_api", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE_API }));
  await p.route("**/__clip.wav", (r) => r.fulfill({ contentType: "audio/wav", body: fs.readFileSync(wav) }));
  await p.goto(URL);
  await p.click("#recording summary");
  if (process.env.CAPTURE) console.error("inputs offered:", await p.$$eval("#ytCapture option", (os) => os.map((o) => o.textContent)));
  if (process.env.CAPTURE) await p.$eval("#ytCapture", (sel, prefix) => { sel.value = [...sel.options].find((o) => o.value.startsWith(prefix)).value; }, process.env.CAPTURE);
  await p.fill("#ytUrl", "https://youtu.be/dQw4w9WgXcQ");
  await p.fill("#ytStart", start); await p.fill("#ytEnd", end);
  await p.click("#ytGo");
  await p.waitForFunction(() => !document.querySelector("#ytGo").classList.contains("on"), null, { timeout: 30000 }).catch(() => {});
  const out = await p.evaluate(() => ({
    ytInfo: document.querySelector("#ytInfo").textContent,
    sourceInfo: document.querySelector("#sourceInfo").textContent,
    thicknessMm: document.querySelector("#thickness").textContent,
    status: document.querySelector("#status").textContent,
    strikes: window.songOfIce.events.filter((e) => e.accepted).map((e) => ({ at: +e.mediaTime?.toFixed(2), mm: Math.round(e.thicknessMm) })),
  }));
  out.errors = errors;
  if (shots) await p.screenshot({ path: `${shots}/youtube.png`, fullPage: true });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})();
