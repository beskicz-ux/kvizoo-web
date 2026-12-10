// Admin page (kvizoo.com/app/admin.html). The key stays in memory only, so a reload asks again.
// Stats tab (2026-11-18, redesigned 2026-11-19): four headline numbers against the period before (each one picks what the big chart
//   shows), what's true right now, where accounts are now, visit to sale, sources, pages, devices, Stripe payments.
//   Visits come from web/hit.js (no cookies); sales are paid Stripe invoices, so test clicks and refunds are not in them.
//   2026-11-27, phone first (Marek reads it on his phone): the headline numbers follow the way in (visitors, contacts, accounts,
//   revenue), then the quiz start's funnel per bio link (kvizoo.com/klara) with its days and the contacts it brought, then the
//   chart and sources. The long lists (pages, devices, slides, payments) fold away on a phone. Rules it follows: one bar per
//   step with the count and "of the step before", no percentage and no "biggest drop" under 30 people, today's bar paler.
// Users tab (2026-11-19): one row per account: name, phone, email, the step it reached (generating → generated → level 1 started →
//   level 1 done → more levels), levels done, slides, API cost. pc-api admin users (supabase/functions/pc-api/users.js).
// Orders & courses tab: orders, courses, students, voice minutes, code reset.
// 2026-12-07 (Marek: "improve my analytics a lot"): periods Today, Yesterday, 7/30/90 days or any two dates; the setup funnel
//   (app and web, from the activity log of migration 036, and the web visit counter); who stopped after level 1 and why; a
//   student view per account (levels, study time per day, sessions and the screen they left on, give or take a plan, test the
//   course with their own progress, delete the account); a Live tab (who is in the app now, a feed of screens, the slide total).
//   The Klára quiz cards show only when the quiz had visitors in the period.
import { esc, api, store } from "./util.js";

const root = document.getElementById("kz");
let key = null, data = null, stats = null, users = null, usersErr = "", note = "", busy = false;
const pref = (k, ok, dflt) => { try { const v = localStorage.getItem("pc.admin." + k); return v != null && ok(v) ? v : dflt; } catch { return dflt; } };
const keep = (k, v) => { try { localStorage.setItem("pc.admin." + k, String(v)); } catch { /* fine */ } };
let tab = pref("tab", v => ["stats", "live", "users", "fleet", "activity", "orders"].includes(v), "stats");
let fleet = null; // the Fleet tab (pc-api admin fleet), loaded when the tab opens
let days = +pref("days", v => [1, 7, 30, 90].includes(+v), 30);
// A period of whole days instead of "the last N": Yesterday, or two dates picked by hand. null = the last `days` days.
let range = null, setup = null, live = null, liveT = null, view = null, viewData = null, viewErr = "";
let metric = pref("metric", v => ["visitors", "leads", "conv", "signups", "sales"].includes(v), "visitors");
let qLink = pref("qlink", v => /^[a-z0-9._-]{1,40}$/.test(v), "");
let more = pref("more", v => v === "1" || v === "0", "");
let stepFilter = "all", query = "", sort = { k: "created_at", dir: -1 };
const call = (name, body = {}) => api("admin_" + name, { adminKey: key, ...body });
const when = v => v ? new Date(v).toLocaleString("cs-CZ", { dateStyle: "short", timeStyle: "short" }) : "–";
const mins = s => `${Math.round((s || 0) / 60)}`;
const total = c => ["flashcard", "mc", "tf", "fill", "match"].reduce((n, k) => n + (c?.[k] || 0), 0);
const num = v => new Intl.NumberFormat("en-GB").format(v ?? 0);
const usd = v => v == null ? "–" : "$" + (v < 10 ? v.toFixed(2) : num(Math.round(v)));
const DAY = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const dayLabel = d => DAY.format(new Date(d + "T12:00:00Z"));
const pragueDay = v => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Prague" }).format(new Date(v));
const money = m => Object.entries(m || {}).filter(([, v]) => v).map(([c, v]) =>
  new Intl.NumberFormat(c === "czk" ? "cs-CZ" : "en-US", { style: "currency", currency: c.toUpperCase(), maximumFractionDigits: c === "czk" ? 0 : 2 }).format(v)).join(" + ") || "0 Kč";
// "3 h ago", "yesterday", "5 days ago"; the exact time sits in the title.
const ago = v => {
  if (!v) return "–";
  const m = Math.round((Date.now() - Date.parse(v)) / 60000);
  return m < 2 ? "just now" : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : m < 2880 ? "yesterday" : m < 60 * 24 * 45 ? `${Math.round(m / 1440)} days ago` : when(v).split(" ")[0];
};
const agoCell = v => `<span title="${esc(when(v))}">${ago(v)}</span>`;
const notrack = () => { try { return !!localStorage.getItem("pc.notrack"); } catch { return false; } };
const setNotrack = on => { try { on ? localStorage.setItem("pc.notrack", "1") : localStorage.removeItem("pc.notrack"); } catch { /* blocked */ } };

function login(err = "") {
  root.innerHTML = `<div class="kz-gate"><div><h1>Kvizoo <span>admin</span></h1><p class="kz-gcount" hidden><b id="gsc">0</b>slides turned into courses</p><form class="kz-login" id="f">
    <input type="text" name="username" autocomplete="username" value="kvizoo-admin" hidden>
    <input class="ob-in" id="k" name="password" type="password" inputmode="numeric" autocomplete="current-password" placeholder="Admin key" aria-label="Admin key">
    <button class="btn-p">Open</button><p class="kz-err" role="alert">${esc(err)}</p></form></div></div>`;
  document.getElementById("k").focus(); // the page opens ready to type: the key, then Enter (the form's own submit)
  document.getElementById("f").onsubmit = async e => {
    e.preventDefault();
    key = document.getElementById("k").value.trim();
    // One call checks the key; only then the others, so a wrong key costs one try, not three.
    try { await loadStats(); setNotrack(true); stopCount(); } // this browser is Marek's: its visits stop counting (the box on the page undoes it)
    catch (er) { key = null; return login(er.code === "too_many" ? "Too many wrong keys. Wait 10 minutes, or up to a day if many were tried from everywhere (your phone got an alert)." : er.code === "bad_admin" ? "That key doesn't work." : `Something broke: ${er.code || er.message}`); }
    await Promise.all([loadUsers(), loadSetup(), loadLive()]);
    if (tab === "orders") await loadOrders();
    if (tab === "live") await loadLive();
    if (tab === "fleet") await loadFleet();
    paint();
  };
  countSlides();
}
const periodBody = () => range ? { from: range.from, to: range.to } : { days };
async function loadStats() { stats = await call("stats", periodBody()); }
// The setup funnel needs pc-api with admin funnel; without it the card says so and the rest works.
async function loadSetup() { try { setup = await call("funnel", periodBody()); } catch (e) { setup = { error: e.code || e.message }; } }
// The Users tab needs pc-api with admin users; until it's deployed the rest of the page still works.
async function loadUsers() {
  try { users = await call("users"); usersErr = ""; }
  catch (e) { users = null; usersErr = e.code === "no_action" ? "The Users tab needs the new pc-api (admin users), which isn't deployed yet." : `Users didn't load: ${e.code || e.message}`; }
}
async function loadOrders() { try { data = await call("overview"); } catch (e) { note = `<span class="kz-err">Failed: ${esc(e.code || e.message)}</span>`; } }

// ---------- frame: title and tabs ----------
function paint() {
  const tabBtn = (id, label, n) => `<button data-tab="${id}" aria-pressed="${tab === id}">${label}${n != null ? `<span class="kz-cnt">${num(n)}</span>` : ""}</button>`;
  root.innerHTML = `<div class="kz-top"><h1>Kvizoo <span>admin</span></h1><div class="kz-tabs" role="group" aria-label="Sections">${tabBtn("stats", "Stats")}${tabBtn("live", "Live", live ? live.activeNow : null)}${tabBtn("users", "Users", users?.users.length)}${tabBtn("fleet", "Fleet")}${tabBtn("activity", "Daily activity")}${tabBtn("orders", "Orders &amp; courses")}</div></div>
  ${note ? `<div class="kz-note">${note}</div>` : ""}<div id="body"></div>`;
  note = "";
  root.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => go(b.dataset.tab));
  const body = root.querySelector("#body");
  if (tab !== "live") stopLive();
  if (tab === "stats") paintStats(body); else if (tab === "live") paintLive(body); else if (tab === "users") (view ? paintStudent(body) : paintUsers(body)); else if (tab === "fleet") paintFleet(body); else if (tab === "activity") paintActivity(body); else paintOrders(body);
}
async function go(t) {
  if (busy) return;
  tab = t; keep("tab", t);
  if (t === "users" && view && tab === "users") view = null; // tapping Users again goes back to the list
  tab = t; keep("tab", t);
  if (t === "orders" && !data) { busy = true; root.querySelector("#body").innerHTML = `<p class="kz-muted">Loading…</p>`; await loadOrders(); busy = false; }
  if (t === "live") { busy = true; await loadLive(); busy = false; }
  if (t === "fleet") { busy = true; root.querySelector("#body").innerHTML = `<p class="kz-muted">Loading…</p>`; await loadFleet(); busy = false; }
  paint();
}
// d: a number of days back (1 = today), or r: { from, to } whole days (Yesterday, or picked dates).
async function period(d, r = null) {
  if (busy) return;
  busy = true; range = r; if (!r) { days = d; keep("days", d); }
  root.querySelectorAll("[data-days]").forEach(b => { b.disabled = true; });
  try { await Promise.all([loadStats(), loadSetup(), loadLive()]); } catch (e) { note = `<span class="kz-err">Failed: ${esc(e.code || e.message)}</span>`; }
  busy = false; paint();
}
const addDays = (day, n) => new Date(Date.parse(day + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const yesterday = () => addDays(pragueDay(Date.now()), -1);
// The period in words, for card headers.
const periodName = () => !range ? (days === 1 ? "today" : `${days} days`)
  : range.from === range.to ? (range.from === yesterday() ? "yesterday" : dayLabel(range.from)) : `${dayLabel(range.from)} – ${dayLabel(range.to)}`;

// ---------- charts ----------
// Nice round gridlines: up to 4 steps of 1, 2 or 5 × 10^k, whole numbers only.
function scale(max) {
  if (!(max > 0)) return { top: 4, step: 1 };
  const raw = max / 4, mag = 10 ** Math.floor(Math.log10(raw)), step = Math.max(1, [1, 2, 5, 10].map(m => m * mag).find(s => s >= raw));
  return { top: Math.ceil(max / step) * step, step };
}
// One series, bars per day, one y axis, hover or tap for the day's numbers. rows: [{ label, v, tip, off }]; off = not counted yet.
const charts = {};
let chartId = 0, hiders = [];
function barChart(rows, { h = 220, unit = "", color = "" } = {}) {
  const id = "c" + ++chartId, { top, step } = scale(Math.max(0, ...rows.map(r => r.v)));
  const grid = [];
  for (let t = 0; t <= top; t += step) grid.push(t);
  const n = rows.length, every = n <= 10 ? 1 : Math.ceil(n / 7);
  const xs = rows.map((r, i) => (n - 1 - i) % every === 0 ? `<span style="left:${(i + .5) / n * 100}%"${(n - 1 - i) / every % 2 ? " class=\"alt\"" : ""}>${esc(r.label)}</span>` : "").join("");
  charts[id] = rows;
  return `<div class="kz-ch" style="--h:${h}px${color ? `;--bar:${color}` : ""}">
      <div class="kz-y" aria-hidden="true">${grid.map(t => `<span style="bottom:${t / top * 100}%">${num(t)}${unit}</span>`).join("")}</div>
      <div class="kz-plot" data-chart="${id}" role="img" aria-label="${rows.map(r => `${r.label} ${r.off ? "not counted" : r.v}`).join(", ")}">
        ${grid.slice(1).map(t => `<div class="kz-gl" style="bottom:${t / top * 100}%"></div>`).join("")}
        <div class="kz-cols"${n > 45 ? ' style="gap:1px"' : ""}>${rows.map((r, i) => `<div class="kz-col${r.off ? " off" : ""}${r.part ? " part" : ""}"><i style="height:${r.off ? 0 : r.v / top * 100}%;--i:${i}"${r.v && !r.off ? "" : ' class="z"'}></i></div>`).join("")}</div>
        <div class="kz-tip" hidden></div>
      </div>
      <div class="kz-x" aria-hidden="true">${xs}</div>
    </div>`;
}
function wireCharts(el) {
  hiders = [];
  el.querySelectorAll("[data-chart]").forEach(plot => {
    const rows = charts[plot.dataset.chart], tip = plot.querySelector(".kz-tip"), cols = plot.querySelectorAll(".kz-col");
    let on = -1;
    const show = e => {
      const r = plot.getBoundingClientRect(), i = Math.max(0, Math.min(rows.length - 1, Math.floor((e.clientX - r.left) / r.width * rows.length)));
      if (i !== on) { cols[on]?.classList.remove("on"); cols[i].classList.add("on"); on = i; tip.innerHTML = rows[i].tip; }
      tip.hidden = false;
      const x = (i + .5) / rows.length * r.width, w = tip.offsetWidth;
      tip.style.left = Math.max(0, Math.min(r.width - w, x - w / 2)) + "px";
    };
    const hide = () => { tip.hidden = true; cols[on]?.classList.remove("on"); on = -1; };
    plot.addEventListener("pointermove", show);
    plot.addEventListener("pointerdown", show);
    // A finger lifting fires pointerleave at once, so on touch the numbers stay until a tap somewhere else.
    plot.addEventListener("pointerleave", e => { if (e.pointerType !== "touch") hide(); });
    hiders.push([plot, hide]);
  });
}
document.addEventListener("pointerdown", e => { for (const [plot, hide] of hiders) if (!plot.contains(e.target)) hide(); });
// A small area line under a headline number: the shape of the period, no axes.
function spark(vals) {
  if (vals.length < 2) return "";
  const max = Math.max(1, ...vals), n = vals.length - 1, pts = vals.map((v, i) => `${(i / n * 100).toFixed(2)},${(28 - v / max * 26).toFixed(2)}`);
  return `<svg viewBox="0 0 100 28" preserveAspectRatio="none" aria-hidden="true"><path class="a" d="M0,28 L${pts.join(" L")} L100,28 Z"/><path class="l" d="M${pts.join(" L")}"/></svg>`;
}
// Horizontal bars for a few named rows: label, bar against the largest, number, and a share when asked.
const hbars = (rows, { pctOf = null } = {}) => {
  const max = Math.max(1, ...rows.map(r => r[1]));
  return `<div class="kz-h">${rows.map(([label, v, sub]) => `<div class="hl">${label}${sub ? `<br><span class="kz-muted">${sub}</span>` : ""}</div>
    <div class="hb"><i style="width:${v / max * 100}%"${v ? "" : ' class="z"'}></i></div><div class="hn">${num(v)}${pctOf ? ` <span class="kz-muted">${Math.round(v / pctOf * 100)}%</span>` : ""}</div>`).join("")}</div>`;
};
// A table of counts with a thin share bar in the first number column; past `cap` rows the rest fold away.
// `narrow` lists the columns a phone leaves out (with the share bar), so the table fits without sideways scrolling.
function countTable(head, rows, { share = 1, cap = 0, narrow = null } = {}) {
  const max = Math.max(1, ...rows.map(r => +r[share] || 0));
  const cls = i => [i ? "kz-n" : "", narrow?.includes(i) ? "kz-hm" : ""].filter(Boolean).join(" ");
  const shareCls = `kz-sh${narrow ? " kz-hm" : ""}`;
  const tr = r => `<tr>${r.map((c, i) => `<td${cls(i) ? ` class="${cls(i)}"` : ""}>${i ? num(c) : c}</td>`).join("")}${share ? `<td class="${shareCls}">${+r[share] ? `<i style="width:${r[share] / max * 100}%"></i>` : ""}</td>` : ""}</tr>`;
  const headRow = `<tr>${head.map((h, i) => `<th${cls(i) ? ` class="${cls(i)}"` : ""}>${h}</th>`).join("")}${share ? `<th${narrow ? ' class="kz-hm"' : ""}></th>` : ""}</tr>`;
  if (!rows.length) return `<div class="kz-scroll"><table>${headRow}<tr><td colspan="${head.length + 1}" class="kz-muted">Nothing yet in this period.</td></tr></table></div>`;
  const shown = cap && rows.length > cap + 2 ? rows.slice(0, cap) : rows, rest = rows.slice(shown.length);
  return `<div class="kz-scroll"><table>${headRow}${shown.map(tr).join("")}</table></div>
    ${rest.length ? `<details class="kz-more"><summary>Show ${rest.length} more</summary><div class="kz-scroll"><table>${rest.map(tr).join("")}</table></div></details>` : ""}`;
}
// The how-to-read note sits behind a small "i" next to the title (2026-12-09 clean-up: numbers first, words on request).
const card = (title, inner, { aside = "", foot = "", flush = false } = {}) =>
  `<div class="kz-card${flush ? " flush" : ""}"><h3><span>${title}${foot ? `<button class="kz-i" aria-expanded="false" aria-label="How to read this" title="How to read this">i</button>` : ""}</span>${aside ? `<small>${aside}</small>` : ""}</h3>${inner}${foot ? `<p class="kz-foot" hidden>${foot}</p>` : ""}</div>`;
document.addEventListener("click", e => {
  const b = e.target.closest?.(".kz-i"), f = b?.closest(".kz-card")?.querySelector(":scope > .kz-foot");
  if (f) { f.hidden = !f.hidden; b.setAttribute("aria-expanded", String(!f.hidden)); }
});

// ---------- Stats tab ----------
const SOURCE_NOTE = { direct: "typed in, a bookmark, or an app that hides it", unknown: "before visit counting, or no visit that day" };
const srcLabel = s => `<b>${esc(s)}</b>${SOURCE_NOTE[s] ? `<span class="sub">${SOURCE_NOTE[s]}</span>` : ""}`;
const PAGE_NAMES = {
  "/": "Landing (kvizoo.com)", "/en/": "English share card", "/app/": "App: welcome", "/app/new": "Setup", "/app/new/files": "Setup 1: slides", "/app/new/tutor": "Setup 2: tutor", "/app/new/ask": "Setup 3: questions",
  "/app/new/formats": "Setup 4: question types", "/app/new/source": "Setup 5: where from", "/app/new/school": "Setup 6: school", "/app/new/date": "Setup 7: exam date",
  "/app/new/notify": "Setup 8: reminders", "/app/new/account": "Setup 9: account", "/app/s/gold": "Gold round", "/app/s/voice": "Voice tutor", "/app/plus": "Plans (levels)",
  "/app/s": "Course home", "/app/s/lesson": "Lesson", "/app/s/practice": "Practice", "/app/s/review": "Review", "/app/s/test": "Test", "/app/s/notes": "Notes",
  "/app/s/progress": "Progress", "/app/s/settings": "Course settings", "/app/unlock": "Plans and prices", "/app/paid": "After paying", "/app/wait": "Course being made",
  "/app/login": "Sign in", "/app/t": "Tester link", "/priprava-na-zkousky/": "Exam prep: all schools",
  "/app/upload-tap": "Tapped \"Upload slides\"", "/app/upload-cancel": "Closed the picker with no file", "/app/topic-tap": "Tapped \"No materials\"",
  "/app/save": "Save screen (account)", "/app/save-gate": "Tapped a lesson as a guest (account wall)",
  "/app/save-email": "Save screen: opened the form", "/app/save-back": "Save screen: went back", "/app/save-later": "Save screen: Later (old)",
  "/klara/": "Klára bio link (kvizoo.com/klara)", "/bara/": "Bára bio link (kvizoo.com/bara)", "/josie/": "Josie bio link (kvizoo.com/josie)", "/maya/": "Maya bio link (kvizoo.com/maya)", "/vale/": "Vale bio link (kvizoo.com/vale)", "/ines/": "Inès bio link (kvizoo.com/ines)",
  "/lena/": "Lena bio link (kvizoo.com/lena)", "/bia/": "Bia bio link (kvizoo.com/bia)", "/salma/": "Salma bio link (kvizoo.com/salma)", "/app/q": "Quiz start", "/app/q/1": "Quiz: question 1 (exam date)", "/app/q/2": "Quiz: question 2 (how much)",
  "/app/q/3": "Quiz: question 3 (how they study)", "/app/q/4": "Quiz: question 4 (time a day)", "/app/q/5": "Quiz: question 5 (what annoys them)",
  "/app/q/contact": "Quiz: contact step", "/app/q/contact-email": "Quiz: left an email", "/app/q/contact-phone": "Quiz: left a phone number",
  "/app/q/plan": "Quiz: the plan", "/app/q/upload-tap": "Quiz: tapped \"Upload slides\"", "/app/q/upload-cancel": "Quiz: closed the picker with no file",
  "/app/q/mail-tap": "Quiz: tapped \"send me the link\"", "/app/q/mail-sent": "Quiz: plan link emailed",
};
const pageLabel = p => `${esc(PAGE_NAMES[p] || (p.startsWith("/priprava-na-zkousky/") ? "Exam prep: " + p.split("/")[2].toUpperCase() : p))}<span class="sub">${esc(p)}</span>`;
const KIND = { new: "new subscription", renewal: "renewal", change: "plan change", other: "other" };
const spanDays = () => range ? Math.round((Date.parse(range.to) - Date.parse(range.from)) / 864e5) + 1 : days;
const vsText = () => !range && days === 1 ? "vs yesterday by this time" : spanDays() === 1 ? "vs the day before" : `vs the ${spanDays()} days before`;
// The change against the period before, as a small pill. prev null = nothing to compare with (not counted then).
function delta(cur, prev) {
  if (prev == null || cur == null) return `<span class="kz-d na" title="Not counted in the period before">no earlier data</span>`;
  if (cur === prev) return `<span class="kz-d same" title="${vsText()}">same</span>`;
  // No percentage on a small base: from 2 to 5 is "+3", not "150%".
  const up = cur > prev, d = Math.abs(cur - prev), pct = prev >= 10 ? ` · ${Math.round(d / prev * 100)}%` : "";
  return `<span class="kz-d ${up ? "up" : "down"}" title="${vsText()}: ${num(prev)}">${up ? "▲" : "▼"} ${num(d)}${pct}</span>`;
}
const pct1 = v => v == null ? "–" : `${v >= 10 ? Math.round(v) : Math.round(v * 10) / 10}%`;
// A rate's change in percentage points ("▲ 1.2 pts"), the way Shopify shows conversion against the period before.
function deltaPts(cur, prev) {
  if (prev == null || cur == null) return `<span class="kz-d na" title="Not counted in the period before">no earlier data</span>`;
  const d = Math.round((cur - prev) * 10) / 10;
  if (!d) return `<span class="kz-d same" title="${vsText()}">same</span>`;
  return `<span class="kz-d ${d > 0 ? "up" : "down"}" title="${vsText()}: ${pct1(prev)}">${d > 0 ? "▲" : "▼"} ${Math.abs(d)} pts</span>`;
}

// ---------- numbers that count (2026-12-09 v2) ----------
// A number is written in full at once (no script, reduced motion) and then counts from the value it last showed to the new one,
// so a new period rolls the numbers instead of jumping; a repaint with the same value doesn't move.
const shown = {};
const FMT = { n: v => num(Math.round(v)), p: v => pct1(v) };
const fmtOf = f => FMT[f] || (v => new Intl.NumberFormat(f === "czk" ? "cs-CZ" : "en-US", { style: "currency", currency: f.toUpperCase(), maximumFractionDigits: f === "czk" ? 0 : 2 }).format(v));
const count = (k, v, f = "n") => `<span class="kz-cnum" data-k="${esc(k)}" data-v="${+v || 0}" data-f="${esc(f)}">${fmtOf(f)(+v || 0)}</span>`;
function runCounts(el) {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  el.querySelectorAll(".kz-cnum").forEach(node => {
    const k = node.dataset.k, to = +node.dataset.v, fmt = fmtOf(node.dataset.f), from = shown[k] ?? 0;
    shown[k] = to;
    if (calm || from === to) return;
    const t0 = performance.now(), ms = 900;
    const step = t => { const x = Math.min(1, (t - t0) / ms), e = 1 - (1 - x) ** 3; node.textContent = fmt(from + (to - from) * e); if (x < 1 && node.isConnected) requestAnimationFrame(step); };
    node.textContent = fmt(from); requestAnimationFrame(step);
  });
}

// ---------- the conversion funnel (2026-12-09 v2, after Shopify's conversion breakdown) ----------
// Visitors (the visit counter) then every setup started in the period followed to its furthest step (pc-api funnel → journey).
// Each step: how many, the share of the first step, the share of the step before that went on and how many dropped there.
const JSTEPS = [["started", "Started setup"], ["material", "Uploaded slides or picked a topic"], ["signup", "Reached sign-up"], ["account", "Made an account"], ["lesson", "Opened lesson 1"], ["paid", "Started a trial or paid"]];
function journeyCard({ visitors, prevVisitors }) {
  const J = setup?.journey, Jp = setup?.prevJourney;
  if (!J) return card("Conversion funnel", `<p class="kz-muted">${setup?.error ? (setup.error === "no_action" ? "Needs the new pc-api." : `Didn't load: ${esc(setup.error)}`) : setup ? "Needs the new pc-api (admin funnel → journey)." : "Loading…"}</p>`);
  const steps = [...(visitors != null ? [["Visitors", visitors]] : []), ...JSTEPS.map(([k, l]) => [l, J[k] || 0])];
  const base = steps[0][1], top = Math.max(1, ...steps.map(s => s[1]));
  let leak = 0; // the step that loses the most people, named only from ENOUGH people on
  steps.forEach(([, n], i) => { if (i && steps[i - 1][1] >= ENOUGH && steps[i - 1][1] - n > (leak ? steps[leak - 1][1] - steps[leak][1] : 0)) leak = i; });
  const conv = base ? J.account / base * 100 : null;
  const prevBase = visitors != null ? prevVisitors : Jp?.started, convPrev = Jp && prevBase ? Jp.account / prevBase * 100 : null;
  const li = ([label, n], i) => {
    const prev = i ? steps[i - 1][1] : 0, on = prev ? Math.round(n / prev * 100) : 0;
    const share = i && base ? `<small>${pct1(n / base * 100)} of ${visitors != null ? "visitors" : "setups"}</small>` : "";
    const under = !i ? (visitors != null ? "one browser a day" : "every setup in the period")
      : prev ? `${prev >= 10 ? `<span class="st">${on}%</span> went on · ` : ""}${prev - n > 0 ? `<span class="dr">${num(prev - n)} dropped</span>` : "nobody dropped"}` : "nobody to follow";
    return `<li class="${i === leak && leak ? "leak " : ""}${i === steps.length - 1 ? "last" : ""}" style="--i:${i};--w:${(n / top * 100).toFixed(1)};--pw:${i ? (prev / top * 100).toFixed(1) : 0}">
      <span class="jl">${label}</span><span class="jn">${count("j." + i, n)}${share}</span><span class="jb"><i class="g"></i><i class="f${n ? "" : " z"}"></i></span><span class="jd">${under}</span></li>`;
  };
  return card("Conversion funnel", `<div class="kz-jhead"><b>${count("j.conv", conv, "p")}</b><span>of ${visitors != null ? "visitors" : "started setups"} made an account</span>${deltaPts(conv, convPrev)}<span>· ${num(J.paid)} started a trial or paid</span></div>
    <ol class="kz-jf" style="--n:${steps.length}">${steps.map(li).join("")}</ol>`,
    { aside: periodName(), foot: `Visitors come from the visit counter (one browser a day, web). From "Started setup" on, every setup begun in the period (web and iPhone app) is followed to the furthest step it reached, even if that was later. Reached sign-up = saw the account step or the save screen. Opened lesson 1 comes from the activity log, which began 7 Dec 2026. Trial or paid = its account started a trial or a plan in Stripe or the App Store (not tester gifts). The hatched part is who dropped at that step. The change is against the ${spanDays() === 1 ? "day" : spanDays() + " days"} before. Percentages of the step before show from 10 people.` });
}

// ---------- right now (Shopify's Live View, 2026-12-09 v2) ----------
// What the people in the app now are doing, from the screen they are on.
function behaviour(people = []) {
  const b = { setup: 0, sign: 0, study: 0 };
  for (const p of people) { const s = p.screen || ""; if (["/app/save", "/app/new/account", "/app/login"].includes(s)) b.sign++; else if (s.startsWith("/app/s")) b.study++; else b.setup++; }
  return b;
}
const behHtml = b => `<div class="kz-beh"><div style="--c:var(--k1)"><b>${num(b.setup)}</b><i></i>In setup</div><div style="--c:var(--k3)"><b>${num(b.sign)}</b><i></i>At sign-up</div><div style="--c:var(--k2)"><b>${num(b.study)}</b><i></i>Studying</div></div>`;
function nowCard() {
  const L = live;
  if (!L || L.error) return card("Right now", `<p class="kz-muted">${esc(L?.error || "Loading…")}</p>`);
  return card("Right now", `<div class="kz-rn"><span class="kz-pulse${L.activeNow ? "" : " off"}"></span><b>${count("live.now", L.activeNow)}</b><span>in the app now</span></div>
    <div class="kz-rnrow"><span><b>${num(L.last30 ?? 0)}</b> last 30 min</span><span><b>${num(L.today)}</b> today</span></div>${behHtml(behaviour(L.people))}`,
    { aside: `<a href="#" data-goto="live" class="kz-link">Open Live</a>`, foot: "In the app now = a screen opened or a heartbeat in the last 2 minutes. In setup = the welcome, setup and wait screens; At sign-up = the save screen, the account step or sign-in; Studying = inside a course. Loaded with the page; Refresh or the Live tab update it." });
}

// ---------- the quiz start: one funnel per bio link (kvizoo.com/klara, or any ?c=<name>) ----------
// pc_stats (migration 020) follows the same visitors through one day and says how many reached each step; QSTEPS picks
// the steps worth a row (the five questions are one row, with where people stopped written under it).
const QSTEPS = [[0, "Opened the link"], [1, "Saw question 1"], [6, "Answered all 5"], [7, "Left a contact"], [8, "Saw the plan"], [9, "Tapped Upload slides"], [10, "Chose slides"], [11, "Made an account"]];
const ENOUGH = 30; // under this many people a percentage says little: one person moves it by 3 points or more
const linkName = l => l === "-" ? "no link" : l;
const ANSWER = {
  when: { week: "exam within a week", weeks: "exam in 2 to 3 weeks", month: "exam in a month or more", idk: "exam date unknown" },
  size: { s: "about 80 slides", m: "about 200 slides", l: "about 400 slides", idk: "doesn't know how much" },
  how: { reread: "rereads", notes: "writes notes", quiz: "tests themself", none: "hasn't started" },
  time: { 15: "15 min a day", 30: "30 min a day", 60: "an hour a day", var: "time varies" },
  pain: { forget: "forgets in a week", late: "leaves it to the last night", start: "doesn't know where to start", much: "too much of it" },
};
const answerWords = a => Object.keys(ANSWER).map(k => ANSWER[k][a?.[k]]).filter(Boolean).join(" · ");
function quizFunnel(q) {
  const st = q.steps || [], first = st[0] || 0, small = first < ENOUGH;
  const rows = QSTEPS.map(([k, label], i) => ({ label, n: st[k] || 0, prev: i ? st[QSTEPS[i - 1][0]] || 0 : 0 }));
  let leak = 0; // the step that loses the most people; not named on a small sample
  if (!small) rows.forEach((r, i) => { if (i && r.prev - r.n > (leak ? rows[leak].prev - rows[leak].n : 0)) leak = i; });
  const stopped = [1, 2, 3, 4, 5].map(k => [k, (st[k] || 0) - (st[k + 1] || 0)]).filter(([, n]) => n > 0).map(([k, n]) => `Q${k} ${num(n)}`).join(" · ");
  return `<ol class="kz-fn">${rows.map((r, i) => {
    const pct = i && r.prev >= ENOUGH ? ` · ${Math.round(r.n / r.prev * 100)}%` : "";
    const under = [i === leak && leak ? `Biggest drop: ${num(r.prev - r.n)} left here` : "", i === 2 && stopped ? `Stopped at: ${stopped}` : ""].filter(Boolean).join(". ");
    return `<li${i === leak && leak ? ' class="leak"' : ""}><div class="kf-t"><span class="kf-l">${r.label}</span><span class="kf-v"><b>${num(r.n)}</b>${i ? `<span class="kz-muted"> of ${num(r.prev)}${pct}</span>` : ""}</span></div>
      <div class="kf-b"><i class="p" style="width:${i && first ? r.prev / first * 100 : 0}%"></i><i style="width:${first ? r.n / first * 100 : 0}%"${r.n ? "" : ' class="z"'}></i></div>${under ? `<div class="kf-d">${under}</div>` : ""}</li>`;
  }).join("")}</ol>`;
}
// The link's days, newest first, from its first day with anything in it.
function quizDays(q, today) {
  const all = q.daily || [], from = all.findIndex(d => d.opened || d.leads);
  const days = (from < 0 ? [] : all.slice(from)).reverse();
  const z = v => v ? num(v) : `<span class="kz-muted">·</span>`;
  const tr = d => `<tr><td>${dayLabel(d.day)}${d.day === today ? `<span class="sub">so far</span>` : ""}</td><td class="kz-n"><b>${z(d.opened)}</b></td><td class="kz-n">${z(d.answered)}</td><td class="kz-n">${z(d.leads)}</td><td class="kz-n">${z(d.tapped)}</td><td class="kz-n">${z(d.done)}</td></tr>`;
  const head = `<tr><th>Day</th><th class="kz-n">Opened</th><th class="kz-n">Quiz done</th><th class="kz-n">Contact</th><th class="kz-n">Upload tap</th><th class="kz-n">Account</th></tr>`;
  if (!days.length) return `<div class="kz-scroll"><table class="kz-days">${head}<tr><td colspan="6" class="kz-muted">Nobody opened this link in the period.</td></tr></table></div>`;
  const shown = days.length > 9 ? days.slice(0, 7) : days, rest = days.slice(shown.length);
  return `<div class="kz-scroll"><table class="kz-days">${head}${shown.map(tr).join("")}</table></div>
    ${rest.length ? `<details class="kz-more"><summary>Show ${rest.length} more days</summary><div class="kz-scroll"><table class="kz-days">${rest.map(tr).join("")}</table></div></details>` : ""}`;
}
// A contact is typed by a visitor: shown as text, and the link only ever gets an email address or digits.
function leadRow(l) {
  const c = String(l.contact || ""), href = l.kind === "phone" ? "tel:" + c.replace(/[^\d+]/g, "") : "mailto:" + encodeURIComponent(c);
  return `<li><a href="${esc(href)}">${esc(c)}</a><span class="sub">${esc(linkName(l.link || "-"))} · ${agoCell(l.at)}${l.mailed ? " · plan link emailed" : ""}${l.lang ? ` · ${esc(l.lang)}` : ""}</span>
    ${answerWords(l.answers) ? `<span class="sub">${esc(answerWords(l.answers))}</span>` : ""}</li>`;
}

function paintStats(el) {
  if (!stats) { el.innerHTML = `<p class="kz-muted">Loading…</p>`; return; }
  for (const k in charts) delete charts[k];
  const s = stats, T = s.totals || {}, P = s.prev || {}, pay = s.pay || {}, now = s.now || {};
  const pd = (label, d) => `<button data-days="${d}" aria-pressed="${!range && days === d}">${label}</button>`;
  const isY = range && range.from === range.to && range.from === yesterday(), isC = range && !isY;
  const todayD = pragueDay(Date.now());
  const since = now.trackingSince ? pragueDay(now.trackingSince) : null;
  const byDay = pay.byDay || {};
  const daily = (s.daily || []).map(d => ({ ...d, sales: byDay[d.day]?.n || 0, fresh: byDay[d.day]?.fresh || 0 }));
  // Visits only count from the day tracking started: earlier days are hatched, and the visitor numbers have nothing to compare with.
  const fullVisits = !!since && since <= (daily[0]?.day || since);
  const prevVisits = !!since && s.prevFrom && since <= pragueDay(s.prevFrom);
  const today = pragueDay(Date.now());
  const lbl = d => dayLabel(d.day) + (d.day === today ? " (today so far)" : "");
  const off = d => (!since || d.day < since);
  const tipFor = d => `<b>${lbl(d)}</b><br>${off(d) ? "visits not counted yet" : `${num(d.visitors)} visitors · ${num(d.views)} page views${d.visitors ? ` · ${pct1(d.signups / d.visitors * 100)} converted` : ""}`}<br>${num(d.signups)} new accounts · ${num(d.uploads)} uploads · ${num(d.sales)} sales`;
  const paying = now.paying || [], payingN = paying.reduce((a, p) => a + p.n, 0);
  const payingBy = paying.map(p => `${p.n} ${p.plan === "pro" ? "Pro" : "Max"} (${p.currency.toUpperCase()})`).join(", ");
  const sl = s.slides || {}, B = sl.buckets || [0, 0, 0, 0, 0];
  const dict = o => Object.entries(o || {}).sort((a, b) => b[1] - a[1]);
  const devWords = { mobile: "Phone", tablet: "Tablet", desktop: "Computer", "?": "Unknown" };
  const noPay = !!pay.error;
  const hasCountry = Object.keys(s.countries || {}).some(k => k !== "?");
  const hasQuiz = Array.isArray(s.quiz); // pc_stats from migration 020; before it the quiz cards say what is missing
  // The quiz start (kvizoo.com/klara) hardly runs any more: its cards show only in a period where someone opened it or left a contact.
  const quizUsed = hasQuiz && (s.quiz.some(x => (x.steps?.[0] || 0) > 0) || (T.leads || 0) > 0);

  // Shopify-style KPI cards (2026-12-09 v2): number, change vs the period before, sparkline; each one picks the big chart.
  const convNow = fullVisits && T.visitors ? (T.signups || 0) / T.visitors * 100 : null;
  const convPrev = prevVisits && P.visitors ? (P.signups || 0) / P.visitors * 100 : null;
  const cur1 = noPay ? null : Object.entries(pay.cur.money || {}).filter(([, v]) => v);
  const KPI = {
    visitors: { label: "Visitors", n: T.visitors, d: delta(T.visitors, prevVisits ? P.visitors : null), sub: `${num(T.views)} page views · ${num(T.visits)} from outside`, of: d => off(d) ? 0 : d.visitors, title: "Visitors per day", foot: "A visitor is one browser on one address on one day; the same person tomorrow counts again." },
    ...(quizUsed ? { leads: { label: "Contacts", n: T.leads, d: delta(T.leads, P.leads), sub: "emails and phones left in the quiz", of: d => d.leads || 0, title: "Contacts per day", foot: "A contact is saved once: the same email or number a second time doesn't count again." } } : {}),
    signups: { label: "New accounts", n: T.signups, d: delta(T.signups, P.signups), sub: `${num(T.started)} setups · ${num(T.uploaded)} uploads`, of: d => d.signups, title: "New accounts per day", foot: `${num(T.started)} setups were started and ${num(T.uploaded)} got slides; ${num(now.accounts)} accounts in all.` },
    conv: { label: "Conversion rate", n: convNow, f: "p", d: deltaPts(convNow, convPrev), sub: "visitors who made an account", c: "var(--k2)", unit: "%", rate: true,
      of: d => off(d) || !d.visitors ? 0 : Math.round(d.signups / d.visitors * 1000) / 10, title: "Conversion rate per day", foot: "New accounts ÷ visitors, the same day. Days before visit counting show 0." },
    sales: noPay ? { label: "Revenue", v: "?", d: "", sub: esc(pay.error), c: "var(--k3)", of: d => d.sales, title: "Sales per day", foot: esc(pay.error) }
      : { label: "Revenue", ...(cur1.length === 1 ? { n: cur1[0][1], f: cur1[0][0] } : { v: money(pay.cur.money) }), c: "var(--k3)", d: delta(pay.cur.n, pay.prev.n), sub: `${num(pay.cur.n)} payments · ${num(pay.cur.fresh)} new · before ${money(pay.prev.money)}`, of: d => d.sales, title: "Sales per day", foot: "Paid invoices in Stripe; refunds are not taken off." },
  };
  if (!KPI[metric]) metric = "visitors";
  const M = KPI[metric];
  const rows_n = daily.length;
  const rows = daily.map(d => ({ label: dayLabel(d.day), v: M.of(d), off: (metric === "visitors" || metric === "conv") && off(d), part: d.day === today && rows_n > 1, tip: tipFor(d) }));
  const sum = rows.reduce((a, r) => a + r.v, 0);

  // The quiz start: the link with the most visitors first; a second link gets its own button.
  const Q = hasQuiz ? s.quiz : [], q = Q.find(x => x.link === qLink) || Q[0] || { link: "klara", steps: [], daily: [], sources: {}, leads: {} };
  const qOpened = q.steps?.[0] || 0, L = q.leads || {};
  const qCard = !hasQuiz ? card("Quiz start", `<p class="kz-muted">This needs database update 020 (supabase/migrations/020_pc_stats_quiz.sql). The rest of the page works without it.</p>`)
    : card(`Quiz start: ${esc(linkName(q.link))}`, `
      ${Q.length > 1 ? `<div class="kz-chips" style="margin:0 0 14px">${Q.map(x => `<button class="kz-chip" data-qlink="${esc(x.link)}" aria-pressed="${x.link === q.link}">${esc(linkName(x.link))} <b>${num(x.steps?.[0] || 0)}</b></button>`).join("")}</div>` : ""}
      ${quizFunnel(q)}
      <div class="kz-facts" style="margin:14px 0 0"><span>Came from: ${dict(q.sources).map(([k, v]) => `<b>${esc(k)}</b> ${num(v)}`).join(" · ") || "nobody yet"}</span>
        <span>Contacts saved: <b>${num(L.n)}</b> (${num(L.email)} email, ${num(L.phone)} phone)</span><span>Plan link emailed: <b>${num(L.mailed)}</b></span></div>`,
      { aside: periodName(), foot: `${qOpened < ENOUGH ? `Only ${num(qOpened)} ${qOpened === 1 ? "visitor" : "visitors"} so far: read the counts. Percentages and the biggest drop show from ${ENOUGH} visitors. ` : ""}The dark bar is who is still there, the pale part who was there a step before. The same visitor is followed through one day; someone who comes back another day starts again as a new visitor, and your own taps count unless "Don't count my visits" is ticked on that device.` });
  const qDaysCard = hasQuiz ? card(`${esc(linkName(q.link))} by day`, quizDays(q, today), { flush: true, foot: "One row per day, so each reel's day can be read on its own. Contact is the saved emails and phones." }) : "";
  const leadsCard = hasQuiz ? card("Contacts from the quiz", (s.leadList || []).length ? `<ul class="kz-leads">${s.leadList.map(leadRow).join("")}</ul>` : `<p class="kz-muted" style="padding:0 20px 16px">No contacts in this period.</p>`,
    { flush: true, aside: `${num(T.leads)} in ${periodName()}`, foot: (s.leadList || []).length ? "Tap a contact to write or call. They agreed to be contacted about their plan." : "" }) : "";
  const wide = typeof matchMedia === "function" && matchMedia("(min-width:760px)").matches;
  const moreOpen = more ? more === "1" : wide; // the long lists start folded on a phone, open on a computer; a tap is remembered

  // Where accounts are now (the Users tab's steps), when pc-api has them.
  const U = users;
  const flowCard = U ? card(`Where the ${num(U.users.length)} accounts are now`, hbars(FLOW.map(k => [stagePill(k), U.stages[k] || 0]).concat(U.stages.failed ? [[stagePill("failed"), U.stages.failed]] : []), { pctOf: U.users.length || null }),
    { foot: `Each account counts once, at the furthest step any of its courses reached. ${U.noAccount.orders ? `<b>${num(U.noAccount.orders)}</b> more uploads never made an account.` : ""} <a href="#" data-goto="users">Open Users</a>` })
    : card("Where accounts are now", `<p class="kz-muted">${esc(usersErr || "Loading…")}</p>`);

  el.innerHTML = `
  <div class="kz-bar"><div class="kz-seg" role="group" aria-label="Period">${pd("Today", 1)}<button data-yday aria-pressed="${!!isY}">Yesterday</button>${pd("7 days", 7)}${pd("30 days", 30)}${pd("90 days", 90)}<button data-custom aria-pressed="${!!isC}" aria-expanded="${!!isC}">${isC ? esc(periodName()) : "Pick dates"}</button><button data-refresh title="Load again">Refresh</button></div>
    <span class="kz-muted">Changes are ${vsText()}</span></div>
  <form class="kz-range" id="rg"${isC ? "" : " hidden"}><label>From <input type="date" name="from" required min="2026-11-01" max="${todayD}" value="${esc(range?.from || addDays(todayD, -6))}"></label>
    <label>To <input type="date" name="to" required min="2026-11-01" max="${todayD}" value="${esc(range?.to || todayD)}"></label><button class="kz-btn">Show</button><span class="kz-err" id="rge"></span></form>
  ${!since ? `<p class="kz-note">Visit counting starts with the first visitor after this update. Accounts, sales and slides below already go back further.</p>` : ""}
  <div class="kz-kpis" style="--n:${Object.keys(KPI).length}" role="group" aria-label="Headline numbers: pick one for the chart">
    ${Object.entries(KPI).map(([id, k]) => `<button class="kz-kpi" data-metric="${id}" aria-pressed="${metric === id}"${k.c ? ` style="--c:${k.c}"` : ""}>
      <span class="l"><i></i>${k.label}</span><span class="row"><span class="v">${k.v != null ? k.v : k.n == null ? "–" : count("kpi." + id, k.n, k.f || "n")}</span>${k.d}</span><span class="s">${k.sub}</span>${spark(daily.filter(d => !((id === "visitors" || id === "conv") && off(d))).map(k.of))}</button>`).join("")}
  </div>
  <div class="kz-chart">${card(M.title, barChart(rows, { unit: M.unit || "", color: M.c || "" }), { aside: M.rate ? `<span class="kz-total">${convNow == null ? "–" : pct1(convNow)}</span> in ${periodName()}` : `<span class="kz-total">${num(sum)}</span> in ${periodName()}`,
    foot: [M.foot, rows.some(r => r.part) ? "The pale bar is today so far." : "", (metric === "visitors" || metric === "conv") && since && !fullVisits ? `Visits are counted from ${dayLabel(since)}; striped days before that have no visit data.` : ""].filter(Boolean).join(" ") })}</div>
  <div class="kz-grid">${journeyCard({ visitors: fullVisits ? T.visitors || 0 : null, prevVisitors: prevVisits ? P.visitors || 0 : null })}</div>
  <div class="kz-grid w21">${nowCard()}${flowCard}</div>
  ${quizUsed ? `<div class="kz-sec">Quiz start</div><div class="kz-grid w21" style="margin-top:0">
    ${qCard}
    <div class="kz-stack">${qDaysCard}${leadsCard}</div>
  </div>` : ""}
  <div class="kz-sec">Setup</div>
  <div class="kz-grid c2" style="margin-top:0">${topicCard()}${setupCard()}</div>
  <div class="kz-grid">${dropCard()}</div>
  <div class="kz-sec">Money and accounts</div>
  <div class="kz-now" style="margin-top:0">
    <div><b>${num(payingN)}</b>paying now${payingBy ? ` · ${esc(payingBy)}` : ""}</div><div><b>${money(s.mrr)}</b>a month from them</div>
    <div><b>${num(now.accounts)}</b>accounts in all</div><div><b>${num(now.testers)}</b>testers on a free plan</div><div><b>${num(now.studying7)}</b>courses studied, last 7 days</div>
  </div>
  <div class="kz-sec">Traffic</div>
  <div class="kz-grid" style="margin-top:0">
    ${card("Where visitors came from", countTable(["Source", "Visits", "Visitors", "Accounts", "Paying"], (s.sources || []).map(r => [srcLabel(r.source), r.visits, r.visitors, r.signups, r.paying]), { share: 2, cap: 8, narrow: [1] }),
      { flush: true, foot: `Tag your links so they show up by name: <code>kvizoo.com/?utm_source=tiktok&amp;utm_campaign=bio</code> (or short: <code>?ref=tt</code>). Accounts are matched to the visit from the same browser that day. From 20 Nov, Facebook's own link checks and other scanners aren't counted; before that, a Facebook post showed up as several visits within seconds of posting.` })}
  </div>

  <details class="kz-fold"${moreOpen ? " open" : ""}><summary><span>More detail <small>pages, tagged links, devices, slides, payments</small></span></summary>
  <div class="kz-grid">${card("Pages", countTable(["Page", "Views", "Visitors", "Landed here"], (s.pages || []).map(p => [pageLabel(p.path), p.views, p.visitors, p.entries]), { cap: 8, narrow: [2] }), { flush: true })}</div>
  <div class="kz-grid c2">
    ${card("Tagged links", countTable(["Campaign", "Visits"], (s.campaigns || []).map(c => [`<b>${esc(c.campaign)}</b><span class="sub">${esc(c.source)}</span>`, c.visits])), { flush: true })}
    ${card("What they said at sign-up", countTable(["Answer", "Accounts"], dict(s.said).map(([k, v]) => [esc(k), v])), { flush: true })}
  </div>
  <div class="kz-grid ${hasCountry ? "c3" : "c2"}">
    ${card("Devices", hbars(dict(s.devices).map(([k, v]) => [devWords[k] || esc(k), v]), { pctOf: T.visitors || null }))}
    ${card("Browser languages", hbars(dict(s.langs).slice(0, 6).map(([k, v]) => [esc(k === "?" ? "unknown" : k), v]), { pctOf: T.visitors || null }))}
    ${hasCountry // Supabase's edge sends no country header today, so this stays hidden until it does
    ? card("Countries", hbars(dict(s.countries).slice(0, 6).map(([k, v]) => [esc(k === "?" ? "unknown" : k), v]), { pctOf: T.visitors || null })) : ""}
  </div>
  <div class="kz-grid">${card("Slides per upload", hbars([["Up to 20", B[0]], ["21 to 50", B[1]], ["51 to 100", B[2]], ["101 to 250", B[3]], ["Over 250", B[4]]]),
      { foot: `${num(sl.uploads)} uploads · ${num(sl.files)} files · ${num(sl.total)} slides · average ${num(sl.avg)} · median ${num(sl.median)} · largest ${num(sl.max)}` })}</div>
  <div class="kz-grid">${card("Payments in Stripe", noPay ? `<p class="kz-err" style="padding:0 20px 16px">${esc(pay.error)}</p>` : `<div class="kz-scroll"><table><tr><th>Paid</th><th class="kz-n">Amount</th><th>Plan</th><th>What</th><th>Email</th></tr>
    ${(pay.list || []).length ? pay.list.map(p => `<tr><td>${when(p.at)}</td><td class="kz-n">${money({ [p.currency]: p.amount })}</td><td>${esc(p.plan || "–")}</td><td>${KIND[p.kind] || esc(p.kind)}</td><td>${esc(p.email || "–")}</td></tr>`).join("")
    : `<tr><td colspan="5" class="kz-muted">No payments in this period.</td></tr>`}</table></div>`, { flush: true })}</div>
  </details>
  <label class="kz-check" style="margin-top:20px"><input type="checkbox" id="nt"${notrack() ? " checked" : ""}> Don't count my visits from this browser</label>
  <p class="kz-foot">Updated ${when(s.to)} · period from ${when(s.from)}</p>`;

  el.querySelectorAll("[data-days]").forEach(b => b.onclick = () => period(+b.dataset.days));
  el.querySelector("[data-yday]").onclick = () => period(days, { from: yesterday(), to: yesterday() });
  el.querySelector("[data-custom]").onclick = () => { const f = el.querySelector("#rg"); f.hidden = !f.hidden; if (!f.hidden) f.querySelector("input").focus(); };
  el.querySelector("#rg").onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.target), from = String(f.get("from")), to = String(f.get("to"));
    if (!from || !to || from > to) { el.querySelector("#rge").textContent = "From must be before To."; return; }
    if ((Date.parse(to) - Date.parse(from)) / 864e5 > 365) { el.querySelector("#rge").textContent = "At most a year."; return; }
    period(days, { from, to });
  };
  el.querySelector("[data-refresh]").onclick = () => period(days, range);
  el.querySelector("#nt").onchange = e => setNotrack(e.target.checked);
  el.querySelectorAll("[data-qlink]").forEach(b => b.onclick = () => { qLink = b.dataset.qlink; keep("qlink", qLink); paintStats(el); });
  el.querySelector(".kz-fold > summary").onclick = e => { more = e.currentTarget.parentElement.open ? "0" : "1"; keep("more", more); }; // the click comes before it flips
  el.querySelectorAll("[data-metric]").forEach(b => b.onclick = () => { metric = b.dataset.metric; keep("metric", metric); paintStats(el); });
  el.querySelectorAll("[data-goto]").forEach(a => a.onclick = e => { e.preventDefault(); go(a.dataset.goto); });
  el.querySelectorAll("[data-src]").forEach(b => b.onclick = () => { setupSrc = b.dataset.src; paintStats(el); });
  el.querySelectorAll("[data-student]").forEach(b => b.onclick = () => openStudent(b.dataset.student));
  wireCharts(el);
  runCounts(el);
}

// ---------- Users tab ----------
// Steps from supabase/functions/pc-api/users.js. FLOW is the way through a course, in order; failed and signed_up sit outside it.
const FLOW = ["generating", "generated", "l1_started", "l1_done", "levels"];
const STAGE = {
  signed_up: { label: "Signed up", tone: "mute", hint: "account made, no course queued" },
  failed: { label: "Build failed", tone: "bad", hint: "the course couldn't be built" },
  generating: { label: "Generating course", tone: "info", hint: "queued or building, nothing out yet" },
  generated: { label: "Course generated", tone: "acc", hint: "lessons are out, nothing studied" },
  l1_started: { label: "Level 1 started", tone: "gold", hint: "answered or read something" },
  l1_done: { label: "Level 1 completed", tone: "good", hint: "played a level to its end" },
  levels: { label: "2+ levels completed", tone: "good2", hint: "two or more levels, all courses together" },
};
const stagePill = k => `<span class="kz-pill t-${STAGE[k]?.tone || "mute"}">${STAGE[k]?.label || esc(k)}</span>`;
const dots = k => { const at = FLOW.indexOf(k); return `<span class="kz-dots t-${STAGE[k]?.tone || "mute"}" aria-hidden="true">${FLOW.map((_, i) => `<i${i <= at ? ' class="on"' : ""}></i>`).join("")}</span>`; };
// The Users tab's numbers: what an account does with Kvizoo. Active = a minute in the app or an answer that Prague day
// (users.js dailyOf: study time from progress, session time from the activity log, last 60 days).
const activeDay = d => !!d && (Math.max(d.study || 0, d.app || 0) >= 60e3 || d.items > 0);
const activeDays = u => Object.values(u.daily || {}).filter(activeDay).length;
// Days visited, all time (users.js visitDays). A pc-api from before it: the active days.
const visited = u => u.visitDays ?? activeDays(u);
const UMET = [
  { k: "a1", label: "Active today", tone: "k2", hint: "in the app today", test: u => activeDay(u.daily?.[pragueDay(Date.now())]) },
  { k: "a7", label: "Active this week", tone: "k1", hint: "last 7 days", test: u => !!u.lastActive && Date.now() - Date.parse(u.lastActive) < 7 * 864e5 },
  { k: "back", label: "Came back", tone: "k1", hint: "visited on 2+ days", test: u => visited(u) >= 2 },
  { k: "l1", label: "Finished level 1", tone: "k1", hint: "played it to the end", test: u => u.levels >= 1 || ["l1_done", "levels"].includes(u.stage) },
  { k: "stop", label: "Stopped early", tone: "kd", hint: "≤ level 1, away 2+ days", test: u => !!u.stopped },
  { k: "plan", label: "On a plan", tone: "k3", hint: "bought or on trial, gifts not counted", test: u => !!u.plan && u.planKind !== "given",
    sub: U => ["bought", "trial"].map(k => `${num(U.filter(u => u.plan && u.planKind === k).length)} ${k === "trial" ? "on trial" : k}`).join(" · ") },
];
const PLAN_KIND = { bought: "bought", trial: "trial", given: "gift" };
const ORDER_STATUS = { free_queued: "free lessons queued", building: "building", free_ready: "free lessons ready", paid_test: "paid, rest queued", ready: "full course ready", failed: "failed" };
const SORTS = {
  name: u => (u.name || "").toLowerCase(), study: u => u.studyMs || 0, stage: u => Object.keys(STAGE).indexOf(u.stage), levels: u => u.levels, slides: u => u.slides,
  days: visited, energy: u => !u.energy ? -1 : u.energy.unlimited ? 1e9 : u.energy.energy,
  cost: u => u.cost ?? -1, created_at: u => u.created_at || "", lastActive: u => u.lastActive || "",
};

function paintUsers(el) {
  if (!users) { el.innerHTML = `<p class="${usersErr ? "kz-err" : "kz-muted"}" style="margin-top:20px">${esc(usersErr || "Loading…")}</p>`; return; }
  const U = users, all = U.users.length;
  const costs = U.users.filter(u => u.cost != null), costSum = costs.reduce((a, u) => a + u.cost, 0);
  // 2026-12-09 (Marek: "change these tracked metrics to more relevant for me"): what the accounts do, not where their build is.
  const step = m => { const n = U.users.filter(m.test).length, p = all ? n / all * 100 : 0;
    return `<button class="kz-step t-${m.tone}" data-step="${m.k}" aria-pressed="${stepFilter === m.k}" title="${m.hint}">
    <span class="k"><i></i>${m.label}</span><span class="v">${count("u." + m.k, n)}</span>
    <span class="r">${m.sub ? m.sub(U.users) : `${Math.round(p)}% of ${num(all)} · ${m.hint}`}</span>
    <span class="m"><i style="width:${p}%"></i></span></button>`; };
  const chip = (k, label) => `<button class="kz-chip" data-step="${k}" aria-pressed="${stepFilter === k}">${label}</button>`;
  const leak = U.noAccount;
  el.innerHTML = `
  <div class="kz-bar"><div><h2 style="margin:8px 0 2px">${num(all)} accounts</h2><span class="kz-muted">Tap a number to list those accounts. The Step column still shows how far each course got.</span></div>
    <button class="kz-btn" data-reload>Refresh</button></div>
  <div class="kz-steps" role="group" aria-label="What accounts do">${UMET.map(step).join("")}</div>
  ${leak.orders ? `<div class="kz-callout"><span>⚠</span><span><b>${num(leak.orders)} uploads never became an account</b>: they left at the sign-up step${leak.generated ? `, and ${num(leak.generated)} of them had their free lessons built anyway` : ""}. ${num(leak.slides)} slides${leak.cost != null ? `, ${usd(leak.cost)} API cost recorded` : ""}. Some may be your own tests.</span></div>` : ""}
  <div class="kz-chips">${chip("all", `All ${num(all)}`)}${U.stages.failed ? chip("failed", `Build failed ${num(U.stages.failed)}`) : ""}${U.stages.signed_up ? chip("signed_up", `Nothing queued ${num(U.stages.signed_up)}`) : ""}
    <input class="kz-search" id="uq" type="search" placeholder="Search name, email or phone" aria-label="Search accounts" value="${esc(query)}"></div>
  <div class="kz-card flush" style="margin-top:12px"><div class="kz-scroll" id="ut"></div>
    <p class="kz-foot" style="padding-top:12px">${U.costRecorded
      ? `API cost = what building their courses cost on Anthropic (lessons, quality pass, photo reads). ${costs.length ? `${usd(costSum)} recorded across ${num(costs.length)} accounts. ` : ""}Builds before cost recording started show –; a * means some of that account's builds weren't recorded.`
      : `API cost isn't recorded yet: it needs migration 017 and the new builder (each build then adds its dollars to its order, the same number as runs.jsonl). Until then every cost shows –, never a guess.`}
      Days = different days they visited Kvizoo, counting the day they joined; visits without studying are logged since 7 Dec. Energy = what they have right now, ∞ = no limit (a plan or a paid course). Levels = levels finished, all courses together. Studied = study time from their saved progress. Tap a row for the student view.</p></div>`;
  el.querySelectorAll("[data-step]").forEach(b => b.onclick = () => { stepFilter = stepFilter === b.dataset.step ? "all" : b.dataset.step; paintUsers(el); });
  el.querySelector("[data-reload]").onclick = async () => { await loadUsers(); paint(); };
  const q = el.querySelector("#uq");
  q.oninput = () => { query = q.value; usersTable(el.querySelector("#ut")); };
  usersTable(el.querySelector("#ut"));
  runCounts(el);
}

const energyCell = e => !e ? "–" : e.unlimited ? `<span title="No limit: a plan or a paid course">∞</span>` : `${num(e.energy)}<span class="kz-muted"> / ${num(e.cap)}</span>`;
function usersTable(box) {
  const q = query.trim().toLowerCase(), qd = q.replace(/\D/g, "");
  const list = users.users
    .filter(u => stepFilter === "all" || (UMET.find(m => m.k === stepFilter)?.test(u) ?? u.stage === stepFilter))
    .filter(u => !q || [u.name, u.email].some(v => (v || "").toLowerCase().includes(q)) || (qd.length >= 3 && (u.phone || "").replace(/\D/g, "").includes(qd)))
    .sort((a, b) => { const x = SORTS[sort.k](a), y = SORTS[sort.k](b); return (x < y ? -1 : x > y ? 1 : 0) * sort.dir; });
  const th = (k, label, cls = "") => `<th${cls ? ` class="${cls}"` : ""}><button data-sort="${k}"${sort.k === k ? ` aria-sort="${sort.dir > 0 ? "ascending" : "descending"}"` : ""}>${label}</button></th>`;
  const row = u => {
    return `<tr class="u" data-u="${esc(u.id)}" tabindex="0" role="link" aria-label="Open ${esc(u.name || u.email || "account")}">
      <td><b>${esc(u.name || "–")}</b>${u.plan ? ` <span class="kz-pill t-acc" style="padding:1px 8px">${planName(u.plan)}${PLAN_KIND[u.planKind] ? ` · ${PLAN_KIND[u.planKind]}` : ""}</span>` : ""}${u.stopped ? ` <span class="kz-pill t-bad" style="padding:1px 8px" title="at most level 1, away 2+ days">stopped</span>` : ""}<span class="sub">${esc(u.email || "no email")}${u.phone ? `<br>${esc(u.phone)}` : ""}</span></td>
      <td class="st">${u.stage === "levels" ? `<span class="kz-pill t-${STAGE.levels.tone}">${num(u.levels)} levels completed</span>` : stagePill(u.stage)}${dots(u.stage)}</td>
      <td class="kz-n" data-l="Days">${num(visited(u))}</td><td class="kz-n nw" data-l="Energy">${energyCell(u.energy)}</td>
      <td class="kz-n" data-l="Levels">${num(u.levels)}</td><td class="kz-n" data-l="Studied" title="${num(u.sessions || 0)} sessions logged${u.lastScreen ? ` · last screen: ${esc(screenLabel(u.lastScreen.screen))}` : ""}">${u.studyMs ? dur(u.studyMs) : "–"}</td><td class="kz-n" data-l="Slides">${num(u.slides)}</td>
      <td class="kz-n" data-l="API cost" title="${u.cost == null ? "not recorded" : u.costPartial ? "some builds not recorded" : "recorded"}">${usd(u.cost)}${u.costPartial ? "*" : ""}</td>
      <td class="nw" data-l="Joined">${agoCell(u.created_at)}</td><td class="nw" data-l="Active">${agoCell(u.lastActive)}</td></tr>`;
  };
  box.innerHTML = `<table class="kz-users"><thead><tr>${th("name", "Name and email")}${th("stage", "Step")}${th("days", "Days", "kz-n")}${th("energy", "Energy", "kz-n")}${th("levels", "Levels", "kz-n")}${th("study", "Studied", "kz-n")}${th("slides", "Slides", "kz-n")}${th("cost", "API cost", "kz-n")}${th("created_at", "Joined")}${th("lastActive", "Last active")}</tr></thead>
    <tbody>${list.length ? list.map(row).join("") : `<tr><td colspan="10" class="kz-muted">Nobody here${q ? " for that search" : ""}.</td></tr>`}</tbody></table>`;
  box.querySelectorAll("[data-sort]").forEach(b => b.onclick = () => { const k = b.dataset.sort; sort = { k, dir: sort.k === k ? -sort.dir : (k === "name" ? 1 : -1) }; usersTable(box); });
  box.querySelectorAll("tr.u").forEach(tr => {
    tr.onclick = () => openStudent(tr.dataset.u);
    tr.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openStudent(tr.dataset.u); } };
  });
}
// "Test as student" (Marek, 2026-11-19): opens the course in a new tab as its test student (pc-api test_student). Same course
// and version the student sees, with its own progress, so their progress is never touched. The app in this browser then runs
// as that test student until you sign in there again. Courses without an order count as paid, so the store isn't shown.
// With a studentId (2026-12-07) the test student first gets a copy of that student's progress, so you see their own map and
// levels; their real progress is still never touched, and a plain Test as student starts clean again.
const testBtn = (slug, sid = null) => sid
  ? `<button class="kz-btn" data-test="${esc(slug)}" data-sid="${esc(sid)}" title="Opens the course in a new tab as this student: a copy of their progress and their energy. Theirs isn't touched.">Test as student</button>`
  : `<button class="kz-btn" data-test="${esc(slug)}" title="Opens this course as a test student in a new tab, from the start. The student's own progress isn't touched.">Test as student</button>`;
function wireTests(el) {
  el.querySelectorAll("[data-test]").forEach(b => b.onclick = async e => {
    e.stopPropagation(); // inside a Users row: don't fold it
    const slug = b.dataset.test, tab = window.open("about:blank", "_blank"); // opened in the click, so it isn't blocked as a pop-up
    b.disabled = true;
    try {
      const { session } = await call("test_student", { slug, ...(b.dataset.sid ? { studentId: b.dataset.sid } : {}) });
      store.set("session", { token: session, slug });
      store.set("readySeen", slug);
      if (tab) tab.location.href = `./#/s/${encodeURIComponent(slug)}`; else location.href = `./#/s/${encodeURIComponent(slug)}`;
    } catch (err) {
      tab?.close();
      note = `<span class="kz-err">Test as student failed: ${esc(err.code || err.message)}</span>`; paint();
    } finally { b.disabled = false; }
  });
}

// ---------- the setup funnel (Stats) ----------
// From pc-api admin funnel: "app" follows each order through the setup screens in the activity log (the iPhone app and the web,
// from 7 Dec 2026); "web" follows each visitor through one day in the visit counter (web only, from 18 Nov). A step counts
// everyone who reached it or a later one, so a step the app skipped for them (question types, school) isn't a loss.
const SETUP_LABEL = { files: "Upload slides", tutor: "Pick a tutor", ask: "Questions", formats: "Question types", source: "Where they heard", school: "School",
  date: "Exam date", notify: "Reminders", account: "Make account" };
let setupSrc = "";
function setupCard() {
  if (!setup) return card("Setup funnel", `<p class="kz-muted">Loading…</p>`);
  if (setup.error) return card("Setup funnel", `<p class="kz-muted">${setup.error === "no_action" ? "This needs the new pc-api (admin funnel), which isn't deployed yet." : `Didn't load: ${esc(setup.error)}`}</p>`);
  const src = setupSrc || (setup.app?.orders ? "app" : "web"), F = setup[src] || { steps: [], orders: 0, accounts: 0 };
  const rows = [...F.steps.map(s => [SETUP_LABEL[s.step] || s.step, s.n, s.at]), [src === "app" ? "Account made" : "Reached the course", F.accounts, 0]];
  const first = rows[0][1] || 0;
  const list = rows.map(([label, n], i) => {
    const prev = i ? rows[i - 1][1] : 0, pct = i && prev >= ENOUGH ? ` · ${Math.round(n / prev * 100)}%` : "";
    const lost = i && prev - n > 0 ? `${num(prev - n)} left before this` : "";
    return `<li><div class="kf-t"><span class="kf-l">${i + 1}. ${label}</span><span class="kf-v"><b>${num(n)}</b>${i ? `<span class="kz-muted"> of ${num(prev)}${pct}</span>` : ""}</span></div>
      <div class="kf-b"><i class="p" style="width:${i && first ? prev / first * 100 : 0}%"></i><i style="width:${first ? n / first * 100 : 0}%"${n ? "" : ' class="z"'}></i></div>${lost ? `<div class="kf-d">${lost}</div>` : ""}</li>`;
  }).join("");
  const tog = (k, label) => `<button class="kz-chip" data-src="${k}" aria-pressed="${src === k}">${label}</button>`;
  return card("Setup funnel", `<div class="kz-chips" style="margin:0 0 14px">${tog("app", `App and web <b>${num(setup.app?.orders || 0)}</b>`)}${tog("web", `Web visits <b>${num(setup.web?.orders || 0)}</b>`)}</div>
    ${first ? `<ol class="kz-fn">${list}</ol>` : `<p class="kz-muted">Nobody started a setup in this period${src === "app" ? " since the activity log began (7 Dec)" : ""}.</p>`}`,
    { aside: periodName(), foot: src === "app" ? "Each started setup (an order) followed through its screens, in the iPhone app and on the web. Counted from 7 Dec 2026, when the activity log began."
      : "Each web visitor followed through one day of the visit counter; the iPhone app isn't in it. Someone who comes back the next day starts again." });
}

// ---------- No materials (Stats, 2026-12-09) ----------
// Setups that got a course written from a typed subject next to those with uploaded slides: tapped, course, built, account.
// Then the level and subjects picked, and the save screen that comes before lesson 1 (pc-api funnel → topicStats).
const LEVEL = { zs: "Primary school", ss: "High school", vs: "University", "?": "Not asked (before 9 Dec)" };
function topicCard() {
  const T = setup?.topic;
  if (!T) return card("No materials", `<p class="kz-muted">${setup?.error ? "Needs the new pc-api." : "Loading…"}</p>`);
  const col = (label, tapped, x) => `<div class="kz-tc"><span class="l">${label}</span><b>${num(x.started)}</b><span class="s">courses</span>
    <dl><dt>Tapped</dt><dd>${num(tapped)}</dd><dt>Built</dt><dd>${num(x.built)}</dd><dt>Account</dt><dd>${num(x.accounts)}${x.started ? ` <span class="kz-muted">${Math.round(x.accounts / x.started * 100)}%</span>` : ""}</dd></dl></div>`;
  const lv = Object.entries(T.levels).sort((a, b) => b[1] - a[1]), sv = T.save, saw = sv.email + sv.back + sv.later;
  return card("No materials vs upload", `<div class="kz-tcs">${col("No materials", T.tapped, T.topic)}${col("Uploaded slides", T.uploadTapped, T.upload)}</div>
    ${T.topic.started ? `<h4>Level</h4>${hbars(lv.map(([k, v]) => [esc(LEVEL[k] || k), v]), { pctOf: T.topic.started })}
    <h4>Subjects</h4><div class="kz-tags">${T.subjects.map(([k, v]) => `<span>${esc(k)}${v > 1 ? ` <b>${num(v)}</b>` : ""}</span>`).join("")}</div>` : ""}
    ${saw ? `<h4>Save screen, before lesson 1</h4>${hbars([["Opened the form", sv.email], ["Went back", sv.back], ...(sv.later ? [["Later (old button)", sv.later]] : [])], { pctOf: saw })}` : ""}`,
    { aside: periodName(), foot: "Courses = setups that got a course written (No materials) or slides (upload), each counted once. Tapped = visitors who tapped the tile that day; taps are counted from 9 Dec. Account = the setup ended with an account." });
}

// ---------- who stopped early (Stats) ----------
// Accounts whose course is out but who finished at most level 1 and have been away 2 days or more (users.js `stopped`).
// The student view says why for each one (pc-api admin student, stopReasons).
function dropCard() {
  if (!users) return card("Stopped early", `<p class="kz-muted">${esc(usersErr || "Loading…")}</p>`);
  const out = users.users.filter(u => u.stopped).sort((a, b) => (b.lastActive || "").localeCompare(a.lastActive || ""));
  const by = k => out.filter(u => u.stage === k).length;
  const row = u => `<li><button class="kz-link" data-student="${esc(u.id)}"><b>${esc(u.name || u.email || "–")}</b></button>${stagePill(u.stage)}
    <span class="sub">away since ${agoCell(u.lastActive)} · studied ${u.studyMs ? dur(u.studyMs) : "nothing"}${u.lastScreen ? ` · last screen: ${esc(screenLabel(u.lastScreen.screen))}${u.lastScreen.detail ? " " + esc(u.lastScreen.detail) : ""}` : ""}</span></li>`;
  return card("Stopped early", out.length ? `${hbars([[stagePill("generated"), by("generated")], [stagePill("l1_started"), by("l1_started")], [stagePill("l1_done"), by("l1_done")]], { pctOf: out.length >= ENOUGH ? out.length : null })}
    <ul class="kz-list">${out.slice(0, 8).map(row).join("")}</ul>${out.length > 8 ? `<p class="kz-foot"><a href="#" data-goto="users">${num(out.length - 8)} more in Users</a></p>` : ""}`
    : `<p class="kz-muted">Nobody: every account with a course is either past level 1 or was in the app in the last 2 days.</p>`,
    { aside: `${num(out.length)} now`, foot: "Course out, at most level 1 finished, away 2 days or more. Open one to see their sessions, where they left and the likely reasons." });
}

// ---------- the student view (Users → one account) ----------
const dur = ms => !ms ? "0 min" : ms < 60e3 ? `${Math.round(ms / 1e3)} s` : ms < 3600e3 ? `${Math.round(ms / 60e3)} min` : `${Math.round(ms / 3600e3 * 10) / 10} h`;
const screenLabel = p => PAGE_NAMES[p] || p || "–";
const planName = p => p === "pro" ? "Plus" : p === "max" ? "Max" : "free";
async function openStudent(id) {
  view = id; viewData = null; viewErr = ""; tab = "users"; keep("tab", "users");
  paint(); scrollTo(0, 0);
  await loadStudent();
}
async function loadStudent(repaint = true) {
  try { viewData = await call("student", { accountId: view }); viewErr = ""; }
  catch (e) { viewData = null; viewErr = e.code === "no_action" ? "The student view needs the new pc-api (admin student), which isn't deployed yet." : `Didn't load: ${e.code || e.message}`; }
  if (repaint && tab === "users" && view) paint();
}
function paintStudent(el) {
  const u = users?.users.find(x => x.id === view) || {};
  const head = `<div class="kz-bar"><button class="kz-btn" data-back>← All accounts</button><button class="kz-btn" data-sreload>Refresh</button></div>`;
  if (!viewData) { el.innerHTML = head + `<p class="${viewErr ? "kz-err" : "kz-muted"}">${esc(viewErr || "Loading…")}</p>`; wireStudent(el); return; }
  for (const k in charts) delete charts[k];
  const { account: a, courses, energy } = viewData;
  const paying = a.plan && !a.gift && a.pro_sub_id && a.pro_sub_id !== "test";
  const planText = a.plan ? `${planName(a.plan)} ${a.forever ? "with no end" : `until ${when(a.pro_until)}`}${a.gift ? " (given)" : paying ? (a.planKind === "trial" ? " (trial, nothing paid yet)" : " (paying)") : ""}` : "free";
  const facts = [["Plan", planText], ["Phone", esc(a.phone || "–")], ["Born", a.birth_year || "–"], ["Said they came from", esc(a.source || "–")], ["Joined", when(a.created_at)],
    ["Last sign-in", when(a.last_login_at)], ...(energy ? [["Energy", `${num(energy.energy)} left${energy.outs ? ` · ran out ${num(energy.outs)}×` : ""}`]] : [])];
  el.innerHTML = `${head}
  <h2 style="margin-top:4px">${esc(a.name || "–")} <span class="kz-muted" style="font-weight:600;font-size:15px">${esc(a.email || "")}</span></h2>
  <div class="kz-facts">${facts.map(([k, v]) => `<span>${k}: <b>${v}</b></span>`).join("")}</div>
  ${courses.length ? courses.map(courseView).join("") : `<div class="kz-grid">${card("No course yet", `<p class="kz-muted">This account never got a course.</p>`)}</div>`}
  <div class="kz-grid c2">
    ${card("Plan", paying ? `<p>${planText}. A plan someone pays for is changed in Stripe or by them in the App Store, not here.</p>`
      : `<form class="kz-pro" id="pro"><select name="plan" aria-label="Plan"><option value="pro">Plus</option><option value="max"${a.plan === "max" ? " selected" : ""}>Max</option></select>
        <select name="days" aria-label="How long"><option value="7">7 days</option><option value="30" selected>30 days</option><option value="365">1 year</option><option value="0">No end</option></select>
        <button class="kz-btn">${a.plan ? "Change" : "Give"}</button>${a.plan ? `<button type="button" class="kz-btn" data-endpro>End it now</button>` : ""}</form>`,
      { aside: planText, foot: "Works like a tester link: no payment, no renewal. It ends by itself on the date." })}
    ${card("Delete account", `<p class="kz-muted" style="margin:0 0 12px">Removes the account, its courses, progress and uploaded slides for good, like Delete account in the app. A running Stripe plan has to be cancelled first.</p>
      <button class="kz-btn kz-danger" data-del>Delete this account…</button>`)}
  </div>`;
  wireStudent(el);
  wireCharts(el);
}
function courseView(c) {
  const t = c.trail, done = new Map(t.lessons.map(l => [l.no, l]));
  const total = Math.max(c.levels.length, t.furthest, c.lessonsTotal || 0);
  const lv = n => {
    const l = done.get(n), r = c.levels.find(x => x.no === n);
    const state = l?.gold ? "gold" : l?.done ? "done" : l?.items ? "started" : r ? (r.status === "ready" ? (r.opened_at ? "opened" : "ready") : r.status) : "locked";
    const tip = [`Level ${n}`, l?.done ? `finished ${when(l.done)}` : "", l?.gold ? "gold" : "", l?.items ? `${l.items} items touched` : "", r ? `level ${r.status}${r.built_at ? ` ${when(r.built_at)}` : ""}` : "", r?.opened_at ? `opened ${when(r.opened_at)}` : ""].filter(Boolean).join(" · ");
    return `<li class="s-${state}" title="${esc(tip)}"><b>${n}</b><span>${LV_WORD[state] || esc(state)}</span></li>`;
  };
  const end = pragueDay(Date.now()), byDay = new Map(t.days.map(d => [d.day, d]));
  const days = []; for (let i = 29; i >= 0; i--) { const day = addDays(end, -i), d = byDay.get(day); days.push({ label: dayLabel(day), v: Math.round((d?.ms || 0) / 60e3), tip: `<b>${dayLabel(day)}</b><br>${dur(d?.ms || 0)} studied · ${num(d?.items || 0)} answers` }); }
  const ss = c.sessions || [];
  const sess = ss.length ? `<div class="kz-scroll"><table><tr><th>Started</th><th class="kz-n">Length</th><th>Screens</th><th>Ended</th></tr>${ss.slice(0, 12).map(s =>
    `<tr><td class="nw">${when(s.start)}</td><td class="kz-n">${dur(s.ms)}</td><td>${s.screens.map(x => { const [p, d] = x.split(" "); return esc(screenLabel(p) + (d ? " " + d : "")); }).join(" → ")}</td>
     <td>${s.ended === "left" ? "left the app" : "closed or locked"}${s.last ? ` on <b>${esc(screenLabel(s.last.screen))}${s.last.detail ? " " + esc(s.last.detail) : ""}</b>` : ""}</td></tr>`).join("")}</table></div>`
    : `<p class="kz-muted" style="padding:0 20px">No sessions in the activity log yet (it began 7 Dec 2026). Study time per day above comes from their saved progress and goes back further.</p>`;
  const facts = [["Studied", dur(t.studyMs)], ["Answers", num(t.items)], ["Days studied", num(t.days.length)], ["Levels finished", `${num(t.finished)}${c.lessonsTotal ? ` of ${num(c.lessonsTotal)}` : ""}`],
    ["Sessions logged", num(ss.length)], ["Exam", esc(c.examDate || "–")], ["Slides", num(c.slides)], ["Last active", when(c.lastActive)],
    ["Last item", t.last ? `${esc(t.last.id)} · ${when(t.last.ts)}` : "–"]];
  return `<div class="kz-card kz-cv" style="margin-top:14px"><h3>${esc(c.title || c.slug)}<small>${c.status ? esc(ORDER_STATUS[c.status] || c.status) : "joined with a code"}${c.paid ? " · paid" : ""}</small></h3>
    <div class="kz-facts">${facts.map(([k, v]) => `<span>${k}: <b>${v}</b></span>`).join("")}</div>
    ${total ? `<ol class="kz-lv" aria-label="Levels">${Array.from({ length: total }, (_, i) => lv(i + 1)).join("")}</ol>` : ""}
    ${c.reasons?.length ? `<div class="kz-callout"><span>?</span><span><b>Why they may have stopped</b><br>${c.reasons.map(r => esc(r.t)).join("<br>")}</span></div>` : ""}
    <h4>Study time, last 30 days <span class="kz-muted">minutes</span></h4>${barChart(days, { h: 140 })}
    <h4>Sessions</h4>${sess}
    ${c.slug ? `<div class="kz-acts">${testBtn(c.slug, c.studentId)}</div>` : ""}</div>`; // one button: their map and energy (Marek, 2026-12-09)
}
const LV_WORD = { gold: "gold", done: "done", started: "started", opened: "opened", ready: "ready", planned: "not built", building: "building", failed: "failed", locked: "locked" };
function wireStudent(el) {
  el.querySelector("[data-back]").onclick = () => { view = null; paint(); };
  el.querySelector("[data-sreload]").onclick = () => { viewData = null; paint(); loadStudent(); };
  wireTests(el);
  const pro = el.querySelector("#pro"), a = viewData?.account;
  if (pro) pro.onsubmit = e => {
    e.preventDefault();
    const f = new FormData(pro), plan = String(f.get("plan")), d = +f.get("days");
    if (!confirm(`Give ${a.name || a.email} ${planName(plan)} ${d ? `for ${d} days` : "with no end"}?`)) return;
    studentAct(() => call("set_pro", { accountId: a.id, plan, days: d }), `${planName(plan)} given.`);
  };
  const end = el.querySelector("[data-endpro]");
  if (end) end.onclick = () => { if (confirm(`End ${a.name || a.email}'s plan now?`)) studentAct(() => call("set_pro", { accountId: a.id, plan: null }), "Plan ended."); };
  const del = el.querySelector("[data-del]");
  if (del) del.onclick = async () => {
    const typed = prompt(`This deletes ${a.name || "this account"} and everything in it for good. Type their email to confirm:\n${a.email}`);
    if (typed == null) return;
    if (typed.trim() !== a.email) { note = `<span class="kz-err">The email didn't match; nothing was deleted.</span>`; paint(); return; }
    try {
      const r = await call("delete_account", { accountId: a.id, confirm: a.email });
      note = `Deleted ${esc(a.email)}.${r.left?.length ? ` Some files are left in storage: ${esc(r.left.join(", "))}` : ""}`;
      view = null; viewData = null; await loadUsers();
    } catch (er) { note = `<span class="kz-err">Not deleted: ${er.code === "paying" ? "they have a running Stripe plan; cancel it in Stripe first" : esc(er.code || er.message)}</span>`; }
    paint();
  };
}
async function studentAct(fn, ok) {
  try { await fn(); note = ok; await Promise.all([loadStudent(false), loadUsers()]); }
  catch (e) { note = `<span class="kz-err">Failed: ${e.code === "paying" ? "they pay for a plan, so it can't be changed here" : esc(e.code || e.message)}</span>`; }
  paint();
}

// ---------- Live tab ----------
// Who is in the app now (an event in the last 2 minutes), how many today, and the screens they open, from the activity log.
// Polled every 10 s while the tab is open and the page visible. The slide total counts up to its new value.
async function loadLive() {
  try { live = await call("live"); } catch (e) { live = { error: e.code === "no_action" ? "The Live tab needs the new pc-api (admin live), which isn't deployed yet." : `Didn't load: ${e.code || e.message}` }; }
}
function stopLive() { clearInterval(liveT); liveT = null; }
const clock = v => new Date(v).toLocaleTimeString("cs-CZ", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
const whoName = w => w ? esc(w.name || w.email || "a student") : `<span class="kz-muted">someone in setup</span>`;
let shownSlides = 0;
// ---------- daily activity (Marek, 2026-12-09) ----------
// One row per account, one column per day (Prague), coloured by time in the app that day: 20 minutes or more is a full day.
// Time = the larger of study time saved in their progress and session time in the activity log (from 7 Dec 2026). The tip
// says both, plus answers and levels finished. From pc-api admin users (users.js dailyOf), last 60 days.
const FULL_MIN = 20;
let actDays = +pref("actdays", v => [14, 30, 60].includes(+v), 30), actAll = false;
function paintActivity(el) {
  if (!users) { el.innerHTML = `<p class="${usersErr ? "kz-err" : "kz-muted"}" style="margin-top:20px">${esc(usersErr || "Loading…")}</p>`; return; }
  const end = pragueDay(Date.now()), dayList = Array.from({ length: actDays }, (_, i) => addDays(end, i - actDays + 1));
  const mins = d => d ? Math.max(d.study || 0, d.app || 0) / 60e3 : 0;
  const rows = users.users.map(u => {
    const ds = dayList.map(day => u.daily?.[day] || null), active = ds.filter(d => mins(d) >= 1 || d?.items || d?.levels).length;
    return { u, ds, active, total: ds.reduce((a, d) => a + mins(d), 0) };
  }).filter(r => actAll || r.active).sort((a, b) => b.active - a.active || b.total - a.total);
  const hidden = users.users.length - rows.length;
  const today = dayList.map(day => rows.filter(r => { const d = r.u.daily?.[day]; return mins(d) >= 1 || d?.items; }).length);
  const cell = (d, day) => {
    const m = mins(d), f = Math.min(1, m / FULL_MIN);
    const tip = `${dayLabel(day)}: ${Math.round(m)} min${d ? ` · ${num(d.items)} answers · ${num(d.levels)} levels finished${d.app ? ` · ${Math.round(d.app / 60e3)} min in the app log` : ""}` : ""}`;
    const bg = !m && !d?.items ? "" : ` style="--f:${Math.max(.12, f).toFixed(2)}"`;
    return `<td class="d" title="${esc(tip)}"><span class="sq${!m && !d?.items ? "" : f >= 1 ? " on full" : " on"}"${bg}>${d?.levels ? d.levels : ""}</span></td>`;
  };
  const opt = n => `<button class="kz-chip" data-ad="${n}" aria-pressed="${actDays === n}">${n} days</button>`;
  el.innerHTML = `<div class="kz-bar"><div><h2 style="margin:8px 0 2px">Daily activity</h2><span class="kz-muted">Darker = more time that day; full colour = ${FULL_MIN}+ minutes. A number = levels finished that day. Hover a square for the details.</span></div>
    <button class="kz-btn" data-reload>Refresh</button></div>
    <div class="kz-chips">${opt(14)}${opt(30)}${opt(60)}<button class="kz-chip" data-aall aria-pressed="${actAll}">Show inactive too${hidden && !actAll ? ` (${num(hidden)})` : ""}</button></div>
    <div class="kz-card flush" style="margin-top:12px"><div class="kz-scroll"><table class="kz-act">
      <tr><th class="nm">Student</th>${dayList.map(day => `<th title="${esc(dayLabel(day))}"><span>${Number(day.slice(8))}</span>${day.slice(8) === "01" || day === dayList[0] ? `<small>${esc(dayLabel(day).split(" ")[1] || "")}</small>` : ""}</th>`).join("")}<th class="kz-n">Days</th><th class="kz-n">Time</th></tr>
      ${rows.map(r => `<tr class="u" data-u="${esc(r.u.id)}" tabindex="0"><td class="nm"><b>${esc(r.u.name || "–")}</b><span class="sub">${esc(r.u.email || "")}</span></td>${r.ds.map((d, i) => cell(d, dayList[i])).join("")}
        <td class="kz-n">${num(r.active)}</td><td class="kz-n">${dur(r.total * 60e3)}</td></tr>`).join("")}
      <tr class="tot"><td class="nm"><b>Active students</b></td>${today.map(n => `<td>${n || ""}</td>`).join("")}<td></td><td></td></tr>
    </table></div>${rows.length ? "" : `<p class="kz-muted" style="padding:0 20px 16px">Nobody was active in these ${actDays} days.</p>`}</div>`;
  el.querySelectorAll("[data-ad]").forEach(b => b.onclick = () => { actDays = +b.dataset.ad; keep("actdays", actDays); paintActivity(el); });
  el.querySelector("[data-aall]").onclick = () => { actAll = !actAll; paintActivity(el); };
  el.querySelector("[data-reload]").onclick = async () => { await loadUsers(); paint(); };
  el.querySelectorAll("tr.u").forEach(tr => { tr.onclick = () => { tab = "users"; keep("tab", tab); openStudent(tr.dataset.u); }; });
}

function paintLive(el) {
  if (!liveT) liveT = setInterval(async () => { if (document.hidden || tab !== "live" || busy) return; await loadLive(); if (tab === "live") paint(); }, 10e3);
  if (!live || live.error) { el.innerHTML = `<p class="${live?.error ? "kz-err" : "kz-muted"}" style="margin-top:20px">${esc(live?.error || "Loading…")}</p>`; return; }
  const L = live, who = (w, e) => w?.accountId ? `<button class="kz-link" data-student="${esc(w.accountId)}">${whoName(w)}</button>` : whoName(w);
  const where = e => `${esc(screenLabel(e.screen))}${e.detail ? " " + esc(e.detail) : ""}`;
  el.innerHTML = `
  <div class="kz-bigcount"><b id="lsc">${num(shownSlides)}</b><span>slides turned into courses so far</span></div>
  <div class="kz-now" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div><b><span class="kz-pulse${L.activeNow ? "" : " off"}"></span>${num(L.activeNow)}</b>now</div><div><b>${num(L.last30 ?? 0)}</b>last 30 min</div><div><b>${num(L.today)}</b>today</div></div>
  ${behHtml(behaviour(L.people))}
  <div class="kz-grid c2" style="align-items:start">
    ${card("In the app now", L.people.length ? `<ul class="kz-list">${L.people.map(p => `<li>${who(p.who)}<span class="sub">${where(p)} · ${p.app ? "iPhone app" : "web"}</span></li>`).join("")}</ul>` : `<p class="kz-muted">Nobody right now.</p>`)}
    ${card("What they do", L.feed.length ? `<ul class="kz-list kz-feed">${L.feed.map(e => `<li><span class="t">${clock(e.at)}</span>${who(e.who)} ${e.kind === "hide" ? `left the app <span class="kz-muted">on ${where(e)}</span>` : `opened <b>${where(e)}</b>`}${e.app ? ` <span class="kz-muted">· app</span>` : ""}</li>`).join("")}</ul>`
      : `<p class="kz-muted">Nothing in the last 40 minutes.</p>`, { aside: "last 40 min", foot: "Screens and lesson ids only, never what they type or answer. Updates every 10 seconds. There is no location in it." })}
  </div>`;
  countUp(el.querySelector("#lsc"), L.slides, shownSlides);
  shownSlides = L.slides;
  el.querySelectorAll("[data-student]").forEach(b => b.onclick = () => openStudent(b.dataset.student));
}
// ---------- Fleet tab (2026-12-10, Marek: "see the automation, all the channels, all the comments, whether the video is ready,
// whether it's posted, the follower count, how many came through each link") ----------
// One card per story account: today's episode and where it is (written by the daily automation: pc-api admin fleet_report into
// pc_fleet, migration 037), followers and their change over the last 14 days, the last reel's numbers, the A/B vote, the
// latest comments, and its bio link's visitors in the period (kvizoo.com/<link>) with how many reached the setup and the
// account screen. Accounts without a report yet show with their link only.
const FLEET = [
  ["klara", "medicka.klara", "🇨🇿", "Klára"], ["bara", "ekonomka.bara", "🇨🇿", "Bára"], ["josie", "", "🇺🇸", "Josie"], ["maya", "maya.prenursing", "🇺🇸", "Maya"],
  ["vale", "vale.derecho", "🇲🇽", "Vale"], ["ines", "ines.pass", "🇫🇷", "Inès"], ["lena", "lena.bwl", "🇩🇪", "Lena"], ["bia", "bia.oab", "🇧🇷", "Bia"], ["salma", "salma.tegara", "🇪🇬", "Salma"],
];
const FLEET_STEP = { planned: ["Planned", "mute"], scripted: ["Script written", "info"], pictures: ["Pictures made", "info"], voiced: ["Voiced", "info"], rendered: ["Video ready", "acc"],
  scheduled: ["Scheduled", "gold"], posted: ["Posted", "good"], failed: ["Failed", "bad"], skipped: ["Skipped", "mute"] };
async function loadFleet() {
  try { fleet = await call("fleet", periodBody()); }
  catch (e) { fleet = { error: e.code === "no_action" ? "The Fleet tab needs the new pc-api (admin fleet) and migration 037, which aren't deployed yet." : `Fleet didn't load: ${e.code || e.message}` }; }
}
function paintFleet(el) {
  if (!fleet || fleet.error) { el.innerHTML = `<p class="${fleet?.error ? "kz-err" : "kz-muted"}" style="margin-top:20px">${esc(fleet?.error || "Loading…")}</p>`; return; }
  const today = pragueDay(Date.now()), rows = fleet.rows || [], link = Object.fromEntries((fleet.links || []).map(l => [l.link, l]));
  const pill = st => { const [label, tone] = FLEET_STEP[st] || [st, "mute"]; return `<span class="kz-pill t-${tone}">${esc(label)}</span>`; };
  const posted = rows.filter(r => r.day === today && r.status === "posted").length, failed = rows.filter(r => r.day === today && r.status === "failed").length;
  const cards = FLEET.map(([lk, handle, flag, name]) => {
    const mine = rows.filter(r => r.link === lk || (handle && r.account === handle)).sort((a, b) => b.day.localeCompare(a.day));
    const now = mine.find(r => r.day === today), last = mine.find(r => r.status === "posted"), first = mine[mine.length - 1];
    const acct = mine[0]?.account || handle, L = link[lk] || { visitors: 0, setup: 0, account: 0 };
    const grow = mine[0]?.followers != null && first?.followers != null && mine.length > 1 ? mine[0].followers - first.followers : null;
    const votes = last && (last.votes_a || last.votes_b) ? `<p><b>Vote:</b> A ${num(last.votes_a)} · B ${num(last.votes_b)}</p>` : "";
    const com = (last?.latest_comments || []).slice(0, 5).map(c => `<li>${esc(c.text)}</li>`).join("");
    const inner = `
      <p>${now ? `${pill(now.status)} <span class="kz-muted">today${now.episode ? ` · day ${num(now.episode)}` : ""}</span>${now.note ? `<br><span class="kz-err">${esc(now.note)}</span>` : ""}` : `<span class="kz-muted">No report today</span>`}</p>
      <div class="kz-now" style="grid-template-columns:repeat(3,minmax(0,1fr))"><div><b>${mine[0]?.followers != null ? num(mine[0].followers) : "–"}</b>followers${grow != null ? ` (${grow >= 0 ? "+" : ""}${num(grow)} in ${mine.length} days)` : ""}</div>
        <div><b>${num(L.visitors)}</b>opened kvizoo.com/${esc(lk)}</div><div><b>${num(L.setup)} · ${num(L.account)}</b>setup · account screen</div></div>
      ${last ? `<p><b>Last reel</b> (${esc(dayLabel(last.day))}${last.episode ? `, day ${num(last.episode)}` : ""}): ${num(last.views)} views · ${num(last.likes)} likes · ${num(last.comments)} comments${last.reel_url ? ` · <a href="${esc(last.reel_url)}" target="_blank" rel="noopener">open</a>` : ""}</p>${votes}` : ""}
      ${com ? `<ul class="kz-list">${com}</ul>` : ""}`;
    return card(`${flag} ${esc(name)}${acct ? ` <span class="kz-muted">@${esc(acct)}</span>` : ""}`, inner, { aside: mine.length ? `last report ${esc(dayLabel(mine[0].day))}` : "not reporting yet" });
  }).join("");
  el.innerHTML = `
  <div class="kz-now" style="grid-template-columns:repeat(3,minmax(0,1fr));margin-top:16px"><div><b>${num(posted)}</b>posted today</div><div><b>${num(failed)}</b>failed today</div>
    <div><b>${num((fleet.links || []).reduce((n, l) => n + l.visitors, 0))}</b>bio-link visitors</div></div>
  <div class="kz-grid c2" style="align-items:start">${cards}</div>
  ${card("How to read this", `<p class="kz-muted">Status, followers, reel numbers, votes and comments come from the daily automation (one report per account per day, kept 14 days here). Bio-link numbers are for the period picked on the Stats tab: visitors who opened the link, and of them how many reached the app's setup and the account screen the same day. Visit counts have no names and no cookies; trials and payments per link aren't tracked yet.</p>`)}`;
}
// Counts a number up to `to`, easing out; straight to it when the system asks for less motion.
let countRaf = 0;
function countUp(node, to, from = 0, ms = 1600) {
  cancelAnimationFrame(countRaf);
  if (!node) return;
  if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) { node.textContent = num(to); return; }
  const t0 = performance.now();
  const step = t => { const k = Math.min(1, (t - t0) / ms), e = 1 - (1 - k) ** 3; node.textContent = num(Math.round(from + (to - from) * e)); if (k < 1) countRaf = requestAnimationFrame(step); };
  countRaf = requestAnimationFrame(step);
}
const stopCount = () => cancelAnimationFrame(countRaf);
// The login page's counter: every slide students have turned into a course (public pc-api slides_total, no key needed).
async function countSlides() {
  try { const { slides } = await api("slides_total"); const n = document.getElementById("gsc"); if (n && !key) { n.parentElement.hidden = false; countUp(n, slides); } } catch { /* no counter, the login still works */ }
}

// ---------- Orders & courses tab ----------
const stageText = o => {
  if (o.status !== "building" || !o.progress) return "";
  const age = o.progress_at ? Math.round((Date.now() - new Date(o.progress_at)) / 60000) : 0;
  return ` · ${esc(o.progress.stage)} ${o.progress.done}/${o.progress.total}${age >= 3 ? ` · no update for ${age} min` : ""}`;
};
function paintOrders(el) {
  if (!data) { el.innerHTML = `<p class="kz-muted">Loading…</p>`; return; }
  const bySlug = {};
  for (const s of data.students) (bySlug[s.slug] ||= []).push(s);
  const tbl = (head, rows) => `<div class="kz-scroll"><table><tr>${head.map(h => `<th>${h}</th>`).join("")}</tr>${rows}</table></div>`;
  el.innerHTML = `
  <div class="kz-grid">${card(`Orders <small>latest ${num(data.orders.length)}</small>`, tbl(["Status", "Course", "Plan", "Files", "Bought", "Ready"],
    data.orders.map(o => `<tr><td>${esc(o.status)}${stageText(o)}</td><td>${esc(o.slug || "–")}</td><td>${esc(o.plan_id || "–")}</td><td>${esc(o.files.join(", "))}${o.pages ? ` <span class="kz-muted">~${o.pages} pp</span>` : ""}</td><td>${when(o.paid_at)}</td><td>${when(o.ready_at)}</td></tr>`).join("")), { flush: true })}</div>
  <div class="kz-grid">${card(`Courses <small>${num(data.courses.length)}</small>`, tbl(["Course", "Items", "Version", "Students", "Voice", ""],
    data.courses.map(c => `<tr><td><b>${esc(c.title)}</b><span class="sub">${esc(c.slug)}</span></td><td>${total(c.counts)}</td><td>${c.version}</td><td>${(bySlug[c.slug] || []).length}</td><td>${c.voice ? (c.voice_agent_id ? "on" : "on, no agent yet") : "off"}</td><td><button data-voice="${esc(c.slug)}" data-on="${c.voice ? "" : "1"}">${c.voice ? "Turn voice off" : "Turn voice on"}</button> ${testBtn(c.slug)}</td></tr>`).join("")), { flush: true })}</div>
  <div class="kz-grid">${card(`Students <small>${num(data.students.length)}</small>`, tbl(["Course", "Tutor", "Exam", "Joined", "Last activity", "Voice min", ""],
    data.students.map(s => `<tr><td>${esc(s.slug)}${s.is_test ? ` <span class="kz-pill">test</span>` : ""}</td><td>${esc(s.tutor_id || "–")}</td><td>${esc(s.exam_date || "–")}</td><td>${when(s.created_at)}</td><td>${when(s.lastActivity)}</td><td>${mins(s.voiceUsedSeconds)} of ${mins(s.voice_cap_seconds)}${s.voiceUnsettled ? ` <span class="kz-muted">(${s.voiceUnsettled} unsettled)</span>` : ""}</td><td><button data-reset="${esc(s.id)}">Reset code</button><button data-grant="${esc(s.id)}">+60 min</button></td></tr>`).join("")), { flush: true })}</div>
  <p class="kz-foot">Accounts with names, emails and phones are in the Users tab.</p>`;
  el.querySelectorAll("[data-reset]").forEach(b => b.onclick = async () => {
    if (!confirm("New code for this student? The old code and open sessions stop working.")) return;
    await act(async () => { const { code } = await call("code_reset", { studentId: b.dataset.reset }); note = `New code, shown once: <span class="kz-code">${esc(code)}</span>`; });
  });
  el.querySelectorAll("[data-grant]").forEach(b => b.onclick = () => act(async () => { const { capSeconds } = await call("voice_grant", { studentId: b.dataset.grant, seconds: 3600 }); note = `Voice cap is now ${mins(capSeconds)} min.`; }));
  wireTests(el);
  el.querySelectorAll("[data-voice]").forEach(b => b.onclick = () => act(async () => { await call("course_voice", { slug: b.dataset.voice, voice: !!b.dataset.on }); note = `Voice ${b.dataset.on ? "on" : "off"} for ${esc(b.dataset.voice)}.`; }));
}
async function act(fn) {
  try { await fn(); await loadOrders(); }
  catch (e) { note = `<span class="kz-err">Failed: ${esc(e.code || e.message)}</span>`; }
  paint();
}
login();
