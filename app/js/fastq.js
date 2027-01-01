// Fast learning mode (fast.js), the parts without a screen, tested in tests/fast.test.mjs: any stored question turned into
// one tap (A S D F, or A/S).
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
  if (mc?.type === "mc") { // at most four answers, so it is always A, S, D or F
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
