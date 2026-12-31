// Cisco 200-301 CCNA v2.0 exam topics (Cisco Public PDF, 2026), and the rules that tag each card and drill with one.
const OBJ = {
 "1.1":"Diagnose interface and cable (copper and fiber) issues","1.2":"Hypervisors, virtual machines and containers","1.3":"Troubleshoot IPv4 addressing and subnetting",
 "1.4":"Troubleshoot IPv6 addressing (unicast, modified EUI-64)","1.5":"Wireless principles","1.6":"Troubleshoot client connectivity (Windows, macOS, Linux)","1.7":"Troubleshoot DHCPv4 client, server and relay",
 "2.1":"Configure switch-to-switch and switch-to-router links","2.2":"Configure edge-host switch ports (VLAN, PoE, port channel, LACP)","2.3":"Validate documentation with CDP and LLDP",
 "2.4":"Troubleshoot L2/L3 with show, ping, traceroute and packet capture","2.5":"Configure Rapid PVST+",
 "3.1":"Interpret the routing table","3.2":"Troubleshoot IPv4 and IPv6 static routing","3.3":"Configure single area OSPFv2 and OSPFv3","3.4":"Interpret HSRP and VRRP status",
 "4.1":"Local usernames and AAA client (TACACS+, RADIUS)","4.2":"Manage files with SFTP/SCP","4.3":"Configure NAT/PAT","4.4":"Diagnose DNS records (A, AAAA, CNAME, MX, NS, PTR)",
 "4.5":"IPsec remote access and site-to-site VPNs","4.6":"Configure IPv4 ACLs","4.7":"Configure Layer 2 security (DHCP snooping, DAI, storm control, RA guard, port security)",
 "5.1":"Role of agentic AI in network operations","5.2":"Select a prompt for a generative AI system","5.3":"Network management approaches","5.4":"Function of SNMP","5.5":"Use Ansible to execute commands","5.6":"Interpret syslog messages"
};
const OFF = "off";
// keyword rules, checked first, in order: [day filter or null, regex on the text, objective]
const RULES = [
 [[57],/WPA[23]?\b|\bSAE\b|\bPSK\b|802\.1X/i,"1.5"],   // WLAN security protocols are 1.5.c, even when RADIUS is named as the server
 [[42],/management IP|interface vlan \d/i,"2.1"],
 [[6],/Cisco router/i,"2.4"],
 [[35],/extended ACLs? most often match|ports do extended ACLs/i,"4.6"],   // a port list for ACLs is 4.6, even when it names TACACS+ and RADIUS   // a router's ping is device troubleshooting (2.4), even when an option names Windows   // a switch's management address is an SVI (2.1.d)
 [[56],/switch(es|ing)? traffic locally|local switching/i,"2.2"],   // FlexConnect decides access port or trunk for the AP (2.2.b); its question names the behavior, so it goes before the AP mode rule below
 [[56],/sniffer|only captures|monitor mode|scans? channels|rogue/i,OFF],   // AP sniffer and monitor modes are not v2.0 topics (checked first)
 [[62],/underlay|overlay|VXLAN|\bLISP\b|edge node|border node|control plane node|fabric/i,OFF],
 [[29],/load balances? across (several|its) routers/i,OFF],   // GLBP's load balancing: v2.0 3.4 names HSRP and VRRP only
 [[1],/features of a next generation firewall|NGFW features/i,OFF],   // NGFW features: v2.0 has no device roles topic
 [[21],/classic STP/i,OFF],   // 802.1D timers: v2.0 2.5 is Rapid PVST+
 [[23],/mode auto|\bPAgP\b.*(desirable|auto)/i,OFF],   // PAgP: v2.0 2.1.c names LACP
 [[24],/\bEGP\b/i,OFF],   // IGP versus EGP is not a v2.0 topic
 [[33],/Hop Limit|base header/i,OFF],   // IPv6 header details are not a v2.0 topic
 [[33],/SLAAC/i,"1.4"],   // SLAAC is address assignment (1.4), not RA guard   // SD-Access internals are not v2.0 topics; controller based management is (5.3)
 [[19],/best practice|mode trunk|nonegotiate|mode access/i,"2.1"],
 [[56],/autonomous|lightweight|standalone/i,"2.2"],
 [[32],/2000::\/3|FE80::\/10|unique local/i,"1.4"],
 [[26],/single area/i,"3.3"],
 [[39],/dhcp|DORA|helper|lease|APIPA|169\.254|pool|excluded|discover/i,"1.7"],
 [null,/hypervisor|container|virtual machine|\bVMs?\b|docker|kubernetes/i,"1.2"],
 [null,/agentic|AI agent|machine learning|predictive AI|generative AI|AI assistant|agent proposal/i,"5.1"],[null,/prompt (component|engineering|options|is best|should you send)|Which prompt|GenAI tool|\bpersona\b/i,"5.2"],
 [null,/ansible|playbook/i,"5.5"],[null,/terraform|infrastructure as code|\bIaC\b|meraki|cloud based management|management approach/i,"5.3"],
 [null,/tacacs|radius|aaa (new-model|authentication)|\bAAA\b/i,"4.1"],
 [null,/ipsec|\bESP\b|\bIKE\b/i,"4.5"],
 [null,/storm.control|raguard|RA guard|router advertisement/i,"4.7"],
 [null,/\b(scp|sftp)\b/i,"4.2"],
 [null,/voice vlan|IP phone|power inline|\bPoE\b|802\.3(af|at|bt)/i,"2.2"],
 [null,/loop guard|guard loop|root guard|guard root|bpdu ?guard|portfast/i,"2.5"],
 [null,/ipv6 route\b|floating|host route|\/32 static/i,"3.2"],
 [null,/eui-64|EUI-64|link.local|SLAAC|\bDAD\b/i,"1.4"],
 [null,/extended ping|\bping\b[^.]*\bsource\b|repeat \d+|packet capture|wireshark|traceroute|tracert/i,"2.4"],
 [null,/nslookup|\bPTR\b|\bNS record|\bMX\b|\bCNAME\b|\bAAAA\b/i,"4.4"],
 [null,/ipconfig|ifconfig|\bip addr\b|macOS|Linux|Windows/i,"1.6"],
 [null,/syslog|logging (trap|buffered|host|facility)|facility|severity level/i,"5.6"],
 [null,/\bSNMP\b|snmp-server|\bMIB\b|community/i,"5.4"],
 [null,/show (power|interfaces transceiver)|\bdBm\b.*(fiber|optic|Rx)|transceiver/i,"1.1"],
 [[1],/access point|\bAP\b/i,"2.2"],[[1,3],/show |\bping|arp -a|hostname/i,"2.4"],
 [[4],/enable secret|password|username|login local|\bline (con|vty)/i,"4.1"],
 [[11],/ip route|static route|default route|gateway of last resort|\bS\*/i,"3.2"],
 [[16,17,18],/access port|switchport mode access|switchport access vlan|show vlan brief/i,"2.2"],
 [[26,27,28],/inter.area|O IA|O E2|type 3|ABR|LSA type|multi.?area/i,OFF],
 [[31,32,33],/appear only once|zero groups|double colon|compress/i,"1.4"],   // writing an address is configuration (1.4), even when a wrong option says multicast
 [[33],/Router Solicitation|Router Advertisement|\bRS \(133\)|\bRA \(134\)/i,"1.4"],   // RS and RA are how SLAAC assigns an address (1.4), and what RA guard filters (4.7.d)
 [[31,32,33],/multicast|FF02|anycast|solicited/i,OFF],
 [[32,33],/\bNDP\b|\bNS\/NA\b|RS\/RA|neighbor solicitation/i,"1.4"],
 [[43],/flash|boot system|copy .*flash|IOS image|upgrade/i,"4.2"],
 [[46],/trust/i,"2.2"],
 [[48],/tacacs|radius|\bAAA\b|aaa |username/i,"4.1"],
 [[48],/DHCP starvation|exhaust the pool|rogue DHCP|ARP (spoofing|poisoning)|MAC flooding/i,"4.7"],   // the attacks DHCP snooping, DAI and port security stop (4.7.a, b, e)
 [[48],/.*/,OFF],
 [[52],/spanning-tree|root (primary|secondary)|STP/i,"2.5"],[[52],/standby|HSRP/i,"3.4"],
 [[53],/ipsec|\bESP\b|\bIKE\b|\bVPN|tunnel mode|transport mode|site.to.site|remote access/i,"4.5"],[[53],/.*/,OFF],
 [[54],/virtual switch|vSwitch|virtual NIC/i,"1.2"],   // how VMs reach the network is the hypervisor's job (1.2), even when a wrong option says VRF
 [[54],/VRF|SaaS|PaaS|IaaS|NIST|public|private|community|hybrid/i,OFF],
 [[56,58],/access port|trunk|switch port|channel-group|LAG|portfast|switchport/i,"2.2"],
 [[56],/flexconnect|switch(es|ing)? traffic locally|local switching/i,"2.2"],   // FlexConnect decides access port or trunk for the AP (2.2.b)
 [[58],/WPA2|WPA3|\bPSK\b|\bSAE\b|802\.1X/i,"1.5"],   // WLAN security protocols (1.5.c, and 1.6 wireless security parameters)
 [[59],/data plane|control plane|management plane|northbound|southbound|controller|traditional/i,"5.3"],
 [[60],/YAML/i,"5.5"],
 [[62],/Catalyst Center|DNA Center|controller|traditional management/i,"5.3"],
 [[63],/ios_command|ios_config|idempot/i,"5.5"],   // running commands with Ansible is v2.0 topic 5.5
 [[63],/declarative|procedural|push|pull|drift/i,"5.3"],
 [[63],/terraform|infrastructure as code|\bIaC\b/i,"5.3"],   // infrastructure as code is named in 5.3
 [[63],/puppet|chef|\bagent\b|manifest|cookbook|recipe/i,OFF],   // Puppet and Chef are not v2.0 topics; the rest of the day is Ansible (5.5)
 [[64],/standby|HSRP|VRRP|vrrp/i,"3.4"],
 [[64],/OSPFv3|ipv6 ospf|ipv6 router ospf/i,"3.3"],   // OSPFv3 is v2.0 topic 3.3 (single area OSPFv2 for IPv4 and OSPFv3 for IPv6)
 [[67],/show |\bping|traceroute|mac address-table|\barp\b/i,"2.4"],
 [[68],/risk|leak|human/i,"5.1"]
];
const DAYOBJ = { 1:OFF,2:"1.1",3:OFF,4:"2.4",5:"2.4",6:"2.4",7:"1.3",8:"1.3",9:"1.1",10:OFF,11:"3.1",12:"2.4",13:"1.3",14:"1.3",15:"1.3",16:"2.1",17:"2.1",18:"2.1",19:OFF,
 20:"2.5",21:"2.5",22:"2.5",23:"2.1",24:"3.1",25:OFF,26:"3.3",27:"3.3",28:"3.3",29:"3.4",30:OFF,31:"1.4",32:"1.4",33:"3.2",34:"4.6",35:"4.6",36:"2.3",37:OFF,38:"4.4",39:"1.7",
 40:"5.4",41:"5.6",42:"4.1",43:OFF,44:"4.3",45:"4.3",46:OFF,47:OFF,48:OFF,49:"4.7",50:"4.7",51:"4.7",52:OFF,53:OFF,54:"1.2",55:"1.5",56:OFF,57:"1.5",58:OFF,
 59:"5.3",60:OFF,61:OFF,62:OFF,63:"5.5",64:"3.3",65:"4.7",66:"4.2",67:"1.6",68:"5.2" };
function objOf(day, text) {
  // a day whose topic Cisco dropped stays dropped unless a rule names a v2.0 topic; day specific rules win over general ones
  for (const [days, re, o] of RULES) if (days && days.includes(day) && re.test(text)) return o;
  const dropped = DAYOBJ[day] === OFF;
  for (const [days, re, o] of RULES) if (!days && re.test(text)) { if (dropped && [19, 25, 30, 37, 47, 60, 61].includes(day)) break; return o; }
  return DAYOBJ[day];
}
if (typeof module !== "undefined") module.exports = { OBJ, OFF, objOf };
