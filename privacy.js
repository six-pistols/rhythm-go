// Rhythm GO privacy note: the two short tick lines on the sign-up screen and the full text behind "Read what this means"
// (also in Settings › What's stored and who can see it). NOTICE_VERSION must match the server's NOTICE_VERSION
// (data-worker/wrangler.toml). Bump both when the note changes in a way that matters: everyone then ticks again.
// The owner's full name and contact email are NOT in the app files: the server sends them (RD.controller(): after a valid invite code or
// when signed in). Until then the note says "the person who runs Rhythm GO" and that they are shown once you've entered a valid invite code or signed in.
"use strict";

const Privacy = (() => {
  const NOTICE_VERSION = "2026-12-16";
  const HIDDEN = "Their full name and contact email are shown once you've entered a valid invite code or signed in.";
  const who = () => (typeof RD !== "undefined" && RD.controller && RD.controller()) || {};
  // "Full Name (email)" when the server has told this phone, otherwise "the person who runs Rhythm GO".
  const controller = () => {
    const p = who();
    if (!p.name && !p.email) return "The person who runs Rhythm GO";
    return p.name && p.email ? `${p.name} (${p.email})` : p.name || `The person who runs Rhythm GO (${p.email})`;
  };
  const known = () => { const p = who(); return !!(p.name && p.email); };

  const TICK_STORE = "Store my gym data, body numbers and notes for Rhythm GO (EU servers, run by the person who invited you)";
  const TICK_AI = "Optional: Let Claude (Anthropic, USA) read my gym data and notes";

  // [heading, ...paragraphs]; a paragraph is a string. Kept plain so it renders the same everywhere.
  function sections() {
    return [
      ["What's stored",
        "Your display name, your answers from the first setup, your workouts (lifts, weights, reps, cardio), the body numbers you enter (weight, waist and other measurements), and everything you type in notes.",
        "Notes can hold health details such as pain or injuries, so only write what you're OK with being stored. Please don't write other people's names in notes."],
      ["Where it's stored",
        "On Cloudflare's servers in the EU. Cloudflare answers each request at its nearest server, which can be outside the EU, but your data is stored in the EU.",
        "The app's own files come from GitHub (USA), which logs visitors' IP addresses.",
        "Your phone also keeps a copy so the app works without signal. It's cleared when you sign out or delete your account.",
        "Rhythm GO is for adults (18+) only."],
      ["Who can see it",
        "You, and the person who runs Rhythm GO. Nobody else. It's never sold or shared, and it's never given to an AI service unless you tick the optional Claude box."],
      ["Why it's stored",
        "Only to run the app and to make your coach plan. Coach suggestions are automatic, not medical advice."],
      ["How you stay in control",
        "Settings › Download my data gives you a copy of everything.",
        "Settings › Delete my account and data removes it at once. Copies in the server's backups are gone within 90 days (Cloudflare's own 7-day history within 7 days), and the PC backups kept by the person who runs Rhythm GO are cleaned at the same time.",
        "You can switch either tick off in Settings at any time. Switching off the first one deletes your account, because the app can't work without storing your data.",
        "An account nobody has opened for 12 months is deleted 30 days later. You can also just ask the person who runs Rhythm GO."],
      ["Who is responsible",
        `${controller()} is responsible for your data (the "data controller"). Ask them anything.`,
        ...(known() ? [] : [HIDDEN]),
        "You can also complain to IMY, the Swedish data protection authority (imy.se)."],
      ["If you tick the optional Claude box",
        "The person who runs Rhythm GO may share your gym data, body numbers and notes with Claude, an AI assistant made by Anthropic, to look over your progress or fix problems in the app.",
        "Anthropic is a US company, so your data leaves the EU when it's shared.",
        "They share it under a code instead of your name, only when needed, and keep a log of each time. Notes are shared as you wrote them, so anything in them (like a name) goes too.",
        "Anthropic keeps it for up to 30 days and doesn't use it to train its AI.",
        "Untick it in Settings any time and they stop and delete what was shared. The app works the same without it."],
    ];
  }

  // The full text as DOM nodes (el() is the app's own helper).
  function body() {
    const out = [];
    for (const [h, ...ps] of sections()) {
      out.push(el("h3", { class: "privacy-h" }, h));
      for (const p of ps) out.push(el("p", { class: "privacy-p" }, p));
    }
    out.push(el("p", { class: "small privacy-ver" }, `Version of ${NOTICE_VERSION}`));
    return out;
  }

  return { NOTICE_VERSION, TICK_STORE, TICK_AI, sections, body, controller };
})();
