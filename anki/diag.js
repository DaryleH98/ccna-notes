// The IPv4 classes worked out from their leading bits: a 1 adds the number above it, the first 0 stops, and the range ends
// one below the next class's start. blank: every box covered, for the question side; a tap uncovers one (anki/app.js).
function classChart(blank) {
  const rows = [["A", "0000", 0, 127, "/8"], ["B", "1000", 128, 191, "/16"], ["C", "1100", 192, 223, "/24"], ["D", "1110", 224, 239, ""], ["E", "1111", 240, 255, ""]], place = [128, 64, 32, 16];
  const box = (cls, v, what) => blank ? `<button type="button" class="cb" data-v="${v}" data-c="${cls}" aria-label="${what}: covered, tap to check">?</button>` : `<span class="cb ${cls}">${v}</span>`;
  return `<div class="cc"><span></span>${place.map(p => `<b>${p}</b><i></i>`).join("")}<b>Start</b><b>End</b><b>Mask</b>` +
    rows.map(([k, bits, a, z, m], r) => `<b class="k">${k}</b>` + [...bits].map((b, n) => box(b === "1" ? "add" : n === r ? "stop" : "free", b, `Class ${k}, the ${place[n]} bit`) + `<i>${n < 3 ? "+" : "="}</i>`).join("") +
      box("add", a, `Class ${k} start`) + box("end", z, `Class ${k} end`) + (m ? box("mask", m, `Class ${k} default mask`) : '<span class="cb free">none</span>')).join("") + "</div>" +
    (blank ? "" : `<p class="ck"><span class="cb add">1</span> add the number above <span class="cb stop">0</span> first 0: stop <span class="cb free">0</span> free bit</p>`) +
    `<p class="ck"><b>Start</b>: add the numbers above the 1s. <b>End</b>: the next class's start, minus 1 (E is last, so 255).</p>`;
}
const DIAG={
osi:`<svg viewBox="0 0 560 300" role="img" aria-label="OSI and TCP/IP layers with PDUs">
${[["7","Application","Data"],["6","Presentation","Data"],["5","Session","Data"],["4","Transport","Segment / Datagram"],["3","Network","Packet"],["2","Data Link","Frame"],["1","Physical","Bits"]].map((r,i)=>`<rect class="${i<3?'boxa':'box'}" x="10" y="${10+i*40}" width="230" height="34" rx="6"/><text x="22" y="${32+i*40}" font-size="13" class="ac">L${r[0]}</text><text x="56" y="${32+i*40}" font-size="13">${r[1]}</text><text x="380" y="${32+i*40}" font-size="12" class="am">${r[2]}</text>`).join('')}
<rect class="boxa" x="260" y="10" width="100" height="114" rx="6"/><text x="272" y="72" font-size="12">Application</text>
<rect class="box" x="260" y="130" width="100" height="34" rx="6"/><text x="275" y="152" font-size="12">Transport</text>
<rect class="box" x="260" y="170" width="100" height="34" rx="6"/><text x="280" y="192" font-size="12">Internet</text>
<rect class="box" x="260" y="210" width="100" height="74" rx="6"/><text x="270" y="244" font-size="11">Link</text><text x="270" y="260" font-size="11" class="m">(Network Access)</text>
<text x="380" y="298" font-size="11" class="m">PDU name</text><text x="262" y="298" font-size="11" class="m">TCP/IP model</text></svg>`,

encap:`<svg viewBox="0 0 560 170" role="img" aria-label="Encapsulation">
<text x="10" y="22" font-size="12" class="m">Sender adds headers going DOWN the stack</text>
<rect class="boxa" x="250" y="34" width="120" height="26" rx="4"/><text x="290" y="52" font-size="12">Data</text>
<rect class="box" x="190" y="66" width="60" height="26" rx="4"/><text x="200" y="84" font-size="11">L4 hdr</text><rect class="boxa" x="250" y="66" width="120" height="26" rx="4"/><text x="280" y="84" font-size="11">Segment</text>
<rect class="box" x="130" y="98" width="60" height="26" rx="4"/><text x="140" y="116" font-size="11">L3 hdr</text><rect class="box" x="190" y="98" width="180" height="26" rx="4"/><text x="255" y="116" font-size="11">Packet</text>
<rect class="boxm" x="70" y="130" width="60" height="26" rx="4"/><text x="80" y="148" font-size="11">L2 hdr</text><rect class="box" x="130" y="130" width="240" height="26" rx="4"/><text x="230" y="148" font-size="11">Frame</text><rect class="boxm" x="370" y="130" width="60" height="26" rx="4"/><text x="378" y="148" font-size="11">L2 trlr</text>
<text x="445" y="148" font-size="11" class="m">only L2 adds a trailer</text></svg>`,

pins:`<svg viewBox="0 0 560 210" role="img" aria-label="Straight through versus crossover pinout">
<text x="20" y="20" font-size="12" class="ac">Straight through (PC to switch)</text>
<text x="300" y="20" font-size="12" class="am">Crossover (PC to PC, switch to switch)</text>
${[1,2,3,6].map((p,i)=>`<text x="20" y="${50+i*36}" font-size="12">${p}</text><text x="220" y="${50+i*36}" font-size="12">${p}</text><line class="lna" x1="38" y1="${46+i*36}" x2="212" y2="${46+i*36}" stroke-width="2"/>`).join('')}
${[[1,3],[2,6],[3,1],[6,2]].map((p,i)=>{const y2=[1,2,3,6].indexOf(p[1]);return `<text x="300" y="${50+i*36}" font-size="12">${p[0]}</text><text x="500" y="${50+y2*36}" font-size="12">${p[1]}</text><line class="lnm" x1="318" y1="${46+i*36}" x2="492" y2="${46+y2*36}" stroke-width="2"/>`}).join('')}
<text x="20" y="200" font-size="11" class="m">PC/router: TX on 1,2 · RX on 3,6        Switch: TX on 3,6 · RX on 1,2</text></svg>`,

frame:`<svg viewBox="0 0 600 120" role="img" aria-label="Ethernet frame layout">
${[["Preamble",7,"boxm"],["SFD",1,"boxm"],["Dest MAC",6,"boxa"],["Src MAC",6,"boxa"],["Type/Len",2,"boxa"],["Packet (payload)",0,"box"],["FCS",4,"boxm"]].reduce((acc,f)=>{const w=f[1]===0?150:f[1]===1?44:Math.max(60,f[1]*13);acc.s+=`<rect class="${f[2]}" x="${acc.x}" y="20" width="${w}" height="40" rx="4"/><text x="${acc.x+6}" y="44" font-size="11">${f[0]}</text><text x="${acc.x+6}" y="78" font-size="11" class="m">${f[1]?f[1]+' B':'46 to 1500 B'}</text>`;acc.x+=w+4;return acc},{x:10,s:''}).s}
<text x="10" y="108" font-size="11" class="am">Preamble + SFD are usually NOT counted in the header.  Header = 14 B, trailer = 4 B, so 18 B total overhead.</text></svg>`,

arp:`<svg viewBox="0 0 560 180" role="img" aria-label="ARP request and reply">
<rect class="box" x="10" y="70" width="90" height="40" rx="6"/><text x="22" y="94" font-size="12">PC1</text><text x="10" y="128" font-size="10" class="m">192.168.1.1</text>
<rect class="boxa" x="235" y="70" width="90" height="40" rx="6"/><text x="252" y="94" font-size="12">SW1</text>
<rect class="box" x="460" y="70" width="90" height="40" rx="6"/><text x="472" y="94" font-size="12">PC3</text><text x="460" y="128" font-size="10" class="m">192.168.1.3</text>
<line class="ln" x1="100" y1="90" x2="235" y2="90"/><line class="ln" x1="325" y1="90" x2="460" y2="90"/>
<path class="lnm" d="M100 60 L460 60" stroke-width="2" marker-end="url(#ah)"/>
<text x="110" y="40" font-size="11" class="am">ARP Request: BROADCAST to FFFF.FFFF.FFFF</text><text x="110" y="54" font-size="10" class="m">"Who has 192.168.1.3? Tell 192.168.1.1"</text>
<path class="lna" d="M460 150 L100 150" stroke-width="2" marker-end="url(#ah2)"/>
<text x="110" y="170" font-size="11" class="ac">ARP Reply: UNICAST back to PC1's MAC</text>
<defs><marker id="ah" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="am"/></marker><marker id="ah2" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10z" class="ac"/></marker></defs></svg>`,

classes:classChart(),

macflow:`<svg viewBox="0 0 560 170" role="img" aria-label="Switch learning and flooding">
<rect class="boxa" x="230" y="20" width="100" height="44" rx="6"/><text x="256" y="46" font-size="12">SW1</text>
${[["PC1","G0/1",40],["PC2","G0/2",190],["PC3","G0/3",340],["PC4","G0/4",470]].map(p=>`<rect class="box" x="${p[2]}" y="120" width="70" height="34" rx="6"/><text x="${p[2]+16}" y="142" font-size="12">${p[0]}</text><line class="ln" x1="${p[2]+35}" y1="120" x2="280" y2="64"/><text x="${p[2]+4}" y="112" font-size="10" class="m">${p[1]}</text>`).join('')}
<text x="350" y="30" font-size="11" class="am">1. Learn SOURCE MAC on ingress port</text>
<text x="350" y="46" font-size="11" class="ac">2. Known dest: forward</text>
<text x="350" y="62" font-size="11" class="ac">   Unknown dest: flood all but ingress</text></svg>`,

classbits:`<svg viewBox="0 0 560 210" role="img" aria-label="Network and host bits per class">
${[["A",1,8,"0","2^7 = 128 networks","2^24 − 2 = 16,777,214 hosts"],["B",2,16,"10","2^14 = 16,384 networks","2^16 − 2 = 65,534 hosts"],["C",3,24,"110","2^21 = 2,097,152 networks","2^8 − 2 = 254 hosts"]].map((r,i)=>{const y=10+i*66,u=15,x0=40,fx=r[1]*u,nw=r[2]*u,hw=(32-r[2])*u;return `<text x="10" y="${y+20}" font-size="14" class="ac">${r[0]}</text><rect class="boxm" x="${x0}" y="${y}" width="${fx}" height="28" rx="3"/><text x="${x0+3}" y="${y+19}" font-size="11">${r[3]}</text><rect class="boxa" x="${x0+fx}" y="${y}" width="${nw-fx}" height="28" rx="3"/><text x="${x0+fx+8}" y="${y+19}" font-size="11">network bits</text><rect class="box" x="${x0+nw}" y="${y}" width="${hw}" height="28" rx="3"/><text x="${x0+nw+8}" y="${y+19}" font-size="11">host bits</text><text x="${x0}" y="${y+46}" font-size="11" class="m">${r[4]}  ·  ${r[5]}</text>`}).join('')}
<text x="40" y="206" font-size="11" class="am">Amber = fixed leading bits that define the class. They cannot vary.</text></svg>`,

ifstatus:`<svg viewBox="0 0 560 190" role="img" aria-label="Interface status and protocol combinations">
<text x="14" y="18" font-size="11" class="m">Status (L1)</text><text x="165" y="18" font-size="11" class="m">Protocol (L2)</text><text x="245" y="18" font-size="11" class="m">Meaning</text>
${[["administratively down","down","shutdown applied. Fix: no shutdown","boxm"],["down","down","Layer 1: cable, far end off or shut","box"],["up","down","Layer 2 fault, such as encapsulation mismatch","box"],["up","up","Working","boxa"]].map((r,i)=>`<rect class="${r[3]}" x="6" y="${26+i*40}" width="548" height="34" rx="5"/><text x="14" y="${48+i*40}" font-size="11">${r[0]}</text><text x="165" y="${48+i*40}" font-size="12" class="ac">${r[1]}</text><text x="245" y="${48+i*40}" font-size="10">${r[2]}</text>`).join('')}</svg>`,

domains:`<svg viewBox="0 0 560 210" role="img" aria-label="Hub versus switch collision domains">
<rect x="6" y="30" width="250" height="140" rx="8" class="lnm" stroke-dasharray="6 4"/>
<text x="14" y="22" font-size="11" class="am">HUB: one shared collision domain</text>
<rect class="boxm" x="86" y="56" width="90" height="30" rx="5"/><text x="102" y="76" font-size="12">Hub (L1)</text>
${[20,98,176].map(x=>`<rect class="box" x="${x}" y="126" width="64" height="30" rx="5"/><text x="${x+16}" y="146" font-size="12">PC</text><line class="lnm" x1="${x+32}" y1="126" x2="131" y2="86"/>`).join('')}
<text x="14" y="190" font-size="10" class="m">Half duplex only. CSMA/CD manages collisions.</text>
<text x="290" y="22" font-size="11" class="ac">SWITCH: one collision domain per port</text>
<rect class="boxa" x="360" y="56" width="90" height="30" rx="5"/><text x="372" y="76" font-size="12">Switch (L2)</text>
${[290,370,450].map(x=>`<rect class="box" x="${x}" y="126" width="64" height="30" rx="5"/><text x="${x+16}" y="146" font-size="12">PC</text><line class="lna" x1="${x+32}" y1="126" x2="405" y2="86" stroke-width="2"/>`).join('')}
<text x="290" y="190" font-size="10" class="m">Full duplex possible. No collisions to detect.</text></svg>`,

sizes:`<svg viewBox="0 0 560 130" role="img" aria-label="Ethernet frame size limits">
<rect class="boxm" x="10" y="30" width="80" height="34" rx="4"/><text x="18" y="52" font-size="12">runts</text>
<rect class="boxa" x="94" y="30" width="360" height="34" rx="4"/><text x="150" y="52" font-size="12">valid frames</text>
<rect class="boxm" x="458" y="30" width="92" height="34" rx="4"/><text x="466" y="52" font-size="12">giants</text>
<text x="12" y="82" font-size="11" class="am">under 64 B</text><text x="94" y="82" font-size="11" class="ac">64 B</text><text x="454" y="82" font-size="11" class="ac" text-anchor="end">1518 B</text><text x="466" y="82" font-size="11" class="am">over 1518</text>
<text x="10" y="106" font-size="11" class="m">1518 = 14 header + 1500 payload + 4 FCS.  Not drawn to scale.</text></svg>`,

hdr:`<svg viewBox="0 0 600 290" role="img" aria-label="IPv4 header fields and bit sizes">
<text x="44" y="14" font-size="10" class="m">bit 0</text><text x="556" y="14" font-size="10" class="m" text-anchor="end">bit 31</text>
${[[["Version",4,"box"],["IHL",4,"box"],["DSCP",6,"box"],["ECN",2,"box"],["Total Length",16,"box"]],[["Identification",16,"boxm"],["Flags",3,"boxm"],["Fragment Offset",13,"boxm"]],[["TTL",8,"boxa"],["Protocol",8,"boxa"],["Header Checksum",16,"boxa"]],[["Source IP Address",32,"boxa"]],[["Destination IP Address",32,"boxa"]]].map((row,i)=>{let x=44;return row.map(f=>{const w=f[1]*16,s=`<rect class="${f[2]}" x="${x}" y="${22+i*42}" width="${w}" height="36" rx="3"/><text x="${x+5}" y="${22+i*42+15}" font-size="11">${f[0]}</text><text x="${x+5}" y="${22+i*42+29}" font-size="9" class="m">${f[1]} b</text>`;x+=w;return s}).join('')}).join('')}
<rect class="box" x="44" y="232" width="512" height="30" rx="3" stroke-dasharray="5 3"/><text x="49" y="251" font-size="11">Options + padding (0 to 320 bits, only if IHL is above 5)</text>
<text x="44" y="282" font-size="10" class="am">Amber: fragmentation fields.  Blue: used to forward the packet.  b = bits.</text></svg>`,

frag:`<svg viewBox="0 0 560 230" role="img" aria-label="IPv4 fragmentation example">
<rect class="boxm" x="10" y="10" width="30" height="30" rx="3"/><text x="14" y="29" font-size="10">20</text><rect class="boxa" x="40" y="10" width="490" height="30" rx="3"/><text x="50" y="29" font-size="11">Original: data 3,000 B (packet 3,020 B), MTU 1,500</text>
${[["Fragment 1",220,"1,480","0","1","1,500"],["Fragment 2",220,"1,480","185","1","1,500"],["Fragment 3",50,"40","370","0","60"]].map((f,i)=>{const y=60+i*44;return `<rect class="boxm" x="10" y="${y}" width="30" height="30" rx="3"/><text x="14" y="${y+19}" font-size="10">20</text><rect class="box" x="40" y="${y}" width="${f[1]}" height="30" rx="3"/><text x="290" y="${y+13}" font-size="11">${f[0]} · data ${f[2]} B</text><text x="290" y="${y+27}" font-size="10" class="m">offset <tspan class="ac">${f[3]}</tspan> · MF <tspan class="am">${f[4]}</tspan> · Total Length ${f[5]}</text>`}).join('')}
<text x="10" y="206" font-size="11" class="m">All fragments carry the same Identification.</text>
<text x="10" y="222" font-size="11" class="am">Offset is in 8 byte units: 185 × 8 = 1,480. Last fragment: MF 0.</text></svg>`,

rt:`<svg viewBox="0 0 560 200" role="img" aria-label="Routing table example with route codes">
<rect class="box" x="6" y="6" width="548" height="188" rx="8"/>
<text x="16" y="28" font-size="12" class="ac">R1# show ip route</text>
<text x="16" y="52" font-size="11" class="m">Gateway of last resort is 192.168.1.1 to network 0.0.0.0</text>
${[["C ","192.168.1.0/24 is directly connected, G0/0","connected network"],["L ","192.168.1.254/32 is directly connected, G0/0","local /32 host route"],["S ","10.0.0.0/8 [1/0] via 192.168.1.1","static, via next hop"],["S*","0.0.0.0/0 [1/0] via 192.168.1.1","static default route"]].map((r,i)=>`<text x="16" y="${84+i*30}" font-size="12" class="am">${r[0]}</text><text x="44" y="${84+i*30}" font-size="12">${r[1]}</text><text x="392" y="${84+i*30}" font-size="10" class="m">${r[2]}</text>`).join('')}
<text x="16" y="186" font-size="10" class="m">[1/0] is administrative distance 1, metric 0. Distance gets its own day later.</text></svg>`,

lpm:`<svg viewBox="0 0 560 220" role="img" aria-label="Longest prefix match example">
<text x="10" y="20" font-size="13" class="ac">Packet to 10.1.1.5 : which route wins?</text>
${[["10.0.0.0/8","match, prefix 8",1,0],["10.1.0.0/16","match, prefix 16",1,0],["10.1.1.0/24","match, prefix 24 : WINNER",1,1],["10.1.2.0/24","no match",0,0],["0.0.0.0/0","match, prefix 0 (default)",1,0]].map((r,i)=>`<rect class="${r[3]?'boxa':'box'}" x="6" y="${32+i*34}" width="548" height="28" rx="4"/><text x="16" y="${51+i*34}" font-size="12">${r[0]}</text><text x="200" y="${51+i*34}" font-size="12" class="${r[3]?'ac':r[2]?'am':'m'}">${r[1]}</text>`).join('')}
<text x="10" y="214" font-size="11" class="m">Longest prefix length wins, not the order in the table.</text></svg>`,

hops:`<svg viewBox="0 0 560 210" role="img" aria-label="Packet crossing two routers: MACs change per hop, IPs stay the same">
<text x="10" y="18" font-size="11" class="m">PC5 172.16.1.10 → RA → RB → PC6 172.16.2.20</text>
<text x="10" y="42" font-size="11" class="m">Link</text><text x="130" y="42" font-size="11" class="am">Src MAC</text><text x="210" y="42" font-size="11" class="am">Dst MAC</text><text x="300" y="42" font-size="11" class="ac">Src IP</text><text x="420" y="42" font-size="11" class="ac">Dst IP</text>
${[["PC5 → RA","5555","a1a1"],["RA → RB","a0a0","b0b0"],["RB → PC6","b1b1","6666"]].map((r,i)=>`<rect class="box" x="6" y="${52+i*40}" width="548" height="32" rx="4"/><text x="14" y="${73+i*40}" font-size="12">${r[0]}</text><rect class="boxm" x="122" y="${56+i*40}" width="160" height="24" rx="3"/><text x="132" y="${73+i*40}" font-size="12">${r[1]}</text><text x="212" y="${73+i*40}" font-size="12">${r[2]}</text><rect class="boxa" x="292" y="${56+i*40}" width="256" height="24" rx="3"/><text x="300" y="${73+i*40}" font-size="12">172.16.1.10</text><text x="420" y="${73+i*40}" font-size="12">172.16.2.20</text>`).join('')}
<text x="10" y="190" font-size="11" class="am">Amber MACs change on every link (hop to hop).</text>
<text x="10" y="205" font-size="11" class="ac">Blue IPs never change (end to end, until NAT).</text></svg>`,

sub26:`<svg viewBox="0 0 560 150" role="img" aria-label="192.168.1.0/24 split into four /26 subnets">
<text x="10" y="18" font-size="11" class="m">192.168.1.0/24 cut into 4 × /26 (mask .192, subnet size 64)</text>
${[["0","63"],["64","127"],["128","191"],["192","255"]].map((r,i)=>`<rect class="${i%2?'boxa':'box'}" x="${10+i*136}" y="30" width="132" height="54" rx="5"/><text x="${18+i*136}" y="50" font-size="12" class="ac">net .${r[0]}</text><text x="${18+i*136}" y="68" font-size="11">usable .${+r[0]+1} to .${+r[1]-1}</text><text x="${18+i*136}" y="104" font-size="11" class="am">bcast .${r[1]}</text>`).join('')}
<text x="10" y="128" font-size="11" class="m">Networks: start at .0, add the subnet size. Broadcast = next network − 1.</text>
<text x="10" y="144" font-size="11" class="am">Usable = subnet size − 2 = 62 per subnet.</text></svg>`,

chart:`<svg viewBox="0 0 560 200" role="img" aria-label="Subnet chart: block size, mask octet and prefixes per octet">
${[["Block size",[128,64,32,16,8,4,2,1],"boxm",""],["Mask octet",[128,192,224,240,248,252,254,255],"boxa",""],["4th octet",[25,26,27,28,29,30,31,32],"box","/"],["3rd octet",[17,18,19,20,21,22,23,24],"box","/"],["2nd octet",[9,10,11,12,13,14,15,16],"box","/"]].map((r,i)=>`<text x="8" y="${30+i*32}" font-size="11" class="${i<2?'am':'m'}">${r[0]}</text>${r[1].map((v,j)=>`<rect class="${r[2]}" x="${96+j*57}" y="${12+i*32}" width="53" height="26" rx="3"/><text x="${104+j*57}" y="${30+i*32}" font-size="12">${r[3]}${v}</text>`).join('')}`).join('')}
<text x="8" y="186" font-size="11" class="m">Find the prefix, read straight up: mask octet and block size. The row says which octet they go in.</text></svg>`,

vlans:`<svg viewBox="0 0 560 210" role="img" aria-label="One switch split into three VLANs, a router joins them">
<rect class="boxa" x="235" y="10" width="90" height="34" rx="6"/><text x="265" y="32" font-size="12">R1</text>
<rect class="box" x="225" y="100" width="110" height="34" rx="6"/><text x="262" y="122" font-size="12">SW1</text>
${[["VLAN 10","Eng .0/26",20,"boxm"],["VLAN 20","HR .64/26",205,"boxa"],["VLAN 30","Sales .128/26",390,"box"]].map((v,i)=>`<rect class="${v[3]}" x="${v[2]}" y="160" width="150" height="34" rx="5"/><text x="${v[2]+8}" y="181" font-size="11">${v[0]} · ${v[1]}</text><line class="ln" x1="${v[2]+75}" y1="160" x2="280" y2="134"/><line class="lna" x1="${250+i*30}" y1="44" x2="${250+i*30}" y2="100" stroke-width="2"/>`).join('')}
<text x="345" y="76" font-size="10" class="m">one router interface per VLAN</text>
<text x="10" y="60" font-size="11" class="am">Broadcasts stay in their VLAN.</text><text x="10" y="76" font-size="11" class="ac">Between VLANs: via R1.</text></svg>`,

trunk:`<svg viewBox="0 0 560 175" role="img" aria-label="802.1Q trunk carrying tagged frames and the untagged native VLAN">
<text x="10" y="20" font-size="11" class="m">Access ports: untagged. Trunk: tagged, except the native VLAN (default 1).</text>
<rect class="boxa" x="10" y="40" width="80" height="40" rx="6"/><text x="34" y="65" font-size="12">SW1</text>
<rect class="boxa" x="470" y="40" width="80" height="40" rx="6"/><text x="494" y="65" font-size="12">SW2</text>
<line class="lna" x1="90" y1="60" x2="470" y2="60" stroke-width="3"/><text x="225" y="52" font-size="11" class="ac">trunk (802.1Q)</text>
${[["tag 10","→ SW2 puts it in VLAN 10"],["tag 20","→ SW2 puts it in VLAN 20"],["","untagged → SW2's NATIVE VLAN"]].map((r,i)=>`${r[0]?`<rect class="boxm" x="110" y="${92+i*26}" width="60" height="20" rx="3"/><text x="116" y="${106+i*26}" font-size="10">${r[0]}</text>`:''}<rect class="box" x="170" y="${92+i*26}" width="90" height="20" rx="3"/><text x="178" y="${106+i*26}" font-size="10">frame</text><text x="272" y="${106+i*26}" font-size="10" class="${r[0]?'m':'am'}">${r[1]}</text>`).join('')}
<text x="10" y="170" font-size="11" class="am">Native VLAN must match on both ends, or frames land in the wrong VLAN.</text></svg>`
};
