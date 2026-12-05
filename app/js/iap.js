// In-App Purchase in the iPhone app (2026-12-02, all payments through the App Store). The native side is KvizooStorePlugin.swift
// in kvizoo-ios (StoreKit 2); pc-api iap_verify checks each transaction with Apple and sets the plan in the same pro_* fields
// a web plan uses. A transaction is finished on the phone only once pc-api took it (or refused it for good), so a purchase
// the server didn't hear about comes back at the next launch or restore.
import { api } from "./util.js";
import { isApp } from "./push.js";

// Same ids as supabase/functions/pc-api/appstore.js and REVIEW-NOTES.md in kvizoo-ios. Plus ("pro") and Max, monthly and yearly
// (pricing of 2026-12-03); Plus yearly has a 7-day trial, set in App Store Connect.
export const PRODUCT_OF = { pro: "com.kvizoo.app.pro.monthly", max: "com.kvizoo.app.max.monthly", pro_year: "com.kvizoo.app.pro.yearly", max_year: "com.kvizoo.app.max.yearly" };
const plugin = () => (isApp() ? globalThis.Capacitor?.Plugins?.KvizooStore || null : null);

// The plans as Apple sells them in this student's storefront: { pro: {displayPrice, price, currency, ...}, max, pro_year, max_year },
// or null when the App Store can't be reached or the monthly products aren't set up (the yearly ones are shown only once Apple has
// them). No price of our own is ever shown in the app.
let prodP = null;
// Why the last load gave nothing (shown small on the store page in the app, 2026-12-05): "none" means the App Store answered
// without our products (App Store Connect: Paid Apps agreement or subscriptions not ready), anything else is StoreKit's error.
export let iapWhy = "";
export function iapProducts() {
  const p = plugin();
  if (!p) return Promise.resolve(null);
  return prodP ||= p.products({ ids: Object.values(PRODUCT_OF) }).then(r => {
    const by = {};
    for (const [plan, id] of Object.entries(PRODUCT_OF)) { const x = (r.products || []).find(y => y.id === id); if (x) by[plan] = x; }
    if (!by.pro || !by.max) { iapWhy = `none (${(r.products || []).map(y => y.id).join(", ") || "0 products"})`; prodP = null; return null; }
    iapWhy = "";
    return by;
  }).catch(e => { iapWhy = String(e?.message || e || "error"); prodP = null; return null; });
}
export const iapAvailable = async () => !!(await iapProducts());

async function deliver(session, t, unlock) {
  const done = () => plugin()?.finish({ transactionId: t.transactionId }).catch(() => { });
  try { const r = await api("iap_verify", { session, jws: t.jws, unlock }); await done(); return r; }
  catch (e) { if (e.status >= 400 && e.status < 500 && e.status !== 401) await done(); throw e; } // offline or 5xx: try again later
}

// Apple's purchase sheet, then pc-api. Returns { status: "purchased" | "pending" | "cancelled", r } (r: iap_verify's answer).
export async function iapBuy(plan, session, accountId) {
  const p = plugin();
  if (!p) throw Object.assign(new Error("iap_off"), { code: "iap_off" });
  let res;
  try { res = await p.buy({ id: PRODUCT_OF[plan], ...(accountId ? { account: accountId } : {}) }); }
  catch (e) { throw Object.assign(new Error("iap_failed"), { code: "iap_failed" }); }
  if (res.status !== "purchased") return { status: res.status };
  return { status: "purchased", r: await deliver(session, res, true) };
}

// Settings > Restore purchases. Returns { found, pro, other }: how many subscriptions Apple knows for this Apple ID, the plan
// after pc-api took them, and whether one of them already belongs to another Kvizoo account.
export async function iapRestore(session) {
  const p = plugin();
  if (!p) throw Object.assign(new Error("iap_off"), { code: "iap_off" });
  const r = await p.restore();
  let pro = null, other = false;
  for (const t of r.transactions || []) {
    try { pro = (await deliver(session, t, false)).pro || pro; }
    catch (e) { if (e.code === "iap_other") other = true; else throw e; }
  }
  return { found: (r.transactions || []).length, pro, other, cancelled: !!r.cancelled };
}

// Renewals, Ask to Buy approvals and purchases left unfinished arrive as "transaction" events; they go to pc-api while a
// student is signed in. onPlan(pro) tells the page the plan changed.
let listening = false;
export function iapListen(getSession, onPlan = () => { }) {
  const p = plugin();
  if (!p || listening) return;
  listening = true;
  p.addListener("transaction", async t => {
    const s = getSession();
    if (!s) return;
    try { onPlan((await deliver(s, t, false)).pro); } catch { /* left unfinished: it comes back at the next launch */ }
  });
}
