// Subjects to tap on the "no materials" path (Marek, 2026-12-09: "less things on one page, more steps, minimum writing").
// One list per school level; "own" (the native language) is named by the app language. A language without its own names
// uses the English ones, with the native-language subject in that language.
// A symbol before each subject (Marek, 2026-12-09: "add some symbols next to the subjects").
export const SUBJECT_ICONS = { math: "📐", own: "📖", eng: "🗣️", bio: "🧬", phys: "⚛️", chem: "🧪", hist: "🏛️", geo: "🗺️", civics: "🗳️", it: "💻",
  micro: "🛒", macro: "🌍", stats: "📈", acc: "🧾", law: "⚖️", anat: "🫀", psych: "🧠", mkt: "📣" };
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
