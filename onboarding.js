// First run of Rhythm GO (WP6). app-gym.js firstRun() calls startOnboarding() when you are signed in and OneDrive has no
// "Rhythm GO/gym.json". It owns <main> until it is done; the tab bar and profile button stay hidden meanwhile.
//
// Flow (Coach C, UPDATE 14 Dec): Experience -> Days (a New lifter 2-4 only) -> Train alone? -> Go-to cardio -> About you (optional)
//   -> Plan review (built live by CoachProgram.buildProgram; Swap = swapsForSlot / applySwap; "Anything to avoid?" is a screen that
//   rebuilds with answers.avoid, which runs applyAvoid and lists its change lines) -> Know any lifts? (optional, after confirming).
// Finish: applyProgram(prog, {about, coachExtra: {setup incl. answers}, gymExtra: {first weigh-in}}) writes gym.json + coach.json and
//   shows Train. Answers are kept in localStorage "rgym.onb" after every tap, so a reload resumes on the same screen.
// Numbers are typed on the screen's own number pad (the Pad in session.js is private to a live session, so it is not reusable here).
"use strict";

const Onb = (() => {
  const KEY = "rgym.onb";
  const STEPS = ["experience", "days", "alone", "cardio", "about", "plan", "avoid", "known"];
  const COUNTED = 5;                                   // "Step N of 5": the five question screens
  const EXP = [
    { id: "new", name: "New", sub: "Under 6 months of lifting", tile: "teal", ic: "spark" },
    { id: "returning", name: "Returning after a break", sub: "Coach C eases you back in", tile: "indigo", ic: "clock" },
    { id: "regular", name: "Training regularly", sub: "1+ year of steady sessions", tile: "purple", ic: "trend" },
  ];
  const CARDIO = [
    { id: "stairmaster", name: "Stairmaster", tile: "teal", ic: "stairs" }, { id: "bike", name: "Bike", tile: "indigo", ic: "bike" },
    { id: "incline_walk", name: "Incline walk", tile: "amber", ic: "incline" }, { id: "rower", name: "Rower", tile: "purple", ic: "rower" },
    { id: "cross_trainer", name: "Cross-trainer", tile: "teal", ic: "cross" }, { id: "running", name: "Running", tile: "indigo", ic: "shoe" },
  ];
  const ABOUT = [
    { key: "height_cm", label: "Height", unit: "cm", tile: "teal", ic: "ruler", dec: 0, min: 100, max: 250, show: (v) => String(v) },
    { key: "weight_kg", label: "Weight", unit: "kg", tile: "indigo", ic: "scale", dec: 1, min: 30, max: 300, show: (v) => Number(v).toFixed(1) },
    { key: "target_kg", label: "Target weight", unit: "kg", tile: "amber", ic: "flag", dec: 1, min: 30, max: 300, show: (v) => Number(v).toFixed(1) },
  ];
  const SVG = {
    spark: '<path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    trend: '<path d="M3.5 17l5.5-5.5 3.5 3.5 7.5-7.5M15 7.5h5V12.5"/>',
    person: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.4 3.6-5 7-5s6.2 1.6 7 5"/>',
    people: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3 19.5c.7-3 3-4.6 6-4.6s5.3 1.6 6 4.6"/><circle cx="17" cy="9.5" r="2.6"/><path d="M17 14.6c2.2.1 3.7 1.5 4.3 3.9"/>',
    stairs: '<path d="M4 19h4v-4h4v-4h4V7h4"/>',
    bike: '<circle cx="6" cy="16" r="3.5"/><circle cx="18" cy="16" r="3.5"/><path d="M6 16l4-8h5l3 8M10 8H8M13 12H8"/>',
    incline: '<path d="M3 19l17-6"/><circle cx="14" cy="6.5" r="1.7"/><path d="M10 14l2.5-5 3 2"/>',
    rower: '<path d="M3 17h13l3-4"/><circle cx="9" cy="8" r="1.7"/><path d="M9 10l3 3M12 13h4"/>',
    cross: '<path d="M8 3l1.5 11M16 3l-1.5 11"/><rect x="7" y="14" width="10" height="6" rx="3"/>',
    shoe: '<rect x="6" y="4" width="5" height="9" rx="2.5"/><rect x="13" y="8" width="5" height="9" rx="2.5"/><path d="M8.5 16v2M15.5 20v1"/>',
    none: '<circle cx="12" cy="12" r="8.5"/><path d="M6 18L18 6"/>',
    ruler: '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 8v3M11 8v4M15 8v3M19 8v4"/>',
    scale: '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8.5 10a4.5 4.5 0 0 1 7 0l-2 2.5h-3z"/>',
    flag: '<path d="M6 21V4M6 5h12l-2.5 4 2.5 4H6"/>',
    dumbbell: '<path d="M7 12h10M3.5 9.5v5M20.5 9.5v5"/><rect x="5" y="7" width="2.6" height="10" rx="1"/><rect x="16.4" y="7" width="2.6" height="10" rx="1"/>',
    list: '<path d="M9 6.5h11M9 12h11M9 17.5h11M4 6.5h.01M4 12h.01M4 17.5h.01"/>',
    heart: '<path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z"/>',
    swap: '<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>',
    flame: '<path d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2.4 1.2-4 2.6-5.2.2 1.7 1 2.7 2.1 3.2C11.2 9 11 6 12 3z"/>',
    back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
    chev: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
    check: '<path d="M5.5 12.5l4.3 4.3L18.5 8"/>',
  };
  const svg = (name, cls) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", `onb-i${cls ? ` ${cls}` : ""}`); s.setAttribute("aria-hidden", "true"); s.innerHTML = SVG[name]; return s; };
  const tile = (color, ic, size) => el("span", { class: `onb-tile ${color}${size ? ` ${size}` : ""}` }, svg(ic));
  const lc = (x) => String(x || "").toLowerCase();
  const arr = (x) => (Array.isArray(x) ? x : x ? [x] : []);
  const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);

  // ------------------------------------------------------------------ state (kept in localStorage after every change)
  let st = null;
  const fresh = () => ({ step: "experience", a: { avoid: { areas: [], lifts: [] }, about: {}, known: [] }, swaps: [] });
  function load() {
    try {
      const x = JSON.parse(localStorage.getItem(KEY) || "null");
      if (x && x.a && STEPS.includes(x.step)) { x.a.avoid = x.a.avoid || { areas: [], lifts: [] }; x.a.about = x.a.about || {}; x.a.known = x.a.known || []; x.swaps = x.swaps || []; return x; }
    } catch (e) { /* damaged: start again */ }
    return fresh();
  }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* storage full or private mode: the flow still works */ } };
  const go = (step) => { st.step = step; save(); draw(); window.scrollTo(0, 0); };
  const prevOf = (step) => (step === "avoid" || step === "known" ? "plan" : STEPS[STEPS.indexOf(step) - 1] || null);

  // ------------------------------------------------------------------ the plan (live from buildProgram, plus the swaps made on top)
  const aboutNow = () => {
    const o = {}, b = st.a.about || {};
    for (const f of ABOUT) if (b[f.key] != null && Number(b[f.key]) > 0) o[f.key] = Number(b[f.key]);
    return Object.keys(o).length ? o : null;
  };
  function answersNow() {
    const a = st.a;
    return { experience: a.experience, days: a.days, alone: a.alone !== false, cardio: a.cardio || "none", avoid: clone(a.avoid), about: aboutNow() || undefined,
      known: clone(a.known || []), today: today() };
  }
  function plan() {
    const ans = answersNow(), prog = CoachProgram.buildProgram(ans), kept = [];
    const r = CoachProgram.applySwaps(prog.program_def, prog.ranges, st.swaps, ans);   // a swap an avoid has overtaken is dropped, and said so
    prog.program_def = r.program_def; prog.ranges = r.ranges; 
    if (r.kept.length !== st.swaps.length) {   // keep the sentence on screen after the swap itself is gone
      st.lost = (st.lost || []).concat(r.dropped.filter((d) => !(st.lost || []).some((l) => l.text === d.text)));
      st.swaps = r.kept; save();
    }
    prog.start_weights = CoachProgram.startWeights(ans.known, prog.program_def);
    prog.cues = CoachProgram.cuesFor(prog.program_def, { alone: ans.alone, experience: prog.experience });
    return { prog, ans };
  }
  // The rows of a day: names that take turns share a row. -> [{names, kind: "lift" | "extra", rotates}]
  function dayRows(def, split) {
    const rows = [];
    for (const n of arr(def.presets[split])) rows.push({ names: [n], kind: "lift" });
    const sets = def.accessories[split] || [], width = Math.max(0, ...sets.map((s) => s.length));
    for (let i = 0; i < width; i++) {
      const names = [...new Set(sets.map((s) => s[i]).filter(Boolean))];
      if (names.length) rows.push({ names, kind: "lift" });
    }
    for (const e of arr(def.tail[split])) { const names = arr(e); if (names.length) rows.push({ names, kind: "extra", rotates: Array.isArray(e) && names.length > 1 }); }
    return rows;
  }
  const roleOf = (def, split, name) => { const s = CoachProgram.slots(def).find((z) => z.split === split && lc(z.name) === lc(name)); return s ? s.role : "accessory"; };
  function metaOf(prog, ans, split, names) {
    const out = [];
    for (const n of names) {
      const role = roleOf(prog.program_def, split, n), r = CoachProgram.repsFor(role, ans);
      const extra = (prog.extra_sets || []).filter((e) => e.split === split && lc(e.name) === lc(n)).reduce((t, e) => t + e.sets, 0);
      const sets = (CoachProgram.SETS[role] || 3) + extra;
      const t = `${sets} × ${r.heavy ? r.range.join("-") : r.text}`;          // no heavy / light tag before the lift has a logged session
      if (!out.includes(t)) out.push(t);
    }
    return out.join(" / ");
  }
  const mainsOf = (prog) => {            // the lifts the Known lifts screen asks for: the plan's main presses and squats, up to 4
    const out = [];
    for (const s of CoachProgram.slots(prog.program_def)) if (s.role === "main" && !out.includes(s.name)) out.push(s.name);
    return out.slice(0, 4);
  };

  // ------------------------------------------------------------------ pieces
  function topBar(o = {}) {
    const back = prevOf(st.step);
    return el("div", { class: "onb-top" },
      el("button", { class: "onb-back", type: "button", "aria-label": back ? "Back to the previous screen" : "Back", style: back ? null : "visibility:hidden", onclick: () => back && go(back) }, svg("back")),
      o.progress != null ? el("div", { class: "onb-prog" },
        el("div", { class: "onb-track", role: "progressbar", "aria-label": "Setup progress", "aria-valuemin": 0, "aria-valuemax": COUNTED, "aria-valuenow": o.progress },
          el("i", { style: `width:${Math.min(1, o.progress / COUNTED) * 100}%` })),
        el("small", {}, o.caption)) : el("span", { class: `onb-prog${o.crumb ? " onb-crumb" : ""}` }, o.crumb || ""),
      o.skip ? el("button", { class: "onb-skip", type: "button", "aria-label": o.skipLabel, onclick: o.skip }, "Skip") : null);
  }
  const head = (title, sub) => el("header", { class: "onb-head" }, el("h1", {}, title), sub ? el("p", {}, sub) : null);
  const coachNote = (text, cls) => el("p", { class: `onb-note${cls ? ` ${cls}` : ""}` }, el("b", { class: "onb-c", "aria-hidden": "true" }, "C"), el("span", {}, text));
  const footer = (label, onclick, disabled, aria) => el("div", { class: "onb-foot" }, el("button", { class: "primary onb-go", type: "button", disabled: disabled ? "" : null, "aria-label": aria || null, onclick }, label));
  const radio = (on) => el("span", { class: `onb-radio${on ? " on" : ""}`, "aria-hidden": "true" }, on ? svg("check") : null);

  function sheetWrap(build, label) {
    const wrap = el("div", { class: "onb-sheet-wrap" });
    const onKey = (ev) => { if (ev.key === "Escape") close(); };
    const close = () => { wrap.classList.add("closing"); setTimeout(() => wrap.remove(), calm.matches ? 0 : 200); document.removeEventListener("keydown", onKey); };
    wrap.append(el("div", { class: "onb-sheet", role: "dialog", "aria-modal": "true", "aria-label": label }, el("i", { class: "onb-grab", "aria-hidden": "true" }), build(close)));
    wrap.addEventListener("click", (ev) => { if (ev.target === wrap) close(); });
    document.addEventListener("keydown", onKey);
    document.body.append(wrap);
  }

  // The number pad sheet: one or more fields (height; weight; kg and reps). The first digit replaces the old value.
  // fields: [{label, unit, value, dec, min, max}]; save(values | null) runs when every typed value is in range (null = all empty).
  function numberSheet({ title, sub, fields, saveLabel, save: onSave, clear }) {
    const vals = fields.map((f) => (f.value != null ? String(f.value) : ""));
    let cur = 0, fr = true, msg = "";
    sheetWrap((close) => {
      const out = el("div", { class: "onb-num" }), keys = el("div", { class: "onb-keys" });
      const paint = () => {
        out.replaceChildren(...fields.map((f, i) => el("button", { class: `onb-field${i === cur ? " on" : ""}`, type: "button", "aria-label": `${f.label}: ${vals[i] || "empty"} ${f.unit}`,
          onclick: () => { cur = i; fr = true; paint(); } }, el("small", {}, f.label), el("span", { class: vals[i] ? "" : "ghost" }, el("b", {}, vals[i] || "0"), el("i", {}, f.unit)))),
        el("p", { class: "onb-msg", role: "status" }, msg));
        keys.querySelector('[data-k="."]').disabled = !fields[cur].dec;
      };
      const press = (k) => {
        const f = fields[cur]; let v = fr ? "" : vals[cur]; msg = "";
        if (k === "back") v = fr ? "" : v.slice(0, -1);
        else if (k === ".") { if (!f.dec || v.includes(".")) return; v = `${v || "0"}.`; }
        else { const nv = v === "0" ? k : v + k; if (!(f.dec ? new RegExp(`^\\d{1,3}(\\.\\d{0,${f.dec}})?$`) : /^\d{1,3}$/).test(nv)) return; v = nv; }
        vals[cur] = v; fr = false; paint();
      };
      for (const k of ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"])
        keys.append(el("button", { class: `onb-key${k === "back" ? " fn" : ""}`, type: "button", "data-k": k, "aria-label": k === "back" ? "Delete" : k === "." ? "Decimal point" : k,
          onpointerdown: (ev) => { ev.preventDefault(); press(k); } }, k === "back" ? "⌫" : k));
      const done = () => {
        if (!vals.some(Boolean)) { if (onSave(null) !== false) close(); return; }
        const res = [];
        for (let i = 0; i < fields.length; i++) {
          const f = fields[i], n = parseFloat(vals[i]);
          if (!isFinite(n) || n < f.min || n > f.max) { msg = `${f.label}: type a number from ${f.min} to ${f.max} ${f.unit}.`; cur = i; fr = true; paint(); return; }
          res.push(n);
        }
        if (onSave(res) !== false) close();
      };
      const body = el("div", { class: "onb-sheet-body" }, el("h2", {}, title), sub ? el("p", { class: "onb-sub" }, sub) : null, out, keys,
        el("div", { class: "onb-sheet-btns" },
          clear ? el("button", { class: "onb-text", type: "button", onclick: () => { clear(); close(); } }, "Clear") : el("button", { class: "onb-text", type: "button", onclick: close }, "Cancel"),
          el("button", { class: "primary onb-save", type: "button", onclick: done }, saveLabel || "Save")));
      paint();
      return body;
    }, title);
  }

  // ------------------------------------------------------------------ question screens
  const optCard = (o, on, onclick) => el("button", { class: `onb-opt${on ? " on" : ""}`, type: "button", role: "radio", "aria-checked": on ? "true" : "false", onclick },
    tile(o.tile, o.ic), el("span", { class: "onb-txt" }, el("b", {}, o.name), el("small", {}, o.sub)), radio(on));

  function screenExperience() {
    const a = st.a;
    return [topBar({ progress: 1, caption: `Step 1 of ${COUNTED}` }), head("What's your experience?", "This sets how hard your first weeks are."),
      el("div", { class: "onb-opts", role: "radiogroup", "aria-label": "Your experience" },
        EXP.map((o) => optCard(o, a.experience === o.id, () => { a.experience = o.id; if (o.id === "new" && a.days > 4) a.days = null; save(); draw(); }))),
      footer("Continue", () => go("days"), !a.experience, "Continue to days a week")];
  }
  function screenDays() {
    const a = st.a, isNew = a.experience === "new", sug = isNew ? 3 : 4;
    const names = a.days ? CoachProgram.buildProgram({ experience: a.experience, days: a.days, alone: true, cardio: "none", today: today() }).splits.map((s) => s.name) : [];
    return [topBar({ progress: 2, caption: `Step 2 of ${COUNTED}` }), head("How many days a week?", "Pick a number you can keep up."),
      el("section", { class: "onb-hero" },
        el("p", { class: "onb-pill" }, el("b", { class: "onb-c", "aria-hidden": "true" }, "C"), `Coach C suggests ${sug} days`),
        el("div", { class: "onb-seg", role: "radiogroup", "aria-label": "Days a week" }, [2, 3, 4, 5].map((n) => {
          const off = isNew && n > 4;
          return el("button", { class: `onb-segb${a.days === n ? " on" : ""}`, type: "button", role: "radio", "aria-checked": a.days === n ? "true" : "false", disabled: off ? "" : null,
            "aria-label": `${n} days a week${off ? ", not available for a new lifter" : ""}`, onclick: () => { a.days = n; save(); draw(); } }, el("b", {}, String(n)), el("small", {}, "days"));
        })),
        isNew ? el("p", { class: "onb-cap" }, "New lifters: up to 4 days") : null,
        el("p", { class: "onb-cap" }, a.days ? `Your ${a.days} training days` : "Tap a number to see your days"),
        el("ol", { class: "onb-daylist" }, names.map((n, i) => el("li", {}, el("b", {}, String(i + 1)), n)))),
      footer("Continue", () => go("alone"), !a.days, "Continue to training partner")];
  }
  function screenAlone() {
    const a = st.a, isNew = a.experience === "new";
    const opts = [{ v: true, name: "Alone, no spotter", sub: "Machines and safety arms for the big presses", tile: "teal", ic: "person" },
      { v: false, name: "Usually with someone", sub: isNew ? "Machines first, barbell bench and squat come later" : "Barbell bench and squat", tile: "indigo", ic: "people" }];
    return [topBar({ progress: 3, caption: `Step 3 of ${COUNTED}` }), head("Do you train alone?", "This decides which big presses you get."),
      el("div", { class: "onb-opts", role: "radiogroup", "aria-label": "Training partner" }, opts.map((o) => optCard(o, a.alone === o.v, () => { a.alone = o.v; save(); draw(); }))),
      a.alone == null ? null : coachNote(a.alone || isNew ? `${a.alone ? "Training alone" : "Machines first"}, you stop 2-3 reps short of failure.` : "Training with someone, you stop 1-2 reps short of failure."),
      footer("Continue", () => go("cardio"), a.alone == null, "Continue to go-to cardio")];
  }
  function screenCardio() {
    const a = st.a, pick = (id) => { a.cardio = id; save(); draw(); };
    return [topBar({ progress: 4, caption: `Step 4 of ${COUNTED}` }), head("Your go-to cardio?", "Pick the machine you like most."),
      el("div", { class: "onb-machs", role: "radiogroup", "aria-label": "Go-to cardio" }, CARDIO.map((o) => el("button", { class: `onb-mach${a.cardio === o.id ? " on" : ""}`, type: "button", role: "radio",
        "aria-checked": a.cardio === o.id ? "true" : "false", onclick: () => pick(o.id) }, tile(o.tile, o.ic, "big"), el("b", {}, o.name), a.cardio === o.id ? el("span", { class: "onb-tick" }, svg("check")) : null))),
      el("div", { class: "onb-opts none", role: "radiogroup", "aria-label": "No cardio" }, optCard({ name: "None", sub: "Warm-up on the bike, no finisher", tile: "grey", ic: "none" }, a.cardio === "none", () => pick("none"))),
      el("p", { class: "onb-hint" }, svg("clock"), "Used for your warm-up and finisher"),
      footer("Continue", () => go("about"), !a.cardio, "Continue to about you")];
  }
  function screenAbout() {
    const a = st.a, b = a.about, any = ABOUT.some((f) => b[f.key] != null && Number(b[f.key]) > 0);
    const set = (f) => numberSheet({ title: f.label, sub: `In ${f.unit}`, fields: [{ label: f.label, unit: f.unit, value: b[f.key], dec: f.dec, min: f.min, max: f.max }], saveLabel: `Save ${lc(f.label)}`,
      save: (v) => { if (v) b[f.key] = v[0]; else delete b[f.key]; save(); draw(); },
      clear: b[f.key] != null ? () => { delete b[f.key]; save(); draw(); } : null });
    const rows = ABOUT.map((f) => el("button", { class: "onb-row", type: "button", "aria-label": `${f.label}: ${b[f.key] != null ? `${f.show(b[f.key])} ${f.unit}` : "not set"}. Tap to set it`, onclick: () => set(f) },
      tile(f.tile, f.ic), el("span", { class: "onb-lbl" }, f.label),
      b[f.key] != null ? el("span", { class: "onb-val" }, el("b", {}, f.show(b[f.key])), el("i", {}, f.unit)) : el("span", { class: "onb-add" }, "Add"), svg("chev", "onb-chev")));
    const note = b.weight_kg != null && b.target_kg == null ? "Add a target weight and Coach C can set kg goals."
      : b.weight_kg == null && b.target_kg != null ? "Add your weight and Coach C can set kg goals." : "Lets Coach C set kg goals. Skip it and you get strength trends only.";
    return [topBar({ progress: 5, caption: `Step 5 of ${COUNTED}`, skip: () => { a.about = {}; save(); go("plan"); }, skipLabel: "Skip about you and go to your plan" }),
      head("About you", "Optional. Tap a row to set it."), el("div", { class: "onb-group" }, rows), coachNote(note),
      footer("Continue", () => go("plan"), !any, "Continue to your plan")];
  }

  // ------------------------------------------------------------------ plan review
  function openSwap(prog, ans, split, names) {
    let which = names[0];
    sheetWrap((close) => {
      const body = el("div", { class: "onb-sheet-body" });
      const paint = () => {
        const opts = CoachProgram.swapsForSlot(prog.program_def, { split, name: which }, ans);
        const pick = (o) => {
          const prior = st.swaps.find((s) => s.split === split && lc(s.to) === lc(which));
          if (prior) { if (lc(prior.from) === lc(o.name)) st.swaps.splice(st.swaps.indexOf(prior), 1); else prior.to = o.name; } else st.swaps.push({ split, from: which, to: o.name });
          save(); close(); draw();
        };
        body.replaceChildren(...[el("div", { class: "onb-sheet-head" }, el("div", {}, el("h2", {}, `Swap ${which}`), el("p", { class: "onb-sub" }, `Currently ${metaOf(prog, ans, split, [which])} in ${split}`)),
            el("button", { class: "onb-text mint", type: "button", onclick: close }, "Cancel")),
          names.length > 1 ? el("div", { class: "onb-chips", role: "group", "aria-label": "Which lift to swap" }, names.map((n) => el("button", { class: `onb-chip${n === which ? " on" : ""}`, type: "button", "aria-pressed": n === which ? "true" : "false", onclick: () => { which = n; paint(); } }, n))) : null,
          el("div", { class: "onb-group flat" },
            el("div", { class: "onb-sw cur" }, el("span", { class: "onb-txt" }, el("b", {}, which), el("small", {}, "In your plan now")), radio(true)),
            opts.map((o) => el("button", { class: "onb-sw", type: "button", onclick: () => pick(o) },
              el("span", { class: "onb-txt" }, el("b", {}, o.name), el("small", {}, o.why), o.warn ? el("small", { class: "onb-warn" }, o.warn) : null), radio(false)))),
          opts.length ? null : el("p", { class: "onb-sub pad" }, "Nothing else fits this slot with your answers."),
          el("p", { class: "onb-foot-note" }, svg("swap"), "Swaps keep the same sets and reps")].filter(Boolean));
      };
      paint();
      return body;
    }, "Swap a lift");
  }

  const EXP_TAG = { new: "New lifter", returning: "Returning lifter", regular: "Training regularly" };
  function screenPlan() {
    const { prog, ans } = plan(), a = st.a, def = prog.program_def, about = aboutNow(), fin = prog.finisher;
    const phase = { cut: about && about.target_kg ? `Coach C aims for 0.25-0.5 kg a week toward ${about.target_kg} kg.` : "", hold: "Hold and build: your weight stays steady while the lifts go up.",
      gain: "Hold and build, plus eat a little more on training days.", strength_only: "" }[prog.phase] || "";
    const ramp = prog.experience === "returning" ? "Your first 2 weeks start easy, then the weights build." : prog.experience === "new" ? "Your first 4 weeks are machines first, with no failure sets." : "You start on the full plan; your first session finds your weights.";
    const hero = el("section", { class: "onb-hero plan" }, el("p", { class: "onb-over" }, "Built from your answers"), el("h2", {}, `Your plan · ${prog.days} days · about 60 min`),
      el("p", { class: "onb-tags" }, [EXP_TAG[prog.experience], ans.alone ? "Trains alone" : "Trains with someone", a.cardio === "none" ? "No go-to cardio" : fin.machine].map((t) => el("span", { class: "onb-tag" }, t))),
      coachNote([ramp, phase].filter(Boolean).join(" "), "inset"));
    const every = el("div", { class: "onb-group" },
      el("div", { class: "onb-row static" }, tile("teal", "clock"), el("span", { class: "onb-txt" }, el("b", {}, "Warm-up"), el("small", {}, `${prog.warmup.machine}, easy · about 5 min`))),
      el("div", { class: "onb-row static" }, tile("amber", "flame"), el("span", { class: "onb-txt" }, el("b", {}, "Finisher"),
        el("small", {}, fin.on ? `${fin.machine} ${L.finisherGymLine(S.first ? { done: [] } : S.gym, today())} · ${fin.per_week} sessions a week, on your shorter days` : "Off for now. Coach C suggests one when you want it."))));
    const dropped = st.lost || [];
    const changes = prog.avoid.changes.length || prog.avoid.warnings.length || dropped.length ? el("section", { class: "onb-changes", "aria-label": "What changed for what you avoid" },
      el("h3", {}, svg("heart"), "Changed for what you avoid"),
      el("ul", {}, [...prog.avoid.changes.map((c) => el("li", {}, c.removed ? `${c.from} removed: ${c.reason.replace(/^Removed: /, "")}.${c.extra_set ? ` One extra set goes to ${c.extra_set.name}.` : ""}` : c.reason)), ...prog.avoid.warnings.map((w) => el("li", { class: "warn" }, w)), ...dropped.map((d) => el("li", { class: "warn" }, d.text))])) : null;
    const days = prog.splits.map((sp, i) => {
      const rows = dayRows(def, sp.name).map((r) => {
        const meta = metaOf(prog, ans, sp.name, r.names);
        const swapBtn = el("button", { class: "onb-swap", type: "button", "aria-label": `Swap ${r.names.join(" or ")}`, onclick: () => openSwap(prog, ans, sp.name, r.names) }, svg("swap"), "Swap");
        if (r.kind === "extra") return el("div", { class: "onb-lift extra" }, el("span", { class: "onb-txt" }, el("small", {}, `Extra · ${r.names.join(" / ")}${r.rotates ? " (rotates)" : ""} · ${meta}`)), swapBtn);
        const sub = r.names.length === 2 ? `Alternates with ${r.names[1]}` : r.names.length > 2 ? `Rotates with ${r.names.slice(1).join(" and ")}` : prog.cues[r.names[0]] || null;
        return el("div", { class: "onb-lift" }, el("span", { class: "onb-txt" }, el("b", {}, r.names[0]), el("small", { class: "meta" }, meta), sub ? el("small", { class: "sub" }, sub) : null), swapBtn);
      });
      return [el("h3", { class: "onb-sec" }, el("span", {}, sp.name), el("small", {}, `Day ${i + 1}`)), el("div", { class: "onb-group" }, rows)];
    });
    const avoided = [...ans.avoid.areas, ...ans.avoid.lifts].map(cap).join(", ");
    return [topBar({ progress: COUNTED, caption: "All 5 steps done" }), head("Review your plan", "Tap Swap to change any lift."), hero, changes,
      el("h3", { class: "onb-sec" }, el("span", {}, "Warm-up and finisher")), every, days,
      el("div", { class: "onb-group avoid" }, el("button", { class: "onb-row", type: "button", onclick: () => go("avoid") }, tile("amber", "heart"),
        el("span", { class: "onb-txt" }, el("b", {}, "Anything to avoid?"), el("small", {}, avoided || "Customise lifts")), svg("chev", "onb-chev"))),
      footer("Start with this plan", () => go("known"))];
  }

  function screenAvoid() {
    const a = st.a, av = a.avoid;
    const pickLifts = () => {
      const { prog } = plan();
      const names = [...new Set([...CoachProgram.slots(prog.program_def).map((s) => s.name), ...CoachProgram.GROUPS.flatMap((g) => g.items.map((x) => x.name))])].sort((x, y) => x.localeCompare(y));
      const chosen = new Set(av.lifts.map(lc));
      sheetWrap((close) => {
        const list = el("div", { class: "onb-group flat scroll" });
        const paint = () => list.replaceChildren(...names.map((n) => el("button", { class: "onb-sw", type: "button", role: "checkbox", "aria-checked": chosen.has(lc(n)) ? "true" : "false",
          onclick: () => { if (chosen.has(lc(n))) chosen.delete(lc(n)); else chosen.add(lc(n)); paint(); } }, el("span", { class: "onb-txt" }, el("b", {}, n)), radio(chosen.has(lc(n))))));
        paint();
        return el("div", { class: "onb-sheet-body" }, el("div", { class: "onb-sheet-head" }, el("div", {}, el("h2", {}, "Lifts I don't want to do"), el("p", { class: "onb-sub" }, "Coach C swaps each one for a close match")),
          el("button", { class: "onb-text mint", type: "button", onclick: close }, "Cancel")), list,
          el("button", { class: "primary onb-save wide", type: "button", onclick: () => { av.lifts = [...chosen]; save(); close(); draw(); } }, "Done choosing lifts"));
      }, "Lifts I don't want to do");
    };
    return [topBar({ crumb: "Your plan" }), head("Anything to avoid?", "Optional. Tap any area that hurts or limits you."),
      el("h2", { class: "onb-h2" }, "Body areas"),
      el("div", { class: "onb-chips big", role: "group", "aria-label": "Body areas to avoid" }, CoachProgram.AREAS.map((ar) => el("button", { class: `onb-chip${av.areas.includes(ar) ? " amber" : ""}`, type: "button",
        "aria-pressed": av.areas.includes(ar) ? "true" : "false", onclick: () => { const i = av.areas.indexOf(ar); if (i >= 0) av.areas.splice(i, 1); else av.areas.push(ar); save(); draw(); } }, cap(ar)))),
      el("h2", { class: "onb-h2" }, "Lifts"),
      el("div", { class: "onb-group" }, el("button", { class: "onb-row", type: "button", onclick: pickLifts }, tile("purple", "list"),
        el("span", { class: "onb-txt" }, el("b", {}, "Lifts I don't want to do"), el("small", {}, av.lifts.length ? `${av.lifts.length} picked: ${av.lifts.map(cap).join(", ")}` : "None picked")), svg("chev", "onb-chev"))),
      coachNote("Coach C swaps lifts that load these areas, and tells you why."),
      footer("Save changes", () => go("plan"), false, "Save changes and back to your plan")];
  }

  function screenKnown() {
    const a = st.a, { prog } = plan(), mains = mainsOf(prog);
    const kn = (n) => (a.known || []).find((k) => lc(k.name) === lc(n));
    const edit = (n) => { const k = kn(n);
      numberSheet({ title: n, sub: "Your usual weight and reps", fields: [{ label: "Weight", unit: "kg", value: k && k.kg, dec: 2, min: 1, max: 500 }, { label: "Reps", unit: "reps", value: k && k.reps, dec: 0, min: 1, max: 50 }],
        saveLabel: "Save this lift", save: (v) => { a.known = (a.known || []).filter((x) => lc(x.name) !== lc(n)); if (v) a.known.push({ name: n, kg: v[0], reps: v[1] }); save(); draw(); },
        clear: k ? () => { a.known = a.known.filter((x) => lc(x.name) !== lc(n)); save(); draw(); } : null }); };
    const rows = mains.map((n, i) => { const k = kn(n); return el("button", { class: "onb-row", type: "button", "aria-label": `${n}: ${k ? `${k.kg} kilos for ${k.reps} reps` : "not set"}. Tap to set it`, onclick: () => edit(n) },
      tile(["teal", "indigo", "purple", "amber"][i % 4], "dumbbell"), el("span", { class: "onb-lbl" }, n),
      k ? el("span", { class: "onb-val sm" }, el("b", {}, String(k.kg)), el("i", {}, "kg ×"), el("b", {}, String(k.reps))) : el("span", { class: "onb-add" }, "Add"), svg("chev", "onb-chev")); });
    return [topBar({ skip: () => { a.known = []; save(); finishUp(); }, skipLabel: "Skip known lifts and start training" }),
      head("Know any lifts? (optional)", "Optional. Add what you know, up to 4 lifts."), el("div", { class: "onb-group" }, rows),
      el("p", { class: "onb-hint" }, svg("spark"), "Skip and your first session finds your weights"),
      footer("Save and start", finishUp, false, "Save these lifts and start training")];
  }

  // ------------------------------------------------------------------ finish
  function finishUp() {
    guard(async () => {
      const { prog, ans } = plan(), about = aboutNow();
      const setup = Object.assign(programFiles(prog, about).coach.setup, { onboarded: today(),
        answers: clone({ experience: prog.experience, days: prog.days, alone: ans.alone, cardio: ans.cardio, avoid: ans.avoid, about: about || null, known: ans.known, swaps: st.swaps }) });
      await applyProgram(prog, { about, coachExtra: { setup }, gymExtra: about && about.weight_kg ? { weights: { [today()]: about.weight_kg } } : {} });
      try { localStorage.removeItem(KEY); } catch (e) { /* nothing to clear */ }
      document.body.classList.remove("onb-on", "gym-welcome-on");
    });
  }

  // ------------------------------------------------------------------ draw
  function draw() {
    const fn = { experience: screenExperience, days: screenDays, alone: screenAlone, cardio: screenCardio, about: screenAbout, plan: screenPlan, avoid: screenAvoid, known: screenKnown }[st.step];
    document.body.classList.add("onb-on");
    $("main").replaceChildren(el("section", { class: `onb onb-s-${st.step}`, "data-step": st.step }, ...fn().flat().filter(Boolean)));
  }
  function start() { st = load(); draw(); }
  return { start };
})();

function startOnboarding() { Onb.start(); }
