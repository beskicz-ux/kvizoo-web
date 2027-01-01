// Shared helpers, mostly the same ones Penny uses. Every localStorage key here starts with pc., so Penny on the same site is never touched.
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const view = () => document.getElementById("view");
export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
export const pick = a => a[Math.floor(Math.random() * a.length)];
const pad = n => String(n).padStart(2, "0");
export const iso = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => iso(new Date());
const parseD = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parseD(s); d.setDate(d.getDate() + n); return iso(d); };
export const fmtDate = (s, lang) => parseD(s).toLocaleDateString(lang === "en" ? "en-GB" : "cs-CZ", { day: "numeric", month: "long", year: "numeric" });
export const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/\s+/g, " ").trim();

// Fill answers (2026-12-02, "close" 2026-12-06). "exact": case, spaces and hyphens don't matter. "close" (Marek, 2026-12-06: a typo
// is not a wrong answer): only the accents differ, the two words of the answer came in the other order, a small word ("the",
// "a", "v") was left out or added, or a typo: 1 letter off (a missing, extra, wrong or swapped letter) from 5 letters, 2 from 12.
// A typo must keep the first letter and every digit ("affect"/"effect", "1990"/"1991" stay wrong), "increase"/"decrease" and
// "hypertonic"/"hypotonic" are 2 apart and stay wrong, and a dropped "not"/"ne" never counts. null: only the server's AI judge
// can still say it means the same.
const bare = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, "");
const lowA = s => String(s || "").toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim(); // accents kept
const bareA = s => lowA(s).replace(/[^\p{L}\p{N}]+/gu, "");
const words = s => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const NEG = new Set(["not", "no", "nor", "ne", "ni", "nie", "non", "nem", "nao", "nicht", "kein"]);
// edits between a and b (insert, delete, change, or two neighbours swapped), stopping early once it is over max
function edits(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let pp = null, prev = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (pp && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], pp[j - 2] + 1);
    }
    if (Math.min(...cur) > max) return max + 1;
    pp = prev; prev = cur;
  }
  return prev[b.length];
}
const digits = s => (s.match(/\p{N}/gu) || []).join("");
function typoOk(given, want) {
  const a = bare(given), b = bare(want);
  const allow = b.length >= 12 ? 2 : b.length >= 5 ? 1 : 0;
  if (!allow || !a || a[0] !== b[0] || digits(a) !== digits(b)) return false;
  return edits(a, b, allow) <= allow;
}
// the same words in another order (answers of up to 3 words)
function swapped(given, want) {
  const a = words(given), b = words(want);
  return b.length >= 2 && b.length <= 3 && a.length === b.length && [...a].sort().join(" ") === [...b].sort().join(" ");
}
// one short word (3 letters at most, never a "not" and never a number) left out or added; at least 4 letters stay
function smallWord(given, want) {
  const a = words(given), b = words(want);
  if (Math.abs(a.length - b.length) !== 1) return false;
  const [lo, hi] = a.length < b.length ? [a, b] : [b, a];
  if (lo.join("").length < 4) return false;
  return hi.some((w, i) => w.length <= 3 && !NEG.has(w) && !/\p{N}/u.test(w) && [...hi.slice(0, i), ...hi.slice(i + 1)].join(" ") === lo.join(" "));
}
export function fillMatch(given, answers) {
  if (!bare(given)) return null;
  if (answers.some(a => lowA(a) === lowA(given) || (bareA(a) && bareA(a) === bareA(given)))) return "exact";
  return answers.some(a => (bare(a) && bare(a) === bare(given)) || typoOk(given, a) || swapped(given, a) || smallWord(given, a)) ? "close" : null;
}

export const store = {
  get(k, dflt = null) { try { const v = localStorage.getItem("pc." + k); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } },
  set(k, v) { try { localStorage.setItem("pc." + k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem("pc." + k); } catch (e) { } },
};

const API = "https://mlgedjxcoqaccbzxtmsu.supabase.co/functions/v1/pc-api";
export async function api(action, body = {}) {
  const done = busyStart(action);
  try { return await apiCall(action, body); } finally { done(); }
}
// pc-course (2027-01-01): uploads without the slide cap for paying accounts, and deleting a course. A function of its own.
export async function courseApi(action, body = {}) {
  const done = busyStart(action);
  try { return await apiCall(action, body, API.replace(/pc-api$/, "pc-course")); } finally { done(); }
}
async function apiCall(action, body, url = API) {
  // Local testing only: a fake backend from scripts/dev (never on the live site, which isn't 127.0.0.1).
  if (location.hostname === "127.0.0.1" && localStorage.getItem("pc.dev.mock")) return (await import("/scripts/dev/mock-api.js")).mock(action, body);
  let r;
  try { r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) }); }
  catch (e) { const err = new Error("offline"); err.code = "offline"; throw err; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(j.error || "server"); err.code = j.error || "server"; err.status = r.status; throw err; }
  return j;
}

// Course text is written by an AI from uploaded slides and shares an origin with Anna's Penny, so it never becomes live HTML:
// raw HTML is shown as text, and links only go to web, mail or in-app addresses.
if (globalThis.marked) marked.use({
  // An image in course text would load from any host and tell it who opened the course (security audit 2026-12-18, M5):
  // slides come through signed URLs, never through markdown, so an image shows as its alt text.
  renderer: { html: ({ text }) => esc(text), image: ({ text }) => esc(text || "") },
  walkTokens(tok) { if ((tok.type === "link" || tok.type === "image") && !/^(https?:|mailto:|#)/i.test(String(tok.href || "").trim())) tok.href = "#"; },
});
export function md(text, inline = false) {
  const math = [];
  const t = String(text ?? "").replace(/\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g, (m, a, b) => { math.push([a ?? b, a != null]); return `@@M${math.length - 1}@@`; });
  const html = inline ? marked.parseInline(t) : marked.parse(t);
  return html.replace(/@@M(\d+)@@/g, (m, i) => {
    const [tex, disp] = math[+i];
    try { return katex.renderToString(tex, { displayMode: disp, throwOnError: false, strict: false }); } catch (e) { return esc(tex); }
  });
}
export const mdi = t => md(t, true);

let AC = null;
function tone(seq) {
  if (store.get("sound", true) === false) return;
  try {
    AC = AC || new (window.AudioContext || window.webkitAudioContext)();
    let t = AC.currentTime;
    for (const [f, d, type = "sine", v = .14] of seq) {
      const o = AC.createOscillator(), g = AC.createGain();
      o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
      o.connect(g).connect(AC.destination); o.start(t); o.stop(t + d); t += d * .75;
    }
  } catch (e) { }
}
// Haptics, off with the Settings switch (pc.haptics). In the iPhone app: the Taptic Engine through @capacitor/haptics
// (Success for a right answer, Error for a wrong one, a selection tick or light tap otherwise). On the web: vibration where
// the browser allows it (Android Chrome); iPhone Safari ignores it.
const touch = (() => { try { return matchMedia("(pointer:coarse)").matches; } catch (e) { return false; } })();
const nativeHaptics = () => globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins?.Haptics || null;
export const canHaptic = () => !!nativeHaptics() || (touch && !!navigator.vibrate);
const VIBRATE = { right: 18, wrong: [35, 50, 35], select: 8, tap: 12, done: [20, 40, 20, 40, 60] };
export const haptic = (kind = "tap") => {
  if (store.get("haptics", true) === false) return;
  const H = nativeHaptics();
  if (H) {
    try {
      const p = kind === "right" || kind === "done" ? H.notification({ type: "SUCCESS" })
        : kind === "wrong" ? H.notification({ type: "ERROR" })
        : kind === "select" ? H.selectionChanged()
        : H.impact({ style: "LIGHT" });
      p?.catch?.(() => { });
    } catch (e) { }
    return;
  }
  if (touch && navigator.vibrate) try { navigator.vibrate(VIBRATE[kind] ?? VIBRATE.tap); } catch (e) { }
};
export const buzz = (kind = "tap") => haptic(kind);

/* ---------- tap feedback (Marek, 2026-12-06: "I click on a button and I have to wait 1 or 2 seconds") ---------- */
// Every tap answers in the same frame, without each button needing its own code:
// 1. pressed: .tap from the finger going down until it lifts (at least 90 ms, so a quick tap still shows). iPhone WebKit
//    only shows CSS :active when the page listens to touchstart, so until now most buttons never looked pressed there.
//    app.css styles .tap like :active (the lip buttons sink, everything else dims, like UIButton).
// 2. busy: when a tap's handler calls pc-api, the tapped button gets .wait (no second tap, a spinner after a blink) until
//    every call it started has answered. Not for links that change the page (the page shows its own skeleton), not for a
//    tap that opened a sheet, and not for calls that run in the background (BACKGROUND).
// 3. a light tap of the Taptic Engine on the main buttons in the iPhone app (haptic() is off with the Settings switch).
const TAPPABLE = "button, a[href], [role=button], [role=switch], [role=tab], [role=radio], [role=option], label, summary, .tile, .prow";
const MAIN_BTN = ".btn-p, .btn, .btn-s, .npop-go, .st-buy, .pc-unlock, .hero-go, .ob-tile";
const BACKGROUND = new Set(["account", "levels", "level_open", "progress_load", "progress_save", "voice_status", "energy", "energy_use", "invite",
  "update_order", "remove_file", "push_sub", "slide_urls", "lead", "sample_fact", "order_state", "visit"]);
const TAP = globalThis.pcTap ||= { down: null, downAt: 0, el: null, at: 0, hash: "" };
const unpress = () => {
  const el = TAP.down; TAP.down = null;
  if (el) setTimeout(() => el.classList.remove("tap"), Math.max(0, 90 - (performance.now() - TAP.downAt)));
};
if (typeof document !== "undefined" && !globalThis.pcTapWired) {
  globalThis.pcTapWired = true;
  document.addEventListener("touchstart", () => { }, { passive: true });
  document.addEventListener("pointerdown", e => {
    if (e.button > 0) return;
    const el = e.target.closest?.(TAPPABLE);
    if (!el || el.disabled || el.classList.contains("wait")) return;
    unpress(); TAP.down = el; TAP.downAt = performance.now(); el.classList.add("tap");
  }, true);
  for (const ev of ["pointerup", "pointercancel", "dragstart"]) document.addEventListener(ev, unpress, true);
  addEventListener("blur", unpress);
  addEventListener("scroll", unpress, { passive: true, capture: true });
  document.addEventListener("click", e => {
    const el = e.target.closest?.(TAPPABLE);
    TAP.el = el; TAP.at = performance.now(); TAP.hash = location.hash;
    if (el && !el.disabled && el.matches(MAIN_BTN) && nativeHaptics()) haptic("tap");
  }, true);
}
function busyStart(action) {
  const el = TAP.el, now = performance.now();
  if (!el || BACKGROUND.has(action) || !el.isConnected || location.hash !== TAP.hash) return () => { };
  if (!(now - TAP.at < 400 || el.pcBusy || now - (el.pcBusyEnd || 0) < 150)) return () => { };
  if (el.matches("a[href]:not([href='#'])") || el.matches("input, textarea, select, label")) return () => { };
  const sh = document.getElementById("sh"); if (sh && !sh.contains(el)) return () => { }; // the tap opened a sheet: that is the answer
  return markBusy(el);
}
// The same busy look for a wait that isn't pc-api (the App Store's sheet, StoreKit): const done = markBusy(button); … done().
export function markBusy(el) {
  if (!el) return () => { };
  if (!el.pcBusy) {
    el.classList.add("wait"); el.setAttribute("aria-busy", "true");
    if (getComputedStyle(el).position === "static") { el.style.position = "relative"; el.pcBusyPos = true; }
  }
  el.pcBusy = (el.pcBusy || 0) + 1;
  let once = false;
  return () => {
    if (once) return; once = true;
    el.pcBusy--; el.pcBusyEnd = performance.now();
    // a frame later, so a handler that calls pc-api twice in a row keeps one spinner instead of a blink between
    if (!el.pcBusy) setTimeout(() => {
      if (el.pcBusy) return;
      el.classList.remove("wait"); el.removeAttribute("aria-busy");
      if (el.pcBusyPos) { el.style.position = ""; el.pcBusyPos = false; }
    }, 60);
  };
}
export const sfx = {
  right: () => { haptic("right"); tone([[660, .12], [990, .22]]); },
  wrong: () => { haptic("wrong"); tone([[220, .2, "triangle", .12], [180, .25, "triangle", .1]]); },
  flip: () => { haptic("select"); tone([[520, .06, "sine", .06]]); },
  done: () => { haptic("done"); tone([[523, .12], [659, .12], [784, .12], [1046, .3]]); },
};
// A light sprinkle, not a party (Marek, 2026-12-03: "you can't read the text"): few small pieces in two or three calm
// colours, drifting down from the top and fading out before the middle of the screen, where the text is. Like Apple's
// and Headspace's quiet celebrations: it marks the moment and gets out of the way.
export function confetti(n = 28, cols = ["#E9773A", "#F2B630", "#FBE3D3"]) {
  const box = document.createElement("div"); box.className = "confetti";
  n = Math.min(n, 40);
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i");
    p.style.left = (4 + Math.random() * 92) + "vw"; p.style.background = pick(cols);
    p.style.animationDuration = (2.2 + Math.random() * 1.2) + "s"; p.style.animationDelay = (Math.random() * .5) + "s";
    p.style.setProperty("--r", (Math.random() * 540 - 270) + "deg"); p.style.setProperty("--dx", (Math.random() * 60 - 30) + "px");
    box.appendChild(p);
  }
  document.body.appendChild(box); setTimeout(() => box.remove(), 4200);
}
export function toast(msg) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg; document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}
export const I = (p, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${p}</svg>`;
export const ic = {
  x: I('<path d="M18 6L6 18M6 6l12 12"/>'),
  back: I('<path d="M15 18l-6-6 6-6"/>'),
  check: I('<path d="M20 6L9 17l-5-5"/>'),
  upload: I('<path d="M12 16V4M6 10l6-6 6 6M4 20h16"/>'),
  camera: I('<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'),
  file: I('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>'),
  book: I('<path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V2H6.5A2.5 2.5 0 0 0 4 4.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/>'),
  lock: I('<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>'),
  star: I('<path d="M12 2l3 7 7 .6-5.3 4.6L18.300 22 12 18l-6.300 4 1.600-7.800L2 9.600 9 9z"/>'),
  copy: I('<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>'),
};
// File-type icons (Marek 2026-11-27: a bare "P" or "W" in a square didn't say PowerPoint or Word): a page with a folded
// corner in the app's own colour, its mark inside (PowerPoint's pie, lines of text) and the short type at the bottom.
// Used on the upload step, in its file list and in the landing page's phone. A photo of notes is camIcon instead.
const KINDS = { pptx: ["#D35230", "PPT"], pdf: ["#E5484D", "PDF"], doc: ["#2B5DB8", "DOC"], txt: ["#5E6B7A", "TXT"] };
export const fileIcon = kind => {
  const [colour, label] = KINDS[kind] || KINDS.pdf;
  const mark = kind === "pptx"
    ? `<path d="M18 15a6.5 6.5 0 1 0 6.5 6.5H18z" fill="#fff"/><path d="M20 13v6.5h6.5a6.5 6.5 0 0 0-6.5-6.5z" fill="#fff" fill-opacity=".7"/>`
    : `<path d="M10 16h17M10 21h17M10 26h11" stroke="#fff" stroke-width="2.6" stroke-linecap="round"/>`;
  return `<svg class="fi" viewBox="0 0 38 46" aria-hidden="true"><path d="M5 1h20l12 12v29a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V4a3 3 0 0 1 3-3z" fill="${colour}"/>`
    + `<path d="M25 1v9a3 3 0 0 0 3 3h9z" fill="#fff" fill-opacity=".4"/>${mark}`
    + `<text x="19.5" y="40" text-anchor="middle" fill="#fff" style="font:800 10px var(--head), sans-serif">${label}</text></svg>`;
};
export const camIcon = `<i class="cami">${ic.camera}</i>`;
