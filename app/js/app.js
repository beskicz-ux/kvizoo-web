// Router, welcome, onboarding (slides → date → tutor, then the account), wait page, login, unlock (store), terms and privacy.
import { $, $$, view, esc, store, api, courseApi, markBusy, today, addDays, ic, I, toast, confetti, sfx, fileIcon, camIcon, haptic } from "./util.js";
import { country, t, lang, setLang, courseLang, errText, pages as pagesTxt, lessonCount, minutesLeft, inDays, inWeeks, fmtDay, dayFit, fmtShortMonth, days as daysTxt } from "./i18n.js";
import { ham } from "./art.js";
import { isImage, isPhoto, imagesToPdfs } from "./images.js";
import { openCamera, canCamera } from "./camera.js";
import { countPages, daysBetween, ACCEPT, slidesOf, fileSlides, studyPlan } from "./forecast.js";
import { checkFile, tooShort } from "./filecheck.js";
import { SUBJECTS, subjectIcon, subjectNames } from "./subjects.js";
import { phaseOf, QUEUED, barTarget, phaseStart, stageText, iconFor } from "./build.js";
import { courseRoute, tutorArt, TUTORS, tutorWith, resetCourse, storeInfo, snapGoal, money, planWelcome } from "./course.js";
import { skeleton, BACK, CLOSE, CHEV_DOWN, PACE_ICONS, calIcon, doneIcon, langSheet, applyTheme, sheet, closeSheet, yearWheel, COURSE_ICONS, LOOK_COLS, lookOf, sqHtml, levelIcon } from "./ui.js";
import { pushSupported, pushState, askPush, subscribe, sendSub, remindTime, isApp } from "./push.js";
import { screen as trackScreen } from "./track.js";
import { persona } from "./persona.js";
import { friendCodeFrom, withFriend, withoutFriend, cleanCode, GIFT_TEXT } from "./friend.js";
import { inviteCodeFrom, withoutInvite } from "./invite.js";
import { initNative } from "./native.js";
import { quizArrived, setupBar, viewAsk, saveLead } from "./quiz.js";
import { iapProducts, iapBuy, iapRestore, iapWhy } from "./iap.js"; // iapWhy: why the store is empty, for the console only
import { formatsHtml, bindFormats, cleanFormats } from "./formats.js";
import { afterTrust, trustSheet } from "./trust.js";

const draft = () => { const d = store.get("draft", null); if (d && !STEPS.includes(d.step)) d.step = d.slug ? "account" : "files"; return d; };
const saveDraft = d => store.set("draft", d);
const session = () => store.get("session", null);
// "How did you hear about Penny": its own screen after the tutor (Marek, 2026-11-15, like Duolingo's). Same list in pc-api's accountFields.
const SOURCES = ["tiktok", "instagram", "youtube", "google", "friend", "other"];
import { SCHOOLS, SCHOOL_MORE, SCHOOL_SLUGS } from "./schools.js";
import { COUNTRIES, countryArrived, classesOf, topicFor, levelOf, slugsOf, ALL_SLUGS } from "./countries.js";
const C = () => { const c = country(); return c ? COUNTRIES[c] : null; }; // the country start in force (countries.js), or null
import { zooScene, zooPlay, zooStop } from "./zoo.js";
// The start (Marek, 2026-12-02: "first let the user actually try out their first lesson"): the files, the tutor, and the
// first lesson starts building at once. Three questions, the exam date and "where did you hear" fill the build, then the
// lesson; the email is asked only after it (#/save). notify and account are left for a signed-in student's Google sign-up.
// "formats" (2026-12-05, Anna): which question types, before the tutor, so the first free lesson is already written with them.
// The order (2026-12-05): the tutor starts level 1 right after the upload; the question types come after the three questions,
// with a sample made from the student's own slides by then; the exam date near the end, when the plan's lesson count is in.
// The build starts when the files step is done (2026-12-07, Marek: "whenever the user uploads the files, it starts already
// building"): level 1 and the plan need only the slides; the tutor and every later answer reach the order and the student
// through update_student while it builds (queueNow).
const STEPS = ["files", "tutor", "ask", "formats", "source", "school", "date", "notify", "account"];
const AFTER = ["tutor", "ask", "formats", "source", "school", "date", "notify", "account"]; // once the free lessons are queued, the steps before these can't change
// Facebook, Instagram, TikTok and friends open links in their own browser: Google blocks its sign-in there, and storage
// stays inside that app, so a code by email is the way in (2026-12-02).
export const inAppBrowser = () => /FBAN|FBAV|FB_IAB|FBIOS|Instagram|musical_ly|TikTok|BytedanceWebview|Line\//i.test(navigator.userAgent || "");
// The reminders screen shows only where a browser can push and hasn't been asked yet (or the student is coming back to it).
// The iPhone app has no web push: it asks after the first finished lesson instead (course.js remindAsk).
const showNotify = d => !isApp() && pushSupported() && (pushState() === "default" || !!d?.notifyAsked);
const tutorName = id => (TUTORS.find(x => x.id === id) || TUTORS[0]).name;
const MIN_AGE = 15; // same as pc-api
const nav = h => { if (location.hash === h) render(); else location.hash = h; };
// el can be gone: an upload that fails after the student moved on to the next step still has to say so.
const fail = (el, e) => { const msg = errText(e.code || e.message); sfx.wrong(); if (!el) return toast(msg); el.textContent = msg; el.hidden = false; };
// "Write to us" outside the course (the wait page, a failed build): the same feedback the course's menu sends.
function writeUs(token, where) {
  const sh = sheet(`<h2 class="sh-h">${esc(t("fbH"))}</h2><p class="sh-p">${esc(t("fbSub"))}</p><textarea class="ob-in" id="wuText" rows="5" maxlength="2000" placeholder="${esc(t("fbPh"))}"></textarea><button class="btn-p" id="wuSend">${esc(t("fbSend"))}</button>`);
  $("#wuSend").onclick = async () => {
    const text = $("#wuText").value.trim(); if (text.length < 2) return $("#wuText").focus();
    $("#wuSend").disabled = true;
    try { await api("feedback", { session: token, text, where }); sh.close(); toast(t("fbThanks")); } catch (e) { $("#wuSend").disabled = false; toast(errText(e.code)); }
  };
}
const hideNav = () => { $("#nav").hidden = true; document.body.classList.remove("has-tabs"); };
let cfgP = null;
const storeConfig = () => cfgP ||= fetch("store.config.json").then(r => r.json()).catch(e => { cfgP = null; throw e; });
const legalLinks = () => `<p class="ob-legal"><a href="#/terms">${t("termsTitle")}</a> · <a href="#/privacy">${t("privTitle")}</a><span id="footMail" hidden> · <a></a></span></p>`;
// The contact address comes from store.config.json (operator.email), so it lives in one place.
const fillFootMail = () => storeConfig().then(c => { const el = $("#footMail"), m = c.operator?.email; if (!el || !m) return; const a = el.querySelector("a"); a.href = `mailto:${m}`; a.textContent = m; el.hidden = false; }).catch(() => { });
const plain = () => document.body.classList.add("plain"); // screens without the tab bar: centred on desktop
const LOCK = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/></svg>`;
const globe = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c-3 3.2-3 13.8 0 17M12 3.5c3 3.2 3 13.8 0 17"/></svg>`;
const langBtn = () => `<button class="ob-lang" id="langBtn" aria-label="${t("setLang")}">${globe}<span>${lang().toUpperCase()}</span></button>`;
function bindLang() {
  const b = $("#langBtn"); if (!b) return;
  b.onclick = () => langSheet(async l => {
    const d = draft();
    if (d?.orderToken) api("update_order", { orderToken: d.orderToken, lang: courseLang() }).catch(() => { });
    render();
  });
}

/* ---------- the onboarding frame: back, segments, title (or the tutor saying it), body, one button ---------- */
// say: a tutor id. The title then comes as that tutor's speech bubble, like Duolingo's owl. skip: a quiet second button.
// pre: html above the button (the Google button on the account step). after: a quiet line under it.
function frame(step, { title, body, btn, btnId = "nextBtn", sub = "", say = "", skip = "", pre = "", after = "" }) {
  const i = STEPS.indexOf(step), segs = setupBar(step) || `<div class="ob-segs"></div>`; // one bar from the first question to the tutor (quiz.js); the steps after it show none
  // In the app a newcomer starts on the first step itself (no start screen, 2026-12-05): no X there, nothing to close back to.
  const first = isApp() && !session() && !prevStep(step);
  const head = say ? `<div class="ob-say"><div class="ob-say-art" aria-hidden="true">${tutorArt(say, "", "happy")}</div><h1 class="ob-bub" id="obTitle">${title}</h1></div>` : `<h1 class="ob-h" id="obTitle">${title}</h1>`;
  return `<div class="ob"><div class="ob-hd">${first ? `<span class="ob-bkpad"></span>` : `<button class="ob-bk" id="stepBack" aria-label="${t("back")}">${prevStep(step) ? BACK : CLOSE}</button>`}${segs}<span class="ob-bkpad"></span></div>
    ${head}${sub ? `<p class="ob-sub">${sub}</p>` : ""}
    <div class="ob-body">${body}</div>
    <div class="ob-foot">${pre}<button class="btn-p" id="${btnId}">${btn}</button>${skip ? `<button class="btn-t" id="skipBtn">${skip}</button>` : ""}${after}</div></div>`;
}
// X on the first step: a signed-in student (another subject) goes straight back to their course, not via #/ and #/wait,
// which flashed the setup, then a blank wait page, then the map.
const homeOf = () => { const s = session(); return s ? (store.get("readySeen") === s.slug ? "#/s/" + s.slug : "#/wait") : "#/"; };
// The step Back goes to: never one locked by the queued free lessons, never the reminders screen where it isn't shown.
function prevStep(step) {
  const d = draft();
  for (let k = STEPS.indexOf(step) - 1; k >= 0; k--) {
    const s = STEPS[k];
    if (d?.slug && !AFTER.includes(s) && !(s === "files" && !d.signedIn)) return null; // a guest may go back and change the files (reopen)
    if (s === "notify" && !showNotify(d)) continue;
    if (d?.signedIn && (s === "source" || s === "school")) continue; // another subject skips them
    return s;
  }
  return null;
}
function bindStepBack(step) { const p = prevStep(step); if (!$("#stepBack")) return; $("#stepBack").onclick = () => nav(p ? "#/new/" + p + (p === "ask" ? "/3" : "") : homeOf()); }

/* ---------- landing: the tutors, one line, two buttons (Marek, 2026-11-15: "Duolingo has a cleaner homepage") ---------- */
// Same features as the drop-box page before: files dropped anywhere on the page or picked with the big button go straight
// to the files step, the language button, sign in, the three steps and the legal links. Only the look is calmer.
let handoff = null; // files dropped or picked on the landing page, uploaded by the files step as soon as it opens
const UPLOAD = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7 9l5-5 5 5M5 20h14"/></svg>`;
const SPIN = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" aria-hidden="true"><path d="M12 4a8 8 0 1 0 8 8"/></svg>`;
// The picture (Marek 2026-11-15: "only Penny and the books, files and stuff she turns into the course", then "make it
// the best possible"). Left: the student's files, only kinds the upload takes (PDF, PowerPoint, Word, a photo of a slide),
// on plain greyish paper. One by one each flies into Penny's open book, curving under her face; out of the book comes a
// purple level that lands on the dotted path round her, which ends at the exam trophy. The trophy lights up, confetti,
// Penny cheers, and the round starts again. One timeline in seconds (T, E, TR, RS below); each piece gets its own
// keyframes from it, written into a <style> next to the picture, so the pieces stay in step. Under reduced motion the
// picture is one still: the files, Penny and the finished path. Positions are % of the square box; moves are in cqw.
const crew = (() => { // scoped, so the short names below can't clash with the rest of the file
  const PAPER = "#F5F2EA", INK = "#CDC7BA";
  const lines = (x, ys, ws, h = 2.4) => ys.map((y, i) => `<rect x="${x}" y="${y}" width="${ws[i]}" height="${h}" rx="${h / 2}"/>`).join("");
  const badge = (x, y, w, h, fill, txt, size) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="3.2" fill="${fill}"/><text x="${x + w / 2}" y="${(y + h / 2 + size * .36).toFixed(1)}" text-anchor="middle" font-size="${size}" font-weight="800" font-family="system-ui, sans-serif" fill="#fff">${txt}</text>`;
  const PDF = `<svg viewBox="0 0 44 56"><path d="M5 0h24l15 15v36a5 5 0 0 1-5 5H5a5 5 0 0 1-5-5V5a5 5 0 0 1 5-5z" fill="${PAPER}"/><path d="M29 0v10a5 5 0 0 0 5 5h10z" fill="#DDD7CA"/>
    <g fill="${INK}">${lines(6, [9, 16, 21, 26, 31], [17, 30, 32, 26, 31], 2.6)}</g>${badge(6, 38, 25, 12, "#E5484D", "PDF", 8.5)}</svg>`;
  const PPT = `<svg viewBox="0 0 64 48"><rect width="64" height="44" rx="5" fill="${PAPER}"/><rect x="6" y="6" width="28" height="4.6" rx="2.3" fill="#B8B1A3"/>
    <rect x="6" y="15" width="22" height="20" rx="2.5" fill="#E2DDD1"/><path d="M8 33l6-8 4.5 5 3-3.5L26 33z" fill="#C6BFB0"/><circle cx="23" cy="20" r="2.4" fill="#C6BFB0"/>
    <g fill="${INK}">${lines(32, [16, 22, 28], [24, 19, 22])}</g>${badge(47, 33, 15, 14, "#D35230", "P", 10)}</svg>`;
  const DOC = `<svg viewBox="0 0 44 56"><rect width="44" height="56" rx="5" fill="${PAPER}"/><g fill="${INK}">${lines(6, [8, 15, 20, 25, 30, 35, 40], [20, 32, 30, 32, 27, 31, 18])}</g>
    <circle cx="30" cy="31" r="8.5" fill="none" stroke="#C9A57E" stroke-width="2.2" opacity=".5"/>${badge(5, 43, 15, 12, "#2B5DB8", "W", 9)}</svg>`;
  const PHOTO = `<svg viewBox="0 0 60 52"><rect width="60" height="52" rx="4" fill="#fff"/><rect x="4" y="4" width="52" height="37" rx="2" fill="#3A3E56"/>
    <path d="M11 8.5l38 2.5v20l-38 3.5z" fill="#E7E3D9"/><g fill="#BDB6A8"><path d="M15 13l18 1v2.6l-18-1z"/><path d="M15 19.5l26 1.3v2.2l-26-1z"/><path d="M15 25l22 .8v2.2l-22-.6z"/></g>
    <path d="M10 41a7 7 0 0 1 14 0zM33 41a8 8 0 0 1 16 0z" fill="#23263A"/></svg>`;
  const GLYPH = [ // the levels: a lesson, flashcards, a quiz, a star
    `<path d="M11 14.5q4.5-1.6 9 1 4.5-2.6 9-1v12q-4.5-1.6-9 1-4.5-2.6-9-1z"/><path d="M20 15.5v12"/>`,
    `<rect x="11.5" y="14" width="13" height="15" rx="2.5"/><path d="M16 10.5h10a2.5 2.5 0 0 1 2.5 2.5v12"/>`,
    `<path d="M12.5 20.5l5 5 10-10"/>`,
    `<path d="M20 11.5l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L20 24.2l-5.1 2.7 1.1-5.6-4.2-3.9 5.7-.7z" fill="#fff" stroke-width="1.6"/>`];
  const NODE = g => `<svg viewBox="0 0 40 44"><circle cx="20" cy="24" r="18" fill="#5A4BD1"/><circle cx="20" cy="20" r="18" fill="#7B6CF0"/><g fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${g}</g></svg>`;
  const SLOT = `<svg viewBox="0 0 40 44"><circle class="s2" cx="20" cy="24" r="18"/><circle class="s1" cx="20" cy="20" r="18"/></svg>`;
  const CUP = `<path d="M16 13h16v6.5a8 8 0 0 1-16 0z"/><path d="M16 15.5h-3.6v1.2a4.6 4.6 0 0 0 4.6 4.6M32 15.5h3.6v1.2a4.6 4.6 0 0 1-4.6 4.6" fill="none" stroke-width="2.6"/><rect x="22.1" y="26.5" width="3.8" height="4.5"/><rect x="18" y="31" width="12" height="4.2" rx="1.6"/>`;
  const TROPHY = on => `<svg viewBox="0 0 48 52"><circle class="s2" cx="24" cy="28" r="23"${on ? ' fill="#D9890A"' : ""}/><circle class="s1" cx="24" cy="24" r="23"${on ? ' fill="#F5A524"' : ""}/><g class="g"${on ? ' fill="#fff" stroke="#fff"' : ""}>${CUP}</g></svg>`;
  const SPARK = `<svg viewBox="0 0 20 20"><path d="M10 0q1.2 8.8 10 10-8.8 1.2-10 10Q8.8 11.2 0 10q8.8-1.2 10-10z" fill="#F5A524"/></svg>`;
  const T = 8.6, E = [1.4, 2.5, 3.6, 4.7], TR = 6, RS = 7.3, BACK = 7.45, D = .5; // round length, gulps, trophy, clear-up, files back, start
  const BOOK = [49, 66.5], PEN = [25, 30, 48], LEFT = [32, 65], RIGHT = [67, 70]; // Penny's book; her box; the bends under her face
  const INS = [[PDF, 6, 6, 15, -10, 56 / 44], [PPT, 0, 31, 24, 7, 48 / 64], [DOC, 8, 54, 15, -5, 56 / 44], [PHOTO, 2, 77, 21, 8, 52 / 60]];
  const SLOTS = [[84, 82], [90, 62], [85, 42], [76, 23]], CUPAT = [55, 11], NW = 12, CW = 16;
  const r1 = n => +n.toFixed(2);
  const box = (x, y, w) => `left:${r1(x)}%;top:${r1(y)}%;width:${w}%`;
  const go = (dx, dy, rest = "") => `transform:translate(${dx.toFixed(1)}cqw,${dy.toFixed(1)}cqw)${rest && " " + rest}`;
  const kf = (name, fr) => `@keyframes ${name}{${fr.map(([s, css, ease]) => `${(s / T * 100).toFixed(2)}%{${css}${ease ? ";animation-timing-function:" + ease : ""}}`).join("")}}`;
  const blink = (spans, on, off) => [[0, off], ...spans.flatMap(([a, b]) => [[a, off], [a + .03, on], [b, on], [b + .03, off]]), [T, off]];
  const PTS = [...SLOTS, CUPAT]; // the road: a smooth line through the levels to the trophy
  const ROAD = PTS.map((c, i) => {
    if (!i) return `M${c[0]} ${c[1]}`;
    const a = PTS[i - 2] || PTS[i - 1], b = PTS[i - 1], d = PTS[i + 1] || c;
    return `C${r1(b[0] + (c[0] - a[0]) / 6)} ${r1(b[1] + (c[1] - a[1]) / 6)} ${r1(c[0] - (d[0] - b[0]) / 6)} ${r1(c[1] - (d[1] - b[1]) / 6)} ${c[0]} ${c[1]}`;
  }).join("");
  const LEN = PTS.slice(1).map((p, i) => Math.hypot(p[0] - PTS[i][0], p[1] - PTS[i][1]));
  const LEFTOVER = LEN.map((_, i) => r1(100 - 100 * LEN.slice(0, i + 1).reduce((s, x) => s + x) / LEN.reduce((s, x) => s + x))); // road still to draw at each stop
  function heroCss() {
    const css = [], run = [];
    const add = (sel, name, fr) => { css.push(kf(name, fr)); run.push(`#ldArt ${sel}{animation:${name} ${T}s ${D}s infinite backwards}`); };
    const hidden = "opacity:0;transform:scale(0)";
    INS.forEach(([, x, y, w, , k], i) => {
      const e = E[i], c = [x + w / 2, y + w * k / 2], back = BACK + .12 * i, inside = go(BOOK[0] - c[0], BOOK[1] - c[1], "scale(.08)") + ";opacity:0";
      add(`.i${i} .mv`, `ld-i${i}`, [[0, "transform:none;opacity:1"], [e - .95, "transform:none;opacity:1", "cubic-bezier(.3,0,.4,1)"],
        [e - .75, "transform:translate(0,-3cqw) rotate(-8deg) scale(1.08)", "cubic-bezier(.5,0,.6,1)"],
        [e - .3, go(LEFT[0] - c[0], LEFT[1] - c[1], "rotate(12deg) scale(.6)"), "cubic-bezier(.5,0,.9,.6)"],
        [e, go(BOOK[0] - c[0], BOOK[1] - c[1], "rotate(30deg) scale(.12)") + ";opacity:1"], [e + .04, inside], [back - .01, inside],
        [back, "transform:scale(0);opacity:0", "cubic-bezier(.3,1.6,.5,1)"], [back + .4, "transform:none;opacity:1"], [T, "transform:none;opacity:1"]]);
    });
    SLOTS.forEach(([x, y], i) => {
      const e = E[i], off = RS + .06 * (3 - i), inBook = go(BOOK[0] - x, BOOK[1] - y, "scale(.1)") + ";opacity:0";
      add(`.n${i} .mv`, `ld-n${i}`, [[0, inBook], [e + .02, inBook, "cubic-bezier(.3,.6,.5,1)"], [e + .3, go(RIGHT[0] - x, RIGHT[1] - y, "scale(.65)") + ";opacity:1", "cubic-bezier(.3,1.5,.5,1)"],
        [e + .68, "transform:none"], [e + .76, "transform:scale(1.12,.9)"], [e + .86, "transform:none;opacity:1"], [off, "transform:none;opacity:1", "cubic-bezier(.5,0,.9,.5)"],
        [off + .3, hidden], [off + .31, inBook], [T, inBook]]);
      add(`.p${i}`, `ld-p${i}`, [[0, "opacity:0;transform:scale(.8)"], [e + .7, "opacity:0;transform:scale(.8)"], [e + .74, "opacity:.8;transform:scale(.95)"], [e + 1.25, "opacity:0;transform:scale(1.8)"], [T, "opacity:0;transform:scale(.8)"]]);
    });
    add(".ld-road .r1", "ld-road", [[0, "stroke-dashoffset:100"], ...[1, 2, 3].flatMap(k => [[E[k] + .45, `stroke-dashoffset:${k > 1 ? LEFTOVER[k - 2] : 100}`], [E[k] + .75, `stroke-dashoffset:${LEFTOVER[k - 1]}`]]),
      [TR - .45, `stroke-dashoffset:${LEFTOVER[2]}`], [TR, "stroke-dashoffset:0"], [RS, "stroke-dashoffset:0"], [RS + .35, "stroke-dashoffset:100"], [T, "stroke-dashoffset:100"]]);
    add(".ld-tro.on", "ld-tro", [[0, "opacity:0;transform:scale(.5)"], [TR - .05, "opacity:0;transform:scale(.5)", "cubic-bezier(.3,1.6,.5,1)"], [TR + .35, "opacity:1;transform:none"],
      [TR + .5, "transform:rotate(-10deg)"], [TR + .7, "transform:rotate(8deg)"], [TR + .9, "transform:rotate(-4deg)"], [TR + 1.05, "opacity:1;transform:none"],
      [RS, "opacity:1;transform:none", "ease-in"], [RS + .35, "opacity:0;transform:scale(.7)"], [T, "opacity:0;transform:scale(.5)"]]);
    add(".ld-tglow", "ld-tglow", [[0, "opacity:0;transform:scale(.5)"], [TR, "opacity:0;transform:scale(.5)"], [TR + .3, "opacity:1;transform:scale(1.15)"], [TR + 1.4, "opacity:0;transform:scale(1.7)"], [T, "opacity:0;transform:scale(.5)"]]);
    add(".cf", "ld-cf", [[0, "opacity:0;transform:none"], [TR + .02, "opacity:0;transform:none", "cubic-bezier(.15,.8,.35,1)"], [TR + .08, "opacity:1"],
      [TR + .75, "transform:translate(var(--cx),var(--cy)) rotate(var(--cr))", "cubic-bezier(.5,0,.8,.5)"], [TR + 1.2, "opacity:1"],
      [TR + 1.6, "opacity:0;transform:translate(var(--cx),calc(var(--cy) + 12cqw)) rotate(calc(var(--cr) * 2))"], [T, "opacity:0;transform:none"]]);
    const hop = [[TR - .04, "transform:none"], [TR + .1, "transform:scale(1.08,.9)", "cubic-bezier(.2,.7,.4,1)"], [TR + .34, "transform:translateY(-7cqw) scale(.96,1.05)", "cubic-bezier(.6,0,.8,.4)"],
      [TR + .56, "transform:scale(1.06,.94)"], [TR + .7, "transform:none"], [TR + .78, "transform:none", "cubic-bezier(.2,.7,.4,1)"], [TR + .94, "transform:translateY(-3.5cqw)", "cubic-bezier(.6,0,.8,.4)"],
      [TR + 1.1, "transform:scale(1.03,.97)"], [TR + 1.2, "transform:none"]];
    add(".cw-penny .mv", "ld-pen", [[0, "transform:none"], ...E.flatMap(e => [[e - .04, "transform:none"], [e + .1, "transform:scale(1.07,.93)"], [e + .24, "transform:scale(.97,1.04)"], [e + .38, "transform:none"]]), ...hop, [T, "transform:none"]]);
    const glad = [...E.map(e => [e + .05, e + .5]), [TR, RS - .15]];
    add(".e-happy", "ld-eh", blink(glad, "opacity:1", "opacity:0"));
    add(".e-open", "ld-eo", blink(glad, "opacity:0", "opacity:1"));
    add(".mouth-o", "ld-mo", blink([[TR + .05, RS - .15]], "opacity:1", "opacity:0"));
    add(".mouth-s", "ld-ms", blink([[TR + .05, RS - .15]], "opacity:0", "opacity:1"));
    add(".ld-glow", "ld-glow", [[0, "opacity:0;transform:scale(.4)"], ...E.flatMap(e => [[e - .01, "opacity:0;transform:scale(.4)"], [e + .12, "opacity:.95;transform:scale(1)"], [e + .6, "opacity:0;transform:scale(1.5)"]]), [T, "opacity:0;transform:scale(.4)"]]);
    [0, 1, 2].forEach(j => add(`.sp${j}`, `ld-sp${j}`, [[0, hidden], ...E.flatMap(e => [[e + .05 * j, hidden + " rotate(0deg)"], [e + .05 * j + .18, "opacity:1;transform:scale(1.2) rotate(45deg)"], [e + .05 * j + .45, hidden + " rotate(90deg)"]]), [T, hidden]]));
    return `<style>${css.join("")}@media (prefers-reduced-motion:no-preference){#ldArt .cw-penny .e-happy,#ldArt .cw-penny .mouth-o{display:inline}${run.join("")}}</style>`;
  }
  const COLORS = ["#6C5CE7", "#F5A524", "#3FC98F", "#FF5A47", "#4C8DF6", "#FF8FA8"];
  return () => heroCss()
    + `<svg class="ld-road" viewBox="0 0 100 100" preserveAspectRatio="none"><path class="r0" d="${ROAD}"/><path class="r1" d="${ROAD}" pathLength="100"/></svg>`
    + SLOTS.map(([x, y]) => `<div class="ld-slot" style="${box(x - NW / 2, y - NW * .55, NW)}">${SLOT}</div>`).join("")
    + `<i class="ld-tglow" style="${box(CUPAT[0] - 13, CUPAT[1] - 13, 26)}"></i>`
    + [false, true].map(on => `<div class="ld-tro ${on ? "on" : "off"}" style="${box(CUPAT[0] - CW / 2, CUPAT[1] - CW * 52 / 96, CW)}">${TROPHY(on)}</div>`).join("")
    + `<div class="fl cw cw-penny" style="${box(...PEN)}"><div class="mv">${tutorArt("penny", "", "open")}</div></div>`
    + `<i class="ld-glow" style="${box(BOOK[0] - 16, BOOK[1] - 16, 32)}"></i>`
    + [[40, 58], [57, 56], [52, 71]].map(([x, y], j) => `<i class="ld-spk sp${j}" style="${box(x - 2.5, y - 2.5, 5)}">${SPARK}</i>`).join("")
    + INS.map(([art, x, y, w, r], i) => `<div class="fl in i${i}" style="${box(x, y, w)};--r:${r}deg;--p:${(.08 * i).toFixed(2)}s;--t:${(3.2 + i * .5).toFixed(1)}s"><div class="mv">${art}</div></div>`).join("")
    + SLOTS.map(([x, y], i) => `<div class="fl nd n${i}" style="${box(x - NW / 2, y - NW * .55, NW)}"><div class="mv">${NODE(GLYPH[i])}</div></div><i class="ld-ping p${i}" style="${box(x - NW / 2, y - .6 - NW / 2, NW)}"></i>`).join("")
    + Array.from({ length: 14 }, (_, i) => {
      const a = (-168 + i * 156 / 13) * Math.PI / 180, r = 13 + (i * 7 % 5) * 2.6;
      return `<i class="cf" style="${box(CUPAT[0] - 1.2, CUPAT[1] - .6, 2.4)};background:${COLORS[i % 6]};--cx:${(Math.cos(a) * r).toFixed(1)}cqw;--cy:${(Math.sin(a) * r * .8).toFixed(1)}cqw;--cr:${(i % 2 ? 1 : -1) * (160 + i * 25)}deg"></i>`;
    }).join("");
})();
// The app itself in the hero (Marek 2026-11-27, after a reel: "your first screen should show the app, not describe it").
// A phone that plays the whole product in three screens (Marek, same day: "show how the user uploads presentation, docs,
// pdf and photo of handwritten notes and the app makes the full study course and then shows the lesson"): the four
// files land in the list and the button is tapped; the course appears as a path of levels up to the exam; the first
// level opens on a question with A, B, C answered right. All timing is in app.css (pv-* keyframes, one 12 s round).
// Under reduced motion it's one still: the answered question. crew() above is the picture it replaced.
const preview = () => {
  const s = k => esc(t(k));
  const FILES = ["pptx", "pdf", "doc", "photo"]; // a presentation, a PDF, a document, a photo of handwritten notes (the same icons as the upload step)
  const OK = `<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>`;
  const GLYPH = [`<path d="M11 14.5q4.5-1.6 9 1 4.5-2.6 9-1v12q-4.5-1.6-9 1-4.5-2.6-9-1z"/><path d="M20 15.5v12"/>`,
    `<rect x="11.5" y="14" width="13" height="15" rx="2.5"/><path d="M16 10.5h10a2.5 2.5 0 0 1 2.5 2.5v12"/>`, `<path d="M12.5 20.5l5 5 10-10"/>`,
    `<path d="M20 11.5l2.5 5.2 5.7.7-4.2 3.9 1.1 5.6L20 24.2l-5.1 2.7 1.1-5.6-4.2-3.9 5.7-.7z" fill="#fff" stroke-width="1.6"/>`,
    `<path d="M14 12h12v5a6 6 0 0 1-12 0zM14 14h-2.6v.8a3.6 3.6 0 0 0 3.6 3.6M26 14h2.6v.8a3.6 3.6 0 0 1-3.6 3.6M20 23v4M15.5 28h9" stroke-width="2.4"/>`];
  const row = (kind, i) => `<div class="pv-row" style="--i:${i}">${kind === "photo" ? camIcon : fileIcon(kind)}<span>${s("pvF" + (i + 1))}</span><em>${OK}</em></div>`;
  const node = (g, i) => `<div class="pv-node${i === 4 ? " pv-cup" : ""}" style="--i:${i}"><svg viewBox="6 6 28 28" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${g}</svg>${i ? "" : `<i class="pv-tap"></i>`}</div>`;
  const opt = (l, k, ok) => `<div class="pv-opt${ok ? " pv-ok" : ""}"><span>${l}</span>${s(k)}${ok ? `<i class="pv-tap"></i>` : ""}</div>`;
  return `<div class="pv-phone"><div class="pv-scr"><div class="pv-status"><span>9:41</span><i class="pv-sig"></i><i class="pv-bat"></i></div><div class="pv-stage">
      <div class="pv-s pv-a"><b class="pv-h">${s("pvUp")}</b>${FILES.map(row).join("")}<div class="pv-btn">${s("landMake")}<i class="pv-tap"></i></div></div>
      <div class="pv-s pv-b"><div class="pv-unit">${s("pvCourse")}<i></i></div><div class="pv-path">${GLYPH.map(node).join("")}</div></div>
      <div class="pv-s pv-c"><div class="pv-top"><i class="pv-x"></i><div class="pv-bar"><i></i></div></div><b class="pv-q">${s("pvQuizQ")}</b><div class="pv-opts">${opt("A", "pvO1")}${opt("B", "pvO2", true)}${opt("C", "pvO3")}</div></div>
    </div></div></div><div class="pv-penny">${tutorArt("penny", "", "open")}</div>`;
};
const GO = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>`;
const STEP_ICONS = [UPLOAD,`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>`,
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0zM7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3"/></svg>`];
// Files picked on the landing page or at the end of the quiz start (quiz.js): the order is opened if there is none yet,
// and the files step uploads them as soon as it opens.
async function takeFiles(files) {
  if (!draft()) {
    const { orderToken } = await api("start", { lang: courseLang() });
    saveDraft({ orderToken, step: "files", files: [], days: 7 });
  }
  handoff = files;
  nav("#/new/files");
}
let appStartFailed = false;
function viewWelcome() {
  hideNav(); plain(); document.body.classList.add("landing");
  const s = session(), d = draft();
  if (s) return nav(homeOf());
  // The iPhone app has no start screen (Marek, 2026-12-05: "none start with a boring screen, shove the user in the
  // onboarding"): after the opening a newcomer lands on the first step, with "I have an account" under its button.
  // An order already open simply continues. If pc-api can't be reached, the start screen below shows with its error line.
  if (isApp() && !appStartFailed) {
    if (d) return nav("#/new/" + (d.step || (d.slug ? "account" : "files")));
    view().innerHTML = skeleton();
    return api("start", { lang: courseLang() }).then(({ orderToken }) => {
      saveDraft({ orderToken, step: "files", files: [], days: 7 }); nav("#/new/files");
    }).catch(er => { appStartFailed = true; viewWelcome(); const e = $("#err"); if (e) { e.textContent = errText(er.code); e.hidden = false; } });
  }
  const locked = !!d?.slug; // the free lessons are already building: the files can't change, so offer to finish the setup
  view().innerHTML = `<div class="ld" id="ld">
    <header class="ld-top"><span class="ld-logo"><b>${t("brand")}</b></span><span class="ld-gap"></span>${langBtn()}</header>
    <section class="ld-hero">
      <div class="ld-art" id="ldArt" aria-hidden="true">${preview()}</div>
      <div class="ld-copy">
        <h1 class="ld-h">${t("landTitle1")} <em>${t("landTitle2")}</em></h1>
        ${locked ? "" : `<p class="ld-types" id="dropHint"><span class="ld-drag">${t("landDrag")} · </span>${t("landTypes")}</p>`}
        <div class="ld-cta">
          ${locked ? `<a class="ld-b ld-go" href="#/new/${d.step || "account"}">${t("welcomeResume")}</a>`
            : `<button class="ld-b ld-go" id="drop" type="button" aria-describedby="dropHint"><span id="dropTxt">${t("landMake")}</span>${GO}</button>`}
          <a class="ld-have ld-txt" href="#/login">${t("welcomeHave")}</a>
          ${d && !locked ? `<a class="btn-t sm ld-resume" href="#/new/${d.step || "files"}">${t("welcomeResume")}</a>` : ""}
        </div>
        ${locked ? "" : `<input type="file" id="pick" accept="${ACCEPT}" multiple hidden>`}
        <p class="ob-err c" id="err" hidden role="alert"></p>
      </div>
    </section>
    <footer class="ld-foot">${legalLinks()}</footer>
    <div class="ld-over" aria-hidden="true"><div>${ham("open")}<b>${t("landDropHere")}</b></div></div></div>`;
  bindLang();
  fillFootMail();
  if (locked) return;
  const drop = $("#drop"), pick = $("#pick"), ld = $("#ld");
  let busy = false;
  const start = async (list, tap) => {
    const files = [...list]; if ((!files.length && !tap) || busy) return;
    busy = true; drop.classList.add("busy"); drop.setAttribute("aria-busy", "true"); drop.querySelector("svg").outerHTML = SPIN; $("#dropTxt").textContent = t("landBusy"); $("#err").hidden = true;
    try { await takeFiles(files); } catch (e) {
      busy = false; drop.classList.remove("busy"); drop.removeAttribute("aria-busy"); drop.querySelector("svg").outerHTML = GO; $("#dropTxt").textContent = t("landMake");
      fail($("#err"), e);
    }
  };
  // The tap and a closed picker count in Stats (2026-11-20): a phone with no slides on it backs out of the picker and would
  // otherwise leave no trace, so "never tapped" and "tapped but had nothing to upload" looked the same.
  // The button goes straight to the files (2026-12-02): no questions and no email before the student has seen a lesson.
  // The hit keeps its old name so Stats stay comparable.
  drop.onclick = () => { window.pcHit?.("/app/upload-tap"); start([], true); };
  // Files dropped anywhere on the page count, so a near miss doesn't make the browser open the PDF instead.
  let depth = 0;
  ld.ondragenter = e => { e.preventDefault(); depth++; ld.classList.add("over"); };
  ld.ondragleave = () => { if (--depth <= 0) { depth = 0; ld.classList.remove("over"); } };
  ld.ondragover = e => { e.preventDefault(); if (e.dataTransfer) e.dataTransfer.dropEffect = "copy"; };
  ld.ondrop = e => { e.preventDefault(); depth = 0; ld.classList.remove("over"); start(e.dataTransfer?.files || []); };
}

/* ---------- login ---------- */
// Access codes are gone from the app (Marek, 2026-11-12): email and password only.
function signedIn(r, email) {
  if (r.existing && r.slug) { store.del("draft"); store.del("firstResult"); } // a guest's first lesson went on this account
  store.set("session", { token: r.session, slug: r.student.slug });
  if (email) store.set("email", email);
  resetCourse();
  nav(r.course ? "#/s/" + r.student.slug : "#/wait");
}
function loginFrame(title, form, back = "#/") {
  hideNav(); plain();
  view().innerHTML = `<div class="ob"><div class="ob-hd"><button class="ob-bk" id="stepBack" aria-label="${t("back")}">${back === "#/" ? CLOSE : BACK}</button></div>
    <div class="ob-login">${ham("open", "ob-mini")}<h1 class="ob-h">${title}</h1>${form}</div></div>`;
  $("#stepBack").onclick = () => nav(back);
}
/* ---------- Continue with Google (2026-11-15) ---------- */
// Google's own button, from Google's script, so it looks the way their brand rules ask. It hands back a signed ID token
// that pc-api checks (signup and login take it as "google"); the page reads the email and first name out of it only to show
// them. Off, with nothing loaded from Google, until store.config.json has google.clientId.
// Our own button face in the app's style, with Google's real button laid over it, invisible and stretched to cover: the tap
// still lands on Google's button, and the page's buttons match (Marek, 2026-11-17).
const G_LOGO = `<svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>`;
// On sign-in an "or" line follows, with the e-mail form under it; on the new-account step it is one of two buttons.
const G_BOX = (signup = false) => `<div class="ob-g" id="gBox" hidden><div class="ob-gwrap"><div class="btn-s ob-gface" aria-hidden="true">${G_LOGO}<span>${t(signup ? "gSignup" : "gContinue")}</span></div><div class="ob-gbtn"></div></div>${signup ? "" : `<p class="ob-or"><span>${t("orWord")}</span></p>`}</div>`;
let gsiP;
const loadGsi = () => gsiP ||= new Promise((ok, no) => {
  const s = Object.assign(document.createElement("script"), { src: "https://accounts.google.com/gsi/client", async: true });
  s.onload = () => window.google?.accounts?.id ? ok(window.google.accounts.id) : no(new Error("offline"));
  s.onerror = () => { gsiP = null; s.remove(); no(new Error("offline")); };
  document.head.append(s);
});
const tokenClaims = tok => {
  try { return JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0)))); } catch { return {}; }
};
async function googleButton(box, onToken, signup = false) {
  // Not in the iPhone app (2026-12-02): Apple 4.8 asks for Sign in with Apple next to any third-party login. E-mail and
  // password is the app's login there, and a Google account signs in to it after "Forgot password" sets a password.
  if (isApp() || inAppBrowser()) return;
  const id = (await storeConfig().catch(() => ({}))).google?.clientId;
  if (!id || !box?.isConnected) return;
  const g = await loadGsi().catch(() => null);
  if (!g || !box.isConnected) return; // offline, a blocker, or the page moved on: the email form is still there
  const th = document.documentElement.dataset.theme, dark = th === "dark" || (!th && matchMedia("(prefers-color-scheme: dark)").matches);
  g.initialize({ client_id: id, callback: r => r?.credential && onToken(r.credential), ux_mode: "popup", auto_select: false });
  box.hidden = false;
  const slot = box.querySelector(".ob-gbtn"), w = Math.round(Math.max(200, Math.min(400, box.clientWidth)));
  g.renderButton(slot, { type: "standard", theme: dark ? "filled_black" : "outline", size: "large", shape: "pill", text: signup ? "signup_with" : "continue_with", logo_alignment: "center", width: w, locale: lang() });
  slot.style.transform = `scale(${(box.clientWidth / w).toFixed(3)}, 1.5)`; // Google's button is 40 high and at most 400 wide: stretch it over our 56-high face
}

/* ---------- Sign in with Apple, iPhone app only (2026-12-03) ---------- */
// Apple 4.8: an app that offers a third-party login offers Sign in with Apple too, and Marek wants one-tap saving and sign-in
// in the app. The native sheet is KvizooApplePlugin in kvizoo-ios (window.Capacitor.Plugins.KvizooApple); its identity token
// goes to pc-api's "apple" action, which checks it with Apple's keys. Black button with Apple's logo, as Apple's HIG draws it.
const A_LOGO = `<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M16.37 12.6c-.02-2.36 1.93-3.5 2.02-3.55-1.1-1.61-2.81-1.83-3.42-1.85-1.45-.15-2.84.86-3.58.86-.74 0-1.88-.84-3.09-.82-1.59.02-3.06.93-3.88 2.35-1.66 2.87-.42 7.11 1.19 9.44.79 1.14 1.73 2.42 2.96 2.37 1.19-.05 1.64-.77 3.08-.77 1.43 0 1.84.77 3.1.74 1.28-.02 2.09-1.16 2.87-2.3.91-1.32 1.28-2.6 1.3-2.67-.03-.01-2.49-.96-2.51-3.8zM14.03 5.66c.65-.79 1.09-1.89.97-2.98-.94.04-2.07.62-2.75 1.41-.6.7-1.13 1.82-.99 2.89 1.05.08 2.12-.53 2.77-1.32z"/></svg>`;
const applePlugin = () => (isApp() && globalThis.Capacitor?.Plugins?.KvizooApple) || null;
// On sign-in an "or" line follows, with the e-mail form under it, as Google's does on the web.
const A_BOX = (signup = false) => applePlugin() ? `<div class="ob-g ob-a" id="aBox"><button type="button" class="ob-apple" id="aBtn">${A_LOGO}<span>${t("aContinue")}</span></button>${signup ? "" : `<p class="ob-or"><span>${t("orWord")}</span></p>`}</div>` : "";
// The native sheet. Resolves {token, givenName} or null when the student closed it. A token is kept for 9 minutes (Apple's
// last 10), so a sign-up that still needs the year or the tick sends the same one again without a second sheet.
let appleTok = null;
async function appleAuth(reuse = false) {
  if (reuse && appleTok && Date.now() - appleTok.at < 540e3) return appleTok;
  try {
    const r = await applePlugin().authorize();
    return appleTok = { token: r.identityToken, code: r.authorizationCode, givenName: (r.givenName || "").trim(), at: Date.now() };
  } catch (e) {
    if (e?.code === "cancelled" || /cancel|1001/i.test(e?.message || "")) return null;
    throw Object.assign(new Error("bad_apple"), { code: "bad_apple" });
  }
}
// Wires the button in #aBox: run() does the sheet and the server call; the box is greyed while it waits.
function appleButton(run) {
  const box = $("#aBox"), btn = $("#aBtn");
  if (!box || !btn) return;
  btn.onclick = async () => {
    if (box.classList.contains("busy")) return;
    box.classList.add("busy");
    try { await run(); } finally { if (box.isConnected) box.classList.remove("busy"); }
  };
}

// a button that waits for the server: off, with a spinner in place of its label
const waiting = (b, on) => { if (!b) return; b.disabled = on; b.classList.toggle("busy", on); if (on) b.setAttribute("aria-busy", "true"); else b.removeAttribute("aria-busy"); };

// Sign-in (2026-12-03): email and password, as in the iPhone app. A 6-digit code by email is one tap away, for accounts made
// with a code (they have no password) and for anyone who forgot it. A guest who signs in brings the first lesson along.
const guestOrder = () => session()?.guest ? draft()?.orderToken : undefined;
function viewLogin() {
  loginFrame(t("signinTitle"), `${A_BOX()}${G_BOX()}<div id="lBox"></div>`);
  passLogin(store.get("email", "") || "");
  appleButton(async () => {
    if ($("#err")) $("#err").hidden = true;
    try {
      const a = await appleAuth(); if (!a) return;
      const r = await api("apple", { apple: a.token, authorizationCode: a.code, orderToken: guestOrder() }); appleTok = null;
      store.set("session", { token: r.session, slug: r.student.slug }); await useInvite(); signedIn(r, r.email);
    } catch (er) { fail($("#err"), er); }
  });
  googleButton($("#gBox"), async token => {
    $("#err") && ($("#err").hidden = true); $("#gBox").classList.add("busy"); waiting($("#go"), true);
    try { const r = await api("login", { google: token }); store.set("session", { token: r.session, slug: r.student.slug }); await useInvite(); signedIn(r, r.email || tokenClaims(token).email); } catch (er) { $("#err") && fail($("#err"), er); $("#gBox")?.classList.remove("busy"); waiting($("#go"), false); }
  });
}
function codeLogin(typed) {
  $("#lBox").innerHTML = `<form id="f" class="ob-form"><input class="ob-in" id="email" type="email" autocomplete="email" inputmode="email" placeholder="${t("accEmail")}" aria-label="${t("accEmail")}" maxlength="200" value="${esc(typed)}">
    <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p" id="go">${t("codeSend")}</button></form>
    <p class="ob-note c"><a href="#" id="usePass">${t("loginPass")}</a></p>`;
  $("#email").focus();
  $("#usePass").onclick = e => { e.preventDefault(); passLogin($("#email").value.trim()); };
  $("#f").onsubmit = async e => {
    e.preventDefault();
    const email = $("#email").value.trim();
    if (!EMAIL_RE.test(email)) return fail($("#err"), { code: "bad_email" });
    waiting($("#go"), true); $("#err").hidden = true;
    try {
      await api("code_request", { email, lang: courseLang() });
      codeForm($("#lBox"), email, () => ({ orderToken: guestOrder() }), async r => { store.set("session", { token: r.session, slug: r.student.slug }); await useInvite(); signedIn(r, email); }, () => codeLogin(email));
    } catch (er) { fail($("#err"), er); waiting($("#go"), false); }
  };
}
// After a code is sent: one box for the six digits. It checks by itself once six are in (typed, pasted, or filled by the
// phone from the email). payload: what else code_verify needs; back: "use another email".
function codeForm(box, email, payload, onOk, back) {
  box.innerHTML = `<p class="ob-sub c">${t("codeSub", { email: `<b>${esc(email)}</b>` })}</p><form id="cf" class="ob-form" novalidate>
    <input class="ob-in ob-code" id="code" inputmode="numeric" autocomplete="one-time-code" pattern="[0-9]*" maxlength="6" placeholder="000000" aria-label="${esc(t("codeLabel"))}">
    <p class="ob-err" id="cErr" hidden role="alert"></p><button class="btn-p" id="cGo">${t("codeGo")}</button></form>
    <p class="ob-note c"><a href="#" id="cAgain">${t("codeResend")}</a> · <a href="#" id="cBack">${t("codeChange")}</a></p>`;
  const inp = $("#code"), go = $("#cGo");
  let busy = false;
  const verify = async () => {
    const code = inp.value.replace(/\D/g, ""); if (code.length !== 6 || busy) return;
    busy = true; waiting(go, true); $("#cErr").hidden = true;
    try { await onOk(await api("code_verify", { ...payload(), email, code })); }
    catch (er) { busy = false; fail($("#cErr"), er); waiting(go, false); inp.select(); }
  };
  inp.oninput = () => { inp.value = inp.value.replace(/\D/g, "").slice(0, 6); if (inp.value.length === 6) verify(); };
  $("#cf").onsubmit = e => { e.preventDefault(); verify(); };
  $("#cAgain").onclick = async e => { e.preventDefault(); try { await api("code_request", { email, lang: courseLang() }); toast(t("codeSent")); } catch (er) { fail($("#cErr"), er); } };
  $("#cBack").onclick = e => { e.preventDefault(); back(); };
  inp.focus();
}
function passLogin(typed) {
  $("#lBox").innerHTML = `<form id="f" class="ob-form"><input class="ob-in" id="email" type="email" autocomplete="email" placeholder="${t("accEmail")}" aria-label="${t("accEmail")}" maxlength="200" value="${esc(typed)}">
    <input class="ob-in" id="pass" type="password" autocomplete="current-password" placeholder="${t("accPass")}" aria-label="${t("accPass")}" maxlength="200">
    <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p" id="go">${t("loginGo")}</button></form>
    <p class="ob-note c"><a href="#/forgot" id="forgot">${t("forgotLink")}</a> · <a href="#" id="useCode">${t("loginCode")}</a></p>`;
  $(typed ? "#pass" : "#email").focus();
  $("#useCode").onclick = e => { e.preventDefault(); codeLogin($("#email").value.trim()); };
  $("#forgot").onclick = () => { forgotEmail = $("#email").value.trim(); }; // the reset page starts with what was typed here
  $("#f").onsubmit = async e => {
    e.preventDefault();
    const email = $("#email").value.trim(), password = $("#pass").value;
    if (!email || !password) return;
    waiting($("#go"), true); $("#err").hidden = true;
    try { const r = await api("login", { email, password, orderToken: guestOrder() }); store.set("session", { token: r.session, slug: r.student.slug }); await useInvite(); signedIn(r, email); } catch (er) { fail($("#err"), er); waiting($("#go"), false); }
  };
}

/* ---------- forgot password (2026-11-17) ---------- */
// The student asks for a link by email (pc-api reset_request, sent with Resend) and sets a new password on #/reset?t=<token>.
// The reply never says whether the address has an account. Until Marek sets the mail key, pc-api answers mail_off and the
// page shows the old line: write to us and get a new password by hand (npm run pc password <email>).
let forgotEmail = "", resetToken = "";
function viewForgot() {
  const typed = forgotEmail || store.get("email", "") || "";
  loginFrame(t("forgotTitle"), `<p class="ob-sub">${t("forgotSub")}</p><form id="f" class="ob-form" novalidate>
    <input class="ob-in" id="email" type="email" autocomplete="email" placeholder="${t("accEmail")}" aria-label="${t("accEmail")}" maxlength="200" value="${esc(typed)}">
    <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p" id="go">${t("forgotGo")}</button></form>`, "#/login");
  if (matchMedia("(hover:hover)").matches) $("#email").focus();
  $("#f").onsubmit = async e => {
    e.preventDefault();
    const email = $("#email").value.trim();
    if (!EMAIL_RE.test(email)) return fail($("#err"), { code: "bad_email" });
    waiting($("#go"), true); $("#err").hidden = true;
    try {
      await api("reset_request", { email, lang: lang() });
      forgotEmail = email;
      loginFrame(t("forgotSentTitle"), `<p class="ob-sub" id="sent"></p><a class="btn-p" id="toLogin" href="#/login">${t("accLogin")}</a>`, "#/login");
      $("#sent").textContent = t("forgotSent", { email });
    } catch (er) {
      waiting($("#go"), false);
      if (er.code !== "mail_off") return fail($("#err"), er);
      const m = (await storeConfig().catch(() => ({}))).operator?.email;
      if (!m) return fail($("#err"), er);
      $("#err").textContent = t("signinForgot", { email: m }); $("#err").hidden = false;
    }
  };
}
// The link from the email. The token leaves the address bar at once (history, screenshots) and stays in memory only.
function viewReset() {
  const m = location.hash.match(/[?&]t=([A-Za-z0-9_-]{20,100})/);
  if (m) { resetToken = m[1]; history.replaceState(null, "", location.pathname + location.search + "#/reset"); }
  if (!resetToken) {
    return loginFrame(t("resetTitle"), `<p class="ob-sub">${errText("bad_reset")}</p><a class="btn-p" href="#/forgot">${t("resetAgain")}</a>`, "#/login");
  }
  loginFrame(t("resetTitle"), `<form id="f" class="ob-form" novalidate>
    <input class="ob-in" id="pass" type="password" autocomplete="new-password" placeholder="${t("accPassPh")}" aria-label="${t("accPass")}" maxlength="200">
    <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p" id="go">${t("resetGo")}</button></form>`, "#/login");
  if (matchMedia("(hover:hover)").matches) $("#pass").focus();
  $("#f").onsubmit = async e => {
    e.preventDefault();
    const password = $("#pass").value;
    if (password.length < 8) return fail($("#err"), { code: "bad_password" });
    waiting($("#go"), true); $("#err").hidden = true;
    try {
      const r = await api("reset_password", { token: resetToken, password });
      resetToken = "";
      store.set("session", { token: r.session, slug: r.student.slug });
      toast(t("resetDone"));
      await useInvite();
      signedIn(r, r.email);
    } catch (er) {
      waiting($("#go"), false);
      if (er.code === "bad_reset") { resetToken = ""; return render(); } // the page then says the link is dead and offers a new one
      fail($("#err"), er);
    }
  };
}

/* ---------- step 1: slides ---------- */
// One course holds at most 250 slide pages (Marek, 2026-11-12): a 458-slide semester cost ~300 Kč to build, close to PRO's price.
// Same number in pc-api (upload_url) and the worker (keeps the first 250). Word and text pages and photos count 3 each (slidesOf).
// A paying account has no cap (Marek, 2027-01-01: "no limit for the paying users"): pc-course says so, and takes the upload.
export const MAX_PAGES = 250;
let slideCap = { token: null, max: MAX_PAGES, asked: null };
function askCap() { // once per order; offline or not signed in, the 250 stays
  const token = draft()?.orderToken || null;
  if (slideCap.token === token && slideCap.asked) return slideCap.asked;
  const mine = slideCap = { token, max: MAX_PAGES, asked: null };
  return mine.asked = !token || !session() ? Promise.resolve(MAX_PAGES)
    : courseApi("limits", { orderToken: token }).then(r => mine.max = r.max ?? Infinity, () => { mine.asked = null; return mine.max; });
}
const uploading = new Map();
const tooMany = () => Object.assign(new Error("too_many_pages"), { code: "too_many_pages" });
const fileKind = name => /\.pptx?$/i.test(name) ? "pptx" : /\.(docx?|rtf)$/i.test(name) ? "doc" : /\.(txt|md)$/i.test(name) ? "txt" : "pdf";
function fileRows(d) {
  const rows = d.files.map(f => `<div class="ob-file"><span class="ob-fk">${f.photos ? camIcon : fileIcon(fileKind(f.name))}</span><div class="t"><b>${esc(country() && f.topic && f.title ? f.title : f.name)}</b><span>${pagesTxt(f.pages)}${slidesOf(f.name, 1, f.photos) > 1 ? ` ×${slidesOf(f.name, 1, f.photos)}` : ""}${f.estimated ? ` (${t("filesEst")})` : ""}</span></div><button class="ob-x" data-rm="${esc(f.path)}" aria-label="${t("filesRemove")}">${ic.x}</button></div>`).join("");
  const up = [...uploading.values()].map(u => `<div class="ob-file busy"><span class="ob-fk">${u.photos ? camIcon : fileIcon(fileKind(u.name))}</span><div class="t"><b>${esc(u.name)}</b><div class="ob-bar"><i style="width:${u.pct}%"></i></div></div></div>`).join("");
  return rows + up;
}
// "Notes on your computer?" (Marek, 2026-12-02): a phone visitor from Facebook often has the slides on a laptop. The link
// opens this same order's upload step there (#/resume); the address is kept as a contact.
function deskSheet() {
  const d = draft(), mail = d?.acc?.email || store.get("email", "") || "";
  const sh = sheet(`<div class="sh-ic" aria-hidden="true">${I('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 8l8 5.5L20 8"/>')}</div><h2 class="sh-h">${esc(t("deskTitle"))}</h2><p class="sh-p">${esc(t("deskSub"))}</p>
    <form id="dkF" class="ob-form" novalidate><input class="ob-in" id="dkMail" type="email" autocomplete="email" inputmode="email" maxlength="200" placeholder="${esc(t("accEmailPh"))}" aria-label="${esc(t("accEmail"))}" value="${esc(mail)}">
    <p class="ob-err" id="dkErr" hidden role="alert"></p><button class="btn-p" id="dkGo">${esc(t("deskSend"))}</button></form>`, { mid: true });
  $("#dkF").onsubmit = async e => {
    e.preventDefault();
    const email = $("#dkMail").value.trim();
    if (!EMAIL_RE.test(email)) return fail($("#dkErr"), { code: "bad_email" });
    waiting($("#dkGo"), true); $("#dkErr").hidden = true;
    try {
      await api("upload_link", { orderToken: draft().orderToken, email, lang: courseLang() });
      keepAcc({ email }); window.pcHit?.("/app/upload-link");
      sh.el.querySelector("#dkF").outerHTML = `<p class="sh-p"><b>${esc(t("deskSent", { email }))}</b></p><button class="btn-p" id="dkOk">${esc(t("done"))}</button>`;
      $("#dkOk").onclick = sh.close;
    } catch (er) { fail($("#dkErr"), er); waiting($("#dkGo"), false); }
  };
}
// #/resume?o=<order token>: the emailed upload link, opened on the computer. The token leaves the address bar at once.
async function viewResume() {
  hideNav(); plain();
  const o = new URLSearchParams(location.hash.split("?")[1] || "").get("o") || "";
  history.replaceState(null, "", location.pathname + location.search + "#/new/files");
  view().innerHTML = skeleton();
  try {
    const r = await api("order_state", { orderToken: o });
    if (r.status !== "draft") { toast(t("deskStarted")); return nav(session() ? homeOf() : "#/login"); }
    const cur = draft();
    if (cur?.orderToken !== o) saveDraft({ orderToken: o, step: "files", files: r.files || [], days: 7, ...(r.tutor ? { tutor: r.tutor } : {}) });
    else { cur.files = r.files || cur.files; cur.step = "files"; saveDraft(cur); }
    render();
  } catch (e) { toast(errText(e.code)); nav("#/"); }
}
// The build starts here (2026-12-07): level 1 and the plan need only the slides. The tutor is picked next and the exam date
// later, so stand-ins go on the order first: the draft's tutor (or fox, the carousel's first), an exam three weeks out, the
// device's question types (or all). The tutor and date steps put the real ones on the student and the order (update_student),
// and the builder publishes with the order's tutor as it is then (generate-course withTutor), so the course comes out the
// same as when everything was asked first. Returns the draft with its slug.
async function queueNow(cur) {
  const examDate = cur.examDate || addDays(today(), 21), minutes = cur.minutes || minutesFor(cur.pages, daysBetween(today(), examDate)), formats = cur.formats || store.get("formats", null);
  await api("update_order", { orderToken: cur.orderToken, pages: cur.pages, tutor: cur.tutor || "fox", examDate, minutes, days: 7, lang: courseLang(), ...(formats ? { formats: cleanFormats(formats) } : {}) });
  const r = await api("queue_free", { orderToken: cur.orderToken });
  const y = draft(); y.slug = r.slug;
  if (r.session && r.guest) { store.set("session", { token: r.session, slug: r.slug, guest: true }); resetCourse(); } // a new visitor: the course and the first lesson come before the account
  else if (r.session) { // another subject of a signed-in account: no questions and no account step
    store.set("session", { token: r.session, slug: r.slug }); resetCourse(); y.signedIn = true;
    if (r.proCap) toast(errText("pro_cap"));
  }
  saveDraft(y); return y;
}
// A guest back on the files step after the build began who adds or removes a file (2026-12-07): the first change moves the
// draft to a new order with the same files (pc-api restart_order), and the next Next builds that one. Files picked together
// share one move. Resolves to { old path: new path } ({} when nothing moved). An account's course keeps its files.
let reopening = null;
function reopen() {
  const d = draft();
  if (!d?.slug || d.signedIn) return Promise.resolve({});
  return reopening ||= (async () => {
    const r = await api("restart_order", { orderToken: d.orderToken }), x = draft();
    if (r.orderToken !== x.orderToken) {
      x.orderToken = r.orderToken;
      x.files = x.files.filter(f => r.moved[f.path]).map(f => ({ ...f, path: r.moved[f.path] }));
      if (session()?.guest) store.del("session"); // the old course's guest; the new order's comes with its queue_free
      resetCourse();
    }
    delete x.slug; x.step = "files"; saveDraft(x);
    return r.moved || {};
  })().finally(() => { reopening = null; });
}
const CHEV = `<svg class="ob-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function viewFiles() {
  // Super simple (Marek, 2026-11-17: "still a lot of text"): the title, the files, add more, the page count and one line on
  // rights. File types and limits are left to the picker and to the error messages, which say them when they matter.
  // Upload, or take a photo of your notes (Marek 2026-11-27: "show the option to enable camera and take a photo of your
  // notes", then "it should be like (upload) or Take a photo of your notes"). The camera used to be a picture inside the box.
  // "Vyfotit zápisky" opens the camera inside the app on every device (camera.js); phone or not only picks the fallback.
  const phone = matchMedia("(pointer: coarse)").matches;
  view().innerHTML = frame("files", { title: t("filesTitle"), btn: t("next"), say: "penny",
    body: `<div id="list"></div>
      <div class="ob-lvs" id="notesAsk">
        <button type="button" class="ob-tile ob-tcam" id="notesHave"><i class="cami" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24"><path d="M7 3h7l4 4v14H7z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 12h5M10 16h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></i><span><b>${esc(t("nhYes"))}</b><small>${esc(t("nhYesSub"))}</small></span>${CHEV}</button>
        <button type="button" class="ob-tile ob-tcam" id="notesNone"><i class="cami tpi" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="m13.5 6.5 4 4" stroke="currentColor" stroke-width="2.2"/></svg></i><span><b>${esc(t("nhNo"))}</b><small>${esc(t("nhNoSub"))}</small></span>${CHEV}</button>
      </div>
      <div class="ob-src" id="src">
        <label class="ob-tile ob-tfile" id="drop"><span class="ob-tic">${fileIcon("pptx")}${fileIcon("pdf")}${fileIcon("doc")}</span><b id="dropTxt"></b><small>PowerPoint · PDF · Word</small><input type="file" id="pick" accept="${ACCEPT}" multiple hidden></label>
        <div class="ob-or" aria-hidden="true">${t("orWord")}</div>
        <button type="button" class="ob-tile ob-tcam" id="camBtn">${camIcon}<span><b>${t("filesSnap")}</b><small>${t("filesSnapSub")}</small></span><svg class="ob-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        <button type="button" class="ob-tile ob-tcam" id="topicBtn"><i class="cami tpi" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4z" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"/><path d="m13.5 6.5 4 4" stroke="currentColor" stroke-width="2.2"/></svg></i><span><b>${esc(t("topicNoGo"))}</b><small>${esc(t("topicTileSub"))}</small></span><svg class="ob-chev" viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
      </div>
      <div class="ob-topic" id="topicBox" hidden>
        <div class="ob-lvs" id="tpLv" role="list">${(C()?.levels || [["zs", "🎒"], ["ss", "🏫"], ["vs", "🎓"]]).map(([l, e]) => `<button type="button" class="ob-tile ob-tcam" data-l="${l}"><i class="cami tpi" aria-hidden="true">${e}</i><span><b>${esc(t("topicLv_" + l))}</b></span>${CHEV}</button>`).join("")}</div>
        <div class="ob-subj" id="tpSubj"></div>
        <form id="topicF" class="ob-form">
          <input class="ob-in" id="topicQ" maxlength="160" autocomplete="off" placeholder="${esc(t("topicQPh"))}" aria-label="${esc(t("topicQ"))}">
          <button type="submit" class="btn-p" id="topicGo">${esc(t("next"))}</button>
        </form>
        <form id="topicFx" class="ob-form" hidden>
          <textarea class="ob-in ob-ta" id="topicX" maxlength="300" rows="4" placeholder="${esc(t("topicFocusPh"))}" aria-label="${esc(t("topicFocusQ"))}"></textarea>
          <button type="submit" class="btn-p" id="topicXGo">${esc(t("topicGo"))}</button>
          <button type="button" class="btn-t sm" id="topicXSkip">${esc(t("topicFocusSkip"))}</button>
        </form>
        <button type="button" class="btn-t sm" id="topicBack">${esc(t("topicBack"))}</button>
        <div class="ob-tbar" id="topicBar" hidden aria-hidden="true"><i></i></div>
        <p class="ob-note c" id="topicSay" role="status" aria-live="polite" hidden></p>
        <ol class="ob-outline" id="topicOut" hidden></ol>
      </div>
      <div class="ob-shots" id="shots" hidden><span id="shotsN"></span><button type="button" class="btn-s" id="shotMore">${t("filesShotMore")}</button><button type="button" class="btn-p" id="shotDone">${t("filesShotDone")}</button></div>
      <input type="file" id="shot" accept="image/*" ${phone ? `capture="environment"` : "multiple"} hidden>
      <div class="ob-notes" id="notes" role="status" aria-live="polite"></div>
      <p class="ob-err" id="err" hidden role="alert"></p><div class="ob-sum" id="total" hidden></div>
      <button type="button" class="btn-t sm ob-desk" id="deskBtn">${esc(t("deskLink"))}</button>
      ${isApp() ? "" : `<button type="button" class="ob-trust" id="trustBtn">${LOCK}<span>${esc(t("trustH"))}</span></button>`}`,
    after: isApp() && !session() ? `<a class="btn-t ob-have" href="#/login">${esc(t("welcomeHave"))}</a>` : "" });
  bindStepBack("files");
  $("#deskBtn").onclick = deskSheet;
  askCap().then(() => { if ($("#list")) refresh(); });
  // What happens to the files (2026-12-05): the first pick or photo on this device shows the four lines first (trust.js).
  // Not in the iPhone app (Marek, 2026-12-06: "remove the AI information pop-up from the app"); the web keeps it.
  if ($("#trustBtn")) $("#trustBtn").onclick = () => trustSheet();
  $("#drop").addEventListener("click", e => { if (isApp() || e.target.id === "pick" || store.get("trustSeen", false)) return; e.preventDefault(); afterTrust(() => $("#pick").click()); });
  // When the in-app camera can't start, a phone falls back to its own camera, page by page. iOS replaces the input's files on
  // every shot, so the shots are kept here and become one photo PDF when the student taps Done. A computer picks photos of notes.
  const shots = [];
  let topicOpen = draft().files.some(f => f.topic), topicBusy = false, topicStage = "lv";
  // The easiest question first (Marek, 2026-12-09: "make it say: mám poznámky / nemám poznámky, start with the easiest
  // question"): two buttons, then the upload or the no-materials questions. Anything already on the list skips the question.
  let notes = draft().files.some(f => !f.topic) ? "have" : null;
  const refresh = () => {
    const cur = draft();
    $("#list").innerHTML = fileRows(cur);
    $("#dropTxt").textContent = cur.files.length || uploading.size ? t("filesAdd") : t("filesDrop");
    $("#src").classList.toggle("more", !!(cur.files.length || uploading.size));
    $("#shots").hidden = !shots.length; $("#src").hidden = !!shots.length;
    $("#shotsN").textContent = t("filesShots", { n: shots.length });
    const n = cur.files.reduce((a, f) => a + fileSlides(f), 0), over = n > slideCap.max;
    $("#total").hidden = !cur.files.length;
    $("#total").classList.toggle("over", over);
    // Just what was uploaded (Marek, 2026-11-17): the free start is one lesson, so "x of 250" said nothing here. The cap speaks up only once it is passed.
    $("#total").innerHTML = `${over ? ic.book : ic.check}<span>${t(over ? "filesOver" : "filesSummary", { pages: `<b>${pagesTxt(n)}</b>`, max: MAX_PAGES })}</span>`;
    $("#nextBtn").disabled = !cur.files.length || uploading.size > 0 || over || shots.length > 0;
    const ask = !topicOpen && !notes && !cur.files.length && !uploading.size && !shots.length;
    $("#notesAsk").hidden = !ask; if (ask) $("#src").hidden = true;
    $("#deskBtn").hidden = !!(ask || cur.files.length || uploading.size || shots.length || topicOpen); if ($("#trustBtn")) $("#trustBtn").hidden = $("#deskBtn").hidden;
    // "Nemám podklady" (2026-12-09): only before anything is uploaded; once the skripta is on the list it is a file like any other
    const hasTopic = cur.files.some(f => f.topic);
    $("#topicBtn").hidden = true; // the "Nemám poznámky" button on the first question took its place
    // one question a screen (Marek, 2026-12-09): where you study, then the subject (a tap), typing only for another subject
    if (topicOpen) {
      const st = hasTopic ? "done" : topicBusy ? "busy" : topicStage;
      $("#src").hidden = true; $("#topicBox").hidden = false; $("#topicBar").hidden = st !== "busy";
      $("#tpLv").hidden = st !== "lv"; $("#tpSubj").hidden = st !== "subj"; $("#topicF").hidden = st !== "type"; $("#topicFx").hidden = st !== "focus";
      $("#topicBack").hidden = st === "busy" || st === "done"; $("#topicBack").textContent = t("back");
      $("#obTitle").textContent = st === "lv" ? t("topicLvQ") : st === "subj" || st === "type" ? t("topicQ") : st === "focus" ? t("topicFocusQ") : st === "busy" ? t("topicWait") : t("topicReady");
    } else { $("#topicBox").hidden = true; $("#obTitle").innerHTML = ask ? esc(t("nhQ")) : t("filesTitle"); }
    $("#nextBtn").hidden = ask || (topicOpen && !hasTopic); // one main button at a time: the form's own until the skripta is written
    $$("[data-rm]").forEach(b => b.onclick = async () => {
      let moved; try { moved = await reopen(); } catch (e) { return fail($("#err"), e); }
      const path = moved[b.dataset.rm] || b.dataset.rm, x = draft(); x.files = x.files.filter(f => f.path !== path); saveDraft(x); refresh();
      api("remove_file", { orderToken: x.orderToken, path }).catch(() => { });
    });
  };
  // One calm line per file the check turned away (or kept with a word about it), under the list. No error sound: the
  // other files carry on, and the line says what to do (2026-12-05, a first course must never "fail").
  const note = (name, code) => {
    const box = $("#notes"); if (!box) return toast(t("fc_" + code));
    box.insertAdjacentHTML("beforeend", `<p class="ob-note fc-${esc(code)}">${name ? `<b>${esc(name)}</b> ` : ""}${esc(t("fc_" + code))}</p>`);
  };
  const add = async file => {
    const key = crypto.randomUUID();
    try {
      if (file.size > 50 * 1024 * 1024) { const e = new Error("too_big"); e.code = "too_big"; throw e; }
      const chk = await checkFile(file); // empty, not a kind we read, renamed, locked by a password: said at once, not uploaded
      if (!chk.ok) return note(file.name, chk.code);
      if (chk.note) note(file.name, chk.note);
      const { pages, estimated } = await countPages(file), photos = !!file.photos;
      const cap = await askCap();
      // counts files still uploading too, so several picked at once can't pass the cap together
      const have = draft().files.reduce((a, f) => a + fileSlides(f), 0) + [...uploading.values()].reduce((a, u) => a + (u.slides || 0), 0);
      if (have + slidesOf(file.name, pages, photos) > cap) throw tooMany();
      uploading.set(key, { name: file.name, pct: 0, slides: slidesOf(file.name, pages, photos), photos }); refresh();
      await reopen(); // the build began with the files as they were: a change goes on a new order
      const { url, path, mime } = await (cap === Infinity ? courseApi : api)("upload_url", { orderToken: draft().orderToken, name: file.name, size: file.size, pages, ...(photos ? { photos } : {}) });
      await new Promise((res, rej) => {
        const x = new XMLHttpRequest(); x.open("PUT", url); x.setRequestHeader("Content-Type", mime);
        x.upload.onprogress = e => { if (e.lengthComputable) { uploading.get(key).pct = e.loaded / e.total * 100; if ($("#list")) $("#list").innerHTML = fileRows(draft()); } };
        x.onload = () => x.status < 300 ? res() : rej(Object.assign(new Error("server"), { code: "server" }));
        x.onerror = () => rej(Object.assign(new Error("offline"), { code: "offline" }));
        x.send(file);
      }).catch(e => { api("remove_file", { orderToken: draft().orderToken, path }).catch(() => { }); throw e; });
      const cur = draft(); cur.files.push({ path, name: file.name, size: file.size, pages, estimated, ...(photos ? { photos } : {}), ...(Number.isFinite(chk.letters) ? { letters: chk.letters } : {}) }); saveDraft(cur);
    } catch (e) { fail($("#err"), e); }
    uploading.delete(key); if ($("#list")) refresh();
  };
  // Pictures picked, dropped or shot together become one PDF (a page each, in file-name order), then upload like any PDF.
  // Photos (JPEG, HEIC) are read as photos of notes and count 3 slides a page; screenshots and saved slides (PNG, WebP) are slides.
  const addImages = async (imgs, nameKey, photos) => {
    const key = crypto.randomUUID();
    uploading.set(key, { name: t("imagesConverting", { n: imgs.length }), pct: 0, photos }); refresh();
    try {
      const pdfs = await imagesToPdfs(imgs, (part, n) => t(nameKey, { n }) + (part ? ` (${part})` : ""), (done, total) => {
        uploading.get(key).pct = done / total * 100; if ($("#list")) $("#list").innerHTML = fileRows(draft());
      }, photos);
      uploading.delete(key);
      for (const f of pdfs) { if (photos) f.photos = true; await add(f); }
    } catch (e) { uploading.delete(key); fail($("#err"), e); if ($("#list")) refresh(); }
  };
  const addAll = files => {
    $("#err").hidden = true; $("#notes").innerHTML = "";
    const all = [...files], imgs = all.filter(isImage), photos = imgs.filter(isPhoto), pics = imgs.filter(f => !isPhoto(f));
    all.filter(f => !isImage(f)).forEach(add);
    if (photos.length) addImages(photos, "photosPdf", true);
    if (pics.length) addImages(pics, "imagesPdf", false);
  };
  $("#pick").onchange = e => { addAll(e.target.files); e.target.value = ""; };
  const photoPick = () => $("#shot").click();
  $("#camBtn").onclick = () => afterTrust(() => canCamera() ? openCamera({ onDone: s => { if (!$("#err")) return; $("#err").hidden = true; addImages(s, "photosPdf", true); }, fallback: photoPick, fallbackLabel: t(phone ? "camOpen" : "filesPhotos") }) : photoPick());
  $("#shotMore").onclick = photoPick;
  $("#shot").onchange = e => { // named in shot order, so the PDF keeps it (iOS calls every shot image.jpg)
    if (!phone) { addAll(e.target.files); e.target.value = ""; return; }
    for (const f of e.target.files) shots.push(new File([f], `foto-${String(shots.length + 1).padStart(3, "0")}.${/hei[cf]/i.test(f.type) ? "heic" : "jpg"}`, { type: f.type || "image/jpeg" }));
    e.target.value = ""; refresh();
  };
  $("#shotDone").onclick = () => { $("#err").hidden = true; const s = shots.splice(0); refresh(); if (s.length) addImages(s, "photosPdf", true); };
  const drop = $("#src");
  drop.ondragover = e => { e.preventDefault(); drop.classList.add("over"); };
  drop.ondragleave = () => drop.classList.remove("over");
  drop.ondrop = e => { e.preventDefault(); drop.classList.remove("over"); addAll(e.dataTransfer.files); };
  // "Nemám podklady" (Marek, 2026-12-09: most visitors have no slides on their phone): the student types what they study,
  // pc-api topic_course writes the Kvizoo skripta (about half a minute) and puts it on the order like an upload. The chapter
  // titles show at once: the course exists. Next then builds it like any file.
  const showOutline = (chapters, title) => {
    const out = $("#topicOut"); if (!out || !chapters?.length) return;
    out.innerHTML = chapters.map((c, i) => `<li><span class="ob-on">${i + 1}</span>${esc(c)}</li>`).join("");
    out.hidden = false;
    $("#topicSay").hidden = true; // the bubble says it is ready; the chapter list says the rest
  };
  const td = draft().files.find(f => f.topic); if (td?.outline) showOutline(td.outline, td.title);
  let level = draft().topicLevel || "";
  $("#topicBtn").onclick = () => { window.pcHit?.("/app/topic-tap"); topicOpen = true; topicStage = "lv"; $("#err").hidden = true; refresh(); };
  $("#topicBack").onclick = () => { topicStage = { lv: "", subj: "lv", type: "subj", focus: topicTyped ? "type" : "subj" }[topicStage]; if (!topicStage) { topicOpen = false; notes = null; } $("#err").hidden = true; refresh(); };
  $("#notesHave").onclick = () => { window.pcHit?.("/app/notes-have"); notes = "have"; refresh(); };
  $("#notesNone").onclick = () => $("#topicBtn").click();
  // Back in the header from the upload choice (nothing uploaded yet) goes to the question, not to the step before.
  const stepBack = $("#stepBack"), backTo = stepBack?.onclick;
  if (stepBack) stepBack.onclick = e => { if (notes && !draft().files.length && !uploading.size && !shots.length) { notes = null; $("#err").hidden = true; refresh(); } else backTo?.call(stepBack, e); };
  $("#tpLv").onclick = e => {
    const b = e.target.closest("[data-l]"); if (!b) return;
    level = b.dataset.l; sfx.flip(); const x = draft(); x.topicLevel = level; saveDraft(x);
    const names = subjectNames(lang()), list = levelOf(level) ? classesOf(level) : SUBJECTS[level].map(id => [id, names[id], names[id]]);
    $("#tpSubj").innerHTML = list.map(([id, name, topic]) => `<button type="button" data-s="${esc(topic)}"><i aria-hidden="true">${subjectIcon(id)}</i>${esc(name)}</button>`).join("") + `<button type="button" class="other" data-s=""><i aria-hidden="true">${subjectIcon("other")}</i>${esc(t("topicOther"))}</button>`;
    topicStage = "subj"; refresh();
  };
  $("#tpSubj").onclick = e => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    sfx.flip();
    if (!b.dataset.s) { topicStage = "type"; refresh(); return setTimeout(() => $("#topicQ")?.focus(), 50); }
    askFocus(b.dataset.s, false);
  };
  $("#topicF").onsubmit = e => { e.preventDefault(); const v = $("#topicQ").value.trim(); if (v.length < 3) return $("#topicQ").focus(); askFocus(v, true); };
  // What the class covers (Anna, 2026-12-11: "it only asked for the name; I'd like to describe what we cover in more detail than
  // 'účetnictví'"). Optional, one screen after the subject; the writer plans the chapters around it (pc-api topic_course "focus").
  let topicPick = "", topicTyped = false;
  const askFocus = (topic, typed) => {
    topicPick = topic; topicTyped = typed; topicStage = "focus"; refresh();
    setTimeout(() => $("#topicX")?.focus(), 50);
  };
  $("#topicFx").onsubmit = e => { e.preventDefault(); window.pcHit?.($("#topicX").value.trim() ? "/app/topic-focus" : "/app/topic-focus-empty"); make(topicPick, $("#topicX").value.trim()); };
  $("#topicXSkip").onclick = () => { window.pcHit?.("/app/topic-focus-skip"); make(topicPick, ""); };
  const make = async (topic, focus = "") => {
    const say = $("#topicSay"), lines = ["topicWork1", "topicWork2", "topicWork3"];
    topicBusy = true; refresh(); $("#err").hidden = true;
    say.hidden = false; let k = 0; say.textContent = t(lines[0]);
    const tick = setInterval(() => { k = Math.min(lines.length - 1, k + 1); if ($("#topicSay")) $("#topicSay").textContent = t(lines[k]); }, 9000);
    try {
      await reopen();
      const lv = levelOf(level)?.l; // a country level: the writer gets "US college" (etc.) in the topic and the level it knows
      const r = await api("topic_course", { orderToken: draft().orderToken, topic: lv ? topicFor(topic, level) : topic, focus, level: lv ? lv[2] : level, lang: lang() });
      const cur = draft(); cur.files = cur.files.filter(f => !f.topic);
      const cc = levelOf(level)?.c;
      if ((level === "ss" || (cc && level === cc.hsLevel)) && !cur.school) cur.school = "ss"; // the school step starts on it
      if (cc && level === cc.ccLevel && !cur.school) cur.school = "us-cc";
      if (cc && level === cc.gradLevel && !cur.school) cur.school = "br-formado";
      cur.files.push({ ...r.file, estimated: true, outline: r.chapters, title: r.title }); saveDraft(cur);
      showOutline(r.chapters, r.title);
    } catch (err) { say.hidden = true; fail($("#err"), err); }
    finally { clearInterval(tick); topicBusy = false; if ($("#list")) refresh(); }
  };
  $("#nextBtn").onclick = async () => {
    const cur = draft(), btn = $("#nextBtn");
    if (!cur.files.length || uploading.size || reopening) return;
    if (cur.slug) { cur.step = "tutor"; saveDraft(cur); return nav("#/new/tutor"); } // back here and nothing changed: it is building already
    cur.pages = cur.files.reduce((a, f) => a + fileSlides(f), 0);
    if (cur.pages > await askCap()) return fail($("#err"), tooMany());
    if (tooShort(cur.files)) { $("#notes").innerHTML = ""; return note("", "short"); } // a few words can't make a lesson: ask for more before anything builds
    saveDraft(cur); btn.disabled = true; const idle = markBusy(btn);
    try { // level 1 starts building now, while the student picks a tutor
      const y = await queueNow(cur); y.step = "tutor"; saveDraft(y);
      nav("#/new/tutor");
    } catch (e) { idle(); fail($("#err"), e); btn.disabled = false; }
  };
  refresh();
  if (handoff) { const f = handoff; handoff = null; addAll(f); } // dropped on the landing page: upload them here, no second pick
}

/* ---------- step 3b: which question types (Anna, 2026-12-05) ---------- */
// "How do you like to learn?": the five types, all on at first, at least one. After the three questions (2026-12-05): each
// type's sample is one fact from the student's own slides (pc-api sample_fact, asked for when the files step was done), or
// the built-in one when that isn't back yet; the step never waits for it. Level 1 is already building in every type by now;
// the player shows it in the picked ones (asformat.js) and the builder writes every later level in them (order.formats).
// The tutor's button made a session, so the pick is saved through it (update_order only changes a draft order). The device
// keeps it for the next subject. Settings changes it per course (course.js).
function viewFormats() {
  const d = draft();
  view().innerHTML = frame("formats", { say: d.tutor || "penny", title: t("fmtQ"), btn: t("next"), body: formatsHtml(d.formats || store.get("formats", null)) });
  bindStepBack("formats");
  if (d.signedIn) $("#stepBack").onclick = () => { store.del("draft"); nav("#/wait"); };
  const fm = bindFormats(() => { }, { tick: () => sfx.flip() });
  $("#nextBtn").onclick = () => {
    const formats = cleanFormats(fm.get()), cur = draft(), s = session();
    cur.formats = formats; store.set("formats", formats);
    (s ? api("update_student", { session: s.token, formats }) : api("update_order", { orderToken: cur.orderToken, formats })).catch(() => { });
    cur.step = cur.signedIn ? "date" : "source"; saveDraft(cur);
    nav("#/new/" + cur.step);
  };
}

/* ---------- step 2: exam date, a month calendar ---------- */
// Marek, 2026-11-15: "I still hate the timeline". A plain month you tap, like the calendar on a phone. The days from today
// to the exam are tinted, so the student sees how much time is left. The same picker is in Settings → exam date.
export const DATE_MIN = 1, DATE_MAX = 180; // from tomorrow to about half a year out
// The pace and the minutes a day come from the deck's size and the days left: studyPlan() in forecast.js.
// The minutes are snapped to the goals the settings offer (10/15/20/30/60).
const paceOf = (pages, n) => studyPlan(pages, n).pace;
export const minutesFor = (pages, n) => snapGoal(Math.max(10, Math.min(90, Math.round(studyPlan(pages, n).perDay / 5) * 5)));
const p2 = n => String(n).padStart(2, "0");
const ymd = (y, m, d) => `${y}-${p2(m + 1)}-${p2(d)}`;
const monthName = (y, m) => { try { return new Date(y, m, 1, 12).toLocaleDateString(lang(), { month: "long", year: "numeric" }); } catch { return `${m + 1}/${y}`; } };
// Monday first; a country start has its own (Sunday in the US, Mexico and Brazil, Saturday in Egypt). 1 Jan 2024 was a Monday.
const weekStart = () => C()?.week ?? 1;
const weekdays = () => Array.from({ length: 7 }, (_, i) => { try { return new Date(2024, 0, weekStart() - (weekStart() > 1 ? 7 : 0) + i, 12).toLocaleDateString(lang(), { weekday: "short" }).replace(".", ""); } catch { return ""; } });
export function calHtml() {
  return `<div class="mcal"><div class="cal-hd"><button type="button" class="cal-nav" id="calPrev" aria-label="${esc(t("calPrev"))}">${BACK}</button><b id="calMonth" aria-live="polite"></b><button type="button" class="cal-nav nx" id="calNext" aria-label="${esc(t("calNext"))}">${BACK}</button></div>
    <div class="cal-wd" aria-hidden="true">${weekdays().map(w => `<span>${esc(w)}</span>`).join("")}</div><div class="cal-grid" id="calGrid"></div></div>`;
}
// The line under the calendar: the date in words, how far off it is, minutes a day and the pace.
export function planHtml(n, iso, pages) {
  if (!iso) return ""; // nothing until a day is tapped: the calendar says what to do (2026-12-04)
  const kind = paceOf(pages, n), when = n < 14 ? inDays(n) : inWeeks(Math.round(n / 7));
  return `<div class="cal-plan"><div class="t"><b>${dayFit(iso)}</b><span>${esc(t("dateRel", { when, min: minutesFor(pages, n) }))}</span></div><span class="badge ${kind}">${PACE_ICONS[kind]}${t({ sprint: "paceSprint", tempo: "paceTempo", chill: "paceChill" }[kind])}</span></div>`;
}
// Binds the calendar from calHtml(). onPick(n, iso) after every pick (and once at the start when a date is already set).
export function bindCal(startIso, onPick) {
  const t0 = today(), min = addDays(t0, DATE_MIN), max = addDays(t0, DATE_MAX);
  let sel = startIso && startIso >= min && startIso <= max ? startIso : null;
  let [y, m] = (sel || t0).split("-").map(Number); m--;
  const first = t0.slice(0, 7), last = max.slice(0, 7), grid = $("#calGrid");
  // The tint is one rounded bar per week row, under the day buttons, from today to the exam day. After a pick the bar's end
  // runs at a steady speed from the old day to the tapped one, row after row; going back it runs backwards and stops exactly
  // on the new day's rounded end. Marek, 2026-11-17: going back left a bit "cut off". The tint used to be drawn cell by cell,
  // so the new last day was cut to its round end at once, while the old tint was still running back towards it.
  // `was` is the pick before this one (undefined = no motion: a month turn). No motion under reduced motion.
  let run = 0;
  const draw = (focus, was) => {
    const token = ++run;
    const cur = ymd(y, m, 1).slice(0, 7);
    $("#calMonth").textContent = monthName(y, m);
    $("#calPrev").disabled = cur <= first; $("#calNext").disabled = cur >= last;
    const lead = (new Date(y, m, 1, 12).getDay() + 7 - weekStart()) % 7, len = new Date(y, m + 1, 0).getDate(), rows = Math.ceil((lead + len) / 7);
    const move = was !== undefined && !!sel && was !== sel && !matchMedia("(prefers-reduced-motion: reduce)").matches;
    const dayAt = (r, c) => { const d = r * 7 + c - lead + 1; return d >= 1 && d <= len ? ymd(y, m, d) : null; };
    // [first, last] column of row r tinted when the exam is on `end`; null when none is
    const span = (r, end) => {
      let s = null, e = null;
      if (end) for (let c = 0; c < 7; c++) { const day = dayAt(r, c); if (day && day >= t0 && day <= end) { if (s === null) s = c; e = c; } }
      return s === null ? null : [s, e];
    };
    // both lines spelled out: on an absolute child a missing end line means the grid's edge, not "one row"
    const bar = (r, s, e) => `<i class="cbar" style="grid-row:${r + 1} / ${r + 2};grid-column:${s + 1} / ${e + 2};--n:${e - s + 1}"></i>`;
    // While moving, a row's bar is as long as the longer of its old and new tint, and a clip shows only up to the moving end.
    const plan = [];
    let bars = "", still = "";
    for (let r = 0; r < rows; r++) {
      const now = span(r, sel), old = move ? span(r, was) : null;
      if (now) still += bar(r, now[0], now[1]);
      if (!now && !old) continue;
      const s = (now || old)[0], e = Math.max(now ? now[1] : -1, old ? old[1] : -1);
      bars += bar(r, s, e);
      plan.push({ s, e, from: old ? old[1] : null, to: now ? now[1] : null });
    }
    let html = "";
    for (let i = 0; i < lead; i++) html += `<span class="cd blank"></span>`;
    for (let d = 1; d <= len; d++) {
      const day = ymd(y, m, d), off = day < min || day > max;
      const cls = ["cd", off && "off", day === t0 && "today", day === sel && "sel", sel && day >= t0 && day <= sel && "tint", move && day === sel && "cpop"].filter(Boolean).join(" "); // "cpop", not "pop": that's the map popover in base.css
      html += `<button type="button" class="${cls}" data-d="${day}"${off ? " disabled" : ""} aria-pressed="${day === sel}" aria-label="${esc(fmtDay(day))}"${day === t0 ? ' aria-current="date"' : ""}><span>${d}</span></button>`;
    }
    grid.innerHTML = (move ? bars : still) + html;
    if (focus) grid.querySelector(`[data-d="${focus}"]`)?.focus();
    const cw = grid.clientWidth / 7;
    if (!move || !cw) return;
    const els = [...grid.querySelectorAll(".cbar")], css = getComputedStyle(grid), rtl = css.direction === "rtl";
    const pad = Math.max(0, cw / 2 - (parseFloat(css.getPropertyValue("--cr")) || 20));
    // how much of a bar starting at column s shows when its row is tinted up to column c (px)
    const reach = (p, c) => c === null ? 0 : (c - p.s + 1) * cw - 2 * pad;
    const legs = plan.map((p, i) => ({ el: els[i], full: reach(p, p.e), a: reach(p, p.from), b: reach(p, p.to) })).filter(g => g.a !== g.b);
    if (was && was > sel) legs.reverse(); // going back, the bottom row moves first
    const dist = legs.reduce((x, g) => x + Math.abs(g.b - g.a), 0), total = Math.min(320, 45 * dist / cw); // a day every 45 ms, 0.32 s at most
    const clip = (g, h) => rtl ? `inset(0 0 0 ${g.full - h}px round 20px)` : `inset(0 ${g.full - h}px 0 0 round 20px)`;
    let at = 0;
    const anims = legs.map(g => {
      const ms = total * Math.abs(g.b - g.a) / dist;
      const a = g.el.animate([{ clipPath: clip(g, g.a) }, { clipPath: clip(g, g.b) }], { duration: ms, delay: at, easing: "linear", fill: "both" });
      at += ms;
      return a;
    });
    // once it has landed, swap in the plain bars (they look the same, and they follow the page if it is resized)
    Promise.all(anims.map(a => a.finished)).then(() => {
      if (token !== run || !grid.isConnected) return;
      grid.querySelectorAll(".cbar").forEach(b => b.remove());
      grid.insertAdjacentHTML("afterbegin", still);
    }, () => { });
  };
  const choose = (day, focus) => {
    const was = sel;
    sel = day; [y, m] = day.split("-").map(Number); m--;
    draw(focus && day, was); sfx.flip();
    onPick(daysBetween(t0, day), day);
  };
  const month = k => { m += k; if (m < 0) { m = 11; y--; } if (m > 11) { m = 0; y++; } draw(); };
  $("#calPrev").onclick = () => month(-1);
  $("#calNext").onclick = () => month(1);
  grid.onclick = e => { const b = e.target.closest("[data-d]"); if (b && !b.disabled) choose(b.dataset.d); };
  // Arrow keys move the pick a day or a week (mirrored in right-to-left languages).
  grid.onkeydown = e => {
    const rtl = document.documentElement.dir === "rtl";
    const k = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 7, ArrowUp: -7 }[e.key];
    if (!k) return;
    e.preventDefault();
    const from = sel || e.target.closest("[data-d]")?.dataset.d || min, to = addDays(from, k);
    choose(to < min ? min : to > max ? max : to, true);
  };
  // Phones: a sideways swipe turns the month.
  let sx = null, sy = 0;
  grid.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse") { sx = e.clientX; sy = e.clientY; } });
  grid.addEventListener("pointerup", e => {
    if (sx === null) return;
    const dx = e.clientX - sx, dy = e.clientY - sy; sx = null;
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    const k = (dx < 0) !== (document.documentElement.dir === "rtl") ? 1 : -1;
    if (!(k > 0 ? $("#calNext") : $("#calPrev")).disabled) month(k);
  });
  draw(null, null);
  onPick(sel ? daysBetween(t0, sel) : 0, sel);
  return { get: () => sel };
}
// The line under the plan (2026-12-05): "38 lessons to the exam → 2 a day", from the lesson count of the builder's own plan
// (order_state planned). Until the plan is in it says it is counting, and after a minute without one it says nothing:
// never a made-up number.
export function lessonsHtml(planned, n, iso, waiting) {
  if (!iso) return "";
  if (planned > 0) return `<p class="cal-ls">${esc(t("dateLessons", { lessons: lessonCount(planned), k: Math.max(1, Math.ceil(planned / Math.max(1, n))) }))}</p>`;
  return waiting ? `<p class="cal-ls wait">${esc(t("dateCounting"))}</p>` : "";
}
const POLL_MS = 3000, POLL_TRIES = 20;
function viewDate() {
  const d = draft();
  view().innerHTML = frame("date", { say: d.tutor, title: t("dateTitle"), btn: t("next"),
    body: `<div class="ob-date">${calHtml()}<div id="calPlan" aria-live="polite"></div><div id="calLs" aria-live="polite"></div></div>` });
  bindStepBack("date");
  let planned = d.planned > 0 ? d.planned : null, waiting = !planned, n = 0, iso = null;
  const line = () => { if ($("#calLs")) $("#calLs").innerHTML = lessonsHtml(planned, n, iso, waiting); };
  const cal = bindCal(d.examDate, (k, day) => { n = k; iso = day; $("#calPlan").innerHTML = planHtml(k, day, d.pages); line(); $("#nextBtn").disabled = !day; });
  // the plan usually lands while the earlier steps are answered; ask until it does, only while this step is open
  let tries = 0;
  const poll = async () => {
    if (planned || !$("#calLs") || !d.orderToken) return;
    const r = await api("order_state", { orderToken: d.orderToken }).catch(() => null);
    if (r?.planned > 0) { planned = r.planned; const x = draft(); if (x) { x.planned = planned; saveDraft(x); } }
    else if (++tries < POLL_TRIES) return setTimeout(poll, POLL_MS);
    waiting = false; line();
  };
  poll();
  $("#nextBtn").onclick = async () => {
    const day = cal.get(); if (!day) return;
    const k = daysBetween(today(), day), cur = draft(), s = session();
    cur.examDate = day; cur.minutes = minutesFor(cur.pages, k); cur.days = 7; cur.dateSet = true;
    if (s) api("update_student", { session: s.token, examDate: day, minutes: cur.minutes, days: 7 }).catch(() => { });
    if (cur.signedIn) { store.del("draft"); return nav("#/wait"); }
    if (s?.guest) { cur.step = "account"; saveDraft(cur); return nav("#/wait"); } // a new visitor: the course and the first lesson come before the account
    // the student allowed notifications earlier (another subject, or on this site before): no need to ask, just subscribe
    if (pushState() === "granted" && !cur.push) cur.push = await subscribe(tutorName(cur.tutor)).catch(() => null);
    cur.step = showNotify(cur) ? "notify" : "account"; saveDraft(cur);
    nav("#/new/" + cur.step);
  };
}

/* ---------- step 3: tutor, a swipe carousel ---------- */
// Every tutor, Penny too. The list is drawn three times so the carousel wraps both ways: one swipe past the
// last tutor shows the first one, and the current tutor always sits in the middle with a neighbour on each side.
const pickable = () => TUTORS;
export function carouselHtml() {
  const one = copy => pickable().map((x, i) => `<div class="slot" data-i="${i}"${copy === 1 ? "" : ' aria-hidden="true"'}><div class="fig">${tutorArt(x.id)}</div></div>`).join("");
  return `<div class="car" id="car" dir="ltr">${one(0)}${one(1)}${one(2)}</div><div class="car-floor" aria-hidden="true"></div>
    <div class="tinfo"><b id="tName"></b><span class="ttag" id="tTag"></span></div><div class="dots" id="dots" aria-hidden="true">${pickable().map(() => "<i></i>").join("")}</div>`;
}
export function bindCarousel(startId, onChange) {
  const c = $("#car"), n = pickable().length, slots = [...c.children];
  let cur = -1, abs = -1, settle = null, raf = 0, touching = false;
  // Smooth on a phone (Marek, 2026-11-17, twice: "glitchy", then "it bites"). The figures used to be resized from JavaScript
  // on every scroll frame. His screen recording shows the swipe moving at 60 frames a second and the sizes changing at 30
  // (a phone saving battery runs scripts at half speed), so the figures stepped. Now the swipe only slides them (the
  // browser's own scrolling), and when another tutor reaches the middle, it grows and the last one shrinks through a CSS
  // transition, which the browser also runs by itself at full speed. Script only swaps the "on" class.
  let x0 = 0, W = 180, seenW = -1;
  // Layout sizes, not getBoundingClientRect: the centred pop-up opens at 94 % scale, and measuring during that zoom put
  // every tutor off-centre for good (Anna, 2026-12-02, "buggy" picker). .car is position:relative, so offsetLeft is in its content.
  const measure = () => { // x0: where slot 0's middle sits in the scrolled content; W: a slot's width
    W = slots[0].offsetWidth || 180; x0 = slots[0].offsetLeft + W / 2; seenW = c.clientWidth;
  };
  // how far to scroll so slot i sits exactly in the middle of the carousel
  const centre = i => { if (c.clientWidth !== seenW) measure(); return x0 + i * W - c.clientWidth / 2; };
  // the "on" figure is full size. instant: no transition (first paint, and the jump between copies below)
  const mark = (i, instant) => {
    if (i !== abs) {
      if (instant) c.classList.add("snap");
      slots[abs]?.classList.remove("on"); slots[i].classList.add("on"); abs = i;
      if (instant) { void c.offsetWidth; c.classList.remove("snap"); }
    }
    const t = i % n;
    if (t !== cur) { cur = t; $("#tName").textContent = pickable()[t].name; $("#tTag").textContent = persona(pickable()[t].id, "tag") || ""; [...$("#dots").children].forEach((d, j) => d.classList.toggle("on", j === t)); onChange(pickable()[t]); }
  };
  const track = () => {
    raf = 0;
    if (!c.isConnected) return; // the step was left before this frame (Back, or a fast test)
    if (c.clientWidth !== seenW) measure();
    mark(Math.max(0, Math.min(slots.length - 1, Math.round((c.scrollLeft + c.clientWidth / 2 - x0) / W))));
  };
  // Once the swipe has stopped on a copy and the figures have finished growing, jump to the same tutor in the middle copy.
  // The jump must look like nothing, so never mid-swipe, mid-snap or mid-transition.
  const recentre = () => {
    if (!c.isConnected || touching || (abs >= n && abs < 2 * n)) return;
    const j = abs % n + n;
    c.classList.add("snap");
    c.scrollLeft = centre(j); slots[abs].classList.remove("on"); slots[j].classList.add("on"); abs = j;
    void c.offsetWidth; c.classList.remove("snap");
  };
  const later = ms => { clearTimeout(settle); settle = setTimeout(recentre, ms); };
  const go = (k, smooth = true) => c.scrollTo({ left: centre(Math.max(0, Math.min(slots.length - 1, k))), behavior: smooth ? "smooth" : "auto" });
  // scrollend fires after momentum and snapping are done; where it doesn't exist (older Safari), wait for a quiet moment
  const hasEnd = "onscrollend" in window;
  c.addEventListener("scroll", () => { raf ||= requestAnimationFrame(track); clearTimeout(settle); if (!hasEnd) later(500); }, { passive: true });
  if (hasEnd) c.addEventListener("scrollend", () => later(400));
  c.addEventListener("touchstart", () => { touching = true; }, { passive: true });
  c.addEventListener("touchend", () => { touching = false; later(500); }, { passive: true });
  c.addEventListener("touchcancel", () => { touching = false; later(500); }, { passive: true });
  slots.forEach((s, i) => s.onclick = () => go(i));
  c.tabIndex = 0; c.onkeydown = e => { if (e.key === "ArrowRight") go(abs + 1); if (e.key === "ArrowLeft") go(abs - 1); };
  const startI = Math.max(0, pickable().findIndex(x => x.id === startId));
  mark(n + startI, true); // before the first paint, so the chosen tutor is never drawn small
  requestAnimationFrame(() => { go(n + startI, false); });
  return { get: () => pickable()[Math.max(0, cur)] };
}
function viewTutor() {
  const d = draft();
  view().innerHTML = frame("tutor", { title: t("tutorPick"), btn: "", body: `<div class="ob-mid">${carouselHtml()}</div>` });
  bindStepBack("tutor");
  if (d.signedIn) $("#stepBack").onclick = () => { store.del("draft"); nav("#/wait"); }; // another subject: it is building already
  const car = bindCarousel(d.tutor || "fox", x => { $("#nextBtn").textContent = t("tutorGo", { name: tutorWith(x.id) }); sfx.flip(); });
  $("#nextBtn").onclick = async () => {
    const x = car.get(), btn = $("#nextBtn");
    let cur = draft(); cur.tutor = x.id; saveDraft(cur);
    btn.disabled = true;
    try {
      // Level 1 has been building since the files step (queueNow); a draft from before that change queues here. The pick goes
      // on the student and the order; the builder publishes the course with it. Only this course's own session, never another.
      if (!cur.slug) cur = await queueNow(cur);
      const s = session();
      if (s?.slug === cur.slug) await api("update_student", { session: s.token, tutor: x.id });
      const y = draft(); y.step = y.signedIn ? "formats" : "ask"; saveDraft(y);
      nav(y.signedIn ? "#/new/formats" : "#/new/ask/1");
    } catch (e) { toast(errText(e.code)); btn.disabled = false; }
  };
}

/* ---------- step 4: where did you hear about us (Marek, 2026-11-15, like Duolingo's) ---------- */
// One tap and Next; "somewhere else" covers the rest, so nobody is stuck. The answer goes with the signup (pc_students.source),
// so the launch can tell which channel brings students. The free lessons are already building while the student answers.
const SRC_ICONS = {
  // the TikTok note: one shape three times (cyan up-left, red down-right, the ink one on top)
  tiktok: `<svg viewBox="0 0 24 24"><path fill="#25F4EE" transform="translate(2 1.7) scale(.8)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="#FE2C55" transform="translate(3.8 3.1) scale(.8)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/><path fill="currentColor" transform="translate(2.9 2.4) scale(.8)" d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/></svg>`,
  instagram: `<svg viewBox="0 0 24 24"><defs><radialGradient id="igG" cx="30%" cy="107%" r="150%"><stop offset="0" stop-color="#fdf497"/><stop offset=".05" stop-color="#fdf497"/><stop offset=".45" stop-color="#fd5949"/><stop offset=".6" stop-color="#d6249f"/><stop offset=".9" stop-color="#285AEB"/></radialGradient></defs><rect x="1.5" y="1.5" width="21" height="21" rx="6" fill="url(#igG)"/><rect x="5.6" y="5.6" width="12.8" height="12.8" rx="3.9" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="12" cy="12" r="3.1" fill="none" stroke="#fff" stroke-width="1.6"/><circle cx="15.9" cy="8.1" r=".95" fill="#fff"/></svg>`,
  youtube: `<svg viewBox="0 0 24 24"><rect x="1.5" y="5" width="21" height="14.5" rx="4.5" fill="#FF0033"/><path d="M10 9v6.5l5.6-3.25z" fill="#fff"/></svg>`,
  google: `<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.9a5 5 0 0 1-2.2 3.3v2.7h3.5c2.1-1.9 3.3-4.7 3.3-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.2-2.7l-3.5-2.7c-1 .6-2.2 1-3.7 1-2.9 0-5.3-1.9-6.2-4.5H2.2v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.8 14.1a6.6 6.6 0 0 1 0-4.2V7.1H2.2a11 11 0 0 0 0 9.8z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3.1.6 4.2 1.7l3.1-3.1A11 11 0 0 0 2.2 7.1l3.6 2.8C6.7 7.3 9.1 5.4 12 5.4z"/></svg>`,
  friend: `<svg viewBox="0 0 24 24"><circle cx="16.9" cy="8.6" r="3" fill="#FFB020"/><path d="M11.6 19.4a5.3 5.3 0 0 1 10.6 0 1.2 1.2 0 0 1-1.2 1.2h-8.2a1.2 1.2 0 0 1-1.2-1.2z" fill="#FFB020"/><circle cx="8.6" cy="7.6" r="3.7" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.2"/><path d="M1.8 19.3a6.8 6.8 0 0 1 13.6 0 1.3 1.3 0 0 1-1.3 1.3H3.1a1.3 1.3 0 0 1-1.3-1.3z" fill="var(--accent)" stroke="var(--surface)" stroke-width="1.2"/></svg>`,
  other: `<svg viewBox="0 0 24 24"><path d="M4 4.5h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8.5L6.5 21v-3.5H4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" fill="var(--accent)"/><circle cx="8" cy="11" r="1.3" fill="#fff"/><circle cx="12" cy="11" r="1.3" fill="#fff"/><circle cx="16" cy="11" r="1.3" fill="#fff"/></svg>`,
};
function viewSource() {
  const d = draft();
  let pick = SOURCES.includes(d.source) ? d.source : "";
  view().innerHTML = frame("source", { say: d.tutor, title: t("srcSay", { brand: t("brand") }), // one plain question (2026-12-04), not the tutor's quip
    btn: t("next"),
    body: `<div class="src-grid" id="src" role="radiogroup" aria-labelledby="obTitle">${SOURCES.map(s => `<button type="button" class="src" role="radio" aria-checked="${pick === s}" data-s="${s}"><span class="src-i" aria-hidden="true">${SRC_ICONS[s]}</span><b>${esc(t("src_" + s))}</b></button>`).join("")}</div>` });
  bindStepBack("source");
  const next = $("#nextBtn"); next.disabled = !pick;
  $("#src").onclick = e => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    pick = b.dataset.s; sfx.flip(); next.disabled = false;
    $$("#src .src").forEach(x => x.setAttribute("aria-checked", x.dataset.s === pick));
  };
  // arrow keys move the pick, like any radio group
  $("#src").onkeydown = e => {
    const k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (!k) return;
    e.preventDefault();
    const i = (Math.max(0, SOURCES.indexOf(pick)) + k + SOURCES.length) % SOURCES.length;
    $(`#src [data-s="${SOURCES[i]}"]`).click(); $(`#src [data-s="${SOURCES[i]}"]`).focus();
  };
  next.onclick = async () => {
    if (!pick) return;
    const x = draft(); x.source = pick; x.step = "school"; saveDraft(x);
    nav("#/new/school");
  };
}

/* ---------- step 4b: which school (Marek, 2026-12-05) ---------- */
// One more tap while the first lesson builds: the big Czech universities with their logos, a high school, or another school.
// A search field narrows the list. The answer goes with the signup (pc_accounts.school), like the source.
const schoolLogo = (id, short) => `<span class="sch-i" aria-hidden="true"><img src="img/schools/${id}.png" alt="" loading="lazy" data-l="${esc(short[0])}"></span>`;
function viewSchool() {
  const d = draft();
  const cc = C(), more = cc ? cc.more : SCHOOL_MORE; // a country start: its own schools, with a letter instead of a logo
  let pick = (cc ? slugsOf(country()) : SCHOOL_SLUGS).includes(d.school) ? d.school : "";
  const rows = [...(cc ? cc.schools : SCHOOLS).map(([id, short, name]) => [id, short, name, cc ? `<span class="sch-i" aria-hidden="true"><b>${esc(short[0])}</b></span>` : schoolLogo(id, short)]),
    ...more.map(id => [id, t("school_" + id), "", `<span class="sch-i sch-g" aria-hidden="true">${{ ss: "🏫", "us-cc": "📚", "br-formado": "⚖️" }[id] || "🎓"}</span>`])];
  view().innerHTML = frame("school", { say: d.tutor, title: t("schoolQ"), btn: t("next"),
    body: `<label class="sh-search sch-q"><input id="schQ" type="search" placeholder="${esc(t("schoolSearch"))}" aria-label="${esc(t("schoolSearch"))}" autocomplete="off"></label>
      <div class="sch-list" id="sch" role="radiogroup" aria-labelledby="obTitle">${rows.map(([id, short, name, ic]) => `<button type="button" class="sch" role="radio" aria-checked="${pick === id}" data-s="${id}" data-f="${esc((id + " " + short + " " + name).toLowerCase())}">${ic}<span class="sch-t"><b>${esc(short)}</b>${name ? `<small>${esc(name)}</small>` : ""}</span></button>`).join("")}</div>` });
  bindStepBack("school");
  // a logo that isn't there shows the short name's first letter
  $$("#sch img").forEach(im => im.onerror = () => { const b = document.createElement("b"); b.textContent = im.dataset.l; im.replaceWith(b); });
  const next = $("#nextBtn"); next.disabled = !pick;
  $("#sch").onclick = e => {
    const b = e.target.closest("[data-s]"); if (!b) return;
    pick = b.dataset.s; sfx.flip(); next.disabled = false;
    $$("#sch .sch").forEach(x => x.setAttribute("aria-checked", x.dataset.s === pick));
  };
  const fold = x => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  $("#schQ").oninput = e => { const q = fold(e.target.value.trim()); $$("#sch .sch").forEach(b => { b.hidden = !!q && !more.includes(b.dataset.s) && !fold(b.dataset.f).includes(q); }); };
  next.onclick = async () => {
    if (!pick) return;
    const x = draft(); x.school = pick; x.step = "date"; saveDraft(x);
    nav("#/new/date");
  };
}

/* ---------- step 5: reminders (Marek, 2026-11-15, like Duolingo's) ---------- */
// Explains the browser's question before it comes: a picture of the prompt with an arrow at "Allow". Browsers only show the
// real prompt after a tap, and a "Block" is for good, so the student should know what it is for. One reminder a day at 18:00,
// only on a day they haven't studied yet, and none after the exam. Skipped where push can't work (iPhone Safari in a tab).
// after: where it goes next when it isn't a setup step (#/remind, after the first lesson); without it, the account step.
function viewNotify(after) {
  const d = draft(), site = location.hostname.replace(/^www\./, "") || "kvizoo.com";
  const mock = `<div class="nf" aria-hidden="true"><div class="nf-box"><span class="nf-x">${CLOSE}</span><b class="nf-site">${esc(t("notifyWants", { site }))}</b>
    <span class="nf-row">${I('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>')}${esc(t("notifyShow"))}</span><div class="nf-btns"><span>${esc(t("notifyBlock"))}</span><span class="on">${esc(t("notifyAllow"))}</span></div></div>
    <svg class="nf-arrow" viewBox="0 0 40 56"><path d="M20 52V8M6 22 20 6l14 16" fill="none" stroke="currentColor" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  view().innerHTML = frame("notify", { say: d.tutor, title: persona(d.tutor, "notify") || t("notifySay"), btn: t("notifyGo"), skip: t("notifySkip"),
    body: `${mock}<p class="ob-note">${esc(t("notifyNote", { time: remindTime() }))}</p>` });
  bindStepBack("notify");
  const done = () => { const x = draft(); x.notifyAsked = true; if (after) { saveDraft(x); return after(); } x.step = "account"; saveDraft(x); nav("#/new/account"); };
  if (after) $("#stepBack").onclick = done;
  $("#nextBtn").onclick = async () => {
    const btn = $("#nextBtn"); btn.disabled = true;
    const sub = await askPush(tutorName(d.tutor)).catch(() => null);
    if (sub) { const x = draft(); x.push = sub; saveDraft(x); toast(t("notifyOn", { time: remindTime() })); }
    done();
  };
  $("#skipBtn").onclick = done;
}

// #/remind (2026-12-04, like Duolingo): right after the first lesson a new visitor is asked about the daily reminder, once,
// before the save screen. The subscription waits in the draft and goes to pc-api with the account (viewSave). The iPhone
// app asks with its own sheet over the reward (course.js remindAsk), and a browser that can't do push skips straight on.
function viewRemind() {
  hideNav(); plain();
  const d = draft();
  if (!session()?.guest || !d?.orderToken || d.notifyAsked || !showNotify(d)) return nav("#/save");
  viewNotify(() => nav("#/save"));
}

/* ---------- account, while the free lesson builds (not counted in the progress bar) ---------- */
// Three short screens instead of one long form (Marek, 2026-11-17: "too crowded"), each on its own address so Back works:
//   #/new/account          two buttons: sign up with Google, or create a new account
//   #/new/account/form     name, e-mail, password (the e-mail path only)
//   #/new/account/details  year of birth (a wheel, 15+ only), optional phone, the privacy tick, then signup
// Google skips the middle one. The price and the course summary are gone from here: they come after the free lesson, in
// the store. The Google token and the password live only in this page's memory, so a reload starts at the two buttons
// again, with the name, e-mail and year kept in the draft.
const acct = { gTok: null, gName: "", pass: "", err: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const keepAcc = more => { const x = draft(); if (x) { x.acc = { ...x.acc, ...more }; saveDraft(x); } };
// An error that belongs to another screen of the three (an expired Google token, an e-mail that already has an account)
// is shown there once.
function accErr() {
  const el = $("#err"), code = acct.err; acct.err = "";
  const show = c => { el.textContent = errText(c); el.hidden = false; sfx.wrong(); el.scrollIntoView({ block: "center" }); };
  if (code) show(code);
  return show;
}
function viewAccount(sub) {
  const d = draft();
  if (session()?.guest && sub !== "details") return nav("#/save");
  if (!d.slug) api("queue_free", { orderToken: d.orderToken }).then(r => { const x = draft(); if (x) { x.slug = r.slug; saveDraft(x); } }).catch(e => fail($("#err"), e));
  if (sub === "form") return accForm(d);
  if (sub === "details") {
    const a = d.acc || {};
    if (acct.gTok || (a.name?.trim() && EMAIL_RE.test(a.email || "") && acct.pass.length >= 8)) return accDetails(d);
  }
  if (sub) return nav("#/new/account");
  accChoice(d);
}
function accChoice(d) {
  acct.gTok = null;
  view().innerHTML = frame("account", { title: t("accTitle"), sub: t("accSub"), btn: t("accNew"), btnId: "newAcc", pre: G_BOX(true),
    after: `<p class="ob-note c">${t("accHave")} <a href="#/login">${t("accLogin")}</a></p>`,
    body: `<div class="ob-mid acc-art" aria-hidden="true">${tutorArt(d.tutor || "penny", "", "happy")}</div><p class="ob-err" id="err" hidden role="alert"></p>` });
  bindStepBack("account");
  accErr();
  $("#newAcc").onclick = () => nav("#/new/account/form");
  googleButton($("#gBox"), token => {
    const c = tokenClaims(token);
    acct.gTok = token; acct.pass = "";
    acct.gName = (c.given_name || c.name || "").trim(); // what the tutor will call the student
    nav("#/new/account/details");
  }, true);
}
function accForm(d) {
  const a = { ...d.acc }, c = store.get("quiz", null)?.contact;
  if (!a.email && c?.kind === "email") a.email = c.v; // the address from the contact step, so it isn't typed twice
  acct.gTok = null;
  view().innerHTML = frame("account", { title: t("accNewTitle"), btn: t("next"),
    body: `<form id="f" class="ob-form" novalidate>
      <label class="ob-lbl" for="aName">${t("accName")}</label><input class="ob-in" id="aName" autocomplete="given-name" maxlength="80" placeholder="${t("accNamePh")}" value="${esc(a.name || "")}">
      <label class="ob-lbl" for="aEmail">${t("accEmail")}</label><input class="ob-in" id="aEmail" type="email" autocomplete="email" maxlength="200" placeholder="${t("accEmailPh")}" value="${esc(a.email || "")}">
      <label class="ob-lbl" for="aPass">${t("accPass")}</label><input class="ob-in" id="aPass" type="password" autocomplete="new-password" maxlength="200" placeholder="${t("accPassPh")}" value="${esc(acct.pass)}">
      <p class="ob-err" id="err" hidden role="alert"></p>
    </form>` });
  $("#nextBtn").setAttribute("form", "f"); $("#nextBtn").type = "submit";
  $("#stepBack").onclick = () => nav("#/new/account");
  const show = accErr();
  // Remembers the name and e-mail on this device, never the password, so a reload doesn't lose them.
  const keep = () => keepAcc({ name: $("#aName").value, email: $("#aEmail").value });
  $("#aName").oninput = $("#aEmail").oninput = keep;
  $("#f").onsubmit = e => {
    e.preventDefault(); $("#err").hidden = true;
    const name = $("#aName").value.trim(), email = $("#aEmail").value.trim(), pass = $("#aPass").value;
    if (!name) return show("bad_name");
    if (!EMAIL_RE.test(email)) return show("bad_email");
    if (pass.length < 8) return show("bad_password");
    keepAcc({ name, email }); acct.pass = pass;
    nav("#/new/account/details");
  };
  if (matchMedia("(hover:hover)").matches) $(!a.name ? "#aName" : !a.email ? "#aEmail" : "#aPass").focus(); // a phone would throw its keyboard over the screen before it is read
}
function accDetails(d) {
  const a = d.acc || {}, y = new Date().getFullYear(), g = !!acct.gTok, gMail = g ? tokenClaims(acct.gTok).email || "" : "";
  // After Google nothing about Google is shown (Marek, 2026-11-17): the tap already said who it is. The name comes from the
  // Google account; only an account with no name at all is asked for one. Back goes to the two buttons.
  const who = g && !acct.gName ? `<label class="ob-lbl" for="aName">${t("accName")}</label><input class="ob-in" id="aName" autocomplete="given-name" maxlength="80" placeholder="${t("accNamePh")}" value="${esc(a.name || "")}">` : "";
  view().innerHTML = frame("account", { title: t("accLastTitle"), btn: t("accGo"),
    body: `<form id="f" class="ob-form" novalidate>${who}
      <label class="ob-lbl" id="aYearLbl" for="aYear">${t("accYear")} <span>${t("accYearHint")}</span></label>
      <button type="button" class="ob-in ob-pick" id="aYear" aria-haspopup="dialog"><span id="aYearV"></span>${CHEV_DOWN}</button>
      <label class="ob-lbl" for="aPhone">${t("accPhone")} <span>${t("accOptional")}</span></label><input class="ob-in" id="aPhone" type="tel" autocomplete="tel" maxlength="20" placeholder="${C()?.phone || "+420 777 123 456"}" value="${esc(store.get("quiz", null)?.contact?.kind === "phone" ? store.get("quiz").contact.v : "")}">
      <label class="ob-check"><input type="checkbox" id="aPrivacy"><span>${t("accPrivacy").replace("%", `<a href="#/privacy" target="_blank" rel="noopener">${t("accPrivacyLink")}</a>`)}</span></label>
      <label class="ob-check"><input type="checkbox" id="aMkt"><span>${t("accMarketing")}</span></label>
      <p class="ob-err" id="err" hidden role="alert"></p>
    </form>` });
  $("#nextBtn").setAttribute("form", "f"); $("#nextBtn").type = "submit";
  const backTo = g ? "#/new/account" : "#/new/account/form";
  $("#stepBack").onclick = () => nav(backTo);
  const show = accErr();
  // Year of birth: a tap on the field opens a pop-up with a wheel of years (Marek, 2026-11-17). The newest year on it is the
  // one that makes the student 15 this year, counted from today (pc-api checks the same way and still answers too_young).
  // Nothing is picked until the student picks; the wheel opens 20 years back, since most buyers are at university.
  const maxY = y - MIN_AGE, minY = y - 100, ok = n => n >= minY && n <= maxY;
  let year = ok(Math.round(+a.year)) ? Math.round(+a.year) : 0;
  const showYear = () => { $("#aYearV").textContent = year || t("accYearPick"); $("#aYear").classList.toggle("empty", !year); };
  showYear();
  $("#aYear").onclick = () => {
    const sh = sheet(`<h2 class="sh-h" id="ywH">${esc(t("accYear"))}</h2><div id="yw"></div><button class="btn-p" id="ywOk">${esc(t("done"))}</button>`, { mid: true, onClose: () => $("#aYear")?.focus() });
    const wheel = yearWheel($("#yw"), { min: minY, max: maxY, value: year || y - 20, rows: 5, labelledby: "ywH" });
    const take = () => { year = wheel.get(); keepAcc({ year: String(year) }); showYear(); $("#err").hidden = true; sh.close(); };
    $("#ywOk").onclick = take;
    wheel.el.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); take(); } });
    wheel.el.focus({ preventScroll: true });
  };
  if (who) $("#aName").oninput = () => keepAcc({ name: $("#aName").value });
  // the answer from the "where did you hear about us" step (older drafts kept it on this form)
  const source = [d.source, a.source].find(x => SOURCES.includes(x)) || "";
  $("#f").onsubmit = async e => {
    e.preventDefault(); $("#err").hidden = true;
    const cur = draft()?.acc || {};
    const v = { name: (g ? acct.gName || $("#aName").value : cur.name || "").trim(), ...(g ? { google: acct.gTok } : { email: (cur.email || "").trim(), password: acct.pass }), birthYear: year, phone: $("#aPhone").value.trim(), privacy: $("#aPrivacy").checked, marketing: $("#aMkt").checked, source, ...(SCHOOL_SLUGS.includes(d.school) ? { school: d.school } : {}) };
    if (!v.name) return show("bad_name");
    if (!year) return show("bad_year");
    if (y - v.birthYear < MIN_AGE) return show("too_young");
    if (v.phone && !/^\+?\d{9,15}$/.test(v.phone.replace(/[\s()-]/g, ""))) return show("bad_phone");
    if (!v.privacy) return show("no_privacy");
    const btn = $("#nextBtn"); btn.disabled = true; btn.textContent = t("storeBuying");
    try {
      const invite = store.get("invite") || undefined; // a friend link's code, from this visit or an earlier one
      const r = await api("signup", { orderToken: draft().orderToken, ...v, invite });
      if (invite) giftSaid(r.gift);
      store.set("session", { token: r.session, slug: r.slug });
      store.set("email", g ? gMail : v.email); store.set("name", v.name);
      // the reminder subscription from the notifications step can only be saved once there is an account
      const push = draft()?.push;
      if (push) sendSub(r.session, push).catch(() => { });
      store.del("draft");
      acct.gTok = null; acct.pass = "";
      resetCourse(); // the course loaded as a guest still says "not paid": a gift (or Pro) must show on the map at once
      confetti(); sfx.done();
      nav("#/wait");
    } catch (er) {
      // the token lasts an hour: past that, back to the two buttons. A problem with the e-mail, name or password: back to that form.
      if (g && er.code === "bad_google") { acct.gTok = null; acct.err = er.code; return nav("#/new/account"); }
      if (!g && ["email_taken", "bad_email", "bad_password", "bad_name"].includes(er.code)) { acct.err = er.code; return nav("#/new/account/form"); }
      fail($("#err"), er); btn.disabled = false; btn.textContent = t("accGo");
    }
  };
}

/* ---------- save your progress, after the first lesson (Marek, 2026-12-02; no code since 2026-12-03) ---------- */
// "Right after the onboarding lesson, we show how well they did, and then we ask them to create the account to not lose the
// progress." The result and the plan come first, then one screen: name, email, password, year of birth and the privacy tick.
// The account is made at once (signup, on the guest's own student, so the lesson stays). Anna (2026-12-03) got stuck on the
// emailed code, so there is none here. The button repeats the email, so a typo shows before it counts. An email that already
// has an account signs in with the typed password, or asks for that account's password. "Later" goes to the course.
function viewSave() {
  hideNav(); plain();
  const s = session(), d = draft();
  if (!s?.guest || !d?.orderToken) return nav(s ? homeOf() : "#/");
  const res = store.get("firstResult", null), a = d.acc || {}, y = new Date().getFullYear();
  const n = d.examDate ? daysBetween(today(), d.examDate) : 0;
  const rows = [res ? [doneIcon, t("saveDid", { pct: res.pct }), t("saveReady", { n: res.ready })] : null,
    n > 0 ? [calIcon(), t("savePlan", { when: inDays(n) }), t("saveMin", { min: d.minutes || 20 })] : null].filter(Boolean);
  // Two steps on one screen, like Duolingo's profile screen (Marek, 2026-12-06: no scrolling in the onboarding): first only
  // the result and the ways in (Apple in the iPhone app, Google on the web, Continue with email); the form opens on its tap.
  view().innerHTML = frame("save", { say: d.tutor || "penny", title: t(res ? "saveTitle" : "saveFirstTitle"), btn: t("saveEmail"), btnId: "svGo",
    pre: isApp() ? A_BOX(true) : inAppBrowser() ? "" : G_BOX(true),
    body: `<div class="sv-pick">${rows.map(([i, b, sm]) => `<div class="cal-plan sv-row">${i}<div class="t"><b>${esc(b)}</b><span>${esc(sm)}</span></div></div>`).join("")}
      <p class="ob-sub">${esc(t(res ? "saveSub" : "saveFirstSub"))}</p></div>
      <div id="svBox"><form id="f" class="ob-form" novalidate>
      <label class="ob-lbl" for="aName">${t("accName")}</label><input class="ob-in" id="aName" autocomplete="given-name" maxlength="80" placeholder="${t("accNamePh")}" value="${esc(a.name || "")}">
      <label class="ob-lbl" for="aEmail">${t("accEmail")}</label><input class="ob-in" id="aEmail" type="email" inputmode="email" autocomplete="email" autocapitalize="off" spellcheck="false" maxlength="200" placeholder="${t("accEmailPh")}" value="${esc(a.email || "")}">
      <label class="ob-lbl" for="aPass">${t("accPass")}</label><input class="ob-in" id="aPass" type="password" autocomplete="new-password" minlength="8" maxlength="200" placeholder="${t("accPassPh")}">
      <label class="ob-lbl" id="aYearLbl" for="aYear">${t("accYear")} <span>${t("accYearHint")}</span></label>
      <button type="button" class="ob-in ob-pick" id="aYear" aria-haspopup="dialog"><span id="aYearV"></span>${CHEV_DOWN}</button>
      <label class="ob-check"><input type="checkbox" id="aPrivacy"><span>${t("accPrivacy").replace("%", `<a href="#/privacy" target="_blank" rel="noopener">${t("accPrivacyLink")}</a>`)}</span></label>
      <label class="ob-check"><input type="checkbox" id="aMkt"><span>${t("accMarketing")}</span></label>
      <button type="submit" hidden></button><p class="ob-err" id="err" hidden role="alert"></p></form></div>` });
  const later = () => { window.pcHit?.("/app/save-later"); nav("#/s/" + s.slug); };
  const root = $(".ob"), go = $("#svGo");
  const formOpen = () => root.classList.contains("sv-form");
  // the form: Back returns to the choices; Apple's sign-up opens it too when it still needs the year or the tick
  const openForm = () => { if (formOpen()) return; root.classList.add("sv-form"); $("#stepBack").innerHTML = BACK; go.onclick = send; label(); window.pcHit?.("/app/save-email"); $("#aName").focus({ preventScroll: true }); };
  const closeForm = () => { root.classList.remove("sv-form"); $("#stepBack").innerHTML = CLOSE; $("#err").hidden = true; go.onclick = openForm; go.textContent = t("saveEmail"); };
  // No "Later" (Marek, 2026-12-09: "make the account just before their first lesson, so we at least have the contact"; 9 of 21
  // visitors in a week skipped it). The cross goes back a step instead of on to the course.
  $("#stepBack").onclick = () => formOpen() ? closeForm() : (window.pcHit?.("/app/save-back"), store.get("afterSave", "") ? (store.del("afterSave"), nav("#/s/" + s.slug)) : history.length > 1 ? history.back() : nav("#/"));
  const show = c => { if (!formOpen() && $("#svBox #aName")) openForm(); const el = $("#err"); el.textContent = errText(c); el.hidden = false; sfx.wrong(); el.scrollIntoView({ block: "center" }); };
  const maxY = y - MIN_AGE, minY = y - 100, ok = v => v >= minY && v <= maxY;
  let year = ok(Math.round(+a.year)) ? Math.round(+a.year) : 0;
  const showYear = () => { $("#aYearV").textContent = year || t("accYearPick"); $("#aYear").classList.toggle("empty", !year); };
  showYear();
  $("#aYear").onclick = () => {
    const sh = sheet(`<h2 class="sh-h" id="ywH">${esc(t("accYear"))}</h2><div id="yw"></div><button class="btn-p" id="ywOk">${esc(t("done"))}</button>`, { mid: true, onClose: () => $("#aYear")?.focus() });
    const wheel = yearWheel($("#yw"), { min: minY, max: maxY, value: year || y - 20, rows: 5, labelledby: "ywH" });
    const take = () => { year = wheel.get(); keepAcc({ year: String(year) }); showYear(); $("#err").hidden = true; sh.close(); };
    $("#ywOk").onclick = take;
    wheel.el.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); take(); } });
    wheel.el.focus({ preventScroll: true });
  };
  // the typed email on the button: "Save to ema@gmial.com" is easy to catch before it counts
  const label = () => { if (!formOpen()) return; const e = $("#aEmail").value.trim(); go.innerHTML = `<span class="sv-to">${esc(EMAIL_RE.test(e) ? t("saveTo", { email: e }) : t("saveGo"))}</span>`; };
  $("#aName").oninput = () => keepAcc({ name: $("#aName").value });
  $("#aEmail").oninput = () => { keepAcc({ email: $("#aEmail").value }); label(); };
  const source = SOURCES.includes(d.source) ? d.source : "", school = [...SCHOOL_SLUGS, ...ALL_SLUGS].includes(d.school) ? d.school : undefined;
  const saved = async (r, email, name) => {
    const invite = store.get("invite");
    if (invite) giftSaid(r.gift);
    store.set("session", { token: r.session, slug: r.slug || r.student.slug });
    store.set("email", email); if (name) store.set("name", name);
    const x = draft();
    if (x?.push) sendSub(r.session, x.push).catch(() => { });
    if (!r.existing) saveLead(email, n, x?.pages);
    store.del("draft"); store.del("firstResult");
    resetCourse(); confetti(); sfx.done();
    const next = store.get("afterSave", ""); store.del("afterSave"); // the round they tapped before the account (course.js)
    nav(next && next.startsWith("#/s/" + (r.slug || r.student.slug) + "/") ? next : "#/wait");
  };
  const signIn = async (email, password) => saved(await api("login", { email, password, orderToken: d.orderToken }), email);
  // The email has an account: its password, on this same screen (Forgot password and another email are one tap away).
  const askPass = email => {
    $("#gBox")?.remove(); $("#aBox")?.remove();
    $("#svBox").innerHTML = `<form id="f" class="ob-form" novalidate><p class="ob-sub">${t("saveHave", { email: `<b>${esc(email)}</b>` })}</p>
      <input class="ob-in" id="aPass" type="password" autocomplete="current-password" maxlength="200" placeholder="${t("accPass")}" aria-label="${t("accPass")}">
      <button type="submit" hidden></button><p class="ob-err" id="err" hidden role="alert"></p></form>
      <p class="ob-note c"><a href="#/forgot" id="forgot">${t("forgotLink")}</a> · <a href="#" id="svOther">${t("codeChange")}</a></p>`;
    go.textContent = t("loginGo");
    $("#forgot").onclick = () => { forgotEmail = email; };
    $("#svOther").onclick = e => { e.preventDefault(); viewSave(); };
    const pass = $("#aPass"); pass.focus();
    const submit = async () => {
      $("#err").hidden = true;
      if (!pass.value) return pass.focus();
      waiting(go, true);
      try { await signIn(email, pass.value); } catch (er) { waiting(go, false); show(er.code || er.message); pass.select(); }
    };
    go.onclick = submit; $("#f").onsubmit = e => { e.preventDefault(); submit(); };
  };
  const send = async () => {
    $("#err").hidden = true;
    const name = $("#aName").value.trim(), email = $("#aEmail").value.trim(), password = $("#aPass").value;
    if (!name) return show("bad_name");
    if (!EMAIL_RE.test(email)) return show("bad_email");
    if (password.length < 8) return show("bad_password");
    if (!year) return show("bad_year");
    if (y - year < MIN_AGE) return show("too_young");
    if (!$("#aPrivacy").checked) return show("no_privacy");
    keepAcc({ name, email });
    waiting(go, true);
    try {
      return await saved(await api("signup", { orderToken: d.orderToken, name, email, password, birthYear: year, privacy: true, marketing: $("#aMkt").checked, source, school, invite: store.get("invite") || undefined }), email, name);
    } catch (er) {
      if (er.code !== "email_taken") { waiting(go, false); return show(er.code || er.message); }
    }
    // the email has an account already: the password just typed may well be its password
    try { await signIn(email, password); } catch { waiting(go, false); askPass(email); }
  };
  go.onclick = openForm;
  $("#f").onsubmit = e => { e.preventDefault(); send(); };
  // Apple, in the iPhone app: one tap signs in an account that already has this Apple id or address, and the lesson goes on
  // it. A new account still needs the year and the privacy tick from this form (pc-api says which is missing; no password);
  // the name is the one typed, or the one Apple gives on the first sign-in. The same token is sent again once fixed.
  appleButton(async () => {
    $("#err").hidden = true;
    let a;
    try { a = await appleAuth(true); } catch (er) { return show(er.code); }
    if (!a) return;
    if (!$("#aName").value.trim() && a.givenName) { $("#aName").value = a.givenName; keepAcc({ name: a.givenName }); }
    const name = $("#aName").value.trim();
    try {
      const r = await api("apple", { apple: a.token, authorizationCode: a.code, orderToken: d.orderToken, name, birthYear: year || undefined, privacy: $("#aPrivacy").checked, marketing: $("#aMkt").checked, source, school, invite: store.get("invite") || undefined });
      appleTok = null;
      await saved(r, r.email, name);
    } catch (er) {
      if (er.code === "bad_apple") appleTok = null;
      show(er.code || er.message);
    }
  });
  // Google, outside the in-app browsers: the old details screen asks the year and the tick, then signs up.
  if (!inAppBrowser()) googleButton($("#gBox"), token => {
    const c = tokenClaims(token);
    acct.gTok = token; acct.pass = ""; acct.gName = (c.given_name || c.name || "").trim();
    const x = draft(); x.step = "account"; saveDraft(x);
    nav("#/new/account/details");
  }, true);
}

/* ---------- Plus, benefits first (levels on demand step 2, Marek 2026-12-06) ----------
   Every way to Plus from a course made of levels (the energy sheet, out of energy, Settings) lands here first: what Plus
   gives and what staying free means, never a price. "Continue" opens the prices (#/unlock). Only the real plan features:
   unlimited energy (how many levels are built ahead is ours, never shown to students), the plan's slides for new subjects (store.config.json slides). */
const PLUS_SEEN = "plusSeen"; // sessionStorage: the benefits were shown in the last 30 min, so #/unlock shows prices
const plusSeen = () => { try { return Date.now() - Number(sessionStorage.getItem(PLUS_SEEN) || 0) < 30 * 60e3; } catch { return false; } };
async function viewPlus() {
  hideNav(); plain();
  const s = session(); if (!s) return nav("#/login");
  view().innerHTML = skeleton();
  const [cfg, st, info] = await Promise.all([storeConfig(), api("status", { session: s.token }).catch(e => e), storeInfo(s.slug)]);
  if (st.status === 401) { store.del("session"); return nav("#/login"); }
  if (st.pro?.active || !info?.levels) return nav(info?.levels ? "#/s/" + s.slug : "#/unlock"); // unlimited already, or an older course: its store as before
  // Benefits first, one at a time, then Free vs Plus, then prices (Duolingo's Super flow as Marek recorded it, Dec 2026,
  // in our calm style): Penny instead of the owl, and only true claims (no "4.2x more likely"; the student's own exam instead).
  const art = tutorArt(info.tutor || "penny", "pl-art", "happy");
  // Twinkles round Penny, and the whole Kvizoo gang cheering over the table (Duolingo's Super screens are a bold full-bleed sky
  // with the mascot big; ours are the Kvizoo animals, Marek 2026-12-06).
  const tw = [[-18, 8, 0], [112, -6, .7], [128, 96, 1.3], [-24, 104, 1.9], [54, -26, 2.4]].map(([x, y, d]) => `<i class="pl-tw" style="left:${x}%;top:${y}%;--d:${d}s">✦</i>`).join("");
  const me = info.tutor || "penny", gang = ["bear", "fox", "cat", "pig", "frog", "panda", "penny"].filter(id => id !== me).slice(0, 6);
  const crowd = `<div class="pl-crowd" aria-hidden="true">${[...gang.slice(0, 3), me, ...gang.slice(3)].map((id, i) => `<span class="${id === me ? "c" : ""}" style="--i:${i}">${tutorArt(id, "pl-ani", "happy")}</span>`).join("")}</div>`;
  const orb = `<div class="pl-orb"><svg class="pl-ring" viewBox="0 0 120 120"><circle cx="60" cy="60" r="52"/><circle class="pl-fill" cx="60" cy="60" r="52" pathLength="100"/></svg>${art}<b class="pl-badge pl-morph"><span class="pl-25"><svg class="pl-bolt2" viewBox="0 0 24 24"><path d="M13.2 2.6 5.6 13a.9.9 0 0 0 .73 1.43h4.37l-1.36 6.2c-.2.92.98 1.45 1.53.69l7.6-10.4a.9.9 0 0 0-.73-1.43h-4.37l1.36-6.2c.2-.92-.98-1.45-1.53-.69Z" fill="currentColor" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg></span><span class="pl-inf"><svg class="pl-loop" viewBox="0 0 44 24"><path pathLength="100" d="M22 12C18 6 14 4 10.5 4a8 8 0 0 0 0 16C14 20 18 18 22 12s8-8 11.5-8a8 8 0 0 1 0 16C30 20 26 18 22 12z"/></svg></span></b>${tw}</div>`;
  const row = (name, free, plus, i) => `<tr style="--i:${i}"><th scope="row">${esc(name)}</th><td>${free}</td><td class="pl-p"><span>${plus}</span></td></tr>`;
  const yes = `<span class="pl-y" aria-label="✓">${ic.check}</span>`, no = `<span class="pl-no" aria-label="–">–</span>`;
  const table = `<table class="pl-cmp"><thead><tr><td></td><th scope="col">${t("plusFree")}</th><th scope="col" class="pl-p"><span>Plus</span></th></tr></thead><tbody>
    ${row(t("plusRowLearn"), yes, yes, 0)}${row(t("plusB1"), no, yes, 1)}${row(t("jumpRow"), no, yes, 2)}</tbody></table>`;
  const exam = info.exam && info.left > 0;
  const steps = [
    { hero: orb, h: t("plusB1"), sub: t("plusB1s") },
    { hero: "", h: exam ? t("plusCmpExam", { d: daysTxt(info.left) }) : t("plusCmpH"), sub: "", body: `<div class="pl-card">${crowd}${table}</div><p class="pl-note">${esc(t("plusFreeLine"))}</p>` },
  ];
  let k = 0;
  const draw = () => {
    const x = steps[k];
    view().innerHTML = `<div class="ob pl pl-s${k}"><div class="ob-hd"><button class="ob-bk" id="stepBack" aria-label="${t(k ? "back" : "close")}">${k ? BACK : CLOSE}</button>
      <div class="pl-dots" aria-hidden="true">${steps.map((_, i) => `<i class="${i === k ? "on" : ""}"></i>`).join("")}</div>${k < steps.length - 1 ? `<button class="pl-skip" id="plSkip" type="button">${t("plusSkip")}</button>` : `<span class="ob-bkpad"></span>`}</div>
      <div class="pl-body">${x.hero ? `<div class="pl-hero" aria-hidden="true">${x.hero}</div>` : ""}<h1 class="ob-h pl-h">${esc(x.h)}</h1>${x.sub ? `<p class="ob-sub pl-sub">${esc(x.sub)}</p>` : ""}${x.body || ""}</div>
      <div class="ob-foot pl-foot"><button class="btn-p" id="plGo">${t("cont")}</button></div></div>`;
    $("#stepBack").onclick = () => { if (k) { k--; draw(); } else nav("#/s/" + s.slug); };
    const prices = () => { try { sessionStorage.setItem(PLUS_SEEN, String(Date.now())); } catch { } nav("#/unlock"); };
    // A quiet way past the benefits on every step: a paywall that can't be skipped wears students out (Duolingo's critics).
    const skip = $("#plSkip"); if (skip) skip.onclick = prices;
    $("#plGo").onclick = () => { if (k < steps.length - 1) { k++; return draw(); } prices(); };
  };
  draw();
}

/* ---------- unlock: the store, after the free lessons ---------- */
// What Apple asks to show next to an auto-renewable subscription's buy button (3.1.2): that it renews monthly until cancelled
// in Apple ID settings, with Terms (EULA) and Privacy links, and a Restore purchases link.
const appleTerms = () => `<p class="ob-note c st-apple">${esc(t("iapTerms"))} <a href="#/terms" target="_blank" rel="noopener">${t("footTerms")}</a> · <a href="#/privacy" target="_blank" rel="noopener">${t("footPrivacy")}</a> · <a href="#" id="iapRestore">${esc(t("iapRestore"))}</a></p>`;
const fmtN = n => Number(n || 0).toLocaleString(lang());
const UNITS_SHOWN = 3; // chapters listed before "show all", so the page fits one screen (Marek, 2026-11-12: "too long")
async function viewUnlock() {
  hideNav(); plain();
  if (session()?.guest && draft()?.orderToken) return nav("#/save"); // buying needs an account: a visitor who only played the free lesson saves first
  const s = session(); if (!s) return nav("#/login");
  // render() has already dropped the map's layout class, so the old map would show squeezed while this loads
  view().innerHTML = skeleton();
  const [cfg, st, info, iap] = await Promise.all([storeConfig(), api("status", { session: s.token }).catch(e => e), storeInfo(s.slug), isApp() ? iapProducts() : null]);
  if (st.status === 401) { store.del("session"); return nav("#/login"); }
  // A course of levels: the benefits come first, prices only after "Continue" there (never prices first, Marek 2026-12-06).
  if (info?.levels && !st.pro?.active && !st.paid && !plusSeen()) return nav("#/plus");
  // Paid already (a gift, Pro, or another tab): the map's copy of the course is stale, so it loads again instead of sending
  // the student back to the same locked lessons (Anna, 2026-12-02, bounced map -> store -> map a dozen times).
  if (st.paid) { resetCourse(); if (st.building) toast(t("restBuilding")); return nav("#/s/" + s.slug); }
  document.body.classList.add("store");
  // The server's payment mode wins, so the page can never say "buy" while a click is free (or "test" while Stripe charges).
  // store.config.json's testMode is only the fallback for an older pc-api that doesn't report it.
  const testMode = st.payments ? st.payments === "test" : !!cfg.testMode;
  const L = o => o?.[lang()] || o?.en || o?.cs, left = info?.left;
  // Reasons on the left (above on a phone) and one buy panel: pick a plan, tick the consent, one button.
  // PRO is pre-picked: most buyers are days before one exam (research 2026-11-11). The only urgency is the student's own exam date.
  // Czech courses pay in Kč, every other language in $; a running subscription keeps its own currency.
  const pro = st.pro?.active ? st.pro : null, need = info?.pages || 0, cur = pro?.currency || st.currency || "czk";
  const proOpen = !!pro && pro.slidesLeft >= need;
  // In the app, plans are sold only through In-App Purchase (Apple 3.1.1), at Apple's prices for the student's storefront
  // (iap: StoreKit's products). A plan bought on the web still opens the subject here (3.1.3(b)), but the app never sells
  // on top of it (no second subscription, no upgrade): that stays on the web. No App Store (products not loading): nothing to buy.
  const apple = isApp() && !!iap && (!pro || pro.store === "apple");
  // No App Store products (offline, or App Store Connect not ready): the plans still show, with a note and Try again, so the
  // student always sees there is Plus and Max (Marek, 2026-12-05: "I don't see an option to upgrade"). Never a web link (3.1.1).
  const noStore = isApp() && !pro && !apple;
  const upsell = !!pro && !proOpen && pro.plan === "pro" && (!isApp() || apple); // contextual: this subject is what doesn't fit, MAX is what fits it
  const plans = cfg.plans;
  // Pricing of 2026-12-03: a Plus | Max switch, then Yearly (pre-picked, shown per month) and Monthly. Plus yearly has a 7-day trial.
  let pick = upsell ? "max" : (plans.find(p => p.default) || plans[0])?.id, per = "year";
  const planOf = id => plans.find(p => p.id === id);
  const appleOf = (p, i) => iap?.[i === "year" ? p.id + "_year" : p.id] || null;
  const priceOf = (p, i = "month") => apple ? appleOf(p, i)?.displayPrice || "" : money(p, cur, i);
  // A yearly price as a month's share (999 Kč → 83 Kč): StoreKit's number in its own currency in the app.
  const perMonth = p => { if (!apple) return money(p, cur, "year", 12); const x = appleOf(p, "year"); try { return x ? new Intl.NumberFormat(lang(), { style: "currency", currency: x.currency, maximumFractionDigits: x.currency === "CZK" ? 0 : 2 }).format(Math.round(x.price / 12 * (x.currency === "CZK" ? 1 : 100)) / (x.currency === "CZK" ? 1 : 100)) : ""; } catch { return ""; } };
  const hasYear = p => apple ? !!appleOf(p, "year") : !!p?.price?.year;
  const amount = (p, i = pro?.interval || "month") => { if (i === "week" && !p?.price?.week) i = "month"; return `${priceOf(p, i)} / ${t(i === "year" ? "stYearShort" : i === "week" ? "stWeekShort" : "stMonthShort")}`; };
  // Price test (pro.js PRICE_TEST): group B sees Yearly + Weekly instead of Yearly + Monthly, on the web only (no App Store product).
  const weekOn = p => !apple && st.pro?.priceTest === "B" && !!p?.price?.week;
  const trialOk = !st.pro || st.pro.trialOk !== false; // Apple decides for itself in the app; the web gives it to an account that never had a plan
  const trialNow = () => pick === "pro" && per === "year" && trialOk && hasYear(planOf("pro"));
  // The free start: 100 slides once. A subject that fits in what's left opens with no plan at all.
  // A course of levels has no free start: energy is its free tier.
  const freeLeft = !pro && st.pro?.free && !info?.levels ? st.pro.free.left : 0, freeFits = freeLeft > 0 && freeLeft >= Math.max(20, need);
  const proName = pro ? (L(planOf(pro.plan)?.name) || pro.plan) : "";
  // A little calendar page with the exam's day, then "Zkouška za 5 dní" and the full date
  const urg = info?.exam ? `<p class="st-urg"><i class="st-cal" aria-hidden="true">${+String(info.exam).slice(8, 10) || ""}</i><span><b>${esc(t("stTlExam"))}${left > 0 ? " " + esc(inDays(left)) : ""}</b><small>${dayFit(info.exam)}</small></span></p>` : "";
  const tap = info?.tapped ? `<p class="st-tap">${ic.lock}<span>${esc(t("stTapped").replace("%", info.tapped))}</span></p>` : isApp() ? "" : `<p class="ob-sub">${t(info?.levels ? "plusSub" : "unlockSub")}</p>`;
  // Every locked lesson by title, and a rough size from the slide pages (~3 practice items and ~0.25 exam questions per page,
  // measured on Anna's 458-page course). Shown as an estimate only.
  const est = n => Math.max(10, Math.round(n / 10) * 10);
  const what = info?.units.length ? `<h2 class="st-h">${t("stWhat")}</h2>${info.pages ? `<p class="st-est">${esc(t("unlockEst", { items: est(info.pages * 3), exam: est(info.pages * .25) }))}</p>` : ""}<ul class="st-units${info.units.length > UNITS_SHOWN + 1 ? " cut" : ""}" id="units">${info.units.map(u => `<li style="--chc:var(--ch${u.ci % 6 + 1})"><i>${ic.lock}</i><span class="st-u"><b>${esc(u.title)}</b>${u.titles?.length ? `<span class="st-ul">${esc(u.titles.join(" · "))}</span>` : ""}</span><small>${esc(lessonCount(u.n))}</small></li>`).join("")}</ul>${info.units.length > UNITS_SHOWN + 1 ? `<button class="st-all" id="unitsAll" type="button">${esc(t("stAll", { n: info.units.length }))}</button>` : ""}` : "";
  // Yearly first and pre-picked, priced per month; Monthly under it. Little text: the price, and the slides it gives.
  const opt = i => { const p = planOf(pick), year = i === "year", week = i === "week";
    return `<label class="st-opt" data-per="${i}"><input type="radio" name="per" value="${i}"${i === per ? " checked" : ""}><i class="st-dot">${ic.check}</i>
      <span class="st-o-t">${year ? `<em>${esc(t("stPopular"))}</em>` : ""}<b>${esc(t(year ? "stYearly" : week ? "stWeekly" : "stMonthly"))}</b><small>${esc(year ? t("stYearSub", { price: priceOf(p, "year"), n: fmtN(p.slides?.year) }) : week ? t("stWeekSub", { n: fmtN(p.slides?.week) }) : t("stMonthSub", { n: fmtN(p.slides?.month) }))}</small></span>
      <span class="st-o-p"><b>${esc(year ? perMonth(p) : priceOf(p, week ? "week" : "month"))}</b><small>${esc("/ " + t(week ? "stWeekShort" : "stMonthShort"))}</small></span></label>`; };
  const opts = () => { const p = planOf(pick), other = weekOn(p) ? "week" : "month"; return `${(hasYear(p) ? ["year", other] : [other]).map(opt).join("")}`; };
  const trialHtml = () => trialNow() ? `<ol class="st-trial"><li><b>${esc(t("stTrialToday"))}</b><small>${esc(t("stTrialTodaySub"))}</small></li><li><b>${esc(t("stTrialEnd"))}</b><small>${esc(t("stTrialEndSub", { price: priceOf(planOf("pro"), "year") }))}</small></li></ol>` : "";
  const feats = () => { const p = planOf(pick); return p ? `<h2 class="st-h">${esc(t("stGet").replace("%", L(p.name) || ""))}</h2><ul class="st-feats">${L(p.features).map(x => `<li>${ic.check}<span>${esc(x)}</span></li>`).join("")}</ul>` : ""; };
  // Subscribed: this subject opens from the month's slides. PRO without room: MAX, priced, in one tap. MAX without room: the date.
  const slidesLine = pro ? `<p class="st-perday">${esc(t("stProLeft", { need, n: pro.slidesLeft, x: pro.slides }))}</p>` : "";
  const renew = pro?.until ? fmtDay(new Date(Date.parse(pro.until) - 86400e3).toISOString().slice(0, 10)) : "";
  const pay = proOpen ? `<div class="st-proon"><h3 class="st-pname">${proName}</h3><p>${esc(t("stProOn", { plan: proName }))}</p>${slidesLine}</div>
      <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p st-buy" data-pro>${esc(t("stProOpen", { plan: proName }))}</button>`
    : upsell ? `<div class="st-proon st-up"><h3 class="st-pname">${esc(t("stUpTitle"))}</h3><p>${esc(t("stUpSub", { need, n: pro.slidesLeft }))}</p>
        <p class="st-perday">${esc(t("stUpNote", { price: amount(planOf("max")) }))}</p></div>
      <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p st-buy" data-up>${esc(t("stUpBtn", { price: amount(planOf("max")) }))}</button>`
    : pro ? `<div class="st-proon"><h3 class="st-pname">${proName}</h3><p>${esc(t("stCapMax", { date: renew }))}</p>${slidesLine}</div>`
    : freeFits ? `<div class="st-proon"><h3 class="st-pname">${esc(t("stFreeTitle", { n: freeLeft }))}</h3><p>${esc(t("stFreeSub", { need: Math.max(20, need) }))}</p></div>
      <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p st-buy" data-free>${esc(t("stFreeBtn"))}</button>`
    : noStore ? `<div class="st-proon"><h3 class="st-pname">${esc(plans.map(p => L(p.name) || p.id).join(" · "))}</h3><p>${esc(t("iapNoStore"))}</p></div>
      <p class="ob-err" id="err" hidden role="alert"></p><button class="btn-p st-buy" id="iapRetry">${esc(t("iapRetry"))}</button>${appleTerms()}`
    : `<div class="st-seg" role="tablist" aria-label="${esc(t("stTitle"))}">${plans.map(p => `<button type="button" role="tab" data-tier="${esc(p.id)}" aria-selected="${p.id === pick}">${esc(L(p.name) || p.id)}</button>`).join("")}</div>
      <fieldset class="st-opts" id="opts"><legend class="sr">${esc(t("stTitle"))}</legend>${opts()}</fieldset><div id="trial">${trialHtml()}</div>
      ${apple ? "" : `<label class="ob-check st-consent"><input type="checkbox" id="terms"><span>${t("storeTerms").replace("%", `<a href="#/terms" target="_blank" rel="noopener">${t("storeTermsLink")}</a>`)}</span></label>`}
      <p class="ob-err" id="err" hidden role="alert"></p>
      <button class="btn-p st-buy" id="buy"></button>
      ${apple ? appleTerms() : `${testMode ? `<p class="st-test" role="note">${t("storeTest")}</p>` : ""}
      <p class="ob-note c">${t("storeSecure")}</p>
      <details class="st-friend" id="fcBox"${store.get("invite") ? " open" : ""}><summary>${esc(t("friendAsk"))}</summary>
        <form id="fc" class="st-fc" novalidate><input class="ob-in" id="fcIn" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="30" placeholder="${esc(t("friendPh"))}" aria-label="${esc(t("friendPh"))}" value="${esc(store.get("invite") || "")}">
        <button class="btn-s" id="fcGo">${esc(t("friendGo"))}</button></form><p class="ob-err" id="fcErr" hidden role="alert"></p></details>`}`;
  view().innerHTML = `<div class="ob st"><div class="ob-hd"><button class="ob-bk" id="stepBack" aria-label="${t("back")}">${CLOSE}</button></div>
    <div class="st-grid">
      <div class="st-top">
        <div class="st-hero"><i class="st-spark s1"></i><i class="st-spark s2"></i><i class="ul-bubs" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></i>
          <div class="st-hx"><h1 class="ob-h">${t(info?.levels ? "enPlusRow" : "stTitle")}</h1>${urg}</div><div class="st-art">${tutorArt(info?.tutor || "penny", "", "happy")}</div></div>
        ${tap}
        <div id="pcRetake"></div>
      </div>
      <section class="st-pay" aria-label="${esc(t("storeBuy"))}">${pay}<a class="st-free" href="#/s/${esc(s.slug)}">${t("stFree")}</a></section>
      <div class="st-more"><div id="feats">${pro && !upsell ? "" : feats()}</div>${what}</div>
    </div></div>`;
  $("#stepBack").onclick = () => nav(info?.levels ? "#/plus" : "#/s/" + s.slug);
  // Pages that couldn't be read, here too: a student who went from the wait page into the free lesson passes this page before paying
  if (st.retakes?.length) showRetakes(st.retakes, s.token);
  const all = $("#unitsAll"); if (all) all.onclick = () => { $("#units").classList.remove("cut"); all.remove(); };
  const freeBtn = $("[data-free]");
  if (freeBtn) freeBtn.onclick = async () => {
    $("#err").hidden = true; waiting(freeBtn, true);
    try { await api("free_unlock", { session: s.token }); resetCourse(); confetti(); sfx.done(); toast(t("unlockDone")); nav("#/s/" + s.slug); }
    catch (e) { fail($("#err"), e); waiting(freeBtn, false); }
  };
  const proBtn = $("[data-pro]");
  if (proBtn) proBtn.onclick = async () => {
    $("#err").hidden = true; waiting(proBtn, true);
    try { await api("pro_unlock", { session: s.token }); resetCourse(); confetti(); sfx.done(); toast(t("unlockDone")); nav("#/s/" + s.slug); }
    catch (e) { fail($("#err"), e); waiting(proBtn, false); }
  };
  const upBtn = $("[data-up]");
  if (upBtn) upBtn.onclick = async () => {
    $("#err").hidden = true; waiting(upBtn, true);
    try {
      if (apple) { if (!await appleBought(pro.interval === "year" ? "max_year" : "max", upBtn)) waiting(upBtn, false); return; }
      const r = await api("checkout", { session: s.token, plan: "max", interval: pro.interval === "year" ? "year" : "month", terms: true });
      if (r.url) { location.href = r.url; return; } // the card needs the student (3-D Secure): Stripe's invoice page
      resetCourse(); welcomeOr(s, () => { confetti(); sfx.done(); toast(t("planMaxOn")); }); nav("#/s/" + s.slug);
    } catch (e) { fail($("#err"), e); waiting(upBtn, false); }
  };
  // "Have a friend code?": the way in when a friend link lost its code (2026-11-19). A code still waiting on this device is filled in.
  // Typed codes count in Stats as /app/code/ok, /bad, /full or /have, apart from the links' /app/t/...
  const fc = $("#fc");
  if (fc) fc.onsubmit = async e => {
    e.preventDefault(); $("#fcErr").hidden = true;
    const code = cleanCode($("#fcIn").value), go = $("#fcGo");
    if (code.length < 4) { $("#fcErr").textContent = t("friendBad"); $("#fcErr").hidden = false; return; }
    go.disabled = true;
    try {
      const r = await api("redeem", { session: s.token, invite: code });
      window.pcHit?.("/app/code/" + (GIFT_TEXT[r.gift] ? r.gift : "other"));
      if (r.gift === "ok") { store.del("invite"); resetCourse(); confetti(); sfx.done(); toast(t("giftOk")); return nav("#/s/" + s.slug); }
      sfx.wrong(); $("#fcErr").textContent = t(GIFT_TEXT[r.gift] || "friendBad"); $("#fcErr").hidden = false; go.disabled = false;
    } catch (er) { fail($("#fcErr"), er); go.disabled = false; }
  };
  // Apple's sheet, then pc-api. True when the purchase went through (the page moves on); false leaves the button to try again.
  async function appleBought(plan) {
    let r;
    try { r = await iapBuy(plan, s.token, st.accountId); }
    catch (e) {
      if (e.code !== "iap_late") throw e;
      // Apple has the money and pc-api will have it in a moment (iap.js keeps trying; the welcome comes when it lands): calm, no red.
      resetCourse(); toast(errText("iap_late")); nav("#/s/" + s.slug); return true;
    }
    if (r.status === "cancelled") return false;
    if (r.status === "pending") { toast(t("iapPending")); return false; }
    if (!planWelcome(r.r?.pro)) { confetti(); sfx.done(); toast(t(plan.startsWith("max") && pro ? "planMaxOn" : "unlockDone")); }
    resetCourse();
    nav(r.r?.capped ? "#/unlock" : "#/s/" + s.slug); // capped: the plan is on but this subject needs more slides than it has left
    return true;
  }
  const rt = $("#iapRetry");
  if (rt) rt.onclick = () => { waiting(rt, true); viewUnlock(); };
  const rs = $("#iapRestore");
  if (rs) rs.onclick = async e => {
    e.preventDefault(); const idle = markBusy(rs);
    try { const r = await iapRestore(s.token); if (r.pro?.active) { if (!planWelcome(r.pro)) toast(t("iapRestored")); resetCourse(); return nav("#/s/" + s.slug); } toast(t(r.other ? "erriap_other" : "iapNothing")); }
    catch (er) { fail($("#err"), er); }
    idle();
  };
  const buy = $("#buy");
  if (!buy) return;
  const label = () => trialNow() ? t("stTrialBtn") : `${t(testMode && !apple ? "storeBuyTest" : "storeBuy")} · ${amount(planOf(pick), per)}`;
  const bindOpts = () => $$(".st-opt input").forEach(r => r.onchange = () => { per = r.value; $("#err").hidden = true; sync(); });
  const sync = () => {
    const p = planOf(pick), other = weekOn(p) ? "week" : "month";
    if (!hasYear(p)) per = other;
    else if (per !== "year" && per !== other) per = other; // Plus weekly → Max: Max has no week
    buy.textContent = label(); $$(".st-opt").forEach(o => o.classList.toggle("on", o.dataset.per === per));
    $$(".st-seg button").forEach(b => b.setAttribute("aria-selected", String(b.dataset.tier === pick)));
    $("#trial").innerHTML = trialHtml(); $("#feats").innerHTML = feats();
  };
  $$(".st-seg button").forEach(b => b.onclick = () => { pick = b.dataset.tier; $("#err").hidden = true; $("#opts").innerHTML = `<legend class="sr">${esc(t("stTitle"))}</legend>${opts()}`; bindOpts(); sync(); });
  bindOpts();
  const terms = $("#terms");
  if (terms) terms.onchange = () => { $("#err").hidden = true; $(".st-consent").classList.remove("miss"); };
  sync();
  buy.onclick = async () => {
    $("#err").hidden = true;
    if (apple) {
      buy.disabled = true; buy.textContent = t("storeBuying");
      try { if (await appleBought(per === "year" ? pick + "_year" : pick)) return; } catch (e) { fail($("#err"), e); }
      buy.disabled = false; buy.textContent = label(); return;
    }
    if (!$("#terms").checked) { $(".st-consent").classList.add("miss"); return fail($("#err"), { code: "no_terms" }); }
    buy.disabled = true; buy.textContent = t("storeBuying");
    try {
      const r = await api("checkout", { session: s.token, plan: pick, interval: per, terms: true });
      if (r.url) { location.href = r.url; return; } // Stripe Checkout; it comes back to #/paid
      resetCourse();
      welcomeOr(s, () => { confetti(); sfx.done(); toast(t("unlockDone")); });
      nav("#/s/" + s.slug);
    } catch (e) { fail($("#err"), e); buy.disabled = false; buy.textContent = label(); }
  };
}

// A web plan just went through (no plan info in the reply): the welcome once pc-api says it runs, else the old toast.
const welcomeOr = (s, old) => api("status", { session: s.token }).then(r => planWelcome(r.pro) || old()).catch(old);

/* ---------- back from Stripe: wait for the webhook to mark the order paid ---------- */
let paidTimer = null;
function viewPaid() {
  hideNav(); plain();
  const s = session(); if (!s) return nav("#/login");
  view().innerHTML = `<div class="ob ob-center">${ham("happy", "bob")}<h1 class="ob-h">${t("paidTitle")}</h1><p class="ob-sub" id="paidSub">${t("paidSub")}</p>
    <a class="btn-t" href="#/s/${esc(s.slug)}" id="paidSkip" hidden>${t("paidGo")}</a></div>`;
  const started = Date.now();
  const poll = async () => {
    clearTimeout(paidTimer);
    if (!location.hash.startsWith("#/paid")) return;
    try {
      const r = await api("status", { session: s.token });
      if (r.paid) { resetCourse(); if (!planWelcome(r.pro)) { confetti(); sfx.done(); toast(t("unlockDone")); } return nav("#/s/" + s.slug); }
    } catch (e) { if (e.status === 401) { store.del("session"); return nav("#/login"); } }
    if (Date.now() - started > 45e3) { $("#paidSub").textContent = t("paidSlow"); $("#paidSkip").hidden = false; }
    paidTimer = setTimeout(poll, 2500);
  };
  poll();
}

/* ---------- terms and privacy ---------- */
function operatorHtml(op) {
  if (!op.name) return t("privOperatorTbd");
  return [esc(op.name), op.id ? `${t("opId")} ${esc(op.id)}` : "", op.address ? esc(op.address) : "", op.email ? `<a href="mailto:${esc(op.email)}">${esc(op.email)}</a>` : ""].filter(Boolean).join("<br>");
}
function legalFrame(html) {
  hideNav(); plain();
  view().innerHTML = `<div class="ob ob-legalpage"><div class="ob-hd"><button class="ob-bk" id="stepBack" aria-label="${t("back")}">${BACK}</button></div>${html}</div>`;
  $("#stepBack").onclick = () => history.length > 1 ? history.back() : nav("#/");
}
async function viewTerms() { legalFrame(await termsHtml()); }
async function viewPrivacy() { legalFrame(await privacyHtml()); }
// In the iPhone app, price, delivery and refunds follow the App Store (3.1.1/3.1.2): no web prices, no Stripe, no EU withdrawal wording.
const inApp = n => isApp() && (n === 2 || n === 4);
async function termsHtml() {
  const cfg = await storeConfig().catch(() => ({})), planOf = id => (cfg.plans || []).find(p => p.id === id);
  const both = p => !p ? "" : p.price?.month?.usd != null ? `${money(p, "czk")} (${money(p, "usd")})` : money(p, "czk"); // USD: TODO until the App Store's equivalents are known
  return (`<h1 class="ob-h">${t("termsTitle")}</h1><p class="ob-note">${t("termsVersion")}</p>
    <h2>${t("termsSeller")}</h2><p>${operatorHtml(cfg.operator || {})}</p>
    ${[1, 2, 3, 4, 5, 6, 7].map(n => `<h2>${t("termsH" + n)}</h2><p>${t("termsP" + n + (inApp(n) ? "App" : ""), { pro: both(planOf("pro")), max: both(planOf("max")) })}</p>`).join("")}`);
}
async function privacyHtml() {
  const who = operatorHtml((await storeConfig().catch(() => ({}))).operator || {});
  return (`<h1 class="ob-h">${t("privTitle")}</h1><p class="ob-note">${t("privVersion")}</p>
    ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<h2>${t("privH" + n)}</h2><p>${t("privP" + n)}</p>`).join("")}
    <h2>${t("privOperator")}</h2><p>${who}</p>`);
}

/* ---------- wait page ---------- */
// One calm screen, no scrolling (Marek, 2026-12-04: "too much information, too much scrolling... it's a phone app, not a PC
// terminal"): the course's own icon in the middle with the build's progress as a ring around it, one line of what's
// happening, one line of time, and the course's colour and icon to pick while it builds. The pick is saved at once
// (look.<slug>, the same as Settings > Course icon). The signals are still the real build's (see build.js).
let waitTimer = null, waitTick = null;
const buildMinutesOf = pages => Math.max(3, Math.round(pages / 12) + 2); // same formula as scripts/gen/cost.mjs
// The two short lines under the title: what is happening now, and how long it takes.
function waitLines(phase, build, free, offline) {
  if (!build || ["done", "failed"].includes(phase)) return ["", ""];
  const p = ["reading", "queued", "boot"].includes(phase) ? null : build.progress, pages = p?.pages || build.pages || 0;
  const mins = free ? "1–2" : buildMinutesOf(pages);
  if (offline && phase === "queued") return [t("buildOffline"), ""];
  if (p && build.progressAge > 180) return [t("buildStale"), ""];
  const ls = p?.lessons || [], n = ["lessons", "checking"].includes(phase) && ls.length ? ` · ${ls.filter(l => l.done).length}/${ls.length}` : "";
  const writing = ["lessons", "checking"].includes(phase) && ls.find(l => !l.done)?.title;
  const what = phase === "queued" ? t("waitInQueue") : writing ? t("waitWriting", { name: writing }) : stageText(phase).replace(/…$/, "") + n;
  const time = p ? (p.etaSeconds > 0 ? `<span id="pcEta">${minutesLeft(p.etaSeconds)}</span>` : t("buildAlmost")) : free ? t("buildSoon") : t("buildTotal").replace("%", mins);
  return [esc(what), time];
}
// The course taking shape (Marek, 2026-12-04: "show how it's being built"): the lessons as the map's round levels, in a row.
// Before the plan exists, three outlines breathe; then each planned lesson gets a level, the one being written carries a
// moving pen, and a written one fills with the course's colour and its level icon (a pop the first time). At most five at
// once, the window following the pen; "+N" says how many more come after.
const PEN = iconFor("lessons"), WT_MAX = 5;
function nodesHtml(phase, p, seen) {
  const ls = ["lessons", "checking", "publishing", "done"].includes(phase) ? p?.lessons || [] : [];
  if (!ls.length) return Array.from({ length: 3 }, (_, i) => `<li class="wt-n ghost" style="--i:${i}"></li>`).join("");
  const cur = ls.findIndex(l => !l.done), at = cur < 0 ? ls.length : cur;
  const from = Math.max(0, Math.min(at - 1, ls.length - WT_MAX)), to = Math.min(ls.length, from + WT_MAX);
  const out = ls.slice(from, to).map((l, k) => {
    const i = from + k, done = l.done || phase === "done", pen = !done && i === at;
    return `<li class="wt-n${done ? " done" : pen ? " pen" : ""}${done && seen && !seen[i] ? " wt-pop" : ""}" data-i="${i}" aria-label="${esc(l.title || "")}">${done ? levelIcon(l.title, i) : pen ? PEN : ""}</li>`;
  });
  if (from > 0) out.unshift(`<li class="wt-more">+${from}</li>`);
  if (to < ls.length) out.push(`<li class="wt-more">+${ls.length - to}</li>`);
  return out.join("");
}
// Photo pages the builder couldn't read well (2026-11-18), by page number, each with a button to photograph it again. pc-api
// sends them (status.retakes) only while the course isn't bought; the paid build reads the new photo instead of the old one.
let retakeBusy = null, retakeInput = null;
function retakeHtml(list) {
  if (!list?.length) return "";
  const multi = new Set(list.map(u => u.file)).size > 1, left = list.filter(u => !u.done);
  const nums = left.map(u => u.page).join(", ");
  return `<div class="pc-retake"><p>${left.length ? t(left.length === 1 ? "retakeOne" : "retakeMany", { pages: nums }) : t("retakeAllDone")}</p>
    <ul>${list.map((u, i) => `<li><span>${t("retakePage", { n: u.page })}${multi ? ` <small>${esc(u.file)}</small>` : ""}</span>${u.done ? `<em>${ic.check}${t("retakeDone")}</em>`
      : retakeBusy === i ? `<em>${t("retakeUploading")}</em>` : `<button type="button" class="btn-s" data-retake="${i}" ${retakeBusy != null ? "disabled" : ""}>${ic.camera}${t("retakeBtn")}</button>`}</li>`).join("")}</ul></div>`;
}
// The list in #pcRetake, drawn again after every poll and every retake.
function showRetakes(list, token) {
  const box = $("#pcRetake");
  if (!box) return;
  box.innerHTML = retakeHtml(list);
  bindRetakes(list, token, () => showRetakes(list, token));
}
// One retake: the new photo becomes a one-page photo PDF, stored next to the order's files. The row turns done right away
// (pc-api says the same from the next poll on).
function bindRetakes(list, token, redraw) {
  $$("[data-retake]").forEach(b => b.onclick = () => {
    const u = list[+b.dataset.retake];
    if (!retakeInput) { // one input for the whole page, outside the view, so a poll redrawing the card can't drop the picked photo
      retakeInput = Object.assign(document.createElement("input"), { type: "file", accept: "image/*,.heic,.heif", hidden: true });
      retakeInput.setAttribute("capture", "environment");
      document.body.append(retakeInput);
    }
    retakeInput.onchange = async () => {
      const shot = retakeInput.files[0]; retakeInput.value = "";
      if (!shot) return;
      retakeBusy = +b.dataset.retake; redraw();
      try {
        const [pdf] = await imagesToPdfs([shot], () => "retake");
        const { url, mime } = await api("retake_url", { session: token, file: u.file, page: u.page, size: pdf.size });
        const r = await fetch(url, { method: "PUT", headers: { "Content-Type": mime }, body: pdf });
        if (!r.ok) throw Object.assign(new Error("server"), { code: "server" });
        u.done = true;
      } catch (e) { toast(errText(e.code)); }
      retakeBusy = null; redraw();
    };
    retakeInput.click();
  });
}
// Three calm screens (Marek, 2026-12-04: "on one slide let the user pick the icon, on the other the colour"): the course's
// icon, then its colour, then the course taking shape. One thing on each, so the first minute is spent making the course
// theirs instead of watching a bar. The build runs the whole time; each step says so in one quiet line. A pick is saved at
// once (look.<slug>, the same as Settings > Course icon). A student who already has a look for this course (came back
// later, or reloaded) goes straight to the build screen.
const WAIT_STEPS = ["icon", "colour", "build"];
function pickerHtml(step, title) {
  if (step === "icon") return `<div class="wt-grid wt-icons" role="radiogroup" aria-labelledby="wtH"><button type="button" class="cl-emo let" role="radio" data-emo="" aria-label="${t("lookLetter")}">${esc((title[0] || "?").toUpperCase())}</button>${Object.keys(COURSE_ICONS).map((k, i) => `<button type="button" class="cl-emo" role="radio" data-emo="${k}" aria-label="${t("lookIcon")} ${i + 1}">${COURSE_ICONS[k]}</button>`).join("")}</div>`;
  return `<div class="wt-grid wt-cols" role="radiogroup" aria-labelledby="wtH">${LOOK_COLS.map((c, i) => `<button type="button" class="cl-col" role="radio" data-col="${c}" style="--c:${c}" aria-label="${t("lookColour")} ${i + 1}">${ic.check}</button>`).join("")}</div>`;
}
async function viewWait() {
  hideNav(); plain();
  const s = session(); if (!s) return nav("#/login");
  let party = false, painted = null, last = null, gotAt = 0, phaseKey = "", phaseAt = 0, shown = 0, title = "", seen = null, nodesKey = "", lessons = null;
  const pick = lookOf(s.slug), stepKey = "waitStep." + s.slug;
  let step = WAIT_STEPS.includes(store.get(stepKey)) ? store.get(stepKey) : store.get("look." + s.slug) ? "build" : "icon";
  const go = to => { pushDir(WAIT_STEPS.indexOf(to) > WAIT_STEPS.indexOf(step)); step = to; store.set(stepKey, to); painted = null; if (last) paint(last.r); };
  const target = () => last ? barTarget(last.phase, last.r.build?.progress, phaseAt) : 0;
  const tick = () => {
    const bar = $("#pcBar");
    if (bar) {
      shown = last?.phase === "done" ? 1 : Math.max(shown, target());
      bar.style.width = (shown * 100).toFixed(1) + "%";
      bar.parentNode.setAttribute("aria-valuenow", Math.round(shown * 100));
    }
    const since = (Date.now() - gotAt) / 1000, b = last?.r.build;
    const eta = $("#pcEta"), p = b?.progress; if (eta && p?.etaSeconds > 0) eta.textContent = minutesLeft(Math.max(0, p.etaSeconds - (b.progressAge || 0) - since));
  };
  // the square on top: the picked colour and icon, or the first letter of the course's title
  const drawSq = popIt => {
    const h = $("#wtSq"); // not there while Penny builds: the colour below still applies
    if (h) { h.innerHTML = sqHtml(pick, title || "?"); if (popIt) { h.classList.remove("wt-pop"); void h.offsetWidth; h.classList.add("wt-pop"); } }
    const w = $(".wt"); if (w) pick.col ? w.style.setProperty("--cl", pick.col) : w.style.removeProperty("--cl"); // the icons and the written levels take the picked colour
    $$("[data-col]").forEach(b => b.setAttribute("aria-checked", String(b.dataset.col === (pick.col || LOOK_COLS[0]))));
    $$("[data-emo]").forEach(b => { b.setAttribute("aria-checked", String(b.dataset.emo === (pick.ico || ""))); if (b.classList.contains("let")) b.textContent = (title[0] || "?").toUpperCase(); });
  };
  const bindLook = () => {
    const keep = () => { store.set("look." + s.slug, pick); haptic("select"); sfx.flip(); drawSq(true); };
    $$("[data-col]").forEach(b => b.onclick = () => { pick.col = b.dataset.col === LOOK_COLS[0] ? null : b.dataset.col; keep(); }); // the first one is the app's own violet
    $$("[data-emo]").forEach(b => b.onclick = () => { pick.ico = b.dataset.emo || null; keep(); });
  };
  const dots = () => `<div class="wt-dots" aria-hidden="true">${WAIT_STEPS.map(x => `<i class="${x === step ? "on" : ""}"></i>`).join("")}</div>`;
  const paint = r => {
    const { status, build } = r, free = !r.paid, ready = !!r.course, failed = !ready && status === "failed";
    const offline = r.workerOnline === false && QUEUED.includes(status); // nothing started a builder and none checked in lately
    const shownStatus = ready ? (free ? "free_ready" : "ready") : status, phase = phaseOf(shownStatus, r);
    const p = build?.progress, pk = phase + ":" + (p?.done ?? "");
    if (pk !== phaseKey) { phaseKey = pk; phaseAt = phaseStart(phase, build); }
    last = { phase, r }; gotAt = Date.now();
    // the letter: the course's title once the builder has read it, before that the first file's name
    const named = p?.title || r.student?.subject || (build?.files?.[0] || "").replace(/^[\d\s._-]+/, "");
    if (named && named !== title) { title = named; drawSq(false); }
    const waiting = phase === "queued";
    const head = ready ? (free ? "waitFreeReady" : "waitReady") : r.capped ? "waitCapped" : failed ? "waitPrep" : free ? (waiting ? "waitFreeQueued" : "waitFreeTitle") : waiting ? "waitQueued" : "waitTitle";
    const [what, time] = ready || failed || r.capped
      ? [t(ready ? (free && !isApp() ? "waitFreeReadySub" : "waitReadySub") : r.capped ? "waitCappedSub" : "waitPrepSub"), ""]
      : waitLines(phase, build, free, offline);
    const stuck = offline || (p && build.progressAge > 180);
    const key = step === "build" ? [step, head, ready, failed, free, lang(), stuck].join() : [step, free, lang()].join(); // a picker is never redrawn under a finger
    if (painted === key && $("#wtLive")) { // the same screen: only the lines change, so the pickers and the levels stay put
      const w = $("#wtWhat"), tm = $("#wtTime");
      if (w && w.innerHTML !== what) w.innerHTML = what;
      if (tm && tm.innerHTML !== time) tm.innerHTML = time;
      const m = $("#wtMini"), mini = ready ? t(head) : t(head) + "…";
      if (m && m.textContent !== mini) m.textContent = mini;
    } else if (step !== "build") {
      painted = key;
      // a picker: the square, one question, the choices, Next. One quiet line says the lesson is being written meanwhile.
      view().innerHTML = `<div class="ob ob-wait wt wt-pick${free ? " pc-lite" : ""}"><div class="ob-hd">${step === "colour" ? `<button class="ob-bk" id="wtBack" aria-label="${t("back")}">${BACK}</button>` : `<span class="ob-bkpad"></span>`}${dots()}<span class="ob-bkpad"></span></div>
        <div id="wtLive" class="wt-hero"><span id="wtSq"></span></div>
        <h1 class="ob-h" id="wtH">${t(step === "icon" ? "waitIconH" : "waitColourH")}</h1>
        <p class="wt-mini" id="wtMini" aria-live="polite">${esc(ready ? t(head) : t(head) + "…")}</p>
        ${pickerHtml(step, title)}
        <div class="ob-foot"><button class="btn-p" id="wtNext">${t("next")}</button></div></div>`;
      drawSq(false); bindLook();
      $("#wtNext").onclick = () => go(step === "icon" ? "colour" : "build");
      const bk = $("#wtBack"); if (bk) bk.onclick = () => go("icon");
    } else {
      painted = key; nodesKey = "";
      view().innerHTML = `<div class="ob ob-wait wt${free ? " pc-lite" : ""}${ready ? " ready" : ""}${failed ? " failed" : ""}"><div class="ob-hd"><button class="ob-bk" id="wtBack" aria-label="${t("back")}">${BACK}</button>${dots()}<span class="ob-bkpad"></span></div>
        <div id="wtLive" class="wt-hero">${ready || failed ? `<button type="button" id="wtSq" aria-label="${t("setCourseLook")}"></button>` : `<span class="wt-penny">${zooScene("pennyBuild")}</span>`}</div>
        <h1 class="ob-h" id="wtH">${t(head)}</h1>
        <ol class="wt-nodes" id="wtNodes" aria-hidden="true"></ol>
        <p class="wt-what" id="wtWhat" aria-live="polite">${what}</p><p class="wt-time" id="wtTime">${time}</p>
        ${failed || ready || (offline && phase === "queued") ? "" : `<div class="wt-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-labelledby="wtH"><i id="pcBar"></i></div>`}
        <div id="pcRetake"></div>
        ${ready ? `<div class="ob-foot"><a class="btn-p" href="#/s/${esc(s.slug)}${free ? "/lesson/first" : ""}" id="startCourse">${t(free ? "waitFreeStart" : "waitStart")}</a></div>`
          : stuck || failed ? `<p class="ob-legal"><a href="#/wait" id="wfWrite">${t("fbH")}</a></p>` : ""}</div>`;
      drawSq(false);
      const pz = $(".wt-penny svg"); if (pz && !matchMedia("(prefers-reduced-motion: reduce)").matches) zooPlay(pz); // building: Penny and her hammer (2026-12-06)
      const bk = $("#wtBack"); if (bk) bk.onclick = () => go("colour");
      const sq = $("#wtSq"); if (sq) sq.onclick = () => go("icon"); // the square opens the pickers again
      // A build that failed every retry is never shown as an error (2026-12-05): the builder alerted Marek, the course stays
      // "still being prepared" here and appears by itself once it is fixed. One quiet "write to us" link, as when it's slow.
      const w = $("#wfWrite");
      if (w) w.onclick = e => { e.preventDefault(); writeUs(s.token, failed ? "failed" : "wait"); };
    }
    if (p?.lessons?.length) lessons = p.lessons; // a ready course's status has no progress: the last lessons seen stay, all written
    const lp = { lessons: phase === "done" ? (lessons || []).map(l => ({ ...l, done: true })) : p?.lessons };
    const nk = phase + JSON.stringify((lp.lessons || []).map(l => [l.title, !!l.done])), row = $("#wtNodes");
    if (row && nk !== nodesKey) { // only when something changed, so the outlines' breathing and the pen don't restart
      nodesKey = nk; row.innerHTML = nodesHtml(phase, lp, seen);
      if (row.querySelector(".wt-pop")) sfx.flip();
    }
    if (lp.lessons) seen = lp.lessons.map(l => !!l.done);
    if (party && step === "build") { party = false; confetti(); sfx.done(); if (isApp()) haptic("done"); }
    if (retakeBusy == null && step === "build") showRetakes(r.retakes, s.token); // not mid-upload: that row shows "uploading" until it ends
    tick();
  };
  const poll = async () => {
    clearTimeout(waitTimer);
    if (!location.hash.startsWith("#/wait")) return;
    try {
      const r = await api("status", { session: s.token });
      if (r.course && store.get("readySeen") === s.slug) return nav("#/s/" + s.slug);
      if (!r.course) paint(r);
      if (r.course) { // done: the confetti waits for the build screen, so a student still picking isn't interrupted
        store.set("readySeen", s.slug);
        party = true; paint(r);
        return;
      }
    } catch (e) {
      if (e.status === 401) { store.del("session"); return nav("#/login"); }
    }
    waitTimer = setTimeout(poll, last && !["queued", "failed"].includes(last.phase) ? 2500 : 5000); // quicker while something moves
  };
  clearInterval(waitTick);
  waitTick = setInterval(() => (location.hash.startsWith("#/wait") ? tick() : clearInterval(waitTick)), 250);
  if (store.get("readySeen") !== s.slug) paint({ status: "free_queued", paid: false });
  else view().innerHTML = skeleton(); // only passing through to the course: never leave the old page up
  poll();
}

/* ---------- another subject for a signed-in account: the same setup, without the account step ---------- */
// Starts (or resumes) the setup and returns where it continues. The subject switcher calls it while its sheet is still
// open, so the map never blanks to a spinner in between.
export async function startNewSubject() {
  const s = session(); if (!s) return "#/login";
  const d = draft();
  if (d?.acct) return "#/new/" + (d.step || "files"); // one in progress already
  const { orderToken, formats } = await api("new_subject", { session: s.token, lang: courseLang() });
  saveDraft({ orderToken, step: "files", files: [], days: 7, acct: true, ...(formats ? { formats } : {}) });
  return "#/new/files";
}
async function newSubject() {
  hideNav(); plain();
  const s = session(); if (!s) return nav("#/login");
  view().innerHTML = skeleton();
  try { nav(await startNewSubject()); } catch (e) {
    if (e.status === 401) { store.del("session"); return nav("#/login"); }
    toast(errText(e.code)); nav("#/s/" + s.slug);
  }
}

// In the iPhone app a link with target="_blank" goes to iOS, which can't open the app's own capacitor:// pages, so the
// privacy and terms links next to a checkbox did nothing (2026-12-02). There they open as a sheet over the form, which
// keeps what was typed; any other in-app page link opens in place.
if (isApp()) document.addEventListener("click", async e => {
  const a = e.target.closest?.('a[target="_blank"][href^="#/"]'); if (!a) return;
  e.preventDefault();
  const page = a.getAttribute("href").slice(2);
  if (page !== "privacy" && page !== "terms") return nav(a.getAttribute("href"));
  sheet(`<div class="sh-legal">${await (page === "privacy" ? privacyHtml() : termsHtml())}</div><button class="btn-p" id="lgOk">${esc(t("done"))}</button>`);
  $("#lgOk").onclick = () => closeSheet();
}, true);

/* ---------- router ---------- */
export function render() {
  clearTimeout(waitTimer); clearInterval(waitTick); clearTimeout(paidTimer);
  document.querySelectorAll(".feedback,.confetti,#sh,#shDim,.hc").forEach(e => e.remove());
  // the readiness/exam sheet copies the page being left; keep its own padding before the page classes go (else it squishes)
  const v0 = document.getElementById("view"); if (v0) { const cs = getComputedStyle(v0); v0.dataset.pad = cs.padding; v0.dataset.maxw = cs.maxWidth; }
  document.body.classList.remove("plain", "map-page", "framed", "store", "landing");
  window.onkeydown = null; window.onscroll = null;
  try { Promise.resolve(route()).catch(viewError); } catch (e) { viewError(e); }
  // Counted once the screen settles, so a redirect (#/ to #/new/files) counts as the page it lands on.
  clearTimeout(hitTimer); hitTimer = setTimeout(() => { const h = hitPath(); window.pcHit?.(h); trackScreen(h, hitDetail()); }, 600);
}
// The lesson a course screen is on ("L3", or "first" for the first-lesson link), for the activity log only (web/js/track.js).
function hitDetail() {
  const p = location.hash.replace(/^#/, "").split("?")[0].split("/").filter(Boolean);
  return p[0] === "s" && /^(L\d{1,4}|first)$/.test(p[3] || "") ? p[3] : null;
}
// The page name for the visit counter (web/hit.js): which screen only, never a course slug, tester code or reset token.
const HIT_PAGES = ["save", "login", "forgot", "reset", "wait", "unlock", "plus", "privacy", "terms", "paid", "new-subject", "t"];
const HIT_COURSE = ["notes", "practice", "progress", "settings", "contact", "voice", "lesson", "test", "gold", "review"];
let hitTimer;
function hitPath() {
  const p = location.hash.replace(/^#/, "").split("?")[0].split("/").filter(Boolean);
  if (!p.length) return "/app/";
  if (p[0] === "new") return "/app/new" + (STEPS.includes(p[1]) ? "/" + p[1] : "");
  if (p[0] === "q") return "/app/q" + (/^([1-5]|plan|contact)$/.test(p[1] || "") ? "/" + p[1] : "");
  if (p[0] === "s") return "/app/s" + (HIT_COURSE.includes(p[2]) ? "/" + p[2] : "");
  return HIT_PAGES.includes(p[0]) ? "/app/" + p[0] : "/app/other";
}
// A view that couldn't load (no network, store.config or the API failing) shows why and a retry button, never a blank page.
function viewError(e) {
  console.error(e);
  view().innerHTML = `<div class="ob ob-center">${ham("sad")}<h1 class="ob-h">${esc(errText(e?.code || (e instanceof TypeError ? "offline" : "server")))}</h1><div class="ob-foot"><button class="btn-p" id="again">${t("retry")}</button></div></div>`;
  $("#again").onclick = render;
}
// A friend link (?t=<code>, or the old #/t/<code>; web/js/friend.js): the code waits on this device until the account is made,
// where it gives the plan for free. Someone already signed in gets the plan at once (useInvite). A wrong or used-up code changes
// nothing: the free start works as for anyone, and the student is told (giftSaid).
// The code also stays in the address as ?t= until pc-api has seen it, so Instagram's "Open in browser" carries it to the new
// browser, whose storage is empty. The open counts as /app/t (or /app/t/nocode for a link without its code) in the Stats tab,
// so a link that arrives without its code shows up (tester monta, 2026-11-19: her #/t/ link reached the app as plain /app/).
function friendArrived() {
  const f = friendCodeFrom(location.search, location.hash);
  if (!f) return false;
  window.pcHit?.(f.code ? "/app/t" : "/app/t/nocode");
  if (f.code) store.set("invite", f.code);
  if (f.form === "hash" || !f.code) history.replaceState(null, "", location.pathname + withFriend(location.search, f.code) + (f.form === "hash" ? "#/" : location.hash));
  if (f.code && !session()) toast(t("friendSaved"));
  return true;
}
// A classmate's course link (?k=<code>, 2026-12-05; web/js/invite.js, pc-api invite_peek / invite_join). The page shows the
// course's name and Start; Start makes the friend's own copy of the course (the same questions, their own progress, never the
// inviter's files). A new visitor gets it as a guest: plays the first lesson, then saves it on the usual save screen, like any
// new course (no change to the free tier or the store). Someone signed in gets it on their account at once.
// The code stays in the address until Start or No thanks, so Instagram's "Open in browser" carries it to the new browser.
function courseInviteArrived() {
  const code = inviteCodeFrom(location.search);
  if (code === null) return false;
  if (!code) { history.replaceState(null, "", location.pathname + withoutInvite(location.search) + location.hash); return false; }
  store.set("kcode", code);
  history.replaceState(null, "", location.pathname + location.search + "#/k");
  return true;
}
function inviteGone() {
  store.del("kcode");
  history.replaceState(null, "", location.pathname + withoutInvite(location.search) + location.hash);
}
async function viewCourseInvite() {
  hideNav(); plain();
  const code = store.get("kcode");
  if (!code) return nav("#/");
  view().innerHTML = skeleton("page");
  const bad = e => {
    if (e?.code === "invite_bad") inviteGone();
    view().innerHTML = `<div class="ob ob-center">${ham("sad")}<h1 class="ob-h">${esc(errText(e?.code || "server"))}</h1><div class="ob-foot"><a class="btn-p" href="#/">${t("cont")}</a></div></div>`;
  };
  let p;
  try { p = await api("invite_peek", { code, app: isApp(), count: store.get("kopened") !== code }); store.set("kopened", code); }
  catch (e) { return bad(e); }
  if (store.get("kcode") !== code || !location.hash.startsWith("#/k")) return;
  view().innerHTML = `<div class="ob ob-center inv-land">${tutorArt(TUTORS.some(x => x.id === p.tutor) ? p.tutor : "fox", "", "happy")}
    <p class="ob-sub">${t("invFromH")}</p><h1 class="ob-h">${esc(p.title || "")}</h1><p class="ob-sub">${t("invFromSub")}</p>
    <div class="ob-foot"><button class="btn-p" id="kGo">${t("invStart")}</button><button class="btn-t" id="kNo">${t("invNo")}</button></div></div>`;
  $("#kNo").onclick = () => { inviteGone(); nav(session() && !session().guest ? homeOf() : "#/"); };
  const go = $("#kGo");
  go.onclick = async () => {
    go.disabled = true;
    const s = session();
    let r;
    try { r = await api("invite_join", { code, session: s && !s.guest ? s.token : undefined, lang: courseLang(), app: isApp() }); }
    catch (e) { go.disabled = false; if (e.code === "invite_bad") return bad(e); return toast(errText(e.code)); }
    inviteGone();
    if (r.own) { toast(t("invOwn")); return nav("#/s/" + r.slug); }
    resetCourse(); store.set("readySeen", r.slug); // the copy is ready at once: no build page
    if (r.guest) { // like a new visitor whose first lesson is ready: the save screen comes after it (course.js finish)
      store.set("session", { token: r.session, slug: r.slug, guest: true });
      const st = r.student || {};
      saveDraft({ orderToken: r.orderToken, slug: r.slug, step: "account", tutor: st.tutor, examDate: st.examDate, minutes: st.minutes, source: "friend", copy: true });
    } else store.set("session", { token: r.session, slug: r.slug });
    nav("#/s/" + r.slug);
  };
}
// Puts a waiting friend code on the signed-in account (after the link, after signing in, or on the next visit if the call failed).
// Kept on the device only if pc-api couldn't be reached. Runs once at a time, so the link and sign-in don't send it twice.
let inviteP = null;
function useInvite() {
  return inviteP ||= (async () => {
    const code = store.get("invite"), s = session();
    if (!code || !s?.token) return;
    try { giftSaid((await api("redeem", { session: s.token, invite: code })).gift); } catch { /* offline or pc-api down: try again later */ }
  })().finally(() => { inviteP = null; });
}
// pc-api has answered a friend code (sign-up or redeem): the code leaves the device and the address, the answer counts in
// Stats as /app/t/ok, /bad, /full or /have, and the student reads what happened. No gift (sign-up without a code): nothing.
function giftSaid(gift) {
  store.del("invite");
  if (new URLSearchParams(location.search).has("t")) history.replaceState(null, "", location.pathname + withoutFriend(location.search) + location.hash);
  if (!GIFT_TEXT[gift]) return;
  window.pcHit?.("/app/t/" + gift);
  toast(t(GIFT_TEXT[gift]));
}
// The setup slides in like an iOS push (2026-12-04): forward from the right, Back from the left. The header with the bar and
// the button at the bottom stay put; only the middle moves. CSS does the motion ([data-push] in app.css), and skips it under
// reduced motion. The mark comes off once the slide is over, so a later redraw of the same screen doesn't slide again.
const FLOW = ["new/files", "new/tutor", "new/ask/1", "new/ask/2", "new/ask/3", "new/formats", "new/source", "new/school", "new/date", "wait"];
let flowAt = -1, pushT = 0;
function pushDir(fwd) {
  const el = document.documentElement; el.dataset.push = fwd ? "fwd" : "back";
  clearTimeout(pushT); pushT = setTimeout(() => delete el.dataset.push, 450);
}
function route() {
  const h = location.hash.replace(/^#/, "").split("?")[0] || "/"; // ?r= only forces a fresh render of the same lesson
  const parts = h.split("/").filter(Boolean);
  const at = FLOW.indexOf(parts.slice(0, parts[1] === "ask" ? 3 : parts[0] === "wait" ? 1 : 2).join("/"));
  if (at >= 0 && flowAt >= 0 && at !== flowAt) pushDir(at > flowAt);
  flowAt = at;
  window.scrollTo({ top: 0, behavior: "instant" });
  if (!parts.length) return viewWelcome();
  if (parts[0] === "start") return nav("#/"); // the old invite page
  if (parts[0] === "t") { friendArrived(); return useInvite().then(() => nav("#/")); } // a #/t/ link opened while the app was open
  if (parts[0] === "k") return viewCourseInvite();
  if (parts[0] === "login") return viewLogin();
  if (parts[0] === "forgot") return viewForgot();
  if (parts[0] === "reset") return viewReset();
  if (parts[0] === "wait") return viewWait();
  if (parts[0] === "save") return viewSave();
  if (parts[0] === "remind") return viewRemind();
  if (parts[0] === "resume") return viewResume();
  if (parts[0] === "unlock") return viewUnlock();
  if (parts[0] === "plus") return viewPlus();
  if (parts[0] === "privacy") return viewPrivacy();
  if (parts[0] === "terms") return viewTerms();
  if (parts[0] === "paid") return isApp() ? nav("#/") : viewPaid(); // the app never sends anyone to Stripe
  if (parts[0] === "new-subject") return newSubject();
  // The old quiz start (#/q/…, in older links and plan emails): the questions now come while the lesson builds.
  if (parts[0] === "q") { const d = draft(); return nav(session() && !session().guest ? homeOf() : d ? "#/new/" + (d.step || "files") : "#/"); }
  if (parts[0] === "new") {
    hideNav(); plain();
    const d = draft();
    if (!d) return nav("#/");
    // once the free lessons are queued, only the steps from the tutor on can be revisited, and a guest's files (a change there
    // moves the draft to a new order, reopen)
    let step = parts[1] || d.step;
    if (d.slug && !AFTER.includes(step) && !(step === "files" && !d.signedIn)) step = AFTER.includes(d.step) ? d.step : "account";
    if (step === "notify" && !showNotify(d)) { step = "account"; if (d.step === "notify") { d.step = "account"; saveDraft(d); } }
    if (step !== (parts[1] || d.step)) return nav("#/new/" + step);
    if (STEPS.indexOf(step) > STEPS.indexOf(d.step || "files")) return nav("#/new/" + (d.step || "files"));
    const ask = () => { const i = Math.max(1, Math.min(3, Number(parts[2]) || 1)); viewAsk(i, { nav, home: homeOf, noClose: isApp() && !session(), // no X in the app: no start screen to close back to
       tutor: tutorName(d.tutor), art: d.tutor && d.tutor !== "penny" ? tutorArt(d.tutor, "", "happy") : "", done: () => { const x = draft(); x.step = "formats"; saveDraft(x); nav("#/new/formats"); } }); };
    const stepView = { files: viewFiles, formats: viewFormats, tutor: viewTutor, ask, date: viewDate, source: viewSource, school: viewSchool, notify: viewNotify, account: () => viewAccount(parts[2]) }[step];
    return stepView ? stepView() : nav("#/");
  }
  if (parts[0] === "s") return courseRoute(parts.slice(1), nav, render);
  nav("#/");
}
// index.html loads this file as app.js?v=…, and course.js imports it as app.js: the browser runs two copies of the module.
// Only the first one may run the page, or every view is drawn twice and the wait page polls twice.
const first = !window.pcBooted; window.pcBooted = true;
if (first) addEventListener("hashchange", render);
// Safari (and Chrome) restore a page from the back-forward cache as it was left: after Back from Stripe the buy
// button would still say "One moment…" and be disabled. Draw the view afresh instead.
if (first) addEventListener("pageshow", e => { if (e.persisted) render(); });
// A friend code (from the link, or still waiting from an earlier visit) goes on a signed-in account before the first screen,
// so that screen already shows the plan. At most 4 s: a slow pc-api never keeps the app from opening.
// The start screen (#boot, app.css) stays until the view holds a real page, not a skeleton, then fades (at most 6 s).
if (first) {
  const boot = document.getElementById("boot"), v = document.getElementById("view");
  if (boot && v) {
    let gone = false, hold = 0;
    // The opening (Marek, 2026-12-05: "make it fun", no violet): the iPhone app starts on the launch screen's picture,
    // Penny alone on the app's own background. Penny crouches and hops; as she lands, four friends from the map pop out
    // beside her; then the picture grows a little and fades into the page. About 1.3 s, held even if the page is ready
    // sooner (top apps keep this under 2 s). Not with reduced motion: then the page simply fades in.
    if (document.documentElement.classList.contains("native") && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const pals = [["fox", -1, 1], ["frog", -1, 0], ["pig", 1, 0], ["penguin", 1, 1]];
      $(".bz", boot)?.insertAdjacentHTML("afterbegin", pals.map(([k, side, far], i) => `<i class="bf${far ? " far" : ""}${side > 0 ? " r" : ""}" style="--s:${side};--i:${i}">${zooScene(k)}</i>`).join(""));
      $$(".bf svg", boot).forEach((z, i) => zooPlay(z, i * 900));
      boot.classList.add("go");
      hold = performance.now() + 1300;
    }
    const off = () => {
      if (gone) return; gone = true; mo.disconnect();
      setTimeout(() => requestAnimationFrame(() => { boot.classList.add("out"); setTimeout(() => { $$(".bf svg", boot).forEach(zooStop); boot.remove(); }, 400); }), Math.max(0, hold - performance.now()));
    };
    const real = () => v.firstElementChild && !v.querySelector(":scope > .skel, :scope > .boot");
    const mo = new MutationObserver(() => { if (real()) off(); });
    mo.observe(v, { childList: true });
    setTimeout(off, 6000);
  }
}
// The app always opens on a course's home, never inside a round: a WKWebView reload kept #/s/<slug>/review and drew
// a quiz question for a second before the page moved on (Marek's recording, 2026-12-05). Duolingo opens on home too.
if (first) { const m = location.hash.match(/^#\/s\/([^/]+)\/(lesson|test|gold|endless|review)(\/|$)/); if (m) history.replaceState(null, "", location.pathname + location.search + "#/s/" + m[1]); }
if (first) {
  applyTheme();
  initNative(); // iPhone app only: status bar, keyboard, tab-bar haptics
  setLang(lang()).then(async () => {
    friendArrived();
    courseInviteArrived(); // a classmate's course link (?k=): its page opens first
    if (store.get("invite") && session()) await Promise.race([useInvite(), new Promise(r => setTimeout(r, 4000))]);
    // A ?c=<name> link from a bio opens on the quiz's first question instead of the landing page (only for a new visitor).
    countryArrived(location.search); // kvizoo.com/josie, /maya, /vale, /ines, /lena, /bia, /salma: that country's school levels, classes and dates (countries.js)
    quizArrived(location.search); // a ?c=<name> link from a bio: the name goes with the contact at save
    render();
  });
}
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => { });
