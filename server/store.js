// THE REGISTRY'S DATABASE (Cloudflare D1, wrangler.toml's DB; Moukden and Kirin, 29 November 2026: "Do step 3, move to D1").
// Every save used to read main's files from GitHub and commit them back, and the calls ran out. Now the records live here:
// a row a player, a manager, a side and a league, each held to the shape the database itself checks (CHECK below, beside
// src/data/schema.js, which the rules apply first); the requests, drafts, loans, sheets and the activity log a row each;
// the ledger and the trades logs a row a line. A save is one transaction, refused whole if anything else saved first
// (the guard), and the worker reads it all back from here.
//
// GIT IS THE MIRROR (server/worker.js sync, every five minutes): what changed here is committed to main, sheets and all,
// so the site, the engine and every script still read the files; and what changed on main from outside (a rating pass,
// a filing, a hand edit) is merged in here first, field by field (merge3), git winning where both changed the same field.
//
// The worker reads and writes files, as it did against GitHub (worker.js readJson, readText, namesIn, withMain): this
// module turns a file into its rows and back, byte for byte, so nothing above it changed.
import { dumpRecords, teamKey } from "../src/data/draft.js";
import { dumpDrafts } from "../src/data/collegedraft.js";
import { dumpActivity } from "../src/data/activity.js";

const pretty1 = (rows) => JSON.stringify(rows, null, 1) + "\n";
const byId = (r) => r?.id;
// The records, each in a table of its own with its checks; every other list in the shared `rows` table, by its path.
export const RECORD_TABLE = { "src/data/players.json": "players", "src/data/managers.json": "managers", "src/data/teams.json": "teams", "src/data/leagues.json": "leagues" };
const ACTIVITY = /^src\/data\/activity(\.json|\/[\w-]+\.json)$/;
export function rowsSpec(path) {
  if (RECORD_TABLE[path]) return { key: path.endsWith("/teams.json") ? teamKey : byId, fmt: dumpRecords, table: RECORD_TABLE[path] };
  if (path === "src/data/sheets.json") return { key: (r) => r?.file, fmt: dumpRecords };
  if (path === "src/data/requests.json" || path === "src/data/loans.json") return { key: byId, fmt: pretty1 };
  if (path === "src/data/drafts.json") return { key: byId, fmt: dumpDrafts };
  if (ACTIVITY.test(path)) return { key: byId, fmt: dumpActivity };
  return null;
}
const isLines = (path) => /\.tsv$/.test(path);
// The sheets are written from the records (src/data/sheets.js), so they are never kept here: the mirror writes them.
export const derived = (path) => path.startsWith("src/presets/");

// ── the tables ──
const NAT = (f) => `json_extract(data, '$.${f}') NOT GLOB '*[^A-Z]*' AND length(json_extract(data, '$.${f}')) BETWEEN 2 AND 4`;
const RATING = (nullable) => `${nullable ? "json_type(data, '$.ovr') IS NULL OR " : ""}(json_type(data, '$.ovr') = 'integer' AND json_extract(data, '$.ovr') BETWEEN 25 AND 99)`;
// D1 takes a GLOB pattern of 50 bytes at most, so a colour is checked in its parts.
const HEX = (f) => `(length(json_extract(data, '$.${f}')) = 7 AND substr(json_extract(data, '$.${f}'), 1, 1) = '#' AND substr(json_extract(data, '$.${f}'), 2) NOT GLOB '*[^0-9A-Fa-f]*')`;
const ROW = "key TEXT PRIMARY KEY, ord REAL NOT NULL, ver INTEGER NOT NULL, data TEXT NOT NULL CHECK (json_valid(data))";
const TABLES = ["meta", "guard", "paths", "players", "managers", "teams", "leagues", "rows", "lines", "bodies", "gone", "pending", "commits", "synced", "snap"];
export const SCHEMA = [
  "CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v)",
  "CREATE TABLE IF NOT EXISTS guard (ok INTEGER NOT NULL, CONSTRAINT stale CHECK (ok = 1))",
  "CREATE TABLE IF NOT EXISTS paths (path TEXT PRIMARY KEY, kind TEXT NOT NULL CHECK (kind IN ('rows', 'lines', 'body')), ver INTEGER NOT NULL)",
  `CREATE TABLE IF NOT EXISTS players (${ROW}, CHECK (json_extract(data, '$.id') = key), CHECK (length(json_extract(data, '$.name')) BETWEEN 2 AND 60),
     CHECK (${RATING(false)}), CHECK (${NAT("nat")}))`,
  `CREATE TABLE IF NOT EXISTS managers (${ROW}, CHECK (json_extract(data, '$.id') = key), CHECK (length(json_extract(data, '$.name')) BETWEEN 2 AND 60),
     CHECK (${RATING(true)}), CHECK (${NAT("nat")}))`,
  `CREATE TABLE IF NOT EXISTS teams (${ROW}, CHECK (coalesce(json_extract(data, '$.id'), json_extract(data, '$.file') || '|' || json_extract(data, '$.code')) = key),
     CHECK (length(json_extract(data, '$.name')) BETWEEN 2 AND 40), CHECK (json_extract(data, '$.code') NOT GLOB '*[^A-Z0-9]*' AND length(json_extract(data, '$.code')) BETWEEN 2 AND 4),
     CHECK (${HEX("home")} AND ${HEX("away")}), CHECK (json_type(data, '$.squad') = 'array'))`,
  `CREATE TABLE IF NOT EXISTS leagues (${ROW}, CHECK (json_extract(data, '$.id') = key), CHECK (length(json_extract(data, '$.name')) BETWEEN 2 AND 50))`,
  "CREATE TABLE IF NOT EXISTS rows (path TEXT NOT NULL, key TEXT NOT NULL, ord REAL NOT NULL, ver INTEGER NOT NULL, data TEXT NOT NULL CHECK (json_valid(data)), PRIMARY KEY (path, key))",
  "CREATE TABLE IF NOT EXISTS lines (path TEXT NOT NULL, n INTEGER NOT NULL, line TEXT NOT NULL, PRIMARY KEY (path, n))",
  "CREATE TABLE IF NOT EXISTS bodies (path TEXT PRIMARY KEY, body TEXT NOT NULL)",
  // A record gone, so the app's live patch can drop it (src/data/live.js).
  "CREATE TABLE IF NOT EXISTS gone (path TEXT NOT NULL, key TEXT NOT NULL, ver INTEGER NOT NULL, PRIMARY KEY (path, key))",
  // What each save said, for the mirror's commit message; which version each commit on main holds; git's blob of each
  // file as of the last sync.
  "CREATE TABLE IF NOT EXISTS pending (ver INTEGER PRIMARY KEY, message TEXT NOT NULL)",
  "CREATE TABLE IF NOT EXISTS commits (sha TEXT PRIMARY KEY, ver INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS synced (path TEXT PRIMARY KEY, gsha TEXT NOT NULL)",
  // What changed since a version, read alone (Store.current).
  ...["players", "managers", "teams", "leagues", "rows", "gone", "paths"].map(t => `CREATE INDEX IF NOT EXISTS ${t}_ver ON ${t} (ver)`),
  "INSERT OR IGNORE INTO meta (k, v) VALUES ('ver', 0)",
  "INSERT OR IGNORE INTO meta (k, v) VALUES ('lease', 0)",
  // The whole database as of one version, in a few large rows, so a worker starting cold reads a handful of rows and
  // what changed since instead of every row there is (Cloudflare counts rows read, not bytes).
  "CREATE TABLE IF NOT EXISTS snap (n INTEGER PRIMARY KEY, ver INTEGER NOT NULL, part TEXT NOT NULL)",
];

// ── a file as rows, and back ──
// What a file's text is kept as: its records (only when they write back to exactly this text), its lines, or itself.
export function shapeOf(path, text) {
  const spec = rowsSpec(path);
  if (spec) {
    try {
      const a = JSON.parse(text);
      if (Array.isArray(a) && a.every(r => r && typeof r === "object" && !Array.isArray(r))) {
        const ks = a.map(spec.key);
        if (ks.every(k => typeof k === "string" && k) && new Set(ks).size === ks.length && spec.fmt(a) === text)
          return { kind: "rows", rows: a.map((r, i) => ({ key: ks[i], ord: i, data: JSON.stringify(r) })) };
      }
    } catch {}
  }
  // A log (.tsv) is one body: Cloudflare counts rows, so a changed ledger costs one row read and written, not a row a
  // line. Logs kept as lines before this read as they did, and become a body at their next save.
  return { kind: "body", body: text };
}
function rowsOf(path, records) {
  const spec = rowsSpec(path), ks = records.map(spec.key);
  if (!ks.every(k => typeof k === "string" && k) || new Set(ks).size !== ks.length) return shapeOf(path, spec.fmt(records));
  return { kind: "rows", rows: records.map((r, i) => ({ key: ks[i], ord: i, data: rowText(r) })) };
}
function textOf(path, p, s) {
  if (!p) return null;
  if (p.kind === "body") return s.bodies.get(path) ?? null;
  if (p.kind === "lines") return (s.lines.get(path) || []).join("\n");
  const rows = s.rows.get(path) || [], spec = rowsSpec(path);
  if (!spec || spec.fmt === dumpRecords) return "[\n" + rows.map(r => r.data).join(",\n") + "\n]\n";
  return spec.fmt(rows.map(r => JSON.parse(r.data)));
}

// THE RECORDS PARSED ONCE A WORKER (11 December 2026: Cloudflare's free plan gives the worker a small budget of CPU, and
// every save parsed all 12,861 players again). A record is parsed when first read and kept, frozen, with the text it came
// from, so the next request at any version reads it for nothing, and a change made to one in place throws rather than
// reaching every later save. A file's array is kept for the rows it was read from, frozen too.
const deepFreeze = (o) => { if (o && typeof o === "object" && !Object.isFrozen(o)) { Object.freeze(o); for (const v of Object.values(o)) deepFreeze(v); } return o; };
const textOfRecord = new WeakMap(), arrays = new WeakMap();
// A record's row text: the text it was read from, or written now.
export const rowText = (r) => textOfRecord.get(r) ?? JSON.stringify(r);

// One snapshot of the whole database: what every read of one save or one request sees.
class Snapshot {
  constructor(ver) { this.ver = ver; this.paths = new Map(); this.rows = new Map(); this.lines = new Map(); this.bodies = new Map(); this.gone = []; this.parsed = new Map(); }
  has(path) { return this.paths.has(path); }
  text(path) { return textOf(path, this.paths.get(path), this); }
  // A JSON file, parsed fresh (the caller may change what it is given).
  json(path) { const p = this.paths.get(path); if (!p) return undefined;
    if (p.kind === "rows" && RECORD_TABLE[path]) {
      const rows = this.rows.get(path) || []; let arr = arrays.get(rows);
      if (arr) return arr;
      let m = this.parsed.get(path); if (!m) this.parsed.set(path, m = new Map());
      arr = Object.freeze(rows.map(r => { let e = m.get(r.key);
        if (!e || e.data !== r.data) { e = { data: r.data, obj: deepFreeze(JSON.parse(r.data)) }; textOfRecord.set(e.obj, r.data); m.set(r.key, e); }
        return e.obj; }));
      arrays.set(rows, arr);
      return arr;
    }
    if (p.kind === "rows") return (this.rows.get(path) || []).map(r => JSON.parse(r.data));
    const t = this.text(path); return t == null ? undefined : JSON.parse(t); }
  // The names in a directory: a listing kept from git ("list:<dir>"), or the files kept under it.
  list(dir) { if (this.bodies.has("list:" + dir)) return JSON.parse(this.bodies.get("list:" + dir));
    const pre = dir.replace(/\/$/, "") + "/";
    return [...this.paths.keys()].filter(p => p.startsWith(pre) && !p.slice(pre.length).includes("/")).map(p => p.slice(pre.length)).sort(); }
  // Every file it holds that the mirror writes to main.
  files() { return [...this.paths.keys()].filter(p => !p.startsWith("list:")); }
  clone(ver) { const s = new Snapshot(ver); s.paths = new Map(this.paths); s.rows = new Map(this.rows); s.lines = new Map(this.lines); s.bodies = new Map(this.bodies); s.gone = [...this.gone]; s.parsed = this.parsed; return s; }
  dump() { return JSON.stringify({ ver: this.ver, paths: [...this.paths], rows: [...this.rows], lines: [...this.lines], bodies: [...this.bodies], gone: this.gone }); }
  static from(t) { const o = JSON.parse(t), s = new Snapshot(Number(o.ver));
    s.paths = new Map(o.paths); s.rows = new Map(o.rows); s.lines = new Map(o.lines); s.bodies = new Map(o.bodies); s.gone = o.gone; return s; }
}

// CLOUDFLARE'S LIMITS: a database over its allowance for the day (rows read or written, on the free plan) or too busy to
// answer says so in its error; the registry says it plainly, and nothing was written.
export const overLimit = (m) => /limit|exceed|quota|too many|overloaded|rate/i.test(String(m || "")) && !/CHECK|constraint|pattern/i.test(String(m || ""));
export const overloaded = (m) => /overloaded|queued|too many requests/i.test(String(m || ""));
export const LIMIT_SAID = "the registry is over Cloudflare's database limit for today; nothing was saved, try again after midnight UTC";
const SQL_PARAM = 400_000;   // a bound parameter's length, well under D1's 2 MB a value
function chunks(list, size = (x) => JSON.stringify(x).length) {
  const out = []; let cur = [], n = 0;
  for (const x of list) { const k = size(x) + 1; if (cur.length && n + k > SQL_PARAM) { out.push(cur); cur = []; n = 0; } cur.push(x); n += k; }
  if (cur.length) out.push(cur);
  return out;
}

// WHERE EACH ROW SITS: a list's rows keep the places they had, and a row new to it goes between its neighbours (a log's
// newest entry before the first, a new player after the last), so a save writes only the rows it changed. A list whose
// rows changed order is placed again from nought.
export function ordsFor(old, rows) {
  const om = new Map(old.map(r => [r.key, r.ord])), out = rows.map(r => om.get(r.key));
  let last = -Infinity;
  for (const o of out) { if (o === undefined) continue; if (o <= last) return rows.map((_, i) => i); last = o; }
  for (let i = 0; i < out.length;) {
    if (out[i] !== undefined) { i++; continue; }
    let j = i; while (j < out.length && out[j] === undefined) j++;
    const lo = i > 0 ? out[i - 1] : null, hi = j < out.length ? out[j] : null, n = j - i;
    if (lo != null && hi != null && !((hi - lo) / (n + 1) > 1e-6)) return rows.map((_, k) => k);
    for (let k = 0; k < n; k++) out[i + k] = lo == null && hi == null ? k : lo == null ? hi - (n - k) : hi == null ? lo + k + 1 : lo + ((hi - lo) * (k + 1)) / (n + 1);
    i = j;
  }
  return out;
}

// A promise another request made and took with it when it ended.
export const ENDED = (e) => /created by a request that has since ended/.test(String(e?.message || e));
export class Store {
  constructor(db) { this.db = db; this.snap = null; this.ready = null; this.loading = null; this.keptVer = null; }
  // The tables, made once a worker. A database never filled (version 0) is made afresh, so a table's checks can change
  // until the first fill; after it, a change to them is a migration of its own.
  init() {
    return this.share("ready", () => (async () => {
      const v = await this.db.prepare("SELECT v FROM meta WHERE k = 'ver'").first().catch(() => null);
      if (!v || Number(v.v) === 0) await this.db.batch(TABLES.map(t => this.db.prepare(`DROP TABLE IF EXISTS ${t}`)));
      await this.db.batch(SCHEMA.map(q => this.db.prepare(q)));
    })().catch(e => { this.ready = null; throw e; }));
  }
  // One call shared by everyone asking at once, kept in this[name]. A call another request started dies with that request
  // and can never settle in this one (Cloudflare: "This promise was created by a request that has since ended"), and
  // left kept it would fail every request after it on this worker: it is dropped and asked again here.
  async share(name, make) {
    for (let again = false; ; again = true) {
      const p = (this[name] ??= make());
      try { return await p; }
      catch (e) { if (again || !ENDED(e)) throw e; if (this[name] === p) this[name] = null; }
    }
  }
  // Asked at once, asked once (a save reads ten files, each asking).
  async ver() { await this.init();
    return this.share("verAsk", () => this.db.prepare("SELECT v FROM meta WHERE k = 'ver'").first().then(r => Number(r?.v ?? 0)).finally(() => { this.verAsk = null; })); }
  // The database as it is now: the snapshot kept while nothing has saved since, else read again whole.
  // Callers at once share one read.
  async current() {
    const v = await this.ver();
    // A version asked before this worker's own save is older than the snapshot it keeps: the snapshot is the newer.
    if (this.snap && this.snap.ver >= v) return this.snap;
    return this.share("loading", () => this.load(v).finally(() => { this.loading = null; }));
  }
  async load(v) {
    if (!this.snap) this.snap = await this.kept().catch(() => null);
    if (this.snap && this.snap.ver >= v) return this.snap;
    if (this.snap && v > this.snap.ver) { const s = await this.since(this.snap).catch(() => null); if (s) return (this.snap = s); }
    const q = (s) => this.db.prepare(s);
    const [meta, paths, players, managers, teams, leagues, rows, lines, bodies, gone] = await this.db.batch([
      q("SELECT v FROM meta WHERE k = 'ver'"), q("SELECT path, kind, ver FROM paths"),
      ...Object.values(RECORD_TABLE).map(t => q(`SELECT key, ord, ver, data FROM ${t} ORDER BY ord`)),
      q("SELECT path, key, ord, ver, data FROM rows ORDER BY path, ord"), q("SELECT path, n, line FROM lines ORDER BY path, n"),
      q("SELECT path, body FROM bodies"), q("SELECT path, key, ver FROM gone")]);
    const s = new Snapshot(Number(meta.results[0]?.v ?? 0));
    for (const p of paths.results) s.paths.set(p.path, { kind: p.kind, ver: Number(p.ver) });
    Object.keys(RECORD_TABLE).forEach((path, i) => s.rows.set(path, [players, managers, teams, leagues][i].results.map(r => ({ key: r.key, ord: Number(r.ord), ver: Number(r.ver), data: r.data }))));
    for (const r of rows.results) { if (!s.rows.has(r.path)) s.rows.set(r.path, []); s.rows.get(r.path).push({ key: r.key, ord: Number(r.ord), ver: Number(r.ver), data: r.data }); }
    for (const r of lines.results) { if (!s.lines.has(r.path)) s.lines.set(r.path, []); s.lines.get(r.path)[Number(r.n)] = r.line; }
    for (const r of bodies.results) s.bodies.set(r.path, r.body);
    s.gone = gone.results.map(g => ({ path: g.path, key: g.key, ver: Number(g.ver) }));
    return (this.snap = s);
  }

  // The snapshot brought up to now by reading only what changed after it: the rows written since, the logs and bodies
  // of the files written since, and the rows gone since. Null when a file changed kind (read it all again).
  async since(old) {
    const q = (sql, ...a) => this.db.prepare(sql).bind(...a), w = old.ver;
    const [meta, paths, players, managers, teams, leagues, rows, lines, bodies, gone] = await this.db.batch([
      q("SELECT v FROM meta WHERE k = 'ver'"), q("SELECT path, kind, ver FROM paths WHERE ver > ?", w),
      ...Object.values(RECORD_TABLE).map(t => q(`SELECT key, ord, ver, data FROM ${t} WHERE ver > ?`, w)),
      q("SELECT path, key, ord, ver, data FROM rows WHERE ver > ?", w),
      q("SELECT path, n, line FROM lines WHERE path IN (SELECT path FROM paths WHERE kind = 'lines' AND ver > ?) ORDER BY path, n", w),
      q("SELECT path, body FROM bodies WHERE path IN (SELECT path FROM paths WHERE kind = 'body' AND ver > ?)", w),
      q("SELECT path, key, ver FROM gone WHERE ver > ?", w)]);
    const s = old.clone(Number(meta.results[0]?.v ?? 0));
    for (const p of paths.results) { const was = old.paths.get(p.path);
      if (was && was.kind !== p.kind) { if (was.kind === "lines" && p.kind === "body") s.lines.delete(p.path); else return null; }
      s.paths.set(p.path, { kind: p.kind, ver: Number(p.ver) }); }
    const changed = new Map();
    Object.keys(RECORD_TABLE).forEach((path, i) => { if ([players, managers, teams, leagues][i].results.length) changed.set(path, [players, managers, teams, leagues][i].results); });
    for (const r of rows.results) { if (!changed.has(r.path)) changed.set(r.path, []); changed.get(r.path).push(r); }
    const goneBy = new Map(); for (const g of gone.results) { if (!goneBy.has(g.path)) goneBy.set(g.path, new Set()); goneBy.get(g.path).add(g.key); }
    for (const path of new Set([...changed.keys(), ...goneBy.keys()])) {
      const m = new Map((old.rows.get(path) || []).map(r => [r.key, r]));
      for (const r of changed.get(path) || []) m.set(r.key, { key: r.key, ord: Number(r.ord), ver: Number(r.ver), data: r.data });
      for (const k of goneBy.get(path) || []) m.delete(k);
      s.rows.set(path, [...m.values()].sort((a, b) => a.ord - b.ord));
    }
    const fresh = new Map(); for (const r of lines.results) { if (!fresh.has(r.path)) fresh.set(r.path, []); fresh.get(r.path)[Number(r.n)] = r.line; }
    for (const p of paths.results) if (p.kind === "lines") s.lines.set(p.path, fresh.get(p.path) || []);
    for (const r of bodies.results) s.bodies.set(r.path, r.body);
    s.gone = [...old.gone.filter(g => !(goneBy.get(g.path)?.has(g.key)) && !(changed.get(g.path) || []).some(r => r.key === g.key)), ...gone.results.map(g => ({ path: g.path, key: g.key, ver: Number(g.ver) }))];
    return s;
  }

  // ONE SAVE: these files as they should now read (null: gone), on top of version `base`. One transaction: the guard
  // first, so a save that read an older version is refused whole (status 422, read again and redo); a check the tables
  // refuse is a 400 that says which. Returns the new version.
  async commit(base, files, message) {
    const s = await this.current();
    if (s.ver !== base) throw Object.assign(new Error("the registry moved on: read again"), { status: 422 });
    const v = base + 1, q = (sql, ...a) => this.db.prepare(sql).bind(...a), st = [q("INSERT INTO guard (ok) VALUES (coalesce((SELECT v FROM meta WHERE k = 'ver'), -1) = ?)", base)];
    const next = s.clone(v);
    for (const [path, text] of Object.entries(files)) {
      if (derived(path)) continue;
      const was = s.paths.get(path), table = RECORD_TABLE[path];
      const clear = (kind) => { if (kind === "rows") st.push(table ? q(`DELETE FROM ${table}`) : q("DELETE FROM rows WHERE path = ?", path));
        if (kind === "lines") st.push(q("DELETE FROM lines WHERE path = ?", path)); if (kind === "body") st.push(q("DELETE FROM bodies WHERE path = ?", path)); };
      if (text == null) { if (was) { clear(was.kind); st.push(q("DELETE FROM paths WHERE path = ?", path)); next.paths.delete(path); next.rows.delete(path); next.lines.delete(path); next.bodies.delete(path); } continue; }
      // A records file handed over as its records ({ records }), not as text: each row's text is the one it was read
      // from unless the record is new, so only the records a save changed are written out (worker.js filesFor).
      const sh = text && typeof text === "object" ? rowsOf(path, text.records) : shapeOf(path, text);
      if (was && was.kind !== sh.kind) clear(was.kind);
      let changed = !was || was.kind !== sh.kind;
      if (sh.kind === "rows") {
        const oldRows = was?.kind === "rows" ? s.rows.get(path) || [] : [], old = new Map(oldRows.map(r => [r.key, r]));
        const ords = ordsFor(oldRows, sh.rows); sh.rows.forEach((r, i) => { r.ord = ords[i]; });
        const put = sh.rows.filter(r => { const o = old.get(r.key); return !o || o.data !== r.data || o.ord !== r.ord; });
        const keys = new Set(sh.rows.map(r => r.key)), drop = [...old.keys()].filter(k => !keys.has(k));
        for (const c of chunks(put.map(r => ({ k: r.key, o: r.ord, d: r.data })))) {
          const P = JSON.stringify(c);
          st.push(table ? q(`INSERT INTO ${table} (key, ord, ver, data) SELECT json_extract(value, '$.k'), json_extract(value, '$.o'), ?, json_extract(value, '$.d') FROM json_each(?) WHERE true
                            ON CONFLICT (key) DO UPDATE SET ord = excluded.ord, ver = excluded.ver, data = excluded.data`, v, P)
            : q(`INSERT INTO rows (path, key, ord, ver, data) SELECT ?, json_extract(value, '$.k'), json_extract(value, '$.o'), ?, json_extract(value, '$.d') FROM json_each(?) WHERE true
                 ON CONFLICT (path, key) DO UPDATE SET ord = excluded.ord, ver = excluded.ver, data = excluded.data`, path, v, P));
          st.push(q("DELETE FROM gone WHERE path = ? AND key IN (SELECT json_extract(value, '$.k') FROM json_each(?))", path, P));
        }
        for (const c of chunks(drop)) { const P = JSON.stringify(c);
          st.push(table ? q(`DELETE FROM ${table} WHERE key IN (SELECT value FROM json_each(?))`, P) : q("DELETE FROM rows WHERE path = ? AND key IN (SELECT value FROM json_each(?))", path, P));
          st.push(q("INSERT INTO gone (path, key, ver) SELECT ?, value, ? FROM json_each(?) WHERE true ON CONFLICT (path, key) DO UPDATE SET ver = excluded.ver", path, v, P)); }
        if (put.length || drop.length) changed = true;
        const putKeys = new Set(put.map(r => r.key));
        next.rows.set(path, sh.rows.map(r => (putKeys.has(r.key) ? { ...r, ver: v } : { ...r, ver: old.get(r.key).ver })));
        next.gone = [...next.gone.filter(g => !(g.path === path && (putKeys.has(g.key) || drop.includes(g.key)))), ...drop.map(key => ({ path, key, ver: v }))];
      } else if (sh.kind === "lines") {
        const old = was?.kind === "lines" ? s.lines.get(path) || [] : [];
        const put = sh.lines.map((l, n) => ({ n, l })).filter(x => old[x.n] !== x.l);
        for (const c of chunks(put)) st.push(q(`INSERT INTO lines (path, n, line) SELECT ?, json_extract(value, '$.n'), json_extract(value, '$.l') FROM json_each(?) WHERE true
                                                ON CONFLICT (path, n) DO UPDATE SET line = excluded.line`, path, JSON.stringify(c)));
        if (old.length > sh.lines.length) st.push(q("DELETE FROM lines WHERE path = ? AND n >= ?", path, sh.lines.length));
        if (put.length || old.length !== sh.lines.length) changed = true;
        next.lines.set(path, sh.lines);
      } else {
        if (s.bodies.get(path) !== sh.body) { st.push(q("INSERT INTO bodies (path, body) VALUES (?, ?) ON CONFLICT (path) DO UPDATE SET body = excluded.body", path, sh.body)); changed = true; }
        next.bodies.set(path, sh.body);
      }
      if (sh.kind !== "rows") next.rows.delete(path);
      if (sh.kind !== "lines") next.lines.delete(path);
      if (sh.kind !== "body") next.bodies.delete(path);
      if (changed) { st.push(q("INSERT INTO paths (path, kind, ver) VALUES (?, ?, ?) ON CONFLICT (path) DO UPDATE SET kind = excluded.kind, ver = excluded.ver", path, sh.kind, v));
        next.paths.set(path, { kind: sh.kind, ver: v }); }
    }
    if (st.length === 1) return base;
    st.push(q("UPDATE meta SET v = ? WHERE k = 'ver'", v), q("DELETE FROM guard"));
    if (message) st.push(q("INSERT INTO pending (ver, message) VALUES (?, ?)", v, message));
    try { await this.db.batch(st); }
    catch (e) {
      const m = String(e?.message || e);
      if (/stale/.test(m)) { this.snap = null; throw Object.assign(new Error("the registry moved on: read again"), { status: 422 }); }
      if (overLimit(m)) throw Object.assign(new Error(LIMIT_SAID), { status: 429, cause: m });
      throw Object.assign(new Error("the database refused it: " + m.replace(/^D1_ERROR:\s*/, "")), { status: 400 });
    }
    this.snap = next;
    return v;
  }

  // WHAT THE APP LAYS OVER ITS BUNDLE (src/data/live.js): every file of `live` changed after version `since`, the records
  // as the rows put and dropped since, the rest whole. `since` null: all of them whole.
  liveSince(s, live, keyed, since) {
    const files = {};
    for (const [name, path] of Object.entries(live)) {
      const p = s.paths.get(path);
      if (!p || (since != null && p.ver <= since)) continue;
      if (p.kind === "lines" || isLines(path)) files[name] = { text: s.text(path) };
      else if (keyed[name] && p.kind === "rows" && since != null) {
        files[name] = { put: (s.rows.get(path) || []).filter(r => r.ver > since).map(r => JSON.parse(r.data)),
                        drop: s.gone.filter(g => g.path === path && g.ver > since).map(g => g.key) };
      } else files[name] = { all: s.json(path) };
    }
    return files;
  }

  // The mirror's own book-keeping, outside any save's transaction.
  // THE KEPT COPY (table snap): read by a cold worker, written by the mirror after each export that moved the version.
  async kept() {
    const r = (await this.db.prepare("SELECT ver, part FROM snap ORDER BY n").all()).results;
    if (!r.length || r.some(x => x.ver !== r[0].ver)) return null;
    const s = Snapshot.from(r.map(x => x.part).join(""));
    this.keptVer = s.ver; return s;
  }
  // Written again only every 25 versions: a cold worker reads it and then what changed since, and the dump is the
  // heaviest thing the sync does.
  async keep(s) {
    if (this.keptVer != null && s.ver - this.keptVer < 25) return;
    const t = s.dump(), parts = [];
    for (let i = 0; i < t.length; i += SQL_PARAM) parts.push(t.slice(i, i + SQL_PARAM));
    await this.db.batch([this.db.prepare("DELETE FROM snap"), ...parts.map((p, n) => this.db.prepare("INSERT INTO snap (n, ver, part) VALUES (?, ?, ?)").bind(n, s.ver, p))]);
    this.keptVer = s.ver;
  }
  async verOf(sha) { await this.init(); const r = await this.db.prepare("SELECT ver FROM commits WHERE sha = ?").bind(sha).first(); return r ? Number(r.ver) : null; }
  async synced() { await this.init(); return new Map((await this.db.prepare("SELECT path, gsha FROM synced").all()).results.map(r => [r.path, r.gsha])); }
  async meta(k) { await this.init(); return (await this.db.prepare("SELECT v FROM meta WHERE k = ?").bind(k).first())?.v ?? null; }
  async pending(upTo) { await this.init(); return (await this.db.prepare("SELECT ver, message FROM pending WHERE ver <= ? ORDER BY ver").bind(upTo).all()).results; }
  async marked({ shas = {}, seen = null, commits = [], done = null }) {
    const q = (sql, ...a) => this.db.prepare(sql).bind(...a), st = [];
    for (const c of chunks(Object.entries(shas))) st.push(q(`INSERT INTO synced (path, gsha) SELECT json_extract(value, '$[0]'), json_extract(value, '$[1]') FROM json_each(?) WHERE true
                                                              ON CONFLICT (path) DO UPDATE SET gsha = excluded.gsha`, JSON.stringify(c)));
    if (seen) st.push(q("INSERT INTO meta (k, v) VALUES ('seen', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", seen));
    // A commit keeps the first version it was known as: the lowest is the one whose patch is sure to cover it.
    for (const c of chunks(commits)) st.push(q(`INSERT INTO commits (sha, ver) SELECT json_extract(value, '$.sha'), json_extract(value, '$.ver') FROM json_each(?) WHERE true
                                                 ON CONFLICT (sha) DO UPDATE SET ver = min(ver, excluded.ver)`, JSON.stringify(c)));
    if (done != null) st.push(q("DELETE FROM pending WHERE ver <= ?", done), q("INSERT INTO meta (k, v) VALUES ('exported', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", done));
    if (st.length) await this.db.batch(st);
  }
  // One sync at a time across every worker: a lease of two minutes.
  async lease(now = Date.now()) { await this.init(); const r = await this.db.prepare("UPDATE meta SET v = ? WHERE k = 'lease' AND v < ?").bind(now + 120_000, now).run(); return (r?.meta?.changes ?? 0) === 1; }
  async unlease() { await this.db.prepare("UPDATE meta SET v = 0 WHERE k = 'lease'").run(); }
}

// ── git's changes merged in ──
// A file as it was at the last sync (base), as main has it now (theirs) and as the database has it (ours) -> the text to
// keep. A record changed on both sides takes every field main changed and keeps the rest of ours; a line added to a log
// on main is added, one removed is removed; any other file is main's.
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
export function merge3(path, base, theirs, ours) {
  if (theirs === ours) return ours;
  if (ours == null || base === ours) return theirs;
  if (theirs == null) return base === ours ? null : ours;
  if (base === theirs) return ours;
  const spec = rowsSpec(path);
  if (spec) {
    try {
      const B = base == null ? [] : JSON.parse(base), T = JSON.parse(theirs), O = JSON.parse(ours), k = spec.key, fields = !!RECORD_TABLE[path];
      const bm = new Map(B.map(r => [k(r), r])), tm = new Map(T.map(r => [k(r), r])), om = new Map(O.map(r => [k(r), r])), out = [];
      for (const o of O) {
        const key = k(o), b = bm.get(key), t = tm.get(key);
        if (!t) { if (!(b && same(o, b))) out.push(o); continue; }
        if (same(t, b)) { out.push(o); continue; }
        if (!b ? false : same(o, b)) { out.push(t); continue; }
        if (!fields) { out.push(t); continue; }
        const r = { ...o };
        for (const f of new Set([...Object.keys(b || {}), ...Object.keys(t)])) if (!same(b?.[f], t[f])) { if (f in t) r[f] = t[f]; else delete r[f]; }
        out.push(Object.fromEntries([...Object.keys(t).filter(f => f in r), ...Object.keys(r).filter(f => !(f in t))].map(f => [f, r[f]])));
      }
      // Rows only main added go where main has them: before the next row of main's that the merge kept (the log's
      // newest first, so a night of saves on main lands on top, not at the oldest end).
      T.forEach((t, i) => { if (om.has(k(t)) || bm.has(k(t))) return;
        let at = -1;
        for (let j = i + 1; j < T.length && at < 0; j++) { const key = k(T[j]); at = out.findIndex(r => k(r) === key); }
        if (at < 0) out.push(t); else out.splice(at, 0, t); });
      // The activity log and its archive are newest first by the time of each entry, whichever side wrote it.
      if (/^src\/data\/activity(\.json$|\/)/.test(path) && out.every(r => typeof r.at === "string")) out.sort((x, y) => (x.at < y.at ? 1 : x.at > y.at ? -1 : 0));
      return spec.fmt(out);
    } catch { return theirs; }
  }
  if (isLines(path)) {
    // A log: its header and its lines, each counted, so a line written twice stays twice; a line both sides added (the
    // same save put on main by hand while the database held it) is one line.
    const L = (x) => String(x ?? "").split("\n").filter((l, i, a) => !(i === a.length - 1 && l === ""));
    const b = L(base), t = L(theirs), o = L(ours), count = (xs) => xs.reduce((m, x) => m.set(x, (m.get(x) || 0) + 1), new Map());
    const bc = count(b.slice(1)), tc = count(t.slice(1)), oc = count(o.slice(1)), drop = new Map(), add = [], met = new Map();
    for (const [x, n] of bc) if ((tc.get(x) || 0) < n) drop.set(x, n - (tc.get(x) || 0));
    for (const x of t.slice(1)) { met.set(x, (met.get(x) || 0) + 1); if (met.get(x) > Math.max(bc.get(x) || 0, oc.get(x) || 0)) add.push(x); }
    const kept = o.slice(1).filter(x => { const n = drop.get(x) || 0; if (!n) return true; drop.set(x, n - 1); return false; });
    return [t[0], ...kept, ...add].join("\n") + (theirs.endsWith("\n") ? "\n" : "");
  }
  return theirs;
}
