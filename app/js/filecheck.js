// Checks a file the moment it is picked, before anything is uploaded or built (2026-12-05: a student's first course must never
// "fail"). What can be known from the file itself is said at once, in one calm line, and the other files go on as normal:
//   empty   no bytes, or a document with no words and no pictures in it
//   type    a kind of file the builder can't read (Keynote, Pages, a zip...)
//   fake    the name says PDF/Word/PowerPoint but the bytes say otherwise
//   locked  a PDF that needs a password to open, or a password-protected Word/PowerPoint (Office keeps those as an encrypted package)
// and one note that keeps the file:
//   scan    a PDF with no text layer (only pictures): the builder reads it from the pictures, but a version with text is better
// tooShort() then looks at all the files together: too few words to make even one lesson.
// Pure functions on File/Blob, so Node's tests run them on the fixtures in fixtures/bad-files/.
import { validFile, DOC_TYPES, zipEntry } from "./forecast.js";

const SUPPORTED = ["pdf", "pptx", "ppt", ...DOC_TYPES];
// Under this many letters across every file there is not enough for one lesson (a lesson covers 3 to 10 slides). Pages whose
// words can't be counted here (PDF, old Office) count as PAGE_LETTERS each, so they never trip it.
export const MIN_LETTERS = 300, PAGE_LETTERS = 600;

const letterCount = s => (String(s).match(/\p{L}/gu) || []).length;
const extOf = name => String(name).split(".").pop().toLowerCase();

export async function checkFile(file) {
  const ext = extOf(file.name);
  if (!file.size) return { ok: false, code: "empty" };
  if (!SUPPORTED.includes(ext)) return { ok: false, code: "type" };
  const buf = new Uint8Array(await file.arrayBuffer());
  // A password-protected .docx/.pptx is not a zip at all: Office wraps it in an OLE file holding an "EncryptedPackage" stream.
  if ((ext === "docx" || ext === "pptx") && isOle(buf)) return { ok: false, code: hasUtf16(buf, "EncryptedPackage") ? "locked" : "fake" };
  if (!validFile(file.name, buf.subarray(0, 4))) return { ok: false, code: "fake" };
  if (ext === "pdf") return checkPdf(buf, !!file.photos);
  if (ext === "txt" || ext === "md") {
    const letters = letterCount(decodeText(buf));
    return letters ? { ok: true, letters } : { ok: false, code: "empty" };
  }
  if (ext === "docx" || ext === "pptx") {
    const names = zipNames(buf);
    const parts = ext === "docx" ? ["word/document.xml"] : names.filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n));
    const tag = ext === "docx" ? "w:t" : "a:t", re = new RegExp(`<${tag}(?: [^>]*)?>([^<]*)</${tag}>`, "g");
    let letters = 0;
    for (const p of parts) letters += [...(await zipEntry(buf, p)).matchAll(re)].reduce((a, m) => a + letterCount(m[1]), 0);
    const pictures = names.some(n => /^(word|ppt)\/media\//.test(n));
    if (!letters && !pictures) return { ok: false, code: "empty" };
    return { ok: true, letters: pictures ? null : letters }; // pictures carry words this count can't see
  }
  if (ext === "rtf") {
    const s = new TextDecoder("latin1").decode(buf).replace(/\\'[0-9a-f]{2}/gi, "x").replace(/\\[a-z]+-?\d* ?/gi, "").replace(/[{}]/g, "");
    return { ok: true, letters: /\\pict/.test(new TextDecoder("latin1").decode(buf)) ? null : letterCount(s) };
  }
  return { ok: true, letters: null }; // old .ppt/.doc: LibreOffice reads them on the builder
}

// Is there too little to build a course from? files: { name, pages, letters? } as the upload step keeps them.
// letters null/undefined means "not counted": those pages count as PAGE_LETTERS each.
export function tooShort(files) {
  if (!files.length) return false;
  const total = files.reduce((a, f) => a + (Number.isFinite(f.letters) ? f.letters : Math.max(1, f.pages || 1) * PAGE_LETTERS), 0);
  return total < MIN_LETTERS;
}

/* ---------- PDF ---------- */
// One character per byte, exactly. TextDecoder("latin1") is really Windows-1252, which changes bytes 0x80-0x9F, and those
// sit inside the password hashes (an old R2 PDF that opens fine was called "locked" because of it).
const latin1 = b => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
async function checkPdf(buf, photos) {
  const text = latin1(buf);
  const enc = await pdfLocked(buf, text);
  if (enc) return { ok: false, code: "locked" };
  if (photos) return { ok: true, letters: null }; // the student's own photos, joined on this page: pictures by design
  const all = text + "\n" + await objectStreams(buf, text);
  // A text layer needs a font object (pages often carry an empty "/Font << >>", which says nothing). Scanner OCR adds one too
  // (an invisible "GlyphLessFont"), so an OCR'd scan counts as text.
  if (!/\/BaseFont\b|\/Type\s*\/Font\b/.test(all)) return { ok: true, letters: null, note: "scan" };
  return { ok: true, letters: null };
}
// Compressed object streams (newer exporters keep fonts and pages in them), inflated and joined.
async function objectStreams(buf, text) {
  if (typeof DecompressionStream === "undefined") return "";
  let out = "";
  for (const m of text.matchAll(/\/Type\s*\/ObjStm\b/g)) {
    const objStart = text.lastIndexOf(" obj", m.index), kw = text.indexOf("stream", m.index);
    if (objStart < 0 || kw < 0 || !/\/FlateDecode/.test(text.slice(objStart, kw))) continue;
    let start = kw + 6;
    if (text[start] === "\r") start++;
    if (text[start] === "\n") start++;
    let end = text.indexOf("endstream", start);
    if (end < 0) continue;
    while (end > start && (text[end - 1] === "\n" || text[end - 1] === "\r")) end--;
    try { out += latin1(new Uint8Array(await new Response(new Blob([buf.subarray(start, end)]).stream().pipeThrough(new DecompressionStream("deflate"))).arrayBuffer())) + "\n"; } catch { }
  }
  return out;
}

// True when the PDF is encrypted AND the empty user password doesn't open it. A PDF that is only restricted (no printing,
// no copying: common on university slides) opens with the empty password, so it is fine. Unknown cases say false: the
// builder is the last check, and a wrong "locked" would turn away a good file.
export async function pdfLocked(buf, text = latin1(buf)) {
  const refs = [...text.matchAll(/\/Encrypt\s+(\d+)\s+(\d+)\s+R/g)];
  let dict = null;
  if (refs.length) {
    // The same object number can be written more than once (incremental saves): the encryption dictionary is the last one
    // that has a /Filter and an /O before its "endobj", never a content stream that happens to share the number.
    const [, n, g] = refs[refs.length - 1];
    for (const m of text.matchAll(new RegExp(`(?:^|[^0-9])${n}\\s+${g}\\s+obj\\b`, "g"))) {
      const end = text.indexOf("endobj", m.index), body = text.slice(m.index, end < 0 ? m.index + 4000 : end);
      if (!/\bstream\b/.test(body) && /\/Filter\b/.test(body) && /\/O\s*[<(]/.test(body)) dict = body;
    }
  } else {
    const i = text.search(/\/Encrypt\s*<</);
    if (i >= 0) dict = text.slice(i, i + 4000);
  }
  if (dict == null) return false;
  if (!/\/Filter\s*\/Standard\b/.test(dict)) return true; // certificate (public-key) security: never opens without the key
  const num = k => { const m = new RegExp(`/${k}\\s+(-?\\d+)`).exec(dict); return m ? +m[1] : null; };
  const R = num("R"), P = num("P"), len = (num("Length") || 40) / 8;
  const O = pdfStr(dict, "O"), U = pdfStr(dict, "U");
  if (!R || !O || !U || P == null) return false;
  try {
    if (R >= 5) {
      if (!globalThis.crypto?.subtle) return false;
      const want = U.subarray(0, 32), salt = U.subarray(32, 40);
      const got = R === 5 ? new Uint8Array(await crypto.subtle.digest("SHA-256", salt)) : await hash2B(new Uint8Array(0), salt, new Uint8Array(0));
      return !eq(got, want);
    }
    const id = pdfId(text);
    if (!id) return false;
    const p = new Uint8Array(4); new DataView(p.buffer).setInt32(0, P, true);
    const meta = R >= 4 && /\/EncryptMetadata\s+false/.test(dict) ? [0xff, 0xff, 0xff, 0xff] : [];
    const n = R === 2 ? 5 : Math.min(16, len);
    let key = md5(cat(PAD, O.subarray(0, 32), p, id, meta));
    if (R >= 3) for (let i = 0; i < 50; i++) key = md5(key.subarray(0, n));
    key = key.subarray(0, n);
    if (R === 2) return !eq(rc4(key, PAD), U.subarray(0, 32));
    let x = rc4(key, md5(cat(PAD, id)));
    for (let i = 1; i <= 19; i++) x = rc4(key.map(b => b ^ i), x);
    return !eq(x, U.subarray(0, 16));
  } catch { return false; }
}
const PAD = Uint8Array.from([0x28, 0xBF, 0x4E, 0x5E, 0x4E, 0x75, 0x8A, 0x41, 0x64, 0x00, 0x4E, 0x56, 0xFF, 0xFA, 0x01, 0x08, 0x2E, 0x2E, 0x00, 0xB6, 0xD0, 0x68, 0x3E, 0x80, 0x2F, 0x0C, 0xA9, 0xFE, 0x64, 0x53, 0x69, 0x7A]);
const cat = (...xs) => { const out = new Uint8Array(xs.reduce((a, x) => a + x.length, 0)); let o = 0; for (const x of xs) { out.set(x, o); o += x.length; } return out; };
const eq = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);
// A PDF string value of /key in a dictionary: <hex> or (literal with escapes).
function pdfStr(dict, key) {
  const m = new RegExp(`/${key}\\s*([<(])`).exec(dict);
  return m ? readStr(dict, m.index + m[0].length - 1) : null;
}
function readStr(s, i) {
  if (s[i] === "<") { const h = s.slice(i + 1, s.indexOf(">", i)).replace(/\s/g, ""); return Uint8Array.from((h.length % 2 ? h + "0" : h).match(/../g) || [], x => parseInt(x, 16)); }
  const out = []; let depth = 0;
  for (let k = i; k < s.length; k++) {
    const c = s[k];
    if (c === "\\") {
      const d = s[++k], map = { n: 10, r: 13, t: 9, b: 8, f: 12 };
      if (d in map) out.push(map[d]);
      else if (/[0-7]/.test(d)) { let o = d; while (o.length < 3 && /[0-7]/.test(s[k + 1])) o += s[++k]; out.push(parseInt(o, 8) & 255); }
      else if (d === "\r") { if (s[k + 1] === "\n") k++; }
      else if (d !== "\n") out.push(d.charCodeAt(0));
      continue;
    }
    if (c === "\r") { out.push(10); if (s[k + 1] === "\n") k++; continue; } // a bare line end inside a string is one \n
    if (c === "(") { if (depth++ === 0) continue; }
    else if (c === ")") { if (--depth === 0) break; }
    out.push(c.charCodeAt(0) & 255);
  }
  return Uint8Array.from(out);
}
function pdfId(text) {
  const ids = [...text.matchAll(/\/ID\s*\[\s*([<(])/g)];
  if (!ids.length) return null;
  const m = ids[ids.length - 1];
  return readStr(text, m.index + m[0].length - 1);
}
function rc4(key, data) {
  const s = Uint8Array.from({ length: 256 }, (_, i) => i);
  for (let i = 0, j = 0; i < 256; i++) { j = (j + s[i] + key[i % key.length]) & 255; [s[i], s[j]] = [s[j], s[i]]; }
  const out = new Uint8Array(data.length);
  for (let k = 0, i = 0, j = 0; k < data.length; k++) { i = (i + 1) & 255; j = (j + s[i]) & 255; [s[i], s[j]] = [s[j], s[i]]; out[k] = data[k] ^ s[(s[i] + s[j]) & 255]; }
  return out;
}
// PDF 2.0 Algorithm 2.B (revision 6): the password hash. AES-128-CBC via WebCrypto adds one block of padding, which is cut off.
export async function hash2B(pwd, salt, udata) {
  const sub = crypto.subtle;
  let K = new Uint8Array(await sub.digest("SHA-256", cat(pwd, salt, udata)));
  for (let round = 0; ; round++) {
    const one = cat(pwd, K, udata), K1 = new Uint8Array(one.length * 64);
    for (let i = 0; i < 64; i++) K1.set(one, i * one.length);
    const aes = await sub.importKey("raw", K.subarray(0, 16), "AES-CBC", false, ["encrypt"]);
    const E = new Uint8Array(await sub.encrypt({ name: "AES-CBC", iv: K.subarray(16, 32) }, aes, K1)).subarray(0, K1.length);
    const mod = E.subarray(0, 16).reduce((a, b) => a + b, 0) % 3;
    K = new Uint8Array(await sub.digest(["SHA-256", "SHA-384", "SHA-512"][mod], E));
    if (round >= 63 && E[E.length - 1] <= round - 32) break;
  }
  return K.subarray(0, 32);
}
// MD5 (RFC 1321), only for the old PDF password check: WebCrypto has no MD5.
export function md5(bytes) {
  const S = [7, 12, 17, 22, 5, 9, 14, 20, 4, 11, 16, 23, 6, 10, 15, 21], T = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  const n = bytes.length, words = ((n + 8) >> 6) + 1, m = new Uint32Array(words * 16);
  for (let i = 0; i < n; i++) m[i >> 2] |= bytes[i] << ((i % 4) * 8);
  m[n >> 2] |= 0x80 << ((n % 4) * 8);
  m[words * 16 - 2] = (n * 8) >>> 0; m[words * 16 - 1] = Math.floor(n / 2 ** 29);
  let a = 0x67452301, b = 0xefcdab89, c = 0x98badcfe, d = 0x10325476;
  for (let o = 0; o < m.length; o += 16) {
    let A = a, B = b, C = c, D = d;
    for (let i = 0; i < 64; i++) {
      let f, g;
      if (i < 16) { f = (B & C) | (~B & D); g = i; } else if (i < 32) { f = (D & B) | (~D & C); g = (5 * i + 1) % 16; } else if (i < 48) { f = B ^ C ^ D; g = (3 * i + 5) % 16; } else { f = C ^ (B | ~D); g = (7 * i) % 16; }
      const tmp = D; D = C; C = B;
      const x = (A + f + T[i] + m[o + g]) >>> 0, s = S[(i >> 4) * 4 + (i % 4)];
      B = (B + ((x << s) | (x >>> (32 - s)))) >>> 0; A = tmp;
    }
    a = (a + A) >>> 0; b = (b + B) >>> 0; c = (c + C) >>> 0; d = (d + D) >>> 0;
  }
  const out = new Uint8Array(16), v = new DataView(out.buffer);
  [a, b, c, d].forEach((w, i) => v.setUint32(i * 4, w, true));
  return out;
}

/* ---------- zip and OLE ---------- */
const isOle = b => b[0] === 0xD0 && b[1] === 0xCF && b[2] === 0x11 && b[3] === 0xE0;
function hasUtf16(buf, word) {
  const w = Uint8Array.from([...word].flatMap(c => [c.charCodeAt(0), 0]));
  outer: for (let i = 0; i + w.length <= buf.length; i++) { for (let k = 0; k < w.length; k++) if (buf[i + k] !== w[k]) continue outer; return true; }
  return false;
}
// Every file name in a zip's central directory.
function zipNames(buf) {
  const v = new DataView(buf.buffer, buf.byteOffset, buf.byteLength), dec = new TextDecoder("utf-8"), out = [];
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) if (v.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) return out;
  let p = v.getUint32(eocd + 16, true);
  for (let k = v.getUint16(eocd + 10, true); k > 0 && p + 46 <= buf.length && v.getUint32(p, true) === 0x02014b50; k--) {
    const nl = v.getUint16(p + 28, true), xl = v.getUint16(p + 30, true), cl = v.getUint16(p + 32, true);
    out.push(dec.decode(buf.subarray(p + 46, p + 46 + nl)));
    p += 46 + nl + xl + cl;
  }
  return out;
}
function decodeText(buf) {
  if (buf[0] === 0xFF && buf[1] === 0xFE) return new TextDecoder("utf-16le").decode(buf.subarray(2));
  if (buf[0] === 0xFE && buf[1] === 0xFF) return new TextDecoder("utf-16be").decode(buf.subarray(2));
  return new TextDecoder("utf-8").decode(buf);
}
