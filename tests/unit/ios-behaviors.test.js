// What IOS prints, case by case: each row types commands into the simulator and checks the output a real device gives.
// Rows are grouped by feature; a row names the IOS behavior it pins down, so a failure says which fact went wrong.
const test = require("node:test"), assert = require("node:assert/strict");
const { load } = require("../lib/load");
const sim = load("cli-lab", ["core.js", "match.js", "devsim.js"]);
const DEV = sim.run("DEV");
const modeOf = p => /^[A-Z]:\\>$/.test(p) ? "windows" : /\$\s*$/.test(p) ? "linux" : (p.match(/\(([a-z0-9-]+)\)#$/) || [, p.endsWith("#") ? "exec" : "user"])[1];
// a lab: the steps are the lab text (as the CLI lab passes it), typed in order; returns the last step's output
function lab(steps) {
  const text = steps.filter(s => s[2] !== "typed"), d = DEV.create(steps[0][0], text.map(s => s[1]), text.map(s => s[0]));
  let out = "";
  for (const [p, l] of steps) out = Array.from(DEV.run(d, modeOf(p), l, p) || []).map(x => typeof x === "string" ? x : x.t || "").join("\n");
  return out;
}
// a row: [behavior, steps, ...checks]; a check is a RegExp the last output must match, or ["not", RegExp]
function rows(group, list) {
  test(group, () => {
    for (const [what, steps, ...checks] of list) {
      const out = lab(steps);
      for (const c of checks) {
        if (Array.isArray(c)) assert.doesNotMatch(out, c[1], `${what}\n--- output ---\n${out}`);
        else assert.match(out, c, `${what}\n--- output ---\n${out}`);
      }
    }
  });
}
const R = "R1(config)#", RI = "R1(config-if)#", RL = "R1(config-line)#", S = "SW1(config)#", SI = "SW1(config-if)#";

rows("show interfaces: each kind of interface as IOS describes it", [
  ["a loopback has no MAC address, and its own MTU, bandwidth and delay",
    [[R, "interface loopback 0"], [RI, "ip address 1.1.1.1 255.255.255.255"], ["R1#", "show interfaces loopback 0"]],
    /^Loopback0 is up, line protocol is up\n  Hardware is Loopback\n  Internet address is 1\.1\.1\.1\/32\n  MTU 1514 bytes, BW 8000000 Kbit\/sec, DLY 5000 usec,/, ["not", /duplex|address is [0-9a-f]{4}\./]],
  ["an SVI, typed with a space (show interfaces vlan 10)",
    [[S, "interface vlan 10"], [SI, "ip address 192.168.10.2 255.255.255.0"], [SI, "no shutdown"], ["SW1#", "show interfaces vlan 10"]],
    /^Vlan10 is up, line protocol is up\n  Hardware is EtherSVI, address is \S+ \(bia \S+\)\n  Internet address is 192\.168\.10\.2\/24/, ["not", /duplex/]],
  ["speed and duplex set by hand",
    [[S, "interface fa0/3"], [SI, "speed 10"], [SI, "duplex half"], ["SW1#", "show interfaces fa0/3"]], /^  Half-duplex, 10Mb\/s, media type is 10\/100BaseTX$/m],
  ["a shut interface", [[R, "interface g0/1"], [RI, "shutdown"], ["R1#", "show interfaces g0/1"]], /^GigabitEthernet0\/1 is administratively down, line protocol is down$/m],
  ["an interface the device does not have", [["R1#", "show interfaces g0/9"]], /% Invalid input detected at '\^' marker\./],
  ["a tunnel with a description and no source yet",
    [[R, "interface tunnel 1"], [RI, "description to HQ"], ["R1#", "show interfaces tunnel 1"]], /^Tunnel1 is up, line protocol is down\n  Hardware is Tunnel\n  Description: to HQ$/m],
  ["a routed port in show interfaces status", [[S, "interface g0/2"], [SI, "no switchport"], ["SW1#", "show interfaces status"]], /^Gi0\/2 +notconnect +routed /m],
]);

rows("users and lines: each line block keeps its own settings", [
  ["username secret: type 5 by default, as enable secret; privilege shown",
    [[R, "username admin privilege 15 secret Cisco123"], ["R1#", "show running-config | include username"]], /^username admin privilege 15 secret 5 \$1\$\S{4}\$\S{22}$/m],
  ["username password: type 0, in clear", [[R, "username bob password cisco"], ["R1#", "show running-config | include username"]], /^username bob password 0 cisco$/m],
  ["username password with service password-encryption: type 7",
    [[R, "username bob password cisco"], [R, "service password-encryption"], ["R1#", "show running-config | include username"]], /^username bob password 7 [0-9A-F]+$/m],
  ["algorithm-type scrypt: type 9", [[R, "username eve algorithm-type scrypt secret Pa55"], ["R1#", "show running-config | include username"]], /^username eve secret 9 \$9\$\S{14}\$\S{43}$/m],
  ["algorithm-type sha256: type 8", [[R, "username eve algorithm-type sha256 secret Pa55"], ["R1#", "show running-config | include username"]], /^username eve secret 8 \$8\$/m],
  ["line vty 0 4 configures lines 0 to 4 only",
    [[R, "line vty 0 4"], [RL, "login local"], [RL, "access-class 5 in"], ["R1#", "show running-config | section line vty"]],
    /^line vty 0 4\n access-class 5 in\n login local\nline vty 5 15\n login$/m],
  ["line vty 0 15 configures both blocks; a later line vty 5 15 changes only that one",
    [[R, "line vty 0 15"], [RL, "transport input ssh"], [R, "line vty 5 15"], [RL, "login local"], ["R1#", "show running-config | section line vty"]],
    /^line vty 0 4\n login\n transport input ssh\nline vty 5 15\n login local\n transport input ssh$/m],
  ["a vty password, encrypted by service password-encryption",
    [[R, "line vty 0 4"], [RL, "password cisco"], [RL, "login"], [R, "service password-encryption"], ["R1#", "show running-config | section line vty"]],
    /^line vty 0 4\n password 7 [0-9A-F]+\n login\nline vty 5 15\n login$/m],
  ["a TACACS+ key, encrypted by service password-encryption",
    [[R, "tacacs server T1"], ["R1(config-server-tacacs)#", "address ipv4 10.0.0.9"], ["R1(config-server-tacacs)#", "key Secret1"], [R, "service password-encryption"], ["R1#", "show running-config | section tacacs"]],
    /^tacacs server T1\n address ipv4 10\.0\.0\.9\n key 7 [0-9A-F]+$/m],
]);

rows("routing and services in the running config and the tables", [
  ["HSRP priority and preempt", [[R, "interface g0/1"], [RI, "standby 1 ip 192.168.1.254"], [RI, "standby 1 priority 110"], [RI, "standby 1 preempt"], ["R1#", "show running-config interface g0/1"]],
    /^ standby 1 ip 192\.168\.1\.254\n standby 1 priority 110\n standby 1 preempt$/m],
  ["EIGRP router ID and a passive interface", [[R, "router eigrp 100"], ["R1(config-router)#", "eigrp router-id 9.9.9.9"], ["R1(config-router)#", "passive-interface g0/1"], ["R1#", "show running-config | section eigrp"]],
    /^router eigrp 100\n(?: network .*\n)* passive-interface GigabitEthernet0\/1\n eigrp router-id 9\.9\.9\.9$/m],
  ["a NAT pool by prefix length, and PAT to it", [[R, "ip nat pool P 203.0.113.10 203.0.113.20 prefix-length 24"], [R, "ip nat inside source list 1 pool P overload"], ["R1#", "show running-config | include ip nat"]],
    /^ip nat pool P 203\.0\.113\.10 203\.0\.113\.20 prefix-length 24\nip nat inside source list 1 pool P overload$/m],
  ["a static route with an exit interface, a next hop and a distance",
    [[R, "ip route 10.9.9.0 255.255.255.0 g0/0 10.0.12.2 5"], ["R1#", "show ip route 10.9.9.1"]],
    /^Routing entry for 10\.9\.9\.0\/24\n  Known via "static", distance 5, metric 0\n  Routing Descriptor Blocks:\n  \* 10\.0\.12\.2, via GigabitEthernet0\/0$/m],
  ["the same route in the table and the running config",
    [[R, "ip route 10.9.9.0 255.255.255.0 g0/0 10.0.12.2 5"], ["R1#", "show ip route static"]], /^S        10\.9\.9\.0\/24 \[5\/0\] via 10\.0\.12\.2, GigabitEthernet0\/0$/m],
  ["a host on a connected LAN", [["R1#", "show ip route 192.168.1.5"]], /Known via "connected", distance 0, metric 0 \(connected, via interface\)\n  Routing Descriptor Blocks:\n  \* directly connected, via GigabitEthernet0\/1/],
  ["SPAN of received traffic only", [[S, "monitor session 1 source interface fa0/5 rx"], [S, "monitor session 1 destination interface fa0/10"], ["SW1#", "show monitor session 1"]],
    /Source Ports +:\n +RX +: Fa0\/5\nDestination Ports +: Fa0\/10/],
  ["SPAN in the running config", [[S, "monitor session 1 source interface fa0/5 rx"], ["SW1#", "show running-config | include monitor"]], /^monitor session 1 source interface Fa0\/5 rx$/m],
  ["a SPAN session that does not exist", [["SW1#", "show monitor session 2"]], /^No SPAN configuration is present in the system\.$/m],
  ["NTP master: synchronized to its own clock, marked as the peer",
    [[R, "ntp master 4"], ["R1#", "show ntp associations"]], /^\*~127\.127\.1\.1 +\.LOCL\. +3 /m],
  ["NTP master: the status names the same reference", [[R, "ntp master 4"], ["R1#", "show ntp status"]], /^Clock is synchronized, stratum 4, reference is 127\.127\.1\.1$/m],
  ["ntp master with no stratum is stratum 8", [[R, "ntp master"], ["R1#", "show running-config | include ntp"]], /^ntp master$/m],
  ["a loopback not in any network statement: OSPF is not enabled on it",
    [[R, "interface loopback 0"], [RI, "ip address 1.1.1.1 255.255.255.255"], ["R1#", "show ip ospf interface loopback 0"]], /^%OSPF: OSPF not enabled on Loopback0$/m],
]);

const R2 = "R2(config)#", R2I = "R2(config-if)#", S2 = "SW2(config)#";
// R2 on R1's LAN, so the two routers can form a first hop redundancy group
const lan2 = [[R2, "interface g0/1"], [R2I, "ip address 192.168.1.2 255.255.255.0"]];

rows("VRRP and HSRP: the group elects across both routers, and each console logs its own change", [
  ["VRRP preempts by default: a router that joins with the same priority and a higher address takes over",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 192.168.1.254"], ...lan2, [R2I, "vrrp 1 ip 192.168.1.254"], ["R1#", "show vrrp brief"]],
    /%VRRP-6-STATECHANGE: GigabitEthernet0\/1 Grp 1 state Master -> Backup\n/, /^Gi0\/1 +1 +100 3609 +Y  Backup  192\.168\.1\.2 +192\.168\.1\.254$/m],
  ["VRRP: R2 lowers its priority, so R1 preempts back and logs it",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 192.168.1.254"], ...lan2, [R2I, "vrrp 1 ip 192.168.1.254"], ["R1#", "show vrrp brief"], [R2I, "vrrp 1 priority 50"], ["R1#", "show vrrp brief"]],
    /state Backup -> Master\n/, /^Gi0\/1 +1 +100 3609 +Y  Master  192\.168\.1\.1 +192\.168\.1\.254$/m],
  ["VRRP: R2's own console logs giving up Master",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 192.168.1.254"], ...lan2, [R2I, "vrrp 1 ip 192.168.1.254"], [R2I, "vrrp 1 priority 50"]], /state Master -> Backup$/m],
  ["VRRP with no vrrp 1 preempt: the better router stays Backup",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 192.168.1.254"], ...lan2, [R2I, "no vrrp 1 preempt"], [R2I, "vrrp 1 ip 192.168.1.254"], [R2I, "vrrp 1 priority 200"], ["R2#", "show vrrp brief"]],
    /^Gi0\/1 +1 +200 \d+ +N  Backup  192\.168\.1\.1 /m],
  ["VRRP: the address owner has priority 255 and goes straight to Master",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 192.168.1.1"], ["R1#", "show vrrp brief"]], /^Gi0\/1 +1 +255 3004  Y    Y  Master  192\.168\.1\.1 +192\.168\.1\.1$/m],
  ["VRRP: the owner's Init -> Master log", [[R, "interface g0/1"], [RI, "vrrp 1 ip 192.168.1.1"]], /state Init -> Master$/m, ["not", /Backup/]],
  ["VRRP: a group address outside the interface's subnet stays in Init",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 10.9.9.1", "typed"], ["R1#", "show vrrp brief"]], /^Gi0\/1 +1 +100 3609 +Y  Init    0\.0\.0\.0 +10\.9\.9\.1$/m],
  ["a lab whose group address is on another LAN: the interface is on that LAN (R1 .1), not the owner",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 10.9.9.254"], ["R1#", "show vrrp brief"]], /^Gi0\/1 +1 +100 3609 +Y  Master  10\.9\.9\.1 +10\.9\.9\.254$/m],
  ["and when the group address is .1, R1 takes .3 so it does not own the group",
    [[R, "interface g0/1"], [RI, "vrrp 1 ip 10.9.9.1"], ["R1#", "show vrrp brief"]], /^Gi0\/1 +1 +100 3609 +Y  Master  10\.9\.9\.3 +10\.9\.9\.1$/m],
  ["a drill typed at R1(config-if)# with no interface line: G0/0 is on the group's LAN",
    [[RI, "standby 1 ip 10.1.1.1"], ["R1#", "show standby brief"]], /^Gi0\/0 +1 +100 +Active +local +unknown +10\.1\.1\.1$/m],
  ["HSRP: R2 with priority 150 and preempt takes Active; R1 logs Active -> Speak -> Standby",
    [[R, "interface g0/1"], [RI, "standby 1 ip 192.168.1.254"], ...lan2, [R2I, "standby 1 ip 192.168.1.254"], [R2I, "standby 1 priority 150"], [R2I, "standby 1 preempt"], ["R1#", "show standby brief"]],
    /state Active -> Speak\n.*state Speak -> Standby\n/, /^Gi0\/1 +1 +100 +Standby 192\.168\.1\.2 +local +192\.168\.1\.254$/m],
]);

/* show standby in full, and the failover it is studied for (v2.0 3.4): worked out from both routers */
const hsrpLan = [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "no shutdown"], [RI, "standby 1 ip 192.168.1.254"], [RI, "standby 1 priority 110"], [RI, "standby 1 preempt"], ...lan2, [R2I, "no shutdown"], [R2I, "standby 1 ip 192.168.1.254"]];
rows("HSRP: show standby in full, and what happens when the active router's interface fails", [
  ["the active router: state, change count, virtual IP, the v1 virtual MAC in use, timers, preemption, both routers, configured priority",
    [...hsrpLan, ["R1#", "show standby"]],
    /^GigabitEthernet0\/1 - Group 1\n  State is Active\n    2 state changes, last state change \d\d:\d\d:\d\d\n  Virtual IP address is 192\.168\.1\.254\n  Active virtual MAC address is 0000\.0c07\.ac01 \(MAC In Use\)\n    Local virtual MAC address is 0000\.0c07\.ac01 \(v1 default\)\n  Hello time 3 sec, hold time 10 sec\n    Next hello sent in [\d.]+ secs\n  Preemption enabled\n  Active router is local\n  Standby router is 192\.168\.1\.2, priority 100 \(expires in [\d.]+ sec\)\n  Priority 110 \(configured 110\)\n  Group name is "hsrp-Gi0\/1-1" \(default\)$/m],
  ["the standby router: MAC not in use, the active router and its priority, default priority",
    [...hsrpLan, ["R2#", "show standby"]],
    /^  State is Standby\n    1 state change,/m, /\(MAC Not In Use\)/, /^  Preemption disabled\n  Active router is 192\.168\.1\.1, priority 110 \(expires in [\d.]+ sec\)\n  Standby router is local\n  Priority 100 \(default 100\)$/m],
  ["R1's interface goes down: R1 is Init and logs it, R2 (the Standby) becomes Active, and its console logs it",
    [...hsrpLan, [RI, "shutdown"], ["R1#", "show standby"]],
    /^  State is Init \(interface down\)$/m, /^  Active router is unknown$/m, /Active virtual MAC address is unknown/],
  ["R1's own console logs Active -> Init as the interface goes down", [...hsrpLan, [RI, "shutdown"]], /changed state to down\n.*%HSRP-5-STATECHANGE: GigabitEthernet0\/1 Grp 1 state Active -> Init$/m],
  ["... and R2 shows itself Active with no standby",
    [...hsrpLan, [RI, "shutdown"], ["R2#", "show standby brief"]],
    /state Standby -> Active$/m, /^Gi0\/1 +1 +100 +Active +local +unknown +192\.168\.1\.254$/m],
  ["R1 comes back with preempt: it takes Active back, and R2 gives it up through Speak",
    [...hsrpLan, [RI, "shutdown"], [RI, "no shutdown"], ["R2#", "show standby brief"]],
    /state Active -> Speak\n.*state Speak -> Standby$/m, /^Gi0\/1 +1 +100 +Standby 192\.168\.1\.1 +local +192\.168\.1\.254$/m],
  ["R1 comes back without preempt: R2 stays Active, though R1's priority is higher",
    [...hsrpLan.filter(x => x[1] !== "standby 1 preempt"), [RI, "shutdown"], [RI, "no shutdown"], ["R1#", "show standby brief"]],
    /^Gi0\/1 +1 +110 +Standby 192\.168\.1\.2 +local +192\.168\.1\.254$/m, ["not", /state Standby -> Active[\s\S]*show/]],
  ["HSRP version 2: the header says so and the virtual MAC is 0000.0c9f.fXXX (group 10 is 00a)",
    [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "standby version 2"], [RI, "standby 10 ip 192.168.1.254"], ["R1#", "show standby"]],
    /^GigabitEthernet0\/1 - Group 10 \(version 2\)$/m, /Local virtual MAC address is 0000\.0c9f\.f00a \(v2 default\)/],
  ["a virtual IP outside the interface's subnet: Init, and show standby says why",
    [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "standby 1 ip 10.9.9.1", "typed"], ["R1#", "show standby g0/1"]],
    /^  State is Init \(virtual IP in wrong subnet\)\n    0 state changes, last state change never$/m],
  ["VRRP: a better router that comes back up preempts by default, and logs Init -> Backup -> Master",
    [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "vrrp 1 ip 192.168.1.254"], [RI, "vrrp 1 priority 120"], ...lan2, [R2I, "no shutdown"], [R2I, "vrrp 1 ip 192.168.1.254"], [RI, "shutdown"], [RI, "no shutdown"]],
    /%VRRP-6-STATECHANGE: GigabitEthernet0\/1 Grp 1 state Init -> Backup\n.*%VRRP-6-STATECHANGE: GigabitEthernet0\/1 Grp 1 state Backup -> Master$/m],
  ["VRRP: a router that comes back up rejoins as the newest member, so with no vrrp 1 preempt it stays Backup",
    [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "vrrp 1 ip 192.168.1.254"], [RI, "vrrp 1 priority 120"], [RI, "no vrrp 1 preempt"], ...lan2, [R2I, "no shutdown"], [R2I, "vrrp 1 ip 192.168.1.254"], [RI, "shutdown"], [RI, "no shutdown"], ["R1#", "show vrrp brief"]],
    /^Gi0\/1 +1 +120 \d+ +N +Backup  192\.168\.1\.2 +192\.168\.1\.254$/m],
]);

rows("saving: reload asks only when the running config changed, and the startup config keeps what was saved", [
  ["a change, then reload: asked to save", [[R, "hostname X"], ["R1#", "reload"]], /^System configuration has been modified\. Save\? \[yes\/no\]: no\nProceed with reload\? \[confirm\]$/m],
  ["saved, then reload: not asked", [[R, "hostname X"], ["R1#", "copy running-config startup-config"], ["R1#", "reload"]], /^Proceed with reload\? \[confirm\]$/, ["not", /modified/]],
  ["nothing changed: not asked", [["R1#", "reload"]], ["not", /modified/]],
  ["the startup config still has the old hostname until saved", [[R, "hostname EDGE"], ["R1#", "show startup-config | include hostname"]], /^hostname R1$/m],
  ["write memory saves it", [[R, "hostname EDGE"], ["R1#", "write memory"], ["R1#", "show startup-config | include hostname"]], /^hostname EDGE$/m],
  ["erased: there is no startup config", [["R1#", "write erase"], ["R1#", "show startup-config"]], /^startup-config is not present$/m],
]);

rows("switch features from both switches and every port state", [
  ["port security restrict: a violation is logged and counted, the port stays up",
    [[S, "interface fa0/1"], [SI, "switchport mode access"], [SI, "switchport port-security"], [SI, "switchport port-security violation restrict"], [SI, "switchport port-security mac-address 0000.1111.2222"], ["SW1#", "show port-security interface fa0/1"]],
    /Port Status +: Secure-up\nViolation Mode +: Restrict/, /Security Violation Count +: 1/],
  ["port security shutdown: the port goes err-disabled",
    [[S, "interface fa0/1"], [SI, "switchport mode access"], [SI, "switchport port-security"], [SI, "switchport port-security mac-address 0000.1111.2222"], ["SW1#", "show interfaces status err-disabled"]],
    /^Fa0\/1 +err-disabled psecure-violation/m],
  ["a trunk's native VLAN and allowed list",
    [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "switchport trunk native vlan 99"], [SI, "switchport trunk allowed vlan 10,20"], ["SW1#", "show interfaces g0/1 switchport"]],
    /Negotiation of Trunking: On\n/, /Trunking Native Mode VLAN: 99 \(VLAN0099\)/, /Trunking VLANs Enabled: 10,20/],
  ["the native VLAN mismatch CDP log", [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "switchport trunk native vlan 99"]], /%CDP-4-NATIVE_VLAN_MISMATCH: Native VLAN mismatch discovered on GigabitEthernet0\/1 \(99\), with SW2 GigabitEthernet0\/1 \(1\)\./],
  ["storm control on a port, and a port without it",
    [[S, "interface fa0/5"], [SI, "storm-control broadcast level 20.00"], ["SW1#", "show storm-control fa0/5"]], /^Fa0\/5 +Forwarding +20\.00% +20\.00% +0\.00%$/m],
  ["storm control off: inactive at 100%", [["SW1#", "show storm-control fa0/6"]], /^Fa0\/6 +inactive +100\.00% +100\.00% +0\.00%$/m],
  ["an EtherChannel member whose far end is shut is down (D)",
    [[S, "interface range g0/1 - 2"], ["SW1(config-if-range)#", "channel-group 1 mode active"], [S2, "interface range g0/1 - 2"], ["SW2(config-if-range)#", "channel-group 1 mode active"], [S2, "interface g0/2"], ["SW2(config-if)#", "shutdown"], ["SW1#", "show etherchannel summary"]],
    /Po1\(SU\) +LACP +Gi0\/1\(P\) +Gi0\/2\(D\)/],
  ["portfast by default: an access port shows it enabled", [[S, "spanning-tree portfast default"], ["SW1#", "show spanning-tree interface fa0/1 portfast"]], /^VLAN0010 +enabled$/m],
  ["no portfast: disabled", [["SW1#", "show spanning-tree interface fa0/1 portfast"]], /^VLAN0010 +disabled$/m],
]);

rows("router interfaces and services", [
  ["IPv6 not enabled on an interface", [["R1#", "show ipv6 interface g0/1"]], /^GigabitEthernet0\/1 is up, line protocol is up\n  IPv6 is not enabled$/],
  ["no IPv4 address: IP processing disabled", [[R, "interface g0/2"], [RI, "no shutdown"], ["R1#", "show ip interface g0/2"]], /^  Internet protocol processing disabled$/m],
  ["NAT inside shown on the interface", [[R, "interface g0/1"], [RI, "ip nat inside"], ["R1#", "show ip interface g0/1"]], /^  Network address translation is enabled, interface in domain inside$/m],
  ["CDP off: neighbors and the global settings both say so", [[R, "no cdp run"], ["R1#", "show cdp"]], /^% CDP is not enabled$/],
  ["CDP global settings", [["R1#", "show cdp"]], /^Global CDP information:\n {8}Sending CDP packets every 60 seconds\n {8}Sending a holdtime value of 180 seconds\n {8}Sending CDPv2 advertisements is  enabled$/],
  ["no ip domain-name removes the domain", [[R, "no ip domain-name lab.local"], ["R1#", "show hosts"]], /^Default domain is not set$/m],
  ["no ip domain lookup is not a domain called lookup", [[R, "no ip domain lookup"], ["R1#", "show hosts"]], /^Default domain is lab\.local\nName\/address lookup uses static mappings$/m],
  ["a QoS policy: priority and a bandwidth share of the link",
    [[R, "class-map VOICE"], ["R1(config-cmap)#", "match dscp ef"], [R, "policy-map WAN"], ["R1(config-pmap)#", "class VOICE"], ["R1(config-pmap-c)#", "priority 512"], ["R1(config-pmap)#", "class class-default"], ["R1(config-pmap-c)#", "bandwidth percent 25"],
      [R, "interface g0/0"], [RI, "service-policy output WAN"], ["R1#", "show policy-map interface g0/0"]],
    /Service-policy output: WAN/, /Class-map: VOICE \(match-all\)\n      0 packets, 0 bytes\n      Match: dscp ef \(46\)\n      Priority: 512 kbps, burst bytes 12800/, /bandwidth 25% \(250000 kbps\)/],
]);

const PC = "C:\\>";
rows("ACLs: what show access-lists prints, and what they let through", [
  ["a remark is in the running config only, and takes no sequence number",
    [[R, "access-list 1 permit host 10.0.0.5"], [R, "access-list 1 remark management hosts"], [R, "access-list 1 deny any"], ["R1#", "show access-lists 1"]],
    /^Standard IP access list 1\n    10 permit 10\.0\.0\.5\n    20 deny   any$/m, ["not", /remark/]],
  ["the remark stays in place in the running config", [[R, "access-list 1 permit host 10.0.0.5"], [R, "access-list 1 remark management hosts"], ["R1#", "show running-config | include access-list 1 "]],
    /^access-list 1 permit host 10\.0\.0\.5\naccess-list 1 remark management hosts$/m],
  ["a named ACL's remark is not shown either", [[R, "ip access-list extended WEB"], ["R1(config-ext-nacl)#", "remark web only"], ["R1(config-ext-nacl)#", "permit tcp any any eq 80"], ["R1#", "show access-lists WEB"]],
    /^Extended IP access list WEB\n    10 permit tcp any any eq www$/m],
  ["port ranges and comparisons, well known ports by name",
    [[R, "access-list 150 deny tcp any any range 20 21"], [R, "access-list 150 deny udp any any gt 1023"], [R, "access-list 150 deny tcp host 192.168.1.10 any neq 443"], ["R1#", "show access-lists 150"]],
    /10 deny tcp any any range ftp-data ftp\n    20 deny udp any any gt 1023\n    30 deny tcp host 192\.168\.1\.10 any neq 443/],
  ["R2's outbound ACL on its LAN stops the PC's ping to that LAN: R2 answers unreachable",
    [[R2, "access-list 160 deny icmp any any"], [R2, "access-list 160 permit ip any any"], [R2, "interface g0/1"], [R2I, "ip access-group 160 out"], [PC, "ping 192.168.2.10"]],
    /(Reply from 10\.0\.12\.2: Destination net unreachable\.\n){4}/],
  ["R2's LAN ACL does not touch traffic that leaves another way",
    [[R2, "access-list 160 deny icmp any any"], [R2, "access-list 160 permit ip any any"], [R2, "interface g0/1"], [R2I, "ip access-group 160 out"], [PC, "ping 10.2.2.80"]], /Reply from 10\.2\.2\.80: bytes=32/],
  ["tracert when only the echo replies are dropped: R1 and R2 still answer, then Windows tries every hop to 30",
    [[R, "access-list 170 deny icmp any any echo-reply"], [R, "access-list 170 permit ip any any"], [R, "interface g0/0"], [RI, "ip access-group 170 in"], [PC, "tracert 10.2.2.80"]],
    /^  1    <1 ms    <1 ms    <1 ms  192\.168\.1\.1\n  2     1 ms     1 ms     1 ms  10\.0\.12\.2\n  3     \*        \*        \*     Request timed out\.\n[\s\S]* 30     \*        \*        \*     Request timed out\.\n\nTrace complete\.$/m],
  ["tracert when all ICMP back is dropped: R2's time exceeded is dropped too",
    [[R, "access-list 171 deny icmp any any"], [R, "access-list 171 permit ip any any"], [R, "interface g0/0"], [RI, "ip access-group 171 in"], [PC, "tracert 10.2.2.80"]],
    /^  1    <1 ms    <1 ms    <1 ms  192\.168\.1\.1\n  2     \*        \*        \*     Request timed out\.$/m],
]);

rows("the PC, a switch's trunk list, NTP, QoS and the routing protocol summary", [
  ["ipconfig /release leaves no address: ipconfig shows none and ping cannot send", [[PC, "ipconfig /release"], [PC, "ipconfig"]], ["not", /IPv4 Address/], /Default Gateway . . . . . . . . . :$/m],
  ["and ping fails to transmit", [[PC, "ipconfig /release"], [PC, "ping 192.168.1.1"]], /(PING: transmit failed\. General failure\.\n){4}/, /Received = 0, Lost = 4 \(100% loss\)/],
  ["ipconfig /renew brings the address back", [[PC, "ipconfig /release"], [PC, "ipconfig /renew"], [PC, "ping 192.168.1.1"]], /Reply from 192\.168\.1\.1: bytes=32/],
  ["copy tftp running-config, written without the colon", [["R1#", "copy tftp running-config"]], /^Destination filename \[running-config\]\? /, /bytes copied/],
  ["switchport trunk allowed vlan except 1-5", [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "switchport trunk allowed vlan except 1-5"], ["SW1#", "show running-config interface g0/1"]], /^ switchport trunk allowed vlan 6-4094$/m],
  ["switchport trunk allowed vlan remove from a range", [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "switchport trunk allowed vlan 10-12,20"], [SI, "switchport trunk allowed vlan remove 11"], ["SW1#", "show interfaces trunk"]],
    /^Port        Vlans allowed on trunk\nGi0\/1       10,12,20$/m, /and active in management domain\nGi0\/1       10,20$/m],
  ["switchport trunk allowed vlan none", [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "switchport trunk allowed vlan none"], ["SW1#", "show interfaces trunk"]], /allowed on trunk\nGi0\/1       none$/m],
  ["switchport trunk allowed vlan all puts the default back", [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "switchport trunk allowed vlan 10"], [SI, "switchport trunk allowed vlan all"], ["SW1#", "show running-config interface g0/1"]], ["not", /allowed vlan/]],
  ["no ntp server: NTP is not enabled", [[R, "ntp server 10.0.0.1"], [R, "no ntp server 10.0.0.1"], ["R1#", "show ntp status"]], /^%NTP is not enabled\.$/],
  ["no ntp master", [[R, "ntp master 3"], [R, "no ntp master"], ["R1#", "show ntp status"]], /^%NTP is not enabled\.$/],
  ["an interface with no service policy", [["R1#", "show policy-map interface g0/1"]], ["not", /Service-policy/]],
  ["show ip protocols: the router ID, the networks, and the neighbor routes come from",
    [["R1#", "show ip protocols"]], /^Routing Protocol is "ospf 1"$/m, /^  Router ID 1\.1\.1\.1$/m, /^  Number of areas in this router is 1\. 1 normal 0 stub 0 nssa$/m,
    /^  Routing for Networks:\n    10\.0\.12\.0 0\.0\.0\.255 area 0\n    192\.168\.1\.0 0\.0\.0\.255 area 0$/m, /^    Gateway         Distance      Last Update\n    2\.2\.2\.2 +110      00:12:41$/m, /^  Distance: \(default is 110\)$/m],
  ["show ip protocols: an interface enabled with ip ospf, and a passive interface",
    [[R, "router ospf 1"], ["R1(config-router)#", "passive-interface g0/1"], [R, "interface g0/2"], [RI, "ip address 172.16.0.1 255.255.255.0"], [RI, "ip ospf 1 area 1"], ["R1#", "show ip protocols"]],
    /^  Routing on Interfaces Configured Explicitly \(Area 1\):\n    GigabitEthernet0\/2$/m, /^  Passive Interface\(s\):\n    GigabitEthernet0\/1$/m],
  ["show ip dhcp pool: size, leases and the next address it offers",
    [[R, "ip dhcp excluded-address 192.168.1.1 192.168.1.9"], [R, "ip dhcp pool LAN"], ["R1(dhcp-config)#", "network 192.168.1.0 255.255.255.0"], ["R1(dhcp-config)#", "default-router 192.168.1.1"], ["R1#", "show ip dhcp pool"]],
    /^Pool LAN :$/m, /^ Total addresses                : 254$/m, /^ Leased addresses               : 1$/m, /^ 192\.168\.1\.11 +192\.168\.1\.1 +- 192\.168\.1\.254 +1$/m],
]);

// R2's inbound ACL on the link: what a router's traceroute (UDP 49152 -> 33434) meets on its way
const r2in = acl => [...acl.map(l => [R2, l]), [R2, "interface g0/0"], [R2I, "ip access-group 140 in"], ["R1#", "traceroute 10.2.2.80"]];
rows("ACL port and address matching, on real traffic", [
  ["range covering the traceroute port: denied (!A)", r2in(["access-list 140 deny udp any any range 33434 33534", "access-list 140 permit ip any any"]), /^  1 10\.0\.12\.2 !A  \*  !A/m],
  ["gt below the port: denied", r2in(["access-list 140 deny udp any any gt 33000", "access-list 140 permit ip any any"]), /!A/],
  ["lt below the port: not matched, so permitted", r2in(["access-list 140 deny udp any any lt 1024", "access-list 140 permit ip any any"]), ["not", /!A/]],
  ["neq a port other than the traceroute's: matched, denied", r2in(["access-list 140 deny udp any any neq 53", "access-list 140 permit ip any any"]), /!A/],
  ["a source port compared too (traceroute's source is 49152)", r2in(["access-list 140 deny udp any range 49000 50000 any", "access-list 140 permit ip any any"]), /!A/],
  ["a source host, not this one: not matched", r2in(["access-list 140 deny udp host 10.0.12.9 any", "access-list 140 permit ip any any"]), ["not", /!A/]],
  ["a source wildcard covering R1's link address: denied", r2in(["access-list 140 deny udp 10.0.12.0 0.0.0.255 any", "access-list 140 permit ip any any"]), /!A/],
  ["DNS allowed by eq 53 and everything else TCP: nslookup works",
    [[R, "access-list 141 permit udp host 192.168.1.10 any eq 53"], [R, "access-list 141 deny udp any any"], [R, "access-list 141 permit ip any any"], [R, "interface g0/1"], [RI, "ip access-group 141 in"], [PC, "nslookup www.example.com"]],
    /^Name:    www\.example\.com/m, ["not", /timed out/]],
  ["DNS from another host only: the PC's lookup times out",
    [[R, "access-list 141 permit udp host 192.168.1.99 any eq 53"], [R, "access-list 141 deny udp any any"], [R, "access-list 141 permit ip any any"], [R, "interface g0/1"], [RI, "ip access-group 141 in"], [PC, "nslookup www.example.com"]], /DNS request timed out/],
]);

rows("show commands in all their forms", [
  ["a Layer 2 switch has no routing table: show ip route ADDRESS shows its gateway", [["SW1#", "show ip route 10.2.2.80"]], /^Default gateway is 192\.168\.1\.1$/m],
  ["the MAC table for one port", [["SW1#", "show mac address-table interface fa0/1"]], /^ +10 +0050\.7966\.6801 +DYNAMIC +Fa0\/1$/m, ["not", /Fa0\/2/], /Total Mac Addresses for this criterion: 1/],
  ["the MAC table for one address", [["SW1#", "show mac address-table address 0050.7966.6805"]], /^ +20 +0050\.7966\.6805 +DYNAMIC +Fa0\/5$/m, /criterion: 1/],
  ["show ip ospf interface for every OSPF interface", [["R1#", "show ip ospf interface"]], /^GigabitEthernet0\/0 is up, line protocol is up/m, /^GigabitEthernet0\/1 is up, line protocol is up/m],
  ["the OSPF database names this router", [["R1#", "show ip ospf database"]], /OSPF Router with ID \(1\.1\.1\.1\) \(Process ID 1\)/, /Router Link States \(Area 0\)/],
  ["show storm-control with no interface lists the ports", [[S, "interface fa0/5"], [SI, "storm-control broadcast level 20.00"], ["SW1#", "show storm-control"]], /^Fa0\/5 +Forwarding +20\.00%/m],
  ["show monitor lists every SPAN session", [[S, "monitor session 1 source interface fa0/5"], [S, "monitor session 1 destination interface fa0/10"], ["SW1#", "show monitor"]], /^Session 1\n---------/m],
  ["show port-security: a summary of the secure ports", [[S, "interface fa0/1"], [SI, "switchport mode access"], [SI, "switchport port-security"], ["SW1#", "show port-security"]], /^ +Fa0\/1 +1 +\d+ +\d+ +Shutdown$/m],
  ["a switch's flash holds the 2960 image", [["SW1#", "show flash:"]], /c2960-lanbasek9-mz\.152-2\.SE4\.bin/],
  ["show running-config interface for an interface the router does not have", [["R1#", "show running-config interface g0/9"]], /% Invalid input detected at '\^' marker\./],
  ["show ip interface with no interface lists them all", [["R1#", "show ip interface"]], /^GigabitEthernet0\/0 is up, line protocol is up\n  Internet address is 10\.0\.12\.1\/24/m],
  ["CDP off on the far end: no neighbor", [[R2, "no cdp run"], ["R1#", "show cdp neighbors"]], /^Device ID +Local Intrfce/m, ["not", /^R2 /m]],
  ["show clock in a configured time zone", [[R, "clock timezone EST -5"], ["R1#", "show clock"]], /^\*0\d:\d\d:\d\d\.123 EST Mon Dec 21 2026$/],
]);

const serial = [[R, "interface s0/0/0"], [RI, "ip address 172.16.1.1 255.255.255.252"], [RI, "no shutdown"], [R, "router ospf 1"], ["R1(config-router)#", "network 172.16.1.0 0.0.0.3 area 0"]];
rows("interface types: bandwidth, delay, OSPF cost and network type as IOS sets them", [
  ["a serial link: T1 bandwidth and its delay", [...serial, ["R1#", "show interfaces s0/0/0"]], /^  MTU 1500 bytes, BW 1544 Kbit\/sec, DLY 20000 usec,$/m],
  ["a serial link is point to point for OSPF (no DR), cost 64", [...serial, ["R1#", "show ip ospf interface s0/0/0"]], /Network Type POINT_TO_POINT, Cost: 64$/m, /State POINT_TO_POINT$/m],
  ["ip ospf network broadcast on a serial link makes it broadcast", [...serial, [R, "interface s0/0/0"], [RI, "ip ospf network broadcast"], ["R1#", "show ip ospf interface s0/0/0"]], /Network Type BROADCAST, Cost: 64$/m],
  ["a port channel of two gigabit links: 2 Gb/s", [[S, "interface range g0/1 - 2"], ["SW1(config-if-range)#", "channel-group 1 mode on"], ["SW1#", "show interfaces port-channel 1"]],
    /^  Hardware is EtherChannel, address is \S+ \(bia \S+\)$/m, /BW 2000000 Kbit\/sec/],
  ["a loopback in OSPF: a stub host", [[R, "interface loopback 0"], [RI, "ip address 1.1.1.1 255.255.255.255"], [R, "router ospf 1"], ["R1(config-router)#", "network 1.1.1.1 0.0.0.0 area 0"], ["R1#", "show ip ospf interface loopback 0"]],
    /Network Type LOOPBACK, Cost: 1\n  Loopback interface is treated as a stub Host$/m],
  ["DTP desirable: the trunk table names the mode", [[S, "interface g0/1"], [SI, "switchport mode dynamic desirable"], ["SW1#", "show interfaces trunk"]], /^Gi0\/1 +desirable +802\.1q +trunking +1$/m],
  ["port security on a shut port: Secure-down", [[S, "interface fa0/7"], [SI, "switchport mode access"], [SI, "switchport port-security"], [SI, "shutdown"], ["SW1#", "show port-security interface fa0/7"]], /^Port Status +: Secure-down$/m],
  ["DAI enabled on VLAN 20", [[S, "ip arp inspection vlan 20"], ["SW1#", "show ip arp inspection"]], /^ +20 +Enabled +Active/m],
]);

rows("hosts: the PC, a Linux server", [
  ["arp -d empties the PC's cache", [[PC, "arp -d"], [PC, "arp -a"]], ["not", /192\.168\.1\.1 /]],
  ["a ping off the LAN ARPs for the gateway first", [[PC, "arp -d"], [PC, "ping 10.2.2.80"], [PC, "arp -a"]], /^  192\.168\.1\.1 +00-d0-97-01-00-02 +dynamic$/m],
  ["nslookup for mail servers, in the zone and outside it", [[PC, "nslookup -type=mx example.com"]], /^example\.com\tMX preference = 10, mail exchanger = mail\.example\.com$/m],
  ["no domain, no mail server", [[PC, "nslookup -type=mx example.org"]], /\*\*\* dns\.google can't find example\.org: Non-existent domain/],
  ["Linux: ifconfig, route -n and ip addr", [["$", "route -n"]], /^0\.0\.0\.0 +192\.168\.1\.1 +0\.0\.0\.0 +UG /m],
  ["Linux ip addr", [["$", "ip addr"]], /inet 192\.168\.1\.50\/24 brd 192\.168\.1\.255 scope global eth0/],
  ["an IPv6 static route", [[R, "ipv6 unicast-routing"], [R, "ipv6 route 2001:db8:9::/64 2001:db8:0:12::2"], ["R1#", "show ipv6 route static"]], /^S   2001:DB8:9::\/64 \[1\/0\]\n     via 2001:DB8:0:12::2$/m],
]);

rows("no forms put the default back, and IOS's refusals", [
  ["no spanning-tree guard", [[S, "interface g0/1"], [SI, "spanning-tree guard root"], [SI, "no spanning-tree guard"], ["SW1#", "show running-config interface g0/1"]], ["not", /guard/]],
  ["spanning-tree mode pvst", [[S, "spanning-tree mode rapid-pvst"], [S, "spanning-tree mode pvst"], ["SW1#", "show spanning-tree summary"]], /^Switch is in pvst mode$/m],
  ["no ip ospf hello-interval and dead-interval: back to 10 and 40, and the neighbor returns",
    [[R, "interface g0/0"], [RI, "ip ospf hello-interval 5"], [RI, "no ip ospf hello-interval"], [RI, "ip ospf dead-interval 20"], [RI, "no ip ospf dead-interval"], ["R1#", "show ip ospf interface g0/0"]], /Hello 10, Dead 40, Wait 40/],
  ["the neighbor comes back when the timers match again", [[R, "interface g0/0"], [RI, "ip ospf hello-interval 5"], [RI, "no ip ospf hello-interval"]], /from LOADING to FULL, Loading Done/],
  ["no ip helper-address, no ip access-group", [[R, "interface g0/1"], [RI, "ip helper-address 10.0.0.5"], [RI, "no ip helper-address"], [RI, "ip access-group 10 out"], [RI, "no ip access-group 10 out"], ["R1#", "show ip interface g0/1"]],
    /^  Helper address is not set$/m, /^  Outgoing access list is not set$/m],
  ["no switchport trunk allowed vlan: all VLANs again", [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "switchport trunk allowed vlan 10"], [SI, "no switchport trunk allowed vlan"], ["SW1#", "show interfaces trunk"]], /allowed on trunk\nGi0\/1       1-4094$/m],
  ["EIGRP: a classful network statement, no passive-interface, no network",
    [[R, "router eigrp 100"], ["R1(config-router)#", "network 10.0.0.0"], ["R1(config-router)#", "network 192.168.1.0"], ["R1(config-router)#", "passive-interface g0/1"], ["R1(config-router)#", "no passive-interface g0/1"], ["R1(config-router)#", "no network 192.168.1.0"], ["R1#", "show running-config | section eigrp"]],
    /^router eigrp 100\n network 10\.0\.0\.0 0\.255\.255\.255$/m, ["not", /passive|192\.168/]],
  ["EIGRP: the neighbor comes up when the link's network is added", [[R, "router eigrp 100"], ["R1(config-router)#", "network 10.0.0.0"]], /%DUAL-5-NBRCHANGE: EIGRP-IPv4 100: Neighbor 10\.0\.12\.2 \(GigabitEthernet0\/0\) is up: new adjacency/],
  ["logging console and logging HOST in the running config", [[R, "logging console warnings"], [R, "logging 10.0.0.50"], [R, "logging buffered 16384"], ["R1#", "show running-config | include logging"]],
    /^logging buffered 16384\nlogging console warnings\n/m, /^logging host 10\.0\.0\.50$/m],
  ["and in show logging", [[R, "logging console warnings"], ["R1#", "show logging"]], /^    Console logging: level warnings,/m],
  ["cdp run brings CDP back; no lldp run turns LLDP off", [[R, "no cdp run"], [R, "cdp run"], [R, "lldp run"], [R, "no lldp run"], ["R1#", "show lldp neighbors"]], /^% LLDP is not enabled$/],
  ["cdp run again: the neighbor is back", [[R, "no cdp run"], [R, "cdp run"], ["R1#", "show cdp neighbors"]], /^R2 +Gig 0\/0 +\d+ +R S I +CISCO2911 +Gig 0\/0$/m],
  ["an IP address on a switch port is refused", [[S, "interface fa0/3"], [SI, "ip address 10.0.0.1 255.255.255.0"]], /% Invalid input detected at '\^' marker\./],
  ["a subinterface needs its VLAN first", [[R, "interface g0/1.10"], ["R1(config-subif)#", "ip address 10.10.0.1 255.255.255.0"]], /^% Configuring IP routing on a LAN subinterface is only allowed if that subinterface is already configured as part of an IEEE 802\.10, IEEE 802\.1Q, or ISL vLAN\.$/],
  ["the default VLANs cannot be deleted", [[S, "no vlan 1002"]], /^%Default VLAN 1002 may not be deleted\.$/],
  ["an address with no mask is incomplete", [[R, "interface g0/2"], [RI, "ip address 172.16.5.1"]], /^% Incomplete command\.$/],
  ["and is not configured", [[R, "interface g0/2"], [RI, "ip address 172.16.5.1"], ["R1#", "show ip interface brief"]], /^GigabitEthernet0\/2 +unassigned/m],
  ["crypto key generate rsa with no size asks for it", [[R, "crypto key generate rsa"]], /^How many bits in the modulus \[512\]: /m],
]);

rows("a router's name lookups", [
  ["a name not found, DNS on: the router asks its DNS server", [["R1#", "ping SRV2"]], /^Translating "SRV2"\.\.\.domain server \(8\.8\.8\.8\)\n% Unrecognized host or address, or protocol not running\.$/],
  ["DNS off: no Translating line, just the error", [[R, "no ip domain lookup"], ["R1#", "ping SRV2"]], /^% Unrecognized host or address, or protocol not running\.$/, ["not", /Translating/]],
  ["a name in the router's own host table: no DNS query", [["R1#", "ping SRV1"]], /Sending 5, 100-byte ICMP Echos to 10\.2\.2\.80/, ["not", /Translating/]],
]);

rows("output filters, aliases and the remaining show forms", [
  ["| exclude drops the matching lines", [["R1#", "show ip interface brief | exclude unassigned"]], /^GigabitEthernet0\/0 /m, ["not", /unassigned/]],
  ["| begin starts at the first match", [["R1#", "show ip interface brief | begin Serial"]], /^Serial0\/0\/0 /, ["not", /GigabitEthernet/]],
  ["| begin with no match prints nothing", [["R1#", "show ip interface brief | begin Nothing"]], ["not", /./]],
  ["| include with a pattern that is not a valid regex still matches its text", [["R1#", "show ip interface brief | include 0/0 ("]], ["not", /GigabitEthernet0\/1/]],
  ["| i is include", [["R1#", "show ip interface brief | i 0/1"]], /^GigabitEthernet0\/1 /, ["not", /0\/0 /]],
  ["show vlan is the VLAN table too", [["SW1#", "show vlan"]], /^10 +\S+ +active/m],
  ["show ip arp is show arp", [["R1#", "show ip arp"]], /^Internet  10\.0\.12\.2 /m],
  ["show mac address-table dynamic", [["SW1#", "show mac address-table dynamic"]], /DYNAMIC +Fa0\/1/],
  ["a router pings a name from DNS: Translating ... [OK]", [["R1#", "ping www.example.com"]], /^Translating "www\.example\.com"\.\.\.domain server \(8\.8\.8\.8\) \[OK\]$/m, /Sending 5, 100-byte ICMP Echos to 93\.184\.216\.34/],
  ["portfast on a trunk shows each VLAN on it", [[S, "interface g0/1"], [SI, "switchport mode trunk"], [SI, "spanning-tree portfast trunk"], ["SW1#", "show spanning-tree interface g0/1 portfast"]], /^VLAN0001 +enabled\nVLAN0010 +enabled\nVLAN0020 +enabled$/m],
  ["CDP off: show cdp neighbors detail says so", [[R, "no cdp run"], ["R1#", "show cdp neighbors detail"]], /^% CDP is not enabled$/],
  ["show ip protocols on a router that originates a default route", [[R, "router ospf 1"], ["R1(config-router)#", "default-information originate"], ["R1#", "show ip protocols"]],
    /^  It is an autonomous system boundary router\n Redistributing External Routes from,$/m],
  ["a PC pings a name that an ACL blocks: the name is shown with its address",
    [[R, "access-list 110 deny icmp any host 93.184.216.34"], [R, "access-list 110 permit ip any any"], [R, "interface g0/1"], [RI, "ip access-group 110 in"], [PC, "ping www.example.com"]],
    /^Pinging www\.example\.com \[93\.184\.216\.34\] with 32 bytes of data:$/m, /Destination net unreachable/],
  ["and when the replies are dropped",
    [[R, "access-list 11 deny host 93.184.216.34"], [R, "access-list 11 permit any"], [R, "interface g0/1"], [RI, "ip access-group 11 out"], [PC, "ping www.example.com"]],
    /^Pinging www\.example\.com \[93\.184\.216\.34\] with 32 bytes of data:$/m, /Request timed out\./],
  ["ipconfig /all names the PC and its DHCP server", [[PC, "ipconfig /all"]], /Host Name . . . . . . . . . . . . : PC1/, /DHCP Server . . . . . . . . . . . : 192\.168\.1\.1/],
  ["ipconfig /displaydns and /flushdns", [[PC, "ipconfig /flushdns"]], /^Successfully flushed the DNS Resolver Cache\.$/m],
]);

const v6r = (h, n) => [[h + "(config)#", "ipv6 unicast-routing"], [h + "(config)#", "ipv6 router ospf 1"], [h + "(config-rtr)#", "router-id " + n + "." + n + "." + n + "." + n], [h + "(config)#", "interface g0/0"], [h + "(config-if)#", "ipv6 address 2001:db8:12::" + n + "/64"], [h + "(config-if)#", "ipv6 ospf 1 area 0"]];
const v6lan = [[R, "interface g0/1"], [RI, "ipv6 address 2001:db8:1::1/64"], [RI, "ipv6 ospf 1 area 0"]];
rows("OSPFv3 worked out from both routers, not a fixed answer", [
  ["both ends run OSPFv3 in area 0: each sees the other FULL", [...v6r("R1", 1), ...v6r("R2", 2), ["R1#", "show ipv6 ospf neighbor"]], /^2\.2\.2\.2 +1 +FULL\/DR +00:00:35 +4 +GigabitEthernet0\/0$/m],
  ["only R1 runs OSPFv3 on the link (R2 is in the lab): no neighbor", [...v6r("R1", 1), [R2, "ipv6 unicast-routing"], ["R1#", "show ipv6 ospf neighbor"]], /OSPFv3 Router with ID \(1\.1\.1\.1\)/, ["not", /FULL/]],
  ["different areas: no neighbor", [...v6r("R1", 1), ...v6r("R2", 2), [R2, "interface g0/0"], [R2I, "ipv6 ospf 1 area 1"], ["R1#", "show ipv6 ospf neighbor"]], ["not", /FULL/]],
  ["R2 learns R1's LAN, next hop R1's link-local", [...v6r("R1", 1), ...v6lan, ...v6r("R2", 2), ["R2#", "show ipv6 route ospf"]], /^O   2001:DB8:1::\/64 \[110\/2\]\n     via FE80::\S+, GigabitEthernet0\/0$/m],
  ["no OSPFv3: no O route, whatever IPv4 OSPF does", [[R, "ipv6 unicast-routing"], ["R1#", "show ipv6 route"]], ["not", /^O /m]],
]);

/* show vrrp in full (v2.0 3.4), from the same election as show vrrp brief */
const vrrpLan = [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "vrrp 1 ip 192.168.1.254"], [RI, "vrrp 1 priority 120"], ...lan2, [R2I, "no shutdown"], [R2I, "vrrp 1 ip 192.168.1.254"]];
rows("VRRP: show vrrp in full on the master and the backup", [
  ["the master: state, virtual IP and MAC (0000.5e00.01XX), advertisement interval, preemption on by default, itself as master, down interval 3 + (256 - 120) / 256",
    [...vrrpLan, ["R1#", "show vrrp"]],
    /^GigabitEthernet0\/1 - Group 1\n  State is Master\n  Virtual IP address is 192\.168\.1\.254\n  Virtual MAC address is 0000\.5e00\.0101\n  Advertisement interval is 1\.000 sec\n  Preemption enabled\n  Priority is 120\n  Master Router is 192\.168\.1\.1 \(local\), priority is 120\n  Master Advertisement interval is 1\.000 sec\n  Master Down interval is 3\.531 sec$/m],
  ["the backup: the master's address and priority, and its own down interval with the timer running",
    [...vrrpLan, ["R2#", "show vrrp"]], /^  State is Backup$/m, /^  Master Router is 192\.168\.1\.1, priority is 120$/m, /^  Master Down interval is 3\.609 sec \(expires in [\d.]+ sec\)$/m],
  ["the brief form agrees: the backup's Time column is the same down interval, in milliseconds",
    [...vrrpLan, ["R2#", "show vrrp brief"]], /^Gi0\/1 +1 +100 3609 +Y  Backup  192\.168\.1\.1 +192\.168\.1\.254$/m],
  ["the master's interface goes down: Init, nothing known about a master",
    [...vrrpLan, [RI, "shutdown"], ["R1#", "show vrrp interface g0/1"]], /^  State is Init\n/m, /^  Master Router is unknown, priority is unknown\n  Master Advertisement interval is unknown\n  Master Down interval is unknown$/m],
  ["... and the backup becomes master, and its console logs it",
    [...vrrpLan, [RI, "shutdown"], ["R2#", "show vrrp"]], /state Backup -> Master$/m, /^  Master Router is 192\.168\.1\.2 \(local\), priority is 100$/m],
  ["the address owner: priority 255, always master, preemption enabled even with no vrrp 1 preempt",
    [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "no vrrp 1 preempt"], [RI, "vrrp 1 ip 192.168.1.1"], ["R1#", "show vrrp"]],
    /^  Preemption enabled\n  Priority is 255\n  Master Router is 192\.168\.1\.1 \(local\), priority is 255$/m, /Master Down interval is 3\.004 sec/],
  ["show vrrp interface <interface> lists only that interface's groups (HSRP's form has no word interface), and an interface the router lacks is rejected",
    [[R, "interface g0/0"], [RI, "vrrp 2 ip 10.0.12.254"], [RI, "standby 3 ip 10.0.12.253"], [R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "vrrp 1 ip 192.168.1.254"], [RI, "standby 4 ip 192.168.1.253"], ["R1#", "show vrrp interface g0/1"]],
    /^GigabitEthernet0\/1 - Group 1$/m, ["not", /Group 2/]],
  ["... show standby g0/0 the same way", [[R, "interface g0/0"], [RI, "standby 3 ip 10.0.12.253"], [R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "standby 4 ip 192.168.1.253"], ["R1#", "show standby g0/0"]],
    /^GigabitEthernet0\/0 - Group 3$/m, ["not", /Group 4/]],
  ["... and a missing interface, the caret under its number", [["R1#", "show vrrp interface g0/9"]], /^ {26}\^\n% Invalid input detected at '\^' marker\.$/m],
  ["a word that is not an interface is rejected the same way", [["R1#", "show vrrp interface lan"]], /^ {23}\^\n% Invalid input detected/m],   /* under the l of lan */
  ["a VRRP group with settings but no virtual IP yet is not listed", [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "no vrrp 5 preempt"], [RI, "vrrp 1 ip 192.168.1.254"], ["R1#", "show vrrp"]],
    /^GigabitEthernet0\/1 - Group 1$/m, ["not", /Group 5/]],
  ["... for show standby too", [["R1#", "show standby g0/9"]], /^ {19}\^\n% Invalid input detected at '\^' marker\.$/m],
  ["no vrrp 1 preempt shows Preemption disabled; group 10's MAC ends in 0a",
    [[R, "interface g0/1"], [RI, "ip address 192.168.1.1 255.255.255.0"], [RI, "no vrrp 10 preempt"], [RI, "vrrp 10 ip 192.168.1.254"], ["R1#", "show vrrp"]],
    /^GigabitEthernet0\/1 - Group 10$/m, /Virtual MAC address is 0000\.5e00\.010a/, /^  Preemption disabled$/m],
]);

rows("mac-address on a router interface: the address it uses, with the burned in one kept as bia", [
  ["EUI-64 and the link local address follow the configured MAC (0050.56ab.cdef gives 250:56FF:FEAB:CDEF)",
    [[R, "interface g0/1"], [RI, "mac-address 0050.56ab.cdef"], [RI, "ipv6 address 2001:db8:1::/64 eui-64"], ["R1#", "show ipv6 interface g0/1"]],
    /link-local address is FE80::250:56FF:FEAB:CDEF$/m, /^    2001:DB8:1:0:250:56FF:FEAB:CDEF, subnet is 2001:DB8:1::\/64 \[EUI\]$/m, /^    FF02::1:FFAB:CDEF$/m],
  ["show interfaces: the configured address, and the burned in one as bia",
    [[R, "interface g0/1"], [RI, "mac-address 0050.56ab.cdef"], ["R1#", "show interfaces g0/1"]], /address is 0050\.56ab\.cdef \(bia (?!0050\.56ab\.cdef)[0-9a-f.]+\)/],
  ["it is saved in the running config, and no mac-address goes back to the burned in address",
    [[R, "interface g0/1"], [RI, "mac-address 0050.56ab.cdef"], [RI, "no mac-address"], ["R1#", "show running-config interface g0/1"]], ["not", /mac-address/]],
  ["mac-address with no address is incomplete", [[R, "interface g0/1"], [RI, "mac-address", "typed"]], /^% Incomplete command\.$/m],
  ["in the running config while set", [[R, "interface g0/1"], [RI, "mac-address 50.56ab.cdef"], ["R1#", "show running-config interface g0/1"]], /^ mac-address 0050\.56ab\.cdef$/m],
]);

const SW = n => `SW${n}(config)#`, TRI = [[SW(1), "spanning-tree vlan 10 root primary"], [SW(2), "spanning-tree vlan 20 root primary"]];
rows("found rereading the examples: what the output leaves out, or gets wrong, a learner cannot see", [
  ["SW3 in the triangle: with SW1 root, its port to SW1 (Gi0/1, as labs 20 and 21 draw it) is the root port and the one to SW2 blocks",
    [...TRI, ["SW3#", "show spanning-tree vlan 10"]], /^Gi0\/1 +Root FWD 4 /m, /^Gi0\/2 +Altn BLK 4 /m, /^ +Port +25 \(GigabitEthernet0\/1\)$/m],
  ["... with SW2 root, the other way round", [...TRI, ["SW3#", "show spanning-tree vlan 20"]], /^Gi0\/2 +Root FWD 4 /m, /^Gi0\/1 +Altn BLK 4 /m, /^ +Port +26 \(GigabitEthernet0\/2\)$/m],
  ["lab 21: cost 100 on SW3's G0/1 moves its root port to G0/2, as the lab says it will",
    [[SW(1), "spanning-tree vlan 1 root primary"], [SW(2), "spanning-tree vlan 1 root secondary"], [SW(3), "interface g0/1"], ["SW3(config-if)#", "spanning-tree vlan 1 cost 100"], ["SW3#", "show spanning-tree vlan 1"]], /^Gi0\/2 +Root FWD 4 /m, /^Gi0\/1 +Altn BLK 100 /m, /^ +Cost +8$/m],
  ["a formed EtherChannel is one spanning tree port, Po1 (cost 3 for two Gigabit links), and its members are not listed",
    [[S, "interface range g0/1 - 2"], ["SW1(config-if-range)#", "channel-group 1 mode active"], [S, "interface port-channel 1"], [SI, "switchport mode trunk"], ["SW1#", "show spanning-tree vlan 10"]],
    /^Po1 +Root FWD 3 /m, /^ +Port +56 \(Port-channel1\)$/m, /^ +Cost +3$/m, ["not", /^Gi0\/[12] /m]],
  ["no ipv6 route removes the route", [[R, "ipv6 route 2001:db8:9::/64 2001:db8:0:12::2"], [R, "no ipv6 route 2001:db8:9::/64 2001:db8:0:12::2"], ["R1#", "show ipv6 route static"]], ["not", /2001:DB8:9::/], /IPv6 Routing Table/],
  ["... only the one named: another next hop for the same prefix stays", [[R, "ipv6 route 2001:db8:9::/64 2001:db8:0:12::2"], [R, "ipv6 route 2001:db8:9::/64 g0/0 fe80::2 200"], [R, "no ipv6 route 2001:db8:9::/64 2001:db8:0:12::2"], ["R1#", "show ipv6 route static"]], /2001:DB8:9::\/64 \[200\/0\]/],
  ["... and one that is not there says so", [[R, "no ipv6 route 2001:db8:77::/64 2001:db8:0:12::2"]], /^%No matching route to delete$/m],
  ["ping with a source names the address the packets carry", [["R1#", "ping 10.2.2.80 source g0/1"]], /^Sending 5, .*\nPacket sent with a source address of 192\.168\.1\.1 \n!!!!!$/m],
  ["... and a plain ping does not", [["R1#", "ping 10.2.2.80"]], ["not", /Packet sent with a source/]],
]);

rows("ACLs: deleting a list, and the ports that have a name", [
  ["no access-list 1 permit any deletes the whole numbered list, not one line",
    [[R, "access-list 1 deny host 192.168.1.50"], [R, "access-list 1 permit any"], [R, "no access-list 1 permit any"], ["R1#", "show access-lists"]], ["not", /list 1|deny|permit/]],
  ["no 20 inside the list deletes that line alone",
    [[R, "access-list 1 deny host 192.168.1.50"], [R, "access-list 1 permit any"], [R, "ip access-list standard 1"], ["R1(config-std-nacl)#", "no 20"], ["R1#", "show access-lists"]], /10 deny   192\.168\.1\.50/, ["not", /permit any/]],
  ["IOS has no keyword for SSH: eq ssh is refused, the marker under the word",
    [[R, "access-list 101 permit tcp any any eq ssh", "typed"]], new RegExp(`^ {${"R1(config)#access-list 101 permit tcp any any eq ".length}}\\^\\n% Invalid input detected`)],
  ["eq 22 is accepted and shown as a number",
    [[R, "access-list 101 permit tcp any any eq 22"], ["R1#", "show access-lists"]], /10 permit tcp any any eq 22$/m],
  ["a remark may say anything", [[R, "access-list 101 remark allow eq ssh"], [R, "access-list 101 permit tcp any any eq 22"], ["R1#", "show access-lists"]], /eq 22/],
]);

rows("storm control: a level in packets per second, as Day 65 teaches", [
  ["pps 2k 1k is accepted and kept as typed", [["SW1(config)#", "interface g0/1"], ["SW1(config-if)#", "storm-control multicast level pps 2k 1k"], ["SW1#", "show running-config interface g0/1"]], /^ storm-control multicast level pps 2k 1k$/m, ["not", /NaN/]],
  ["the show output uses the same unit", [["SW1(config)#", "interface g0/1"], ["SW1(config-if)#", "storm-control multicast level pps 2k 1k"], ["SW1#", "show storm-control g0/1 multicast"]], /2k pps +1k pps/, ["not", /NaN|%/]],
]);
