// Fast learning (Marek, 2027-01-01, "only for Anna"): the whole course as one long run. No map between levels, one tap per
// question (A S D F, the keys under the left hand), then the next one by itself: at once after a right answer, after three
// seconds with the explanation after a wrong one. Optional: answering only by voice, where the answers are A B C D.
// Loaded by course.js for her account alone (fastOn); everything about the course comes in through d, so what is answered here is
// saved exactly like in a normal lesson. Czech only, on purpose: nobody else sees it.
import { $, $$, view, esc, store, shuffle, md, mdi, sfx, ic, haptic } from "./util.js";
import { toChoice } from "./fastq.js";
import { words, match, limitOf, distance } from "./ear.js";

const WRONG_MS = 3000, RIGHT_MS = 300, RETRIES = 2, KEYS = "ASDF", SPOKEN = "ABCD", SAY = ["á", "bé", "cé", "dé"], TRIES = 3; // tapped or typed: A S D F, said aloud: A B C D (Marek)
const MIC = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3"/></svg>`;
const PAUSE = `<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="5" width="4" height="14" rx="1.5"/><rect x="14" y="5" width="4" height="14" rx="1.5"/></svg>`;

let stopLast = null;
export function startFast(d) {
  stopLast?.();
  const run = { on: true, stage: null, q: null, state: "", flash: "" };
  let tick = null, poll = null, soon = null, left = 0, held = false, flew = false, at = Date.now(), asked = 0, settle = null, wake = null, ear = null, from = 0;
  let voice = store.get("fastVoice", false) && canHear();

  const letter = i => (voice ? SPOKEN : KEYS)[i];
  const stop = () => {
    if (!run.on) return;
    run.on = false; stopLast = null;
    clearInterval(tick); clearInterval(poll); clearTimeout(soon); clearTimeout(settle);
    hush(); window.onkeydown = null;
    removeEventListener("hashchange", stop); document.removeEventListener("visibilitychange", seen);
    view().classList.remove("fast-voice"); $(".ft-note")?.remove();
    d.leave();
  };
  const seen = () => { at = Date.now(); if (document.hidden) hush(); else if (voice && run.on) listen(); };
  stopLast = stop;
  addEventListener("hashchange", stop);
  document.addEventListener("visibilitychange", seen);

  /* ---------- which level, and its questions ---------- */
  // The same order as the map: the first unfinished level after the furthest finished one, then the ones left behind. A level
  // still being written is asked for and waited out with review questions, never with an empty screen.
  function nextStage() {
    const { list } = d.nodes(), last = list.reduce((a, n, i) => n.done ? i : a, -1);
    const todo = [...list.slice(last + 1), ...list.slice(0, last + 1)].filter(n => !n.done && !n.locked && !(n.kind === "test" && n.pending));
    const first = todo[0];
    if (first?.pending) d.ping(first.l);
    const n = first && !first.pending ? first : todo.find(x => !x.pending && list.indexOf(x) <= last);
    return n ? (n.kind === "test" ? testStage(n.ui) : levelStage(n.l)) : reviewStage(!!first);
  }
  function levelStage(l) {
    d.ping(l);
    const can = d.showable(l), fresh = can.filter(it => !d.played(it)), weak = can.filter(it => d.played(it) && !d.mastered(it));
    const own = fresh.length || weak.length ? [...fresh, ...weak] : [...can], items = [...own];
    d.reviewPicks(l, 2).forEach((it, i) => items.splice(Math.min(items.length, 3 + i * 4), 0, it));
    const all = d.lessons();
    return { lesson: l, queue: items, had: can.length - own.length, name: `Úroveň ${all.indexOf(l) + 1}`, of: `z ${all.length}`, title: l.title };
  }
  const testStage = ui => { const u = d.units()[ui]; return { test: u.id || ui, ui, queue: shuffle(u.lessons.flatMap(l => l.items)).slice(0, 12), had: 0, name: "Test kapitoly", of: "", title: u.title }; };
  const reviewStage = waiting => ({ review: true, waiting, queue: d.weakest(waiting ? 4 : 10), had: 0, name: "Opakování", of: "", title: waiting ? "Další se chystá" : "Všechny úrovně máš hotové" });

  function begin(prev) {
    let st;
    for (let i = 0; i < 400; i++) { // a level without questions counts as done and the run goes on
      st = !prev && !i && d.from ? (d.from.lesson ? levelStage(d.from.lesson) : testStage(d.from.ui)) : nextStage();
      if (st.queue.length || st.review) break;
      d.finish(st);
    }
    Object.assign(st, { total: st.had + st.queue.length, retried: new Map(), seen: new Set(), firstN: 0, firstRight: 0, bar: 0 });
    run.stage = st; run.flash = prev && !prev.review ? `${prev.name} hotová`.replace("Test kapitoly hotová", "Test hotový") : "";
    d.at(st);
    watch();
    if (!st.queue.length) return empty(st);
    ask();
  }
  function advance() {
    const st = run.stage;
    if (st.queue.length && !(st.review && st.ready)) return ask();
    if (!st.review) { d.finish(st); ring("done"); }
    begin(st);
  }
  // While the next levels are being written, look for them every few seconds and take them into the course without a reload.
  function watch() {
    clearInterval(poll);
    let busy = false;
    const look = async () => {
      if (!run.on || busy || document.hidden) return;
      const near = d.pendingNear();
      if (!near.length) { clearInterval(poll); return; }
      busy = true;
      try { if (await d.refresh(near) && run.on && run.stage.review) { run.stage.ready = true; if (run.state === "empty") advance(); } } catch (e) { /* offline: try again */ }
      busy = false;
    };
    if (d.pendingNear().length) { poll = setInterval(look, 8000); soon = setTimeout(look, 1500); }
  }

  /* ---------- the screen ---------- */
  function top(st) {
    const r = d.readiness(), b = Math.max(st.bar, (st.had + Math.max(0, st.total - st.had - st.queue.length)) / Math.max(1, st.total)); st.bar = b;
    return `<div class="session-top fast-top"><button class="x" id="quit" aria-label="Zavřít">${ic.x}</button>
      <div class="bar" role="progressbar" aria-label="Tahle úroveň" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(b * 100)}"><i style="width:${4 + 96 * b}%"></i></div>${d.sw}
      <div class="ft-m"><div class="ft-l${run.flash ? " up" : ""}"><b>${esc(st.name)}</b>${st.of ? `<small>${esc(st.of)}</small>` : ""}<span>${esc(st.title)}</span></div>
      <div class="met ready ft-r" aria-label="Připravenost na zkoušku: ${r} %">${d.brain(r)}<span>${r}</span></div>
      <button class="ft-mic${voice ? " on" : ""}" id="mic" aria-pressed="${voice}" aria-label="Odpovídat hlasem">${MIC}</button></div></div>`;
  }
  function bindTop() { $("#quit").onclick = () => { stop(); d.exit(); }; $("#mic").onclick = toggleVoice; d.flip(off); }
  function off() { // back to the normal lesson, on the same level; one just answered to the end counts first
    const st = run.stage, over = !st.queue.length && !st.review;
    if (over) d.finish(st);
    stop(); over ? d.exit() : d.normal(st);
  }
  function empty(st) { // nothing to review yet and the first level still being written
    run.state = "empty";
    view().innerHTML = `${top(st)}<div class="qcard fast-q"><div class="q">${st.waiting ? "Úroveň se připravuje. Za chvilku sama začne." : "Tady zatím nic není."}</div></div>`;
    bindTop();
  }
  function ask() {
    if (!run.on) return;
    if (voice && !taught()) return teach();
    const st = run.stage, it = st.queue[0], q = run.q = toChoice(it, { ...d.choice, pick: Math.floor(Math.random() * 12) });
    run.state = "ask"; clearTimeout(settle); asked = at = Date.now(); const quick = flew; flew = false;
    const long = q.options.some(o => o.length > 60), said = q.kind === "tf" ? "Pravda, nebo ne?" : q.kind === "self" ? "Víš to?" : "";
    view().innerHTML = `${top(st)}<div class="qcard fast-q">${run.flash ? `<div class="ft-done" role="status">${ic.check}<span>${esc(run.flash)}</span></div>` : ""}${said ? `<div class="lbl">${said}</div>` : ""}<div class="q">${d.qHtml(q.q)}</div>
      <div class="opts${long ? " long" : ""}">${q.options.map((o, i) => `<button class="opt" data-i="${i}"><span class="k">${letter(i)}</span><span>${mdi(o)}</span></button>`).join("")}</div></div>
      ${voice ? earDock(q) : ""}`;
    run.flash = "";
    view().classList.toggle("fast-voice", voice);
    window.scrollTo({ top: 0, behavior: "instant" });
    bindTop();
    // right after a right answer the next question lands under the same finger: the second tap of a double tap is not an answer
    $$(".opt").forEach(b => b.onclick = () => { if (!voice && !(quick && Date.now() - asked < 150)) answer(+b.dataset.i); });
    window.onkeydown = e => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || voice) return;
      const k = e.key.toLowerCase(), i = Math.max("asdf".indexOf(k), "1234".indexOf(k));
      if (k.length === 1 && i >= 0 && i < q.options.length) { e.preventDefault(); answer(i); }
    };
    if (voice) bindEar();
    from = ear?.now() || 0;
  }
  const hint = q => `Řekni ${SAY.slice(0, q.options.length).join(", ").replace(/, ([^,]+)$/, " nebo $1")}`;

  function answer(i) {
    if (!run.on || run.state !== "ask") return;
    run.state = "shown"; clearTimeout(settle);
    const st = run.stage, q = run.q, it = q.src, ok = i === q.correct, first = !st.seen.has(it.id);
    $$(".opt").forEach((b, k) => { b.disabled = true; if (q.kind !== "self" && k === q.correct) { b.classList.add("right"); $(".k", b).innerHTML = ic.check; } else if (k === i) b.classList.add(q.kind === "self" ? "picked" : "wrong"); });
    st.seen.add(it.id); if (first) { st.firstN++; if (ok) st.firstRight++; }
    d.keep(it, ok, first, Math.min(120e3, Date.now() - at)); at = Date.now();
    st.queue.shift();
    const n = st.retried.get(it.id) || 0;
    if (!ok && n < RETRIES) { st.retried.set(it.id, n + 1); st.queue.splice(Math.min(st.queue.length, 5), 0, it); st.total++; } // comes back a few questions later
    ring(ok ? "right" : "wrong");
    const why = q.kind === "self" ? q.answer : it.explanation, more = q.kind === "self" && it.explanation && it.explanation !== it.back ? it.explanation : "";
    clearInterval(tick);
    if (ok && q.kind !== "self") { // right: a green flash and on (a card she only said she knew still shows its answer)
      flew = true; held = false; window.onkeydown = null; run.show = left = RIGHT_MS; return clock();
    }
    $(".fast-ear")?.remove();
    const fb = document.createElement("div");
    fb.className = "feedback fast-fb " + (ok ? "good" : "badf");
    fb.innerHTML = `<div class="in"><h3><span class="ok-ico">${ok ? ic.check : ic.x}</span>${q.kind === "self" ? "Odpověď" : ok ? "Správně" : `Správně je ${letter(q.correct)}`}</h3>
      ${why ? `<div class="fb-x"><div class="md">${md(why)}</div>${more ? `<div class="md">${md(more)}</div>` : ""}</div>` : ""}
      <div class="row"><button class="ft-hold" id="hold" aria-label="Zastavit čas" aria-pressed="false">${PAUSE}</button><button class="btn big ${ok ? "ok" : "bad"} ft-next" id="next"><i></i><span>Další</span></button></div></div>`;
    view().appendChild(fb);
    $(".opt.right, .opt.picked")?.scrollIntoView({ block: "nearest" });
    run.show = left = WRONG_MS; held = false;
    const hold = v => { held = v; $("#hold").setAttribute("aria-pressed", v); fb.classList.toggle("held", v); };
    $("#hold").onclick = () => hold(!held);
    const text = $(".fb-x", fb); if (text) text.onclick = () => hold(true); // reading on: a tap on the text stops the clock
    $("#next").onclick = next;
    window.onkeydown = null;
    setTimeout(() => { if (run.state === "shown") window.onkeydown = e => { if (!e.repeat && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); next(); } }; }, 60);
    clock();
  }
  function clock() {
    let t0 = performance.now();
    tick = setInterval(() => {
      const now = performance.now(), gone = now - t0; t0 = now;
      if (held || document.hidden) return;
      left -= Math.min(gone, 500);
      $(".ft-next i")?.style.setProperty("transform", `scaleX(${Math.max(0, left / run.show)})`);
      if (left <= 0) next();
    }, 50);
  }
  function next() {
    if (!run.on || run.state !== "shown") return;
    run.state = ""; clearInterval(tick); d.study(Math.min(60e3, Date.now() - at)); at = Date.now();
    advance();
  }

  /* ---------- by voice: the letters, learnt once from her own voice (ear.js) ---------- */
  const ring = k => voice ? haptic(k) : (sfx[k](), k === "done" && haptic(k)); // no tones while the microphone is open: it would hear them
  const taught = () => { const t = store.get("fastEar", null); return t?.v === 2 && t.words?.length === SPOKEN.length ? t.words : null; };
  async function awake() { try { wake = await navigator.wakeLock?.request("screen"); } catch (e) { /* not supported */ } }
  function hush() { ear?.stop(); ear = null; wake?.release?.().catch(() => { }); wake = null; }
  function say(msg, bad) { const h = $("#heard"); if (h) { h.textContent = msg; h.classList.toggle("no", !!bad); } }
  const earDock = q => `<div class="dock fast-ear"><div class="dock-in"><i class="ear">${MIC}</i><p id="heard" aria-live="polite">${hint(q)}</p><button class="ft-again" id="again">Naučit znovu</button></div></div>`;
  const bindEar = () => { $("#again").onclick = () => { store.set("fastEar", null); teach(); }; };
  function heard(w) {
    if (!run.on || w.start + 60 < from) return; // it began before this question was there
    if (run.state === "teach") return learn(w);
    if (run.state !== "ask" || w.ms < 90) return;
    const q = run.q, words = taught(); clearTimeout(settle);
    if (w.ms > 1000) return say("Řekni jen písmeno.", true);
    const m = match(w.rows, words, limitOf(words));
    if (m.sure && m.i < q.options.length) return answer(m.i);
    say(m.sure ? `${SPOKEN[m.i]} tu není. ${hint(q)}` : "Nerozumím. Řekni to ještě jednou.", true);
    settle = setTimeout(() => { if (run.state === "ask") say(hint(q)); }, 2500);
  }
  // The first time: each letter three times, in turn. Kept on this device only, as sound features, never as a recording.
  let lesson = null;
  function teach() {
    clearTimeout(settle); lesson = { words: SPOKEN.split("").map(() => []), n: 0, no: 0 }; run.state = "teach"; window.onkeydown = null;
    view().innerHTML = `${top(run.stage)}<div class="qcard fast-q ft-teach"><div class="lbl">Nauč mě svůj hlas</div><div class="q">Řekni nahlas</div>
      <div class="ft-letter" aria-live="polite"><b></b><span></span></div><div class="ft-dots" aria-hidden="true">${"<i></i>".repeat(SPOKEN.length * TRIES)}</div>
      <p class="ft-say" id="heard" role="status"></p></div><div class="dock fast-ear"><div class="dock-in"><i class="ear">${MIC}</i><p>Stačí to jednou. Nic se neposílá, zůstane to jen v tomhle zařízení.</p></div></div>`;
    view().classList.add("fast-voice"); window.scrollTo({ top: 0, behavior: "instant" }); bindTop(); prompt();
  }
  function prompt() {
    const i = lesson.n % SPOKEN.length; $(".ft-letter b").textContent = SPOKEN[i]; $(".ft-letter span").textContent = `„${SAY[i]}“`;
    $$(".ft-dots i").forEach((d, k) => { d.className = k < lesson.n ? "on" : k === lesson.n ? "now" : ""; });
    from = ear?.now() || 0;
  }
  function learn(w) {
    const i = lesson.n % SPOKEN.length, own = lesson.words[i], rest = lesson.words.filter((_, k) => k !== i).flat(), far = ws => Math.min(...ws.map(x => distance(w.rows, x)));
    if (w.ms < 120 || w.ms > 1000) return say(w.ms > 1000 ? "Řekni jen to jedno písmeno." : "Řekni to trochu víc nahlas.", true);
    if (own.length && far(rest) < far(own) && lesson.no++ < 2) return say("Ještě jednou, prosím.", true); // closer to another letter than to its own
    own.push(w.rows.map(r => r.map(v => Math.round(v * 20) / 20))); lesson.n++; lesson.no = 0; say(""); haptic("select");
    if (lesson.n < SPOKEN.length * TRIES) return prompt();
    store.set("fastEar", { v: 2, words: lesson.words }); run.state = ""; ask();
  }
  function listen() {
    hush();
    const me = ear = microphone({ on: heard, level: v => $(".fast-ear .ear")?.style.setProperty("--lv", v.toFixed(2)), fail: why => {
      if (me !== ear) return;
      if (why === "asleep") return note("Klepni kamkoli a začnu poslouchat.");
      voice = false; hush(); store.set("fastVoice", false);
      if (run.state === "ask" || run.state === "teach") ask(); else paintMic();
      note(why === "denied" ? "Povol mikrofon v nastavení prohlížeče a zkus to znovu." : "Mikrofon teď nefunguje. Odpovídej klepnutím.");
    } });
    from = 0; awake();
  }
  const paintMic = () => { const m = $("#mic"); if (m) { m.classList.toggle("on", voice); m.setAttribute("aria-pressed", voice); } };
  function note(msg) { $(".ft-note")?.remove(); const n = document.createElement("div"); n.className = "ft-note"; n.setAttribute("role", "status"); n.textContent = msg; document.body.appendChild(n); setTimeout(() => n.remove(), 4200); }
  function toggleVoice() {
    if (!voice && !canHear()) return note("Hlas tady nejde. Otevři Kvizoo v Chromu nebo v Safari.");
    voice = !voice; store.set("fastVoice", voice);
    voice ? listen() : hush();
    if (run.state === "teach" || (run.state === "ask" && voice && !taught())) ask();
    else if (run.state === "ask") redrawVoice(run.q); else paintMic();
  }
  function redrawVoice(q) { // the same question stays; only the way to answer changes
    paintMic(); view().classList.toggle("fast-voice", voice); $(".fast-ear")?.remove(); $$(".fast-q .k").forEach((k, i) => { k.textContent = letter(i); });
    if (voice) { view().insertAdjacentHTML("beforeend", earDock(q)); bindEar(); }
  }

  if (voice) listen();
  begin(null);
  return stop;
}

/* ---------- the microphone ---------- */
const canHear = () => !!(window.isSecureContext && navigator.mediaDevices?.getUserMedia && window.AudioWorkletNode) && !window.Capacitor?.isNativePlatform?.(); // the iPhone app has no microphone permission
const TAP = `registerProcessor("ear", class extends AudioWorkletProcessor { constructor() { super(); this.b = new Float32Array(1024); this.n = 0; }
  process([i]) { const x = i[0]; if (x) for (let k = 0; k < x.length; k++) { this.b[this.n++] = x[k]; if (this.n === 1024) { this.port.postMessage(this.b); this.n = 0; } } return true; } });`;
function microphone({ on, level, fail }) {
  let live = true, stream = null, ac = null, ears = null;
  const wakeUp = () => ac?.resume().catch(() => { });
  const stop = () => { live = false; stream?.getTracks().forEach(t => t.stop()); ac?.close().catch(() => { }); ac = null; removeEventListener("pointerdown", wakeUp); removeEventListener("keydown", wakeUp); };
  (async () => {
    try {
      ac = new AudioContext(); // made inside the tap, so the browser lets it run
      // the browser's own clean-up is off: it takes the hiss of "es" and "ef" for noise
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      if (!live) return stream.getTracks().forEach(t => t.stop());
      const url = URL.createObjectURL(new Blob([TAP], { type: "text/javascript" }));
      await ac.audioWorklet.addModule(url); URL.revokeObjectURL(url);
      if (!live) return;
      ears = words({ rate: ac.sampleRate, on, level });
      const node = new AudioWorkletNode(ac, "ear", { numberOfOutputs: 0 }); node.port.onmessage = e => live && ears.push(e.data);
      ac.createMediaStreamSource(stream).connect(node);
      stream.getAudioTracks()[0].onended = () => { if (live) { stop(); fail("broken"); } };
      addEventListener("pointerdown", wakeUp); addEventListener("keydown", wakeUp); wakeUp();
      setTimeout(() => { if (live && ac.state !== "running") fail("asleep"); }, 800);
    } catch (e) { await 0; if (live) { stop(); fail(e?.name === "NotAllowedError" ? "denied" : "broken"); } }
  })();
  return { stop, now: () => ears?.now() || 0 };
}
