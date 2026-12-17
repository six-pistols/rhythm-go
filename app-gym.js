// Rhythm GO: the shell of the friend's gym-only app (WP5 + the Welcome screen of WP9). Same shared core as the owner's Rhythm
// (logic.js, coach*.js, gym-ui.js, session.js), no chores, calendar, shopping or recipes. Loaded after gym-ui.js (which declares
// L, ON_PC, DEMO and the gym write queue) and before session.js; tabs.js draws the four tabs, onboarding.js the first run.
//
// What this file provides, because gym-ui.js / session.js / lift-page.js read them as globals (see the host contract in gym-ui.js):
//   S, Store, FILES, load, loadCached, saving, saveGen, busy, toast, el, icon, ICONS, calm, today, dayName, fmtMinutes, cap1, LOCAL, GYM_DEFAULTS,
//   presetFor, workoutSummary, exerciseList, sessionSheet, cardioSheet, finishSheet, addAndOpen, liveCard, sessionLabel, gymLabels, render,
//   and the Coach: S.coach = Coach.planForPhone(Coach.build(g, st, today, {profile})), cached on the phone for the first paint.
// Data: OneDrive folder "Rhythm GO" (CONFIG.folder): gym.json (what the owner's gym.json holds, plus program_def) and coach.json
// (the coach's own state, plus profile, rep_ranges and setup). Nothing else is ever read or written.
// Start-up: signed out -> Welcome. Signed in, no gym.json -> startOnboarding() (onboarding.js). Else the four tabs.
"use strict";

const G = L.GYM;
// lifts the friend's plan can hold (lower-back avoid stand-ins) that the owner's shared library does not list: the add-a-lift picker finds them
for (const x of [["Chest-Supported Row", ["back"]], ["Kneeling Straight-Arm Pulldown", ["back"]]]) if (!EXERCISES.some((e) => e[0] === x[0])) EXERCISES.push(x);
const GYM_DEFAULTS = { goal: 3, time: "17:00", minutes: 75, prefer: [], done: [], picked: [], skipped: [],
  splits: L.ROUTINE, sessions: {}, workouts: {}, presets: null, weights: {}, weigh_every: 14, next_up: null, asks: {} };
const LOCAL = false;                       // there is no PC service behind this app: it always talks to OneDrive (or the demo)
const USE_RD = !!(CONFIG.data && CONFIG.data.url);   // Rhythm's own data server (web/rhythm-data.js); empty = OneDrive as before
const Store = DEMO ? demoStore() : USE_RD ? RD.store : Cloud;
const PFX = CONFIG.prefix || "chores.";

const S = { tab: "gym", gym: { ...GYM_DEFAULTS }, st: {}, coach: null, busy: {}, loaded: null, busyNote: "", undo: null, first: false, keys: {} };
const $ = (sel) => document.querySelector(sel);

// ---------------------------------------------------------------- helpers
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") e.className = v;
    else if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (v !== false && v != null) e.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : document.createTextNode(k));
  return e;
}
const SVG_NS = "http://www.w3.org/2000/svg";
const ICONS = {
  refresh: '<path d="M20 11a8 8 0 1 0-2.3 6.4"/><path d="M20 4v7h-7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  x: '<path d="M6.5 6.5l11 11M17.5 6.5l-11 11"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.6 9.5a2.5 2.5 0 1 1 3.6 2.2c-.8.5-1.2 1-1.2 1.8M12 17h.01"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M5 20c.8-3.4 3.6-5 7-5s6.2 1.6 7 5"/>',
  gym: '<path d="M7.5 12h9M2.5 9.5v5M21.5 9.5v5"/><rect x="4.5" y="6.5" width="3" height="11" rx="1.2"/><rect x="16.5" y="6.5" width="3" height="11" rx="1.2"/>',
  calendar: '<rect x="3" y="4" width="18" height="17" rx="2.5"/><path d="M3 10h18M8 2v4M16 2v4"/>',
  scale: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9.5a5 5 0 0 1 8 0l-2.2 2.5h-3.6z"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5M12 16.5h.01"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  flame: '<path d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.4 1.2-4 2.6-5.2.2 1.7 1 2.7 2.1 3.2C11.2 9 11 6 12 3z"/>',
  chevdown: '<path d="M6 9.5l6 6 6-6"/>',
  bell: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
};
function icon(name) {
  const s = document.createElementNS(SVG_NS, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", "i"); s.setAttribute("aria-hidden", "true");
  s.innerHTML = ICONS[name];
  return s;
}
const bubble = (name) => el("span", { class: "bubble" }, icon(name));
const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

const today = () => L.localToday();
function dayName(iso) {
  // the weekday name ("Wednesday") within a week either side of today, else "Wed 9 Dec"
  if (Math.abs(L.daysBetween(today(), iso)) < 7) return L.LONG[L.weekday(iso)];
  const [, m, day] = iso.split("-").map(Number);
  return `${L.NAMES[L.weekday(iso)]} ${day} ${L.MONTHS[m - 1].slice(0, 3)}`;
}
function fmtMinutes(m) {
  if (!m) return "";
  const h = Math.floor(m / 60), mm = m % 60;
  return h && mm ? `${h}h ${mm}m` : h ? `${h}h` : `${mm}m`;
}
function toast(text, undo) {
  const t = $("#toast");
  t.replaceChildren(el("span", {}, text));
  if (undo) t.append(el("button", { onclick: () => { hideToast(); undo(); } }, "Undo"));
  clearTimeout(toast.timer); clearTimeout(toast.gone);
  t.classList.remove("out");
  t.hidden = true; void t.offsetWidth; t.hidden = false;      // replay the entrance when a new message replaces an old one
  toast.timer = setTimeout(hideToast, 5000);
}
function hideToast() {
  const t = $("#toast");
  if (t.hidden) return;
  clearTimeout(toast.timer); clearTimeout(toast.gone);
  t.classList.add("out");
  toast.gone = setTimeout(() => { t.hidden = true; t.classList.remove("out"); }, calm.matches ? 0 : 200);
}
// Saving takes a OneDrive round trip; only dim the page if it is slow. A background save (quiet) only spins the button.
let busyTimer = null, busyCount = 0;
function busy(on, quiet = false) {
  busyCount = Math.max(0, busyCount + (on ? 1 : -1));
  document.body.classList.toggle("working", busyCount > 0);
  if (on && !quiet) { clearTimeout(busyTimer); busyTimer = setTimeout(() => document.body.classList.add("busy"), 600); }
  if (!busyCount) { clearTimeout(busyTimer); document.body.classList.remove("busy"); }
}
// Bring what's shown up to date without dimming it (coming back to the app).
async function refresh() {
  busy(true, true);
  try { await load(); } catch (e) { console.error(e); toast(navigator.onLine === false ? "Offline: showing what was saved last." : (e.message || String(e))); }
  finally { busy(false); }
}
async function guard(fn) {
  busy(true);
  try { await fn(); } catch (e) { toast(e.message || String(e)); console.error(e); } finally { busy(false); }
}
const clone = (x) => JSON.parse(JSON.stringify(x));

// ---------------------------------------------------------------- data
// Taps change what you see at once; the save to OneDrive follows in the background, one file at a time (gym-ui.js queues the gym
// changes in saving["gym.json"]; load() waits for them so a tap still saving never flashes back).
const saving = {};
let saveGen = 0;
// gym.json is null when the file does not exist yet (= first run). coach.json is {} until the coach has something to keep.
const FILES = [["gym.json", null], ["coach.json", {}]];
async function load() {
  let got;
  for (let tries = 0; tries < 3; tries++) {
    await Promise.all(Object.values(saving));          // a tap still saving would otherwise flash back
    const gen = saveGen;
    got = await Promise.all(FILES.map(([name, fallback]) => Store.readJSON(name, fallback)));
    if (gen === saveGen) break;                         // nothing was tapped while it loaded
  }
  apply(got);
  S.loaded = new Date();
  render();
}
// The phone opens on what it showed last time (kept by cloud.js), then load() brings it up to date.
function loadCached() {
  if (!Store.cachedJSON) return false;
  const got = FILES.map(([name, fallback]) => Store.cachedJSON(name, fallback));
  if (got.some((x) => !x) || !got[0].data) return false;        // never opened yet, or no gym.json: nothing to show early
  try { apply(got); } catch (e) { console.error(e); return false; }
  S.cached = true;                                     // real data (last copy): enough to reopen an open session
  render();
  return true;
}
function apply([gym, coachFile]) {
  S.st = coachFile.data && typeof coachFile.data === "object" && !Array.isArray(coachFile.data) ? coachFile.data : {};
  S.keys = { gym: gym.etag || (gym.data ? hash(JSON.stringify(gym.data)) : "none"), coach: coachFile.etag || hash(JSON.stringify(S.st)) };
  S.first = !gym.data || typeof gym.data !== "object";
  S.gym = { ...GYM_DEFAULTS, ...(S.first ? {} : gym.data) };
  L.migrate(S.gym);
  // gym changes not in the file yet (no signal, or the app was closed before they went out) still show
  const inFile = new Set(Array.isArray(S.gym.phone_ops) ? S.gym.phone_ops : []);
  let pending = 0;
  for (const x of GQ) {
    if (inFile.has(x.id)) continue;
    try { if (x.ops) runOps(S.gym, x.ops); else x.fn(S.gym); pending++; } catch (e) { console.error(e); }
  }
  if (pending) L.migrate(S.gym);
  L.withWatch(S.gym, null);
  S.busy = {};
  if (S.first) S.coach = null; else planCoach();
}

// ---------------------------------------------------------------- the coach (runs here, on the phone)
// Cached under PFX + "plan" for the first paint: keyed by the date and the etags of gym.json and coach.json (a hash of the text when
// there is no etag), and only used when nothing waits in the write queue (those changes are on top of the file the key names).
const PLAN_KEY = PFX + "plan";
function hash(s) { let h = 5381; for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return (h >>> 0).toString(36) + s.length; }
const planKey = () => ["v3", today(), S.keys.gym, S.keys.coach, GQ.length].join("|");
function keptPlan(key) {
  if (DEMO || GQ.length) return null;
  try { const k = JSON.parse(localStorage.getItem(PLAN_KEY)); return k && k.key === key && k.plan ? k.plan : null; } catch { return null; }
}
function keepPlan(key) {
  if (DEMO || GQ.length || !S.coach) return;
  try { localStorage.setItem(PLAN_KEY, JSON.stringify({ key, plan: S.coach })); } catch { /* full: no first-paint copy */ }
}
let planned = null;                                     // the key / fingerprint the shown plan was made for
function planCoach() {
  const key = planKey(), kept = keptPlan(key);
  if (kept) { S.coach = kept; planned = key; return; }
  runCoach();
  planned = key;
  keepPlan(key);
}
// Coach.build changes st (easy_from, phase, pace_call, plateau_reset...): write coach.json back only when it did.
function runCoach() {
  const td = today(), before = JSON.stringify(S.st), prev = JSON.parse(before);
  try {
    const c = Coach.build(S.gym, S.st, td, { profile: S.st.profile || {}, gym: true });
    S.coach = Coach.planForPhone(c, td);
  } catch (e) { console.error(e); toast("The coach couldn't work out your plan: " + (e.message || e)); return; }
  if (JSON.stringify(S.st) !== before) saveCoach(prev);
}
function saveCoach(prev) {
  const mine = clone(S.st), keys = [...new Set([...Object.keys(prev), ...Object.keys(mine)])].filter((k) => JSON.stringify(prev[k]) !== JSON.stringify(mine[k]));
  saving["coach.json"] = (saving["coach.json"] || Promise.resolve()).then(async () => {
    try {
      await Store.update("coach.json", {}, (d) => { for (const k of keys) { if (k in mine) d[k] = mine[k]; else delete d[k]; } });
      const r = Store.cachedJSON && Store.cachedJSON("coach.json", {});     // the etag of what was just written: the plan stays valid for it
      if (r && r.etag) { S.keys.coach = r.etag; planned = planKey(); keepPlan(planned); }
    } catch (e) { console.error(e); }
  });
}
// After a session is finished (nothing open, the gym data changed) the plan for the next session is worked out again.
let sig = null;
function maybeReplan() {
  if (S.first || L.openWorkout(S.gym) || !S.coach) return;
  const s = hash(gymJSON(S.gym));
  if (sig === null) { sig = s; return; }
  if (s === sig) return;
  sig = s;
  setTimeout(() => { if (L.openWorkout(S.gym)) return; runCoach(); render(); }, 60);
}

// ---------------------------------------------------------------- writing a program (onboarding, and Settings > Your plan later)
// buildProgram's result -> the two files. gym.json: goal (days a week), splits, presets, accessories, program_def (the engine reads
// logic.program(state) = state.program_def). coach.json: profile, goal_kg, rep_ranges, setup (the rest of the build: finisher, warm-up,
// flags, safety, cues, extra sets, starting weights, phase, notes).
function defaultProfile(prog, about) {
  const mains = Object.values(prog.program_def.presets).map((p) => p[0]).filter(Boolean);
  const p = { coach_name: "Coach C", archer_from: "2099-01-01", phase_names: { cut: "Getting to your goal", hold: "Hold and build" } };
  if (mains.length >= 4) p.keepalive_lifts = mains.slice(0, 4);
  if (about && Number(about.target_kg) > 0) p.goal_kg = Number(about.target_kg);
  if (about && Number(about.height_cm) > 0) p.height_cm = Number(about.height_cm);
  return p;
}
function programFiles(prog, about, profile) {
  const def = clone(prog.program_def);
  const gym = { goal: prog.days, splits: clone(prog.splits), presets: def.presets, accessories: def.accessories, program_def: def };
  const coach = { goal_kg: about && Number(about.target_kg) > 0 ? Number(about.target_kg) : null, profile: profile || defaultProfile(prog, about),
    rep_ranges: clone(prog.ranges || {}),
    setup: clone({ days: prog.days, experience: prog.experience, phase: prog.phase, finisher: prog.finisher, warmup: prog.warmup, flags: prog.flags,
      safety: prog.safety, cues: prog.cues, extra_sets: prog.extra_sets, start_weights: prog.start_weights, avoid: prog.avoid, notes: prog.notes }) };
  return { gym, coach };
}
// Creates (or replaces the program in) gym.json and coach.json, then shows the app. gymExtra / coachExtra: more keys to set on top.
async function applyProgram(prog, opts = {}) {
  const { gym, coach } = programFiles(prog, opts.about, opts.profile);
  Object.assign(gym, opts.gymExtra || {}); Object.assign(coach, opts.coachExtra || {});
  busy(true);
  try {
    await Store.update("gym.json", { ...GYM_DEFAULTS }, (d) => { for (const k of Object.keys(GYM_DEFAULTS)) if (!(k in d)) d[k] = clone(GYM_DEFAULTS[k]); Object.assign(d, clone(gym)); });
    await Store.update("coach.json", {}, (d) => { Object.assign(d, clone(coach)); });
    S.tab = "gym";
    await load();
  } finally { busy(false); }
}

// ---------------------------------------------------------------- the gym: session helpers (copied from the owner's app.js)
const gymBusy = (iso) => S.busy[iso] || null;
const planDay = () => today();
const gymWeek = (monday) => L.planWeek(S.gym, monday, planDay(), gymBusy, true, today());
const cap1 = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const pill = (kind, text) => el("span", { class: `pill ${kind}` }, text);
function sessionLabel(groups) {
  const set = new Set(groups);
  for (const sp of S.gym.splits) if (sp.groups.length === set.size && sp.groups.every((g) => set.has(g))) return sp.name;
  return cap1(groups.join(", "));
}
// {iso: what to train / what was trained} for done and planned gym days from today over n days
function gymLabels(n = 14) {
  const t0 = today(), out = {}, planned = [];
  for (let i = 0; i < n; i++) {
    const x = L.addDays(t0, i), e = gymWeek(L.mondayOf(x))[L.weekday(x)];
    if (e.status === G.DONE && S.gym.sessions[x]) out[x] = sessionLabel(S.gym.sessions[x]);
    if (e.status === G.PLANNED) planned.push(x);
  }
  for (const [x, i] of Object.entries(L.planSplits(S.gym, planned))) if (i >= 0) out[x] = S.gym.splits[i].name;
  for (const [x, gs] of Object.entries(S.gym.sessions)) if (!out[x]) out[x] = sessionLabel(gs);
  return out;
}
function workoutSummary(w) {
  if (!w) return "";
  const done = w.exercises.filter((e) => e.done && !L.isExtra(e));      // extras are not lifts (the owner, 16 Dec)
  const kcal = L.cardioKcal(w.cardio);
  return [done.length ? `${done.length} exercise${done.length === 1 ? "" : "s"}` : "",
    kcal ? `${kcal} kcal cardio` : ""].filter(Boolean).join(" · ");
}
function presetFor(groups, day = today()) {
  // the split's fixed lifts + this session's accessories (A / B alternate between sessions of the split)
  const set = new Set(groups);
  const sp = S.gym.splits.find((x) => x.groups.length === set.size && x.groups.every((g) => set.has(g)));
  if (sp) return L.sessionNames(S.gym, sp, day);
  const pair = L.catchUp(S.gym, day);           // the catch-up session: 2 split days in one
  if (pair) {
    const u = new Set(pair.flatMap((i) => S.gym.splits[i].groups));
    if (u.size === set.size && [...u].every((g) => set.has(g))) return L.mergedNames(S.gym, pair, day);
  }
  return [];
}
const repsText = (e) => (!e.done ? "" : e.sets ? L.setsText(e.sets) : L.weightText(e.kg) + (e.reps ? ` × ${e.reps}` : ""));

async function addAndOpen(day, groups, name, onClose) {
  let i = -1;
  if (await changeGym((g) => { i = L.gymActions.addExercise(g, day, { name }); })) {
    if (i >= 0) exerciseMenu(day, i, onClose);
  }
}

function exerciseList(day, onChange) {
  // tap an exercise to log or fix its weight
  const w = (S.gym.workouts || {})[day];
  if (!w || !w.exercises.length) return el("p", { class: "hint" }, "No exercises yet.");
  return el("ul", { class: "ex-list" }, ...w.exercises.map((e, i) => {
    const lw = e.done ? null : L.lastWeight(S.gym, e.name, day), co = e.done ? null : coachFor(e.name, day) || Draft.get(`swap:${day}:${e.name.toLowerCase()}`);
    return el("li", {}, el("button", { class: `ex-item ${e.done ? "" : "todo"}`, onclick: () => exerciseMenu(day, i, onChange) },
      el("span", { class: "grow" }, el("b", {}, (L.isExtra(e) || L.isNested(e) ? "+ " : "") + e.name),
        el("small", {}, (L.isExtra(e) || L.isNested(e) ? (e.extra_of ? `Extra with ${e.extra_of} · ` : "Extra · ") : "") + (e.done ? repsText(e) : co ? co.aim : lw ? `not started · last ${L.weightText(lw.kg)}` : "not started"))),
      el("span", { class: "count" }, e.done ? "✓" : "›")));
  }));
}

function sessionSheet(day) {
  // edit any session, today or earlier: its type, exercises (tap to fix the weight) and cardio
  const sugg = L.nextSplit(S.gym, day);
  const draftGroups = Draft.get(`session:${day}`);
  const picked = new Set(Array.isArray(draftGroups) ? draftGroups : S.gym.sessions[day] || (sugg >= 0 ? S.gym.splits[sugg].groups : []));
  let close;
  const same = (sp) => sp.groups.length === picked.size && sp.groups.every((g) => picked.has(g));
  const splitBtns = S.gym.splits.map((sp, i) => [sp, el("button", { onclick: () => { picked.clear(); sp.groups.forEach((g) => picked.add(g)); paint(); } },
    sp.name, i === sugg && !S.gym.sessions[day] ? el("small", {}, "next up") : null)]);
  const chipBtns = L.GROUPS.map((g) => [g, el("button", { class: "tog", onclick: () => { picked.has(g) ? picked.delete(g) : picked.add(g); paint(); } }, cap1(g))]);
  let painted = false;
  function paint() {
    if (painted) { const saved = S.gym.sessions[day] || []; Draft.set(`session:${day}`, saved.length === picked.size && saved.every((g) => picked.has(g)) ? null : [...picked]); }
    painted = true;
    for (const [sp, b] of splitBtns) b.classList.toggle("primary", same(sp));
    for (const [g, b] of chipBtns) { b.classList.toggle("on", picked.has(g)); b.setAttribute("aria-pressed", String(picked.has(g))); }
  }
  const list = el("div");
  const redraw = () => list.replaceChildren(exerciseList(day, redraw));
  redraw();
  const groups = () => L.GROUPS.filter((g) => picked.has(g));
  const addEx = async () => {
    if (!picked.size) return toast("Pick your session type first.");
    if (!S.gym.sessions[day] && !(await changeGym((g) => L.gymActions.logSession(g, day, groups())))) return;
    pickExercise(day, groups(), (n) => addAndOpen(day, groups(), n, redraw));
  };
  const cardio = cardioEditor(day);
  const save = async () => {
    if (!picked.size) return toast("Pick your session type: a split or at least one muscle group.");
    const gs = groups(), c = cardio.value();
    if (await changeGym((g) => { L.gymActions.logSession(g, day, gs); L.gymActions.setCardio(g, day, c); }, `Saved: ${sessionLabel(gs)}.`)) {
      cardio.discard(); Draft.clear(`session:${day}`); close();
    }
  };
  close = sheet(S.gym.sessions[day] ? "Edit session" : "What did you train?", `${dayName(day)} · exercises save as you log them`,
    el("div", { class: "split-grid" }, ...splitBtns.map(([, b]) => b)),
    el("h3", {}, "Or pick muscle groups"), el("div", { class: "tog-grid" }, ...chipBtns.map(([, b]) => b)),
    el("h3", {}, "Exercises"), list, el("button", { class: "ghost wide slim", onclick: addEx }, "+ Add exercise"),
    el("h3", {}, "Cardio"), cardio.node,
    el("div", { class: "row end" },
      (S.gym.done || []).includes(day) ? el("button", { class: "ghost danger", style: "margin-right:auto", onclick: () => {
        const undo = async () => { if (await changeGym((s) => L.gymActions.markDone(s, day, false), "Visit removed.")) { cardio.discard(); Draft.clear(`session:${day}`); close(); } };
        const sum = workoutSummary((S.gym.workouts || {})[day]);
        sum ? confirmSheet("Remove this visit?", `${dayName(day)} · ${sum} will be deleted.`, "Remove", undo) : undo();
      } }, "Remove visit") : null,
      el("button", { class: "ghost", onclick: () => { cardio.discard(); Draft.clear(`session:${day}`); close(); } }, "Close"),
      el("button", { class: "primary", onclick: save }, "Save")));
  paint();
}

function cardioSheet(day, when) {
  const ed = cardioEditor(day);
  let close;
  close = sheet("Cardio", "Calories from the machine. Tap Warm-up / Finisher to switch.", ed.node,
    el("div", { class: "row end" },
      el("button", { class: "ghost", onclick: () => { ed.discard(); close(); } }, "Cancel"),
      el("button", { class: "primary", onclick: async () => {
        if (await changeGym((g) => L.gymActions.setCardio(g, day, ed.value()), "Cardio saved.")) { ed.discard(); close(); }
      } }, "Save")));
  // nothing logged yet: start a row (a warm-up before any exercise, a finisher after)
  if (when ? !ed.value().some((x) => x.when === when) : !ed.value().length) ed.add(when || undefined);
}

function finishSheet(day) {
  const w = (S.gym.workouts || {})[day], sum = workoutSummary(w);
  const todo = w ? w.exercises.filter((e) => !e.done && !L.isExtra(e)).length : 0;
  confirmSheet("Finish session?", `${sessionLabel(S.gym.sessions[day] || [])}${sum ? ` · ${sum}` : " · nothing logged yet"}.` +
    (todo ? ` ${todo} exercise${todo === 1 ? "" : "s"} you didn't start will be left out.` : "") + " You can still edit it afterwards.",
    "Finish", () => changeGym((g) => L.gymActions.finishWorkout(g, day), "Session finished. Nice work."), "Keep going");
}

function liveCard(day) {
  // the session in progress: tap an exercise to log its weight; add more, cardio, finish
  const w = S.gym.workouts[day], groups = S.gym.sessions[day] || [];
  return el("section", { class: "card next live" },
    el("div", { class: "next-top", "data-key": "live" },
      el("div", { class: "grow" },
        el("div", { class: "caps" }, day === today() ? "Session in progress" : `Still open from ${dayName(day)}`),
        el("div", { class: "big" }, sessionLabel(groups)),
        el("div", { class: "sub" }, workoutSummary(w) || "Tap an exercise to log its weight."))),
    exerciseList(day),
    w.cardio.length ? el("p", { class: "hint" }, w.cardio.map(L.cardioText).join(" · ")) : null,
    el("button", { class: "primary wide", onclick: () => pickExercise(day, groups, (n) => addAndOpen(day, groups, n)) }, "+ Add exercise"),
    el("div", { class: "row live-tools" },
      el("button", { class: "ghost", onclick: () => cardioSheet(day) }, "+ Cardio"),
      el("button", { class: "ghost", onclick: () => sessionSheet(day) }, "Edit session"),
      el("button", { class: "ghost", onclick: () => finishSheet(day) }, "Finish session")));
}

// ---------------------------------------------------------------- render
let shownTab = null;
const tabScroll = {};
function render() {
  if (S.first || S.signedOut) return;                  // the Welcome screen / onboarding draw themselves
  if (shownTab && shownTab !== S.tab) tabScroll[shownTab] = window.scrollY;
  const main = $("main");
  const swap = shownTab !== S.tab || !main.querySelector(".gym-view");
  const kids = Tabs.view(S.tab);
  main.replaceChildren(el("div", { class: "gym-view", "data-tab": S.tab }, ...kids));
  if (swap) {                      // the view fades in only when the tab changes, not after every tap
    main.classList.remove("enter"); void main.offsetWidth; main.classList.add("enter");
    if (shownTab) window.scrollTo(0, tabScroll[S.tab] || 0);   // each tab keeps its place, as in iOS
    shownTab = S.tab;
  }
  const tabs = [...document.querySelectorAll("nav button[data-tab]")];
  tabs.forEach((b) => {
    b.classList.toggle("on", b.dataset.tab === S.tab);
    if (b.dataset.tab === S.tab) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");
  });
  $("nav").style.setProperty("--i", Math.max(0, tabs.findIndex((b) => b.dataset.tab === S.tab)));
  $("nav").hidden = false; $(".gym-profile").hidden = false;
  document.body.classList.remove("gym-welcome-on");
  Session.drawSession();                                // an open gym session follows what was just saved
  maybeReplan();
}

function chrome(on) { $("nav").hidden = !on; $(".gym-profile").hidden = !on; }

// WP9: signed out. The app name, one line, the sign-in button, and a way to get an account.
function welcomeScreen(error, invite) {
  if (USE_RD && !DEMO) return Account.welcome(error, invite);
  S.signedOut = true;
  chrome(false);
  document.body.classList.add("gym-welcome-on");
  $("main").replaceChildren(el("section", { class: "gym-welcome" },
    el("img", { src: "icon-192.png?v=2", alt: "", width: 96, height: 96 }),
    el("h1", {}, "Rhythm GO"),
    el("p", { class: "lead" }, "Your gym coach. Logs your sets, plans your next session."),
    error ? el("p", { class: "late" }, error) : null,
    CONFIG.clientId ? el("button", { class: "primary big", onclick: () => Auth.login() }, "Sign in with Microsoft")
      : el("p", { class: "late" }, "Not set up yet: add the app's client ID to config.js."),
    el("p", { class: "small" }, "No Microsoft account? Make a free one at ", el("a", { href: "https://outlook.com", target: "_blank", rel: "noopener" }, "outlook.com"))));
}

// ---------------------------------------------------------------- start
async function start() {
  document.documentElement.classList.add("phone");      // phone.css styles everything under html.phone
  document.addEventListener("touchstart", () => {}, { passive: true });   // lets iOS show pressed buttons the moment you touch
  for (const b of document.querySelectorAll("nav button[data-tab]")) b.addEventListener("click", () => {
    if (S.tab === b.dataset.tab) {          // as in iOS: tapping the open tab goes back to its top
      window.scrollTo({ top: 0, behavior: calm.matches ? "auto" : "smooth" });
      return;
    }
    S.tab = b.dataset.tab; render();
  });
  $(".gym-profile").addEventListener("click", () => Tabs.profile());
  if (!DEMO && USE_RD) {
    const invite = Account.takeInvite();                // #invite=CODE from the link: used, and gone from the address bar at once
    addEventListener("rd-signed-out", () => {           // the server no longer knows this phone: back to the signed-out screen
      clearTimeout(flushGym.timer);
      if (typeof Settings !== "undefined") Settings.close();
      welcomeScreen("You were signed out. Please sign in again.");
    });
    if (!RD.signedIn()) return welcomeScreen(null, invite);
    if (!(await Account.gate())) return;                // a recovery code or privacy screen took over
  } else if (!DEMO) {
    try { await Auth.handleRedirect(); } catch (e) { return welcomeScreen(e.message); }
    if (!Auth.signedIn()) return welcomeScreen();
  }
  restoreGQ();                // gym changes this phone hasn't sent yet (flushed once the first load is done)
  // open on the last copy at once (and straight back into an open session), then update it behind
  if (!DEMO && loadCached()) { resumeSession(); await refresh(); }
  else await firstLoad();
  if (S.first) return firstRun();
  if (!S.cached) resumeSession();
  if (GQ.length) flushGym();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && GQ.length) flushGym();
    if (!document.hidden && (!S.loaded || Date.now() - S.loaded > 30000)) refresh();
  });
}

function firstRun() {
  chrome(false);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && !S.first && GQ.length) flushGym(); });
  startOnboarding();
}

// First load shows a placeholder, and a retry card if OneDrive can't be reached.
async function firstLoad() {
  const skel = (cls) => el("div", { class: `card skel ${cls || ""}`, "aria-hidden": "true" }, el("i"), el("i"), el("i"));
  $("main").replaceChildren(skel("head"), skel(), skel(), el("p", { class: "loading", role: "status" }, "Loading your plan…"));
  try { await load(); } catch (e) {
    console.error(e);
    $("main").replaceChildren(el("section", { class: "card center" },
      bubble("alert"),
      el("h2", {}, USE_RD ? "Couldn't reach Rhythm's server" : "Couldn't reach OneDrive"), el("p", {}, e.message || String(e)),
      el("button", { class: "primary", onclick: () => { firstLoad().then(() => { if (S.first) firstRun(); }); } }, "Try again")));
  }
}

function resumeSession() {
  // a session left open (app closed by mistake): go straight back to it, on the exercise you were logging
  if (!S.loaded && !S.cached) return;                  // gym data didn't load: keep every draft
  const live = L.openWorkout(S.gym);
  Draft.tidy(live ? [live] : []);
  if (!live) return;
  S.tab = "gym"; render();
  const o = Draft.get("open"), w = S.gym.workouts[live];
  let i = o && o.day === live && o.name ? w.exercises.findIndex((e) => e.name.toLowerCase() === String(o.name).toLowerCase()) : -1;
  if (i >= 0 && w.exercises[i].done) i = -1;           // a finished exercise: back to the list, never into its set rows
  if (o && o.day === live) Session.session(live, i);   // back in the full-screen session you left
}

// ---------------------------------------------------------------- demo (localhost ?demo only)
// ?demo: no gym.json at all, so the first run (onboarding) can be tried. ?demo=seeded: a friend with 12 weeks of history (demo.js).
function demoStore() {
  const files = {};
  let ready = null;
  const seed = () => ready || (ready = (async () => {
    if (new URLSearchParams(location.search).get("demo") !== "seeded") return;
    await new Promise((ok, no) => { const s = document.createElement("script"); s.src = "demo.js?v=1"; s.onload = ok; s.onerror = () => no(new Error("demo.js missing")); document.head.append(s); });
    Object.assign(files, DemoSeed.make(L.localToday()));
  })());
  const copy = (x) => JSON.parse(JSON.stringify(x));
  return {
    async readJSON(name, fallback) { await seed(); return { data: copy(files[name] ?? fallback), etag: "1" }; },
    async update(name, fallback, fn) { await seed(); const d = copy(files[name] ?? fallback); const result = fn(d); files[name] = d; return { data: copy(d), result }; },
    async appendLine() { /* nothing in this app writes text lines */ },
  };
}

// start once every script has run (tabs.js and onboarding.js come after this file)
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
// On the phone: keep the app's own files on it (sw.js), so it opens without waiting for the network.
if (!ON_PC && "serviceWorker" in navigator) {
  addEventListener("load", () => navigator.serviceWorker.register("sw.js").catch((e) => console.error(e)));
}
