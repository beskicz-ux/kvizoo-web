// The course itself: the map, notes, review, the profile with settings, the lesson players and sync.
import { $, $$, view, esc, store, api, courseApi, markBusy, today, addDays, shuffle, pick, norm, fillMatch, md, mdi, sfx, confetti, toast, ic, canHaptic, haptic } from "./util.js";
import { levelFinished } from "./native.js";
import { t, pl, lang, itemCount, lessonCount, errText, days as daysTxt, inDays, inWeeks, fmtDay, fmtDayShort, dayFit, studyTime, courseLang } from "./i18n.js";
import { ham, teacher } from "./art.js";
import { zooCast, zooScene, zooBox, zooPlay, zooStop, zooPose, TIRED } from "./zoo.js";
import { mergeState, defaults, aheadOf } from "./merge.js";
import { daysBetween } from "./forecast.js";
import { viewVoice } from "./voice.js";
import { widgetSync, widgetOnOpen, widgetClear } from "./widget.js";
import { persona } from "./persona.js";
import { slideRef, isDoc } from "./slides.js";
import { formatsHtml, bindFormats, cleanFormats, allOn } from "./formats.js";
import { cardTest } from "./cardtest.js";
import { asFormat } from "./asformat.js";
import { mapPosition } from "./mappos.js";
import { halfDays, countReview, fadeAt, LEGACY } from "./decay.js";
import { skeleton, mix, chapterColour, TAB_ICONS, PRAC_ICONS, brainIcon, calIcon, doneIcon, timeIcon, GEAR, CHEV_DOWN, CHEV, CLOSE, NOTES_ICON, setIcon, COURSE_ICONS, LOOK_COLS, lookOf, sqHtml, LEVEL_ICONS, MAP_ICONS, TICK, levelIcon, langSheet, langName, sheet, applyTheme, yearWheel } from "./ui.js";
import { phaseOf, iconFor, barTarget, phaseStart, stageText } from "./build.js";
import { calHtml, bindCal, planHtml, carouselHtml, bindCarousel, startNewSubject } from "./app.js";
import { iapAvailable, iapRestore, iapListen } from "./iap.js";
import { inviteDue, lessonFinishedOn, shareLink, INVITE_SEEN } from "./invite.js";
import { ENERGY, costOf, spend, energyView } from "./energy.js";
import { pushSupported, pushState, askPush, current, sendSub, turnOff, saveText, remindTime, remindHour, isApp, appRemindSupported, appRemindState, appRemindOnNow, appRemindPlan, appRemindOn, appRemindOff } from "./push.js";

const DAY = 86400000;
export const TUTORS = [
  { id: "penny", idx: -1, name: "Penny", with: "s Penny" },
  { id: "bear", idx: 0, name: "Bára", with: "s Bárou" },
  { id: "fox", idx: 1, name: "Emil", with: "s Emilem" },
  { id: "cat", idx: 2, name: "Oskar", with: "s Oskarem" },
  { id: "pig", idx: 3, name: "Rozárka", with: "s Rozárkou" },
  { id: "frog", idx: 4, name: "Kvido", with: "s Kvidem" },
  { id: "panda", idx: 5, name: "Mia", with: "s Miou" },
];
const tutorOf = id => TUTORS.find(x => x.id === id) || TUTORS[0];
// Czech needs the instrumental ("Učit se s Emilem"); the other languages take the plain name in {name}.
export const tutorWith = id => lang() === "cs" ? tutorOf(id).with : tutorOf(id).name;
export function tutorArt(id, cls = "", mood = "open") {
  const x = tutorOf(id);
  return x.idx < 0 ? ham(mood, cls) : teacher(x.idx, cls);
}

/* ---------- state ---------- */
let ACCESS = { paid: true, building: false, status: "ready" }, restTimer = null;
// Apple 3.1.1 (2026-12-02): in the iPhone app plans are sold only through In-App Purchase (iap.js). The buy UI (Unlock,
// the store) shows there only when the App Store answers with our products (APP_IAP); without it a locked lesson is just
// locked. A plan bought on the web still opens everything (3.1.3(b)), so a student with a running plan keeps the way to open
// a course with it (APP_PLAN).
let APP_PLAN = false, APP_IAP = false;
// Since 2026-12-05 the app always points to the store (Marek couldn't find Plus/Max); the store page itself says when the
// App Store can't sell right now.
const sells = () => true;
// Plus or Max running (pc-api access.plan, 2026-12-06). Until the server sends it, a missing plan means none: the map then
// keeps today's order, and "Jump here" offers Plus.
const hasPlan = () => ACCESS.plan === "plus" || ACCESS.plan === "max";
let TAPPED = null; // the locked lesson the student tapped, so the store can name it
let FMT = null; // this course's question types (pc_orders.formats via pc-api course), Settings → Question types
let C = null, SLUG = null, STUDENT = null, S = defaults(), ITEM = {}, LESSON = {}, TOKEN = null;
const lsKey = () => "progress." + SLUG;
export function resetCourse() { C = null; SLUG = null; clearTimeout(restTimer); clearInterval(restTick); clearTimeout(levelTimer); }
const SYNC = {
  timer: null, state: "ok",
  later() { clearTimeout(this.timer); this.timer = setTimeout(() => this.push(), 1500); this.state = "saving"; },
  // got: a progress_load already on its way (loadCourse starts it beside the course, one round trip instead of two)
  async pull(got) {
    try {
      const r = await (got || api("progress_load", { session: TOKEN })), ahead = aheadOf(S, r.data);
      S = mergeState(S, r.data); store.set(lsKey(), S); this.state = "ok";
      if (ahead) await this.push(); // this device has answers the server never got: send them now, not at the next answer
    } catch (e) { this.state = "offline"; }
  },
  async push() {
    clearTimeout(this.timer);
    try { const r = await api("progress_save", { session: TOKEN, data: S }); S = mergeState(S, r.data); store.set(lsKey(), S); this.state = "ok"; } catch (e) { this.state = "offline"; }
  },
};
addEventListener("online", () => { if (TOKEN) SYNC.push(); });
document.addEventListener("visibilitychange", () => { if (!TOKEN) return; if (document.hidden) { if (SYNC.state !== "ok") SYNC.push(); } else SYNC.pull(); });
function save() { S.saved = Date.now(); store.set(lsKey(), S); SYNC.later(); }

const doneToday = () => { const d = today(); S.done[d] = S.done[d] || {}; return S.done[d]; };
function addXP(n) { const d = today(); S.xp[d] = (S.xp[d] || 0) + n; doneToday().items = (doneToday().items || 0) + 1; save(); }
const totalMs = () => Object.values(S.done).reduce((a, d) => a + (d.ms || 0), 0);
const examDate = () => STUDENT?.examDate || C?.meta.examDate || null;
const daysToExam = () => examDate() ? daysBetween(today(), examDate()) : null;
const curTutor = () => store.get("tutor." + SLUG, null) || STUDENT?.tutor || C?.meta.tutor || "fox";

/* ---------- spaced repetition, same rules as Penny ---------- */
function grade(id, g) {
  const s = S.cards[id] || { reps: 0, ease: 2.4, ivl: 0, lapses: 0 };
  const now = Date.now(), sod = new Date(now).setHours(0, 0, 0, 0);
  if (g === 0) { s.lapses++; s.ease = Math.max(1.3, s.ease - .2); s.ivl = 0; s.reps = 0; s.due = now + 60e3; }
  else if (g === 1) {
    s.ease = Math.max(1.3, s.ease - .15);
    if (s.reps === 0) { s.ivl = 0; s.due = now + 6 * 60e3; } else { s.ivl = Math.max(1, Math.round(s.ivl * 1.2)); }
    s.reps++;
  } else if (g === 2) { s.ivl = s.reps === 0 ? 1 : s.reps === 1 ? 3 : Math.round(Math.max(1, s.ivl) * s.ease); s.reps++; }
  else { s.ease += .15; s.ivl = s.reps === 0 ? 3 : Math.round(Math.max(1, s.ivl) * s.ease * 1.3); s.reps++; }
  if (s.ivl >= 1) {
    const left = daysToExam();
    if (left != null) s.ivl = Math.min(s.ivl, Math.max(1, Math.floor(Math.max(1, left) / 2)));
    s.due = sod + s.ivl * DAY;
  }
  if (g >= 2) reviewed(ITEM[id]?._l); // a card recalled (not "again") is a review for readiness, as a right answer is
  s.last = now; S.cards[id] = s; save();
  return s;
}
// A flashcard can also be answered as a test (cardtest.js, 2026-12-05): then it has a question's record too, and either one counts.
// Any item can be played as a card or a question (cardtest.js; asformat.js for the student's question types): either record counts.
const mastered = it => (S.cards[it.id]?.reps || 0) >= 1 || !!S.q[it.id]?.ok;
// Played: answered at least once, right or wrong. The map counts this (Marek, 2026-12-06: a finished round fills its
// stripe and a level played through is done, whatever the score); how well it went is readiness's job (lessonWorth).
const played = it => mastered(it) || !!S.q[it.id];
const dueIds = () => Object.keys(S.cards).filter(id => ITEM[id] && S.cards[id].due <= Date.now());
const mistakeIds = () => Object.keys(S.q).filter(id => ITEM[id] && !S.q[id].ok);
// The items a lesson can show in the student's question types (asformat.js); an item none of them can show doesn't hold the
// level back (2026-12-06). If none can, all of them count, as the player then shows them as they are.
const fmtOpt = l => ({ cardTest: cardTestOf, yes: t("tfT"), no: t("tfF"), pool: l.items });
const SHOWN = new Map(); // lesson id + types → its showable items (the map asks often; a course's items don't change once loaded)
const showable = l => {
  if (!FMT?.length || allOn(FMT)) return l.items;
  const k = l.id + "|" + FMT.join() + "|" + l.items.length;
  if (!SHOWN.has(k)) { const a = l.items.filter(it => FMT.includes(asFormat(it, FMT, fmtOpt(l)).type)); SHOWN.set(k, a.length ? a : l.items); }
  return SHOWN.get(k);
};
const lessonPct = l => { const a = showable(l); return a.length ? a.filter(played).length / a.length : (S.lessons[l.id] ? 1 : 0); };
// A finished level stays finished (Marek, 2026-12-03): later mistakes and time away lower readiness, never the map.
const lessonDone = l => lessonPct(l) >= 1 || !!S.lessons["done:" + l.id] || !!S.lessons["gold:" + l.id];
function keepDone() {
  let ch = false;
  allLessons().forEach(l => { if (l.items.length && !S.lessons["done:" + l.id] && lessonPct(l) >= 1) { S.lessons["done:" + l.id] = { ts: Date.now() }; ch = true; } });
  if (ch) save();
}
// f: the first try of the latest round that asked it (Marek, 2026-12-05). Retries make "ok" true in the end, so readiness
// counts "f": a level played at 50 % on first tries is half ready, not done-and-ready.
function record(it, ok, first) { if (ok) reviewed(it._l); const o = S.q[it.id]; S.q[it.id] = { ok, f: first ? ok : o?.f ?? ok, last: Date.now(), n: (o?.n || 0) + 1 }; save(); }
const allLessons = () => C.units.flatMap(u => u.lessons);
const openLessons = () => allLessons().filter(l => !l.locked);
const lockedCount = () => allLessons().length - openLessons().length;
// Practised anything today (local calendar day): the readiness % is muted until then (.todo).
const studiedToday = () => { const d0 = new Date(); d0.setHours(0, 0, 0, 0); return allLessons().some(l => lastReview(l) >= d0.getTime()); };
const lastReview = l => Math.max(0, ...l.items.map(it => Math.max(S.cards[it.id]?.last || 0, S.q[it.id]?.last || 0)), S.lessons[l.id]?.ts || 0);
// Readiness fades by spaced repetition (decay.js): the more separate occasions a level was practised on, the slower.
// "rv:<level>" in S.lessons = { n, ts }: that count, and when the occasion counted last began.
const reviews = l => S.lessons["rv:" + l.id]?.n || (lastReview(l) ? LEGACY : 0);
const halfLife = l => halfDays(reviews(l));
const fade = (l, now) => fadeAt(lastReview(l), reviews(l), now);
// a right answer or a recalled card: called before the answer is stored, so lastReview is still the one before it
function reviewed(lid) { const l = LESSON[lid]; if (l) S.lessons["rv:" + lid] = countReview(S.lessons["rv:" + lid], lastReview(l), Date.now()); }
// The iPhone widget (widget.js): raw [mastered share, last review, half-life in days] per lesson, so it can redo readiness() itself.
let widgetOpenOn = false;
const pushWidget = () => { if (!C) return; widgetSync({ slug: SLUG, title: C.meta.title, examDate: examDate(), lessons: allLessons().map(l => [Math.round(lessonWorth(l) * 1000) / 1000, lastReview(l), halfLife(l)]), firstDay: Object.keys(S.done).sort()[0] || null });
  if (!widgetOpenOn) { widgetOpenOn = true; widgetOnOpen(() => { ctx?.nav(`#/s/${SLUG}/settings`); setTimeout(() => dateSheet(), 400); }, () => ctx?.nav(nextTask()[0])); } };
// Readiness: the average over every topic of how much is mastered; a topic's score halves for each 7 days since it was last reviewed.
// One level's readiness, 0-100: how much of it is mastered, halving for each 7 days since it was last practised.
// What a level is worth to readiness (Marek, 2026-12-05): the share of its questions right on the first try of their latest
// round (exam rounds count too, so a slip there lowers it), up to 90 % for a finished level and 100 % once it is gold.
// 100 % on every level = 90 % ready; every level gold = 100 %.
// A flashcard counts by whichever came last: its test (first try, as a question) or its self-rating.
const qScore = q => q ? ((q.f ?? q.ok) ? 1 : 0) : 0;
const itemScore = it => S.q[it.id] && (S.q[it.id].last || 0) >= (S.cards[it.id]?.last || 0) ? qScore(S.q[it.id]) : ((S.cards[it.id]?.reps || 0) >= 1 ? 1 : 0);
const lessonWorth = l => (l.items.length ? l.items.reduce((a, it) => a + itemScore(it), 0) / l.items.length : (S.lessons[l.id] ? 1 : 0)) * (S.lessons["gold:" + l.id] ? 1 : .9);
const lessonReady = l => Math.round(lessonWorth(l) * fade(l, Date.now()) * 100);
const chapterReady = ui => { const ls = C.units[ui].lessons; return ls.length ? Math.round(ls.reduce((a, l) => a + lessonReady(l), 0) / ls.length) : 0; };
// Map buttons are squished ellipses on a lip: [face width, face height, lip]. Keep in step with .n .c / .exam .c in app.css.
const NODE = { n: [72, 58, 8], cur: [72, 58, 8], test: [72, 58, 8], exam: [72, 58, 8] }; // every level and the exam the same size, like Anna's
// The ring round a level (Marek, 2026-12-03): one stripe per round the level takes (ROUND - 2 new questions a round, the
// way startLesson plays it), each switching on once that round's questions have all been played (right or wrong). A one-round level (and a
// chapter test, one round of 12) gets a single solid ring. All full means done: the ring goes away and the level can go gold.
const ringParts = (its, one = false) => {
  const per = ROUND - 2, n = one ? 1 : Math.min(8, Math.max(1, Math.ceil(its.length / per))), m = its.filter(played).length;
  // each stripe is on or off: on once its round is played through, never half-filled
  return Array.from({ length: n }, (_, i) => m >= Math.min(its.length, (i + 1) * per) && its.length ? 1 : 0);
};
// The ring hugs the button and its lip with a small even gap; it starts at the top and fills clockwise.
const levelRing = (parts, [fw, fh, lip]) => {
  const g = 8, sw = 7.5, rx = fw / 2 + g + sw / 2, ry = (fh + lip) / 2 + g + sw / 2, W = 2 * rx + sw, H = 2 * ry + sw, cx = W / 2, cy = H / 2;
  const d = `M${cx} ${cy - ry}A${rx} ${ry} 0 1 1 ${cx} ${cy + ry}A${rx} ${ry} 0 1 1 ${cx} ${cy - ry}`;
  const n = parts.length, any = parts.some(f => f > 0), f2 = x => x.toFixed(2);
  if (n === 1) return `<svg class="rg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="margin:${-H / 2 + lip / 2}px 0 0 ${-W / 2}px" aria-hidden="true"><path d="${d}" pathLength="100" class="rg-t"/>${any ? `<path d="${d}" pathLength="100" class="rg-p" stroke-dasharray="${f2(Math.max(1, parts[0] * 100))} 200"/>` : ""}</svg>`;
  const gap = 5.5, dash = 100 / n - gap, off = `stroke-dashoffset="${-gap / 2}"`; // gap in path units, round caps eat ~2.8 of it
  // each finished stripe is its own path: a zero-length dash with round caps would paint a dot, so empty ones draw nothing
  const fill = parts.map((f, i) => f >= 1 ? `<path d="${d}" pathLength="100" class="rg-p" stroke-dasharray="${f2(dash)} 200" stroke-dashoffset="${f2(-(i * 100 / n) - gap / 2)}"/>` : "").join("");
  return `<svg class="rg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" style="margin:${-H / 2 + lip / 2}px 0 0 ${-W / 2}px" aria-hidden="true"><path d="${d}" pathLength="100" class="rg-t" stroke-dasharray="${f2(dash)} ${gap}" ${off}/>${fill}</svg>`;
};
function readiness(now = Date.now(), exact = false) { // "now" can be a later time: the readiness page shows where it goes without review
  const ls = allLessons(); if (!ls.length) return 0;
  const r = ls.reduce((a, l) => a + lessonWorth(l) * fade(l, now), 0) / ls.length * 100;
  return exact ? r : Math.round(r); // exact: the fade curve, which whole numbers would draw as small steps
}

function srcText(s) {
  if (!s) return "";
  const out = [];
  if (s.file) out.push(s.file);
  if (s.page) out.push(`${t("srcPage")} ${s.page}`);
  if (s.slides?.length) out.push(`${t("srcSlides")} ${s.slides.slice(0, 4).join(", ")}`);
  if (!s.page && !s.slides?.length && s.lecture) out.push(`${t("srcLecture")} ${s.lecture}`);
  return out.join(", ");
}
const srcLine = it => { const x = srcText(it.source); return x ? `<p class="pc-source">${t("source")}: ${esc(x)}</p>` : ""; };

/* ---------- "show me the slide" (2026-11-18): the student's own slide as a picture, under a wrong answer, in the notes and on a
   flashcard's back. The builder stores a picture of each cited page (web/js/slides.js, scripts/gen/slides.mjs); pc-api signs
   links for an hour. Where a page has no picture (older courses, a PPTX we couldn't match) the plain source line stays. ---------- */
const SL = new Map(); let slSlug = ""; // "<key>/<page>" -> { url | null, until } once asked, { p } while asking
function slideLinks(refs) {
  if (slSlug !== SLUG) { SL.clear(); slSlug = SLUG; }
  const now = Date.now(), want = [...new Set(refs.filter(Boolean))], need = want.filter(r => !(SL.get(r)?.until > now)).slice(0, 100);
  if (need.length && TOKEN) {
    const p = api("slide_urls", { session: TOKEN, refs: need }).then(({ urls = {} } = {}) => {
      for (const r of need) SL.set(r, { url: urls[r] || null, until: Date.now() + (urls[r] ? 50 : 10) * 60e3 }); // a missing one is asked again later: a backfill may add it
    }, () => { for (const r of need) if (SL.get(r)?.p === p) SL.delete(r); });
    for (const r of need) SL.set(r, { p, until: Infinity });
  }
  return Promise.all(want.map(r => SL.get(r)?.p));
}
// The source line, ready to become the slide's picture once armSlides finds one.
function srcBlock(it) {
  const ref = slideRef(it.source), line = srcLine(it);
  return ref && line ? `<div class="pc-src" data-ref="${ref}" data-file="${esc(it.source.file)}" data-page="${it.source.page}" data-q="${esc(it.source.quote || "")}">${line}</div>` : line;
}
const EXPAND = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// Under a wrong answer (thumb) each source line under root becomes its slide's picture, once it has loaded (no empty box, no jump
// before). Elsewhere (flashcards, notes) the line only gains a "show the slide" link, so a review round doesn't download every slide.
function armSlides(root, thumb = true) {
  const els = $$(".pc-src[data-ref]:not([data-armed])", root);
  if (!els.length) return;
  els.forEach(el => el.dataset.armed = "1");
  slideLinks(els.map(el => el.dataset.ref)).then(() => els.forEach(el => {
    const url = SL.get(el.dataset.ref)?.url;
    if (!url || !el.isConnected) return;
    if (!thumb) {
      $(".pc-source", el).insertAdjacentHTML("beforeend", ` <button type="button" class="pc-slide-link">${t(isDoc(el.dataset.file) ? "docShow" : "slideShow")}</button>`);
      $(".pc-slide-link", el).onclick = e => openSlide(el, e.currentTarget);
      return;
    }
    const { file, page } = el.dataset, img = new Image();
    img.alt = ""; img.decoding = "async";
    img.onload = () => {
      if (!el.isConnected) return;
      el.innerHTML = `<button type="button" class="pc-slide" aria-label="${esc(t(isDoc(file) ? "docAlt" : "slideAlt", { n: page, file }))}"><span class="pc-slide-pic"><i>${esc(page)}</i></span><span class="pc-slide-t"><b>${t(isDoc(file) ? "docSee" : "slideSee")}</b><small>${esc(file)} · ${t("srcPage")} ${esc(page)}</small></span><span class="pc-slide-go">${EXPAND}</span></button>`;
      $(".pc-slide-pic", el).prepend(img);
      $(".pc-slide", el).onclick = e => openSlide(el, e.currentTarget);
      cheerSit();
    };
    img.src = url;
  })).catch(() => { });
}
// The slide big, over everything. Tap the picture to zoom in and drag it around; X, Esc or the phone's Back closes it.
let SLV = null;
async function openSlide(src, opener) {
  closeSlide();
  const { ref, file, page, q } = src.dataset;
  const doc = isDoc(file); // the skripta written for a typed subject, or a Word file: a page, not a slide
  const el = document.createElement("div");
  el.className = "slv"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", t(doc ? "docAlt" : "slideAlt", { n: page, file }));
  el.innerHTML = `<div class="slv-top"><div class="slv-cap"><b>${esc(t(doc ? "docN" : "slideN", { n: page }))}</b><small>${esc(file)}</small></div><button type="button" class="slv-x" aria-label="${t("close")}">${CLOSE}</button></div>
    <div class="slv-img"><img alt="${esc(t(doc ? "docAlt" : "slideAlt", { n: page, file }))}"></div>
    <div class="slv-foot">${q ? `<p class="slv-q"><span>${t(doc ? "docQuote" : "slideQuote")}</span>„${esc(q)}“</p>` : ""}<p class="slv-hint">${t("slideZoom")}</p></div>`;
  const box = $(".slv-img", el), img = $("img", el);
  const key = e => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); closeSlide(); } }; // the answer bar underneath must not hear Enter
  const onPop = () => closeSlide(true);
  SLV = { el, key, onPop, opener };
  document.addEventListener("keydown", key, true);
  history.pushState({ pcSlide: 1 }, ""); // the phone's Back closes the slide instead of leaving the lesson
  addEventListener("popstate", onPop);
  document.body.appendChild(el);
  $(".slv-x", el).onclick = () => closeSlide();
  box.onclick = e => { if (e.target === box && !el.classList.contains("zoom")) closeSlide(); };
  img.onclick = e => { // zoom in where it was tapped, so that spot stays under the finger
    const r = img.getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fy = (e.clientY - r.top) / r.height;
    el.classList.toggle("zoom");
    if (el.classList.contains("zoom")) { box.scrollLeft = fx * img.offsetWidth - box.clientWidth / 2; box.scrollTop = fy * img.offsetHeight - box.clientHeight / 2; }
  };
  $(".slv-x", el).focus();
  await slideLinks([ref]); // a link signed over 50 min ago is renewed first
  const url = SL.get(ref)?.url;
  if (url && SLV?.el === el) img.src = url;
}
function closeSlide(fromBack) {
  if (!SLV) return;
  const { el, key, onPop, opener } = SLV;
  SLV = null;
  document.removeEventListener("keydown", key, true);
  removeEventListener("popstate", onPop);
  el.remove();
  if (!fromBack && history.state?.pcSlide) history.back();
  if (opener?.isConnected) opener.focus({ preventScroll: true });
}
addEventListener("hashchange", () => closeSlide(true));

/* ---------- the store's view of this course: progress so far, what is locked, the exam. Null if the course can't load. ---------- */
export async function storeInfo(slug) {
  try { await loadCourse(slug); } catch { return null; }
  const ls = allLessons(), free = ls.filter(l => !l.locked), tap = TAPPED && LESSON[TAPPED]?.locked ? LESSON[TAPPED].title : "";
  return { tutor: curTutor(), exam: examDate(), left: daysToExam(), done: free.filter(lessonDone).length, free: free.length,
    locked: ls.length - free.length, tapped: tap,
    units: C.units.map((u, ci) => ({ ci, title: u.title, n: u.lessons.filter(l => l.locked).length, titles: u.lessons.filter(l => l.locked).map(l => l.title) })).filter(u => u.n),
    pages: coursePages(ls) + (C.meta?.morePages || 0), // with the slides a free start has not read yet
    levels: !!C.meta?.levels, todo: ls.filter(l => !lessonDone(l)).length }; // a course of levels: the benefits screen comes before prices
}
// Slide pages the whole course covers, from each lesson's page ranges (locked stubs carry them too). 0 if the course has none.
function coursePages(ls) {
  return ls.reduce((n, l) => n + (Array.isArray(l.pages) ? l.pages.reduce((m, r) => m + (r && r.to >= r.from ? r.to - r.from + 1 : 0), 0) : 0), 0);
}

/* ---------- presentation tags (1A, 1B, 2A…) ---------- */
// A level shows a chip like "1A" only when the student's own presentations are tagged that way: every lesson's source
// carries a tag (Anna's lecture ids, or a tag in the file name such as "1A Derivace.pdf" / "prednaska_2b.pptx") and
// there are at least two different ones. Otherwise no chip: we never invent numbering the slides don't have.
let TAGS = null;
const fileTag = f => { const m = String(f || "").replace(/\.[a-z0-9]{2,5}$/i, "").match(/(?:^|[\s_\-.(\[])0?(\d{1,2})\s?([a-z])(?=$|[\s_\-.)\]])/i); return m ? m[1] + m[2].toUpperCase() : ""; };
function lessonTags() {
  const out = {}, seen = new Set();
  for (const l of allLessons()) {
    const src = [...(l.reading || []), ...l.items].map(x => x.source).find(Boolean);
    const tag = src?.lecture ? String(src.lecture).toUpperCase() : fileTag(src?.file);
    if (!tag) return null;
    out[l.id] = tag; seen.add(tag);
  }
  return seen.size >= 2 ? out : null;
}

/* ---------- load ---------- */
function indexCourse() {
  for (const l of allLessons()) l.items ||= [];
  ITEM = {}; LESSON = {}; CARDTESTS.clear();
  for (const l of allLessons()) { LESSON[l.id] = l; for (const it of l.items) { it._l = l.id; ITEM[it.id] = it; } }
  TAGS = lessonTags();
}
async function loadCourse(slug) {
  const sess = store.get("session");
  if (!sess) throw Object.assign(new Error("no_session"), { status: 401 });
  if (sess.slug !== slug) throw Object.assign(new Error("no_session"), { status: 401 });
  TOKEN = sess.token;
  if (C && SLUG === slug) return;
  // Everything that only needs the session goes out at once (2026-12-06: the course, then the progress, then StoreKit one
  // after another took ~1.4 s at pc-api's median speed; now it is the course and its file, ~0.8 s).
  const prog = api("progress_load", { session: TOKEN }); prog.catch(() => { });
  const [r, voice, st, iap] = await Promise.all([api("course", { session: TOKEN }), api("voice_status", { session: TOKEN }).catch(() => null),
    isApp() ? api("status", { session: TOKEN }).catch(() => null) : null, isApp() ? iapAvailable().catch(() => false) : false]);
  APP_PLAN = !!st?.pro?.active;
  APP_IAP = isApp() && iap;
  if (APP_IAP) iapListen(() => TOKEN, pro => { planWelcome(pro); if (pro?.active && !ACCESS.paid) resetCourse(); });
  if (st?.pro) setTimeout(() => planWelcome(st.pro)); // after this load's own screen is on
  const cr = await fetch(r.url);
  if (!cr.ok) throw new Error("server");
  C = await cr.json(); SLUG = slug; STUDENT = r.student; FMT = cleanFormats(r.formats); ACCESS = r.access || { paid: true, building: false, status: "ready" };
  if (voice) C.meta.voice = voice.enabled;
  if (isApp()) C.meta.voice = false; // no voice tutor in the iPhone app (dropped 2026-11-11; no microphone permission there)
  indexCourse();
  S = Object.assign(defaults(), store.get(lsKey(), {}));
  await SYNC.pull(prog);
  appRemindPlan(remindPlan());
}
export async function courseRoute(parts, nav, render) {
  const [slug, sub, arg] = parts;
  // The account before the first lesson (Marek, 2026-12-09: "make the account just before their first lesson, so we get more
  // contacts"; 9 of 51 courses in a week played a lesson and left without one). A guest opening any round goes to the save
  // screen first; after it, the round they tapped opens (viewSave reads afterSave).
  if (isGuest() && ["lesson", "test", "gold", "review", "endless", "practice"].includes(sub)) { store.set("afterSave", location.hash); window.pcHit?.("/app/save-gate"); return nav("#/save"); }
  if (!C || SLUG !== slug) $("#view").innerHTML = skeleton(sub ? "page" : "map");
  try { await loadCourse(slug); }
  catch (e) {
    if (e.status === 401) { store.del("session"); toast(t("sessionExpired")); return nav("#/login"); }
    if (e.code === "not_ready") return nav("#/wait");
    $("#nav").hidden = true;
    view().innerHTML = `<div class="ob ob-center">${tutorArt(curTutor(), "", "sad")}<h1 class="ob-h">${t("courseFail")}</h1><p class="ob-sub">${esc(errText(e.code))}</p><div class="ob-foot"><button class="btn-p" id="again">${t("retry")}</button></div></div>`;
    $("#again").onclick = render;
    return;
  }
  ctx = { nav, render, slug };
  if (enOn() && EN_TOKEN !== TOKEN && ["lesson", "test", "gold", "endless"].includes(sub)) await enLoad(); // a round opened by its address
  pushWidget();
  const ghost = sheetMove(sub);
  setTabs(slug, sub);
  // A guest is asked to save the course on every course page they open (the first one at once), not inside a round.
  if (isGuest() && !["lesson", "test", "gold", "review", "endless"].includes(sub)) setTimeout(() => { if (!document.querySelector(".session-top")) guestAsk(); }, 400);
  if (!sub) { viewMap(); return inviteAfter(); }
  if (sub === "notes") return viewNotes(arg);
  if (sub === "materials") return viewMaterials();
  if (sub === "practice") return viewPractice();
  if (sub === "progress") return viewProfile();
  if (sub === "ready") { viewReady(); return sheetIn(ghost); }
  if (sub === "exam") { viewExam(); return sheetIn(ghost); }
  if (sub === "settings") return viewSettings();
  if (sub === "contact") return viewContact();
  if (sub === "voice" && !isApp()) return viewVoice({ token: TOKEN, art: tutorArt(curTutor(), "bob"), topbar: "", onOut: () => { store.del("session"); widgetClear(); nav("#/login"); } });
  if ((sub === "lesson" || sub === "test") && store.get("fastMode", false) && !fastOn()) await acctFetch().catch(() => { }); // a round opened by its address, in a course she added later
  if (sub === "lesson") return startLesson(arg === "first" ? openLessons()[0]?.id ?? arg : arg); // "first": the ready screen's button
  if (sub === "test") return startTest(+arg);
  if (sub === "gold") return startGold(arg);
  if (sub === "endless") return startEndless();
  if (sub === "review") return startReview(arg);
  nav("#/s/" + slug);
}
let ctx = null;
// Readiness and the exam page open like Duolingo's streak page on a phone: a full-screen sheet that slides up over the page
// it came from (tab bar too, which it then hides) and slides back down on close or Back (Marek, 2026-12-02).
const SHEETS = ["ready", "exam"], PHONE = matchMedia("(max-width:767px)");
let inSheet = false, lastY = 0;
addEventListener("scroll", () => { lastY = scrollY; dpScroll(); }, { passive: true }); // the router jumps to the top before we get here
const isSheet = sub => PHONE.matches && SHEETS.includes(sub);
// a still copy of the screen being left, pinned where it was scrolled to: under the rising sheet, or as the sheet going down
function sheetMove(sub) {
  const into = isSheet(sub), was = inSheet; inSheet = into;
  if (into === was || calm() || !view().firstElementChild) return null;
  const g = document.createElement("div"), v = view().cloneNode(true);
  g.className = "sheet-ghost " + (into ? "under" : "over"); g.setAttribute("aria-hidden", "true"); g.inert = true;
  v.removeAttribute("id"); v.style.marginTop = -lastY + "px"; g.append(v);
  // body classes (map-page…) are already reset for the new route, so use the padding the router kept from the page itself
  v.style.padding = view().dataset.pad || getComputedStyle(view()).padding; if (view().dataset.maxw) v.style.maxWidth = view().dataset.maxw;
  if (into && !$("#nav").hidden) { const n = $("#nav").cloneNode(true); n.removeAttribute("id"); g.append(n); }
  document.body.append(g);
  if (!into) { g.addEventListener("animationend", e => { if (e.target === g) g.remove(); }); setTimeout(() => g.remove(), 900); }
  return into ? g : null;
}
function sheetIn(g) {
  if (!g) return;
  // when the slide ends, the page's own fade-in (#view > *) must not start again: that was the flash at the top (Marek, 2026-12-03)
  const v = view(), end = () => { for (const c of v.children) c.style.animation = "none"; v.classList.remove("sheet-in"); g.remove(); };
  v.classList.add("sheet-in");
  v.addEventListener("animationend", e => { if (e.target === v) end(); });
  setTimeout(end, 900);
}
// the coloured header turns plain once the coloured top has scrolled away under it, like Duolingo's
function dpScroll() {
  const h = $(".dp.tint .set-h"), top = $(".dp.tint .dpx"); if (!h || !top) return;
  h.classList.toggle("flat", top.getBoundingClientRect().bottom <= h.offsetHeight);
}
const TAB_COL = { home: "var(--accent)", notes: "var(--accent)", review: "var(--accent)", progress: "var(--accent)", more: "var(--accent)" }; // one selected colour for every tab
function setTabs(slug, sub) {
  const n = $("#nav");
  const show = !sub || ["notes", "practice", "progress", "ready", "exam", "settings", "contact"].includes(sub) && !isSheet(sub);
  n.hidden = !show; document.body.classList.toggle("has-tabs", show);
  // the app's name above the menu; CSS shows it from 768px up, where the tab bar is a rail on the left (Marek, 2026-11-17)
  if (!$(".nav-brand", n)) $(".nav-in", n).insertAdjacentHTML("afterbegin", `<b class="nav-brand"></b>`);
  $(".nav-brand", n).textContent = t("brand");
  const on = { "": "home", notes: "notes", practice: "review", progress: "progress", ready: "progress", exam: "progress", settings: "more", contact: "more", materials: "notes" }[sub || ""];
  $$("a", n).forEach(a => {
    const k = a.dataset.k;
    // More (like Duolingo's): settings, contact and log out live here, not on the progress page (Marek, 2026-11-12)
    a.href = k === "more" ? `#/s/${slug}/settings` : `#/s/${slug}` + { home: "", notes: "/notes", review: "/practice", progress: "/progress" }[k];
    if (k === "more") {
      a.onclick = e => { e.preventDefault(); if (!$(".more-pop.hov")) moreMenu(a); else $(".more-pop").classList.remove("hov"); };
      // a mouse opens it on hover; it closes a moment after the pointer leaves both the tab and the card (Marek, 2026-11-13)
      a.onmouseenter = () => { if (HOVER.matches && matchMedia("(min-width:768px)").matches && !$(".more-pop")) moreMenu(a, true); };
    }
    const label = t({ home: "navHome", notes: "navNotes", review: "navReview", progress: "navProgress", more: "navMore" }[k]);
    a.setAttribute("aria-label", label);
    a.style.setProperty("--tc", TAB_COL[k]);
    if (!a.querySelector("svg")) a.innerHTML = TAB_ICONS[k] + '<span class="nl" aria-hidden="true"></span>';
    a.querySelector(".nl").textContent = label;
    a.classList.toggle("on", k === on);
    if (k === on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
}
// The More menu: a small card next to the rail on wide screens, a sheet on phones.
function moreMenu(anchor, hover) {
  const old = $(".more-pop"); if (old) { old.remove(); return; }
  const items = `<a class="mm-row" href="#/s/${SLUG}/settings" data-m="set"><b>${t("settings")}</b></a>
    ${isGuest() ? "" : `<button class="mm-row" data-m="share"><b>${t("invMenu")}</b></button>`}
    <button class="mm-row" data-m="contact"><b>${t("footContact")}</b></button>
    <button class="mm-row" data-m="out"><b>${t("setLogout")}</b></button>`;
  const wire = (root, close) => {
    root.querySelector('[data-m="set"]').addEventListener("click", () => close());
    const share = root.querySelector('[data-m="share"]'); if (share) share.onclick = () => { close(); inviteSheet("menu"); };
    root.querySelector('[data-m="contact"]').onclick = () => { close(); contactUs(); };
    root.querySelector('[data-m="out"]').onclick = () => { close(); logOut(); };
  };
  if (!matchMedia("(min-width:768px)").matches) { const s = sheet(`<h2 class="sh-h">${t("navMore")}</h2><div class="mm-list">${items}</div>`); return wire(s.el, () => s.close()); }
  const el = document.createElement("div");
  el.className = "more-pop" + (hover ? " hov" : ""); el.setAttribute("role", "menu"); el.innerHTML = items;
  document.body.appendChild(el);
  const r = anchor.getBoundingClientRect();
  el.style.left = r.right + 12 + "px"; el.style.top = Math.max(12, Math.min(r.top, innerHeight - el.offsetHeight - 12)) + "px";
  let leaveT = 0;
  const close = () => { clearTimeout(leaveT); el.remove(); removeEventListener("pointerdown", outside, true); removeEventListener("hashchange", close); anchor.removeEventListener("mouseleave", leave); el.removeEventListener("mouseleave", leave); };
  const leave = () => { if (el.classList.contains("hov")) leaveT = setTimeout(close, 250); };
  const stay = () => clearTimeout(leaveT);
  if (hover) { anchor.addEventListener("mouseleave", leave); el.addEventListener("mouseleave", leave); el.addEventListener("mouseenter", stay); anchor.addEventListener("mouseenter", stay); }
  const outside = e => { if (!el.contains(e.target) && !anchor.contains(e.target)) close(); };
  setTimeout(() => { addEventListener("pointerdown", outside, true); addEventListener("hashchange", close); });
  wire(el, close);
}
// Contact us and the one-time question after the first finished lesson: a short message that reaches Marek through pc-api
// (it becomes an alert the cloud worker shows, and GitHub emails him). No mail app needed, no address in the page (2026-11-13).
function contactUs() { feedbackForm("contact"); }
// "Send this course to a classmate" (2026-12-05): one calm sheet. via "day2": once, after the first lesson of the second
// study day (web/js/invite.js inviteDue), when Continue has brought the student back to the map; via "menu": the More
// menu's "Share course", any time. The friend gets their own copy of the course (pc-api invite_join), never these files.
let INVITE_NEXT = false;
function inviteAfter() {
  if (!INVITE_NEXT) return;
  INVITE_NEXT = false;
  const at = location.hash, t0 = Date.now();
  // after anything else the map opens with (a sheet of its own) has been closed; given up if the student moved on
  const wait = () => { if (location.hash !== at) return; if ($("#sh") || $(".more-pop")) return Date.now() - t0 < 20000 && setTimeout(wait, 600); inviteSheet("day2"); };
  setTimeout(wait, 700);
}
async function inviteSheet(via) {
  let r;
  try { r = await api("invite", { session: TOKEN, event: "shown", via }); }
  catch (e) { if (via === "menu") toast(errText(e.code)); return; } // the day-2 sheet comes again after a later lesson
  if (via === "day2") { S.seen[INVITE_SEEN] = 1; save(); SYNC.push(); }
  const s = sheet(`<div class="inv-ic" aria-hidden="true">${INV_ICON}</div><h2 class="sh-h">${t("invH")}</h2><p class="sh-p">${t("invSub")}</p>
    <button class="btn-p" id="invGo">${t("invShare")}</button><button class="btn-t inv-no" id="invNo">${t("invLater")}</button>`);
  const go = s.el.querySelector("#invGo");
  go.onclick = async () => {
    go.disabled = true;
    const how = await shareLink({ url: r.url, title: t("invH"), text: t("invText", { course: C.meta.subject || C.meta.title }) });
    go.disabled = false;
    if (!how) return;
    if (how === "copy") toast(t("invCopied"));
    api("invite", { session: TOKEN, event: "shared", via: how }).catch(() => { });
    s.close();
  };
  s.el.querySelector("#invNo").onclick = () => s.close();
}
const INV_ICON = `<svg viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 15V3"/><path d="m7 8 5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>`;
// A page of its own (Marek, 2026-11-13): a message and an optional screenshot. "lesson" = the one-time question after a finished lesson.
let FB_WHERE = "contact";
function feedbackForm(where) { FB_WHERE = where; ctx.nav(`#/s/${SLUG}/contact`); }
function viewContact() {
  const ask = FB_WHERE === "lesson"; let img = "";
  view().innerHTML = `<div class="set fb"><header class="set-h"><a class="set-x" href="#/s/${SLUG}" aria-label="${t("close")}">${CLOSE}</a><h1>${t(ask ? "fbAskH" : "fbH")}</h1><span></span></header>
    <p class="fb-sub">${t(ask ? "fbAskSub" : "fbSub")}</p>
    <textarea class="fb-ta" id="fbText" rows="7" maxlength="2000" placeholder="${esc(t("fbPh"))}"></textarea>
    <input type="file" id="fbFile" accept="image/*" hidden>
    <div class="fb-pic" id="fbPic"></div>
    <button class="btn-t fb-add" id="fbAdd">＋ ${t("fbImg")}</button>
    <button class="btn-p" id="fbSend">${t("fbSend")}</button>${ask ? `<a class="btn-t" href="#/s/${SLUG}">${t("fbSkip")}</a>` : `<p class="fb-mail" id="fbMail" hidden><a></a></p>`}</div>`;
  // Support by e-mail too (Apple 1.5, 2026-12-02): the operator's address from store.config.json, as in the site's footer.
  fetch("store.config.json").then(r => r.json()).then(c => { const el = $("#fbMail"), m = c.operator?.email; if (!el || !m) return; const a = el.firstChild; a.href = `mailto:${m}`; a.textContent = m; el.hidden = false; }).catch(() => { });
  FB_WHERE = "contact";
  const ta = $("#fbText"), go = $("#fbSend"), file = $("#fbFile"), pic = $("#fbPic"), add = $("#fbAdd");
  const draw = () => { pic.innerHTML = img ? `<img src="${img}" alt=""><button class="fb-rm" aria-label="${t("close")}">${CLOSE}</button>` : ""; add.hidden = !!img; const x = pic.querySelector(".fb-rm"); if (x) x.onclick = () => { img = ""; draw(); }; };
  add.onclick = () => file.click();
  file.onchange = async () => { const f = file.files[0]; file.value = ""; if (!f) return; try { img = await shrinkImage(f); draw(); } catch { toast(t("fbImgBad")); } };
  go.onclick = async () => {
    const text = ta.value.trim(); if (text.length < 2 && !img) return ta.focus();
    go.disabled = true;
    const send = image => api("feedback", { session: TOKEN, text, where: ask ? "lesson" : "contact", image });
    // A picture the server can't store must not lose the message (Monta, 2026-12-31): the words go again without it.
    try { await send(img || undefined).catch(e => { if (!img || text.length < 2 || ["rate", "session"].includes(e.code)) throw e; return send(); }); toast(t("fbThanks")); ctx.nav(`#/s/${SLUG}`); }
    catch (e) { go.disabled = false; toast(errText(e.code)); }
  };
}
// A screenshot as a JPEG data URL, at most 1600 px on the long side (keeps it well under pc-api's limit)
async function shrinkImage(f) {
  const bmp = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.82);
}
async function logOut() {
  if (!confirm(t("setLogoutQ"))) return;
  await SYNC.push();
  const tok = store.get("session")?.token;
  if (tok) api("logout", { session: tok }).catch(() => {}); // the server ends it too; offline, the token still leaves this device
  ["session", "code", "readySeen", "email", "name", lsKey()].forEach(k => store.del(k)); TOKEN = null; resetCourse(); widgetClear();
  location.hash = "#/";
}
// The subject's name on the top bar, kept short so the button is always the same size: no "(…)" and no ": detail".
const shortSubj = s => { const x = String(s || "").replace(/\s*[([][^)\]]*[)\]]/g, "").split(/\s*[:–—]\s+|\s+-\s+/)[0].trim(); return x || String(s || ""); };

// The course's look (colour + icon) lives in ui.js: the wait page lets the student pick it while the course builds.
// The course's square, wherever it is drawn: the top bar, the subject list, Settings.
const courseSq = (slug, title, cls) => sqHtml(lookOf(slug), title, cls);
const courseTitle = () => C.meta.subject || C.meta.title || "P";

/* ---------- top bar: subject, readiness, days to the exam ---------- */
// Bare numbers next to the brain and the calendar: the icons say what they are (Marek, 2026-12-05); the labels stay for screen readers.
function topbar() {
  const left = daysToExam(), r = readiness(), title = C.meta.subject || C.meta.title || "";
  return `<header class="tb"><button class="subj" title="${esc(title)}">${courseSq(SLUG, title || "P")}<b>${esc(shortSubj(title))}</b></button>
    <div class="mets"><a class="met ready${studiedToday() ? "" : " todo"}${r >= 100 ? " gold" : ""}" href="#/s/${SLUG}/${HOVER.matches ? "progress" : "ready"}" aria-label="${t("readinessTitle")}: ${r} %">${brainIcon(r)}<span>${r}</span></a>
    ${enOn() ? enMet() : left == null ? "" : `<a class="met" href="#/s/${SLUG}/${HOVER.matches ? "progress" : "exam"}" aria-label="${esc(daysTxt(Math.max(0, left)))} ${t("toExam")}">${calIcon(new Date(examDate() + "T12:00").getDate())}<span>${Math.max(0, left)}</span></a>`}</div></header>`;
}
// The subject switcher: every course of the account, the current one ticked, and + New subject.
// The account's list is fetched when the top bar is drawn and kept, so the sheet opens complete (no row popping in later);
// opening it refreshes the list quietly and only redraws if something changed.
let ACCT = null; // { token, a }: the last account reply for this session
const acctFetch = () => { const tk = TOKEN; return api("account", { session: tk }).then(a => (ACCT = { token: tk, a }, a)); };
function bindTopbar() {
  const title = C.meta.subject || C.meta.title || "";
  if (ACCT?.token !== TOKEN) { ACCT = { token: TOKEN, a: null }; acctFetch().catch(() => { }); }
  // The bin deletes a course (Marek, 2027-01-01). Only with another course to go to; the last one goes with the account.
  const row = (c, i, all) => `<div class="subwrap"><button class="subrow${c.current ? " on" : ""}" data-slug="${esc(c.slug)}">${courseSq(c.slug, c.current ? title : c.title)}<div><b><span>${esc(c.current ? C.meta.title || title : c.title || t("subjUntitled"))}</span></b><small>${t(!c.ready ? "subjBuilding" : c.paid ? "payPaid" : "payFree")}</small></div>${c.current ? `<i class="lok">${TICK}</i>` : ""}</button>${all?.length > 1 && c.ready ? `<button class="subdel" data-del="${esc(c.slug)}" data-title="${esc(c.current ? C.meta.title || title : c.title || t("subjUntitled"))}" aria-label="${esc(t("delCourse"))}">${TRASH}</button>` : ""}</div>`;
  const add = `<button class="subrow add" id="subNew"><span class="sq">+</span><div><b>${t("subjNew")}</b><small>${t("subjNewSub")}</small></div></button>`;
  const me = { slug: SLUG, current: true, ready: true, paid: ACCESS.paid };
  // Before the first reply: this subject, and + New subject when signed in with an account (an e-mail is stored).
  const rows = a => a ? (a.courses.length ? a.courses : [me]).map(row).join("") + (a.account ? add : "") : row(me) + (store.get("email") ? add : "");
  $$(".subj").forEach(b => b.onclick = async () => {
    if (HOVER.matches) return popOpen(b, "subj"); // a mouse: the subjects drop down under the button instead of a sheet
    const html = rows(ACCT?.a);
    const s = sheet(`<h2 class="sh-h">${t("subjTitle")}</h2><div class="sh-list" id="subList">${html}</div>`);
    wireSubjects(s.el, s.close);
    try {
      const fresh = rows(await acctFetch()), list = s.el.querySelector(".sh-list");
      if (list && s.el.isConnected && fresh !== html) { list.innerHTML = fresh; wireSubjects(s.el, s.close); }
    } catch (e) { /* offline: what we had is enough */ }
  });
  // With a mouse, the subject button, the readiness ring and the countdown each open a little card on hover (like
  // Duolingo's streak card). Clicking the ring or the countdown still opens Progress.
  if (HOVER.matches) $$(".tb").forEach(tb => {
    const [ready, exam] = tb.querySelectorAll(".met:not(.en)");
    [[tb.querySelector(".subj"), "subj"], [ready, "ready"], [exam, "exam"]].forEach(([el, kind]) => {
      if (!el) return;
      el.onmouseenter = () => { clearTimeout(popT); popT = setTimeout(() => popOpen(el, kind), POP ? 0 : 90); };
      el.onmouseleave = () => { clearTimeout(popT); popT = setTimeout(popClose, 200); };
      el.onfocus = () => popOpen(el, kind);
    });
  });
  subjRows = rows;
  $$(".met.en").forEach(b => b.onclick = enSheet);
}
let subjRows = () => "";
// The subject rows work the same in the sheet (phone) and the drop-down (mouse): pick one to switch, + to start a new one.
// Long subject titles roll sideways (out and back) after 1 s, like a song title in a music app (Marek, 2026-11-13)
function rollTitles(root) {
  // right away: overflowing titles get a soft fade on the right (no "…", so nothing jumps when the roll starts)
  requestAnimationFrame(() => root.querySelectorAll(".subrow b").forEach(b => {
    const d = b.scrollWidth - b.clientWidth;
    b.classList.toggle("long", d > 2); b.classList.remove("roll");
    // calm: about 22 px a second while moving, with long rests at each end
    if (d > 2) { b.style.setProperty("--roll", -(d + 18) + "px"); b.style.setProperty("--dur", Math.max(8, (d + 18) / 22 / 0.3).toFixed(1) + "s"); }
  }));
  setTimeout(() => root.isConnected && root.querySelectorAll(".subrow b.long").forEach(b => b.classList.add("roll")), 1000);
}
const TRASH = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
// Delete a course: a sheet that names it, then pc-course removes it with its slides and progress. Deleting the open course
// moves to another one first, because the session belongs to a course.
function deleteCourseSheet(slug, name) {
  const s = sheet(`<h2 class="sh-h">${esc(t("delCourseH", { title: name }))}</h2><p class="sh-p">${esc(t("delCourseBody"))}</p>
    <p class="ob-err" id="delErr" hidden role="alert"></p>
    <button class="btn-p del" id="delYes">${esc(t("delCourse"))}</button><button class="btn-t" id="delNo">${esc(t("delAccNo"))}</button>`);
  $("#delNo", s.el).onclick = () => s.close();
  $("#delYes", s.el).onclick = async () => {
    const b = $("#delYes", s.el), err = $("#delErr", s.el), here = slug === SLUG;
    b.disabled = true; b.classList.add("busy"); err.hidden = true;
    let moved = null;
    try {
      if (here) {
        const other = (await acctFetch()).courses.find(c => c.slug !== slug && c.ready);
        if (!other) throw Object.assign(new Error("course_busy"), { code: "course_busy" });
        moved = await api("switch_course", { session: TOKEN, slug: other.slug });
      }
      await courseApi("delete_course", { session: moved?.session || TOKEN, slug, confirm: true });
    } catch (e) { b.disabled = false; b.classList.remove("busy"); err.textContent = errText(e.code); err.hidden = false; return; }
    store.del("progress." + slug); store.del("look." + slug);
    s.close(); toast(t("delCourseDone"));
    if (moved) { store.set("session", { token: moved.session, slug: moved.student.slug }); TOKEN = moved.session; resetCourse(); ctx.nav("#/s/" + moved.student.slug); }
    else { ACCT = { token: TOKEN, a: null }; acctFetch().catch(() => { }); }
  };
}
function wireSubjects(root, close) {
  rollTitles(root);
  root.querySelectorAll("[data-del]").forEach(x => x.onclick = () => { close(); deleteCourseSheet(x.dataset.del, x.dataset.title); });
  root.querySelectorAll("[data-slug]").forEach(x => x.onclick = async () => {
    if (x.dataset.slug === SLUG) return close();
    x.disabled = true;
    try {
      // this subject's progress is saved beside the switch, not before it (one round trip less)
      const [, r] = await Promise.all([SYNC.push(), api("switch_course", { session: TOKEN, slug: x.dataset.slug })]);
      store.set("session", { token: r.session, slug: r.student.slug }); TOKEN = r.session; close(); resetCourse();
      ctx.nav(r.course ? "#/s/" + r.student.slug : "#/wait");
    } catch (e) { x.disabled = false; toast(errText(e.code)); }
  });
  // + New subject: the row shows it's working and stays until the setup is ready, then the files step opens
  const n = root.querySelector(".subrow.add"); if (n) n.onclick = async () => {
    n.disabled = true; n.classList.add("busy");
    try { const to = await startNewSubject(); close(); ctx.nav(to); }
    catch (e) { n.disabled = false; n.classList.remove("busy"); toast(errText(e.code)); }
  };
}

/* ---------- hover cards on the top bar: subjects, readiness, countdown ---------- */
const HOVER = matchMedia("(hover:hover) and (pointer:fine)");
let POP = null, popT = 0;
// days in a row with any study, counting back from today (or from yesterday while today is still open)
function studyStreak() {
  let d = today(), n = 0;
  if (!(S.xp[d] > 0)) d = addDays(d, -1);
  while (S.xp[d] > 0) { n++; d = addDays(d, -1); }
  return n;
}
const CHECK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const FLAG = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 21V4m0 1h11l-2.5 4L17 13H6" fill="currentColor" stroke="currentColor" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
const wd = iso => { try { return new Date(iso + "T12:00").toLocaleDateString(lang(), { weekday: "short" }).replace(".", "").slice(0, 2); } catch (e) { return ""; } };
function popHtml(kind) {
  if (kind === "subj") return `<div class="hc-lbl">${t("popCourses")}</div><div class="hc-list">${subjRows(ACCT?.a)}</div>`;
  if (kind === "ready") {
    // the same brain as in the top bar, big: pink rises to the readiness, the number counts up (Duolingo's flame + number)
    const r = readiness();
    return `<div class="hc-top">${brainIcon(r, 92, true)}
      <div class="hc-t"><b class="rh-n" data-to="${r}">0%</b><p>${t("readinessTitle")}. ${t("popReadySub")}</p></div></div>`;
  }
  // the calendar counts down to the days left; under it the road from today to the exam, one stop per day
  const ex = examDate(), left = Math.max(0, daysToExam()), now = today(), streak = studyStreak(), doneToday = S.xp[now] > 0;
  const idx = left <= 7 ? [...Array(left + 1).keys()] : [0, 1, 2, 3, 4, 5, -1, left];
  const stops = idx.map((k, j) => {
    if (k < 0) return `<i class="dy gap" style="--i:${j}"><small>&nbsp;</small><span>…</span></i>`;
    const d = addDays(now, k), cls = k === left ? " ex" : k === 0 ? (doneToday ? " now done" : " now") : "";
    return `<i class="dy${cls}" style="--i:${j}"><small>${esc(wd(d))}</small><span>${k === left ? FLAG : k === 0 && doneToday ? CHECK : ""}</span></i>`;
  }).join("");
  return `<div class="hc-top"><div class="cal" aria-hidden="true"><i class="tr-ring"></i><i class="tr-ring r2"></i><div class="tr-pg"><b data-to="${left}">${left}</b></div></div>
      <div class="hc-t"><b>${esc(daysTxt(left))} ${t("toExam")}</b><p>${dayFit(ex)}</p></div></div>
    <div class="road"><div class="dys" style="--n:${idx.length}">${stops}</div>
      <p>${doneToday ? t("todayDone") : t("todayNot")}${streak ? ` · <b>${esc(daysTxt(streak))}</b> ${t("inARow")}` : ""}</p></div>`;
}
const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
// counts the readiness number up while the brain fills
function countUp(el, sel = ".rh-n") {
  const n = el.querySelector(sel); if (!n) return;
  const to = +n.dataset.to, t0 = performance.now(), dur = calm() ? 0 : 900;
  const tick = now => { const k = dur ? Math.min(1, (now - t0 - 150) / dur) : 1, e = 1 - Math.pow(1 - Math.max(0, k), 3); n.textContent = Math.round(to * e) + "%"; if (k < 1 && el.isConnected) requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
}
// the calendar's number ticks down to the days left, slowing as it lands
function countDown(el, sel = ".cal b") {
  const n = el.querySelector(sel); if (!n || calm()) return;
  const to = +n.dataset.to, steps = 7; let k = 0;
  n.textContent = to + steps;
  const step = () => {
    if (!el.isConnected) return;
    k++; n.textContent = to + steps - k;
    n.classList.remove("tk"); void n.offsetWidth; n.classList.add(k === steps ? "land" : "tk");
    if (k < steps) setTimeout(step, 55 + k * k * 9);
  };
  setTimeout(step, 180);
}
function popClose(now) {
  clearTimeout(popT);
  const p = POP; if (!p) return;
  POP = null; p.trig.classList.remove("popped"); p.el.classList.remove("in");
  if (now === true) p.el.remove(); else setTimeout(() => p.el.remove(), 170);
}
function popOpen(trig, kind) {
  clearTimeout(popT);
  if (POP?.trig === trig) return;
  popClose(true);
  const el = document.createElement("div");
  el.className = "hc hc-" + kind; el.setAttribute("role", kind === "subj" ? "menu" : "dialog");
  el.innerHTML = popHtml(kind);
  document.body.append(el);
  const r = trig.getBoundingClientRect(), w = el.offsetWidth, left = Math.max(12, Math.min(innerWidth - w - 12, r.left + r.width / 2 - w / 2));
  el.style.left = left + "px"; el.style.top = r.bottom + 12 + "px"; el.style.setProperty("--ax", r.left + r.width / 2 - left + "px");
  POP = { el, trig }; trig.classList.add("popped");
  el.onmouseenter = () => clearTimeout(popT);
  el.onmouseleave = () => { clearTimeout(popT); popT = setTimeout(popClose, 200); };
  if (kind === "subj") {
    // compare with the rows as drawn, not the live list: the roll adds classes to it, and a needless redraw restarts the roll
    let drawn = el.querySelector(".hc-list")?.innerHTML;
    wireSubjects(el, () => popClose(true));
    acctFetch().then(a => { const list = el.querySelector(".hc-list"), fresh = subjRows(a); if (list && el.isConnected && drawn !== fresh) { list.innerHTML = drawn = fresh; wireSubjects(el, () => popClose(true)); } }).catch(() => { });
  }
  requestAnimationFrame(() => requestAnimationFrame(() => el.classList.add("in")));
  if (kind === "ready") countUp(el);
  if (kind === "exam") countDown(el);
}
addEventListener("keydown", e => { if (e.key === "Escape") popClose(); });
addEventListener("scroll", () => { if (POP) popClose(true); }, { passive: true });
addEventListener("hashchange", () => popClose(true));
// One desktop frame for the map, practice and progress: a content column and a side column whose top is the stats row.
// Below 1200px the side column is hidden and the page is the content column alone (its own top bar shows instead).
function framed(page, main) {
  document.body.classList.add("framed");
  return `<div class="mlay pg-${page}"><div class="mmain">${main}</div>${sidePanel(lockedCount(), page)}</div>`;
}

/* ---------- the map: one column, bottom-up, chapters in colour ---------- */
// Every chapter ends with a test (a mixed round of the chapter's items). Levels open one after another.
// cut: the first lesson left off the map, or null when everything shows.
// Since 2026-12-07 (Marek, after Duolingo) the map shows the whole course: every level as a circle, built or not, and no
// "+ N more in the full course" card. mapCut stays as the one switch in case a cut is ever wanted again.
function mapCut() { return null; }
const onMap = (cut, ui, k) => !cut || ui < cut.ui || (ui === cut.ui && k < cut.k);
function nodes(cut = null) {
  keepDone();
  const out = [];
  C.units.forEach((u, ui) => {
    if (!onMap(cut, ui, 0)) return;
    u.lessons.forEach((l, k) => onMap(cut, ui, k) && out.push({ kind: "lesson", ui, l, k, done: lessonDone(l), gold: l.items.length > 0 && !!S.lessons["gold:" + l.id], /* only a won gold round (90 %+); a lost one used to count via every(solid), since its retries make every item "solid" (Anna, 2026-12-02) */ locked: !!l.locked, pending: !!l.pending, jump: k === 0 && hasPlan() && !l.locked }));
    const items = u.lessons.flatMap(l => l.items);
    if (items.length && onMap(cut, ui, u.lessons.length)) { const r = S.lessons["test:" + (u.id || ui)]; out.push({ kind: "test", ui, done: !!r, gold: !!r && r.best >= .9, locked: u.lessons.some(l => l.locked), pending: u.lessons.some(l => l.pending) }); }
  });
  // "You are here" is the first unfinished level after the furthest finished one, and a finished level is never drawn
  // locked. Anna (2026-12-02) opened lessons 3-5 from Today's tasks with lesson 2 half done: the map put her back on
  // lesson 2 and greyed every finished level after it, so it looked like the app had thrown her back to the start.
  // An earlier level she skipped stays open (plain colour, no tutor) so she can still go back to it. Once she reaches
  // the end, the map stays there instead of jumping back to a skipped level (Anna, 2026-12-06; mappos.js).
  const { cur, focus } = mapPosition(out);
  return { list: out, cur, focus };
}
const MAPMAX = 590; // widest the map gets; wider screens get the side panel instead of empty map
// Top-down like a book: chapter divider, its levels, the next chapter, and the exam goal at the end.
const TOPPAD = 54, EXAMH = 380, DIVH = 56; // DIVH: the "— next chapter —" line between chapters plus the gap under it
// Desktop (side panel showing) packs the nodes tighter with a gentler zig-zag; phones keep the roomier map.
// the short name under a level: the course's own short title if it has one, else the topic half of "Topic: detail"
const mapName = l => {
  if (l.short) return l.short;
  const t = (l.title || "").trim(); if (t.length <= 24) return t;
  const parts = t.split(/\s*[:–—]\s+|\s+-\s+/).filter(Boolean);
  return parts.length > 1 && parts[0].split(" ").length > 1 ? parts[0] : t;
};
// Duolingo-tight (Marek, 2026-12-03): no names under the levels any more, so the path packs closer
const mapSpacing = () => matchMedia("(min-width:1200px)").matches ? { STEPY: 112, CURX: 0, SWX: .8 } : { STEPY: 106, CURX: 0, SWX: 0 };
const SWAY = [0, 56, 74, 40, -12, -58, -74, -40];
// The goal at the end of the map: a trophy drawn like the other map icons (filled, rounded), a star cut out of its cup
// (Marek, 2026-12-04).
const EXAM_CUP = `<svg class="mi" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7.2 2.8h9.6c.66 0 1.2.54 1.2 1.2v4.9a6 6 0 0 1-12 0V4c0-.66.54-1.2 1.2-1.2z"/><path d="M6.1 5.2H4.7c-.6 0-1.1.5-1.1 1.1v.5a4 4 0 0 0 3.6 4M17.9 5.2h1.4c.6 0 1.1.5 1.1 1.1v.5a4 4 0 0 1-3.6 4" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/><rect x="10.5" y="13.8" width="3" height="4.2" rx=".9"/><rect x="6.8" y="17.4" width="10.4" height="3.9" rx="1.95"/><path d="M12 4.9l1.05 2.1 2.3.34-1.67 1.62.4 2.3L12 10.18l-2.08 1.08.4-2.3-1.67-1.62 2.3-.34z" fill="var(--ecut)"/></svg>`;
const EXAM_FLAG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="2.5" width="2.8" height="19" rx="1.4" fill="currentColor"/><path d="M6.4 3.6h11.9c.8 0 1.2.9.7 1.5l-2.6 3.4 2.6 3.4c.5.6.1 1.5-.7 1.5H6.4z" fill="currentColor"/></svg>`;
function examLine() {
  const left = daysToExam();
  if (left == null) return "";
  if (left < 0) return esc(t("examPast"));
  if (left === 0) return esc(t("examToday"));
  return `${dayFit(examDate())} · ${esc(left < 14 ? inDays(left) : inWeeks(Math.round(left / 7)))}`; // HTML
}
// The first course page after the app opens builds itself (app.css "opening"); later visits just show it.
let OPENING = true;
function viewMap() {
  const cut = mapCut(), { list, cur, focus } = nodes(cut), locked = lockedCount();
  const units = C.units.filter((u, ui) => onMap(cut, ui, 0));
  document.body.classList.add("map-page");
  TAPPED = null; // the store names the lesson tapped since the map was last shown
  // On a phone or tablet the rest being written is a slim pill floating over the map, not a big card on top of it.
  const slim = locked && ACCESS.paid && ACCESS.building && ACCESS.status !== "failed";
  view().innerHTML = framed("map", `<div class="mtop">${topbar()}<div class="unitwrap"><div class="unit" id="unitHead"></div></div></div>${slim ? `<div class="pc-unlock pc-rest slim" role="status">${restInner(true)}</div>` : unlockCard(locked)}<div class="mapv"><div class="mw" id="mw"></div></div>`);
  bindTopbar();
  const { STEPY, CURX, SWX } = mapSpacing();
  const mw = $("#mw"), W = Math.min(MAPMAX, mw.clientWidth || 375), CX = W / 2, sc = Math.min(1.15, W / 375), sw = SWX || Math.min(1.7, W / 375);
  mw.dataset.w = W;
  const byCh = units.map((u, ui) => list.filter(n => n.ui === ui));
  // "Jump here" (Plus and Max, Marek 2026-12-06) on every chapter still ahead: its first level not done and past where the
  // student is. Without a plan it carries a small Plus tag and explains Plus instead.
  const far = Math.max(cur, list.reduce((a, n, i) => n.done ? i : a, -1));
  // Without a plan the button sells Plus. Only a course of levels has a Plus page: a course built in full sends #/plus on to
  // its store, and once that course is paid the store goes straight back to the map, so there the button did nothing (flow check 2026-12-06).
  const jumpable = ui => { const f = byCh[ui][0]; return ui > 0 && f?.kind === "lesson" && !f.done && list.indexOf(f) > far && (hasPlan() || (sells() && (!!C.meta?.levels || !ACCESS.paid))); };
  let out = "", y = TOPPAD, k = 0, curPt = -1, curY = 0;
  const pts = [], chTop = [], zn = []; // zn: every level as [x, y, radius kept clear of the zoo]
  const me = curTutor(), cast = zooCast(me, units.length);
  units.forEach((u, ui) => {
    const col = chapterColour(ui, me), top = y, from = pts.length;
    // Like Duolingo (Marek, 2026-12-03): one chapter banner pinned on top shows the chapter in view; in the map a
    // chapter only starts with a thin "— title —" line (none before the first, the banner already names it).
    if (ui > 0) { out += `<div class="udiv" style="top:${y}px"><span>${esc(u.title)}</span></div>`; y += DIVH; }
    const jumpHere = jumpable(ui);
    byCh[ui].forEach((n, j) => {
      // Like Duolingo (Marek, 2026-12-07): the first level of a chapter ahead IS the jump, a circle in the chapter's colour
      // with a fast-forward icon and a bobbing "Jump here?" bubble over it, not a pill above the chapter.
      if (jumpHere && j === 0) {
        y += 40; // room for the bubble under the chapter line
        const ny = y + STEPY / 2, nx = CX + SWAY[k % SWAY.length] * sw;
        pts.push([nx, ny]); zn.push([nx, ny, 40], [nx - 45, ny - 76, 50], [nx + 45, ny - 76, 50]); // the circle, and the wide bubble over it
        out += `<div class="n jumpn" style="left:${nx}px;top:${ny}px;--chc:${col}" data-x="${nx}" data-y="${ny}"><span class="start" aria-hidden="true">${t("mapJump")}?${hasPlan() ? "" : `<em>Plus</em>`}</span><button class="c" type="button" data-jump="${ui}" aria-label="${esc(t("mapJump") + ": " + u.title)}">${JUMP_IC}</button></div>`;
        if (k === focus) { curPt = pts.length - 1; curY = ny; }
        y += STEPY; k++;
        return;
      }
      if (n.cur && j === 0 && ui > 0) y += 36; // room for the "Start" bubble under the chapter line
      else if (n.cur && j > 0) y += 20; // and above the striped ring, clear of the level before it
      const big = n.cur ? CURX : 0, ny = y + STEPY / 2 + big * .75, nx = CX + SWAY[k % SWAY.length] * sw;
      pts.push([nx, ny]);
      zn.push([nx, ny, n.cur ? 50 : 40]); if (n.cur) zn.push([nx, ny - 64, 30]); // the striped ring, and the "Start" bubble above it
      // The current level still being written (2026-12-07) looks open, Start and all; a tap says it is nearly ready and the map
      // reloads once it is. Only levels further on wait behind a padlock, like Duolingo.
      const shut = n.locked || n.next || (n.pending && !n.cur);
      const state = shut ? "nlock" : n.cur ? "cur" + (n.pending ? " prep" : "") : n.gold ? "gold" : n.done ? "done" : "cur";
      const icon = shut ? MAP_ICONS.lock : n.kind === "test" ? MAP_ICONS.dumbbell : MAP_ICONS.star;
      const rp = !n.cur || n.pending ? null : n.kind === "test" ? chapterReady(ui) : lessonReady(n.l); // the ring only goes round the level in progress
      // every open level that isn't finished shows its stripes; a finished one shows none (Marek, 2026-12-03)
      let rs = n.locked || n.next || n.pending || n.done ? null : ringParts(n.kind === "test" ? u.lessons.flatMap(l => l.items) : n.l.items, n.kind === "test");
      if (rs && rs.every(f => f >= 1)) rs = null;
      const label = (n.kind === "test" ? `${t("testTitle")}: ${u.title}` : n.l.title) + (rp == null ? "" : ` · ${rp} % ${t("readiness")}`);
      const key = n.kind === "test" ? `data-test="${ui}"` : `data-lesson="${esc(n.l.id)}"`;
      // Like Duolingo: no name under a level (the colour says done, grey says not yet); a tap opens a card with the name
      // and the start button, and the level in progress has a bobbing "Start" above it.
      const pt = n.kind === "test" ? t("unitQuiz") : n.l.title;
      // No "Lekce 2 z 3" on the card (Marek, 2026-12-07: the ring already shows the parts left): readiness and the tag only.
      const ps = [n.kind === "test" ? u.title : "", rp == null ? "" : `${rp} % ${t("readiness")}`, n.kind === "test" || !TAGS?.[n.l.id] ? "" : TAGS[n.l.id]].filter(Boolean).join(" · ");
      out += `<div class="n ${state} ${n.kind === "test" ? "test" : ""}" style="left:${nx}px;top:${ny}px;--chc:${col}" data-x="${nx}" data-y="${ny}" data-pt="${esc(pt)}" data-ps="${esc(ps)}">
        ${rs ? levelRing(rs, NODE[n.kind === "test" ? "test" : "cur"]) : ""}${n.cur ? `<span class="start" aria-hidden="true">${t("mapStart")}</span>` : ""}<button class="c" ${key} data-state="${n.locked ? "paywall" : n.pending && !n.next ? "pending" : n.next ? "next" : n.done && !n.gold && !n.cur ? "gold" : "open"}" aria-label="${esc(label)}">${icon}</button></div>`;
      if (k === focus) { curPt = pts.length - 1; curY = ny; } // where the map opens: the level ahead, or the exam once the end is reached
      y += STEPY + big; k++;
    });
    // The map zoo (Marek, 2026-12-03, replaces the single tutor beside "Start"): one animal per chapter, on the spot of its
    // chapter furthest from every level, its props and moves included ("they shouldn't touch the levels"). The tutor
    // comes back every third chapter. A chapter not open yet shows a grey silhouette, like Duolingo's.
    const spot = zooSpot(cast[ui], zn.filter(p => p[1] > top - 160 && p[1] < y + 160), W, top + (ui > 0 ? DIVH : 0), y + 12);
    if (spot) {
      const open = byCh[ui].some(n => !n.locked && !n.next);
      out += `<div class="zp${open ? "" : " ghost"}${cast[ui] === me ? " mine" : ""}" style="left:${spot.x}px;top:${spot.y}px;width:${spot.w}px">${zooScene(cast[ui], "", Math.floor(ui / 3))}</div>`;
    }
    y += 16; // the same air above the next chapter's line as below it
    chTop.push([top, y]);
  });
  const EXAMY = y + 110, total = y + EXAMH;
  // Bright gold once every level is done or the exam is a week away; muted gold before that.
  const left = daysToExam(), all = list.length > 0 && list.every(n => n.done), near = all || (left != null && left <= 7);
  // The exam is the prize and, once every level is done, the course's one endless level (Marek, 2026-12-03): each round
  // pulls questions at random from the whole course. Before that a tap says what opens it.
  const endless = all && !lockedCount() && !allLessons().some(l => l.pending);
  // Grey until the last level before it is done, then purple; gold once every level on the map is gold (Marek, 2026-12-04).
  const allGold = endless && list.every(n => n.gold);
  out += `<div class="exam ${near ? "near" : "far"}${endless ? " open" : ""}${allGold ? " gold" : ""}" style="top:${EXAMY}px;left:${CX}px" data-x="${CX}" data-y="${EXAMY}" data-pt="${esc(endless ? t("endlessTitle") : t("exam"))}" data-ps="${esc(t("endlessSub"))}"><div class="eb"><button class="c" data-endless data-state="${endless ? "open" : "next"}" aria-label="${esc(t("exam") + (endless ? " · " + t("endlessTitle") : ""))}">${EXAM_CUP}</button></div><b>${t("exam")}</b><small>${examLine()}</small></div>`;
  mw.style.height = total + "px"; mw.style.width = W + "px"; mw.innerHTML = out;
  watchZoo(mw);
  if (OPENING) {
    OPENING = false;
    const lay = view().firstElementChild;
    if (lay && !matchMedia("(prefers-reduced-motion:reduce)").matches) {
      // top to bottom: each piece waits a little longer; off-screen ones need no wait
      [...mw.children].sort((a, b) => parseFloat(a.style.top) - parseFloat(b.style.top)).forEach((c, i) => c.style.setProperty("--i", Math.min(i, 12)));
      $$(".side > :not(.side-tb)", lay).forEach((c, i) => c.style.setProperty("--i", i + 1));
      lay.classList.add("enter");
      setTimeout(() => lay.classList.remove("enter"), 2200);
    }
  }
  // The pinned banner shows the chapter in view; a light tick when it changes (only while scrolling, not on the first draw).
  const head = (ui, tick) => {
    const h = $("#unitHead"); if (!h || h.dataset.ui == ui) return;
    const nDone = byCh[ui].filter(n => n.done).length;
    const col = chapterColour(ui, me); // always the colour of that chapter's levels, finished or not (Marek, 2026-12-03; it used to turn gold)
    h.dataset.ui = ui;
    h.style.background = col;
    h.style.setProperty("--uc", col);
    h.innerHTML = `<div class="uh-t"><small>${t("chapter", { n: ui + 1 })} · ${t("doneOf", { x: nDone, y: byCh[ui].length })}</small><b>${esc(units[ui].title)}</b></div><a class="guide" href="#/s/${SLUG}/notes/${ui}" aria-label="${t("guide")}">${HUB.book}<span>${t("guide")}</span></a>`;
    if (tick) { haptic("select"); h.classList.remove("swap"); void h.offsetWidth; h.classList.add("swap"); }
  };
  const mwTop = () => mw.getBoundingClientRect().top + scrollY;
  const onScroll = (tick = true) => {
    // a chapter takes over once its line slides under the pinned banner
    const line = ($(".mtop")?.getBoundingClientRect().bottom ?? 0) - mw.getBoundingClientRect().top;
    let ui = 0;
    chTop.forEach(([top], i) => { if (top + 20 <= line) ui = i; });
    head(ui, tick);
  };
  head(focus >= 0 ? list[focus].ui : units.length - 1);
  window.onscroll = onScroll;
  $$("[data-lesson],[data-test],[data-endless]", mw).forEach(b => b.onclick = () => {
    const st = b.dataset.state;
    if (enEmpty() && (st === "open" || st === "gold")) return enOut(); // at 0 a tap says so straight away, no card first
    if (b.dataset.endless != null) return mapPop(mw, b, st === "next" ? t("endlessLocked") : "");
    if (st === "paywall") { TAPPED = b.dataset.lesson ?? null; return ACCESS.paid ? toast(t(ACCESS.status === "failed" ? "restFailed" : "restBuilding")) : sells() ? ctx.nav("#/unlock") : toast(t("lockedApp")); }
    if (st === "pending") { if (b.dataset.lesson) levelOpen(b.dataset.lesson); watchLevels(); return mapPop(mw, b, t("levelBuilding")); } // levels built on demand: not written yet
    if (st === "next") return mapPop(mw, b, t(b.dataset.test != null ? "testLocked" : "levelLocked")); // grey card, like Duolingo, not a toast over the banner
    if (st === "gold") return mapPop(mw, b, "", true); // a bubble under the level like Duolingo's Legendary, not a sheet over the page (Marek, 2026-12-03)
    mapPop(mw, b);
  });
  $$("[data-jump]", mw).forEach(b => b.onclick = () => jumpTo(+b.dataset.jump, mw));
  mapPopClose();
  document.addEventListener("pointerdown", MAPPOP_OFF = e => { if (!e.target.closest(".npop, .n .c, .exam .c")) $(".npop")?.remove(); }, true);
  requestAnimationFrame(() => { scrollTo({ top: Math.max(0, mwTop() + (curPt >= 0 ? curY : EXAMY) - innerHeight * .55), behavior: "instant" }); onScroll(false); });
  if (locked && ACCESS.building) watchRest();
  if (C.meta?.levels) {
    // The level the map is on and the next two are built ahead (Marek, 2026-12-07): finishing a level brings the map here with
    // the next one as Start, and pc-api queues whichever of the next few aren't written yet, without counting it as an open.
    const c = list[cur];
    if (c?.kind === "lesson") { const no = levelNoOf(c.l.id); if (allLessons().some(l => l.pending && levelNoOf(l.id) >= no && levelNoOf(l.id) <= no + 3)) levelOpen(c.l.id, !c.l.pending); }
    watchLevels(); enLoad();
  }
}
// Jump to a chapter (Plus and Max, decision 2026-12-06): open its first level. The chapters skipped stay unfinished and
// count 0 % toward readiness. A course built in full (every course while PC_LEVELS is off) just opens that lesson; a level
// not written yet is asked for (the server builds chapter starts ahead for plans, so this is rare).
const JUMP_IC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l5 5-5 5M13 7l5 5-5 5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function jumpTo(ui, mw) {
  haptic("select");
  if (!hasPlan()) return jumpSheet(ui);
  const l = C.units[ui]?.lessons[0];
  if (!l) return;
  if (l.pending) { levelOpen(l.id); watchLevels(); const b = $(`[data-lesson="${CSS.escape(l.id)}"]`, mw); return b && mapPop(mw, b, t("levelBuilding")); }
  if (enEmpty()) return enOut();
  ctx.nav(`#/s/${SLUG}/lesson/${encodeURIComponent(l.id)}`);
}
// "1–3", "1, 3, 5–6": chapter numbers as short runs
function chRange(ns) {
  const out = [];
  for (const n of ns) { const r = out.at(-1); if (r && r[1] === n - 1) r[1] = n; else out.push([n, n]); }
  return out.map(([a, b]) => a === b ? String(a) : `${a}\u2060–\u2060${b}`).join(", "); // word joiners: "1–3" never breaks over two lines
}
// Without a plan: what the jump is, with the real chapters it skips, and Plus.
function jumpSheet(ui) {
  if (!(ui > 0)) return ctx.nav("#/plus");
  const s = sheet(`<div class="en-sh jump-sh"><i class="jump-ic">${JUMP_IC}</i><h2 class="sh-h">${esc(t(ui > 1 ? "jumpAsk" : "jumpAsk1", { r: chRange([...Array(ui)].map((_, i) => i + 1)) }))}</h2><button class="btn-p" id="jumpPlus" type="button">${t("jumpTry")}</button></div>`);
  $("#jumpPlus", s.el).onclick = () => { s.close(); ctx.nav("#/plus"); };
}
// Chapters before the furthest finished level with nothing practised in them (skipped by a jump, say): the readiness page
// names them, so a low number doesn't read as a bug.
function skippedChapters() {
  const { list } = nodes(mapCut());
  let last = -1; list.forEach((n, i) => { if (n.done) last = i; });
  if (last < 0) return [];
  const out = [];
  for (let ui = 0; ui < list[last].ui; ui++) if (!list.some(n => n.ui === ui && n.done) && chapterReady(ui) === 0) out.push(ui + 1);
  return out;
}
// The zoo moves only while it is on screen (zoo.js poses each animal every frame; off screen that would still cost
// battery on an iPhone), and stands still under Reduce Motion. A grey one (chapter not open yet) never moves (Marek, 2026-12-03).
let ZOO_IO = null;
function watchZoo(mw) {
  ZOO_IO?.disconnect();
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;
  const set = (el, on, i = 0) => { on = on && !el.classList.contains("ghost"); el.classList.toggle("on", on); const s = el.firstElementChild; on ? zooPlay(s, i * 1300) : zooStop(s); };
  const pets = $$(".zp", mw);
  if (still) return;
  if (!("IntersectionObserver" in window)) return pets.forEach((p, i) => set(p, true, i));
  ZOO_IO = new IntersectionObserver(es => es.forEach(e => set(e.target, e.isIntersecting, pets.indexOf(e.target))), { rootMargin: "80px 0px" });
  pets.forEach(p => { set(p, false); ZOO_IO.observe(p); });
}
// Where a chapter's animal stands: every place inside the chapter (x0..W, yTop..yBot) is tried, and the one whose whole
// drawing (zooBox: props and moves included) stays furthest from every level wins, middle of the chapter first. Only
// when no full-size spot keeps ZGAP of air does the animal get smaller (to 70 %); it never overlaps when any spot is free.
const ZGAP = 14;
function zooSpot(k, near, W, yTop, yBot) {
  const [a, b, c, d] = zooBox(k), base = matchMedia("(min-width:600px)").matches ? 204 : 176, mid = (yTop + yBot) / 2;
  const ax = near.length ? near.reduce((t, p) => t + p[0], 0) / near.length : W / 2; // the path's side: stand on the other one
  let best = null;
  for (const s of [1, .9, .8, .7]) {
    const w = base * s, f = w / 200, h = w * .9;
    for (let fy = yTop; fy <= yBot + h; fy += 6) {
      const ry0 = fy - .92 * h + b * f, ry1 = fy - .92 * h + d * f;
      if (ry0 < yTop || ry1 > yBot) continue;
      for (let cx = 4 + w / 2 - a * f; cx <= W - 4 - (c * f - w / 2); cx += 6) {
        const rx0 = cx - w / 2 + a * f, rx1 = cx - w / 2 + c * f;
        let clear = 99;
        for (const [nx, ny, R] of near) clear = Math.min(clear, Math.hypot(Math.max(rx0 - nx, 0, nx - rx1), Math.max(ry0 - ny, 0, ny - ry1)) - R);
        const ok = clear >= ZGAP, score = Math.min(clear, 44) - Math.abs((ry0 + ry1) / 2 - mid) * .05 + Math.abs(cx - ax) * .02;
        if (!best || ok > best.ok || (ok === best.ok && score > best.score)) best = { x: Math.round(cx), y: Math.round(fy), w: Math.round(w), ok, score };
      }
    }
    if (best?.ok) return best;
  }
  return best;
}
// The card a tapped level opens, under it, like Duolingo's: name, where it sits, and the start button. A second tap closes it.
let MAPPOP_OFF = null;
function mapPopClose() { if (MAPPOP_OFF) document.removeEventListener("pointerdown", MAPPOP_OFF, true); MAPPOP_OFF = null; }
function mapPop(mw, b, lockMsg, gold = false) {
  const key = b.dataset.endless != null ? "exam" : b.dataset.lesson ?? "t" + b.dataset.test;
  const n = b.closest(".n, .exam"), old = $(".npop", mw), same = old && old.dataset.for === key;
  old?.remove();
  if (same) return;
  const W = +mw.dataset.w || mw.clientWidth, PW = Math.min(300, W - 24), nx = +n.dataset.x, ny = +n.dataset.y;
  const L = Math.max(12, Math.min(W - PW - 12, nx - PW / 2));
  const href = key === "exam" ? `#/s/${SLUG}/endless` : b.dataset.test != null ? `#/s/${SLUG}/test/${b.dataset.test}` : `#/s/${SLUG}/lesson/${b.dataset.lesson}`;
  const pop = document.createElement("div");
  pop.className = "npop" + (lockMsg ? " np-lock" : "") + (key === "exam" ? " np-exam" + (n.classList.contains("gold") ? "" : " np-exam-p") : "");
  pop.dataset.for = key;
  // under the circle and its progress ring, whichever reaches lower (the exam: under its name and date too)
  const below = Math.max(...[...n.querySelectorAll(".c, .rg, :scope > b, :scope > small")].map(e => e.getBoundingClientRect().bottom)) - mw.getBoundingClientRect().top;
  pop.style.cssText = `left:${L}px;top:${(isFinite(below) ? below : ny + 40) + 14}px;width:${PW}px;${key === "exam" ? "" : `--chc:${n.style.getPropertyValue("--chc")};`}--ax:${nx - L}px`;
  if (gold) {
    // Gold: what it asks (every question once, no tips, 90 % right first time), then "again" in white and "go gold" in gold.
    const isTest = b.dataset.test != null, gHref = isTest ? href : `#/s/${SLUG}/gold/${encodeURIComponent(b.dataset.lesson)}`;
    pop.classList.add("np-gold");
    pop.innerHTML = `<b>${esc(n.dataset.pt)}</b><small>${esc(t(isTest ? "goldTestSub" : "goldSub", { n: GOLD_AT }))}</small>${isTest ? "" : `<button class="npop-go" data-h="${href}">${t("goldRepeat")}</button>`}<button class="npop-go gold" data-h="${gHref}">${t("goldGo")}</button>`;
    pop.querySelectorAll("button").forEach(x => x.onclick = () => ctx.nav(x.dataset.h));
  } else {
    pop.innerHTML = `<b>${esc(n.dataset.pt)}</b>${lockMsg || n.dataset.ps ? `<small>${esc(lockMsg || n.dataset.ps)}</small>` : ""}${lockMsg ? "" : `<button class="npop-go">${t(key === "exam" ? "endlessGo" : b.dataset.test != null ? "mapStart" : "mapGo")}</button>`}`;
    if (!lockMsg) pop.querySelector("button").onclick = () => ctx.nav(href);
  }
  mw.append(pop);
  haptic("select");
  pop.scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion:reduce)").matches ? "auto" : "smooth" });
}
// Today's tasks: due cards, up to three unfinished levels, a mixed quiz. Next to the map from 1200px (sidePanel); on a phone
// or a narrow tablet the Progress tab shows the same card, since the side panel isn't there (Anna, 2026-12-06: "on the
// tablet there was a box with everything I should do today; I don't see it on the phone").
function todayCard() {
  const due = dueIds().length, seen = Object.keys(S.cards).length + Object.keys(S.q).length, tasks = [];
  if (due) tasks.push([`#/s/${SLUG}/review/due`, HUB.cards, t("taskCards")]);
  openLessons().filter(l => !lessonDone(l)).slice(0, 3).forEach(l => tasks.push([`#/s/${SLUG}/lesson/${encodeURIComponent(l.id)}`, HUB.book, t("taskLearn", { name: l.title })]));
  if (seen) tasks.push([`#/s/${SLUG}/review/mix`, HUB.bolt, t("taskMix")]);
  return tasks.length ? `<div class="sc"><div class="sc-h"><b>${t("todayTasks")}</b></div>${tasks.map(([href, icon, label]) => `<a class="task" href="${href}"><span class="ico">${icon}</span><b>${esc(label)}</b></a>`).join("")}</div>` : "";
}
// Free start: the card that sells the rest, or says the rest is being written.
// Wide screens only (CSS hides it below 1200px): today's tasks, readiness, the tutor. No streak: readiness and the countdown replace it.
function sidePanel(locked, page = "map") {
  const r = readiness(), left = daysToExam();
  const ls = openLessons(), done = ls.filter(lessonDone).length;
  const taskCard = todayCard();
  const readyCard = `<a class="sc sc-ready${studiedToday() ? "" : " todo"}" href="#/s/${SLUG}/progress">${brainIcon(r, 64)}<div><b>${r} %</b><span>${t("readinessTitle")} · ${esc(t("doneOf", { x: done, y: ls.length }))}</span></div>${left == null ? "" : `<div class="sc-exam">${calIcon(new Date(examDate() + "T12:00").getDate())}<div><b>${esc(daysTxt(Math.max(0, left)))}</b><span>${t("toExam")}</span></div></div>`}</a>`;
  const cards = { map: [taskCard, readyCard], practice: [readyCard, taskCard], progress: [taskCard] }[page] || [taskCard, readyCard];
  return `<aside class="side"><div class="side-tb">${topbar()}</div>
    ${locked ? unlockCard(locked) : ""}${cards.join("")}
    ${C.meta.voice ? `<a class="sc sc-ask" href="#/s/${SLUG}/voice">${tutorArt(curTutor())}<div><b>${t("voiceTitle")}</b><span>${t("voiceSub")}</span></div></a>` : ""}</aside>`;
}
// The unlock card's own padlock (Marek, 2026-11-17: no coin, it read as a second button). The shackle is its own
// group so the card can lift it open on hover.
function unlockCard(locked) { // never an "Unlock the whole course" banner, on any account (Marek, 2026-12-06)
  if (!locked) return "";
  // The "Unlock the whole course" banner is gone (Marek, 2026-12-06: "an old banner, not relevant any more"). Locked
  // lessons still lead to the store when tapped; only the rest-being-written and failed notes of a bought course stay.
  if (!ACCESS.paid) return "";
  if (ACCESS.status === "failed") return `<div class="pc-unlock off" role="status"><div><b>${t("restFailed")}</b></div></div>`;
  return `<div class="pc-unlock pc-rest" role="status">${restInner()}</div>`;
}
// The rest of a paid course being written, live: the step's animated icon, what the builder is doing, a bar that keeps
// moving (build.js), lessons written so far, and the latest finished lesson popping in.
let REST = null, restTick = null;
function restInner(slim = false) {
  const r = REST?.r, phase = REST?.phase || "queued", p = r?.build?.progress, live = phase !== "queued" && phase !== "boot";
  const ls = live ? p?.lessons || [] : [], done = ls.filter(l => l.done), win = done.at(-1);
  const bar = `<div class="rest-bar"><i style="width:${((REST?.shown || 0) * 100).toFixed(1)}%"></i></div>`;
  if (slim) return `<i class="ul-ic rest-ic">${iconFor(phase)}</i><div><b>${t("restBuilding")}${ls.length ? `<small>${done.length}/${ls.length}</small>` : ""}</b>${bar}</div>`;
  const what = [stageText(phase) || t("restBuildingSub"), ls.length ? `${done.length}/${ls.length}` : ""].filter(Boolean).join(" · ");
  return `<i class="ul-ic rest-ic">${iconFor(phase)}</i><div><b>${t("restBuilding")}</b><span>${esc(what)}</span>
    <div class="rest-bar"><i style="width:${((REST?.shown || 0) * 100).toFixed(1)}%"></i></div>
    ${win ? `<em class="rest-win" data-w="${esc(win.title)}">${ic.check}${esc(win.title)}</em>` : ""}</div>`;
}
function paintRest(r) {
  const phase = phaseOf(r.status, r), p = r.build?.progress, key = phase + ":" + (p?.done ?? "");
  const before = REST?.r?.build?.progress?.lessons?.filter(l => l.done).length ?? null;
  if (!REST || REST.key !== key) REST = { ...(REST || { shown: 0 }), key, at: phaseStart(phase, r.build) };
  Object.assign(REST, { r, phase });
  const after = p?.lessons?.filter(l => l.done).length ?? 0;
  placeSlim();
  $$(".pc-rest").forEach(el => { el.innerHTML = restInner(el.classList.contains("slim")); if (before != null && after > before) el.querySelector(".rest-win")?.classList.add("pop"); });
  if (before != null && after > before) sfx.flip();
}
// The pill sits just above the bottom tab bar on a phone; where the menu is on the side, near the bottom edge.
function placeSlim() {
  const el = $(".pc-rest.slim"); if (!el) return;
  const nav = $("#nav"), r = nav && !nav.hidden ? nav.getBoundingClientRect() : null;
  el.style.bottom = (r && r.top > innerHeight / 2 ? innerHeight - r.top + 12 : 16) + "px";
  const m = $(".mapv")?.getBoundingClientRect(); if (m?.width) el.style.left = (m.left + m.width / 2) + "px"; // centred on the map, not the window
}
// While the rest of a paid course is written, checks every 3 s and reloads the map when it's there. Progress stays: lesson IDs don't change.
function startRestTick() {
  clearInterval(restTick);
  restTick = setInterval(() => {
    const bars = $$(".pc-rest .rest-bar i");
    if (!bars.length) return clearInterval(restTick);
    if (REST?.r) { REST.shown = Math.max(REST.shown, barTarget(REST.phase, REST.r.build?.progress, REST.at)); bars.forEach(b => b.style.width = (REST.shown * 100).toFixed(1) + "%"); }
  }, 250);
}
function watchRest(first = true) {
  clearTimeout(restTimer);
  const slug = SLUG;
  if (first) { startRestTick(); placeSlim(); }
  restTimer = setTimeout(async () => {
    if (location.hash !== "#/s/" + slug || SLUG !== slug) return;
    try {
      const r = await api("status", { session: TOKEN });
      if (r.building) { paintRest(r); return watchRest(false); }
      REST = null; resetCourse();
      if (r.status !== "failed") { confetti(); sfx.done(); }
      toast(t(r.status === "failed" ? "restFailed" : "restReady")); ctx.render();
    } catch (e) { watchRest(false); }
  }, first ? 300 : 3000);
}

/* ---------- levels built on demand (2026-12-05, scripts/gen/levels.mjs) ---------- */
// A course of levels has every level on the map from the start; only the first is written at upload. Opening a level
// (or tapping one not written yet, or the map landing on one) tells pc-api, which builds the next few (free 2, paid 3)
// and logs opens that came before the level was ready. While a level the student could reach next isn't written yet,
// the map asks every 4 s and reloads once one is there. Progress stays: level ids don't change.
let levelTimer = 0, levelSince = 0;
const levelNoOf = id => +(/^L(\d+)$/.exec(id || "")?.[1] || 0);

/* ---------- energy (levels on demand step 2, Marek 2026-12-06; pc-api energy / energy_use, energy.js) ----------
   A free student in a course made of levels has a tank of 25 kept on the server: every answer in a lesson, gold round,
   chapter test or the exam round costs 2 (a missed one asked again: nothing), +1 every 30 minutes, tank of 30 (energy.js). Practice and the very
   first lesson cost nothing. The app keeps a copy to draw the top bar and to stop a lesson at 0 without waiting for the
   network; the server's answer always replaces it. Plus, Max, a paid course and every course not made of levels: unlimited
   (and a course not made of levels keeps the exam countdown in the top bar: nothing changes while PC_LEVELS is off). */
let EN = null, ENT = null, EN_TOKEN = null, enSeq = 0; // EN: the server's last view; ENT: the tank { energy, at } behind it
const enOn = () => !!C?.meta?.levels;
const enLimited = () => enOn() && EN_TOKEN === TOKEN && !!EN && !EN.unlimited;
function enSet(v) {
  EN = v; EN_TOKEN = TOKEN;
  ENT = v && !v.unlimited ? { energy: v.energy, at: v.nextAt ? v.nextAt - ENERGY.refillMs : Date.now() } : null;
  enPaint();
}
const enNow = () => ENT ? energyView(ENT) : EN;
// The first lesson is free (it has no way out), but only in the account's first course: pc-api's firstFree (Marek, 2026-12-06).
// A server from before it sends no flag: free as before.
const enFirstFree = () => EN_TOKEN !== TOKEN || EN?.firstFree !== false;
const noneDone = () => enFirstFree() && !Object.keys(S.lessons).some(k => !k.includes(":"));
const enEmpty = () => enLimited() && enNow().energy <= 0 && !noneDone();
async function enLoad() { if (!enOn()) return; try { enSet(await api("energy", { session: TOKEN })); } catch (e) { /* offline: the last copy stands */ } }
// One answer: spent here at once, then on the server; only the latest reply counts (answers come faster than replies).
function enUse(ok, run, retry = false) {
  if (!ENT) return;
  ENT = spend(ENT, costOf({ ok, run, retry })); enPaint();
  const my = ++enSeq;
  api("energy_use", { session: TOKEN, ok, run, retry }).then(v => { if (v && my === enSeq) enSet(v); }).catch(() => { });
}
// The bolt: rounder than Duolingo's, leaning into a soft drop, in the one accent colour.
const BOLT = `<svg class="bolt" viewBox="0 0 24 24" aria-hidden="true"><path d="M13.2 2.6 5.6 13a.9.9 0 0 0 .73 1.43h4.37l-1.36 6.2c-.2.92.98 1.45 1.53.69l7.6-10.4a.9.9 0 0 0-.73-1.43h-4.37l1.36-6.2c.2-.92-.98-1.45-1.53-.69Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>`;
const enLabel = v => !v ? "" : v.unlimited ? "∞" : String(v.energy);
function enMet() {
  const v = enLimited() || EN?.unlimited ? enNow() : null;
  return `<button class="met en${v && !v.unlimited && v.energy <= 0 ? " empty" : ""}" type="button" aria-label="${esc(t("enTitle"))}${v ? ": " + enLabel(v) : ""}">${BOLT}<span>${enLabel(v)}</span></button>`;
}
function enPaint() { const v0 = enNow(); $$(".ses-en b").forEach(b => { b.textContent = enLabel(v0); }); $$(".met.en").forEach(b => { const v = enNow(); b.querySelector("span").textContent = enLabel(v); b.classList.toggle("empty", !!v && !v.unlimited && v.energy <= 0); }); }
// The tutor sleeps only in the out-of-energy sheet, never on the map (Marek, 2026-12-06).
// The tutor asleep, for the out sheet: falls once, then sleeps; under Reduce Motion it is simply lying asleep.
function enTiredArt() {
  const me = curTutor();
  return TIRED.includes(me) ? `<div class="en-art">${zooScene(me + "Tired")}</div>` : "";
}
function enTiredPlay(root) { const s = $(".en-art svg", root); if (s) calm() ? zooPose(s, 2) : zooPlay(s); }
// "in 12 min", "in 6 h 30 min": rounded up to the minute
function enIn(at) {
  const m = Math.max(1, Math.ceil((at - Date.now()) / 60e3)), h = Math.floor(m / 60);
  return t("enIn", { t: h ? t("enHm", { h, m: m % 60 }) : t("enMin", { m }) });
}
// The tank as one calm bar of 25, the energy left in the accent.
const enGauge = v => `<div class="en-g" role="img" aria-label="${esc(t("enOf", { n: v.energy, max: v.cap }))}"><div class="en-gh">${BOLT}<b>${v.energy}</b><small>/ ${v.cap}</small></div><div class="en-bar"><i style="width:${Math.round(100 * v.energy / v.cap)}%"></i></div></div>`;
// Tapping the bolt: how much is left, when the next +1 and a full tank come, and Unlimited with Plus.
// Plus means no limit: the row shows the infinity loop the Plus page draws (Marek, 2026-12-06), not the bolt again.
const INF = `<svg class="inf" viewBox="0 0 44 24" aria-hidden="true"><path d="M22 12C18 6 14 4 10.5 4a8 8 0 0 0 0 16C14 20 18 18 22 12s8-8 11.5-8a8 8 0 0 1 0 16C30 20 26 18 22 12z"/></svg>`;
function enSheet() {
  const v = enNow();
  if (!v) return;
  if (v.unlimited) return sheet(`<div class="en-sh"><div class="en-inf">${BOLT}<b>∞</b></div><h2 class="sh-h">${t("enUnlimited")}</h2><p class="en-sub">${t("enUnlimitedSub")}</p></div>`);
  const s = sheet(`<div class="en-sh">${enGauge(v)}<h2 class="sh-h">${t("enTitle")}</h2>
    ${v.nextAt ? `<div class="sgrp"><div class="srow static"><b>${t("enNext")}</b><span class="sv">${esc(enIn(v.nextAt))}</span></div><div class="srow static"><b>${t("enFullIn")}</b><span class="sv">${esc(enIn(v.fullAt))}</span></div></div>` : `<p class="en-sub">${t("enFullNow")}</p>`}
    <button class="en-plus" id="enPlus" type="button"><i>${INF}</i><span><b>${t("enPlusRow")}</b><small>${t("enPlusSub")}</small></span>${CHEV}</button></div>`);
  $("#enPlus", s.el).onclick = () => { s.close(); ctx.nav("#/plus"); };
}
// Step 3 hook (iOS only, NOT built): a rewarded ad's "+5" row goes here, and pc-api gets an energy_ad action (energy.js AD).
const enAdRow = () => "";
// Out of energy. On the map (st null): a lesson can't start until the next +1. In a lesson: the next question doesn't come;
// Plus, or quit, and quitting loses this lesson's answers (they are only kept when the lesson ends, see answered).
function enOut(st = null) {
  const v = enNow();
  let picked = false;
  const quit = () => { if (st) { clearCheer(); st.buf = null; ctx.nav(st.back); } };
  const s = sheet(`<div class="en-sh en-out">${enTiredArt() || enGauge(v)}<h2 class="sh-h">${t("enOutTitle")}</h2><p class="en-sub">${esc(t("enOutSub", { t: enIn(v.nextAt || Date.now()) }))}</p>
    ${st ? `<p class="en-lose">${t("enOutLose")}</p>` : `<button class="en-plus en-free" id="enPrac" type="button"><i>${ic.check}</i><span><b>${t("enPractice")}</b><small>${t("enPracticeSub")}</small></span>${CHEV}</button>`}
    <button class="btn-p" id="enPlus" type="button">${t("enPlusRow")}</button>${enAdRow()}
    <button class="btn-t en-quit" id="enQuit" type="button">${t(st ? "enQuit" : "enLater")}</button></div>`, { onClose: () => { if (!picked) quit(); } });
  $("#enPlus", s.el).onclick = () => { picked = true; s.close(); if (st) st.buf = null; ctx.nav("#/plus"); };
  $("#enQuit", s.el).onclick = () => s.close();
  enTiredPlay(s.el);
  // the free way on (Practice costs no energy), before Plus: top apps put the free option in the limit sheet too
  const pr = $("#enPrac", s.el); if (pr) pr.onclick = () => { picked = true; s.close(); ctx.nav(`#/s/${SLUG}/practice`); };
}
// Five right in a row: "+1" rises from the lesson's energy count (a small moment, not a full screen).
function enPop() {
  const el = $(".ses-en"); if (!el) return;
  el.insertAdjacentHTML("beforeend", `<i class="en-pop" aria-hidden="true">+${ENERGY.comboGain}</i>`);
  el.classList.add("got");
  setTimeout(() => { const i = el.querySelector(".en-pop"); if (i) i.outerHTML = ""; el.classList.remove("got"); }, 1400);
}
// Quitting a round that costs energy loses its answers, so ask first, like Duolingo ("only 1 minute to go"): keep learning
// is the big button, quitting the small red one. After quitting, the Plus benefits (once per 30 min, like the store).
function quitAsk(st) {
  const pct = Math.round(100 * (st.total - st.queue.length) / Math.max(1, st.total));
  const s = sheet(`<div class="en-sh quit-sh">${tutorArt(curTutor(), "quit-art", "sad")}<h2 class="sh-h">${esc(t("quitTitle", { p: pct }))}</h2><p class="en-sub">${t("enOutLose")}</p>
    <button class="btn-p" id="qKeep" type="button">${t("quitKeep")}</button><button class="btn-t quit-go" id="qGo" type="button">${t("enQuit")}</button></div>`);
  $("#qKeep", s.el).onclick = () => s.close();
  $("#qGo", s.el).onclick = () => {
    s.close(); clearCheer(); st.buf = null; SYNC.push();
    let seen = 0; try { seen = Number(sessionStorage.getItem("plusSeen")) || 0; } catch { }
    ctx.nav(Date.now() - seen > 30 * 60e3 ? "#/plus" : st.back);
  };
}
// Before a lesson, gold round, test or the exam round starts: at 0 the map stays and says so.
function enGate() {
  if (!enEmpty()) return false;
  if (!location.hash.match(/^#\/s\/[^/]+$/)) ctx.nav("#/s/" + SLUG);
  setTimeout(() => enOut(), 60);
  return true;
}
// ahead: only build the levels from this one on, ahead of the student (the map landing on it); not an open
function levelOpen(id, ahead = false) {
  const no = levelNoOf(id);
  if (!C?.meta?.levels || !no) return;
  // a chapter start ahead of the student needs a plan (pc-api 403 jump_needs_plan): say what Plus gives
  api("level_open", { session: TOKEN, level: no, ...(ahead ? { ahead: true } : {}) }).catch(e => { if (!ahead && e?.code === "jump_needs_plan") jumpSheet(C.units.findIndex(u => u.lessons.some(l => l.id === id))); });
}
// Levels within reach: the one the map is on and the next three. Waits at most 10 min a visit.
function watchLevels(first = true) {
  clearTimeout(levelTimer);
  if (!C?.meta?.levels) return;
  if (first) levelSince = Date.now();
  const { list, cur } = nodes(mapCut());
  const near = list.slice(Math.max(0, cur), Math.max(0, cur) + 4).filter(n => n.kind === "lesson" && n.l.pending).map(n => levelNoOf(n.l.id));
  if (!near.length || Date.now() - levelSince > 10 * 60e3) return;
  const slug = SLUG;
  levelTimer = setTimeout(async () => {
    if (location.hash !== "#/s/" + slug || SLUG !== slug) return;
    try {
      const r = await api("levels", { session: TOKEN });
      if ((r.levels || []).some(x => near.includes(x.no) && x.status === "ready")) { resetCourse(); return ctx.render(); }
    } catch (e) { }
    watchLevels(false);
  }, first ? 1500 : 4000);
}

/* ---------- notes: the reading sections, chapter by chapter ---------- */
// Notes: a banner with the tutor, then each chapter as a coloured banner like the map, every section a numbered
// row that turns into a tick once read, and the locked lessons listed (with a lock) so you can see what unlocking adds.
const LOCK_IC = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.6" fill="currentColor"/><path d="M8.2 10.5V8a3.8 3.8 0 0 1 7.6 0v2.5" fill="none" stroke="currentColor" stroke-width="2.4"/></svg>`;
function viewNotes(arg) {
  let all = 0, read = 0;
  const chapters = C.units.map((u, ui) => {
    const col = chapterColour(ui, curTutor()); // the same colour as on the map: the colour of that chapter's animal
    const secs = u.lessons.flatMap(l => l.locked ? [] : (l.reading || []));
    const locked = u.lessons.filter(l => l.locked);
    const nRead = secs.filter(x => S.read[x.id]).length;
    all += secs.length; read += nRead;
    const rows = secs.map((x, i) => `<details class="note${S.read[x.id] ? " read" : ""}" data-sec="${esc(x.id)}"><summary><span class="nn">${S.read[x.id] ? TICK : i + 1}</span><b>${esc(x.title)}</b>${CHEV}</summary><div class="md">${md(x.body)}</div>${srcBlock(x)}</details>`).join("");
    const lockRows = locked.map(l => sells() ? `<a class="note nlk" href="#/unlock"><span class="nn">${LOCK_IC}</span><b>${esc(l.title)}</b><i class="nlk-go">${t("notesUnlock")}</i></a>` : `<div class="note nlk"><span class="nn">${LOCK_IC}</span><b>${esc(l.title)}</b></div>`).join("");
    const empty = !secs.length && !locked.length ? `<p class="note-empty">${t("notesEmpty")}</p>` : "";
    const line = secs.length ? ` · <span class="nr">${t("notesRead", { x: nRead, y: secs.length })}</span>` : "";
    return `<section class="nch" id="nch${ui}" style="--chc:${col}"><div class="nch-h"><div><small>${t("chapter", { n: ui + 1 })}${line}</small><b>${esc(u.title)}</b></div><span class="nch-ic">${NOTES_ICON}</span></div>${rows || lockRows ? `<div class="sgrp nlist">${rows}${lockRows}</div>` : ""}${empty}</section>`;
  }).join("");
  const mats = (C.meta.sourceFiles || []).length ? `<a class="nb-mat" href="#/s/${SLUG}/materials">${MAT_IC}<span>${esc(t("matLink"))}</span></a>` : "";
  const banner = tabTop("c-blue tt-notes", esc(t("notesTitle")), esc(t("notesBanner")), (all ? `<span class="nb-count">${t("notesRead", { x: read, y: all })}</span>` : "") + mats, tutorArt(curTutor()));
  view().innerHTML = framed("notes", `${banner}<div class="pg notes-pg">${C.units.length ? chapters : `<p class="note-empty">${t("notesNone")}</p>`}</div>`);
  bindTopbar();
  $$("details.note").forEach(d => d.addEventListener("toggle", () => { if (d.open) armSlides(d, false); })); // its slide, once opened
  // opening a section counts as reading it
  $$("details.note").forEach(d => d.addEventListener("toggle", () => {
    if (!d.open || S.read[d.dataset.sec]) return;
    S.read[d.dataset.sec] = Date.now(); save(); d.classList.add("read"); d.querySelector(".nn").innerHTML = TICK;
    // keep the counts in the chapter banner and the top banner in step
    const cnt = el => { const r = $$("details.note", el), x = r.filter(n => n.classList.contains("read")).length; return t("notesRead", { x, y: r.length }); };
    const ch = d.closest(".nch").querySelector(".nr"); if (ch) ch.textContent = cnt(d.closest(".nch"));
    const nb = $(".nb-count"); if (nb) nb.textContent = cnt(document);
  }));
  if (arg != null && $("#nch" + arg)) { const x = $("#nch" + arg); x.querySelector("details")?.setAttribute("open", ""); requestAnimationFrame(() => x.scrollIntoView({ block: "start" })); }
}

/* ---------- materials: the files the course was made from (Anna, 2026-12-11) ----------
   "Clicking opens the slide it draws from; it would be good to have a designated place for these slides / notes." One page per
   course: every source file, and under each the pages the questions and notes cite (the pictures the builder stored). A tap
   opens the page big, like after a wrong answer. "Add materials" (more.js) puts new files on the course as new levels. */
const MAT_IC = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 3h7l5 5v13H7z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M14 3v5h5M10 13h6M10 17h6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>`;
const isTopicFile = name => /^Kvizoo (skripta|notes)\b/i.test(String(name || ""));
function citedPages() { // file name (NFC) -> page -> a quote, for every page a built question or notes section points to
  const by = new Map();
  const add = src => {
    if (!slideRef(src)) return;
    const f = String(src.file).normalize("NFC"), m = by.get(f) || by.set(f, new Map()).get(f);
    if (!m.has(src.page) || (!m.get(src.page) && src.quote)) m.set(src.page, src.quote || "");
  };
  for (const u of C.units) for (const l of u.lessons) { if (l.locked) continue; (l.items || []).forEach(it => add(it.source)); (l.reading || []).forEach(x => add(x.source)); }
  return by;
}
function viewMaterials() {
  const files = (C.meta.sourceFiles || []).map(n => String(n).normalize("NFC")), cited = citedPages();
  const rows = files.map((name, i) => {
    const ps = [...(cited.get(name) || new Map())].sort((a, b) => a[0] - b[0]), doc = isDoc(name), ai = isTopicFile(name);
    const tiles = ps.map(([page, q]) => `<button type="button" class="mat-pg" data-ref="${slideRef({ file: name, page })}" data-file="${esc(name)}" data-page="${page}" data-q="${esc(q)}"><i>${page}</i></button>`).join("");
    const sub = ai ? t("matAi") : ps.length ? t("matCited", { n: ps.length }) : t("matNone");
    return `<details class="note mat"${i === 0 ? " open" : ""}><summary><span class="nn">${MAT_IC}</span><b>${esc(ai ? name.replace(/\.txt$/i, "") : name)}<small>${esc(sub)}</small></b>${CHEV}</summary>
      ${ps.length ? `<p class="mat-h">${esc(t(doc ? "matPagesDoc" : "matPages"))}</p><div class="mat-grid">${tiles}</div>` : `<p class="note-empty">${esc(t("matLater"))}</p>`}</details>`;
  }).join("");
  view().innerHTML = `<div class="set mat-wrap"><header class="set-h"><a class="set-x" href="#/s/${SLUG}/notes" aria-label="${t("back")}">${BACKCH}</a><h1>${t("matTitle")}</h1><span></span></header>
    <p class="mat-intro">${esc(t("matIntro"))}</p>
    ${files.length ? `<div class="sgrp nlist">${rows}</div>` : `<p class="note-empty">${esc(t("matEmpty"))}</p>`}
    ${C.meta.levels ? `<button type="button" class="btn-p mat-add" id="matAdd">${esc(t("moreAdd"))}</button><p class="mat-foot">${esc(t("moreSub"))}</p><div id="moreBox"></div>` : ""}</div>`;
  const arm = d => { // the pictures load only when a file is opened
    const tiles = $$(".mat-pg:not([data-armed])", d); if (!tiles.length) return;
    tiles.forEach(b => b.dataset.armed = "1");
    slideLinks(tiles.map(b => b.dataset.ref)).then(() => tiles.forEach(b => {
      const url = SL.get(b.dataset.ref)?.url; if (!b.isConnected) return;
      if (!url) { b.classList.add("nopic"); return; }
      const img = new Image(); img.alt = ""; img.decoding = "async"; img.onload = () => b.prepend(img); img.src = url;
    }));
  };
  $$("details.mat").forEach(d => { if (d.open) arm(d); d.addEventListener("toggle", () => d.open && arm(d)); });
  $$(".mat-pg").forEach(b => b.onclick = () => { if (!b.classList.contains("nopic")) openSlide(b, b); });
  if ($("#matAdd")) $("#matAdd").onclick = () => import("./more.js").then(m => m.addMaterials({ box: $("#moreBox"), btn: $("#matAdd"), token: TOKEN, onDone: () => { resetCourse(); dispatchEvent(new HashChangeEvent("hashchange")); } }));
}

/* ---------- fast learning (fast.js): Anna's account only ----------
   Marek, 2027-01-01: "a fast learning mode for Anna … make only for Anna". The levels run on without the map, one tap per
   question, five seconds with the answer, or answers by voice. Her account is known by its courses, so a course she adds
   later has the mode too; nobody else ever loads fast.js. "A switch inside the level on a top corner" (Marek, same day): it sits
   in the same corner in both modes, stays as she left it, and turning it keeps her on the same level. */
const FAST_FOR = ["c-af38718a39", "c-b89168c2ae", "c-fa3eddaf45"];
const fastOn = () => FAST_FOR.includes(SLUG) || (ACCT?.token === TOKEN && !!ACCT.a?.courses?.some(c => FAST_FOR.includes(c.slug)));
const fastNow = () => fastOn() && store.get("fastMode", false);
const fastSw = on => `<button class="fast-sw" id="fastSw" role="switch" aria-checked="${on}" aria-label="Rychlé učení"><span>Rychle</span><i></i></button>`;
function fastFlip(go) { // the knob moves first, then the level changes
  const b = $("#fastSw"); if (!b) return;
  b.onclick = () => { b.onclick = null; const on = b.getAttribute("aria-checked") !== "true"; b.setAttribute("aria-checked", on); store.set("fastMode", on); setTimeout(() => { if (b.isConnected) go(); }, 190); };
}
// A level's questions as the app would save them in a normal lesson, its end too (finish), only without the result screen.
async function openFast(from) { // { lesson } or { ui } (a chapter's test): where the run starts
  const slug = SLUG, hash = location.hash, { startFast } = await import("./fast.js");
  if (location.hash !== hash) return;
  const near = () => {
    const { list, cur } = nodes(mapCut());
    return cur < 0 ? [] : list.slice(cur).filter(n => n.kind === "lesson" && !n.done && !n.locked).slice(0, 4).filter(n => n.l.pending).map(n => levelNoOf(n.l.id));
  };
  noTabs();
  startFast({
    nodes: () => nodes(mapCut()), units: () => C.units, lessons: allLessons, showable, played, mastered, reviewPicks, readiness, qHtml, brain: brainIcon, from,
    sw: fastSw(true), flip: fastFlip,
    at(st) { const to = st.lesson ? `lesson/${st.lesson.id}` : st.ui != null ? `test/${st.ui}` : ""; if (to) history.replaceState(history.state, "", `#/s/${slug}/${to}`); }, // a reload stays on the level she is at
    normal: st => st.lesson ? startLesson(st.lesson.id) : st.ui != null ? startTest(st.ui) : ctx.nav("#/s/" + slug),
    choice: { cardTest: cardTestOf, wrongFor: fillWrong },
    weakest: n => shuffle([...new Set([...mistakeIds(), ...dueIds()])]).concat(shuffle(Object.keys(ITEM).filter(id => played(ITEM[id])))).filter((id, i, a) => a.indexOf(id) === i).slice(0, n).map(id => ITEM[id]),
    keep(it, ok, first, ms) { // the same records as answered()
      record(it, ok, first);
      if (it.type === "flashcard") grade(it.id, ok ? 2 : 0);
      this.study(ms); addXP(ok ? 10 : 1);
    },
    study(ms) { doneToday().ms = (doneToday().ms || 0) + ms; },
    finish(st) {
      const l = st.lesson;
      if (l && !l.items.length) reviewed(l.id);
      if (l) S.lessons[l.id] = { ts: Date.now(), best: Math.max(S.lessons[l.id]?.best || 0, lessonPct(l)) };
      if (st.test != null) { const k = "test:" + st.test; S.lessons[k] = { ts: Date.now(), best: Math.max(S.lessons[k]?.best || 0, st.firstN ? st.firstRight / st.firstN : 0) }; }
      keepDone(); save(); SYNC.push(); pushWidget(); appRemindPlan(remindPlan());
    },
    // opens the level on the server, which has the next ones written in time; a refusal changes nothing here
    ping(l) { const no = levelNoOf(l?.id); if (C.meta?.levels && no) api("level_open", { session: TOKEN, level: no }).catch(() => { }); },
    pendingNear: () => C?.meta?.levels ? near() : [],
    async refresh(nos) { // a level near her is written now: take the new course in place, the answers so far stay as they are
      const r = await api("levels", { session: TOKEN });
      if (!(r.levels || []).some(x => nos.includes(x.no) && x.status === "ready")) return false;
      const c = await api("course", { session: TOKEN }), f = await fetch(c.url);
      if (!f.ok || SLUG !== slug) return false;
      const voice = C.meta.voice; C = await f.json(); C.meta.voice = voice; ACCESS = c.access || ACCESS;
      indexCourse(); SHOWN.clear();
      return true;
    },
    leave() { if (TOKEN) { save(); SYNC.push(); } },
    exit: () => ctx.nav("#/s/" + slug),
  });
}

/* ---------- session runner ---------- */
const ROUND = 10;
function startLesson(id) {
  const l = LESSON[id];
  if (l?.locked) TAPPED = id;
  if (l && !l.locked) levelOpen(id);
  if (l?.pending) { toast(t("levelBuilding")); return ctx.nav("#/s/" + SLUG); }
  if (!l || l.locked) return ctx.nav(l && !ACCESS.paid && sells() ? "#/unlock" : "#/s/" + SLUG);
  if (enGate()) return;
  if (fastNow()) return openFast({ lesson: l });
  // new questions first, then the ones missed so far (they top up the last round and come back until right), then any
  const can = showable(l), fresh = can.filter(it => !played(it)), weak = can.filter(it => played(it) && !mastered(it));
  const pool = fresh.length || weak.length ? [...fresh, ...weak] : can;
  const own = pool.slice(0, ROUND - 2), back = reviewPicks(l, 2);
  const items = [...own]; back.forEach((it, i) => items.splice(Math.min(items.length, 2 + i * 3), 0, it));
  runSession({ title: l.title, items, lesson: l, notes: notesFor(l, own), back: "#/s/" + SLUG });
}
// Lessons are questions only, as in Duolingo: no page to read first (2026-11-15). New courses put the new idea on the
// question itself (an item's "teach" line). Courses built before that only have reading sections: each one not read yet
// comes after the first answer on the same slide (else the lesson's first question), so it explains, it doesn't lecture.
function notesFor(l, own) {
  const map = new Map();
  if (l.items.some(it => it.teach)) return map;
  const same = (a, b) => a && b && a.file === b.file && a.page === b.page;
  for (const s of (l.reading || []).filter(s => !S.read[s.id])) {
    const it = own.find(it => !map.has(it.id) && same(it.source, s.source)) || own.find(it => !map.has(it.id));
    if (it) map.set(it.id, s);
  }
  return map;
}
// Up to n questions from earlier, already-seen levels: due cards and past mistakes first, then the oldest.
function reviewPicks(l, n) {
  const seen = Object.values(ITEM).filter(it => it._l !== l.id && !LESSON[it._l]?.locked && (S.cards[it.id] || S.q[it.id]));
  const score = it => (S.q[it.id] && !S.q[it.id].ok ? 0 : S.cards[it.id]?.due <= Date.now() ? 1 : 2) * 1e13 + Math.max(S.cards[it.id]?.last || 0, S.q[it.id]?.last || 0);
  return seen.sort((a, b) => score(a) - score(b)).slice(0, n);
}
// The chapter test: a mixed round of everything in the chapter.
function startTest(ui) {
  const u = C.units[ui];
  if (!u || u.lessons.some(l => l.locked || l.pending)) return ctx.nav("#/s/" + SLUG);
  const items = shuffle(u.lessons.flatMap(l => l.items)).slice(0, 12);
  if (!items.length) return ctx.nav("#/s/" + SLUG);
  if (enGate()) return;
  if (fastNow()) return openFast({ ui });
  runSession({ title: `${t("testTitle")}: ${u.title}`, items, test: u.id || ui, ui, back: "#/s/" + SLUG });
}
// Gold (like Duolingo's Legendary): a finished level, every question once, no tips. 90 % on first tries turns it gold.
const GOLD_AT = 90;
function startGold(id) {
  const l = LESSON[id];
  if (!l || l.locked || !l.items.length) return ctx.nav("#/s/" + SLUG);
  if (enGate()) return;
  runSession({ title: l.title, items: shuffle(l.items), gold: l, back: "#/s/" + SLUG });
}
// The endless level at the end of the map: a round of questions drawn at random from the whole course.
function startEndless() {
  const { list } = nodes(mapCut()), pool = openLessons().flatMap(l => l.items);
  if (!pool.length || !list.length || !list.every(n => n.done) || lockedCount() || allLessons().some(l => l.pending)) return ctx.nav("#/s/" + SLUG);
  if (enGate()) return;
  runSession({ title: t("endlessTitle"), items: shuffle(pool).slice(0, ROUND), endless: true, back: "#/s/" + SLUG });
}
function startReview(kind) {
  const list = kind === "due" ? dueIds().map(id => ITEM[id]) : kind === "mistakes" ? mistakeIds().map(id => ITEM[id])
    : shuffle(Object.values(ITEM).filter(it => S.cards[it.id] || S.q[it.id])).slice(0, ROUND);
  if (!list.length) return ctx.nav(`#/s/${SLUG}/practice`);
  runSession({ title: t("pracTitle"), items: shuffle(list).slice(0, ROUND * 2), back: `#/s/${SLUG}/practice` });
}
// A lesson while no lesson has been finished all the way yet (gold rounds, tests and practice don't count).
// Free and without an X only in the account's first course (enFirstFree); a later course's first lesson costs energy like any.
const firstLesson = st => !!st.lesson && enFirstFree() && !Object.keys(S.lessons).some(k => !k.includes(":"));
function sessionTop(st) {
  const done = st.total - st.queue.length;
  // The first lesson has no way out (Marek, 2026-12-02): it ends on the reward and the "Save your course" ask, not halfway.
  // There the bar takes the whole width (no empty slot where the X would be), Marek 2026-12-03.
  const x = firstLesson(st) ? "" : `<button class="x" id="quit" aria-label="${t("close")}">${ic.x}</button>`;
  // A head start (Marek, 2026-12-03): every round opens with the bar already 12 % full, so it feels quick to finish.
  // A round that costs energy shows the tank at the right of the bar, like Duolingo's lesson, and the run of right answers on
  // the bar from 3 on (×5 lights up with the full-screen streak). Marek's recordings, Dec 2026.
  const en = st.en ? `<span class="ses-en" aria-label="${esc(t("enTitle"))}">${BOLT}<b>${enLabel(enNow())}</b></span>` : "";
  // Like Duolingo's: during a run the whole bar takes the accent and "×4" rides above the end of the fill.
  const w = 12 + 88 * done / Math.max(1, st.total), on = st.en && st.erun >= 3;
  const combo = on ? `<em class="combo${st.erun % ENERGY.combo === 0 ? " hit" : ""}" style="left:${w}%">×${st.erun}</em>` : "";
  return `<div class="session-top${x ? "" : " nox"}${en ? " has-en" : ""}">${x}<div class="bar${on ? " combo-on" : ""}"><i style="width:${w}%"></i>${combo}</div>${en}${fastOn() && (st.lesson || st.ui != null) ? fastSw(false) : ""}</div>`;
}
function runSession(cfg) {
  const st = { ...cfg, notes: cfg.notes || new Map(), queue: [...cfg.items], total: cfg.items.length, right: 0, answered: 0, ready0: readiness(),retried: new Map(), firstSeen: new Set(), firstN: 0, firstRight: 0, run: 0, miss: 0, started: Date.now(), tick: Date.now() };
  // Energy: a lesson, gold round, test or the exam round costs it (not Practice, not the very first lesson). Its answers are
  // kept only when it ends (buf), so quitting, by the X or at 0, loses that round's progress, as in Duolingo.
  st.en = enLimited() && !!(cfg.lesson || cfg.test != null || cfg.gold || cfg.endless) && !firstLesson(st);
  st.buf = st.en ? [] : null; st.erun = 0;
  slideLinks(cfg.items.map(it => slideRef(it.source))).catch(() => { }); // links ready before the first miss; the pictures load only when shown
  step(st);
}
function step(st) {
  clearCheer();
  const now = Date.now(); doneToday().ms = (doneToday().ms || 0) + Math.min(120e3, now - st.tick); st.tick = now; // study time, capped per step
  window.onkeydown = null;
  window.scrollTo({ top: 0, behavior: "instant" });
  if (!st.queue.length) return finish(st);
  if (st.en && enEmpty()) return enOut(st); // out of energy: the next question doesn't come
  const it = st.queue[0];
  st.fresh = !!st.lesson && !st.firstSeen.has(it.id) && !S.q[it.id] && !S.cards[it.id]; // the first time ever, in a lesson (not gold, tests or practice)
  // Every round, chapter tests included, shows the item as one of the student's question types when it can be (asformat.js:
  // no AI call, nothing rebuilt). Tests used to ask every type, but a one-lesson course is mostly its test (Marek, 2026-12-06:
  // "the question type selector doesn't work"). A definition card is always a test (Anna, 2026-12-05).
  const fmt = FMT, opt = { cardTest: cardTestOf, yes: t("tfT"), no: t("tfF"), pool: [...new Set([...(st.lesson?.items || []), ...st.items])] };
  const play = asFormat(it, fmt, { ...opt, pick: Math.floor(Math.random() * 6) });
  // An item that can't be shown in any picked type is left out of this round while the round has others that can (Marek,
  // 2026-12-06: types he had unchecked still showed). A round with none it can show plays as it is, so it always ends.
  const shown = x => !fmt?.length || fmt.includes(x.type);
  if (!shown(play) && st.queue.some(x => x !== it && shown(asFormat(x, fmt, opt)))) {
    st.queue.shift(); st.total = Math.max(1, st.total - 1);
    return step(st);
  }
  ({ flashcard: playCard, mc: playMc, tf: playTf, fill: playFill, match: playMatch })[play.type](st, play);
  cheerSit();
  topBind(st);
}
function topBind(st) {
  const q = $("#quit"); if (q) q.onclick = () => { if (st.en && enLimited() && st.buf?.length) return quitAsk(st); SYNC.push(); ctx.nav(st.back); };
  fastFlip(() => { clearCheer(); window.onkeydown = null; st.buf?.forEach(f => f()); save(); SYNC.push(); st.lesson ? startLesson(st.lesson.id) : startTest(st.ui); });
}
function dock(html) { return `<div class="dock" id="qdock"><div class="dock-in">${html}</div></div>`; }
// A new idea arrives on the question it belongs to, like Duolingo's "new word": one line, the first time only.
// A question that starts with its assignment ("Zadání: …", a blank line, the question; 2027-01-01): the assignment shows
// smaller above it, so a calculation carries all its numbers and the question still stands out.
const qHtml = q => { const i = String(q).indexOf("\n\n"); return i > 0 ? `<span class="q-ctx">${mdi(q.slice(0, i))}</span>${mdi(q.slice(i + 2))}` : mdi(q); };
const tipHtml = (st, it) => st.fresh && it.teach ? `<div class="pc-tip"><span class="pc-new">${t("newTip")}</span><p>${mdi(it.teach)}</p></div>` : "";
// An older course's reading section, shown after the answer it belongs to; that counts as reading it (the Notes tab ticks it).
function takeNote(st, it) {
  const s = st.notes.get(it.id);
  if (!s) return "";
  st.notes.delete(it.id); S.read[s.id] = Date.now(); save();
  return `<div class="pc-fnote"><p class="pc-fnote-h"><span class="pc-new">${t("newTip")}</span><b>${esc(s.title)}</b></p><div class="md">${md(s.body)}</div></div>`;
}
// close: a near miss in a typed gap (util.js fillMatch): right for progress, energy and the score, never retried, but the bar is a calm
// yellow with the exact answer instead of green (Marek, 2026-12-06).
function answered(st, it, ok, { record: rec = true, answerHtml = "", verdict, close = false } = {}) {
  const first = !st.firstSeen.has(it.id);
  const keep = () => { if (rec) record(it, ok, first); if (it._card) grade(it.id, ok ? 2 : 0); }; // a tested flashcard still comes back on the card schedule (due cards, practice)
  if (st.buf) st.buf.push(keep); else keep();
  if (st.en && enLimited()) {
    st.erun = ok ? st.erun + 1 : 0; enUse(ok, st.erun, st.retried.has(it.id));
    if (ok && ENERGY.comboGain && st.erun % ENERGY.combo === 0) enPop();
  }
  st.answered++;
  if (first) { st.firstSeen.add(it.id); st.firstN++; if (ok) st.firstRight++; } // the score counts first tries; retries are for learning
  if (ok) { st.right++; addXP(10); sfx.right(); } else { addXP(1); sfx.wrong(); }
  $("#qdock")?.remove();
  const fb = document.createElement("div");
  fb.className = "feedback " + (ok ? (close ? "close" : "good") : "badf");
  // The teaching is here, after the try: the why after a miss, and after a first right answer too, so a lucky guess still learns it.
  const why = (!ok || st.fresh) && it.explanation ? `<div class="md">${md(it.explanation)}</div>` : "", note = takeNote(st, it);
  fb.innerHTML = `<div class="in"><h3><span class="ok-ico">${ok ? ic.check : ic.x}</span>${esc(verdict || (ok ? pick([t("say1"), t("say2"), t("say3"), t("say4")]) : t("correctIs")))}</h3>
    ${ok ? "" : answerHtml}${why || note ? `<div class="fb-x">${why}${note}</div>` : ""}${ok && !it._card ? "" : srcBlock(it)}
    <div class="row"><button class="btn ${ok ? (close ? "near" : "ok") : "bad"} big" style="flex:1" id="fbNext">${t("cont")}</button></div></div>`;
  // In the page, not over it: the bar takes its own row (app.css, "lesson screen"), the question shrinks above it and scrolls,
  // and what was just answered is scrolled back into view (Anna, 2026-12-02: a long verdict covered her own answer).
  view().appendChild(fb);
  view().querySelector(".fill input, .opt.sel, .opt.wrong, .opt.right, .q")?.scrollIntoView({ block: "nearest" });
  armSlides(fb, !ok); // a tested card keeps its "Zdroj" line after a right answer too, as a link, not a picture
  streak(st, ok);
  const go = () => {
    fb.remove(); window.onkeydown = null;
    st.queue.shift();
    if (!ok && (st.retried.get(it.id) || 0) < 3) { st.retried.set(it.id, (st.retried.get(it.id) || 0) + 1); st.queue.push(it); st.total++; } // back at the end until it's right, as in Duolingo
    step(st);
  };
  $("#fbNext", fb).onclick = go;
  // a held key must not skip the verdict: the press that checked the answer is over before this listens, and repeats are ignored
  setTimeout(() => window.onkeydown = e => { if (e.repeat) return; if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(); } }, 60);
}
const correctBox = html => `<div class="ans">${html}</div>`;

/* cheers: the tutor pops up for a moment on a streak. It lives on <body>, fixed and click-through, so the question never moves and no tap is lost. */
let cheerEl = null, cheerT = 0;
const clearCheer = () => { clearTimeout(cheerT); cheerEl?.remove(); cheerEl = null; };
// stands on whatever bar is at the bottom right now: the verdict, or the next question's dock if the student has already moved on
function cheerSit() { } // the old corner bubble stood on the answer bar; the full-screen streak needs no placing
// A streak of 5, 10, 15… takes the whole screen for a moment (Marek, 2026-12-06: no bubble at the top; "full screen animation,
// well done, 5 in a row"): the student's own tutor jumps (Penny dances on the map's pose engine, like the lesson's end), the
// number counts big, confetti falls. A tap or the next key ends it early; it never holds the lesson up.
function cheer(n, text) {
  clearCheer(); // one at a time
  const el = cheerEl = document.createElement("div"), penny = tutorOf(curTutor()).idx < 0;
  el.className = "streak-cel cel"; el.setAttribute("role", "status");
  el.innerHTML = `<div class="sc-in"><div class="cel-art${penny ? " cel-penny" : ""}">${penny ? zooScene("pennyDone") : tutorArt(curTutor(), "jump", "happy")}</div>
    <div class="sc-n">${n}</div><div class="sc-t">${esc(text)}</div></div>`;
  el.onclick = clearCheer;
  document.body.appendChild(el);
  if (!calm()) { if (penny) zooPlay($(".cel-penny svg", el)); confetti(26); }
  cheerT = setTimeout(() => { if (cheerEl === el) clearCheer(); }, 1900);
}
// The welcome to a plan (2026-12-06): the first time this device sees Plus or Max running (a purchase, a trial start, a
// restore, a renewal pc-api took late, or a web plan opened in the app), the whole screen celebrates once: the student's own
// tutor jumps, the energy bolt turns into ∞, one line and Continue. Seen plans are remembered per device; a plan that lapsed
// and comes back, or Plus going up to Max, celebrates again. Returns whether it showed.
const PLAN_SEEN = "planSeen";
const LOOP = `<svg class="pl-loop" viewBox="0 0 44 24" aria-hidden="true"><path pathLength="100" d="M22 12C18 6 14 4 10.5 4a8 8 0 0 0 0 16C14 20 18 18 22 12s8-8 11.5-8a8 8 0 0 1 0 16C30 20 26 18 22 12z"/></svg>`;
export function planWelcome(pro) {
  if (!pro) return false;
  if (!pro.active) { store.del(PLAN_SEEN); return false; }
  const plan = pro.plan === "max" ? "max" : "pro";
  if (store.get(PLAN_SEEN, null) === plan || document.querySelector(".plan-cel")) return false;
  store.set(PLAN_SEEN, plan);
  const tutor = curTutor(), penny = tutorOf(tutor).idx < 0, back = document.activeElement;
  const el = document.createElement("div");
  el.className = "plan-cel cel"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "pcH");
  el.innerHTML = `<div class="pc-in"><div class="cel-art${penny ? " cel-penny" : ""}">${penny ? zooScene("pennyDone") : tutorArt(tutor, "jump", "happy")}</div>
    <div class="pc-en" aria-hidden="true"><span class="pc-bolt">${BOLT}</span><span class="pc-inf">${LOOP}</span></div>
    <h2 class="pc-h" id="pcH">${esc(t(plan === "max" ? "welMax" : "welPlus"))}</h2><p class="pc-t">${esc(t("welSub"))}</p>
    <button class="btn-p pc-go" type="button">${esc(t("welGo"))}</button></div>`;
  const close = () => { document.removeEventListener("keydown", key, true); el.remove(); back?.focus?.(); };
  const key = e => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
  $(".pc-go", el).onclick = close;
  document.addEventListener("keydown", key, true);
  document.body.appendChild(el);
  $(".pc-go", el).focus({ preventScroll: true });
  sfx.done();
  if (!calm()) { if (penny) zooPlay($(".cel-penny svg", el)); else confetti(30); }
  return true;
}
// 5, 10, 15… right in a row; a wrong answer starts over. No line after misses any more: the full screen is for wins only.
// The tutor says it in their own voice (persona.js); in a language without their lines, the neutral ones.
function streak(st, ok) {
  if (!ok) { st.run = 0; return; }
  const n = ++st.run;
  if (n % 5 === 0) cheer(n, persona(curTutor(), "cheer", { n }) || t(pick(["cheer1", "cheer2", "cheer3", "cheer4"]), { n }));
}
// the result's numbers run up from 0 while their boxes pop in; with reduced motion they already stand at the final value
function countStats(root) {
  if (calm()) return;
  $$(".sbox [data-to]", root).forEach((n, i) => {
    const to = +n.dataset.to, suf = n.dataset.suf, t0 = performance.now() + 450 + i * 120;
    n.textContent = 0 + suf;
    const tick = now => { const k = Math.min(1, Math.max(0, (now - t0) / 900)), e = 1 - Math.pow(1 - k, 3); n.textContent = Math.round(to * e) + suf; if (k < 1 && n.isConnected) requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
}

/* flashcards as tests: built once per card and kept, so a retry shows the same options */
const CARDTESTS = new Map();
function cardTestOf(it) {
  if (it._from) return null; // a question shown as a card (asformat.js) has no test of its own
  if (!CARDTESTS.has(it.id)) {
    const unitOf = new Map(C.units.flatMap((u, ui) => u.lessons.map(l => [l.id, ui])));
    const all = allLessons().flatMap(l => l.items.filter(x => x.type === "flashcard").map(x => ({ it: x, unit: unitOf.get(l.id) })));
    CARDTESTS.set(it.id, cardTest(it, unitOf.get(it._l), all));
  }
  return CARDTESTS.get(it.id);
}

/* flashcard */
function playCard(st, it) {
  const s = S.cards[it.id] || {};
  view().innerHTML = `${sessionTop(st)}<div class="flash"><div class="face" id="face"><div class="lbl"><span>${esc(LESSON[it._l]?.title || "")}</span><span>${s.reps ? t("cardRepeat") : t("cardNew")}</span></div>
    ${tipHtml(st, it)}<div class="q">${qHtml(it.front)}</div>
    <div class="a" id="ans" hidden><div class="md">${md(it.back)}</div>${it.explanation && it.explanation !== it.back ? `<div class="md pc-expl">${md(it.explanation)}</div>` : ""}${srcBlock(it)}</div>
    <div style="flex:1"></div></div></div>
    ${dock(`<div id="ctrl"><button class="btn blue block big" id="reveal">${t("showAns")}</button>${cardTestOf(it) && FMT.includes(cardTestOf(it).test.type) ? `<button class="btn-t tryme" id="tryMe">${t("tryMe")}</button>` : ""}</div>`)}`;
  const doGrade = g => {
    window.onkeydown = null;
    const ns = grade(it.id, g);
    st.answered++; if (g >= 2) { st.right++; sfx.right(); }
    streak(st, g >= 2);
    addXP(g >= 2 ? 5 : 2);
    st.queue.shift();
    if (ns.due <= Date.now() + 15 * 60e3) { st.queue.splice(Math.min(st.queue.length, 3), 0, it); st.total++; }
    step(st);
  };
  const reveal = () => {
    sfx.flip(); $("#ans").hidden = false; $("#face").classList.add("reveal");
    if (!$("#ans .pc-fnote")) $("#ans").insertAdjacentHTML("beforeend", takeNote(st, it));
    armSlides($("#ans"), false);
    // Two honest choices instead of Anki's four: students can't reliably tell "hard" from "good" from "easy",
    // and the choice itself costs attention. Knew it = normal spacing; didn't = comes back this round.
    $("#ctrl").innerHTML = `<div class="grades two">
      <button class="btn bad" data-g="0">${t("gNo")}<small>${t("gNoS")}</small></button>
      <button class="btn ok" data-g="2">${t("gYes")}<small>${t("gYesS")}</small></button></div>`;
    $$("[data-g]").forEach(b => b.onclick = () => doGrade(+b.dataset.g));
    window.onkeydown = e => { if (e.key === "1") doGrade(0); else if (e.key === "2") doGrade(2); };
  };
  $("#reveal").onclick = reveal;
  // "Test me": the same card as a question instead of a self-rating; its answer counts like any question's
  const tm = $("#tryMe"); if (tm) tm.onclick = () => { const x = cardTestOf(it).test; window.onkeydown = null; (x.type === "mc" ? playMc : playFill)(st, x); cheerSit(); topBind(st); };
  window.onkeydown = e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); reveal(); } };
}

/* multiple choice and true/false share the option screen */
// A tap is the answer, like Duolingo's picture and word choices: no CHECK step for a one-tap question (Marek, 2026-12-03).
// The CHECK button stays for answers that are built or typed (the word bank, typed gaps). Keys 1-6 answer too.
function optionScreen(st, it, { label, q, opts, isRight, rightHtml }) {
  view().innerHTML = `${sessionTop(st)}<div class="qcard">${tipHtml(st, it)}<div class="lbl">${esc(label)}</div><div class="q">${qHtml(q)}</div>${opts}</div>`;
  const btns = $$(".opt");
  let done = false;
  const pick = b => {
    if (done || b.disabled) return;
    done = true; window.onkeydown = null;
    const sel = b.dataset.v, ok = isRight(sel);
    btns.forEach(x => { x.disabled = true; if (isRight(x.dataset.v)) { x.classList.add("right"); if (ok) x.classList.add("nailed"); const k = $(".k", x); if (k) k.innerHTML = ic.check; } else if (x === b) x.classList.add("wrong"); });
    b.classList.add("picked");
    answered(st, it, ok, { answerHtml: ok ? "" : correctBox(rightHtml) });
  };
  btns.forEach(b => b.onclick = () => pick(b));
  window.onkeydown = e => {
    if (e.repeat) return;
    const i = ["1", "2", "3", "4", "5", "6"].indexOf(e.key);
    if (i >= 0 && btns[i]) { e.preventDefault(); pick(btns[i]); }
  };
}
function playMc(st, it) {
  const L = "ABCDEF";
  const order = it._order || (it._order = shuffle(it.options.map((_, i) => i)));
  optionScreen(st, it, {
    label: t("pick"), q: it.question,
    opts: `<div class="opts${it.options.some(o => String(o).length > 60) ? " long" : ""}">${order.map((oi, k) => `<button class="opt" data-v="${oi}"><span class="k">${L[k]}</span><span>${mdi(it.options[oi])}</span></button>`).join("")}</div>`,
    isRight: v => +v === it.correct, rightHtml: mdi(it.options[it.correct]),
  });
}
function playTf(st, it) {
  optionScreen(st, it, {
    label: t("tfQ"), q: it.statement,
    opts: `<div class="tf"><button class="opt" data-v="1"><span class="k">✓</span>${t("tfT")}</button><button class="opt" data-v="0"><span class="k">✗</span>${t("tfF")}</button></div>`,
    isRight: v => (v === "1") === !!it.answer, rightHtml: esc(it.answer ? t("tfT") : t("tfF")),
  });
}

/* fill the gap */
// Fill answers stay short (Marek, 2026-12-02: never more than 16 characters, so the AI check stays cheap). Exact match first, then a
// small typo, and only then the server's AI judge for an answer that says the same in other words (Anna: "false" for "useless").
const FILL_MAX = 16;
async function aiJudge(it, given) {
  if (!TOKEN || !navigator.onLine) return false;
  try {
    const r = await Promise.race([api("judge", { session: TOKEN, text: it.text, answers: it.answers, given }), new Promise(res => setTimeout(() => res({}), 12000))]);
    return r.ok === true;
  } catch (e) { return false; }
}
// A fill item may have one gap (answers = every accepted form of it) or several (answers = one per gap, in order; schema 2026-12-03).
const gapCount = it => it.text.split("___").length - 1;
const gapAnswers = it => gapCount(it) > 1 ? it.answers.slice(0, gapCount(it)).map(a => [a]) : [it.answers];
const fillSentence = (it, vals) => it.text.split("___").map((part, i) => mdi(part) + (i < vals.length ? `<b>${esc(vals[i])}</b>` : "")).join("");
const normW = x => String(x).trim().toLowerCase();
// Wrong chips for the bank: the item's own "wrong" words, then other gaps' answers from the same lesson and the course, then
// the lesson's wrong multiple-choice options. Short ones only, never a word that would also be right.
function fillWrong(it, n) {
  if (n <= 0) return [];
  const right = new Set(gapAnswers(it).flat().map(normW)), fills = l => l.filter(x => x.type === "fill" && x !== it).map(x => x.answers[0]);
  const lesson = LESSON[it._l]?.items || [], all = allLessons().flatMap(l => l.items || []);
  // the generator's own wrong words fit the sentence; borrowed ones must at least look like the answer (Marek, 2026-12-03: "roste, klesá, zůstává", not a noun in a verb's gap)
  const out = [], seen = new Set(right);
  const take = w => { const k = normW(w); if (!k || seen.has(k) || w.length > 28 || w.includes("___")) return; seen.add(k); out.push(w); };
  for (const w of it.wrong || []) { if (out.length >= n) return out; take(w); }
  const pool = [...fills(lesson), ...fills(all), ...lesson.filter(x => x.type === "mc").flatMap(x => x.options.filter((o, i) => i !== x.correct))];
  const ans = gapAnswers(it).map(g => g[0]);
  const fit = w => Math.min(...ans.map(a => {
    const x = normW(a), y = normW(w), wc = s => s.split(/\s+/).length;
    return (wc(x) === wc(y) ? 0 : 3) + (x.slice(-2) === y.slice(-2) ? 0 : x.slice(-1) === y.slice(-1) ? 1 : 2) + Math.abs(x.length - y.length) / 5 + ((a[0] === a[0].toUpperCase()) === (w[0] === w[0].toUpperCase()) ? 0 : 1);
  }));
  for (const w of shuffle(pool).sort((a, b) => fit(a) - fit(b))) { if (out.length >= n) break; take(w); }
  return out;
}
function playFill(st, it) {
  // typing needs the AI checker, so it stays for chapter tests and gold rounds; everywhere else the student places words (Marek, 2026-12-03)
  if (st.test != null || st.gold) return playFillTyped(st, it);
  const gaps = gapAnswers(it), k = gaps.length;
  // the first time only the needed words (and one wrong one when there's a single gap); after it was right once, or in practice, three more
  const extra = st.lesson && !S.q[it.id]?.ok ? (k === 1 ? 1 : 0) : 3;
  const words = shuffle([...gaps.map(g => g[0]), ...fillWrong(it, extra)]);
  const parts = it.text.split("___");
  view().innerHTML = `${sessionTop(st)}<div class="qcard">${tipHtml(st, it)}<div class="lbl">${t(k > 1 ? "fillQn" : "fillQ")}</div>
    <div class="pc-fill bank">${parts.map((part, i) => `<span>${qHtml(part)}</span>${i < k ? `<button class="gap" data-g="${i}" aria-label="${t("fillPh")}"></button>` : ""}`).join("")}</div>
    <div class="wbank">${words.map((w, i) => `<button class="wch" data-w="${i}"><span>${mdi(w)}</span></button>`).join("")}</div></div>
    ${dock(`<button class="btn block big off" id="qcheck">${t("check")}</button>`)}`;
  const put = Array(k).fill(null), gapsEl = $$(".pc-fill .gap"), chips = $$(".wbank .wch");
  let done = false;
  const sync = () => {
    gapsEl.forEach((g, i) => { g.innerHTML = put[i] == null ? "" : `<span>${mdi(words[put[i]])}</span>`; g.classList.toggle("full", put[i] != null); });
    chips.forEach((c, i) => c.classList.toggle("used", put.includes(i)));
    $("#qcheck").classList.toggle("off", put.includes(null));
  };
  chips.forEach((c, i) => c.onclick = () => {
    if (done || put.includes(i)) return;
    const g = put.indexOf(null); if (g < 0) return;
    put[g] = i; sfx.flip(); sync();
  });
  gapsEl.forEach((g, i) => g.onclick = () => { if (done || put[i] == null) return; put[i] = null; sfx.flip(); sync(); });
  const check = () => {
    if (done || put.includes(null)) return;
    done = true;
    const res = put.map((w, i) => gaps[i].map(normW).includes(normW(words[w])));
    gapsEl.forEach((g, i) => { g.classList.add(res[i] ? "right" : "wrong"); g.disabled = true; });
    chips.forEach(c => c.disabled = true);
    const ok = res.every(Boolean);
    answered(st, it, ok, { answerHtml: ok ? "" : correctBox(fillSentence(it, gaps.map(g => g[0]))) });
  };
  $("#qcheck").onclick = check;
  window.onkeydown = e => {
    if (e.repeat) return;
    if (e.key === "Enter") { e.preventDefault(); check(); return; }
    if (e.key === "Backspace") { const i = put.findLastIndex(x => x != null); if (i >= 0 && !done) { put[i] = null; sync(); } return; }
    const n = +e.key; if (n >= 1 && n <= chips.length) chips[n - 1].click();
  };
}
function playFillTyped(st, it) {
  const gaps = gapAnswers(it), k = gaps.length, parts = it.text.split("___");
  const max = Math.max(FILL_MAX, ...it.answers.map(a => a.length)); // never cut off a right answer the course itself gives
  view().innerHTML = `${sessionTop(st)}<div class="qcard">${tipHtml(st, it)}<div class="lbl">${t(k > 1 ? "fillQn" : "fillQ")}</div>
    <form id="ff" class="pc-fill">${parts.map((part, i) => `<span>${qHtml(part)}</span>${i < k ? `<input class="pc-gap" data-g="${i}" maxlength="${max}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="${i === k - 1 ? "done" : "next"}" placeholder="${t("fillPh")}" aria-label="${t("fillPh")}">` : ""}`).join("")}</form></div>
    ${dock(`<button class="btn block big off" id="qcheck">${t("check")}</button>`)}`;
  const ins = $$("#ff .pc-gap");
  const vals = () => ins.map(x => x.value.trim().slice(0, max));
  ins.forEach(x => x.oninput = () => $("#qcheck").classList.toggle("off", vals().some(v => !v)));
  let busy = false;
  const check = async () => {
    const given = vals();
    if (given.some(v => !v) || busy) return;
    busy = true; ins.forEach(x => x.disabled = true);
    const local = given.map((v, i) => fillMatch(v, gaps[i]));
    let ok = local.every(Boolean);
    if (!ok && k === 1) { // a single gap may say the same in other words: the server's AI judge decides
      const b = $("#qcheck"); if (b) { b.textContent = t("judging"); b.classList.add("off"); }
      ok = await aiJudge(it, given[0]);
      if (!ins[0].isConnected) return; // the student left the round while the AI was thinking
    }
    ins.forEach((x, i) => x.classList.add(...(ok || local[i] ? ["right"] : ["wrong"]), ...(local[i] === "close" ? ["near"] : [])));
    const exact = local.every(r => r === "exact"), near = local.every(Boolean) && !exact, want = gaps.map(g => g[0]).join(", ");
    // a near miss: yellow, "Close one — the exact answer is X"; the AI judge's yes (other words, same meaning): green with the exact word
    answered(st, it, ok, near ? { close: true, verdict: t("fillClose", { a: want }) } : ok && !exact ? { verdict: `${t("closeOk")} ${want}` } : { answerHtml: ok ? "" : correctBox(fillSentence(it, gaps.map(g => g[0]))) });
  };
  $("#qcheck").onclick = check;
  // Enter checks (the phone's return key too); with two gaps it first moves on to the next empty one
  $("#ff").onsubmit = e => { e.preventDefault(); check(); };
  ins.forEach((x, i) => x.onkeydown = e => {
    if (e.key !== "Enter" || e.isComposing) return;
    e.preventDefault();
    const empty = ins.find(y => !y.value.trim());
    if (empty && empty !== x) empty.focus(); else check();
  });
  ins[0].focus();
}

/* match pairs */
function playMatch(st, it) {
  const lefts = shuffle(it.pairs.map((p, i) => ({ i, s: p.left }))), rights = shuffle(it.pairs.map((p, i) => ({ i, s: p.right })));
  // One grid, row by row, so each left box lines up with the right box next to it.
  view().innerHTML = `${sessionTop(st)}<div class="qcard">${tipHtml(st, it)}<div class="lbl">${t("matchQ")}</div><div class="pc-match mx">
    ${lefts.map((x, r) => `<button class="opt ml" data-side="l" data-i="${x.i}">${mdi(x.s)}</button><button class="opt mr" data-side="r" data-i="${rights[r].i}">${mdi(rights[r].s)}</button>`).join("")}</div></div>`;
  let sel = null, mistakes = 0, left = it.pairs.length;
  $$(".pc-match .opt").forEach(b => b.onclick = () => {
    if (b.disabled) return;
    if (!sel || sel.dataset.side === b.dataset.side) {
      $$(".pc-match .opt").forEach(x => x.classList.remove("sel"));
      b.classList.add("sel"); sel = b; sfx.flip(); return;
    }
    if (sel.dataset.i === b.dataset.i) {
      [sel, b].forEach(x => { x.classList.remove("sel"); x.classList.add("right"); x.disabled = true; setTimeout(() => x.classList.add("gone"), 350); });
      sel = null; left--; sfx.flip();
      // a wrong pair shows red and the student keeps going until all match: then it counts as right (Marek, 2026-12-03)
      if (!left) answered(st, it, true);
    } else {
      mistakes++; sfx.wrong();
      const a = sel, c = b; [a, c].forEach(x => { x.classList.remove("sel"); x.classList.add("wrong"); });
      setTimeout(() => [a, c].forEach(x => x.classList.remove("wrong")), 500);
      sel = null;
    }
  });
}


/* end of a round */
function finish(st) {
  if (st.buf) { st.buf.forEach(f => f()); st.buf = null; } // an energy round's answers count now that it ended
  const l = st.lesson;
  const firstOfDay = !!l && !lessonFinishedOn(S, today()); // asked before this lesson's own record is written
  const pct = st.firstN ? Math.round(st.firstRight / st.firstN * 100) : st.answered ? Math.round(st.right / st.answered * 100) : 100;
  if (l && !l.items.length) reviewed(l.id);
  if (l) S.lessons[l.id] = { ts: Date.now(), best: Math.max(S.lessons[l.id]?.best || 0, lessonPct(l)) };
  if (st.test != null) { const k = "test:" + st.test; S.lessons[k] = { ts: Date.now(), best: Math.max(S.lessons[k]?.best || 0, pct / 100) }; }
  const won = st.gold && pct >= GOLD_AT;
  if (won) S.lessons["gold:" + st.gold.id] = { ts: Date.now(), best: pct / 100 };
  keepDone(); save(); SYNC.push(); pushWidget();
  appRemindPlan(remindPlan()); // today is studied now: no reminder today
  const more = l && !lessonDone(l);
  clearCheer();
  // The iPhone app asks about reminders once, after the first lesson finished all the way, never at launch (Apple 4.5.4).
  const askRemind = l && !more && !st.gold && appRemindSupported() && !store.get("remindAsked");
  if (askRemind) setTimeout(async () => { if (location.hash.includes("/lesson/") && !store.get("remindAsked") && await appRemindState() === "default") remindAsk(); }, 4500);
  // perfect / great / done: the headline, the stars and the size of the confetti all follow the score. A round with nothing answered gets no stars.
  const stars = !st.answered ? 0 : pct === 100 ? 3 : pct >= 80 ? 2 : 1;
  sfx.done(); if ((!st.gold || won) && tutorOf(curTutor()).idx >= 0) confetti(stars === 3 ? 34 : 22); // Penny brings her own (zoo.js pennyDone)
  noTabs();
  // A level just finished all the way: counts toward the App Store rating prompt (iPhone app only, after a good round).
  if (l && !more && !st.gold) levelFinished(SLUG + ":" + l.id, stars >= 2);
  // No automatic "what was confusing?" question after the first lesson any more (Marek, 2026-12-03); feedback stays in Settings.
  const what = t(st.test != null ? "testDone" : more ? "doneMore" : "doneTitle");
  const head = st.gold ? t(won ? "goldWon" : "goldMiss", { n: GOLD_AT }) : stars === 3 ? t("donePerfect") : stars === 2 ? t("doneGreat") : what;
  const sub = [st.gold || head === what ? "" : what, l || st.test != null || st.gold || st.endless ? st.title : ""].filter(Boolean).join(" · "); // what was finished still gets said when the headline praises instead
  // Three numbers (Marek, 2026-11-17): the whole course's test readiness now and how far this round moved it, how well
  // the round went, and how long it took. No XP: it isn't used for anything the student sees.
  const ready = readiness(), gain = ready - st.ready0;
  // A lesson takes a few minutes, so "0 min" said nothing: under an hour the time reads like a stopwatch, 2:05 (Marek, 2026-12-03).
  const clock = ms => { const sec = Math.max(1, Math.round(ms / 1000)); return sec < 3600 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}` : studyTime(ms); };
  // Two steps (Marek, 2026-12-03): first how the round went (just right and time), then on Continue the
  // readiness brain fills from where it was to where it is now, so the finish ties into the brain in the top bar. No stars.
  const boxes = [[t("correct"), pct, " %", "g"], [t("endTime"), clock(Date.now() - st.started), null, "b"]];
  // The free start is over (every open lesson finished, the rest locked, not bought): Continue goes to the store, naming
  // the next lesson, instead of back to a map with nothing left to open (Marek, 2026-11-17).
  const sell = l && !more && !st.gold && !ACCESS.paid && sells() && lockedCount() > 0 && openLessons().every(lessonDone);
  if (sell) TAPPED = allLessons().find(x => x.locked)?.id ?? null;
  // A new visitor plays the first lesson before making an account (Marek, 2026-11-27): after the reward, Continue asks for
  // the name and password; the course's home comes after that.
  const guest = isGuest();
  // The result is kept for the save screen (#/save, 2026-12-02), which plays it back with the plan before asking for the
  // email. Continue goes there; no sheet over the reward any more.
  if (guest && l) store.set("firstResult", { stars, pct, ready });
  // Penny celebrates on the map's pose engine (2026-12-06): a jump, her cap flies, confetti rains, a happy dance.
  const pennyCel = tutorOf(curTutor()).idx < 0;
  view().innerHTML = `<div class="done-screen cel"><div class="cel-art${pennyCel ? " cel-penny" : ""}">${pennyCel ? zooScene("pennyDone") : tutorArt(curTutor(), "jump", "happy")}</div><div class="title">${head}</div>${sub ? `<p class="sub">${esc(sub)}</p>` : ""}
    <div class="statboxes">${boxes.map(([h, v, suf, c, d]) => `<div class="sbox ${c}"><div class="h">${esc(h)}</div><div class="v"><span${suf == null ? "" : ` data-to="${v}" data-suf="${suf}"`}>${esc(v + (suf || ""))}</span>${d ? `<small class="gain${d < 0 ? " dn" : ""}">${d > 0 ? "+" : "−"}${Math.abs(d)}</small>` : ""}</div></div>`).join("")}</div></div>
    ${dock(`<button class="btn block big" id="endNext">${t("cont")}</button>`)}`;
  if (pennyCel && !matchMedia("(prefers-reduced-motion: reduce)").matches) zooPlay($(".cel-penny svg"));
  countStats(view());
  const next = guest ? "#/remind" : sell ? "#/unlock" : st.back;
  INVITE_NEXT = inviteDue({ S, today: today(), plain: !!l && !st.gold && st.test == null && !st.endless, firstOfDay, guest, toMap: next === "#/s/" + SLUG });
  // The brain step is a treat, not a routine (Marek, 2026-12-03): it shows when readiness has grown at least 10 points since
  // the brain was last shown (it fills from there), never twice in a row (one finish without it in between), and always
  // the first time readiness reaches 100 %. Otherwise Continue goes straight on.
  const ebKey = "eb:" + SLUG, eb = store.get(ebKey) || {}, base = eb.r ?? st.ready0;
  const showBrain = (ready >= 100 && base < 100) || (ready - base >= 10 && (eb.gap ?? 1) >= 1);
  store.set(ebKey, showBrain ? { r: ready, gap: 0 } : { r: eb.r ?? st.ready0, gap: (eb.gap ?? 1) + 1 });
  $("#endNext").onclick = () => showBrain ? endBrain(base, ready, next) : ctx.nav(next);
}

// Step two of the finish (Marek, 2026-12-03: "make it fun"): a full pink screen like Duolingo's streak screen. Sun rays turn
// behind a big brain that fills from before the round to now, bubbles rise, a giant number ticks up and pops on landing,
// a bar shows the way to 100 %, confetti at the end. The white button only shows once it has all played (like the streak screen).
// Neither finish screen shows the tab bar (or the side rail on a computer): Continue is the only way on (Marek, 2026-12-03).
function noTabs() { const n = $("#nav"); if (n) n.hidden = true; document.body.classList.remove("has-tabs"); }
function endBrain(from, to, href) {
  noTabs();
  // 100 % is the big one: the brain fills pink, then turns gold and the whole screen goes gold with it.
  const gold = to >= 100, gain = to - from, bubbles = Array.from({ length: 9 }, (_, i) => `<i style="--x:${8 + i * 10.5}%;--s:${6 + (i * 7) % 12}px;--t:${2.6 + (i % 4) * .7}s;--dl:${(i * .37) % 2.2}s"></i>`).join("");
  view().innerHTML = `<div class="done-screen end-brain"><div class="eb-bub" aria-hidden="true">${bubbles}</div>
    <div class="eb-stage"><i class="eb-rays" aria-hidden="true"></i><i class="eb-glow" aria-hidden="true"></i><div class="eb-art" style="--d0:${(Math.max(0, gain) * .49).toFixed(1)}px">${brainIcon(gold ? 99.9 : to, 190, true)}</div></div>
    <b class="eb-n" aria-label="${to} %"><span>${from}</span><small>%</small></b>
    ${gain ? `<span class="eb-gain">${gain > 0 ? "+" : "−"}${Math.abs(gain)} %</span>` : ""}
    <div class="title">${t("readinessTitle")}</div>
    <div class="eb-bar" style="--a:${from / 100};--b:${to / 100}" aria-hidden="true"><i></i>${[25, 50, 75].map(m => `<em style="--m:${m / 100}"${to >= m ? ' class="on"' : ""}></em>`).join("")}</div>
    <p class="sub">${esc(t(gold ? "endBrainGold" : gain > 0 ? "endBrainUp" : "endBrainSame"))}</p></div>
    ${dock(`<a class="btn block big eb-btn" href="${href}" id="endNext">${t("cont")}</a>`)}`;
  const n = $(".eb-n span"), box = $(".eb-n"); if (!n) return;
  const t0 = performance.now() + 300, dur = calm() ? 0 : 1300; let last = from;
  const tick = now => {
    if (!n.isConnected) return;
    const k = dur ? Math.min(1, Math.max(0, (now - t0) / dur)) : 1, e = 1 - Math.pow(1 - k, 3), v = Math.round(from + (to - from) * e);
    if (v !== last) { last = v; n.textContent = v; box.classList.remove("tk"); void box.offsetWidth; box.classList.add("tk"); }
    if (k < 1) requestAnimationFrame(tick);
    else {
      box.classList.remove("tk"); box.classList.add("land");
      if (gold) { const a = $(".eb-art"); if (a) a.innerHTML = brainIcon(100, 190); $(".end-brain")?.classList.add("gold"); sfx.done(); }
      // white and soft pink on the pink screen, white and pale gold on the gold one: two colours, never the rainbow
      if (gain > 0 && !calm()) confetti(gold ? 36 : 26, gold ? ["#FFFFFF", "#FFF1B8"] : ["#FFFFFF", "#FFD3DE"]);
      setTimeout(() => $(".eb-btn")?.classList.add("show"), calm() ? 0 : gold ? 1600 : 900);
    }
  };
  requestAnimationFrame(tick);
}

/* ---------- review ---------- */
function viewPractice() {
  const due = dueIds().length, mis = mistakeIds().length, seen = Object.keys(S.cards).length + Object.keys(S.q).length, mixN = Math.min(seen, ROUND);
  const go = kind => `#/s/${SLUG}/review/${kind}`;
  // Outlined rows (2px edge, title, subtitle, an illustration bleeding off the right edge), like a calm list rather than coloured blocks.
  // one grouped list (Apple HIG), a small icon on each row, the count of mistakes as a badge
  const row = (href, c, icon, title, sub, badge) => `<${href ? `a href="${href}"` : `div aria-disabled="true"`} class="srow dp-row prow2 ${c}${href ? "" : " off"}"><span class="pic">${icon}</span><div><b>${title}</b><small>${sub}</small></div>${badge ? `<span class="pbadge">${badge}</span>` : ""}${href ? CHEV : ""}</${href ? "a" : "div"}>`;
  // The hero offers the one best next step: due flashcards, else a quick quiz.
  const [heroHref, heroLabel] = due ? [go("due"), `${t("pracCards")} · ${due}`] : mixN ? [go("mix"), t("pracQuiz")] : ["", ""];
  view().innerHTML = framed("practice", `${tabTop("c-purple tt-prac", esc(t("pracTitle")), esc(t("pracBanner")), heroHref ? `<a class="hero-go" href="${heroHref}">${esc(heroLabel)}</a>` : "", tutorArt(curTutor()))}<div class="pg prac">
    <h2 class="sec">${t("pracAll")}</h2>
    <div class="sgrp">
      ${row(due ? go("due") : "", "c-purple", HUB.cards, t("pracCards"), due ? pl("due", due) : t("pracCardsNone"))}
      ${row(mixN ? go("mix") : "", "c-blue", HUB.bolt, t("pracQuiz"), mixN ? pl("quizQs", mixN) : t("pracEmpty"))}
      ${row(mis ? go("mistakes") : "", "c-red", HUB.target, t("pracMistakes"), mis ? t("pracMistakesSub") : t("pracNoMistakes"), mis || "")}
    </div></div>`);
  bindTopbar();
}
// Chunky round icons for the practice tiles (white on the tile colour, like Penny's).
const HI = p => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${p}</svg>`;
const HUB = {
  cards: HI('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 4.5H6.5a2 2 0 0 0-2 2V16"/>'),
  bolt: HI('<path d="M13 2.5 5 13.5h6l-1 8 8-11h-6z"/>'),
  target: HI('<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1" fill="currentColor"/>'),
  book: HI('<path d="M4 5.5A2 2 0 0 1 6 3.5h5v16H6a2 2 0 0 0-2 2zM20 5.5a2 2 0 0 0-2-2h-5v16h5a2 2 0 0 1 2 2z"/>'),
};

/* ---------- the top of a tab (Practice, Notes, Profile): one full-width coloured band, like Duolingo's tabs ----------
   (Marek, 2026-12-05: "a bit more consistent through my app"). Title, one line, an optional action, the tutor on the right.
   The readiness / days top bar stays on the map only. */
const tabTop = (cls, title, sub, extra, art) => `<section class="ttop ${cls}"><div class="t"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ""}${extra || ""}</div><div class="art">${art}</div><i class="d1"></i><i class="d2"></i><i class="d3"></i></section>`;

/* ---------- profile ---------- */
function viewProfile() {
  const ls = allLessons(), done = ls.filter(lessonDone).length, left = daysToExam(), r = readiness();
  const name = store.get("name", "") || t("student"), tu = curTutor(), today = todayCard();
  const tutorLine = lang() === "cs" ? tutorWith(tu) : t("withTutor", { name: tutorOf(tu).name });
  // Settings-style rows (Apple HIG: grouped lists, colour sparingly), not four tinted tiles
  const ov = (icon, label, v, to) => to ? `<a class="srow" href="#/s/${SLUG}/${to}">${icon}<b>${esc(label)}</b><span class="sv">${esc(v)}</span>${CHEV}</a>` : `<div class="srow static">${icon}<b>${esc(label)}</b><span class="sv">${esc(v)}</span></div>`;
  view().innerHTML = framed("progress", `<div class="prof">${tabTop("c-teal tt-prof", esc(name), `${esc(C.meta.subject || C.meta.title || "")} · ${esc(tutorLine)}`, "", tutorArt(tu))}
    <div class="pg">${today ? `<div class="today-m">${today}</div>` : ""}<h2 class="grp">${t("profOverview")}</h2><div class="sgrp pov">
      ${ov(brainIcon(r, 30), t("readinessTitle"), r + " %", "ready")}${ov(calIcon(), t("exam"), left == null ? "–" : daysTxt(Math.max(0, left)), left == null ? "" : "exam")}
      ${ov(doneIcon, t("profLevels"), `${done}/${ls.length}`)}${ov(timeIcon, t("profTime"), studyTime(totalMs()))}</div>
    <h2 class="grp">${t("profChapters")}</h2><div class="sgrp">${chapRows(ui => { const its = C.units[ui].lessons.flatMap(l => l.items); return its.length ? Math.round(its.filter(mastered).length / its.length * 100) : 0; })}</div></div></div>`);
  bindTopbar();
}

/* ---------- readiness and countdown: full pages (on a phone the top bar opens these; Marek, 2026-12-01) ----------
   v3, after Marek found v2 crowded: built only from Apple's HIG. Colour sparingly (the accent only on the one prominent button
   and today's bar), one summary sentence under the picture (Weather), one prominent full-width button with a verb, grouped
   lists with short rows and a footer, a small 7-day bar chart without grid or numbers, today highlighted. */
const dpHead = title => `<header class="set-h"><a class="set-x" href="#/s/${SLUG}" aria-label="${t("close")}">${CLOSE}</a><h1>${esc(title)}</h1><span></span></header>`;
// the one thing to do next, named: due cards first, then the next unfinished level, else a mixed quiz
function nextTask() {
  if (dueIds().length) return [`#/s/${SLUG}/review/due`, t("taskCards")];
  const l = openLessons().find(l => !lessonDone(l));
  if (l) return [`#/s/${SLUG}/lesson/${encodeURIComponent(l.id)}`, t("taskLearn", { name: l.title })];
  return [`#/s/${SLUG}/review/mix`, t("taskMix")];
}
// a chapter as a list row: a small brain filled to the chapter's readiness, its name, how much is learned, the percent
const chapRows = pct => C.units.map((u, ui) => {
  const ci = u.lessons.flatMap(l => l.items), m = ci.filter(mastered).length, p = pct(ui);
  return `<div class="srow static dp-row">${brainIcon(p, 34)}<div><b>${esc(u.title)}</b><small>${esc(m ? t("rdChLine", { x: m, y: ci.length }) : t("rdNotStarted"))}</small></div><span class="sv">${p}%</span></div>`;
}).join("");
// v5 (2026-12-02, from Marek's Duolingo screenshots): built like Duolingo's streak page. A full-width coloured top (the header
// takes the colour too) with a big outlined white number and its label on the left, the art in a soft ring on the right,
// and a dark callout card under it. Then the button and the details.
const dpTop = (num, label, sub, art, call, note = "") => `<section class="dpx"><div class="dph"><div class="dph-t">${num}<span>${label}</span>${sub ? `<p>${sub}</p>` : ""}${note ? `<small class="dph-skip">${note}</small>` : ""}</div><div class="dph-art">${art}</div></div>
  <div class="dp-call">${call}</div></section>`;
// milestones like Duolingo's streak goal: four brains filled to 25 / 50 / 75 / 100 %, a bar fills between them up to now
const milestones = r => `<div class="sgrp dp-ms"><div class="ms-track"><i style="--f:${Math.max(0, Math.min(1, (r - 25) / 75)).toFixed(3)}"></i></div>
  ${[25, 50, 75, 100].map(m => `<div class="ms${r >= m ? " on" : ""}">${brainIcon(m, 44)}<small>${m}%</small></div>`).join("")}</div>`;
// Every level done but readiness under 100 (Anna, 2026-12-06: "all my chapters are done … I don't understand how to get 100 %"):
// one line on what raises it (first-try answers count, gold adds the last 10 %) and one button for the next step: her
// mistakes if she has any, else gold on the weakest level that isn't gold yet.
function rdHow(r) {
  const ls = openLessons();
  if (r >= 100 || !ls.length || !ls.every(lessonDone)) return "";
  const weak = ls.filter(l => l.items.length && !S.lessons["gold:" + l.id]).sort((a, b) => lessonWorth(a) - lessonWorth(b))[0];
  const go = mistakeIds().length ? [`#/s/${SLUG}/review/mistakes`, HUB.cards, t("pracMistakes"), ""] : weak ? [`#/s/${SLUG}/gold/${encodeURIComponent(weak.id)}`, HUB.target, t("goldGo"), weak.title] : [`#/s/${SLUG}/review/mix`, HUB.bolt, t("taskMix"), ""];
  // with no mistakes left (a retry clears them) the line names only gold, not "fix your mistakes" (Anna, 2026-12-06)
  // a calm row like the rest of the page, not a big accent button (Marek, 2026-12-06: "the purple button feels odd"):
  // what to do in bold, the level under it in grey, a chevron
  return `<div class="rd-how"><p>${esc(t(mistakeIds().length ? "rdHow" : "rdHowGold"))}</p><div class="sgrp"><a class="srow dp-row rd-go" id="rdGo" href="${go[0]}"><i class="rd-ic">${go[1]}</i><div><b>${esc(go[2])}</b>${go[3] ? `<small>${esc(go[3])}</small>` : ""}</div>${CHEV}</a></div></div>`;
}
// Where readiness goes without practice (Marek, 2026-12-06: "a graph of how readiness goes down if you don't study … a smooth
// drop-off, straighter the more the student practised"). readiness(at) for every day from now to the exam (2 weeks when there
// is no exam date or it has passed, 2 months at most), drawn as one smooth line: decay.js makes well-practised levels fade
// slower, so the line flattens by itself as the student practises over more days. A finger or pointer on it shows that day.
function fadeCurve(r) {
  if (r <= 0) return "";
  const left = daysToExam(), span = left != null && left >= 2 ? Math.min(60, left) : 14, toExam = left != null && left >= 2 && left <= 60;
  const now = Date.now(), N = span * 4, pts = Array.from({ length: N + 1 }, (_, i) => i ? readiness(now + i / N * span * DAY, true) : r);
  const W = 340, H = 150, L = 34, R = 12, T = 12, B = 26, x = i => L + i / N * (W - L - R), y = v => T + (1 - v / 100) * (H - T - B);
  // Catmull-Rom through the samples as cubic Béziers: a smooth curve, no corners between days
  const P = pts.map((v, i) => [x(i), y(v)]);
  let d = `M${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < P.length - 1; i++) {
    const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], e = P[Math.min(P.length - 1, i + 2)];
    d += `C${(b[0] + (c[0] - a[0]) / 6).toFixed(1)} ${(b[1] + (c[1] - a[1]) / 6).toFixed(1)} ${(c[0] - (e[0] - b[0]) / 6).toFixed(1)} ${(c[1] - (e[1] - b[1]) / 6).toFixed(1)} ${c[0].toFixed(1)} ${c[1].toFixed(1)}`;
  }
  const area = `${d}L${x(N)} ${y(0)}L${x(0)} ${y(0)}Z`, end = Math.round(pts[N]), endIso = addDays(today(), span);
  const grid = [0, 50, 100].map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" class="fc-g"/><text x="${L - 8}" y="${y(v) + 4}" class="fc-t" text-anchor="end">${v}%</text>`).join("");
  return `<h2 class="grp">${esc(t("rdCurve"))}</h2><div class="sgrp fc" data-span="${span}" data-pts="${pts.map(v => Math.round(v * 10) / 10).join(",")}">
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(t("rdCurveAria", { a: r, b: end, d: fmtDayShort(endIso) }))}">
      <defs><linearGradient id="fcFill" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="var(--brain)" stop-opacity=".22"/><stop offset="1" stop-color="var(--brain)" stop-opacity="0"/></linearGradient></defs>
      ${grid}<path d="${area}" fill="url(#fcFill)"/><path d="${d}" class="fc-l"/>
      <circle cx="${x(0)}" cy="${y(pts[0])}" r="5" class="fc-d"/><circle cx="${x(N)}" cy="${y(end)}" r="4" class="fc-d fc-e"/>
      <text x="${x(N)}" y="${Math.max(T + 10, y(end) - 10)}" class="fc-v" text-anchor="end">${end}%</text>
      <text x="${L}" y="${H - 6}" class="fc-t">${esc(t("legToday"))}</text>
      <text x="${W - R}" y="${H - 6}" class="fc-t" text-anchor="end">${esc(toExam ? `${t("exam")} · ${fmtDayShort(endIso)}` : fmtDayShort(endIso))}</text>
      <g class="fc-hv" style="display:none"><line class="fc-x" y1="${T}" y2="${y(0)}"/><circle r="5" class="fc-d"/></g>
    </svg><div class="fc-tip" hidden></div></div>
    <p class="dp-foot fc-note">${esc(t("rdCurveNote"))}</p>`;
}
function bindFadeCurve() {
  const box = $(".fc"); if (!box) return;
  const svg = $("svg", box), hv = $(".fc-hv", box), tip = $(".fc-tip", box), pts = box.dataset.pts.split(",").map(Number), span = +box.dataset.span;
  const N = pts.length - 1, W = 340, H = 150, L = 34, R = 12, T = 12, B = 26, y = v => T + (1 - v / 100) * (H - T - B);
  const show = ev => {
    const b = svg.getBoundingClientRect(), vx = (ev.clientX - b.left) / b.width * W, i = Math.round(Math.max(0, Math.min(1, (vx - L) / (W - L - R))) * N);
    const cx = L + i / N * (W - L - R), day = Math.round(i / N * span);
    $(".fc-x", hv).setAttribute("x1", cx); $(".fc-x", hv).setAttribute("x2", cx);
    $("circle", hv).setAttribute("cx", cx); $("circle", hv).setAttribute("cy", y(pts[i])); hv.style.display = "";
    tip.textContent = `${day ? fmtDayShort(addDays(today(), day)) : t("legToday")} · ${Math.round(pts[i])}%`; tip.hidden = false;
    tip.style.left = `${Math.max(0, Math.min(b.width - tip.offsetWidth, cx / W * b.width - tip.offsetWidth / 2))}px`;
  };
  const hide = () => { hv.style.display = "none"; tip.hidden = true; }; // an SVG <g> has no hidden
  svg.addEventListener("pointerdown", show); svg.addEventListener("pointermove", show);
  // a finger lifting also "leaves": on a phone the day stays shown until the next touch; a mouse hides it on leaving
  svg.addEventListener("pointerleave", ev => { if (ev.pointerType === "mouse") hide(); }); svg.addEventListener("pointercancel", hide);
}
function viewReady() {
  const r = readiness(), ls = allLessons(), done = ls.filter(lessonDone).length, now = Date.now();
  const started = ls.filter(l => lessonPct(l) > 0 && lastReview(l)), age = l => (now - lastReview(l)) / DAY;
  // one sentence: the level losing the most to time (its name stands out), else what's left to learn, else all fresh
  const stale = started.filter(l => age(l) >= 4).sort((a, b) => lessonPct(b) * age(b) - lessonPct(a) * age(a))[0];
  const why = !started.length ? esc(t("rdWhyNone")) : stale ? esc(t("rdWhyFade", { name: "\u0001", days: daysTxt(Math.floor(age(stale))) })).replace("\u0001", `<b>${esc(stale.title)}</b>`)
    : done < ls.length ? esc(t("rdWhyLevels", { x: done, y: ls.length })) : esc(t("rdWhyFresh"));
  const sk = skippedChapters(), skip = sk.length ? esc(t(sk.length > 1 ? "rdSkip" : "rdSkip1", { r: chRange(sk) })) : "";
  view().innerHTML = `<div class="set dp tint tint-ready${r >= 100 ? " tint-gold" : ""}">${dpHead(t("readinessTitle"))}
    ${dpTop(`<b class="dph-n${r >= 100 ? " w3" : ""}" data-to="${r}">0%</b>`, t("rdLabel"), esc(t("tgSub", { g: target() })), brainIcon(r, 116, true), `${brainIcon(r, 40)}<p>${why}</p>`, skip)}
    ${rdHow(r)}
    ${fadeCurve(r)}
    ${r >= 100 ? "" : `<h2 class="grp">${t("rdGoals")}</h2>${milestones(r)}`}
    <h2 class="grp">${t("profChapters")}</h2><div class="sgrp">${chapRows(chapterReady)}</div>
    <p class="dp-foot">${t("popReadySub")}</p></div>`;
  countUp(view(), ".dph-n");
  bindFadeCurve();
  dpScroll();
}
// the exam day as a tear-off calendar page: the month on the red band, the day under it
const examPage = iso => {
  const d = new Date(iso + "T12:00"); let m = "";
  try { m = d.toLocaleDateString(lang(), { month: "short" }).replace(".", ""); } catch (e) { }
  return `<div class="cal" aria-hidden="true"><i class="tr-ring"></i><i class="tr-ring r2"></i><div class="tr-pg"><small class="tr-m">${esc(m)}</small><b>${d.getDate()}</b></div></div>`;
};
// A month like Duolingo's streak calendar: a run of study days is one soft pink band whose last day is a solid pink circle,
// today has a ring, the exam day carries a gold flag. Above it the month with arrows and two tiles: days studied, time.
let CALM = null;
const ymOf = iso => iso.slice(0, 7);
const ymAdd = (ym, k) => { const [y, m] = ym.split("-").map(Number), d = new Date(y, m - 1 + k, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`; };
const CHK = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="var(--brain)"/><path d="M7 12.4l3.2 3.2L17 8.8" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function monthCal(ym) {
  const [Y, M] = ym.split("-").map(Number), n = new Date(Y, M, 0).getDate(), lead = (new Date(Y, M - 1, 1).getDay() + 6) % 7;
  const now = today(), ex = examDate(), on = iso => S.xp[iso] > 0;
  let name = ym; try { name = new Date(Y, M - 1, 15).toLocaleDateString(lang(), { month: "long", year: "numeric" }); } catch (e) { }
  const heads = [...Array(7)].map((_, i) => `<small>${esc(wd(addDays("2024-01-01", i)))}</small>`).join(""); // 2024-01-01 was a Monday
  let cells = "", count = 0, ms = 0;
  for (let k = 1; k <= n; k++) {
    const iso = `${ym}-${String(k).padStart(2, "0")}`, col = (lead + k - 1) % 7, cls = ["mc-d"], prev = addDays(iso, -1), next = addDays(iso, 1);
    if (on(iso)) {
      count++; ms += S.done[iso]?.ms || 0; cls.push("on");
      if (!on(prev)) cls.push("st");                           // the run's real first day: solid
      if (!on(next) || next > now) cls.push("hd");            // the run's real last day: solid
      if (!(col > 0 && k > 1 && on(prev))) cls.push("rs");    // the band's left cap (a new week row or month too)
      if (!(col < 6 && k < n && on(next))) cls.push("re");    // the band's right cap
    }
    if (iso === ex) cls.push("ex");
    if (iso === now) cls.push("now");
    if (iso > now) cls.push("fut");
    if (ex && iso > ex) cls.push("after");
    cells += `<i class="${cls.join(" ")}"${k === 1 ? ` style="grid-column-start:${lead + 1}"` : ""}><span>${k}</span></i>`;
  }
  const lo = ymOf([Object.keys(S.xp).filter(d => S.xp[d] > 0).sort()[0] || now, now].sort()[0]), hi = ymOf([ex || now, now].sort()[1]);
  return `<div class="mc-h"><h2>${esc(name)}</h2><button class="mc-a" id="mcPrev" aria-label="‹"${ym <= lo ? " disabled" : ""}>${BACKCH}</button><button class="mc-a nx" id="mcNext" aria-label="›"${ym >= hi ? " disabled" : ""}>${BACKCH}</button></div>
    <div class="mc-tiles"><div class="sgrp mc-tile">${CHK}<div><b>${count}</b><small>${t("exDays")}</small></div></div><div class="sgrp mc-tile">${timeIcon}<div><b>${esc(studyTime(ms))}</b><small>${t("exTime")}</small></div></div></div>
    <div class="sgrp dp-month"><div class="mc">${heads}${cells}</div>
      <div class="mc-leg"><span><i></i>${t("legStudy")}</span><span><i class="now"></i>${t("legToday")}</span>${ex ? `<span><i class="ex"></i>${t("legExam")}</span>` : ""}</div></div>`;
}
const BACKCH = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>`;
function wireMonth() {
  const box = $("#dpMonth"); if (!box) return;
  box.innerHTML = monthCal(CALM);
  $("#mcPrev").onclick = () => { CALM = ymAdd(CALM, -1); wireMonth(); };
  $("#mcNext").onclick = () => { CALM = ymAdd(CALM, 1); wireMonth(); };
}
// The grade the student is aiming for, as a readiness percent (Marek, 2026-12-03: "people want some percentage of readiness",
// not a daily minutes goal). Kept on the device and in the synced progress; reminders come more often while below it.
// Marek, 2026-12-06: a slider from 70 to 100 % in steps of 5 (it was four buttons), with no note under it. Later the same
// day: the thumb moves freely under the finger and glides to the nearest 5 % when let go; the number shows that 5 % all along.
const TG_MIN = 70, TG_MAX = 100, TG_STEP = 5;
const target = () => +S.target || +store.get("target." + SLUG, 0) || 80;
// the word under the number: the band it falls in (75 → "Pass", 85 → "Good", 95 → "Great", 100 → "Top")
const tgWord = g => t("tg" + Math.min(100, Math.floor(g / 10) * 10));
function targetCall(r, g) {
  const f = Math.min(1, r / 100).toFixed(3);
  return `${brainIcon(r, 40)}<div class="tg"><p>${r >= g ? esc(t("tgMet", { g })) : esc(t("tgCall", { r, g }))}</p><div class="tg-bar" style="--f:${f};--g:${g / 100}"><i></i><b></b></div></div>`;
}
function targetSheet(after = viewExam) {
  const cur = Math.max(TG_MIN, Math.min(TG_MAX, Math.round(target() / TG_STEP) * TG_STEP));
  const s = sheet(`<h2 class="sh-h" id="tgH">${esc(t("tgTitle"))}</h2>
    <div class="tg-sl"><b id="tgN">${cur} %</b><small id="tgW">${esc(tgWord(cur))}</small>
    <input type="range" id="tgR" min="${TG_MIN}" max="${TG_MAX}" step="any" value="${cur}" aria-labelledby="tgH" aria-valuetext="${cur} %"></div>
    <button class="btn-p" id="tgOk">${esc(t("done"))}</button>`);
  const r = $("#tgR"), snap = v => Math.max(TG_MIN, Math.min(TG_MAX, Math.round(v / TG_STEP) * TG_STEP));
  let shown = cur, glide = 0;
  const paint = () => {
    const g = snap(+r.value); r.style.setProperty("--p", (+r.value - TG_MIN) / (TG_MAX - TG_MIN));
    if (g !== shown) { shown = g; $("#tgN").textContent = `${g} %`; $("#tgW").textContent = tgWord(g); r.setAttribute("aria-valuetext", `${g} %`); haptic("select"); }
  };
  // let go: ease the thumb to the nearest 5 % (~220 ms, ease-out)
  const settle = () => {
    cancelAnimationFrame(glide);
    const from = +r.value, to = snap(from), t0 = performance.now();
    if (Math.abs(to - from) < .01) { r.value = to; return paint(); }
    const step = now => { const k = Math.min(1, (now - t0) / 220), e = 1 - Math.pow(1 - k, 3); r.value = from + (to - from) * e; paint(); if (k < 1) glide = requestAnimationFrame(step); };
    glide = requestAnimationFrame(step);
  };
  paint();
  r.oninput = () => { cancelAnimationFrame(glide); paint(); };
  r.addEventListener("change", settle); r.addEventListener("pointerup", settle); r.addEventListener("touchend", settle);
  // keys move a whole 5 % (with step="any" the browser would nudge it by a hair)
  r.onkeydown = e => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (!d && e.key !== "Home" && e.key !== "End") return;
    e.preventDefault(); r.value = e.key === "Home" ? TG_MIN : e.key === "End" ? TG_MAX : snap(snap(+r.value) + d * TG_STEP); paint();
  };
  $("#tgOk").onclick = () => {
    const g = snap(+r.value);
    // targetAt: the newest pick wins across devices (merge.js), whatever either device answered since
    if (g !== target() || S.target == null) { S.target = g; S.targetAt = Date.now(); store.set("target." + SLUG, g); save(); SYNC.push(); appRemindPlan(remindPlan()); }
    s.close(); after();
  };
}
function viewExam() {
  const ex = examDate(); if (!ex) return ctx.nav(`#/s/${SLUG}/progress`);
  const left = Math.max(0, daysToExam()), now = today(), r = readiness(), g = target();
  // the big number alone, its unit word under it ("18" / "days to the test"), like Duolingo's "30 / day streak!"
  const dt = daysTxt(left), unit = dt.includes(String(left)) ? dt.replace(String(left), "").trim() : dt;
  CALM = ymOf(now);
  view().innerHTML = `<div class="set dp tint tint-exam">${dpHead(t("exam"))}
    ${dpTop(left ? `<b class="dph-n ex-n" data-to="${left}">${left}</b>` : `<b class="dph-n sm">${esc(t("exDay0"))}</b>`, left ? `${esc(unit)} ${t("toExam")}` : "", dayFit(ex), examPage(ex), targetCall(r, g))}
    <div id="dpMonth"></div>
    <div class="sgrp dp-set"><div class="srow static"><b>${t("exStreak")}</b><span class="sv">${esc(daysTxt(studyStreak()))}</span></div>
      <button class="srow" id="dpGoal"><b>${t("tgRow")}</b><span class="sv">${g} %</span>${CHEV}</button>
      <button class="srow" id="dpDate"><b>${t("setDate")}</b><span class="sv">${dayFit(ex)}</span>${CHEV}</button></div></div>`;
  wireMonth();
  dpScroll();
  $("#dpDate").onclick = () => dateSheet(viewExam);
  $("#dpGoal").onclick = () => targetSheet(viewExam);
  if (left) countDown(view(), ".ex-n");
}

/* ---------- settings: full screen, closes with X ---------- */
function viewSettings() {
  const th = store.get("theme", "auto"), snd = store.get("sound", true), email = store.get("email", "");
  const row = (k, icon, label, value = "", { chev = true, cls = "" } = {}) => `<button class="srow ${cls}" data-s="${k}">${setIcon(icon)}<b>${label}</b><span class="sv">${value}</span>${chev ? CHEV : ""}</button>`;
  view().innerHTML = `<div class="set"><header class="set-h"><a class="set-x" href="#/s/${SLUG}" aria-label="${t("close")}">${CLOSE}</a><h1>${t("settings")}</h1><span></span></header>
    <h2 class="grp">${t("grpLearn")}</h2><div class="sgrp">
      ${row("date", "date", t("setDate"), examDate() ? dayFit(examDate()) : "")}
      ${row("goal", "goal", t("tgRow"), `${target()} %`)}
      ${row("formats", "formats", t("setFormats"), esc(allOn(FMT) ? t("fmtAll") : t("fmtSome", { n: cleanFormats(FMT).length })))}
      <button class="srow" data-s="tutor"><span class="s-ic stut">${tutorArt(curTutor())}</span><b>${t("setTutor")}</b><span class="sv">${esc(tutorOf(curTutor()).name)}</span>${CHEV}</button>
      ${isApp() && !appRemindSupported() ? "" : row("remind", "bell", t("setRemind"), `<span id="remindV"></span>`)}
      <button class="srow" data-s="clook">${courseSq(SLUG, courseTitle(), "s-ic")}<b>${t("setCourseLook")}</b><span class="sv"></span>${CHEV}</button>
      ${(C.meta.sourceFiles || []).length ? `<button class="srow" data-s="mat"><span class="s-ic">${MAT_IC}</span><b>${t("matTitle")}</b><span class="sv">${(C.meta.sourceFiles || []).length}</span>${CHEV}</button>` : ""}
      ${C.meta.voice ? row("voice", "voice", t("setVoice")) : ""}</div>
    <h2 class="grp">${t("grpApp")}</h2><div class="sgrp">
      ${row("lang", "lang", t("setLang"), esc(langName(lang())))}
      <label class="srow">${setIcon("sound")}<b>${t("setSound")}</b><span class="sv"></span><input type="checkbox" class="sw" id="sndSw" ${snd ? "checked" : ""} role="switch"></label>
      ${canHaptic() ? `<label class="srow">${setIcon("haptics")}<b>${t("setHaptics")}</b><span class="sv"></span><input type="checkbox" class="sw" id="hapSw" ${store.get("haptics", true) !== false ? "checked" : ""} role="switch"></label>` : ""}
      ${row("look", "look", t("setLook"), t({ auto: "lookAuto", light: "lookLight", dark: "lookDark" }[th] || "lookAuto"))}</div>
    <h2 class="grp">${t("grpAccount")}</h2><div class="sgrp">
      ${row("email", "mail", t("setEmail"), esc(email), { chev: false, cls: "static" })}
      ${row("pay", "pay", t("setSubjects"), "")}
      <div id="proRow"></div>
      ${isApp() ? `<div id="iapRow"></div>` : ""}
      ${row("out", "out", t("setLogout"), "", { chev: false, cls: "muted" })}</div>
    <p class="set-foot"><a href="#/terms">${t("footTerms")}</a> · <a href="#/privacy">${t("footPrivacy")}</a> · <a href="#" id="contact">${t("footContact")}</a></p>
    <p class="set-foot"><a href="#" id="delAcc" class="del">${t("setDelete")}</a></p></div>`;
  $("#sndSw").onchange = e => { store.set("sound", e.target.checked); if (e.target.checked) sfx.right?.(); };
  if ($("#hapSw")) $("#hapSw").onchange = e => { store.set("haptics", e.target.checked); if (e.target.checked) haptic("select"); };
  $("#contact").onclick = e => { e.preventDefault(); contactUs(); };
  $("#delAcc").onclick = e => { e.preventDefault(); deleteSheet(); };
  const H = {
    date: dateSheet, goal: () => targetSheet(viewSettings), // the readiness % goal, not minutes (Marek, 2026-12-05)
    tutor: tutorSheet, look: lookSheet, pay: paySheet, clook: courseLookSheet, formats: formatsSheet,
    remind: remindSheet,
    voice: () => ctx.nav(`#/s/${SLUG}/voice`),
    mat: () => ctx.nav(`#/s/${SLUG}/materials`),
    lang: () => langSheet(l => { if (l === "cs" || l === "en") api("update_student", { session: TOKEN, lang: courseLang() }).catch(() => { }); viewSettings(); }),
    out: logOut,
  };
  $$("[data-s]").forEach(b => b.onclick = () => H[b.dataset.s]?.());
  remindShow();
  // Restore purchases (Apple 3.1.1): in the app whenever the App Store sells here.
  if (isApp()) iapAvailable().then(ok => {
    const el = $("#iapRow"); if (!el) return;
    el.outerHTML = row("restore", "pay", t("iapRestore"), "", { chev: false });
    $('[data-s="restore"]').onclick = restoreTap;
  });
  api("account", { session: TOKEN }).then(a => {
    const el = $("#proRow"); if (!el) return;
    const sv = $('[data-s="pay"] .sv'); if (sv) sv.textContent = String(a.courses.length || 1);
    // The plan row is always there for an account, so upgrading is one tap from Settings even before the first purchase.
    if (!a.account) return;
    const p = a.pro?.active ? a.pro : null;
    el.outerHTML = row("pro", "pay", t("setPro"), p ? esc(`${p.plan.toUpperCase()} · ${proLine(p)}`) : `<span class="soon">${esc(t("planGet"))}</span>`);
    $('[data-s="pro"]').onclick = () => p ? proSheet(p) : ctx.nav("#/unlock");
  }).catch(() => { });
}
// Prices of the plans, from the same store.config.json the store reads. $ for USD, Kč for CZK.
let plansP = null;
const plans = () => plansP ||= fetch("store.config.json").then(r => r.json()).then(c => c.plans || []).catch(() => { plansP = null; return []; });
// interval: "month" or "year" (pricing of 2026-12-03: plan.price = { month: { czk, usd }, year: { czk, usd } }). div: a share of the
// price (12: a yearly price per month, 999 → 83 Kč). USD prices not known yet (null) show in Kč, which is what Stripe then bills.
export const money = (plan, cur, interval = "month", div = 1) => {
  if (!plan) return "";
  const p = plan.price?.[interval] || plan.price?.month || plan.price || {};
  return cur === "usd" && p.usd != null ? `$${(Number(p.usd) / div).toFixed(2)}` : `${Math.round(Number(p.czk ?? 0) / div).toLocaleString("cs")} Kč`; // 2 490 Kč, with a no-break space
};
const proDate = p => p.until ? fmtDay(new Date(Date.parse(p.until) - 86400e3).toISOString().slice(0, 10)) : ""; // pro_until carries a day of grace
const proLine = p => !p.active ? t("proOff") : p.forever ? t("giftForever") : p.cancelAtEnd ? t("proEnds", { date: proDate(p) }) : p.next ? t("planNext", { date: proDate(p) }) : t("proRenews", { date: proDate(p) });
// The plan: slides used this month, a switch up or down, and cancel. Cancelling MAX offers PRO first (one tap, never in the way).
async function proSheet(p) {
  const all = await plans(), of = id => all.find(x => x.id === id), name = of(p.plan)?.name?.["en"] || p.plan.toUpperCase();
  const price = id => { const i = p.interval === "week" && !of(id)?.price?.week ? "month" : p.interval; return `${money(of(id), p.currency, i)} / ${t(i === "year" ? "stYearShort" : i === "week" ? "stWeekShort" : "stMonthShort")}`; }; // Max has no week: a weekly Plus moves to Max monthly
  const pct = p.slides ? Math.min(100, Math.round(p.slidesUsed / p.slides * 100)) : 0;
  // A web plan changes on the web; an App Store plan only in Apple's own sheet (Apple ID > Subscriptions), never here or on the web.
  const apple = p.store === "apple";
  const live = p.active && !p.cancelAtEnd && !isApp() && !apple;
  const s = sheet(`<h2 class="sh-h">${name}</h2><p class="sh-p">${esc(proLine(p))}</p>
    <div class="pl-meter"><div class="bar"><i style="width:${pct}%"></i></div><small>${esc(t("planUsed", { used: p.slidesUsed, x: p.slides }))}</small></div>
    ${live && p.plan === "pro" ? `<button class="btn-p" data-to="max">${esc(t("planToMax", { price: price("max") }))}</button><p class="sh-note">${esc(t("planToMaxNote"))}</p>` : ""}
    ${live && p.plan === "max" && p.next ? `<button class="btn-p" data-to="max">${esc(t("planKeepMax"))}</button>` : ""}
    ${live && p.plan === "max" && !p.next ? `<button class="btn-s" data-to="pro">${esc(t("planToPro", { price: price("pro") }))}</button><p class="sh-note">${esc(t("planToProNote", { date: proDate(p) }))}</p>` : ""}
    ${apple ? `<p class="sh-note">${esc(t("iapAppleNote"))}</p>${isApp() ? `<button class="btn-s" id="iapManage">${esc(t("iapManage"))}</button>` : ""}` : p.gift ? `<p class="sh-note">${esc(t("giftNote"))}</p>` : p.cancelAtEnd && !isApp() ? `<button class="btn-p" id="proGo">${esc(t("proResume", { plan: name }))}</button>` : live ? `<button class="btn-t" id="proGo">${esc(t("proCancel"))}</button>` : ""}`);
  const mg = $("#iapManage", s.el);
  if (mg) mg.onclick = async () => { try { await globalThis.Capacitor.Plugins.KvizooStore.manage(); } catch { toast(t("iapAppleNote")); } s.close(); viewSettings(); };
  const done = (r, to) => {
    s.close();
    if (r.url) { window.open(r.url, "_blank", "noopener"); toast(t("planPay")); }
    else toast(to === "max" ? (p.next ? t("planKept") : t("planMaxOn")) : t("planDown", { date: proDate(p) }));
    viewSettings();
  };
  const go = async (b, to) => {
    b.disabled = true;
    try { done(await api("pro_switch", { session: TOKEN, plan: to }), to); }
    catch (e) { b.disabled = false; toast(errText(e.code)); }
  };
  $$("[data-to]", s.el).forEach(b => b.onclick = () => go(b, b.dataset.to));
  const b = $("#proGo"); if (!b) return;
  const cancel = async (btn, resume) => {
    btn.disabled = true;
    try {
      const r = await api("pro_cancel", { session: TOKEN, resume });
      toast(r.pro.cancelAtEnd ? t("proCanceled", { plan: name, date: proDate(r.pro) }) : t("proResumed", { plan: name })); viewSettings();
      return true;
    } catch (e) { btn.disabled = false; toast(errText(e.code)); return false; }
  };
  if (p.cancelAtEnd) { b.onclick = async () => { if (await cancel(b, true)) s.close(); }; return; }
  b.onclick = () => { // the cancel sheet replaces this one in place (sheet() swaps at once, no fade over it)
    const down = p.plan === "max" && !p.next;
    const c = sheet(`<h2 class="sh-h">${esc(t("cancelH"))}</h2>
      ${down ? `<p class="sh-p">${esc(t("cancelDown", { price: price("pro"), now: price("max") }))}</p><button class="btn-p" data-to="pro">${esc(t("cancelDownBtn"))}</button>` : ""}
      <p class="sh-p">${esc(t("cancelLose", { date: proDate(p) }))}</p>
      ${down ? "" : `<button class="btn-p" id="cKeep">${esc(t("cancelKeep", { plan: name }))}</button>`}
      <button class="btn-t" id="cYes">${esc(t("cancelYes"))}</button>`);
    const d = $("[data-to]", c.el); if (d) d.onclick = async () => { d.disabled = true; try { c.close(); done(await api("pro_switch", { session: TOKEN, plan: "pro" }), "pro"); } catch (e) { d.disabled = false; toast(errText(e.code)); } };
    const k = $("#cKeep"); if (k) k.onclick = () => c.close();
    $("#cYes").onclick = async () => { if (await cancel($("#cYes"), false)) c.close(); };
  };
}
// Optimistic: the change shows straight away and pc-api saves it behind; on a refusal the old values come back with the error.
function saveStudentNow(fields, redraw) {
  const before = STUDENT, at = location.hash; STUDENT = { ...STUDENT, ...fields }; redraw?.(); toast(t("saved"));
  api("update_student", { session: TOKEN, ...fields }).then(r => { if (r.student) STUDENT = { ...STUDENT, ...r.student }; if (fields.examDate) pushWidget(); })
    .catch(e => { STUDENT = before; toast(errText(e.code)); if (location.hash === at) redraw?.(); });
}
// The same month calendar as the setup's date step.
function dateSheet(after = viewSettings) {
  const s = sheet(`<h2 class="sh-h">${t("setDate")}</h2>${calHtml()}<div id="calPlan" aria-live="polite"></div><button class="btn-p" id="shSave" disabled>${t("save")}</button>`);
  const pages = allLessons().reduce((a, l) => a + l.items.length, 0) / 3;
  const cal = bindCal(examDate(), (n, iso) => { $("#calPlan").innerHTML = planHtml(n, iso, pages); $("#shSave").disabled = !iso || iso === examDate(); });
  // Saved at once on the screen (the sheet closes, the plan uses the new day); if pc-api refuses, the old day comes back.
  $("#shSave").onclick = () => { const iso = cal.get(); if (!iso) return; s.close(); saveStudentNow({ examDate: iso }, after); };
}
// Daily reminder: "On · 18:00" or "Off". On means this browser holds a push subscription; pc-api keeps the matching row.
async function remindShow() {
  const el = $("#remindV"); if (!el) return;
  if (isApp()) { el.textContent = await appRemindOnNow() ? t("setRemindOn", { time: remindTime() }) : t("setRemindOff"); return; }
  const sub = await current();
  if (sub) saveText(tutorOf(curTutor()).name); // the language or the tutor may have changed since; the reminder follows
  el.textContent = sub ? t("setRemindOn", { time: remindTime() }) : t("setRemindOff");
}
async function remindToggle() {
  if (isApp()) return appRemindToggle();
  if (!pushSupported()) return toast(t("pushNoSupport"));
  if (pushState() === "denied") return toast(t("pushDenied"));
  try {
    if (await current()) { await turnOff(TOKEN); toast(t("remindOffDone")); }
    else {
      const sub = await askPush(tutorOf(curTutor()).name);
      if (!sub) return toast(t(pushState() === "denied" ? "pushDenied" : "setRemindOff"));
      await sendSub(TOKEN, sub); toast(t("notifyOn", { time: remindTime() }));
    }
  } catch (e) { toast(errText(e.code)); }
  remindShow();
}
// Settings > Reminders: an iPhone-style wheel of hours, 0:00 to 23:00 (Marek, 2026-12-05: "like a roller, up and down").
// Save turns them on at that hour (or moves them); Turn off when they're on.
async function remindSheet() {
  const on = isApp() ? await appRemindOnNow() : !!(pushSupported() && await current().catch(() => null));
  let h = remindHour();
  const s = sheet(`<h2 class="sh-h" id="rmH">${t("setRemind")}</h2><div id="rmW"></div>
    <p class="sh-note" id="rmN">${esc(t("notifyNote", { time: remindTime(h) }))}</p>
    <button class="btn-p" id="rmGo">${esc(t("save"))}</button>${on ? `<button class="btn-t" id="rmOff">${esc(t("remindStop"))}</button>` : ""}`);
  yearWheel(s.el.querySelector("#rmW"), { min: 0, max: 23, value: h, rows: 5, labelledby: "rmH", label: remindTime,
    onChange: v => { h = v; s.el.querySelector("#rmN").textContent = t("notifyNote", { time: remindTime(h) }); navigator.vibrate?.(5); } });
  s.el.querySelector("#rmGo").onclick = async () => {
    store.set("remindHour", h); s.close();
    if (!on) return remindToggle(); // asks iOS (or the browser) first, then plans at the new hour
    try {
      if (isApp()) await appRemindPlan(remindPlan());
      else { const sub = await current(); if (sub) await sendSub(TOKEN, sub); }
      toast(t("notifyOn", { time: remindTime() }));
    } catch (e) { toast(errText(e.code)); }
    remindShow();
  };
  const off = s.el.querySelector("#rmOff"); if (off) off.onclick = () => { s.close(); remindToggle(); };
}
// The iPhone app's reminders: local notifications on this phone (push.js), planned from the course's own state.
const remindPlan = () => ({ title: tutorOf(curTutor()).name, studiedToday: !!S?.done?.[today()]?.ms, examDate: examDate(), ready: C ? readiness() : null, target: C ? target() : null });
async function appRemindToggle() {
  const st = await appRemindState();
  if (await appRemindOnNow()) { await appRemindOff(); toast(t("remindOffDone")); }
  else if (st === "denied") toast(t("pushDeniedApp"));
  else if (await appRemindOn(remindPlan())) toast(t("notifyOn", { time: remindTime() }));
  remindShow();
}
// Settings > Restore purchases: Apple's subscriptions for this Apple ID go to pc-api, which links them to this account.
async function restoreTap() {
  const b = $('[data-s="restore"]'), idle = markBusy(b);
  try {
    const r = await iapRestore(TOKEN);
    if (r.cancelled) return;
    if (r.pro?.active) { APP_PLAN = true; if (!planWelcome(r.pro)) toast(t("iapRestored")); return viewSettings(); } // restore opens no subject: the course stays as it is
    toast(t(r.other ? "erriap_other" : "iapNothing"));
  } catch (e) { toast(errText(e.code)); }
  finally { idle(); }
}
// A visitor without an account (no password yet) keeps the course only in this browser. Anna (2026-12-02) gave her e-mail in
// the quiz, left her first lesson halfway and never saw the account step that follows a finished lesson, so she thought she
// had an account. Now every course page asks (the first at once, then at most every 5 minutes), and a finished lesson asks at once.
const isGuest = () => !!store.get("session")?.guest && !!store.get("draft")?.orderToken;
let guestAskedAt = 0;
function guestAsk(force) {
  if (!isGuest() || (!force && Date.now() - guestAskedAt < 5 * 60e3)) return;
  guestAskedAt = Date.now();
  const s = sheet(`<div class="sh-ic ga-art" aria-hidden="true">${tutorArt(curTutor(), "", "happy")}</div><h2 class="sh-h">${esc(t("accTitle"))}</h2>
    <p class="sh-p">${esc(t("accSub"))}</p>
    <button class="btn-p" id="gaGo">${esc(t("accNewTitle"))}</button><button class="btn-t" id="gaNo">${esc(t("notifySkip"))}</button>`);
  $("#gaGo").onclick = () => { s.close(); ctx.nav("#/save"); };
  $("#gaNo").onclick = () => s.close();
}
// The one ask, after the first finished lesson. "Continue" leads to iOS's own question (Apple 5.1.1(iv): no "Allow" of our
// own); "Not now" is final until the student turns reminders on in Settings.
function remindAsk() {
  store.set("remindAsked", 1);
  const s = sheet(`<div class="sh-ic" aria-hidden="true">${setIcon("bell")}</div><h2 class="sh-h">${esc(t("setRemind"))}</h2>
    <p class="sh-p">${esc(t("notifyNote", { time: remindTime() }))}</p>
    <button class="btn-p" id="raGo">${esc(t("next"))}</button><button class="btn-t" id="raNo">${esc(t("notifySkip"))}</button>`);
  $("#raGo").onclick = async () => { s.close(); if (await appRemindOn(remindPlan())) toast(t("notifyOn", { time: remindTime() })); };
  $("#raNo").onclick = () => s.close();
}
// Settings → Question types (2026-12-05, Anna): the same rows as the setup step, for this course. Saved on Done (pc-api
// update_student puts them on the course's order). Lessons already written keep their questions; the next ones follow.
function formatsSheet() {
  const s = sheet(`<h2 class="sh-h" id="obTitle">${esc(t("setFormats"))}</h2>${formatsHtml(FMT)}<p class="ob-err" id="fmtErr" hidden role="alert"></p><button class="btn-p" id="fmtOk">${esc(t("done"))}</button>`);
  const fm = bindFormats(() => { }, { tick: () => haptic("select") });
  $("#fmtOk").onclick = async () => {
    const next = cleanFormats(fm.get()), b = $("#fmtOk");
    if (next.join() === cleanFormats(FMT).join()) return s.close();
    b.disabled = true;
    try { await api("update_student", { session: TOKEN, formats: next }); }
    catch (e) { b.disabled = false; $("#fmtErr").textContent = errText(e.code); $("#fmtErr").hidden = false; return; }
    FMT = next; store.set("formats", next); s.close(); viewSettings();
  };
}
// Delete account (Apple 5.1.1(v), 2026-12-02): one sheet, one red button. pc-api stops a running plan in Stripe, then removes
// the account, every subject, progress and uploaded slides. This phone forgets everything after.
function deleteSheet() {
  const s = sheet(`<h2 class="sh-h">${esc(t("delAccH"))}</h2><p class="sh-p">${esc(t("delAccBody"))}</p>
    <p class="sh-p" id="delPro" hidden></p><p class="ob-err" id="delErr" hidden role="alert"></p>
    <button class="btn-p del" id="delYes">${esc(t("delAccYes"))}</button><button class="btn-t" id="delNo">${esc(t("delAccNo"))}</button>`);
  // An App Store plan can't be cancelled by Kvizoo (Apple 5.1.1(v)): the student is told to cancel it in Apple ID settings.
  api("account", { session: TOKEN }).then(a => { const p = $("#delPro"); if (p && a.pro?.active && !a.pro.gift) { p.textContent = t(a.pro.store === "apple" ? "delAccPro" : "delAccProWeb"); p.hidden = false; } }).catch(() => { });
  $("#delNo").onclick = () => s.close();
  $("#delYes").onclick = async () => {
    const b = $("#delYes"), err = $("#delErr");
    b.disabled = true; b.classList.add("busy"); err.hidden = true;
    try { await api("delete_account", { session: TOKEN, confirm: true }); }
    catch (e) { b.disabled = false; b.classList.remove("busy"); err.textContent = errText(e.code); err.hidden = false; return; }
    await appRemindOff().catch(() => { });
    try { await (await navigator.serviceWorker?.getRegistration())?.pushManager?.getSubscription().then(x => x?.unsubscribe()); } catch { /* the server row is gone either way */ }
    try { Object.keys(localStorage).filter(k => k.startsWith("pc.") && !["pc.lang", "pc.theme", "pc.sound"].includes(k)).forEach(k => localStorage.removeItem(k)); } catch { /* private mode */ }
    TOKEN = null; resetCourse(); s.close();
    toast(t("delAccDone"));
    location.hash = "#/";
  };
}
// The only daily goals there are (Marek 2026-11-11). Older picks like 45 or 90 show as the nearest.
export const GOALS = [10, 15, 20, 30, 60];
export const snapGoal = m => GOALS.reduce((a, g) => Math.abs(g - m) < Math.abs(a - m) ? g : a, GOALS[0]);
function tutorSheet() {
  const s = sheet(`<h2 class="sh-h">${t("tutorChange")}</h2><div class="sh-car">${carouselHtml()}</div><p class="sh-note">${t("tutorLocal")}</p><button class="btn-p" id="shSave">${t("save")}</button>`);
  const car = bindCarousel(curTutor(), () => { });
  $("#shSave").onclick = () => { store.set("tutor." + SLUG, car.get().id); s.close(); toast(t("saved")); viewSettings(); };
}
function lookSheet() {
  const cur = store.get("theme", "auto");
  const s = sheet(`<h2 class="sh-h">${t("setLook")}</h2><div class="sh-list">${["auto", "light", "dark"].map(k => `<button class="lrow ${k === cur ? "on" : ""}" data-th="${k}"><b>${t({ auto: "lookAuto", light: "lookLight", dark: "lookDark" }[k])}</b>${k === cur ? `<i class="lok">${TICK}</i>` : ""}</button>`).join("")}</div>`);
  $$("[data-th]", s.el).forEach(b => b.onclick = () => { store.set("theme", b.dataset.th); applyTheme(); s.close(); viewSettings(); });
}
// The course's colour and icon: a live preview on top, eight colours, the first letter or one of our icons.
function courseLookSheet() {
  const pick = lookOf(SLUG), title = courseTitle();
  const s = sheet(`<h2 class="sh-h">${t("setCourseLook")}</h2>
    <div class="subrow cl-prev"><span id="clSq"></span><div><b><span>${esc(C.meta.title || title)}</span></b></div></div>
    <h3 class="cl-h" id="clColH">${t("lookColour")}</h3><div class="cl-cols" role="radiogroup" aria-labelledby="clColH">${LOOK_COLS.map((c, i) => `<button class="cl-col" role="radio" data-col="${c}" style="--c:${c}" aria-label="${t("lookColour")} ${i + 1}">${TICK}</button>`).join("")}</div>
    <h3 class="cl-h" id="clEmoH">${t("lookIcon")}</h3><div class="cl-emos" role="radiogroup" aria-labelledby="clEmoH"><button class="cl-emo let" role="radio" data-emo="" aria-label="${t("lookLetter")}">${esc(title[0].toUpperCase())}</button>${Object.keys(COURSE_ICONS).map((k, i) => `<button class="cl-emo" role="radio" data-emo="${k}" aria-label="${t("lookIcon")} ${i + 1}">${COURSE_ICONS[k]}</button>`).join("")}</div>
    <p class="sh-note">${t("lookLocal")}</p><button class="btn-p" id="shSave">${t("save")}</button>`);
  const draw = () => {
    $("#clSq", s.el).outerHTML = sqHtml(pick, title).replace("<span ", '<span id="clSq" ');
    $(".cl-emos", s.el).style.setProperty("--cl", pick.col || LOOK_COLS[0]); // the icons are shown on the picked colour
    $$("[data-col]", s.el).forEach(b => b.setAttribute("aria-checked", String(b.dataset.col === (pick.col || LOOK_COLS[0]))));
    $$("[data-emo]", s.el).forEach(b => b.setAttribute("aria-checked", String(b.dataset.emo === (pick.ico || ""))));
  };
  $$("[data-col]", s.el).forEach(b => b.onclick = () => { pick.col = b.dataset.col === LOOK_COLS[0] ? null : b.dataset.col; draw(); }); // the first one is the app's own violet
  $$("[data-emo]", s.el).forEach(b => b.onclick = () => { pick.ico = b.dataset.emo || null; draw(); });
  draw();
  $("#shSave").onclick = () => { store.set("look." + SLUG, pick); s.close(); toast(t("saved")); viewSettings(); };
}
function paySheet() {
  const title = C.meta.subject || C.meta.title || "";
  const s = sheet(`<h2 class="sh-h">${t("setSubjects")}</h2><div class="sh-list"><div class="subrow on">${courseSq(SLUG, title || "P")}<div><b><span>${esc(C.meta.title || title)}</span></b><small>${t(ACCESS.paid ? "payPaid" : "payFree")}</small></div></div></div>
    ${ACCESS.paid || !sells() ? "" : `<button class="btn-p" id="payGo">${t("payUnlock")}</button>`}`);
  rollTitles(s.el);
  const b = $("#payGo"); if (b) b.onclick = () => { s.close(); ctx.nav("#/unlock"); };
}

// Redraw the map when its width changes (window resize, iPad rotation), so nodes stay centred.
let resizeT = 0;
window.addEventListener("resize", () => {
  clearTimeout(resizeT);
  resizeT = setTimeout(() => {
    placeSlim();
    const mw = document.getElementById("mw");
    if (mw && Math.min(MAPMAX, mw.parentNode.clientWidth) !== +mw.dataset.w) viewMap();
  }, 150);
});
