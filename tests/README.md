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
- `tests/unit/coach.test.js`: the study path and practice exams: question bank in sync and valid, 25/25/20/20/10
  weighting, no repeats between mocks, Choose 2 scoring, the 85%/75% readiness gate, the exam clock (including an
  app killed mid exam), the Today planner (and that it never says you are behind), and that every page matches
  what the tools produce.
- `tests/e2e/path-exam.test.js`: Today, skim days and ★ markers, and full practice exams on an iPhone.
- `tests/e2e/desktop.test.js`: the same apps on a laptop screen with mouse and keyboard.
- `tests/e2e/`: the three apps on an emulated iPhone 13, served over https at `/ccna-notes/` like GitHub Pages:
  every page in light and dark mode, quizzes, saving, export and import, the course day surviving lost storage,
  offline use, and a sweep that renders every card and completes every drill.

After changing content, rebuild, or phones keep the old copy (the tests fail until you do):

```
npm run build        # study path markers, question bank, version stamps
```

Only Chromium runs here. Safari specific behaviour is covered where it is known (date parsing); test on the
iPhone itself before relying on a change.
