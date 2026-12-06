// A stored question played as one of the student's question types (Settings → Typy otázek, Marek 2026-12-05).
// Switching types never calls the AI, never rebuilds a level and deletes nothing: the levels already written keep their items,
// and here, when an item's type is off, it is shown as a type that is on, made from the item's own content. Switching back is
// free. Every type can become true/false, and matching is made from this item plus others of the same lesson (pool), so a
// student who picks only matching or only true/false sees only that (Marek, 2026-12-06: "it was still showing the styles I
// unchecked"). What still can't be made plays as it is (course.js skips it while the lesson has other items it can show);
// the builder writes the next levels in the new types (pc_orders.formats → gen/pipeline.mjs).
// The derived item keeps the item's id, so its answer is recorded on the item (course.js record/grade).
// Card tests come from cardtest.js (lesson-player branch): opts.cardTest(it) gives { auto, test } or null.
const SHORT = 28; // a word-bank tile (course.js playFill)
const short = s => String(s ?? "").length <= SHORT && !String(s).includes("___");
const fits = (s, n) => { const x = String(s ?? "").trim(); return !!x && x.length <= n; };
// One term and its meaning from an item, for a matching made of several items: a card, a question and its answer, a gap and
// its word. null when the item has none that fits a tile (true/false has none).
export function pairOf(it) {
  if (!it) return null;
  if (it.type === "flashcard") return fits(it.front, 90) && fits(it.back, 60) ? { left: it.front, right: it.back } : null;
  if (it.type === "mc") return fits(it.question, 90) && fits(it.options?.[it.correct], 40) ? { left: it.question, right: it.options[it.correct] } : null;
  if (it.type === "fill") return (it.text || "").split("___").length === 2 && fits(it.text, 90) && fits(it.answers?.[0], 40) ? { left: it.text, right: it.answers[0] } : null;
  return null;
}
// "Statement — answer" for true/false.
const claim = (a, b) => `${String(a).trim()} — ${String(b).trim()}`;

export function asFormat(it, on, { cardTest = () => null, yes = "Ano", no = "Ne", pick = 0, pool = [] } = {}) {
  const ok = new Set(on && on.length ? on : ["mc", "tf", "fill", "match", "flashcard"]);
  if (it.type === "flashcard") {
    const ct = cardTest(it);
    if (ct && ok.has(ct.test.type) && (ct.auto || !ok.has("flashcard"))) return ct.test; // a definition card is always a test (lesson player)
    if (ok.has("flashcard")) return it;
  } else if (ok.has(it.type)) return it;
  const base = extra => {
    const o = { id: it.id, _from: it, ...extra };
    for (const k of ["_l", "source", "explanation", "teach"]) if (it[k] != null) o[k] = it[k];
    return o;
  };
  const card = (front, back) => base({ type: "flashcard", front, back });
  const pair = it.type === "match" ? it.pairs[pick % it.pairs.length] : null;
  const tf = (statement, answer) => base({ type: "tf", statement, answer });
  // Matching: this item's own pair first, then pairs from other items of the lesson, 3 or 4 in all, no tile twice.
  const matchUp = own => {
    if (!own) return null;
    const pairs = [own], seen = new Set([own.left, own.right]);
    const others = pool.filter(x => x && x.id !== it.id).map(pairOf).filter(Boolean);
    for (let k = 0; k < others.length && pairs.length < 4; k++) {
      const p = others[(k + pick) % others.length];
      if (seen.has(p.left) || seen.has(p.right)) continue;
      pairs.push(p); seen.add(p.left); seen.add(p.right);
    }
    return pairs.length >= 3 ? base({ type: "match", pairs }) : null;
  };
  // A wrong meaning for a card's true/false: another item's answer.
  const otherRight = right => pool.filter(x => x && x.id !== it.id).map(pairOf).filter(p => p && p.right !== right).map(p => p.right)[pick % 7] ?? null;
  const ways = {
    flashcard: {
      tf: () => { const f = pick % 2 ? otherRight(it.back) : null; return tf(claim(it.front, f ?? it.back), f == null); },
      match: () => matchUp(pairOf(it)),
    },
    mc: {
      tf: () => { const w = it.options.filter((_, i) => i !== it.correct), f = pick % 2 && w.length ? w[pick % w.length] : null; return tf(claim(it.question, f ?? it.options[it.correct]), f == null); },
      match: () => matchUp(pairOf(it)),
      fill: () => it.options.every(short) ? base({ type: "fill", text: `${it.question} ___`, answers: [it.options[it.correct]], wrong: it.options.filter((_, i) => i !== it.correct) }) : null,
      flashcard: () => card(it.question, it.options[it.correct]),
    },
    tf: {
      match: () => null,
      mc: () => base({ type: "mc", question: it.statement, options: [yes, no], correct: it.answer ? 0 : 1 }),
      flashcard: () => card(it.statement, it.answer ? yes : no),
    },
    fill: {
      mc: () => {
        const k = it.text.split("___").length - 1;
        const wrong = (it.wrong || []).filter(w => !it.answers.includes(w)).slice(0, 3);
        return k === 1 && wrong.length >= 2 ? base({ type: "mc", question: it.text, options: [it.answers[0], ...wrong], correct: 0 }) : null;
      },
      tf: () => {
        if (it.text.split("___").length !== 2) return null;
        const w = (it.wrong || []).filter(x => !it.answers.includes(x)), f = pick % 2 && w.length ? w[pick % w.length] : null;
        return tf(it.text.replace("___", f ?? it.answers[0]), f == null);
      },
      match: () => matchUp(pairOf(it)),
      flashcard: () => card(it.text, it.answers.join(", ")),
    },
    match: {
      fill: () => { const wrong = it.pairs.filter(p => p !== pair).map(p => p.right).filter(short); return short(pair.right) && wrong.length ? base({ type: "fill", text: `${pair.left} — ___`, answers: [pair.right], wrong }) : null; },
      mc: () => it.pairs.length >= 3 ? base({ type: "mc", question: pair.left, options: [pair.right, ...it.pairs.filter(p => p !== pair).map(p => p.right).slice(0, 3)], correct: 0 }) : null,
      tf: () => { const o = it.pairs.filter(p => p !== pair), f = pick % 2 && o.length ? o[pick % o.length].right : null; return tf(claim(pair.left, f ?? pair.right), f == null); },
      flashcard: () => card(pair.left, pair.right),
    },
  }[it.type] || {};
  // the closest kind first: a question stays a question, a card is the last way
  for (const ty of ["mc", "fill", "tf", "match", "flashcard"]) if (ok.has(ty) && ways[ty]) { const x = ways[ty](); if (x) return x; }
  return it;
}
