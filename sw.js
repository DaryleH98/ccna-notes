// Offline cache for the CCNA notes app. Bump VERSION after any content change.
const VERSION = 'ccna-v2.0-3d1de35d8b';
const ASSETS = [
 "./",
 "day-01-network-devices.html",
 "day-02-interfaces-and-cables.html",
 "day-03-the-tcpip-and-osi-models.html",
 "day-04-intro-to-the-cli.html",
 "day-05-ethernet-lan-switching-part-1.html",
 "day-06-ethernet-lan-switching-part-2.html",
 "day-07-ipv4-addressing-part-1.html",
 "day-08-ipv4-addressing-part-2.html",
 "day-09-switch-interfaces.html",
 "day-10-the-ipv4-header.html",
 "day-11-routing-fundamentals-and-static-routing.html",
 "day-12-the-life-of-a-packet.html",
 "day-13-subnetting-part-1.html",
 "day-14-subnetting-part-2.html",
 "day-15-subnetting-part-3-vlsm.html",
 "day-16-vlans-part-1.html",
 "day-17-vlans-part-2.html",
 "day-18-vlans-part-3.html",
 "day-19-dtp-and-vtp.html",
 "day-20-spanning-tree-protocol-part-1.html",
 "day-21-spanning-tree-protocol-part-2.html",
 "day-22-rapid-spanning-tree-protocol.html",
 "day-23-etherchannel.html",
 "day-24-dynamic-routing.html",
 "day-25-rip-and-eigrp.html",
 "day-26-ospf-part-1.html",
 "day-27-ospf-part-2.html",
 "day-28-ospf-part-3.html",
 "day-29-first-hop-redundancy-protocols.html",
 "day-30-tcp-and-udp.html",
 "day-31-ipv6-part-1.html",
 "day-32-ipv6-part-2.html",
 "day-33-ipv6-part-3.html",
 "day-34-standard-acls.html",
 "day-35-extended-acls.html",
 "day-36-cdp-and-lldp.html",
 "day-37-ntp.html",
 "day-38-dns.html",
 "day-39-dhcp.html",
 "day-40-snmp.html",
 "day-41-syslog.html",
 "day-42-ssh.html",
 "day-43-ftp-and-tftp.html",
 "day-44-nat-part-1.html",
 "day-45-nat-part-2.html",
 "day-46-qos-part-1.html",
 "day-47-qos-part-2.html",
 "day-48-security-fundamentals.html",
 "day-49-port-security.html",
 "day-50-dhcp-snooping.html",
 "day-51-dynamic-arp-inspection.html",
 "day-52-lan-architectures.html",
 "day-53-wan-architectures.html",
 "day-54-virtualization-and-cloud.html",
 "day-55-wireless-fundamentals.html",
 "day-56-wireless-architectures.html",
 "day-57-wireless-security.html",
 "day-58-wireless-configuration.html",
 "day-59-network-automation.html",
 "day-60-json-xml-and-yaml.html",
 "day-61-rest-apis.html",
 "day-62-software-defined-networking.html",
 "day-63-ansible-puppet-chef-and-terraform.html",
 "day-64-ospfv3-and-fhrp-status.html",
 "day-65-storm-control-and-ra-guard.html",
 "day-66-scp-and-sftp.html",
 "day-67-troubleshooting-toolkit.html",
 "day-68-agentic-ai-and-prompts.html",
 "index.html",
 "exam.html",
 "misses.html",
 "anki/core.js?v=6185087c",
 "anki/glossary.js?v=bc9b4e98",
 "anki/iostables.js?v=4e9a1e3b",
 "anki/modes.js?v=8f92247d",
 "anki/objectives.js?v=89f660aa",
 "cli-lab/devsim.js?v=477992e4",
 "cli-lab/match.js?v=ca787376",
 "coach.js?v=80f6063f",
 "exam-bank.js?v=c4aa6f90",
 "exam-lab.js?v=eb33e55b",
 "exam.js?v=1af5b242",
 "format-bank.js?v=cbb8c06f",
 "misses-bank.js?v=02358f8d",
 "misses.js?v=f979054e",
 "notes-ac.js?v=060a6574",
 "pt-labs.js?v=7689c650",
 "scenario-bank.js?v=ecd3ff8c",
 "today.js?v=d622e34e",
 "topo.js?v=2eb8919d",
 "manifest.json",
 "apple-touch-icon.png",
 "icon-192.png",
 "icon-512.png"
];
// this version's own copy first: right after an update the old copies still exist for a moment, and a plain caches.match finds the oldest
const mine = (req, opts) => caches.open(VERSION).then(c => c.match(req, opts)).then(hit => hit || caches.match(req, opts));
self.addEventListener('install', e => {
  e.waitUntil(caches.open(VERSION).then(c => c.addAll(ASSETS.map(u => new Request(u, {cache: 'reload'})))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  // navigation preload (Safari 15.4+, Chrome, Edge): page requests start without waiting for the service worker to boot
  const preload = self.registration.navigationPreload ? self.registration.navigationPreload.enable().catch(() => {}) : Promise.resolve();
  e.waitUntil(preload.then(() => caches.keys()).then(keys => Promise.all(keys.filter(k => k.startsWith('ccna-v') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  // pages: network first so updates show at once; the cache is the offline fallback
  if (e.request.mode === 'navigate') {
    // a page is always answered: the network copy if it is good, else the saved page, else the saved home page, else a
    // short offline page (Safari shows a blank screen if a service worker answers a page with nothing)
    const saved = () => mine(e.request, {ignoreSearch: true}).then(hit => hit || mine('index.html')).then(hit => hit || new Response('<!doctype html><meta name="viewport" content="width=device-width"><body style="font:17px system-ui;padding:24px;background:#10141c;color:#e7ecf3"><h1>Offline</h1><p>This page is not saved on this phone yet. Reconnect and pull down to reload.</p>', { headers: { "content-type": "text/html; charset=utf-8" } }));
    // navigation preload: the browser starts this request while it is still starting the service worker
    const net = Promise.resolve(e.preloadResponse).then(pre => pre || fetch(e.request.url, {cache: 'no-cache', credentials: 'same-origin', redirect: 'manual'}))
      // a redirect (…/anki to …/anki/) goes back to the browser to follow; a service worker may not answer a page with a
      // response that has already been redirected
      .then(r => { if (r.type === 'opaqueredirect') return r; if (!r.ok) return mine(e.request, {ignoreSearch: true}).then(hit => hit || r); const copy = r.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); return r; });
    // on a weak signal, do not keep the screen blank waiting for the network: after 0.4 s show the saved copy if there
    // is one (the network answer still refreshes the cache, so the next open is current)
    const slow = new Promise(r => setTimeout(r, 400)).then(() => mine(e.request, {ignoreSearch: true}));
    e.waitUntil(net.catch(() => {}));
    e.respondWith(new Promise(resolve => {
      let done = false; const use = r => { if (r && !done) { done = true; resolve(r); } };
      net.then(use, () => saved().then(use));
      slow.then(use);
    }));
    return;
  }
  // scripts and styles: the exact versioned address from the cache, then the network; an older copy only when offline,
  // so a new page never runs with an old script
  e.respondWith(mine(e.request).then(hit => hit || fetch(e.request).catch(() => mine(e.request, {ignoreSearch: true}))));
});
