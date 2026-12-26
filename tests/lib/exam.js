// Answer the practice exam question on screen through the page, whatever its format: multiple choice (picks), drag and drop
// (the lists), ordering (taps), a simlet (a pick per question) or a lab (typed in the terminal). right: correctly, or not.
// Returns the format and how many marks the question is worth (a simlet's questions are one mark each).
const assert = require("node:assert/strict");
async function answerOne(p, right) {
  const { q } = await p.evaluate(() => ({ q: BY_ID[EX.current.items[EX.current.idx].id] }));
  const type = q.type || "mc";
  if (type === "mc") {
    const pick = right ? q.a : [[...q.o.keys()].find(i => !q.a.includes(i)), ...(q.a.length > 1 ? q.a.slice(1) : [])];
    for (const oi of pick) await p.click(`[data-oi="${oi}"]`);
  } else if (type === "match") {
    for (let i = 0; i < q.pairs.length; i++) await p.selectOption(`[data-mi="${i}"]`, String(right ? i : q.pairs.length - 1 - i));   // wrong: the list reversed
  } else if (type === "order") {
    for (const j of q.steps.map((_, i) => right ? i : q.steps.length - 1 - i)) await p.click(`[data-st="${j}"]`);
  } else if (type === "simlet") {
    for (let si = 0; si < q.subs.length; si++) { const s = q.subs[si], oi = right ? s.a[0] : [...s.o.keys()].find(i => !s.a.includes(i)); await p.click(`[data-si="${si}"][data-so="${oi}"]`); }
  } else if (type === "lab") {
    // a ticket with several devices: press the device button, then type that device's line
    for (const l of right ? q.sol : q.bad) { if (Array.isArray(l)) await p.click(`[data-dev="${l[0]}"]`); await p.fill("#termin", Array.isArray(l) ? l[1] : l); await p.press("#termin", "Enter"); }
  }
  assert.equal(await p.locator("#nextq").isDisabled(), false, `${q.id} is answered, so Next is enabled`);
  await p.click("#nextq");
  return { type, worth: type === "simlet" ? q.subs.length : 1 };
}
module.exports = { answerOne };
