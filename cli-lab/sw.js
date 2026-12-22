// Offline cache for CCNA CLI lab. The build script changes VERSION whenever a file changes.
const VERSION = "cli-lab-077f8140e0";
const ASSETS = ["./","index.html","style.css?v=dc05edcc","core.js?v=5d11eca2","objectives.js?v=ab7b403d","notes.js?v=eb6e1391","glossary.js?v=e06c8a4a","match.js?v=b90e2513","help.js?v=9c35289f","ios.js?v=0e679068","netmath.js?v=81872ecd","explain.js?v=99eeb783","trainer.js?v=1232fabc","refs.js?v=bcc765fc","drills.js?v=5ee0af2b","subnetwork.js?v=42fe40ad","app.js?v=84d5ab63","manifest.json"];
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
self.addEventListener("activate", e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("cli-lab-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return;
  if (u.origin === location.origin && !u.pathname.includes("/cli-lab/")) return;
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
