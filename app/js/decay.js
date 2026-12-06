// How readiness fades: spaced repetition (pure, tested in tests/decay.test.mjs). Marek, 2026-12-06: "When you read something
// for the first time, you will forget it in about 2 days. For the second time, in about a week. 3 times, in about 3 weeks."
// Then: "don't make it super strict … maybe a week until it drops 50 %, or 3 days until it drops to 80 or 70, so it keeps the
// user wanting to come back and isn't demotivating." So a level practised once halves in a week (about 74 % after 3 days),
// and every later occasion roughly doubles that: 2 weeks, a month, 2 months, 3 months at most.
// A level's readiness halves after HALF[n - 1] days without practice, n being how many separate occasions it was practised on.
// The iPhone widget does the same sum (widget.js, KvizooWidgetData.swift) from the half-life the app hands it.
export const HALF = [7, 14, 30, 60, 90];
// Answers less than this after the occasion counted last belong to the same sitting (or the same evening) and count once.
export const SPACED = 20 * 3600e3;
// A level practised before 2026-12-06 has no count: it counts as 1, the week every level had until then, so nobody's
// readiness drops on the update.
export const LEGACY = 1;
const DAY = 864e5;

export const halfDays = n => HALF[Math.min(HALF.length, Math.max(1, n || 1)) - 1];

// The count after a right answer (or a recalled card) at `now`. o: the level's record { n, ts } or undefined; last: when the
// level was last practised (0 = never), for a level from before the count.
export function countReview(o, last, now) {
  const r = o || (last ? { n: LEGACY, ts: last } : { n: 0, ts: 0 });
  return now - r.ts < SPACED ? { n: Math.max(1, r.n), ts: r.ts } : { n: r.n + 1, ts: now };
}

// How much of a level is still remembered at `now`: 1 just after practice, half after its half-life. 0 if never practised.
export const fadeAt = (last, n, now) => last ? Math.pow(.5, Math.max(0, now - last) / (halfDays(n) * DAY)) : 0;
