// End to end: a damaged saved record (a bad restore, a half written file) never stops an app from opening.
const test = require("node:test"), assert = require("node:assert/strict");
const { setup } = require("../lib/browser");
let env;
test.before(async () => { env = await setup(); });
test.after(async () => { await env.close(); });
const BAD = ["not json", "[]", "null", "123", '{"history":"x","cards":null,"items":null,"t":null}', '{"history":[null],"t":{"rid":null},"used":{"rid":5}}'];
const KEYS = ["ccna_anki_v1", "ccna_cli_v1", "ccna_exam_v1", "ccna_misses_v1"];

for (const [name, path, ready] of [["home", "", "#today .step"], ["Anki", "anki/", "#stage"], ["CLI lab", "cli-lab/", "#stage"], ["exams", "exam.html", "[data-start]"], ["misses drill", "misses.html", "#misses section"]])
  test(`${name} opens with damaged saved data`, async () => {
    for (const v of BAD) {
      const ctx = await env.phone(), p = await ctx.newPage(), errs = []; p.on("pageerror", e => errs.push(e.message));
      await p.addInitScript(([ks, x]) => { if (!sessionStorage.done) { sessionStorage.done = 1; for (const k of ks) localStorage.setItem(k, x); } }, [KEYS, v]);
      await p.goto(env.url + path); await p.waitForSelector(ready, { timeout: 8000 }); assert.deepEqual(errs, [], `${name} with ${v}`);
      await ctx.close(); env.problems.splice(0);
    }
  });
