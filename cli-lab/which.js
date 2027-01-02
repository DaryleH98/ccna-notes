/* Which command? One clue, three answers in order: the device to check, the command typed there, and the field in its
   output that decides. Nothing on screen names a later answer, and the output is always the simulator's, with the fault
   set on it first (pre), never written by hand.
     task  the clue, with one fact that rules out every other field
     dev   the devices to choose from; at: those whose output shows the deciding field; far: the healthy end of a fault
           seen from one end only ("reasonable, now check the far end"); no: why each other device is not first
     a     the command to learn, with its other spellings
     ev    what the deciding field looks like, for each kind of output that shows it. Any command whose output shows it is right
     near  why a likely wrong command does not answer the clue
     blind commands real IOS answers with, but this lab cannot show; they do not use up a try
     f     the four fields: the right one first, then each wrong one with what rules it out */
const WHICH = [
  { id: "w17_trunkvlan", kind: "which", day: 17, obj: "2.1",
    task: "SW1 and SW2 connect on G0/1. PC1 on SW1 and PC2 on SW2 are both in VLAN 10, but cannot ping each other. Each can ping the VLAN 10 PCs on its own switch. VLAN 20 works between the switches, and neither switch has logged an error.",
    dev: ["PC1", "SW1", "SW2", "R1"], at: ["SW1", "SW2"],
    no: { PC1: "It reaches the VLAN 10 PCs on its own switch, so its address and port are fine.", R1: "Both PCs are in one VLAN, so no router is involved." },
    pre: [["SW1(config)#", "interface g0/1"], ["SW1(config-if)#", "switchport mode trunk"], ["SW1(config-if)#", "switchport trunk allowed vlan 20"], ["SW1(config)#", "interface g0/2"], ["SW1(config-if)#", "shutdown"],
      ["SW2(config)#", "interface g0/1"], ["SW2(config-if)#", "switchport mode trunk"], ["SW2(config-if)#", "switchport trunk allowed vlan 20"]],
    a: "show interfaces trunk",
    ev: [{ after: /(Vlans allowed on trunk)$/, re: /^Gi0\/1 +(20)$/ }, { re: /^(Trunking VLANs Enabled: 20)$/ }, { re: /^ *(switchport trunk allowed vlan 20)$/ }],
    near: [["show vlan brief | show vlan", "That lists access ports, not trunks."],
      ["show interfaces status", "That shows the link is a trunk, not which VLANs cross it."],
      ["show spanning-tree vlan 10 | show spanning-tree", "That shows VLAN 10 has no port toward the other switch, not why."],
      ["show mac address-table | show mac address-table vlan 10", "That shows which MACs were learned, not what the link lets through."],
      ["show cdp neighbors | show cdp neighbors detail | show ip interface brief", "The link works: VLAN 20 crosses it."],
      ["show logging", "The clue says nothing was logged."],
      ["show interfaces g0/2 trunk", "The switches connect on G0/1."]],
    f: [["VLANs allowed on the trunk"], ["Native VLAN", "CDP would have logged a native VLAN mismatch."], ["Trunk mode", "VLAN 20 crosses, so the link is trunking."], ["Encapsulation", "VLAN 20 crosses, so both ends agree on it."]],
    why: "G0/1 allows only VLAN 20, at both ends, so VLAN 10 frames never cross." },

  { id: "w26_ospfempty", kind: "which", day: 26, obj: "3.3",
    task: "R1 and R2 connect through SW1 and can ping each other. Both run OSPF on that link, yet neither lists a neighbor. A capture on SW1 sees hellos from only one of the two routers.",
    dev: ["R1", "R2", "SW1"], at: ["R1"], far: ["R2"],
    no: { SW1: "Pings cross it, so it forwards. The capture points at a router." },
    pre: [["R1(config)#", "router ospf 1"], ["R1(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"], ["R1(config-router)#", "passive-interface g0/0"], ["R2(config)#", "router ospf 1"], ["R2(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"]],
    a: "show ip ospf interface | show ip ospf interface g0/0",
    ev: [{ re: /^ +(No Hellos \(Passive interface\))$/ }, { after: /^ +(Passive Interface\(s\):)$/, re: /^ +(GigabitEthernet0\/0)$/ }, { re: /^ *(passive-interface GigabitEthernet0\/0)$/ }],
    near: [["show ip ospf neighbor | show ip ospf neighbor detail", "You know that one is empty. Find out why."],
      ["show ip ospf interface brief", "That lists area, cost and state, not what stops the hellos."],
      ["show ip ospf", "That shows the whole process: router ID and areas."],
      ["show ip ospf database", "No neighbor, so nothing was exchanged. That is the result, not the cause."],
      ["show ip route | show ip route ospf", "No neighbor, so no OSPF routes. That is the result, not the cause."],
      ["show ip interface brief | show cdp neighbors | show interfaces", "The link works: pings cross it."],
      ["debug ip ospf hello | debug ip ospf adj", "That prints hellos as they pass. The capture did that already."]],
    f: [["Passive interface"], ["Hello and dead timers", "A router with the wrong timers still sends hellos."], ["Area", "A router in the wrong area still sends hellos."], ["Router priority", "A router with priority 0 still sends hellos."]],
    why: "R1's G0/0 is passive, so it sends no hellos and forms no neighbor." },

  { id: "w45_natinside", kind: "which", day: 45, obj: "4.3",
    task: "Two LANs on R1 share its one public address. PCs on the G0/2 LAN reach the internet. PC1 and the rest of the G0/1 LAN do not: the ISP sees their packets arrive from 192.168.1.x. The access list permits both LANs.",
    dev: ["PC1", "R1", "ISP"], at: ["R1"],
    no: { PC1: "Its packets reach the ISP, so its address and gateway work.", ISP: "It only receives what R1 sends. R1 should have changed the source address." },
    pre: [["R1(config)#", "no router ospf 1"], ["R1(config)#", "interface g0/0"], ["R1(config-if)#", "description to ISP"], ["R1(config-if)#", "ip address 203.0.113.2 255.255.255.252"], ["R1(config-if)#", "ip nat outside"],
      ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "description LAN 1"], ["R1(config-if)#", "ip address 192.168.1.1 255.255.255.0"],
      ["R1(config)#", "interface g0/2"], ["R1(config-if)#", "description LAN 2"], ["R1(config-if)#", "ip address 192.168.2.1 255.255.255.0"], ["R1(config-if)#", "ip nat inside"], ["R1(config-if)#", "no shutdown"],
      ["R1(config)#", "no ip route 0.0.0.0 0.0.0.0 10.0.12.2"], ["R1(config)#", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"], ["R1(config)#", "access-list 1 permit 192.168.2.0 0.0.0.255"], ["R1(config)#", "access-list 1 permit 192.168.1.0 0.0.0.255"],
      ["R1(config)#", "ip nat inside source list 1 interface g0/0 overload"], ["C:\\>", "ping 8.8.8.8"]],
    a: "show ip nat statistics",
    ev: [{ after: /^(Inside interfaces:)/, re: /^ +(GigabitEthernet0\/2)$/ }, { block: /^interface GigabitEthernet0\/1$/, lacks: /^ +ip nat (in|out)side$/ }],
    near: [["show ip nat translations | show ip nat translations verbose", "That lists who was translated, not why this LAN is skipped."],
      ["show access-lists | show ip access-lists | show access-lists 1", "The clue clears the access list."],
      ["show ip route", "The packets reach the ISP, so routing works."],
      ["show ip interface brief", "That shows addresses and up or down. Both LANs are up."],
      ["show running-config | include nat", "That shows the nat lines without their interfaces."]],
    blind: "show ip interface g0/1 | show ip interface",
    f: [["Inside interfaces"], ["Outside interfaces", "The G0/2 LAN leaves by the same outside port and works."], ["Hits", "That counts packets that were translated, not who is skipped."], ["Active translations", "That counts who got through, not who is skipped."]],
    why: "Only G0/2 is marked inside, so R1 sends G0/1's packets out untranslated." }
];
ITEMS.push(...WHICH);

const WHICHLAB = (() => {
  const mode = p => /^[A-Z]:\\>$/.test(p) ? "windows" : (p.match(/\(([a-z0-9-]+)\)#$/) || [, "exec"])[1];
  const text = out => Array.from(out || []).map(l => typeof l === "string" ? l : l.t || "");
  // the devices with the fault on them. Their console messages (a neighbor lost) are read here, so none shows up later
  function start(it) {
    const shows = [...it.at, ...(it.far || [])].map(h => [h + "#", "show clock"]), all = [...it.pre, ...shows];
    const d = DEV.create(all[0][0], all.map(s => s[1]), all.map(s => s[0]));
    for (const [p, l] of all) DEV.run(d, mode(p), l, p);
    return d;
  }
  const show = (dev, host, line) => { const out = DEV.run(dev, "exec", line, host + "#"); return { lines: text(out), known: !(out && out.sim === false) }; };
  const span = (l, i, re) => { const m = l.match(re), a = m.index + m[0].indexOf(m[1] || m[0]); return { i, a, b: a + (m[1] || m[0]).length }; };
  // where the deciding field is in some output: [{ i: line, a, b: from and to }], or null when it is not there
  function find(it, lines) {
    for (const e of it.ev) {
      if (e.block) {   // a setting that is missing: the interface's own lines, when the output would have shown it
        const i = lines.findIndex(l => e.block.test(l)); if (i < 0) continue;
        let j = i + 1; while (j < lines.length && /^ +\S/.test(lines[j])) j++;
        if (lines.slice(i + 1, j).some(l => e.lacks.test(l)) || (j === i + 1 && !lines.some(l => e.lacks.test(l)))) continue;
        return lines.slice(i, j).map((l, k) => ({ i: i + k, a: l.search(/\S/), b: l.length }));
      }
      if (!e.after) { const i = lines.findIndex(l => e.re.test(l)); if (i >= 0) return [span(lines[i], i, e.re)]; continue; }
      const h = lines.findIndex(l => e.after.test(l)); if (h < 0) continue;
      for (let i = h + 1; i < lines.length && lines[i].trim() && !e.after.test(lines[i]); i++) if (e.re.test(lines[i])) return [span(lines[h], h, e.after), span(lines[i], i, e.re)];
    }
    return null;
  }
  // what a typed line earns: { ok, lines, marks } when its output shows the deciding field, { free: why } when this lab
  // cannot show what IOS would (no try used), or { why, ios } for a wrong one
  function judge(it, dev, host, line) {
    // a short form of the command to learn is run in full (sh int tr), so its output is always that command's
    const full = alts(it.a).find(a => matchOne(line, a)) || line.trim(), isShow = /^sh(ow?)?\s/i.test(full), out = isShow ? show(dev, host, full) : { lines: [], known: true };
    const marks = out.known ? find(it, out.lines) : null;
    if (marks) return { ok: true, lines: out.lines, marks };
    if (it.blind && accepts(line, it.blind)) return { free: "Real IOS can answer it there, but this lab does not print that line. Try another way in. No try used." };
    const near = (it.near || []).find(([c]) => accepts(line, c)); if (near) return { why: near[1] };
    if (/^(do )?(conf|int|no |router|vlan|ip |switchport|enable|exit|end)/i.test(line.trim())) return { why: "Look before you change anything: start with show." };
    if (/^sh\w* run/i.test(line.trim()) && find(it, show(dev, host, "show running-config").lines)) return { why: "The answer is in the running config, but that filter or port leaves it out." };
    const hint = wrongModeHint(IOSDB, "exec", line), about = describe(line, "exec");
    if (!out.known && about) return { free: "This lab cannot show that one yet. Try another way in. No try used." };
    if (hint && hint.st !== "valid" && !about && !(isShow && out.known)) return { why: hint.hint || "", ios: hint.ios };
    return { why: about ? `${about.text.replace(/\. .*$|\.$/, "")}. It does not settle this clue.` : "It does not settle this clue." };
  }
  // a step of the drill is answered: what the learner picked, and how it went
  const device = (it, d) => it.at.includes(d) ? { at: d, ok: true } : (it.far || []).includes(d) ? { at: it.at[0], ok: true, far: d } : { at: it.at[0], ok: false, was: d, why: it.no[d] };
  return { start, show, find, judge, device, main: it => alts(it.a)[0] };
})();
if (typeof module !== "undefined") module.exports = { WHICH };
