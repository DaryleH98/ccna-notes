// Facts the day pages once got wrong, found by reading all 68 days. Each row: the day, what must not come back, what must be there.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path");
const ROOT = path.join(__dirname, "../..");
const pages = fs.readdirSync(ROOT).filter(f => /^day-\d\d-.*\.html$/.test(f));
const day = n => fs.readFileSync(path.join(ROOT, pages.find(f => f.startsWith(`day-${String(n).padStart(2, "0")}-`))), "utf8");
for (const [n, what, wrong, right] of [
  [4, "some show commands work in user EXEC", /show commands need privileged mode/, /show running-config and show startup-config need privileged EXEC/],
  [9, "MTU measures the packet, not the frame", /MTU is the largest frame/, /MTU is the largest packet one frame can carry/],
  [18, "an SVI that is not up is not always down/down", /SVI (is )?down\/down/, /line protocol is down/],
  [20, "a switch that loses its own root port skips max age", /After the timers expire \(up to 50 seconds/, /after about 30 seconds in classic STP: 15 listening plus 15 learning/],
  [28, "a network type mismatch can reach FULL", /Everything else on the checklist/, /A different area, subnet, timer or authentication/],
  [33, "IOS accepts an IPv6 route with only an exit interface", /is not allowed on Ethernet for IPv6/, /IOS accepts and installs it, but on Ethernet it does not reach/],
  [33, "the SLAAC lab gives R1 an IPv6 host address", /\(\.1 on R1 LAN/, /\(::1 on R1 LAN/],
  [34, "no access-list deletes the whole list", /Remove the permit any line and/, /deletes the whole list, not one line/],
  [35, "IOS has no port keyword for SSH", /eq ssh/, /SSH \(22\) and HTTPS \(443\) have no keyword/],
  [36, "cdp run also turns CDP on toward the ISP, so the port needs no cdp enable", /Turn CDP back on\. /, /cdp run\n! on R1 only\ninterface g0\/0\n no cdp enable/],
  [42, "a level 15 user lands at # only with login local and AAA off", /lands at <code>R1#<\/code>\.<\/p>/, /<code>login local<\/code> and AAA is off\. With <code>aaa new-model<\/code> on, <code>login local<\/code> is not available, and netadmin lands at <code>R1&gt;<\/code> unless you also add <code>aaa authorization exec default local<\/code>/],
  [42, "AAA is spelled out where the notes first use it", /as an AAA client/, /AAA \(authentication, authorization and accounting\) client/],
  [44, "the NAT check uses a line IOS prints", /IP NAT inside/, /show ip nat statistics/],
  [53, "DMVPN branches are configured with the hub, and the hub learns them", /only the hub is configured with every peer/, /each branch is configured only with the hub/],
  [55, "a channel near the end of the band overlaps only one standard channel", /Any that do overlap with two of/, /at least one of the standard channels/],
  [58, "only an AireOS WLC's LAG is limited to mode on", /A WLC LAG only supports|WLCs only support/, /Catalyst 9800 also supports/],
  [67, "the DHCP server is where a relay can reach it before the R2 route is fixed", /DHCP from R1/, /R1 relays VLAN 10 requests to it/],
  [67, "the capture is taken before the ACL, not after it", /Capture on R2's interface toward SRV1/, /or on R2's interface toward R1/],
]) test(`Day ${n}: ${what}`, () => { const s = day(n); assert.doesNotMatch(s, wrong); assert.match(s, right); });

test("no page points at an exam dump", () => { for (const f of pages) assert.doesNotMatch(fs.readFileSync(path.join(ROOT, f), "utf8"), /dump sim/i, f); });

test("an example typed on a PC says so, in the notes and in both apps", () => {
  for (const f of [...pages, "anki/examples.js", "cli-lab/examples.js"]) {
    const s = fs.readFileSync(path.join(ROOT, f), "utf8");
    assert.doesNotMatch(s, /See it on (C|admin) </, f); assert.doesNotMatch(s, /"dev":"(C|admin)"/, f);
  }
  assert.match(day(6), /See it on PC1 <span class="devex-k">\(Windows\)/); assert.match(day(67), /See it on PC2 <span class="devex-k">\(Linux\)/);
});
