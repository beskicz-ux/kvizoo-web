// "How do you like to learn?" (Anna, 2026-12-05: a definition came as a self-rated flashcard when she wanted to be tested).
// The question types a student can turn on or off: one setup step (app.js viewFormats) and per course in Settings
// (course.js). One grouped list (icon, name, checkmark; Marek 2026-12-06: calm, native iOS, no notices) and under it a small
// wordless picture of the type last turned on, which plays once (Marek, 2026-12-06: the sample sentences from one course
// read odd, so the picture has no words). All on by default,
// at least one stays on. Exam questions are not a type here: they are always on. Same list as pc-api and gen/pipeline.mjs.
import { $$, esc } from "./util.js";
import { t } from "./i18n.js";

export const FORMATS = ["mc", "tf", "fill", "match", "flashcard"];
// A pick from storage or the server: only known types, in the app's order; nothing usable means all.
export const cleanFormats = f => { const ok = FORMATS.filter(x => Array.isArray(f) && f.includes(x)); return ok.length ? ok : [...FORMATS]; };
export const allOn = f => cleanFormats(f).length === FORMATS.length;

// The types in the order they're shown (Marek, 2026-12-06: ABCD, true/false, matching and flashcards are the favourites, fill-in last).
const SHOWN = ["mc", "tf", "match", "flashcard", "fill"];
// A small line glyph per type, in the one accent (an Apple-style option list: icon, name, checkmark).
const GLYPH = {
  mc: `<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><rect x="13" y="13" width="7" height="7" rx="2" fill="currentColor"/>`,
  tf: `<path d="m3.5 12.5 3 3 5.5-6.5"/><path d="m14.5 9 6 6m0-6-6 6"/>`,
  match: `<circle cx="5.5" cy="7" r="2"/><circle cx="5.5" cy="17" r="2"/><circle cx="18.5" cy="7" r="2"/><circle cx="18.5" cy="17" r="2"/><path d="M7.5 7.5 16.5 16.5M7.5 16.5 16.5 7.5"/>`,
  flashcard: `<rect x="3.5" y="7" width="13" height="13" rx="2.5"/><path d="M8 4h10a2.5 2.5 0 0 1 2.5 2.5V16"/>`,
  fill: `<path d="M3 16h4M17 16h4"/><rect x="9" y="6" width="6" height="12" rx="1.5"/><path d="M12 9v6"/>`,
};
const glyph = f => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${GLYPH[f]}</svg>`;
const MARK = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5.5 12.5 4.2 4.2L18.5 7.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// A tiny wordless screen per type (120×56): grey bars for the words, outlined pills for the answers, the right one in the
// accent. It shows the shape of the question, never a subject's words.
const PIC = {
  mc: `<rect class="q" x="14" y="6" width="92" height="7" rx="3.5"/><rect x="14" y="19" width="44" height="13" rx="4"/><rect class="ok" x="62" y="19" width="44" height="13" rx="4"/><rect x="14" y="36" width="44" height="13" rx="4"/><rect x="62" y="36" width="44" height="13" rx="4"/>`,
  tf: `<rect class="q" x="14" y="8" width="92" height="7" rx="3.5"/><rect class="q" x="14" y="19" width="60" height="7" rx="3.5"/><rect class="ok" x="14" y="33" width="44" height="15" rx="4"/><rect x="62" y="33" width="44" height="15" rx="4"/>`,
  match: `<rect x="14" y="8" width="34" height="13" rx="4"/><rect x="14" y="35" width="34" height="13" rx="4"/><rect class="ok" x="72" y="8" width="34" height="13" rx="4"/><rect class="ok" x="72" y="35" width="34" height="13" rx="4"/><path class="ln" d="M48 14.5 72 41.5M48 41.5 72 14.5"/>`,
  flashcard: `<g class="card"><rect class="ok" x="30" y="5" width="60" height="46" rx="6"/><rect class="q" x="40" y="21" width="40" height="6" rx="3"/><rect class="q" x="46" y="31" width="28" height="5" rx="2.5"/></g>`,
  fill: `<rect class="q" x="14" y="15" width="30" height="7" rx="3.5"/><rect class="ok" x="48" y="11" width="30" height="15" rx="4"/><rect class="q" x="82" y="15" width="24" height="7" rx="3.5"/><rect class="q" x="14" y="34" width="70" height="7" rx="3.5"/>`,
};
const pic = f => `<svg viewBox="0 0 120 56" aria-hidden="true">${PIC[f]}</svg>`;

// The list of types as checkable rows (role checkbox) in one grouped card (2026-12-06 redesign: icon, name, checkmark; no
// borders, no notices). Under it the picture of the type last turned on (the first one at the start). The note under it is
// empty until the last type on is tapped.
export function formatsHtml(on) {
  const set = cleanFormats(on), first = SHOWN.find(f => set.includes(f));
  return `<div class="fmt-list" id="fmts" role="group" aria-labelledby="obTitle">${SHOWN.map(f => `<button type="button" class="fmt" role="checkbox" aria-checked="${set.includes(f)}" data-f="${f}">
      <span class="fmt-i">${glyph(f)}</span><b class="fmt-n">${esc(t("fmt_" + f))}</b><span class="fmt-c">${MARK}</span></button>`).join("")}</div>
    <div class="fmt-pv" id="fmtPv" aria-hidden="true">${SHOWN.map(f => `<span class="fmt-s fs-${f}"${f === first ? "" : " hidden"}>${pic(f)}</span>`).join("")}</div>
    <p class="fmt-note" id="fmtNote" role="status"></p>`;
}

// The preview shows type f and plays it once (the right answer lights up, the card turns).
function preview(f) {
  const pv = $$("#fmtPv")[0]; if (!pv) return;
  for (const el of $$(".fmt-s", pv)) { const me = el.classList.contains("fs-" + f); el.hidden = !me; el.classList.remove("play"); if (me) { void el.offsetWidth; el.classList.add("play"); } }
}
// Binds the rows from formatsHtml. onChange(list) after every change. The last type that is on can't be turned off: the
// row shakes and the note under the list says why. Returns { get }.
export function bindFormats(onChange = () => { }, { tick = () => { } } = {}) {
  const rows = $$("#fmts .fmt"), note = $$("#fmtNote")[0];
  const get = () => rows.filter(r => r.getAttribute("aria-checked") === "true").map(r => r.dataset.f);
  rows.forEach(r => r.onclick = () => {
    const on = r.getAttribute("aria-checked") === "true";
    if (on && get().length === 1) {
      r.classList.remove("no"); void r.offsetWidth; r.classList.add("no");
      note.textContent = t("fmtMin"); note.classList.add("warn");
      return;
    }
    r.setAttribute("aria-checked", String(!on));
    note.textContent = ""; note.classList.remove("warn");
    if (!on) preview(r.dataset.f); // the preview shows the type just turned on, answering itself once
    else if ($$("#fmtPv .fs-" + r.dataset.f)[0]?.hidden === false) preview(SHOWN.find(f => get().includes(f))); // its preview goes to the first type still on
    tick();
    onChange(get());
  });
  return { get };
}
