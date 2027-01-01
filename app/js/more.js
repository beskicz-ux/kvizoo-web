// "Add materials" on the materials page (Anna, 2026-12-11: "can slides be added during the course? learning as you go?").
// The student picks files; each is checked and counted like on the first upload, uploaded onto their course's order (pc-api
// more_url), then more_go hands them to the builder. It plans them as new levels after the existing ones (a minute or two);
// this page shows it working and reloads the course when the new levels are there. Pictures become one PDF, as on upload.
import { $, esc, api, courseApi, toast } from "./util.js";
import { t, errText } from "./i18n.js";
import { countPages, ACCEPT, slidesOf } from "./forecast.js";
import { checkFile } from "./filecheck.js";
import { isImage, isPhoto, imagesToPdfs } from "./images.js";

let watching = null; // one poll at a time, whichever page started it

export async function addMaterials({ box, btn, token, onDone }) {
  // a paying account adds as much as it wants (2027-01-01); pc-course takes those uploads
  const [st, lim] = await Promise.all([api("more_state", { session: token }).catch(() => null), courseApi("limits", { session: token }).catch(() => ({ max: 250 }))]);
  if (!st?.can) return say(box, t("moreOff"));
  if (st.busy) return watch({ box, btn, token, onDone });
  st.noCap = lim.max === null;
  const input = document.createElement("input");
  input.type = "file"; input.multiple = true; input.accept = `${ACCEPT},image/*`; input.hidden = true;
  document.body.appendChild(input);
  input.onchange = () => { const files = [...input.files]; input.remove(); if (files.length) upload(files, { box, btn, token, onDone, st }); };
  input.click();
}

const say = (box, html, cls = "") => { if (box) box.innerHTML = `<p class="more-say ${cls}">${html}</p>`; };

async function upload(picked, { box, btn, token, onDone, st }) {
  btn.disabled = true;
  const lines = [], line = (name, msg) => { lines.push(`<li><b>${esc(name)}</b> ${esc(msg)}</li>`); };
  const show = head => { box.innerHTML = `<p class="more-say">${head}</p>${lines.length ? `<ul class="more-list">${lines.join("")}</ul>` : ""}`; };
  let slides = st.slides || 0, sent = 0;
  try {
    const imgs = picked.filter(isImage), docs = picked.filter(f => !isImage(f));
    // pictures picked together are one PDF: photos of notes (count 3 slides a page) apart from screenshots and saved slides
    for (const [group, photos, key] of [[imgs.filter(isPhoto), true, "photosPdf"], [imgs.filter(f => !isPhoto(f)), false, "imagesPdf"]]) {
      if (!group.length) continue;
      const pdfs = await imagesToPdfs(group, (part, n) => t(key, { n }) + (part ? ` (${part})` : ""), () => { }, photos);
      for (const f of pdfs) { if (photos) f.photos = true; docs.push(f); }
    }
    for (const file of docs) {
      show(esc(t("moreUploading", { x: sent + 1, y: docs.length })));
      if (file.size > 50 * 1024 * 1024) { line(file.name, errText("too_big")); continue; }
      const chk = await checkFile(file);
      if (!chk.ok) { line(file.name, t("fc_" + chk.code)); continue; }
      const { pages } = await countPages(file), photos = !!file.photos, n = slidesOf(file.name, pages, photos);
      if (!st.noCap && slides + n > (st.max || 250)) { line(file.name, errText("too_many_pages")); continue; }
      let path = null;
      try {
        const r = await (st.noCap ? courseApi : api)("more_url", { session: token, name: file.name, size: file.size, pages, ...(photos ? { photos } : {}) });
        path = r.path;
        await new Promise((res, rej) => {
          const x = new XMLHttpRequest(); x.open("PUT", r.url); x.setRequestHeader("Content-Type", r.mime);
          x.onload = () => x.status < 300 ? res() : rej(Object.assign(new Error("server"), { code: "server" }));
          x.onerror = () => rej(Object.assign(new Error("offline"), { code: "offline" }));
          x.send(file);
        });
        slides += n; sent++;
      } catch (e) {
        if (path) api("more_remove", { session: token, path }).catch(() => { });
        line(file.name, errText(e.code || "server"));
      }
    }
    if (!sent) { btn.disabled = false; return show(esc(t("moreNone"))); }
    await api("more_go", { session: token });
    watch({ box, btn, token, onDone, lines });
  } catch (e) { btn.disabled = false; show(esc(errText(e.code || "server"))); }
}

// Polls every 8 s while the builder plans the files; a done plan reloads the course, a failed one names the files.
function watch({ box, btn, token, onDone, lines = [] }) {
  btn.disabled = true;
  box.innerHTML = `<div class="more-busy"><i class="more-spin" aria-hidden="true"></i><p>${esc(t("moreBusy"))}</p></div>${lines.length ? `<ul class="more-list">${lines.join("")}</ul>` : ""}`;
  if (watching) clearTimeout(watching);
  const started = Date.now();
  const tick = async () => {
    watching = null;
    if (!box.isConnected) return; // left the page: the course picks up the new levels on its next load
    const st = await api("more_state", { session: token }).catch(() => null);
    if (st && !st.busy) {
      btn.disabled = false;
      if (st.failed?.length) return say(box, esc(t("moreFailed", { files: st.failed.join(", ") })), "bad");
      toast(t("moreDone"));
      return onDone();
    }
    if (Date.now() - started > 20 * 60e3) return say(box, esc(t("moreSlow"))); // the builder is down or busy: it still runs later
    watching = setTimeout(tick, 8000);
  };
  watching = setTimeout(tick, 8000);
}
