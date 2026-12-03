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

// Fill answers (2026-12-02): "exact" (accents, case and spaces don't matter), "typo" (1 letter off from 5 letters, 2 from 10;
// "increase" vs "decrease" is 2 apart and stays wrong), or null, when only the server's AI judge can still say it means the same.
const bare = s => norm(s).replace(/[^\p{L}\p{N}]+/gu, "");
function typoOk(given, want) {
  const a = bare(given), b = bare(want);
  const allow = b.length >= 10 ? 2 : b.length >= 5 ? 1 : 0;
  if (!allow || !a || Math.abs(a.length - b.length) > allow) return false;
  let prev = [...Array(b.length + 1).keys()];
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length] <= allow;
}
export function fillMatch(given, answers) {
  if (!norm(given)) return null;
  if (answers.some(a => norm(a) === norm(given) || (bare(a) && bare(a) === bare(given)))) return "exact";
  return answers.some(a => typoOk(given, a)) ? "typo" : null;
}

export const store = {
  get(k, dflt = null) { try { const v = localStorage.getItem("pc." + k); return v == null ? dflt : JSON.parse(v); } catch (e) { return dflt; } },
  set(k, v) { try { localStorage.setItem("pc." + k, JSON.stringify(v)); } catch (e) { } },
  del(k) { try { localStorage.removeItem("pc." + k); } catch (e) { } },
};

const API = "https://mlgedjxcoqaccbzxtmsu.supabase.co/functions/v1/pc-api";
export async function api(action, body = {}) {
  // Local testing only: a fake backend from scripts/dev (never on the live site, which isn't 127.0.0.1).
  if (location.hostname === "127.0.0.1" && localStorage.getItem("pc.dev.mock")) return (await import("/scripts/dev/mock-api.js")).mock(action, body);
  let r;
  try { r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...body }) }); }
  catch (e) { const err = new Error("offline"); err.code = "offline"; throw err; }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(j.error || "server"); err.code = j.error || "server"; err.status = r.status; throw err; }
  return j;
}

// Course text is written by an AI from uploaded slides and shares an origin with Anna's Penny, so it never becomes live HTML:
// raw HTML is shown as text, and links only go to web, mail or in-app addresses.
if (globalThis.marked) marked.use({
  renderer: { html: ({ text }) => esc(text) },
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
