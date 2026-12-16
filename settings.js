// Settings > Your plan (WP8). Settings.open() is called by the round profile button (tabs.js profile()).
// A full-screen page over the app: "Your answers" (Experience, Days a week, Training, Cardio, Avoid, About you), the rest alert,
// sign out and the app version. Tapping an answer opens that question again.
//   Experience, Training, Days, Avoid: "Here's what changes" preview (the lifts that swap, from CoachProgram.buildProgram on the
//     new answers vs the plan now) with Confirm / Cancel.
//   Days a week applies from next Monday (coach.json pending_plan {effective, days, answers}); the rest from the next session.
//   Cardio and About you save at once with a toast.
//   Lift history never resets: the new program goes through applyProgram (app-gym.js), which only replaces the program keys.
// The answers are kept in coach.json setup.answers (onboarding writes them there: experience, days, alone, cardio, avoid, about, known,
// swaps); an older coach.json "answers" is still read, and a file without either is read from setup (experience, days, safety.alone,
// finisher / warmup key). The user's swaps are replayed over every rebuild, so changing an answer keeps them unless they now clash
// (a dropped swap is listed in the preview).
// coach.json keys written here: setup.answers, pending_plan, days_changed (iso date of the last Days change), profile.height_cm / goal_kg,
// goal_kg, setup.phase.
// Settings.applyDue() starts a pending plan once its Monday has come (called at load and when the app is shown again).
"use strict";

const Settings = (() => {
  const CP = CoachProgram;
  const EXPERIENCE = [
    ["new", "New to lifting", "Machines first, easy weights, no failure sets for 4 weeks"],
    ["returning", "Returning after a break", "Two easy weeks to ease back in"],
    ["regular", "Training regularly", "Full weights from the first session"]];
  const EXP_TEXT = Object.fromEntries(EXPERIENCE.map(([k, t]) => [k, t]));
  const CARDIO = [["stairmaster", "Stairmaster"], ["bike", "Bike"], ["incline_walk", "Incline walk"], ["rower", "Rower"],
    ["cross_trainer", "Cross-trainer"], ["running", "Running"], ["none", "No cardio"]];
  const CARDIO_TEXT = Object.fromEntries(CARDIO);
  const TINT = { exp: "#5b5fe8", days: "#3b8fdc", who: "#8a5fd0", cardio: "#2f9e6e", avoid: "#c9803a", about: "#5f7388", alert: "#d06a8a", out: "#7a7a82", info: "#7a7a82", bar: "#2f9e6e" };
  const PATHS = {
    exp: '<path d="M4 16l5-5 3.5 3.5L20 7"/><path d="M15 7h5v5"/>',
    days: '<rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M9 3v4M15 3v4"/>',
    who: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.4 7-5.4s6.2 1.8 7 5.4"/>',
    cardio: '<path d="M8 4v7M8 11c-2 0-3 1.5-3 3.5S6 18 8 18M16 8v7M16 15c2 0 3 1.5 3 3.5S18 22 16 22"/>',
    avoid: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
    about: '<rect x="3" y="8" width="18" height="8" rx="1.5"/><path d="M7 8v3M11 8v4M15 8v3M19 8v2"/>',
    alert: '<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 20.5a2 2 0 0 0 4 0"/>',
    out: '<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 8h.01"/>',
    bar: '<path d="M7.5 12h9M2.5 9.5v5M21.5 9.5v5"/><rect x="4.5" y="6.5" width="3" height="11" rx="1.2"/><rect x="16.5" y="6.5" width="3" height="11" rx="1.2"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
    chev: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
    key: '<circle cx="8" cy="15" r="3.5"/><path d="M10.5 12.5L19 4M16 7l2.5 2.5M13.5 9.5l2 2"/>',
  };
  const svg = (name, cls) => { const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"); s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("class", cls || "gset-ic"); s.setAttribute("aria-hidden", "true"); s.innerHTML = PATHS[name]; return s; };
  const tile = (kind, path) => el("span", { class: "gset-tile", style: `background:${TINT[kind] || kind}` }, svg(path || kind));

  let root = null, body = null, stack = [];

  // ---------------------------------------------------------------- what the answers are now
  function answers() {
    const st = S.st || {}, setup = st.setup || {}, a = setup.answers || st.answers || {};
    const fin = setup.finisher || {}, cardio = a.cardio || (fin.on === false ? "none" : fin.key || (setup.warmup && setup.warmup.key) || "none");
    return {
      experience: a.experience || setup.experience || "regular",
      days: Number(a.days || setup.days || S.gym.goal) || 4,
      alone: a.alone != null ? a.alone !== false : !(setup.safety && setup.safety.alone === false),
      cardio,
      avoid: { areas: [...((a.avoid && a.avoid.areas) || [])], lifts: [...((a.avoid && a.avoid.lifts) || [])] },
      known: [...(a.known || [])], swaps: [...(a.swaps || [])],
    };
  }
  const lastWeight = () => { const ks = Object.keys(S.gym.weights || {}).sort(); return ks.length ? Number(S.gym.weights[ks[ks.length - 1]]) : null; };
  function aboutNow() {
    const p = (S.st && S.st.profile) || {}, goal = p.goal_kg != null ? p.goal_kg : S.st && S.st.goal_kg;
    const out = {}, w = lastWeight();
    if (Number(p.height_cm) > 0) out.height_cm = Number(p.height_cm);
    if (w > 0) out.weight_kg = w;
    if (Number(goal) > 0) out.target_kg = Number(goal);
    return out;
  }
  const fmtDate = (iso) => { const [, m, d] = iso.split("-").map(Number); return `${L.LONG[L.weekday(iso)]} ${d} ${L.MONTHS[m - 1].slice(0, 3)}`; };
  const nextMonday = () => L.addDays(L.mondayOf(today()), 7);
  const pending = () => { const p = S.st && S.st.pending_plan; return p && p.effective && p.answers ? p : null; };
  const num = (n) => String(Math.round(Number(n) * 10) / 10);
  const list = (xs) => xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`;

  const valueOf = {
    experience: (a) => EXP_TEXT[a.experience] || cap1(a.experience),
    days: (a) => String(a.days) + (pending() ? `, then ${pending().days} from ${fmtDate(pending().effective)}` : ""),
    who: (a) => (a.alone ? "Alone, no spotter" : "With a training partner"),
    cardio: (a) => CARDIO_TEXT[a.cardio] || "No cardio",
    avoid: (a) => { const x = [...a.avoid.areas.map(cap1), ...a.avoid.lifts.map(cap1)]; return x.length ? list(x) : "Nothing"; },
    about: () => {
      const b = aboutNow(), x = [];
      if (b.height_cm) x.push(`${num(b.height_cm)} cm`);
      if (b.weight_kg && b.target_kg) x.push(`${num(b.weight_kg)} kg → ${num(b.target_kg)} kg`);
      else if (b.weight_kg) x.push(`${num(b.weight_kg)} kg`);
      else if (b.target_kg) x.push(`goal ${num(b.target_kg)} kg`);
      return x.length ? x.join(" · ") : "Not set";
    },
  };

  // ---------------------------------------------------------------- program changes
  function build(a, about) {
    const ans = { experience: a.experience, days: a.days, alone: a.alone, cardio: a.cardio, avoid: a.avoid, about: about || aboutNow(), known: a.known || [], today: today() };
    const prog = CP.buildProgram(ans);
    if ((a.swaps || []).length) {
      const r = CP.applySwaps(prog.program_def, prog.ranges, a.swaps, prog.safety ? { ...ans, alone: prog.safety.alone, experience: prog.experience } : ans);
      prog.program_def = r.program_def; prog.ranges = r.ranges; prog.kept_swaps = r.kept; prog.dropped = r.dropped;
      prog.start_weights = CP.startWeights(ans.known, prog.program_def);
      prog.cues = CP.cuesFor(prog.program_def, { alone: prog.safety.alone, experience: prog.experience });
    }
    return prog;
  }
  const namesOf = (def) => [...new Set(CP.slots(def).map((s) => s.name))];
  const groupOf = (name) => CP.GROUPS.find((g) => g.items.some((i) => i.name.toLowerCase() === String(name).toLowerCase())) || null;
  const muscleLabel = (m) => cap1(/^(quads|hamstrings|calves)/.test(m) ? "legs" : m);
  const splitLine = (prog) => prog.splits.map((s) => s.name).join(" · ");
  // the lifts that differ between the plan now and the new one: [{label, from, to}] paired by muscle group
  function liftDiff(oldDef, newDef) {
    const o = namesOf(oldDef), n = namesOf(newDef), gone = o.filter((x) => !n.includes(x)), added = n.filter((x) => !o.includes(x));
    const out = [];
    for (const g of [...gone]) {
      const gg = groupOf(g), i = added.findIndex((x) => gg && groupOf(x) === gg);
      if (i >= 0) { out.push({ label: muscleLabel(gg.muscle), from: g, to: added[i] }); added.splice(i, 1); gone.splice(gone.indexOf(g), 1); }
    }
    for (const g of gone) out.push({ label: "Dropped", from: g, to: null });
    for (const x of added) out.push({ label: "Added", from: null, to: x });
    return out;
  }
  function changes(a2, effective) {
    const old = S.gym.program_def || {}, a1 = answers();
    let prog;
    try { prog = build(a2); } catch (e) { console.error(e); return null; }
    const rows = [], diff = liftDiff(old, prog.program_def);
    for (const d of prog.dropped || []) rows.push({ kind: "who", label: "Swap dropped", text: d.text.replace(/^Your swap of /, "").replace(/^./, (c) => c.toUpperCase()) });
    if (a2.days !== a1.days && prog.days !== a1.days) rows.push({ kind: "days", label: "Sessions", text: `${prog.days} a week: ${splitLine(prog)}` });
    const MAX = 5;
    for (const d of diff.slice(0, MAX)) rows.push({ kind: d.label === "Added" || d.label === "Dropped" ? "who" : "bar", label: d.label, from: d.from, to: d.to });
    if (diff.length > MAX) rows.push({ kind: "bar", label: "More", text: `${diff.length - MAX} more lifts change` });
    const s1 = (S.st.setup || {}).safety || {}, s2 = prog.safety;
    if (s1.stop_short && s1.stop_short !== s2.stop_short) rows.push({ kind: "exp", label: "Effort", text: `Main lifts stop ${s2.stop_short} reps short instead of ${s1.stop_short}` });
    if (a1.experience !== prog.experience && prog.experience === "new") rows.push({ kind: "exp", label: "Style", text: "No failure sets or set styles for the first 4 weeks" });
    if (a1.experience !== prog.experience && prog.experience === "returning") rows.push({ kind: "exp", label: "Ease back in", text: "The first 2 weeks are lighter" });
    if (!diff.length && a2.days === a1.days) rows.push({ kind: "bar", label: "Lifts", text: "Your lifts stay the same" });
    rows.push({ kind: "days", label: "When", text: effective ? `Starts ${fmtDate(effective)}` : "Starts next session" });
    return { prog, rows };
  }

  // write the program and the answers; history stays (applyProgram replaces only the program keys)
  async function commit(a2, extra) {
    const prog = build(a2), oldSetup = (S.st && S.st.setup) || {};
    if (oldSetup.start_weights && !Object.keys(prog.start_weights || {}).length) prog.start_weights = oldSetup.start_weights;
    const about = aboutNow();
    const setup = Object.assign(programFiles(prog, about, S.st.profile).coach.setup, { onboarded: oldSetup.onboarded,
      answers: clone({ experience: prog.experience, days: prog.days, alone: prog.safety.alone, cardio: a2.cardio, avoid: a2.avoid, about: Object.keys(about).length ? about : null,
        known: a2.known || [], swaps: prog.kept_swaps || [] }) });
    if (!setup.onboarded) delete setup.onboarded;
    await applyProgram(prog, { about, profile: S.st.profile, coachExtra: { setup, pending_plan: null, ...(extra || {}) } });
  }
  async function applyDue() {
    const p = pending();
    if (!p || today() < p.effective || S.first || !S.loaded || L.openWorkout(S.gym)) return false;
    try { await commit(p.answers); return true; } catch (e) { console.error(e); return false; }
  }

  async function patchCoach(fn) {
    busy(true);
    try { await Store.update("coach.json", {}, fn); await load(); } finally { busy(false); }
  }

  // ---------------------------------------------------------------- the page shell
  function show(node, back) {
    body.replaceChildren(node);
    root.scrollTo(0, 0);
    if (back !== undefined) stack.push(back);
  }
  function pageHead(title, sub, backLabel, onBack) {
    return [el("button", { class: "gset-back", onclick: onBack, "aria-label": `Back to ${backLabel}` }, el("span", { class: "gset-backbtn" }, svg("back")), el("span", {}, backLabel)),
      el("h1", {}, title), sub ? el("p", { class: "gset-lead" }, sub) : null];
  }
  const grouped = (...rows) => el("div", { class: "gset-group" }, ...rows.filter(Boolean));
  function row(kind, label, value, onclick, opts = {}) {
    return el("button", { class: "gset-row", onclick }, tile(kind, opts.path), el("span", { class: "gset-txt" }, el("small", {}, label), el("b", {}, value)),
      opts.noChev ? null : svg("chev", "gset-chev"));
  }

  const dropPending = () => confirmSheet("Keep your current days?", "The new plan is dropped and nothing changes.", "Keep current plan",
    () => patchCoach((d) => { d.pending_plan = null; }).then(() => { toast("Plan change cancelled."); if (root) home(); }), "Back");
  function home() {
    const a = answers(), pp = pending();
    const on = Session.restAlertOn();
    const alertValue = !on ? "Off" : Session.restVia() === "push" && Session.RestPush.state() !== "ready" ? "On, needs notifications allowed" : "On";
    const page = el("div", { class: "gset-page" },
      ...pageHead("Your plan", null, "Settings", close),
      pp ? el("section", { class: "gset-note" }, el("b", {}, `${pp.days} days a week starts ${fmtDate(pp.effective)}`),
        el("p", {}, "Until then your plan stays as it is."),
        el("button", { class: "ghost", onclick: dropPending }, "Cancel the change")) : null,
      el("h2", { class: "gset-h" }, "Your answers"),
      grouped(
        row("exp", "Experience", valueOf.experience(a), () => ask("experience")),
        row("days", "Days a week", valueOf.days(a), () => ask("days")),
        row("who", "Training", valueOf.who(a), () => ask("who"), { path: "who" }),
        row("cardio", "Cardio", valueOf.cardio(a), () => ask("cardio")),
        row("avoid", "Avoid", valueOf.avoid(a), () => ask("avoid")),
        row("about", "About you", valueOf.about(a), () => ask("about"))),
      el("p", { class: "gset-foot" }, "Your lift history never resets."),
      USE_RD && !DEMO ? el("h2", { class: "gset-h" }, "Privacy and your data") : null,
      USE_RD && !DEMO ? grouped(
        row("info", "Privacy", "What's stored and who can see it", () => notePage(), { path: "info" }),
        row("who", "Your choices", "Storing and sharing with Claude", () => choicesPage(), { path: "who" }),
        row("bar", "Copy of your data", "Download my data", () => download(), { path: "bar", noChev: true }),
        row("exp", "If you lose your phone", "Make a new recovery code", () => newCodePage(), { path: "key" }),
        row("#c0463c", "Remove everything", "Delete my account and data", () => Account.deleteFlow(), { path: "out", noChev: true })) : null,
      el("h2", { class: "gset-h" }, "App"),
      grouped(
        row("alert", "Rest alert", alertValue, () => Session.restAlertSheet(home), { path: "alert" }),
        DEMO ? null : row("out", "Account", "Sign out", () => (USE_RD ? Account.signOutFlow() : confirmSheet("Sign out?", "Your data stays in your OneDrive folder “Rhythm GO”.", "Sign out", () => { Auth.logout(); location.reload(); })), { path: "out", noChev: true }),
        row("info", "Version", version(), () => {}, { path: "info", noChev: true })));
    stack = [];
    show(page);
  }
  const version = () => { const s = document.querySelector('script[src*="settings.js"]'); const m = s && /[?&]v=([^&]+)/.exec(s.getAttribute("src")); return m ? m[1] : "dev"; };

  // ---------------------------------------------------------------- privacy and your data (only with Rhythm's own server)
  // "What's stored and who can see it": the full note
  // The owner's name and email come from the server: shown from the stored copy at once, refreshed from /v1/me (offline keeps the stored copy).
  function notePage() {
    const draw = () => show(el("div", { class: "gset-page" }, ...pageHead("What's stored and who can see it", null, "Settings", home), el("div", { class: "gset-note-text" }, ...Privacy.body())));
    draw();
    if (typeof RD === "undefined" || !RD.signedIn()) return;
    const before = JSON.stringify(RD.controller());
    RD.me().then(() => { if (root && JSON.stringify(RD.controller()) !== before && document.querySelector(".gset-note-text")) draw(); }, () => { /* offline: the stored copy stays */ });
  }
  // a switch row: label, what it does, on/off
  function switchRow(label, sub, on, onToggle) {
    const sw = el("button", { class: `gset-switch${on ? " on" : ""}`, type: "button", role: "switch", "aria-checked": String(on), "aria-label": label, onclick: () => onToggle(!on, sw) }, el("i"));
    return el("div", { class: "gset-row gset-sw" }, el("span", { class: "gset-txt" }, el("b", {}, label), el("small", { class: "gset-sub" }, sub)), sw);
  }
  // Your choices: store (off = the delete flow) and the optional Claude tick
  async function choicesPage() {
    show(el("div", { class: "gset-page" }, ...pageHead("Your choices", null, "Settings", home), el("p", { class: "gset-lead", role: "status" }, "Loading your choices…")));
    let me;
    try { me = await RD.me(); } catch (e) { toast(e.message || "Couldn't load your choices. Check your signal."); return home(); }
    if (!root) return;
    const ai = !!me.user.consent.ai.given;
    show(el("div", { class: "gset-page" }, ...pageHead("Your choices", "Both can be changed any time. Read the details under \u201CWhat\u2019s stored and who can see it\u201D.", "Settings", home),
      el("div", { class: "gset-group" },
        switchRow("Store my gym data", "On: your gym data, body numbers and notes are kept on Rhythm's server in the EU. Switching this off deletes your account.", true,
          () => Account.deleteFlow()),
        switchRow("Let Claude read my gym data", "Optional. Claude (Anthropic, USA) may look over your gym data and notes when the person who runs Rhythm GO needs help with your progress or a problem in the app.", ai, async (v, sw) => {
          sw.disabled = true;
          try { await RD.consent("ai", v); toast(v ? "Claude may read your gym data." : "Claude can no longer read your gym data."); choicesPage(); }
          catch (e) { sw.disabled = false; toast(e.message || "Couldn't save that. Please try again."); }
        }))));
  }
  async function download() {
    try { const name = await RD.exportData(); toast(`Saved ${name} to your downloads.`); }
    catch (e) { console.error(e); toast(e.message || "Couldn't download your data. Please try again."); }
  }
  // Make a new recovery code: the old one stops working at once
  function newCodePage() {
    show(el("div", { class: "gset-page" }, ...pageHead("Make a new recovery code", "If you lose your phone, the recovery code gets you back in. A new code replaces the old one: the old code stops working at once.", "Settings", home),
      el("div", { class: "gset-btns" },
        el("button", { class: "primary big", onclick: async (ev) => {
          const b = ev.currentTarget; b.disabled = true; b.textContent = "Making your new code…";
          let code;
          try { code = await RD.newRecovery(); } catch (e) { b.disabled = false; b.textContent = "Make a new recovery code"; return toast(e.message || "Couldn't make a new code. Please try again."); }
          show(el("div", { class: "gset-page acct" }, el("h1", {}, "Save your new recovery code"),
            el("p", { class: "acct-lead" }, "This replaces your old code. It is shown only once: write it down or save it in a password manager."),
            ...Account.codeBlock(code, { done: home, doneLabel: "Done, back to Settings" })));
        } }, "Make a new recovery code"),
        el("button", { class: "ghost big", onclick: home }, "Cancel"))));
  }

  // ---------------------------------------------------------------- one question
  function ask(which) {
    if (which === "about") return askAbout();
    if (which === "avoid") return askAvoid();
    const a1 = answers();
    let pick = which === "experience" ? a1.experience : which === "days" ? a1.days : which === "who" ? a1.alone : a1.cardio;
    const cur = pick;
    const title = { experience: "Experience", days: "Days a week", who: "Training partner", cardio: "Go-to cardio" }[which];
    const lead = { experience: "Coach C sets the starting weights and effort to fit. See what changes first.",
      days: "More days is not always better. Pick what you can keep up.",
      who: "Coach C picks lifts that fit. See what changes first.",
      cardio: "Your warm-up and finisher use this machine." }[which];
    const opts = which === "experience" ? EXPERIENCE.map(([k, t, s]) => ({ k, t, s, icon: "exp", tint: "exp" }))
      : which === "days" ? [2, 3, 4, 5].map((n) => {
        const tooMany = a1.experience === "new" && n > 4;
        let s = ""; try { s = splitLine(build({ ...a1, days: n })); } catch { /* shown without a line */ }
        return { k: n, t: `${n} days a week`, s: tooMany ? "A new lifter starts with 2 to 4 days" : s, off: tooMany, icon: "days", tint: "days" };
      })
      : which === "who" ? [{ k: true, t: "Alone, no spotter", s: "Machines and safety arms", icon: "who", tint: "cardio" },
        { k: false, t: "With someone", s: "A partner can spot your heavy sets", icon: "who", tint: "exp" }]
      : CARDIO.map(([k, t]) => ({ k, t, s: k === "none" ? "Warm-up on the bike, no finisher" : "", icon: "cardio", tint: "cardio" }));
    const previews = which !== "cardio";
    const draw = () => {
      const a2 = { ...a1, [which === "who" ? "alone" : which]: pick };
      const changed = pick !== cur;
      const parts = [];
      const rows = opts.map((o) => el("button", { class: `gset-opt${o.k === pick ? " on" : ""}`, disabled: o.off ? "" : null, "aria-pressed": o.k === pick ? "true" : "false",
        onclick: () => { pick = o.k; draw(); } },
        tile(o.tint, o.icon), el("span", { class: "gset-txt" }, el("b", {}, o.t), o.s ? el("small", {}, o.s) : null),
        o.k === cur ? el("span", { class: "gset-cur" }, "Current") : null,
        o.k === pick ? el("span", { class: "gset-tick" }, svg("check")) : null));
      parts.push(...pageHead(title, lead, "Your plan", home),
        which === "cardio" || which === "experience" ? grouped(...rows) : el("div", { class: "gset-opts" }, ...rows));
      let ch = null, effective = which === "days" ? nextMonday() : null;
      if (changed && previews) {
        ch = changes(a2, effective);
        if (ch) parts.push(el("section", { class: "gset-prev" }, el("h2", {}, "Here’s what changes"),
          ...ch.rows.map((r) => el("div", { class: "gset-chg" }, tile(r.kind),
            el("span", { class: "gset-txt" }, el("small", {}, r.label),
              r.text ? el("b", {}, r.text) : [r.from ? el("span", { class: "was" }, r.from) : null, r.to ? el("b", { class: "to" }, `→ ${r.to}`) : null])))));
        if (which === "days" && recentDays()) parts.push(el("p", { class: "gset-warn" }, "Results take 4-8 weeks to show. Changing again now restarts your block."));
      }
      const go = async () => {
        try {
          if (which === "cardio") { await patchCoach((d) => { const b = build(a2); d.setup = d.setup || {}; d.setup.answers = { ...(d.setup.answers || {}), experience: a2.experience, days: a2.days, alone: a2.alone, cardio: a2.cardio, avoid: a2.avoid };
            d.setup.finisher = { ...(d.setup.finisher || {}), ...b.finisher }; d.setup.warmup = b.warmup; }); toast(`Cardio is now ${CARDIO_TEXT[pick]}.`); }
          else if (which === "days") {
            const eff = nextMonday();
            await patchCoach((d) => { d.pending_plan = { effective: eff, days: pick, answers: a2 }; d.days_changed = today(); });
            toast(`${pick} days a week starts ${fmtDate(eff)}. Until then your plan stays as it is.`);
          } else { await commit(a2); toast("Your plan is updated from your next session."); }
        } catch (e) { console.error(e); toast(e.message || String(e)); return; }
        if (root) home();
      };
      parts.push(el("div", { class: "gset-btns" }, el("button", { class: "primary big", disabled: changed ? null : "", onclick: go },
        which === "cardio" ? "Save cardio" : changed ? "Confirm" : "Nothing to change"), el("button", { class: "ghost big", onclick: home }, "Cancel")));
      show(el("div", { class: "gset-page" }, ...parts));
    };
    draw();
  }
  const recentDays = () => { const d = S.st && S.st.days_changed; return !!d && L.daysBetween(d, today()) < 28; };

  // ---------------------------------------------------------------- avoid
  function askAvoid() {
    const a1 = answers(), cur = JSON.stringify(a1.avoid);
    const sel = { areas: new Set(a1.avoid.areas), lifts: new Set(a1.avoid.lifts) };
    const inPlan = namesOf(S.gym.program_def || {}).map((n) => n.toLowerCase());
    const choices = [...new Set([...inPlan, ...a1.avoid.lifts])].sort();
    const draw = () => {
      const a2 = { ...a1, avoid: { areas: [...sel.areas], lifts: [...sel.lifts] } };
      const changed = JSON.stringify(a2.avoid) !== cur;
      const chip = (set, v) => el("button", { class: `gset-chip${set.has(v) ? " on" : ""}`, "aria-pressed": set.has(v) ? "true" : "false", onclick: () => { set.has(v) ? set.delete(v) : set.add(v); draw(); } }, cap1(v));
      const parts = [...pageHead("Anything to avoid?", "Coach C swaps out lifts that load these areas and adds a set elsewhere. See what changes first.", "Your plan", home),
        el("h2", { class: "gset-h" }, "Areas that bother you"), el("div", { class: "gset-chips" }, ...CP.AREAS.map((v) => chip(sel.areas, v))),
        el("h2", { class: "gset-h" }, "Lifts I don’t want to do"), el("div", { class: "gset-chips" }, ...choices.map((v) => chip(sel.lifts, v)))];
      if (changed) {
        const ch = changes(a2, null);
        if (ch) {
          parts.push(el("section", { class: "gset-prev" }, el("h2", {}, "Here’s what changes"), ...ch.rows.map((r) => el("div", { class: "gset-chg" }, tile(r.kind),
            el("span", { class: "gset-txt" }, el("small", {}, r.label), r.text ? el("b", {}, r.text) : [r.from ? el("span", { class: "was" }, r.from) : null, r.to ? el("b", { class: "to" }, `→ ${r.to}`) : null])))));
          for (const w of (ch.prog.avoid && ch.prog.avoid.warnings) || []) parts.push(el("p", { class: "gset-warn" }, typeof w === "string" ? w : w.text || ""));
        }
      }
      parts.push(el("div", { class: "gset-btns" }, el("button", { class: "primary big", disabled: changed ? null : "", onclick: async () => {
        try { await commit(a2); toast("Your plan is updated from your next session."); } catch (e) { console.error(e); toast(e.message || String(e)); return; }
        if (root) home();
      } }, changed ? "Confirm" : "Nothing to change"), el("button", { class: "ghost big", onclick: home }, "Cancel")));
      show(el("div", { class: "gset-page" }, ...parts));
    };
    draw();
  }

  // ---------------------------------------------------------------- about you
  function askAbout() {
    const b = aboutNow();
    const field = (id, label, unit, val) => el("label", { class: "gset-field" }, el("span", {}, label), el("input", { id, type: "text", inputmode: "decimal", value: val != null ? num(val) : "", placeholder: "Not set", autocomplete: "off" }), el("i", {}, unit));
    const read = (id) => { const t = document.getElementById(id).value.trim().replace(",", "."); if (!t) return null; const n = Number(t); return isFinite(n) && n > 0 ? n : NaN; };
    const save = async () => {
      const h = read("gset-h"), w = read("gset-w"), t = read("gset-t");
      if ([h, w, t].some((x) => Number.isNaN(x))) return toast("Use numbers only, like 178 or 82.5.");
      if (h && (h < 100 || h > 230)) return toast("Height is in centimetres, between 100 and 230.");
      if ((w && (w < 30 || w > 300)) || (t && (t < 30 || t > 300))) return toast("Weights are in kilograms, between 30 and 300.");
      const about = { height_cm: h, weight_kg: w != null ? w : b.weight_kg, target_kg: t };
      try {
        busy(true);
        if (w != null && w !== b.weight_kg) await Store.update("gym.json", { ...GYM_DEFAULTS }, (d) => { d.weights = d.weights || {}; d.weights[today()] = w; });
        await Store.update("coach.json", {}, (d) => {
          const p = d.profile = d.profile || {};
          if (h) p.height_cm = h; else delete p.height_cm;
          if (t) p.goal_kg = t; else delete p.goal_kg;
          d.goal_kg = t || null;
          if (d.setup) d.setup.phase = CP.phaseFrom(about);
        });
        await load();
      } catch (e) { console.error(e); toast(e.message || String(e)); return; } finally { busy(false); }
      toast("About you is saved.");
      if (root) home();
    };
    show(el("div", { class: "gset-page" }, ...pageHead("About you", "Height, weight and target weight. Without them the coach shows trends only, no weight goals.", "Your plan", home),
      grouped(field("gset-h", "Height", "cm", b.height_cm), field("gset-w", "Weight now", "kg", b.weight_kg), field("gset-t", "Target weight", "kg", b.target_kg)),
      el("div", { class: "gset-btns" }, el("button", { class: "primary big", onclick: save }, "Save"), el("button", { class: "ghost big", onclick: home }, "Cancel"))));
  }

  // ---------------------------------------------------------------- open / close
  function open() {
    if (root) return;
    body = el("div", { class: "gset-body" });
    root = el("div", { class: "gset", role: "dialog", "aria-modal": "true", "aria-label": "Settings" }, body);
    document.body.append(root);
    document.documentElement.classList.add("gset-on");
    home();
  }
  function close() {
    if (!root) return;
    root.remove(); root = body = null;
    document.documentElement.classList.remove("gset-on");
  }

  // a plan whose Monday has come starts as soon as the app has loaded (and again when it is shown after a while)
  let tries = 0;
  const watch = setInterval(() => { if ((S.loaded || ++tries > 20) && (clearInterval(watch), true)) applyDue(); }, 500);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) applyDue(); });

  return { open, close, applyDue, answers };
})();
