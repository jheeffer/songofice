// YouTube as an audio source.
//
// A web page cannot fetch a YouTube video's audio: googlevideo.com sends no
// CORS headers, and YouTube's terms only allow content through its own player.
// So this plays the video in YouTube's official embedded player (IFrame Player
// API) inside the app, and captures this browser tab's audio output with
// getDisplayMedia({ preferCurrentTab: true }). Audio is analysed live, in real
// time, and never stored.
//
// Limits: tab audio capture is Chromium desktop only (Chrome, Edge). Firefox
// and Safari return no audio track, and mobile browsers have no getDisplayMedia.
// The browser asks the user to share the tab and to tick "Share tab audio".
//
// Other browsers (Firefox) instead hear the video through an audio input:
// a loopback device that carries what the computer plays (Windows "Stereo Mix",
// VB-CABLE, BlackHole on macOS) or, less accurately, a microphone near the speakers.
//
// The URL and time parsing below is pure and unit tested in Node.

import { StreamSource, audioContext } from "./sources.js";

// ---------- parsing (pure) ----------

const ID = /^[A-Za-z0-9_-]{11}$/;

/**
 * @returns {{ id: string, startSec: number|null }} or null when it is not a YouTube video URL.
 * Accepts watch?v=, youtu.be/, /shorts/, /embed/, /live/, /v/, music. and m. hosts, a bare 11-char id,
 * and a t= / start= parameter (also #t=).
 */
export function parseYouTubeUrl(input) {
  const s = String(input ?? "").trim();
  if (ID.test(s)) return { id: s, startSec: null };
  let url;
  try { url = new URL(/^[a-z]+:\/\//i.test(s) ? s : `https://${s}`); } catch { return null; }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1];
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "watch") id = url.searchParams.get("v");
    else if (["shorts", "embed", "live", "v"].includes(parts[0])) id = parts[1];
  }
  if (!id || !ID.test(id)) return null;
  const hashT = new URLSearchParams(url.hash.slice(1)).get("t");
  const t = url.searchParams.get("t") ?? url.searchParams.get("start") ?? hashT;
  return { id, startSec: t == null ? null : parseTime(t) };
}

/**
 * "90", "90.5", "1:30", "1:02:03.5", "1m30s", "1h2m3s", "45s" -> seconds.
 * Empty -> null. Anything else -> NaN.
 */
export function parseTime(input) {
  const s = String(input ?? "").trim().toLowerCase();
  if (s === "") return null;
  if (/^\d+(\.\d+)?$/.test(s)) return +s;
  if (/^\d+(:\d{1,2}){1,2}(\.\d+)?$/.test(s)) {
    const parts = s.split(":").map(Number);
    if (parts.slice(1).some((p) => p >= 60)) return NaN;
    return parts.reduce((acc, p) => acc * 60 + p, 0);
  }
  const m = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+(?:\.\d+)?)s)?$/.exec(s);
  if (m && (m[1] || m[2] || m[3])) return (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
  return NaN;
}

/** 83.4 -> "1:23.4", 3723 -> "1:02:03.0" */
export function formatTime(sec) {
  if (!Number.isFinite(sec)) return "--";
  const neg = sec < 0; sec = Math.abs(sec);
  const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
  const ss = s.toFixed(1).padStart(4, "0");
  return (neg ? "-" : "") + (h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`);
}

/** Validates a range. @returns {string|null} an error message */
export function rangeError(startSec, endSec, durationSec = null) {
  if (Number.isNaN(startSec)) return "Start time not understood. Use 90, 1:30 or 1m30s.";
  if (Number.isNaN(endSec)) return "End time not understood. Use 90, 1:30 or 1m30s.";
  if (startSec != null && startSec < 0) return "Start time cannot be negative.";
  if (endSec != null && endSec <= (startSec ?? 0)) return "End time must be after the start time.";
  if (durationSec && startSec != null && startSec >= durationSec) return `The video is only ${formatTime(durationSec)} long.`;
  return null;
}

/**
 * Maps analyser time (seconds of audio pushed to the sink) to video time.
 * The source records one anchor per pushed chunk; lookups find the chunk.
 */
export class MediaClock {
  constructor() { this.streamT = []; this.mediaT = []; }
  mark(streamSec, mediaSec) { this.streamT.push(streamSec); this.mediaT.push(mediaSec); }
  at(streamSec) {
    const a = this.streamT;
    if (!a.length) return null;
    let lo = 0, hi = a.length - 1;
    if (streamSec <= a[0]) return this.mediaT[0] + (streamSec - a[0]);
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (a[mid] <= streamSec) lo = mid; else hi = mid - 1; }
    return this.mediaT[lo] + (streamSec - a[lo]);
  }
}

// ---------- browser ----------

/**
 * Why this browser can't capture tab audio, or null when it can.
 * Tab audio and the one-click "this tab" prompt (preferCurrentTab) are Chromium-only
 * (Chrome, Edge, Opera, Brave) and desktop-only.
 */
export function tabAudioUnsupportedReason(nav = globalThis.navigator) {
  const ua = nav?.userAgent ?? "";
  if (!nav?.mediaDevices?.getDisplayMedia || /Android|iPhone|iPad|iPod|Mobile/i.test(ua)) return "This browser cannot capture a tab's sound. Use Chrome or Edge on a computer.";
  const chromium = nav.userAgentData?.brands?.some((b) => b.brand === "Chromium") ?? /Chrome\//.test(ua);
  if (!chromium || /Firefox\//.test(ua)) return "Only Chrome or Edge can capture a tab's sound. Firefox and Safari share video only.";
  return null;
}
export const canCaptureTabAudio = () => tabAudioUnsupportedReason() === null;

let apiPromise = null;
function loadIframeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  apiPromise ??= new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => { prev?.(); resolve(window.YT); };
    const s = document.createElement("script");
    s.src = "https://www.youtube.com/iframe_api";
    s.onerror = () => { apiPromise = null; reject(new Error("Could not load the YouTube player. Are you online?")); };
    document.head.append(s);
  });
  return apiPromise;
}

// https://developers.google.com/youtube/iframe_api_reference#onError
const PLAYER_ERRORS = {
  2: "That video id is not valid.",
  5: "The video cannot be played in an embedded player.",
  100: "Video not found (removed or private).",
  101: "The owner does not allow this video to be played in other sites.",
  150: "The owner does not allow this video to be played in other sites.",
  153: "YouTube refused the embed (missing referrer). Open the app over http(s), not as a file.",
};

export class YouTubeSource extends StreamSource {
  constructor() { super("youtube"); this.clock = new MediaClock(); }

  /** Video time (s) of an analyser time, for showing strikes at their place in the video. */
  mediaTime(streamSec) { return this.clock.at(streamSec); }

  /**
   * Must be called from a click: getDisplayMedia needs a user gesture.
   * @param sink            the app's sink
   * @param opts.videoId    11-char id
   * @param opts.startSec   null = from the start
   * @param opts.endSec     null = to the end
   * @param opts.capture    "tab" (getDisplayMedia, Chromium) or { deviceId } for an audio input (null id = browser default)
   * @param opts.container  element the player is put in
   * @param opts.padSec     silence pushed before the first audio, so a strike right at the start is detected
   * @param opts.onStatus   (text) => void
   * @param opts.onEnd      (reason) => void, once, when the range or video ends, or the user stops sharing
   */
  async start(sink, { videoId, startSec = null, endSec = null, capture = "tab", container, padSec = 0.3, onStatus = () => {}, onEnd = () => {} }) {
    this.onEnd = onEnd;
    const ctxPromise = audioContext(); // resume() inside the gesture
    const stream = capture === "tab" ? await this.#tabStream() : await this.#inputStream(capture.deviceId);
    stream.getAudioTracks()[0].addEventListener("ended", () => this.#finish(capture === "tab" ? "You stopped sharing the tab." : "The audio input stopped."));
    await ctxPromise;

    // Only audio from inside the range, while the player is actually playing, reaches the analyser.
    const sr = (await audioContext()).sampleRate;
    let pushed = 0, padded = false, ready = false;
    this.inRange = false;
    const gated = {
      begin: (rate) => sink.begin(rate),
      end: () => sink.end(),
      push: (chunk) => {
        if (!ready || this.player.getPlayerState?.() !== 1) return; // 1 = PLAYING
        const t = this.player.getCurrentTime();
        if ((startSec != null && t < startSec - 0.05) || (endSec != null && t > endSec)) return;
        this.inRange = true;
        if (!padded) { padded = true; const pad = new Float32Array(Math.round(padSec * sr)); pushed += pad.length; sink.push(pad); }
        // getCurrentTime() is the player's time for the newest audio; the chunk ends about then.
        this.clock.mark(pushed / sr, t - chunk.length / sr);
        pushed += chunk.length;
        sink.push(chunk);
      },
    };
    await this.startStream(stream, gated);

    onStatus("Loading the YouTube player…");
    const YT = await loadIframeApi();
    const host = document.createElement("div");
    container.replaceChildren(host);
    await new Promise((resolve, reject) => {
      this.player = new YT.Player(host, {
        videoId,
        playerVars: { playsinline: 1, rel: 0, start: Math.floor(startSec ?? 0), ...(endSec != null ? { end: Math.ceil(endSec) } : {}) },
        events: {
          onReady: () => {
            this.duration = this.player.getDuration();
            const err = rangeError(startSec, endSec, this.duration);
            if (err) return reject(new Error(err));
            if (startSec) this.player.seekTo(startSec, true);
            this.player.playVideo();
            ready = true;
            resolve();
          },
          onError: (e) => {
            const msg = PLAYER_ERRORS[e.data] ?? `YouTube player error ${e.data}.`;
            if (!ready) reject(new Error(msg)); else this.#finish(msg);
          },
          onStateChange: (e) => { if (e.data === 0) this.#finish("Video ended."); }, // 0 = ENDED
        },
      });
    });
    // Stop at the end time (the player's own `end` only takes whole seconds and is ignored after a seek).
    this.timer = setInterval(() => {
      const t = this.player?.getCurrentTime?.();
      if (endSec != null && t >= endSec) this.#finish("Reached the end time.");
      else onStatus(this.player.getPlayerState() === 1 ? `Listening at ${formatTime(t)}` +
        (endSec != null ? ` of ${formatTime(startSec ?? 0)}–${formatTime(endSec)}` : "") : "Paused. Press play in the video to continue.");
    }, 200);
  }

  async #tabStream() {
    let stream;
    try {
      // video is mandatory for getDisplayMedia; we drop it right after.
      stream = await navigator.mediaDevices.getDisplayMedia({
        video: { displaySurface: "browser" },
        audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, suppressLocalAudioPlayback: false },
        preferCurrentTab: true, selfBrowserSurface: "include", surfaceSwitching: "exclude",
        // If the user picks a whole screen anyway, let Chrome on Windows offer system audio as a fallback.
        systemAudio: "include",
      });
    } catch (err) {
      if (err.name === "NotAllowedError") throw new Error("Tab sharing was cancelled. The app needs it to hear the video.");
      throw err;
    }
    const surface = stream.getVideoTracks()[0]?.getSettings().displaySurface;
    stream.getVideoTracks().forEach((t) => { t.stop(); stream.removeTrack(t); });
    const track = stream.getAudioTracks()[0];
    if (!track) {
      throw new Error({
        browser: "No audio was shared: the \"Share tab audio\" switch in the browser's dialog was off. Start again with it on.",
        window: "A window was shared, and browsers cannot share a window's sound. Start again and pick this tab (\"This tab\").",
        monitor: "A screen was shared without sound. Start again and pick this tab, or tick \"Also share system audio\".",
      }[surface] ?? "No audio was shared. Start again, pick this tab and keep \"Share tab audio\" on.");
    }
    this.surface = surface;
    return stream;
  }

  async #inputStream(deviceId) {
    // No browser processing: echo cancellation would remove exactly the sound the page is playing.
    const audio = { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1,
      ...(deviceId ? { deviceId: { exact: deviceId } } : {}) };
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
      const track = stream.getAudioTracks()[0];
      this.inputLabel = track.label;
      this.surface = "input";
      return stream;
    } catch (err) {
      if (err.name === "NotAllowedError") throw new Error("Access to the audio input was refused.");
      if (err.name === "OverconstrainedError" || err.name === "NotFoundError") throw new Error("That audio input is not available any more. Pick another.");
      throw err;
    }
  }

  #finish(reason) {
    if (this.finished) return;
    this.finished = true;
    this.player?.pauseVideo?.();
    this.stop();
    this.onEnd?.(reason);
  }

  stop() {
    this.finished = true;
    clearInterval(this.timer);
    super.stop();
  }

  /** Remove the player too (stop() leaves it, so the user can see where it stopped). */
  destroy() { this.stop(); this.player?.destroy?.(); this.player = null; }
}
