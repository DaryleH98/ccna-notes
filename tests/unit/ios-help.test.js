// ? help and Tab completion in the CLI lab, as IOS gives them: each argument's description, and the error cases
const test = require("node:test"), assert = require("node:assert/strict");
const { load, CLI } = require("../lib/load");
const cli = load("cli-lab", CLI);
cli.run("var IOSDB = buildIosDb(ITEMS);");
const help = (mode, line) => JSON.parse(JSON.stringify(cli.run(`iosHelp(IOSDB, ${JSON.stringify(mode)}, ${JSON.stringify(line)})`) || { lines: [] })).lines.join("\n");
const tab = (mode, line) => cli.run(`iosComplete(IOSDB, ${JSON.stringify(mode)}, ${JSON.stringify(line)})`);

test("? after a command names the IPv4 value it expects, in IOS's words", () => {
  const rows = [
    ["config-router", "network ?", "Network number"], ["dhcp-config", "network ?", "Network number in dotted-decimal notation"],
    ["dhcp-config", "network 10.0.0.0 ?", "Network mask or prefix length"],
    ["config-if", "ip address ?", "IP address"], ["config-if", "ip address 10.0.0.1 ?", "IP subnet mask"],
    ["config", "ip route ?", "Destination prefix"], ["config", "ip route 10.0.0.0 ?", "Destination prefix mask"], ["config", "ip route 10.0.0.0 255.0.0.0 ?", "Forwarding router's address"],
    ["config", "ip default-gateway ?", "IP address of default gateway"], ["config-if", "ip helper-address ?", "IP destination address"],
    ["config", "ip name-server ?", "Domain server IP address (maximum of 6)"], ["config", "ip host SRV1 ?", "Host IP address"],
    ["config-router", "router-id ?", "Router ID in IP address format"], ["config", "ntp server ?", "IP address of peer"], ["config", "logging host ?", "IP address of the logging host"],
    ["dhcp-config", "default-router ?", "Router's IP address"], ["dhcp-config", "dns-server ?", "Server's IP address"],
    ["config", "ip dhcp excluded-address ?", "Low IP address"], ["config", "ip dhcp excluded-address 10.0.0.1 ?", "High IP address"],
    ["config-if", "standby 1 ip ?", "Virtual IP address"], ["exec", "ping ?", "Destination address or hostname"],
    ["config", "access-list 10 permit ?", "Address to match"], ["config", "access-list 10 permit 10.0.0.0 ?", "Wildcard bits"],
    ["config", "ip nat inside source static ?", "Inside local IP address"], ["config", "ip nat inside source static 10.0.0.1 ?", "Inside global IP address"],
    ["config", "ip nat pool P ?", "Start IP address"], ["config", "ip nat pool P 10.0.0.1 ?", "End IP address"],
    ["config-if", "tunnel destination ?", "ip address or host name"],
  ];
  const missing = rows.filter(([m, l, want]) => !new RegExp(`A\\.B\\.C\\.D\\s+${want.replace(/[().']/g, "\\$&")}$`, "m").test(help(m, l)));
  assert.deepEqual(missing.map(r => `${r[0]}: ${r[1]} -> ${help(r[0], r[1])}`), []);
});

test("? at the wrong place: IOS's own messages", () => {
  assert.match(help("windows", "ping ?"), /\? help is an IOS feature/, "a PC shell has no ? help");
  assert.match(help("exec", "frobnicate ?"), /^% Unrecognized command$/);
  assert.match(help("exec", "s ?"), /^% Ambiguous command: "s"$/, "s is show, ssh, setup...: IOS asks for more letters");
  assert.match(help("exec", "con t?"), /^% Ambiguous command: "con"$/, "con is configure or connect");
  assert.match(help("exec", "sh ip ?"), /route/, "sh is enough for show");
  assert.match(help("config", "do sh?"), /show/, "do runs EXEC commands from configuration mode");
  assert.match(help("config", "?"), /^  do +/m, "and do is listed in configuration mode");
});

test("Tab completes a word only when it is the one choice, and interface names in full", () => {
  assert.equal(tab("exec", "conf"), "configure ");
  assert.equal(tab("exec", "con"), null, "con: configure or connect");
  assert.equal(tab("exec", "s"), null, "ambiguous: nothing to complete");
  assert.equal(tab("config", "interface gig"), "interface GigabitEthernet");
  assert.equal(tab("config", "do sh"), "do show ");
});

test("the simulator and the answer check agree with IOS on the shortest abbreviations", () => {
  const sim = load("cli-lab", ["core.js", "match.js", "devsim.js"]), DEV = sim.run("DEV");
  const d = DEV.create("R1#", ["show clock"], ["R1#"]), run = l => Array.from(DEV.run(d, "exec", l, "R1#")).join("\n");
  assert.equal(run("s clock"), '% Ambiguous command:  "s"');
  assert.equal(run("con t"), '% Ambiguous command:  "con"');
  assert.match(run("sh clock"), /UTC/);
  assert.equal(cli.run('accepts("con t", "configure terminal")'), false);
  assert.equal(cli.run('accepts("conf t", "configure terminal")'), true);
  assert.equal(cli.run('accepts("sh ip int br", "show ip interface brief")'), true);
  assert.equal(cli.run('accepts("wr", "write")'), true);
});

const hint = (mode, line) => JSON.parse(JSON.stringify(cli.run(`wrongModeHint(IOSDB, ${JSON.stringify(mode)}, ${JSON.stringify(line)})`) || {}));
test("help in the other modes, do listed once, and why a line was rejected", () => {
  assert.match(help("config-rtr", "router-id ?"), /A\.B\.C\.D\s+Router ID in IP address format/);
  assert.match(help("config", "ip nat pool P 10.0.0.1 10.0.0.9 netmask ?"), /A\.B\.C\.D\s+Network mask$/);
  assert.match(help("config-server-tacacs", "address ipv4 ?"), /A\.B\.C\.D\s+IPv4 address of the server$/);
  assert.equal(help("config", "d?"), "default  do", "do is listed once");
  assert.match(help("config", "do ?"), /^  configure +Enter configuration mode$/m, "do lists the EXEC commands");
  assert.match(help("nomode", "show ?"), /^% Unrecognized command$/);
  assert.equal(tab("config", "do"), "do ");
  assert.equal(tab("config", "interface gi"), "interface GigabitEthernet");
  assert.equal(tab("config", "interface g0/"), null, "a number is not completed");
  assert.match(hint("exec", "hostname R1").hint, /global configuration command\. At the # prompt, type configure terminal \(conf t\) first\./);
  assert.match(hint("user", "show running-config").hint, /needs privileged EXEC \(#\)\. Type enable first\./);
  assert.match(hint("user", "hostname R1").hint, /Type enable, then configure terminal first\./);
  assert.match(hint("config", "show ip route").hint, /put do in front: do show ip route/);
  assert.match(hint("config", "network 10.0.0.0 0.255.255.255 area 0").hint, /belongs in router configuration \(config-router\)#/);
  assert.equal(hint("exec", "show clock").st, "valid", "a real command, just not this step's");
  assert.match(hint("config-if", "router ospf 1").hint, /^A router would take router here: a global command typed in interface configuration \(config-if\)# runs in global configuration and leaves interface configuration \(config-if\)#\. This step asks for another line first\.$/);
});
