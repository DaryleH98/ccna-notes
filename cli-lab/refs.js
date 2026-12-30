/* Quick reference sheets for CCNA 200-301 v2.0. Each sheet names the JITL day that teaches it. */
const REF_SHEETS = [
  { id: "ad", title: "Administrative distance", day: 24, note: "Lower is trusted more. AD picks between protocols; metric picks between routes from one protocol.",
    head: ["Source", "AD"], rows: [["Connected", "0"], ["Static", "1"], ["eBGP", "20"], ["EIGRP (internal)", "90"], ["OSPF", "110"], ["IS-IS", "115"], ["RIP", "120"], ["EIGRP (external)", "170"], ["iBGP", "200"], ["Unusable (never installed)", "255"]] },
  { id: "codes", title: "Routing table codes", day: 11, note: "The letter at the start of each line in show ip route.",
    head: ["Code", "Meaning"], rows: [["C", "Connected network"], ["L", "Local: the router's own address, as a /32"], ["S", "Static"], ["S*", "Static default route (* marks a candidate default)"], ["O", "OSPF, same area"], ["O IA", "OSPF, another area"], ["O E1 / O E2", "OSPF external type 1 / 2"], ["D", "EIGRP"], ["D EX", "EIGRP external"], ["R", "RIP"], ["B", "BGP"]] },
  { id: "ports", title: "Well-known ports", day: 30, note: "Know the number, and whether it is TCP or UDP.",
    head: ["Protocol", "Port", "Transport"], rows: [["FTP data / control", "20 / 21", "TCP"], ["SSH, SCP, SFTP", "22", "TCP"], ["Telnet", "23", "TCP"], ["SMTP", "25", "TCP"], ["DNS", "53", "UDP (TCP for big replies)"], ["DHCP server / client", "67 / 68", "UDP"], ["TFTP", "69", "UDP"], ["HTTP", "80", "TCP"], ["POP3", "110", "TCP"], ["NTP", "123", "UDP"], ["SNMP agent / traps", "161 / 162", "UDP"], ["HTTPS", "443", "TCP"], ["Syslog", "514", "UDP"]] },
  { id: "osi", title: "OSI and TCP/IP layers", day: 3, note: "PDU names and where common devices and protocols sit.",
    head: ["OSI layer", "TCP/IP", "PDU", "Examples"], rows: [["7 Application", "Application", "Data", "HTTP, DNS, SSH"], ["6 Presentation", "Application", "Data", "Encryption, formats"], ["5 Session", "Application", "Data", "Sessions between apps"], ["4 Transport", "Transport", "Segment (TCP) / datagram (UDP)", "TCP, UDP, ports"], ["3 Network", "Internet", "Packet", "IP, routers"], ["2 Data link", "Link", "Frame", "Ethernet, MAC, switches"], ["1 Physical", "Link", "Bits", "Cables, hubs, signals"]] },
  { id: "syslog", title: "Syslog severity levels", day: 41, note: "logging trap 4 sends levels 0 to 4. Memory aid: Every Awesome Cisco Engineer Will Need Ice cream Daily.",
    head: ["Level", "Name"], rows: [["0", "Emergency"], ["1", "Alert"], ["2", "Critical"], ["3", "Error"], ["4", "Warning"], ["5", "Notice"], ["6", "Informational"], ["7", "Debugging"]] },
  { id: "stp", title: "Spanning tree", day: 20, note: "Lowest bridge ID wins root; lowest root cost picks the root port. Timers: hello 2 s, forward delay 15 s, max age 20 s.",
    head: ["Item", "Value"], rows: [["Port cost 10 Mb/s", "100"], ["Port cost 100 Mb/s", "19"], ["Port cost 1 Gb/s", "4"], ["Port cost 10 Gb/s", "2"], ["STP states", "Blocking, listening (15 s), learning (15 s), forwarding, disabled"], ["RSTP states", "Discarding, learning, forwarding"], ["RSTP roles", "Root, designated, alternate, backup"], ["Default bridge priority", "32768 (+ VLAN ID), set in steps of 4096"]] },
  { id: "ipv6", title: "IPv6 address types", day: 32, note: "Shorten by dropping leading zeros and replacing one run of all-zero groups with ::.",
    head: ["Type", "Prefix"], rows: [["Global unicast", "2000::/3"], ["Unique local", "FC00::/7 (FD00::/8 in use)"], ["Link-local", "FE80::/10"], ["Multicast", "FF00::/8"], ["All nodes / all routers", "FF02::1 / FF02::2"], ["OSPFv3 routers / DRs", "FF02::5 / FF02::6"], ["Loopback", "::1"], ["Unspecified", "::"]] },
  { id: "masks", title: "Prefix, mask and wildcard", day: 13, note: "Wildcard = 255.255.255.255 − mask.",
    head: ["Prefix", "Mask", "Wildcard", "Hosts"], rows: [8, 16, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32].map(p => { const m = p === 0 ? "0.0.0.0" : [24, 16, 8, 0].map(b => (((0xffffffff << (32 - p)) >>> 0) >>> b) & 255).join("."); return ["/" + p, m, m.split(".").map(o => 255 - o).join("."), p >= 31 ? (p === 31 ? "2 (point-to-point)" : "1 (host)") : String(2 ** (32 - p) - 2)]; }) }
];

// Command of the day: the same command all day, chosen from type and command cards up to your course day (v2.0 topics only)
function commandOfDay(items, done, key, isV2) {
  const pool = items.filter(i => (i.kind === "type" || i.kind === "recall") && i.day >= 1 && i.day <= Math.max(1, done) && (!isV2 || isV2(i)));
  if (!pool.length) return null;
  return pool[parseInt(hash("cotd" + key), 36) % pool.length];
}
// IOS modes: built from the shared mode list (modes.js), so the sheet and the tap-a-prompt popups always agree
if (typeof PROMPTS !== "undefined") REF_SHEETS.unshift({ id: "modes", title: "IOS modes", day: 4, note: "Where each prompt puts you, how you got there, what you type there, and the mistake that costs marks. Tap any prompt in the notes, the cards or the terminal for the same help.",
  head: ["Prompt", "Mode", "Reached with", "Example commands", "Common mistake"], rows: PROMPTS.table(), cards: true });   // too wide for a table on a phone
if (typeof module !== "undefined") module.exports = { REF_SHEETS, commandOfDay };
