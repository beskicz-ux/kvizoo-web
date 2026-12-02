// The iPhone app (Capacitor shell in kvizoo-ios) only: status bar, keyboard, tab-bar haptics and the App Store rating prompt.
// No bundler, so the plugins are reached through window.Capacitor.Plugins, which the native side fills in before the page
// loads. On the web every function here does nothing.
import { store, haptic } from "./util.js";

const plugins = () => (globalThis.Capacitor?.isNativePlatform?.() && globalThis.Capacitor.Plugins) || null;
export const isNative = () => !!plugins();
const call = (name, method, opts) => { try { plugins()?.[name]?.[method]?.(opts)?.catch?.(() => { }); } catch (e) { } };

// The status bar text follows the theme the app actually shows: forced light/dark in Settings, otherwise the system's.
// "DARK" is Capacitor's name for light text on a dark background.
function syncStatusBar() {
  const th = document.documentElement.dataset.theme;
  const dark = th === "dark" || (!th && matchMedia("(prefers-color-scheme: dark)").matches);
  call("StatusBar", "setStyle", { style: dark ? "DARK" : "LIGHT" });
}

export function initNative() {
  if (!isNative()) return;
  document.documentElement.classList.add("native");
  syncStatusBar();
  new MutationObserver(syncStatusBar).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", syncStatusBar);
  // The web view shrinks above the keyboard (Keyboard resize: native), so the bottom tab bar would ride on top of it
  // and cover the field. Hide it while typing, as iOS apps do.
  addEventListener("keyboardWillShow", () => document.documentElement.classList.add("kb"));
  addEventListener("keyboardWillHide", () => document.documentElement.classList.remove("kb"));
  // A light tick when switching tabs in the bottom bar, like UITabBar.
  document.getElementById("nav")?.addEventListener("click", e => { if (e.target.closest("a")) haptic("select"); });
}

// The App Store rating prompt (SKStoreReviewController): only on the end screen of a level the student just finished for
// the first time, and once per milestone (3rd, 10th and 30th finished level). iOS shows it at most 3 times a year anyway
// and may skip it. Never at launch, never during a lesson.
const MILESTONES = [3, 10, 30];
export function levelFinished(key, goodRound) {
  const done = store.get("lvDone", []);
  if (done.includes(key)) return;
  done.push(key); store.set("lvDone", done.slice(-200));
  if (!isNative() || !goodRound) return;
  const asked = store.get("rateAsked", []);
  const m = MILESTONES.filter(n => done.length >= n && !asked.includes(n)).pop();
  if (!m) return;
  // After the celebration has played (about 2.5 s), and only if the student is still looking at the end screen.
  setTimeout(() => {
    if (!document.querySelector(".done-screen")) return;
    store.set("rateAsked", [...asked, ...MILESTONES.filter(n => n <= m)]);
    call("AppReview", "requestReview");
  }, 2500);
}
