/* Today, on the notes home page: a plan for the time you have (15 minutes, 45 minutes or 2 hours).
   It reads the course day and progress the Anki app and CLI lab keep on this device. Rules are in coach.js. */
const BUDGET_KEY = "ccnanotes.budget";
const BUDGETS = [[15, "15 min"], [45, "45 min"], [120, "2 hours"]];
function todayCtx() {
  const now = Date.now(), labs = {};
  STAR_LABS.forEach(d => { try { labs[d] = JSON.parse(localStorage.getItem("ccnanotes.lab." + d)) || {}; } catch (e) { labs[d] = {}; } });
  // each day's lab record from the lab tracker on its page (tier, runs), for the redos due
  const labRuns = {}; for (let d = 1; d <= TOTAL_DAYS; d++) { try { const r = JSON.parse(localStorage.getItem("ccnanotes.labrun." + d)); if (r) labRuns[d] = r; } catch (e) { /* skip a bad record */ } }
  // the misses drill keeps its topic ids once opened, so the home page counts what is due without loading the questions
  const mr = store("ccna_misses_v1", {}), mt = mr.t || {};
  const missDue = Array.isArray(mr.ids) ? mr.ids.filter(id => !mt[id] || mt[id].due == null || mt[id].due <= now).length : null;
  return { missDue, done: tracker().done, ankiDue: dueCount(store("ccna_anki_v1", {}).cards, now, (w => (s, id) => examDue(s, id, w))(examWindow(tracker().exam, now))), cliDue: dueCount(store("ccna_cli_v1", {}).items, now), labs, labRuns, history: (h => Array.isArray(h) ? h.filter(x => x && x.dom) : [])(store("ccna_exam_v1", {}).history), now };
}
function renderToday() {
  const el = $("today"); if (!el) return;
  let budget = +localStorage.getItem(BUDGET_KEY) || 15; if (!BUDGETS.some(b => b[0] === budget)) budget = 15;
  const t = tracker(), ctx = todayCtx(), steps = planToday(budget, ctx), mins = steps.reduce((s, x) => s + x.minutes, 0);
  const ex = new Date(t.exam + "T00:00:00"), days = Math.ceil((ex - new Date(new Date().toDateString())) / 864e5);
  shown = todayShown(ctx);
  el.innerHTML = `<h2>Today</h2><p class="muted">How much time do you have? Any of these counts as a good day.</p>
  <div class="budget" role="group" aria-label="Time you have">${BUDGETS.map(([m, l]) => `<button class="bbtn" data-b="${m}" aria-pressed="${m === budget}">${l}</button>`).join("")}</div>
  <ol class="plan">${steps.map(s => `<li class="step ${s.kind}"><div><b>${esc(s.title)}</b>${s.minutes ? ` <span class="muted small">· about ${s.minutes} min</span>` : ""}</div>${s.note ? `<div class="muted small">${esc(s.note)}</div>` : ""}${s.links.length ? `<div class="slinks">${s.links.map(([h, l]) => `<a href="${h}">${esc(l)} →</a>`).join("")}</div>` : ""}</li>`).join("")}</ol>
  <p class="muted small">About ${mins} minutes.</p>
  <div class="course">${t.daySet ? `<span>Course day <b>${t.done}</b> of ${TOTAL_DAYS}${days > 0 ? ` · exam in ${days} days` : ""}</span>${t.done < TOTAL_DAYS ? `<button class="check" id="dayplus">I finished Day ${t.done + 1}</button>` : ""}` :
    `<span><b>Set your course day</b> (the last Jeremy's IT Lab day you finished):</span><input type="number" id="dayset" min="0" max="${TOTAL_DAYS}" inputmode="numeric" value="${t.done}" aria-label="Course day"><button class="check" id="daysave">Save</button>`}</div>`;
  el.querySelectorAll("[data-b]").forEach(b => b.onclick = () => { localStorage.setItem(BUDGET_KEY, b.dataset.b); renderToday(); });
  const plus = $("dayplus"); if (plus) plus.onclick = () => { const x = tracker(); if (x.done >= TOTAL_DAYS) return; x.done++; x.daySet = true; x.log = x.log || {}; x.log[todayKey()] = (x.log[todayKey()] || 0) + 1; put(TRACK_KEY, x); renderToday(); };
  mountBackup(el.querySelector(".course"));   // back up everything: the course day lives here, so does the backup
  const sv = $("daysave"); if (sv) sv.onclick = () => { const n = setDayValue($("dayset").value); if (n == null) { $("dayset").value = tracker().done; return; } const x = tracker(); x.done = n; x.daySet = true; put(TRACK_KEY, x); renderToday(); };
}
// left open overnight, the plan was yesterday's: coming back draws it again when something in it changed (not while you type, or pick a backup file)
const todayShown = ({ now, ...c }) => todayKey() + JSON.stringify(c);
let shown = "";
onReturn(() => { if (todayShown(todayCtx()) !== shown && !(document.activeElement && document.activeElement.id === "dayset")) renderToday(); });
renderToday();
recoverAndRedraw([TRACK_KEY], renderToday);
