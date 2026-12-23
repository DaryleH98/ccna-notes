// Offline cache for CCNA CLI lab. The build script changes VERSION whenever a file changes.
const VERSION = "cli-lab-923411c667";
const ASSETS = ["./","index.html","style.css?v=fded5857","core.js?v=a1694438","objectives.js?v=e65b86d4","notes.js?v=eb6e1391","glossary.js?v=e06c8a4a","match.js?v=a573583d","help.js?v=177dedaf","ios.js?v=3f15bb29","netmath.js?v=81872ecd","explain.js?v=99eeb783","trainer.js?v=1232fabc","refs.js?v=bcc765fc","drills.js?v=b9c02538","subnetwork.js?v=317c0396","cmdinfo.js?v=0c685200","devsim.js?v=a713ad5d","app.js?v=7d4f28a0","manifest.json"];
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
