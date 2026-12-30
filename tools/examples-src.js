// Device examples, the source for tools/examples.js. One entry per idea:
//   key    a short unique name
//   day    the JITL day that teaches it (its notes page shows it)
//   title  what the example shows
//   cards  the Anki cards it belongs to (their ids; a card can have several examples)
//   steps  [prompt, command] in order, as typed; the output comes from the CLI lab's simulator
//   note   what to notice in the output
//   setup  optional [prompt, command] steps run first and not shown, to set the scene (for example removing a route)
//   fresh  optional: build from scratch, as a CLI lab drill does, instead of starting from the running network
// The simulator's example network: R1 and R2 share 10.0.12.0/24 on G0/0 (OSPF process 1, area 0, R1's router ID 1.1.1.1,
// R2's 2.2.2.2; R2 is DR there), R1's LAN is 192.168.1.0/24 on G0/1, R2's 192.168.2.0/24; SW1 and SW2 are joined by a
// trunk on Gi0/1, with VLAN 10 (SALES) and VLAN 20; PCs answer in Windows format at C:\>.
const EXAMPLES = [
  /* ---------- Day 26: OSPF part 1 ---------- */
  { key: "ospf-router-id", day: 26, title: "Set the OSPF router ID, then restart OSPF so it takes effect",
    cards: ["k26_p3bfse"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "router ospf 1"], ["R1(config-router)#", "router-id 11.11.11.11"], ["R1(config-router)#", "end"],
      ["R1#", "clear ip ospf process"], ["R1#", "show ip ospf interface g0/0"]],
    note: "The router-id command is the first choice, ahead of a loopback or physical address, but a running process keeps its old ID until clear ip ospf process. Router ID in show ip ospf interface confirms the change." },
  { key: "ospf-network-wildcard", day: 26, title: "Enable OSPF on a /30 link with a network command and a wildcard",
    cards: ["k26_1h432c6", "k26_2xvsu3", "k26_1o8owtr"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/2"], ["R1(config-if)#", "ip address 10.0.13.1 255.255.255.252"], ["R1(config-if)#", "no shutdown"], ["R1(config-if)#", "exit"],
      ["R1(config)#", "router ospf 1"], ["R1(config-router)#", "network 10.0.13.0 0.0.0.3 area 0"], ["R1(config-router)#", "do show ip ospf interface brief"]],
    note: "Wildcard 0.0.0.3 matches the four addresses 10.0.13.0 to .3, so G0/2 (10.0.13.1) joins area 0. The 1 in router ospf 1 is the process ID: it only matters on this router, so a neighbor using process 10 still forms an adjacency." },
  { key: "ospf-interface-enable", day: 26, title: "Enable OSPF on one interface, without a network command",
    cards: ["k26_nmor3k"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/0"], ["R1(config-if)#", "ip ospf 1 area 0"], ["R1(config-if)#", "end"], ["R1#", "show ip ospf interface brief"]],
    note: "ip ospf 1 area 0 is typed in interface mode and puts only that interface into OSPF. show ip ospf interface brief lists G0/0 in area 0." },
  { key: "ospf-passive", day: 26, title: "Stop hellos on the LAN interface but keep advertising its subnet",
    cards: ["k26_1eiqrx2", "k26_1eyq7kn"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "router ospf 1"], ["R1(config-router)#", "passive-interface g0/1"], ["R1(config-router)#", "end"],
      ["R1#", "show ip ospf interface g0/1"], ["R2#", "show ip route ospf"]], allow: ["show ip route ospf"],
    note: "passive-interface is typed under router ospf, not under the interface. G0/1 still belongs to OSPF, so R2 keeps its route to 192.168.1.0/24, but no hellos go out of it." },
  { key: "ospf-default-originate", day: 26, title: "Give the rest of OSPF a default route",
    cards: ["k26_1nadcv1", "k26_pzuoys"],
    // R1 gets a link to its ISP on G0/2; neither router keeps the example network's static default through the other
    setup: [["R1(config)#", "no ip route 0.0.0.0 0.0.0.0 10.0.12.2"], ["R1(config)#", "interface g0/2"], ["R1(config-if)#", "ip address 203.0.113.2 255.255.255.252"], ["R1(config-if)#", "no shutdown"],
      ["R2(config)#", "no ip route 0.0.0.0 0.0.0.0 10.0.12.1"]],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "ip route 0.0.0.0 0.0.0.0 203.0.113.1"], ["R1(config)#", "router ospf 1"], ["R1(config-router)#", "default-information originate"],
      ["R1(config-router)#", "end"], ["R2#", "show ip route ospf"]], allow: ["show ip route ospf"],
    note: "R1 reaches its ISP (203.0.113.1) on G0/2. It needs a default route of its own first (the ip route line); default-information originate then advertises it, and R2 learns it as O*E2 0.0.0.0/0, which becomes its gateway of last resort." },

  /* ---------- Day 27: OSPF part 2 ---------- */
  { key: "ospf-reference-bandwidth", day: 27, title: "Cost before and after changing the reference bandwidth",
    cards: ["k27_w2ms1v", "k27_1nyba52"],
    steps: [["R1#", "show ip ospf interface brief"], ["R1#", "configure terminal"], ["R1(config)#", "router ospf 1"], ["R1(config-router)#", "auto-cost reference-bandwidth 10000"],
      ["R1(config-router)#", "end"], ["R1#", "show ip ospf interface brief"]],
    note: "Cost = reference bandwidth ÷ interface bandwidth. With the default 100 Mbps, a Gigabit link costs 1, the same as 100 Mbps. With 10000 Mbps it costs 10. Set the same value on every router." },
  { key: "ospf-neighbor-full", day: 27, title: "Neighbor state and role in show ip ospf neighbor",
    cards: ["k27_5lkbsh", "k26_vm5uf2"],
    steps: [["R1#", "show ip ospf neighbor"]],
    note: "FULL is the last of the neighbor states (Down, Init, 2-Way, ExStart, Exchange, Loading, Full); /DR says R2 is the designated router on that link." },
  { key: "ospf-dr-no-preempt", day: 27, title: "A higher priority does not take over the DR role until OSPF restarts",
    cards: ["k27_vx7lnb", "k27_1slkwmw"],
    steps: [["R1#", "show ip ospf neighbor"], ["R1#", "configure terminal"], ["R1(config)#", "interface g0/0"], ["R1(config-if)#", "ip ospf priority 100"], ["R1(config-if)#", "end"],
      ["R1#", "show ip ospf neighbor"], ["R1#", "show ip ospf interface g0/0"], ["R1#", "clear ip ospf process"], ["R1#", "show ip ospf neighbor"]],
    note: "R2 is DR. R1's priority becomes 100 (show ip ospf interface shows it at once) but R2 stays DR: OSPF does not preempt. Only after clear ip ospf process does a new election make R1 DR, and R2 shows as BDR." },
  { key: "ospf-priority-zero", day: 27, title: "Priority 0: never DR or BDR",
    cards: ["k27_1ovf6f8", "k28_r496sk"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "ip ospf priority 0"], ["R1(config-if)#", "end"], ["R1#", "show ip ospf interface g0/1"]],
    note: "With priority 0 the interface's state is DROTHER: it can never be elected DR or BDR, whatever its router ID." },
  { key: "ospf-point-to-point", day: 27, title: "A point to point link: no DR or BDR",
    cards: ["k27_10rgh81", "k28_rv2g6b"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/0"], ["R1(config-if)#", "ip ospf network point-to-point"], ["R1(config-if)#", "end"],
      ["R1#", "show ip ospf neighbor"], ["R1#", "show ip ospf interface g0/0"]],
    note: "Set on both ends of the link. The neighbor shows as FULL/  - (no role) and the network type is POINT_TO_POINT: there is no DR election." },
  { key: "ospf-timers", day: 27, title: "The default hello and dead timers",
    cards: ["k27_1mnlinb", "k27_14crums"],
    steps: [["R1#", "show ip ospf interface g0/0"]],
    note: "On Ethernet (a broadcast network) the hello is 10 seconds and the dead interval 40, four times the hello." },

  /* ---------- Day 28: OSPF part 3 ---------- */
  { key: "ospf-hello-mismatch", day: 28, title: "A hello timer mismatch drops the adjacency",
    cards: ["k28_1ftxyqj", "k28_1qs56tf", "k26_vm5uf2"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/0"], ["R1(config-if)#", "ip ospf hello-interval 5"], ["R1(config-if)#", "end"],
      ["R1#", "show ip ospf neighbor"], ["R1#", "show ip ospf interface g0/0"]],
    note: "R1 now says hello every 5 seconds and R2 every 10: the timers must match, so the neighbor goes down and show ip ospf neighbor is empty. Compare Hello and Dead in show ip ospf interface on both routers." },

  /* ---------- Day 29: First hop redundancy ---------- */
  { key: "hsrp-config", day: 29, title: "HSRP group 1: R1 active, also after a reboot",
    cards: ["k29_1gd5ayz", "k29_14n8csk", "k29_5esjro"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "standby 1 ip 192.168.1.254"], ["R1(config-if)#", "standby 1 priority 110"],
      ["R1(config-if)#", "standby 1 preempt"], ["R1(config-if)#", "end"], ["R1#", "show standby brief"]],
    note: "The PCs use the virtual IP, 192.168.1.254, as their gateway. Priority 110 is above the default 100, and preempt (the P column) lets R1 take the active role back after it reboots." },
  { key: "hsrp-no-preempt", day: 29, title: "Without preempt, a higher priority router stays standby",
    cards: ["k29_k37otn", "k29_dye9vq", "k29_1pivcuj"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "standby 1 ip 192.168.1.254"], ["R1(config-if)#", "standby 1 priority 110"],
      ["R1(config-if)#", "end"], ["R1#", "show standby brief"]],
    note: "Compare with the example above: the P column is empty, so R1 does not take over from an active router even with the higher priority. HSRP does not preempt by default; VRRP does." },
  { key: "vrrp-config", day: 29, title: "VRRP group 1 on the LAN",
    cards: ["k29_4tt403", "k29_y4khgs"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "vrrp 1 ip 192.168.1.254"], ["R1(config-if)#", "vrrp 1 priority 110"],
      ["R1(config-if)#", "end"], ["R1#", "show vrrp brief"]],
    note: "VRRP is the open standard. Its roles are master and backup (HSRP's are active and standby), and preemption is on by default (Pre Y)." },
  /* ---------- Day 31: IPv6 part 1 ---------- */
  { key: "ipv6-address", day: 31, title: "Turn on IPv6 routing and give an interface an IPv6 address",
    cards: ["k31_w92kr1", "k31_15vnve0", "k31_fpn3dw", "k31_1nnwi44", "k31_1u2nyg"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "ipv6 unicast-routing"], ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "ipv6 address 2001:db8:1::1/64"],
      ["R1(config-if)#", "end"], ["R1#", "show ipv6 interface brief"]],
    note: "ipv6 unicast-routing is a global command: without it the router has IPv6 addresses but does not route IPv6. Each interface lists its link local address (FE80::) and its global address; /64 means the first four groups, 2001:db8:1:0, are the prefix." },

  /* ---------- Day 32: IPv6 part 2 ---------- */
  { key: "ipv6-eui64", day: 32, title: "Build the interface ID from the MAC with EUI-64",
    cards: ["k32_15j2wr8", "k32_hiok7c", "k32_e9zvpu", "k32_1j1un1"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "ipv6 address 2001:db8:1::/64 eui-64"], ["R1(config-if)#", "end"],
      ["R1#", "show ipv6 interface g0/1"]],
    note: "You give only the /64 prefix; the router builds the last 64 bits from its MAC: split it, insert FFFE, and flip the 7th bit. The link local address (FE80::) uses the same interface ID and appeared on its own as soon as IPv6 was on." },

  /* ---------- Day 33: IPv6 part 3 ---------- */
  { key: "ipv6-default-route", day: 33, title: "An IPv6 default static route",
    cards: ["k33_11e16x6"],
    setup: [["R1(config)#", "no ipv6 route ::/0 2001:db8:0:12::2"]],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "ipv6 route ::/0 2001:db8:0:12::2"], ["R1(config)#", "end"], ["R1#", "show ipv6 route static"]],
    note: "::/0 is IPv6's default route, like 0.0.0.0/0 in IPv4. The next hop is R2's global address on the shared link." },
  { key: "ipv6-link-local-next-hop", day: 33, title: "A link local next hop needs the exit interface",
    cards: ["k33_1p59bzt", "k33_4a56ad"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "ipv6 route 2001:db8:5::/64 fe80::2"], ["R1(config)#", "ipv6 route 2001:db8:5::/64 g0/0 fe80::2"], ["R1(config)#", "end"],
      ["R1#", "show ipv6 route static"]],
    expectError: [1],
    note: "Without the interface IOS refuses the route: FE80::2 could exist on every link. With g0/0 named, it is accepted and installed." },
  { key: "ipv6-host-and-floating", day: 33, title: "A host route, and a floating static that stays hidden",
    cards: ["k33_1f1xdrx", "k33_18tr8fz"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "ipv6 route 2001:db8:5::10/128 2001:db8:0:12::2"], ["R1(config)#", "ipv6 route 2001:db8:6::/64 2001:db8:0:12::2"],
      ["R1(config)#", "ipv6 route 2001:db8:6::/64 g0/1 fe80::3 200"], ["R1(config)#", "end"], ["R1#", "show ipv6 route static"]], allow: ["ipv6 route 2001:db8:6::/64 g0/1 fe80::3 200"],
    note: "A /128 is a host route: one address. Both routes to 2001:db8:6::/64 are configured, but only the AD 1 route is in the table; the floating one (AD 200, the number after the next hop) appears only if the first one is lost." },
  { key: "ipv6-directly-attached", day: 33, title: "A static route with only an exit interface",
    cards: ["k33_13npfqi"],
    steps: [["R1#", "configure terminal"], ["R1(config)#", "ipv6 route 2001:db8:7::/64 g0/0"], ["R1(config)#", "end"], ["R1#", "show ipv6 route static"]], allow: ["ipv6 route 2001:db8:7::/64 g0/0"],
    note: "With no next hop the route is directly attached: the router treats the prefix as reachable straight out G0/0." },
  { key: "ipv6-neighbors", day: 33, title: "NDP's neighbor table, IPv6's ARP table",
    cards: ["k33_k5q13o", "k33_108gi5y"],
    steps: [["R1#", "show ipv6 neighbors"]],
    note: "IPv6 has no ARP: Neighbor Solicitation and Advertisement messages (NDP, part of ICMPv6) fill this table of IPv6 addresses and their MACs." }
];
if (typeof module !== "undefined") module.exports = { EXAMPLES };
