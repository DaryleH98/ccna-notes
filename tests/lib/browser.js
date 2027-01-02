// Starts the https test server and an emulated iPhone. Collects console errors, page errors and failed requests.
// BROWSER picks the browser (default chromium):
//   chromium   Playwright's Chromium
//   chrome     Google Chrome (installed)          msedge   Microsoft Edge (installed)
//   brave      Brave (installed; BRAVE_PATH, default /usr/bin/brave-browser)
//   webkit     Playwright's WebKit: Safari's engine, which every browser on an iPhone uses
const pw = require("playwright");
const { devices } = pw;
const { start } = require("./server");
const BROWSERS = {
  chromium: { type: "chromium", launch: {} },
  chrome: { type: "chromium", launch: { channel: "chrome" } },
  msedge: { type: "chromium", launch: { channel: "msedge" } },
  edge: { type: "chromium", launch: { channel: "msedge" } },
  brave: { type: "chromium", launch: { executablePath: process.env.BRAVE_PATH || "/usr/bin/brave-browser" } },
  webkit: { type: "webkit", launch: {} }
};
const NAME = (process.env.BROWSER || "chromium").toLowerCase();
if (!BROWSERS[NAME]) throw new Error(`BROWSER=${NAME}: use one of ${Object.keys(BROWSERS).join(", ")}`);
const B = BROWSERS[NAME];
async function setup() {
  const server = await start();
  const browser = await pw[B.type].launch({ ...B.launch, ...(B.type === "chromium" ? { args: ["--ignore-certificate-errors"] } : {}) });
  // every page a test opens accepts the test server's own certificate: a test that opened its page without this passed in
  // Chromium (told so at launch) and failed in WebKit on GitHub
  const newContext = browser.newContext.bind(browser); browser.newContext = o => newContext({ ignoreHTTPSErrors: true, ...o });
  const problems = [];
  // COVERAGE=<dir> (Chromium only): every page records which of the app's code ran, written as V8 coverage on close
  const COV = B.type === "chromium" && process.env.COVERAGE, covPages = new Set();
  async function dump(p) {
    if (!covPages.delete(p) || p.isClosed()) return;
    try { const r = await p.coverage.stopJSCoverage(); require("fs").writeFileSync(require("path").join(COV, `e2e-${process.pid}-${Date.now()}-${Math.random().toString(36).slice(2)}.json`), JSON.stringify({ result: r.filter(x => x.url.startsWith(server.url)) })); } catch (e) { /* a page already gone */ }
  }
  async function phone(opts = {}) {
    server.setDown(false); server.setEdit(null);   // a test that failed while "offline" must not take the next test down with it
    const ctx = await browser.newContext({ ...devices["iPhone 13"], ignoreHTTPSErrors: true, acceptDownloads: true, ...opts });
    ctx.on("page", watch);
    if (COV) {
      require("fs").mkdirSync(COV, { recursive: true });
      const np = ctx.newPage.bind(ctx), cl = ctx.close.bind(ctx);
      // a page closed on its own (not with its context) writes its coverage first, or it would be lost
      ctx.newPage = async () => { const p = await np(); await p.coverage.startJSCoverage({ resetOnNavigation: false }); covPages.add(p); const pc = p.close.bind(p); p.close = async (...a) => { await dump(p); return pc(...a); }; return p; };
      ctx.close = async (...a) => { for (const p of ctx.pages()) await dump(p); return cl(...a); };
    }
    return ctx;
  }
  function watch(p) {
    // the browser's own pages (Edge's download panel, chrome:// pages) are not the app: their errors are not ours
    const own = u => /^(edge|chrome|about):/.test(u || "");
    // WebKit cannot be told to trust the test certificate for service worker scripts (pages load fine); the live site
    // has a real certificate, so these refusals are the test setup, not the app
    const swCert = t => B.type === "webkit" && /sw\.js/.test(t || "");
    p.on("pageerror", e => { if (!own(p.url()) && !swCert(e.message)) problems.push(`${p.url()}: ${e.message}`); });
    p.on("console", m => { if (m.type() === "error" && !own(p.url()) && !swCert(m.text()) && !/fonts\.(googleapis|gstatic)/.test(m.text())) problems.push(`${p.url()}: console: ${m.text()}`); });
    p.on("requestfailed", r => { const u = r.url(); if (!own(u) && !own(p.url()) && !swCert(u) && !/fonts\.(googleapis|gstatic)/.test(u) && !/net::ERR_ABORTED/.test(r.failure()?.errorText || "")) problems.push(`request failed: ${u} ${r.failure()?.errorText}`); });
    p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(server.url)) problems.push(`${r.status()} ${r.url()}`); });
  }
  // the page's horizontal overflow in CSS pixels (0 = nothing wider than the screen)
  const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  // offline: the server stops answering, so the app must open from its own offline copy. This is real network failure,
  // which works the same in every browser (Playwright's simulated offline mode does not reach WebKit's service worker).
  const offline = v => server.setDown(v), publish = f => server.setEdit(f);
  return { server, browser, phone, problems, url: server.url, overflow, publish, offline, name: NAME, engine: B.type, async close() { for (const p of [...covPages]) await dump(p); await browser.close(); await server.close(); } };
}
module.exports = { setup };
