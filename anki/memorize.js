/* Must memorize: the facts the CCNA v2.0 exam expects you to know by heart, in one place. Each fact is a line for the
   printable sheet and the Anki cards that teach it: existing cards by id (k<day>_<hash>, as app.js makes them), and a
   new card only where no card stated the fact in full. The Anki "Must memorize" filter and the sheet both read this
   file, so they cannot drift apart. tests/unit/memorize.test.js fails if a card id stops existing (a card's id changes
   when its wording does). */
// the v2.0 domain names, as coach.js has them (Anki does not load coach.js; a test keeps the two the same)
const DOMAIN_LABELS = { 1: "1.0 Network Infrastructure and Connectivity", 2: "2.0 Switching and Network Access", 3: "3.0 IP Routing", 4: "4.0 Network Services and Security", 5: "5.0 AI, and Network Operations and Management" };
const MEMORIZE = [
  { dom: 1, facts: [
    { t: "Address classes by first octet: A 1 to 126 (/8), B 128 to 191 (/16), C 192 to 223 (/24), D 224 to 239 multicast, E 240 and up.", cards: ["k7_1mfy2k"] },
    { t: "Private (RFC 1918): 10.0.0.0/8, 172.16.0.0/12 (172.16 to 172.31), 192.168.0.0/16. APIPA 169.254.0.0/16 means no DHCP answer.", cards: ["k44_xp206k", "k39_yumpql"] },
    { t: "IPv6: 2000::/3 global unicast, FC00::/7 unique local (FD in practice), FE80::/10 link local, ::1 loopback, FF00::/8 multicast. Anycast has no prefix of its own.", cards: ["k32_p1c15l", "k32_13kod4v", "k32_aw3z9b", "k32_e9zvpu"] },
    { t: "One hex digit = 4 bits, place values 8 4 2 1. A 10, B 11, C 12, D 13, E 14, F 15 (C = 1100, F = 1111). Two digits = one byte.", cards: ["k31_10q90t8", "k5_1mx93dd"],
      card: { day: 31, q: "How many bits is one hex digit, and what are A to F worth?", a: "4 bits: 4 bits make 16 patterns, and hex has 16 symbols, 0 to F. The place values inside a digit are 8 4 2 1. A = 10, B = 11, C = 12, D = 13, E = 14, F = 15, so C = 8 + 4 = 1100 and F = 1111. Two hex digits make one byte: a MAC's 12 digits are 48 bits, an IPv6 group's 4 digits are 16." } },
    { t: "Modified EUI 64: split the MAC in half, insert FFFE, flip the 7th bit of the first byte (value 2), write it in hex.", cards: ["k32_15j2wr8", "k32_hiok7c"] },
    { t: "DHCP: Discover, Offer, Request, Ack (Discover and Request are broadcasts). Server UDP 67, client UDP 68.", cards: ["k39_1yd3ri3"],
      card: { day: 39, q: "Which UDP ports do a DHCP server and a DHCP client use?", a: "Server UDP 67, client UDP 68. A relay (ip helper-address) forwards the client's broadcast to the server's port 67." } },
    { t: "Copper UTP reaches 100 m. Beyond that, fiber.", cards: ["k9_12zuyt3"] },
    { t: "One end 100/full, the other auto: link up, but the auto end runs 100 HALF. Half side: late collisions. Full side: CRC errors, runts.", cards: ["k9_by3jvs", "k9_1l3fmwt"] },
    { t: "2.4 GHz channels that do not overlap: 1, 6 and 11.", cards: ["k55_1svoixp"] },
  ] },
  { dom: 2, facts: [
    { t: "STP port cost: 10 Mbps 100, 100 Mbps 19, 1 Gbps 4, 10 Gbps 2. Root path cost adds the costs toward the root.", cards: ["k20_1fv4bh9"],
      card: { day: 20, q: "Default STP port costs for 10 Mbps, 100 Mbps, 1 Gbps and 10 Gbps links?", a: "10 Mbps 100, 100 Mbps 19, 1 Gbps 4, 10 Gbps 2. A switch's root path cost is the sum of the costs along its path to the root." } },
    { t: "STP timers shown by show spanning-tree: hello 2 s, max age 20 s, forward delay 15 s. RSTP reacts after 3 missed hellos (6 s).", cards: ["k22_1uakocj"],
      card: { day: 22, q: "show spanning-tree prints Hello Time, Max Age and Forward Delay. What are the defaults?", a: "Hello Time 2 sec, Max Age 20 sec, Forward Delay 15 sec. Rapid PVST+ shows the same three, and reacts after 3 missed hellos (6 seconds)." } },
    { t: "Bridge priority: a multiple of 4096 (default 32768). The shown priority adds the VLAN ID (32768 + VLAN 10 = 32778).", cards: ["k20_lbfzt7", "k20_1edgrnj"] },
    { t: "Root bridge: lowest priority, then lowest MAC. The root has no root port: all its ports are designated.", cards: ["k20_7t41h5", "k20_18kgmjh"] },
    { t: "Root port: lowest root cost, then lowest neighbor bridge ID, then lowest neighbor port ID.", cards: ["k20_i7qvxk"] },
    { t: "RSTP states: discarding, learning, forwarding. Roles: root, designated, alternate, backup. Edge port = PortFast.", cards: ["k22_1g59stk", "k22_aypq19", "k22_ji9lso"] },
    { t: "RSTP link types: P2p (full duplex), Shr (half duplex), Edge (PortFast).", cards: ["k22_1p3iax2"] },
    { t: "BPDU guard err disables a PortFast port that gets a BPDU. Root guard: root inconsistent. Loop guard: loop inconsistent.", cards: ["k21_12bfqrh", "k21_mect0q", "k21_1o2zxgh"] },
    { t: "LACP: active with active or passive forms; passive with passive does not. The channel group number is local to each switch.", cards: ["k23_1oa4wvx", "k23_4uzsc8"] },
    { t: "802.1Q adds a 4 byte tag with a 12 bit VLAN ID. The native VLAN goes untagged.", cards: ["k17_5utnls"] },
    { t: "PoE: 802.3af 15.4 W, 802.3at (PoE+) 30 W, 802.3bt 60 or 90 W.", cards: ["k46_69664"],
      card: { day: 46, q: "How much power does each PoE standard give per port: 802.3af, 802.3at and 802.3bt?", a: "802.3af 15.4 W, 802.3at (PoE+) 30 W, 802.3bt 60 W or 90 W. show power inline shows what each port draws and what the switch has left." } },
    { t: "CDP: every 60 s, hold 180 s. LLDP: every 30 s, hold 120 s.", cards: ["k36_1ixfw02"] },
  ] },
  { dom: 3, facts: [
    { t: "Administrative distance: connected 0, static 1, eBGP 20, EIGRP 90, OSPF 110, RIP 120, external EIGRP 170, iBGP 200.", cards: ["k24_80xajc", "k24_1f2e032"] },
    { t: "In [110/20]: 110 is the administrative distance, 20 the metric.", cards: ["k11_fdornn"] },
    { t: "Route codes: C connected network, L the router's own address (/32), S static, S* static default route.", cards: ["k11_1fkb43j", "k11_18711fb"] },
    { t: "OSPF neighbor states: Down, Init, 2 Way, ExStart, Exchange, Loading, Full. DROTHERs stay 2 Way with each other.", cards: ["k27_5lkbsh", "k27_vgq31f"] },
    { t: "OSPF router ID: the router-id command, then the highest loopback IP, then the highest active physical IP.", cards: ["k26_p3bfse"] },
    { t: "OSPF hello 10 s, dead 40 s on broadcast and point to point links. Hello and dead timers must match.", cards: ["k27_1mnlinb", "k28_1ftxyqj"] },
    { t: "OSPF multicast: 224.0.0.5 all OSPF routers, 224.0.0.6 DR and BDR (OSPFv3: FF02::5 and FF02::6).", cards: ["k26_1ehgri9", "k64_bervh4"] },
    { t: "DR election: highest interface priority (default 1), then highest router ID. Priority 0 never becomes DR. No preemption.", cards: ["k27_vx7lnb"] },
    { t: "OSPF cost = reference bandwidth (100 Mbps) / interface bandwidth, so 100 Mbps and faster all cost 1 by default.", cards: ["k27_w2ms1v"] },
    { t: "Virtual MACs: HSRPv1 0000.0c07.acXX, HSRPv2 0000.0c9f.fXXX, VRRP 0000.5e00.01XX (XX = group).", cards: ["k29_11hla1h", "k29_lkww02"] },
    { t: "HSRP: default priority 100, the higher wins, a tie goes to the higher IP; HSRP does not preempt by default, VRRP does.", cards: ["k29_5esjro", "k29_1pivcuj"] },
  ] },
  { dom: 4, facts: [
    { t: "Ports: SSH TCP 22, Telnet 23, DNS 53, DHCP 67/68, TFTP 69, HTTP 80, HTTPS 443, SNMP 161/162, syslog 514, TACACS+ 49, RADIUS 1812/1813.", cards: ["k42_y2flkt", "k41_1ejemvy", "k40_14a3jhj"],
      card: { day: 35, q: "Which ports do extended ACLs most often match? Name the protocol for 22, 23, 53, 69, 80, 443, 161 and 514.", a: "22 SSH, 23 Telnet, 53 DNS, 69 TFTP, 80 HTTP, 443 HTTPS, 161 SNMP, 514 syslog. Also DHCP 67/68, SNMP traps 162, TACACS+ 49, RADIUS 1812/1813." } },
    { t: "TACACS+: TCP 49, encrypts the whole payload, Cisco, device admin. RADIUS: UDP 1812/1813, encrypts only the password, open standard.", cards: ["k48_czwuie"] },
    { t: "DNS records: A IPv4, AAAA IPv6, CNAME alias, MX mail server, NS name server for the zone, PTR reverse (IP to name).", cards: ["k38_zl4g0y", "k38_if466m"] },
    { t: "NAT: inside local (private, inside), inside global (public, for the inside host), outside global. PAT = overload.", cards: ["k44_1u7w23", "k45_1ywhzuz"] },
    { t: "ACL numbers: standard 1 to 99 and 1300 to 1999, extended 100 to 199 and 2000 to 2699. Standard near the destination, extended near the source.", cards: ["k34_y57ve5", "k34_3ggipd", "k35_1jotzq7"] },
    { t: "Wildcard = 255.255.255.255 minus the mask. A 0 bit must match, a 1 bit is ignored.", cards: ["k34_k1a3f0", "k14_1vbra01"] },
    { t: "IPsec: ESP (IP protocol 50) encrypts, AH only authenticates, IKE uses UDP 500 (NAT-T 4500). Tunnel mode site to site, transport mode end to end.", cards: ["k53_1skdpi", "k53_63nvgi", "k53_ywjgru"] },
    { t: "Port security defaults: maximum 1 MAC, violation shutdown (err disabled). Protect drops, restrict drops and logs.", cards: ["k49_1hch2fc", "k49_1ejcbbb"] },
    { t: "DHCP snooping trusts only ports toward the real server; DAI checks ARP on untrusted ports against its binding table.", cards: ["k50_1xdak97", "k51_151ax20"] },
  ] },
  { dom: 5, facts: [
    { t: "Syslog levels: 0 Emergency, 1 Alert, 2 Critical, 3 Error, 4 Warning, 5 Notification, 6 Informational, 7 Debugging.", cards: ["k41_1xloyod", "k41_1y6q430"] },
    { t: "Syslog message: %FACILITY-SEVERITY-MNEMONIC: text, as in %OSPF-5-ADJCHG.", cards: ["k41_1b4eym0"] },
    { t: "SNMP: the agent listens on UDP 161, traps and informs go to UDP 162; an Inform is acknowledged, a Trap is not; SNMPv3 adds authentication and encryption.", cards: ["k40_11gc05n", "k40_8jlui1"] },
    { t: "Prompt components (5.2): persona, instructions, data classification (redact secrets), output format.", cards: ["k68_1mog2wh"] },
    { t: "Ansible: inventory (devices), playbook (YAML tasks); cisco.ios.ios_command runs show commands, ios_config pushes configuration. No agent.", cards: ["k63_188eg1m", "k63_1bmoxry"] },
  ] },
];
// the new cards (kind concept, day as given) and the ids of every card that teaches a fact
const MEMO_NEW = MEMORIZE.flatMap(g => g.facts.filter(f => f.card).map(f => ({ day: f.card.day, kind: "concept", q: f.card.q, a: f.card.a, memo: true })));
const MEMO_IDS = new Set(MEMORIZE.flatMap(g => g.facts.flatMap(f => f.cards || [])));
if (typeof module !== "undefined") module.exports = { MEMORIZE, MEMO_NEW, MEMO_IDS, DOMAIN_LABELS };
