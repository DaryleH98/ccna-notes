#!/bin/sh
# Coverage of the site's own scripts: the unit tests (Node's V8 coverage) and the Chromium e2e tests (page coverage),
# merged. Blocks (every function and branch V8 tracks) is the measure that counts; lines flatter long one line handlers.
set -e
D=$(mktemp -d)
NODE_V8_COVERAGE="$D/unit" npm run -s test:unit > "$D/unit.txt" 2>&1 || { cat "$D/unit.txt"; exit 1; }
COVERAGE="$D/e2e" npm run -s test:e2e > "$D/e2e.txt" 2>&1 || { cat "$D/e2e.txt"; exit 1; }
node tools/coverage-report.js "$D/unit" "$D/e2e"
rm -rf "$D"
