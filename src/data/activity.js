// THE ACTIVITY LOG (DESIGN.md, The Editor, redesigned): every save and answer that put something live, who and what, kept in
// src/data/activity.json, newest first, and the Undo that takes one back. An entry carries what it changed, field by field
// from and to, and the records it added, so it can be undone without the draft that made it: each field goes back to what
// it was, and each added record is dropped. It undoes only while nothing has touched those fields or records since.
import { applyDraft, draftChanges, draftWith, idOf, teamKey } from "./draft.js";
import { EDITOR_TEAM_FIELDS, squadProblems } from "./rules.js";

export const ACTIVITY_FILE = "src/data/activity.json";
// THE LOG IN TWO PARTS (Moukden and Kirin, 29 November 2026: "a more efficient medium"). Every save rewrote the whole log,
// 530 KB of it, through GitHub. Now the live file holds the newest ACTIVITY_LIVE entries, one a line, and is what a save
// reads and writes; once it passes ACTIVITY_ROLL, everything past the newest ACTIVITY_LIVE goes to the archive at once,
// a file a month (src/data/activity/<YYYY-MM>.json, newest first), so the archive is written once in fifty saves.
// Nothing is let go. ACTIVITY_KEEP is how many the app is sent.
export const ACTIVITY_DIR = "src/data/activity";
export const ACTIVITY_LIVE = 100, ACTIVITY_ROLL = 150, ACTIVITY_KEEP = 400;
export const archiveFile = (month) => `${ACTIVITY_DIR}/${month}.json`;
const monthOf = (e) => (/^\d{4}-\d{2}/.test(String(e?.at || "")) ? String(e.at).slice(0, 7) : "undated");
const KINDS = ["players", "managers", "teams", "leagues"];
const keyOf = (k, r) => (k === "teams" ? teamKey(r) : r.id);

// One entry: what `apply` changed in `rec`. `what` is a line for the log ("Save", "Accepted 3 Requests"); `undoes` the
// entry an undo takes back. Null when nothing changed.
export function activityEntry(rec, apply, { id, by, at, what, undoes = null }) {
  if (!apply) return null;
  const changes = draftChanges(rec, apply).map(c => ({ kind: c.kind, id: c.id, name: c.name, field: c.field, from: c.from ?? null, to: c.to ?? null }));
  const added = Object.fromEntries(KINDS.map(k => [k, (apply.add?.[k] || []).map(r => ({ id: keyOf(k, r), name: r.name }))]).filter(([, l]) => l.length));
  const dropped = Object.fromEntries(KINDS.map(k => [k, (apply.drop?.[k] || []).map(x => { const r = (rec[k] || []).find(y => keyOf(k, y) === x); return r ? { id: x, rec: r } : null; }).filter(Boolean)]).filter(([, l]) => l.length));
  if (!changes.length && !Object.keys(added).length && !Object.keys(dropped).length) return null;
  return { id, by, at, what, changes, ...(Object.keys(added).length ? { added } : null), ...(Object.keys(dropped).length ? { dropped } : null), ...(undoes ? { undoes } : null) };
}

// How many things an entry changed: a field each, a record added or dropped each; a man's squad move counts once.
export const activitySize = (e) => (e?.changes || []).length + KINDS.reduce((n, k) => n + (e?.added?.[k]?.length || 0) + (e?.dropped?.[k]?.length || 0), 0);

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const fieldNow = (rec, c) => { const rows = rec[c.kind] || [], r = rows.find(x => keyOf(c.kind, x) === c.id); if (!r) return undefined;
  const v = r[c.field];
  return c.field === "squad" ? (v || []).map(x => idOf(x) ?? null) : c.field === "manager" ? idOf(v) ?? null : v ?? null; };
const padTo = (x, n) => { const out = [...(x || [])]; while (out.length < n) out.push(null); return out; };
const sameField = (f, a, b) => (f === "squad" ? same(padTo(a, Math.max(a?.length || 0, b?.length || 0)), padTo(b, Math.max(a?.length || 0, b?.length || 0)))
  : f === "retired" || f === "removed" ? !!a === !!b : same(a, b));

// THE UNDO: { errors } or { apply } (a draft over `rec` that takes the entry back). Refused when an entry was already
// undone, when a field it set reads otherwise now, when a record it added was changed or moved since, or when what it
// leaves would not add up.
export function undoPlan(rec, entry, h) {
  if (!entry) return { errors: ["No such entry"] };
  if (entry.undone) return { errors: ["Already undone"] };
  const errors = [];
  let d = { v: 1, players: {} };
  const addedIds = new Set(KINDS.flatMap(k => (entry.added?.[k] || []).map(x => k + ":" + x.id)));
  for (const c of entry.changes || []) {
    const now = fieldNow(rec, c);
    if (now === undefined) { if (!addedIds.has(c.kind + ":" + c.id)) errors.push(`${c.name} is gone`); continue; }
    if (!sameField(c.field, now, c.to)) { errors.push(`${c.name} has changed since`); continue; }
    d = draftWith(d, rec, c.id, { [c.field]: c.from }, c.kind);
  }
  // A record it added goes, unless a later save has changed it (a man moved to another club, his rating changed).
  const drop = {};
  for (const k of KINDS) for (const x of entry.added?.[k] || []) {
    const r = (rec[k] || []).find(y => keyOf(k, y) === x.id);
    if (!r) continue;
    (drop[k] = drop[k] || []).push(x.id);
  }
  // A record it dropped (an undo's undo) comes back as it was.
  const add = {};
  for (const k of KINDS) for (const x of entry.dropped?.[k] || []) if (!(rec[k] || []).some(y => keyOf(k, y) === x.id)) (add[k] = add[k] || []).push(x.rec);
  if (Object.keys(drop).length) d = { ...d, drop };
  if (Object.keys(add).length) d = { ...d, add };
  if (errors.length) return { errors: [...new Set(errors)] };
  const next = applyDraft(rec, d);
  // Nobody dropped may still stand in a squad or a dugout: a later save put him somewhere this undo does not reach.
  const gone = new Set((drop.players || []).concat(drop.managers || []));
  for (const t of next.teams) {
    const held = [...(t.squad || []).map(v => idOf(v)), idOf(t.manager)].filter(id => id && gone.has(id));
    for (const id of held) errors.push(`${(rec.players.find(p => p.id === id) || rec.managers.find(m => m.id === id))?.name || id} is at ${t.name.trim()} now`);
  }
  if (errors.length) return { errors: [...new Set(errors)] };
  const keys = new Set([...(entry.changes || []).filter(c => c.kind === "teams" && c.field === "squad").map(c => c.id)].filter(k => next.teams.some(t => teamKey(t) === k)));
  const probs = squadProblems(rec, next, keys, h);
  return probs.length ? { errors: probs } : { errors: [], apply: d };
}

// WHAT EVERYONE ELSE SEES (the user, 25 November 2026: "only show public stuff, not overseer changing locked off stuff like
// OVRs or traits or whatever on his own, though keep requests that were approved"). The overseer's own saves and undos
// keep only what an editor could change outright, a side's or a league's; a man's record, a code, a new or dropped record
// leave the entry, and an entry left with nothing goes. An accepted request stays whole. The overseer sees the lot.
const lc = (s) => String(s || "").toLowerCase();
const publicChange = (c) => c.kind === "leagues" || (c.kind === "teams" && EDITOR_TEAM_FIELDS.has(c.field));
export function publicEntry(e, overseers) {
  if (!e || e.what === "accept" || !(overseers || []).some(o => lc(o) === lc(e.by))) return e;
  const changes = (e.changes || []).filter(publicChange);
  if (!changes.length) return null;
  const { added, dropped, ...rest } = e;
  return { ...rest, changes };
}
export const publicLog = (log, overseers) => (log || []).map(e => publicEntry(e, overseers)).filter(Boolean);

// The log with an entry put first.
export const logWith = (log, entry) => (entry ? [entry, ...(log || [])] : log || []);
// The live log and what rolls out of it: { live, out: { <month>: [entries, newest first] } }.
export function rollLog(log) {
  const all = log || [];
  if (all.length <= ACTIVITY_ROLL) return { live: all, out: {} };
  const out = {};
  for (const e of all.slice(ACTIVITY_LIVE)) (out[monthOf(e)] = out[monthOf(e)] || []).push(e);
  return { live: all.slice(0, ACTIVITY_LIVE), out };
}
// A month's archive with entries rolled into it: newest first, each once.
export const archiveWith = (old, add) => { const ids = new Set((add || []).map(e => e.id));
  return [...(add || []), ...(old || []).filter(e => !ids.has(e.id))].sort((a, b) => String(b.at).localeCompare(String(a.at))); };
// The log with an entry marked undone, by whom and when.
export const markUndone = (log, id, by, at) => (log || []).map(e => (e.id === id ? { ...e, undone: { by, at } } : e));
// One entry a line, as the records are written.
export const dumpActivity = (log) => ((log || []).length ? "[\n" + log.map(e => JSON.stringify(e)).join(",\n") + "\n]\n" : "[]\n");
// Several entries as one (an approval answering many requests): a field changed twice reads from its first `from` to its
// last `to`, and one back where it started drops out.
export function mergeEntries(list, meta) {
  const es = (list || []).filter(Boolean);
  if (!es.length) return null;
  const byKey = new Map();
  for (const e of es) for (const c of e.changes || []) { const k = c.kind + ":" + c.id + ":" + c.field, was = byKey.get(k);
    byKey.set(k, was ? { ...was, to: c.to } : c); }
  const changes = [...byKey.values()].filter(c => !sameField(c.field, c.from, c.to));
  const added = {}, dropped = {};
  for (const e of es) for (const k of KINDS) { if (e.added?.[k]) added[k] = [...(added[k] || []), ...e.added[k]]; if (e.dropped?.[k]) dropped[k] = [...(dropped[k] || []), ...e.dropped[k]]; }
  return { ...meta, changes, ...(Object.keys(added).length ? { added } : null), ...(Object.keys(dropped).length ? { dropped } : null) };
}
