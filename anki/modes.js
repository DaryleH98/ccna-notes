/* IOS modes: what a prompt such as R1(config-if)# means. Shared by the notes pages, the Anki app and the CLI lab:
   every prompt in commands, terminals and text is marked, and a tap (or hover with a mouse) explains the mode, the kind
   of device, which interface when the lines above show it, how you got there and how to leave. */
const PROMPTS = (() => {
  // [prompt part, name, what you set there (router), what you set there (switch, or null for the same), reached with]
  const LIST = {
    ">": ["User EXEC mode", "you have just logged in: basic show commands and ping only", null, "logging in (console, SSH or Telnet)"],
    "#": ["Privileged EXEC mode (enable mode)", "every show command, ping and traceroute, copy, reload and debug. Nothing here changes the configuration", null, "enable, from user EXEC"],
    "config": ["Global configuration mode", "settings for the whole device: hostname, passwords, static routes, NAT rules", "settings for the whole switch: hostname, VLANs, spanning tree, the default gateway", "configure terminal (conf t), from privileged EXEC"],
    "config-if": ["Interface configuration mode", "settings for one interface on this router: its IP address, no shutdown, HSRP, NAT inside or outside, an ACL", "settings for one switch port: access or trunk, its VLAN, PortFast, port security", "interface NAME, from global configuration"],
    "config-if-range": ["Interface range mode", "the same settings applied to several interfaces at once", "the same settings applied to several switch ports at once, such as every access port", "interface range f0/1 - 24, from global configuration"],
    "config-subif": ["Subinterface configuration mode", "one logical slice of a physical interface, such as G0/0.10 for VLAN 10 in router on a stick: encapsulation dot1q and an IP address", null, "interface g0/0.10, from global configuration"],
    "config-line": ["Line configuration mode", "the console line (line console 0) or the remote VTY lines (line vty 0 15): password, login local, transport input ssh, exec-timeout", null, "line console 0 or line vty 0 15, from global configuration"],
    "config-router": ["Router configuration mode", "one routing protocol process, such as OSPF: network, router-id, passive-interface, default-information originate", null, "router ospf 1 (or another routing protocol), from global configuration"],
    "config-rtr": ["OSPFv3 router configuration mode", "the OSPFv3 process: router-id and process settings. OSPFv3 is enabled on each interface, not here", null, "ipv6 router ospf 1, from global configuration"],
    "config-vlan": ["VLAN configuration mode", null, "one VLAN: its name", "vlan 10, from global configuration"],
    "config-std-nacl": ["Named standard ACL mode", "the permit and deny lines of a named standard ACL, matching the source address", null, "ip access-list standard NAME, from global configuration"],
    "config-ext-nacl": ["Named extended ACL mode", "the permit and deny lines of a named extended ACL: protocol, source, destination and ports", null, "ip access-list extended NAME, from global configuration"],
    "config-ipv6-acl": ["IPv6 ACL mode", "the permit and deny lines of an IPv6 access list", null, "ipv6 access-list NAME, from global configuration"],
    "dhcp-config": ["DHCP pool configuration mode", "one DHCP pool: network, default-router, dns-server, lease", null, "ip dhcp pool NAME, from global configuration"],
    "config-cmap": ["Class map mode (QoS)", "what traffic belongs to this class, with match lines", null, "class-map NAME, from global configuration"],
    "config-pmap": ["Policy map mode (QoS)", "which classes the policy acts on, each with class NAME", null, "policy-map NAME, from global configuration"],
    "config-pmap-c": ["Policy map class mode (QoS)", "what to do with one class: priority, bandwidth, police, set dscp", null, "class NAME, inside a policy map"],
    "config-server-tacacs": ["TACACS+ server mode", "one TACACS+ server: its address and shared key", null, "tacacs server NAME, from global configuration"],
    "config-radius-server": ["RADIUS server mode", "one RADIUS server: its address and shared key", null, "radius server NAME, from global configuration"],
    "config-keychain": ["Key chain mode", "a named set of keys, used for authentication", null, "key chain NAME, from global configuration"],
    "config-arp-nacl": ["ARP ACL mode", null, "permit lines that tell Dynamic ARP Inspection which IP and MAC pairs are allowed, for hosts with static addresses", "arp access-list NAME, from global configuration"],
    "config-nd-raguard": ["RA guard policy mode", null, "the RA guard policy: device-role host (drop Router Advertisements) or device-role router (allow them)", "ipv6 nd raguard policy NAME, from global configuration"],
    "config-archive": ["Archive configuration mode", "where and when configuration backups are saved", null, "archive, from global configuration"]
  };
  // for each mode: an example prompt, example commands, and the mistake that costs marks (IOS rejects it, or it silently does nothing)
  const MORE = {">": {"eg": "Router>", "cmds": "enable", "mistake": "show running-config and configure terminal are not available here: type enable first."}, "#": {"eg": "Router#", "cmds": "show ip interface brief, show running-config, ping 10.1.1.1, copy running-config startup-config", "mistake": "Configuration commands such as hostname or ip address are rejected here: enter configure terminal first."}, "config": {"eg": "R1(config)#", "cmds": "hostname R1, ip route 0.0.0.0 0.0.0.0 10.0.0.1, interface g0/0, vlan 10, router ospf 1", "mistake": "show commands need do in front here (do show ip interface brief). ip address is rejected here: it belongs to an interface, so enter the interface first."}, "config-if": {"eg": "R1(config-if)#", "cmds": "ip address 10.1.1.1 255.255.255.0, no shutdown, description To SW1, standby 1 ip 10.1.1.254, ip nat inside", "mistake": "ip address belongs here, not in global configuration. A router interface stays down until no shutdown. On a Layer 3 switch a port needs no switchport before it takes an IP address."}, "config-if-range": {"eg": "SW1(config-if-range)#", "cmds": "switchport mode access, switchport access vlan 10, spanning-tree portfast, shutdown", "mistake": "Every command applies to every port in the range at once, so a shutdown here turns them all off."}, "config-subif": {"eg": "R1(config-subif)#", "cmds": "encapsulation dot1q 10, ip address 10.1.10.1 255.255.255.0", "mistake": "encapsulation dot1q must come before ip address: IOS rejects the address on a subinterface that has no VLAN yet."}, "config-line": {"eg": "R1(config-line)#", "cmds": "password cisco, login, login local, transport input ssh, exec-timeout 5 0, logging synchronous", "mistake": "password does nothing without login (or login local, which uses the usernames instead). transport input ssh belongs on the VTY lines, not the console."}, "config-router": {"eg": "R1(config-router)#", "cmds": "network 10.1.1.0 0.0.0.255 area 0, router-id 1.1.1.1, passive-interface g0/1, default-information originate", "mistake": "network takes a wildcard mask (0.0.0.255), not a subnet mask, and OSPF also needs the area. passive-interface goes here, not under the interface."}, "config-rtr": {"eg": "R1(config-rtr)#", "cmds": "router-id 1.1.1.1, passive-interface g0/1", "mistake": "There is no network command in OSPFv3: enable it on each interface with ipv6 ospf 1 area 0. An IPv6 only router needs its router-id set here by hand."}, "config-vlan": {"eg": "SW1(config-vlan)#", "cmds": "name SALES", "mistake": "The VLAN is named here, but ports join it from interface mode (switchport access vlan 10)."}, "config-std-nacl": {"eg": "R1(config-std-nacl)#", "cmds": "deny host 10.1.1.50, permit 10.1.1.0 0.0.0.255, permit any", "mistake": "A standard ACL matches the source only. It does nothing until applied: ip access-group NAME in or out on an interface, or access-class on the VTY lines."}, "config-ext-nacl": {"eg": "R1(config-ext-nacl)#", "cmds": "permit tcp 10.1.1.0 0.0.0.255 host 10.2.2.10 eq 443, deny ip any any log", "mistake": "Port numbers need tcp or udp (deny ip ... eq 80 is rejected). Without a final permit, the implicit deny drops everything else."}, "config-ipv6-acl": {"eg": "R1(config-ipv6-acl)#", "cmds": "deny ipv6 2001:db8:1::/64 any, permit ipv6 any any", "mistake": "An IPv6 ACL is applied with ipv6 traffic-filter NAME in or out, not ip access-group."}, "dhcp-config": {"eg": "R1(dhcp-config)#", "cmds": "network 10.1.1.0 255.255.255.0, default-router 10.1.1.1, dns-server 8.8.8.8, lease 7", "mistake": "Excluded addresses are set in global configuration (ip dhcp excluded-address), not inside the pool. default-router is the gateway the clients receive."}, "config-cmap": {"eg": "R1(config-cmap)#", "cmds": "match dscp ef, match protocol http", "mistake": "A class map only describes traffic: nothing happens until a policy map uses it and service-policy applies that to an interface."}, "config-pmap": {"eg": "R1(config-pmap)#", "cmds": "class VOICE, class class-default", "mistake": "The actions do not go here: enter class NAME first, then set priority or bandwidth there."}, "config-pmap-c": {"eg": "R1(config-pmap-c)#", "cmds": "priority percent 20, bandwidth percent 30, police 1000000, set dscp af31", "mistake": "The policy does nothing until applied to an interface with service-policy output NAME (or input)."}, "config-server-tacacs": {"eg": "R1(config-server-tacacs)#", "cmds": "address ipv4 10.0.0.9, key LabKey", "mistake": "Defining the server is not enough: aaa new-model and aaa authentication login default group tacacs+ local must point logins at it."}, "config-radius-server": {"eg": "R1(config-radius-server)#", "cmds": "address ipv4 10.0.0.9 auth-port 1812 acct-port 1813, key LabKey", "mistake": "Defining the server is not enough: aaa new-model and an aaa authentication line must point logins at it."}, "config-keychain": {"eg": "R1(config-keychain)#", "cmds": "key 1", "mistake": "The key chain does nothing until a protocol or feature is told to use it."}, "config-archive": {"eg": "R1(config-archive)#", "cmds": "path flash:backup-, write-memory", "mistake": "path only says where copies go: nothing is saved until a trigger such as write-memory is set."}, "config-arp-nacl": {"eg": "SW1(config-arp-nacl)#", "cmds": "permit ip host 10.0.0.50 mac host 0011.2233.4455", "mistake": "The ARP ACL does nothing until applied with ip arp inspection filter NAME vlan 10."}, "config-nd-raguard": {"eg": "SW1(config-nd-raguard)#", "cmds": "device-role host, device-role router", "mistake": "The policy does nothing until attached to ports with ipv6 nd raguard attach-policy NAME."}};
  const KEYS = Object.keys(LIST).filter(k => k.length > 1).sort((a, b) => b.length - a.length);
  // a prompt: a hostname, then (mode) and # for configuration modes, or just # or > for the EXEC modes
  const HOST = "[A-Za-z][\\w-]{0,30}";
  const RE = new RegExp(`(^|[^\\w(/:.-])(${HOST})?(\\((${KEYS.map(k => k.replace(/-/g, "\\-")).join("|")})\\)#|(?<=[A-Za-z0-9])[#>])`, "g");
  // EXEC prompts (R1#, SW1>) need a hostname that looks like a device, so ordinary words before # or > are left alone
  const DEVICE = /^(R\d+|SW\d+|[AD]SW\d+|CSW\d+|MLS\d*|ISP\d*|HQ\d*|BR\d*|Branch\d*|Edge\d*|Router|Switch|WLC\d*)$/;
  function kind(host) {
    if (!host) return "device";
    if (/^(SW|ASW|DSW|CSW|MLS|Switch)/i.test(host)) return "switch";
    if (/^WLC/i.test(host)) return "wireless LAN controller";
    return "router";
  }
  // what a prompt means; before = the text that came before it, so the interface it was entered for can be named
  function info(prompt, before) {
    const m = prompt.match(new RegExp(`^(${HOST})?(?:\\((${KEYS.join("|")})\\)#|([#>]))$`));
    if (!m) return null;
    const host = m[1] || "", key = m[2] || m[3], e = LIST[key], k = kind(host);
    if (!e) return null;
    const what = k === "switch" && e[2] ? e[2] : (e[1] || e[2]);
    let here = "";
    if (/^config-(if|if-range|subif)$/.test(key) && before) {
      // an interface name: letters then a number (g0/0, GigabitEthernet0/0.10, vlan 10, port-channel 1, tunnel 0), and a
      // range adds "- 24" and further ", f0/7" parts
      const IF = String.raw`[A-Za-z][A-Za-z-]*\s?\d[\w/.:]*`;
      const all = [...String(before).matchAll(new RegExp(String.raw`\binterface\s+(range\s+)?(${IF}(?:\s*-\s*\d+)?(?:\s*,\s*${IF}(?:\s*-\s*\d+)?)*)`, "gi"))];
      if (all.length) here = all[all.length - 1][2].replace(/\s+/g, " ");
    }
    const jump = /^config-(if|subif)$/.test(key) ? "interface NAME moves straight to another interface; " : "";
    const up = key === ">" ? "exit logs out" : key === "#" ? "disable goes back to user EXEC; exit logs out" : key === "config" ? "exit or end returns to privileged EXEC" : `${jump}exit goes up one level; end returns straight to ${host || "the"}#`;
    return { prompt, host, key, kind: k, name: e[0], what, here, reach: e[3], leave: up, mistake: (MORE[key] || {}).mistake || "" };
  }
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const isPrompt = p => /\(/.test(p) || DEVICE.test((p.match(/^[A-Za-z][\w-]*/) || [""])[0]);
  // mark every prompt in a part of the page: <abbr class="mode">; the text before it (in the same block) is kept so the
  // explanation can name the interface. Links, buttons, form fields and acronyms are left alone.
  const SKIP = /^(A|BUTTON|SCRIPT|STYLE|TEXTAREA|INPUT|SELECT|OPTION|ABBR|TITLE|SVG)$/i;   // i: a browser names it svg, in lower case
  const before = new WeakMap();
  function mark(root) {
    if (!root || typeof document === "undefined") return;
    const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode(n) {
      if (!/[#>]/.test(n.nodeValue)) return NodeFilter.FILTER_REJECT;
      for (let e = n.parentElement; e && e !== root.parentElement; e = e.parentElement) if (SKIP.test(e.tagName) || (e.id === "acpop")) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    } });
    const nodes = []; while (walk.nextNode()) nodes.push(walk.currentNode);
    for (const n of nodes) {
      const t = n.nodeValue, found = [];
      RE.lastIndex = 0; let m;
      while ((m = RE.exec(t))) { const p = (m[2] || "") + m[3]; if (isPrompt(p)) found.push([m.index + m[1].length, p]); }
      if (!found.length) continue;
      // the block whose earlier text names the interface: the whole session, not one line of the phone layout (div.dl)
      const block = n.parentElement.closest("pre, code, .term, li, p, td, dd, div:not(.dl)") || n.parentElement;
      let prior = "";
      try { const r = document.createRange(); r.setStart(block, 0); r.setEnd(n, 0); prior = r.toString().slice(-3000); } catch (e) {}
      const frag = document.createDocumentFragment(); let at = 0;
      for (const [i, p] of found) {
        frag.append(t.slice(at, i));
        const a = document.createElement("abbr");
        a.className = "mode"; a.dataset.prompt = p; a.tabIndex = 0; a.setAttribute("role", "button");
        const inf = info(p, ""); if (inf) a.setAttribute("aria-label", `${p}: ${inf.name}`);
        a.textContent = p; before.set(a, prior + t.slice(0, i));
        frag.append(a); at = i + p.length;
      }
      frag.append(t.slice(at));
      n.replaceWith(frag);
    }
  }
  // the explanation shown when a marked prompt is tapped
  function card(el) {
    const i = info(el.dataset.prompt, before.get(el) || "");
    if (!i) return "";
    const e = LIST[i.key], both = !i.host && e[1] && e[2] && e[1] !== e[2];
    const on = i.host ? `You are on ${i.kind === "device" ? "the device" : `${i.kind} ${esc(i.host)}`}.` : "";
    const sets = both ? `On a router: ${esc(e[1])}. On a switch: ${esc(e[2])}.` : `Here you set: ${esc(i.what)}.`;
    return `<div class="acpop-h"><b>${esc(i.prompt)}</b> <span>${esc(i.name)}</span></div><p>${on} ${sets}</p>` +
      (i.here ? `<p>Interface here: <b>${esc(i.here)}</b> (from the interface command above).</p>` : "") +
      (i.mistake ? `<p class="mistake"><b>Common mistake:</b> ${esc(i.mistake)}</p>` : "") +
      (/\(.+\)#$/.test(i.prompt) ? `<p><b>To look without leaving:</b> put <code>do</code> in front, as in <code>do show ip interface brief</code>. <code>do ?</code> lists what you can run.</p>` : "") +
      `<div class="acpop-f">Reached with ${esc(i.reach)}. ${esc(i.leave[0].toUpperCase() + i.leave.slice(1))}.</div>`;
  }
  // every mode as rows for a reference table: prompt, mode, reached with, example commands, common mistake
  const table = () => Object.keys(LIST).map(k => [(MORE[k] || {}).eg || k, LIST[k][0], LIST[k][3], (MORE[k] || {}).cmds || "", (MORE[k] || {}).mistake || ""]);
  return { LIST, MORE, RE, DEVICE, info, kind, mark, card, isPrompt, table };
})();
if (typeof module !== "undefined") module.exports = { PROMPTS };
