// EVERY MATCH'S JOB, KEPT FOR ITS SEASON FILE (src/data/seasonfile.js). A simmed match is a job: its seed and everything
// it was played from (src/sim/core.ts simJob), and the same job plays the same match. The season file carries each
// match's job so whoever reviews a submitted season can play a sample again and see the same results.
//
// A job is about 10 KB, too much for a tournament's save in browser storage, so jobs live in IndexedDB under the key
// a result names in `jk` (its seed and kind, jobKey), and are dropped after JOB_DAYS. Nothing here is required: with no
// IndexedDB the season files go out without jobs and the review says so.
const DB = "afe-jobs", ST = "jobs", JOB_DAYS = 120;
let dbp = null;
const open = () => (dbp ??= new Promise((res, rej) => {
  if (typeof indexedDB === "undefined") { rej(new Error("No IndexedDB")); return; }
  const r = indexedDB.open(DB, 1);
  r.onupgradeneeded = () => r.result.createObjectStore(ST);
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
}));
const done = (tx) => new Promise((res, rej) => { tx.oncomplete = () => res(); tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error); });
export const jobKey = (job) => `${job.seed >>> 0}:${job.kind || "m"}`;
// Keep jobs; returns their keys in order, whether or not they could be stored.
export function keepJobs(jobs) {
  const keys = jobs.map(jobKey), at = Date.now();
  open().then(db => { const tx = db.transaction(ST, "readwrite"), s = tx.objectStore(ST); jobs.forEach((j, i) => s.put({ at, job: j }, keys[i])); return done(tx); }).catch(() => {});
  return keys;
}
export async function jobsFor(keys) {
  try {
    const db = await open(), s = db.transaction(ST, "readonly").objectStore(ST);
    const got = await Promise.all(keys.map(k => new Promise(res => { const r = s.get(k); r.onsuccess = () => res(r.result?.job ?? null); r.onerror = () => res(null); })));
    return new Map(keys.map((k, i) => [k, got[i]]));
  } catch { return new Map(); }
}
// Jobs older than JOB_DAYS go, once a session.
export async function pruneJobs() {
  try {
    const db = await open(), tx = db.transaction(ST, "readwrite"), s = tx.objectStore(ST), cut = Date.now() - JOB_DAYS * 864e5;
    s.openCursor().onsuccess = (e) => { const c = e.target.result; if (!c) return; if (!(c.value?.at > cut)) c.delete(); c.continue(); };
    await done(tx);
  } catch { /* nothing kept, nothing to prune */ }
}
