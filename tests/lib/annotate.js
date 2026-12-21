// Turns failed tests in a TAP file into GitHub annotations (::error lines), so a failure shows on the run's page.
// Usage: node tests/lib/annotate.js results.tap "label"
const fs = require("fs");
const [file, label = "tests"] = process.argv.slice(2);
if (!fs.existsSync(file)) process.exit(0);
const lines = fs.readFileSync(file, "utf8").split("\n");
for (let i = 0; i < lines.length; i++) {
  const m = lines[i].match(/^\s*not ok \d+ - (.*)$/); if (!m) continue;
  const detail = [];
  for (let j = i + 1; j < lines.length && j < i + 40 && !/^\s*(not )?ok \d+/.test(lines[j]); j++) {
    const t = lines[j].trim(); if (/^(error:|\+|-|'|actual|expected|at |message)/.test(t) && !/^at /.test(t)) detail.push(t);
  }
  const msg = (detail.join(" | ") || "failed").replace(/%/g, "%25").replace(/\r?\n/g, "%0A").slice(0, 900);
  console.log(`::error title=${label}: ${m[1].replace(/[:,]/g, " ").slice(0, 120)}::${msg}`);
}
