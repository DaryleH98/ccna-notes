// Offline cache for CCNA Anki. The build script changes VERSION whenever a file changes.
const VERSION = "anki-5a4b7965fe";
const ASSETS = ["./","index.html","style.css?v=80d294a7","core.js?v=030b2998","objectives.js?v=e65b86d4","notes.js?v=eb6e1391","glossary.js?v=e06c8a4a","diag.js?v=df155c2e","cards.js?v=fbef03c4","subnetwork.js?v=317c0396","hints.js?v=63bc5515","app.js?v=4ea0b9cf","manifest.json"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("anki-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return;
  if (u.origin === location.origin && !u.pathname.includes("/anki/")) return;
  if (e.request.mode === "navigate") {   // pages: network first so updates show at once; cache when offline
    e.respondWith(fetch(e.request, { cache: "no-cache" }).then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
    return;
  }
  // Scripts: the exact versioned address from the cache, otherwise the network. An older copy is used only offline.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request);
    if (hit) return hit;
    return fetch(e.request).then(r => { if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; })
      .catch(() => caches.match(e.request, { ignoreSearch: true }));
  }));
});
