// End to end: device output and command descriptions in the CLI lab terminal, on an emulated iPhone.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async (opts) => { const ctx = await env.phone(opts), p = await ctx.newPage(); await p.goto(env.url + "cli-lab/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const drill = (p, find) => p.evaluate(src => practice(ITEMS.find(new Function("i", "return " + src))), find);
const type = async (p, t) => { await p.fill("#cmd", t); await p.press("#cmd", "Enter"); };

test("a correct show command prints the device's output and what the command is for", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "type" && /show ip interface brief/.test(i.ans)');
  await type(p, "sh ip int br");
  const out = await p.locator("#term .devout").textContent();
  assert.match(out, /Interface\s+IP-Address\s+OK\? Method Status\s+Protocol/); assert.match(out, /GigabitEthernet0\/0\s+10\.0\.12\.1/);
  assert.match(await p.locator("#term .cmdinfo").textContent(), /^! One line per interface[\s\S]*\(Day 7\)$/);
  assert.ok(await p.locator("#term .devout").evaluate(e => { const rows = [...e.querySelectorAll(".tl")]; return rows.length === e.textContent.trim().split("\n").length && rows.every(r => getComputedStyle(r).whiteSpace === "pre" && r.getClientRects().length === 1); }), "every row of the table stays on one line, so its columns line up");
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("a sequence: each line's own output and description, and the log messages wrap", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "recall" && /^Give G0\\/0 the address 10\.0\.12\.1/.test(i.q)');
  await type(p, "int g0/0");
  assert.match(await p.locator("#term .cmdinfo").last().textContent(), /Selects interface GigabitEthernet0\/0/);
  await type(p, "ip address 10.0.12.1 255.255.255.0");
  await type(p, "no shut");
  const msgs = p.locator("#term .devout.devmsg");
  assert.match(await msgs.last().textContent(), /%LINK-3-UPDOWN: Interface GigabitEthernet0\/0, changed state to up[\s\S]*%LINEPROTO-5-UPDOWN/);
  assert.ok(await msgs.last().evaluate(e => getComputedStyle(e).whiteSpace === "pre-wrap" && getComputedStyle(e).display === "inline"), "messages wrap and are not laid out like the page");
  assert.equal(await p.locator("#term .cmdinfo").count(), 3, "one description per line");
  await ctx.close();
});

test("a wrong line prints no output and no description", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "type" && i.ans === "configure terminal"');
  await type(p, "configure network");
  assert.equal(await p.locator("#term .devout").count(), 0); assert.equal(await p.locator("#term .cmdinfo").count(), 0);
  await type(p, "conf t");
  assert.match(await p.locator("#term .devout").textContent(), /Enter configuration commands, one per line\.\s+End with CNTL\/Z\./);
  await ctx.close();
});

test("the switch turns the descriptions off, and the choice is remembered", async () => {
  const { ctx, p } = await open();
  await p.click("details.picker > summary"); await p.uncheck("#cmdinfo");
  await drill(p, 'i.kind === "type" && /show ip route$/.test(i.ans)');
  await type(p, "show ip route");
  assert.equal(await p.locator("#term .cmdinfo").count(), 0);
  assert.match(await p.locator("#term .devout").textContent(), /Gateway of last resort/, "the device output still shows");
  await p.reload(); await p.waitForSelector("#stage .card");
  assert.ok(!(await p.isChecked("#cmdinfo")));
  await p.click("details.picker > summary"); await p.check("#cmdinfo");
  await ctx.close();
});

test("? help lists options with descriptions, like a real switch", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "type" && /switchport trunk encapsulation dot1q/.test(i.ans)');
  await p.fill("#cmd", "switchport trunk encapsulation "); await p.locator("#cmd").pressSequentially("?");
  assert.match(await p.locator(".helpout").textContent(), /dot1q\s+Interface uses only 802\.1q trunking encapsulation when trunking/);
  await ctx.close();
});

test("the terminal never makes the page wider than the phone, light and dark", async () => {
  for (const scheme of ["light", "dark"]) {
    const { ctx, p } = await open({ colorScheme: scheme });
    await drill(p, 'i.kind === "type" && /show running-config$/.test(i.ans)');
    await type(p, "show run");
    assert.ok(await env.overflow(p) <= 0, `${scheme}: page wider than the screen`);
    assert.ok(await p.locator("#term").evaluate(e => e.scrollWidth >= e.clientWidth), "the terminal scrolls inside itself");
    await ctx.close();
  }
});

test("command history: Up and Down, Ctrl+P and Ctrl+N, and the ↑ ↓ buttons, like a router", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "recall" && /^Give G0\\/0 the address 10\.0\.12\.1/.test(i.q)');
  assert.ok(await p.isDisabled("#histup"), "nothing to recall yet");
  await type(p, "int g0/0");
  await type(p, "ip adress 10.0.12.1 255.255.255.0");   // a typo
  await p.fill("#cmd", "ip add");                       // half typed, kept for when you come back down
  await p.press("#cmd", "ArrowUp"); assert.equal(await p.inputValue("#cmd"), "ip adress 10.0.12.1 255.255.255.0");
  await p.press("#cmd", "ArrowUp"); assert.equal(await p.inputValue("#cmd"), "int g0/0");
  await p.press("#cmd", "ArrowUp"); assert.equal(await p.inputValue("#cmd"), "int g0/0", "stops at the oldest");
  await p.press("#cmd", "Control+n"); assert.equal(await p.inputValue("#cmd"), "ip adress 10.0.12.1 255.255.255.0");
  await p.press("#cmd", "ArrowDown"); assert.equal(await p.inputValue("#cmd"), "ip add", "past the newest is what you were typing");
  await p.press("#cmd", "Control+p");
  // fix the recalled typo and send it
  await p.fill("#cmd", (await p.inputValue("#cmd")).replace("adress", "address")); await p.press("#cmd", "Enter");
  await p.click("#histup"); assert.equal(await p.inputValue("#cmd"), "ip address 10.0.12.1 255.255.255.0");
  await p.click("#histdown"); assert.equal(await p.inputValue("#cmd"), "");
  const w = await p.evaluate(() => document.getElementById("cmd").getBoundingClientRect().width);
  assert.ok(w >= 150, `the input keeps room to type on a phone (${w}px)`);
  // a new drill starts with an empty history
  await drill(p, 'i.kind === "type" && i.ans === "configure terminal"');
  assert.ok(await p.isDisabled("#histup"));
  await ctx.close(); assert.deepEqual(env.problems.splice(0), []);
});

test("a drill's requirement shows the values to type in bold: addresses, interfaces, AD, VLANs, names, speeds", async () => {
  const { ctx, p } = await open();
  await drill(p, 'i.kind === "lab" && /Floating Static/.test(i.f)');
  const bold = await p.locator(".labreq b").allTextContents();
  assert.deepEqual(bold, ["198.51.100.1", "198.51.100.9", "AD 150", "G0/0", "G0/0"]);
  assert.match(await p.textContent(".labreq"), /^On R1: a default route via 198\.51\.100\.1, and a floating static default route via 198\.51\.100\.9 with AD 150/, "the words are unchanged and R1 is not bold");
  await drill(p, 'i.kind === "build" && /^On SW1, set F0\\/1 to 100 Mbps/.test(i.task)');
  assert.deepEqual(await p.locator("#stage p.q b").allTextContents(), ["F0/1", "100 Mbps", "## to R1 ##", "F0/5 to F0/12"]);
  await ctx.close();
});

test("a drill that starts inside a mode says which command got you there", async () => {
  const { ctx, p } = await open();
  const note = async find => { await drill(p, find); return (await p.locator("#stage .ctx").count()) ? (await p.textContent("#stage .ctx")).trim() : ""; };
  assert.equal(await note('i.kind === "type" && i.ans === "network 10.0.12.0 0.0.0.3 area 0"'), "Already entered: router ospf 1, which is why the prompt is R1(config-router)#.");
  assert.match(await note('i.kind === "type" && i.task === "Use RIP version 2."'), /^Already entered: router rip,/);
  assert.match(await note('i.kind === "type" && /^Enable EIGRP on the interfaces/.test(i.task)'), /^Already entered: router eigrp 100,/);
  assert.match(await note('i.kind === "type" && i.task === "Allow SSH only."'), /^Already entered: line vty 0 15,/);
  assert.match(await note('i.kind === "type" && /^Make the console ask/.test(i.task)'), /^Already entered: line console 0,/);
  assert.match(await note('i.kind === "type" && i.task === "Turn the interface on."'), /^Already entered: the interface command for the port this task is about, which is why the prompt is R1\(config-if\)#\.$/);
  assert.match(await note('i.kind === "build" && /^In ARP ACL STATIC_HOSTS/.test(i.task)'), /^Already entered: arp access-list STATIC_HOSTS, which/);
  assert.equal(await note('i.kind === "type" && i.ans === "configure terminal"'), "", "a drill at R1# needs no note");
  await ctx.close();
});
