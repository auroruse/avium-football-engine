// THE REGISTRY SERVER (Cloudflare Workers; wrangler.toml beside this). It signs editors in with GitHub through the
// "Avium Football Registry" GitHub App, checks every save against src/data/rules.js, and commits what passes to main as
// the App, which redeploys the site. Requests waiting on another owner live in src/data/requests.json.
//
//   GET  /login?return=<app url>   to GitHub's sign-in, and back to the app with a session in the address
//   GET  /callback                 where GitHub sends the person back
//   GET  /me                       { login, role, nations }
//   GET  /requests                 the requests waiting
//   POST /save                     { cart }  -> { sha, applied, apply, requests, waiting, money } or 422 { errors }
//                                  (money: the ledger rows a deal's fees and cash added, src/data/finance.js)
//   POST /requests/<id>            { action: "accept" | "decline" | "withdraw" | "counter", edits?, note?, moves?, sides? }
//                                  -> { sha, done, apply, request, waiting }
//   POST /requests                 { answers: [{ id, action: "accept" | "decline" | "withdraw", edits?, note? }] }, many
//                                  answered in one save -> { sha, done: [ids], errors: { id: [why] }, applies, waiting }
//   GET  /live?built=<sha>         what main's records are since that commit (src/data/live.js), for the app to lay over
//                                  the records it was built with -> { v, built, head, files }
//   GET  /activity                 the activity log, newest first (src/data/activity.js)
//   POST /activity/<id>            { action: "undo" } the overseer, or whoever made it -> { sha, apply, activity } or 422 { errors }
//   GET  /draft                    the drafts (src/data/drafts.json)
//   POST /draft                    { action: "pick", n, player, out? } the club on the clock's editor or the overseer;
//                                  { action: "start", order, stats } | "pause" | "resume" | { action: "give", n, club } the
//                                  overseer; "tick" anyone -> { sha, draft, apply } or 422 { errors }
//   (every five minutes)           a draft whose clock has run out makes that pick (wrangler.toml's cron)
//                                  (edits: the overseer's changes to a new record he accepts; note: what a decline sends back;
//                                  moves and sides: a counter's deal, src/data/deals.js)
//
// `apply` is what went live (a draft over the records, null if nothing did), so the app can show it before the site
// redeploys; `waiting` is every request still open afterwards.
//
// Secrets (wrangler secret put): CLIENT_SECRET, PRIVATE_KEY (the App's key, as GitHub gave it), SESSION_SECRET.
//
// THE DATABASE (server/store.js; 29 November 2026). With wrangler.toml's D1 binding DB, the records live in D1: every
// read and save goes there, a save is one transaction, and `sha` in an answer is the database's version ("d1:<n>").
// Main is its mirror, synced every five minutes (sync below): what main changed from outside is merged in first, then
// what the database changed is committed, its sheets with it. Without the binding, everything goes to GitHub as before.
import { applyDraft, draftChanges, dumpRecords, idOf, teamKey } from "../src/data/draft.js";
import { FINANCE_FILE, LOANS_FILE, balancesOf, booksSet, dumpLedger, parseLedger, pickValue } from "../src/data/finance.js";
import { valueContext, valueInputs, valueOf } from "../src/data/value.js";
import { sheetsFromRecords } from "../src/data/sheets.js";
import { allOverseers, owns, planSave, scopeOf, settleMany, settleRequest } from "../src/data/rules.js";
import { ACCOUNTS_URL, NATIONS_URL, accountsFrom, codesFrom, withWriters, writersFrom } from "../src/data/writers.js";
import { sidesMoved, spellStamp, withSpells } from "../src/data/spells.js";
import { seasonTsv } from "../src/data/seasonfile.js";
import { DRAFT_FILE, currentDraft, dumpDrafts, pickDue, ratingBoard, runDraft, startDraft, steerDraft } from "../src/data/collegedraft.js";
import { posFitCost, posList, slotLabels } from "../src/data/positions.js";
import { dumpTrades, latestWorldCup, parseTrades, tradeMoves, tradeRows, tradesFile, trendsFrom } from "../src/data/trades.js";
import { WORLDS, sealDraft, entryWorld, outsideWorld, WORLD_NAME } from "../src/data/worlds.js";
import { ACTIVITY_DIR, ACTIVITY_FILE, ACTIVITY_KEEP, activityEntry, archiveFile, archiveWith, dumpActivity, logWith, markUndone, mergeEntries, publicLog, rollLog, undoPlan } from "../src/data/activity.js";
import { icNow } from "../src/data/icclock.js";
import { LIVE_FILES, liveFileDiff } from "../src/data/live.js";
import { teamOvr } from "../src/data/schema.js";
import { ENDED, LIMIT_SAID, Store, derived, merge3, overLimit, overloaded } from "./store.js";
const NATIONAL_FILES = new Set(["AVIUM", "ARTERRA"]);
import { sposFor } from "../src/engine/formations.ts";

const API = "https://api.github.com", UA = "avium-football-registry", MAX_BODY = 256 * 1024;
// Seasons sent for filing: gzipped and base64'd, kept in parts that each fit one database value.
const SUBS = "subs/", SUBS_LIST = "subs/list.json", SUB_MAX = 12 * 1024 * 1024, SUB_PART = 380_000;
const subPart = (id, i) => `${SUBS}${id}/${i}.b64`;
async function unGz(b64) {
  const bin = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
  return new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
}
const enc = new TextEncoder(), dec = new TextDecoder();

// ── bytes and signatures ──────────────────────────────────────────────────────────────────────────
const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const unb64url = (s) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4)), c => c.charCodeAt(0));
const hmacKey = (secret) => crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
async function sign(secret, obj) {
  const body = b64url(enc.encode(JSON.stringify(obj)));
  return body + "." + b64url(await crypto.subtle.sign("HMAC", await hmacKey(secret), enc.encode(body)));
}
async function unsign(secret, token) {
  const [body, sig] = String(token || "").split(".");
  if (!body || !sig) return null;
  const ok = await crypto.subtle.verify("HMAC", await hmacKey(secret), unb64url(sig), enc.encode(body)).catch(() => false);
  if (!ok) return null;
  const obj = JSON.parse(dec.decode(unb64url(body)));
  return obj.exp > Date.now() / 1000 ? obj : null;
}

// The App's key arrives as GitHub gives it (PKCS#1, "BEGIN RSA PRIVATE KEY"); Web Crypto takes PKCS#8, so it is wrapped.
function pkcs8(pem) {
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), c => c.charCodeAt(0));
  if (/BEGIN PRIVATE KEY/.test(pem)) return der;
  const len = (n) => n < 128 ? [n] : n < 256 ? [0x81, n] : [0x82, n >> 8, n & 255];
  const alg = [0x30, 0x0d, 0x06, 0x09, 0x2a, 0x86, 0x48, 0x86, 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00];
  const inner = [0x02, 0x01, 0x00, ...alg, 0x04, ...len(der.length), ...der];
  return new Uint8Array([0x30, ...len(inner.length), ...inner]);
}
async function appJwt(env) {
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const body = b64url(enc.encode(JSON.stringify({ iat: now - 60, exp: now + 540, iss: env.APP_ID })));
  const key = await crypto.subtle.importKey("pkcs8", pkcs8(env.PRIVATE_KEY), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  return `${head}.${body}.${b64url(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(`${head}.${body}`)))}`;
}

// ── GitHub, as the App ────────────────────────────────────────────────────────────────────────────
let install = null;                                    // { token, until } for the App's install on the repo
// The app's installation gets 5,000 calls an hour from GitHub, and a transfer window day of saves and open pages used
// them up (29 November 2026, "GitHub 403: API rate limit exceeded"). So: anything read at a commit is kept by its sha
// (it never changes), main's head is asked with its ETag (a 304 is not counted), and the worker's own commits put what
// they wrote straight into what it keeps.
const etags = new Map();                               // url -> { etag, value }, for opts.etag reads
async function ghRaw(url, token, opts = {}) {
  const kept = opts.etag ? etags.get(url) : null;
  const r = await fetch(url, { ...opts, headers: { "User-Agent": UA, Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28", ...(token ? { Authorization: `Bearer ${token}` } : null), ...(kept ? { "If-None-Match": kept.etag } : null), ...(opts.headers || {}) } });
  if (r.status === 304 && kept) return kept.value;
  if (!r.ok) {
    let msg = ""; try { msg = (await r.json()).message || ""; } catch {}
    if ((r.status === 403 || r.status === 429) && r.headers.get("x-ratelimit-remaining") === "0") {
      const at = new Date(1000 * (+r.headers.get("x-ratelimit-reset") || Date.now() / 1000 + 3600));
      msg = `the registry has used its GitHub calls for this hour; nothing was saved, try again after ${at.toISOString().slice(11, 16)} UTC`;
    }
    throw Object.assign(new Error(`GitHub ${r.status}${msg ? ": " + msg : ""}`), { status: r.status });
  }
  const value = opts.raw ? await r.text() : r.status === 204 ? null : await r.json(), et = r.headers.get("ETag");
  if (opts.etag && et) { etags.set(url, { etag: et, value }); if (etags.size > 32) etags.delete(etags.keys().next().value); }
  return value;
}
async function appToken(env) {
  if (install && install.until > Date.now() + 60_000) return install.token;
  const jwt = await appJwt(env);
  const { id } = await ghRaw(`${API}/repos/${env.REPO}/installation`, jwt);
  const t = await ghRaw(`${API}/app/installations/${id}/access_tokens`, jwt, { method: "POST" });
  install = { token: t.token, until: Date.parse(t.expires_at) };
  return t.token;
}
const gh = async (env, path, opts) => ghRaw(API + path, await appToken(env), opts);

// Main as it stands: its head, its tree, the records, the editors and the requests. One file is a lighter read.
const mainHead = async (env) => (await gh(env, `/repos/${env.REPO}/git/ref/heads/main`, { etag: true })).object.sha;
// A file at a commit: its directory's listing at that commit, then its blob, both kept (liveDir, liveBlob), so a file
// that did not change since the last commit read costs nothing.
async function fileAt(env, head, p) {
  const i = p.lastIndexOf("/"), sha = (await liveDir(env, head, p.slice(0, i))).get(p.slice(i + 1));
  if (!sha) throw Object.assign(new Error("GitHub 404: Not Found"), { status: 404 });
  return liveBlob(env, sha);
}
let store = null;
// One store a worker, whatever env object a request brings, so its snapshot outlives the request.
// CLOUDFLARE'S DAILY LIMIT: when the database refuses for its allowance, this worker goes back to reading and committing
// main directly, as it did before the database, until just after midnight UTC; the next sync merges those commits in.
let d1Off = 0, d1Back = false;
const storeOf = (env) => {
  if (!env?.DB) return null;
  if (d1Off) { if (Date.now() < d1Off) return null; d1Off = 0; d1Back = true; }
  (store ??= new Store(env.DB)).db = env.DB;
  return store;
};
const refused = (e) => { const m = String(e?.message || e); return e?.message === LIMIT_SAID || (overLimit(m) && !/^GitHub/.test(m)); };
const nextMidnight = () => { const d = new Date(); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1) + 60_000; };
// Work tried on the database, and again on main if the database refused it for the limit.
async function orMain(env, work) {
  try { return await work(); }
  catch (e) { if (!storeOf(env) || !refused(e)) throw e;
    // Too busy for a moment: ten minutes on main. Over the day's allowance: until it resets.
    d1Off = overloaded(e?.cause || e?.message) ? Date.now() + 600_000 : nextMidnight(); console.warn("database over its limit: on main until", new Date(d1Off).toISOString()); return work(); }
}
const notFound = () => Object.assign(new Error("GitHub 404: Not Found"), { status: 404 });
async function readJson(env, head, p, dflt) {
  const S = storeOf(env);
  if (S) { const v = (await S.current()).json(p); if (v !== undefined) return v; if (dflt !== undefined) return dflt; throw notFound(); }
  try { return JSON.parse(await fileAt(env, head, p)); }
  catch (e) { if (e.status === 404 && dflt !== undefined) return dflt; throw e; }
}
// Read-only answers (the requests, the draft board, the log, who you are) go by the head the live poll keeps, at most
// fifteen seconds old, and known at once after this worker's own commits.
const readOne = async (env, p, dflt) => readJson(env, await liveHead(env), p, dflt);
async function readText(env, head, p, dflt) {
  const S = storeOf(env);
  if (S) return (await S.current()).text(p) ?? dflt;
  try { return await fileAt(env, head, p); }
  catch (e) { if (e.status === 404) return dflt; throw e; }
}
const namesIn = async (env, head, dir) => (storeOf(env) ? (await storeOf(env).current()).list(dir) : [...(await liveDir(env, head, dir)).keys()]);
// THE TRADES LOG (src/data/trades.js): the moves a change makes, each man as he stood before it, added to the log in the
// same commit; null when it moves nobody. The season is the latest World Cup on file.
// Each universe's moves go in its own log, beside its own archive, dated by its own clock (src/data/worlds.js). Returns
// the files to write, by path.
// Each man's recent form and long injury, for his value (test/form.mjs).
const FORM_FILE = "src/data/form.json";
// A log parsed once while its text stays the same (11 December 2026, the free plan's CPU: the 1.4 MB changelog was read
// again by every save, twice by one that moved a man). What comes back is only ever read.
const parsedOnce = new Map();
const parsed = (kind, text, parse) => { const m = parsedOnce.get(kind); if (m && m.text === text) return m.out; const out = parse(text); parsedOnce.set(kind, { text, out }); return out; };
async function tradeLog(env, head, rec, next, by, money = []) {
  const out = {};
  if (!tradeMoves(rec, next).length && !money.some(e => e?.picks?.length)) return out;
  for (const world of WORLDS) {
    const dir = `public/${world}/pstats`, now = new Date();
    const [old, changelog, wc, form] = await Promise.all([readText(env, head, tradesFile(world), ""), readText(env, head, `${dir}/changelog.tsv`, ""),
      namesIn(env, head, `${dir}/wc`).catch(() => []), world === "avium" ? readJson(env, head, FORM_FILE, null) : null]);
    const rows = parsed("trades:" + world, old, parseTrades);
    const season = latestWorldCup(wc) ?? icNow(now, world).getUTCFullYear();
    const add = tradeRows(rec, next, { season, now, by, world, first: rows.reduce((n, r) => Math.max(n, r.deal || 0), 0) + 1, trends: parsed("trends:" + world, changelog, trendsFrom),
      money, pickValue, form, slotsFor: (f) => sposFor(String(f || "4-3-3").trim()) });
    if (add.length) out[tradesFile(world)] = dumpTrades([...rows, ...add]);
  }
  return out;
}
// WHO WRITES FOR WHICH AVIUM NATION (src/data/writers.js): the Talopedia's list and the Atlas's addresses, read from their
// main and kept a minute (GitHub's raw copy can itself be up to five minutes old). When they cannot be read, the last good
// read stands, however old; with none yet, the answer is a 503, never every writer stripped of their nations.
let writers = null;
async function writersOf(env) {
  if (writers && writers.until > Date.now()) return writers.list;
  try {
    const get = async (u) => { const r = await fetch(u, { headers: { "User-Agent": UA } }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return r.text(); };
    const [a, n] = await Promise.all([get(ACCOUNTS_URL), get(NATIONS_URL)]);
    writers = { list: writersFrom(accountsFrom(a), codesFrom(n)), until: Date.now() + 60_000 };
    return writers.list;
  } catch (e) {
    if (writers) { console.warn("writers list unreadable, keeping the last read:", e?.message); writers.until = Date.now() + 60_000; return writers.list; }
    throw Object.assign(new Error("Writers List Unavailable"), { status: 503 });
  }
}
const editorsOf = async (env, eds) => withWriters(eds, await writersOf(env));
async function readMain(env) {
  const S = storeOf(env);
  const head = S ? "d1:" + (await S.current()).ver : await mainHead(env);
  const tree = S ? null : treeOf.get(head) || remember(treeOf, head, (await gh(env, `/repos/${env.REPO}/git/commits/${head}`)).tree.sha, 64);
  const [players, managers, teams, sheets, editors, requests, leagues, drafts, activity, loans] = await Promise.all(["players", "managers", "teams", "sheets", "editors"]
    .map(f => readJson(env, head, `src/data/${f}.json`)).concat(readJson(env, head, "src/data/requests.json", []), readJson(env, head, "src/data/leagues.json", []),
      readJson(env, head, DRAFT_FILE, []), readJson(env, head, ACTIVITY_FILE, []), readJson(env, head, LOANS_FILE, [])));
  return { head, tree, rec: { players, managers, teams, sheets, leagues }, editors: await editorsOf(env, editors), requests, drafts, activity, loans };
}

// THE ACTIVITY LOG'S FILES (src/data/activity.js): the live log, and any month of the archive the oldest entries roll into.
async function logFiles(env, head, log) {
  const { live, out } = rollLog(log), files = { [ACTIVITY_FILE]: dumpActivity(live) };
  for (const [m, es] of Object.entries(out)) files[archiveFile(m)] = dumpActivity(archiveWith(await readJson(env, head, archiveFile(m), []), es));
  return files;
}
// The archive's months, newest first, and the log read back across them: the live log, then the months until `keep`.
const archiveMonths = async (env, head) => (await namesIn(env, head, ACTIVITY_DIR).catch(() => [])).filter(f => /\.json$/.test(f)).map(f => f.replace(/\.json$/, "")).sort().reverse();
async function logRead(env, head, live, keep = ACTIVITY_KEEP) {
  const out = [...(live || [])];
  for (const m of await archiveMonths(env, head)) { if (out.length >= keep) break; out.push(...await readJson(env, head, archiveFile(m), [])); }
  return out.slice(0, keep);
}

// ── the books (src/data/finance.js) ──────────────────────────────────────────────────────────────
// How the books stand, for the rules to judge a deal's money against (src/data/deals.js dealMoney): every club's balance
// off the ledger, each man's value as the app shows it, the draft whose picks can be dealt and the loans running.
async function booksNow(env, head, rec, drafts, loans, over) {
  const [ledger, changelog, form] = await Promise.all([readText(env, head, FINANCE_FILE, ""), readText(env, head, "public/avium/pstats/changelog.tsv", ""), readJson(env, head, FORM_FILE, null)]);
  // A man's value is worked out only for a deal that asks for one (a transfer between two clubs), and its inputs with it.
  const rows = parsed("ledger", ledger, parseLedger), d = currentDraft(drafts), now = new Date();
  let ctx = null, trends = null, P = null;
  const value = (id) => { P ??= new Map(rec.players.map(p => [p.id, p])); const p = P.get(id); if (!p) return 0;
    ctx ??= valueContext(rec.teams, (f) => sposFor(String(f || "4-3-3").trim()), idOf, form); trends ??= parsed("trends:avium", changelog, trendsFrom);
    return valueOf(valueInputs(p, ctx, trends, now)) || 0; };
  return { rows, fin: { books: booksSet(rec), balance: balancesOf(rows), value,
    pickValue, draft: d && d.status !== "done" ? d : null, loans: loans || [], over } };
}
// What deals that went live did to the books (dealEffect, a list), as files: the ledger's new rows, dated now in the
// trades season; the draft board with the picks moved; the loans begun and ended. A loan also ends when its man is no
// longer at the club he was lent to, however he left. Returns { files, money } (money: the rows and moves made, kept in
// the activity log so an undo can take them back).
async function booksWrite(env, head, books, effects, rec, next, drafts, loans, by) {
  const files = {}, list = (effects || []).filter(Boolean), names = new Map(next.teams.map(t => [teamKey(t), t.name.trim()]));
  const at = new Map(); for (const t of next.teams) if (!NATIONAL_FILES.has(t.file)) for (const v of t.squad || []) { const id = idOf(v); if (id) at.set(id, teamKey(t)); }
  const back = new Set(list.flatMap(e => e.back || [])), lent = list.flatMap(e => e.lent || []);
  const kept = (loans || []).filter(l => !back.has(l.id) && at.get(l.id) === l.to), ended = (loans || []).filter(l => !kept.includes(l));
  const now = new Date().toISOString(), nextLoans = [...kept, ...lent.map(l => ({ id: l.id, from: l.from, to: l.to, at: now, due: null }))];
  if (JSON.stringify(nextLoans) !== JSON.stringify(loans || [])) files[LOANS_FILE] = JSON.stringify(nextLoans, null, 1) + "\n";
  const ledger = list.flatMap(e => e.ledger || []), picks = list.flatMap(e => e.picks || []);
  let rows = [];
  if (ledger.length) {
    const wc = await namesIn(env, head, "public/avium/pstats/wc").catch(() => []);
    const season = latestWorldCup(wc) ?? icNow(new Date(), "avium").getUTCFullYear();
    rows = ledger.map(r => ({ season, date: now, team: r.team, club: names.get(r.team) || "", line: r.line, amount: r.amount, ref: r.ref || "", by }));
    files[FINANCE_FILE] = dumpLedger([...books.rows, ...rows]);
  }
  if (picks.length) { const d0 = currentDraft(drafts);
    files[DRAFT_FILE] = dumpDrafts(drafts.map(d => (d.id !== d0?.id ? d : { ...d, picks: d.picks.map(p => { const k = picks.find(x => x.draft === d.id && x.n === p.n); return k ? { ...p, club: k.to } : p; }) }))); }
  const money = rows.length || picks.length || lent.length || ended.length ? { rows, picks, lent, ended } : null;
  return { files, money };
}
// A deal's money taken back with the save that made it (the activity log's Undo): each ledger row again with its sign
// turned, each pick back with the club that gave it, each loan begun dropped and each ended running again.
function booksUndo(books, money, drafts, loans, by) {
  const files = {}, now = new Date().toISOString();
  if (money.rows?.length) files[FINANCE_FILE] = dumpLedger([...books.rows, ...money.rows.map(r => ({ ...r, date: now, amount: -r.amount, by }))]);
  if (money.picks?.length) files[DRAFT_FILE] = dumpDrafts(drafts.map(d => ({ ...d, picks: d.picks.map(p => { const k = money.picks.find(x => x.draft === d.id && x.n === p.n); return k && !p.player ? { ...p, club: k.from } : p; }) })));
  const gone = new Set((money.lent || []).map(l => l.id)), nextLoans = [...(loans || []).filter(l => !gone.has(l.id)), ...(money.ended || [])];
  if (JSON.stringify(nextLoans) !== JSON.stringify(loans || [])) files[LOANS_FILE] = JSON.stringify(nextLoans, null, 1) + "\n";
  return files;
}
// One commit to main with these files, or a 422 if main moved meanwhile (the caller reads again and redoes).
async function commit(env, head, tree, files, message) {
  const t = await gh(env, `/repos/${env.REPO}/git/trees`, { method: "POST", body: JSON.stringify({ base_tree: tree,
    tree: Object.entries(files).map(([path, content]) => (content == null ? { path, mode: "100644", type: "blob", sha: null } : { path, mode: "100644", type: "blob", content })) }) });
  const c = await gh(env, `/repos/${env.REPO}/git/commits`, { method: "POST", body: JSON.stringify({ message, tree: t.sha, parents: [head] }) });
  await gh(env, `/repos/${env.REPO}/git/refs/heads/main`, { method: "PATCH", body: JSON.stringify({ sha: c.sha, force: false }) });
  liveHeadAt = { sha: c.sha, at: Date.now() };
  remember(treeOf, c.sha, t.sha, 64);
  // The new commit's listings, for every directory this worker had read at the old one: the same, with each file written
  // at its new blob (git's own sha of what was written), and the blob kept. The next read at the new head asks nothing.
  try {
    const byDir = new Map();
    for (const [path, content] of Object.entries(files)) { const i = path.lastIndexOf("/"); (byDir.get(path.slice(0, i)) || byDir.set(path.slice(0, i), []).get(path.slice(0, i))).push([path.slice(i + 1), content]); }
    const dirs = new Set([...liveDirs.keys()].filter(k => k.startsWith(head + ":")).map(k => k.slice(head.length + 1)));
    for (const dir of dirs) {
      const m = new Map(await liveDirs.get(head + ":" + dir));
      for (const [name, content] of byDir.get(dir) || []) { const sha = await blobSha(content); m.set(name, sha); remember(liveBlobs, sha, Promise.resolve(content), 48); }
      remember(liveDirs, c.sha + ":" + dir, Promise.resolve(m), 128);
    }
  } catch {}
  return c.sha;
}

// git's sha of a blob: SHA-1 over "blob <bytes>\0" and the bytes.
async function blobSha(text) {
  const b = new TextEncoder().encode(text), h = new TextEncoder().encode(`blob ${b.length}\0`), all = new Uint8Array(h.length + b.length);
  all.set(h); all.set(b, h.length);
  return [...new Uint8Array(await crypto.subtle.digest("SHA-1", all))].map(x => x.toString(16).padStart(2, "0")).join("");
}

// ── main as it is now, for the app (src/data/live.js) ──────────────────────────────────────────────
// Main's head, asked of GitHub at most every fifteen seconds, and known at once after this server's own commits. A
// commit's directory listings and a blob's text never change, so both are kept by their sha while the worker stays up.
let liveHeadAt = null;
const LIVE_EVERY = 15e3, liveDirs = new Map(), liveBlobs = new Map(), liveDiffs = new Map(), treeOf = new Map();
const remember = (m, k, v, cap) => { m.set(k, v); if (m.size > cap) m.delete(m.keys().next().value); return v; };
async function liveHead(env) {
  if (storeOf(env)) return "d1:" + (await storeOf(env).current()).ver;
  if (liveHeadAt && Date.now() - liveHeadAt.at < LIVE_EVERY) return liveHeadAt.sha;
  const sha = await mainHead(env);
  liveHeadAt = { sha, at: Date.now() };
  return sha;
}
// Both keep the promise, so reads of the same thing at once share one call; a failed one is dropped and asked again. A
// call another request started dies with that request (a long poll the page let go, say) and can never settle here
// (Store.share): it is dropped and asked again in this one, or it would fail every request after it on this worker.
async function keepTry(m, k, make, cap) {
  for (let again = false; ; again = true) {
    let p = m.get(k);
    if (!p) { p = make(); remember(m, k, p, cap); p.catch(() => { if (m.get(k) === p) m.delete(k); }); }
    try { return await p; }
    catch (e) { if (again || !ENDED(e)) throw e; if (m.get(k) === p) m.delete(k); }
  }
}
const liveDir = (env, sha, dir) => keepTry(liveDirs, sha + ":" + dir, () => gh(env, `/repos/${env.REPO}/contents/${encodeURI(dir)}?ref=${sha}`)
  .catch(e => { if (e.status === 404) return []; throw e; }).then(l => new Map((Array.isArray(l) ? l : []).map(f => [f.name, f.sha]))), 128);
const liveBlob = (env, sha) => keepTry(liveBlobs, sha, () => gh(env, `/repos/${env.REPO}/git/blobs/${sha}`, { raw: true, headers: { Accept: "application/vnd.github.raw+json" } }), 48);
// What changed in the app's files between the commit a build was made from and main: only files whose blob differs are read.
async function liveFor(env, built, head) {
  const k = built + ".." + head;
  if (liveDiffs.has(k)) return liveDiffs.get(k);
  const files = {};
  if (built !== head) {
    const at = async (sha, path) => { const i = path.lastIndexOf("/"); return (await liveDir(env, sha, path.slice(0, i))).get(path.slice(i + 1)) ?? null; };
    await Promise.all(Object.entries(LIVE_FILES).map(async ([name, path]) => {
      const [a, b] = await Promise.all([at(built, path), at(head, path)]);
      if (a === b) return;
      const [x, y] = await Promise.all([a ? liveBlob(env, a) : null, b ? liveBlob(env, b) : null]);
      const d = liveFileDiff(name, x, y);
      if (d) files[name] = d;
    }));
  }
  return remember(liveDiffs, k, { v: 1, built, head, files }, 16);
}
// The latest season filed at a commit (src/data/spells.js spellStamp), read off the archive's tree in one call. The archive
// is filed on main alone, so on the database ("d1:<version>", no commit) it is read at main's head (5 December 2026: every
// manager change was refused with "No season on file" while the records ran on the database).
const spellStamps = new Map();
const spellStampAt = async (env, at) => { const head = /^d1:/.test(at) ? await mainHead(env) : at; return keepTry(spellStamps, head, async () => {
  const sha = (await liveDir(env, head, "public/avium")).get("pstats");
  const t = sha ? await gh(env, `/repos/${env.REPO}/git/trees/${sha}?recursive=1`) : null;
  const s = spellStamp((t?.tree || []).map(e => e.path));
  if (!s) throw new Error("No season on file to date a manager's spell by");
  return s;
}, 8); };
// The files a change to the records rewrites: each records file and each sheet that differs. Every side whose manager the
// change moves gets the move on its record first (src/data/spells.js), so a coach never inherits his side's history.
// On the database (11 December 2026, the free plan's CPU) a file no record of which changed is not written out at all (a
// record a change leaves alone is the same object, src/data/draft.js applyDraft), one that changed goes over as its
// records, and the sheets are left to the sync, which writes them to main from the records (exportTo).
async function filesFor(env, head, rec, next) {
  if (sidesMoved(rec, next).length) next = withSpells(rec, next, await spellStampAt(env, head));
  const out = {}, db = !!storeOf(env);
  for (const k of ["players", "managers", "teams", "leagues"]) {
    const a = rec[k] || [], b = next[k] || [];
    if (a.length === b.length && a.every((r, i) => r === b[i])) continue;
    if (db) { out[`src/data/${k}.json`] = { records: b }; continue; }
    const ta = dumpRecords(a), tb = dumpRecords(b); if (ta !== tb) out[`src/data/${k}.json`] = tb;
  }
  if (db) return out;
  const before = sheetsFromRecords(rec), after = sheetsFromRecords(next);
  for (const f of Object.keys(after)) if (after[f] !== before[f]) out[`src/presets/${f}.tsv`] = after[f];
  return out;
}
// How squads are judged, against these records.
// Kept for the players' array it was made from: the database's is the same frozen array while nothing changes them.
const judged = new WeakMap();
const judge = (rec) => judged.get(rec.players) || (judged.set(rec.players, judgeOf(rec)), judged.get(rec.players));
const judgeOf = (rec) => { const ovr = new Map(rec.players.map(r => [r.id, r.ovr])), pos = new Map(rec.players.map(r => [r.id, posList(r.pos)]));
  return { labels: (t) => slotLabels(sposFor, t.formation, t.squad.length, !NATIONAL_FILES.has(t.file)), fit: posFitCost, ovr: (id) => ovr.get(id) ?? 0, pos: (id) => pos.get(id) || [] }; };

// ── the college draft (src/data/collegedraft.js) ──────────────────────────────────────────────────
// Every club picks by hand, the overseer for Nichirin's (the user, 14 October 2026, after the start picked NL2's 24 at
// once: "Undo, You Pick NL By Hand"); a pick is made automatically only when its two hours run out.
const BY_HAND = () => true;
// One step of a draft: the overseer's start, pause, resume or giving a pick, a pick, or a tick; then every pick due made at
// once. { files, message, result } to commit, { result } when nothing changed, or { errors }.
async function draftStep(env, head, rec, editors, drafts, login, a, now) {
  const scope = scopeOf(editors, login), over = scope.role === "overseer";
  const d0 = (a.id ? drafts.find(d => d.id === a.id) : null) || currentDraft(drafts);
  if (!d0) return { errors: ["There is no draft"] };
  let d = d0;
  if (["start", "pause", "resume", "give"].includes(a.action) && !over) return { errors: ["That is the overseer's to do"] };
  if (a.action === "start") { const s = startDraft(rec, d, a.order, a.stats ?? null, now); if (s.errors) return s; d = s.draft; }
  else if (["pause", "resume", "give"].includes(a.action)) { const s = steerDraft(rec, d, a.action, { n: a.n, club: a.club ?? null, now }); if (s.errors) return s; d = s.draft; }
  else if (a.action === "pick") {
    const p = pickDue(d), t = p ? rec.teams.find(x => teamKey(x) === p.club) : null;
    if (!p || p.n !== a.n) return { errors: [`Pick ${a.n} is not on the clock`] };
    if (!over && !(t && owns(scope, t))) return { errors: ["That pick is not yours to make"] };
  } else if (a.action !== "tick") return { errors: ["Unknown action"] };
  // The season's stats live in its season file (src/data/seasonfile.js); a draft started before that names the .tsv.
  const statsOf = async (p) => { const j = await readText(env, head, p.replace(/\.tsv$/, ".json"), null);
    return j != null ? seasonTsv(JSON.parse(j)) || "" : readText(env, head, p, ""); };
  const board = d.stats ? ratingBoard(await statsOf(d.stats)) : [];
  const r = runDraft(rec, d, { now, hand: BY_HAND, board, h: judge(rec),
    pick: a.action === "pick" ? { n: a.n, player: a.player, out: a.out ?? null, by: login } : null });
  if (r.errors) return r;
  // A pick is sealed like any other change (src/data/worlds.js).
  if (r.patch) { const z = sealDraft(rec, r.patch, applyDraft); if (z.problems.length) return { errors: z.problems }; }
  if (!r.patch && JSON.stringify(r.draft) === JSON.stringify(d0)) return { result: { draft: d0, apply: null } };
  const files = { [DRAFT_FILE]: dumpDrafts(drafts.map(x => (x.id === d0.id ? r.draft : x))), ...(r.patch ? await filesFor(env, head, rec, applyDraft(rec, r.patch)) : null) };
  const own = a.action === "pick" ? 1 : 0, auto = r.made.slice(own), late = r.made.filter(n => r.draft.picks[n - 1].by === "clock");
  const what = a.action === "pick" ? `${login}, pick ${a.n}` : a.action === "tick" ? (late.length ? `pick ${late[0]}, time ran out` : "the clock")
    : `${login}, ${a.action}${a.action === "give" ? ` pick ${a.n}` : ""}`;
  return { files, message: `Draft: ${what}${auto.length - late.length > 0 ? `, ${auto.length - late.length} automatic` : ""}${r.draft.status === "done" && d0.status !== "done" ? ", over" : ""}`,
           result: { draft: r.draft, apply: r.patch } };
}
// Every five minutes: a draft whose clock has run out makes that pick, and the ones after it nobody picks by hand.
async function draftClock(env) {
  const d = currentDraft(await readOne(env, DRAFT_FILE, []));
  if (!d || d.status !== "running" || !(d.clock?.until && Date.parse(d.clock.until) <= Date.now())) return null;
  return withMain(env, async ({ head, rec, editors, drafts }) => { const r = await draftStep(env, head, rec, editors, drafts, "", { action: "tick" }, new Date(Date.now()));
    return r.errors ? { result: null } : r; });
}

// ── the mirror (server/store.js) ──────────────────────────────────────────────────────────────────
// What the database holds of main: the records and lists the worker reads and writes, the books and the trades logs, and
// the inputs only main changes (the editors, the form, the changelog, the archive's World Cups). The sheets are written
// from the records each time.
const TRACKED = /^src\/data\/(players|managers|teams|leagues|sheets|editors|requests|drafts|loans|form|activity)\.json$|^src\/data\/activity\/[\w-]+\.json$|^public\/(avium|arterra)\/pstats\/(changelog|finance|trades)\.tsv$/;
const MAIN_ONLY = (p) => p.startsWith("list:") || /^src\/data\/(editors|form)\.json$|\/changelog\.tsv$/.test(p);
const SYNC_DIRS = ["src/data", "src/data/activity", "src/presets", "public/avium/pstats", "public/arterra/pstats"], LISTS = ["public/avium/pstats/wc", "public/arterra/pstats/wc"];
// Main at a commit, as { path: blob sha } for what the database tracks and the sheets, and each listing's names.
async function mainAt(env, head) {
  const at = new Map(), lists = new Map();
  for (const d of SYNC_DIRS) for (const [name, sha] of await liveDir(env, head, d)) { const p = d + "/" + name; if (TRACKED.test(p) || derived(p)) at.set(p, sha); }
  for (const d of LISTS) { const names = [...(await liveDir(env, head, d)).keys()].sort(); if (!names.length) continue;
    const body = JSON.stringify(names); lists.set("list:" + d, body); at.set("list:" + d, "names:" + await blobSha(body)); }
  return { at, lists };
}
// Every side rated from its eleven again, over records a merge left.
function rerated(players, teams) {
  const ovr = new Map(players.map(p => [p.id, p.ovr])); let n = 0;
  const out = teams.map(t => { const o = teamOvr(t, (id) => ovr.get(id)); if (o === t.ovr) return t; n++; return { ...t, ovr: o }; });
  return n ? out : null;
}
// THE FIRST RUN: the database filled from main.
async function bootstrap(env, S, head) {
  const { at, lists } = await mainAt(env, head), files = {};
  for (const [p, sha] of at) if (!derived(p)) files[p] = p.startsWith("list:") ? lists.get(p) : await liveBlob(env, sha);
  const v = await S.commit(0, files, null);
  await S.marked({ shas: Object.fromEntries(at), seen: head, commits: [{ sha: head, ver: v }] });
}
// MAIN CHANGED FROM OUTSIDE: each file it changed since the last sync merged into the database (server/store.js merge3).
// A bundle built from any of those commits is the database as it was at the last sync with main's changes on top, so
// each is known as that version, and the live patch since it carries the merge and everything after.
async function importFrom(env, S, head, seen) {
  const { at, lists } = await mainAt(env, head), had = await S.synced(), shas = {};
  const since = (await S.verOf(seen)) ?? 0;
  for (let i = 0; i < 3; i++) {
    const s = await S.current(), files = {};
    for (const [p, sha] of at) {
      if (had.get(p) === sha) continue;
      shas[p] = sha;
      if (derived(p)) continue;
      const theirs = p.startsWith("list:") ? lists.get(p) : await liveBlob(env, sha);
      const base = had.has(p) && !p.startsWith("list:") ? await liveBlob(env, had.get(p)).catch(() => null) : null, ours = s.text(p);
      const merged = MAIN_ONLY(p) ? theirs : merge3(p, base, theirs, ours);
      if (merged != null && merged !== ours) files[p] = merged;
    }
    const P = "src/data/players.json", T = "src/data/teams.json";
    if (files[P] || files[T]) { const r = rerated(JSON.parse(files[P] ?? s.text(P)), JSON.parse(files[T] ?? s.text(T))); if (r) files[T] = dumpRecords(r); }
    try { if (Object.keys(files).length) await S.commit(s.ver, files, null); break; }
    catch (e) { if (e.status !== 422 || i === 2) throw e; }
  }
  let between = [];
  try { between = ((await gh(env, `/repos/${env.REPO}/compare/${seen}...${head}`)).commits || []).map(c => c.sha); } catch {}
  await S.marked({ shas, seen: head, commits: [...new Set([...between, head])].map(sha => ({ sha, ver: since })) });
}
// THE DATABASE TO MAIN: every file that reads otherwise than main has it, and the sheets, in one commit that says what
// each save since the last said.
async function exportTo(env, S, head) {
  if ((await S.verOf(head)) === (await S.ver())) return null;
  const s = await S.current();
  await S.keep(s).catch((e) => console.error("keep:", e?.message || e));
  // Only what changed since the last export is put together and weighed against main (11 December 2026, the free plan's
  // CPU: every export built and hashed every file and every sheet); the sheets only when a records file changed.
  const had = await S.synced(), files = {}, shas = {}, since = Number((await S.meta("exported")) ?? -1);
  const moved = (p) => since < 0 || !had.has(p) || (s.paths.get(p)?.ver ?? Infinity) > since;
  const put = async (p, t) => { const sha = await blobSha(t); if (had.get(p) !== sha) { files[p] = t; shas[p] = sha; } };
  for (const p of s.files()) if (!MAIN_ONLY(p) && !p.startsWith(SUBS) && moved(p)) await put(p, s.text(p));
  if (["players", "managers", "teams", "sheets", "leagues"].some(k => moved(`src/data/${k}.json`))) {
    const rec = Object.fromEntries(["players", "managers", "teams", "sheets", "leagues"].map(k => [k, s.json(`src/data/${k}.json`) || []]));
    for (const [f, t] of Object.entries(sheetsFromRecords(rec))) await put(`src/presets/${f}.tsv`, t);
  }
  if (!Object.keys(files).length) { await S.marked({ commits: [{ sha: head, ver: s.ver }], done: s.ver }); return null; }
  const said = (await S.pending(s.ver)).map(x => x.message), who = [...new Set(said.map(m => (m.match(/^Registry: ([^,\s]+)/) || [])[1]).filter(Boolean))];
  const message = said.length === 1 ? said[0] : said.length ? `Registry: ${said.length} saves (${who.join(", ")})\n\n${said.join("\n")}` : "Registry: the database and main merged";
  const tree = treeOf.get(head) || remember(treeOf, head, (await gh(env, `/repos/${env.REPO}/git/commits/${head}`)).tree.sha, 64);
  const sha = await commit(env, head, tree, files, message);
  await S.marked({ shas, seen: sha, commits: [{ sha, ver: s.ver }], done: s.ver });
  return sha;
}
// ONE SYNC, one at a time across every worker: the database filled on its first run, main's outside changes merged in,
// then the database committed to main. A main that moves meanwhile is left for the next.
async function sync(env) {
  const S = storeOf(env);
  if (!S || !(await S.lease())) return null;
  try {
    const head = await mainHead(env), seen = await S.meta("seen");
    if ((await S.ver()) === 0) { await bootstrap(env, S, head); return null; }
    if (head !== seen) await importFrom(env, S, head, seen);
    return await exportTo(env, S, head).catch(e => { if (e.status === 422) return null; throw e; });
  } finally { await S.unlease(); }
}
// Nothing is served from an empty database: the first request fills it.
let filled = false, checkedAt = 0;
async function ready(env, ctx) {
  const S = storeOf(env);
  // A WORKER ON THE DATABASE NEVER SERVES IT BEHIND MAIN. Another worker the database refused for its limit commits to
  // main instead, and this one went on serving the database without that commit: a deal undone, a draft started still
  // waiting (29 November 2026). Every fifteen seconds at most, main's head is held against the last one the database took
  // in; behind it, the database syncs first, and if it refuses for the limit this worker goes to main with the rest
  // (orMain).
  if (filled && !d1Back) {
    if (Date.now() - checkedAt < LIVE_EVERY) return;
    checkedAt = Date.now();
    const head = await mainHead(env).catch(() => null);
    if (head && head !== (await S.meta("seen"))) await sync(env).catch((e) => { if (refused(e)) throw e; console.error("sync:", e?.message || e); });
    return;
  }
  // First request of a worker, or back from main after the limit: commits main took meanwhile come in before anything
  // is served from the database.
  if ((await S.ver()) > 0) {
    if (d1Back || (await mainHead(env).catch(() => null)) !== (await S.meta("seen"))) await sync(env).catch((e) => { if (refused(e)) throw e; console.error("sync:", e?.message || e); });
    checkedAt = Date.now();
    filled = true; d1Back = false; return;
  }
  await sync(env);
  if ((await S.ver()) === 0) throw Object.assign(new Error("the registry is starting: try again in a minute"), { status: 503 });
  filled = true;
}
// THE APP'S ONE POLL (src/App.tsx): beside the patch, a stamp for the requests, the draft and the log, and the requests
// (r=) and the drafts (d=) themselves when the stamp the app sent is not the current one, so a page open all evening
// asks one thing a minute rather than four.
const EXTRAS = { requests: "src/data/requests.json", drafts: DRAFT_FILE, activity: ACTIVITY_FILE };
// A file's stamp: the version it last changed at in the database, or its blob on main.
const stampIn = (s) => (p) => "v" + (s.paths.get(p)?.ver ?? 0);
const stampAt = (env, head) => async (p) => { const i = p.lastIndexOf("/"); return (await liveDir(env, head, p.slice(0, i))).get(p.slice(i + 1)) || ""; };
async function liveExtras(env, S, head, url) {
  const s = S ? await S.current() : null, stamp = s ? stampIn(s) : stampAt(env, head);
  const stamps = Object.fromEntries(await Promise.all(Object.entries(EXTRAS).map(async ([k, p]) => [k, await stamp(p)]))), out = { stamps };
  for (const [k, q] of [["requests", "r"], ["drafts", "d"]])
    if (url.searchParams.has(q) && url.searchParams.get(q) !== stamps[k]) out[k] = s ? (s.json(EXTRAS[k]) ?? []) : await readJson(env, head, EXTRAS[k], []);
  return out;
}
// THE DRAFT BOARD, AS IT HAPPENS (src/App.tsx): the board asks with the drafts' stamp it holds and is answered the moment
// they change, or after t seconds (twenty at most) that they have not, so an open board sees a pick within a second or
// two for three asks a minute. The database is looked at every second and a half; main's head every three, a read GitHub
// does not count while it has not moved.
async function draftWait(env, url) {
  const had = String(url.searchParams.get("s") || ""), until = Date.now() + 1000 * Math.min(20, Math.max(1, +url.searchParams.get("t") || 20));
  for (;;) {
    const S = storeOf(env), s = S ? await S.current() : null, head = s ? null : await mainHead(env);
    const stamp = await (s ? stampIn(s) : stampAt(env, head))(DRAFT_FILE);
    if (stamp !== had) return { stamp, drafts: s ? (s.json(DRAFT_FILE) ?? []) : await readJson(env, head, DRAFT_FILE, []) };
    if (Date.now() >= until) return { stamp };
    await new Promise(r => setTimeout(r, S ? 1500 : 3000));
  }
}
// THE LIVE PATCH from the database: since the version the bundle's commit holds; a commit it does not know (built before
// the database, or since main's last sync) gets every file whole, and a sync is started so the next answer knows it.
const LIVE_KEYED = { players: true, managers: true, teams: true, leagues: true };
let liveWhole = null;
async function liveFromStore(env, S, built, ctx) {
  const s = await S.current(), since = built.startsWith("d1:") ? +built.slice(3) : await S.verOf(built);
  if (since == null) {
    ctx?.waitUntil?.(sync(env).catch(() => null));
    if (liveWhole?.ver !== s.ver) liveWhole = { ver: s.ver, files: S.liveSince(s, LIVE_FILES, LIVE_KEYED, null) };
    return { v: 1, built, head: "d1:" + s.ver, files: liveWhole.files };
  }
  return { v: 1, built, head: "d1:" + s.ver, files: since >= s.ver ? {} : S.liveSince(s, LIVE_FILES, LIVE_KEYED, since) };
}

// ── the web ───────────────────────────────────────────────────────────────────────────────────────
const origins = (env) => String(env.APP_ORIGINS || "").split(",").map(s => s.trim()).filter(Boolean);
function cors(req, env, res) {
  const o = req.headers.get("Origin");
  if (o && origins(env).includes(o)) {
    res.headers.set("Access-Control-Allow-Origin", o);
    res.headers.set("Access-Control-Allow-Headers", "authorization, content-type");
    res.headers.set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.headers.set("Vary", "Origin");
  }
  return res;
}
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: { "Content-Type": "application/json" } });
// Built by hand: Response.redirect() comes back with locked headers, and the CORS headers could not be added to it.
const redirect = (to) => new Response(null, { status: 302, headers: { Location: to } });
async function who(req, env) {
  const s = await unsign(env.SESSION_SECRET, (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""));
  return s?.login || null;
}
async function body(req, max = MAX_BODY) {
  const text = await req.text();
  if (text.length > max) throw Object.assign(new Error("Too large"), { status: 413 });
  return JSON.parse(text || "{}");
}

// Read main, work the change out, commit it; if main moved underneath, read again and redo (three tries).
async function withMain(env, work) {
  for (let i = 0; i < 3; i++) {
    const m = await readMain(env), out = await work(m);
    if (!out.files) return out.result;
    try { const S = storeOf(env), sha = S ? "d1:" + await S.commit(+m.head.slice(3), out.files, out.message) : await commit(env, m.head, m.tree, out.files, out.message);
      return { ...out.result, sha }; }
    catch (e) { if (e.status !== 422 || i === 2) throw e; }
  }
}

async function handle(req, env, ctx) {
  const url = new URL(req.url), path = url.pathname.replace(/\/+$/, "") || "/";
  if (req.method === "OPTIONS") return new Response(null, { status: 204 });

  if (path === "/login") {
    const ret = url.searchParams.get("return") || "";
    if (!origins(env).some(o => ret === o || ret.startsWith(o + "/"))) return json({ error: "Unknown return address" }, 400);
    const state = await sign(env.SESSION_SECRET, { r: ret, exp: Math.floor(Date.now() / 1000) + 600 });
    const to = new URL("https://github.com/login/oauth/authorize");
    to.searchParams.set("client_id", env.CLIENT_ID);
    to.searchParams.set("redirect_uri", url.origin + "/callback");
    to.searchParams.set("state", state);
    return redirect(to.toString());
  }
  if (path === "/callback") {
    const st = await unsign(env.SESSION_SECRET, url.searchParams.get("state"));
    if (!st) return json({ error: "Sign-in expired: start again" }, 400);
    if (url.searchParams.get("error")) return json({ error: "Sign-in cancelled on GitHub", reason: url.searchParams.get("error") }, 400);
    // The form GitHub documents for this exchange. Its own reason comes back on a refusal (a wrong client secret reads
    // incorrect_client_credentials, a used or stale code bad_verification_code), so a failure says what to fix.
    const tok = await fetch("https://github.com/login/oauth/access_token", { method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": UA },
      body: new URLSearchParams({ client_id: env.CLIENT_ID, client_secret: env.CLIENT_SECRET || "", code: url.searchParams.get("code") || "",
                                  redirect_uri: url.origin + "/callback" }).toString() }).then(r => r.json()).catch(() => ({}));
    if (!tok.access_token) return json({ error: "GitHub refused the sign-in", reason: tok.error || "no answer", detail: tok.error_description || "" }, 400);
    const user = await ghRaw(`${API}/user`, tok.access_token);
    const session = await sign(env.SESSION_SECRET, { login: user.login, exp: Math.floor(Date.now() / 1000) + 30 * 86400 });
    return redirect(`${st.r}#avium_session=${session}`);
  }
  if (path === "/live" && req.method === "GET") {
    const built = String(url.searchParams.get("built") || "");
    if (!/^[0-9a-f]{40}$/.test(built) && !/^d1:\d+$/.test(built)) return json({ error: "built must be a commit" }, 400);
    const S = storeOf(env);
    // A copy: the patch is kept and shared between answers, and the extras are this answer's alone.
    const out = { ...(S ? await liveFromStore(env, S, built, ctx) : await liveFor(env, built, await liveHead(env))) };
    Object.assign(out, await liveExtras(env, S, out.head, url).catch((e) => { console.error("live extras:", e?.message || e); return {}; }));
    const res = json(out);
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  if (path === "/requests" && req.method === "GET") return json(await readOne(env, "src/data/requests.json", []));
  if (path === "/seasons" && req.method === "GET") return json(await readOne(env, SUBS_LIST, []));
  const sf = path.match(/^\/seasons\/([\w-]+)\/file$/);
  if (sf && req.method === "GET") { const head = await liveHead(env), list = await readJson(env, head, SUBS_LIST, []), e = list.find(x => x.id === sf[1]);
    if (!e?.parts) return json({ error: "No such season" }, 404);
    const parts = await Promise.all(Array.from({ length: e.parts }, (_, i) => readText(env, head, subPart(e.id, i), "")));
    return json({ gz: parts.join("") }); }
  if (path === "/draft" && req.method === "GET") return json(await readOne(env, DRAFT_FILE, []));
  if (path === "/draft/wait" && req.method === "GET") { const res = json(await draftWait(env, url)); res.headers.set("Cache-Control", "no-store"); return res; }
  // The overseer reads the whole log; everyone else what publicLog leaves (src/data/activity.js).
  if (path === "/activity" && req.method === "GET") { const head = await liveHead(env);
    const [log, eds, l] = await Promise.all([readJson(env, head, ACTIVITY_FILE, []).then(live => logRead(env, head, live)), readOne(env, "src/data/editors.json"), who(req, env)]);
    const s = scopeOf(eds, l);
    if (s.role === "overseer") return json(log);
    const shown = publicLog(log, allOverseers(eds));
    if (!s.worlds) return json(shown);
    // A universe's overseer reads their universe's entries whole, the other's as everyone does.
    const { rec } = await readMain(env), all = allOverseers(eds);
    return json(log.map(e => (s.worlds.includes(entryWorld(rec, e)) ? e : publicLog([e], all)[0])).filter(Boolean)); }

  const login = await who(req, env);
  if (!login) return json({ error: "Sign in first" }, 401);
  if (path === "/me") return json(scopeOf(await editorsOf(env, await readOne(env, "src/data/editors.json")), login));

  if (path === "/save" && req.method === "POST") {
    const { cart, world } = await body(req);
    let errors = null;
    const result = await withMain(env, async ({ head, rec, editors, requests, activity, drafts, loans }) => {
      const books = await booksNow(env, head, rec, drafts, loans, scopeOf(editors, login).role === "overseer");
      const plan = planSave(rec, editors, requests, login, cart, { ...judge(rec), money: books.fin, world });
      if (plan.errors.length) { errors = plan.errors; return { result: null }; }
      const nothing = { result: { sha: null, applied: 0, apply: null, requests: [], waiting: requests } };
      if (!plan.apply && !plan.requests.length && !plan.money?.length) return nothing;
      const next = plan.apply ? applyDraft(rec, plan.apply) : rec, files = await filesFor(env, head, rec, next), waiting = [...requests, ...plan.requests];
      if (plan.requests.length) files["src/data/requests.json"] = JSON.stringify(waiting, null, 1) + "\n";
      const wrote = await booksWrite(env, head, books, plan.money, rec, next, drafts, loans, login);
      Object.assign(files, wrote.files);
      if (plan.apply || plan.money?.length) Object.assign(files, await tradeLog(env, head, rec, next, login, plan.money || []));
      const entry = activityEntry(rec, plan.apply, { id: crypto.randomUUID().slice(0, 8), by: login, at: new Date().toISOString(), what: "save" });
      if (entry && wrote.money) entry.money = wrote.money;
      if (entry) Object.assign(files, await logFiles(env, head, logWith(activity, entry)));
      const added = ["players", "managers", "teams", "leagues"].reduce((n, k) => n + (plan.apply?.add?.[k]?.length || 0), 0);
      const applied = plan.apply ? draftChanges(rec, plan.apply).filter(c => c.field !== "pos").length + added : 0;
      if (!Object.keys(files).length) return nothing;
      const parts = [applied && `${applied} change${applied > 1 ? "s" : ""}`, plan.requests.length && `${plan.requests.length} request${plan.requests.length > 1 ? "s" : ""}`].filter(Boolean);
      return { files, message: `Registry: ${login}, ${parts.join(" and ") || "a deal"}`,
               result: { applied, apply: applied ? plan.apply : null, requests: plan.requests, waiting, money: wrote.money?.rows || [] } };
    });
    return errors ? json({ errors }, 422) : json(result);
  }
  if (path === "/draft" && req.method === "POST") {
    const { id, action, n, player, out, club, order, stats } = await body(req);
    let errors = null;
    const result = await withMain(env, async ({ head, rec, editors, drafts }) => {
      const r = await draftStep(env, head, rec, editors, drafts, login, { id, action, n, player, out, club, order, stats }, new Date(Date.now()));
      if (r.errors) { errors = r.errors; return { result: null }; }
      return r;
    });
    return errors ? json({ errors }, 422) : json(result);
  }
  // MANY ANSWERS, ONE SAVE (src/data/rules.js settleMany): each as its own answer would be, in order, in one commit. One
  // the rules refuse says why and the rest go on; nothing is committed when none goes through.
  if (path === "/requests" && req.method === "POST") {
    const { answers } = await body(req);
    if (!Array.isArray(answers) || !answers.length || answers.length > 500) return json({ error: "Not a list of answers" }, 400);
    const result = await withMain(env, async ({ head, rec, editors, requests, activity, drafts, loans }) => {
      const books = await booksNow(env, head, rec, drafts, loans, scopeOf(editors, login).role === "overseer");
      // Every answer is judged against the same books, each deal's money coming off them as it goes through.
      const fin = { ...books.fin, balance: new Map(books.fin.balance), draft: books.fin.draft ? JSON.parse(JSON.stringify(books.fin.draft)) : null };
      const s = settleMany(rec, editors, requests, login, answers, (cur) => ({ ...judge(cur), money: fin }));
      const wrote = s.done.length ? await booksWrite(env, head, books, s.money, rec, s.rec, drafts, loans, login) : { files: {}, money: null };
      const result = { done: s.done, errors: s.errors, applies: s.applies, waiting: s.left };
      if (!s.done.length) return { result };
      const files = { ...(s.applies.length ? await filesFor(env, head, rec, s.rec) : null), "src/data/requests.json": JSON.stringify(s.left, null, 1) + "\n", ...wrote.files };
      if (s.applies.length) Object.assign(files, await tradeLog(env, head, rec, s.rec, login, s.money));
      if (s.applies.length) { let cur = rec; const parts = s.applies.map(d => { const e = activityEntry(cur, d, {}); cur = applyDraft(cur, d); return e; });
        const asked = [...new Set(requests.filter(r => s.done.includes(r.id) && answers.find(a => a.id === r.id)?.action === "accept").map(r => r.by))];
        const entry = mergeEntries(parts, { id: crypto.randomUUID().slice(0, 8), by: login, at: new Date().toISOString(), what: "accept", for: asked });
        if (entry && wrote.money) entry.money = wrote.money;
        if (entry) Object.assign(files, await logFiles(env, head, logWith(activity, entry))); }
      const acts = [...new Set(answers.filter(a => s.done.includes(a.id)).map(a => a.action + "s"))].join(" and ");
      return { files, message: `Registry: ${login} ${acts} ${s.done.length} request${s.done.length > 1 ? "s" : ""}`, result };
    });
    return json(result);
  }
  const m = path.match(/^\/requests\/([\w-]+)$/);
  if (m && req.method === "POST") {
    const { action, edits, note, moves, sides } = await body(req);
    if (!["accept", "decline", "withdraw", "counter"].includes(action)) return json({ error: "Unknown action" }, 400);
    let errors = null;
    const result = await withMain(env, async ({ head, rec, editors, requests, activity, drafts, loans }) => {
      const r = requests.find(x => x.id === m[1]);
      if (!r) { errors = ["No such request"]; return { result: null }; }
      const books = r.kind === "deal" ? await booksNow(env, head, rec, drafts, loans, scopeOf(editors, login).role === "overseer") : null;
      const s = settleRequest(rec, editors, r, login, action, { ...judge(rec), money: books?.fin || null }, { edits, note, moves, sides, others: requests });
      if (s.errors?.length) { errors = s.errors; return { result: null }; }
      const left = s.request ? requests.map(x => (x.id === r.id ? s.request : x)) : requests.filter(x => x.id !== r.id);
      const after = s.apply ? applyDraft(rec, s.apply) : rec;
      const wrote = books && (s.apply || s.money) ? await booksWrite(env, head, books, [s.money], rec, after, drafts, loans, login) : { files: {}, money: null };
      const files = { ...(s.apply ? await filesFor(env, head, rec, after) : null), "src/data/requests.json": JSON.stringify(left, null, 1) + "\n", ...wrote.files };
      if (s.apply || s.money) Object.assign(files, await tradeLog(env, head, rec, after, login, [s.money]));
      const entry = s.apply ? activityEntry(rec, s.apply, { id: crypto.randomUUID().slice(0, 8), by: login, at: new Date().toISOString(), what: "accept", for: [r.by] }) : null;
      if (entry && wrote.money) entry.money = wrote.money;
      if (entry) Object.assign(files, await logFiles(env, head, logWith(activity, entry)));
      return { files, message: `Registry: ${login} ${action}s ${r.teamName}'s ${r.kind === "deal" ? "offer" : "request"}`,
               result: { done: !!s.done, apply: s.apply || null, request: s.request, waiting: left, money: wrote.money?.rows || [] } };
    });
    return errors ? json({ errors }, 422) : json(result);
  }
  // A SEASON SENT FOR FILING (src/data/seasonfile.js): an editor's own nation's competition, simmed on their machine and
  // sent as its season file, gzipped. It waits under subs/ (never written to main) until the overseer files it into the
  // archive or turns it down; whoever sent it may take it back.
  if (path === "/seasons" && req.method === "POST") {
    const { world, comp, season, name, gz, size, engine, matches, jobs, note } = await body(req, SUB_MAX);
    if (!WORLDS.includes(world)) return json({ error: "Unknown universe" }, 400);
    if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(String(comp || ""))) return json({ error: "Pick a competition" }, 400);
    if (!/^\d{4}$/.test(String(season || ""))) return json({ error: "The season is the year it ends, four figures" }, 400);
    if (typeof gz !== "string" || !gz || !/^[A-Za-z0-9+/=]+$/.test(gz)) return json({ error: "Not a season file" }, 400);
    const doc = await unGz(gz).then(JSON.parse).catch(() => null);
    if (!doc || doc.v !== 1 || !Array.isArray(doc.sides) || !Array.isArray(doc.matches)) return json({ error: "Not a season file" }, 400);
    let errors = null;
    const result = await withMain(env, async ({ head, rec, editors }) => {
      const scope = scopeOf(editors, login, world);
      if (scope.role === "viewer") { errors = ["Only editors can send a season"]; return { result: null }; }
      // A universe's overseer sends only that universe's sides unchecked: the other's are held to their own nations'.
      if (scope.role !== "overseer") {
        const byKey = new Map(rec.teams.map(t => [teamKey(t), t]));
        const out = doc.sides.filter(s => !(s.id && byKey.has(s.id) && owns(scope, byKey.get(s.id)))).map(s => s.name);
        if (out.length) { errors = [`Only your own nation's sides: ${out.slice(0, 6).join(", ")}${out.length > 6 ? ` and ${out.length - 6} more` : ""}`]; return { result: null }; }
      }
      const list = await readJson(env, head, SUBS_LIST, []), id = crypto.randomUUID().slice(0, 8), files = {}, n = Math.ceil(gz.length / SUB_PART);
      for (let i = 0; i < n; i++) files[subPart(id, i)] = gz.slice(i * SUB_PART, (i + 1) * SUB_PART);
      const e = { id, by: login, at: new Date().toISOString(), world, comp, season: String(season), name: String(name || "").slice(0, 80), parts: n,
                  size: +size || null, engine: engine || doc.made?.engine || null, matches: +matches || doc.matches.length, jobs: +jobs || 0, note: String(note || "").slice(0, 500) };
      files[SUBS_LIST] = JSON.stringify([...list, e], null, 1) + "\n";
      return { files, message: `Registry: ${login} sends ${comp} ${season} for filing`, result: { season: e } };
    });
    return errors ? json({ errors }, 422) : json(result);
  }
  const ss = path.match(/^\/seasons\/([\w-]+)$/);
  if (ss && req.method === "POST") {
    const { action, note } = await body(req);
    if (!["approve", "decline", "withdraw"].includes(action)) return json({ error: "Unknown action" }, 400);
    let errors = null, filed = null;
    const result = await withMain(env, async ({ head, editors }) => {
      const list = await readJson(env, head, SUBS_LIST, []), e = list.find(x => x.id === ss[1]);
      if (!e || e.status) { errors = ["No such season waiting"]; return { result: null }; }
      const scope = scopeOf(editors, login, e.world);
      if (action === "withdraw" ? String(e.by).toLowerCase() !== login.toLowerCase() && scope.role !== "overseer" : scope.role !== "overseer") {
        errors = [action === "withdraw" ? "Only the sender can withdraw it" : "That is the overseer's to do"]; return { result: null }; }
      const files = {}, at = new Date().toISOString();
      for (let i = 0; i < e.parts; i++) files[subPart(e.id, i)] = null;
      if (action === "approve" && !filed) {
        // The file itself goes straight to main (it can be larger than the database keeps in one value); the reviewer's
        // re-check needed the jobs, the archive does not.
        const gz = (await Promise.all(Array.from({ length: e.parts }, (_, i) => readText(env, head, subPart(e.id, i), "")))).join("");
        const doc = JSON.parse(await unGz(gz)); delete doc.jobs;
        const to = `public/${e.world}/pstats/${e.comp}/${e.season}.json`, mh = await mainHead(env);
        await commit(env, mh, (await gh(env, `/repos/${env.REPO}/git/commits/${mh}`)).tree.sha, { [to]: JSON.stringify(doc) }, `Archive: ${e.comp} ${e.season}, sent by ${e.by}`);
        filed = to;
      }
      const left = action === "withdraw" ? list.filter(x => x.id !== e.id)
        : list.map(x => (x.id === e.id ? { ...x, parts: 0, status: action === "approve" ? "filed" : "declined", by2: login, at2: at, ...(note ? { note2: String(note).slice(0, 500) } : null) } : x));
      files[SUBS_LIST] = JSON.stringify(left.slice(-200), null, 1) + "\n";
      return { files, message: `Registry: ${login} ${action === "approve" ? "accepts" : action === "decline" ? "declines" : "withdraws"} ${e.comp} ${e.season}`, result: { list: left, filed } };
    });
    return errors ? json({ errors }, 422) : json(result);
  }
  // UNDO (src/data/activity.js): an entry in the log taken back, by the overseer or whoever made it, while nothing it
  // touched has changed since. The undo is itself an entry, which can be undone in turn.
  const u = path.match(/^\/activity\/([\w-]+)$/);
  if (u && req.method === "POST") {
    const { action } = await body(req);
    if (action !== "undo") return json({ error: "Unknown action" }, 400);
    let errors = null;
    const result = await withMain(env, async ({ head, rec, editors, activity, drafts, loans }) => {
      // An entry rolled into the archive is found there, and marked undone there.
      let e = (activity || []).find(x => x.id === u[1]), month = null;
      if (!e) for (const m of await archiveMonths(env, head)) { const a = await readJson(env, head, archiveFile(m), []); e = a.find(x => x.id === u[1]); if (e) { month = [m, a]; break; } }
      if (!e) { errors = ["No such entry"]; return { result: null }; }
      const scope = scopeOf(editors, login, entryWorld(rec, e));
      if (scope.role !== "overseer" && String(e.by).toLowerCase() !== login.toLowerCase()) { errors = ["Only the overseer or whoever made it can undo it"]; return { result: null }; }
      const p = undoPlan(rec, e, judge(rec));
      if (p.errors.length) { errors = p.errors; return { result: null }; }
      const z = sealDraft(rec, p.apply, applyDraft);
      if (z.problems.length) { errors = z.problems; return { result: null }; }
      const next = applyDraft(rec, p.apply), at = new Date().toISOString();
      // A universe's overseer undoing someone else's: nothing of the other may move with it.
      if (scope.keeper && String(e.by).toLowerCase() !== login.toLowerCase() && (e.money || outsideWorld(rec, next, scope.keeper).length)) {
        errors = [`You oversee ${WORLD_NAME[scope.keeper]} alone`]; return { result: null }; }
      const back = activityEntry(rec, p.apply, { id: crypto.randomUUID().slice(0, 8), by: login, at, what: "undo", undoes: e.id });
      const log = logWith(month ? activity : markUndone(activity, e.id, login, at), back);
      // The money of the deals it made goes back with it.
      const paid = e.money ? booksUndo(await booksNow(env, head, rec, drafts, loans, true), e.money, drafts, loans, login) : {};
      const files = { ...(await filesFor(env, head, rec, next)), ...(await logFiles(env, head, log)), ...(await tradeLog(env, head, rec, next, login)), ...paid };
      // What the app is sent back: the log as it now reads, the entry marked undone wherever it sits.
      const full = (await logRead(env, head, log)).map(x => (x.id === e.id && !x.undone ? { ...x, undone: { by: login, at } } : x));
      if (month) files[archiveFile(month[0])] = dumpActivity(archiveWith(files[archiveFile(month[0])] ? JSON.parse(files[archiveFile(month[0])]) : [], markUndone(month[1], e.id, login, at)));
      return { files, message: `Registry: ${login} undoes ${e.by}'s ${e.what}`, result: { apply: p.apply, activity: scope.role === "overseer" && !scope.keeper ? full
        : full.map(x => (scope.worlds?.includes(entryWorld(rec, x)) ? x : publicLog([x], allOverseers(editors))[0])).filter(Boolean) } };
    });
    return errors ? json({ errors }, 422) : json(result);
  }
  return json({ error: "Not found" }, 404);
}

export default {
  async fetch(req, env, ctx) {
    // A spare of the request, for a second go on main once the database has read its body and refused.
    const spare = storeOf(env) && req.clone ? req.clone() : req; let tries = 0;
    try { return cors(req, env, await orMain(env, async () => { const q = tries++ ? spare : req; if (storeOf(env)) await ready(env, ctx); return handle(q, env, ctx); })); }
    catch (e) { const m = String(e?.message || e), lim = storeOf(env) && e?.status !== 429 && overLimit(m);
      return cors(req, env, json({ error: lim ? LIMIT_SAID : m }, lim ? 429 : e?.status && e.status < 600 ? e.status : 500)); }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(orMain(env, () => draftClock(env)).catch((e) => console.error("draft clock:", e?.message || e)));
    if (storeOf(env)) ctx.waitUntil(sync(env).catch((e) => console.error("sync:", e?.message || e)));
  },
};
