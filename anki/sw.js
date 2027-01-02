// Offline cache for CCNA Anki. The build script changes VERSION whenever a file changes.
const VERSION = "anki-921e2daa4a";
const ASSETS = ["./","index.html","style.css?v=92e70cf6","modes.js?v=8f92247d","core.js?v=b01b8047","objectives.js?v=89f660aa","notes.js?v=eb6e1391","glossary.js?v=0293b98b","diag.js?v=5665addd","cards.js?v=4ff47ab0","memorize.js?v=723ca3c1","subnetwork.js?v=c6394ba4","hints.js?v=fbe4a62c","iostables.js?v=fdd52213","examples.js?v=aa11e696","app.js?v=b8182ce4","manifest.json"];
// this version's own copy first: right after an update the old copies still exist for a moment, and a plain caches.match finds the oldest
const mine = (req, opts) => caches.open(VERSION).then(c => c.match(req, opts)).then(hit => hit || caches.match(req, opts));
self.addEventListener("install", e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting())));
// navigation preload (Safari 15.4+, Chrome, Edge): page requests start without waiting for the service worker to boot
self.addEventListener("activate", e => e.waitUntil((self.registration.navigationPreload ? self.registration.navigationPreload.enable().catch(() => {}) : Promise.resolve()).then(() => caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("anki-") && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()))));
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET") return;
  const font = /fonts\.(googleapis|gstatic)\.com$/.test(u.hostname);
  if (u.origin !== location.origin && !font) return;
  if (u.origin === location.origin && !u.pathname.includes("/anki/")) return;
  if (e.request.mode === "navigate") {   // pages: network first so updates show at once; cache when offline
    // always answer a page: Safari shows a blank screen if a service worker answers it with nothing. A redirect goes back
    // to the browser to follow (a page may not be answered with a response that was already redirected)
    const saved = () => mine(e.request, { ignoreSearch: true }).then(hit => hit || mine("index.html")).then(hit => hit || new Response('<!doctype html><meta name="viewport" content="width=device-width"><body style="font:17px system-ui;padding:24px;background:#10141c;color:#e7ecf3"><h1>Offline</h1><p>This page is not saved on this phone yet. Reconnect and pull down to reload.</p>', { headers: { "content-type": "text/html; charset=utf-8" } }));
    // navigation preload: the browser starts this request while it is still starting the service worker
    const net = Promise.resolve(e.preloadResponse).then(pre => pre || fetch(e.request.url, { cache: "no-cache", credentials: "same-origin", redirect: "manual" })).then(r => { if (r.type === "opaqueredirect") return r; if (!r.ok) return mine(e.request, { ignoreSearch: true }).then(hit => hit || r); const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; });
    // on a weak signal, do not keep the screen blank waiting for the network: after 0.4 s show the saved copy if there
    // is one (the network answer still refreshes the cache, so the next open is current)
    const slow = new Promise(r => setTimeout(r, 400)).then(() => mine(e.request, { ignoreSearch: true }));
    e.waitUntil(net.catch(() => {}));
    e.respondWith(new Promise(resolve => {
      let done = false; const use = r => { if (r && !done) { done = true; resolve(r); } };
      net.then(use, () => saved().then(use));
      slow.then(use);
    }));
    return;
  }
  // Scripts: the exact versioned address from the cache, otherwise the network. An older copy is used only offline.
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request);
    if (hit) return hit;
    return fetch(e.request).then(r => { if (r.ok || r.type === "opaque") c.put(e.request, r.clone()); return r; })
      .catch(() => mine(e.request, { ignoreSearch: true }));
  }));
});
