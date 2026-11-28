import { test } from "node:test";
import assert from "node:assert/strict";
import { parseYouTubeUrl, parseTime, formatTime, rangeError, MediaClock } from "../js/youtube.js";

const ID = "dQw4w9WgXcQ";

test("parses the usual YouTube link shapes", () => {
  for (const u of [ID, `https://www.youtube.com/watch?v=${ID}`, `youtube.com/watch?v=${ID}&list=x`, `https://m.youtube.com/watch?v=${ID}`,
    `https://music.youtube.com/watch?v=${ID}`, `https://youtu.be/${ID}`, `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/embed/${ID}`, `https://www.youtube.com/live/${ID}?si=abc`, `https://www.youtube-nocookie.com/embed/${ID}`]) {
    assert.equal(parseYouTubeUrl(u)?.id, ID, u);
  }
});

test("reads the start time from t=, start= and #t=", () => {
  assert.equal(parseYouTubeUrl(`https://youtu.be/${ID}?t=90`).startSec, 90);
  assert.equal(parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}&t=1m30s`).startSec, 90);
  assert.equal(parseYouTubeUrl(`https://www.youtube.com/embed/${ID}?start=42`).startSec, 42);
  assert.equal(parseYouTubeUrl(`https://www.youtube.com/watch?v=${ID}#t=2m`).startSec, 120);
  assert.equal(parseYouTubeUrl(`https://youtu.be/${ID}`).startSec, null);
});

test("rejects things that are not a video link", () => {
  for (const u of ["", "hello", "https://vimeo.com/123456", `https://www.youtube.com/watch?v=short`, "https://www.youtube.com/@channel",
    `https://evil.example/watch?v=${ID}`, `https://youtube.com.evil.example/watch?v=${ID}`]) {
    assert.equal(parseYouTubeUrl(u), null, u);
  }
});

test("parses times", () => {
  assert.equal(parseTime(""), null);
  assert.equal(parseTime("90"), 90);
  assert.equal(parseTime("90.5"), 90.5);
  assert.equal(parseTime("1:30"), 90);
  assert.equal(parseTime("1:02:03.5"), 3723.5);
  assert.equal(parseTime("1h2m3s"), 3723);
  assert.equal(parseTime("45s"), 45);
  assert.equal(parseTime(" 2M "), 120);
  for (const bad of ["1:75", "abc", "1:2:3:4", "-5", "1m30"]) assert.ok(Number.isNaN(parseTime(bad)), bad);
});

test("formats times", () => {
  assert.equal(formatTime(83.4), "1:23.4");
  assert.equal(formatTime(5), "0:05.0");
  assert.equal(formatTime(3723), "1:02:03.0");
  assert.equal(formatTime(NaN), "--");
});

test("validates ranges", () => {
  assert.equal(rangeError(null, null), null);
  assert.equal(rangeError(10, 20), null);
  assert.match(rangeError(20, 10), /after the start/);
  assert.match(rangeError(null, 0), /after the start/);
  assert.match(rangeError(NaN, null), /Start time/);
  assert.match(rangeError(null, NaN), /End time/);
  assert.match(rangeError(300, null, 120), /only 2:00.0 long/);
});

test("media clock maps analyser time to video time across a pause and a seek", () => {
  const c = new MediaClock();
  c.mark(0, 60); c.mark(1, 61);   // plays 60..62
  c.mark(2, 90); c.mark(3, 91);   // user seeked to 90
  assert.equal(c.at(0.5), 60.5);
  assert.equal(c.at(1.9), 61.9);
  assert.equal(c.at(2.25), 90.25);
  assert.equal(c.at(-0.3), 59.7); // inside the leading silence pad
  assert.equal(new MediaClock().at(1), null);
});

test("only desktop Chromium is offered tab audio", async () => {
  const { tabAudioUnsupportedReason: why } = await import("../js/youtube.js");
  const md = { getDisplayMedia() {} };
  const chrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
  assert.equal(why({ mediaDevices: md, userAgent: chrome, userAgentData: { brands: [{ brand: "Chromium" }, { brand: "Google Chrome" }] } }), null);
  assert.equal(why({ mediaDevices: md, userAgent: chrome + " Edg/158.0.0.0" }), null);
  assert.match(why({ mediaDevices: md, userAgent: "Mozilla/5.0 (Windows NT 10.0; rv:140.0) Gecko/20100101 Firefox/140.0" }), /Only Chrome or Edge/);
  assert.match(why({ mediaDevices: md, userAgent: "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15" }), /Only Chrome or Edge/);
  assert.match(why({ mediaDevices: {}, userAgent: chrome }), /cannot capture/);
  assert.match(why({ mediaDevices: md, userAgent: "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/158.0 Mobile Safari/537.36" }), /cannot capture/);
});
