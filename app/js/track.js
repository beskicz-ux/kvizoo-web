// The activity log for the admin page (2026-12-07, pc-api "ev", migration 036): which screen a student opens, a beat every 30 s while
// the app is open and visible, and "hide" when it goes to the background. That gives session time and the screen they left on.
// Only page names and lesson ids ("/app/s/lesson", "L3"), never what they typed or answered. Sent in batches about every 20 s
// and when the page is hidden (sendBeacon, so it survives closing). Signed in: by session; during setup: by the order.
// Not sent from localhost or 127.0.0.1 (tests and previews), nor from a browser where the admin page set pc.notrack.
import { store } from "./util.js";
import { isApp } from "./push.js";

const API = "https://mlgedjxcoqaccbzxtmsu.supabase.co/functions/v1/pc-api";
const BEAT_MS = 30e3, FLUSH_MS = 20e3, MAX_QUEUE = 120;
let queue = [], current = null, beatT = null, flushT = null;

const on = () => {
  try { if (localStorage.getItem("pc.notrack")) return false; } catch { /* blocked storage: count */ }
  if (isApp()) return true;
  return /(^|\.)kvizoo\.com$/.test(location.hostname);
};
// Whose events these are: the signed-in session, else the setup's order. Read at send time, so a sign-up mid-batch sends as the account.
const owner = () => {
  const s = store.get("session", null), d = store.get("draft", null);
  return s?.token ? { session: s.token } : d?.orderToken ? { orderToken: d.orderToken } : null;
};
function push(k, s = current?.s, d = current?.d) {
  if (!on()) return;
  queue.push({ k, s: s ?? null, d: d ?? null, at: Date.now() });
  if (queue.length > MAX_QUEUE) queue = queue.slice(-MAX_QUEUE);
  if (!flushT) flushT = setTimeout(() => flush(), FLUSH_MS);
}
function flush(beacon = false) {
  clearTimeout(flushT); flushT = null;
  const who = owner();
  if (!queue.length || !who) return;
  const now = Date.now(), batch = queue.splice(0, 40).map(({ at, ...e }) => ({ ...e, t: now - at }));
  const body = JSON.stringify({ action: "ev", ...who, app: isApp(), events: batch });
  if (queue.length) flushT = setTimeout(() => flush(), 1000);
  try { if (beacon && navigator.sendBeacon && navigator.sendBeacon(API, body)) return; } catch { /* fall through */ }
  try { fetch(API, { method: "POST", body, keepalive: true, headers: { "Content-Type": "text/plain" } }).catch(() => { }); } catch { /* never break the app */ }
}
function beats() {
  clearInterval(beatT);
  beatT = setInterval(() => { if (document.visibilityState === "visible" && current) push("beat"); }, BEAT_MS);
}

// A screen the app shows (app.js render, once it settles). The same screen again (a re-render) isn't a new one.
export function screen(s, d = null) {
  if (current && current.s === s && current.d === d) return;
  current = { s, d };
  push("screen", s, d);
  if (!beatT) beats();
}
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden") { if (current) push("hide"); flush(true); }
  else if (current) { push("screen", current.s, current.d); beats(); } // back: a new session starts on the same screen
});
addEventListener("pagehide", () => flush(true));
