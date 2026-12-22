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
- `tests/unit/subnetwork.test.js`: the "Show the math" engine: checked against Python's `ipaddress` for every prefix,
  brute force for host and subnet counts, every subnet flashcard's own answer, 4,000 speed trainer questions, the
  subnet chart highlight for /9 to /32, the powers of 2 ladder, and the formulas.
- `tests/e2e/subnet-math.test.js`: the math under subnet flashcards and in the speed trainer, on an iPhone, offline too.
- `tests/e2e/path-exam.test.js`: Today, skim days and ★ markers, and full practice exams on an iPhone.
- `tests/e2e/desktop.test.js`: the same apps on a laptop screen with mouse and keyboard.
- `tests/e2e/`: the three apps on an emulated iPhone 13, served over https at `/ccna-notes/` like GitHub Pages:
  every page in light and dark mode, quizzes, saving, export and import, the course day surviving lost storage,
  offline use, and a sweep that renders every card and completes every drill.

After changing content, rebuild, or phones keep the old copy (the tests fail until you do):

```
npm run build        # study path markers, question bank, version stamps
```

## Browsers

The end to end suite runs in any of these (`BROWSER=...`, default `chromium`):

| Browser | Command | Why |
|---|---|---|
| Chromium | `npm run test:e2e` | the engine of Chrome, Edge and Brave on a PC |
| Chrome | `npm run test:e2e:chrome` | the real browser, if installed |
| Edge | `npm run test:e2e:msedge` | the real browser, if installed |
| Brave | `npm run test:e2e:brave` | the real browser (`BRAVE_PATH` if not in /usr/bin) |
| WebKit | `npm run test:e2e:webkit` | Safari's engine. On an iPhone every browser, Chrome, Brave and Edge included, uses it |

Real Safari runs through Apple's safaridriver, on a Mac only: `sudo safaridriver --enable`, then
`npm run test:safari` (`SAFARI_SIMULATOR=1` drives Safari in an iPhone simulator instead).

GitHub runs all of it on every push to main (`.github/workflows/tests.yml`): unit tests, the end to end suite in
the five browsers above, and Safari on a Mac and in an iPhone simulator. A failing test shows as an annotation
on the run's page.
