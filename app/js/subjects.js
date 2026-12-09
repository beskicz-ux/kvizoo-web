// Subjects to tap on the "no materials" path (Marek, 2026-12-09: "less things on one page, more steps, minimum writing").
// One list per school level; "own" (the native language) is named by the app language. A language without its own names
// uses the English ones, with the native-language subject in that language.
// A line symbol before each subject in the app's own style (Marek, 2026-12-09: "no emojis, custom symbols in our style"):
// 24 px, round 2-px strokes in the accent, like the pencil and camera tiles. "other" is "Jiný předmět".
const PATHS = {
  math: '<path d="M4.5 7.5h6M7.5 4.5v6M13.5 7.5h6M4.5 16.5h6M14 14l5 5M19 14l-5 5"/>',
  own: '<path d="M3 5h6a3 3 0 0 1 3 3v12a2 2 0 0 0-2-2H3zM21 5h-6a3 3 0 0 0-3 3v12a2 2 0 0 1 2-2h7z"/>',
  eng: '<path d="M4 5h16v11H10l-5 4v-4H4z"/><path d="M8 9h8M8 12h5"/>',
  bio: '<path d="M5 19C5 11 11 5 19 5c0 8-6 14-14 14zM5 19l8-8"/>',
  phys: '<circle cx="12" cy="12" r="1.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.6" transform="rotate(120 12 12)"/>',
  chem: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3M7.5 15h9"/>',
  hist: '<path d="M3 8l9-5 9 5zM3 21h18M6 8v10M10 8v10M14 8v10M18 8v10M4 18h16"/>',
  geo: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3.5 3.5 3.5 14.5 0 18M12 3c-3.5 3.5-3.5 14.5 0 18"/>',
  civics: '<path d="M5 10h14v10H5zM9 4h6v6H9zM2 10h20"/><path d="M9.5 15h5"/>',
  it: '<path d="M5 5h14v10H5zM2 19h20"/><path d="M10 8.5 8 10l2 1.5M14 8.5l2 1.5-2 1.5"/>',
  micro: '<path d="M4 4v16h16M7 7l10 10M7 17 17 7"/>',
  macro: '<path d="M4 20h16M7 17v-5M12 17V8M17 17V4"/>',
  stats: '<path d="M4 4v16h16M7 15l4-4 3 3 5-6"/>',
  acc: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
  law: '<path d="M12 4v16M8 20h8M5 7h14M5 7l-3 6a3 3 0 0 0 6 0zM19 7l-3 6a3 3 0 0 0 6 0z"/>',
  anat: '<path d="M12 20s-8-5-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 9c0 6-8 11-8 11z"/><path d="M7 11h3l1.5-2.5 2 5L15 11h2"/>',
  psych: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.6.5 1.1 1.2 1.1 2V16h5v-.2c0-.8.5-1.5 1.1-2A6 6 0 0 0 12 3z"/>',
  mkt: '<path d="M4 10v4h3l8 4V6l-8 4zM18.5 9a3.5 3.5 0 0 1 0 6"/>',
  other: '<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16v4zM13.5 6.5l4 4"/>',
};
export const subjectIcon = id => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${PATHS[id] || PATHS.own}</svg>`;
export const SUBJECTS = {
  zs: ["math", "own", "eng", "bio", "hist"], // five each (Marek, 2026-12-09: twelve chips were "overwhelming"); the rest via "Jiný předmět"
  ss: ["math", "own", "eng", "bio", "chem"],
  vs: ["micro", "macro", "math", "anat", "law"],
};
const NAMES = {
  cs: { math: "Matematika", own: "Čeština", eng: "Angličtina", bio: "Biologie", chem: "Chemie", phys: "Fyzika", hist: "Dějepis", geo: "Zeměpis", civics: "Základy společenských věd", it: "Informatika", micro: "Mikroekonomie", macro: "Makroekonomie", stats: "Statistika", acc: "Účetnictví", law: "Právo", anat: "Anatomie", psych: "Psychologie", mkt: "Marketing" },
  sk: { math: "Matematika", own: "Slovenčina", eng: "Angličtina", bio: "Biológia", chem: "Chémia", phys: "Fyzika", hist: "Dejepis", geo: "Geografia", civics: "Občianska náuka", it: "Informatika", micro: "Mikroekonómia", macro: "Makroekonómia", stats: "Štatistika", acc: "Účtovníctvo", law: "Právo", anat: "Anatómia", psych: "Psychológia", mkt: "Marketing" },
  de: { math: "Mathe", own: "Deutsch", eng: "Englisch", bio: "Biologie", chem: "Chemie", phys: "Physik", hist: "Geschichte", geo: "Erdkunde", civics: "Sozialkunde", it: "Informatik", micro: "Mikroökonomie", macro: "Makroökonomie", stats: "Statistik", acc: "Rechnungswesen", law: "Recht", anat: "Anatomie", psych: "Psychologie", mkt: "Marketing" },
  pl: { math: "Matematyka", own: "Polski", eng: "Angielski", bio: "Biologia", chem: "Chemia", phys: "Fizyka", hist: "Historia", geo: "Geografia", civics: "WOS", it: "Informatyka", micro: "Mikroekonomia", macro: "Makroekonomia", stats: "Statystyka", acc: "Rachunkowość", law: "Prawo", anat: "Anatomia", psych: "Psychologia", mkt: "Marketing" },
  en: { math: "Maths", own: "English", eng: "Foreign language", bio: "Biology", chem: "Chemistry", phys: "Physics", hist: "History", geo: "Geography", civics: "Civics", it: "Computer science", micro: "Microeconomics", macro: "Macroeconomics", stats: "Statistics", acc: "Accounting", law: "Law", anat: "Anatomy", psych: "Psychology", mkt: "Marketing" },
};
export function subjectNames(lang) {
  if (NAMES[lang]) return NAMES[lang];
  let own = "";
  try { own = new Intl.DisplayNames([lang], { type: "language" }).of(lang) || ""; } catch { }
  return { ...NAMES.en, eng: "English", own: own ? own[0].toLocaleUpperCase(lang) + own.slice(1) : NAMES.en.eng };
}
