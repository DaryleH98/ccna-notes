# Tests

```
npm install          # Playwright, for the browser tests
npx playwright install chromium
npm test             # unit tests, then the browser tests
```

Needs Node 22 or newer and Python 3 (the subnet maths is checked against Python's `ipaddress`).

- `tests/unit/static.test.js`: links and #anchors, the offline cache lists, `?v=` version stamps, manifests and
  icons, every day page (number, pager, footer, quiz data), the Day 13 subnet chart, README credit.
- `tests/unit/data.test.js`: the 1,002 Anki cards and 601 CLI drills are complete; exam topic tags; glossary;
  the apps' day list matches the notes.
- `tests/unit/logic.test.js`: scheduler, new card limit (also under Safari's date parsing), course tracker, streak,
  saving and recovery, Cram, topic filter, Back button, acronyms, the IOS command matcher, subnet maths and
  5,000 speed trainer questions checked against Python.
- `tests/e2e/`: the three apps on an emulated iPhone 13, served over https at `/ccna-notes/` like GitHub Pages:
  every page in light and dark mode, quizzes, saving, export and import, the course day surviving lost storage,
  offline use, and a sweep that renders every card and completes every drill.

After changing any file in `anki/` or `cli-lab/`, run `npm run stamp`, or phones keep the old copy
(the static tests fail until you do).

Only Chromium runs here. Safari specific behaviour is covered where it is known (date parsing); test on the
iPhone itself before relying on a change.
