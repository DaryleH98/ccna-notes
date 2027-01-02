/* Explain my config and explain my output. Everything runs on the phone from fixed rules: no AI, no internet.
   explainConfig(text) explains each line of a running-config and flags faults; explainOutput(text) recognizes common
   show commands and explains each row. Every explanation names the JITL day that teaches it. Needs netmath.js. */

/* ---------- running-config ---------- */
// [section the line must be in ("" = any), pattern, explanation (may use $1..$9), JITL day]
const CFG_RULES = [
  ["router", /^version 2$/, "Uses RIP version 2: it sends subnet masks in its updates (classless) and multicasts them to 224.0.0.9", 25],
  ["router", /^version 1$/, "Uses RIP version 1: classful, no subnet masks in updates, broadcast", 25],
  ["", /^version (\S+)/, "IOS version $1 wrote this config", 4],
  ["", /^hostname (\S+)/, "The device is named $1, so the prompt reads $1#", 4],
  ["", /^enable secret (?:\d+ )?\S+/, "Privileged EXEC password, stored as a hash", 4],
  ["", /^enable password \S+/, "Privileged EXEC password stored in plain text (or weak type 7). Use enable secret instead", 4],
  ["", /^service password-encryption/, "Hides plain text passwords in the config with weak type 7 encryption", 4],
  ["", /^service timestamps/, "Adds the date and time to log messages", 41],
  ["", /^no ip domain[- ]lookup/, "A mistyped command is not treated as a host name to look up", 38],
  ["", /^ip domain[- ]name (\S+)/, "Domain name $1. With the hostname it names the RSA keys SSH needs", 42],
  ["", /^ip name-server (.+)/, "Asks DNS server $1 to resolve names", 38],
  ["", /^ip ssh version 2/, "Only SSH version 2 is accepted", 42],
  ["", /^username (\S+) (?:privilege \d+ )?secret/, "Local user $1 with a hashed password, used by login local", 42],
  ["", /^username (\S+) (?:privilege \d+ )?password/, "Local user $1 with a plain text password. Use secret instead", 42],
  ["", /^ip routing/, "IPv4 routing is on (needed on a multilayer switch)", 18],
  ["", /^ipv6 unicast-routing/, "IPv6 routing and router advertisements are on", 31],
  ["", /^ip default-gateway (\S+)/, "Gateway $1 for this layer 2 switch's own traffic (management)", 9],
  ["", /^ip route 0\.0\.0\.0 0\.0\.0\.0 (\S+) (\d+)$/, "Floating static default route via $1 with administrative distance $2: kept out of the routing table while a default route with a lower AD exists, and used only if that one disappears", 24],
  ["", /^ip route 0\.0\.0\.0 0\.0\.0\.0 (\S+)$/, "Default route: anything without a better match goes to $1", 11],
  ["", /^ip route (\S+) (\S+) (\S+) (\d+)$/, "Floating static route to $1 $2 via $3 with administrative distance $4 (a backup)", 24],
  ["", /^ip route (\S+) (\S+) (\S+)/, "Static route: reach $1 $2 via $3", 11],
  ["", /^ipv6 route (\S+) ((?:gigabitethernet|fastethernet|serial|ethernet|g|gi|f|fa|s|se)\S*) (\S+)/i, "IPv6 static route to $1 out $2 to next hop $3 (a link local next hop needs the exit interface)", 33],
  ["", /^ipv6 route (\S+) ((?:gigabitethernet|fastethernet|serial|ethernet|g|gi|f|fa|s|se)\S*)$/i, "IPv6 directly attached static route to $1 out $2", 33],
  ["", /^ipv6 route (\S+) (\S+)/, "IPv6 static route to $1 via $2", 33],
  ["", /^access-list (\d+) (permit|deny) (.+)/, "Numbered ACL $1: $2 $3. Lines are checked top down, and an implicit deny any ends every ACL", 34],
  ["", /^ip access-list (standard|extended) (\S+)/, "Starts named $1 ACL $2", 35],
  ["acl", /^(?:\d+ )?(permit|deny) (.+)/, "ACL line: $1 $2", 35],
  ["", /^ip nat inside source list (\S+) interface (\S+) overload/, "PAT: hosts matched by ACL $1 share $2's address, told apart by port numbers", 45],
  ["", /^ip nat inside source list (\S+) pool (\S+) overload/, "PAT with a pool: hosts matched by ACL $1 share the addresses in pool $2, told apart by port numbers", 45],
  ["", /^ip nat inside source list (\S+) pool (\S+)$/, "Dynamic NAT: each host matched by ACL $1 borrows its own address from pool $2, one to one, while the pool lasts", 45],
  ["", /^ip nat inside source static (\S+) (\S+)/, "Static NAT: inside $1 always appears outside as $2", 44],
  ["", /^ip nat pool (\S+) (\S+) (\S+)/, "NAT pool $1: outside addresses $2 to $3", 45],
  ["", /^ip dhcp excluded-address (.+)/, "The DHCP server never hands out $1", 39],
  ["", /^ip dhcp pool (\S+)/, "Starts DHCP pool $1", 39],
  ["dhcp", /^network (\S+) (\S+)/, "Addresses are handed out from $1 $2", 39],
  ["dhcp", /^default-router (\S+)/, "Clients get $1 as their default gateway", 39],
  ["dhcp", /^dns-server (.+)/, "Clients get DNS server $1", 39],
  ["dhcp", /^domain-name (\S+)/, "Clients get domain name $1", 39],
  ["dhcp", /^lease (.+)/, "Leases last $1 (days hours minutes)", 39],
  ["", /^ip dhcp snooping vlan (.+)/, "DHCP snooping checks VLAN $1", 50],
  ["", /^ip dhcp snooping$/, "Turns on DHCP snooping", 50],
  ["", /^ip arp inspection vlan (.+)/, "Dynamic ARP inspection on VLAN $1", 51],
  ["", /^spanning-tree mode (\S+)/, "Spanning tree runs as $1", 22],
  ["", /^spanning-tree vlan (\S+) priority (\d+)/, "Bridge priority $2 for VLAN $1 (lower wins the root election)", 20],
  ["", /^spanning-tree vlan (\S+) root primary/, "Makes this switch root bridge for VLAN $1", 20],
  ["", /^spanning-tree portfast default/, "PortFast on every access port", 21],
  ["", /^spanning-tree portfast bpduguard default/, "BPDU guard on every PortFast port", 21],
  ["", /^vtp mode (\S+)/, "VTP mode $1", 19],
  ["", /^vtp domain (\S+)/, "VTP domain $1", 19],
  ["", /^vlan (\d+(?:[,-]\d+)*)$/, "Creates VLAN $1", 16],
  ["vlan", /^name (\S+)/, "Names the VLAN $1", 16],
  ["", /^cdp run/, "CDP is on", 36], ["", /^no cdp run/, "CDP is off on the whole device", 36],
  ["", /^lldp run/, "LLDP is on", 36],
  ["", /^ntp server (\S+)/, "Gets the time from NTP server $1", 37],
  ["", /^ntp master/, "Acts as an NTP server using its own clock", 37],
  ["", /^clock timezone (\S+) (\S+)/, "Time zone $1, $2 hours from UTC", 37],
  ["", /^logging host (\S+)|^logging (\d+\.\d+\.\d+\.\d+)/, "Sends syslog messages to $1$2", 41],
  ["", /^logging trap (\S+)/, "Sends messages of severity $1 and more severe to the syslog server", 41],
  ["", /^logging buffered/, "Keeps log messages in RAM (show logging)", 41],
  ["", /^snmp-server community (\S+) (RO|RW)/i, "SNMPv2c community $1, $2 (read only or read write)", 40],
  ["", /^snmp-server (location|contact) (.+)/, "SNMP $1: $2", 40],
  ["", /^aaa new-model/, "Turns on AAA", 48],
  ["", /^banner motd (.)/, "Message shown before login", 4],
  ["", /^interface (\S+)$/, "Settings for interface $1 follow", 9],
  ["if", /^description (.+)/, "Label: $1", 9],
  ["if", /^ip address (\S+) (\S+)$/, "IPv4 address $1 with mask $2", 7],
  ["if", /^ip address dhcp/, "Gets its address from a DHCP server", 39],
  ["if", /^no ip address/, "No IPv4 address (normal for a switch port or the parent of subinterfaces)", 18],
  ["if", /^ipv6 address (\S+) link-local/, "Link-local IPv6 address $1", 32],
  ["if", /^ipv6 address (\S+) eui-64/, "IPv6 address built from $1 and the MAC address (EUI-64)", 32],
  ["if", /^ipv6 address autoconfig/, "Gets an IPv6 address with SLAAC", 33],
  ["if", /^ipv6 address (\S+)/, "IPv6 address $1", 31],
  ["if", /^ipv6 enable/, "IPv6 with a link-local address only", 32],
  ["if", /^shutdown/, "The interface is turned off (administratively down)", 9],
  ["if", /^no shutdown/, "The interface is turned on", 9],
  ["if", /^duplex (\S+)/, "Duplex is set to $1", 9],
  ["if", /^speed (\S+)/, "Speed is set to $1", 9],
  ["if", /^switchport mode access/, "Always an access port (one VLAN, untagged)", 16],
  ["if", /^switchport access vlan (\d+)/, "Access port in VLAN $1", 16],
  ["if", /^switchport mode trunk/, "Always a trunk (tags frames with 802.1Q)", 17],
  ["if", /^switchport mode dynamic (auto|desirable)/, "DTP dynamic $1: may become a trunk depending on the other side", 19],
  ["if", /^switchport trunk encapsulation dot1q/, "Uses 802.1Q tagging (needed on switches that also know ISL)", 17],
  ["if", /^switchport trunk native vlan (\d+)/, "Untagged frames on this trunk belong to VLAN $1. It must match the other end", 17],
  ["if", /^switchport trunk allowed vlan add (.+)/, "Adds VLAN(s) $1 to the VLANs this trunk already carries", 17],
  ["if", /^switchport trunk allowed vlan remove (.+)/, "Removes VLAN(s) $1 from the VLANs this trunk carries", 17],
  ["if", /^switchport trunk allowed vlan except (.+)/, "The trunk carries every VLAN except $1", 17],
  ["if", /^switchport trunk allowed vlan all$/, "The trunk carries every VLAN (the default)", 17],
  ["if", /^switchport trunk allowed vlan none$/, "The trunk carries no VLANs", 17],
  ["if", /^switchport trunk allowed vlan (.+)/, "The trunk carries only VLAN(s) $1 (this replaces the allowed list)", 17],
  ["if", /^switchport nonegotiate/, "Sends no DTP frames", 19],
  ["if", /^switchport voice vlan (\d+)/, "IP phones use VLAN $1", 16],
  ["if", /^switchport port-security$/, "Port security is on (default: 1 MAC address, violation shutdown)", 49],
  ["if", /^switchport port-security maximum (\d+)/, "Up to $1 MAC addresses may use this port", 49],
  ["if", /^switchport port-security violation (\S+)/, "On a violation: $1", 49],
  ["if", /^switchport port-security mac-address sticky/, "Learned MAC addresses are saved into the running config", 49],
  ["if", /^no ip ospf dead-interval/, "The dead timer is back at its default: 4 times the hello, 40 seconds on Ethernet", 28],
  ["if", /^no switchport/, "A routed (layer 3) port", 18],
  ["if", /^encapsulation dot1q (\d+) native/i, "This subinterface handles VLAN $1 as the native VLAN: its frames go untagged on the trunk", 18],
  ["if", /^encapsulation dot1q (\d+)/i, "This subinterface handles VLAN $1 (frames tagged with VLAN $1)", 17],
  ["if", /^channel-group (\d+) mode (\S+)/, "Member of EtherChannel $1 in mode $2 (active/passive is LACP, desirable/auto is PAgP, on is static)", 23],
  ["if", /^spanning-tree portfast/, "PortFast: skips listening and learning. For ports to end hosts only", 21],
  ["if", /^spanning-tree bpduguard enable/, "BPDU guard: the port shuts down if a switch is plugged in", 21],
  ["if", /^ip helper-address (\S+)/, "Relays DHCP broadcasts from this LAN to the server at $1", 39],
  ["if", /^ip access-group (\S+) (in|out)/, "Filters traffic going $2 with ACL $1", 34],
  ["if", /^ip nat inside/, "NAT inside: faces the private network", 44],
  ["if", /^ip nat outside/, "NAT outside: faces the internet", 44],
  ["if", /^ip ospf (\d+) area (\S+)/, "OSPF process $1 runs on this interface in area $2", 26],
  ["if", /^ip ospf cost (\d+)/, "OSPF cost $1 for this link", 27],
  ["if", /^ip ospf priority (\d+)/, "DR election priority $1 (0 never becomes DR)", 28],
  ["if", /^ip ospf network point-to-point/, "OSPF point-to-point: no DR election", 28],
  ["if", /^ip ospf (hello|dead)-interval (\d+)/, "OSPF $1 interval of $2 seconds. Must match the neighbor", 27],
  ["if", /^standby (\d+) ip (\S+)/, "HSRP group $1 with virtual gateway $2", 29],
  ["if", /^standby (\d+) priority (\d+)/, "HSRP priority $2 (highest becomes active)", 29],
  ["if", /^standby (\d+) preempt/, "Takes over as active whenever its priority is highest", 29],
  ["if", /^ip dhcp snooping trust/, "Trusted for DHCP snooping: DHCP server messages are allowed in", 50],
  ["if", /^ip arp inspection trust/, "Trusted for dynamic ARP inspection", 51],
  ["if", /^storm-control (broadcast|multicast) level (\S+)/, "Limits $1 traffic to $2 percent", 65],
  ["if", /^service-policy (input|output) (\S+)/, "Applies QoS policy $2 to traffic going $1", 47],
  ["", /^router ospf (\d+)/, "Starts OSPF process $1 (the number is local to this router)", 26],
  ["router", /^router-id (\S+)/, "OSPF router ID $1", 26],
  ["router", /^network (\S+) (\S+) area (\S+)/, "OSPF runs on interfaces inside $1 wildcard $2, in area $3", 26],
  ["router", /^passive-interface default/, "No hellos on any interface unless no passive-interface says so", 28],
  ["router", /^passive-interface (\S+)/, "No hellos out $1, so no neighbor forms there, but its network is still advertised", 28],
  ["router", /^no passive-interface (\S+)/, "Hellos are sent out $1", 28],
  ["router", /^default-information originate/, "Advertises this router's default route to OSPF neighbors", 26],
  ["router", /^auto-cost reference-bandwidth (\d+)/, "Reference bandwidth $1 Mbps for cost (cost = reference / interface bandwidth)", 27],
  ["router", /^maximum-paths (\d+)/, "Up to $1 equal cost paths are used", 24],
  ["", /^line con(?:sole)? 0/, "Settings for the console port follow", 4],
  ["", /^line vty (\d+) (\d+)/, "Settings for remote logins (VTY $1 to $2) follow", 42],
  ["line", /^password \S+/, "Line password", 4],
  ["line", /^login local/, "Asks for a username and password from the local accounts", 42],
  ["line", /^login$/, "Asks for the line password", 4],
  ["line", /^transport input (.+)/, "Allows $1 in", 42],
  ["line", /^exec-timeout (\d+) (\d+)/, "Logs out after $1 minutes $2 seconds idle", 4],
  ["line", /^logging synchronous/, "Log messages do not break up what you are typing", 4],
  ["line", /^access-class (\S+) in/, "Only addresses ACL $1 permits may log in", 35],
  ["", /^end$/, "End of the config", 4]
];
const CFG_SKIP = /^(!|Building configuration|Current configuration|Last configuration change|NVRAM config last updated|\s*$)/;

function sectionOf(top) {
  if (/^interface /.test(top)) return "if";
  if (/^router /.test(top)) return "router";
  if (/^line /.test(top)) return "line";
  if (/^ip dhcp pool/.test(top)) return "dhcp";
  if (/^ip access-list /.test(top)) return "acl";
  if (/^vlan \d/.test(top)) return "vlan";
  return "";
}
function explainConfig(text) {
  const out = [], faults = [], ifs = [], acls = {}, aclRow = {}, aclUsed = [], vty = [], users = [];
  let top = "", sec = "", cur = null, curAcl = null, curLine = null;
  const g = { enablePw: false, encrypt: false, plainPw: [], domain: false, hostname: "", natInside: 0, natOutside: 0, natLists: [], snoop: false, snoopTrust: false, v6addr: 0, v6route: false, routes: [], community: [] };
  for (const raw of String(text).split(/\r?\n/)) {
    if (CFG_SKIP.test(raw)) continue;
    const indented = /^\s/.test(raw), line = raw.trim();
    if (!indented) { top = line; sec = sectionOf(line); cur = null; curAcl = null; curLine = null; }
    const where = indented ? sec : "";
    let ex = null, day = null;
    for (const [s, re, txt, d] of CFG_RULES) {
      if (s && s !== where) continue;
      if (!s && indented && where) continue;
      const m = line.match(re);
      if (m) { ex = txt.replace(/\$(\d)/g, (_, i) => m[i] || ""); day = d; break; }
    }
    const row = { t: raw, ex: ex || "Not in this lab's list of commands yet", day, known: !!ex };
    out.push(row);
    // remember what the checks below need
    let m;
    if (!indented && (m = line.match(/^interface (\S+)/))) { cur = { name: m[1], row, ip: null, shut: false, access: false, accessVlan: null, trunk: false, portfast: false, portsec: false, nat: null, standby: false, preempt: false }; ifs.push(cur); }
    if (!indented && (m = line.match(/^ip access-list (?:standard|extended) (\S+)/))) { curAcl = acls[m[1]] = acls[m[1]] || []; aclRow[m[1]] = aclRow[m[1]] || row; }
    if (!indented && (m = line.match(/^access-list (\d+) (permit|deny)/))) { (acls[m[1]] = acls[m[1]] || []).push(m[2]); aclRow[m[1]] = aclRow[m[1]] || row; }
    if (where === "acl" && curAcl && (m = line.match(/^(?:\d+ )?(permit|deny)/))) curAcl.push(m[1]);
    if (!indented && (m = line.match(/^line (vty|con)/))) { curLine = { kind: m[1], row, login: null, pw: false, transport: null }; vty.push(curLine); }
    if (where === "line" && curLine) {
      if (/^login local/.test(line)) curLine.login = "local"; else if (/^login$/.test(line)) curLine.login = "line";
      if (/^password /.test(line)) { curLine.pw = true; if (!/^password 7 /.test(line)) g.plainPw.push(row); }
      if ((m = line.match(/^transport input (.+)/))) curLine.transport = m[1];
    }
    if (where === "if" && cur) {
      if ((m = line.match(/^ip address (\S+) (\S+)$/)) && ipOk(m[1]) && maskOk(m[2])) cur.ip = { a: m[1], p: mask2prefix(m[2]), row };
      if (/^shutdown/.test(line)) cur.shut = true;
      if (/^switchport mode access/.test(line)) cur.access = true;
      if ((m = line.match(/^switchport access vlan (\d+)/))) cur.accessVlan = m[1];
      if (/^switchport mode trunk/.test(line)) cur.trunk = true;
      if (/^spanning-tree portfast( |$)/.test(line) && !/trunk/.test(line)) cur.portfast = row;
      if (/^switchport port-security$/.test(line)) cur.portsec = row;
      if ((m = line.match(/^ip access-group (\S+) (in|out)/))) aclUsed.push({ n: m[1], row });
      if (/^ip nat inside/.test(line)) g.natInside++;
      if (/^ip nat outside/.test(line)) g.natOutside++;
      if (/^ip dhcp snooping trust/.test(line)) g.snoopTrust = true;
      if (/^ipv6 address /.test(line)) g.v6addr++;
      if (/^standby \d+ ip/.test(line)) cur.standby = row;
      if (/^standby \d+ preempt/.test(line)) cur.preempt = true;
    }
    if (where === "router" && (m = line.match(/^network (\S+) (\S+) area/)) && ipOk(m[2]) && +m[2].split(".")[0] === 255)
      faults.push({ row, day: 26, msg: `The OSPF network command uses ${m[2]}, which is a subnet mask. OSPF wants a wildcard: ${wildcardOf(m[2])}` });
    if (!indented) {
      if (/^enable password /.test(line)) { g.enablePw = row; }
      if (/^service password-encryption/.test(line)) g.encrypt = true;
      if (/^ip domain[- ]name /.test(line)) g.domain = true;
      if ((m = line.match(/^hostname (\S+)/))) g.hostname = m[1];
      if ((m = line.match(/^username (\S+)/))) users.push(m[1]);
      if ((m = line.match(/^username \S+ (?:privilege \d+ )?password (?!7 )/))) g.plainPw.push(row);
      if ((m = line.match(/^ip nat inside source list (\S+)/))) g.natLists.push({ n: m[1], row });
      if (/^ip dhcp snooping$/.test(line)) g.snoop = row;
      if (/^ipv6 unicast-routing/.test(line)) g.v6route = true;
      if ((m = line.match(/^ip route (\S+) (\S+) (\d+\.\d+\.\d+\.\d+)/))) g.routes.push({ hop: m[3], row });
      if ((m = line.match(/^snmp-server community (\S+)/i)) && /^(public|private)$/i.test(m[1])) faults.push({ row, day: 40, msg: `SNMP community "${m[1]}" is a well known default. Anyone can guess it` });
    }
  }
  // checks that need the whole config
  for (const i of ifs) {
    if (i.ip && i.shut) faults.push({ row: i.row, day: 9, msg: `${i.name} has an address but is shut down. Type no shutdown to bring it up` });
    if (i.ip && i.ip.p <= 30) { const s = subnet(i.ip.a, i.ip.p); if (i.ip.a === s.net || i.ip.a === s.bc) faults.push({ row: i.ip.row, day: 13, msg: `${i.ip.a}/${i.ip.p} is the ${i.ip.a === s.net ? "network" : "broadcast"} address of its subnet, so it cannot go on an interface` }); }
    if (i.access && !i.accessVlan) faults.push({ row: i.row, day: 16, info: true, msg: `${i.name} is an access port with no switchport access vlan, so it is in VLAN 1` });
    if (i.trunk && i.portfast) faults.push({ row: i.portfast, day: 21, msg: `PortFast is set on trunk ${i.name}. PortFast is for ports to end hosts only` });
    if (i.portsec && !i.access) faults.push({ row: i.portsec, day: 49, msg: `Port security on ${i.name} needs switchport mode access first (IOS refuses it on a dynamic port)` });
    if (i.standby && !i.preempt) faults.push({ row: i.standby, day: 29, info: true, msg: `HSRP on ${i.name} has no preempt, so a higher priority router will not take over from the active one` });
  }
  for (let a = 0; a < ifs.length; a++) for (let b = a + 1; b < ifs.length; b++) {
    const x = ifs[a].ip, y = ifs[b].ip;
    if (x && y && sameSubnet(x.a, y.a, Math.min(x.p, y.p))) faults.push({ row: y.row, day: 13, msg: `${ifs[b].name} (${y.a}/${y.p}) overlaps ${ifs[a].name} (${x.a}/${x.p}). Each router interface needs its own subnet` });
  }
  for (const u of aclUsed) if (!acls[u.n]) faults.push({ row: u.row, day: 34, msg: `ACL ${u.n} is applied but never defined. An empty ACL permits everything on Cisco IOS, so it filters nothing` });
  for (const [n, lines] of Object.entries(acls)) if (lines.length && lines.every(l => l === "deny")) faults.push({ row: aclRow[n], day: 34, msg: `ACL ${n} has only deny lines. With the implicit deny any at the end, it blocks all traffic` });
  for (const nl of g.natLists) if (!acls[nl.n]) faults.push({ row: nl.row, day: 45, msg: `NAT uses ACL ${nl.n}, which is not defined, so nothing is translated` });
  if (g.natLists.length && (!g.natInside || !g.natOutside)) faults.push({ row: g.natLists[0].row, day: 44, msg: `NAT needs ip nat inside on the LAN interface and ip nat outside on the internet interface. ${!g.natInside ? "No interface is inside." : "No interface is outside."}` });
  if (g.enablePw) faults.push({ row: g.enablePw, day: 4, msg: "enable password is weak. Use enable secret, which is stored as a hash" });
  if (g.plainPw.length && !g.encrypt) faults.push({ row: g.plainPw[0], day: 4, info: true, msg: "Passwords are in plain text and service password-encryption is off, so anyone who sees the config can read them" });
  for (const l of vty) {
    if (l.kind === "vty" && l.transport && /telnet|all/.test(l.transport)) faults.push({ row: l.row, day: 42, msg: "VTY lines allow Telnet, which sends passwords in plain text. Use transport input ssh" });
    if (l.login === "line" && !l.pw) faults.push({ row: l.row, day: 4, msg: "login is set with no password, so nobody can log in on this line" });
    if (l.login === "local" && !users.length) faults.push({ row: l.row, day: 42, msg: "login local is set but there is no username, so nobody can log in" });
    if (l.kind === "vty" && l.transport && /ssh/.test(l.transport) && (!g.domain || !g.hostname || g.hostname === "Router" || g.hostname === "Switch")) faults.push({ row: l.row, day: 42, msg: "SSH needs a hostname other than the default and an ip domain name before RSA keys can be generated" });
  }
  if (g.snoop && !g.snoopTrust) faults.push({ row: g.snoop, day: 50, msg: "DHCP snooping is on but no port is trusted, so DHCP server replies are dropped everywhere" });
  if (g.v6addr > 1 && !g.v6route) faults.push({ row: out[0], day: 31, info: true, msg: "Interfaces have IPv6 addresses but ipv6 unicast-routing is off, so this router does not route IPv6" });
  const connected = ifs.filter(i => i.ip).map(i => i.ip);
  for (const r of g.routes) if (connected.length && !connected.some(c => sameSubnet(c.a, r.hop, c.p))) faults.push({ row: r.row, day: 11, info: true, msg: `Next hop ${r.hop} is not on any connected network here. The route is used only if another route reaches ${r.hop}` });
  return { lines: out, faults };
}

/* ---------- show output ---------- */
const ROUTE_CODES = { C: "Connected network", L: "Local: this router's own address (/32)", S: "Static route", "S*": "Static default route", O: "OSPF, same area", "O IA": "OSPF, from another area", "O E1": "OSPF external type 1", "O E2": "OSPF external type 2", D: "EIGRP", "D EX": "EIGRP external", R: "RIP", B: "BGP", "O*E2": "OSPF default route (external type 2)", "O*IA": "OSPF default route from another area" };
const OUTPUT_TYPES = [
  { id: "ipbrief", name: "show ip interface brief", day: 9, test: t => /Interface\s+IP-Address\s+OK\?\s+Method\s+Status\s+Protocol/.test(t) },
  { id: "route", name: "show ip route", day: 11, test: t => /Gateway of last resort|^\s*[CLSODRB]\*?\s+\S+\/\d+ (is directly connected|\[\d+\/\d+\])/m.test(t) },
  { id: "vlan", name: "show vlan brief", day: 16, test: t => /VLAN\s+Name\s+Status\s+Ports/.test(t) },
  { id: "trunk", name: "show interfaces trunk", day: 17, test: t => /Port\s+Mode\s+Encapsulation\s+Status\s+Native vlan/.test(t) },
  { id: "ospfnbr", name: "show ip ospf neighbor", day: 26, test: t => /Neighbor ID\s+Pri\s+State\s+Dead Time\s+Address\s+Interface/.test(t) },
  { id: "ipint", name: "show ip interface", day: 34, test: t => /Internet address is \S+/.test(t) && /access list is/.test(t) },
  { id: "ospfint", name: "show ip ospf interface", day: 27, test: t => /Process ID \d+, Router ID \S+, Network Type/.test(t) },
  { id: "status", name: "show interfaces status", day: 9, test: t => /Port\s+Name\s+Status\s+Vlan\s+Duplex\s+Speed/.test(t) },
  { id: "intf", name: "show interfaces", day: 9, test: t => /is (up|down|administratively down), line protocol is/.test(t) },
  { id: "etherchannel", name: "show etherchannel summary", day: 23, test: t => /Group\s+Port-channel\s+Protocol\s+Ports/.test(t) }
];
function explainOutput(text) {
  const t = String(text).replace(/\r/g, "");
  const type = OUTPUT_TYPES.find(o => o.test(t));
  if (!type) return { type: null, rows: [], faults: [], msg: "This does not look like one of the show commands the explainer knows: " + OUTPUT_TYPES.map(o => o.name).join(", ") + "." };
  const rows = [], faults = [];
  const lines = t.split("\n");
  if (type.id === "ipbrief") {
    for (const l of lines) {
      const m = l.match(/^(\S+)\s+(\S+)\s+(YES|NO)\s+(\S+)\s+(administratively down|up|down)\s+(up|down)\s*$/);
      if (!m) continue;
      const [, name, ip, , method, st, pr] = m;
      let ex = st === "up" && pr === "up" ? "Working: layer 1 and layer 2 are up" :
        st === "administratively down" ? "Turned off with shutdown. Type no shutdown" :
        st === "down" ? "Layer 1 problem: no cable, the other end is off or shut down, or a speed mismatch" :
        "Layer 1 is up but layer 2 is not: an encapsulation or keepalive mismatch with the other end";
      if (ip === "unassigned") ex += ". No IPv4 address (normal for switch ports)";
      else ex += `. Address ${ip} set by ${method}`;
      rows.push({ t: l, ex, day: 9 });
      if (st !== "up" || pr !== "up") if (ip !== "unassigned" || st !== "down") faults.push({ day: 9, msg: `${name} is ${st}/${pr}` });
    }
  } else if (type.id === "route") {
    for (const l of lines) {
      let m;
      if ((m = l.match(/Gateway of last resort is (not set|(\S+) to network (\S+))/))) {
        rows.push({ t: l, ex: m[1] === "not set" ? "No default route: packets to unknown networks are dropped" : `Default route via ${m[2]}: anything without a better match goes there`, day: 11 });
        if (m[1] === "not set") faults.push({ day: 11, info: true, msg: "No default route. Fine inside a lab, but an edge router usually needs one" });
        continue;
      }
      if ((m = l.match(/^\s*([A-Z]\*?(?: ?(?:IA|E1|E2|EX))?)\s+(\S+\/\d+|\S+) (?:\[(\d+)\/(\d+)\] via (\d+\.\d+\.\d+\.\d+)(?:, [\dwdhm:]+)?(?:, (\S+))?|is directly connected, (\S+))/))) {
        const code = m[1].replace(/\s+/, " ").trim(), name = ROUTE_CODES[code] || ROUTE_CODES[code.replace(" ", "")] || ROUTE_CODES[code[0]] || "Route";
        const ex = m[7] ? `${name}: ${m[2]} out ${m[7]}` : `${name}: ${m[2]} via ${m[5]}${m[6] ? " out " + m[6] : ""}. Administrative distance ${m[3]} (trust; lower wins between protocols), metric ${m[4]} (cost within the protocol)`;
        rows.push({ t: l, ex, day: /^O/.test(code) ? 26 : /^S/.test(code) ? 11 : /^[CL]/.test(code) ? 11 : 24 });
        continue;
      }
      // "10.0.0.0/8 is variably subnetted" shows the classful network; "172.16.0.0/24 is subnetted" shows the one mask all its subnets share
      if ((m = l.match(/^\s+(\S+)\/(\d+) is variably subnetted, (\d+) subnets?, (\d+) masks/))) rows.push({ t: l, ex: `Header: ${m[3]} routes inside classful network ${m[1]}/${m[2]}, with ${m[4]} different masks`, day: 11 });
      else if ((m = l.match(/^\s+(\S+)\/(\d+) is subnetted, (\d+) subnets?/))) rows.push({ t: l, ex: `Header: ${m[3]} route(s) inside classful network ${m[1]}, all with mask /${m[2]}`, day: 11 });
      else if ((m = l.match(/^\s+\[(\d+)\/(\d+)\] via (\S+?),/))) rows.push({ t: l, ex: `A second equal cost path via ${m[3]}: traffic is shared across both`, day: 24 });
    }
  } else if (type.id === "vlan") {
    const vl = [];
    for (const l of lines) {
      const m = l.match(/^(\d+)\s+(\S+)\s+(active|act\/unsup|suspended|act\/lshut)\s*(.*)$/);
      if (!m) continue;
      const ports = m[4].trim();
      if (+m[1] >= 1002 && +m[1] <= 1005) { rows.push({ t: l, ex: "Old FDDI and Token Ring VLAN that always exists. Ignore it", day: 16 }); continue; }
      vl.push(m[1]);
      rows.push({ t: l, ex: `VLAN ${m[1]} (${m[2]}): ${ports ? "access ports " + ports : "no access ports"}${m[1] === "1" ? ". The default VLAN: unused ports sit here" : ""}`, day: 16 });
      if (!ports && m[1] !== "1") faults.push({ day: 16, info: true, msg: `VLAN ${m[1]} has no access ports on this switch (fine if it only crosses trunks)` });
    }
    rows.push({ t: "", ex: "Trunk ports never appear in show vlan brief. Use show interfaces trunk for them", day: 17 });
  } else if (type.id === "trunk") {
    let part = 0; const allowed = {}, active = {};
    for (const l of lines) {
      if (/Vlans allowed on trunk/.test(l)) { part = 1; rows.push({ t: l, ex: "VLANs this trunk is configured to carry", day: 17 }); continue; }
      if (/Vlans allowed and active/.test(l)) { part = 2; rows.push({ t: l, ex: "Allowed VLANs that also exist on this switch", day: 17 }); continue; }
      if (/spanning tree forwarding state/.test(l)) { part = 3; rows.push({ t: l, ex: "VLANs actually forwarded (not blocked by STP or pruned)", day: 20 }); continue; }
      let m;
      if (part === 0 && (m = l.match(/^(\S+)\s+(on|auto|desirable|nonegotiate)\s+(\S+)\s+(\S+)\s+(\d+)/))) {
        rows.push({ t: l, ex: `${m[1]}: mode ${m[2]}${m[2] === "on" ? " (switchport mode trunk)" : m[2] === "desirable" || m[2] === "auto" ? " (negotiated with DTP)" : ""}, ${m[3]}, ${m[4]}, native VLAN ${m[5]}`, day: 17 });
        if (m[5] === "1") faults.push({ day: 17, info: true, msg: `${m[1]} uses native VLAN 1. Best practice is an unused native VLAN` });
      } else if (part && (m = l.match(/^(\S+)\s+(\S+)\s*$/))) {
        if (part === 1) allowed[m[1]] = m[2]; if (part === 2) active[m[1]] = m[2];
        rows.push({ t: l, ex: `${m[1]}: ${m[2]}`, day: 17 });
      }
    }
    for (const p of Object.keys(allowed)) if (active[p] && active[p] !== allowed[p] && allowed[p] !== "1-4094") faults.push({ day: 17, info: true, msg: `${p} allows ${allowed[p]} but only ${active[p]} exist here. Create the missing VLANs or tidy the allowed list` });
  } else if (type.id === "ospfnbr") {
    for (const l of lines) {
      const m = l.match(/^(\d+\.\d+\.\d+\.\d+)\s+(\d+)\s+(\S+)\/\s*(\S*)\s+(\S+)\s+(\S+)\s+(\S+)/);
      if (!m) continue;
      const [, id, pri, state, role, , addr, intf] = m;
      const ex = state === "FULL" ? `Fully adjacent with ${id} on ${intf}: databases are in sync${role && role !== "-" ? `. It is the ${role} on this segment` : ""}` :
        state === "2WAY" ? `Two-way with ${id}: normal between two DROTHERs, they only go FULL with the DR and BDR` :
        state === "INIT" ? `Stuck in INIT: hellos arrive from ${id} but it does not see ours (an ACL or a one way problem)` :
        /EXSTART|EXCHANGE/.test(state) ? `Stuck in ${state}: usually an MTU mismatch with ${id}` : `${state} with ${id}`;
      rows.push({ t: l, ex: ex + `. Priority ${pri}, address ${addr}`, day: state === "2WAY" || role === "DR" || role === "BDR" ? 28 : 26 });
      if (/INIT|EXSTART|EXCHANGE|DOWN/.test(state)) faults.push({ day: 28, msg: `Neighbor ${id} is stuck in ${state}` });
    }
  } else if (type.id === "ipint") {
    let name = "this interface";
    for (const l of lines) {
      let m;
      if ((m = l.match(/^(\S+) is (up|down|administratively down), line protocol is (up|down)/))) { name = m[1]; rows.push({ t: l, ex: `${m[1]} is ${m[2]}/${m[3]}`, day: 9 }); }
      else if ((m = l.match(/Internet address is (\S+)/))) rows.push({ t: l, ex: `IPv4 address and prefix ${m[1]}`, day: 7 });
      else if ((m = l.match(/(Outgoing|Inbound)\s+access list is (.+)/))) {
        const set = !/not set/.test(m[2]), dir = m[1] === "Outgoing" ? "out" : "in";
        rows.push({ t: l, ex: set ? `ACL ${m[2].trim()} filters packets going ${dir} of ${name}${dir === "out" ? ": packets leaving toward this interface's network, not packets from its hosts" : ": packets arriving from this interface's network"}` : `No ACL ${dir === "out" ? "outbound" : "inbound"}`, day: 34 });
        if (set && dir === "out") faults.push({ day: 35, info: true, msg: `ACL ${m[2].trim()} is applied out on ${name}. Traffic from hosts on this interface enters it, so it is only checked by an inbound ACL` });
      }
      else if ((m = l.match(/Helper address is (.+)/))) rows.push({ t: l, ex: /not set/.test(m[1]) ? "No DHCP relay" : `DHCP broadcasts are relayed to ${m[1]}`, day: 39 });
    }
  } else if (type.id === "ospfint") {
    for (const l of lines) {
      let m;
      if ((m = l.match(/^(\S+) is (up|down|administratively down), line protocol is (up|down)/))) { rows.push({ t: l, ex: `${m[1]} is ${m[2]}/${m[3]}`, day: 9 }); if (m[2] !== "up" || m[3] !== "up") faults.push({ day: 9, msg: `${m[1]} is not up, so no OSPF neighbor can form on it` }); }
      else if ((m = l.match(/Internet Address (\S+), Area (\S+)/))) rows.push({ t: l, ex: `Address ${m[1]} in area ${m[2]}. The neighbor must be in the same subnet and area`, day: 26 });
      else if ((m = l.match(/Process ID (\d+), Router ID (\S+), Network Type (\S+), Cost: (\d+)/))) rows.push({ t: l, ex: `OSPF process ${m[1]}, router ID ${m[2]}, network type ${m[3]}${m[3] === "BROADCAST" ? " (DR and BDR are elected)" : m[3] === "POINT_TO_POINT" ? " (no DR election)" : ""}, cost ${m[4]}`, day: 28 });
      else if ((m = l.match(/State (\S+), Priority (\d+)/))) rows.push({ t: l, ex: `This router is ${m[1]} on the segment, priority ${m[2]}${m[2] === "0" ? " (can never be DR)" : ""}`, day: 28 });
      else if ((m = l.match(/Hello (\d+), Dead (\d+)/))) {
        const def = /POINT_TO_POINT|BROADCAST/.test(t) || !/NON_BROADCAST/.test(t);
        rows.push({ t: l, ex: `Hello every ${m[1]} s, neighbor dropped after ${m[2]} s. Both must match the neighbor's`, day: 27 });
        if (def && (m[1] !== "10" || m[2] !== "40")) faults.push({ day: 27, info: true, msg: `Timers are hello ${m[1]}, dead ${m[2]}, not the default 10 and 40. The neighbor must use the same values` });
      }
      else if ((m = l.match(/Neighbor Count is (\d+), Adjacent neighbor count is (\d+)/))) { rows.push({ t: l, ex: `${m[1]} neighbor(s), ${m[2]} fully adjacent`, day: 26 }); if (m[1] === "0") faults.push({ day: 26, msg: "No OSPF neighbors on this interface" }); }
    }
  } else if (type.id === "status") {
    for (const l of lines) {
      const m = l.match(/^(\S+)\s+(.*?)\s*(connected|notconnect|disabled|err-disabled|inactive|sfpAbsent)\s+(\S+)\s+(\S+)\s+(\S+)\s+(.*)$/);
      if (!m) continue;
      const [, port, , st, vlan, dup, spd] = m;
      let ex = st === "connected" ? `Up in ${vlan === "trunk" ? "trunk mode" : "VLAN " + vlan}` : st === "notconnect" ? "Nothing connected (or the other end is off)" : st === "disabled" ? "Shut down" : st === "err-disabled" ? "Error-disabled (port security, BPDU guard...). Fix the cause, then shutdown and no shutdown" : st;
      ex += `. Duplex ${dup}, speed ${spd}${/^a-/.test(dup) ? " (a- means auto-negotiated)" : ""}`;
      rows.push({ t: l, ex, day: st === "err-disabled" ? 49 : 9 });
      if (st === "err-disabled") faults.push({ day: 49, msg: `${port} is err-disabled` });
      if (/half/.test(dup) && st === "connected") faults.push({ day: 9, msg: `${port} runs half duplex. If the other end is full, that is a duplex mismatch` });
    }
  } else if (type.id === "intf") {
    for (const l of lines) {
      let m;
      if ((m = l.match(/^(\S+) is (up|down|administratively down), line protocol is (up|down)/))) { rows.push({ t: l, ex: m[2] === "up" && m[3] === "up" ? "Working: layer 1 and 2 up" : m[2] === "administratively down" ? "Shut down. Type no shutdown" : m[2] === "down" ? "Layer 1 down: cable or the other end" : "Layer 1 up, layer 2 down", day: 9 }); if (m[2] !== "up" || m[3] !== "up") faults.push({ day: 9, msg: `${m[1]} is ${m[2]}/${m[3]}` }); }
      else if ((m = l.match(/(Full|Half)-duplex, (\S+)/i))) { rows.push({ t: l, ex: `${m[1]} duplex at ${m[2]}`, day: 9 }); if (/half/i.test(m[1])) faults.push({ day: 9, info: true, msg: "Half duplex: check that the other end matches" }); }
      else if ((m = l.match(/(\d+) runts, (\d+) giants/))) rows.push({ t: l, ex: `Runts are frames under 64 bytes, giants are over 1518. Usually collisions or an MTU problem`, day: 9 });
      else if ((m = l.match(/(\d+) input errors, (\d+) CRC/))) { rows.push({ t: l, ex: "CRC errors mean frames arrived damaged: usually a bad cable or interference", day: 9 }); if (+m[2] > 0) faults.push({ day: 9, msg: `${m[2]} CRC errors: check or replace the cable` }); }
      else if ((m = l.match(/(\d+) output errors, (\d+) collisions/))) rows.push({ t: l, ex: "Collisions only happen at half duplex", day: 9 });
      else if ((m = l.match(/(\d+) late collision/))) { rows.push({ t: l, ex: "Late collisions: the classic sign of a duplex mismatch", day: 9 }); if (+m[1] > 0) faults.push({ day: 9, msg: `${m[1]} late collisions: duplex mismatch` }); }
    }
  } else if (type.id === "etherchannel") {
    for (const l of lines) {
      const m = l.match(/^(\d+)\s+(Po\d+)\((\w+)\)\s+(\S+)\s+(.*)$/);
      if (!m) continue;
      const flags = m[3], ports = m[5].trim().split(/\s+/);
      const bad = ports.filter(p => !/\(P\)/.test(p));
      rows.push({ t: l, ex: `${m[2]} (${flags.includes("U") ? "in use" : "not in use"}${flags.includes("S") ? ", layer 2" : flags.includes("R") ? ", layer 3" : ""}${flags.includes("D") ? ", down" : ""}) using ${m[4] === "-" ? "static mode on" : m[4]}. Ports: ${ports.map(p => p.replace(/\((\w)\)/, (x, f) => ({ P: " bundled", I: " stand-alone", s: " suspended", D: " down", H: " hot-standby" }[f] || " " + f))).join(", ")}`, day: 23 });
      if (bad.length) faults.push({ day: 23, msg: `${bad.join(", ")} not bundled in ${m[2]}: check that both ends use the same mode, speed, duplex and VLANs` });
    }
  }
  return { type, rows, faults };
}

// Examples for the Try an example buttons. The config has faults on purpose.
const CONFIG_SAMPLE = `hostname R1
enable password cisco
ip domain name example.com
username admin secret Str0ngPass
!
interface GigabitEthernet0/0
 description to SW1
 ip address 192.168.1.1 255.255.255.0
 ip access-group 10 in
!
interface GigabitEthernet0/1
 description to ISP
 ip address 203.0.113.2 255.255.255.252
 ip nat outside
 shutdown
!
interface GigabitEthernet0/2
 ip address 192.168.1.129 255.255.255.128
!
router ospf 1
 network 192.168.1.0 255.255.255.0 area 0
!
ip nat inside source list 1 interface GigabitEthernet0/1 overload
access-list 1 permit 192.168.1.0 0.0.0.255
ip route 0.0.0.0 0.0.0.0 203.0.113.1
!
line vty 0 4
 login local
 transport input telnet ssh
!
end`;
const OUTPUT_SAMPLES = {
  ipbrief: `R1#show ip interface brief
Interface              IP-Address      OK? Method Status                Protocol
GigabitEthernet0/0     192.168.1.1     YES manual up                    up
GigabitEthernet0/1     10.0.12.1       YES manual up                    down
GigabitEthernet0/2     unassigned      YES unset  administratively down down
Loopback0              1.1.1.1         YES manual up                    up`,
  route: `R1#show ip route
Gateway of last resort is 10.0.12.2 to network 0.0.0.0

S*    0.0.0.0/0 [1/0] via 10.0.12.2
      10.0.0.0/8 is variably subnetted, 2 subnets, 2 masks
C        10.0.12.0/30 is directly connected, GigabitEthernet0/1
L        10.0.12.1/32 is directly connected, GigabitEthernet0/1
      172.16.0.0/24 is subnetted, 1 subnets
O IA     172.16.5.0 [110/3] via 10.0.12.2, 00:12:41, GigabitEthernet0/1
      192.168.1.0/24 is variably subnetted, 2 subnets, 2 masks
C        192.168.1.0/24 is directly connected, GigabitEthernet0/0
L        192.168.1.1/32 is directly connected, GigabitEthernet0/0
O     192.168.2.0/24 [110/2] via 10.0.12.2, 00:12:41, GigabitEthernet0/1`,
  vlan: `SW1#show vlan brief
VLAN Name                             Status    Ports
---- -------------------------------- --------- -------------------------------
1    default                          active    Gi0/5, Gi0/6
10   SALES                            active    Gi0/1, Gi0/2
20   ENGINEERING                      active    Gi0/3
30   GUEST                            active
1002 fddi-default                     act/unsup
1003 token-ring-default               act/unsup
1004 fddinet-default                  act/unsup
1005 trnet-default                    act/unsup`,
  trunk: `SW1#show interfaces trunk
Port        Mode             Encapsulation  Status        Native vlan
Gi0/24      on               802.1q         trunking      1

Port        Vlans allowed on trunk
Gi0/24      1-4094

Port        Vlans allowed and active in management domain
Gi0/24      1,10,20,30

Port        Vlans in spanning tree forwarding state and not pruned
Gi0/24      1,10,20,30`,
  ospfnbr: `R1#show ip ospf neighbor
Neighbor ID     Pri   State           Dead Time   Address         Interface
2.2.2.2           1   FULL/DR         00:00:33    192.168.1.2     GigabitEthernet0/0
3.3.3.3           1   2WAY/DROTHER    00:00:38    192.168.1.3     GigabitEthernet0/0
4.4.4.4           0   FULL/  -        00:00:35    10.0.14.2       GigabitEthernet0/1
5.5.5.5           1   EXSTART/BDR     00:00:31    192.168.1.5     GigabitEthernet0/0`,
  status: `SW1#show interfaces status
Port      Name               Status       Vlan       Duplex  Speed Type
Gi0/1     PC1                connected    10         a-full a-1000 10/100/1000BaseTX
Gi0/2                        notconnect   10           auto   auto 10/100/1000BaseTX
Gi0/3     Printer            err-disabled 20           auto   auto 10/100/1000BaseTX
Gi0/4                        connected    20         a-half  a-100 10/100/1000BaseTX
Gi0/24    Uplink             connected    trunk      a-full a-1000 10/100/1000BaseTX`,
  intf: `SW1#show interfaces g0/4
GigabitEthernet0/4 is up, line protocol is up (connected)
  Hardware is Gigabit Ethernet, address is 0011.2233.4404 (bia 0011.2233.4404)
  Half-duplex, 100Mb/s, media type is 10/100/1000BaseTX
     12 runts, 0 giants, 0 throttles
     301 input errors, 289 CRC, 0 frame, 0 overrun, 0 ignored
     2210 output errors, 950 collisions, 2 interface resets
     0 babbles, 640 late collision, 0 deferred`,
  ipint: `R1#show ip interface g0/0
GigabitEthernet0/0 is up, line protocol is up
  Internet address is 192.168.1.1/24
  Broadcast address is 255.255.255.255
  Helper address is 10.0.0.5
  MTU is 1500 bytes
  Outgoing access list is 101
  Inbound  access list is not set`,
  ospfint: `R1#show ip ospf interface g0/0
GigabitEthernet0/0 is up, line protocol is up
  Internet Address 10.0.12.1/30, Area 0, Attached via Network Statement
  Process ID 1, Router ID 1.1.1.1, Network Type BROADCAST, Cost: 1
  Transmit Delay is 1 sec, State DR, Priority 1
  Timer intervals configured, Hello 10, Dead 40, Wait 40, Retransmit 5
  Neighbor Count is 0, Adjacent neighbor count is 0`,
  etherchannel: `SW1#show etherchannel summary
Flags:  D - down        P - bundled in port-channel
        I - stand-alone s - suspended
        S - Layer2      U - in use
Number of channel-groups in use: 2
Number of aggregators:           2

Group  Port-channel  Protocol    Ports
------+-------------+-----------+-----------------------------------------------
1      Po1(SU)         LACP      Gi0/1(P)    Gi0/2(P)
2      Po2(SD)         -         Gi0/3(D)    Gi0/4(s)`
};
if (typeof module !== "undefined") module.exports = { CONFIG_SAMPLE, OUTPUT_SAMPLES, explainConfig, explainOutput, CFG_RULES, OUTPUT_TYPES, ROUTE_CODES };
