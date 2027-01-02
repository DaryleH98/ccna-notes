/* Acronyms on the notes pages. Every acronym in a day's notes gets a dotted underline: hover over it with a mouse, or
   tap it on a phone, to see what it stands for, what it means and which day teaches it. The list is GLOSSARY from
   anki/glossary.js, the same one the Anki app and the CLI lab use, so there is one glossary for all three.
   Commands, output, code, links, buttons and diagrams are left alone, as in the apps. The day list below is written by
   tools/study-path.js. */
(function () {
  if (typeof GLOSSARY === "undefined") return;
  const DAYFILES = /*days*/{"1":["day-01-network-devices.html","Network Devices"],"2":["day-02-interfaces-and-cables.html","Interfaces and Cables"],"3":["day-03-the-tcpip-and-osi-models.html","The TCP/IP and OSI Models"],"4":["day-04-intro-to-the-cli.html","Intro to the CLI"],"5":["day-05-ethernet-lan-switching-part-1.html","Ethernet LAN Switching 1"],"6":["day-06-ethernet-lan-switching-part-2.html","Ethernet LAN Switching 2"],"7":["day-07-ipv4-addressing-part-1.html","IPv4 Addressing 1"],"8":["day-08-ipv4-addressing-part-2.html","IPv4 Addressing 2"],"9":["day-09-switch-interfaces.html","Switch Interfaces"],"10":["day-10-the-ipv4-header.html","The IPv4 Header"],"11":["day-11-routing-fundamentals-and-static-routing.html","Routing Fundamentals and Static Routing"],"12":["day-12-the-life-of-a-packet.html","The Life of a Packet"],"13":["day-13-subnetting-part-1.html","Subnetting 1"],"14":["day-14-subnetting-part-2.html","Subnetting 2"],"15":["day-15-subnetting-part-3-vlsm.html","Subnetting 3: VLSM"],"16":["day-16-vlans-part-1.html","VLANs 1"],"17":["day-17-vlans-part-2.html","VLANs 2"],"18":["day-18-vlans-part-3.html","VLANs 3"],"19":["day-19-dtp-and-vtp.html","DTP and VTP"],"20":["day-20-spanning-tree-protocol-part-1.html","Spanning Tree 1"],"21":["day-21-spanning-tree-protocol-part-2.html","Spanning Tree 2"],"22":["day-22-rapid-spanning-tree-protocol.html","Rapid Spanning Tree"],"23":["day-23-etherchannel.html","EtherChannel"],"24":["day-24-dynamic-routing.html","Dynamic Routing"],"25":["day-25-rip-and-eigrp.html","RIP and EIGRP"],"26":["day-26-ospf-part-1.html","OSPF 1"],"27":["day-27-ospf-part-2.html","OSPF 2"],"28":["day-28-ospf-part-3.html","OSPF 3"],"29":["day-29-first-hop-redundancy-protocols.html","First Hop Redundancy"],"30":["day-30-tcp-and-udp.html","TCP and UDP"],"31":["day-31-ipv6-part-1.html","IPv6 1"],"32":["day-32-ipv6-part-2.html","IPv6 2"],"33":["day-33-ipv6-part-3.html","IPv6 3"],"34":["day-34-standard-acls.html","Standard ACLs"],"35":["day-35-extended-acls.html","Extended ACLs"],"36":["day-36-cdp-and-lldp.html","CDP and LLDP"],"37":["day-37-ntp.html","NTP"],"38":["day-38-dns.html","DNS"],"39":["day-39-dhcp.html","DHCP"],"40":["day-40-snmp.html","SNMP"],"41":["day-41-syslog.html","Syslog"],"42":["day-42-ssh.html","SSH"],"43":["day-43-ftp-and-tftp.html","FTP and TFTP"],"44":["day-44-nat-part-1.html","NAT 1"],"45":["day-45-nat-part-2.html","NAT 2"],"46":["day-46-qos-part-1.html","QoS 1"],"47":["day-47-qos-part-2.html","QoS 2"],"48":["day-48-security-fundamentals.html","Security Fundamentals"],"49":["day-49-port-security.html","Port Security"],"50":["day-50-dhcp-snooping.html","DHCP Snooping"],"51":["day-51-dynamic-arp-inspection.html","Dynamic ARP Inspection"],"52":["day-52-lan-architectures.html","LAN Architectures"],"53":["day-53-wan-architectures.html","WAN Architectures"],"54":["day-54-virtualization-and-cloud.html","Virtualization and Cloud"],"55":["day-55-wireless-fundamentals.html","Wireless Fundamentals"],"56":["day-56-wireless-architectures.html","Wireless Architectures"],"57":["day-57-wireless-security.html","Wireless Security"],"58":["day-58-wireless-configuration.html","Wireless Configuration"],"59":["day-59-network-automation.html","Network Automation"],"60":["day-60-json-xml-and-yaml.html","JSON, XML and YAML"],"61":["day-61-rest-apis.html","REST APIs"],"62":["day-62-software-defined-networking.html","Software Defined Networking"],"63":["day-63-ansible-puppet-chef-and-terraform.html","Ansible, Puppet, Chef and Terraform"],"64":["day-64-ospfv3-and-fhrp-status.html","OSPFv3 and FHRP Status"],"65":["day-65-storm-control-and-ra-guard.html","Storm Control and RA Guard"],"66":["day-66-scp-and-sftp.html","SCP and SFTP"],"67":["day-67-troubleshooting-toolkit.html","Troubleshooting Toolkit"],"68":["day-68-agentic-ai-and-prompts.html","Agentic AI and Prompts"]}/*/days*/;
  const here = location.pathname.split("/").pop();
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const keys = Object.keys(GLOSSARY).sort((a, b) => b.length - a.length).map(k => k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&"));
  // not part of a longer word, a hyphenated optic name (10GBASE-LR), an address or a version number
  const re = new RegExp("(?<![A-Za-z0-9_\\-:.])(" + keys.join("|") + ")(s?)(?![A-Za-z0-9_])", "g");
  const SKIP_TAG = /^(CODE|PRE|KBD|SAMP|A|SVG|ABBR|BUTTON|SCRIPT|STYLE|TEXTAREA|SELECT|OPTION|H1)$/i;
  // device output is not prose: its phone layout (.devex-p) is skipped like the pre it mirrors
  const SKIP_BOX = "nav, footer, .chips, .pager, .topo, .labmeta, #acpop, .devex-p";

  function mark(root) {
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode(n) {
      if (!n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
      for (let e = n.parentElement; e && e !== root.parentElement; e = e.parentElement) if (SKIP_TAG.test(e.tagName)) return NodeFilter.FILTER_REJECT;
      return n.parentElement.closest(SKIP_BOX) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT;
    } });
    const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const n of nodes) {
      const t = n.nodeValue; re.lastIndex = 0;
      if (!re.test(t)) continue;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment(); let at = 0, m;
      while ((m = re.exec(t))) {
        frag.append(t.slice(at, m.index));
        const a = document.createElement("abbr");
        a.className = "ac"; a.dataset.ac = m[1]; a.tabIndex = 0; a.setAttribute("role", "button");
        a.setAttribute("aria-label", `${m[1]}: ${GLOSSARY[m[1]][0]}`);
        a.textContent = m[1] + m[2];
        frag.append(a); at = m.index + m[0].length;
      }
      frag.append(t.slice(at));
      n.replaceWith(frag);
    }
  }
  mark(document.body);   // the notes, exam focus, commands, lab, knowledge check and the terms box
  // prompts such as R1(config-if)#, in commands and in the text: tap one to see what the mode is (anki/modes.js)
  if (typeof PROMPTS !== "undefined") PROMPTS.mark(document.body);

  // the box that opens over an acronym
  let pop = null, openOn = null, hideTimer = null;
  function open(el) {
    clearTimeout(hideTimer);
    const k = el.dataset.ac, g = GLOSSARY[k], isMode = el.classList.contains("mode");
    if (!isMode && !g) return;
    if (!pop) {
      pop = document.createElement("div"); pop.id = "acpop"; pop.setAttribute("role", "dialog"); pop.setAttribute("aria-live", "polite");
      pop.addEventListener("mouseenter", () => clearTimeout(hideTimer));
      pop.addEventListener("mouseleave", () => hideSoon());
      document.body.appendChild(pop);
    }
    const d = g && DAYFILES[g[2]], same = d && d[0] === here;
    pop.innerHTML = isMode ? PROMPTS.card(el) + `<button type="button" class="acclose" aria-label="Close">Close</button>` : `<div class="acpop-h"><b>${esc(k)}</b> <span>${esc(g[0])}</span></div><p>${esc(g[1])}</p>` +
      (d ? `<div class="acpop-f">${same ? `Taught on this page, Day ${g[2]}` : `Taught on <a href="${d[0]}">Day ${g[2]}: ${esc(d[1])}</a>`}</div>` : "") +
      `<button type="button" class="acclose" aria-label="Close">Close</button>`;
    pop.querySelector(".acclose").onclick = close;
    pop.hidden = false; openOn = el;
    const r = el.getBoundingClientRect(), w = Math.min(340, innerWidth - 24);
    pop.style.width = w + "px";
    pop.style.left = Math.max(12, Math.min(innerWidth - w - 12, r.left)) + scrollX + "px";
    // below the word, or above it when there is no room below
    const h = pop.offsetHeight, below = r.bottom + 8 + h < innerHeight || r.top < h + 16;
    pop.style.top = (below ? r.bottom + 8 : r.top - h - 8) + scrollY + "px";
  }
  function close() { clearTimeout(hideTimer); if (pop) pop.hidden = true; openOn = null; }
  const hideSoon = () => { clearTimeout(hideTimer); hideTimer = setTimeout(close, 250); };

  const mouse = matchMedia("(hover: hover) and (pointer: fine)");
  // tap or click: open (or close when it is already open); a tap anywhere else closes it
  document.addEventListener("click", e => {
    const a = e.target.closest && e.target.closest("abbr.ac, abbr.mode");
    // a second tap closes it on a phone; with a mouse, hovering already opened it, so a click keeps it open
    if (a) { e.preventDefault(); e.stopPropagation(); if (openOn === a && pop && !pop.hidden && !mouse.matches) close(); else open(a); }
    else if (!e.target.closest || !e.target.closest("#acpop")) close();
  }, true);
  // hover with a mouse: open after a moment, close soon after the pointer leaves (unless it moves onto the box)
  let showTimer = null;
  document.addEventListener("mouseover", e => {
    if (!mouse.matches) return;
    const a = e.target.closest && e.target.closest("abbr.ac, abbr.mode");
    if (a) { clearTimeout(hideTimer); clearTimeout(showTimer); showTimer = setTimeout(() => open(a), 120); }
  });
  document.addEventListener("mouseout", e => {
    if (!mouse.matches) return;
    const a = e.target.closest && e.target.closest("abbr.ac, abbr.mode");
    if (a && !(e.relatedTarget && a.contains(e.relatedTarget))) { clearTimeout(showTimer); hideSoon(); }
  });
  // iPhone Safari sends no click for a tap on plain text, so a touch or press anywhere outside the box closes it too
  document.addEventListener("pointerdown", e => { if (pop && !pop.hidden && !(e.target.closest && (e.target.closest("#acpop") || e.target.closest("abbr.ac, abbr.mode")))) close(); }, true);
  // keyboard: Enter or Space on an underlined acronym opens it, Escape closes
  document.addEventListener("keydown", e => {
    const a = e.target.closest && e.target.closest("abbr.ac, abbr.mode");
    if (a && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(a); }
    else if (e.key === "Escape") close();
  });
})();

// a table wider than the phone: each row becomes a card (its first cell as the title, the other cells labelled with
// their column's heading), so no column is hidden past the edge of the screen. Measured again when the width changes.
(function () {
  if (typeof document === "undefined") return;
  const heads = t => { const hr = t.tHead ? t.tHead.rows[0] : [...t.rows].find(r => r.cells.length && [...r.cells].every(c => c.tagName === "TH")); return hr ? [...hr.cells].map(c => c.textContent.trim()) : null; };
  function label(t) {
    if (t.dataset.labelled) return; const h = heads(t) || (t.querySelector("th") ? null : []); if (!h) return;   /* no headings at all: the first cell is still each card's title */
    t.dataset.labelled = "1";
    for (const r of t.rows) { if (r.parentElement === t.tHead || [...r.cells].every(c => c.tagName === "TH")) { r.classList.add("hd"); continue; } [...r.cells].forEach((c, k) => { if (h[k]) c.dataset.label = h[k]; }); }
  }
  function fit() {
    document.querySelectorAll("main table:not(.subnet), article table:not(.subnet), section table:not(.subnet)").forEach(t => {
      t.classList.remove("stack", "tight");
      if (innerWidth > 640) return;
      const box = t.parentElement; if (!box) return;
      /* its own width, not the section's: that one counts the padding, and hid up to 40 pixels of a table */
      if (t.scrollWidth > t.clientWidth + 1 || t.scrollWidth > box.clientWidth + 1) { label(t); t.classList.add(t.dataset.labelled ? "stack" : "tight"); }
    });
  }
  const go = () => { fit(); let w = innerWidth; addEventListener("resize", () => { if (innerWidth !== w) { w = innerWidth; fit(); } });
    document.addEventListener("toggle", fit, true); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); };   // a table in a closed section has no width until it opens
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();

// a command block, output or diagram wider than the phone: smaller letters first (never under 11 px); if it is still too
// wide it scrolls, with a fade at its right edge and a line that says so, so nothing is missed past the edge
(function () {
  if (typeof document === "undefined") return;
  const MIN = 11;
  function fit() {
    document.querySelectorAll("body pre:not(.devex-t)").forEach(e => {
      e.style.fontSize = "";
      if (!e.clientWidth) return;   // inside a closed section: measured when it opens
      const c = getComputedStyle(e), size = parseFloat(c.fontSize), room = e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight);
      if (e.scrollWidth > e.clientWidth + 1) { const need = e.scrollWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight); e.style.fontSize = Math.max(MIN, Math.floor(size * room / need * 10) / 10) + "px"; }
      const wide = e.scrollWidth > e.clientWidth + 2, tip = e.nextElementSibling && e.nextElementSibling.classList.contains("moretip") ? e.nextElementSibling : null;
      const end = () => e.classList.toggle("atend", e.scrollLeft + e.clientWidth >= e.scrollWidth - 2);
      e.classList.toggle("wide", wide); e.onscroll = wide ? end : null; if (wide) end();
      if (wide && !tip) { const p = document.createElement("p"); p.className = "moretip"; p.textContent = "Swipe sideways to see the rest \u2192"; e.after(p); }
      else if (!wide && tip) tip.remove();
    });
  }
  const go = () => { fit(); let w = innerWidth; addEventListener("resize", () => { if (innerWidth !== w) { w = innerWidth; fit(); } });
    document.addEventListener("toggle", fit, true); if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", go); else go();
})();

// the lab tracker, on each day's lab: the tier (from the learner's plan, coach.js), I did this lab with the redos from
// blank it schedules, and What I got wrong, which saves a card for the Anki deck (ccnanotes.mycards). Saved under
// ccnanotes.*, so Back up everything includes it.
(function () {
  if (typeof document === "undefined") return;
  const day = +(document.body && document.body.getAttribute("data-day")), sec = document.getElementById("lab");
  if (!day || !sec || typeof LAB_TIERS === "undefined") return;
  const KEY = "ccnanotes.labrun." + day, CARDS = "ccnanotes.mycards";
  const get = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
  const set = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage full or off */ } };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const fmt = t => new Date(t).toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" });
  const box = document.createElement("div"); box.className = "labtrack"; box.id = "labtrack";
  const anchor = sec.querySelector(".labmeta") || sec.querySelector("h2"); anchor.insertAdjacentElement("afterend", box);
  function draw() {
    const run = get(KEY, {}), runs = run.runs || [], tier = labTier(day, run), due = nextRedo(day, run), now = Date.now();
    const status = !runs.length ? (tier === "skip" ? "Skipped in your plan." : "Not done yet.")
      : `Done ${runs.length} time${runs.length > 1 ? "s" : ""}, last ${fmt(runs[runs.length - 1])}.` + (due ? ` Redo from blank ${due <= now ? "is due now" : "due " + fmt(due) + " (in " + Math.ceil((due - now) / 864e5) + " day" + (Math.ceil((due - now) / 864e5) > 1 ? "s" : "") + ")"}.` : tier === "must" ? " Both redos from blank done." : "");
    const mine = get(CARDS, []).filter(c => c.day === day);
    box.innerHTML = `<div class="lt-tiers" role="group" aria-label="Your plan for this lab"><span class="eyebrow">Your plan</span>${Object.entries(TIER_NAMES).map(([k, n]) => `<button type="button" class="chip" data-tier="${k}" aria-pressed="${tier === k}">${n}</button>`).join("")}</div>
      <p class="foot" id="lt-status">${esc(status)}</p>
      <div class="row"><button type="button" class="check" id="lt-done">${runs.length && tier === "must" ? "I redid it from blank" : "I did this lab"}</button>${runs.length ? '<button type="button" class="linkbtn" id="lt-undo">Undo</button>' : ""}</div>
      <details class="lt-wrong"${mine.length ? "" : ""}><summary>What I got wrong: make a card${mine.length ? ` (${mine.length})` : ""}</summary>
        <label class="lt-f">What you were trying to do<input id="lt-q" type="text" autocomplete="off" placeholder="Make SW1 the root for VLAN 10"></label>
        <label class="lt-f">The command<input id="lt-a" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="spanning-tree vlan 10 root primary"></label>
        <button type="button" class="check" id="lt-add">Add the card</button><span class="foot" id="lt-msg" aria-live="polite"></span>
        ${mine.length ? `<ul class="lt-cards">${mine.map(c => `<li><span>${esc(c.q)}</span> <code>${esc(c.a)}</code> <button type="button" class="linkbtn" data-rm="${esc(c.id)}">Remove</button></li>`).join("")}</ul>` : ""}
        <p class="foot">Your cards go into the Anki deck under Day ${day}, as Your cards.</p></details>`;
    box.querySelectorAll("[data-tier]").forEach(b => b.onclick = () => { const r = get(KEY, {}); r.tier = b.dataset.tier; set(KEY, r); draw(); });
    box.querySelector("#lt-done").onclick = () => { const r = get(KEY, {}); r.runs = (r.runs || []).concat(Date.now()); set(KEY, r); draw(); };
    const un = box.querySelector("#lt-undo"); if (un) un.onclick = () => { const r = get(KEY, {}); (r.runs || []).pop(); set(KEY, r); draw(); };
    box.querySelector("#lt-add").onclick = () => {
      const q = box.querySelector("#lt-q").value.trim(), a = box.querySelector("#lt-a").value.trim(), msg = box.querySelector("#lt-msg");
      if (!q || !a) { msg.textContent = " Fill in both: what you were trying to do, and the command."; return; }
      const list = get(CARDS, []); list.push({ id: "mine_" + Date.now().toString(36), day, q, a, at: Date.now() }); set(CARDS, list);
      draw(); box.querySelector(".lt-wrong").open = true; box.querySelector("#lt-msg").textContent = " Added to the Anki deck.";
    };
    box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => { set(CARDS, get(CARDS, []).filter(c => c.id !== b.dataset.rm)); draw(); box.querySelector(".lt-wrong").open = true; });
  }
  draw();
  document.addEventListener("labrun", draw);   // a Packet Tracer checklist (pt-labs.js) added or took back a run
})();
