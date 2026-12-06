// Daily study reminders by web push (Marek, 2026-11-15: a Duolingo-style notifications step in the setup).
// pc-api sends an empty push once a day at 18:00 the student's time, only on a day they haven't studied yet
// (action "remind", pg_cron hourly). An empty push needs no payload encryption: the service worker writes the words itself,
// from the text this page leaves in IndexedDB. Not Cache Storage: Anna's Penny worker on the same origin deletes every other cache.
import { api, store, iso } from "./util.js";
import { t, lang } from "./i18n.js";

// The public half of the VAPID key pair. The private half is the pc-api secret PC_VAPID_JWK (and in .env).
export const VAPID_PUBLIC = "BOYBe4gg1-AtUD1kSyJ1u4pSg2xJ6aTKQJb_BLtcvtdlDQHj9yhhZUOqL80aswEECQQxvqVwffC3FVtAh_DMquE";
export const REMIND_HOUR = 18; // same default as pc-api
// The student picks the hour in Settings > Reminders (Marek, 2026-12-05); kept on this device, sent with the web push row.
export const remindHour = () => { const h = store.get("remindHour"); return Number.isInteger(h) && h >= 0 && h <= 23 ? h : REMIND_HOUR; };
// 18:00 or 6:00 PM, as the student's language writes it
export const remindTime = (h = remindHour()) => { try { return new Date(2024, 0, 1, h).toLocaleTimeString(lang(), { hour: "numeric", minute: "2-digit" }); } catch { return h + ":00"; } };

// iPhone Safari has push only for an app added to the home screen (iOS 16.4+); in a normal tab there is no PushManager.
export const pushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && window.isSecureContext;
// "unsupported" | "default" (never asked) | "granted" | "denied"
export const pushState = () => pushSupported() ? Notification.permission : "unsupported";
const bytes = b64 => { const s = atob((b64 + "=".repeat((4 - b64.length % 4) % 4)).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(s, c => c.charCodeAt(0)); };
const ready = () => Promise.race([navigator.serviceWorker.ready, new Promise((_, rej) => setTimeout(() => rej(new Error("no_sw")), 6000))]);

// The words of the reminder, in the app's language, for the service worker.
export function saveText(tutorName) {
  return new Promise(res => {
    try {
      const rq = indexedDB.open("pc-push", 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore("kv");
      rq.onsuccess = () => {
        const tx = rq.result.transaction("kv", "readwrite");
        tx.objectStore("kv").put({ title: tutorName || t("brand"), body: t("pushBody"), lang: lang() }, "text");
        tx.objectStore("kv").put({ title: tutorName || t("brand"), body: t("pushReady"), lang: lang() }, "ready"); // the course-ready push (sw.js)
        tx.oncomplete = () => { rq.result.close(); res(true); }; tx.onerror = () => res(false);
      };
      rq.onerror = () => res(false);
    } catch { res(false); }
  });
}
// Asks the browser (only from a tap: browsers ignore or block a prompt nobody asked for) and subscribes.
// Returns the subscription as JSON, or null if the student said no or the browser can't.
export async function askPush(tutorName) {
  if (!pushSupported()) return null;
  const p = Notification.permission === "default" ? await Notification.requestPermission() : Notification.permission;
  if (p !== "granted") return null;
  return subscribe(tutorName);
}
export async function subscribe(tutorName) {
  const reg = await ready();
  // a browser without a reachable push service can leave subscribe() pending: give up after 10 s rather than hold the button
  const sub = await reg.pushManager.getSubscription() || await Promise.race([reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(VAPID_PUBLIC) }),
    new Promise((_, rej) => setTimeout(() => rej(new Error("push_timeout")), 10000))]);
  await saveText(tutorName);
  return sub.toJSON();
}
export async function current() {
  if (pushState() !== "granted") return null;
  try { return (await (await ready()).pushManager.getSubscription())?.toJSON() || null; } catch { return null; }
}
const tz = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Prague"; } catch { return "Europe/Prague"; } };
export const sendSub = (session, sub) => api("push_sub", { session, sub, tz: tz(), lang: lang(), hour: remindHour() });
export async function turnOff(session) {
  const sub = await current();
  try { await api("push_off", { session, endpoint: sub?.endpoint }); } finally {
    try { const s = await (await ready()).pushManager.getSubscription(); await s?.unsubscribe(); } catch { /* the server row is gone either way */ }
  }
}

/* ---------- the iPhone app (Capacitor, 2026-12-02) ----------
   The app's web view has no service worker and no PushManager, so the web push above never runs there. Instead the app
   schedules its own local notifications (@capacitor/local-notifications, reached as window.Capacitor.Plugins, no bundler):
   one at REMIND_HOUR on each of the next REMIND_DAYS days, none today once today's lesson is done, none from the exam day
   on, the same rules as pc-api's "remind". The list is rebuilt whenever a course opens and after every round, so a
   student who studied today hears nothing today. Nothing goes through pc-api. On by a tap only: Settings → Reminders, or
   the one ask after the first finished lesson (never at launch; Apple 4.5.4, the app works fully without it). */
export const REMIND_DAYS = 21;
const IDS = Array.from({ length: REMIND_DAYS }, (_, i) => 7100 + i), NOON = Array.from({ length: REMIND_DAYS }, (_, i) => 7200 + i);
export const NOON_HOUR = 12;
export const isApp = () => !!globalThis.Capacitor?.isNativePlatform?.();
// The app's own look (2026-12-02): html.native hides every scroll bar (app.css); iOS shows its own only while scrolling.
if (isApp()) globalThis.document?.documentElement.classList.add("native");
const LN = () => globalThis.Capacitor?.Plugins?.LocalNotifications;
export const appRemindSupported = () => isApp() && !!LN();
// "unsupported" | "default" (never asked) | "granted" | "denied"
export async function appRemindState() {
  if (!appRemindSupported()) return "unsupported";
  try { const p = (await LN().checkPermissions()).display; return p === "granted" ? "granted" : p === "denied" ? "denied" : "default"; }
  catch { return "unsupported"; }
}
export const appRemindOnNow = async () => !!store.get("remindApp") && await appRemindState() === "granted";
async function cancelAll() { try { await LN()?.cancel({ notifications: [...IDS, ...NOON].map(id => ({ id })) }); } catch { /* nothing was scheduled */ } }
// plan: { title, studiedToday, examDate, ready, target } — the tutor's name, whether today's lesson is done, the exam day (YYYY-MM-DD)
// or null, readiness now and the student's target (%). Below the target the evening text names both numbers, and in the last two
// weeks before the exam a second reminder comes at noon (Marek, 2026-12-03: "push them more" toward the grade they picked).
export async function appRemindPlan(plan) {
  if (!appRemindSupported()) return;
  await cancelAll();
  if (!await appRemindOnNow()) return;
  const now = new Date(), list = [];
  for (let i = 0; i < REMIND_DAYS; i++) {
    const at = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i, remindHour(), 0, 0);
    if (plan.examDate && iso(at) >= plan.examDate) break;
    if (at <= now || (i === 0 && plan.studiedToday)) continue;
    const behind = plan.target && plan.ready != null && plan.ready < plan.target;
    const body = behind ? t("pushBehind", { r: plan.ready, g: plan.target }) : t("pushBody");
    list.push({ id: IDS[i], title: plan.title || t("brand"), body, schedule: { at, allowWhileIdle: true } });
    const noon = new Date(at); noon.setHours(NOON_HOUR);
    const close = plan.examDate && (new Date(plan.examDate + "T12:00") - at) / 864e5 <= 14;
    if (behind && close && noon > now && !(i === 0 && plan.studiedToday)) list.push({ id: NOON[i], title: plan.title || t("brand"), body: t("pushNoon", { g: plan.target }), schedule: { at: noon, allowWhileIdle: true } });
  }
  if (list.length) await LN().schedule({ notifications: list }).catch(() => { });
}
// From a tap only: iOS shows its own question once; after a no, only the Settings app can change it.
export async function appRemindOn(plan) {
  // iOS asks once; after a yes, turning reminders back on in Settings needs no second question
  const p = await appRemindState() === "granted" ? "granted" : await LN().requestPermissions().then(r => r.display).catch(() => "denied");
  if (p !== "granted") return false;
  store.set("remindApp", true);
  await appRemindPlan(plan);
  return true;
}
export async function appRemindOff() { store.set("remindApp", false); await cancelAll(); }
