// Runs the apps' browser scripts in a Node vm, with small stand ins for the browser APIs they touch,
// so their functions can be unit tested exactly as shipped (no copies, no build step).
const vm = require("vm"), fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "..", "..");
function memStorage() {
  const m = new Map();
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), clear: () => m.clear(), key: i => [...m.keys()][i] ?? null, get length() { return m.size; } };
}
// safariDates: make Date parse only the formats Safari accepts, to catch code that relies on Chrome's looser parsing
function load(app, files, { safariDates = false, pathname } = {}) {
  const ctx = {
    console, setTimeout, clearTimeout, URL, Blob: class {}, alert: () => {}, confirm: () => true,
    localStorage: memStorage(), sessionStorage: memStorage(),
    navigator: {}, location: { protocol: "http:", pathname: pathname || `/ccna-notes/${app}/`, href: `http://localhost/ccna-notes/${app}/`, reload() {} },
    document: { cookie: "", referrer: "", getElementById: () => null, createElement: () => ({ setAttribute() {}, style: {} }), body: { appendChild() {} }, addEventListener() {} },
    history: { length: 1, back() {} }, window: {},
  };
  if (safariDates) {
    const RealDate = Date;
    const iso = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:\d{2})?)?$/;
    ctx.Date = class extends RealDate {
      constructor(...a) { if (a.length === 1 && typeof a[0] === "string" && !iso.test(a[0]) && !/^[A-Z][a-z]{2} /.test(a[0])) super(NaN); else super(...a); }
      static now() { return RealDate.now(); }
    };
  }
  ctx.window = ctx; ctx.self = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(ROOT, app, f), "utf8"), ctx, { filename: `${app}/${f}` });
  ctx.get = name => vm.runInContext(name, ctx);
  ctx.run = code => vm.runInContext(code, ctx);
  return ctx;
}
const ANKI = ["core.js", "objectives.js", "notes.js", "glossary.js", "diag.js", "cards.js"];
const CLI = ["core.js", "objectives.js", "notes.js", "glossary.js", "match.js", "help.js", "ios.js", "netmath.js", "explain.js", "routes.js", "trainer.js", "refs.js", "drills.js", "which.js"];
module.exports = { load, ANKI, CLI, ROOT };
