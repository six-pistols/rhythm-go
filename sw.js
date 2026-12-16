// Rhythm GO. Keeps the phone app's own files (page, styles, scripts, icons) on the phone, so it opens at once, even with no
// signal. Each open serves the kept copy and fetches a fresh one behind it: a publish shows from the next open.
// Your data never passes through here: the data server (or OneDrive) and the sign-in are other sites, fetched by the page itself.
"use strict";
const KEEP = "rgym-shell-v13";
// The page and its files as they are named once published: gym/* and the shared web files all sit in the repo root.
const SHELL = [
  "./", "style.css?v=202612162356", "phone.css?v=202612162356", "lift-page.css?v=202612162356", "history.css?v=202612162356", "gym.css?v=202612162356", "onboarding.css?v=202612162356", "tab-strength.css?v=202612162356", "tab-body.css?v=202612162356", "gym-tabs.css?v=202612162356", "config.js?v=202612162356", "exercises.js?v=202612162356", "logic.js?v=202612162356",
  "lift-guide.js?v=202612162356", "lift-page.js?v=202612162356", "history.js?v=202612162356", "cloud.js?v=202612162356", "rhythm-data.js?v=202612162356", "privacy.js?v=202612162356", "coach-util.js?v=202612162356", "coach-targets.js?v=202612162356", "coach-body.js?v=202612162356", "coach-adapt.js?v=202612162356",
  "coach-pages.js?v=202612162356", "coach.js?v=202612162356", "coach-program.js?v=202612162356", "gym-ui.js?v=202612162356", "app-gym.js?v=202612162356", "session.js?v=202612162356", "tab-strength.js?v=202612162356", "tab-body.js?v=202612162356", "tabs.js?v=202612162356", "tab-schedule.js?v=202612162356", "tab-train.js?v=202612162356", "tab-coach.js?v=202612162356",
  "onboarding.js?v=202612162356", "settings.js?v=202612162356", "account.js?v=202612162356", "icon-192.png?v=202612162356", "apple-touch-icon.png?v=202612162356", "manifest.webmanifest"
];

self.addEventListener("install", (e) => {
  // one by one, so a renamed file can't stop the rest being kept (the page fills any gap on its first open)
  e.waitUntil(caches.open(KEEP).then((c) => Promise.all(SHELL.map((u) => c.add(u).catch(() => {})))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("rgym-") && k !== KEEP).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  const url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin) return;
  // the page itself: one kept copy, whatever is after the ? (the sign-in comes back with ?code=...)
  const key = req.mode === "navigate" ? new URL("./", location.href).href : req;
  e.respondWith(caches.open(KEEP).then(async (c) => {
    const kept = await c.match(key);
    const fresh = fetch(req, { cache: "no-cache" }).then((res) => {
      if (res.ok && res.type === "basic") c.put(key, res.clone());
      return res;
    });
    if (kept) { e.waitUntil(fresh.catch(() => {})); return kept; }
    return fresh;
  }));
});

// Rest-over ping (push-worker/): the rest server pushes when a rest ends; show it on the lock screen.
// Always shown: iOS drops a web app's push permission if a push arrives and nothing is shown.
self.addEventListener("push", (e) => {
  let n = {};
  try { const d = e.data ? e.data.json() : {}; n = d.notification || d; } catch { /* plain text or empty */ }
  e.waitUntil(self.registration.showNotification(n.title || "Rest over", { body: n.body || "Time for your next set.", tag: "rest", renotify: true, icon: "icon-192.png" }));
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => (cs.length ? cs[0].focus() : self.clients.openWindow("./"))));
});
