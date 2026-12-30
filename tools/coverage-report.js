// Line coverage of the site's own scripts from raw V8 coverage files (Node's NODE_V8_COVERAGE, or Playwright's
// page.coverage dumps in the same format). A line counts if it has code; it is covered if any run executed a
// character of it. Runs are merged: covered anywhere counts.
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..");
const dirs = process.argv.slice(2);
const norm = u => {
  let p = u.replace(/^file:\/\//, "").replace(/^https?:\/\/[^/]+\/ccna-notes\//, "/").replace(/\?.*$/, "");
  p = p.replace(/^\/tmp\/ccna-tools-[^/]+\//, "/").replace(ROOT + "/", "/");
  p = p.replace(/^(\.\/)+/, "").replace(/\/\.\//g, "/");   // ./cli-lab/devsim.js is cli-lab/devsim.js
  if (!p.startsWith("/")) p = "/" + p;
  return p.slice(1);
};
// a file byte identical to its anki/ twin counts as that file (one copy, covered from either page)
const canon = f => { const m = f.match(/^cli-lab\/(.*)$/); if (m && fs.existsSync(path.join(ROOT, "anki", m[1])) && fs.readFileSync(path.join(ROOT, f), "utf8") === fs.readFileSync(path.join(ROOT, "anki", m[1]), "utf8")) return "anki/" + m[1]; return f; };
const want = f => /\.js$/.test(f) && !/^(tests|node_modules|tools)\//.test(f) && fs.existsSync(path.join(ROOT, f));
const cov = {};   // file -> Uint8Array of covered bytes (1 = ran), plus a set of known bytes
for (const d of dirs) for (const f of fs.readdirSync(d)) {
  let j; try { j = JSON.parse(fs.readFileSync(path.join(d, f), "utf8")); } catch (e) { continue; }
  for (const s of (j.result || j)) {
    // a temporary copy of the repo (a build test's) may have been edited: its offsets need not match, so it is not counted
    if (/^file:\/\/\/tmp\//.test(s.url || "")) continue;
    let file = norm(s.url || ""); if (!want(file)) continue; file = canon(file);
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    const c = cov[file] || (cov[file] = { src, ran: new Uint8Array(src.length), blocks: new Map() });
    if (s.source && s.source.length !== src.length) continue;   // a different version of the file: skip
    // the innermost range decides each byte: apply ranges from outer to inner
    const counts = new Int32Array(src.length).fill(-1);
    const ranges = s.functions.flatMap(fn => fn.ranges).sort((a, b) => (b.endOffset - b.startOffset) - (a.endOffset - a.startOffset));
    for (const r of ranges) counts.fill(r.count, r.startOffset, Math.min(r.endOffset, src.length));
    for (let i = 0; i < src.length; i++) if (counts[i] > 0) c.ran[i] = 1;
    // blocks: every function and branch V8 tracks. V8 reports a nested range only where its count differs from the
    // range around it, so a block absent from a run ran as often as its parent there: each run is kept, and a block's
    // count in a run is read from the innermost range that run reported (below, once every block is known)
    for (const fn of s.functions) for (const r of fn.ranges) { const k = r.startOffset + "-" + r.endOffset; if (!c.blocks.has(k)) c.blocks.set(k, 0); }
    (c.runs = c.runs || []).push(counts);
  }
}
for (const c of Object.values(cov)) {
  for (const k of c.blocks.keys()) { const at = +k.split("-")[0]; if (c.runs.some(r => r[at] > 0)) c.blocks.set(k, 1); }
  delete c.runs;
}
const rows = [];
let T = 0, C = 0, BT = 0, BH = 0;
for (const [file, c] of Object.entries(cov)) {
  let pos = 0, total = 0, hit = 0; const miss = [];
  const lines = c.src.split("\n");
  lines.forEach((l, n) => {
    const code = l.replace(/\/\/.*$/, "").trim();
    if (code && !/^[})\];,]*$/.test(code) && !/^\/?\*/.test(code)) {
      total++;
      let ok = false; for (let i = pos; i < pos + l.length; i++) if (c.ran[i] && !/\s/.test(c.src[i])) { ok = true; break; }
      if (ok) hit++; else miss.push(n + 1);
    }
    pos += l.length + 1;
  });
  const bt = c.blocks.size, bh = [...c.blocks.values()].filter(v => v > 0).length; BT += bt; BH += bh;
  c.missBlocks = [...c.blocks].filter(([, v]) => !v).map(([k]) => k);
  T += total; C += hit; rows.push([file, total, hit, miss, bt, bh]);
}
rows.sort((a, b) => (a[2] / a[1]) - (b[2] / b[1]));
rows.sort((a, b) => (a[5] / a[4]) - (b[5] / b[4]));
for (const [f, t, h, m, bt, bh] of rows) console.log("lines", ((100 * h / t).toFixed(1) + "%").padStart(7), " blocks", ((100 * bh / (bt || 1)).toFixed(1) + "%").padStart(7), String(bt - bh).padStart(5), "blocks missed ", f);
console.log("TOTAL lines", (100 * C / T).toFixed(1) + "%", C + "/" + T, " blocks", (100 * BH / BT).toFixed(1) + "%", BH + "/" + BT);
const all = fs.readdirSync(ROOT).filter(f => f.endsWith(".js")).concat(...["anki", "cli-lab"].map(d => fs.readdirSync(path.join(ROOT, d)).filter(f => f.endsWith(".js")).map(f => d + "/" + f))).map(canon);
console.log("never loaded:", [...new Set(all)].filter(f => !cov[f]).join(", ") || "none");
if (process.env.MISSB) { const c = cov[process.env.MISSB]; for (const k of c.missBlocks) { const [a, b] = k.split("-").map(Number); const line = c.src.slice(0, a).split("\n").length; console.log(line + ": " + c.src.slice(a, Math.min(b, a + 110)).replace(/\s+/g, " ")); } }
if (process.env.MISS) { const r = rows.find(x => x[0] === process.env.MISS); console.log(r[3].join(",")); }
