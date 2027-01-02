# Working on this repo

Read this before changing anything. Each lesson below came from a real mistake in this project, and each one
names the check that now catches it. When a new mistake happens, add it here in the same form:
what went wrong, why, and the guard that stops it happening again. A lesson with no guard is a hope, not a fix.

## How we work

- Nothing reaches main until all three pass: `npm run -s test:unit`, `npm run -s test:e2e`, `BROWSER=msedge npm run -s test:e2e`.
- A push is finished when GitHub says so, not when this machine does. After every push, wait for its run (about 8 minutes)
  and read it: `gh api "repos/DaryleH98/ccna-notes/actions/workflows/tests.yml/runs?per_page=3" --jq
  '.workflow_runs[]|[.head_sha[0:7],.status,.conclusion]|@tsv'`. Say "passes" only with both results in hand.
- The owner reads this site on an iPhone 13 Pro Max held upright: 428 x 926 points, Safari, often in dark mode. Look at every
  change at that size first. The sweep also runs at 390 x 844 (the smallest in use) and 926 x 428.
- The owner also studies on a Windows PC with three screens: a Dell U2421HE and an ASUS VG246 at 1920 x 1080, and a VG245
  standing upright at 1080 x 1920. The sweep runs at 1920 x 950 and 1080 x 1780 (the browser's bars taken off). Use the width:
  the wide layout once began at 1100, so the upright screen got the phone's narrow column with empty margins. From 1200 the CLI lab takes 94% of
  the width and puts the task beside the terminal (`.two`). Their browser was zoomed out to 75%, about 2530 wide: check that too.
- Run `npm run -s build` before the tests. Never edit files while a suite is running.
- Run e2e files one at a time (`--test-concurrency=1`). Passing the same file twice ran them in parallel and stalled the run.
  The Chromium and Edge runs can go side by side: each picks its own port. So can halves of one browser's files.
- Files under anki/ and cli-lab/ are mostly CRLF. Edit them with a tool that keeps line endings.
- core.js, style.css, glossary.js, objectives.js, modes.js and examples.js must stay identical in anki/ and cli-lab/.
- Keep the credit to the original author. Write original study material only, never copy a third party question bank.
- Content follows CCNA 200-301 v2.0. Mark anything outside it as background.
- `npm run coverage` reports coverage of the site's scripts (unit and Chromium e2e merged). The target is close to 100%
  of blocks (95.3% now, lines 98.5%); a change must not lower it. Lines alone flatter this code,
  whose handlers are long single lines. Service workers (sw.js) are not measured: page coverage cannot see them.

## Before calling anything done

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

When a mistake repeats, say so: add "Repeated:" and the new case to its lesson, and make the guard more general,
because a repeat means the guard was too narrow.

## Lessons

### Shared names collide
A shared module named its global MODES, which cli-lab/app.js already used, and the CLI lab stopped drawing.
Guard: shared globals get distinct names (PROMPTS); the e2e suite loads every page and fails on page errors.

### A service worker must not follow redirects for the page
Rebuilding a page request from its URL followed redirects inside the worker and broke slashless addresses (…/anki).
Guard: navigations use `redirect: "manual"` and return the opaqueredirect as is; e2e tests the slashless address.

### Simulator output is study material, so wrong output teaches wrong facts
Reading the device examples against real IOS found: OSPF DR election preempting on a priority change,
`ip domain lookup` read as a domain called "lookup", a 2960 reporting a router IOS release, nslookup and ping
disagreeing about the same name, a DHCP lease that did not match the PC's own address, floating IPv6 statics
installed with AD 1, NAT statistics that never counted.
Guards: each fix has a test in tests/unit/cli-output.test.js. The example build (tools/examples.js) fails on any
IOS error or on the simulator's "does not model" placeholder, and every example is read line by line against its
cards before it ships. When two outputs describe the same fact (an address, a name, a counter), check they agree.

### The parser only knows what the drills taught it
Valid IOS such as `show access-lists 10` or `| include` was rejected because no drill used it.
Guard: tools/examples.js has a reviewed EXTRA list of real IOS forms; add to it deliberately, never to silence an error.

### Tests that assume one shape of data go flaky
An exam test assumed the first question was multiple choice; a reshuffle made it fail once in Chromium.
Guard: tests set up the state they check (put a multiple choice question first) rather than hoping for it.

### Measure before fixing
The "black screen" looked like slow code, but Safari on a Mac painted in about 20 ms. The real cost was the iOS
home screen app's cold start. Guard: the home page footer shows load timing, and a Safari timing test runs nightly on an iPhone simulator.
The owner does not use Safari on a Mac: no job for it. WebKit tests phone sizes only; PC windows run in Chrome, Edge and Brave.

### A `$` in content is a pattern in String.replace
An example containing a password hash (`$1$GEoW$...`) was passed as a replacement string, so `$1` pasted a second copy
of the Exam focus section into the Day 4 page. Guard: tools pass generated text to `.replace` as a function
(`m => m + text`, `() => text`), and tests/unit/examples.test.js checks every example appears on its page exactly as
built, with one Exam focus section per page.

### A show that prints nothing proves nothing
`show running-config | include enable|service` printed nothing because the filter matched text, not a regex as IOS
does. Guard: the example build fails on a show with empty output unless the example marks it `expectEmpty`.

### Output that ignores the configuration is a stand in, not a model
`show interfaces status err-disabled` printed a made up Fa0/5 line whenever nothing was err disabled; EtherChannel
showed every member bundled and DTP trunked every uplink, whatever either end said; show power inline printed the
same two ports (with a total that did not add up) on a 2960-24TT-L, a model with no PoE at all. They looked right in one case
and taught the wrong thing in the others. Guard: when an example shows a feature, probe it in the cases its cards
test (both ends, the failure case, the recovery) before writing the example, and test each case in
tests/unit/cli-output.test.js. Features are worked out from both ends of a link when the other device is in the lab.

### A pattern that can never match fails silently
`starts(t, "aaa ")` (with a trailing space) never matched, so every aaa method list was dropped for as long as it
existed. Guard: each fix of this kind gets a test that the configuration line shows up in the running config.

### Test the journey, not only the parts
tests/e2e/journey.test.js follows one learner through home, a day's notes, Anki, the CLI lab and an exam by the links
a person taps (a day page reaches Anki through the home page), then reloads to check everything was kept. It checks
what no test of a single page can: that the pieces hand over to each other and share one storage.

### A comment can end a one line function
A `//` comment added in the middle of a one line function commented out the rest of the line and broke anki/app.js.
The unit tests read files without running them, so nothing caught it until the browser tests. Guard:
tests/unit/static.test.js parses every script the site serves. Use `/* */` for a comment inside a line.

### A note may claim only what its output shows
The hello mismatch example said R2 sends hellos every 10 seconds, but showed only R1, so there was no way to see it.
Six other notes asserted another device's settings that were configured in hidden setup. Guard: when a note states
something about another device, a step shows it on that device (or, as with debug ip ospf hello, in output that
carries it); hidden setup builds the scene but proves nothing.
Repeated: the STP triangle's note said "SW2 is root" while only SW3's and SW1's consoles were shown, so the learner compared
the two switches they could see, found a tie, and could not tell who the root was. The lesson had no automatic check. Guard:
tests/unit/examples-explicit.test.js fails when a note names a device the example never shows, unless it is on a hand read
list of neighbors introduced by address (shown to fail on the old example).

### Both ends of a cable, everywhere
After the hello timer fix, a sweep found the same fault across the simulator: R1 or SW1 ignored what R2 or SW2 did
(an area or passive change, OSPF removed, a shut port, an MTU or a duplicate router ID, CDP or LLDP off, an ACL).
Guard: peerEnd() in cli-lab/devsim.js finds the device at the other end of a cable when the lab has it (it makes the
device if the lab names it but has not used it yet), and link state, OSPF, CDP, LLDP and the ping path read it. The
"far end counts" test in tests/unit/cli-output.test.js covers each case. When the far device is not in the lab, peerOspf()
assumes a neighbor with known defaults (router ID 2.2.2.2, area 0, MTU 1500, broadcast, hello 10), so a change made
only on R1 still meets its consequence. Every CLI lab lab and drill answer is also replayed through the
simulator and must print no IOS error.
Repeated: HSRP's election never asked whether either router's interface was up, so shutting the active router's
interface left it Active and the standby never took over, the opposite of the failover the misses drill teaches. Init
changes were not logged either, and a router coming back did not rejoin as the newest member (VRRP had that part too).
Writing the full show standby found it. Guard: the failover rows in tests/unit/ios-behaviors.test.js (down, up with and
without preempt, both consoles' logs; shown to fail on the old simulator). When a feature elects across routers, test
each router's interface going down and coming back.

### Reset state after noting what was there
`clear ip ospf process` released the MTU hold before it noted which neighbors were up, so it logged no neighbor going
down, and a fallback then logged the wrong reason ("Dead timer expired"). Guard: the restart handler notes the
neighbors first, then resets; tests check the restarted router logs "Interface down or detached" and its neighbor
logs "FULL to INIT, 1-Way". Read the whole output of any example that changes after a simulator edit.

### Console lines belong to the learner
Log lines from one device now wait at the other devices' prompts. Anything the app runs without the learner seeing it
(the exam lab's grader and hidden setup, an example's hidden setup) would have swallowed them or given a fault away.
Guard: those callers pass `{ quiet: true }` to DEV.run; a test checks a quiet command leaves the lines waiting.

### Check the checker
A fuzzer that reports zero problems may be matching nothing, and an ACL check reported a simulator bug that was its own
regex reading "standard" as the ACL name. Guard: a checking script prints a tally of what it saw (states, cases), and
a failure is reproduced directly against the simulator before it is called a bug.
Repeated: in one session three checkers were themselves wrong (a tap size rule that matched `SPAN` for "A", a doubled
full stop pattern that flagged an exhibit's `...`, and a fact scan where six of forty patterns matched nothing). The
rule now sits in the checklist above, with the case that must not match. Repeated again the same day: a contrast check read
`color(srgb 0.66 0.40 0.06 / 0.14)` as 0 to 255 values and called a readable amber warning invisible. Look at a flagged
element before fixing it; the screenshot settled it.

### Search before you write
A new seeding rule for networks a lab pings duplicated remoteRoutes(), which already did it; the real bug was that
routes learned from a real R2 replaced the seeded ones. Guard: grep for the behavior (its output, its comment words)
before adding a mechanism, and a test covers the lab with R2 present as well as without. It happened twice: an FHRP
address seeder duplicated alignGateways(), whose real gaps were a drill with no interface line and handing a router
the group's own address. Fix the existing function; tests/unit/ios-behaviors.test.js covers its cases.

### Measure the measurement
Coverage first read 78.6% of blocks. Two faults in the tool, not the tests: V8 reports a nested block only where its
count differs from its parent's, so a block absent from a run had in fact run; and cli-output.test.js named its scripts
by bare file name, so the main simulator tests were not counted at all. Correctly read it was 91.6%. Guard: the report
takes each block's count from the innermost range a run reported, scripts are loaded under their repo path, and a
number that disagrees with what the tests plainly run is a bug in the measurement until shown otherwise.

### An example must answer its own card
The HSRP card asked for G0/0 and 10.1.1.1; its example used G0/1 and 192.168.1.254 because 10.1.1.1 did not fit the
lab network, and the simulator accepted a virtual IP outside the interface's subnet. Guard: the example sets up the
card's addressing (and shows it); HSRP warns and stays in Init outside the subnet, tested; a drill whose premise puts
an interface on a LAN gets that address (prep), and the lab replay reports every IOS message, not only errors.
Repeated: the EUI-64 example used the router's own MAC, not the card's 0050.56AB.CDEF, so its answer differed from the
card's, and it typed 2001:db8:1::/64 with no word on where a prefix comes from; a learner asked. A scan found 27 examples
with a value from nowhere and three cards whose MAC the example never showed (one was the new HSRP example). Guard,
general this time: tests/unit/examples-explicit.test.js fails on any typed value not in an example's cards or note, and
on a card's MAC missing from its example's output unless the note explains it (shown to fail on the old examples). The
simulator models mac-address on a router interface, so an example can use the card's MAC.

### A phone shows what the computer showed
On a phone, Day 29's HSRP, VRRP and GLBP table was cut at the card's edge: VRRP clipped mid word, GLBP invisible, with
nothing to say it was there. Eight notes pages had such tables. The show ipv6 neighbors table was not split into named
values like the others, because its heading has a digit and single spaces, which the heading check did not count.
Guards: notes-ac.js turns a table wider than the phone into a card per row (tests/e2e/notes-phone.test.js checks every
notes page has no cell past the screen's edge); the table check also finds a heading by alignment (the next line's
values start under its words), and it was shown to fail the build on the unlisted IPv6 table before that was added.

### Coverage the harness drops
Browser coverage is kept per page until its context closes. A page closed on its own lost its counts (now it writes
them first, tests/lib/browser.js), and a reload discards the counts from before it, so a test that clicks, then reloads
to check what was saved, reports its clicks as never run. Guard: check saved state in a second page, not a reload;
when covered code reads as missed, find out why before writing more tests.

### A check that allows the placeholder lets typos through
The verify sheet check first failed only on IOS errors, so `show ip ospf neighbour` passed: the simulator answers an
unknown command with its "does not model" placeholder, not an error. Writing the sheets also found two more stand ins:
show ipv6 ospf neighbor always printed 2.2.2.2 FULL, and the IPv6 table added a fixed OSPF route whenever IPv4 OSPF had
a neighbor. Guards: tools/study-path.js fails the build on the placeholder too (shown to catch the planted typo);
OSPFv3 is worked out from both routers, tested in tests/unit/ios-behaviors.test.js.

### Measure against the box, not the screen
The misses drill's first phone check compared each element with the screen's edge, so it passed while long IPv6 options
stuck out of their card (a grid item does not shrink below its content), and the diagrams were drawn in the terminal's
pale text on a light page. Only the screenshots showed it. Guard: tests/e2e/misses.test.js checks no element of any
topic's question reaches past its card (shown to fail without the fix), and tests/unit/misses-bank.test.js keeps every
diagram line within 38 characters. Look at the screenshots of a new page, not only the checks.

### Realistic output can give the answer away
Two misses drill exhibits printed their own answers, because real IOS does: show spanning-tree lists all three timers
under a question asking for one, and its Bridge ID line spells out "(priority N sys-id-ext V)" for a question asking for
N. The checks only proved each question had one right answer, not that the exhibit kept it hidden. The same review found
explanations written for one case shown for another, and a distractor labelled as the learner's own mistake when it was
not. Guard: tests/unit/misses-bank.test.js "found in review" checks each case (shown to fail on the old bank). When an
exhibit is real output, read it as the learner would and ask what it already tells them.

### A check sees only the state it puts the page in
The misses drill's contrast check passed while the Guess button was white on grey in dark mode (about 2.3 to 1): the
button appears only after an answer is picked, and the check never picked one. The screenshots also showed a doubled
full stop, a 24 pixel hint button, and Sure, Guess and the verdict landing off the screen on a phone; and the drill had
passed its own exhibit class, so the shared exhibit style never applied. Guard: tests/e2e/misses.test.js "found looking
at the screens" picks an answer in dark mode and checks contrast, tap sizes, punctuation and what is on the screen
(shown to fail on the unfixed page). Drive a page through every state before checking it.

### A word in a wrong option is not the question's topic
The objective tagger read the whole question, options and explanation included, so a v2.0 question was dropped from
the exams when a wrong option said "multicast" or "VRF", or the explanation named FF02::2: writing an IPv6 address, the
Router Solicitation, the hypervisor's virtual switch, DHCP starvation and FlexConnect (which decides access port or
trunk for an AP). And 45 knowledge check questions on dropped topics sat on tested days with nothing to say so.
Guards: precise rules ahead of the catch alls in anki/objectives.js; tests/unit/v2-scope.test.js pins the five, keeps
truly dropped material off, and checks every knowledge check question carries the background mark exactly when the
tagger says it is off (shown to fail on the old rules). Checked against the official v2.0 PDF: 29 topics, 25/25/20/20/10.
Repeated, the same day: four rules matched inside a longer word and moved 23 cards and 15 exam questions to the wrong
topic: persona in "personal" (WPA3 Personal became AI prompts), ipv6 route in "ipv6 router ospf" (OSPFv3 became static
routing), ping in "snooping" (DHCP snooping became ping), ip addr in "ip address" (SVIs and EtherChannel became client
troubleshooting). The general guard: tests/unit/v2-scope.test.js fails when any rule matches part of a word that is not
on its reviewed list of stems, so a new over match needs a person to look at it (shown to fail on the old rules).

### Sibling commands do not share their syntax
Adding the full show vrrp, the interface filter was modeled on HSRP's show standby GigabitEthernet0/1, so the simulator
accepted show vrrp g0/1, which a real router rejects: VRRP's form is show vrrp interface GigabitEthernet0/1. The same
change printed nothing for an interface the router lacks, and its first caret was placed by a search that never matched.
Guard: tests/unit/ios-behaviors.test.js uses the IOS form and checks the caret's column. Check each command's own
syntax, not the form of a similar one.

### Loose wording teaches a loose fact
The RSTP alternate vs backup card was true but loose: it used "segment" without defining it (the learner had to search
for it), described backup as "a segment the switch already connects to" without the deciding fact (the better BPDU comes
from the switch's own port), and the first fix overclaimed ("just when something shares the wire, in practice a hub",
which a cable looped between two ports breaks) and taught its rule one way only (no hub means alternate, but a hub does
not mean backup). Accuracy checks and the absolute word guard cannot see this. Guard: checklist rule 9, and
tests/unit/anki-tight.test.js, which fails on an answer with a hedge word not recorded in reviewed-hedges.json (shown to
fail) and keeps answer diagrams (span.dia) within 34 characters a line. NOT BUILT YET: a scan for undefined terms. The
deck pass has covered Days 20 to 22. A separate exam trap box was put off by the owner; do not build it unless asked.
Repeated, the same day: the HSRP virtual MAC card said "XX = group" without saying what a group is, and so did a reply
explaining it; the learner had to ask. The guard will get wider: a term an answer relies on is defined on the card or has a
glossary entry, and batch 1 of the deck pass scans every card for undefined terms (segment, group, OUI and the like).

### A snapshot guard protects only what is in the snapshot
The card id guard compared the old ids with the live ones, so three cards added after the snapshot could have vanished
unnoticed. Guard: tests/unit/anki-cards-guard.test.js also fails on a live card missing from card-ids.json (shown to fail).

### The owner found it, so the check was missing
In one day the owner's screenshots showed a note touching its box (every example inside a card had lost its margin), and an
example that never showed the switch it called root. Both had passed every test, because the sweep asked only "does anything
run past the screen?" and the example tests asked only "is it true?", never "can the learner see that it is true?".
Measuring every piece of text against its box then found: long IPv6 addresses running off the screen, 15 notes tables cut at
their right edge (the table fix compared with the section's width and forgot its padding), day buttons whose icons spilled
out on wide screens, and lab commands scrolling sideways with nothing to say so (the first fix looked only inside main, and
labs are outside it). Guard: tests/e2e/edges.test.js opens every card, drill, exam question, misses topic and page in every
state, upright and sideways, and has a test of its own measuring. When a person reports one fault, ask what question would
have found it, and ask that question everywhere.

### An example can be true and still prove nothing
Read as a beginner sees them, 24 of the 120 examples did not show what their note claimed: no "before", an ACL never shown
applied, routes left over from the example network, and one ("without preempt, a higher priority router stays standby")
whose screen showed the router Active. Putting the proof on the screen exposed four simulator faults: SW3 blocked the same
port for every root, an EtherChannel was missing from show spanning-tree, no ipv6 route removed nothing, and ping with a
source did not name it. Guard: tests/unit/examples-explicit.test.js keeps a fingerprint of each example as read, so a new or
changed one fails until it is read again; the faults are pinned in tests/unit/ios-behaviors.test.js.
Repeated in the CLI lab: read the same way, its 105 output and fault drills had answers the screen did not prove (EXSTART
with no MTU shown, what the far switch was set to, a NAT fault with two possible answers), two screens no router prints
(O E2 for a default route, an address shown as configured and refused at once), and 46 with no command line. Guard: the same
fingerprints for drills (node tools/reviewed.js drills), and each screen starts with its prompt and command unless that would
give the answer away. A drill's id comes from its screen and question, so set its old id when either changes.
And in the Anki cards with output, 9 of 42: a trunk line headed "allowed and active" that left two answers open, a claim of
"no collisions" with no collisions line, a serial fault on a GigabitEthernet port. Same guard: node tools/reviewed.js cards.
The deck pass has also covered Days 26 to 28.
Repeated: the floating static example backed up OSPF through OSPF's own next hop, so one failed link would take both routes, and
it never showed the backup taking over. It had been read and recorded as proven. Guard: examples-explicit.test.js fails on a
floating static that shares the main route's next hop (shown to fail on the old example). For a backup, show the failure.

### Change the model, then check who drew it
The first cabling given to SW1, SW2 and SW3 suited one example and contradicted the drawings of labs 20 and 21, where a cost
on SW3's G0/1 must move its root port. Every test passed; only looking at the labs showed it. Guard: lab 21's outcome is a
row in tests/unit/ios-behaviors.test.js. After changing how the simulator is wired, compare it with the lab drawings
(tools/labnets.js) and replay the labs that use it.

### Dates hide bugs until the calendar turns
Backups were named 2027-1-1, not 2027-01-01, and the test had passed on every day with two digits. Guard: a unit test with
fixed dates (January 5). Test anything made from today's date with a one digit month and day, never only with today.

### Green here, red there
Nineteen pushes in a row failed on GitHub while every report said all tests pass, because only this machine's result was
read; the owner found out from GitHub's emails. The faults were real: a table two pixels past the screen in GitHub's font,
and a results table that scrolled only with a date like 12/31. Guards: the rule above (read GitHub's run after every push);
tests/lib/edges.js measures the widest case (December 28, letters 2% wider, and DejaVu Sans where the page uses the system's
font), which reproduced the results table here and found three more tables measured while their section was closed. A test that passes by a pixel, or by today's date, has not
passed.
Repeated within the hour: the first fix failed on GitHub too. It was typed into exam.html, whose style is generated, so the
build wiped it (edit tools/study-path.js); the wide font was never applied, so the sweep's zero meant nothing; and the sweep
forgave 8 pixels where the table was over by 2. Reproduce a failure here and see it fail BEFORE writing the fix, then look
for the fix in the built page.
Repeated with the redrawn diagrams: two lines fit here and were cut on GitHub, whose fallback letters are about 5% wider, and a
third screen size pushed the sweep's file past GitHub's 180 seconds a file. Guards: the sweep draws card diagrams that much
wider (it then found three more lines), and each screen size has its own file (edges, edges-owner, edges-sideways). Leave
room at the end of a line in a drawing, and split a test file before it takes two minutes.

### An exception in a check is where the next fault lives
All 20 card diagrams were 520 wide, so an upright iPhone cut each one off, and several lost text even on a computer. The
sweep had passed them for two written exceptions: diagrams may scroll, and text inside a drawing is skipped. Without them it
found the diagrams, eight lab drawings with a label on another label, and a routing table whose R1# did not show (a browser
names the element svg, and the prompt marker skipped only SVG). Guard: tests/lib/edges.js reads inside every drawing (cut
off, on another label, across a box's edge, not shown) and no diagram may scroll; anki/diag.js draws at 300 wide. Before
allowing an exception, look at what it lets through; and test at the owner's real screen, not a nearby one.

### Nothing cut off is not the same as readable
On Jan 1, 2027 every measurement was clean, yet screenshots showed a `?` list whose wrapped lines fell under the command names, a cable drawn through a label, and a button's text on two lines. Measurements find cut off and overlapping text; they do not judge alignment. After each release look at the real screens at the owner's sizes, upright and sideways, and turn what the eye finds into a test.

### Pushed, published and on the phone are three different things
The owner was told to open a new feature that was not on the site: every test passed, but GitHub's pages build had failed (a
timeout on its side) and nobody looked. Before that they met the old app several times, and each reply explained "close it and
open it twice" instead of fixing it. Rules:
- After every push run `tools/live.sh`. Tell the owner to look for a change only after it prints LIVE; until then say it is not out yet.
- The app updates itself: watchUpdates() in core.js loads a new version at once, or offers a button in the middle of a card.
- A service worker reads its own version's copies first (`mine` in the three sw.js files). A plain caches.match finds the oldest
  copy, which still exists for a moment after an update, so a slow reload brought the old home page back.
- tests/e2e/update.test.js publishes a new version to an open page, also on a weak signal.
- When the owner says "I don't see it", check what is published first. When a workaround has to be explained twice, it is a bug.

### Look at the page a small finding points to
One cut word ("nmcli") on Day 67 turned out to be a whole table nobody could read on a phone ("dhcl / ient"). Two attempts to
make that one word fit came before anyone took a picture. The check now reads every word in a table. A finding is a place to
look at, at 428 wide, not only a line to silence. Four columns of commands do not fit a phone: stack them (`table.byos`).

### Watch the task being done, not the page standing still
The CLI lab's layout passed every check, yet on a PC the owner zoomed out to 75% and scrolled up after every `?` and long output:
the checks looked at each screen alone, never at whether the question was still in sight while typing. tests/e2e/cli-window.test.js
now walks every typed drill from the first command to the last. For anything used in steps, test the steps.
tests/e2e/page-window.test.js does the same for every Anki card and exam question, and finds empty halves on the 68 days.

PC layout rules (WIDE_CSS in tools/study-path.js, the end of both style.css files): 94% of the width from 1200; from 1500 the
notes, home and quizzes stand in columns and an exhibit stands beside its question (.two). Text lines stay under 84ch. When the
owner names one page that wastes space, check all of them: home, notes, Anki, CLI lab, exams, misses.

### A count is not a pass
On a phone held sideways the log lines in "See it on R1" ran past the edge. The sweep had printed them for weeks as "sideways
scrolling: devex-t 95" and they were let through as normal. Only a table may run past the edge (wrapLines in core.js, .tl);
the sweep now fails on a plain line cut off ("words cut off at the edge"). The phone sideways is 926 x 428: test it too.

## Checks that layout sweeps miss (January 2027 review)

- Color: in light mode every Verify it command was dark on dark, while every sweep said 0 faults. `tests/lib/contrast.js`
  measures text against what is behind it; `tests/e2e/contrast.test.js` runs it on every page in both modes. Text on
  `--accent` is white in light mode and #0e1420 in dark mode, never white in both.
- Two tabs: an app keeps its progress in memory, so a second tab wrote an old copy over newer progress. Any new app that
  saves must use `follow()` (core.js) and call what it returns before changing saved progress.
- Undo carries the mode it was made in (`canUndo`): Cram never touches the study schedule, and neither may its Undo.
- Key handlers skip Ctrl, Alt and Cmd: Ctrl+2 rated a card, and Ctrl+C answered C.
- A sweep counts a code box that scrolls sideways as intended. On a computer it is not: long lines get class="wl".
