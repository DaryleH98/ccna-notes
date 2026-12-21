// Starts the https test server and an emulated iPhone. Collects console errors, page errors and failed requests.
const { chromium, devices } = require("playwright");
const { start } = require("./server");
async function setup() {
  const server = await start();
  const browser = await chromium.launch({ args: ["--ignore-certificate-errors"] });
  const problems = [];
  async function phone(opts = {}) {
    const ctx = await browser.newContext({ ...devices["iPhone 13"], ignoreHTTPSErrors: true, acceptDownloads: true, ...opts });
    ctx.on("page", watch);
    return ctx;
  }
  function watch(p) {
    p.on("pageerror", e => problems.push(`${p.url()}: ${e.message}`));
    p.on("console", m => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)/.test(m.text())) problems.push(`${p.url()}: console: ${m.text()}`); });
    p.on("requestfailed", r => { const u = r.url(); if (!/fonts\.(googleapis|gstatic)/.test(u) && !/net::ERR_ABORTED/.test(r.failure()?.errorText || "")) problems.push(`request failed: ${u} ${r.failure()?.errorText}`); });
    p.on("response", r => { if (r.status() >= 400 && r.url().startsWith(server.url)) problems.push(`${r.status()} ${r.url()}`); });
  }
  // the page's horizontal overflow in CSS pixels (0 = nothing wider than the screen)
  const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  return { server, browser, phone, problems, url: server.url, overflow, async close() { await browser.close(); await server.close(); } };
}
module.exports = { setup };
