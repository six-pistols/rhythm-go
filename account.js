// Rhythm GO accounts on Rhythm's own data server (web/rhythm-data.js, global RD). Only used when CONFIG.data.url is set;
// with it empty the app keeps signing in with Microsoft (app-gym.js welcomeScreen) and nothing here runs.
// Screens (all drawn into <main>, with the tab bar hidden): the Welcome screen (sign in with passkey / invite code / recovery code),
// Create your account, Your privacy choices (two ticks + "Read what this means"), Save your recovery code, Use your recovery code,
// and the privacy choices again when the note changed (/v1/me says needsConsent).
// Also the pieces Settings shares: the recovery code block, the delete flow and the sign-out sheet.
// Everything a person typed goes in with textContent (el() does that); nothing here uses innerHTML for text.
"use strict";

const Account = (() => {
  const PFX = (typeof CONFIG !== "undefined" && CONFIG.prefix) || "chores.";
  const FLASH = PFX + "rd.flash";
  const enabled = () => !DEMO && typeof RD !== "undefined" && RD.enabled();

  // ---------------------------------------------------------------- small pieces
  const flash = (text) => { try { sessionStorage.setItem(FLASH, text); } catch { /* shown once only if storage works */ } };
  const takeFlash = () => { try { const t = sessionStorage.getItem(FLASH); sessionStorage.removeItem(FLASH); return t; } catch { return null; } };

  function screen(...kids) {
    S.signedOut = true;                                  // render() leaves <main> alone while an account screen is up
    chrome(false);
    document.body.classList.add("gym-welcome-on");
    const main = $("main");
    main.replaceChildren(el("section", { class: "acct" }, ...kids));
    window.scrollTo(0, 0);
  }
  // A screen over everything (the app may already be opening underneath): used when the privacy note changed
  function overlay(...kids) {
    const old = document.querySelector(".acct-overlay");
    if (old) old.remove();
    document.body.append(el("div", { class: "acct-overlay", role: "dialog", "aria-modal": "true", "aria-label": "Your privacy choices" }, el("section", { class: "acct" }, ...kids)));
    document.documentElement.classList.add("gset-on");   // the page behind stops scrolling
  }
  const back = (label, onclick) => el("button", { class: "acct-back", type: "button", onclick, "aria-label": label }, icon("chevdown"), el("span", {}, label));
  const lead = (text) => el("p", { class: "acct-lead" }, text);
  const errBox = () => el("p", { class: "acct-err", role: "alert", hidden: "" });
  const showErr = (box, text) => { box.textContent = text || ""; box.hidden = !text; };
  const bigBtn = (label, onclick, kind = "primary") => el("button", { class: `${kind} big acct-go`, type: "button", onclick }, label);
  function field(label, hint, attrs) {
    const input = el("input", { class: "acct-input", type: "text", autocomplete: "off", autocapitalize: "off", spellcheck: "false", ...attrs });
    return { input, node: el("label", { class: "acct-field" }, el("span", {}, label), input, hint ? el("small", {}, hint) : null) };
  }
  // Runs fn while a button shows what is happening; a failure is shown in errEl in plain words.
  async function working(btn, busyLabel, errEl, fn) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = busyLabel; showErr(errEl, "");
    try { await fn(); } catch (e) {
      console.error(e);
      showErr(errEl, e && e.message ? e.message : "Something went wrong. Please try again.");
      btn.disabled = false; btn.textContent = label;
    }
  }
  function tick(text, getOn, setOn, readOnclick) {
    const box = el("button", { class: "acct-box", type: "button", role: "checkbox", "aria-label": text, "aria-checked": "false" }, icon("check"));
    const paint = () => { const on = getOn(); box.classList.toggle("on", on); box.setAttribute("aria-checked", String(on)); };
    const flip = () => { setOn(!getOn()); paint(); };
    box.addEventListener("click", flip);
    paint();
    return { paint, node: el("div", { class: "acct-tick" }, box,
      el("div", { class: "acct-tick-txt" }, el("span", { onclick: flip }, text),
        readOnclick ? el("button", { class: "acct-read", type: "button", onclick: readOnclick }, "Read what this means") : null)) };
  }
  function readSheet(title, nodes) {
    let close;
    close = sheet(title, null, el("div", { class: "acct-read-body" }, ...nodes), el("div", { class: "row end" }, el("button", { class: "primary", onclick: () => close() }, "Close")));
  }
  const storeNote = () => readSheet("Storing your data: what this means", Privacy.body());
  const claudeNote = () => {
    const sec = Privacy.sections().find(([h]) => /Claude/.test(h));
    readSheet("Letting Claude read your data: what this means", [
      el("h3", { class: "privacy-h" }, sec[0]), ...sec.slice(1).map((p) => el("p", { class: "privacy-p" }, p)),
      el("p", { class: "small privacy-ver" }, `Version of ${Privacy.NOTICE_VERSION}. The full note is in Settings.`)]);
  };

  // The two tick lines, shared by sign-up and the re-consent screen. state = {store, ai}
  function ticks(state) {
    const a = tick(Privacy.TICK_STORE, () => state.store, (v) => { state.store = v; onChange(); }, storeNote);
    const b = tick(Privacy.TICK_AI, () => state.ai, (v) => { state.ai = v; }, claudeNote);
    let onChange = () => {};
    return { nodes: [a.node, b.node], onStore: (fn) => { onChange = fn; } };
  }

  // ---------------------------------------------------------------- the invite link: #invite=XXXX-XXXX-XXXX
  function takeInvite() {
    const m = /(?:^#|&)invite=([^&]*)/.exec(location.hash || "");
    if (!m) return null;
    try { history.replaceState(null, "", location.pathname + location.search); } catch { /* address bar stays */ }
    try { return decodeURIComponent(m[1]).trim().slice(0, 40) || null; } catch { return null; }
  }

  // ---------------------------------------------------------------- Welcome (signed out)
  function welcome(error, invite) {
    if (invite) return signup(invite);
    const msg = error || takeFlash();
    S.signedOut = true;
    chrome(false);
    document.body.classList.add("gym-welcome-on");
    const err = errBox();
    const signIn = bigBtn("Sign in with passkey", (ev) => working(ev.currentTarget, "Waiting for Face ID…", err, async () => {
      await RD.login();
      location.reload();
    }));
    $("main").replaceChildren(el("section", { class: "gym-welcome" },
      el("img", { src: "icon-192.png", alt: "", width: 96, height: 96 }),
      el("h1", {}, "Rhythm GO"),
      el("p", { class: "lead" }, "Your gym coach. Logs your sets, plans your next session."),
      msg ? el("p", { class: "acct-note", role: "status" }, msg) : null,
      err,
      RD.supported() ? signIn : el("p", { class: "late" }, "This browser can't use passkeys. Open Rhythm GO in Safari on your iPhone or in Chrome."),
      el("button", { class: "ghost big acct-go", type: "button", onclick: () => signup("") }, "I have an invite code"),
      el("button", { class: "acct-link", type: "button", onclick: () => recoverScreen() }, "Lost your phone? Use your recovery code"),
      el("p", { class: "small" }, "Rhythm GO is invite only. Ask the person who runs it for an invite.")));
  }

  // ---------------------------------------------------------------- Create your account, step 1: invite, name, 18+
  function signup(invite = "", name = "", problem = "") {
    const code = field("Invite code", "From the invite link or message you were sent.", { value: invite, placeholder: "XXXX-XXXX-XXXX", autocapitalize: "characters", "aria-label": "Invite code", maxlength: "20" });
    const who = field("What should the app call you?", "A first name or nickname is enough.", { value: name, maxlength: "40", autocomplete: "given-name", autocapitalize: "words", "aria-label": "What should the app call you?" });
    const err = errBox();
    showErr(err, problem);
    // The server checks the code first; only a valid one gets to the privacy choices (which then show the owner's name and email).
    const go = (ev) => {
      if (!code.input.value.trim()) return showErr(err, "Enter the invite code you were sent.");
      if (!who.input.value.trim()) return showErr(err, "Tell the app what to call you: a first name or nickname.");
      showErr(err, "");
      working(ev.currentTarget, "Checking your invite code…", err, async () => {
        await RD.checkInvite(code.input.value.trim());
        choices(code.input.value.trim(), who.input.value.trim());
      });
    };
    screen(back("Back to sign in", () => welcome()),
      el("h1", {}, "Create your account"),
      lead("Rhythm GO is invite only. Enter your invite code and your name."),
      code.node, who.node,
      el("p", { class: "acct-18" }, "For adults (18+) only."),
      err,
      bigBtn("Continue to your privacy choices", go));
  }

  // ---------------------------------------------------------------- step 2: the two ticks, then the passkey
  function choices(invite, name) {
    const state = { store: false, ai: false };
    const t = ticks(state);
    const err = errBox();
    const btn = bigBtn("Create account with Face ID", (ev) => {
      if (!state.store) return;
      working(ev.currentTarget, "Waiting for Face ID…", err, async () => {
        let r;
        try { r = await RD.signup({ invite, name, ai: state.ai }); } catch (e) {
          // a refused invite or name goes back to the first step, with the reason
          if (["bad_invite", "bad_name", "owner_exists", "wrong_notice"].includes(e.code)) { signup(invite, name, e.message); return; }
          throw e;
        }
        recoveryScreen(r.recovery, { done: () => location.reload(), doneLabel: "Continue to set up Rhythm GO", intro: "Your account is ready." });
      });
    });
    btn.disabled = true;
    t.onStore(() => { btn.disabled = !state.store; });
    screen(back("Back to your invite code", () => signup(invite, name)),
      el("h1", {}, "Your privacy choices"),
      lead("Rhythm GO keeps your data on a server, so it is there when you change phone. Please read and tick."),
      ...t.nodes,
      el("p", { class: "acct-hint" }, "The first tick is needed to make an account. The second is optional and you can change it any time in Settings."),
      err, btn,
      el("p", { class: "acct-hint" }, "Face ID (or your phone's passcode) makes a passkey that signs you in. There is no password."));
  }

  // ---------------------------------------------------------------- the recovery code: shown once, with Copy and a tick
  // Shared with Settings (opts.page = true draws it for a Settings page). Returns the nodes.
  function codeBlock(code, { done, doneLabel }) {
    const state = { saved: false };
    const copy = el("button", { class: "ghost acct-copy", type: "button", onclick: async () => {
      try { await navigator.clipboard.writeText(code); copy.textContent = "Copied"; setTimeout(() => { copy.textContent = "Copy code"; }, 2000); }
      catch { copy.textContent = "Press and hold the code to copy it"; }
    } }, "Copy code");
    const t = tick("I've saved my recovery code", () => state.saved, (v) => { state.saved = v; btn.disabled = !v; });
    const btn = bigBtn(doneLabel, () => { if (state.saved) { RD.clearPendingRecovery(); done(); } });
    btn.disabled = true;
    return [el("div", { class: "acct-code", role: "group", "aria-label": "Your recovery code" }, el("b", { "aria-label": `Recovery code ${code}` }, code)),
      copy, t.node, btn];
  }
  function recoveryScreen(code, { done, doneLabel, intro } = {}) {
    screen(el("h1", {}, "Save your recovery code"),
      intro ? el("p", { class: "acct-ok" }, intro) : null,
      lead("If you lose your phone, this code gets you back into your account. Write it down or save it in a password manager. It is shown only once and nobody can look it up later (if you lose it too, the person who runs Rhythm GO can reset your sign-in)."),
      ...codeBlock(code, { done: done || (() => location.reload()), doneLabel: doneLabel || "Continue to Rhythm GO" }));
  }

  // ---------------------------------------------------------------- lost phone: recovery code -> new passkey -> new code
  function recoverScreen() {
    const code = field("Recovery code", "The code you saved when you made your account.", { placeholder: "XXXX-XXXX-XXXX-XXXX", autocapitalize: "characters", "aria-label": "Recovery code", maxlength: "24" });
    const err = errBox();
    const btn = bigBtn("Make a new passkey with Face ID", (ev) => {
      if (!code.input.value.trim()) return showErr(err, "Enter your recovery code.");
      working(ev.currentTarget, "Waiting for Face ID…", err, async () => {
        const r = await RD.recover(code.input.value.trim());
        recoveryScreen(r.recovery, { done: () => location.reload(), doneLabel: "Continue to Rhythm GO", intro: "You're back in. Your old recovery code no longer works: this is your new one." });
      });
    });
    screen(back("Back to sign in", () => welcome()),
      el("h1", {}, "Use your recovery code"),
      lead("Enter your recovery code, then make a new passkey on this phone with Face ID. You'll get a new recovery code afterwards."),
      code.node, err, btn);
  }

  // ---------------------------------------------------------------- the privacy note changed
  function consentScreen(me) {
    const c = (me && me.user && me.user.consent) || {};
    const state = { store: false, ai: !!(c.ai && c.ai.given) };
    const first = !(c.store && c.store.given);
    const t = ticks(state);
    const err = errBox();
    const btn = bigBtn("Agree and open Rhythm GO", (ev) => {
      if (!state.store) return;
      working(ev.currentTarget, "Saving your choice…", err, async () => {
        if (state.ai !== !!(c.ai && c.ai.given)) await RD.consent("ai", state.ai);
        await RD.consent("store", true);
        location.reload();
      });
    });
    btn.disabled = true;
    t.onStore(() => { btn.disabled = !state.store; });
    overlay(el("h1", {}, first ? "Your privacy choices" : "The privacy note has changed"),
      lead("Please read it again and tick to carry on. Your data stays as it is."),
      ...t.nodes, err, btn,
      el("button", { class: "acct-link danger", type: "button", onclick: () => deleteFlow() }, "I don't agree: delete my account and data"),
      el("button", { class: "acct-link", type: "button", onclick: () => signOutFlow() }, "Sign out for now"));
  }

  // ---------------------------------------------------------------- start-up gate (app-gym.js start())
  // false = a screen took over (and reloads the app when done), true = carry on opening the app.
  async function gate() {
    const code = RD.pendingRecovery();
    if (code) { recoveryScreen(code, { done: () => location.reload(), doneLabel: "Continue to Rhythm GO" }); return false; }
    const known = RD.consentedNotice() === Privacy.NOTICE_VERSION;
    const check = RD.me().then((m) => { if (m.needsConsent) { consentScreen(m); return false; } return true; });
    if (known) { check.catch((e) => console.error(e)); return true; }      // opens at once; the answer comes behind it
    try { return await check; } catch (e) { console.error(e); return e.status !== 401; }
  }

  // ---------------------------------------------------------------- delete and sign out (also used by Settings)
  function deleteFlow() {
    let close;
    close = sheet("Delete your account and data?",
      "This removes your name, workouts, body numbers, notes and coach plan from the server, and signs you out on this phone. It can't be undone.",
      el("p", { class: "acct-sheet-p" }, "Copies in the server's backups are gone within 90 days, and the backups kept by the person who runs Rhythm GO are cleaned up as well. Want to keep a copy? Close this and use \"Download my data\" first."),
      el("div", { class: "acct-stack" },
        el("button", { class: "ghost", onclick: () => close() }, "Keep my account"),
        el("button", { class: "primary danger-fill", onclick: async (ev) => {
          const b = ev.currentTarget; b.disabled = true; b.textContent = "Deleting…";
          try {
            await RD.deleteAccount();
            flash("Your account and data were deleted. You can make a new account with a new invite.");
            location.reload();
          } catch (e) {
            console.error(e);
            b.disabled = false; b.textContent = "Delete my account and data";
            toast(e.message || "Couldn't delete the account. Please try again.");
          }
        } }, "Delete my account and data")));
  }
  function signOutFlow() {
    const waiting = typeof GQ !== "undefined" ? GQ.length : 0;
    confirmSheet("Sign out?",
      "Your data stays safe on the server. Sign in again with your passkey (Face ID) on this phone or a new one." +
      (waiting ? ` ${waiting} change${waiting === 1 ? " hasn't" : "s haven't"} been sent yet (no signal), and will be lost if you sign out now.` : ""),
      "Sign out", async () => { await RD.logout(); flash("You're signed out."); location.reload(); }, "Stay signed in");
  }

  return { enabled, takeInvite, welcome, signup, recoverScreen, recoveryScreen, consentScreen, codeBlock, gate, deleteFlow, signOutFlow, flash };
})();
