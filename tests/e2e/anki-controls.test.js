// End to end: the Anki deck's settings, Today list, undo and JITL decks, each checked by what is seen or saved
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("fs"), os = require("os"), path = require("path");
const { setup } = require("../lib/browser");

let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const open = async () => { const ctx = await env.phone(), p = await ctx.newPage(); await p.goto(env.url + "anki/"); await p.waitForSelector("#stage .card"); return { ctx, p }; };
const saved = p => p.evaluate(() => JSON.parse(localStorage.getItem("ccna_anki_v1") || "{}"));
const setInput = (p, sel, v) => p.evaluate(([s, v]) => { const e = document.querySelector(s); if (e.type === "checkbox") e.checked = v; else e.value = v; e.dispatchEvent(new Event("change", { bubbles: true })); }, [sel, v]);
const cardsIn = p => p.evaluate(() => +((document.getElementById("sel-label") || {}).textContent || "").match(/(\d+) cards?/)[1]);

test("the card picker: exam topics, kinds and new cards a day are saved", async () => {
  const { ctx, p } = await open();
  const v2 = await cardsIn(p);
  await setInput(p, "#topic", "all");
  assert.ok(await cardsIn(p) >= v2);
  assert.equal((await saved(p)).topic, "all");
  const kind = await p.getAttribute("#kinds [data-k]", "data-k"), before = await cardsIn(p);
  await p.evaluate(k => document.querySelector(`#kinds [data-k="${k}"]`).click(), kind);
  assert.ok(await cardsIn(p) < before, "unticking a kind removes its cards");
  await setInput(p, "#newper", "12"); assert.equal((await saved(p)).newPerDay, 12);
  await setInput(p, "#newper", ""); assert.equal((await saved(p)).newPerDay, 30, "empty: back to the default of 30");
  await ctx.close();
  assert.deepEqual(env.problems.splice(0), []);
});

test("rating, then Undo (the button or u) puts the card back with its old schedule", async () => {
  const { ctx, p } = await open();
  const id = await p.evaluate(() => cur.id);
  const old = { r: 3, t: Date.now() - 86400000, due: Date.now() - 1000, ivl: 4, ease: 2.5, reps: 3 };
  await p.evaluate(([id, old]) => { ST.cards[id] = old; save(); }, [id, old]);
  await p.click("#show"); await p.click('[data-r="3"]');
  assert.notDeepEqual((await saved(p)).cards[id], old, "rated: a new schedule");
  await p.keyboard.press("u");
  assert.equal(await p.evaluate(() => cur.id), id, "the card is back on screen");
  assert.deepEqual((await saved(p)).cards[id], old, "with the schedule it had before");
  // a new card's rating undone: it is new again, and today's new count gives it back
  const id2 = await p.evaluate(() => { const c = CARDS.find(c => !ST.cards[c.id] && pool().includes(c)); queue = queue.filter(x => x.id !== c.id); queue.unshift(cur); cur = c; flipped = false; render(); return c.id; });
  await p.click("#show"); await p.click('[data-r="3"]');
  assert.ok((await saved(p)).cards[id2]);
  await p.click("#undo").catch(() => p.keyboard.press("u"));
  assert.equal((await saved(p)).cards[id2], undefined);
  await ctx.close();
});

test("Today lists the cards rated Again or Hard today, Again first", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { const [a, b, c] = CARDS; ST.cards[a.id] = { r: 2, t: Date.now(), due: Date.now() + 9e7, ivl: 1, ease: 2.3, reps: 1 }; ST.cards[b.id] = { r: 1, t: Date.now(), due: Date.now() + 6e4, ivl: 0, ease: 2.3, reps: 1 };
    ST.cards[c.id] = { r: 4, t: Date.now(), due: Date.now() + 9e8, ivl: 6, ease: 2.6, reps: 2 }; save(); });
  await p.click("#m-today");
  const text = await p.textContent("#stage");
  assert.match(text, /Again[\s\S]*Hard/, "Again before Hard");
  assert.equal(await p.locator("#stage details").count(), 2, "an Easy card is not listed");
  await ctx.close();
});

test("JITL decks: a deck file is imported, a wrong file is refused, and Remove asks first", async () => {
  const { ctx, p } = await open();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "jitl-")), good = path.join(dir, "deck.json"), bad = path.join(dir, "bad.json");
  fs.writeFileSync(good, JSON.stringify({ format: "jitl-anki-1", decks: [{ name: "JITL test", day: 5, cards: [{ q: "Test question one?", a: "Answer one" }, { q: "Test question two?", a: "Answer two" }] }] }));
  fs.writeFileSync(bad, JSON.stringify({ hello: "world" }));
  await p.setInputFiles("#deck-file", good);
  await p.waitForFunction(() => /2<\/b> cards from 1 JITL decks/.test(document.getElementById("deckinfo").innerHTML));
  let alerted = "";
  p.on("dialog", d => { alerted = d.message(); d.type() === "confirm" ? d.dismiss() : d.accept(); });
  await p.setInputFiles("#deck-file", bad);
  await p.waitForFunction(() => true); await p.waitForTimeout(300);
  assert.match(alerted, /Couldn't import the decks: Not a JITL deck file/);
  assert.match(await p.innerHTML("#deckinfo"), /2<\/b> cards/, "the decks already on the device are kept");
  await p.evaluate(() => document.getElementById("deck-rm").click());
  assert.match(alerted, /Remove the imported JITL decks/);
  assert.match(await p.innerHTML("#deckinfo"), /2<\/b> cards/, "cancelled: still there");
  p.removeAllListeners("dialog"); p.on("dialog", d => d.accept());
  await p.evaluate(() => document.getElementById("deck-rm").click());
  assert.match(await p.textContent("#deckinfo"), /No JITL decks on this device yet\./);
  fs.rmSync(dir, { recursive: true, force: true });
  await ctx.close();
});

test("reset asks first; export saves the deck's progress as a file", async () => {
  const { ctx, p } = await open();
  await p.evaluate(() => { ST.cards = { x: { r: 3, t: Date.now() } }; save(); });
  await p.evaluate(() => document.getElementById("reset").click());
  assert.equal(await p.isHidden("#confirm"), false);
  assert.equal(Object.keys((await saved(p)).cards).length, 1);
  await p.evaluate(() => document.getElementById("reset-yes").click());
  assert.equal(Object.keys((await saved(p)).cards).length, 0);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.evaluate(() => document.getElementById("export").click())]);
  assert.match(dl.suggestedFilename(), /^ccna-anki-progress-\d{4}-\d{2}-\d{2}\.json$/);
  await ctx.close();
});
