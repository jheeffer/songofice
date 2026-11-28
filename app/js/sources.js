// Audio sources. Every source delivers mono Float32 PCM chunks to a sink:
//   sink.begin(sampleRate)   once, before the first chunk
//   sink.push(Float32Array)  any chunk length
//   sink.end()               when the source finishes or is stopped
// The analysis (js/analyzer.js) only sees the sink, so adding a source type
// never touches detection code.
//
// Implemented: MicSource (live), FileSource (audio files and video files with
// an audio track the browser can decode).
// Planned, same interface:
//   - Tab/screen audio via getDisplayMedia({audio:true}) -> StreamSource. Works
//     in Chromium desktop only; this is the realistic route for YouTube in a
//     browser, since a page cannot fetch YouTube audio directly (CORS, and
//     YouTube's terms forbid downloading).
//   - URL / <video> element via createMediaElementSource -> worklet, for
//     same-origin or CORS-enabled media.

let sharedContext = null;
let workletLoaded = null;

/** One AudioContext for the app; must first be resumed from a user gesture (iOS). */
export async function audioContext() {
  sharedContext ??= new (window.AudioContext || window.webkitAudioContext)({ latencyHint: "interactive" });
  if (sharedContext.state === "suspended") await sharedContext.resume();
  workletLoaded ??= sharedContext.audioWorklet.addModule(new URL("./capture-worklet.js", import.meta.url));
  await workletLoaded;
  return sharedContext;
}

/** Any MediaStream with an audio track -> worklet -> sink. */
export class StreamSource {
  constructor(kind) { this.kind = kind; }

  async startStream(stream, sink) {
    const ctx = await audioContext();
    this.stream = stream;
    this.node = ctx.createMediaStreamSource(stream);
    this.worklet = new AudioWorkletNode(ctx, "capture", {
      numberOfInputs: 1, numberOfOutputs: 1, channelCount: 1, channelCountMode: "explicit",
      processorOptions: { blockSize: 2048 },
    });
    // Keep the graph pulled without making any sound: worklet -> muted gain -> speakers.
    // (The prototype routed the mic to the speakers, which can feed back.)
    this.mute = new GainNode(ctx, { gain: 0 });
    this.node.connect(this.worklet).connect(this.mute).connect(ctx.destination);
    this.sink = sink;
    sink.begin(ctx.sampleRate);
    this.worklet.port.onmessage = (e) => sink.push(e.data);
  }

  stop() {
    this.worklet?.port && (this.worklet.port.onmessage = null);
    this.node?.disconnect(); this.worklet?.disconnect(); this.mute?.disconnect();
    this.stream?.getTracks().forEach((t) => t.stop());
    this.node = this.worklet = this.mute = this.stream = null;
    this.sink?.end(); this.sink = null;
  }
}

export class MicSource extends StreamSource {
  constructor() { super("mic"); }

  /** @returns the track settings the browser actually applied */
  async start(sink, deviceId) {
    // Raw signal: browser voice processing removes or reshapes exactly the
    // transient "ping" we need. Not every browser honours these (notably some
    // iOS versions), so the applied settings are returned for display.
    const audio = {
      echoCancellation: false, noiseSuppression: false, autoGainControl: false,
      channelCount: 1, ...(deviceId ? { deviceId: { exact: deviceId } } : {}),
    };
    const stream = await navigator.mediaDevices.getUserMedia({ audio, video: false });
    await this.startStream(stream, sink);
    return stream.getAudioTracks()[0].getSettings();
  }
}

export class FileSource {
  constructor(file) { this.kind = "file"; this.file = file; this.stopped = false; }

  /**
   * Decode the whole file, then feed it faster than real time.
   * Leading/trailing silence pads let clips that start right on a strike be
   * detected (the onset detector needs some background first).
   */
  async start(sink, { padSec = 0.3, onProgress } = {}) {
    const ctx = await audioContext();
    const bytes = await this.file.arrayBuffer();
    const audio = await ctx.decodeAudioData(bytes); // throws on undecodable formats / video without audio
    const pcm = new Float32Array(audio.length);
    for (let c = 0; c < audio.numberOfChannels; c++) {
      const d = audio.getChannelData(c);
      for (let i = 0; i < d.length; i++) pcm[i] += d[i] / audio.numberOfChannels;
    }
    const sr = audio.sampleRate, chunk = 2048, pad = new Float32Array(Math.round(padSec * sr));
    sink.begin(sr);
    sink.push(pad);
    for (let i = 0; i < pcm.length && !this.stopped; i += chunk) {
      sink.push(pcm.subarray(i, i + chunk));
      if ((i / chunk) % 64 === 0) { // yield so the UI can draw
        onProgress?.(i / pcm.length);
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    sink.push(pad);
    onProgress?.(1);
    sink.end();
    return { duration: audio.duration, sampleRate: sr };
  }

  stop() { this.stopped = true; }
}
