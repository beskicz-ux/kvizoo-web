// Flashcards as real tests (Anna, 2026-12-05: "What is liquidity risk?" with KNOW IT / DON'T KNOW let her rate herself; she wanted to be tested).
// Client-side only, built from the course's own cards; the generator is unchanged.
//
// The rule, from the real cards (Anna's course: 558 cards = 202 lists, 46 "Co je X?" definitions, 310 explanations/comparisons):
// - A definition card is "Co je / Co jsou / Co znamená / What is / What are / Define …" + a short term (at most 6 words, 48 characters,
//   no formula) and a back that is not a list and at most 260 characters. It is always played as a test:
//   - an ABCD question (the card's own question, its back as the right answer) when the course has 3 other definitions to be the wrong
//     options: the same lesson first, then the same chapter, then the course, closest in length first;
//   - otherwise a gap-fill: "___: <definition>", the term goes in the gap.
// - Every other card stays a flashcard with a "Test me" button, when a test can be made:
//   - a list (2+ lines starting "- ") becomes a gap-fill: one short item of the list (at most 28 characters) is the gap, the wrong
//     words are items of other lists in the same chapter, then the course;
//   - any other card becomes an ABCD question whose wrong options are other non-list backs, same chapter first.
// The test keeps the card's id, so its answer is recorded like a question's and still schedules the card (see course.js).
const DEF = /^(co\s+(?:je|jsou|znamená|znamenají)(?:\s+to)?|čo\s+(?:je|sú|znamená)|what\s+(?:is|are)|what's|define|definuj(?:te)?)\s+(.+?)[?.!:]*$/i;
const LISTLINE = /^\s*(?:[-*•]|\d+[.)])\s+/;
const plain = s => String(s || "").replace(/\*\*|__|`/g, "").replace(/\s+/g, " ").trim();
const norm = s => plain(s).toLowerCase();
export const isList = back => String(back || "").split("\n").filter(l => LISTLINE.test(l)).length >= 2;
const bullets = back => String(back || "").split("\n").filter(l => LISTLINE.test(l)).map(l => l.replace(LISTLINE, "").trim());
// The term a definition card asks about, or "" when the card isn't one.
export function defTerm(it) {
  if (it?.type !== "flashcard" || isList(it.back) || plain(it.back).length > 260) return "";
  const m = plain(it.front).match(DEF);
  if (!m) return "";
  let term = m[2].split(/,|\s+[-–]\s+/)[0].trim().replace(/^(?:the|a|an)\s+/i, "").replace(/^\*\*|\*\*$/g, "");
  if (!term || term.includes("$") || term.length > 48 || term.split(/\s+/).length > 6) return "";
  return term;
}
// An answer option: the whole back, or its first sentence when the back is long (applied to every option alike, so length gives nothing away).
const SENT = /(?<=[.!?])\s+(?=[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ0-9])/;
export function optText(back) {
  const s = String(back || "").trim().split(/\n\s*\n/)[0].replace(/\s*\n\s*/g, " ");
  if (plain(s).length <= 140) return s;
  const first = s.split(SENT)[0];
  return plain(first).length >= 40 ? first : s;
}
const KEYS = ["source", "_l", "teach"];
const base = (it, extra) => {
  const o = { id: it.id, _card: it, ...extra };
  for (const k of KEYS) if (it[k] != null) o[k] = it[k];
  if (it.explanation && norm(it.explanation) !== norm(it.back)) o.explanation = it.explanation;
  return o;
};
// all: every flashcard of the course as { it, unit } (unit = chapter index); where: { lesson, unit } of the card.
function ranked(it, unit, all, keep) {
  const want = plain(optText(it.back)).length;
  // same lesson, then chapter, then course; an answer to the same kind of question ("Proč…", "Jak…", "Who…") and of a similar length first
  const place = x => x.it._l === it._l ? 0 : x.unit === unit ? 1 : 2, qw = s => norm(s).split(/[\s,]/)[0], mine = qw(it.front);
  return all.filter(x => x.it !== it && keep(x.it))
    .map(x => ({ x, s: place(x) + (qw(x.it.front) === mine ? 0 : 1.5) + Math.min(1, Math.abs(plain(optText(x.it.back)).length - want) / Math.max(20, want)) }))
    .sort((a, b) => a.s - b.s).map(r => r.x.it);
}
function mcFrom(it, unit, all, keep) {
  const right = optText(it.back), seen = new Set([norm(right)]), wrong = [];
  for (const o of ranked(it, unit, all, keep)) {
    const s = optText(o.back), k = norm(s);
    if (seen.has(k) || k.includes(norm(it.back)) || norm(it.back).includes(k)) continue;
    seen.add(k); wrong.push(s);
    if (wrong.length === 3) break;
  }
  if (wrong.length < 3) return null;
  return base(it, { type: "mc", question: it.front, options: [right, ...wrong], correct: 0 });
}
// The test for a card, or null when none can be made. auto: true for a definition card (always tested).
export function cardTest(it, unit, all) {
  const term = defTerm(it);
  if (term) {
    const mc = mcFrom(it, unit, all, o => !!defTerm(o));
    if (mc) return { auto: true, test: mc };
    const others = ranked(it, unit, all, o => !!defTerm(o)).map(defTerm).filter(t => t.length <= 28 && norm(t) !== norm(term));
    return { auto: true, test: base(it, { type: "fill", text: `___: ${optText(it.back)}`, answers: [term], wrong: others }) };
  }
  if (it?.type !== "flashcard") return null;
  if (isList(it.back)) {
    const items = bullets(it.back), cand = items.map((b, i) => [plain(b), i]).filter(([b]) => b.length >= 2 && b.length <= 28 && !b.includes("$") && !b.includes("___"));
    if (!cand.length) return null;
    const [ans, gi] = cand[Math.floor(Math.random() * cand.length)];
    const mine = new Set(items.map(norm));
    const wrong = ranked(it, unit, all, o => isList(o.back)).flatMap(o => bullets(o.back).map(plain)).filter(b => b.length <= 28 && !b.includes("$") && !mine.has(norm(b)));
    const head = plain(it.front).replace(/[?.!:]+$/, "");
    return { auto: false, test: base(it, { type: "fill", text: `${head}: ${items.map((b, i) => i === gi ? "___" : b).join(", ")}`, answers: [ans], wrong: [...new Set(wrong)].slice(0, 12) }) };
  }
  const mc = mcFrom(it, unit, all, o => !isList(o.back));
  return mc ? { auto: false, test: mc } : null;
}
