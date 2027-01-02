// The Packet Tracer checklists: one for each Jeremy's IT Lab .pkt file the learner has, on that day's page under the page's own
// lab. The wording is our own; the .pkt files and their task text are not on this site. A fault is never named here.
// To add one: a row in PT_LABS (id: the day, or the day and a letter when a day has two), then npm run -s build.
// Finished counts as one run in the day's lab tracker (ccnanotes.labrun.D), so its redos from blank follow. Two labs of a day
// finished on the same day are one run: a second would pass for the redo that is due in 3 days.
const PT_LABS = [
  {"id": "6", "day": 6, "tasks": ["Predict who receives the first ping's ARP and echo", "Check it in Simulation mode", "Fill the MAC tables with pings", "Match each PC to its MAC and port", "Clear the dynamic entries"], "cmd": "show mac address-table"},
  {"id": "8", "day": 8, "tasks": ["Name the router", "Check interface status before you start", "Address, describe and enable each interface", "Address the PCs", "Save, then ping across LANs"], "cmd": "show ip interface brief", "more": "Spot a wrong mask from the output"},
  {"id": "9", "day": 9, "tasks": ["Name the devices and address the hosts", "Set speed and duplex on links between network devices", "Describe every port", "Shut the unused ports", "Save"], "cmd": "show interfaces status", "more": "Read CRC and late collision counters"},
  {"id": "11a", "day": 11, "name": "Configure static routes", "tasks": ["Name and address the PCs and routers, with gateways", "Add static routes in both directions", "Ping end to end"], "cmd": "show ip route", "more": "Add a host route and a default route"},
  {"id": "11b", "day": 11, "name": "Troubleshoot static routes", "tasks": ["Ping and note what fails", "Find one fault on each router", "Fix each and explain it", "Ping end to end"], "cmd": "show ip route"},
  {"id": "12", "day": 12, "tasks": ["Write the source and destination MAC for each link, going out", "Do it for a host on the same LAN", "Do it for the return trip", "Check in Simulation mode"], "cmd": "show arp"},
  {"id": "15", "day": 15, "tasks": ["Size each LAN and the router link, largest first", "First usable address to the PC, last usable to the router", "Add static routes", "Ping between all LANs"], "cmd": "show ip interface brief", "more": "Do it against the clock"},
  {"id": "16", "day": 16, "tasks": ["Address the PCs, gateway last usable", "Cable one router port per VLAN", "Create and name the VLANs", "Put every port in its VLAN, router ports included", "Ping, then send a broadcast ping and see who gets it"], "cmd": "show vlan brief"},
  {"id": "17", "day": 17, "tasks": ["Put PC ports in the right VLANs", "Trunk the switches, allowing only the VLANs needed", "Use an unused native VLAN", "Configure router on a stick", "Ping between VLANs"], "cmd": "show interfaces trunk"},
  {"id": "18", "day": 18, "tasks": ["Replace router on a stick with a routed link", "Add a default route on the switch", "Create one SVI per VLAN", "Ping between VLANs, then the internet address"], "cmd": "show ip route"},
  {"id": "20", "day": 20, "tasks": ["Find the root bridge from the labels", "Label the role of every port on paper", "Check your answers in the CLI"], "cmd": "show spanning-tree"},
  {"id": "21", "day": 21, "tasks": ["Record the root and every port role", "Set a primary and secondary root per VLAN and compare", "Raise one port cost and explain the result", "Raise one port priority and explain the result", "Protect the PC ports"], "cmd": "show spanning-tree vlan 1", "more": "Root guard and loop guard"},
  {"id": "22", "day": 22, "tasks": ["Find the root and read its port roles", "Explain what looks unusual", "Predict every other port role, then check", "Set the RSTP link type on each port"], "cmd": "show spanning-tree", "more": "Time a failover (this page's lab)"},
  {"id": "23", "day": 23, "tasks": ["Build a Layer 2 LACP trunk bundle", "Build a PAgP one (background, not on v2.0)", "Build a static Layer 3 bundle", "Add the routes to reach the server", "Check and change the load balancing method"], "cmd": "show etherchannel summary", "more": "Build the Layer 3 bundle with LACP"},
  {"id": "24", "day": 24, "tasks": ["Read which routes are in use now", "Add floating static backups on both routers", "Check whether they appear, and why", "Fail the main link and test"], "cmd": "show ip route", "more": "An IPv6 floating static route"},
  {"id": "26", "day": 26, "tasks": ["Name, address and enable everything", "Add a loopback per router", "Enable OSPF with network commands", "Set passive interfaces", "Advertise a default route and find it on the others"], "cmd": "show ip ospf neighbor"},
  {"id": "27", "day": 27, "tasks": ["Name, address and enable everything, with loopbacks", "Enable OSPF on the interfaces", "Set the same reference bandwidth everywhere", "Advertise a default route", "Read the fields in a Hello"], "cmd": "show ip ospf interface", "more": "Neighbor states in order"},
  {"id": "28", "day": 28, "tasks": ["Bring up the new serial link with OSPF", "Find why one network is missing from most routers", "Find why one router has no neighbors", "Find why the PCs cannot reach the outside server", "Look at the link state database (background)"], "cmd": "show ip ospf neighbor", "more": "DR and BDR election (this page's lab)"},
  {"id": "29", "day": 29, "tasks": ["Note the PCs' current gateway and test it", "Configure HSRP version 2 with priorities and preempt", "Point the PCs at the virtual IP and read their ARP table", "Power off the active router and test", "Bring it back and see who is active"], "cmd": "show standby brief", "more": "Read VRRP output"},
  {"id": "31", "day": 31, "tasks": ["Turn on IPv6 routing", "Address the router", "List every IPv6 address on each interface", "Address the PCs and set gateways", "Ping with IPv4 and IPv6"], "cmd": "show ipv6 interface brief"},
  {"id": "32", "day": 32, "tasks": ["Work out the EUI-64 addresses by hand", "Configure and compare", "Address the PCs", "Enable IPv6 on the router link without typing an address", "Add static routes and ping"], "cmd": "show ipv6 interface"},
  {"id": "33", "day": 33, "tasks": ["Turn on IPv6 routing", "Let the PCs address themselves with SLAAC", "Add the main static routes", "Add a backup path that is used only when the main one fails", "Test both"], "cmd": "show ipv6 route"},
  {"id": "34", "day": 34, "tasks": ["Get OSPF working and ping everything first", "Plan which ACL goes where, and in which direction", "Write numbered ACLs on one router and named ACLs on the other", "Test what should pass and what should fail"], "cmd": "show access-lists"},
  {"id": "35", "day": 35, "tasks": ["Plan the placement and direction of each policy", "Block a subnet from one host", "Block one service by port", "Block web traffic to one server", "Test what should pass and what should fail"], "cmd": "show access-lists"},
  {"id": "36", "day": 36, "tasks": ["Fill in the missing addresses and ports using discovery", "Stop CDP on PC ports", "Turn CDP off everywhere", "Turn LLDP on, only toward network devices"], "cmd": "show cdp neighbors detail", "more": "Check a diagram against real output"},
  {"id": "38", "day": 38, "tasks": ["Add the default route", "Set the DNS server on the PCs and router", "Add host entries on the router and ping by name", "Follow a name lookup in Simulation mode"], "cmd": "nslookup", "more": "AAAA, CNAME, MX, NS and PTR records"},
  {"id": "39", "day": 39, "tasks": ["Build the DHCP pools with reserved addresses", "Make one router port a DHCP client", "Configure the relay for the far LAN", "Renew both PCs and check their leases"], "cmd": "show ip dhcp binding", "more": "Find faults in the client, server and relay"},
  {"id": "41", "day": 41, "tasks": ["Cause a log message from the console and read its severity", "Add timestamps", "Log in remotely and make messages appear", "Set up the buffer", "Send logs to the server"], "cmd": "show logging", "more": "Name the facility in a message"},
  {"id": "42", "day": 42, "tasks": ["Connect by console and set the basics, with an SVI and gateway", "Secure the console", "Set up SSH with a local user and timeout", "Allow one host only, then test from it and from another"], "cmd": "show ip ssh", "more": "AAA with TACACS+ and RADIUS (Day 48)"}
];
// what was typed, against the command: every word may be shortened, as in IOS (sh ip int br)
const ptSame = (typed, cmd) => { const a = typed.trim().toLowerCase().split(/\s+/), b = cmd.toLowerCase().split(" "); return a.length === b.length && a.every((w, i) => w && b[i].startsWith(w) && (w.length > 1 || b[i].length === 1)); };
// the study day a moment belongs to: it changes at 4 am, as the redo dates do (redoAt in coach.js)
const ptDay = ms => { const d = new Date(ms); if (d.getHours() < 4) d.setDate(d.getDate() - 1); return d.toDateString(); };
if (typeof module !== "undefined") module.exports = { PT_LABS, ptSame, ptDay };
(function () {
  if (typeof document === "undefined") return;
  const day = +(document.body && document.body.getAttribute("data-day")), sec = document.getElementById("lab"), labs = PT_LABS.filter(l => l.day === day);
  if (!day || !sec || !labs.length) return;
  const get = k => { try { const v = JSON.parse(localStorage.getItem(k)); return v && typeof v === "object" ? v : {}; } catch (e) { return {}; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or off */ } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const RUN = "ccnanotes.labrun." + day, runsOf = r => Array.isArray(r.runs) ? r.runs : [];
  const box = document.createElement("section"); box.className = "lab ptlab"; box.id = "pkt";
  sec.insertAdjacentElement("afterend", box);
  box.innerHTML = `<h2><span class="num">.pkt</span> Packet Tracer lab</h2><p class="foot">For the Day ${day} .pkt file from <a href="https://www.youtube.com/@JeremysITLab">Jeremy's IT Lab</a>, open on your computer. Its devices, addresses and tasks are not the ones in this page's lab above.</p>` + labs.map(l => `<div class="pt" data-lab="${l.id}"></div>`).join("");
  for (const l of labs) {
    const KEY = "ccnanotes.ptlab." + l.id, el = box.querySelector(`[data-lab="${l.id}"]`);
    // { t: [ticked task numbers], said: what was typed for the first command, at: when it was last finished, ran: the run that added, was: the ticks before }
    const state = () => { const s = get(KEY); s.t = Array.isArray(s.t) ? s.t.filter(i => i >= 0 && i < l.tasks.length) : []; if (typeof s.said !== "string" || !s.said) delete s.said; return s; };
    const draw = focus => {
      const s = state(), left = l.tasks.length - s.t.length, ok = s.said != null && ptSame(s.said, l.cmd);
      el.innerHTML = `${l.name ? `<h3>${esc(l.name)}</h3>` : ""}
        ${s.at ? `<p class="pt-done" role="status"><b>Finished.</b> Download the original .pkt file again before you redo this: the one you saved holds your answers.${Date.now() - s.at < 864e5 ? ' <button type="button" class="linkbtn" data-undo>Undo</button>' : ""}</p>` : ""}
        ${s.said == null ? `<form class="pt-ask"><label class="lt-f">Before you start: which command do you check first?<input type="text" autocomplete="off" autocapitalize="off" autocorrect="off" spellcheck="false" placeholder="Type it, then Check"></label><button class="check">Check</button></form>`
          : `<p class="pt-cmd" role="status">${ok ? "<b>Right.</b> Check first:" : `You typed <code>${esc(s.said)}</code>. Check first:`} <code>${esc(l.cmd)}</code></p>`}
        <ul class="pt-tasks">${l.tasks.map((t, i) => `<li><label class="done"><input type="checkbox" data-pt="${i}"${s.t.includes(i) ? " checked" : ""}> <span>${esc(t)}</span></label></li>`).join("")}</ul>
        ${l.more ? `<p class="foot"><b>v2.0 also wants:</b> ${esc(l.more)}.</p>` : ""}
        <button type="button" class="check" data-finish${left ? " disabled" : ""}>${left ? `Finish: ${left} task${left > 1 ? "s" : ""} left` : "Finished"}</button>`;
      const form = el.querySelector("form");
      if (form) form.onsubmit = e => { e.preventDefault(); const v = form.querySelector("input").value.trim(); if (!v) { form.querySelector("input").focus(); return; } const s = state(); s.said = v.slice(0, 80); set(KEY, s); draw(); };
      el.querySelectorAll("[data-pt]").forEach(c => c.onchange = () => { const s = state(), i = +c.dataset.pt; s.t = s.t.filter(x => x !== i); if (c.checked) s.t.push(i); set(KEY, s); draw(`[data-pt="${i}"]`); });
      el.querySelector("[data-finish]").onclick = () => {
        const s = state(); if (s.t.length < l.tasks.length) return;
        const now = Date.now(), r = get(RUN), runs = runsOf(r), counted = runs.some(t => ptDay(t) === ptDay(now));
        if (!counted) { r.runs = runs.concat(now); set(RUN, r); }
        set(KEY, { t: [], at: now, ran: counted ? 0 : now, was: { t: s.t, said: s.said } }); document.dispatchEvent(new Event("labrun")); draw();
      };
      const un = el.querySelector("[data-undo]");
      if (un) un.onclick = () => {
        const s = state(), r = get(RUN); if (s.ran) { r.runs = runsOf(r).filter(t => t !== s.ran); set(RUN, r); }
        const w = s.was || {}; set(KEY, { t: Array.isArray(w.t) ? w.t : [], ...(w.said != null ? { said: w.said } : {}) }); document.dispatchEvent(new Event("labrun")); draw();
      };
      if (focus) { const f = el.querySelector(focus); if (f) f.focus({ preventScroll: true }); }
    };
    draw();
  }
})();
