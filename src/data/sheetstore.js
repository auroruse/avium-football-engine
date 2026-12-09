// EVERY MATCH'S SHEET, KEPT BESIDE ITS TOURNAMENT'S SAVE. A result's sheet is every man's figures of the match (playerData,
// src/sim/core.ts matchRecord), about 9 KB, and a season is nearly a thousand matches: too much for a tournament's save
// in browser storage, which leaves it out (App.tsx slimResult). So a tournament reopened on another day had its scores
// and tables and no match report behind any of them. The sheets live here, in IndexedDB, under the key a result names in
// `pk`, and are read back when a report is opened or the season file is written.
//
// As the jobs are (jobstore.js), nothing here is required: with no IndexedDB a reopened tournament has no reports and
// says so. A sheet goes SHEET_DAYS after it was written.
const DB = "afe-sheets", ST = "sheets", SHEET_DAYS = 400;
let dbp = null;
const open = () => (dbp ??= new Promise((res, rej) => {
  if (typeof indexedDB === "undefined") { rej(new Error("No IndexedDB")); return; }
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
export const sheetKey = () => Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
// Keep sheets: [[key, sheet]].
export function keepSheets(pairs) {
  const at = Date.now();
  open().then(db => { const tx = db.transaction(ST, "readwrite"), s = tx.objectStore(ST); for (const [k, v] of pairs) s.put({ at, v }, k); return done(tx); }).catch(() => {});
}
// The sheets under these keys, as a Map; a key with nothing kept is left out.
export async function sheetsFor(keys) {
  try {
    const db = await open(), s = db.transaction(ST, "readonly").objectStore(ST);
    const got = await Promise.all(keys.map(k => new Promise(res => { const r = s.get(k); r.onsuccess = () => res(r.result?.v ?? null); r.onerror = () => res(null); })));
    return new Map(keys.map((k, i) => [k, got[i]]).filter(([, v]) => v));
  } catch { return new Map(); }
}
// Sheets older than SHEET_DAYS go, once a session.
export async function pruneSheets() {
  try {
    const db = await open(), tx = db.transaction(ST, "readwrite"), s = tx.objectStore(ST), cut = Date.now() - SHEET_DAYS * 864e5;
    s.openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; if (!(c.value?.at > cut)) c.delete(); c.continue(); };
    await done(tx);
  } catch { /* nothing kept, nothing to prune */ }
}
