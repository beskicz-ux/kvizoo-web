// The map zoo (Marek, 2026-12-03): one animal per chapter beside the course map, like Duolingo's units. Each animal owns a
// palette colour (--ch1..--ch6) and the chapter it stands in takes that colour. The student's tutor comes back every third
// chapter (tutor, guest, guest, tutor…). The body is a shade off the chapter colour, never the exact one (as on Duolingo),
// and the prop uses a different palette colour. Colours sit in app.css (.zoo, .z-<animal>), so they follow the theme.
// Drawn in a 200 x 180 box, ground at y ≈ 166.
//
// Motion v2 (Marek, 2026-12-03: "you never change the rotation of the character, make it 2.5D, make the actions look
// real, like in my Roblox animations"). The animals are puppets moved by a small pose engine, not CSS loops:
// - Each animal has a timeline of poses, like a Roblox animation: channels (x, y, lean, yaw, arms, eyes…) eased between
//   keyframes. Helpers write the common moves: hop (crouch, take-off stretch, arc, landing squash), walk (steps, bob,
//   arm swing), blink, osc (wave, shake).
// - 2.5D: the round body is treated as a ball. A head turn (yaw) slides every part round it by its own amount: eyes,
//   nose and belly a lot (the far eye gets thinner), ears less, the tail the other way; past 90° the face goes round the
//   back, so an animal can turn around or spin. Pitch tips the face up or down.
// - Follow-through: ears, tails and loose props (balloon, book stack) hang back and overshoot after every move. This is a
//   spring worked out from the timeline itself (a convolution), so any moment can be shown again exactly (tests, seek).
// Off screen, grey (locked) and under Reduce Motion an animal is never started and keeps its drawn rest pose.

let N = 0;
const id = () => "zo" + (++N);
const INK = "#22212b";
const ground = (rx = 44, cx = 100) => `<ellipse class="zg" cx="${cx}" cy="166" rx="${rx}" ry="7"/>`;

// The look (Marek, 2026-12-03: "go back to our style"): every animal is the tutors' own build from art.js: one round
// body, a belly, little arms and feet, big low eyes with one shine dot. Drawn in the tutors' 124 x 134 box, placed at T;
// each scene is shifted 6 down so the feet stand on the ground at y 166.
const BODY = "M60 36C89 36 105 62 105 92C105 115 86 125 60 125C34 125 15 115 15 92C15 62 31 36 60 36Z";
const T = "translate(40 32) scale(.968)";
// Undoes T inside the rig, so a prop the animal holds can be drawn in the scene's own coordinates.
const UN = "scale(1.0331) translate(-40 -32)";
const EYES = {
  bear: { x: [40, 80], y: 77, rx: 12, ry: 13, pr: 9.5, pry: 10, dx: 0, dy: 1.5 }, fox: { x: [41, 79], y: 76, rx: 11, ry: 12, pr: 8.5, pry: 9, dx: 1.2, dy: 1 },
  cat: { x: [41, 79], y: 76, rx: 12.5, ry: 14.5, pr: 7.5, pry: 12, dx: 0, dy: 1 }, pig: { x: [39, 81], y: 75, rx: 10, ry: 11, pr: 8, pry: 8.5, dx: 0, dy: 1.5 },
  panda: { x: [41, 79], y: 77, rx: 10.5, ry: 11.5, pr: 8.5, pry: 9, dx: 0, dy: 1 }, frog: { x: [42, 78], y: 42, rx: 12, ry: 12, pr: 9.5, pry: 9.5, dx: 0, dy: 1 },
  hippo: { x: [42, 78], y: 65, rx: 9.5, ry: 10.5, pr: 7.5, pry: 8, dx: 0, dy: 1.5 }, parrot: { x: [42, 78], y: 70, rx: 11, ry: 12, pr: 8, pry: 9, dx: .8, dy: 1 },
  new: { x: [41, 79], y: 76, rx: 11, ry: 12, pr: 8.5, pry: 9, dx: 0, dy: 1 },
};
const mouthY = K => K === "frog" ? 58 : (EYES[K] || EYES.new).y + 13;
// Where the engine finds each part, in the rig's own units: k = its scale in the scene, ox/oy = where it sits, cx/R = the
// body ball, cy its middle, fy the feet line, ey the ears' pivot, sh the shoulders, ft the feet, mo the open mouth, by
// the belly's middle, tp the tail's root.
const TAILS = { fox: [24, 112], redpanda: [100, 114], cat: [84, 118], parrot: [86, 100] };
function geo(K) {
  if (K === "penny") return { k: .6, ox: 40, oy: 42.6, cx: 100, R: 74, cy: 114, fy: 184, ey: 56, eyes: [[76, 84], [124, 84]], sh: [[76, 138], [124, 138]], ft: [72, 128], mo: [100, 117], by: 140, tp: [100, 150] };
  const E = EYES[K] || EYES.new;
  return { k: .968, ox: 40, oy: 32, cx: 60, R: 45, cy: 85, fy: 125, ey: 50, eyes: E.x.map(x => [x, E.y]), sh: [[21, 87], [99, 87]], ft: [43, 77], mo: [60, mouthY(K) + (K === "frog" ? 3 : 7)], by: 106, tp: TAILS[K] || [60, 110] };
}
// One eye: the white with its pupil (the pupil moves on its own) and the happy ^ shut eye, hidden until a pose shows it.
function eye(x, E) {
  const px = x + E.dx, py = E.y + E.dy;
  return `<g class="zx"><g class="zeo"><ellipse cx="${x}" cy="${E.y}" rx="${E.rx}" ry="${E.ry}" fill="#fff"/><g class="zpu"><ellipse cx="${px}" cy="${py}" rx="${E.pr}" ry="${E.pry}" fill="${INK}"/><circle cx="${(px + E.pr * .35).toFixed(1)}" cy="${(py - E.pry * .38).toFixed(1)}" r="${(E.pr * .38).toFixed(1)}" fill="#fff"/></g></g><path class="zeh" opacity="0" d="M${x - E.rx * .82} ${E.y + 3}q${E.rx * .82} ${-E.ry * 1.05} ${E.rx * 1.64} 0" fill="none" stroke="${INK}" stroke-width="4.4" stroke-linecap="round"/></g>`;
}
// A mouth is one drawn shape that opens (Marek, 2026-12-03: "make it look like one thing an animator made"): its top line
// and its bottom line are the same curve when shut (the little w), and when it opens the corners widen, the top lifts and
// the bottom drops round, filled dark. P = [half width, corner y, top control y, top middle y, bottom control y, bottom
// middle y]; the pose engine blends shut (c) to open (o).
const mPath = (x, [W, y, tc, tm, bc, bm]) => `M${f(x - W)} ${f(y)}Q${f(x - W / 2)} ${f(tc)} ${x} ${f(tm)}Q${f(x + W / 2)} ${f(tc)} ${f(x + W)} ${f(y)}Q${f(x + W / 2)} ${f(bc)} ${x} ${f(bm)}Q${f(x - W / 2)} ${f(bc)} ${f(x - W)} ${f(y)}Z`;
const mOpen = (w, y) => [w * 1.3, y - 1, y - 1.5, y - 1.5, y + 2.1 * w, y + 2.2 * w];
const mouth = (x, c, o, line = true) => `<path class="zmth" data-x="${x}" data-c="${c}" data-o="${o}" d="${mPath(x, c)}" fill="#6E2434"${line ? ` stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"` : ""}/>`;
const wm = (y, w = 4.5) => mouth(60, [w, y, y + .6 * w, y, y + .6 * w, y], mOpen(w, y));
// The frog's mouth as one drawn shape: a smile line that opens into a wide mouth (o 0..1), the corners pulling out and
// the lower lip dropping, so lips, the dark inside and the tongue stay one piece.
function frogMouth(o) {
  const w = 8 + 7 * o, y = 58 - .5 * o, up = 64 - 8.5 * o, lo = 64 + 13 * o;
  return `M${f(60 - w)} ${f(y)}Q60 ${f(up)} ${f(60 + w)} ${f(y)}Q60 ${f(lo)} ${f(60 - w)} ${f(y)}Z`;
}
// The puppet. o: back (behind the body), top (in front, rides on the head), on (on the face), body (held in front of the
// belly), inL/inR (in the hand, turns with the arm), noArms. Groups: .zjump (the whole animal: walks, hops) > .zrig
// (squash, lean, roll) > .ztl tail, .zew > .zear ears, .zbel belly, .zfc face (.zx eyes, .znz nose and mouth), .zaw >
// .zarm arms; .zft feet stand outside the rig so they stay on the ground while the body squashes.
function pal(K, o = {}) {
  const E = EYES[K] || EYES.new, my = mouthY(K);
  let back = "", top = "", over = "", face = "", belly = `<ellipse class="zc" cx="60" cy="106" rx="31" ry="21"/>`, arms = "zs", feet = "zd";
  if (K === "bear") { top = `<circle class="zb" cx="30" cy="44" r="13"/><circle class="zb" cx="90" cy="44" r="13"/><circle class="zc" cx="30" cy="44" r="6.5"/><circle class="zc" cx="90" cy="44" r="6.5"/>`; face = `<ellipse class="zc" cx="60" cy="${my}" rx="10" ry="7"/><ellipse cx="60" cy="${my - 3}" rx="4" ry="2.8" fill="${INK}"/>${wm(my + .5, 4)}`; }
  if (K === "panda") { top = `<circle class="zk" cx="30" cy="44" r="13"/><circle class="zk" cx="90" cy="44" r="13"/>`; over = `<ellipse class="zk" cx="41" cy="78" rx="17" ry="15" transform="rotate(-24 41 78)"/><ellipse class="zk" cx="79" cy="78" rx="17" ry="15" transform="rotate(24 79 78)"/>`; face = `<ellipse cx="60" cy="${my}" rx="10" ry="7" fill="#fff"/><ellipse cx="60" cy="${my - 3}" rx="4" ry="2.8" fill="${INK}"/>${wm(my + .5, 4)}`; arms = feet = "zk"; }
  if (K === "fox") { top = `<path class="zb" d="M21 62Q19 32 30 17Q35 15 39 19Q50 30 56 46z"/><path class="zb" d="M99 62Q101 32 90 17Q85 15 81 19Q70 30 64 46z"/><path class="zd" d="M25.5 29Q28 20 30 17Q35 15 39 19Q42 22 44.5 25.5Q34 24 25.5 29z"/><path class="zd" d="M94.5 29Q92 20 90 17Q85 15 81 19Q78 22 75.5 25.5Q86 24 94.5 29z"/><path class="zc" d="M29 52Q28 38 32 30Q40 32 48 44z"/><path class="zc" d="M91 52Q92 38 88 30Q80 32 72 44z"/>`; face = `<ellipse cx="60" cy="${my - 2}" rx="3.8" ry="2.7" fill="${INK}"/>${wm(my + 1.5, 4)}`; }
  if (K === "cat") { top = `<path class="zb" d="M22 60Q21 36 29 24Q33 20 37 24Q47 33 54 46z"/><path class="zb" d="M98 60Q99 36 91 24Q87 20 83 24Q73 33 66 46z"/><path d="M30 52Q29 40 33 32Q35 30 37 32Q43 38 47 45z" fill="#ffb3c6"/><path d="M90 52Q91 40 87 32Q85 30 83 32Q77 38 73 45z" fill="#ffb3c6"/>`; face = `<path d="M57.5 ${my - 4}h5l-2.5 3z" fill="#ff7a9c"/>${wm(my, 3.8)}<g stroke="${INK}" stroke-width="1.5" opacity=".4" stroke-linecap="round"><path d="M24 ${my - 5}l-9-2M24 ${my - 1}l-9 1M96 ${my - 5}l9-2M96 ${my - 1}l9 1"/></g>`; }
  if (K === "pig") { top = `<path class="zb" d="M26 68Q14 36 24 26Q30 22 36 27Q48 38 52 52z"/><path class="zb" d="M94 68Q106 36 96 26Q90 22 84 27Q72 38 68 52z"/><path class="zd" d="M27 52Q22 38 27 32Q31 29 35 33Q41 39 42 46z"/><path class="zd" d="M93 52Q98 38 93 32Q89 29 85 33Q79 39 78 46z"/>`; face = `<ellipse class="zd" cx="60" cy="${my}" rx="9.5" ry="6.5"/><ellipse class="zdk" cx="56.8" cy="${my}" rx="1.9" ry="2.6"/><ellipse class="zdk" cx="63.2" cy="${my}" rx="1.9" ry="2.6"/>${mouth(60, [4, my + 10, my + 11.5, my + 11.5, my + 11.5, my + 11.5], mOpen(4, my + 10.5))}`; }
  // the frog's eyes sit in bumps above the body, so its whole face (bumps included) turns unclipped
  if (K === "frog") { over = `<circle class="zb" cx="42" cy="42" r="15"/><circle class="zb" cx="78" cy="42" r="15"/>`; const m0 = frogMouth(0); face = `<path class="zfm" d="${m0}" fill="#6E2434"/><path class="zfm zds" d="${m0}" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><g class="ztongue" opacity="0"><path class="ztp" d="M0 0H1" fill="#FF7A9C"/><path class="ztu" d="M0 0H1" fill="#E2566E"/><g class="ztq"><circle r="4.8" fill="#FF7A9C"/><path d="M-4.6 1.2a4.8 4.8 0 0 0 9.2 0a4.8 3 0 0 1-9.2 0z" fill="#E2566E"/><circle cx="-1.2" cy="-1.8" r="1.4" fill="#fff" opacity=".45"/><circle class="ztip" r="3.4" fill="${INK}" opacity="0"/></g></g>`; }
  // The chick (2026-12-03, in place of the lion Marek didn't like): a round yellow chick with a three-feather tuft.
  if (K === "chick") {
    top = `<path class="zb" d="M60 40C56 32 54 22 60 17C62 20 61 24 63 26C62 30 61 34 60 40zM60 40C63 31 70 26 77 28C74 30 71 30 69 33C66 35 63 37 60 40zM60 40C56 34 49 31 43 34C46 35 49 35 51 37C54 38 57 39 60 40z"/>`;
    face = `<ellipse cx="38" cy="91" rx="6" ry="3.6" fill="#FF9F9F" opacity=".45"/><ellipse cx="82" cy="91" rx="6" ry="3.6" fill="#FF9F9F" opacity=".45"/><path d="M53.5 86.5Q60 80.5 66.5 86.5Q60 89.5 53.5 86.5z" fill="#FF9F43"/><path d="M55.5 87.6Q60 93.5 64.5 87.6Q60 89.6 55.5 87.6z" fill="#E07A2C"/>`;
    belly = `<ellipse class="zc" cx="60" cy="108" rx="28" ry="19"/>`; feet = "zbk";
  }
  if (K === "redpanda") {
    const c = id();
    back = `<clipPath id="${c}"><ellipse cx="110" cy="96" rx="10" ry="25" transform="rotate(28 110 96)"/></clipPath><ellipse class="zb" cx="110" cy="96" rx="10" ry="25" transform="rotate(28 110 96)"/><g clip-path="url(#${c})" transform="rotate(28 110 96)"><path d="M94 80h32M94 94h32M94 108h32" class="zdds" stroke-width="6"/></g>`;
    top = `<path class="zb" d="M22 60Q20 28 50 42z"/><path class="zb" d="M98 60Q100 28 70 42z"/><path d="M29 54Q28 36 45 44z" fill="#fff"/><path d="M91 54Q92 36 75 44z" fill="#fff"/>`;
    over = `<ellipse cx="41" cy="60" rx="6.5" ry="4" fill="#fff"/><ellipse cx="79" cy="60" rx="6.5" ry="4" fill="#fff"/><path d="M14 94Q22 84 34 90Q38 100 30 106Q18 106 14 94z" fill="#fff"/><path d="M106 94Q98 84 86 90Q82 100 90 106Q102 106 106 94z" fill="#fff"/><path d="M38 90q2 8 8 12M82 90q-2 8-8 12" class="zss" stroke-width="3" fill="none" stroke-linecap="round"/><ellipse cx="60" cy="95" rx="16" ry="10.5" fill="#fff"/>`;
    face = `<ellipse cx="60" cy="88" rx="3.8" ry="2.7" fill="${INK}"/>${wm(92)}`; belly = `<ellipse class="zs" cx="60" cy="118" rx="26" ry="12" opacity=".6"/>`; arms = feet = "zdd";
  }
  if (K === "penguin") {
    top = `<path class="zb" d="M54 38q2-10 8-12q-1 6 2 10"/>`;
    belly = `<path d="M60 60C84 60 94 80 94 100C94 118 80 126 60 126C40 126 26 118 26 100C26 80 36 60 60 60Z" fill="#fff"/>`;
    face = `<path d="M53 86h14l-7 8z" fill="#FF9F43"/>`; feet = "zbk";
  }
  if (K === "giraffe") {
    top = `<path d="M44 44l-3-22" class="zds" stroke-width="6" stroke-linecap="round"/><path d="M76 44l3-22" class="zds" stroke-width="6" stroke-linecap="round"/><circle class="zdk" cx="41" cy="21" r="6"/><circle class="zdk" cx="79" cy="21" r="6"/><ellipse class="zb" cx="24" cy="56" rx="12" ry="6" transform="rotate(-25 24 56)"/><ellipse class="zb" cx="96" cy="56" rx="12" ry="6" transform="rotate(25 96 56)"/>`;
    over = `<g class="zsp"><path d="M28 60q8-4 10 4t-9 5z"/><path d="M86 56q9 0 7 8t-9 1z"/><path d="M18 96q8-2 8 7t-7 3z"/><path d="M96 98q8 0 6 9t-7 0z"/></g><ellipse class="zc" cx="60" cy="94" rx="15" ry="10"/>`;
    face = `<circle class="zdk" cx="55" cy="92" r="1.8"/><circle class="zdk" cx="65" cy="92" r="1.8"/>${wm(98)}`;
  }
  // The hippo (Marek, 2026-12-04, in place of the flamingo): small round ears, a wide light muzzle with two nostrils and
  // a long smile that opens into the big hippo yawn.
  if (K === "hippo") {
    top = `<ellipse class="zb" cx="31" cy="45" rx="9" ry="8"/><ellipse class="zd" cx="31" cy="46" rx="4.5" ry="4"/><ellipse class="zb" cx="89" cy="45" rx="9" ry="8"/><ellipse class="zd" cx="89" cy="46" rx="4.5" ry="4"/>`;
    face = `<ellipse class="zl" cx="60" cy="97" rx="34" ry="20"/><ellipse class="zdk" cx="50" cy="89" rx="2.6" ry="3.6" transform="rotate(-12 50 89)"/><ellipse class="zdk" cx="70" cy="89" rx="2.6" ry="3.6" transform="rotate(12 70 89)"/>${mouth(60, [12, 100, 105.5, 104.5, 105.5, 104.5], mOpen(10, 100))}`;
    belly = ""; feet = "zd";
  }
  // The parrot (Marek, 2026-12-04, "add parrot for red"): a red parrot with a feather crest, a hooked cream beak, blue
  // wings and a long tail.
  if (K === "parrot") {
    top = `<path class="zb" d="M60 42C55 32 53 20 60 13C62 18 61 23 64 26C63 31 61 36 60 42zM60 42C64 32 72 26 80 29C76 31 72 31 70 34C66 36 63 39 60 42zM60 42C56 35 48 31 41 35C45 36 48 36 50 38C54 39 57 40 60 42z"/>`;
    back = `<path class="zb" d="M84 92Q114 92 132 106Q112 113 82 108z"/><path class="zs" d="M121 99Q128 102 132 106Q124 109 117 109z"/>`;
    face = `<path class="zk" d="M51 94Q60 106 69 94Q68 103 60 106Q52 103 51 94z"/><path class="zc" d="M47 84Q60 74 73 84Q72 97 60 108Q48 97 47 84z"/><path d="M53 83Q60 79 67 83" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity=".7"/>`;
    belly = ""; feet = "zk";
  }
  if (K === "fox") back = `<ellipse class="zb" cx="10" cy="96" rx="11" ry="25" transform="rotate(-40 10 96)"/><ellipse class="zc" cx="-2" cy="81" rx="7" ry="9" transform="rotate(-40 -2 81)"/>`;
  // each ear in its own group, so it can go round the head on its own when the animal turns (a crest stays whole)
  const parts = top.match(/<(path|ellipse|circle)\b[^>]*\/>/g) || [], sd = m => +(m.match(/(?:\bd="M|\bcx=")(-?[\d.]+)/) || [0, 60])[1] < 60 ? 0 : 1;
  if (parts.join("") === top && parts.some(m => !sd(m)) && parts.some(sd)) top = [0, 1].map(i => `<g class="zer" data-u="${i ? 28 : -28}">${parts.filter(m => sd(m) === i).join("")}</g>`).join("");
  const by = K === "frog" ? 62 : E.y + 15, G = geo(K), cb = id();
  const blush = `<g class="zbl" opacity="0">${[E.x[0] - 6, E.x[1] + 6].map(x => `<g class="zrb" data-x="${x}"><ellipse cx="${x}" cy="${by}" rx="7" ry="4" fill="#FF7A9C" opacity=".6"/></g>`).join("")}</g>`;
  const mo = "";
  const arm = (x, r, extra = "", over = "") => o.noArms ? "" : `<g class="zaw"><g class="zarm">${extra}<ellipse class="${arms}" cx="${x}" cy="97" rx="7.5" ry="11.5" transform="rotate(${r} ${x} 97)"/>${over}</g></g>`;
  const fc = `<g class="zfc">${over}${E.x.map(x => eye(x, E)).join("")}${blush}<g class="znz">${face}${mo}</g></g>`;
  return `<g transform="${T}"><g class="zjump"><g class="zrig"><g class="ztl">${o.back || ""}${back}</g><g class="zew"><g class="zear">${top}</g></g>
<clipPath id="${cb}"><path d="${BODY}"/></clipPath><path class="zb" d="${BODY}"/><g clip-path="url(#${cb})"><g class="zbel">${belly}</g>${K === "frog" ? "" : fc}</g>${K === "frog" ? fc : ""}
${o.body ? `<g class="zbod">${o.body}</g>` : ""}${arm(16, 24, o.inL)}${arm(104, -24, o.inR, o.onR)}${o.on ? `<g class="zfc">${o.on}</g>` : ""}${o.top ? `<g class="zew">${o.top}</g>` : ""}</g>
<g class="zft"><ellipse class="${feet}" cx="43" cy="124" rx="11" ry="5.5"/></g><g class="zft"><ellipse class="${feet}" cx="77" cy="124" rx="11" ry="5.5"/></g></g></g>`;
}
// Penny in the same puppet build (her drawing from art.js ham(), in its 200 x 200 box, cut into the rig's parts).
function pennyRig(o) {
  const cb = id(), B = "M100 44c46 0 74 34 74 76 0 42-30 64-74 64s-74-22-74-64c0-42 28-76 74-76z";
  const e = x => `<g class="zx"><g class="zeo"><ellipse cx="${x}" cy="84" rx="18" ry="20" fill="#fff"/><g class="zpu"><ellipse cx="${x + 1}" cy="87" rx="14" ry="14.5" fill="#2b0c15"/><circle cx="${x + 6}" cy="81" r="5.3" fill="#fff"/></g></g><path class="zeh" opacity="0" d="M${x - 14} 92q14-17 28 0" fill="none" stroke="#2b0c15" stroke-width="6" stroke-linecap="round"/></g>`;
  const paw = (x, extra = "") => `<g class="zaw"><g class="zarm">${extra}<ellipse cx="${x}" cy="152" rx="10" ry="8.5" fill="#F6C99A"/></g></g>`;
  return `<g transform="translate(40 42.6) scale(.6)"><g class="zjump"><g class="zrig"><g class="ztl"></g>
<g class="zew"><g class="zear"><g class="zer" data-u="-42"><circle cx="58" cy="56" r="19" fill="#E8923F"/><circle cx="58" cy="57" r="10" fill="#FF8FA8"/></g><g class="zer" data-u="42"><circle cx="142" cy="56" r="19" fill="#E8923F"/><circle cx="142" cy="57" r="10" fill="#FF8FA8"/></g></g></g>
<clipPath id="${cb}"><path d="${B}"/></clipPath><path d="${B}" fill="#EFA04F"/><g clip-path="url(#${cb})"><g class="zbel"><path d="M100 100c30 0 46 20 46 43 0 25-18 39-46 39s-46-14-46-39c0-23 16-43 46-43z" fill="#FFF1DF"/></g>
<g class="zfc"><g class="zrb" data-x="62"><circle cx="62" cy="120" r="17" fill="#FFF1DF"/></g><g class="zrb" data-x="138"><circle cx="138" cy="120" r="17" fill="#FFF1DF"/></g>${e(76)}${e(124)}<g class="zbl" opacity="0"><g class="zrb" data-x="63"><ellipse cx="63" cy="116" rx="10" ry="5.5" fill="#FF7A9C" opacity=".55"/></g><g class="zrb" data-x="137"><ellipse cx="137" cy="116" rx="10" ry="5.5" fill="#FF7A9C" opacity=".55"/></g></g>
<g class="znz"><path d="M94.5 101h11q2 0 1 2l-4.4 4.4q-2.1 2.1-4.2 0L93.5 103q-1-2 1-2z" fill="#E2566E"/>${mouth(100, [12, 111, 111, 111, 117.5, 117.5], [7, 109.5, 107.5, 107, 124, 125.5], false)}<path class="zmw" d="M96 111h8v5.5q-4 1.6-8 0z" fill="#fff"/></g></g></g>
<g class="zbod">${o.body || ""}</g>${paw(68, o.inL)}${paw(132, o.inR)}
<g class="zew"><g class="zcap"><g transform="rotate(-8 100 34)"><path d="M58 30l42-18 42 18-42 17z" fill="#7a5ae6"/><path d="M75 37v12q25 11 50 0V37l-25 10z" fill="#5a3cc4"/><path d="M142 30v22" stroke="#f4cf96" stroke-width="3"/><circle cx="142" cy="54" r="4.5" fill="#f4cf96"/></g></g></g></g>
<g class="zft"><ellipse cx="72" cy="182" rx="18" ry="9" fill="#E8923F"/></g><g class="zft"><ellipse cx="128" cy="182" rx="18" ry="9" fill="#E8923F"/></g></g></g>`;
}
// a scene: the ground, then everything else 6 down (the prop coordinates are the mock-up's)
const at = (rx, s) => `${ground(rx)}<g transform="translate(0 6)">${s}</g>`;
const star = (d = 9) => `M0-${d}l${d * .27} ${d * .73}L${d} 0l-${d * .73} ${d * .27}L0 ${d}l-${d * .27}-${d * .73}L-${d} 0l${d * .73}-${d * .27}z`;
const wings = `<ellipse class="zwing" cx="-3" cy="-5" rx="4" ry="2.6" fill="#fff" opacity=".85"/><ellipse class="zwing" cx="3" cy="-5" rx="4" ry="2.6" fill="#fff" opacity=".85"/>`;

const PBOOK = `<g transform="translate(82 159) scale(1.47)"><rect x="-22" y="-10" width="44" height="26" rx="4" class="zp1d"/><rect x="-19" y="-8" width="19" height="21" rx="2" fill="#fff"/><rect x="0" y="-8" width="19" height="21" rx="2" fill="#F1EEFF"/><path d="M-15-3h11M-15 2h11M-15 7h7M4-3h11M4 2h11" stroke="#C9C2F2" stroke-width="1.8" stroke-linecap="round"/><g class="zpage"><rect x="0" y="-8" width="19" height="21" rx="2" fill="#fff"/><path d="M4-3h11M4 2h11M4 7h7" stroke="#C9C2F2" stroke-width="1.8" stroke-linecap="round"/></g></g>`;
const DRAW = {
  penny: () => at(40, pennyRig({ body: PBOOK })
    + `<g transform="translate(160 40)"><g class="zidea" opacity="0"><path d="${star(13)}" style="fill:var(--ch6)"/><path d="${star(5)}" transform="translate(16 -12)" fill="#fff"/></g></g>`),
  // Penny's two app moments (Marek, 2026-12-06): building the course (she reads, each page turned sends a card onto the
  // pile beside her) and lesson done (a spinning jump with both paws up, confetti, a happy dance). Same rig as the map.
  pennyBuild: () => at(40, pennyRig({ inR: `<path d="M131 151L162 84" stroke="color-mix(in srgb, var(--ch2) 70%, #3a1a08)" stroke-width="7" stroke-linecap="round"/><g transform="translate(162 84) rotate(-66.2)"><rect x="-9" y="-18" width="18" height="36" rx="4" fill="#5B6472"/><rect x="-9" y="-18" width="6" height="36" rx="3" fill="#8A93A3"/></g>` })
    + [0, 1, 2].map(i => `<g class="zblk" opacity="0"><rect x="-13" y="-6.5" width="26" height="13" rx="3" style="fill:var(--ch${[1, 4, 3][i]})"/><rect x="-13" y="-6.5" width="26" height="4" rx="2" fill="#fff" opacity=".25"/><circle cx="-6" cy="-8" r="2.6" style="fill:var(--ch${[1, 4, 3][i]})"/><circle cx="6" cy="-8" r="2.6" style="fill:var(--ch${[1, 4, 3][i]})"/></g>`).join("")
    + `<g class="zspk" opacity="0"><path d="${star(7)}" style="fill:var(--ch2)"/><path d="${star(3.5)}" transform="translate(9 -7)" fill="#fff"/></g>`),
  pennyDone: () => `<g class="zcfs">${Array.from({ length: 24 }, (_, i) => `<rect class="zcf" x="-3.5" y="-2.2" width="7" height="4.4" rx="1.2" opacity="0" style="fill:var(--ch${[1, 2, 3, 4, 5][i % 5]})"/>`).join("")}</g>` + at(40, pennyRig({})),
  // Penny's other scenes (the map shows a different one each time she comes back): a paper plane, bubbles, a flower
  pennyPlane: () => at(40, pennyRig({ inR: `<g class="zhp"><g transform="translate(158 128) rotate(-24) scale(2.2)"><path d="M10 0L-9-7l4 7z" fill="color-mix(in srgb, var(--ch4) 22%, #fff)"/><path d="M10 0L-9 7l4-7z" fill="color-mix(in srgb, var(--ch4) 55%, #fff)"/><path d="M9 0H-5" stroke="var(--ch4)" stroke-width="1"/></g></g>` }) + `<g class="zplane" opacity="0"><g transform="scale(1.35)"><path d="M10 0L-9-7l4 7z" fill="color-mix(in srgb, var(--ch4) 22%, #fff)"/><path d="M10 0L-9 7l4-7z" fill="color-mix(in srgb, var(--ch4) 55%, #fff)"/><path d="M9 0H-5" stroke="var(--ch4)" stroke-width="1"/></g></g>`),
  pennyBubbles: () => at(40, pennyRig({ inR: `<path d="M134 150L148 118" stroke="#E8E4F8" stroke-width="4.5" stroke-linecap="round"/><circle cx="151" cy="108" r="10" fill="#fff" fill-opacity=".25" stroke="var(--ch5)" stroke-width="4.5"/><circle class="zrng" cx="151" cy="108" r=".5" opacity="0"/>` })
    + [0, 1, 2, 3].map(() => `<g class="zbub" opacity="0"><circle r="1" fill="color-mix(in srgb, var(--ch4) 40%, #fff)" fill-opacity=".3" stroke="var(--ch4)" stroke-opacity=".85" stroke-width=".16"/><ellipse cx="-.38" cy="-.42" rx=".24" ry=".15" fill="#fff" opacity=".85"/></g>`).join("")),
  pennyPlant: () => at(40, `<g class="zstem"><path class="zp3ds" d="M173 141Q171 127 173 112" stroke-width="2.6" fill="none" stroke-linecap="round"/><path class="zp3" d="M172 130q-10-7-14-1q6 6 14 1z"/><path class="zp3" d="M173 124q10-7 14-1q-6 6-14 1z"/><g class="zhead"><g class="zpet">${[0, 72, 144, 216, 288].map(a => `<ellipse cx="173" cy="100" rx="3.8" ry="5.6" transform="rotate(${a} 173 106)" style="fill:var(--ch5)"/>`).join("")}<circle cx="173" cy="106" r="3.6" style="fill:var(--ch6)"/></g></g></g>
<g class="zdrops">${[0, 1, 2, 3].map(() => `<circle r="1.7" opacity="0" style="fill:var(--ch4)"/>`).join("")}</g><path d="M160 141h26l-3.5 17h-19z" style="fill:var(--ch2)"/><rect x="157" y="136" width="32" height="7" rx="3" style="fill:color-mix(in srgb, var(--ch2) 78%, #3a1a08)"/>
${pennyRig({ inR: `<g class="zcan"><rect x="116" y="134" width="27" height="22" rx="5" style="fill:var(--ch4)"/><path d="M120 134q9-15 19 0" fill="none" stroke="var(--ch4)" stroke-width="4"/><path d="M140 142L172 122l3 5-30 20z" style="fill:var(--ch4)"/><circle class="zspt" cx="174" cy="124" r=".5" opacity="0"/></g>` })}`),
  fox: () => at(40, `<g transform="translate(150 36)"><rect x="18" y="38" width="4" height="22" fill="#9BA3B4"/><rect width="44" height="38" rx="6" class="zw"/><rect class="zb1" x="8" y="10" width="7" height="22" rx="2" style="fill:var(--ch4)"/><rect class="zb2" x="19" y="16" width="7" height="16" rx="2" style="fill:var(--ch5)"/><rect class="zb3" x="30" y="6" width="7" height="26" rx="2" style="fill:var(--ch1)"/></g>
${pal("fox", { inR: `<g transform="${UN}"><path d="M145 136L162 72" stroke="#7a4a2a" stroke-width="4" stroke-linecap="round"/></g>`, on: `<g class="zspec"><circle cx="41" cy="76" r="14" fill="#fff" fill-opacity=".12" stroke="${INK}" stroke-width="3.2"/><circle cx="79" cy="76" r="14" fill="#fff" fill-opacity=".12" stroke="${INK}" stroke-width="3.2"/><path d="M55 74q5-4 10 0" stroke="${INK}" stroke-width="3" fill="none"/><path class="zglint" opacity="0" d="M33 74l11-9M71 74l11-9" stroke="#fff" stroke-width="3" stroke-linecap="round"/></g>` })}`),
  redpanda: () => at(42, pal("redpanda", { top: `<g transform="${UN}"><g class="zstack"><g transform="translate(0 28)"><rect x="78" y="30" width="44" height="11" rx="3" style="fill:var(--ch4)"/><rect x="82" y="20" width="38" height="10" rx="3" style="fill:var(--ch5)"/><rect x="80" y="10" width="40" height="10" rx="3" style="fill:var(--ch3)"/><path d="M84 13h30M86 23h28M82 33h34" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/></g></g></g>` })),
  frog: () => at(42, `${pal("frog")}
<g class="zfly" opacity="0">${wings}<circle r="4" fill="${INK}"/></g>`),
  // the panda eats its bamboo like corn on the cob: it slides through her paws and is gone past her mouth (the clip)
  panda: () => { const cp = id(); return at(42, pal("panda", { noArms: true, body: `<g transform="${UN}"><clipPath id="${cp}"><rect x="95" y="96" width="112" height="56"/></clipPath><g class="zcorn"><g clip-path="url(#${cp})"><g class="zslide"><g class="zleaf"><path d="M148 124q18-16 32-8q-14 12-32 8z" style="fill:var(--ch3)"/></g><g class="zleaf"><path d="M148 128q20 2 28 14q-18 2-28-14z" class="zp3d"/></g><rect x="88" y="121" width="62" height="10" rx="5" class="zp3"/><path d="M112 121v10M136 121v10" class="zp3ds" stroke-width="2.5"/></g></g></g><g class="zpaws"><g class="zpaw"><ellipse class="zk" cx="106" cy="128" rx="9" ry="10"/></g><g class="zpaw"><ellipse class="zk" cx="134" cy="128" rx="9" ry="10"/></g></g></g>` })
    + `<g class="zmound"><ellipse cx="158" cy="160" rx="13" ry="3.6" fill="#8a6a46" opacity=".55"/><path d="M149 160q9-6 18 0z" fill="#8a6a46" opacity=".8"/></g><g transform="translate(158 157)">${[[-14, -20], [-7, -28], [4, -30], [12, -22], [-18, -10], [18, -12]].map(([x, y]) => `<circle class="zcrumb" data-v="${x},${y}" r="2.2" fill="#8a6a46" opacity="0"/>`).join("")}</g><g class="zzz" opacity="0"><path d="M0 0h7l-7 8h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><path d="M0 0h7l-7 8h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></g>`); },
  // the penguin fishes at a hole in the ice: rod in its flipper, the line to a bobber; the fish flies out into its beak
  penguin: () => at(40, `<ellipse cx="128" cy="154" rx="78" ry="8" style="fill:color-mix(in srgb, var(--ch4) 22%, #fff)" opacity=".35"/><ellipse cx="170" cy="154" rx="21" ry="6.5" class="zw"/><ellipse cx="170" cy="154" rx="15" ry="4.2" style="fill:color-mix(in srgb, var(--ch4) 55%, #0d1f40)"/><path class="zline" fill="none" stroke="#C7CCE0" stroke-width="1.2"/><g class="zbob"><circle r="3.4" style="fill:var(--ch5)"/><path d="M-3.4 0a3.4 3.4 0 0 1 6.8 0z" fill="#fff"/></g>
${pal("penguin", { top: `<g class="zhat"><path d="M28 50Q26 17 60 16Q94 17 92 50Q60 62 28 50z" style="fill:var(--ch5)"/><path d="M44 50V28M60 52V21M76 50V28" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/><path d="M25.5 46Q60 60 94.5 46L95 55Q60 70 25 55z" fill="#fff"/><g class="zpom"><circle cx="60" cy="12" r="7.5" fill="#fff"/></g></g>`, inR: `<path d="M100 108L140 50" stroke="#8a6a46" stroke-width="2.6" stroke-linecap="round"/><circle class="ztip" cx="140" cy="50" r=".5" opacity="0"/>` })}
<g class="zfish" opacity="0"><path d="M-9 0q9-7 16 0q-7 7-16 0z" style="fill:var(--ch2)"/><path d="M-8 0l-6-5v10z" style="fill:var(--ch2)"/><circle cx="3" cy="-1" r="1.2" fill="${INK}"/></g>`),
  cat: () => at(42, `<g transform="translate(40 150)"><g class="zyarn"><circle r="14" class="zp5"/><path d="M-10-6q10 6 20-2M-12 4q12 6 22-4M-4-13q4 12 0 26" stroke="#fff" stroke-opacity=".6" stroke-width="2" fill="none"/></g></g>
${pal("cat", { back: `<path class="zb" d="M78 110C98 124 116 124 121 108C124 97 119 85 125 77C129 71 138 72 137 80C135 88 131 97 132 108C133 127 110 135 80 125Z"/><path class="zs" d="M125 77C129 71 138 72 137 80C136.5 82 136 84 135.5 85.5C132 83 127 82 123.6 83.5C123.8 81 124.2 79 125 77z"/>` })}`),
  pig: () => at(42, pal("pig", { inR: `<g transform="${UN}"><g class="zballoon"><path d="M145 136q-4-40 13-74" stroke="#C7CCE0" stroke-width="1.6" fill="none"/><ellipse cx="160" cy="38" rx="20" ry="24" style="fill:var(--ch4)"/><ellipse cx="153" cy="28" rx="5" ry="8" fill="#fff" opacity=".35"/><path d="M157 61l3 4 3-4z" style="fill:var(--ch4)"/></g></g>` })),
  // the hippo stands in a puddle: a little ripple and drops each time it stomps, a big splash when it jumps
  hippo: () => at(40, `<ellipse cx="98" cy="153" rx="52" ry="9" style="fill:color-mix(in srgb, var(--ch4) 45%, #fff)"/><ellipse cx="98" cy="153.5" rx="43" ry="6.5" style="fill:color-mix(in srgb, var(--ch4) 62%, #fff)"/><ellipse class="zrip" cx="98" cy="153" rx="30" ry="5.5" fill="none" stroke="#fff" stroke-width="1.6" opacity="0"/>
<g transform="translate(98 150)">${[[-34, -26], [-26, -36], [-44, -18], [28, -38], [36, -30], [46, -20], [-52, -12], [52, -12]].map(([x, y]) => `<circle class="zdrop" data-v="${x},${y}" r="2.6" opacity="0" style="fill:color-mix(in srgb, var(--ch4) 70%, #fff)"/>`).join("")}</g>${pal("hippo")}`),
  // the parrot whistles a tune: notes float up from its beak
  parrot: () => at(40, `${pal("parrot", { onR: `<g class="zckr" transform="translate(97 108) scale(1.3) rotate(14) translate(-97 -108)"><rect class="zck1" x="89.5" y="102.5" width="7.5" height="11" rx="2.2" style="fill:var(--ch6)"/><rect class="zck2" x="96.5" y="102.5" width="7.5" height="11" rx="2.2" style="fill:var(--ch6)"/><g fill="#fff" opacity=".55"><circle class="zck1" cx="93" cy="106" r="1"/><circle class="zck1" cx="93" cy="110" r="1"/><circle class="zck2" cx="100.5" cy="106" r="1"/><circle class="zck2" cx="100.5" cy="110" r="1"/></g></g>` })}<g transform="translate(104 126)">${[[-6, -4], [4, -6], [-2, -8], [8, -3], [-9, -6]].map(([x, y]) => `<rect class="zcb" data-v="${x},${y}" x="-1.4" y="-1.4" width="2.8" height="2.8" rx=".6" opacity="0" style="fill:var(--ch6)"/>`).join("")}</g><g transform="translate(106 112)">${[[0, 4], [9, 6], [-4, 1]].map(([x, c], i) => `<g class="znote" data-v="${x},${i}" opacity="0"><path d="M2.4 0V-11l5-1.6" fill="none" stroke-width="2" stroke-linecap="round" style="stroke:var(--ch${c})"/><ellipse cx="0" cy="0" rx="3.2" ry="2.5" transform="rotate(-20)" style="fill:var(--ch${c})"/></g>`).join("")}</g>`),
  chick: () => at(40, `${pal("chick", { on: `<path d="M64 84l10-3v10l-10-3z" fill="#fff"/><g class="zcoil"><circle cx="79" cy="86" r="6.5" style="fill:var(--ch5)"/><circle cx="79" cy="86" r="3" fill="none" stroke="#fff" stroke-width="2" stroke-opacity=".7"/></g><g class="ztube" opacity="0"><rect x="73" y="81" width="40" height="10" rx="3" style="fill:var(--ch5)"/><path d="M81 81v10M91 81v10M101 81v10" stroke="#fff" stroke-width="3" stroke-opacity=".7"/><path d="M111 79l8-4v22l-8-4z" style="fill:var(--ch5)"/></g>` })}
<g transform="translate(150 114)">${[[22, -46, 200, 1], [40, -26, -160, 4], [34, -56, 120, 2], [10, -50, -220, 3], [46, -42, 260, 6], [26, -18, -90, 1], [16, -34, 140, 4], [38, -52, -60, 5]].map(([x, y, r, c]) => `<rect class="zcf" opacity="0" data-v="${x},${y},${r}" x="-3" y="-2" width="6" height="4" rx="1" style="fill:var(--ch${c})"/>`).join("")}</g>`),
  bear: () => at(44, `<g transform="translate(160 140)"><ellipse cx="0" cy="2" rx="18" ry="15" class="zp2"/><path d="M12-5a18 15 0 0 1-2 20a18 15 0 0 1-11 1a22 15 0 0 0 13-21z" class="zp2d"/><rect x="-12" y="-16" width="24" height="7" rx="3.5" class="zp2d"/><path d="M-11-9h22q-1 5-5 5q-2 6-4 0q-3 4-5-1q-3 3-5-1q-3 0-3-3z" style="fill:var(--ch6)"/><ellipse cx="-8" cy="1" rx="2.8" ry="5.5" fill="#fff" opacity=".35"/></g>
${pal("bear", { inR: `<ellipse class="zhoney" opacity="0" cx="110" cy="110" rx="4.5" ry="3.6" style="fill:var(--ch6)"/>`, on: `<path class="ztng" opacity="0" d="M56.2 92v3.2a3.8 3.8 0 0 0 7.6 0V92z" fill="#FF7A9C" stroke="${INK}" stroke-width="1.5" stroke-linejoin="round"/>` })}
<g class="zpuff">${[[-14, 6], [-6, 12], [4, 13], [13, 7], [-10, -2], [10, -1]].map(([x, y]) => `<circle data-v="${x},${y}" r="3" fill="#DCE8FF" stroke="#fff" stroke-width="1.2" opacity="0"/>`).join("")}</g><g class="zbee" opacity="0"><ellipse rx="6" ry="4.6" fill="#F7C948"/><path d="M-1.5-4.4v8.8M2.2-4v8" stroke="${INK}" stroke-width="1.8"/><ellipse class="zwing" cx="-1" cy="-6.5" rx="3.6" ry="2.6" fill="#fff" opacity=".9"/><circle cx="4.6" cy="-1" r="1" fill="${INK}"/></g>`),
  // a little tree beside her with two leaves at the top; she jumps, picks one by hand and eats it from her hand
  giraffe: () => at(40, `<g class="ztree"><path d="M180 160Q172 124 176 100Q180 76 155 57" stroke="#8a6a46" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="M175 112q8-4 12-12" stroke="#8a6a46" stroke-width="3" fill="none" stroke-linecap="round"/><g class="zleaf"><path d="M157 57q2-16 17-19q-1 15-17 19z" class="zp3d"/></g><g class="znib"><path d="M153 58Q143 67 149 80Q159 70 153 58z" style="fill:var(--ch3)"/><path d="M153 60Q149 68 150 76" stroke="#fff" stroke-opacity=".45" stroke-width="1.3" fill="none"/></g></g>${pal("giraffe", { inR: `<g class="zhleaf" opacity="0" transform="translate(108.7 107.5) rotate(-24)"><g class="zhl"><path d="M0 0Q-6.5 7 0 16Q6.5 7 0 0z" style="fill:var(--ch3)"/><path d="M0 2V13" stroke="#fff" stroke-opacity=".45" stroke-width="1.3"/></g></g>` })}`),
};

// ---------- the pose engine ----------
const EASE = {
  l: p => p, io: p => p < .5 ? 4 * p * p * p : 1 - (2 - 2 * p) ** 3 / 2, o: p => 1 - (1 - p) ** 2, i: p => p * p, o3: p => 1 - (1 - p) ** 3,
  b: p => 1 + 2.9 * (p - 1) ** 3 + 1.9 * (p - 1) ** 2, // overshoot, then settle
};
function val(k, t) {
  if (t <= k[0][0]) return k[0][1];
  for (let i = 1; i < k.length; i++) {
    const b = k[i];
    if (t <= b[0]) { const a = k[i - 1], d = b[0] - a[0]; return d <= 0 ? b[1] : a[1] + (b[1] - a[1]) * EASE[b[2]]((t - a[0]) / d); }
  }
  return k[k.length - 1][1];
}
// A timeline: fn writes it with to(start, length, {channel: value}, ease) and the helpers below. Every channel rests at
// 0 and comes back to where it started by the end, so the loop has no seam.
function S(dur, fn) {
  const C = {}, ch = n => C[n] || (C[n] = [[0, 0, "l"]]), cur = n => { const k = ch(n); return k[k.length - 1][1]; };
  const to = (t, d, o, e = "io") => { for (const n in o) { const k = ch(n), l = k[k.length - 1]; if (t > l[0] + 1e-9) k.push([t, l[1], "l"]); k.push([t + d, o[n], e]); } };
  // a hop: crouch, take-off stretch, an arc (fast up, hang, fall), landing squash, a small rebound
  const hop = (t, h = 14, air = .44, dx = 0) => {
    to(t - .2, .2, { hs: .14 }); to(t, .07, { hs: -.13 }, "o"); to(t + .07, air * .5 - .07, { hs: 0 });
    to(t, air * .5, { hy: -h }, "o"); to(t + air * .5, air * .5, { hy: 0 }, "i");
    to(t + air - .07, .07, { hs: -.06 }, "l"); to(t + air, .05, { hs: .17 }, "o"); to(t + air + .05, .14, { hs: -.04 }); to(t + air + .19, .16, { hs: 0 });
    if (dx) to(t, air, { x: cur("x") + dx }, "l");
  };
  // a walk: n steps, each foot lifts in turn, the body bobs and rocks, the arms swing, it leans into the way it goes
  const walk = (t, d, dx, n, rock = 2.5) => {
    const st = d / n, dir = Math.sign(dx);
    to(t, d, { x: cur("x") + dx }); to(t, .15, { wl: 3 * dir }); to(t + d - .15, .15, { wl: 0 });
    for (let j = 0; j < n; j++) {
      const a = t + j * st;
      to(a, st / 2, { [j % 2 ? "fr" : "fl"]: 4, wb: -2.2, as: j % 2 ? -14 : 14, wr: j % 2 ? -rock : rock }, "o");
      to(a + st / 2, st / 2, { [j % 2 ? "fr" : "fl"]: 0, wb: 0 }, "i");
    }
    to(t + d, .15, { as: 0, wr: 0 });
  };
  const blink = t => { to(t, .06, { bk: 1 }, "i"); to(t + .06, .12, { bk: 0 }, "o"); };
  // swing a channel round where it is: wave, shake, shiver
  const osc = (n, t, d, amp, c = 2) => { const base = cur(n), st = d / (2 * c + 1); for (let j = 0; j < 2 * c; j++) to(t + j * st, st, { [n]: base + (j % 2 ? -amp : amp) }); to(t + 2 * c * st, st, { [n]: base }); };
  fn({ to, hop, walk, blink, osc, cur });
  for (const n in C) {
    const k = C[n].map((x, i) => [...x, i]).sort((a, b) => a[0] - b[0] || a[3] - b[3]).map(x => x.slice(0, 3)), f0 = k[0][1], l = k[k.length - 1];
    if (l[0] < dur) k.push([dur, f0, Math.abs(l[1] - f0) > 1e-6 ? "io" : "l"]);
    C[n] = k;
  }
  const v = (n, t) => C[n] ? val(C[n], t) : 0;
  return { dur, c: C, br: dur / Math.max(1, Math.round(dur / 2.4)), tw: dur / Math.max(1, Math.round(dur / 1.6)), d: { X: t => v("x", t), Y: t => v("y", t) + v("hy", t) + v("wb", t), L: t => v("lean", t) + v("wl", t) } };
}
// Follow-through: how far a loose part (ear, tail, balloon) hangs behind a drive (where the body is, or its lean), as a
// damped spring of about 2 Hz. Worked out from the timeline, so it needs no memory between frames.
const KER = (() => { const w = [], om = 2 * Math.PI * 2.1, z = .3, od = om * Math.sqrt(1 - z * z); let s = 0; for (let i = 0; i < 30; i++) { const tau = (i + .5) / 30, g = Math.exp(-z * om * tau) * Math.sin(od * tau); w.push([tau, g]); s += g; } return w.map(([tau, g]) => [tau, g / s]); })();
function fol(A, D, t) { const d = A.d[D]; let s = 0; for (const [tau, w] of KER) s += w * d(((t - tau) % A.dur + A.dur) % A.dur); return d(t) - s; }
const cl = (x, a, b) => Math.min(b, Math.max(a, x)), f = n => Math.round(n * 100) / 100, R2 = Math.PI / 180;
const tr = (el, s) => el && el.setAttribute("transform", s), op = (el, x) => el && el.setAttribute("opacity", f(cl(x, 0, 1)));

function refs(svg) {
  if (svg._zr) return svg._zr;
  const q = s => svg.querySelector(s), qa = s => [...svg.querySelectorAll(s)];
  return (svg._zr = {
    root: q(".zjump"), rig: q(".zrig"), tl: q(".ztl"), ew: qa(".zew"), ear: q(".zear"), er: qa(".zer").map(e => ({ e, u: +e.dataset.u })), rb: qa(".zrb").map(e => ({ e, x: +e.dataset.x })), bel: q(".zbel"), fc: qa(".zfc"), nz: q(".znz"), bod: q(".zbod"),
    eyes: qa(".zx").map(x => ({ g: x, o: x.querySelector(".zeo"), p: x.querySelector(".zpu"), h: x.querySelector(".zeh") })),
    aw: qa(".zaw"), arm: qa(".zarm"), ft: qa(".zft"), mth: qa(".zmth").map(e => ({ e, x: +e.dataset.x, c: e.dataset.c.split(",").map(Number), o: e.dataset.o.split(",").map(Number) })), mw: qa(".zmw"), bl: q(".zbl"), g: q(".zg"), q, qa,
  });
}
function pose(svg, A, t) {
  const R = refs(svg), G = A.g, v = n => A.c[n] ? val(A.c[n], t) : 0, D = A.dur;
  // a channel eased over the last w seconds, so an instant switch (happy eyes, blush, mouth, lids) becomes a quick blend
  const sm = (n, w) => { const k = A.c[n]; if (!k) return 0; let s = 0; for (let i = 0; i < 5; i++) s += val(k, ((t - w * i / 4) % D + D) % D); return s / 5; };
  const k = G.k, cx = G.cx, Rr = G.R;
  const X = v("x"), Y = v("y") + v("hy") + v("wb"), fX = fol(A, "X", t), fY = fol(A, "Y", t), fL = fol(A, "L", t);
  const lean = v("lean") + v("wl"), roll = v("roll") + v("wr"), sq = cl(v("sq") + v("hs") + .014 * Math.sin(2 * Math.PI * t / A.br), -.3, .3);
  const yaw = v("yaw") * R2, sy = Math.sin(yaw), cy = Math.cos(yaw), sp = Math.sin(v("pitch") * R2);
  const tip = v("tip"), spn = v("spn"), sc0 = Math.cos(spn * R2), sx = (sc0 < 0 ? -1 : 1) * (.62 + .38 * Math.abs(sc0));
  tr(R.root, `translate(${f(X / k)} ${f(Y / k)})` + (tip || spn ? ` translate(${cx} ${G.cy}) scale(${f(sx)} 1) rotate(${f(tip)}) translate(${-cx} ${-G.cy})` : ""));
  tr(R.rig, `rotate(${f(roll)} ${cx} ${G.cy}) translate(${cx} ${G.fy}) rotate(${f(lean)}) scale(${f(1 + sq)} ${f(1 - sq)}) translate(${-cx} ${-G.fy})`);
  // 2.5D: the face rides round the ball; past ~90° it is round the back
  const dxF = Rr * sy * .9, dyF = -Rr * sp * .75, faceOn = cl((cy + .12) * 6, 0, 1);
  for (const e of R.fc) { tr(e, `translate(${f(dxF)} ${f(dyF)})`); op(e, faceOn); }
  tr(R.nz, `translate(${f(Rr * sy * .1)} ${f(dyF * .12)})`);
  if (R.bel) { tr(R.bel, `translate(${f(cx + Rr * sy * .75)} ${f(G.by + dyF * .3)}) scale(${f(Math.max(.05, cy) ** .6)} 1) translate(${-cx} ${-G.by})`); op(R.bel, cl((cy + .05) * 6, 0, 1)); }
  tr(R.bod, `translate(${f(Rr * sy * .75)} 0)`); op(R.bod, faceOn);
  for (const e of R.ew) tr(e, `translate(${f(Rr * sy * .5)} ${f(-dyF * .3)})`);
  for (const { e, u } of R.er) {
    // each ear sits on a ring of its own radius round the head's upright axis: in profile both meet over the middle,
    // from behind they swap sides (and are seen mirrored, so each still leans outwards), and never stand further out
    // than at rest, so an ear can't come off the head
    const nx = u * cy, sc = (cy < 0 ? -1 : 1) * (.15 + .85 * Math.abs(cy)), ex = cx + u;
    tr(e, `translate(${f(cx + nx - Rr * sy * .5)} 0) scale(${f(sc)} 1) translate(${-ex} 0)`);
  }
  // cheeks and blush ride round the ball like the eyes (the far one thins, round the back they hide)
  for (const { e, x } of R.rb) {
    const u = x - cx, th0 = Math.asin(cl(u / Rr, -1, 1)), th = th0 + yaw, sc = Math.cos(th) / Math.cos(th0);
    op(e, sc > .03 ? 1 : 0); tr(e, `translate(${f(x + Rr * Math.sin(th) - u - dxF)} 0) scale(${f(Math.max(.03, sc))} 1) translate(${-x} 0)`);
  }
  tr(R.ear, `rotate(${f(cl(-fX * .8 - fL * .9, -24, 24) + v("ear"))} ${cx} ${G.ey}) translate(0 ${f(cl(-fY * .3, -5, 5))})`);
  tr(R.tl, `translate(${f(-Rr * sy * .3)} 0) rotate(${f(v("tail") + 7 * Math.sin(2 * Math.PI * t / A.tw) - fX * 1.6 - fL * 1.1 + fY * .6)} ${G.tp[0]} ${G.tp[1]})`);
  // eyes: each turns on its own spot of the ball (the far one thins), lids, wide, happy, and the pupils look
  const hap = cl(sm("hap", .16), 0, 1), lid = cl(Math.max(sm("lid", .08) + v("bk"), Math.min(1, hap * 2)), 0, 1), ws = 1 + .18 * v("wide"), dz = v("dz"), trk = cl(v("trk"), 0, 1), tg = trk && A.tgt ? A.tgt(v, t) : null;
  R.eyes.forEach((e, i) => {
    const [ex, ey] = G.eyes[i], u = ex - cx, th0 = Math.asin(cl(u / Rr, -1, 1)), th = th0 + yaw, sc = Math.cos(th) / Math.cos(th0), rel = Rr * Math.sin(th) - u - dxF;
    op(e.g, sc > .03 ? 1 : 0);
    tr(e.g, `translate(${f(ex + rel)} ${ey}) scale(${f(Math.max(.03, sc) * ws)} ${f(ws)}) translate(${-ex} ${-ey})`);
    tr(e.o, `translate(0 ${ey}) scale(1 ${f(1 - lid * .92)}) translate(0 ${-ey})`); op(e.o, hap < .5 ? 1 : 0); op(e.h, hap < .5 ? 0 : 1); tr(e.h, `translate(0 ${ey + 3}) scale(1 ${f(.25 + .75 * cl(hap * 2 - 1, 0, 1))}) translate(0 ${-ey - 3})`);
    let lx = v("lx") + 2.8 * Math.cos(t * 10) * dz + sy * 2, ly = v("ly") + 2.8 * Math.sin(t * 10) * dz;
    if (tg) { const px = G.ox + k * (ex + dxF + rel) + X, py = G.oy + k * (ey + dyF) + Y, dx = tg[0] - px, dy = tg[1] - py, n = Math.hypot(dx, dy) || 1; lx += (dx / n * 3.6 - lx) * trk; ly += (dy / n * 3.6 - ly) * trk; }
    tr(e.p, `translate(${f(cl(lx, -4.5, 4.5) * Rr / 45)} ${f(cl(ly, -4.5, 4.5) * Rr / 45)})`);
  });
  const mo = cl(sm("mo", .1), 0, 1);
  for (const m of R.mth) m.e.setAttribute("d", mPath(m.x, m.c.map((a, i) => a + (m.o[i] - a) * mo)));
  for (const e of R.mw) op(e, 1 - mo * 2.5); // Penny's teeth go as her mouth rounds to "oh"
  op(R.bl, sm("bl", .3));
  // arms: they go round the ball too, reach in (rl/rr) towards the face, swing when walking, and lag behind a hop
  R.aw.forEach((e, i) => {
    const [ax, ay] = G.sh[i], u = ax - cx, th0 = Math.asin(cl(u / Rr * .98, -1, 1)), dx = (Rr * Math.sin(th0 + yaw) - u) * .75, reach = v(i ? "rr" : "rl");
    const raise = v(i ? "ar" : "al") + (i ? -1 : 1) * v("as") + cl(fY * 1.5, -20, 20);
    tr(e, `translate(${f(dx + reach * (i ? -18 : 18))} ${f(-reach * 16 + dyF * .2)})`);
    tr(R.arm[i], `rotate(${f(i ? -raise : raise)} ${ax} ${ay})`);
  });
  // feet: round the ball's bottom; the standing foot stays planted through the walk's bob
  R.ft.forEach((e, i) => {
    const u = G.ft[i] - cx, z = Rr * .2, d = -u * sy + z * cy, back = d < -2;
    tr(e, `translate(${f(u * cy + z * sy - u)} ${f((-v(i ? "fr" : "fl") - v("wb")) / k)})`);
    if (e._bk !== back) { e._bk = back; back ? R.root.insertBefore(e, R.rig) : R.root.appendChild(e); }
  });
  const gs = cl(1 + Y / 70, .45, 1.05);
  tr(R.g, `translate(${f(100 + X)} 166) scale(${f(gs)} 1) translate(-100 -166)`); op(R.g, .35 + .65 * gs);
  A.fx?.(R, v, t, { X, Y, fX, fY, fL, dxF, dyF, sy, sq });
}

// ---------- the acting: one short story each (seconds) ----------
const rot = (el, a, x, y) => tr(el, `rotate(${f(a)} ${x} ${y})`);
// a point of one part (in its own units) in another part's units, wherever the rig has moved them
const ptIn = (el, x, y, to) => { const M = to?.getCTM?.(), N = el?.getCTM?.(); if (!M || !N) return [x, y]; const p = new DOMPoint(x, y).matrixTransform(M.inverse().multiply(N)); return [p.x, p.y]; };
// a smooth path through points (Catmull-Rom), p 0..1 along it
const crm = (P, p) => {
  const n = P.length - 1, s = cl(p, 0, 1) * n, i = Math.min(n - 1, Math.floor(s)), u = s - i, a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(n, i + 2)];
  return [0, 1].map(k => .5 * (2 * b[k] + (c[k] - a[k]) * u + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * u * u + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * u * u * u));
};
// the penguin's fish: out of the hole, an arc, into its beak
const fishAt = p => [170 - 72 * p, 151 - 33 * p - 62 * Math.sin(Math.PI * p)];
// Penny's paper plane: out of her paw, round the scene in a loop, back to her paws
const PLANE = [[122, 112], [156, 92], [176, 58], [150, 28], [100, 22], [54, 38], [36, 74], [60, 104], [96, 118], [124, 116]];
// Penny's bubbles: from the wand's ring (BS), each drifts its own way; the third ends on her nose, the big one goes up
const BS = [117, 95], BUB = [[40, -76, 6], [62, -48, 4.5], [-17, 9, 5], [24, -88, 0]];
const bubAt = (v, i) => { const q = Math.min(1, v("b" + i)); return [BS[0] + BUB[i][0] * q + (i === 2 ? 34 * Math.sin(Math.PI * q) : 3 * Math.sin(q * 8 + i)), BS[1] + BUB[i][1] * q - (i === 2 ? 14 * Math.sin(Math.PI * q) : 0)]; };
// Penny's building tower: blocks drop in on her right and stack up
const blkAt = (i, d) => [158, 160 - 13 * (i + .5) - 120 * (1 - d)];
const BLOW = [-64, -45, -27]; // the hammer's swing that lands on block 0, 1, 2
const pennyCap = (R, v) => tr(R.q(".zcap"), `translate(0 ${f(v("cy"))}) rotate(${f(v("cr"))} 100 32)`);
const ACT = {
  // Penny reads (her eyes run along the lines), turns a page with her paw, hears something (ears twitch, looks left,
  // right), thinks (paw on her chin), gets an idea: "oh!", a crouch and a jump with both arms up, her cap pops off and
  // lands back, a star; a happy little dance tapping her feet; then back to her book.
  penny: {
    ...S(8, ({ to, hop, blink, osc }) => {
      const read = (t0, n) => { for (let j = 0; j < n; j++) { const t = t0 + j * .45; to(t, .35, { lx: 3 }, "l"); to(t + .35, .1, { lx: -3 }, "o"); } };
      to(0, .5, { pitch: -9, ly: 3, roll: -2 }); read(.2, 2);
      to(1.1, .18, { ar: 28, rr: .25, lx: 0 }, "o"); to(1.28, .35, { pg: 1 }); to(1.3, .3, { ar: 0, rr: 0 }); to(1.63, 0, { pg: 0 });
      to(1.8, .08, { ear: -12 }, "o"); to(1.88, .25, { ear: 0 });
      to(1.9, .25, { yaw: -30, lx: -4, ly: 0, pitch: 0, roll: 0 }, "o"); blink(2.25);
      to(2.5, .3, { yaw: 28, lx: 4 });
      to(2.95, .4, { yaw: 0, lx: 1, ly: -4, pitch: 8, roll: 6, al: 55, rl: .55 });
      to(3.55, .1, { wide: 1, mo: 1, roll: 0, pitch: 0, ly: 0, lx: 0, rl: 0, al: 0 }, "o");
      hop(3.95, 20, .5); to(3.9, .18, { al: 130, ar: 130 }, "o"); to(4.45, .3, { al: 0, ar: 0 });
      to(3.95, .25, { cy: -30, cr: -18 }, "o"); to(4.2, .3, { cy: 0, cr: 0 }, "i"); to(4.5, .07, { cy: 2.5 }, "o"); to(4.57, .14, { cy: 0 });
      to(4.0, .25, { id: 1 }, "b");
      to(4.45, 0, { wide: 0, mo: 0, hap: 1, bl: 1 });
      osc("roll", 4.6, 1.1, 7, 2); osc("yaw", 4.6, 1.1, 20, 2);
      [0, 1, 2, 3].forEach(j => { const n = j % 2 ? "fr" : "fl"; to(4.62 + j * .26, .1, { [n]: 4 }, "o"); to(4.72 + j * .26, .12, { [n]: 0 }, "i"); });
      to(5.7, .3, { id: 0 }, "i"); to(5.9, 0, { hap: 0 }); to(5.9, .4, { bl: 0 });
      to(6.0, .5, { pitch: -9, ly: 3, roll: -2 }); read(6.4, 2); to(7.4, .5, { pitch: 0, ly: 0, roll: 0, lx: 0 });
    }),
    g: geo("penny"),
    fx(R, v, t) {
      tr(R.q(".zcap"), `translate(0 ${f(v("cy"))}) rotate(${f(v("cr"))} 100 32)`);
      const s = v("id"), st = R.q(".zidea"); tr(st, `scale(${f(Math.max(0, s))}) rotate(${f(-30 + s * 30 + 8 * Math.sin(t * 5))})`); op(st, s > .02 ? 1 : 0);
      const pg = v("pg"), p = R.q(".zpage"); tr(p, `scale(${f(1 - 2 * pg)} 1)`); op(p, pg < .97 ? 1 : 0);
    },
  },
  // Building the course: a block drops in beside Penny (her eyes catch it), she winds up her hammer and knocks it into
  // place, twice, sparks; three blocks make a little tower; she raises the hammer, proud; the tower clears, again.
  pennyBuild: {
    ...S(6.8, ({ to, hop, blink }) => {
      const block = (t, i) => {
        to(t, .45, { ["d" + i]: 1 }, "b"); to(t - .1, .2, { trk: 1, yaw: 16 }); to(t + .2, .08, { ear: -10 }, "o"); to(t + .28, .2, { ear: 0 });
        [0, .42].forEach(o => {
          const w = t + .5 + o;
          to(w, .2, { ar: 10, lean: -3, sq: .04, lid: .35 }, "o"); to(w + .2, .09, { ar: BLOW[i], lean: 4, sq: -.03 }, "i");
          to(w + .29, 0, { sb: i }); to(w + .29, .04, { sp: 1 }, "o"); to(w + .33, .14, { sp: 0 });
          to(w + .29, .05, { ["k" + i]: 1 }, "o"); to(w + .34, .12, { ["k" + i]: 0 });
        });
        to(t + 1.3, .3, { ar: 0, lean: 0, sq: 0, lid: 0 }); to(t + 1.3, .3, { trk: 0, yaw: 0 });
      };
      block(.2, 0); blink(1.8); block(1.9, 1); block(3.6, 2);
      to(5.25, 0, { hap: 1, bl: 1 }); to(5.2, .2, { ar: 16 }, "o"); hop(5.45, 10, .34); to(5.95, .3, { ar: 0 });
      to(5.9, .4, { fd: 1 }); to(6.3, 0, { d0: 0, d1: 0, d2: 0, fd: 0 });
      to(6.3, 0, { hap: 0 }); to(6.3, .3, { bl: 0 });
    }),
    g: geo("penny"),
    tgt(v) { for (let i = 2; i >= 0; i--) { const d = v("d" + i); if (d > 0) return blkAt(i, d); } return null; },
    fx(R, v) {
      pennyCap(R, v);
      R.qa(".zblk").forEach((e, i) => { const d = v("d" + i), k = v("k" + i), [x, y] = blkAt(i, d); tr(e, `translate(${f(x)} ${f(y + 6.5 * .18 * k)}) scale(${f(1 + .1 * k)} ${f(1 - .18 * k)})`); op(e, d > 0 ? 1 - v("fd") : 0); });
      const sp = v("sp"), sb = Math.round(v("sb")), [sx, sy] = blkAt(sb, 1);
      tr(R.q(".zspk"), `translate(${f(sx - 4)} ${f(sy - 9)}) scale(${f(.4 + .9 * sp)}) rotate(${f(sp * 40)})`); op(R.q(".zspk"), sp);
    },
  },
  // Lesson done: "oh!", a crouch, a spinning jump with both paws up (her cap flies), confetti; lands beaming, a happy
  // dance tapping her feet and waving, a second little jump with one paw pumped, a blink, again.
  pennyDone: {
    ...S(5, ({ to, hop, blink, osc }) => {
      to(.05, .12, { wide: 1, mo: 1 }, "o");
      to(.3, .2, { al: 130, ar: 130 }, "o"); hop(.55, 30, .7);
      to(.55, .3, { cy: -34, cr: -22 }, "o"); to(.85, .35, { cy: 0, cr: 0 }, "i"); to(1.2, .07, { cy: 2.5 }, "o"); to(1.27, .14, { cy: 0 });
      to(.95, 3.3, { cf: 1 }, "l"); to(4.25, 0, { cf: 0 });
      to(1.2, 0, { wide: 0, mo: 0, hap: 1, bl: 1 }); to(1.25, .3, { al: 0, ar: 0 });
      osc("roll", 1.45, 1.1, 7, 2); osc("yaw", 1.45, 1.1, 22, 2); osc("al", 1.45, 1.1, 25, 2);
      [0, 1, 2, 3].forEach(j => { const n = j % 2 ? "fr" : "fl"; to(1.47 + j * .27, .1, { [n]: 4 }, "o"); to(1.57 + j * .27, .12, { [n]: 0 }, "i"); });
      to(2.75, .15, { ar: 120 }, "o"); hop(2.95, 14, .4); to(3.4, .3, { ar: 0 }); to(2.95, .2, { mo: 1 }, "o"); to(3.4, .2, { mo: 0 });
      to(3.75, .5, { roll: 4, lean: 3 }); to(4.25, .5, { roll: 0, lean: 0 });
      to(4.5, 0, { hap: 0 }); to(4.5, .3, { bl: 0 }); blink(4.7);
    }),
    g: geo("penny"),
    fx(R, v) {
      pennyCap(R, v);
      const c = v("cf");
      R.qa(".zcf").forEach((e, i) => {
        // confetti rains from the top across the whole scene, as celebration screens do: each piece starts a little later,
        // sways side to side and flutters (it flips as it turns, so its width swings through zero)
        const h = n => { const x = Math.sin(i * 12.9898 + n * 78.233) * 43758.5453; return x - Math.floor(x); };
        const q = cl((c * 3.3 - h(1) * 1.1) / (1.9 + .5 * h(3)), 0, 1), x0 = 8 + h(2) * 184, x = x0 + 9 * Math.sin(q * 7 + i), y = -10 + 196 * q;
        tr(e, `translate(${f(x)} ${f(y)}) rotate(${f(i * 53 + q * (i % 2 ? 260 : -260))}) scale(${f(Math.cos(q * 16 + i))} 1)`); op(e, q > 0 && q < 1 ? cl((1 - q) * 6, 0, 1) : 0);
      });
    },
  },
  // Penny throws a paper plane: looks it over, breathes on it, aims, throws; it loops round the scene (her eyes follow
  // it, "wow"), comes back and she jumps to catch it; proud dance; smooths its wings.
  pennyPlane: {
    ...S(8, ({ to, hop, osc, blink }) => {
      to(0, .4, { pitch: -8, ly: 3, lx: 3, ar: 18 }); to(.55, .15, { mo: .45 }); to(.8, .2, { mo: 0 });
      to(1.0, .35, { ar: -28, lean: -5, sq: .05, pitch: 6, ly: -3, lx: 4 });
      to(1.4, .12, { ar: 125, lean: 6, sq: -.04 }, "o"); to(1.52, 0, { fly: 1 }); to(1.52, 2.5, { pp: 1 }, "io"); to(1.45, .2, { trk: 1 });
      to(1.6, .4, { ar: 0, lean: 0, sq: 0, pitch: 0, ly: 0, lx: 0 });
      to(2.0, .5, { yaw: 18 }); to(2.7, .6, { yaw: -22 }); to(3.4, .4, { yaw: 0 });
      to(2.4, .2, { wide: 1, mo: .55 }); to(3.1, .3, { wide: 0, mo: 0 });
      to(3.72, .2, { ar: 70, al: 15 }, "o"); hop(3.82, 8, .3);
      to(4.02, 0, { fly: 0, pp: 0 }); to(3.95, .2, { trk: 0 }); to(4.05, .3, { ar: 18, al: 0 });
      to(4.2, 0, { hap: 1, bl: 1 }); osc("roll", 4.3, 1.04, 6, 2); osc("yaw", 4.3, 1.04, 18, 2);
      { const T = 4.3; [0, 1, 2, 3].forEach(j => { const n = j % 2 ? "fr" : "fl"; to(T + j * .26, .1, { [n]: 4 }, "o"); to(T + .1 + j * .26, .12, { [n]: 0 }, "i"); }); }
      to(5.5, 0, { hap: 0 }); to(5.5, .4, { bl: 0 });
      to(5.8, .4, { pitch: -8, ly: 3, al: 25, rl: .35 }); osc("al", 6.2, .9, 8, 2); blink(6.6);
      to(7.3, .55, { pitch: 0, ly: 0, al: 0, rl: 0, ar: 0 });
    }),
    g: geo("penny"),
    tgt(v) { return v("fly") > .5 ? crm(PLANE, v("pp")) : null; },
    fx(R, v) {
      pennyCap(R, v);
      const fly = v("fly") > .5, pl = R.q(".zplane"); op(R.q(".zhp"), fly ? 0 : 1); op(pl, fly ? 1 : 0);
      if (fly) {
        const p = v("pp"), [x, y] = crm(PLANE, p), [x0, y0] = crm(PLANE, Math.max(0, p - .01)), [x2, y2] = crm(PLANE, Math.min(1, p + .01)), a = Math.atan2(y2 - y0, x2 - x0);
        tr(pl, `translate(${f(x)} ${f(y)}) rotate(${f(a / R2)}) scale(1 ${Math.cos(a) < 0 ? -1 : 1})`);
      }
    },
  },
  // Penny blows bubbles: wand to her mouth, three little ones drift off (one floats back and pops on her nose: eyes
  // shut, a twitch, the giggles), then one long blow, a big bubble grows, floats up, she watches it go… pop.
  pennyBubbles: {
    ...S(8, ({ to, osc, blink }) => {
      to(.2, .35, { ar: 30, rr: .45, pitch: -3 });
      to(.6, .15, { mo: .75, sq: -.04 }); to(1.45, .2, { mo: 0, sq: 0 });
      to(.7, 2.0, { b0: 1 }, "l"); to(2.7, .12, { b0: 1.15 }); to(2.82, 0, { b0: 0 });
      to(.95, 2.3, { b1: 1 }, "l"); to(3.25, .12, { b1: 1.15 }); to(3.37, 0, { b1: 0 });
      to(1.2, 2.6, { b2: 1 }); to(3.8, .1, { b2: 1.15 }); to(3.9, 0, { b2: 0 });
      to(1.6, .35, { ar: 0, rr: 0, pitch: 0 }); to(1.6, .25, { trk: 1 }); to(2.4, .3, { wide: .6 }); to(3.4, .3, { wide: 0 });
      to(3.8, .06, { sq: .1, lid: 1, trk: 0 }, "o"); to(3.86, .3, { sq: 0, lid: 0 }); to(3.86, .1, { ear: -14 }, "o"); to(3.96, .2, { ear: 0 });
      to(4.05, 0, { hap: 1, bl: 1 }); osc("roll", 4.1, .9, 6, 3); osc("sq", 4.1, .9, .04, 3); to(5.0, 0, { hap: 0 }); to(5.0, .4, { bl: 0 });
      to(5.0, .35, { ar: 30, rr: .45 }); to(5.3, .7, { mo: .9, sq: -.06, wide: .5 }); to(5.3, .7, { g3: 1 });
      to(6.0, .2, { mo: 0, sq: 0, wide: 0 }); to(6.0, 1.5, { b3: 1 }); to(7.5, .12, { b3: 1.15 }); to(7.62, 0, { b3: 0, g3: 0 });
      to(6.1, .35, { ar: 0, rr: 0 }); to(6.1, .25, { trk: 1 }); to(7.4, .25, { trk: 0 }); to(7.5, .08, { wide: 1 }, "o"); to(7.6, .3, { wide: 0 }); blink(7.8);
    }),
    g: geo("penny"),
    tgt(v) { return v("b3") > 0 || v("g3") > .01 ? bubAt(v, 3) : v("b2") > 0 ? bubAt(v, 2) : null; },
    fx(R, v) {
      pennyCap(R, v);
      R.qa(".zbub").forEach((e, i) => {
        const p = v("b" + i), [x, y] = bubAt(v, i), r = i === 3 ? 3 + 9 * v("g3") : BUB[i][2], pop = cl((p - 1) / .15, 0, 1);
        tr(e, `translate(${f(x)} ${f(y)}) scale(${f(r * (1 + pop * .6))})`); op(e, p > .001 || (i === 3 && v("g3") > .02) ? 1 - pop : 0);
      });
    },
  },
  // Penny and her flower: it droops; "oh no"; she steps over and waters it (humming, eyes half shut), it stands up and
  // blooms ("oh!", a hop), she smells it (eyes shut), happy dance; she steps back, and slowly it droops again.
  pennyPlant: {
    ...S(8, ({ to, hop, walk, osc, blink }) => {
      to(.1, .4, { yaw: 28, lx: 4, pitch: -6, ly: 2 }); to(.45, .2, { mo: .5, wide: .6 }); to(.85, .25, { mo: 0, wide: 0 });
      walk(.9, .5, 12, 2);
      to(1.45, .35, { ar: 22, tl: 30 }, "o"); to(1.75, .1, { pr: 1 }); osc("tl", 1.9, 1, 5, 2); to(1.8, .3, { lid: .45 }); osc("roll", 1.9, 1.05, 3, 2);
      to(2.2, 1.0, { up: 1 }, "b");
      to(2.95, .1, { pr: 0 }); to(3.0, .3, { ar: 0, tl: 0, lid: 0 });
      to(3.2, .5, { bm: 1 }, "b"); to(3.2, .12, { wide: 1, mo: 1 }, "o"); hop(3.5, 9, .34); to(3.75, .2, { wide: 0, mo: 0 });
      to(4.0, .4, { lean: 7, pitch: -4, lid: 1, ly: 2 }); osc("sq", 4.4, .5, .03, 2);
      to(4.95, 0, { hap: 1, bl: 1 }); to(4.95, .3, { lean: 0, pitch: 0, lid: 0, ly: 0 });
      osc("roll", 5.1, 1.0, 6, 2); { const T = 5.1; [0, 1, 2, 3].forEach(j => { const n = j % 2 ? "fr" : "fl"; to(T + j * .26, .1, { [n]: 4 }, "o"); to(T + .1 + j * .26, .12, { [n]: 0 }, "i"); }); }
      to(6.15, 0, { hap: 0 }); to(6.15, .4, { bl: 0 });
      to(6.2, .3, { yaw: -20, lx: -3 }); walk(6.3, .5, -12, 2); to(6.85, .3, { yaw: 0, lx: 0 });
      to(6.3, 1.5, { up: 0, bm: 0 });
      to(7.35, .3, { lx: 3, ly: 1 }); blink(7.5); to(7.75, .25, { lx: 0, ly: 0 });
    }),
    g: geo("penny"),
    fx(R, v, t) {
      pennyCap(R, v);
      tr(R.q(".zcan"), `rotate(${f(v("tl"))} 132 148)`);
      const up = v("up");
      rot(R.q(".zstem"), 50 * (1 - up) + 2 * Math.sin(t * 2.2), 173, 141); rot(R.q(".zhead"), 95 * (1 - up), 173, 112);
      tr(R.q(".zpet"), `translate(173 106) scale(${f(.3 + .7 * v("bm"))}) translate(-173 -106)`);
      const pr = v("pr"), dg = R.q(".zdrops"), [sx, sy] = ptIn(R.q(".zspt"), 174, 124, dg);
      [...dg.children].forEach((e, i) => { const p = (t * 2.4 + i / 4) % 1; e.setAttribute("cx", f(sx + (174 - sx) * p)); e.setAttribute("cy", f(sy + (142 - sy) * p * p)); op(e, pr * (p < .92 ? 1 : 0)); });
    },
  },
  // Fox: turns to his chart, squints, taps it twice (the bars grow), "aha!" with a jump, paces left and back thinking
  // it over, then pushes his glasses up (glint).
  fox: {
    ...S(8, ({ to, hop, walk, blink }) => {
      to(.2, .35, { yaw: 26, lx: 3, ly: -1 }); to(.7, .4, { lid: .45, lean: 5 });
      to(1.45, .15, { ar: 30 }, "o"); to(1.6, .12, { ar: 18 }, "i"); to(1.8, .15, { ar: 32 }, "o"); to(1.95, .2, { ar: 0 });
      to(1.6, .4, { b1: 1 }, "b"); to(1.9, .4, { b2: 1 }, "b"); to(2.15, .4, { b3: 1 }, "b");
      to(2.35, .12, { lid: 0, wide: 1, mo: 1, lean: 0, yaw: 0, lx: 0, ly: 0 }, "o");
      hop(2.8, 16, .46); to(2.65, .2, { al: 120, ar: 70 }, "o"); to(3.3, .3, { al: 0, ar: 0 });
      to(3.3, 0, { wide: 0, mo: 0, hap: 1, bl: 1 }); to(4.0, 0, { hap: 0 }); to(4.0, .4, { bl: 0 });
      to(4.1, .3, { yaw: -32, lx: -3 }); walk(4.3, 1.0, -14, 2); to(4.5, .3, { rr: .7, ar: 60 }); to(5.2, .3, { rr: 0, ar: 0 });
      to(5.35, .3, { yaw: 32, lx: 3 }); walk(5.6, 1.0, 14, 2); blink(5.9);
      to(6.7, .25, { yaw: 0, lx: 0 });
      to(6.85, .2, { al: 150, rl: 1 }, "o"); to(7.05, .12, { gl: -3 }, "o"); to(7.08, .08, { gt: 1 }); to(7.3, .3, { gt: 0, al: 0, rl: 0 }); to(7.4, .4, { gl: 0 });
      to(7.3, .6, { b1: 0, b2: 0, b3: 0 });
    }),
    g: geo("fox"),
    fx(R, v) {
      [1, 2, 3].forEach(i => tr(R.q(".zb" + i), `translate(0 32) scale(1 ${f(.35 + .65 * v("b" + i))}) translate(0 -32)`));
      tr(R.q(".zspec"), `translate(0 ${f(v("gl"))})`); op(R.q(".zglint"), v("gt"));
    },
  },
  // Red panda: walks carefully with a book stack on its head (arms out), the stack tips one way, then the other (it
  // leans against it, eyes up), then goes: a gasp, a quick step under it, caught; phew; walks back, a proud hop, a wave.
  redpanda: {
    ...S(8, ({ to, hop, walk, blink, osc }) => {
      to(0, .4, { al: 70, ar: 70 }); to(.2, .3, { yaw: 24, lx: 2 }); walk(.4, 1, 12, 2);
      to(1.5, .35, { st: 9, lean: -6, pitch: 10, ly: -4, yaw: 0, lx: 0 }); to(1.95, .4, { st: -11, lean: 7 });
      to(2.4, .25, { st: 24, lean: -4, wide: 1, mo: 1 }, "i"); walk(2.45, .3, 7, 1); to(2.5, .2, { ar: 150, al: 120 }, "o");
      to(2.75, .3, { st: -5 }, "o"); to(3.05, .3, { st: 0 });
      to(3.2, 0, { wide: 0, mo: 0, hap: 1, bl: 1 }); to(3.2, .25, { sq: .08, ar: 70, al: 70, lean: 0, pitch: 0, ly: 0 }); to(3.6, .4, { sq: 0 });
      to(4.1, 0, { hap: 0 }); to(4.1, .4, { bl: 0 });
      to(4.1, .3, { yaw: -24, lx: -2 }); walk(4.4, 1.1, -19, 2); to(5.6, .3, { yaw: 0, lx: 0 }); blink(5.7);
      hop(6.1, 8, .36); to(6.6, .3, { al: 0 }); to(6.6, .25, { ar: 130 }, "o"); osc("ar", 6.85, .7, 16, 2); to(7.6, .3, { ar: 0 });
    }),
    g: geo("redpanda"),
    fx(R, v, t, c) { rot(R.q(".zstack"), v("st") - c.fL * .9 - c.fX * 1.1 + c.fY * .3, 100, 69); },
  },
  // Frog: hops aside, a fly comes, its eyes follow it everywhere (each pupil on its own), it hops back, crouches, the
  // throat pulses, the tongue snaps it, gulp (eyes shut, throat puffs), happy, then a big frog jump.
  frog: {
    ...S(8, ({ to, hop }) => {
      hop(.4, 10, .4, -10);
      to(0, 0, { fx: 194, fy: 10 }); to(1, .25, { fo: 1 });
      to(1, .6, { fx: 160, fy: 30 }); to(1.6, .6, { fx: 128, fy: 52 }); to(2.2, .6, { fx: 176, fy: 58 }); to(2.8, .6, { fx: 146, fy: 22 }); to(3.4, .6, { fx: 182, fy: 44 }); to(4, .38, { fx: 162, fy: 84 }, "o");
      to(1.2, .3, { trk: 1, wide: 1 }, "o"); to(1.6, .3, { wide: 0 }); to(1.4, .3, { yaw: 18 });
      hop(2.1, 9, .4, 10); to(2.8, .4, { yaw: 8 });
      to(3.3, .4, { sq: .14, lean: 4 }); to(3.4, .22, { thr: .45 }); to(3.62, .22, { thr: .05 }); to(3.84, .2, { thr: .5 }); to(4.04, .2, { thr: 0 }); to(4.1, .2, { yaw: 0 });
      to(4.27, .1, { mo: 1 }, "o"); to(4.58, .08, { mo: 0 }, "i"); to(4.66, .05, { sq: .07 }, "o"); to(4.71, .15, { sq: 0 }); to(4.38, .07, { tg: 1 }, "o"); to(4.45, 0, { fo: 0, fd: 1 }); to(4.45, .18, { tg: 0 }, "i"); to(4.63, 0, { fd: 0, trk: 0 });
      to(4.38, .05, { sq: -.08, lean: 0 }, "o"); to(4.5, .2, { sq: 0 });
      to(4.74, .18, { thr: 1, lid: 1 }, "o"); to(4.95, .4, { thr: 0 }); to(5.1, 0, { lid: 0, hap: 1, bl: 1 }); to(6.2, 0, { hap: 0 }); to(6.2, .4, { bl: 0 });
      hop(6.7, 20, .5); to(6.55, .2, { al: 80, ar: 80 }, "o"); to(7.25, .3, { al: 0, ar: 0 });
    }),
    g: geo("frog"),
    tgt: (v, t) => [v("fx") + 3 * Math.sin(t * 15), v("fy") + 2.5 * Math.cos(t * 11)],
    fx(R, v, t, c) {
      const [x, y] = this.tgt(v, t), fly = R.q(".zfly");
      tr(fly, `translate(${f(x)} ${f(y)})`); op(fly, v("fo"));
      // the throat: its own pale belly swells up towards the chin (no separate shape that pops in)
      const th = v("thr"); if (th > .002) R.bel.setAttribute("transform", `${R.bel.getAttribute("transform")} translate(60 127) scale(${f(1 + .08 * th)} ${f(1 + .3 * th)}) translate(-60 -127)`);
      const tg = v("tg"), to = R.q(".ztongue"), ox = 60 + 3 * c.sy, oy = 63;
      // aim in the mouth's own space (it turns, leans and squashes with the frog): fly's frame -> screen -> mouth
      const Mz = R.nz.getCTM?.(), Mf = fly.parentNode.getCTM?.(), p = Mz && Mf ? new DOMPoint(x, y).matrixTransform(Mf).matrixTransform(Mz.inverse()) : { x: ox + 60, y: oy }, L = Math.hypot(p.x - ox, p.y - oy) * tg;
      op(to, tg > .01 ? 1 : 0); tr(to, `translate(${f(ox)} ${f(oy)}) rotate(${f(Math.atan2(p.y - oy, p.x - ox) / R2)})`);
      const b = 6 * (1 - tg) * Math.min(1, L / 20); // a curl while it shoots out and back, straight at full reach
      R.q(".ztp").setAttribute("d", `M0 -4.4Q${f(L / 2)} ${f(b - 3.2)} ${f(L)} -2.8L${f(L)} 2.8Q${f(L / 2)} ${f(b + 3.2)} 0 4.4A4.4 4.4 0 0 1 0 -4.4Z`); // a rounded root, deep in the mouth
      R.q(".ztu").setAttribute("d", `M0 1.8Q${f(L / 2)} ${f(b + 1.4)} ${f(L)} 1.2L${f(L)} 2.8Q${f(L / 2)} ${f(b + 3.2)} 0 4.4Z`);
      const md = frogMouth(cl(v("mo"), 0, 1)); R.qa(".zfm").forEach(e => e.setAttribute("d", md)); tr(R.q(".ztq"), `translate(${f(L)} 0)`); op(R.q(".ztip"), v("fd"));
    },
  },
  // Panda: eats her bamboo to the very end (it slides through her paws, leaves last), a full sigh, a big yawn, nods
  // off (zzz, slow breaths). A moment later a new shoot pushes up out of the dirt beside her and grows. She wakes, spots
  // it, a happy hop, grips the trunk with both paws and pulls: it is stuck in the ground, so she leans back and tugs
  // three times (it bends towards her, the dirt heaves), the fourth pull pops it out, dirt flies, she tumbles back with
  // it already in her paws, and starts eating again (the loop) (Marek, 2026-12-04).
  panda: {
    ...S(12.5, ({ to, hop, osc }) => {
      to(0, .4, { pitch: -6, ly: 2 }); to(.3, 0, { hap: 1 });
      [.4, 1, 1.6, 2.2, 2.8].forEach((t, i) => { to(t, .12, { mo: 1, sq: .05 }, "o"); to(t + .12, .14, { mo: 0, bm: i < 4 ? -(i + 1) * 14 : -96, sq: 0 }); to(t + .3, .1, { sq: .04 }); to(t + .4, .1, { sq: 0 }); });
      to(3.25, 0, { hap: 0, gr: 0 }); to(3.25, .35, { pw: 1, pitch: 0, ly: 0 }); to(3.5, .3, { sq: .07 }); to(3.8, .4, { sq: 0, lid: .5 });
      to(4.0, .45, { mo: 1, sq: -.1, pitch: 9, lid: 1 }); to(4.6, .35, { mo: 0, sq: 0 });
      to(4.75, .6, { pitch: -12, roll: -7 }); to(4.9, .3, { zz: 1 }); osc("sq", 5.1, 2.6, .035, 3);
      to(4.99, 0, { st: 1, sg: 1, bm: 0 });
      // asleep a moment, then the shoot comes up: a little push first, then it grows tall, leaves last
      to(5.9, .3, { sg: .9 }, "o"); to(6.3, 1.3, { sg: 0 }, "o3");
      to(7.9, .1, { lid: 0, wide: 1, zz: 0 }, "o"); to(7.9, .25, { pitch: 0, roll: 0 }, "o"); to(8.2, .3, { wide: 0 });
      to(8.1, .3, { yaw: 30, lx: 4 }); to(8.4, 0, { hap: 1, bl: 1 }); hop(8.45, 7, .32);
      // both paws onto the trunk, low and high
      to(8.75, .4, { x: 9 }); to(8.85, .4, { gr: 1, pw: 0 }, "o"); to(8.9, 0, { hap: 0 }); to(8.9, .3, { bl: 0, yaw: 12 });
      // three tugs: lean back hard, it gives a little and springs back
      [9.35, 9.8, 10.25].forEach((t, i) => {
        to(t, .16, { lean: -8 - 2 * i, pl: .35 + .15 * i, sq: -.06, lid: 1, bl: 1 }, "o");
        to(t + .16, .22, { lean: -2, pl: .08, sq: 0, lid: .2 }, "io");
      });
      osc("roll", 9.35, 1.3, 1.6, 5);
      // the big one: all her weight back... and it pops
      to(10.75, .3, { lean: -15, pl: 1, sq: -.1, lid: 1, mo: .3 }, "io");
      to(11.05, 0, { dp: 0 }); to(11.05, .7, { dp: 1 }, "l"); to(11.8, 0, { dp: 0 });
      to(11.05, .55, { st: 0, pl: 0 }, "o"); to(11.05, .1, { x: -6, lean: -20, sq: .16, lid: 0, wide: 1, mo: .5 }, "o");
      to(11.15, .3, { sq: -.04, lean: -8, yaw: 0, lx: 0 }); to(11.45, .3, { sq: 0, lean: 0, x: 0, wide: 0, mo: 0 });
      to(11.5, 0, { hap: 1 }); to(12.1, 0, { hap: 0 }); to(12.1, .4, { bl: 0 }); to(11.9, .4, { pitch: -6, ly: 2 });
    }),
    g: geo("panda"),
    fx(R, v, t, c) {
      tr(R.q(".zslide"), `translate(${f(v("bm"))} 0)`);
      // standing: the bamboo's root (95 126) on the ground beside her, pointing up (bent towards her and lifted a bit
      // while she pulls); held: where it sits in her paws. Blended in her own frame, so pulling it out is one move.
      const st = v("st"), sg = v("sg"), pl = v("pl"), cn = R.q(".zcorn");
      let M = null;
      if (st < 1e-4 && sg < 1e-4) cn.removeAttribute("transform");
      else {
        const P = cn.parentNode.getCTM?.(), W = R.q(":scope > g")?.getCTM?.(), I = P && W ? P.inverse().multiply(W) : new DOMMatrix();
        const a = new DOMPoint(158, 160 - 4 * pl).matrixTransform(I), b = new DOMPoint(158, 150 - 4 * pl).matrixTransform(I), aw = Math.atan2(b.y - a.y, b.x - a.x) / R2 - 16 * pl;
        const x = 95 + (a.x - 95) * st, y = 126 + (a.y - 126) * st - 26 * Math.sin(Math.PI * st), ang = aw * st, sx = Math.max(.01, 1 - sg);
        tr(cn, `translate(${f(x)} ${f(y)}) rotate(${f(ang)}) scale(${f(sx)} 1) translate(-95 -126)`);
        const ca = Math.cos(ang * R2), sa = Math.sin(ang * R2);
        M = (px, py) => [x + ca * sx * (px - 95) - sa * (py - 126), y + sa * sx * (px - 95) + ca * (py - 126)];
      }
      R.qa(".zleaf").forEach((e, i) => rot(e, 8 * Math.sin(t * 4 + i) - c.fX * 2, 150, 124 + i * 4));
      tr(R.q(".zpaws"), `translate(${f(v("px"))} ${f(v("pw") * 9 + v("py"))})`);
      // gripping: each paw rides on its own spot of the trunk (lower paw at 118, upper at 142 along it)
      const gr = v("gr");
      R.qa(".zpaw").forEach((e, i) => {
        if (!M || gr < 1e-4) return e.removeAttribute("transform");
        const P = i ? [142, 128] : [118, 128], [mx, my] = M(...P);
        tr(e, `translate(${f(gr * (mx - P[0]))} ${f(gr * (my - P[1]))})`);
      });
      tr(R.q(".zmound"), `translate(158 160) scale(${f(1 + .25 * pl)} ${f(1 + 1.2 * pl)}) translate(-158 -160)`);
      const dp = v("dp");
      R.qa(".zcrumb").forEach(el => { const [x, y] = el.dataset.v.split(",").map(Number); tr(el, `translate(${f(x * dp * 1.4)} ${f(y * 2.6 * dp + 70 * dp * dp)})`); op(el, dp > 0 && dp < 1 ? 1 - Math.max(0, (dp - .7) / .3) : 0); });
      const z = v("zz"), zg = R.q(".zzz"); op(zg, z);
      [...zg.children].forEach((e, i) => { const p = (t * .6 + i * .5) % 1; tr(e, `translate(${f(126 + c.X + 16 * p)} ${f(78 + c.Y - 30 * p)}) scale(${f(.6 + .6 * p)})`); op(e, Math.sin(Math.PI * p)); });
    },
  },
  // Penguin: fishing at a hole in the ice, humming; the bobber nibbles twice, then goes under: a big yank, the fish
  // flies out in an arc (its eyes follow it), a little hop and it's caught in the beak, gulp; pats its belly, a happy
  // flapping hop... and slips on the ice: skids, windmills, plops down with its hat crooked, dizzy, gets up, straightens
  // the hat, an embarrassed glance at us, back to fishing (Marek, 2026-12-04: "needs improvement").
  penguin: {
    ...S(9.5, ({ to, hop, osc, blink }) => {
      to(0, .35, { yaw: 14, lx: 3, ly: 3, pitch: -4 }); osc("roll", .4, 1.05, 3, 2); blink(1.0);
      to(1.5, .08, { bob: 3 }, "o"); to(1.58, .18, { bob: 0 }); to(1.5, .15, { wide: .8, pitch: -8, ly: 4 }, "o");
      to(1.95, .08, { bob: 3 }, "o"); to(2.03, .18, { bob: 0 }); to(2.0, .15, { lean: 3 });
      to(2.3, .1, { bob: 9, tn: 1 }, "o");
      to(2.36, .14, { ar: 55, lean: -9, sq: -.08, mo: 1, wide: 1, pitch: 4, ly: -2 }, "o"); to(2.36, .1, { fr: 3 }, "o"); to(2.5, .15, { fr: 0 });
      to(2.42, 0, { fv: 1 }); to(2.42, .78, { fp: 1 }, "l"); to(2.45, .3, { bob: 0, tn: 0 }); to(2.42, .12, { trk: 1 });
      to(2.6, .35, { ar: 20, lean: 0, sq: 0, pitch: 10, ly: -3 });
      hop(3.0, 6, .26);
      to(3.2, .1, { gp: 1 }); to(3.3, 0, { fv: 0, fp: 0, gp: 0 }); to(3.2, .08, { mo: 0 });
      to(3.26, .1, { sq: .14 }, "o"); to(3.36, .25, { sq: -.05 }); to(3.61, .2, { sq: 0 });
      to(3.26, .3, { trk: 0, ar: 0, wide: 0, pitch: 0, ly: 0, lx: 0, yaw: 0, lean: 0 });
      to(3.4, 0, { hap: 1, bl: 1 }); to(3.5, .25, { al: 35, rl: .5 }); osc("rl", 3.8, .7, .12, 2);
      to(4.55, .2, { al: 0, rl: 0 }); to(4.7, .15, { al: 70, ar: 45 }, "o"); osc("al", 4.85, .4, 18, 2); osc("ar", 4.85, .4, 14, 2); hop(4.9, 10, .36);
      // ...and lands on the ice: its feet skid, flippers windmill, plop onto its bottom, the hat knocked crooked
      to(5.27, .12, { x: 6, lean: -14, fl: 4, wide: 1, mo: .6 }, "o"); to(5.39, .14, { x: -4, lean: 12, fr: 5, fl: 0 }); to(5.53, .14, { x: 5, lean: -10, fr: 0 });
      to(5.27, .1, { al: 110, ar: 110 }, "o"); osc("al", 5.37, .4, 50, 2); osc("ar", 5.37, .4, 50, 2);
      to(5.27, 0, { hap: 0 }); to(5.27, .3, { bl: 0 });
      to(5.72, .16, { x: 0, lean: 0, sq: .22, roll: -8, al: 30, ar: 30 }, "i"); to(5.88, .12, { hk: 22 }, "o"); to(5.88, .2, { sq: .17, mo: 0 });
      to(5.9, .2, { wide: 0, lid: .4 }); osc("lx", 6.0, .6, 3, 2); osc("yaw", 6.65, .45, 12, 2);
      // up again, a little embarrassed: straightens its hat, a glance at us, back to fishing
      to(7.15, .2, { sq: -.06, roll: 0, lid: 0, al: 0, ar: 0 }, "o"); to(7.35, .2, { sq: 0 });
      to(7.45, .3, { al: 130, rl: .7 }, "o"); to(7.75, .25, { hk: 0 }, "io"); to(8.0, .3, { al: 0, rl: 0 });
      to(8.0, 0, { bl: 1 }); to(8.6, .4, { bl: 0 }); to(8.4, .5, { yaw: 14, lx: 3, ly: 3, pitch: -4 }); to(9.1, .4, { yaw: 0, lx: 0, ly: 0, pitch: 0 });
    }),
    g: geo("penguin"),
    tgt(v) { return v("fv") > .5 ? fishAt(v("fp")) : null; },
    fx(R, v, t, c) {
      rot(R.q(".zhat"), v("hk"), 60, 52); rot(R.q(".zpom"), cl(-c.fX * 2 - c.fL * 1.5 + c.fY * 1.2, -30, 30) + v("hk") * .8, 60, 18);
      const bob = v("bob"), b = R.q(".zbob"), by = 151 + bob + .8 * Math.sin(t * 2.6);
      tr(b, `translate(170 ${f(by)})`); op(b, 1 - (bob - 4) / 3);
      const ln = R.q(".zline"), [x, y] = ptIn(R.q(".ztip"), 140, 50, ln), sag = 12 * (1 - v("tn"));
      ln.setAttribute("d", `M${f(x)} ${f(y)}Q${f((x + 170) / 2)} ${f((y + by) / 2 + sag)} 170 ${f(by - 2)}`);
      const fi = R.q(".zfish"), p = v("fp"), [fx, fy] = fishAt(p);
      op(fi, v("fv")); tr(fi, `translate(${f(fx)} ${f(fy)}) rotate(${f(-540 * p)}) scale(${f(Math.max(.01, 1 - v("gp")))})`);
    },
  },
  // Cat: spots the yarn, crouches and wiggles, pounces (the yarn rolls away, turning as it rolls), bats it back, happy,
  // trots back, washes its paw (eyes shut), then a big stretch and yawn.
  cat: {
    ...S(8, ({ to, hop, walk, osc }) => {
      to(.1, .35, { yaw: -30, lx: -4, ly: 2, pitch: -6 }); to(.9, .35, { sq: .16, lean: -7, ear: -8 }); osc("roll", 1.25, .6, 5, 3);
      to(1.8, .1, { wide: 1, sq: 0, lean: 0, ear: 0 }); hop(1.95, 15, .44, -22); to(1.95, .2, { al: 100, ar: 60 }, "o"); to(2.4, .2, { al: 20, ar: 20 });
      to(2.38, .5, { yx: -16 }, "o"); to(2.5, .2, { wide: 0, pitch: 0 });
      to(2.95, .1, { al: 120 }, "o"); to(3.05, .2, { al: 20 }); to(3.0, .8, { yx: 0 }, "o");
      to(3.2, 0, { hap: 1, bl: 1 }); to(3.4, .3, { yaw: 0, lx: 0, ly: 0, al: 0, ar: 0 }); to(4.1, 0, { hap: 0 }); to(4.1, .4, { bl: 0 });
      to(4.0, .3, { yaw: 28, lx: 2 }); walk(4.2, 1, 22, 3); to(5.2, .3, { yaw: 0, lx: 0 });
      to(5.4, .3, { al: 150, rl: 1, pitch: -8, roll: -6 }); to(5.6, 0, { lid: 1 });
      [0, 1, 2].forEach(j => { to(5.7 + j * .27, .1, { mo: .6, rl: .85 }); to(5.8 + j * .27, .15, { mo: 0, rl: 1 }); });
      to(6.5, .3, { al: 0, rl: 0, pitch: 0, roll: 0, lid: 0 });
      to(6.9, .4, { sq: -.12, al: 140, ar: 140, mo: 1, lid: 1 }); to(7.4, .45, { sq: 0, al: 0, ar: 0, mo: 0, lid: 0 });
    }),
    g: geo("cat"),
    fx(R, v) { const x = v("yx"); tr(R.q(".zyarn"), `translate(${f(x)} 0) rotate(${f(x / 14 / R2)})`); },
  },
  // Pig: looks up at its balloon, two happy bounces, the balloon tugs, it is lifted off its feet (scared: looks down,
  // trembles, clutches itself, kicks), drops with a bump, checks nobody saw, plays it cool, then giggles and spins.
  pig: {
    ...S(8, ({ to, hop, osc }) => {
      to(.1, .4, { pitch: 12, ly: -4, roll: 4 }); hop(.8, 6, .3); hop(1.25, 7, .32); to(1.0, 0, { hap: 1 }); to(1.7, 0, { hap: 0 });
      to(1.9, .3, { ar: 30, sq: -.08, pitch: 0, ly: -2, roll: 0 });
      to(2.3, .6, { y: -24, sq: 0 }, "o3"); to(2.25, .12, { wide: 1, mo: .55, ly: 5, pitch: -8 }, "o"); to(2.4, .3, { al: 35, rl: .45 });
      osc("roll", 2.5, 1.6, 2.5, 8); // a little tremble: it does not like this at all
      for (let j = 0; j < 8; j++) to(2.4 + j * .15, .075, { fl: j % 2 ? 6 : 0, fr: j % 2 ? 0 : 6 });
      osc("lean", 2.6, 1.6, 9, 2); osc("x", 2.6, 1.6, 6, 2);
      to(4.2, .32, { y: 0 }, "i"); to(4.2, .2, { ar: 0 }); to(4.52, .06, { sq: .16 }, "o"); to(4.58, .2, { sq: -.04 }); to(4.78, .2, { sq: 0 });
      to(4.5, .15, { wide: 0, mo: 0, fl: 0, fr: 0, al: 0, rl: 0, ly: 0, pitch: 0 });
      // did anyone see that? a glance each way, then it plays it off: chin up, smug eyes, a little whistle, paw behind
      // its head, a casual sway; then it can't keep it up and giggles
      to(4.7, .2, { yaw: -26, lx: -4 }, "o"); to(4.98, .2, { yaw: 26, lx: 4 }, "o"); to(5.25, .2, { yaw: 0, lx: 0 });
      to(5.4, .3, { pitch: 10, ly: -2, lid: .45, mo: .22, al: 150, rl: .6 }); osc("roll", 5.55, .8, 4, 2);
      to(6.15, 0, { hap: 1, bl: 1 }); to(6.15, .25, { pitch: 0, ly: 0, lid: 0, mo: 0, al: 0, rl: 0 }); to(7.3, 0, { hap: 0 }); to(7.3, .4, { bl: 0 });
      to(6.5, .8, { yaw: 360 }); hop(6.55, 9, .5); to(7.3, 0, { yaw: 0 });
    }),
    g: geo("pig"),
    fx(R, v, t, c) { rot(R.q(".zballoon"), 6 * Math.sin(t * Math.PI) - c.fX * 1.8 + c.fY * .8 + v("ar") * .8, 145, 136); },
  },
  // Hippo: looks down at its puddle, stomps one foot (a ripple, drops), then the other, giggles; crouches, a big jump
  // and a big splash, the drops land on it so it shakes its head; then the huge hippo yawn, sleepy eyes, wakes up.
  hippo: {
    ...S(8, ({ to, hop, osc }) => {
      to(.2, .4, { pitch: -7, ly: 3 }); osc("roll", .3, 1, 2, 1);
      to(1.0, .25, { fr: 9, lean: -4 }, "o"); to(1.25, .1, { fr: 0, lean: 0 }, "i"); to(1.33, .06, { sq: .08 }); to(1.39, .2, { sq: 0 });
      to(1.33, 0, { sp: 0 }); to(1.33, .7, { sp: 1 }, "l"); to(2.05, 0, { sp: 0 });
      to(1.6, .25, { fl: 9, lean: 4 }, "o"); to(1.85, .1, { fl: 0, lean: 0 }, "i"); to(1.93, .06, { sq: .08 }); to(1.99, .2, { sq: 0 });
      to(2.05, .7, { sp: 1 }, "l"); to(2.8, 0, { sp: 0 });
      to(2.0, 0, { hap: 1, bl: 1 }); osc("roll", 2.05, .6, 4, 2); to(2.75, 0, { hap: 0 }); to(2.75, .3, { bl: 0, pitch: 0, ly: 0 });
      to(2.9, .35, { sq: -.13, al: 30, ar: 30 }); hop(3.25, 30, .62); to(3.25, .2, { sq: 0, al: 80, ar: 80, wide: .6 }, "o");
      to(3.87, .06, { sq: .2 }, "o"); to(3.93, .25, { sq: -.05 }); to(4.18, .2, { sq: 0 }); to(3.87, .2, { al: 0, ar: 0, wide: 0 });
      to(3.87, 0, { sk: .9 }); to(3.87, 1, { sp: 1 }, "l"); to(4.9, 0, { sp: 0, sk: 0 });
      to(4.45, .1, { lid: 1 }); osc("yaw", 4.55, .6, 14, 3); to(5.2, .12, { lid: 0 });
      to(5.5, .7, { mo: 1, pitch: 12, ly: -2, lid: .85, al: 40, ar: 40 }, "io"); to(6.4, .4, { mo: 0, pitch: 0, ly: 0, al: 0, ar: 0 });
      to(6.8, .2, { lid: .6 }); to(7.2, .15, { lid: 1 }); to(7.45, .15, { lid: 0 });
    }),
    g: geo("hippo"),
    fx(R, v) {
      const p = v("sp"), k = 1 + v("sk");
      const rp = R.q(".zrip"); tr(rp, `translate(98 153) scale(${f(.5 + .8 * p * k)}) translate(-98 -153)`); op(rp, p > 0 ? (1 - p) * .9 : 0);
      R.qa(".zdrop").forEach(el => { const [x, y] = el.dataset.v.split(",").map(Number); tr(el, `translate(${f(x * p * k * .8)} ${f(y * 3 * p * k + 110 * p * p)})`); op(el, p > 0 && p < 1 ? 1 - Math.max(0, (p - .75) / .25) : 0); });
    },
  },
  // Parrot: dances (head bobs to a beat, little side shuffles, foot taps), looks up and whistles (three notes float
  // up), tilts its head one way and the other like parrots do, eats its cracker in two crunchy bites (crumbs), flaps up
  // high, spins at the top (and comes down with a new cracker), lands and bows with its wings out (Marek, 2026-12-04).
  parrot: {
    ...S(10, ({ to, osc }) => {
      [0, 1, 2, 3, 4, 5].forEach(j => { const t = .15 + j * .3; to(t, .12, { pitch: 8, sq: .05 }, "o"); to(t + .12, .18, { pitch: -2, sq: 0 }); to(t, .1, j % 2 ? { fl: 5 } : { fr: 5 }); to(t + .12, .1, { fl: 0, fr: 0 }); });
      osc("x", .15, 1.8, 5, 3); osc("roll", .15, 1.8, 6, 3); to(2.0, .2, { pitch: 0 });
      to(2.2, .3, { pitch: -12, ly: -2, lid: .35 }); to(2.3, 1.6, { nt: 1 }, "l"); osc("lean", 2.4, 1.4, 3, 2); to(3.9, 0, { nt: 0 });
      to(3.9, .2, { pitch: 0, ly: 0, lid: 0 });
      // the parrot head tilt: one way, hold, the other way, hold
      to(4.1, .16, { roll: 16, lx: 2 }, "o"); to(4.55, .16, { roll: -14, lx: -2 }, "o"); to(5.0, .2, { roll: 0, lx: 0 });
      // the cracker: wing up to the beak, two bites, chew
      to(5.15, .35, { ar: 50, rr: .9, yaw: 14, lx: 3, ly: 2 }, "o");
      [5.6, 6.2].forEach((t, i) => {
        to(t, .08, { pitch: 14, sq: .06 }, "o"); to(t + .08, .16, { pitch: 0, sq: 0 }); to(t + .08, 0, { ck: i + 1 });
        to(t + .08, 0, { cb: 0 }); to(t + .08, .55, { cb: 1 }, "l"); to(t + .65, 0, { cb: 0 });
        osc("sq", t + .26, .3, .04, 2);
      });
      to(6.5, .3, { ar: 0, rr: 0, yaw: 0, lx: 0, ly: 0 }); to(6.6, 0, { hap: 1, bl: 1 }); to(7.0, 0, { hap: 0 }); to(7.0, .3, { bl: 0 });
      // up, spin at the top (a fresh cracker on the way down), land, bow
      to(7.0, .15, { sq: -.12 }); to(7.15, .45, { y: -46, sq: .06 }, "o"); to(7.1, .1, { al: 70, ar: 70 });
      osc("al", 7.2, 1.35, 45, 6); osc("ar", 7.2, 1.35, 45, 6); to(7.5, .2, { sq: 0 });
      to(7.55, .55, { yaw: 360 }, "io"); to(7.8, 0, { ck: 0 }); to(8.1, 0, { yaw: 0 });
      to(8.15, .4, { y: 0 }, "i"); to(8.4, .15, { al: 0, ar: 0 }); to(8.55, .06, { sq: .12 }); to(8.61, .2, { sq: 0 });
      to(8.9, .35, { pitch: -14, lean: 3, al: 60, ar: 60, hap: 1 }); to(9.5, .35, { pitch: 0, lean: 0, al: 0, ar: 0, hap: 0 });
    }),
    g: geo("parrot"),
    fx(R, v) {
      const p = v("nt"), ck = v("ck");
      R.qa(".znote").forEach(el => { const [x, i] = el.dataset.v.split(",").map(Number), q = cl(p * 1.7 - i * .35, 0, 1);
        tr(el, `translate(${f(x + 16 * q + 5 * Math.sin(q * 9))} ${f(-52 * q)}) scale(${f(1 + .5 * q)})`); op(el, q > 0 && q < 1 ? Math.min(1, q * 6, (1 - q) * 4) : 0); });
      R.qa(".zck2").forEach(e => op(e, ck < .5 ? 1 : 0)); R.qa(".zck1").forEach(e => op(e, ck < 1.5 ? 1 : 0));
      const b = v("cb");
      R.qa(".zcb").forEach(el => { const [x, y] = el.dataset.v.split(",").map(Number); tr(el, `translate(${f(x * b * 1.6)} ${f(y * 2 * b + 46 * b * b)}) rotate(${f(200 * b)})`); op(el, b > 0 && b < 1 ? 1 - Math.max(0, (b - .7) / .3) : 0); });
    },
  },

  // Chick: hums and sways (eyes shut, tapping a foot), takes a deep breath, blows its party horn (it unrolls, confetti,
  // the blow pushes it back), flaps and hops, trots right, turns round through the back and trots back, waves.
  chick: {
    ...S(8, ({ to, hop, walk, osc }) => {
      to(0, 0, { hap: 1 }); osc("roll", .1, 1.4, 6, 2); [0, 1, 2, 3].forEach(j => { to(.2 + j * .35, .08, { fl: 3 }); to(.28 + j * .35, .1, { fl: 0 }); });
      to(1.5, 0, { hap: 0 }); to(1.55, .55, { sq: -.12, wide: .6, pitch: 6 });
      to(2.1, .08, { sq: .14, lean: -9, x: -3, wide: 1, pitch: 0 }, "o"); to(2.1, .15, { tb: 1 }, "o"); to(2.1, 1, { cf: 1 }, "l");
      to(2.18, .3, { sq: 0, lean: 0, x: 0 }); to(2.4, 0, { hap: 1, bl: 1, wide: 0 });
      to(2.55, .1, { al: 40, ar: 40 }); osc("al", 2.65, 1, 35, 4); osc("ar", 2.65, 1, 35, 4); hop(2.75, 12, .38); hop(3.25, 15, .42);
      to(3.9, .25, { tb: 0 }, "i"); to(3.9, 0, { cf: 0, hap: 0 }); to(3.9, .4, { bl: 0, al: 0, ar: 0 });
      to(4.2, .25, { yaw: 40 }); walk(4.4, .9, 14, 3); to(5.3, .5, { yaw: 320 }); walk(5.8, .9, -14, 3); to(6.7, .4, { yaw: 360 }); to(7.1, 0, { yaw: 0 });
      to(7.1, .2, { al: 100 }, "o"); osc("al", 7.3, .45, 20, 1); to(7.75, .2, { al: 0 });
    }),
    g: geo("chick"),
    fx(R, v, t, c) {
      const tb = v("tb"), p = v("cf"), tu = R.q(".ztube");
      tr(tu, `translate(73 86) scale(${f(Math.max(.01, tb))} 1) translate(-73 -86)`); op(tu, tb > .03 ? 1 : 0); op(R.q(".zcoil"), 1 - tb);
      const e = 1 - (1 - p) ** 2;
      R.qa(".zcf").forEach(el => { const [x, y, r] = el.dataset.v.split(",").map(Number); tr(el, `translate(${f(x * e * 1.3)} ${f(y * e * 1.2 + 70 * p * p)}) rotate(${f(r * p * 2)})`); op(el, p > 0 && p < 1 ? 1 - Math.max(0, (p - .7) / .3) : 0); });
    },
  },
  // Bear: turns to the jar and sniffs (eyes shut), dips a paw, licks it (happy); a bee comes, his eyes follow it, it
  // lands on his nose (cross-eyed), a big sneeze blows it off, he shakes his head, rubs his belly, a small hop.
  bear: {
    ...S(8, ({ to, hop, osc }) => {
      to(.1, .35, { yaw: 32, lean: 7, lx: 3 }); to(.3, 0, { lid: 1 }); [0, 1, 2].forEach(j => { to(.45 + j * .22, .08, { sq: -.04 }); to(.53 + j * .22, .12, { sq: 0 }); });
      to(1.15, .25, { ar: 55, lid: 0 }); to(1.3, .18, { hn: 1 }, "b"); to(1.4, .2, { ar: 20 });
      to(1.65, .3, { ar: 115, rr: 1, yaw: 10, roll: 6, lean: 0, hap: 1 }); [1.95, 2.3].forEach(t => { to(t, .1, { tn: 1, mo: .5 }, "o"); to(t + .12, .15, { tn: 0, mo: 0 }); });
      to(1.95, 0, { bl: 1 }); to(2.35, .18, { hn: 0 }, "i"); to(2.6, .3, { ar: 0, rr: 0, roll: 0, yaw: 0, lx: 0 }); to(2.7, 0, { hap: 0 }); to(3.2, .4, { bl: 0 });
      to(0, 0, { bx: 194, by: 30 }); to(2.6, .25, { bo: 1 });
      to(2.6, .5, { bx: 178, by: 42 }); to(3.1, .4, { bx: 130, by: 34 }); to(3.5, .45, { bx: 150, by: 76 }); to(3.95, .35, { bx: 98, by: 118, bs: 1 }, "o");
      to(2.8, .3, { trk: 1 }); to(3.0, .4, { yaw: 12 }); to(3.4, .3, { yaw: -8 }); to(3.8, .2, { yaw: 0 }); to(4.0, .1, { wide: 1 }, "o"); to(4.2, .2, { wide: 0 });
      to(4.3, .3, { sq: -.07, pitch: 8, lean: -3, lid: .45, mo: .35 }); to(4.6, .12, { sq: -.03, pitch: 5, lid: .3, mo: .2 }, "o");
      to(4.72, .38, { sq: -.13, pitch: 15, lean: -6, lid: .85, mo: .75 });
      to(5.15, .06, { sq: .19, pitch: -13, lean: 9, mo: 1, lid: 1, y: 3 }, "o"); to(5.21, .25, { sq: -.04, pitch: 2, lean: -2, y: 0 }); to(5.46, .3, { sq: 0, pitch: 0, lean: 0, mo: 0, lid: 0 });
      to(5.15, .5, { pf: 1 }, "o"); to(5.65, 0, { pf: 0 });
      to(5.15, 0, { bs: 0 }); to(5.15, .45, { bx: 172, by: 26, bsp: 720 }, "o"); to(5.6, .5, { bx: 196, by: 8, bsp: 900 }); to(5.8, .3, { bo: 0 }); to(6.1, 0, { bsp: 0 });
      to(5.2, .2, { trk: 0 }); osc("yaw", 5.5, .45, 14, 2);
      to(5.95, .2, { ar: 140, rr: .8 }, "o"); osc("rr", 6.15, .4, .1, 2); to(6.55, .2, { ar: 0, rr: 0 });
      to(6.6, 0, { hap: 1, bl: 1 }); to(6.6, .25, { al: 20, ar: 20, rl: .6, rr: .6 }); osc("al", 6.85, .4, 12, 1); osc("ar", 6.85, .4, -12, 1);
      to(7.25, .2, { al: 0, ar: 0, rl: 0, rr: 0 }); to(7.25, 0, { hap: 0 }); to(7.25, .45, { bl: 0 }); hop(7.32, 6, .26);
    }),
    g: geo("bear"),
    tgt: (v, t) => { const w = 1 - v("bs"); return [v("bx") + 4 * Math.sin(t * 13) * w, v("by") + 3 * Math.cos(t * 9) * w]; },
    fx(R, v, t, c) {
      const [x, y] = this.tgt(v, t), b = R.q(".zbee"); tr(b, `translate(${f(x)} ${f(y)}) rotate(${f(v("bsp"))})`); op(b, v("bo"));
      const pf = v("pf"), e = 1 - (1 - pf) ** 2;
      tr(R.q(".zpuff"), `translate(${f(98 + c.X + c.dxF * .968)} ${f(122 + c.Y)})`);
      R.qa(".zpuff circle").forEach(el => { const [px, py] = el.dataset.v.split(",").map(Number); el.setAttribute("cx", f(px * (.4 + e * 2.6))); el.setAttribute("cy", f(py * (.4 + e * 2.2))); el.setAttribute("r", f(2.5 + 4 * e)); op(el, pf > 0 ? .85 * (1 - pf) : 0); });
      const hn = v("hn"), ho = R.q(".zhoney"); tr(ho, `translate(110 110) scale(${f(Math.max(0, hn))}) translate(-110 -110)`); op(ho, hn > .02 ? 1 : 0);
      const tn = v("tn"), tg = R.q(".ztng"); tr(tg, `translate(60 92) scale(1 ${f(Math.max(.05, tn))}) translate(-60 -92)`); op(tg, tn > .03 ? 1 : 0);
    },
  },
  // Giraffe: eyes the leaf (ears flick), reaches up on tiptoe (too short), jumps and picks it by hand (the twig
  // springs), looks at it, eats it from her hand in three bites, chews happily; a new leaf grows (startled hop); she
  // wanders left, glances back, comes back.
  giraffe: {
    ...S(8, ({ to, hop, walk, blink, osc }) => {
      to(.1, .4, { yaw: 20, pitch: 14, lx: 3, ly: -4 }); to(.6, .1, { ear: -18 }, "o"); to(.7, .15, { ear: 10 }); to(.85, .2, { ear: 0 });
      to(1.0, .35, { ar: 125, sq: -.12, y: -4, lean: 4 }, "o"); osc("ar", 1.35, .3, 10, 1);
      to(1.65, .15, { sq: 0, y: 0, lean: 0 }); hop(1.85, 30, .52); to(1.85, .2, { ar: 150 }, "o");
      to(2.1, 0, { gone: 1, hl: 1 }); osc("tw", 2.1, .7, 8, 2);
      to(2.3, .3, { ar: 60, yaw: 0, pitch: -8, ly: 3, lx: 2, wide: 1 }); to(2.65, .2, { wide: 0 });
      to(2.9, .3, { ar: -50, rr: 1.1, pitch: 0, ly: 0, lx: -1 });
      [3.25, 3.65, 4.05].forEach((t, i) => { to(t, .1, { mo: 1 }, "o"); to(t + .1, .08, { mo: 0, ls: (i + 1) / 3 }); to(t + .2, .1, { sq: .05 }); to(t + .3, .1, { sq: 0 }); });
      to(3.35, 0, { hap: 1, bl: 1 }); to(4.25, 0, { hl: 0, ls: 0 }); to(4.25, .3, { ar: 0, rr: 0 });
      [0, 1].forEach(j => { to(4.5 + j * .3, .12, { sq: .05 }); to(4.62 + j * .3, .15, { sq: 0 }); }); to(5.0, 0, { hap: 0 }); to(5.0, .4, { bl: 0 });
      to(5.0, .4, { gone: 0 }, "b"); to(5.05, .3, { yaw: 20, pitch: 10, ly: -3 }); to(5.1, .1, { wide: 1 }); hop(5.2, 8, .34); to(5.6, .3, { wide: 0 });
      to(5.7, .3, { yaw: -28, lx: -3, pitch: 0, ly: 0 }); walk(5.9, .9, -12, 3); to(6.5, .2, { yaw: 15, lx: 3 }); to(6.75, .2, { yaw: -28, lx: -3 }); blink(6.3);
      to(6.95, .25, { yaw: 30, lx: 3 }); walk(7.05, .75, 12, 3); to(7.6, .3, { yaw: 0, lx: 0 });
    }),
    g: geo("giraffe"),
    fx(R, v, t) {
      const s = 1 - v("gone"), tw = v("tw");
      rot(R.q(".ztree"), tw * .35 + 1.2 * Math.sin(t * 1.7), 180, 160); // the twig springs back when she picks
      tr(R.q(".znib"), `translate(153 58) scale(${f(Math.max(.01, s))}) rotate(${f(4 * Math.sin(t * 2.6) + tw * .5)}) translate(-153 -58)`);
      rot(R.q(".zleaf"), 5 * Math.sin(t * 3) + tw * .6, 157, 57);
      const h = R.q(".zhleaf"); op(h, v("hl") > .5 ? 1 : 0); tr(R.q(".zhl"), `scale(1 ${f(Math.max(.02, 1 - v("ls")))})`);
    },
  },
};

// Out of energy (Marek, 2026-12-06: "right in the first second, tired, falls to the ground, then just stays there
// sleeping", in the feel of Duolingo's sleeping Duo), the same for every tutor: heavy eyes, a sway, the legs give out and
// it slumps down heavy onto the ground, head tipped, a soft bounce; the eyes close into sleeping curves (and get a little
// smaller, so the face doesn't look too big on the lying body) and it breathes slowly, z z z. The fall plays once
// (0..hold), then only hold..dur loops: it never gets up again.
export const TIRED = ["penny", "bear", "fox", "cat", "pig", "frog", "panda"];
const ZZZ = `<g class="zzz" opacity="0" style="color:var(--muted)">${`<path d="M0 0h7l-7 8h7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`.repeat(3)}</g>`;
function tired(K) {
  const G = geo(K), pen = K === "penny";
  return {
    hold: 1.45, g: G,
    ...S(4.45, ({ to }) => {
      // a quick wide yawn first, so it reads as tired (not fainted)
      to(0, .14, { mo: 1, lid: 1, sq: -.08, pitch: -8, yaw: 10 }, "o"); to(.3, .12, { mo: 0, sq: 0, pitch: 4, lid: .7, ly: 2 }, "i");
      to(.3, .2, { yaw: 16 }); to(.36, .16, { roll: 7, lean: -5 }); to(.52, .12, { roll: -4, lean: 4 });
      // the slump: down onto the ground, the feet tuck under, the head tips over, the ears flop, Penny's cap slips
      to(.6, .2, { sq: .22, y: 2, ftg: 1, tip: -8, roll: -6, lean: 0, pitch: 16, al: -12, ar: -42, lid: .9 }, "i");
      to(.8, .1, { sq: .12, y: 0 }, "o"); to(.9, .16, { sq: .2, y: 2 }, "i"); to(1.06, .14, { sq: .18 });
      to(.7, .5, { drp: 1 }, "b"); to(.8, .3, { cap: 1 }, "b");
      to(.92, .25, { slp: 1, lid: 0 }); to(1.1, .35, { zz: 1 });
      // asleep: holds, slow deep breaths with a little nod
      const rest = { lid: 0, yaw: 16, pitch: 16, ly: 2, roll: -6, lean: 0, sq: .18, y: 2, ftg: 1, tip: -8, al: -12, ar: -42, slp: 1, zz: 1, drp: 1, cap: 1 };
      to(1.45, 0, rest);
      to(1.45, .75, { sq: .22, pitch: 19 }); to(2.2, .75, { sq: .15, pitch: 14 }); to(2.95, .75, { sq: .22, pitch: 19 }); to(3.7, .75, { sq: .18, pitch: 16 });
      to(4.45, 0, rest);
    }),
    fx(R, v, t, c) {
      // sleeping eyes: the happy arc turned over (a soft closed curve) in place of the open eye, a little smaller
      const sl = cl(v("slp"), 0, 1), es = 1 - .22 * sl;
      if (sl > .01) R.eyes.forEach((e, i) => {
        const [ex, ey] = G.eyes[i], ay = K === "frog" ? ey + 13 : ey;
        op(e.o, 1 - sl); op(e.h, sl); const fy = ey + (pen ? 4 : 1); tr(e.h, `translate(0 ${fy}) scale(1 -.8) translate(0 ${-fy})`); if (K === "panda") e.h.setAttribute("stroke", "#fff"); // on her black patches
        e.g.setAttribute("transform", `${e.g.getAttribute("transform")} translate(${ex} ${ay}) scale(${f(es)}) translate(${-ex} ${-ay})`);
      });
      // the frog's eyes sit in bumps: they shrink with them
      if (K === "frog") R.qa(".zfc > .zb").forEach(e => { const x = +e.getAttribute("cx"), y = +e.getAttribute("cy"); tr(e, `translate(${x} ${y + 13}) scale(${f(es)}) translate(${-x} ${-y - 13})`); }); // shrink towards the body, so they stay on it
      R.ft.forEach(e => op(e, 1 - cl(v("ftg"), 0, 1))); // the feet tuck under
      // the ears flop down and out, each round its own base
      const dr = v("drp"); if (dr) for (const { e, u } of R.er) { const px = G.cx + u * (pen ? .7 : .62), py = G.ey + (pen ? 8 : 4); e.setAttribute("transform", `${e.getAttribute("transform")} rotate(${f(Math.sign(u) * (pen ? 12 : 26) * dr)} ${px} ${py})`); }
      if (pen) tr(R.q(".zcap"), `translate(${f(-4 * v("cap"))} ${f(-2 * v("cap"))}) rotate(${f(-13 * v("cap"))} 100 40)`); // Penny's cap slips crooked (never over her eyes)
      if (K === "frog") { const md = frogMouth(cl(v("mo"), 0, 1)); R.qa(".zfm").forEach(e => e.setAttribute("d", md)); }
      const z = v("zz"), zg = R.q(".zzz"); op(zg, z);
      [...zg.children].forEach((e, i) => { const p = (t * .67 + i / 3) % 1; tr(e, `translate(${f(c.X + 138 + 16 * p + 5 * Math.sin(p * 6))} ${f(c.Y + (pen ? 70 : 84) - 46 * p)}) scale(${f(.7 + .9 * p)})`); op(e, Math.sin(Math.PI * p)); });
    },
  };
}
for (const K of TIRED) { ACT[K + "Tired"] = tired(K); DRAW[K + "Tired"] = () => at(K === "penny" ? 40 : 42, (K === "penny" ? pennyRig({}) : pal(K)) + ZZZ); }

// What each scene can cover while it plays (props and moves included), in its 200 x 180 box: [x0, y0, x1, y1]. The
// map keeps this clear of every level. Measured from the poses: every part, every 0.05 s of the story (2026-12-04; the panda's bamboo counted only inside its clip; Penny's box covers all four of her scenes).
const BOX = {
  penny: [24, -6, 203, 176], fox: [3, 33, 194, 176], redpanda: [28, 24, 197, 176], frog: [24, 10, 201, 176], panda: [46, 53, 207, 176],
  penguin: [28, 21, 208, 176], cat: [0, 33, 194, 176], pig: [31, -25, 214, 176], hippo: [18, 41, 178, 176], parrot: [35, 5, 182, 176], chick: [27, 34, 213, 176], bear: [35, 7, 204, 176], giraffe: [27, 22, 189, 176],
};
export const zooBox = k => BOX[k] || [20, 0, 200, 176];

// Each animal: its palette colour (1 violet, 2 orange, 3 green, 4 blue, 5 pink, 6 gold) and whether it is a tutor today.
export const ZOO = {
  penny: { ch: 1, tutor: true }, fox: { ch: 2, tutor: true }, redpanda: { ch: 2 }, frog: { ch: 3, tutor: true }, panda: { ch: 3, tutor: true },
  penguin: { ch: 4 }, cat: { ch: 4, tutor: true }, pig: { ch: 5, tutor: true }, hippo: { ch: 5 }, parrot: { ch: 5 }, chick: { ch: 6 }, bear: { ch: 6, tutor: true }, giraffe: { ch: 6 },
};
// Guests come in this order (colours interleaved, so neighbours rarely clash).
const ORDER = ["chick", "penguin", "fox", "parrot", "pig", "frog", "bear", "cat", "redpanda", "hippo", "panda", "giraffe", "penny"];
// tutor, guest, guest, tutor, …: guests in the tutor's own colour are skipped (the tutor owns its colour on this map),
// and two neighbouring chapters never share a colour.
export function zooCast(tutor, n) {
  const me = ZOO[tutor] ? tutor : "penny", pool = ORDER.filter(k => k !== me && ZOO[k].ch !== ZOO[me].ch), out = [];
  let q = [...pool];
  for (let i = 0; i < n; i++) {
    if (i % 3 === 0) { out.push(me); continue; }
    if (!q.length) q = [...pool];
    let j = q.findIndex(k => ZOO[k].ch !== ZOO[out[i - 1]].ch && (i % 3 !== 2 || ZOO[k].ch !== ZOO[me].ch));
    out.push(q.splice(Math.max(0, j), 1)[0]);
  }
  return out;
}
export const zooColour = (i, tutor) => `var(--ch${ZOO[zooCast(tutor, i + 1)[i]].ch})`;
// Penny has several scenes: n (the chapter's number) picks which, so each time she comes back on the map it's another
const PENNY = ["penny", "pennyPlane", "pennyBubbles", "pennyPlant"];
export const zooScene = (k, cls = "", n = 0) => {
  const d = k === "penny" ? PENNY[((n % PENNY.length) + PENNY.length) % PENNY.length] : k;
  const base = d.endsWith("Tired") ? ` z-${d.slice(0, -5)}` : ""; // the tutor's own colours
  return `<svg class="zoo z-${d}${d !== k ? ` z-${k}` : ""}${base} ${cls}" viewBox="0 0 200 180" aria-hidden="true" focusable="false">${(DRAW[d] || DRAW.penny)()}</svg>`;
};

// Playing: one frame loop for every animal on screen. course.js starts an animal when it scrolls into view and stops it
// when it leaves; phase (ms) keeps neighbours out of step. globalThis.__zooT (ms) freezes every animal at one moment
// (the dev gallery and screenshots use it).
const LIVE = new Map(), T0 = typeof performance !== "undefined" ? performance.now() : 0;
let RAF = 0;
const kind = svg => [...svg.classList].find(c => c.startsWith("z-") && ACT[c.slice(2)])?.slice(2);
export function zooPose(svg, s) { const k = kind(svg); if (k) pose(svg, ACT[k], ACT[k].hold != null ? zooT(ACT[k], Math.max(0, s)) : ((s % ACT[k].dur) + ACT[k].dur) % ACT[k].dur); }
export const zooDur = k => ACT[k]?.dur || 8;
export function zooPlay(svg, phase = 0) {
  const k = svg && kind(svg);
  if (!k || LIVE.has(svg)) return;
  // an act with a hold (the tired tutor) starts from its beginning the first time it plays, and only then: scrolled
  // away and back, it is still asleep
  LIVE.set(svg, { A: ACT[k], ph: ACT[k].hold != null ? (svg._t0 ??= T0 - performance.now()) : phase });
  if (!RAF) RAF = requestAnimationFrame(tick);
}
export function zooStop(svg) { LIVE.delete(svg); }
// time in the act: loops, or for an act with a hold, its start once and then hold..dur round and round
const zooT = (A, s) => A.hold != null && s > A.hold ? A.hold + (s - A.hold) % (A.dur - A.hold) : s % A.dur;
function tick(now) {
  RAF = 0;
  for (const [svg, o] of LIVE) {
    if (!svg.isConnected) { LIVE.delete(svg); continue; }
    const ms = typeof globalThis.__zooT === "number" ? globalThis.__zooT : now - T0 + o.ph;
    pose(svg, o.A, zooT(o.A, ms / 1000));
  }
  if (LIVE.size) RAF = requestAnimationFrame(tick);
}
