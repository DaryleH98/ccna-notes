/* Which command? One clue, three answers in order: the device to check, the command typed there, and the field in its
   output that decides. Nothing on screen names a later answer, and the output is always the simulator's, with the fault
   set on it first (pre), never written by hand.
     task  the clue, with one fact that rules out every other field
     dev   the devices to choose from; at: those whose output shows the deciding field; far: the healthy end of a fault
           seen from one end only ("reasonable, now check the far end"); no: why each other device is not first
     a     the command to learn, with its other spellings
     ev    what the deciding field looks like, for each kind of output that shows it. Any command whose output shows it is right.
           Each captured part is marked; empty: a heading whose blank cell is marked too
     near  why a likely wrong command does not answer the clue
     also  commands that answer it on real IOS by what they leave out, or that this lab cannot print in full
     f     four fields, the right one first: [name, what rules it out, its words in the output]. All four are in the output
           of every command in a. When a right answer shows only some of them, step 3 uses the first command in a instead */
const WHICH = [
  { id: "w17_trunkvlan", kind: "which", day: 17, obj: "2.1",
    task: "SW1 and SW2 connect on G0/1. PC1 on SW1 and PC2 on SW2 are both in VLAN 10, but cannot ping each other. No VLAN 10 PC on one switch can ping one on the other, though all share a subnet and reach the PCs on their own switch. VLAN 20 works between the switches, and neither switch has logged an error.",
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
    f: [["VLANs allowed on the trunk", "", "Vlans allowed on trunk"], ["Native VLAN", "CDP would have logged a native VLAN mismatch.", "Native vlan"], ["Trunk mode", "VLAN 20 crosses, so the link is trunking.", "Mode"], ["Encapsulation", "VLAN 20 crosses, so both ends agree on it.", "Encapsulation"]],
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
    f: [["Passive interface", "", "Passive interface"], ["Hello and dead timers", "A router with the wrong timers still sends hellos.", "Hello 10, Dead 40"], ["Area", "A router in the wrong area still sends hellos.", "Area 0"], ["Router priority", "A router with priority 0 still sends hellos.", "Priority 1"]],
    why: "R1's G0/0 is passive, so it sends no hellos and forms no neighbor." },

  { id: "w45_natinside", kind: "which", day: 45, obj: "4.3",
    task: "Two LANs on R1 share its one public address. PCs on the G0/2 LAN reach the internet. PC1 and the rest of the G0/1 LAN do not: the ISP sees their packets arrive from 192.168.1.x. R1 has one access list, and it permits both LANs.",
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
    also: "show ip interface g0/1 | show ip interface",
    f: [["Inside interfaces", "", "Inside interfaces"], ["Outside interfaces", "The G0/2 LAN leaves by the same outside port and works.", "Outside interfaces"], ["Hits", "That counts packets that were translated, not who is skipped.", "Hits"], ["Active translations", "That counts who got through, not who is skipped.", "active translations"]],
    why: "Only G0/2 is marked inside, so R1 sends G0/1's packets out untranslated." },

  { id: "w09_portdown", kind: "which", day: 9, obj: "1.1",
    task: "PC3 on SW1 F0/3 lost the network overnight. Its link light is off. A tested cable and a second PC in F0/3 stay dark too. Both PCs work in F0/4.",
    dev: ["PC3", "SW1", "R1"], at: ["SW1"],
    no: { PC3: "It works in F0/4, so the PC is fine.", R1: "With no light at F0/3, nothing gets as far as the router." },
    pre: [["SW1(config)#", "interface f0/3"], ["SW1(config-if)#", "shutdown"]],
    a: "show interfaces status",
    ev: [{ re: /^Fa0\/3 .*(disabled) / }, { re: /^FastEthernet0\/3 .*(administratively down) / }, { re: /^FastEthernet0\/3 is (administratively down)/ }, { block: /^interface FastEthernet0\/3$/, has: /^ +(shutdown)$/ }],
    near: [["show vlan brief | show vlan", "That lists who belongs to each VLAN, up or down."],
      ["show mac address-table", "A dark port learns no addresses. That is the result, not the cause."],
      ["show interfaces trunk", "F0/3 is an access port, so it is never listed there."],
      ["show cdp neighbors | show cdp neighbors detail", "PCs do not speak CDP."]],
    f: [["Status", "", "Status"], ["Vlan", "A wrong VLAN still gives a link light.", "Vlan"], ["Duplex", "A duplex mismatch still gives a link light.", "Duplex"], ["Kind of port", "F0/3 and F0/4 are the same kind of port.", "Type"]],
    why: "F0/3 is disabled: someone typed shutdown on it. A dead cable would read notconnect." },

  { id: "w09_duplex", kind: "which", day: 9, obj: "1.1",
    task: "SW1 and SW2 connect on G0/1. Last night SW2's end was taken off auto and fixed by hand for 100 Mb/s. SW1's end is still on auto. The link stays up, but copies across it crawl, though traffic never passes 20 Mb/s. A new cable changed nothing.",
    dev: ["SW1", "SW2", "PC1"], at: ["SW1"], far: ["SW2"],
    no: { PC1: "Every copy across the link is slow, so look at the link." },
    pre: [["SW2(config)#", "interface g0/1"], ["SW2(config-if)#", "speed 100"], ["SW2(config-if)#", "duplex full"], ["SW1(config)#", "interface g0/1"], ["SW1(config-if)#", "no shutdown"]],
    a: "show interfaces g0/1",
    ev: [{ after: /^ +(Half-duplex)/, re: /(\d+ late collision)/ }, { re: /^Gi0\/1 .*(a-half) / }],
    near: [["show interfaces trunk", "The link carries traffic, so it is trunking."],
      ["show ip interface brief", "That shows up or down. The link is up."],
      ["show cdp neighbors | show cdp neighbors detail", "That reports SW2's end. Look at how SW1's end runs."],
      ["show spanning-tree | show spanning-tree vlan 1 | show spanning-tree vlan 10", "A blocked link carries nothing. This one is slow."],
      ["show mac address-table", "Addresses are learned. The link is slow, not broken."]],
    f: [["Duplex and late collisions", "", "late collision"], ["Speed", "Both ends run at 100 Mb/s, or the link would be down.", "100Mb/s"], ["CRC errors", "They climb at the full duplex end. This end has none.", "CRC"], ["MTU", "It limits the size of a packet, not how busy the link can get.", "MTU"]],
    why: "SW2 was fixed at full duplex, so SW1 on auto could not negotiate and fell back to half. The half end counts late collisions." },

  { id: "w39_apipa", kind: "which", day: 39, obj: "1.7",
    task: "PC1 is new, still set up as it left the factory, and was plugged in this morning. It reaches nothing, not even R1. Its link light is on. PCs that have been on since last week still work, on the same switch and in the same VLAN. SW1 filters nothing.",
    dev: ["PC1", "SW1", "R1"], at: ["PC1"],
    no: { SW1: "The light is on and the other PCs work through it. Start at the one that fails.", R1: "The other PCs reach it. Start at the one that fails." },
    pre: [["R1(config)#", "no service dhcp"], ["C:\\>", "ipconfig /renew"]],
    a: "ipconfig /all | ipconfig",
    ev: [{ re: /^ +Autoconfiguration IPv4 Address[ .]*: (169\.254\.[\d.]+)/ }, { re: /^ +(169\.254\.0\.0) / }, { re: /^Interface: (169\.254\.[\d.]+)/ }],
    near: [["ping 192.168.1.1", "The clue says that fails. Find out why."], ["nslookup www.example.com", "It reaches nothing at all, so this is not about names."], ["tracert 192.168.1.1", "The clue says R1 cannot be reached. Find out why."]],
    f: [["IPv4 address", "", "IPv4 Address"], ["Subnet mask", "It came with the address, so it is a result.", "Subnet Mask"], ["Default gateway", "It is blank because nothing was leased. That is a result too.", "Default Gateway"], ["DNS suffix", "It only completes short names.", "DNS Suffix"]],
    why: "169.254.x.x means Windows asked for a lease and nobody answered, so it made up an address. Next, check the DHCP server. The PCs that work still hold old leases." },

  { id: "w39_relay", kind: "which", day: 39, obj: "1.7",
    task: "The DHCP server sits behind R2 and has a pool for each of R1's two LANs. PCs on R1's G0/1 LAN get addresses. PCs on its G0/2 LAN get none, yet one given an address by hand pings the server. R1 and SW1 filter nothing, and both pools have free addresses.",
    dev: ["SW1", "R1", "R2"], at: ["R1"],
    no: { SW1: "The PC with a typed address gets through it.", R2: "The G0/1 LAN gets its addresses through R2, so that path works." },
    pre: [["R1(config)#", "interface g0/1"], ["R1(config-if)#", "ip address 192.168.1.1 255.255.255.0"], ["R1(config-if)#", "ip helper-address 10.0.12.2"], ["R1(config)#", "interface g0/2"], ["R1(config-if)#", "ip address 192.168.2.1 255.255.255.0"], ["R1(config-if)#", "no shutdown"]],
    a: "show ip interface g0/2",
    ev: [{ from: /^GigabitEthernet0\/2 is/, re: /^ +(Helper address is not set)$/ }, { block: /^interface GigabitEthernet0\/2$/, lacks: /^ +ip helper-address/ }],
    near: [["show ip interface g0/1", "That LAN works. Look at the other one."],
      ["show ip interface brief", "That shows addresses and up or down. A typed address works, so both are fine."],
      ["show ip route", "Pings reach the server, so routing works."],
      ["show ip dhcp binding | show ip dhcp pool", "The server is behind R2. R1 leases nothing."],
      ["show access-lists | show ip access-lists", "The clue says R1 filters nothing."]],
    f: [["Helper address", "", "Helper address"], ["Inbound access list", "The clue says R1 filters nothing.", "Inbound  access list"], ["Internet address", "A PC with a typed address gets through R1, so it is right.", "Internet address"], ["MTU", "DHCP messages are small. Pings cross too.", "MTU"]],
    why: "A DHCP request is a broadcast, and a router does not forward those. G0/2 has no helper address, so the request stops at R1." },

  { id: "w67_gateway", kind: "which", day: 67, obj: "1.6",
    task: "PC1 pings every other PC on its LAN but cannot ping 10.2.2.80, a server on another network. PC2 beside it, on the same switch and in the same VLAN, reaches the server. PC1 was set up by hand. R1 filters nothing.",
    dev: ["PC1", "SW1", "R1"], at: ["PC1"],
    no: { SW1: "PC1 reaches its whole LAN through it.", R1: "PC2 reaches the server through it." },
    pre: [["R1(config)#", "interface g0/1"], ["R1(config-if)#", "ip address 192.168.1.1 255.255.255.0"], ["C:\\>", "netsh interface ip set address \"Ethernet0\" static 192.168.1.10 255.255.255.0 192.168.1.11"]],
    a: "ipconfig /all | ipconfig",
    ev: [{ re: /^ +Default Gateway[ .]*: (192\.168\.1\.11)$/ }, { re: /^ +0\.0\.0\.0 +0\.0\.0\.0 +(192\.168\.1\.11) / }],
    near: [["arp -a", "That lists LAN neighbors PC1 has talked to. Those work."], ["ping 10.2.2.80", "The clue says that fails. Find out why."], ["tracert 10.2.2.80", "That shows the packet never leaves the LAN, not why."], ["nslookup www.example.com", "The ping is to an address, so names play no part."]],
    f: [["Default gateway", "", "Default Gateway"], ["Subnet mask", "PC1 reaches its whole LAN, so the mask fits.", "Subnet Mask"], ["IPv4 address", "PC1 reaches its whole LAN, so its own address works.", "IPv4 Address"], ["Adapter name", "It is a label.", "Ethernet adapter"]],
    why: "PC1 sends everything for other networks to 192.168.1.11. The router is 192.168.1.1." },

  { id: "w16_wrongvlan", kind: "which", day: 16, obj: "2.2",
    task: "PC1 is on SW1 F0/1 and PC2 is on SW1 F0/2. Both belong to Sales, 10.0.10.0/24, and both have a correct address and a link light. PC1 reaches every other Sales PC on SW1. PC2 reaches none of them. SW1 has no security or filters set.",
    dev: ["PC2", "SW1", "R1"], at: ["SW1"],
    no: { PC2: "Its address is correct and its light is on. Look at where it is plugged in.", R1: "They share one subnet, so no router is involved." },
    pre: [["SW1(config)#", "interface f0/2"], ["SW1(config-if)#", "switchport access vlan 20"]],
    a: "show vlan brief | show vlan",
    ev: [{ re: /^(20) +HR +active +(Fa0\/2),/ }, { re: /^Fa0\/2 +connected +(20) / }, { re: /^(Access Mode VLAN: 20.*)$/ }, { block: /^interface FastEthernet0\/2$/, has: /^ +(switchport access vlan 20)$/ }],
    also: "show mac address-table",
    near: [["show interfaces trunk", "Both PCs are on SW1, so no trunk is involved."],
      ["show ip interface brief", "That shows up or down. Both lights are on."],
      ["show spanning-tree | show spanning-tree vlan 10", "Both PCs' ports forward. Find out who each one can reach."],
      ["show cdp neighbors | show cdp neighbors detail", "PCs do not speak CDP."],
      ["show port-security", "The clue says SW1 has no security set."]],
    f: [["Ports in each VLAN", "", "Ports"], ["VLAN status", "Sales is active: PC1 uses it.", "Status"], ["VLAN name", "It is a label. Frames carry the number.", "Name"], ["VLANs 1002 to 1005", "Old defaults on every switch. No PC uses them.", "1002"]],
    why: "F0/2 is in VLAN 20 (HR), so PC2 is cut off from Sales in VLAN 10." },

  { id: "w18_svidown", kind: "which", day: 18, obj: "2.1",
    task: "SW1 is a Layer 3 switch with a gateway address on interface Vlan10 and one on interface Vlan30. Vlan10 is up. Vlan30 is up, line protocol down, although it was never shut and VLAN 30 exists. The PCs meant for it are plugged in with their lights on. SW1 is not connected to another switch.",
    dev: ["SW1", "R1", "PC1"], at: ["SW1"],
    no: { R1: "Vlan30 lives on SW1.", PC1: "The gateway is down on SW1 itself." },
    pre: [["SW1(config)#", "ip routing"], ["SW1(config)#", "vlan 30"], ["SW1(config-vlan)#", "name LAB"], ["SW1(config)#", "interface g0/1"], ["SW1(config-if)#", "shutdown"], ["SW1(config)#", "interface vlan 10"], ["SW1(config-if)#", "ip address 10.0.10.1 255.255.255.0"], ["SW1(config-if)#", "no shutdown"],
      ["SW1(config)#", "interface vlan 30"], ["SW1(config-if)#", "ip address 10.0.30.1 255.255.255.0"], ["SW1(config-if)#", "no shutdown"]],
    a: "show vlan brief | show vlan",
    ev: [{ re: /^(30) +LAB +active *$/, empty: "Ports" }],
    also: "show interfaces status | show running-config | show vlan id 30",
    near: [["show ip interface brief | show interfaces vlan 30 | show ip interface vlan 30", "That repeats the clue: up, line protocol down."],
      ["show running-config interface vlan 30", "The clue clears it: an address, and never shut."],
      ["show ip route", "A gateway that is down has no route. That is the result, not the cause."],
      ["show interfaces trunk", "SW1 is not connected to another switch, so nothing is trunked."],
      ["show spanning-tree vlan 30 | show spanning-tree", "That runs only where a link is up. It shows the result."]],
    f: [["Ports in VLAN 30", "", "Ports"], ["Status of VLAN 30", "It is active. The VLAN exists.", "Status"], ["Name of VLAN 30", "It is a label.", "Name"], ["VLANs 1002 to 1005", "Old defaults on every switch.", "1002"]],
    why: "VLAN 30 has no ports, so nothing in it is up. Vlan30 comes up when a port in its VLAN does." },

  { id: "w18_norouting", kind: "which", day: 18, obj: "2.1",
    task: "SW1 is a Layer 3 switch. PCs in VLAN 10 and VLAN 20 each ping their own gateway on it, but not each other. Both gateway interfaces are up with the right addresses, the PCs are set up correctly, and nothing is filtered.",
    dev: ["PC1", "SW1", "R1"], at: ["SW1"],
    no: { PC1: "It is set up correctly and reaches its gateway.", R1: "Both gateways are on SW1." },
    pre: [["SW1(config)#", "interface vlan 10"], ["SW1(config-if)#", "ip address 10.0.10.1 255.255.255.0"], ["SW1(config-if)#", "no shutdown"], ["SW1(config)#", "interface vlan 20"], ["SW1(config-if)#", "ip address 10.0.20.1 255.255.255.0"], ["SW1(config-if)#", "no shutdown"]],
    a: "show ip route",
    ev: [{ re: /^(Host +Gateway +Last Use +Total Uses +Interface)$/ }],
    also: "show running-config | show running-config | include routing | show running-config | include ip routing | show ip protocols | show ip route connected",
    near: [["show ip interface brief | show interfaces vlan 10 | show interfaces vlan 20", "The clue says both are up with the right addresses."],
      ["show vlan brief | show vlan", "Each PC reaches its gateway, so each is in the right VLAN."],
      ["show interfaces trunk", "Each PC reaches its gateway, so its frames arrive."],
      ["show access-lists | show ip access-lists", "The clue says nothing is filtered."],
      ["show arp | show ip arp", "Each PC reaches its gateway, so ARP works."]],
    f: [["A host table, no routes", "", "Host               Gateway"], ["Default gateway", "SW1 uses it for its own traffic, not the PCs'.", "Default gateway"], ["Total uses", "It counts traffic per entry, and there are no entries.", "Total Uses"], ["ICMP redirect cache", "Empty is normal.", "ICMP redirect cache"]],
    why: "A switch that routes lists C and L routes here. This host table means ip routing is off." },

  { id: "w20_blocked", kind: "which", day: 20, obj: "2.5",
    task: "SW1, SW2 and SW3 form a triangle and every link is up. Both ends of every trunk allow VLAN 10. PC traffic in VLAN 10 crosses the SW1 to SW2 link and the SW2 to SW3 link, but never the SW1 to SW3 link. SW1's end of that link is forwarding.",
    dev: ["SW1", "SW2", "SW3"], at: ["SW3"],
    no: { SW1: "Its end is forwarding.", SW2: "Both of its links carry VLAN 10." },
    pre: [["SW1(config)#", "spanning-tree mode rapid-pvst"], ["SW2(config)#", "spanning-tree mode rapid-pvst"], ["SW3(config)#", "spanning-tree mode rapid-pvst"], ["SW2(config)#", "spanning-tree vlan 10 priority 4096"], ["SW1(config)#", "spanning-tree vlan 10 priority 24576"], ["SW3(config)#", "spanning-tree vlan 10 priority 32768"]],
    a: "show spanning-tree vlan 10 | show spanning-tree",
    ev: [{ from: /^VLAN0010$/, re: /^Gi0\/1 +(Altn BLK)/ }],
    also: "show spanning-tree blockedports | show spanning-tree interface g0/1 | show interfaces trunk | show interfaces g0/1 trunk",
    near: [["show interfaces status | show ip interface brief", "Every link is up. This one is held back on purpose."],
      ["show vlan brief | show vlan", "That lists access ports, not the links between switches."],
      ["show mac address-table | show mac address-table vlan 10", "Nothing is learned there. That is the result."],
      ["show cdp neighbors | show cdp neighbors detail", "CDP crosses a blocked link too. It only says who is there."],
      ["show etherchannel summary", "Each link of the triangle stands alone."]],
    f: [["Role and Sts", "", "Role Sts"], ["Root ID", "That says which switch is the root, not which port waits.", "Root ID"], ["Hello Time", "All three switches take it from the root.", "Hello Time"], ["Link type", "P2p only means a full duplex link.", "Type"]],
    why: "SW3's G0/1 is the alternate port (Altn) and is blocking (BLK). STP closes one link of the triangle to stop a loop." },

  { id: "w23_bundle", kind: "which", day: 23, obj: "2.1",
    task: "SW1 and SW2 join two 1 Gb/s cables into one link with LACP. It carried close to 2 Gb/s until someone worked on SW1 last night. Now it still works but never passes 1 Gb/s, with the same users and the same load balancing. Both cables have a link light.",
    dev: ["SW1", "SW2", "PC1"], at: ["SW1"], far: [],
    no: { SW2: "Nobody touched it. Start where the work was done.", PC1: "Every user is limited, so look at the link." },
    pre: [["SW1(config)#", "interface range g0/1 - 2"], ["SW1(config-if-range)#", "channel-group 1 mode active"], ["SW1(config)#", "interface g0/2"], ["SW1(config-if)#", "speed 100"], ["SW2(config)#", "interface range g0/1 - 2"], ["SW2(config-if-range)#", "channel-group 1 mode active"]],
    a: "show etherchannel summary",
    ev: [{ re: /^1 +Po1.*(Gi0\/2\(s\))/ }, { re: /^Gi0\/2 .* (100) / }, { re: /^ +(Full-duplex, 100Mb\/s)/ }],
    also: "show running-config interface g0/2 | show running-config | show etherchannel port-channel | show etherchannel 1 summary | show etherchannel detail | show lacp neighbor | show lacp internal | show interfaces g0/2 etherchannel | show interfaces etherchannel",
    near: [["show interfaces trunk", "The bundle works as one link. Look inside it."],
      ["show ip interface brief", "That shows up or down. Both cables have a light."],
      ["show spanning-tree | show spanning-tree vlan 1 | show spanning-tree vlan 10", "STP sees the bundle as one link, so it cannot show a missing member."],
      ["show vlan brief | show vlan", "That lists access ports, not the members of a bundle."],
      ["show cdp neighbors | show cdp neighbors detail", "SW2 is there on both cables. That does not say which are in use."],
      ["show interfaces g0/1", "That one is in use. Look at both at once."]],
    f: [["Letter after each member", "", "Gi0/2(s)"], ["Letters after Po1", "SU: Layer 2 and in use. The bundle works.", "Po1(SU)"], ["Protocol column", "LACP is right, and it built the bundle.", "Protocol"], ["Number of aggregators", "One bundle is what they built.", "Number of aggregators"]],
    why: "G0/2 is suspended (s), so only G0/1 (P) carries traffic. Its speed no longer matches G0/1's." },

  { id: "w24_path", kind: "which", day: 24, obj: "3.1",
    task: "R1 reaches 10.1.0.0/16 through R2 at 10.0.12.2. Traffic for most of it gets there. Traffic for the server 10.1.1.55 leaves R1 toward 192.168.1.2 on the LAN side and dies. Both paths were typed in by hand, and R1 has no traffic policies.",
    dev: ["R1", "R2", "SW1"], at: ["R1"],
    no: { R2: "The server's traffic never gets to it.", SW1: "It delivers what R1 sends. R1 picks the direction." },
    pre: [["R1(config)#", "ip route 10.1.0.0 255.255.0.0 10.0.12.2"], ["R1(config)#", "ip route 10.1.1.0 255.255.255.0 192.168.1.2"]],
    a: "show ip route 10.1.1.55",
    ev: [{ re: /^Routing entry for (10\.1\.1\.0\/24)$/ }, { re: /^S +(10\.1\.1\.0\/24 \[1\/0\] via 192\.168\.1\.2)/ }, { re: /^(ip route 10\.1\.1\.0 255\.255\.255\.0 192\.168\.1\.2)$/ }],
    also: "show ip cef 10.1.1.55 | show ip route 10.1.1.0 | show ip route 10.1.1.0 255.255.255.0",
    near: [["show ip interface brief", "Traffic leaves R1, so the interfaces are up."], ["show ip protocols", "Both paths were typed by hand, so no routing protocol chose."], ["show ip arp | show arp", "That finds a neighbor's MAC after the direction is picked."],
      ["traceroute 10.1.1.55 | ping 10.1.1.55", "The clue gives you the result. Find what picked that direction."], ["show access-lists | show ip access-lists", "A filter drops traffic. It does not turn it."], ["show cdp neighbors | show cdp neighbors detail", "That says who is connected, not where R1 sends traffic."]],
    f: [["Prefix of the entry", "", "Routing entry for"], ["Distance", "It ranks sources of the same prefix. Both are 1 here.", "distance"], ["Metric", "It ranks paths to the same prefix. Both are 0 here.", "metric"], ["Traffic share count", "It splits traffic between equal paths. Only one is used.", "traffic share count"]],
    why: "10.1.1.55 fits 10.1.1.0/24 and 10.1.0.0/16. The longest prefix, /24, wins, and it points to 192.168.1.2." },

  { id: "w11_mask", kind: "which", day: 11, obj: "3.2",
    task: "One line was typed on R1 to reach a branch LAN, 10.50.0.0/24, through R2. From R1, 10.50.0.3 answers. 10.50.0.50 does not: R1 has nowhere to send it. R2 reaches both.",
    dev: ["R1", "R2"], at: ["R1"],
    no: { R2: "It reaches both hosts." },
    pre: [["R1(config)#", "no ip route 0.0.0.0 0.0.0.0 10.0.12.2"], ["R1(config)#", "ip route 10.50.0.0 255.255.255.248 10.0.12.2"]],
    a: "show ip route static | show ip route",
    ev: [{ re: /(10\.50\.0\.0\/29)/ }, { re: /^(ip route 10\.50\.0\.0 255\.255\.255\.248 10\.0\.12\.2)$/ }],
    near: [["show ip interface brief", "10.50.0.3 answers, so the path to R2 is up."], ["show ip protocols", "The line was typed by hand. No routing protocol is involved."], ["show ip arp | show arp", "R2 is found: 10.50.0.3 answers through it."],
      ["ping 10.50.0.50 | traceroute 10.50.0.50", "The clue says that fails. Find out why."], ["show ip route 10.50.0.50", "That says only that nothing matches. Look at what R1 does have."], ["show access-lists | show ip access-lists", "R1 has nowhere to send it. That is not a filter."]],
    f: [["Prefix length", "", "10.50.0.0/29"], ["Next hop", "10.50.0.3 answers through the same one.", "via 10.0.12.2"], ["Administrative distance", "Nothing competes with this line, and it is in use.", "[1/0]"], ["Code S", "It says the line was typed by hand. You knew that.", "S        10.50.0.0"]],
    why: "The line was typed with 255.255.255.248, a /29. It covers 10.50.0.0 to 10.50.0.7, so .50 falls outside." },

  { id: "w27_timers", kind: "which", day: 27, obj: "3.3",
    task: "R1 and R2 ping each other, and both run OSPF on that link in area 0. A capture shows OSPF packets arriving from both ends, yet neither lists the other. They were neighbors until last night, when R2 was tuned to notice a failure sooner. Nothing else changed, and R1 has factory settings.",
    dev: ["R1", "R2", "SW1"], at: ["R2"], far: ["R1"],
    no: { SW1: "OSPF packets from both ends cross it." },
    pre: [["R1(config)#", "router ospf 1"], ["R1(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"], ["R2(config)#", "router ospf 1"], ["R2(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"], ["R2(config)#", "interface g0/0"], ["R2(config-if)#", "ip ospf hello-interval 5"]],
    a: "show ip ospf interface | show ip ospf interface g0/0",
    ev: [{ re: /(Hello 5, Dead 20)/ }],
    also: "show running-config interface g0/0 | show running-config | show running-config | include hello | show running-config | include ospf",
    near: [["show ip ospf neighbor | show ip ospf neighbor detail", "You know that one is empty. Find out why."], ["show ip ospf interface brief", "That lists area, cost and state. The clue settles the area."],
      ["show ip protocols | show ip ospf", "That shows the whole process. The setting is on the link."], ["show ip ospf database", "Nothing was exchanged. That is the result, not the cause."],
      ["show ip route | show ip route ospf", "No neighbor, so no OSPF routes. That is the result, not the cause."], ["show ip interface brief", "The link works: pings cross it."], ["show running-config | section ospf", "The setting was typed on the link, not under the process."]],
    f: [["Hello and dead timers", "", "Hello 5, Dead 20"], ["Router priority", "It decides the DR, not whether they become neighbors.", "Priority 1"], ["Router ID", "The two must differ, and they do.", "Router ID"], ["Cost", "Each end may have its own.", "Cost"]],
    why: "R2 says hello every 5 seconds and waits 20. R1 uses 10 and 40. They must match, or no neighbor forms." },

  { id: "w27_samerid", kind: "which", day: 27, obj: "3.3",
    task: "R2 was built by pasting in R1's configuration and then correcting its addresses. The two ping each other. Both run OSPF on that link in area 0 with factory timers, and hellos arrive at both ends, but neither lists the other. R1 is the original and is correct.",
    dev: ["R1", "R2", "SW1"], at: ["R2"],
    no: { R1: "It is the original and is correct. Check the copy.", SW1: "Pings cross it." },
    pre: [["R1(config)#", "router ospf 1"], ["R1(config-router)#", "router-id 1.1.1.1"], ["R1(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"], ["R2(config)#", "router ospf 1"], ["R2(config-router)#", "router-id 1.1.1.1"], ["R2(config-router)#", "network 10.0.12.0 0.0.0.255 area 0"]],
    a: "show ip protocols",
    ev: [{ re: /(Router ID 1\.1\.1\.1)/ }, { re: /^ *(router-id 1\.1\.1\.1)$/ }],
    also: "show ip ospf | show ip ospf database | show logging",
    near: [["show ip ospf neighbor | show ip ospf neighbor detail", "You know that one is empty. Find out why."], ["show ip ospf interface brief", "That lists area, cost and state. The clue settles the area."], ["show ip interface brief", "The addresses were corrected, and pings work."],
      ["show ip route | show ip route ospf", "No neighbor, so no OSPF routes. That is the result, not the cause."], ["show running-config interface g0/0", "Its address was corrected, and the timers are factory."]],
    f: [["Router ID", "", "Router ID"], ["Routing for Networks", "OSPF runs on the link at both ends.", "Routing for Networks"], ["Maximum path", "It limits equal paths, not neighbors.", "Maximum path"], ["Distance", "It ranks OSPF against other sources of routes.", "Distance: (default"]],
    why: "R2 still calls itself 1.1.1.1, and so does R1. Two OSPF routers with one ID never become neighbors." },

  { id: "w33_nexthop", kind: "which", day: 33, obj: "3.2",
    task: "R1 and R2 share 2001:DB8:0:12::/64, where R1 is ::1 and R2 is ::2. One line was typed on R1 to reach 2001:DB8:2::/64, the LAN behind R2. R1 pings R2's ::2, but nothing for that LAN ever arrives at R2. R1 filters nothing.",
    dev: ["R1", "R2", "SW1"], at: ["R1"],
    no: { R2: "Nothing for that LAN gets to it. R1 is sending it somewhere.", SW1: "R1 pings R2 through it." },
    pre: [["R1(config)#", "ipv6 unicast-routing"], ["R1(config)#", "ipv6 route 2001:DB8:2::/64 2001:DB8:0:12::22"]],
    a: "show ipv6 route | show ipv6 route static",
    ev: [{ after: /^S +(2001:DB8:2::\/64)/, re: /^ +(via 2001:DB8:0:12::22)$/ }, { re: /^(ipv6 route 2001:DB8:2::\/64 2001:DB8:0:12::22)$/ }],
    also: "show ipv6 route 2001:DB8:2:: | show ipv6 route 2001:DB8:2::/64 | show ipv6 route 2001:DB8:2::1 | show ipv6 cef",
    near: [["show ipv6 interface brief | show ipv6 interface | show ipv6 interface g0/0", "R1 pings R2, so the link and both addresses work."], ["show ipv6 neighbors", "That maps addresses on the link to MACs. It does not say where the LAN's traffic goes."],
      ["show ip route", "That is IPv4. The LAN is IPv6."], ["show ipv6 protocols | show ipv6 ospf neighbor", "The line was typed by hand. No routing protocol is involved."], ["ping 2001:DB8:0:12::2", "The clue says that works."]],
    f: [["Via address", "", "via 2001:DB8:0:12::22"], ["Prefix length", "/64 is the size of the LAN.", "2001:DB8:2::/64"], ["Code S", "It says the line was typed by hand. You knew that.", "S   2001:DB8:2::/64"], ["Distance and metric", "Nothing competes with this line.", "[1/0]"]],
    why: "The line sends the LAN's traffic to ::22, a neighbor that does not exist. R2 is ::2." },

  { id: "w29_preempt", kind: "which", day: 29, obj: "3.4",
    task: "R1 and R2 share gateway 192.168.1.254 with HSRP. R1 was in charge until it restarted. It has been back for an hour and still has the higher priority, yet R2 is in charge.",
    dev: ["R1", "R2", "PC1"], at: ["R1"], far: ["R2"],
    no: { PC1: "Its gateway answers. It cannot tell which router replies." },
    pre: [["R1(config)#", "interface g0/1"], ["R1(config-if)#", "ip address 192.168.1.2 255.255.255.0"], ["R1(config-if)#", "standby 1 ip 192.168.1.254"], ["R1(config-if)#", "standby 1 priority 120"], ["R2(config)#", "interface g0/1"], ["R2(config-if)#", "ip address 192.168.1.3 255.255.255.0"], ["R2(config-if)#", "standby 1 ip 192.168.1.254"],
      ["R1(config)#", "interface g0/1"], ["R1(config-if)#", "shutdown"], ["R1(config-if)#", "no shutdown"]],
    a: "show standby brief",
    ev: [{ after: /^ +(P indicates configured to preempt\.)$/, re: /^(Gi0\/1 +1 +120 +Standby)/ }, { re: /^ +(Preemption disabled)$/ }, { block: /^interface GigabitEthernet0\/1$/, lacks: /^ +standby 1 preempt/ }],
    near: [["show ip interface brief", "R1 has been back for an hour. Its interface is up."], ["show vrrp | show vrrp brief", "The clue says HSRP."], ["show ip route", "That shows where R1 sends traffic, not who owns the gateway."], ["show ip arp | show arp", "That maps the gateway to a MAC, not to a reason."], ["show logging", "That says when it changed, not why it stays."]],
    f: [["P column", "", "Pri P State"], ["Pri column", "R1 has 120 to R2's 100. Higher already.", "Pri"], ["Grp column", "Both are in group 1, or both would be in charge.", "Grp"], ["Virtual IP column", "Both show 192.168.1.254.", "Virtual IP"]],
    why: "No P: R1 is not set to preempt, so its higher priority does not take the role back from R2." },

  { id: "w42_sshrefused", kind: "which", day: 42, obj: "4.1",
    task: "The admin PC cannot open SSH to SW1: refused at once. Telnet from the same PC logs in with the username admin. SW1 has its keys, SSH version 2 is on, and no filter on the way looks at the application.",
    dev: ["SW1", "R1", "PC1"], at: ["SW1"],
    no: { R1: "Telnet crosses it from the same PC, and nothing filters by application.", PC1: "Telnet works from it, so it reaches SW1." },
    pre: [["SW1(config)#", "ip domain-name lab.local"], ["SW1(config)#", "username admin secret Cisco123"], ["SW1(config)#", "crypto key generate rsa modulus 2048"], ["SW1(config)#", "ip ssh version 2"], ["SW1(config)#", "access-list 10 permit 192.168.1.0 0.0.0.255"],
      ["SW1(config)#", "line vty 0 15"], ["SW1(config-line)#", "access-class 10 in"], ["SW1(config-line)#", "login local"], ["SW1(config-line)#", "transport input telnet"]],
    a: "show running-config | section vty | show running-config | section line vty",
    ev: [{ re: /^ +(transport input telnet)$/ }],
    also: "show line vty 0 | show line",
    near: [["show ip ssh", "The clue says SSH is on, version 2."], ["show users | show ssh", "That lists who is logged in now."], ["show access-lists | show ip access-lists", "Telnet gets in from the same PC, so no list stops it."],
      ["show ip interface brief", "Telnet gets in, so SW1 has a working address."], ["show crypto key mypubkey rsa", "The clue says SW1 has its keys."], ["show running-config | include username", "Telnet takes that username, so it exists."]],
    f: [["transport input", "", "transport input"], ["login local", "Telnet uses it too, and logs in.", "login local"], ["access-class", "Telnet passes it from the same PC.", "access-class"], ["line vty 5 15", "It is set the same as 0 4.", "line vty 5 15"]],
    why: "transport input telnet lets only Telnet in. SSH needs transport input ssh." },

  { id: "w50_rogue", kind: "which", day: 50, obj: "4.7",
    task: "Someone plugged a home router into SW1. PCs in VLAN 20 now lease addresses from it and send their traffic to it. When it was tried in a VLAN 10 socket, SW1 dropped its offers. The real server is reached over the uplink, G0/1.",
    dev: ["PC5", "SW1", "R1"], at: ["SW1"],
    no: { PC5: "It took the first offer it got. Find out why that offer got through.", R1: "The bad offers never cross it. They stay in VLAN 20 on SW1." },
    pre: [["SW1(config)#", "ip dhcp snooping"], ["SW1(config)#", "ip dhcp snooping vlan 10"], ["SW1(config)#", "interface g0/1"], ["SW1(config-if)#", "ip dhcp snooping trust"]],
    a: "show ip dhcp snooping",
    ev: [{ after: /^(DHCP snooping is configured on following VLANs:)$/, re: /^(10)$/ }],
    also: "show running-config | show running-config | include snooping",
    near: [["show ip dhcp snooping binding", "That lists leases it has watched. Nothing in VLAN 20 is watched, so nothing is listed."], ["show ip dhcp binding | show ip dhcp pool", "The real server is elsewhere, so SW1 leases nothing."], ["show vlan brief | show vlan", "The PCs are in the right VLAN."],
      ["show mac address-table", "That finds the home router's port. It does not say why its offers got through."], ["show ip arp inspection", "That checks ARP. The bad offers are DHCP."], ["show port-security", "That limits MACs on a port. Nobody said it is in use."], ["show interfaces trunk", "The uplink works. The bad offers come from inside SW1."]],
    f: [["Configured VLANs", "", "configured on following VLANs"], ["Trusted ports", "Only the uplink is trusted, as it should be.", "Trusted"], ["Option 82", "It tags requests. It blocks no offers.", "option 82"], ["Rate limit", "It counts messages per second. One offer is enough.", "Rate limit"]],
    why: "DHCP snooping is on for VLAN 10 only, so SW1 lets any port in VLAN 20 make offers." }
];
ITEMS.push(...WHICH);

const WHICHLAB = (() => {
  const isPc = h => /^PC\d*$/.test(h), promptOf = h => isPc(h) ? "C:\\>" : h + "#";
  const mode = p => /^[A-Z]:\\>$/.test(p) ? "windows" : (p.match(/\(([a-z0-9-]+)\)#$/) || [, "exec"])[1];
  const text = out => Array.from(out || []).map(l => typeof l === "string" ? l : l.t || "");
  // the devices with the fault on them. Their console messages (a neighbor lost) are read here, so none shows up later
  function start(it) {
    const shows = [...it.at, ...(it.far || [])].map(h => isPc(h) ? [promptOf(h), "ipconfig"] : [promptOf(h), "show clock"]), all = [...it.pre, ...shows];
    const d = DEV.create(all[0][0], all.map(s => s[1]), all.map(s => s[0]));
    for (const [p, l] of all) DEV.run(d, mode(p), l, p);
    return d;
  }
  const show = (dev, host, line) => { const out = DEV.run(dev, mode(promptOf(host)), line, promptOf(host)); return { lines: text(out), known: !(out && out.sim === false) }; };
  // the parts of a line a pattern captures, each marked on its own
  const span = (l, i, re) => { const m = l.match(re); let p = m.index; return (m.length > 1 ? m.slice(1) : [m[0]]).filter(Boolean).map(g => { const a = l.indexOf(g, p); p = a + g.length; return { i, a, b: p }; }); };
  // a cell that is empty: its place under the heading named
  const gap = (lines, i, name) => { const h = lines.slice(0, i).reverse().find(l => l.includes(name)), a = h.indexOf(name); return [{ i, a, b: a + name.length }]; };
  // where the deciding field is in some output: [{ i: line, a, b: from and to }], or null when it is not there
  function find(it, lines) {
    for (const e of it.ev) {
      if (e.block && e.has) {   // a line of one interface
        const i = lines.findIndex(l => e.block.test(l)); if (i < 0) continue;
        for (let j = i + 1; j < lines.length && /^ +\S/.test(lines[j]); j++) if (e.has.test(lines[j])) return span(lines[j], j, e.has);
        continue;
      }
      if (e.block) {   // a setting that is missing: the interface's own lines, when the output would have shown it
        const i = lines.findIndex(l => e.block.test(l)); if (i < 0) continue;
        let j = i + 1; while (j < lines.length && /^ +\S/.test(lines[j])) j++;
        if (lines.slice(i + 1, j).some(l => e.lacks.test(l)) || (j === i + 1 && !lines.some(l => e.lacks.test(l)))) continue;
        return lines.slice(i, j).map((l, k) => ({ i: i + k, a: l.search(/\S/), b: l.length }));
      }
      if (!e.after) { const from = e.from ? lines.findIndex(l => e.from.test(l)) : 0; if (from < 0) continue; const i = lines.findIndex((l, k) => k >= from && e.re.test(l)); if (i >= 0) return [...span(lines[i], i, e.re), ...(e.empty ? gap(lines, i, e.empty) : [])]; continue; }
      const h = lines.findIndex(l => e.after.test(l)); if (h < 0) continue;
      for (let i = h + 1; i < lines.length && lines[i].trim() && !e.after.test(lines[i]); i++) if (e.re.test(lines[i])) return [...span(lines[h], h, e.after), ...span(lines[i], i, e.re)];
    }
    return null;
  }
  // what a typed line earns: { ok, lines, marks } when its output shows the deciding field, { free: why } when this lab
  // cannot show what IOS would (no try used), or { why, ios } for a wrong one
  function judge(it, dev, host, line) {
    // a short form of the command to learn is run in full (sh int tr), so its output is always that command's
    const full = alts(it.a).find(a => matchOne(line, a)) || line.trim(), isShow = isPc(host) ? /^(ipconfig|arp|route|ping|tracert|nslookup|netstat)\b/i.test(full) : /^sh(ow?)?\s/i.test(full), out = isShow ? show(dev, host, full) : { lines: [], known: true };
    const marks = out.known ? find(it, out.lines) : null, main = alts(it.a)[0];
    if (marks && it.f.every(f => out.lines.some(l => l.includes(f[2])))) return { ok: true, lines: out.lines, marks };
    // right, but its output does not hold all four fields (or this lab cannot print it): step 3 reads the main command's
    if (marks || (it.also && accepts(line, it.also))) { const m = show(dev, host, main); return { ok: true, lines: m.lines, marks: find(it, m.lines), via: main }; }
    const near = (it.near || []).find(([c]) => accepts(line, c)); if (near) return { why: near[1] };
    if (/^(do )?(conf|int|no |router|vlan|ip |switchport|enable|exit|end|netsh)/i.test(line.trim())) return { why: isPc(host) ? "This is a Windows PC, not a Cisco device." : "Look before you change anything: start with show." };
    if (isPc(host)) return { why: /^sh/i.test(line.trim()) ? "This is a Windows PC. It does not know show." : "It does not settle this clue." };
    if (/^sh\w* run/i.test(line.trim()) && find(it, show(dev, host, "show running-config").lines)) return { why: "The answer is in the running config, but that filter or port leaves it out." };
    const hint = wrongModeHint(IOSDB, "exec", line), about = describe(line, "exec");
    if (!out.known && about) return { free: "This lab cannot show that one yet. Try another way in. No try used." };
    if (hint && hint.st !== "valid" && !about && !(isShow && out.known)) return { why: hint.hint || "", ios: hint.ios };
    return { why: about ? `${about.text.replace(/\. .*$|\.$/, "")}. It does not settle this clue.` : "It does not settle this clue." };
  }
  // a step of the drill is answered: what the learner picked, and how it went
  const device = (it, d) => it.at.includes(d) ? { at: d, ok: true } : (it.far || []).includes(d) ? { at: it.at[0], ok: true, far: d } : { at: it.at[0], ok: false, was: d, why: it.no[d] };
  return { start, show, find, judge, device, promptOf, main: it => alts(it.a)[0] };
})();
if (typeof module !== "undefined") module.exports = { WHICH };
