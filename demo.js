// Demo data for http://localhost/gym/?demo=seeded (never loaded by the real app: app-gym.js fetches it only for that URL).
// A friend with about 12 weeks of history on a 4-day program from CoachProgram.buildProgram, written the way tests/coach_fixtures.py
// writes a case: sessions follow the real rotation (L.nextSplit + L.sessionNames), reps hover around the range, the weight goes up
// when the top of the range is reached, a few plateaus and a weigh-in every week. make(today) -> {"gym.json", "coach.json"}.
"use strict";

const DemoSeed = (() => {
  const START = [[/leg press/, 90], [/squat|deadlift|rdl|romanian/, 60], [/bench|chest press|incline/, 40], [/military|overhead|shoulder press/, 25],
    [/row|pulldown|pull-up|assisted/, 40], [/lateral|rear delt|fly|pec deck|face pull/, 8], [/curl|forearm|wrist/, 12],
    [/pushdown|extension|skull|triceps/, 18], [/calf|shrug/, 40], [/leg curl|leg ext/, 35]];
  const BODYWEIGHT = /hanging|push-up|plank|crunch|^pull-up$|^dip$|^chin-up$/;
  const CABLE = /cable|pulldown|pushdown|archer|face pull/;

  function make(t0) {
    let seed = 20261215;
    const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
    const pick = (a) => a[Math.floor(rnd() * a.length)];
    const weeks = 12, start = L.addDays(t0, -weeks * 7);
    const about = { height_cm: 178, weight_kg: 86, target_kg: 80 };
    const prog = CoachProgram.buildProgram({ experience: "regular", days: 4, alone: true, cardio: "stairmaster", about, today: start });
    const files = programFiles(prog, about);
    const g = { ...clone(GYM_DEFAULTS), ...files.gym, weights: {}, done: [], sessions: {}, workouts: {} };
    const lifts = {};
    const spread = [0, 1, 3, 4];                                   // Monday, Tuesday, Thursday, Friday
    for (let d = start; d < t0; d = L.addDays(d, 1)) {             // today stays free: the plan for it is what Train shows
      if (!spread.includes(L.weekday(d)) || rnd() < 0.12) continue;
      const i = L.nextSplit(g, d);
      if (i < 0) continue;
      const split = g.splits[i], exs = [];
      L.sessionNames(g, split, d).forEach((name, idx) => {
        const key = name.toLowerCase();
        let st = lifts[key];
        if (!st) {
          const bw = BODYWEIGHT.test(key) && !/assist/.test(key), base = (START.find(([re]) => re.test(key)) || [0, 20])[1];
          st = lifts[key] = { kg: bw ? null : /assist/.test(key) ? pick([35, 40, 45]) : base, base, n: 0, plat: rnd() < 0.3 ? 2 + Math.floor(rnd() * 3) : null };
        }
        st.n++;
        const main = idx < 2, lo = main ? 4 : 8, hi = main ? 8 : 13, assisted = /assist/.test(key);
        const flat = st.plat !== null && st.n > st.plat && st.n <= st.plat + 5;
        const roll = rnd();
        const reps = flat ? lo + 1 : roll < 0.45 ? hi + pick([0, 0, 1]) : roll < 0.85 ? lo + Math.floor(rnd() * (hi - lo + 1)) : Math.max(1, lo - 1);
        let kg = st.kg;
        if (kg !== null && !flat && reps >= hi && rnd() < 0.4) st.kg = kg = assisted ? Math.max(0, kg - 5) : Math.min(kg + (L.stepFor ? L.stepFor(name, kg) : 2.5), st.base * 1.5);   // a step up now and then, never past 1.5 x the start
        if (kg !== null && CABLE.test(key)) kg = Math.max(5, kg);
        const n = 2 + Math.floor(rnd() * 3), sets = [];
        for (let s = 0; s < n; s++) sets.push({ kg, reps: s === 0 ? reps : Math.max(1, reps - pick([0, 1, 1, 2])) });
        exs.push({ name, kg, reps, done: true, sets });
      });
      const iso = d;
      g.sessions[iso] = [...split.groups];
      g.workouts[iso] = { exercises: exs, cardio: rnd() < 0.5 ? [{ machine: "Stairmaster", kcal: 75, when: "end" }] : [], check: pick(["fresh", "ok", "ok", "tired"]) };
      g.done.push(iso);
    }
    for (let k = 0; k <= weeks; k++) g.weights[L.addDays(start, k * 7)] = Math.round((about.weight_kg - k * 0.3 + (rnd() - 0.5) * 0.4) * 10) / 10;
    g.done.sort();
    const coach = { ...files.coach };
    return { "gym.json": g, "coach.json": coach };
  }
  return { make };
})();
