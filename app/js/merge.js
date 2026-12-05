// Progress merge, same logic as Penny's mergeState. Used by the browser and by pc-api (keep both copies identical; a test checks it).
export function defaults() {
  return { v: 1, saved: 0, cards: {}, q: {}, read: {}, lessons: {}, xp: {}, done: {}, seen: {}, sound: true };
}
export function mergeState(a, b) {
  if (!b || typeof b !== "object" || !Object.keys(b).length) return a;
  if (!a || !Object.keys(a).length) return Object.assign(defaults(), b);
  if ((a.epoch || 0) !== (b.epoch || 0)) return Object.assign(defaults(), (a.epoch || 0) > (b.epoch || 0) ? a : b);
  const newer = (a.saved || 0) >= (b.saved || 0) ? a : b, older = newer === a ? b : a;
  const out = Object.assign(defaults(), older, newer);
  const by = (k, f) => { const x = a[k] || {}, y = b[k] || {}; const o = {}; for (const id of new Set([...Object.keys(x), ...Object.keys(y)])) o[id] = !(id in x) ? y[id] : !(id in y) ? x[id] : f(x[id], y[id]); out[k] = o; };
  by("read", (x, y) => Math.min(x || y, y || x));
  by("cards", (x, y) => ((x.last || 0) !== (y.last || 0) ? ((x.last || 0) > (y.last || 0) ? x : y) : ((x.reps || 0) >= (y.reps || 0) ? x : y)));
  // The newest answer decides whether an item is right now (ok, last), but what a level's percentage counts never goes
  // back because one device didn't know about an answer on another (Anna, 2026-12-05: a level reset on her second device):
  // a first try that was right stays right, and the count of answers stays the highest.
  by("q", (x, y) => {
    const n = (x.last || 0) >= (y.last || 0) ? x : y, f = (x.f ?? x.ok) || (y.f ?? y.ok);
    return { ...n, f: !!f, n: Math.max(x.n || 0, y.n || 0) };
  });
  // A level's (or test's) best result stays the best either device reached; the rest comes from the newest play.
  by("lessons", (x, y) => {
    const n = (x.ts || 0) >= (y.ts || 0) ? x : y;
    return "best" in x || "best" in y ? { ...n, best: Math.max(x.best || 0, y.best || 0) } : n;
  });
  by("xp", (x, y) => Math.max(x || 0, y || 0));
  by("seen", (x, y) => x || y);
  by("done", (x, y) => { const o = { ...x }; for (const k in y) o[k] = typeof y[k] === "number" ? Math.max(o[k] || 0, y[k]) : (o[k] || y[k]); return o; });
  out.saved = Math.max(a.saved || 0, b.saved || 0);
  return out;
}
// After the server's copy is merged in: true when this device holds progress the server never got (a save that failed,
// or the app closed before it was sent). Then it is sent now, instead of waiting for the next answer, so another device
// opening the course sees it.
export function aheadOf(local, server) {
  return (local?.saved || 0) > (server?.saved || 0);
}
