// Hears four spoken letters, learnt from the student's own voice (fast.js, 2027-01-01). The browser's recogniser is built for
// sentences: played 24 clearly said letters, it got none ("es" → "pes", "ef" → "Nerf"). Here each letter is said a few times once,
// kept as sound features on the device, and every later word is compared with those. No server, no recording kept or sent.
// No screen and no imports: tests/ear.test.mjs runs it on generated speech.

/* ---------- sound → features, one row per 10 ms ---------- */
const BANDS = 26, CEPS = 13, HOP = .01, WIN = .025, LO = 120, HI = 7600;
const mel = f => 1127 * Math.log(1 + f / 700), hz = m => 700 * (Math.exp(m / 1127) - 1);

export function featurer(rate) {
  const win = Math.round(WIN * rate), hop = HOP * rate;
  let n = 512; while (n < win) n *= 2;
  const hann = Float32Array.from({ length: win }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (win - 1)));
  const edges = Array.from({ length: BANDS + 2 }, (_, i) => hz(mel(LO) + (mel(Math.min(HI, rate * .475)) - mel(LO)) * i / (BANDS + 1)) * n / rate);
  const re = new Float32Array(n), im = new Float32Array(n), cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = Math.sin(2 * Math.PI * i / n); }
  const dct = Array.from({ length: CEPS }, (_, k) => Float32Array.from({ length: BANDS }, (_, j) => Math.cos(Math.PI * k * (j + .5) / BANDS)));
  function fft() {
    for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let len = 2; len <= n; len *= 2) for (let i = 0, h = len / 2, s = n / len; i < n; i += len) for (let j = 0; j < h; j++) {
      const c = cos[j * s], d = -sin[j * s], a = i + j, b = a + h, x = re[b] * c - im[b] * d, y = re[b] * d + im[b] * c;
      re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
    }
  }
  // → { bands: log energy per band, db: how loud the speech range is }
  const frame = (x, at) => {
    re.fill(0); im.fill(0);
    for (let i = 0; i < win; i++) re[i] = (x[at + i] - (i || at ? .95 * (x[at + i - 1] || 0) : 0)) * hann[i];
    fft();
    const bands = new Float32Array(BANDS); let sum = 0;
    for (let b = 0; b < BANDS; b++) {
      const l = edges[b], m = edges[b + 1], r = edges[b + 2]; let e = 0;
      for (let k = Math.ceil(l); k <= r && k < n / 2; k++) e += (re[k] * re[k] + im[k] * im[k]) * (k < m ? (k - l) / (m - l) : (r - k) / (r - m));
      bands[b] = e / win; sum += bands[b];
    }
    return { bands, db: 10 * Math.log10(sum + 1e-10) };
  };
  return { win, hop, frame, ceps: log => dct.map(d => { let s = 0; for (let j = 0; j < BANDS; j++) s += d[j] * log[j]; return s * Math.sqrt(2 / BANDS); }) };
}

/* ---------- cuts a running microphone into words ---------- */
// on({ rows, ms, start }): one word between two silences, start = when it began (ms since the first sample). level(0..1): how loud now.
export function words({ rate, on, level = () => { } }) {
  const F = featurer(rate), OPEN = 11, CLOSE = 7, HANG = 17, PRE = 4, LONG = 150, QUIETEST = -60;
  let buf = new Float32Array(0), at = 0, n = 0, past = [], floor = null, noise = null, run = 0, quiet = 0, word = null;
  function step(f) {
    n++;
    if (n <= 15) { // the first moments of a microphone are often dead silence: the room is only known after them
      if (n > 5 && (floor === null || f.db < floor)) { floor = f.db; noise = Float32Array.from(f.bands); }
      floor = floor === null ? null : Math.max(floor, QUIETEST); return;
    }
    const up = f.db - floor;
    level(Math.max(0, Math.min(1, up / 40)));
    if (!word) {
      floor = Math.max(QUIETEST, floor + (up < 0 ? up * .3 : Math.min(up * .03, .12))); // falls fast, rises slowly
      if (up < OPEN) noise.forEach((v, b) => { noise[b] += (f.bands[b] - v) * .08; });
      past.push(f); if (past.length > PRE + 3) past.shift();
      run = up > OPEN ? run + 1 : 0;
      if (run >= 3) { word = { frames: [...past], start: (n - past.length) * HOP * 1000, last: past.length }; quiet = 0; past = []; }
      return;
    }
    word.frames.push(f);
    if (up > CLOSE) { quiet = 0; word.last = word.frames.length; } else quiet++;
    const room = word.frames.length > LONG; // a second and a half without a pause: speech or a louder room, no letter
    if (room) { const low = word.frames.slice(-50).reduce((a, b) => b.db < a.db ? b : a); floor = Math.max(QUIETEST, low.db); noise = Float32Array.from(low.bands); }
    if (quiet < HANG && !room) return;
    const w = word, frames = w.frames.slice(0, w.last + 2); word = null; run = 0;
    on({ rows: rows(frames), ms: (w.last - PRE) * HOP * 1000, start: w.start });
  }
  function rows(frames) {
    const peak = Math.max(...frames.map(f => f.db));
    return frames.map(f => {
      const log = f.bands.map((v, b) => Math.log(Math.max(v - noise[b], noise[b] * .3, 1e-9) + 10 ** (peak / 10) * 1e-4 / BANDS)); // the room's hum out, and a floor 40 dB under the voice
      const c = F.ceps(log); c[0] = (f.db - peak) / 6;
      return c;
    });
  }
  return {
    push(x) {
      const j = new Float32Array(buf.length + x.length); j.set(buf); j.set(x, buf.length); buf = j;
      while (at + F.win <= buf.length) { step(F.frame(buf, Math.round(at))); at += F.hop; }
      const cut = Math.max(0, Math.floor(at) - 2); buf = buf.slice(cut); at -= cut;
    },
    now: () => n * HOP * 1000,
  };
}

/* ---------- which letter was it ---------- */
const W = [1.2, 1, 1, 1, 1, 1, 1, .9, .9, .8, .8, .7, .7];
const gap = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) { const d = (a[k] - b[k]) * W[k]; s += d * d; } return Math.sqrt(s); };
// Dynamic time warping: how far apart two words are, whatever their speed. 0 = the same.
export function distance(a, b) {
  const n = a.length, m = b.length, band = Math.max(10, Math.abs(n - m) + 6, Math.round(Math.max(n, m) * .25));
  let prev = new Float64Array(m + 1).fill(Infinity), cur; prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur = new Float64Array(m + 1).fill(Infinity);
    for (let j = Math.max(1, i - band); j <= Math.min(m, i + band); j++) { const d = gap(a[i - 1], b[j - 1]); cur[j] = Math.min(prev[j] + d, cur[j - 1] + d, prev[j - 1] + 2 * d); }
    prev = cur;
  }
  return prev[m] / (n + m);
}
const near = ds => { const s = [...ds].sort((x, y) => x - y); return s.length > 1 ? (s[0] * 2 + s[1]) / 3 : s[0]; };

// taught: one list of words (their rows) per letter. → { i, sure, d, by }: the nearest letter and whether that is good enough.
export function match(rows, taught, limit = Infinity, lead = 1.08) {
  const by = taught.map(ws => near(ws.map(w => distance(rows, w)))), order = by.map((_, i) => i).sort((x, y) => by[x] - by[y]), i = order[0];
  return { i, d: by[i], by, sure: by[i] <= limit && (order.length < 2 || by[order[1]] >= by[i] * lead) };
}
// How different two tries of the same letter are for this voice and microphone: what sounds further off than that is no letter.
export function limitOf(taught) {
  const ds = taught.flatMap(ws => ws.flatMap((w, i) => ws.slice(i + 1).map(v => distance(w, v)))).sort((x, y) => x - y);
  return ds.length ? ds[Math.floor(ds.length * .5)] * 1.7 : Infinity;
}
