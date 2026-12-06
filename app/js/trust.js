// "What happens to your files" (2026-12-05, after Tomeo's AI screen): four lines shown once, the first time the student
// goes to pick or photograph files, and again from the link under the upload box. Every line was checked against the code
// and the privacy text on 2026-12-05:
// 1. Claude by Anthropic writes the course: scripts/gen/pipeline.mjs (every lesson, question and photo read is a Claude call).
// 2. No AI trains on the files: they go to Anthropic's API only, which doesn't train on API data (Anthropic's commercial
//    terms). Supabase stores them and GitHub runs the build; neither is an AI. Voice (ElevenLabs) isn't sold yet.
// 3. The course is the student's: pc-courses is a private bucket, read only through the student's own session (pc-api course).
//    Not "only you": Marek can open orders for support, so the line says "no other user", not "nobody".
// 4. Settings > Delete account removes the account, every course and the uploaded files (pc-api delete_account, migration 021).
//    There is no delete for one course alone, so the line names the account.
// Change a line here only after checking it again.
import { $, esc, store } from "./util.js";
import { t } from "./i18n.js";
import { sheet } from "./ui.js";
import { isApp } from "./push.js";

const I = d => `<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const ICONS = [
  I('<path d="M12 3.5 13.6 9l5.4 1.6-5.4 1.6L12 17.7l-1.6-5.5L5 10.6 10.4 9z"/><path d="M18.5 15.5l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>'), // sparkle: an AI writes
  I('<path d="M12 3 5 6v5.5c0 4.3 2.9 7.8 7 9.5 4.1-1.7 7-5.2 7-9.5V6z"/><path d="m9 12 2.2 2.2L15.5 10"/>'), // shield: not trained on
  I('<rect x="5" y="10.5" width="14" height="10" rx="2.5"/><path d="M8.5 10.5V7.5a3.5 3.5 0 0 1 7 0v3"/>'), // lock: private
  I('<path d="M4.5 7h15M10 11v6M14 11v6M6.5 7l.8 12.2A2 2 0 0 0 9.3 21h5.4a2 2 0 0 0 2-1.8L17.5 7M9.5 7V4.5h5V7"/>'), // bin: delete
];
export const TRUST_SEEN = "trustSeen";

export function trustHtml() {
  return `<ul class="trust">${ICONS.map((ic, i) => `<li><span class="tr-i">${ic}</span><span><b>${esc(t("trust" + (i + 1)))}</b><small>${esc(t("trust" + (i + 1) + "s"))}</small></span></li>`).join("")}</ul>`;
}
// The sheet. then: what the button does after (the picker or the camera); without it the button only closes the sheet.
export function trustSheet(then) {
  store.set(TRUST_SEEN, true);
  const s = sheet(`<h2 class="sh-h" id="trH">${esc(t("trustH"))}</h2>${trustHtml()}<button class="btn-p" id="trGo">${esc(t(then ? "trustGo" : "done"))}</button>`);
  s.el.setAttribute("aria-labelledby", "trH");
  $("#trGo").onclick = () => { s.close(); then?.(); };
  return s;
}
// Runs fn at once when the sheet was seen on this device, otherwise shows the sheet first and runs fn from its button
// (a tap, so the file picker may open from it).
// Never in the iPhone app (Marek, 2026-12-06).
export const afterTrust = fn => isApp() || store.get(TRUST_SEEN, false) ? fn() : trustSheet(fn);
