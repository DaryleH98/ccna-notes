/* What a command does and what it is for, printed after you type it correctly (like an IOS comment: "! ..."), and
   the descriptions ? help prints beside each option. Configuration commands use the explain-my-config rules
   (explain.js) in the right section; EXEC and show commands use EXEC_INFO below. Needs explain.js, help.js, match.js. */

// EXEC and show commands: [pattern on the normalized line, what it does and what it is for, the JITL day]
const EXEC_INFO = [
  [/^en(a(b(le?)?)?)?$/, "Moves from user EXEC (>) to privileged EXEC (#), where show, copy and configure terminal work", 4],
  [/^disable$/, "Goes back from privileged EXEC (#) to user EXEC (>)", 4],
  [/^conf\S* t\S*$/, "Enters global configuration mode, R1(config)#, where changes to the running config are made", 4],
  [/^end$/, "Leaves any configuration mode and goes straight back to privileged EXEC (#)", 4],
  [/^exit$/, "Goes back one level: from a sub-mode to global config, or from global config to privileged EXEC", 4],
  [/^(copy run\S* start\S*|wr(i(te?)?)?( mem\S*)?)$/, "Saves the running config (in RAM) to the startup config (in NVRAM), so the changes survive a reload", 4],
  [/^copy start\S* run\S*$/, "Merges the saved startup config into the running config", 4],
  [/^copy .*(scp|sftp|tftp|ftp):/, "Copies a file to or from a server (backups and IOS images). SCP and SFTP encrypt the transfer; TFTP and FTP do not", 66],
  [/^copy /, "Copies a file or a configuration from one place to another", 43],
  [/^erase start\S*$/, "Deletes the saved config in NVRAM. After a reload the device boots with no configuration", 4],
  [/^write erase$/, "Deletes the saved config in NVRAM, the same as erase startup-config", 4],
  [/^reload$/, "Restarts the device. Anything not saved to the startup config is lost", 4],
  [/^ping .*df-bit/, "Ping with Don't Fragment set: if a link's MTU is smaller than the packet, the reply is M, which proves an MTU problem", 67],
  [/^ping .* source /, "Extended ping from a chosen source interface: also tests that the far end has a route back to that subnet", 67],
  [/^ping /, "Sends ICMP echo requests: ! is a reply, . is a timeout, U means a router says unreachable", 12],
  [/^traceroute /, "Lists each router hop on the path; where the replies stop is where to look", 67],
  [/^clear mac address-table dynamic/, "Empties the learned MAC addresses so the switch relearns them (from the source MAC of each frame)", 5],
  [/^clear ip nat translation/, "Removes the current NAT entries so new translations are built", 44],
  [/^clear ip ospf process/, "Restarts OSPF on this router, for example so a new router ID takes effect", 27],
  [/^clear /, "Resets a counter or table", 9],
  [/^debug /, "Prints live debug messages about a process. Use with care on a busy device", 41],
  [/^undebug all|^no debug all/, "Turns every debug off", 41],
  [/^dir\b|^show flash/, "Lists the files in flash memory, such as the IOS image", 43],
  [/^ssh /, "Opens an SSH session to another device", 42],
  [/^telnet /, "Opens an unencrypted Telnet session to another device", 42],
  [/^terminal monitor/, "Shows log and debug messages in this SSH or Telnet session (the console shows them already)", 41],
  [/^terminal length/, "Sets how many lines this session shows before --More-- (0 means no pause)", 41],
  // show commands, most specific first
  [/^show ip int\S* br\S*/, "One line per interface: IP address, Status (Layer 1) and Protocol (Layer 2). The first command to run when troubleshooting", 7],
  [/^show ip int\S*/, "IP details for each interface: address and mask, helper address, and which ACLs are applied in and out", 34],
  [/^show ip route ospf/, "Only the OSPF learned routes (code O) in the routing table", 26],
  [/^show ip route static/, "Only the static routes (code S) in the routing table", 11],
  [/^show ip route eigrp/, "Only the EIGRP learned routes (code D) in the routing table", 25],
  [/^show ip route/, "The routing table: each route's code (C, L, S, O), prefix, [AD/metric], next hop and the gateway of last resort", 11],
  [/^show ipv6 route/, "The IPv6 routing table", 33],
  [/^show ipv6 int\S* br\S*/, "One line per interface with its IPv6 addresses (link local FE80:: and global) and up/down state", 31],
  [/^show ipv6 int\S*/, "IPv6 details for an interface: link local and global addresses, and the multicast groups it joined", 32],
  [/^show ipv6 nei\S*/, "IPv6 neighbor table (NDP), the IPv6 version of the ARP table", 32],
  [/^show ipv6 ospf nei\S*/, "OSPFv3 neighbors: router ID, state (FULL) and interface", 64],
  [/^show run\S*( \| .*)?/, "The running config: what the device is doing now, in RAM. | include filters it to matching lines", 4],
  [/^show start\S*/, "The saved config in NVRAM, used at the next boot", 4],
  [/^show ver\S*/, "IOS version, uptime, the image file, memory, interfaces and the config register", 4],
  [/^show int\S* transceiver/, "Optic (SFP) readings: temperature, transmit and receive power", 2],
  [/^show int\S* status err\S*/, "Ports that are err-disabled, and why (BPDU guard, port security)", 49],
  [/^show int\S* status/, "One line per switch port: name, connected or not, VLAN (or trunk), duplex and speed", 9],
  [/^show int\S* trunk/, "Which ports are trunking, their native VLAN, and which VLANs are allowed and active on each trunk", 17],
  [/^show int\S* desc\S*/, "Each interface with its status and its description", 9],
  [/^show int\S* .*switchport/, "Switchport details for one port: administrative and operational mode (access or trunk), access and native VLAN", 17],
  [/^show int\S* \S+$/, "Full detail for one interface: up/down, duplex and speed, and error counters (CRC, runts, late collisions)", 9],
  [/^show int\S*$/, "Full detail for every interface, including error counters", 9],
  [/^show vlan( br\S*)?$/, "Each VLAN with its name and the access ports in it (trunk ports are not listed)", 16],
  [/^show mac address-table/, "The MAC address table: which MAC was learned on which port, in which VLAN", 5],
  [/^show ip arp inspection/, "Dynamic ARP inspection settings per VLAN (enabled or not, validation checks) and its forwarded and dropped ARP counters", 51],
  [/^show (ip )?arp/, "The ARP table: IP address to MAC address mappings this device has learned", 6],
  [/^show spanning-tree summary/, "STP mode (PVST+ or Rapid PVST+), and how many ports are blocking or forwarding in each VLAN", 21],
  [/^show spanning-tree/, "Root bridge, this bridge's ID and priority, and each port's role (root, designated, alternate) and state", 20],
  [/^show cdp nei\S* det\S*/, "CDP neighbors in detail, including each neighbor's IP address and IOS version", 36],
  [/^show cdp nei\S*/, "Directly connected Cisco devices: name, local port, their port and platform. Used to check documentation", 36],
  [/^show lldp nei\S*/, "Directly connected devices found by LLDP, the open standard version of CDP", 36],
  [/^show ip ospf nei\S*/, "OSPF neighbors: router ID, priority, state (FULL, 2WAY) and DR/BDR role", 26],
  [/^show ip ospf int\S* br\S*/, "OSPF interfaces: area, cost, state (DR, BDR, DROTHER, P2P) and neighbor count", 27],
  [/^show ip ospf int\S*/, "OSPF details for each interface: area, cost, network type, timers, DR and BDR", 27],
  [/^show ip ospf data\S*/, "The OSPF link state database: the LSAs this router knows", 28],
  [/^show ip ospf$/, "OSPF process details: router ID, areas and SPF runs", 26],
  [/^show ip eigrp nei\S*/, "EIGRP neighbors and how long each has been up", 25],
  [/^show ip protocols/, "Which routing protocols run, their networks, passive interfaces and administrative distance", 24],
  [/^show standby( br\S*)?/, "HSRP status: group, priority, preempt (P), state (Active, Standby), the active and standby routers, virtual IP", 29],
  [/^show vrrp( br\S*)?/, "VRRP status: group, priority, preempt, state (Master, Backup), master address, virtual IP", 64],
  [/^show etherchannel summary/, "Each EtherChannel: port channel, protocol (LACP or PAgP) and member ports with flags (P = bundled)", 23],
  [/^show (ip )?access-lists?/, "Each ACL, its lines in order, and how many packets matched each line", 34],
  [/^show ip nat trans\S*/, "The NAT table: inside local and inside global addresses (and ports, with PAT)", 44],
  [/^show ip nat stat\S*/, "NAT counters: active translations, hits and misses, inside and outside interfaces", 45],
  [/^show ip dhcp snooping bind\S*/, "The DHCP snooping table: which IP was leased to which MAC on which port and VLAN", 50],
  [/^show ip dhcp snooping/, "DHCP snooping status: enabled VLANs and trusted ports", 50],
  [/^show ip dhcp bind\S*/, "Addresses this router's DHCP server has leased, and to which MAC", 39],
  [/^show ip dhcp pool/, "This router's DHCP pools and how many addresses are leased", 39],
  [/^show port-security( int\S* \S+)?/, "Port security: maximum MACs, violation mode, secure MACs and violation count", 49],
  [/^show vtp status/, "VTP mode (server, client, transparent), domain name and configuration revision number", 19],
  [/^show logging/, "Logging settings and the recent syslog messages in the buffer", 41],
  [/^show clock/, "The device's date and time (accurate time makes log timestamps useful)", 37],
  [/^show ntp assoc\S*/, "NTP servers this device talks to, and which one it is synchronized to (*)", 37],
  [/^show ntp status/, "Whether the clock is synchronized by NTP, the stratum and the reference server", 37],
  [/^show ip ssh/, "Whether SSH is enabled and which version", 42],
  [/^show users/, "Who is logged in, on which line (console or VTY)", 42],
  [/^show hosts/, "Host names this device can resolve, and its DNS servers", 38],
  [/^show power inline/, "PoE: how much power each port gives its device (phone or access point)", 52],
  [/^show policy-map int\S*/, "QoS policy counters on an interface: packets matched and dropped per class", 47],
  [/^show snmp/, "SNMP status: communities, traps and counters", 40],
  [/^show history/, "The last commands typed in this session", 4],
  // PC commands
  [/^ipconfig \/all/, "Windows: every IP setting, including MAC address, DHCP server and DNS servers", 67],
  [/^ipconfig \/release/, "Windows: gives the DHCP address back", 39],
  [/^ipconfig \/renew/, "Windows: asks DHCP for an address again", 39],
  [/^ipconfig \/flushdns/, "Windows: clears the DNS cache", 38],
  [/^ipconfig/, "Windows: the PC's IP address, mask and default gateway", 67],
  [/^arp -a/, "PC: shows the ARP cache, IP to MAC mappings", 6],
  [/^arp -d/, "PC: clears the ARP cache", 6],
  [/^tracert /, "Windows: lists each router hop to the destination (traceroute on macOS and Linux)", 67],
  [/^nslookup /, "PC: asks the DNS server to resolve a name, to test DNS", 38]
];

// configuration commands the explain-my-config rules do not cover: [mode pattern, line pattern, text, day]
const CONFIG_EXTRA = [
  [/./, /^exit$/, "Goes back one level: from a sub-mode to global config, or from global config to privileged EXEC", 4],
  [/./, /^end$/, "Leaves configuration mode and goes straight back to privileged EXEC (#)", 4],
  [/./, /^interface range \S+/, "Selects several ports at once, so the commands that follow apply to all of them", 9],
  [/./, /^interface vlan (\d+)$/, "Creates or selects the SVI for VLAN $1: a virtual Layer 3 interface, the VLAN's gateway on a multilayer switch", 18],
  [/./, /^interface port-channel (\d+)$/, "Selects the logical EtherChannel interface Port-channel $1; settings here apply to the whole bundle", 23],
  [/./, /^interface \S+\.(\d+)$/, "Creates a subinterface for router on a stick: one logical interface per VLAN on a single physical port", 18],
  [/./, /^interface (\S+)$/, "Selects interface $1, so the commands that follow configure it", 4],
  [/./, /^crypto key generate rsa/, "Creates the RSA key pair SSH needs (2048 bits recommended). Needs a hostname and a domain name first", 42],
  [/./, /^no auto-summary$/, "Stops the routing protocol summarizing at classful boundaries, so discontiguous subnets work", 25],
  [/./, /^standby version 2$/, "Uses HSRP version 2: group numbers 0 to 4095 and multicast 224.0.0.102", 29],
  [/./, /^standby (\d+) ip (\S+)/, "HSRP group $1: the routers share virtual gateway $2, which hosts use as their default gateway", 29],
  [/./, /^standby (\d+) priority (\d+)/, "HSRP priority $2 for group $1 (default 100): the highest becomes active", 29],
  [/./, /^standby (\d+) preempt/, "Lets this router take back the active role when its priority is higher (HSRP does not preempt by default)", 29],
  [/./, /^vrrp (\d+) ip (\S+)/, "VRRP group $1 with virtual IP $2: the open standard first hop redundancy protocol", 64],
  [/./, /^vrrp (\d+) priority (\d+)/, "VRRP priority $2 for group $1 (default 100): the highest becomes master", 64],
  [/./, /^ip arp inspection vlan/, "Turns on Dynamic ARP Inspection in these VLANs: ARP replies are checked against the DHCP snooping table", 51],
  [/./, /^ip arp inspection trust/, "Trusts this port for DAI: ARP is not checked here (use on uplinks and router ports)", 51],
  [/./, /^ip arp inspection validate/, "DAI also checks that MAC and IP addresses inside ARP messages match the frame", 51],
  [/./, /^ip arp inspection limit rate (\d+)/, "Err-disables the port if more than $1 ARP packets a second arrive", 51],
  [/./, /^ip arp inspection filter/, "Checks ARP against a static ARP ACL, for hosts with fixed addresses", 51],
  [/./, /^ipv6 ospf (\d+) area (\S+)/, "Runs OSPFv3 process $1 on this interface in area $2 (OSPFv3 is enabled per interface, no network command)", 64],
  [/./, /^ipv6 router ospf (\d+)/, "Starts OSPFv3 process $1 for IPv6", 64],
  [/./, /^ipv6 unicast-routing$/, "Turns on IPv6 routing, so the router forwards IPv6 and sends Router Advertisements", 31],
  [/./, /^router-id (\S+)/, "Sets the router ID to $1 (32 bits, written like an IPv4 address)", 26],
  [/./, /^eigrp router-id (\S+)/, "Sets the EIGRP router ID to $1", 25],
  [/./, /^router eigrp (\d+)/, "Starts EIGRP with autonomous system $1 (neighbors must use the same number)", 25],
  [/./, /^router rip$/, "Starts RIP", 25],
  [/./, /^version 2$/, "Uses RIP version 2: classless, with multicast updates to 224.0.0.9", 25],
  [/^config-router/, /^network (\S+) (\S+)$/, "Enables the routing protocol on interfaces whose address falls in $1 with wildcard $2, and advertises them", 25],
  [/^config-router/, /^network (\S+)$/, "Enables the routing protocol on interfaces in classful network $1", 25],
  [/./, /^no network /, "Stops the routing protocol on the interfaces that matched this network statement", 26],
  [/./, /^passive-interface (\S+)/, "Stops sending hellos out $1, but still advertises its subnet", 26],
  [/./, /^spanning-tree vlan (\S+) cost (\d+)/, "Sets this port's STP cost to $2 for VLAN $1, to steer which port becomes the root port", 21],
  [/./, /^spanning-tree vlan (\S+) port-priority (\d+)/, "Sets this port's STP port priority to $2 for VLAN $1 (lower wins a tie)", 21],
  [/./, /^spanning-tree vlan (\S+) priority (\d+)/, "Sets this switch's bridge priority to $2 for VLAN $1 (multiples of 4096; lowest bridge ID becomes root)", 20],
  [/./, /^spanning-tree vlan (\S+) root (primary|secondary)/, "Makes this switch the $2 root for VLAN $1 by lowering its priority (24576 or 28672)", 20],
  [/./, /^spanning-tree guard root/, "Root guard: if a better BPDU arrives on this port, it is blocked (root inconsistent) so the root cannot move here", 21],
  [/./, /^spanning-tree guard loop/, "Loop guard: if BPDUs stop arriving on a blocked port, it stays blocked instead of forwarding and causing a loop", 21],
  [/./, /^ipv6 nd raguard policy (\S+)/, "Creates RA guard policy $1, which decides where IPv6 Router Advertisements are allowed", 65],
  [/./, /^ipv6 nd raguard attach-policy (\S+)/, "Applies RA guard policy $1 to this port", 65],
  [/./, /^device-role host$/, "RA guard: hosts are on this port, so Router Advertisements arriving here are dropped", 65],
  [/./, /^device-role router$/, "RA guard: a real router is on this port, so Router Advertisements are allowed", 65],
  [/./, /^aaa authentication login (\S+) (.+)/, "Logins check $2, in that order (a later method is tried only if the earlier one cannot be reached)", 48],
  [/./, /^aaa authorization exec/, "Asks the AAA server (or local) what a user may do after logging in", 48],
  [/./, /^aaa accounting/, "Sends a record of what users did to the AAA server", 48],
  [/./, /^(tacacs|radius) server (\S+)/, "Defines $1 server $2; its address and key follow", 48],
  [/./, /^address ipv4 (\S+) auth-port (\d+) acct-port (\d+)/, "The RADIUS server is at $1: authentication on UDP $2, accounting on UDP $3", 48],
  [/./, /^address ipv4 (\S+)/, "The AAA server's address is $1", 48],
  [/./, /^key (\S+)/, "The shared key this device and the AAA server both use", 48],
  [/./, /^ip host (\S+) (\S+)/, "A static host name: $1 resolves to $2 on this device, without DNS", 38],
  [/./, /^ip domain[- ]lookup$/, "Turns DNS lookups back on (a mistyped command is then treated as a host name)", 38],
  [/./, /^ip dns server$/, "Makes this router answer DNS queries", 38],
  [/./, /^ip ftp (username|password)/, "The FTP $1 this device uses when it copies files", 43],
  [/./, /^ip scp server enable$/, "Lets SCP copy files to and from this device (needs SSH and AAA authorization)", 66],
  [/./, /^boot system (.+)$/, "Boots from $1 at the next reload", 43],
  [/./, /^mls qos trust (cos|dscp)/, "Trusts the $1 marking that arrives on this port (an IP phone's voice marking)", 46],
  [/./, /^power inline auto$/, "PoE on: powers a phone or access point that asks for it", 52],
  [/./, /^storm-control action shutdown$/, "When storm control trips, err-disable the port", 65],
  [/./, /^storm-control action trap$/, "When storm control trips, send an SNMP trap and a log message (traffic is still filtered)", 65],
  [/./, /^errdisable recovery cause (\S+)/, "Brings a port back automatically after it was err-disabled for $1", 49],
  [/./, /^errdisable recovery interval (\d+)/, "Waits $1 seconds before recovering err-disabled ports", 49],
  [/./, /^switchport port-security aging/, "Removes learned secure MACs after a time, so the port can learn new ones", 49],
  [/./, /^ip dhcp snooping trust$/, "Trusts this port for DHCP snooping: DHCP server messages are allowed here (the uplink to the real server)", 50],
  [/./, /^ip dhcp snooping limit rate (\d+)/, "Err-disables the port if more than $1 DHCP packets a second arrive (stops DHCP starvation)", 50],
  [/./, /^no ip dhcp snooping information option$/, "Stops the switch adding option 82 to DHCP requests (some servers reject it)", 50],
  [/./, /^ntp update-calendar$/, "Copies NTP time into the hardware clock, so the time survives a reload", 37],
  [/./, /^ntp source (\S+)/, "Sends NTP from $1's address", 37],
  [/./, /^ntp authenticate$/, "Only syncs to NTP servers that pass authentication", 37],
  [/./, /^ntp authentication-key (\d+) md5/, "NTP key $1 for authenticating the server", 37],
  [/./, /^ntp trusted-key (\d+)/, "Key $1 is trusted for NTP authentication", 37],
  [/./, /^snmp-server enable traps/, "Sends SNMP traps (alerts) when events happen, such as a link going down", 40],
  [/./, /^snmp-server host (\S+)/, "Sends SNMP traps to the manager at $1", 40],
  [/./, /^logging facility (\S+)/, "Tags this device's syslog messages with facility $1, so the server can sort them", 41],
  [/./, /^no cdp enable$/, "Stops CDP on this interface (for example toward an ISP)", 36],
  [/./, /^port-channel load-balance (\S+)/, "EtherChannel picks a member link by $1", 23],
  [/./, /^no ip access-group/, "Removes the ACL from this interface", 34],
  [/./, /^no ip route /, "Deletes this static route", 11],
  [/./, /^no ip nat /, "Removes this NAT rule", 44],
  [/./, /^no \d+$/, "Deletes that numbered line from the ACL", 35],
  [/./, /^default interface (\S+)/, "Puts every setting on $1 back to its default", 9],
  [/./, /^arp access-list (\S+)/, "Creates ARP ACL $1, a static list of allowed IP to MAC pairs for DAI", 51],
  [/^config-arp-nacl/, /^permit ip host (\S+) mac host (\S+)/, "Allows ARP that says $1 is at $2", 51],
  [/./, /^class-map /, "Defines a class of traffic to treat differently (QoS)", 47],
  [/./, /^match dscp (\S+)/, "Traffic marked DSCP $1 belongs to this class", 47],
  [/./, /^policy-map (\S+)/, "Creates QoS policy $1: what to do with each class", 47],
  [/./, /^class class-default$/, "Everything that matched no other class", 47],
  [/./, /^class (\S+)/, "The actions that follow apply to class $1", 47],
  [/./, /^priority /, "Low latency queuing: this class goes first, up to the bandwidth given (for voice)", 47],
  [/./, /^fair-queue$/, "Shares the remaining bandwidth fairly between flows", 47],
  [/./, /^tunnel source (\S+)/, "The tunnel's packets leave from $1's address", 53],
  [/./, /^tunnel destination (\S+)/, "The far end of the tunnel is $1", 53],
  // PC and Linux shells
  [/^(windows|linux)/, /^netstat -an/, "PC: every open connection and listening port", 30],
  [/^(windows|linux)/, /^route print/, "Windows: the PC's routing table, including its default gateway", 67],
  [/^(windows|linux)/, /^ip (a|addr|address)\b/, "Linux: the host's interfaces and IP addresses", 67],
  [/^(windows|linux)/, /^ip route/, "Linux: the host's routing table and default gateway", 67],
  [/^(windows|linux)/, /^curl /, "Linux: sends an HTTP request, here to a REST API, and prints the reply (JSON)", 61],
  [/^(windows|linux)/, /^ansible-playbook /, "Runs an Ansible playbook against the hosts in the inventory file", 63],
  [/^(windows|linux)/, /^ansible /, "Runs one Ansible task (an ad hoc command) on a group of hosts, here an IOS command", 63]
];

// what the section header of each configuration mode looks like, so the config rules see the line in context
const MODE_SECTION = { "config-if": "interface GigabitEthernet0/0", "config-if-range": "interface GigabitEthernet0/0", "config-subif": "interface GigabitEthernet0/0.10",
  "config-line": "line con 0", "config-router": "router ospf 1", "config-rtr": "ipv6 router ospf 1", "config-vlan": "vlan 10", "dhcp-config": "ip dhcp pool LAN",
  "config-std-nacl": "ip access-list standard LIST", "config-ext-nacl": "ip access-list extended LIST" };

// the description for one typed line: { text, day } or null when this lab has none
// the typed line with each shortened keyword written out (sw mode acc → switchport mode access), keeping your own values
function expandLine(line, mode) {
  const toks = tokens(line);
  if (typeof IOSDB === "undefined" || !isIos(mode) || !toks.length) return toks.join(" ");
  const r = rootFor(IOSDB, mode, toks); let node = r.node; if (!node) return toks.join(" ");
  const out = toks.slice(0, r.skip);
  for (let i = r.skip; i < toks.length; i++) {
    const c = candidates(node, toks[i], toks[i - 1]);
    if (c.length !== 1) return [...out, ...toks.slice(i)].join(" ");
    node = c[0]; out.push(node.kw || toks[i]);
    if (node.ph === "line") { out.push(...toks.slice(i + 1)); break; }
  }
  return out.join(" ");
}
function describeCommand(line, mode) {
  let t = expandLine(line, mode).trim(); if (!t) return null;
  const low = t.toLowerCase();
  if (/^do\s+/.test(low) && /^(config|dhcp)/.test(mode)) { const d = describeCommand(t.replace(/^do\s+/i, ""), "exec"); return d && { text: d.text + ". do runs it without leaving config mode", day: d.day }; }
  const exec = !mode || mode === "exec" || mode === "user" || mode === "windows" || mode === "linux" || /^show\b/.test(low);
  if (exec) for (const [re, text, day] of EXEC_INFO) if (re.test(low)) return { text, day };
  const extra = () => { for (const [m, re, text, day] of CONFIG_EXTRA) { const x = t.match(re); if (x && m.test(mode || "")) return { text: text.replace(/\$(\d)/g, (_, i) => (x[i] || "").replace(/(\S) - (\S)/g, "$1-$2")), day }; } return null; };
  if (/^(exit|end)$/i.test(t) || /^interface /i.test(t)) { const e = extra(); if (e) return e; }
  if (!exec || /^(config|dhcp)/.test(mode)) {
    const head = MODE_SECTION[mode];
    if (head) { const row = explainConfig(head + "\n " + t).lines[1]; if (row && row.known) return { text: row.ex, day: row.day }; }
    // a global command, or one typed from a sub-mode that IOS runs as a global command
    const top = explainConfig(t).lines[0]; if (top && top.known) return { text: top.ex, day: top.day };
  }
  return extra();
}
// interface names as IOS writes them (gigabitethernet0/0 → GigabitEthernet0/0)
const IFNAMES = { gigabitethernet: "GigabitEthernet", fastethernet: "FastEthernet", tengigabitethernet: "TenGigabitEthernet", ethernet: "Ethernet", serial: "Serial", loopback: "Loopback", "port-channel": "Port-channel", tunnel: "Tunnel" };
const prettyIf = s => String(s).replace(/\b(tengigabitethernet|gigabitethernet|fastethernet|ethernet|serial|loopback|port-channel|tunnel)(\d[\d/.]*)/gi, (m, a, n) => (IFNAMES[a.toLowerCase()] || a) + n);
function describe(line, mode) { const d = describeCommand(line, mode); return d && { text: prettyIf(d.text), day: d.day }; }
if (typeof module !== "undefined") module.exports = { EXEC_INFO, describeCommand, describe, MODE_SECTION, CONFIG_EXTRA, expandLine };
