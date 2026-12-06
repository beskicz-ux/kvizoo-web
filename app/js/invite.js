// "Send this course to a classmate" (2026-12-05). The rules and the share step, with no page or storage of their own, so the
// Node tests run them (tests/invite.test.mjs). The sheet itself is in course.js; the link page a friend opens is in app.js.

// S.seen key: the day-2 sheet has been shown. S.seen merges with OR across devices (merge.js), so it shows once per course.
export const INVITE_SEEN = "invite";
// The link's query parameter, kvizoo.com/app/?k=<code> (pc-api copy.js INVITE_PARAM; ?t= is a tester link, ?c= a bio link).
export const INVITE_PARAM = "k";

const pad = n => String(n).padStart(2, "0");
const dayOf = ts => { const d = new Date(ts); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
// A plain lesson's record in S.lessons: its own id. "test:", "gold:" and "done:" records are something else.
const plainLesson = k => !String(k).includes(":");

// The days before `today` the student studied this course: answered something (S.done) or finished a lesson (S.lessons).
export function studyDaysBefore(S, today) {
  const days = new Set();
  for (const [d, v] of Object.entries(S?.done || {})) if (d < today && ((v?.ms || 0) > 0 || (v?.items || 0) > 0)) days.add(d);
  for (const [k, v] of Object.entries(S?.lessons || {})) if (plainLesson(k) && v?.ts) { const d = dayOf(v.ts); if (d < today) days.add(d); }
  return days;
}

// Whether a plain lesson was already finished today. finish() asks before it writes the lesson that just ended.
export const lessonFinishedOn = (S, day) => Object.entries(S?.lessons || {}).some(([k, v]) => plainLesson(k) && v?.ts && dayOf(v.ts) === day);

// The day-2 sheet is due after this finish when all of these hold:
// - a plain lesson ended (not a test, a gold round, endless practice or a review), and it is the first one finished today;
// - the student studied on an earlier day: today is their 2nd study day (or a later one, if day 2 had no plain lesson);
// - Continue goes back to the course's map (not the store at the end of the free start, not the guest's save screen),
//   so the sheet comes after the score and the readiness screen, never over them;
// - a signed-in account (a guest is still asked to save the course first), and the sheet has never been shown.
export function inviteDue({ S, today, plain, firstOfDay, guest, toMap }) {
  if (!plain || !firstOfDay || guest || !toMap) return false;
  if (S?.seen?.[INVITE_SEEN]) return false;
  return studyDaysBefore(S, today).size >= 1;
}

// The invite code in a page address (?k=<code>), cleaned like pc-api's normInviteCode; null when there is none.
export function inviteCodeFrom(search) {
  let q = null;
  try { q = new URLSearchParams(String(search || "")).get(INVITE_PARAM); } catch { /* junk address */ }
  return q === null ? null : String(q).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 20);
}
// The query string without ?k=, every other part kept.
export function withoutInvite(search) {
  let p;
  try { p = new URLSearchParams(String(search || "")); } catch { p = new URLSearchParams(); }
  p.delete(INVITE_PARAM);
  const s = p.toString();
  return s ? "?" + s : "";
}

// Shares the link the best way the device has: the iPhone app's share sheet (a Capacitor Share plugin, when the app has
// one), the browser's (navigator.share, phones and Safari), else the link is copied. Returns "share", "copy", or null when
// the student closed the share sheet without sending (nothing to count) or nothing worked.
export async function shareLink({ url, title, text }, env = globalThis) {
  const cap = env.Capacitor?.isNativePlatform?.() && env.Capacitor.Plugins?.Share;
  try {
    if (cap) { await cap.share({ title, text, url, dialogTitle: title }); return "share"; }
    if (env.navigator?.share && (!env.navigator.canShare || env.navigator.canShare({ url }))) { await env.navigator.share({ title, text, url }); return "share"; }
  } catch (e) {
    if (e?.name === "AbortError" || /cancel/i.test(String(e?.message ?? e))) return null; // closed by the student
    // any other failure: copy instead
  }
  return (await copyText(`${text} ${url}`.trim(), env)) ? "copy" : null;
}
export async function copyText(s, env = globalThis) {
  try { await env.navigator.clipboard.writeText(s); return true; } catch { /* no clipboard permission: the old way */ }
  try {
    const d = env.document, ta = d.createElement("textarea");
    ta.value = s; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    d.body.appendChild(ta); ta.select(); const ok = d.execCommand("copy"); ta.remove(); return !!ok;
  } catch { return false; }
}
