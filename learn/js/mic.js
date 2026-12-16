// Live microphone for the labs. Uses the app's own MicSource (raw audio: echo
// cancellation, noise suppression and auto gain requested off), so the course hears
// exactly what the app hears.
import { MicSource } from "../../js/sources.js";

let source = null, sampleRate = 48000, listeners = new Set(), ring = new Float32Array(48000 * 4), pos = 0, settings = null;
const stateListeners = new Set();

export const mic = {
  get on() { return !!source; },
  get sampleRate() { return sampleRate; },
  get settings() { return settings; },
  async start() {
    if (source) return;
    const s = new MicSource();
    settings = await s.start({
      begin(sr) { sampleRate = sr; ring = new Float32Array(Math.round(sr * 4)); pos = 0; },
      push(chunk) {
        for (let i = 0; i < chunk.length; i++) { ring[pos] = chunk[i]; pos = (pos + 1) % ring.length; }
        for (const l of listeners) l(chunk, sampleRate);
      },
      end() {},
    });
    source = s;
    stateListeners.forEach((f) => f(true));
  },
  stop() { source?.stop(); source = null; stateListeners.forEach((f) => f(false)); },
  /** last n samples, oldest first */
  last(n) {
    n = Math.min(n, ring.length);
    const out = new Float32Array(n);
    for (let i = 0; i < n; i++) out[i] = ring[(pos - n + i + ring.length) % ring.length];
    return out;
  },
  listen(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  onState(fn) { stateListeners.add(fn); return () => stateListeners.delete(fn); },
};

/** Wire a toggle button to the mic. */
export function micButton(btn, onChange) {
  const label = btn.textContent;
  const sync = (on) => { btn.textContent = on ? "Stop microphone" : label; btn.classList.toggle("on", on); onChange?.(on); };
  mic.onState(sync);
  btn.addEventListener("click", async () => {
    if (mic.on) return mic.stop();
    btn.disabled = true;
    try { await mic.start(); }
    catch (e) {
      const p = btn.parentElement.querySelector(".mic-error") ?? btn.insertAdjacentElement("afterend", Object.assign(document.createElement("span"), { className: "mic-error small" }));
      p.textContent = " Microphone not available: " + (e.message || e.name) + ". Allow microphone access for this site, then try again.";
    } finally { btn.disabled = false; }
  });
}
