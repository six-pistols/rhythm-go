// The four tabs of Rhythm GO (placeholder, WP7 fills them): Train / Coach C / Strength / Body, plus the round profile button
// (top right) that opens Settings. Loaded after session.js; app-gym.js calls Tabs.view(S.tab) and Tabs.profile().
// S.tab values: "gym" (Train: session.js sends you back there when a summary closes), "coach", "strength", "body".
// Train lives in tab-train.js; startSession() here is shared with it.
// (the owner's phone Gym view lives inside phone.js with chores and the PC; it cannot be called on its own.)
"use strict";

const Tabs = (() => {
  const head = (title, over) => el("header", { class: "ph-head" },
    el("div", { class: "grow" }, over ? el("p", { class: "ph-over" }, over) : null, el("h1", {}, title)));
  const kick = (text, right) => el("div", { class: "ph-kick" }, el("span", {}, text), right ? el("span", { class: "ph-kick-r" }, right) : null);
  const soon = (title, over, line) => [head(title, over),
    el("section", { class: "card gym-soon" }, el("h2", { class: "sm" }, "Coming soon"), el("p", { class: "ph-none" }, line))];

  // ---------------------------------------------------------------- Train (tab-train.js)
  async function startSession() {
    const day = today(), c = S.coach || {};
    if (L.finishedOn && L.finishedOn(S.gym, day)) return toast("You've already trained today. Edit today's session, or start the next one tomorrow.");
    const groups = c.groups && c.groups.length ? c.groups : ((S.gym.splits[L.nextSplit(S.gym, day)] || {}).groups || []);
    if (!groups.length) return toast("Your plan has no session to start yet.");
    const names = presetFor(groups, day).map((nm) => (L.preferredName ? L.preferredName(S.gym, nm, day) : nm));
    const list = names.length ? names : (c.items || []).map((x) => x.name);
    if (await changeGym((g) => L.gymActions.startWorkout(g, day, groups, list, "ok"))) {
      Draft.set(`session:${day}:started`, Date.now());
      Session.session(day);
    }
  }

  // ---------------------------------------------------------------- the other tabs (placeholders)
  const views = {
    gym: () => (typeof TabTrain !== "undefined" ? TabTrain.view() : soon("Train", "Your next session", "Your next session will be here.")),
    coach: () => (typeof TabCoach !== "undefined" ? TabCoach.view() : soon("Coach C", "Your coach", "Your coach's notes, what changed and why will be here.")),
    strength: () => (typeof TabStrength !== "undefined" ? TabStrength.view() : soon("Strength", "Your lifts", "Your lifts and how they are moving will be here.")),
    body: () => (typeof TabBody !== "undefined" ? TabBody.view() : soon("Body", "Weight and tape", "Weigh-ins and measurements will be here.")),
  };
  const view = (tab) => (views[tab] || views.gym)();

  // ---------------------------------------------------------------- the profile button: Settings (gym/settings.js, later)
  function profile() {
    if (typeof Settings !== "undefined" && Settings && typeof Settings.open === "function") return Settings.open();
    let close;
    close = sheet("Profile", "Your plan and settings are coming soon.",
      el("p", { class: "ph-none" }, "Here you will change your plan, your goal and the rest alert."),
      el("div", { class: "row end" },
        DEMO ? null : el("button", { class: "ghost danger", style: "margin-right:auto", onclick: () => (USE_RD ? Account.signOutFlow() : confirmSheet("Sign out?", "Your data stays in your OneDrive folder “Rhythm GO”.", "Sign out", () => { Auth.logout(); location.reload(); })) }, "Sign out"),
        el("button", { class: "primary", onclick: () => close() }, "Close")));
  }

  return { view, views, profile, head, kick, startSession };
})();
