# CCNA study app: the source of truth

This file says how the project works and what it has learned. When it disagrees with the code, one of them is wrong: find out which and
fix it in the same change. tests/unit/claude-md.test.js fails when a file, script or function named here does not exist.

**Priorities**: the Anki cards, the day notes and the CLI lab come first, then the exams, the misses drill and the home page.

Contents: 1 Map of the project · 2 The owner's screens · 3 How we work · 4 Before calling anything done · 5 Lessons

## 1. Map of the project

| Part | Edit this | Generated from it (never edit) |
|---|---|---|
| Anki | anki/cards.js, anki/memorize.js (Must memorize), anki/hints.js, anki/app.js | |
| Day notes | the 68 day pages (day-01 to day-68), notes-ac.js (dotted words) | on each page: skim boxes, stars and the wide layout, from tools/study-path.js |
| Packet Tracer checklists | pt-labs.js (one row a lab; Finished adds a run to the day's lab tracker) | |
| CLI lab | cli-lab/drills.js, cli-lab/devsim.js (the device), cli-lab/ios.js (the command line), cli-lab/app.js | cli-lab/topologies.js, from tools/topos.js and tools/labnets.js |
| Device examples | tools/examples-src.js, tools/iostables.js | anki/examples.js, anki/iostables.js and their CLI lab copies |
| Exams | exam.js, scenario-bank.js, format-bank.js, exam-lab.js, tools/v2-questions.js | exam.html, exam-bank.js |
| Misses drill | misses.js, misses-bank.js, misses.html | |
| Home page | today.js, coach.js (study path, planner, exam rules) | the Today panel in index.html |

- Shared by both study apps and identical in anki/ and cli-lab/: core.js, style.css, glossary.js, objectives.js, modes.js, examples.js,
  subnetwork.js, iostables.js, notes.js. Edit the copy in anki/, then copy it over (examples and iostables are written by the build).
- `npm run -s build` writes every generated file and stamps the versions that make phones fetch new copies.
- Files under anki/ and cli-lab/ are mostly CRLF. Edit them with a tool that keeps line endings.
- Progress lives only on the device (localStorage) and in the Backup file. There is no server.
- The site is GitHub Pages, from main: https://daryleh98.github.io/ccna-notes/

## 2. The owner's screens

Look at every change at these sizes first. All sizes are CSS pixels; the page size is what is left after the browser's bars.

| Screen | Full size | Page size |
|---|---|---|
| iPhone 13 Pro Max, upright (Safari, dark mode) | 428 x 926 | 428 x 746 |
| iPhone 13 Pro Max, sideways | 926 x 428 | 926 x 428 |
| Windows PC, Edge: Dell U2421HE and ASUS VG246 | 1920 x 1080 | 1897 x 950 |
| Windows PC, Edge: VG245, standing upright | 1080 x 1920 | 1080 x 1780 |
| The PC zoomed out to 75% | | about 2530 wide |
| Smallest phone supported (not the owner's) | 390 x 844 | 390 x 844 |

The edges tests open every page, card and drill at 390, 428 and 926 (phones), and 1920 and 1080 (PC). A width tells nothing about what fits on the
first screen: use the page height above for that.

## 3. How we work

- **Nothing reaches main until all three pass**: `npm run -s test:unit`, `npm run -s test:e2e`, `BROWSER=msedge npm run -s test:e2e`.
  Build first, and never edit files while a suite is running.
- Run e2e files one at a time (`--test-concurrency=1`). Chromium and Edge can go side by side, and so can halves of one browser's files:
  each picks its own port. Passing the same file twice ran it in parallel and stalled the run.
- **A push is finished when GitHub says so.** Run `bash tools/live.sh` until it prints LIVE, then wait for the Tests run and read it:
  `gh api "repos/DaryleH98/ccna-notes/actions/workflows/tests.yml/runs?per_page=3" --jq '.workflow_runs[]|[.head_sha[0:7],.status,.conclusion]|@tsv'`.
  It runs the unit tests and five browsers: Chromium, Chrome, Edge, Brave and WebKit.
- Keep the credit to the original author. Write original study material only, never copy a third party question bank.
- Content follows CCNA 200-301 v2.0. Mark anything outside it as background.
- **The owner has studied Days 1 to 33** (January 2, 2027). The side by side audit of all 68 days was finished that day. A
  correction on a studied day is reported as "you may have learned this wrong: old, new". A card's wording changes, its id never does.
- **Finished work is published without asking** (the owner's standing rule, January 2, 2027: no pull requests to open, review or merge by hand).
  When work the owner asked for is finished and every test passes, merge it into main and push. Then confirm `tools/live.sh` prints LIVE and
  GitHub's tests pass, and say in a few lines what changed. Stop and ask first only if:
  - a test fails, or one would have to be loosened or removed
  - a merge conflict cannot be resolved safely
  - it would delete saved progress or study content
  - a CCNA fact is not certain
  - the owner said "show me first"
- If GitHub's tests fail after publishing, revert that change and say so. **Never force push.**
- `npm run coverage` measures the site's scripts (unit and Chromium e2e merged): a change must not lower it (95.3% of blocks, 98.5% of
  lines on January 1, 2027; the target is close to 100% of blocks). Lines alone flatter this code, whose handlers are long single
  lines. Service workers (sw.js) are not measured.

## 4. Before calling anything done

Each lesson below is one of these rules failing in a new place, so go through all of them, not only the one that looks
relevant. Most mistakes in this project were a lesson already written down, repeated somewhere its guard did not reach.

1. Check the checker. Run a new check on the old version (or plant the fault) and see it fail before trusting it
   passing. Print a tally of what it examined: zero findings from zero matches proves nothing. Try its patterns on a
   case that must not match (`SPAN` is not an `A` element; `...` is not a doubled full stop). Before fixing what a
   checker flags, look at it: a screenshot tells a real fault from a misread color or a box that scrolls.
2. Look at what the learner sees, in every state. Screenshots on a phone and a computer, light and dark, after each
   action (a pick, an answer, an empty and a full record). Measure against the containing box, not the screen.
3. Every case, both ends. A link from both devices; a schedule on the same day, the next day, after a later miss; a
   feature when it fails and when it recovers.
4. Real output can teach the wrong thing or give the answer away. Outputs that describe one fact must agree; a stand
   in is not a model; an exhibit is read the way the learner reads it, asking what it already tells them.
5. Search before you write. Fix the mechanism that exists instead of adding a second one.
6. Keep the old version within reach when proving a fix. Copy the changed files aside; `git stash` takes untracked
   files and the new tests with it, which once left nothing to run.
7. Content is checked against the official v2.0 exam topics (learningcontent.cisco.com, 200-301 v2.0 PDF): tag it
   with objOf, keep dropped material out of the exams, and mark it as background where it is shown.
8. Write for someone meeting the topic for the first time. Every value an example uses (an address, prefix, mask, MAC,
   group number) comes from its card or is explained in its note ("Where the values come from"), and the example uses
   the card's own values where the card gives them. A learner should never have to ask where a number came from.
9. Write tight. Define every term at its first use. State the fact that decides the answer (whose BPDU won, not "a
   segment it connects to"). Name the exception instead of hedging ("usually", "in practice"). Test each rule in reverse:
   "no hub means alternate" does not make "a hub means backup". This applies to cards, notes, traps and replies alike.
10. Prove it on the screen. For each terminal example ask: from this screen alone, could a beginner conclude what the note
    says? Show the state before and after a change, every device the note names, and that an ACL is applied, not only
    written; explain or remove anything nobody typed. Then record the reading: node tools/reviewed.js examples.

When a mistake repeats, add the new case to its lesson and make the guard more general: a repeat means it was too narrow.

## 5. Lessons

Each came from a real mistake. Keep one to a few lines: what went wrong, the rule, the guard. The full stories are in this file's git
history (before January 2, 2027).

### Anki cards, examples and questions
- Loose wording teaches a loose fact: define each term, state the deciding fact, try the rule in reverse. Guard:
  tests/unit/anki-tight.test.js. Every abbreviation on an exam card is in the glossary
  (tests/unit/defined-terms.test.js). NOT BUILT: a scan for undefined words that are not abbreviations. The tightening pass has covered Days 20 to 22 and 26 to 28.
  A separate exam trap box was put off by the owner; do not build it unless asked.
- A note claims only what its output shows, on the device it names, with the state before and after. For a backup, show the failure.
  Guard: tests/unit/examples-explicit.test.js keeps a fingerprint of each example and drill as read (tools/reviewed.js).
- An example answers its own card, with the card's values. Every value comes from the card or is explained in the note. Same guard.
- A show that prints nothing proves nothing: the build fails on empty output unless marked `expectEmpty`. It also fails on the
  simulator's "does not model" placeholder, which once let a typo through.
- Real output can give the answer away. Read an exhibit as the learner does. Guard: tests/unit/misses-bank.test.js.
- The topic tagger reads the question, not its wrong options, and no rule may match part of a longer word ("ping" in "snooping").
  Guard: tests/unit/v2-scope.test.js. Exam weights: 25/25/20/20/10.
- A drill's id comes from its screen and question, a card's from its question: set the old id when either changes, or the learner's
  history is lost. Guard: tests/unit/anki-cards-guard.test.js also fails on a card missing from card-ids.json.
- **Plain text keeps the meaning**: `plainText` dropped <sup>, so 2⁸ became 28 in the prompt copied for Claude. It writes 2^8.
  Guard: tests/unit/logic.test.js.

### Day notes
- A comment in a command block goes on its own line above the command, so a phone never hides it. Guard: notes-comments.test.js.
- Only a table may run past the edge (`.tl`); on a computer long code lines get class="wl". Four columns of commands do not fit a phone: stack
  them (`table.byos`). notes-ac.js turns a wide table into a card per row.
- A table and its notes stay in one column: WebKit split one in two. Guard: anki-looks.test.js, every row name in the first column.
- exam.html and the day pages' styles are generated: edit tools/study-path.js, then look for the fix in the built page.
- Corrected facts are pinned in notes-facts.test.js: add a row for each new one.
- A test can pin a wrong fact: one required a NAT line IOS never prints. Check the fact against Cisco, not against the test.
- **Do each lab from devices fresh out of the box, in order.** Day 2 waited for green links on router ports nobody had turned on, and named 100 m
  for 10GBASE-T without the cable it needs (Cat 6a). A lab step added later takes the next free data-task number, so saved ticks stay with
  their steps. Guard: tests/unit/cable-facts.test.js.
- **A day must not disagree with itself.** Day 33 called a route "not allowed" while its own example showed IOS taking it; Day 8 said IOS refuses
  /24 while the simulator took it. Read one day's claims on a subject side by side with `node tests/lib/day-text.js 34 "access-list"`. A new claim that
  IOS refuses something needs its proof in CLAIMS, and a fact stated twice belongs in FACTS. Guard: tests/unit/day-agrees.test.js.

### Questions: the answer must teach the method
- Give the full working with the question's own numbers, and say why the pick was wrong right under it. The owner found a wildcard question
  that named the range but not how to get it. In the misses drill every generator returns `hint`, `more` (first step) and `work` (each step).
- A hint that repeats the rule is no help. Hint one: the method. Hint two: the first step, worked. Neither may hold the answer.
- **The right option must not stand out.** It was the longest in 45% of the exam bank (83% of the output questions), often because it carried its own
  explanation. Explanations go in `why`; wrong options are believable mistakes of a similar length. Aim for the longest about 1 time in 4, and
  do not make it the shortest instead. Guard: tests/unit/giveaway.test.js.
- Exam arithmetic gets its steps and a reason for each wrong option in tools/worked.js. An explanation that repeats the answer ("Reflection.")
  is no explanation: say what the term means or what the other options are. Guard: worked.test.js.

### CLI lab: the simulator teaches, so wrong output teaches wrong facts
- Output is worked out from the configuration, never a stand in that looks right in one case. Probe a feature on both ends of a link, in the
  failure and in the recovery, before writing its example. Guards: tests/unit/cli-output.test.js, tests/unit/ios-behaviors.test.js.
- A new simulator command needs three things: its line in show running-config, a no form that puts the default back, and a refusal when its value is
  missing or out of range. Check more than the drill's answer: people also type no, half a command and wild numbers. Guard: tests/unit/ios-no.test.js.
- Both ends of a cable count: `peerEnd()` finds the far device; `peerOspf()` assumes known defaults when it is not in the lab. When a
  feature elects across routers, take each router's interface down and up again.
- Outputs that describe one fact (an address, a name, a counter) must agree.
- **The command must fit the device.** Three command cards asked for switch commands at a router's prompt: the answer was marked right
  and the device said "Invalid input". Guard: cli-output.test.js runs every command card on its device.
- Sibling commands differ: `show vrrp interface g0/1`, but `show standby g0/1`. Check each command's own syntax.
- Valid IOS that no drill uses goes in the reviewed EXTRA list of tools/examples.js, never to silence an error.
- A pattern that can never match fails silently: test that the line shows up in the running config.
- Note what was there before a reset clears it. Commands the learner does not see run with `{ quiet: true }`.
- After changing the wiring, compare with the lab drawings (tools/labnets.js) and replay the labs.
- **The command of the day is a command**: a card that asks for a mask value (252) was picked. Guard: opens-on-card.test.js.

- **Which command? drills** (cli-lab/which.js, tests/unit/which.test.js): the clue, the device, the command, the field. Every field offered
  in step 3 must be in the output shown. The output is always the simulator's. Seven clues wait because it cannot show their answer yet:

  | Clue | What the simulator needs first |
  |---|---|
  | OSPF stuck in ExStart | `mtu` on an interface, printed by show interfaces and compared by OSPF |
  | A port shut by BPDU Guard | the event in `show logging` |
  | What happened, and how bad | the lab's own events in `show logging`, each with its severity |
  | Traffic blocked by mistake | match counts that rise on the access list line a ping hits |
  | The address works, the name does not | MX and CNAME records, and a server that lacks one |
  | What is plugged in where | `show lldp neighbors detail` |
  | ARP fails after a security change | DAI drops that follow trust and the binding table |

### Study schedule and saved progress
- **Due means a day, not a minute.** A card rated "1d" at 9 pm stayed hidden until 9 pm the next day, so a morning session missed it.
  Cards come due at 4 am local time (`dueAt` in core.js), also across clock changes, and so do lab redos (`redoAt` in coach.js: the same
  fault was found there in the next review). Test what the learner does the next morning
  with a fake clock, not only the number saved. Guard: tests/e2e/next-day.test.js, tests/unit/logic.test.js.
- **An app left open overnight** kept last night's "Done for now". Anything worked out from the time is worked out again on return
  (`onReturn`): Anki, the CLI lab, the home page's plan and the misses drill.
- **Reset clears everything that belongs to the progress**: it once left the day's new card count, so nothing could be studied.
- **Undo** never puts a card in the session twice, and carries the mode it was made in (`canUndo`): Cram never touches the schedule.
- **The exam cap is worked out, never saved** (`examDue`): a card scheduled past the exam comes back once in the last three weeks. The
  first version put 400 of 840 cards on one day, let Easy come back sooner than Good, and made each draw 10 times slower. For a rule
  over many cards, test the spread, the order of the ratings and the time it takes, with the whole deck.
- **Random use finds what scripted tests do not** (the Undo fault). Run it on a study screen after changing its queue.
- **Practice by topic** (exam.html) keeps its own record, `ccna_practice_v1`: its scores never change the readiness gate or the exam history. A mock
  does read it, to pick questions never practiced first, then those practiced longest ago (`buildExam`): a mock of questions just practiced
  measures memory. The rules are in coach.js (`practicePick`). Guard: practice.test.js, unit and e2e.
- **Two tabs**: a second tab wrote an old copy over newer progress. Any app that saves uses `follow()` and calls what it returns first.

### Screens
- **Open on the task.** Anki and the CLI lab showed a phone held sideways only their title and course panel, no card.
  The card comes first, the title last. The first fix made the browser scroll to the bottom on loading (scroll anchoring), which only a
  photo showed. Guard: tests/e2e/opens-on-card.test.js.
- Look at screenshots at the owner's sizes in every state, upright and sideways. Measurements find cut off and overlapping text; they do not
  judge alignment, wasted space or a choice that looks picked. Turn what the eye finds into a test.
- **Nothing cut off is not well sized.** Every sweep passed while a short exam question was 1,700 pixels wide with Next at the far edge, and
  a phone held sideways showed the page title instead of the choices. Guard: tests/e2e/exam-scale.test.js.
- **Hover styles stay after a tap on a phone**, so a choice looked picked. Put them inside `(hover:hover)` or undo them for touch. Same guard.
- Measure against the containing box, not the screen, in every state (after a pick, closed sections opened). No exceptions without
  looking at what they let through: drawings are read inside too. Guard: tests/lib/edges.js and the edges tests.
- Leave room: letters on GitHub are about 5% wider, and a date like 12/28 is wider than today's. A pass by one pixel is not a pass.
- Watch the task being done, not the page standing still: cli-window and page-window walk every drill, card and question on a PC.
- PC layout (WIDE_CSS in tools/study-path.js, the end of both style.css files): 94% of the width from 1200; from 1500 columns, and an
  exhibit beside its question (`.two`). Text stays under 84ch. An exam question with nothing beside it stays under 1080 and
  larger, in the exams and the misses drill (the end of WIDE_CSS). When the owner names one page that wastes space, check them all.
- Contrast: text on `--accent` is white in light mode and #0e1420 in dark. Guard: tests/e2e/contrast.test.js, both modes.
- Key handlers skip Ctrl, Alt and Cmd: Ctrl+2 rated a card.

### Code
- Shared globals get distinct names: two files once used MODES and the CLI lab stopped drawing.
- A `$` in text given to String.replace is a pattern: pass a function (`m => m + text`).
- A `//` comment inside a one line function comments out the rest: use `/* */`. Guard: tests/unit/static.test.js parses every script.
- A date in a file name is the local one (`fileDate`), never toISOString, which is tomorrow's in the evening. Anything made from today's date is tested with a one digit month and day (2027-01-05).
- A value asked for every card on every draw is kept, not worked out again. Time a change that runs over the whole deck.

### Tests and checkers
- Check the checker: a tally of what it saw, and a planted fault it catches. A count of things let through is not a pass.
- Reproduce a failure and see it fail BEFORE writing the fix.
- A test sets up the state it needs instead of hoping for it. Check saved state in a second page: a reload drops coverage counts.
- A coverage number that disagrees with what the tests plainly run is a fault in the measurement until shown otherwise.
- Search for a behavior before adding it: two seeders once duplicated ones that existed.
- Test the journey (tests/e2e/journey.test.js), not only the parts. Measure a slow page before fixing it.
- **A fix is not done until the same fault is searched for everywhere else.** On January 2, 2027 four faults just fixed in one place were
  still in others: late due times, a page left open overnight, hover on touch and oversized questions.
- When the owner finds a fault, ask what question would have found it, and ask that question everywhere.
- Split a test file before it takes two minutes: GitHub allows 180 seconds a file.

### Publishing
- Green here can be red on GitHub: nineteen pushes failed while every report said all pass. Read GitHub's run after every push.
- GitHub runs WebKit too, at phone and PC widths in some tests, and this machine's suites do not. For a WebKit failure, install
  gir1.2-webkit2-4.1, python3-gi and xvfb with apt and open the page in WebKitGTK (/usr/bin/python3.12): it reproduced a fault
  Chromium did not have. The owner does not use Safari on a Mac, but the run must still be green.
- Pushed, published and on the phone are three things. Say "live" only after `tools/live.sh` prints LIVE. Say "testing" only once the run
  has started; before that it is queued.
- The app updates itself: watchUpdates() in core.js, tests/e2e/update.test.js. A service worker reads its own version's copies first
  and never follows redirects for a page (`redirect: "manual"`). When a workaround has to be explained twice, it is a bug.
