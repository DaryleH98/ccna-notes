// A copy of tools/iostables.js, written by tools/examples.js. Do not edit: change tools/iostables.js.
// The IOS tables the device examples show, and how to read each one as rows of named values for a phone in portrait,
// where an 80 column table does not fit. Each table is listed by its heading line, exactly as IOS prints it, with the
// column where each value starts. They were set by hand against the real IOS layouts (and the CLI lab's simulator,
// which prints them the same way): a heading in this list is never guessed at.
//
// split(lines) turns an example's output into blocks: a plain line, or a table with its rows cut into cells. The build
// (tools/examples.js) fails if a line looks like a table heading that is not listed here, or if a row does not cut
// cleanly (a cut inside a value), so a new table is added here, checked, before it can show.
const TABLES = [
  // show ip interface brief
  { head: "Interface              IP-Address      OK? Method Status                Protocol", at: [0, 23, 39, 43, 50, 72] },
  // show ip ospf interface brief
  { head: "Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C", at: [0, 13, 19, 35, 54, 60, 66] },
  // show ip ospf neighbor (Pri is right aligned under its heading)
  { head: "Neighbor ID     Pri   State           Dead Time   Address         Interface", at: [0, 16, 22, 38, 50, 66] },
  // show standby brief
  { head: "Interface   Grp  Pri P State   Active          Standby         Virtual IP", at: [0, 12, 17, 21, 23, 31, 47, 63] },
  // show vrrp brief
  { head: "Interface          Grp Pri Time  Own Pre State   Master addr     Group addr", at: [0, 19, 23, 27, 33, 37, 41, 49, 65] },
  // show cdp neighbors
  { head: "Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID", at: [0, 17, 35, 46, 58, 68] },
  // show lldp neighbors
  { head: "Device ID           Local Intf     Hold-time  Capability      Port ID", at: [0, 20, 35, 46, 62] },
  // show hosts
  { head: "Host                      Port  Flags      Age Type   Address(es)", at: [0, 26, 32, 43, 47, 54] },
  // show ip dhcp binding (its heading takes three lines; the second column is named by the first)
  { head: "IP address      Client-ID/              Lease expiration        Type       State      Interface", at: [0, 16, 40, 64, 75, 86],
    more: ["                Hardware address/", "                User name"], names: ["IP address", "Client-ID", "Lease expiration", "Type", "State", "Interface"] },
  // show ip nat translations
  { head: "Pro Inside global      Inside local       Outside local      Outside global", at: [0, 4, 23, 42, 61] },
  // show mac address-table (a dashed rule under the heading)
  { head: "Vlan    Mac Address       Type        Ports", at: [0, 8, 26, 38], rule: true },
  // show arp
  { head: "Protocol  Address          Age (min)  Hardware Addr   Type   Interface", at: [0, 10, 27, 38, 54, 61] },
  // show ipv6 neighbors: the IPv6 address column is wide (an address can be 39 characters)
  { head: "IPv6 Address                              Age Link-layer Addr State Interface", at: [0, 42, 46, 62, 68] },
  // show interfaces description
  { head: "Interface                      Status         Protocol Description", at: [0, 31, 46, 55] },
  // show interfaces status (Speed and Type values start a column left of their headings, as on IOS)
  { head: "Port      Name               Status       Vlan       Duplex  Speed  Type", at: [0, 10, 29, 42, 53, 60, 67] },
  // show interfaces status err-disabled
  { head: "Port      Name               Status       Reason               Err-disabled Vlans", at: [0, 10, 29, 42, 63] },
  // show vlan brief (a dashed rule; a long port list goes on under the Ports column)
  { head: "VLAN Name                             Status    Ports", at: [0, 5, 38, 48], rule: true },
  // show spanning-tree (a dashed rule; IOS glues BKN* to the cost, "BKN*4")
  { head: "Interface           Role Sts Cost      Prio.Nbr Type", at: [0, 20, 25, 29, 39, 48], rule: true },
  // show spanning-tree summary
  { head: "Name                   Blocking Listening Learning Forwarding STP Active", at: [0, 23, 31, 41, 50, 61], rule: true },
  // show etherchannel summary (its rule has + where the columns meet)
  { head: "Group  Port-channel  Protocol    Ports", at: [0, 7, 21, 33], rule: true },
  // show ip route on a switch that does not route: the heading of an empty cache, then a sentence, no rows
  { head: "Host               Gateway           Last Use    Total Uses  Interface", at: [0, 19, 37, 49, 61], plain: true },
  // show ipv6 ospf neighbor
  { head: "Neighbor ID     Pri   State           Dead Time   Interface ID    Interface", at: [0, 16, 22, 38, 50, 66] },
  // show power inline (a second heading line, then a dashed rule)
  { head: "Interface Admin  Oper       Power   Device              Class Max", at: [0, 10, 17, 28, 36, 56, 62], more: ["                            (Watts)"], rule: true,
    names: ["Interface", "Admin", "Oper", "Power (W)", "Device", "Class", "Max"] },
  // show port-security (a second heading line, then a dashed rule)
  { head: "Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action", at: [0, 13, 28, 41, 60], more: ["                (Count)       (Count)          (Count)"], rule: true,
    names: ["Secure Port", "MaxSecureAddr", "CurrentAddr", "SecurityViolation", "Security Action"] },
  // show ip dhcp snooping: the trusted and rate limited ports
  { head: "Interface                  Trusted    Allow option    Rate limit (pps)", at: [0, 27, 38, 54], rule: true },
  // show ip dhcp snooping binding
  { head: "MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface", at: [0, 20, 37, 49, 64, 70], rule: true },
  // show ip arp inspection interfaces (indented by one space)
  { head: " Interface        Trust State     Rate (pps)    Burst Interval", at: [0, 18, 34, 44], rule: true },
  // show storm-control
  { head: "Interface  Filter State   Upper        Lower        Current", at: [0, 11, 26, 39, 52], rule: true },
  // show ipv6 nd raguard policy: where the policy is applied
  { head: "Target               Type  Policy               Feature        Target range", at: [0, 21, 27, 48, 63] },
  // the hand written exhibits on cards, CLI lab drills and exam questions, each heading exactly as written (shortened
  // from the IOS layout); the columns were set by hand and every row of every exhibit is checked against them
  { head: "Port      Name               Status       Vlan       Duplex  Speed Type", at: [0, 10, 29, 42, 53, 60, 67] },
  { head: "Interface  Role Sts Cost  Prio.Nbr Type", at: [0, 11, 16, 20, 26, 35] },
  { head: "Group  Port-channel  Protocol  Ports", at: [0, 7, 21, 31] },
  { head: "Neighbor ID  Pri State        Address", at: [0, 13, 17, 30] },
  { head: "Device ID  Local Intrfce  Holdtme  Capability  Platform  Port ID", at: [0, 11, 26, 35, 47, 57] },
  { head: "Pro Inside global    Inside local     Outside local  Outside global", at: [0, 4, 21, 38, 53] },
  { head: "Interface Grp Pri P State   Active    Standby Virtual IP", at: [0, 10, 14, 18, 20, 28, 38, 46] },
  { head: "Port   Temp  Voltage  Tx Power  Rx Power", at: [0, 7, 13, 22, 32] },
  { head: "Vlan  Mac Address     Type     Ports", at: [0, 6, 22, 31] },
  { head: "Protocol  Address       Age (min)  Hardware Addr   Type  Interface", at: [0, 10, 24, 35, 51, 57] },
  { head: "Interface   IP-Address   OK? Method Status                Protocol", at: [0, 12, 25, 29, 36, 58] },
  { head: "Port   Name  Status     Vlan  Duplex  Speed  Type", at: [0, 7, 13, 24, 30, 38, 45] },
  { head: "VLAN Name      Status    Ports", at: [0, 5, 15, 25], rule: true },
  { head: "Port    Mode   Encapsulation  Status    Native vlan", at: [0, 8, 15, 30, 40] },
  { head: "Interface    IP-Address  OK? Method Status  Protocol", at: [0, 13, 25, 29, 36, 44] },
  { head: "Neighbor ID  Pri  State     Dead Time  Address    Interface", at: [0, 13, 18, 28, 39, 50] },
  { head: "Neighbor ID  Pri  State           Dead Time  Address   Interface", at: [0, 13, 18, 34, 45, 55] },
  { head: "Interface   Grp  Pri P State   Active   Standby    Virtual IP", at: [0, 12, 17, 21, 23, 31, 40, 51] },
  { head: "IP address    Client-ID/Hardware address  Lease expiration      Type", at: [0, 14, 42, 64] },
  { head: "Pro Inside global       Inside local        Outside local      Outside global", at: [0, 4, 24, 44, 63] },
  { head: "MacAddress          IpAddress     Lease(sec)  Type           VLAN  Interface", at: [0, 20, 34, 46, 61, 67] },
  { head: "Neighbor ID  Pri  State     Dead Time  Interface ID  Interface", at: [0, 13, 18, 28, 39, 53] },
  { head: "Interface  Grp  A-F Pri  Time Own Pre State   Master addr  Group addr", at: [0, 11, 16, 20, 25, 30, 34, 38, 46, 59] },
  { head: "Interface  Filter State   Upper     Lower     Current", at: [0, 11, 26, 36, 46] },
  // show spanning-tree bridge (Protocol values start a column left of the heading, as on IOS)
  { head: "Vlan                         Bridge ID              Time  Age  Dly  Protocol", at: [0, 17, 51, 58, 63, 67], rule: true,
    names: ["Vlan", "Bridge ID", "Hello Time", "Max Age", "Fwd Delay", "Protocol"] },
  // show interfaces transceiver: the heading's last line, with the units (the two above it show as plain lines); the
  // readings are right aligned, so they can start a column left of their headings
  { head: "Port       (Celsius)    (Volts)  (mA)      (dBm)     (dBm)", at: [0, 11, 24, 33, 42, 52], rule: true,
    names: ["Port", "Temperature (C)", "Voltage (V)", "Current (mA)", "Tx Power (dBm)", "Rx Power (dBm)"] },
  // tables in scenario questions that are not IOS output: a host addressing plan, and a WLC's access point list
  { head: "Host   IP address        Mask               Gateway", at: [0, 7, 25, 44] },
  { head: "AP Name    Slot  Band    Channel  Tx Power  Clients  Ch Util", at: [0, 11, 17, 25, 34, 44, 53] },
  // show interfaces trunk, its four parts
  { head: "Port        Mode             Encapsulation  Status        Native vlan", at: [0, 12, 29, 44, 58] },
  { head: "Port        Vlans allowed on trunk", at: [0, 12] },
  { head: "Port        Vlans allowed and active in management domain", at: [0, 12] },
  { head: "Port        Vlans in spanning tree forwarding state and not pruned", at: [0, 12] }
];
const BY_HEAD = new Map(TABLES.map(t => [t.head, t]));
// a line that looks like a table heading: words in columns, no digits, not a prompt, a log message or a sentence
const looksLikeHead = l => /[A-Za-z]/.test(l) && !/\d/.test(l) && !/^\s|^%|^\*|[#>]|:\s|\.$/.test(l) && /\S {2,}\S/.test(l) && l.trim().split(/\s{2,}/).length >= 3;
// a heading by alignment, for one with digits or single spaces (show ipv6 neighbors: "IPv6 Address   Age Link-layer Addr ..."):
// the next line's values start where at least three of its words start, past the first column
const starts = l => [...String(l).matchAll(/(^|\s)(\S)/g)].map(m => m.index + m[1].length);
const alignedHead = (l, next) => !!next && /[A-Za-z]{3}/.test(l) && !/^\s|^%|^\*|[#>]|:\s|\.$|\d[.\/:]|\[\d|^[A-Z]\*?\s/.test(l) && !/^\s*$/.test(next) && starts(l).length >= 3 &&
  starts(l).filter(c => c > 0 && starts(next).includes(c)).length >= 3 && !/[A-Za-z]{3}/.test(String(next).replace(/\b(REACH|STALE|DELAY|PROBE|INCMP|up|down|Gi\S*|Fa\S*|Se\S*|Vl\S*|Po\S*|dynamic|static|DYNAMIC|STATIC|ARPA|FULL\S*|active|Active|[A-Z][a-z]+\d\S*)\b/g, "").replace(/[0-9a-fA-F:.\/]+/g, ""));
const isRule = l => /^-+([ +]+-+)+\s*$/.test(l) || /^-{10,}\s*$/.test(l);
const words = s => s.trim().split(/\s+/).filter(Boolean).join(" ");
const nameOf = (t, k) => t.names ? t.names[k] : t.head.slice(t.at[k], t.at[k + 1]).trim();

// cut one row at the table's columns: null if a cut falls inside a value
function cut(row, t) {
  const cells = [];
  for (let k = 0; k < t.at.length; k++) {
    const a = t.at[k], b = t.at[k + 1];
    if (b !== undefined && b < row.length && row[b - 1] !== " " && row[b - 1] !== "*" && row[b] !== " ") return null;
    cells.push((b === undefined ? row.slice(a) : row.slice(a, b)).trim());
  }
  // every character of the row, in order, is in the cells (IOS glues some values, as in BKN*4, so spaces are not compared)
  return cells.join("").replace(/\s+/g, "") === row.replace(/\s+/g, "") ? cells : null;
}

// the blocks of one example: { line, n: its line number } or { table: names, rows: [[cell]], at: where each column
// starts, n: each row's line number }; problems lists what could not be read
function split(lines) {
  const out = [], problems = [];
  for (let k = 0; k < lines.length;) {
    const l = lines[k], t = BY_HEAD.get(l.trimEnd());
    if (!t) { if (looksLikeHead(l) || alignedHead(l, lines[k + 1])) problems.push(`a table heading that tools/iostables.js does not list: "${l}"`); out.push({ line: l, n: k }); k++; continue; }
    if (t.plain) { out.push({ line: l, n: k }); k++; continue; }
    let j = k + 1;
    for (const m of t.more || []) { if ((lines[j] || "").trim() !== m.trim()) problems.push(`"${l}" should go on with "${m}"`); j++; }
    if (isRule(lines[j] || "")) j++;
    const rows = [], at = [];
    for (; j < lines.length; j++) {
      const r = lines[j];
      if (!r.trim() || BY_HEAD.has(r.trimEnd()) || /^\S+[#>]/.test(r) || /^\*\w{3} /.test(r) || /^Total /.test(r) || /^%/.test(r) || isRule(r)) break;
      // a line with text only in the last column carries on the row above (show vlan brief's ports)
      if (rows.length && !r.slice(0, t.at[t.at.length - 1]).trim()) { const last = rows[rows.length - 1]; last[last.length - 1] = [last[last.length - 1], r.trim()].filter(Boolean).join(", "); continue; }
      const cells = cut(r, t);
      if (!cells) { problems.push(`a row of "${l.trim().split(/\s{2,}/)[0]}…" that does not fit its columns: "${r}"`); rows.push(null); continue; }
      rows.push(cells); at.push(j);
    }
    out.push({ table: t.at.map((_, n) => nameOf(t, n)), rows: rows.filter(Boolean), at: t.at, n: at });
    k = j;
  }
  return { blocks: out, problems };
}
// in Node (the build and the tests) and in the browser (anki/iostables.js and cli-lab/iostables.js are copies, written
// by tools/examples.js), where exhibits are split as they are drawn
if (typeof module !== "undefined") module.exports = { TABLES, split, cut, looksLikeHead };
else globalThis.IOSTABLES = { TABLES, split, cut, looksLikeHead };
