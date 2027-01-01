#!/bin/bash
# Is the current commit on the site? Waits for GitHub's pages build of HEAD. Exit 0 and "LIVE" only when it was published.
# Green tests say nothing about this: on Jan 1, 2027 all of them passed while the pages build failed.
cd "$(dirname "$0")/.." || exit 2
H=$(git rev-parse HEAD)
for _ in $(seq 1 60); do
  r=$(gh api "repos/DaryleH98/ccna-notes/actions/runs?head_sha=$H" --jq '[.workflow_runs[]|select(.name=="pages build and deployment")][0]|"\(.status) \(.conclusion) \(.id)"' 2>/dev/null)
  case "$r" in
    "completed success "*) echo "LIVE ${H:0:7}"; exit 0 ;;
    completed*) echo "NOT LIVE ${H:0:7}: $r. Read its annotations; a timeout on GitHub's side is fixed by publishing again."; exit 1 ;;
  esac
  sleep 10
done
echo "NOT LIVE ${H:0:7}: still waiting after 10 minutes ($r)"; exit 1
