// THE REGISTRY ON ITS DATABASE (server/store.js), end to end: the worker run against a real SQLite database behind D1's
// interface (node:sqlite) and a stand-in for GitHub. The first request fills the database from main; every file comes back
// byte for byte; a save is one transaction that touches GitHub not at all; a stale save and a record the tables refuse
// are both refused whole; the live patch carries what changed; the sync commits the database to main with the sheets and
// the saves' messages, and merges main's own changes in, field by field.
//
//   node test/d1.mjs        (bundles server/worker.js with esbuild first)
import { execFileSync } from "node:child_process";
import { createHash, generateKeyPairSync } from "node:crypto";
import { readFileSync, readdirSync, mkdtempSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), DIR = mkdtempSync(join(tmpdir(), "d1-"));
const bundle = (src, out) => { execFileSync(join(ROOT, "node_modules/.bin/esbuild"), [join(ROOT, src), "--bundle", "--format=esm", "--platform=neutral", `--outfile=${join(DIR, out)}`, "--log-level=error"]); return import(pathToFileURL(join(DIR, out)).href); };
const worker = (await bundle("server/worker.js", "worker.mjs")).default, St = await bundle("server/store.js", "store.mjs");
const { teamKey } = await import("../src/data/draft.js");

let fails = 0;
const ok = (name, cond, got) => { if (!cond) fails++; console.log(`  ${cond ? "ok  " : "FAIL"}  ${name}${cond || got === undefined ? "" : "   " + JSON.stringify(got).slice(0, 400)}`); };

// ── D1, as the Workers runtime gives it, over SQLite ──
function d1() {
  const db = new DatabaseSync(":memory:");
  const norm = (a) => a.map(x => (x === undefined ? null : typeof x === "boolean" ? +x : x));
  class Stmt {
    constructor(sql, args = []) { this.sql = sql; this.args = args; }
    bind(...a) { return new Stmt(this.sql, norm(a)); }
    go() { const st = db.prepare(this.sql);
      if (/^\s*(SELECT|WITH)\b/i.test(this.sql)) return { results: st.all(...this.args), success: true, meta: {} };
      const r = st.run(...this.args); return { results: [], success: true, meta: { changes: Number(r.changes) } }; }
    async all() { return this.go(); }
    async run() { return this.go(); }
    async first(col) { const r = db.prepare(this.sql).get(...this.args); return r == null ? null : col ? r[col] : r; }
  }
  return { raw: db, prepare: (sql) => new Stmt(sql),
    async batch(list) { db.exec("BEGIN"); try { const out = list.map(s => s.go()); db.exec("COMMIT"); return out; } catch (e) { db.exec("ROLLBACK"); throw e; } } };
}

// ── main, and GitHub's stand-in (as test/server.mjs, with compare) ──
const REPO = "auroruse/avium-football-engine", APP_ID = "5241706";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const DB = d1();
const env = { REPO, APP_ID, CLIENT_ID: "Iv-test", CLIENT_SECRET: "client-secret", PRIVATE_KEY: privateKey, SESSION_SECRET: "session-secret",
              APP_ORIGINS: "https://auroruse.github.io", DB };
const start = {}, put = (p) => { if (existsSync(join(ROOT, p))) start[p] = readFileSync(join(ROOT, p), "utf8"); };
for (const f of ["players", "managers", "teams", "leagues", "sheets", "editors", "requests", "drafts", "loans", "form", "activity"]) put(`src/data/${f}.json`);
for (const f of readdirSync(join(ROOT, "src/data/activity"))) put(`src/data/activity/${f}`);
for (const f of readdirSync(join(ROOT, "src/presets"))) if (f.endsWith(".tsv")) put(`src/presets/${f}`);
for (const f of ["changelog", "finance", "trades"]) put(`public/avium/pstats/${f}.tsv`);
for (const f of readdirSync(join(ROOT, "public/avium/pstats/wc"))) put(`public/avium/pstats/wc/${f}`);
// Commits named as GitHub names them, forty hex digits.
const H = (x) => createHash("sha1").update(x).digest("hex"), C0 = H("c0");
const gh = { commits: new Map([[C0, start]]), parents: new Map(), trees: new Map(), head: C0, n: 0, log: [], calls: 0 };
const blobs = new Map(), blobSha = (t) => { const b = Buffer.from(t, "utf8"); return createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest("hex"); };
const reply = (o, status = 200) => new Response(o === null ? null : JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
// A commit made on main from outside (a script, a hand edit): these files changed.
const outside = (changes) => { const sha = H("x" + ++gh.n), files = { ...gh.commits.get(gh.head), ...changes }; gh.commits.set(sha, files); gh.parents.set(sha, gh.head); gh.head = sha; return sha; };
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url), m = opts.method || "GET", auth = opts.headers?.Authorization || "";
  if (u.host === "github.com" && u.pathname === "/login/oauth/access_token") return reply({ access_token: "user:" + new URLSearchParams(opts.body).get("code") });
  if (u.pathname === "/user") return reply({ login: auth.slice("Bearer user:".length) });
  gh.calls++;
  const p = u.pathname.replace(`/repos/${REPO}`, "");
  if (p === "/installation") return reply({ id: 7 });
  if (u.pathname === "/app/installations/7/access_tokens") return reply({ token: "inst", expires_at: new Date(Date.now() + 3600e3).toISOString() });
  if (p === "/git/ref/heads/main") return reply({ object: { sha: gh.head } });
  if (p.startsWith("/git/commits/") && m === "GET") return reply({ tree: { sha: "tree:" + p.split("/").pop() } });
  if (p.startsWith("/compare/")) { const [a, b] = p.slice(9).split("..."), out = []; for (let c = b; c && c !== a; c = gh.parents.get(c)) out.unshift({ sha: c }); return reply({ commits: out }); }
  if (p.startsWith("/contents/")) {
    const files = gh.commits.get(u.searchParams.get("ref")), f = decodeURIComponent(p.slice("/contents/".length));
    const kids = new Map();
    for (const [path, text] of Object.entries(files)) if (path.startsWith(f + "/")) { const rest = path.slice(f.length + 1), i = rest.indexOf("/");
      if (i < 0) { const sha = blobSha(text); blobs.set(sha, text); kids.set(rest, { name: rest, type: "file", sha }); } else kids.set(rest.slice(0, i), { name: rest.slice(0, i), type: "dir", sha: "d:" + rest.slice(0, i) }); }
    return kids.size ? reply([...kids.values()]) : reply({ message: "Not Found" }, 404);
  }
  if (p.startsWith("/git/blobs/")) { const t = blobs.get(p.split("/").pop()); return t == null ? reply({ message: "Not Found" }, 404) : new Response(t, { status: 200 }); }
  if (p === "/git/trees" && m === "POST") {
    const b = JSON.parse(opts.body), files = { ...(gh.trees.get(b.base_tree)?.files || gh.commits.get(b.base_tree.slice(5))) };
    for (const e of b.tree) files[e.path] = e.content;
    const sha = "t" + ++gh.n; gh.trees.set(sha, { files, paths: b.tree.map(e => e.path) }); return reply({ sha });
  }
  if (p === "/git/commits" && m === "POST") { const b = JSON.parse(opts.body), sha = H("c" + ++gh.n), t = gh.trees.get(b.tree);
    gh.commits.set(sha, t.files); gh.parents.set(sha, b.parents[0]); gh.log.push({ sha, message: b.message, paths: t.paths.sort(), parent: b.parents[0] }); return reply({ sha }); }
  if (p === "/git/refs/heads/main" && m === "PATCH") { const b = JSON.parse(opts.body), c = gh.log.find(x => x.sha === b.sha);
    if (c.parent !== gh.head) return reply({ message: "Update is not a fast forward" }, 422); gh.head = b.sha; return reply({}); }
  return reply({ message: "unexpected " + m + " " + u.pathname }, 404);
};
const later = [], ctx = { waitUntil: (p) => later.push(p) };
const settle = async () => { while (later.length) await later.shift(); };
const call = async (path, { method = "GET", session, body } = {}) => {
  const res = await worker.fetch(new Request("https://avium-registry.avium.workers.dev" + path, { method, redirect: "manual",
    headers: { Origin: "https://auroruse.github.io", ...(session ? { Authorization: "Bearer " + session } : null), ...(body ? { "Content-Type": "application/json" } : null) },
    body: body ? JSON.stringify(body) : undefined }), env, ctx);
  const text = await res.text(); let data = null; try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, location: res.headers.get("Location") };
};
const signIn = async (login) => { const go = await call("/login?return=" + encodeURIComponent("https://auroruse.github.io/x/"));
  const back = await call(`/callback?code=${encodeURIComponent(login)}&state=${encodeURIComponent(new URL(go.location).searchParams.get("state"))}`);
  return new URL(back.location).hash.replace("#avium_session=", ""); };
const sync = async () => { await worker.scheduled({}, env, ctx); await settle(); };
const S = new St.Store(DB), main = (p) => gh.commits.get(gh.head)[p];
const count = (t) => DB.raw.prepare(`SELECT count(*) n FROM ${t}`).get().n;

console.log("the first request fills the database from main");
const skj = await signIn("SwiftorArrow"), boss = await signIn("auroruse");
let r = await call("/requests");
ok("it answers once filled", r.status === 200 && Array.isArray(r.data), r);
const P0 = JSON.parse(start["src/data/players.json"]), T0 = JSON.parse(start["src/data/teams.json"]);
ok("a row a player, a manager, a side and a league", count("players") === P0.length && count("teams") === T0.length && count("managers") === JSON.parse(start["src/data/managers.json"]).length
   && count("leagues") === JSON.parse(start["src/data/leagues.json"]).length, [count("players"), count("teams")]);
let s = await S.current();
const tracked = Object.keys(start).filter(p => !p.startsWith("src/presets/") && !p.includes("/wc/"));
const off = tracked.filter(p => s.text(p) !== start[p]);
ok("every file it holds comes back byte for byte", !off.length, off);
const kinds = Object.fromEntries([...s.paths].map(([p, x]) => [p, x.kind]));
ok("records kept as rows, the rest each one body", ["players", "requests", "drafts", "loans", "sheets", "activity"].every(f => kinds[`src/data/${f}.json`] === "rows")
   && kinds["public/avium/pstats/finance.tsv"] === "body" && kinds["src/data/editors.json"] === "body", kinds);
ok("the World Cups on file are listed", s.list("public/avium/pstats/wc").includes("1936.tsv") || s.list("public/avium/pstats/wc").length > 0, s.list("public/avium/pstats/wc"));
ok("nothing was committed to main", !gh.log.length);
// Another worker, reading the database once now and only what changes after.
const S2 = new St.Store(DB); await S2.current();

console.log("saving");
const club = T0.find(t => t.file === "SKJ"), K = teamKey(club), callsBefore = gh.calls;
r = await call("/save", { method: "POST", session: skj, body: { cart: { v: 1, players: {}, teams: { [K]: { formation: "4-4-2", home: "#123456" } } } } });
ok("an editor's save goes live in the database", r.status === 200 && /^d1:\d+$/.test(r.data.sha), r.data);
ok("without a call to GitHub", gh.calls === callsBefore, gh.calls - callsBefore);
s = await S.current();
ok("the side's row reads the change", JSON.parse(s.rows.get("src/data/teams.json").find(x => x.key === K).data).home === "#123456");
ok("only that side's row was written", s.rows.get("src/data/teams.json").filter(x => x.ver === s.ver).length === 1);
ok("and the log's one new entry, its others where they were", DB.raw.prepare("SELECT count(*) n FROM rows WHERE path = 'src/data/activity.json' AND ver = ?").get(s.ver).n === 1,
   DB.raw.prepare("SELECT count(*) n FROM rows WHERE ver = ?").get(s.ver).n);
const v1 = s.ver;
r = await call("/live?built=" + C0);
ok("the live patch from main's commit carries that side alone", r.status === 200 && r.data.files.teams?.put?.length === 1 && r.data.files.teams.put[0].home === "#123456"
   && !r.data.files.players, Object.keys(r.data?.files || {}));
r = await call("/live?built=" + "f".repeat(40));
ok("a commit it does not know gets every file whole", r.status === 200 && Array.isArray(r.data.files.players?.all) && r.data.files.players.all.length === P0.length);
await settle();

console.log("refusals");
let e = await S.commit(v1 - 1, { "src/data/teams.json": start["src/data/teams.json"] }, "x").catch(x => x);
ok("a save made on an older version is refused whole", e?.status === 422 && (await S.current()).ver === v1, e?.message);
const bad = P0.map((p, i) => (i === 0 ? { ...p, ovr: 120 } : p)), dump = (rows) => "[\n" + rows.map(x => JSON.stringify(x)).join(",\n") + "\n]\n";
e = await S.commit(v1, { "src/data/players.json": dump(bad) }, "x").catch(x => x);
ok("a rating the table cannot hold is refused by the database itself", e?.status === 400 && /CHECK/.test(e.message) && JSON.parse((await S.current()).rows.get("src/data/players.json")[0].data).ovr === P0[0].ovr, e?.message);
e = await S.commit(v1, { "src/data/teams.json": dump(T0.map((t, i) => (i === 0 ? { ...t, home: "red" } : t))) }, "x").catch(x => x);
ok("so is a kit that is not a colour", e?.status === 400, e?.message);


console.log("the mirror");
await sync();
ok("one commit to main", gh.log.length === 1, gh.log.map(x => x.paths));
ok("the teams file, that nation's sheet and the log", JSON.stringify(gh.log[0].paths) === JSON.stringify(["src/data/activity.json", "src/data/teams.json", "src/presets/SKJ.tsv"]), gh.log[0]?.paths);
ok("named for the save", /^Registry: SwiftorArrow/.test(gh.log[0].message), gh.log[0].message);
ok("main reads as the database does", main("src/data/teams.json") === (await S.current()).text("src/data/teams.json"));
ok("its commit is known as the version it holds", (await S.verOf(gh.head)) === (await S.current()).ver);
const n0 = gh.log.length; await sync();
ok("nothing new, nothing committed", gh.log.length === n0);

console.log("over the limit");
{ const real = DB.batch, now = Date.now; DB.batch = async () => { throw new Error("D1_ERROR: Exceeded maximum daily rows written: SQLITE_ERROR"); };
  const v = (await S.current()).ver, n = gh.log.length, w = await call("/save", { method: "POST", session: skj, body: { cart: { v: 1, players: {}, teams: { [K]: { away: "#654321" } } } } });
  DB.batch = real;
  ok("over Cloudflare's database limit, the save goes to main instead", w.status === 200 && gh.log.length === n + 1 && JSON.parse(main("src/data/teams.json")).find(t => teamKey(t) === K).away === "#654321" && (await S.current()).ver === v, w);
  r = await call("/draft");
  ok("and until midnight UTC the worker reads main", r.status === 200 && gh.log.length === n + 1);
  Date.now = () => now() + 86400e3;
  try { r = await call("/draft"); await settle(); } finally { Date.now = now; }
  s = await S.current();
  ok("after it, main's commits come into the database before it answers", r.status === 200 && JSON.parse(s.rows.get("src/data/teams.json").find(q => q.key === K).data).away === "#654321" && s.ver > v); }

console.log("main's own changes merged in");
// The overseer renames a man through the registry while a script on main changes his rating and a ledger line is added.
const man = P0.find(p => T0.some(t => t.squad.slice(0, 11).includes(p.id)) && !p.surname), side = T0.find(t => t.squad.slice(0, 11).includes(man.id));
r = await call("/save", { method: "POST", session: boss, body: { cart: { v: 1, players: { [man.id]: { name: "Testy " + man.name.split(" ").pop() } } } } });
ok("the rename goes live in the database", r.status === 200, r.data);
const sNow = await S.current(), ledgerDb = sNow.text("public/avium/pstats/finance.tsv");
const mp = JSON.parse(main("src/data/players.json")).map(p => (p.id === man.id ? { ...p, ovr: Math.min(99, p.ovr + 7) } : p));
const line = "1936\t2026-11-30T00:00:00.000Z\tt0001\tArminia Berelstein\tprize\t1000\t\toverseer";
const x = outside({ "src/data/players.json": dump(mp), "public/avium/pstats/finance.tsv": main("public/avium/pstats/finance.tsv") + line + "\n" });
await sync();
s = await S.current();
const got = JSON.parse(s.rows.get("src/data/players.json").find(q => q.key === man.id).data);
ok("the man keeps the registry's name and takes main's rating", got.name.startsWith("Testy") && got.ovr === Math.min(99, man.ovr + 7), got);
{ const ovr = new Map(s.json("src/data/players.json").map(p => [p.id, p.ovr])), row = JSON.parse(s.rows.get("src/data/teams.json").find(q => q.key === teamKey(side)).data);
  const xi = row.squad.slice(0, 11).map(v => (v && typeof v === "object" ? v.id : v)).filter(Boolean).map(id => ovr.get(id));
  ok("his side is rated again from its eleven", row.ovr === (xi.reduce((a, b) => a + b, 0) / xi.length).toFixed(1) && row.ovr !== side.ovr, [row.ovr, side.ovr]); }
ok("main's ledger line is in the database", s.text("public/avium/pstats/finance.tsv").endsWith(line + "\n") && s.text("public/avium/pstats/finance.tsv").startsWith(ledgerDb.split("\n")[0]));
ok("and the merge went back to main in one commit", gh.log.at(-1).parent === x && main("src/data/players.json") === s.text("src/data/players.json"), gh.log.at(-1));
r = await call("/live?built=" + x);
ok("a bundle built from main's own commit is known, and patched from before it", r.status === 200 && r.data.files.players?.put?.some(p => p.id === man.id), Object.keys(r.data?.files || {}));

console.log("the log and undo");
r = await call("/activity", { session: boss });
const log = r.data || [];
ok("the log reads across the live file and the archive", r.status === 200 && log.length > 100 && log.length <= 400 && log[0].by === "auroruse", [r.status, log.length]);
const mine = log.find(q => q.by === "SwiftorArrow" && (q.changes || []).some(c => c.id === K && c.field === "home"));
r = await call("/activity/" + mine?.id, { method: "POST", session: skj, body: { action: "undo" } });
s = await S.current();
ok("its maker undoes the save", r.status === 200 && JSON.parse(s.rows.get("src/data/teams.json").find(q => q.key === K).data).home === club.home, r.data?.errors || r.status);
ok("and the log marks it undone", (r.data?.activity || []).find(q => q.id === mine.id)?.undone?.by === "SwiftorArrow");

console.log("another worker");
{ const a = await S2.current(), b = await new St.Store(DB).current(), diff = b.files().filter(p => a.text(p) !== b.text(p));
  ok("brought up to now by what changed alone, it reads as a fresh read does", a.ver === b.ver && !diff.length && a.files().length === b.files().length, diff); }

console.log("reading cheaply");
await sync();
{ const cold = new St.Store(DB), real = DB.batch; let full = 0;
  DB.batch = async (list) => { if (list.some(q => /FROM lines ORDER BY path, n/.test(q.sql))) full++; return real.call(DB, list); };
  const [a, b] = await Promise.all([cold.current(), cold.current()]);
  DB.batch = real;
  const kept = DB.raw.prepare("SELECT count(*) n, min(ver) v FROM snap").get();
  // Written again only every 25 versions (store.js keep): a cold worker reads it and then what changed since.
  ok("the mirror keeps a copy of the database in a few rows", kept.n > 0 && kept.n < 20 && kept.v <= a.ver, kept);
  ok("a cold worker starts from it, and two reads at once share it, with no whole read", a === b && full === 0, full);
  const c = await new St.Store(DB).current(), d = b.files().filter(p => c.text(p) !== b.text(p));
  ok("and it reads as the database does", c.ver === b.ver && !d.length, d); }

console.log("a log kept as lines, as before");
{ const T = "public/avium/pstats/trades.tsv", text = (await S.current()).text(T), raw = DB.raw, v = (await S.current()).ver;
  raw.exec("BEGIN"); raw.prepare("DELETE FROM bodies WHERE path = ?").run(T);
  text.split("\n").forEach((l, n) => raw.prepare("INSERT INTO lines (path, n, line) VALUES (?, ?, ?)").run(T, n, l));
  raw.prepare("UPDATE paths SET kind = 'lines' WHERE path = ?").run(T); raw.prepare("DELETE FROM snap").run(); raw.exec("COMMIT");
  const before = await (async () => { const x = new St.Store(DB); x.kept = async () => null; return x.current(); })();
  ok("still reads as it did", before.text(T) === text && before.paths.get(T).kind === "lines");
  S.snap = null; const w = await S.commit(v, { [T]: text + "1936\tx\n" }, null).catch(e => e);
  const after = await new St.Store(DB).current(), behind = new St.Store(DB); behind.kept = async () => null; behind.snap = before;
  const caught = await behind.current();
  ok("its next save makes it one body, the lines gone", typeof w === "number" && after.paths.get(T).kind === "body" && after.text(T) === text + "1936\tx\n"
     && raw.prepare("SELECT count(*) n FROM lines WHERE path = ?").get(T).n === 0, [w, after.paths.get(T), after.text(T) === text + "1936\tx\n", raw.prepare("SELECT count(*) n FROM lines WHERE path = ?").get(T).n]);
  ok("and a worker that read it as lines follows by what changed", caught.text(T) === text + "1936\tx\n" && !caught.lines.has(T)); }

console.log("a save on both sides");
{ const P = "public/avium/pstats/finance.tsv", base = "H\na\nb\n", ours = "H\na\nb\nx\ny\n", theirs = "H\na\nb\nx\ny\nz\n";
  ok("lines both sides added come in once, main's own after them", St.merge3(P, base, theirs, ours) === "H\na\nb\nx\ny\nz\n", St.merge3(P, base, theirs, ours));
  ok("a line main wrote twice still comes in twice", St.merge3(P, base, "H\na\nb\nz\nz\n", ours) === "H\na\nb\nx\ny\nz\nz\n"); }
{ const A = "src/data/activity.json", e = (id, at) => ({ id, by: "x", at, what: "edit", changes: [] }), f = St.rowsSpec(A).fmt;
  const base = [e("b", "2"), e("a", "1")], ours = [e("d1", "3"), ...base], theirs = [e("m2", "5"), e("m1", "4"), ...base];
  const got = JSON.parse(St.merge3(A, f(base), f(theirs), f(ours))).map(r => r.id);
  ok("the log's entries from both sides land newest first", got.join() === "m2,m1,d1,b,a", got);
  const R = "src/data/requests.json", q = (id) => ({ id, by: "x", at: "1", kind: "deal" }), g = St.rowsSpec(R).fmt;
  const rq = JSON.parse(St.merge3(R, g([q("a"), q("b")]), g([q("a"), q("m"), q("b")]), g([q("a"), q("b"), q("d")]))).map(r => r.id);
  ok("elsewhere, rows only main added go where main has them", rq.join() === "a,m,b,d", rq); }
ok("busy is not the day's allowance", St.overloaded("D1_ERROR: D1 DB is overloaded. Requests queued for too long.") && !St.overloaded("D1_ERROR: Exceeded maximum daily rows written"));

console.log("one poll");
{ const v = (await S.current()).ver;
  let r = await call(`/live?built=d1:${v}&r=&d=`);
  const st = r.data?.stamps || {};
  ok("the poll stamps the requests, the draft and the log", r.status === 200 && ["requests", "drafts", "activity"].every(k => typeof st[k] === "string" && st[k]), r.data?.stamps);
  ok("and carries the requests and drafts the app's stamps are behind on", Array.isArray(r.data.requests) && Array.isArray(r.data.drafts) && r.data.drafts.length === (await S.current()).json("src/data/drafts.json").length);
  r = await call(`/live?built=d1:${v}&r=${st.requests}&d=${st.drafts}`);
  ok("not when they are current", r.status === 200 && !("requests" in r.data) && !("drafts" in r.data) && r.data.stamps.activity === st.activity);
  r = await call(`/live?built=d1:${v}`);
  ok("nor when it asked for none", r.status === 200 && !("requests" in r.data) && !("drafts" in r.data));
  // On main (no database), where the patch itself is kept between answers.
  const onMain = async (q) => { const res = await worker.fetch(new Request("https://avium-registry.avium.workers.dev" + q, { headers: { Origin: "https://auroruse.github.io" } }), { ...env, DB: undefined }, ctx); return res.json(); };
  const a = await onMain(`/live?built=${gh.head}&r=&d=`), b = await onMain(`/live?built=${gh.head}&r=${a.stamps?.requests}&d=${a.stamps?.drafts}`);
  ok("on main too, and an answer's extras are not kept for the next", Array.isArray(a.requests) && Array.isArray(a.drafts) && !("requests" in b) && !("drafts" in b), [Object.keys(a), Object.keys(b)]); }

console.log("the draft board, as it happens");
{ let r = await call("/draft/wait?s=&t=1");
  ok("a board holding nothing is answered at once with the drafts", r.status === 200 && Array.isArray(r.data.drafts) && r.data.stamp, r.data);
  const st = r.data.stamp, t0 = Date.now();
  r = await call(`/draft/wait?s=${st}&t=1`);
  ok("a board that is current waits, then is told nothing moved", r.status === 200 && !("drafts" in r.data) && r.data.stamp === st && Date.now() - t0 >= 900, Date.now() - t0);
  const D = "src/data/drafts.json", ds = (await S.current()).json(D), waiting = call(`/draft/wait?s=${st}&t=5`);
  await new Promise(res => setTimeout(res, 200));
  await S.commit((await S.ver()), { [D]: St.rowsSpec(D).fmt(ds.map((d, i) => (i === ds.length - 1 ? { ...d, window: (d.window || 0) + 1 } : d))) }, null);
  const t1 = Date.now(); r = await waiting;
  ok("and is answered within a beat of a change", r.status === 200 && Array.isArray(r.data.drafts) && r.data.stamp !== st && Date.now() - t1 < 2500, [Date.now() - t1, r.data.stamp]); 
  const onMain = async (q) => (await worker.fetch(new Request("https://avium-registry.avium.workers.dev" + q), { ...env, DB: undefined }, ctx)).json();
  const m = await onMain("/draft/wait?s=&t=1"), t2 = Date.now(), n = await onMain(`/draft/wait?s=${m.stamp}&t=1`);
  ok("on main too", Array.isArray(m.drafts) && m.stamp && !("drafts" in n) && n.stamp === m.stamp && Date.now() - t2 >= 900, [m.stamp, n]); }

console.log(fails ? `\n${fails} FAILED` : "\nall passed");
process.exit(fails ? 1 : 0);
