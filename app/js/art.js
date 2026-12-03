// Tutor art, drawing code copied from Penny (hamster and the six teachers). Names are subject-neutral here; scenes are left out.
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
const BODYMOVE = [], SCENES_FN = [];
function shade(hex, p) { const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v + 255 * p / 100))); return "#" + [f(n >> 16), f(n >> 8 & 255), f(n & 255)].map(v => v.toString(16).padStart(2, "0")).join(""); }
const TEACHERS = [
  { n: "Bára", kind: "bear", c: "#c07a45", c2: "#f6dcc0", acc: "bowler", prop: "pointer" },
  { n: "Emil", kind: "fox", c: "#ff8a3d", c2: "#fff1e2", acc: "glasses", prop: "chart" },
  { n: "Oskar", kind: "cat", c: "#7f8ea8", c2: "#eef2f8", acc: "tie", prop: "pointer" },
  { n: "Rozárka", kind: "pig", c: "#ff9cb4", c2: "#ffe4eb", acc: "scarf", prop: "balloon" },
  { n: "Kvido", kind: "frog", c: "#5bc236", c2: "#e4ffd2", acc: "bow", prop: "chart" },
  { n: "Mia", kind: "panda", c: "#ffffff", c2: "#f1f1f1", acc: "grad", prop: "scale" },
];
let TEACHER_ID = 0;
function teacher(i, cls = "", scene = false) {
  const t = TEACHERS[i % TEACHERS.length]; const K = t.kind, c = t.c, c2 = t.c2, ink = "#2b2b2b";
  const dark = K === "panda" ? ink : shade(c, -28);
  let ears = "", face = "";
  if (K === "bear") ears = `<circle cx="30" cy="44" r="13" fill="${c}"/><circle cx="90" cy="44" r="13" fill="${c}"/><circle cx="30" cy="44" r="6.5" fill="${c2}"/><circle cx="90" cy="44" r="6.5" fill="${c2}"/>`;
  if (K === "panda") ears = `<circle cx="30" cy="44" r="13" fill="${ink}"/><circle cx="90" cy="44" r="13" fill="${ink}"/>`;
  if (K === "fox") ears = `<path d="M24 58L28 20 54 44z" fill="${c}"/><path d="M96 58L92 20 66 44z" fill="${c}"/><path d="M31 50l2-20 13 13z" fill="${c2}"/><path d="M89 50l-2-20-13 13z" fill="${c2}"/>`;
  if (K === "cat") ears = `<path d="M26 56L30 26 52 44z" fill="${c}"/><path d="M94 56L90 26 68 44z" fill="${c}"/><path d="M33 50l1.5-15 10 9z" fill="#ffb3c6"/><path d="M87 50l-1.5-15-10 9z" fill="#ffb3c6"/>`;
  if (K === "pig") ears = `<ellipse cx="32" cy="42" rx="13" ry="9" fill="${dark}" transform="rotate(-38 32 42)"/><ellipse cx="88" cy="42" rx="13" ry="9" fill="${dark}" transform="rotate(38 88 42)"/>`;
  if (K === "frog") ears = `<circle cx="42" cy="42" r="15" fill="${c}"/><circle cx="78" cy="42" r="15" fill="${c}"/>`;
  // Cute = baby schema (Marek, 2026-12-03): eyes big, wide apart and LOW on the head (big forehead), a tiny mouth tucked close under them; no blush, one shine dot.
  const EYE = { bear: { x: [40, 80], y: 77, rx: 12, ry: 13, pr: 9.5, pry: 10, dx: 0, dy: 1.5 },
    fox: { x: [41, 79], y: 76, rx: 11, ry: 12, pr: 8.5, pry: 9, dx: 1.2, dy: 1 },
    cat: { x: [41, 79], y: 76, rx: 12.5, ry: 14.5, pr: 7.5, pry: 12, dx: 0, dy: 1 },
    pig: { x: [39, 81], y: 75, rx: 10, ry: 11, pr: 8, pry: 8.5, dx: 0, dy: 1.5 },
    panda: { x: [41, 79], y: 77, rx: 10.5, ry: 11.5, pr: 8.5, pry: 9, dx: 0, dy: 1 },
    frog: { x: [42, 78], y: 42, rx: 12, ry: 12, pr: 9.5, pry: 9.5, dx: 0, dy: 1 } }[K] || { x: [40, 80], y: 77, rx: 11.5, ry: 12.5, pr: 9, pry: 9.5, dx: 0, dy: 1.5 };
  const ey = EYE.y, my = K === "frog" ? 58 : ey + 13;
  const eyes = `${K === "panda" ? `<ellipse cx="41" cy="${ey + 1}" rx="17" ry="15" fill="${ink}" transform="rotate(-24 41 ${ey + 1})"/><ellipse cx="79" cy="${ey + 1}" rx="17" ry="15" fill="${ink}" transform="rotate(24 79 ${ey + 1})"/>` : ""}<g>${EYE.x.map(x => { const px = x + EYE.dx, py = ey + EYE.dy;
      return `<ellipse cx="${x}" cy="${ey}" rx="${EYE.rx}" ry="${EYE.ry}" fill="#fff"/><ellipse class="pup" cx="${px}" cy="${py}" rx="${EYE.pr}" ry="${EYE.pry}" fill="${ink}"/><circle cx="${(px + EYE.pr * .35).toFixed(1)}" cy="${(py - EYE.pry * .38).toFixed(1)}" r="${(EYE.pr * .38).toFixed(1)}" fill="#fff"/>`; }).join("")}</g>`;
  const wm = (y, w = 4.5) => `<path d="M${60 - w} ${y}q${w / 2} ${w * .6} ${w} 0q${w / 2} ${w * .6} ${w} 0" stroke="${ink}" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`;
  if (K === "bear" || K === "panda") face = `<ellipse cx="60" cy="${my}" rx="10" ry="7" fill="${K === "panda" ? "#fff" : c2}"/><ellipse cx="60" cy="${my - 3}" rx="4" ry="2.8" fill="${ink}"/>${wm(my + .5, 4)}`;
  if (K === "fox") face = `<ellipse cx="60" cy="${my - 2}" rx="3.8" ry="2.7" fill="${ink}"/>${wm(my + 1.5, 4)}`;
  if (K === "cat") face = `<path d="M57.5 ${my - 4}h5l-2.5 3z" fill="#ff7a9c"/>${wm(my, 3.8)}<g stroke="${ink}" stroke-width="1.5" opacity=".4" stroke-linecap="round"><path d="M24 ${my - 5}l-9-2M24 ${my - 1}l-9 1M96 ${my - 5}l9-2M96 ${my - 1}l9 1"/></g>`;
  if (K === "pig") face = `<ellipse cx="60" cy="${my}" rx="9.5" ry="6.5" fill="${dark}"/><ellipse cx="56.8" cy="${my}" rx="1.9" ry="2.6" fill="#b4566f"/><ellipse cx="63.2" cy="${my}" rx="1.9" ry="2.6" fill="#b4566f"/><path d="M56 ${my + 10}q4 3 8 0" stroke="${ink}" stroke-width="2.2" fill="none" stroke-linecap="round"/>`;
  if (K === "frog") face = `<path d="M52 ${my}q8 6 16 0" stroke="${shade(c, -50)}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  const SC = scene ? SCENES_FN[i % SCENES_FN.length]() : "";
  const lidC = K === "panda" ? ink : c, ly = ey, lx = EYE.x, bd = (4.4 + i * .37).toFixed(2);
  // mrkání: víčko sjede shora dolů přes oko (oříznuté tvarem oka) a zase vyjede
  const er = [EYE.rx, EYE.ry], bt = (4.6 + i * .43).toFixed(2), uid = "e" + (++TEACHER_ID);
  const lids = lx.map((x, n) => { const top = ly - er[1] - 7.5, bot = ly + er[1] + 2.2, meet = ly + er[1] * .3;
    const kt = 'keyTimes="0;.9;.93;.95;.98;1"', D = `dur="${bt}s" repeatCount="indefinite"`;
    const mv = d => `<animateTransform attributeName="transform" type="translate" ${D} ${kt} values="0 0;0 0;0 ${d.toFixed(1)};0 ${d.toFixed(1)};0 0;0 0"/>`;
    return `<clipPath id="${uid}${n}"><ellipse cx="${x}" cy="${ly}" rx="${er[0] + .6}" ry="${er[1] + .6}"/></clipPath>
    <g clip-path="url(#${uid}${n})">
      <g>${mv(meet - bot)}<rect x="${x - 15}" y="${bot}" width="30" height="30" fill="${lidC}"/></g>
      <g>${mv(meet - top)}<rect x="${x - 15}" y="${top - 30}" width="30" height="30.4" fill="${lidC}"/><path d="M${x - er[0]} ${top}q${er[0]} 5.5 ${2 * er[0]} 0" stroke="${K === "panda" ? "#000" : shade(lidC, -55)}" stroke-width="2.8" fill="none" stroke-linecap="round"/></g></g>`; }).join("");
  const bob = scene ? `<animateTransform attributeName="transform" type="translate" dur="3.2s" repeatCount="indefinite" keyTimes="0;.5;1" values="0 0;0 -4;0 0"/>` : "";
  return `<svg class="teacher ${cls} ${scene ? "scene sc" + i : ""}" viewBox="${scene ? "0 0 196 134" : "0 0 124 134"}" aria-label="${esc(t.n)}" role="img">
<ellipse class="tsh" cx="62" cy="128" rx="34" ry="5.5" fill="#000" opacity=".12"/>
<g class="tj">${scene ? BODYMOVE[i % BODYMOVE.length] : ""}<g class="${scene ? "tbs" : "tbody"}">${bob}${ears}
<clipPath id="${uid}b"><path d="M60 36C89 36 105 62 105 92C105 115 86 125 60 125C34 125 15 115 15 92C15 62 31 36 60 36Z"/></clipPath>
<path d="M60 36C89 36 105 62 105 92C105 115 86 125 60 125C34 125 15 115 15 92C15 62 31 36 60 36Z" fill="${c}" ${K === "panda" ? `stroke="#d9d9d9" stroke-width="2"` : ""}/>
<g clip-path="url(#${uid}b)"><ellipse cx="60" cy="106" rx="31" ry="21" fill="${c2}"/></g>
<ellipse cx="16" cy="97" rx="7.5" ry="11.5" fill="${K === "panda" ? ink : shade(c, -8)}" transform="rotate(24 16 97)"/>
<ellipse cx="104" cy="97" rx="7.5" ry="11.5" fill="${K === "panda" ? ink : shade(c, -8)}" transform="rotate(-24 104 97)"/>
<ellipse cx="43" cy="124" rx="11" ry="5.5" fill="${K === "panda" ? ink : dark}"/><ellipse cx="77" cy="124" rx="11" ry="5.5" fill="${K === "panda" ? ink : dark}"/>
${eyes}${lids}${face}</g></g>${SC}</svg>`;
}

/* Scénky učitelů: klid → akce → zase klid (SMIL animace — fungují stejně v Safari i Chrome) */
const kf = (dur, fr) => `dur="${dur}s" repeatCount="indefinite" keyTimes="${fr.map(f => Math.min(1, Math.max(0, f[0] / dur)).toFixed(4)).join(";")}" values="${fr.map(f => f[1]).join(";")}"`;
const aT = (type, dur, fr) => `<animateTransform attributeName="transform" type="${type}" ${kf(dur, fr)}/>`;
const aA = (attr, dur, fr) => `<animate attributeName="${attr}" ${kf(dur, fr)}/>`;
let HAM_ID = 0;
// rig = true adds the puppet parts (sleeping eyes, zzz, sparks) that puppet.js switches with s-* classes
function ham(mood = "open", cls = "", rig = false) {
  const f = "hb" + (++HAM_ID);
  const star = (x, y, s, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0-10l2.6 7.4L10 0 2.6 2.6 0 10l-2.6-7.4L-10 0l7.4-2.6z" fill="${c}"/></g>`;
  const extra = rig ? `<g class="e-sleep" fill="none" stroke="#2b0c15" stroke-width="6" stroke-linecap="round"><path d="M66 88q11 10 22 0"/><path d="M112 88q11 10 22 0"/></g>
<g class="zzz" fill="#b9aefc" font-family="Nunito,sans-serif" font-weight="900"><text x="150" y="52" font-size="22">z</text><text x="166" y="34" font-size="17">z</text><text x="178" y="20" font-size="13">z</text></g>
<g class="sparks">${star(22, 40, 1.1, "#55EFC4")}${star(180, 46, .9, "#b9aefc")}${star(34, 150, .7, "#b9aefc")}${star(172, 146, .8, "#55EFC4")}${star(100, -6, .8, "#fff")}</g>` : "";
  // Flat redraw (2026-12-02, Duolingo's shape rules: few rounded shapes, no gradients, one hard shadow tone, a rim light,
  // big geometric eyes). Parts keep their classes and positions, so base.css and puppet.js animate them as before.
  return `<svg class="ham m-${mood} ${rig ? "rig " : ""}${cls}" viewBox="0 0 200 200" aria-hidden="true">
<defs><clipPath id="${f}"><path d="M100 44c46 0 74 34 74 76 0 42-30 64-74 64s-74-22-74-64c0-42 28-76 74-76z"/></clipPath></defs>
<rect x="44" y="181" width="112" height="12" rx="6" fill="#000" opacity=".12"/>
<g class="body">
<circle cx="58" cy="56" r="19" fill="#E8923F"/><circle cx="58" cy="57" r="10" fill="#FF8FA8"/>
<circle cx="142" cy="56" r="19" fill="#E8923F"/><circle cx="142" cy="57" r="10" fill="#FF8FA8"/>
<path d="M100 44c46 0 74 34 74 76 0 42-30 64-74 64s-74-22-74-64c0-42 28-76 74-76z" fill="#EFA04F"/>
<g clip-path="url(#${f})"><path d="M100 100c30 0 46 20 46 43 0 25-18 39-46 39s-46-14-46-39c0-23 16-43 46-43z" fill="#FFF1DF"/></g>
<circle cx="54" cy="114" r="22" fill="#FFF1DF"/><circle cx="146" cy="114" r="22" fill="#FFF1DF"/>
<g class="e-open"><ellipse cx="76" cy="84" rx="15" ry="18" fill="#fff"/><ellipse cx="124" cy="84" rx="15" ry="18" fill="#fff"/><circle cx="77" cy="88" r="11" fill="#2b0c15"/><circle cx="125" cy="88" r="11" fill="#2b0c15"/><circle cx="81" cy="83" r="4.2" fill="#fff"/><circle cx="129" cy="83" r="4.2" fill="#fff"/></g>
<g class="e-happy" fill="none" stroke="#2b0c15" stroke-width="6" stroke-linecap="round"><path d="M66 92q11-14 22 0"/><path d="M112 92q11-14 22 0"/></g>
<g class="e-sad"><ellipse cx="77" cy="90" rx="12" ry="12" fill="#fff"/><ellipse cx="123" cy="90" rx="12" ry="12" fill="#fff"/><circle cx="77" cy="93" r="7.5" fill="#2b0c15"/><circle cx="123" cy="93" r="7.5" fill="#2b0c15"/><path d="${rig ? "M64 78l19-7M136 78l-19-7" : "M64 72l20 7M136 72l-20 7"}" stroke="#2b0c15" stroke-width="6" stroke-linecap="round"/></g>
<path d="M94.5 101h11q2 0 1 2l-4.4 4.4q-2.1 2.1-4.2 0L93.5 103q-1-2 1-2z" fill="#E2566E"/>
<g class="mouth-s"><path d="M88 111q12 13 24 0z" fill="#6E2434"/><path d="M96 111h8v5.5q-4 1.6-8 0z" fill="#fff"/></g>
<ellipse class="mouth-o" cx="100" cy="117" rx="6.5" ry="7.5" fill="#6E2434"/>
<g class="e-tired"><ellipse cx="77" cy="90" rx="13" ry="11" fill="#fff"/><ellipse cx="123" cy="90" rx="13" ry="11" fill="#fff"/><circle cx="78" cy="94" r="7.5" fill="#2b0c15"/><circle cx="122" cy="94" r="7.5" fill="#2b0c15"/><path d="M62 80h30v8H62zM108 80h30v8h-30z" fill="#EFA04F"/><path d="M64 88h26M110 88h26" stroke="#2b0c15" stroke-width="5" stroke-linecap="round"/></g>
<path class="mouth-f" d="M89 120q11-11 22 0" fill="none" stroke="#6E2434" stroke-width="5" stroke-linecap="round"/>
<path class="mouth-l" d="M92 115h16" stroke="#6E2434" stroke-width="5" stroke-linecap="round"/>
<ellipse class="paw paw-l" cx="68" cy="152" rx="10" ry="8.5" fill="#F6C99A"/><ellipse class="paw paw-r" cx="132" cy="152" rx="10" ry="8.5" fill="#F6C99A"/>
<rect x="58" y="176" width="32" height="14" rx="7" fill="#E8923F"/><rect x="110" y="176" width="32" height="14" rx="7" fill="#E8923F"/>
<g class="cap"><g transform="rotate(-8 100 34)"><path d="M58 30l42-18 42 18-42 17z" fill="#7a5ae6"/><path d="M75 37v12q25 11 50 0V37l-25 10z" fill="#5a3cc4"/><path d="M142 30v22" stroke="#f4cf96" stroke-width="3"/><circle cx="142" cy="54" r="4.5" fill="#f4cf96"/></g></g>
${extra}</g></svg>`;
}
export { ham, teacher, TEACHERS };
