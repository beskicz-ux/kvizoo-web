// Fast learning mode (fast.js), the parts without a screen, tested in tests/fast.test.mjs: any stored question turned into
// one tap (A-D, or A/B), and what was said turned into one of those letters.
import { asFormat } from "./asformat.js";

const clean = s => String(s ?? "").trim();
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();
function mix(a) { const o = [...a]; for (let i = o.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } return o; }

// Up to three wrong answers for a sentence with several gaps: the right words in another order, then one of them swapped.
function wrongSets(right, spare) {
  const out = [], key = a => a.map(x => clean(x).toLowerCase()).join("|"), seen = new Set([key(right)]);
  const add = a => { if (out.length < 3 && !seen.has(key(a))) { seen.add(key(a)); out.push(a); } };
  for (let i = 0; i + 1 < right.length; i++) { const a = [...right];[a[i], a[i + 1]] = [a[i + 1], a[i]]; add(a); }
  spare.forEach((w, i) => { const a = [...right]; a[i % a.length] = w; add(a); });
  return out;
}

// { id, src (the stored item), kind: "mc" | "tf" | "self", q, options: [text], correct: index, answer? }
// "self" is the last way, for a card nothing can be made from: I know it / I don't, then the answer.
export function toChoice(it, { cardTest = () => null, wrongFor = () => [], pick = 0, yes = "Pravda", no = "Nepravda", know = "Vím", dont = "Nevím" } = {}) {
  const made = (q, right, wrong) => {
    const w = [...new Set(wrong.map(clean))].filter(x => x && !same(x, right)).slice(0, 3);
    if (!w.length) return null;
    const options = mix([clean(right), ...w]);
    return { id: it.id, src: it, kind: "mc", q, options, correct: options.indexOf(clean(right)) };
  };
  if (it.type === "tf") return { id: it.id, src: it, kind: "tf", q: it.statement, options: [yes, no], correct: it.answer ? 0 : 1 };
  const test = it.type === "flashcard" ? cardTest(it)?.test : null;
  const mc = test?.type === "mc" ? test : it.type === "mc" || it.type === "match" ? asFormat(it, ["mc"], { pick }) : null;
  if (mc?.type === "mc") { // at most four answers, so it is always A to D
    const c = made(mc.question, mc.options[mc.correct], mix(mc.options.filter((_, i) => i !== mc.correct)));
    if (c) return c;
  }
  const fill = it.type === "fill" ? it : test?.type === "fill" ? test : null;
  if (fill) {
    const k = fill.text.split("___").length - 1, wrong = wrongFor(fill, 3);
    const c = k > 1 ? made(fill.text, fill.answers.slice(0, k).join(" · "), wrongSets(fill.answers.slice(0, k), wrong).map(a => a.join(" · "))) : made(fill.text, fill.answers[0], wrong);
    if (c) return c;
  }
  if (it.type === "match") {
    const tf = asFormat(it, ["tf"], { pick });
    if (tf.type === "tf") return { id: it.id, src: it, kind: "tf", q: tf.statement, options: [yes, no], correct: tf.answer ? 0 : 1 };
  }
  const card = it.type === "flashcard" ? it : asFormat(it, ["flashcard"], { pick });
  return { id: it.id, src: it, kind: "self", q: card.front, options: [know, dont], correct: 0, answer: card.back };
}

/* ---------- speech ---------- */
const bare = s => String(s ?? "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
// What a Czech recogniser writes for a lone letter, the numbers, and the spelling names for a noisy room.
const WORDS = [
  "a aa ah acko adam prvni jedna jednicka 1",
  "b be bee bi becko bozena druha druhe druhy dva dve dvojka 2",
  "c ce cee se ze cecko cyril treti tri trojka 3",
  "d de dee te decko david ctvrta ctvrte ctvrty ctyri ctyrka 4",
].map(l => new Set(l.split(" ")));
const YES = new Set("ano jo pravda pravdiva true vim umim".split(" ")), NO = new Set("ne nepravda nepravdiva lez false nevim neumim".split(" "));
const FILLER = new Set("za je to moznost odpoved pismeno pismenko spravne asi myslim rikam volim beru dam tak takze ehm hmm no".split(" "));
const NEXT = new Set("dal dalsi dale pokracuj pokracovat next".split(" "));
const ofWord = (w, n, yesNo) => { const i = WORDS.slice(0, n).findIndex(s => s.has(w)); return i >= 0 ? i : yesNo ? (YES.has(w) ? 0 : NO.has(w) ? 1 : -1) : -1; };

// said: the recogniser's guesses, best first. → the option's index, "next", or null when it isn't clear. Words that point to two
// different answers count as nothing ("á nebo bé" is thinking aloud). whole: the sentence is finished, so the answer's own
// words count too.
export function spoken(said, options, { yesNo = false, whole = true } = {}) {
  for (const text of [].concat(said)) {
    const all = bare(text).split(" ").filter(Boolean);
    if (!all.length) continue;
    if (yesNo && all.includes("neni") && all.includes("pravda")) return 1;
    if (all.every(w => NEXT.has(w))) return "next";
    const words = all.filter(w => !FILLER.has(w)), hits = words.map(w => ofWord(w, options.length, yesNo));
    if (words.length && hits.every(h => h >= 0 && h === hits[0])) return hits[0];
  }
  if (!whole || yesNo) return null;
  const s = " " + bare([].concat(said)[0]) + " ", opts = options.map(bare);
  const in_ = opts.map((o, i) => o.length >= 3 && s.includes(" " + o + " ") ? i : -1).filter(i => i >= 0);
  if (in_.length) { const long = Math.max(...in_.map(i => opts[i].length)), best = in_.filter(i => opts[i].length === long && in_.every(j => opts[i].includes(opts[j]))); return best.length === 1 ? best[0] : null; }
  const part = s.trim().length >= 5 ? opts.map((o, i) => (" " + o + " ").includes(s) ? i : -1).filter(i => i >= 0) : [];
  return part.length === 1 ? part[0] : null;
}
