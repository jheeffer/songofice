// Offline app shell. Bump VERSION when any listed file changes.
const VERSION = "songofice-v13";
const SHELL = ["./", "index.html", "style.css", "manifest.webmanifest", "icons/icon.svg", "icons/icon-192.png",
  "js/app.js", "js/analyzer.js", "js/dsp.js", "js/calibration.js", "js/load.js", "js/sources.js", "js/youtube.js", "js/capture-worklet.js"];

self.addEventListener("install", (e) => e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(
  caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
// Network first so updates show up when online; cache when offline. "no-cache" makes the browser
// revalidate with the server instead of reusing its HTTP cache (GitHub Pages allows 10 minutes),
// which otherwise kept serving an old app.js after a deploy. Fetch by URL: a navigation Request
// cannot be re-fetched with options.
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request.url, { cache: "no-cache" }).then((res) => {
    const copy = res.clone();
    if (res.ok) caches.open(VERSION).then((c) => c.put(e.request, copy));
    return res;
  }).catch(() => caches.match(e.request)));
});
