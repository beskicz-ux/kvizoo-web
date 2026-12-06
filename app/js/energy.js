// Energy (levels on demand, step 2; Marek, 2026-12-06): the daily limit of a free student in a course made of levels.
// No I/O, so Node tests and the app (web/js/energy.js re-exports it) run the same maths the server enforces.
//
// Copied from Duolingo's energy where it fits (public sources, Dec 2026; see the decision file
// brain/decisions/2026-12-05-kvizoo-levels-on-demand-energy.md): a tank of 25, every answer costs 1, mistakes drain it faster,
// Super/Max is unlimited. Marek's own rules win where they differ: +1 every 30 minutes up to the cap (Duolingo: about a day
// to full), and no energy back for a run of right answers (Marek, 2026-12-06: "taking too little"). A FULL tank finishes
// two levels of ~10 questions with about 5 left; a third waits for the refill ("2 lessons, max 3").
// Changed the same day (Marek, 2026-12-06, after build 31): "charge like 2 per answer... the user can make 1 level fully in one
// session, and he will reach like the half point of the second one". So an answer costs 2 and the tank holds 30: a level of 10
// is 20 and leaves 10, five questions of the next. A missed question asked again at the end costs nothing, so a student who
// misses some still finishes the level they started on a full tank (at 2 a retry, a 75 % student would need ~27 of 25).
//
// Kvizoo's own differences:
// - A mistake costs no extra on the answer itself: the lesson asks the missed question again at the end, and that retry costs
//   1 like any answer, so a mistake costs 2 in all. (Duolingo at launch charged +1 on the wrong answer and reviewed mistakes
//   for free; both come to the same 2, but a separate +1 on top of the paid retry made a 75 % student spend 18, not ~15.)
// - The Practice tab (reviewing what was already learnt) costs nothing: it builds nothing new and it is what raises readiness.
// - The very first lesson costs nothing: it has no way out (first-course no-fail), and a guest has no tank yet.
export const ENERGY = {
  cap: 30,
  refillMs: 30 * 60e3, // +1 every 30 minutes, empty to full in 15 h
  answer: 2, // every first try, right or wrong
  retry: 0, // a missed question asked again at the end of the round
  combo: 5, // every 5 correct answers in a row: a full-screen celebration in the lesson...
  comboGain: 0, // ...and no energy back (1 until 2026-12-06: a level cost Marek only 7-8 and left him 18)
};
// Step 3 (iOS only, not built): a rewarded ad gives +AD.gain, at most AD.perDay a day. pc-api's hook is grant() below.
export const AD = { gain: 5, perDay: 5 };

// What one answer costs. run: correct answers in a row INCLUDING this one (0 after a wrong one). retry: the question was missed
// earlier in this round and comes back. Negative = energy back.
export function costOf({ ok, run = 0, retry = false }) {
  if (retry) return ENERGY.retry;
  if (!ok) return ENERGY.answer;
  return ENERGY.answer - (run > 0 && run % ENERGY.combo === 0 ? ENERGY.comboGain : 0);
}

// A stored tank is { energy, at }: energy as of time at (ms). Time adds +1 per refillMs up to the cap; the part of an interval
// already waited is kept (at moves on by whole intervals only), and a full tank starts its clock again when it is first spent.
export function refill(tank, now = Date.now()) {
  const e = Math.max(0, Math.min(ENERGY.cap, Math.floor(Number(tank?.energy ?? ENERGY.cap))));
  const at = Number.isFinite(Number(tank?.at)) ? Number(tank.at) : now;
  if (e >= ENERGY.cap || at > now) return { energy: e, at: Math.min(at, now) };
  const k = Math.floor((now - at) / ENERGY.refillMs);
  return e + k >= ENERGY.cap ? { energy: ENERGY.cap, at: now } : { energy: e + k, at: at + k * ENERGY.refillMs };
}

// Spends cost (an answer's, from costOf) at now. Energy never goes below 0, and energy given back never goes over the cap.
export function spend(tank, cost, now = Date.now()) {
  const t = refill(tank, now), wasFull = t.energy >= ENERGY.cap;
  const energy = Math.max(0, Math.min(ENERGY.cap, t.energy - cost));
  // the clock runs only while the tank isn't full: spending from full starts it now
  return { energy, at: wasFull && energy < ENERGY.cap ? now : energy >= ENERGY.cap ? now : t.at };
}

// Energy given (step 3's ad, a gift): never over the cap.
export const grant = (tank, n, now = Date.now()) => spend(tank, -Math.max(0, n), now);

// What the app shows: energy now, when the next +1 lands and when the tank is full (ms timestamps, null when full).
export function energyView(tank, now = Date.now()) {
  const t = refill(tank, now);
  if (t.energy >= ENERGY.cap) return { energy: ENERGY.cap, cap: ENERGY.cap, nextAt: null, fullAt: null, refillMin: ENERGY.refillMs / 60e3 };
  const nextAt = t.at + ENERGY.refillMs;
  return { energy: t.energy, cap: ENERGY.cap, nextAt, fullAt: nextAt + (ENERGY.cap - t.energy - 1) * ENERGY.refillMs, refillMin: ENERGY.refillMs / 60e3 };
}
export const UNLIMITED = { unlimited: true, energy: ENERGY.cap, cap: ENERGY.cap, nextAt: null, fullAt: null, refillMin: ENERGY.refillMs / 60e3 };

// Can a lesson start (or the next question show)? The app asks before each question; the server refuses level builds at 0.
export const canPlay = (tank, now = Date.now()) => refill(tank, now).energy > 0;

// Who has a limit at all: a free student in a course made of levels. A running plan (Plus or Max, a trial, a gift), a paid
// course and a course with no order (Anna's, class codes) are unlimited, and so is the admin's test student.
export const limited = ({ levels, paid, plan, test }) => !!levels && !paid && !plan && !test;

// What a sequence of answers (true = right) costs: the tests tune ENERGY with it; nothing calls it at run time.
// An answer is true/false, or { ok, retry } for a question asked again.
export function levelCost(answers) {
  let run = 0, n = 0;
  for (const a of answers) { const ok = typeof a === "object" ? a.ok : a, retry = typeof a === "object" && !!a.retry; run = ok ? run + 1 : 0; n += costOf({ ok, run, retry }); }
  return n;
}
