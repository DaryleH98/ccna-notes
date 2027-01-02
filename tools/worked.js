// The working behind the practice exam's arithmetic questions: shown in the review as "How to work it", with a reason
// under each wrong option. Keyed by question id; each wrong option's reason is keyed by the option's own text, so a
// changed option fails the build instead of showing the wrong reason. Routing table questions get theirs from steps().
// tests/unit/worked.test.js checks every sum, and that every question with arithmetic is here.
const WORKED = {
  "q7-1": [["Write the value of each bit, from the left: 128, 64, 32, 16, 8, 4, 2, 1.", "11100000 has a 1 in the first three places: 128 + 64 + 32 = 224."]],
  "q7-2": [["/24 leaves 32 − 24 = 8 host bits.", "8 bits give 2 to the power of 8 = 256 addresses.", "Take away the network and the broadcast address: 256 − 2 = 254."],
    { "256": "That counts the network and broadcast addresses too.", "255": "Only one address was taken away. Two are reserved.", "252": "Two too many were taken away." }],
  "q7-3": [["/24 means the first three octets are the network: 192.168.5.", "The last octet is the host part. The broadcast has every host bit set to 1, and 8 ones are 255.", "So the broadcast is 192.168.5.255."],
    { "192.168.5.1": "That is the first usable host.", "192.168.5.254": "That is the last usable host, one below the broadcast.", "192.168.5.0": "That is the network address, all host bits 0." }],
  "q7-4": [["The three private ranges: 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16.", "For /12, the second octet keeps 4 bits. Mask 240, so the block is 256 − 240 = 16.", "From 16: 16 + 16 − 1 = 31. The range is 172.16 to 172.31, and 20 is inside."],
    { "192.169.1.1": "The private range is 192.168, not 192.169.", "11.0.0.1": "Only the 10 network is private.", "172.32.1.1": "32 is one past the end of the range, 31." }],
  "q8-8": [["30 bits: 3 full octets use 3 × 8 = 24, so 30 − 24 = 6 bits are left.", "The first 6 bit values: 128 + 64 + 32 + 16 + 8 + 4 = 252.", "The mask is 255.255.255.252."],
    { "255.255.255.248": "That is /29.", "255.255.255.254": "That is /31.", "255.255.255.240": "That is /28." }],
  "q11-1": [["Which routes contain 10.1.1.55? 10.0.0.0/8: yes, the first octet is 10. 10.1.0.0/16: yes, 10.1. 10.1.1.0/24: yes, 10.1.1.", "All three match, so take the one with the longest prefix: /24."],
    { "10.0.0.0/8": "It matches, but it is the least specific of the three.", "The one with the lowest AD": "AD (administrative distance) only chooses between routes to the same prefix.", "10.1.0.0/16": "It matches, but /24 is longer than /16." }],
  "q13-1": [["/27 uses 27 − 24 = 3 bits of the last octet: 128 + 64 + 32 = 224. The mask is 255.255.255.224.", "Block size: 256 − 224 = 32.", "Count in 32s: 0, 32, 64, 96, 128. 100 is between 96 and 128.", "So the network is 192.168.5.96, and the block runs to .127."],
    { "192.168.5.64": "That block ends at .95, and 100 is past it.", "192.168.5.100": "That is the host itself. 100 is not a multiple of 32.", "192.168.5.128": "That is the next block. It starts after 100." }],
  "q13-2": [["/28 uses 28 − 24 = 4 bits of the last octet: 128 + 64 + 32 + 16 = 240.", "Block size: 256 − 240 = 16.", "Count in 16s: 0, 16, 32, 48. 33 is between 32 and 48, so the network is 10.1.1.32.", "The broadcast is one below the next block: 48 − 1 = 47."],
    { "10.1.1.48": "That is the next network address.", "10.1.1.31": "That is the broadcast of the block before.", "10.1.1.63": "That is the broadcast of the block after." }],
  "q13-3": [["/29 leaves 32 − 29 = 3 host bits.", "3 bits give 2 × 2 × 2 = 8 addresses.", "Take away network and broadcast: 8 − 2 = 6."],
    { "14": "That is a /28.", "4": "Two too many were taken away.", "8": "That counts the network and broadcast addresses too." }],
  "q13-4": [["50 hosts + network + broadcast: 50 + 2 = 52 addresses.", "Powers of 2: 32 is too small, 64 fits. 64 is 2 to the power of 6, so 6 host bits.", "Prefix: 32 − 6 = 26. Last octet of the mask: 256 − 64 = 192."],
    { "255.255.255.240": "A /28 has 14 hosts.", "255.255.255.224": "A /27 has 30 hosts.", "255.255.255.128": "A /25 has 126 hosts: enough, but it wastes more." }],
  "q13-5": [["/26 has the mask 192 in the last octet. Block size: 256 − 192 = 64.", "The block starts at 64 and the next one at 64 + 64 = 128. So it runs from .64 to .127.", ".64 is the network and .127 the broadcast. Hosts are .65 to .126, and 100 is inside."],
    { "192.168.10.127": "That is the broadcast.", "192.168.10.64": "That is the network address.", "192.168.10.128": "That is the next subnet's network address." }],
  "q13-6": [["Borrowed bits: 28 − 24 = 4.", "Each borrowed bit doubles the number of subnets: 2 × 2 × 2 × 2 = 16."],
    { "8": "That is 3 borrowed bits, a /27.", "4": "4 is the number of bits borrowed, not the number of subnets.", "32": "That is 5 borrowed bits, a /29." }],
  "q13-7": [["A link between two routers needs 2 addresses.", "/30 leaves 32 − 30 = 2 host bits: 2 × 2 = 4 addresses, and 4 − 2 = 2 hosts."],
    { "/24": "254 hosts for 2 routers wastes 252.", "/32": "One single address, so the other router has none.", "/28": "14 hosts for 2 routers wastes 12." }],
  "q13-8": [["/29 has the mask 248 in the last octet. Block size: 256 − 248 = 8.", "Count in 8s: 0, 8, 16, 24.", "The host, 14, is in .8 to .15. The gateway, 17, is in .16 to .23.", "Different subnets, and a host can only use a gateway in its own."],
    { "The gateway is a broadcast address": "The broadcast of that block is .23.", "/29 does not allow gateways": "Any usable address can be a gateway. A /29 has 6.", "The mask is invalid": "255.255.255.248 is a normal mask." }],
  "q14-1": [["/21 ends in the third octet: 21 − 16 = 5 bits. 128 + 64 + 32 + 16 + 8 = 248.", "Block size: 256 − 248 = 8, in the third octet.", "Count in 8s: 64, 72, 80. 77 is between 72 and 80.", "Network: third octet 72, and the octet after it 0. 172.16.72.0."],
    { "172.16.64.0": "That block ends at 71, and 77 is past it.", "172.16.76.0": "76 is a multiple of 4. That would be a /22.", "172.16.77.0": "That is the answer for a /24." }],
  "q14-2": [["/22 ends in the third octet: 22 − 16 = 6 bits. 128 + 64 + 32 + 16 + 8 + 4 = 252.", "Block size: 256 − 252 = 4, in the third octet.", "Count in 4s: 0, 4, 8. 6 is between 4 and 8, so the block is 4 to 7.", "Broadcast: the last value of the third octet, 7, and 255 after it. 10.5.7.255."],
    { "10.5.8.255": "8 starts the next block.", "10.5.4.255": "4 is where the block starts, not where it ends.", "10.5.6.255": "That is the answer for a /24." }],
  "q14-3": [["2 full octets use 2 × 8 = 16 bits. 20 − 16 = 4 bits are left for the third octet.", "The first 4 bit values: 128 + 64 + 32 + 16 = 240.", "The last octet has no mask bits, so it is 0: 255.255.240.0."],
    { "255.255.248.0": "That is /21, one bit more.", "255.255.255.240": "That is /28: the 240 is one octet too far right.", "255.255.224.0": "That is /19, one bit less." }],
  "q14-4": [["/23 leaves 32 − 23 = 9 host bits.", "2 to the power of 8 is 256, so 9 bits give 256 × 2 = 512.", "Take away network and broadcast: 512 − 2 = 510."],
    { "254": "That is a /24.", "512": "That counts the network and broadcast addresses too.", "1022": "That is a /22." }],
  "q14-5": [["/23 has the mask 254 in the third octet. Block size: 256 − 254 = 2.", "The block starts at 32 and covers 32 and 33. The next one starts at 32 + 2 = 34.", "Network 192.168.32.0, broadcast 192.168.33.255. Every address between them is a host.", "192.168.33.0 is between them. It looks like a network address, but only for a /24."],
    { "192.168.32.0": "That is the network address.", "192.168.33.255": "That is the broadcast.", "192.168.34.1": "34 is in the next block." }],
  "q14-6": [["1000 hosts + network + broadcast: 1000 + 2 = 1002 addresses.", "Powers of 2: 512 is too small, 1024 fits. 1024 is 2 to the power of 10, so 10 host bits.", "Prefix: 32 − 10 = 22. Hosts: 1024 − 2 = 1022."],
    { "/23": "510 hosts, too few.", "/24": "254 hosts, too few.", "/21": "2046 hosts: enough, but it wastes more." }],
  "q14-7": [["/20 ends in the third octet with 240. Block size: 256 − 240 = 16.", "The block starts at 16. The next one starts at 16 + 16 = 32, so this one ends at 32 − 1 = 31.", "Broadcast: 10.10.31.255. One below it is the last host: 10.10.31.254."],
    { "10.10.16.254": "A host in the middle of the range. The block goes on to 31.", "10.10.32.254": "32 is in the next block.", "10.10.31.255": "That is the broadcast." }],
  "q14-8": [["/17 puts 17 − 16 = 1 bit in the third octet: 128.", "Block size: 256 − 128 = 128. The blocks start at 0 and 128.", "130 is past 128, so the network is 172.20.128.0."],
    { "172.20.192.0": "192 is not a multiple of 128.", "172.20.130.0": "That is the answer for a /24.", "172.20.0.0": "That block ends at 127, and 130 is past it." }],
  "q15-2": [["30 PCs + 1 router interface = 31 addresses for hosts.", "Add network and broadcast: 31 + 2 = 33 addresses.", "Powers of 2: 32 is one too small, 64 fits. 64 is 6 host bits: 32 − 6 = 26."],
    { "/27": "30 hosts: enough for the PCs, but not for the router too.", "/28": "14 hosts, too few.", "/25": "126 hosts: enough, but not the smallest." }],
  "q15-3": [["/26 has the mask 192 in the last octet. Block size: 256 − 192 = 64.", "Network addresses are multiples of 64: 0, 64, 128, 192.", "Only 128 is in the list."],
    { "192.168.1.96": "A multiple of 32, not of 64: a host inside .64/26.", "192.168.1.32": "A host inside .0/26.", "192.168.1.160": "A host inside .128/26." }],
  "q15-4": [["A /25 has 2 to the power of 7 = 128 addresses: .0 to .127.", "The next free address is .128.", "A /27 must start on a multiple of 32. 128 ÷ 32 = 4, a whole number, so it may start there."],
    { "10.1.1.126": "That is the last host of the /25.", "10.1.1.160": "Valid, but it skips the free block at .128.", "10.1.1.127": "That is the broadcast of the /25." }],
  "q15-5": [["A /28 has 2 to the power of 4 = 16 addresses. A /30 has 2 × 2 = 4.", "16 ÷ 4 = 4 subnets.", "The quick way: 30 − 28 = 2 bits, and 2 × 2 = 4."],
    { "16": "That is the number of addresses in the /28.", "2": "2 is the number of bits borrowed.", "8": "That is how many /31 subnets fit." }],
  "q15-6": [["12 hosts + network + broadcast: 12 + 2 = 14 addresses.", "Powers of 2: 8 is too small, 16 fits. 16 is 4 host bits: 32 − 4 = 28.", "Last octet of the mask: 256 − 16 = 240."],
    { "255.255.255.224": "A /27 has 30 hosts: enough, but it wastes more.", "255.255.255.252": "A /30 has 2 hosts.", "255.255.255.248": "A /29 has 6 hosts." }],
  "q15-8": [["Sales, .0/25: 128 addresses, .0 to .127.", "HR, .128/26: 64 addresses. 128 + 64 = 192, so it ends at .191.", "IT needs 20 + 2 = 22 addresses, so a block of 32, a /27.", "The next free address is .192. 192 ÷ 32 = 6, a whole number, so the /27 starts there."],
    { "192.168.10.160/27": "Inside HR's block, .128 to .191.", "192.168.10.190/27": "190 is not a multiple of 32, and it is inside HR's block.", "192.168.10.128/27": "HR already starts there." }],
  "q17-7": [["The VLAN ID field is 12 bits: 2 to the power of 12 = 4096 values, 0 to 4095.", "0 and 4095 are reserved: 4096 − 2 = 4094."]],
  "q20-5": [["A valid priority is a multiple of 4096.", "8192 ÷ 4096 = 2, a whole number.", "The values go up in 4096s: 0, 4096, 8192 and so on, up to 61440."],
    { "1000": "Smaller than 4096 and not 0, so it cannot be a multiple.", "30000": "7 × 4096 = 28672 and 8 × 4096 = 32768. 30000 is between them.", "32769": "That is 32768 plus VLAN 1, as the switch shows it. You cannot type it." }],
  "q24-2": [["Does each route contain 10.1.1.20? 10.1.0.0/16: yes. 10.1.1.0/24: yes.", "They are different prefixes, so both are in the table, and the longest match is used: /24, from RIP.", "AD (administrative distance) is only compared when two sources offer the same prefix."],
    { "Both, load shared": "Sharing needs the same prefix and the same metric.", "Neither": "Both contain the address.", "OSPF, lower AD": "110 is lower than 120, but the prefixes differ, so AD is not compared." }],
  "q26-7": [["Mask of a /24: 255.255.255.0.", "Wildcard: take each octet from 255. 255 − 255 = 0 three times, then 255 − 0 = 255. So 0.0.0.255.", "Command: network, address, wildcard, area."],
    { "network 10.5.5.0 255.255.255.0 area 0": "That is the subnet mask. OSPF takes the wildcard.", "ospf network 10.5.5.0/24": "Not an IOS command, and IOS does not take /24 here.", "network 10.5.5.1 area 0": "The wildcard is missing." }],
  "q27-1": [["Cost = reference bandwidth ÷ interface bandwidth.", "The default reference is 100 Mbps, and 1 Gbps is 1000 Mbps. 100 ÷ 1000 is 0.1.", "A cost is never below 1, so it is 1. A 10 Gbps link gets 1 too, which is why the reference is often raised."],
    { "100": "That is 1 Gbps with a reference of 100000 Mbps.", "10": "That is a 10 Mbps link: 100 ÷ 10 = 10.", "4": "4 is the spanning tree cost of 1 Gbps, not the OSPF one." }],
  "q27-7": [["Add the outgoing costs. Path A: 1 + 1 + 10 = 12.", "Path B: 5 + 5 = 10.", "10 is lower than 12, so path B."],
    { "The one with fewer hops": "OSPF does not count hops. RIP does.", "Path A (12)": "12 is the higher total.", "Both": "Sharing needs equal totals." }],
  "q31-2": [["Drop leading zeros in each group: 2001:db8:0:0:0:0:0:1.", "Five groups in a row are zero. Replace them all with one ::", "2001:db8::1. Check: 3 groups are written, so :: stands for 8 − 3 = 5 groups of zeros."],
    { "2001:db8::0001::": ":: is used twice, so nobody can tell how many zeros each one hides.", "2001:db8:0::0:1::": ":: is used twice.", "2001:db8:::1": "Three colons in a row is never valid." }],
  "q31-4": [["Each group is 4 hex digits, and each digit is 4 bits: 4 × 4 = 16 bits for a group.", "64 ÷ 16 = 4 groups.", "Keep the first 4 groups, 2001:db8:1:2, and replace the rest with ::"],
    { "2001:db8:1::/64": "Keeps 3 groups. That is the /48.", "2001:db8::/64": "Keeps 2 groups. That is the /32.", "2001:db8:1:2:3::/64": "Keeps 5 groups, or 80 bits." }],
  "q32-3": [["Split the MAC in half: 0c1a3f and 229b01.", "Put FFFE in the middle: 0c1a:3fff:fe22:9b01.", "Flip the seventh bit of the first byte, the one worth 2. 0c is 0000 1100. Flipped: 0000 1110, which is 0e.", "0e1a:3fff:fe22:9b01."],
    { "0c1a:3fff:fe22:9b01": "FFFE is right, but the seventh bit was not flipped.", "0e1a:3ffe:ff22:9b01": "The bit is right, but FEFF went in, not FFFE.", "0c1a:3ffe:ff22:9b01": "FEFF went in, and the bit was not flipped." }],
  "q34-8": [["/16 is the mask 255.255.0.0.", "Take each octet from 255: 255 − 255 = 0, 255 − 255 = 0, 255 − 0 = 255, 255 − 0 = 255.", "0.0.255.255. A 0 means must match, a 255 means anything."],
    { "0.0.0.255": "That is the wildcard of a /24.", "255.255.0.0": "That is the subnet mask itself.", "0.255.255.255": "That is the wildcard of a /8." }],
  "q44-1": [["The private ranges: 10.0.0.0/8, 172.16.0.0/12 and 192.168.0.0/16.", "172.16.0.0/12 has a block of 16 in the second octet: 16 + 16 − 1 = 31, so 172.16 to 172.31.", "172.16.200.5 is inside."],
    { "172.32.10.1": "32 is one past the end, 31.", "192.169.1.1": "The private range is 192.168.", "100.64.0.1": "100.64.0.0/10 is shared space for providers, not private RFC 1918 space." }],
  "q64-8": [["HSRP version 1 uses 0000.0c07.acXX, where XX is the group in hex.", "10 in hex is a, written with two digits: 0a.", "0000.0c07.ac0a."]],
  "q12-8": [["ARP (Address Resolution Protocol) works on one link at a time, so count the links.", "PC to R1, R1 to R2, R2 to the other host: 3 links, 3 exchanges."]],
  "q22-6": [["The RSTP hello time is 2 seconds.", "A neighbor is lost after 3 missed hellos: 3 × 2 = 6 seconds."]],
  "q27-5": [["The hello interval on Ethernet is 10 seconds.", "The dead interval is four hellos: 4 × 10 = 40 seconds."]],
};
const ip2n = s => s.split(".").reduce((a, o) => a * 256 + +o, 0), n2ip = n => [24, 16, 8, 0].map(b => Math.floor(n / 2 ** b) % 256).join(".");
const last = (net, p) => n2ip(ip2n(net) + 2 ** (32 - p) - 1);
// a routing table question: which routes contain the address, shown as ranges, then the longest prefix
function steps(r) {
  const dst = (r.q.match(/packet for (\S+?)(?: arrives|\?)/) || [])[1]; if (!dst || !/ match(es)? /.test(r.why)) return null;
  const v6 = dst.includes(":"), part = r.why;
  const m = part.match(/routes match \S+: (.*?)\. The longest/), one = part.match(/Only (\S+) \(/), hit = m ? m[1].split(/, | and /) : one ? [one[1]] : []; if (!hit.length) return null;
  const out = [], down = r.q.match(/^(\S+) on R1 goes down/);
  if (down) out.push(`First cross out every route that leaves through ${down[1]}: with the interface down they are gone.`);
  const say = s => { const [net, p] = s.split("/");
    if (+p === 0) return `${s} is the default route: it contains every address, but it is the shortest prefix, so it is used last.`;
    if (v6) return +p === 128 ? `${s} is one single address, and it is the same as the destination.` : `${s}: /${p} is the first ${p / 16} groups, and the destination starts with the same ones, ${net.replace(/::$/, "")}.`;
    return `${s} covers ${net} to ${last(net, +p)}, so it contains ${dst}.`; };
  const onlyDefault = hit.length === 1 && /\/0$/.test(hit[0]);
  if (!onlyDefault) hit.forEach(s => out.push(say(s)));
  // the nearest wrong turn: a route in the table that looks close but does not contain the address
  if (!v6) { const all = [...new Set([...r.x.matchAll(/^\S.*?(\d+\.\d+\.\d+\.\d+)\/(\d+) (?:\[|is directly)/gm)].map(a => a[1] + "/" + a[2]))], near = all.filter(s => !hit.includes(s) && !/\/(0|32)$/.test(s) && s.split(".").slice(0, 2).join() === dst.split(".").slice(0, 2).join() && !(ip2n(dst) >= ip2n(s.split("/")[0]) && ip2n(dst) <= ip2n(last(...s.split("/").map((x, i) => i ? +x : x)))));
    if (near.length) { const [net, p] = near.sort((a, b) => Math.abs(ip2n(a.split("/")[0]) - ip2n(dst)) - Math.abs(ip2n(b.split("/")[0]) - ip2n(dst)))[0].split("/"); out.push(`${net}/${p} looks close, but it covers ${net} to ${last(net, +p)}, so it does not contain ${dst}.`); } }
  out.push(onlyDefault ? `No route in the table contains ${dst} except the default, ${hit[0]}, which contains every address. Read the next hop and the interface on that line.` : hit.length > 1 ? `The longest prefix that contains the address wins: /${Math.max(...hit.map(s => +s.split("/")[1]))}. Read the next hop and the interface on that line.` : "Only one route contains it, so read the next hop and the interface on that line.");
  return out;
}
module.exports = { WORKED, steps };
