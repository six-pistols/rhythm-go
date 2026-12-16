// Train tab of Rhythm GO (Figma 61:275): schedule card (tab-schedule.js), one gradient hero (today's or the next session), "This week" ring,
// muscles (days since trained), recent sessions. Every number comes from S.coach, S.gym or logic.js. No steps (no Apple Health).
// Loaded after tabs.js, which keeps Tabs.startSession and routes the Train tab here: TabTrain.view() -> array of nodes.
"use strict";

const TabTrain = (() => {
  const SVGNS = "http://www.w3.org/2000/svg";
  const P = {
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    cal: '<rect x="3" y="4" width="18" height="17" rx="2.5"/><path d="M3 10h18M8 2v4M16 2v4"/>',
    flame: '<path d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.4 1.2-4 2.6-5.2.2 1.7 1 2.7 2.1 3.2C11.2 9 11 6 12 3z"/>',
    walk: '<path d="M4 12h3l2-5 4 10 2-5h5"/>',
    play: '<path d="M8 5.5v13l11-6.5z"/>',
    scale: '<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M8 9.5a5 5 0 0 1 8 0l-2.2 2.5h-3.6z"/>',
    trend: '<path d="M4 17l5-5 4 4 7-8M15 8h5v5"/>',
    chev: '<path d="M9 5l7 7-7 7"/>',
    bars: '<path d="M5 20V12M12 20V5M19 20v-5"/>',
    ruler: '<rect x="2.5" y="8" width="19" height="8" rx="1.5"/><path d="M6.5 8v3M10 8v4M13.5 8v3M17 8v4"/>',
    book: '<path d="M5 4h12a2 2 0 0 1 2 2v14H7a2 2 0 0 1-2-2zM5 18a2 2 0 0 1 2-2h12"/>',
    coach: '<path d="M4 5h16v11H9.5L5.5 19.5V16H4z"/>',
  };
  // GYM_DEFAULTS carries a 17:00 for the owner's engine; the friend sees a time only when he or she set one (gym.time_set)
  const userTime = () => (S.gym.time_set && S.gym.time ? S.gym.time : "");
  const ico = (name, cls = "gt-i") => { const s = document.createElementNS(SVGNS, "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", cls); s.setAttribute("aria-hidden", "true"); s.innerHTML = P[name]; return s; };
  const kgNum = (kg) => String(+kg);
  const first = (name) => String(name).split(/[\s,&+]+/)[0];
  const sec = (title, right) => el("div", { class: "gt-sec" }, el("h3", {}, title), right || null);

  // ---------------------------------------------------------------- hero
  const lastKg = (x) => (x.last_kg != null ? `${kgNum(x.last_kg)} kg` : "");
  function liftRight(x) {
    const t = Session.target(x.name) || x, range = Array.isArray(t.range) ? Session.dash(t.range) : "";
    if (t.kind === "bodyweight" || t.scale === "bodyweight") return `Bodyweight${range ? ` × ${range}` : ""}`;
    if (t.target == null) return range ? `Find a ${range.split("–")[0]}-rep weight` : "Find your weight";
    const unit = t.scale === "assist" ? "kg help" : "kg";
    return `${kgNum(t.target)} ${unit}${range ? ` × ${range}` : ""}`;
  }
  function liftNote(x) {
    const t = Session.target(x.name) || x;
    if (t.kind === "up") return t.last_kg != null ? `Up from ${kgNum(t.last_kg)} kg` : "A step up";
    if (t.kind === "more") return "One more rep than last time";
    if (t.kind === "down") return t.aim && /reset/i.test(t.aim) ? "Reset, then build back up" : "A bit lighter this time";
    return "";
  }
  function liftRow(x, i) {
    const note = liftNote(x), row = el("div", { class: "gt-lift" },
      el("span", { class: "gt-n" }, String(i + 1)),
      el("div", { class: "gt-lm" }, el("b", {}, Session.shortEx(x.name)), note ? el("small", {}, note) : null),
      el("span", { class: "gt-lr" }, liftRight(x)));
    row.setAttribute("role", "button"); row.tabIndex = 0;
    const go = () => openLift(x.name);
    row.addEventListener("click", go);
    row.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } });
    return row;
  }
  function extraRow(kind, title, right, why) {
    return el("div", { class: "gt-lift gt-extra" }, el("span", { class: "gt-n amber" }, ico("flame", "gt-i sm")),
      el("div", { class: "gt-lm" }, el("b", {}, title), why ? el("small", { class: "amber" }, why) : null), right ? el("span", { class: "gt-lr" }, right) : null);
  }
  function coachLine(c, items) {
    if (c.easy && c.easy.text) return `${c.easy.title ? c.easy.title + ": " : ""}${c.easy.text}`;
    const main = items[0], parts = [];
    if (main && main.aim) parts.push(/[.!?]$/.test(main.aim) ? main.aim : main.aim + ".");
    if (c.finisher) parts.push(c.finisher.replace(/^Finisher:\s*/i, "Finish with ") + ".");
    return parts.join(" ");
  }
  function nextDate(t0) {
    const mon = L.mondayOf(t0);
    for (let i = 0; i < 14; i++) {
      const x = L.addDays(t0, i), e = gymWeek(L.mondayOf(x))[L.weekday(x)];
      if (e.status === L.GYM.PLANNED) return x;
    }
    return null;
  }
  function hero(t0) {
    const c = S.coach || {}, live = L.openWorkout(S.gym);
    if (live && S.gym.sessions[live]) {
      return el("section", { class: "gt-hero" }, el("div", { class: "gt-tags" }, el("span", { class: "gt-tag ok" }, live === t0 ? "In progress" : `Open from ${dayName(live)}`)),
        el("h2", {}, sessionLabel(S.gym.sessions[live])), el("p", { class: "gt-meta" }, "You have a session open. Pick up where you left off."),
        el("button", { class: "gt-cta", onclick: () => Session.session(live) }, ico("play"), "Continue session"));
    }
    if (L.finishedOn && L.finishedOn(S.gym, t0)) {
      return el("section", { class: "gt-hero" }, el("div", { class: "gt-tags" }, el("span", { class: "gt-tag ok" }, "Trained today")),
        el("h2", {}, sessionLabel(S.gym.sessions[t0] || [])), el("p", { class: "gt-meta" }, workoutSummary((S.gym.workouts || {})[t0]) || "Nice work."),
        el("button", { class: "gt-cta ghost", onclick: () => sessionSheet(t0) }, "Edit today's session"));
    }
    const items = c.items || [];
    if (!items.length) {
      return el("section", { class: "gt-hero" }, el("h2", {}, "Your next session"), el("p", { class: "gt-meta" }, "The coach is working out your next session. Reopen the app in a moment."));
    }
    const nd = nextDate(t0), when = !nd || nd === t0 ? "Today" : nd === L.addDays(t0, 1) ? "Tomorrow" : dayName(nd);
    // no heavy / light tag until that lift has a logged session (the first one reads "Find your weight")
    const main = items[0], logged = main && (main.last_kg != null || main.last_reps != null);
    const dayTag = logged && main.day === "heavy" ? "Heavy day" : logged && main.day === "light" ? "Light day" : null;
    const fin0 = c.cardio && c.cardio.finisher, warm = c.cardio && c.cardio.warmup_kcal;
    const fin = fin0 && fin0.kcal > 50 ? { ...fin0, ...L.finisherGym(S.gym, nd || t0) } : fin0;   // the same helper as the plan review and the session
    const mach = (/Finisher:\s*([A-Za-z]+)/.exec(c.finisher || "") || [])[1] || "Cardio";
    const line = coachLine(c, items);
    const kids = [
      el("div", { class: "gt-tags" }, el("span", { class: "gt-tag ok" }, `${when}${userTime() && nd ? ` · ${userTime()}` : ""}`), dayTag ? el("span", { class: "gt-tag mut" }, dayTag) : null),
      el("h2", {}, c.split || sessionLabel(c.groups || [])),
      el("p", { class: "gt-meta" }, ico("list"), `${items.length} lift${items.length === 1 ? "" : "s"}${c.finisher ? " + finisher" : ""}`,
        c.estimate && c.estimate.minutes ? [el("i", {}, "·"), ico("clock"), `About ${c.estimate.minutes} min`] : null),
      line ? el("div", { class: "gt-say" }, el("span", { class: "gt-av" }, "C"), el("p", {}, line)) : null,
      el("div", { class: "gt-lifts" },
        warm ? extraRow("warm", "Warm-up", `${warm} kcal`, "Before your first set") : null,
        ...items.map(liftRow),
        c.finisher ? extraRow("fin", `${mach} finisher`, fin ? `Level ${fin.level} · ${fin.kcal} kcal` : "", c.finisher_note || "Cardio after your last lift") : null),
      el("button", { class: "gt-cta", onclick: () => Tabs.startSession() }, ico("play"), "Start session"),
      el("button", { class: "gt-link", onclick: () => sessionSheet(t0) }, "Log a finished session instead"),
    ];
    return el("section", { class: "gt-hero" }, ...kids);
  }

  // ---------------------------------------------------------------- this week
  function ringSvg(pct, size, stroke, color) {
    const r = (size - stroke) / 2, C = 2 * Math.PI * r, v = Math.max(0, Math.min(1, pct || 0)), s = document.createElementNS(SVGNS, "svg");
    s.setAttribute("viewBox", `0 0 ${size} ${size}`); s.setAttribute("class", "gt-ringsvg"); s.setAttribute("aria-hidden", "true");
    s.innerHTML = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-opacity=".18" stroke-width="${stroke}"/>` +
      (v > 0 ? `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${color}" stroke-width="${stroke}" stroke-linecap="round" stroke-dasharray="${(C * v).toFixed(1)} ${C.toFixed(1)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>` : "");
    return s;
  }
  const bar = (pct, color) => el("div", { class: "gt-bar" }, el("i", { style: `width:${Math.round(Math.max(0, Math.min(1, pct)) * 100)}%;background:${color}` }));
  function weekRing(t0) {
    const goal = Number(S.gym.goal) || 0, n = L.weekCount(S.gym, L.mondayOf(t0)), ws = L.weighStatus(S.gym, t0);
    const every = Number(S.gym.weigh_every) || 14, bs = ((S.coach || {}).board || {}).strength || {}, head = bs.headline || {};
    const wLine = !ws.last ? "No weigh-ins yet" : ws.due ? "Due today" : `Next in ${L.daysBetween(t0, ws.next)} day${L.daysBetween(t0, ws.next) === 1 ? "" : "s"}`;
    const wPct = !ws.last ? 0 : ws.due ? 1 : Math.min(1, ws.days / every);
    const metric = (icon, color, title, value, pct, foot) => el("div", { class: "gt-metric" },
      el("div", { class: "gt-mrow" }, el("span", { class: "gt-sq", style: `background:${color}` }, ico(icon, "gt-i sm")), el("b", {}, title), el("span", { class: "gt-mv" }, value)),
      pct != null ? bar(pct, color) : null, foot ? el("small", {}, foot) : null);
    const ready = head.tone != null || (bs.rows || []).some((r) => !r.building);
    return el("section", { class: "gt-card gt-weekring" },
      el("div", { class: "gt-ring" }, ringSvg(goal ? n / goal : 0, 104, 11, "#8fe3b5"),
        el("div", { class: "gt-ringtxt" }, el("b", {}, `${n}/${goal || "?"}`), el("small", {}, "sessions this week"))),
      el("div", { class: "gt-metrics" },
        metric("scale", "#6b7cff", "Weigh-ins", ws.last ? `Every ${every} days` : "Not yet", wPct, wLine),
        metric("trend", "#b07a2a", "Strength", ready ? (head.verdict || "Moving") : "Building", null, bs.sub || "Your trend shows after a few sessions of each lift")));
  }

  // ---------------------------------------------------------------- muscles
  function muscles(t0) {
    const gd = L.groupDays(S.gym, t0);
    return el("div", { class: "gt-muscles" }, ...L.GROUPS.map((g) => {
      const d = gd[g], never = d == null, due = !never && d >= 5;
      const state = never ? "Not yet" : d >= 5 ? "Due" : d >= 3 ? "Ready" : "Recovering";
      return el("div", { class: "gt-mt" }, el("small", {}, cap1(g)),
        el("div", { class: "gt-md" }, el("b", { class: due ? "due" : "" }, never ? "–" : String(d)), el("span", {}, never ? "" : d === 1 ? "day" : "days")),
        el("small", { class: due ? "amber" : "dim" }, state));
    }));
  }

  // ---------------------------------------------------------------- recent sessions
  function recent() {
    const days = Object.keys(S.gym.sessions || {}).filter((x) => (S.gym.done || []).includes(x)).sort().reverse().slice(0, 3);
    const openDay = (x) => (window.WorkoutHistory ? WorkoutHistory.openDay(x, { onEdit: sessionSheet }) : sessionSheet(x));
    const total = window.WorkoutHistory ? WorkoutHistory.sessions(S.gym, S.coach).length : 0;
    if (!days.length) return el("div", { class: "gt-card gt-empty" }, el("p", {}, "Your finished sessions will show here. Start your first one above."));
    const all = total > 0 ? el("div", { class: "gt-row", role: "button", tabindex: "0", "aria-label": `See all ${total} sessions: your workout history`,
      onclick: () => WorkoutHistory.openList({ onEdit: sessionSheet }), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); WorkoutHistory.openList({ onEdit: sessionSheet }); } } },
      el("div", { class: "gt-lm" }, el("b", {}, `See all ${total} sessions`)), ico("chev", "gt-i chev")) : null;
    return el("div", { class: "gt-card gt-list" }, ...days.map((x) => {
      const w = (S.gym.workouts || {})[x], done = w ? w.exercises.filter((e) => e.done && !L.isExtra(e)).length : 0, kcal = w ? L.cardioKcal(w.cardio) : 0;
      const sub = [done ? `${done} lift${done === 1 ? "" : "s"}` : "", kcal ? `${kcal} kcal cardio` : ""].filter(Boolean).join(" · ") || "Logged";
      const row = el("div", { class: "gt-row", role: "button", tabindex: "0", onclick: () => openDay(x), onkeydown: (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openDay(x); } } },
        el("div", { class: "gt-date" }, el("small", {}, L.NAMES[L.weekday(x)].toUpperCase()), el("b", {}, String(Number(x.slice(8))))),
        el("div", { class: "gt-lm" }, el("b", {}, sessionLabel(S.gym.sessions[x])), el("small", {}, sub)), ico("chev", "gt-i chev"));
      return row;
    }), all);
  }

  function view() {
    const t0 = today(), [, m, d] = t0.split("-").map(Number);
    return [Tabs.head("Train", `${L.LONG[L.weekday(t0)]} ${d} ${L.MONTHS[m - 1]}`),
      TabSchedule.build(t0, render), hero(t0),
      sec("This week"), weekRing(t0),
      sec("Muscles · days since trained"), muscles(t0),
      sec("Recent sessions"), recent()];
  }
  return { view, ico, ringSvg, bar, sec, kgNum };
})();
