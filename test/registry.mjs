// THE REGISTRY, END TO END, as it runs since 11 December 2026: the worker (server/worker.js) against a real SQLite
// database behind D1's interface, queueing every change; the queue (server/queue.js) working the jobs out in a git
// checkout of this repo's records, pushing to a stand-in for main, and bringing the database up to it. Sign-in, the live
// patch, a save, a loan, a refusal, a commit from outside, a season sent and filed, a job done twice, and what each of
// the worker's answers costs.
//
//   node test/registry.mjs      (bundles server/worker.js and server/queue.js with esbuild first)
import { execFileSync } from "node:child_process";
import { generateKeyPairSync } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), DIR = mkdtempSync(join(tmpdir(), "registry-"));
const bundle = async (src, out, platform) => { execFileSync(join(ROOT, "node_modules/.bin/esbuild"), [join(ROOT, src), "--bundle", "--format=esm", `--platform=${platform}`, `--outfile=${join(DIR, out)}`, "--log-level=error"]);
  return import(pathToFileURL(join(DIR, out)).href); };
const worker = (await bundle("server/worker.js", "worker.mjs", "neutral")).default, Q = await bundle("server/queue.js", "queue.mjs", "node");
const { teamKey, idOf } = await import("../src/data/draft.js");
const { applyLive } = await import("../src/data/live.js");
const { spellStamp } = await import("../src/data/spells.js");

let fails = 0;
const ok = (name, cond, got) => { if (!cond) fails++; console.log(`  ${cond ? "ok  " : "FAIL"}  ${name}${cond || got === undefined ? "" : "   " + JSON.stringify(got).slice(0, 400)}`); };

// ── D1, as the Workers runtime gives it and as Cloudflare's API answers the queue, over SQLite ──
const sql = new DatabaseSync(":memory:");
const norm = (a) => a.map(x => (x === undefined ? null : typeof x === "boolean" ? +x : x));
const go = (s, args) => { const st = sql.prepare(s); return /^\s*(SELECT|WITH)\b/i.test(s) ? st.all(...args) : (st.run(...args), []); };
class Stmt {
  constructor(s, args = []) { this.s = s; this.args = args; }
  bind(...a) { return new Stmt(this.s, norm(a)); }
  async all() { return { results: go(this.s, this.args), success: true }; }
  async run() { go(this.s, this.args); return { success: true }; }
  async first(col) { const r = sql.prepare(this.s).get(...this.args); return r == null ? null : col ? r[col] : r; }
}
const DB = { prepare: (s) => new Stmt(s), async batch(list) { sql.exec("BEGIN"); try { const out = list.map(x => ({ results: go(x.s, x.args), success: true })); sql.exec("COMMIT"); return out; } catch (e) { sql.exec("ROLLBACK"); throw e; } } };
const q = async (s, params = []) => go(s, norm(params));
const one = (s, ...a) => sql.prepare(s).get(...a);

// ── main: a bare repository holding this checkout's records, and the queue's checkout of it ──
const ORIGIN = join(DIR, "origin.git"), SEED = join(DIR, "seed"), WORK = join(DIR, "work");
const sh = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 1 << 30 });
const copy = (p) => { const f = join(ROOT, p); if (!existsSync(f)) return; mkdirSync(dirname(join(SEED, p)), { recursive: true }); cpSync(f, join(SEED, p), { recursive: true }); };
for (const f of readdirSync(join(ROOT, "src/data"))) if (f.endsWith(".json")) copy(`src/data/${f}`);
copy("src/data/activity"); copy("src/presets");
for (const w of ["avium", "arterra"]) { for (const f of ["changelog", "finance", "trades"]) copy(`public/${w}/pstats/${f}.tsv`); copy(`public/${w}/pstats/wc`); }
// A manager's move is dated by the latest season on file; only its name is read.
const stamp = spellStamp(sh(ROOT, "ls-tree", "-r", "--name-only", "HEAD", "public/avium/pstats").split("\n").map(p => p.replace("public/avium/pstats/", "")));
const last = stamp && sh(ROOT, "ls-tree", "-r", "--name-only", "HEAD", "public/avium/pstats").split("\n").find(p => p.includes("/" + stamp.slice(6) + "."));
if (last) { mkdirSync(dirname(join(SEED, last)), { recursive: true }); writeFileSync(join(SEED, last), "{}"); }
sh(DIR, "init", "--quiet", "-b", "main", SEED); sh(SEED, "add", "-A"); sh(SEED, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "--quiet", "-m", "c0");
sh(DIR, "clone", "--quiet", "--bare", SEED, ORIGIN); sh(ORIGIN, "config", "uploadpack.allowFilter", "true");
sh(DIR, "clone", "--quiet", "file://" + ORIGIN, WORK);
const G = Q.gitAt(WORK), originHead = () => sh(ORIGIN, "rev-parse", "main").trim(), atMain = (p) => sh(ORIGIN, "show", `main:${p}`);
// A commit made on main from outside (a rating pass, a hand edit).
const outside = (changes, message) => { sh(SEED, "pull", "--quiet", "file://" + ORIGIN, "main"); for (const [p, t] of Object.entries(changes)) writeFileSync(join(SEED, p), t);
  sh(SEED, "add", "-A"); sh(SEED, "-c", "user.name=t", "-c", "user.email=t@t", "commit", "--quiet", "-m", message); sh(SEED, "push", "--quiet", "file://" + ORIGIN, "HEAD:main"); return originHead(); };
const started = [], log = [];
const drain = () => Q.drain(q, WORK, { G, log: (m) => log.push(m), dispatch: (wf) => started.push(wf) });

// ── GitHub's stand-in, for sign-in and for starting runs ──
const REPO = "auroruse/avium-football-engine";
const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs1", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
const env = { REPO, APP_ID: "5241706", CLIENT_ID: "Iv-test", CLIENT_SECRET: "s", PRIVATE_KEY: privateKey, SESSION_SECRET: "session-secret", APP_ORIGINS: "https://auroruse.github.io", DB };
const runs = [];
const reply = (o, status = 200) => new Response(o === null ? null : JSON.stringify(o), { status, headers: { "Content-Type": "application/json" } });
globalThis.fetch = async (url, opts = {}) => {
  const u = new URL(url), m = opts.method || "GET", auth = opts.headers?.Authorization || "";
  if (u.host === "github.com" && u.pathname === "/login/oauth/access_token") return reply({ access_token: "user:" + new URLSearchParams(opts.body).get("code") });
  if (u.pathname === "/user") return reply({ login: auth.slice("Bearer user:".length) });
  const p = u.pathname.replace(`/repos/${REPO}`, "");
  if (p === "/installation") return reply({ id: 7 });
  if (u.pathname === "/app/installations/7/access_tokens") return reply({ token: "inst", expires_at: new Date(Date.now() + 3600e3).toISOString() });
  if (p === "/git/ref/heads/main") return reply({ object: { sha: originHead() } });
  if (p === "/dispatches" && m === "POST") { runs.push(JSON.parse(opts.body).event_type); return reply(null, 204); }
  if (p.startsWith("/compare/")) { const [a, b] = p.slice(9).split("...");
    const st = a === b ? "identical" : (() => { try { sh(ORIGIN, "merge-base", "--is-ancestor", a, b); return "ahead"; } catch { return "behind"; } })(); return reply({ status: st }); }
  return reply({ message: "unexpected " + m + " " + u.pathname }, 404);
};
const later = [], ctx = { waitUntil: (p) => later.push(p) };
const settle = async () => { while (later.length) await later.shift(); };
const cost = new Map();
const call = async (path, { method = "GET", session, body, raw } = {}) => {
  const t0 = performance.now();
  const res = await worker.fetch(new Request("https://avium-registry.avium.workers.dev" + path, { method, redirect: "manual",
    headers: { Origin: "https://auroruse.github.io", ...(session ? { Authorization: "Bearer " + session } : null), ...(body ? { "Content-Type": "application/json" } : null) },
    body: raw ?? (body ? JSON.stringify(body) : undefined) }), env, ctx);
  const text = await res.text(), ms = performance.now() - t0, k = method + " " + path.split("?")[0].replace(/\/[0-9a-f-]{8,}(?=\/|$)/g, "/<id>");
  if (!path.startsWith("/jobs/")) cost.set(k, Math.max(cost.get(k) || 0, ms));
  let data = null; try { data = JSON.parse(text); } catch {}
  return { status: res.status, data, text, location: res.headers.get("Location") };
};
const signIn = async (login) => { const g = await call("/login?return=" + encodeURIComponent("https://auroruse.github.io/x/"));
  const back = await call(`/callback?code=${encodeURIComponent(login)}&state=${encodeURIComponent(new URL(g.location).searchParams.get("state"))}`);
  return new URL(back.location).hash.replace("#avium_session=", ""); };
// A change sent, the queue run, and its answer waited for, as the app does (src/App.tsx authed).
const change = async (path, session, body, raw) => {
  const r = await call(path, { method: "POST", session, body, raw });
  if (r.status !== 202) return r;
  await settle(); await drain();
  const w = await call(`/jobs/${r.data.queued}?t=1`, { session });
  return { status: w.data?.done ? w.data.code : 0, data: w.data?.result, job: r.data.queued };
};
const P0 = JSON.parse(readFileSync(join(SEED, "src/data/players.json"), "utf8")), T0 = JSON.parse(readFileSync(join(SEED, "src/data/teams.json"), "utf8"));
const recs = (p) => one("SELECT count(*) AS n FROM recs WHERE path = ?", p).n;

console.log("before the first run");
const boss = await signIn("auroruse"), stranger = await signIn("nobody-at-all");
let r = await call("/requests");
ok("an empty database says the registry is starting", r.status === 503 && /starting/.test(r.data?.error), r);

console.log("\nthe first run fills the database from main");
await drain();
const head0 = originHead();
ok("a row a player, a side, a manager and a league", recs("src/data/players.json") === P0.length && recs("src/data/teams.json") === T0.length
   && recs("src/data/managers.json") === JSON.parse(atMain("src/data/managers.json")).length, [recs("src/data/players.json"), P0.length]);
ok("the database knows main's commit as its version", one("SELECT ver FROM builds WHERE sha = ?", head0)?.ver === 1 && one("SELECT v FROM state WHERE k = 'seen'").v === head0);
r = await call("/requests");
ok("the requests come back as main has them", r.status === 200 && JSON.stringify(r.data) === JSON.stringify(JSON.parse(atMain("src/data/requests.json"))));
r = await call("/draft");
ok("the drafts too", r.status === 200 && JSON.stringify(r.data) === JSON.stringify(JSON.parse(atMain("src/data/drafts.json"))));
r = await call("/me", { session: boss });
ok("the overseer is the overseer", r.data?.role === "overseer", r.data);
r = await call("/activity", { session: boss });
const full = r.data, pub = (await call("/activity")).data;
ok("the overseer reads the whole log, everyone else the public one", Array.isArray(full) && Array.isArray(pub) && full.length >= pub.length && full.length > 0, [full?.length, pub?.length]);
r = await call(`/live?built=${head0}`);
ok("a build of main's commit has nothing to lay over", r.status === 200 && r.data.head === "d1:1" && Object.keys(r.data.files).length === 0 && r.data.stamps?.requests === "v1", r.data);
r = await call(`/live?built=${"f".repeat(40)}`);
const whole = r.data;
ok("a build it does not know gets every file whole, and a run is asked for", whole?.files?.players?.all?.length === P0.length && whole.files.teams.all.length === T0.length
   && typeof whole.files["trades/avium"]?.text === "string" && Array.isArray(whole.files.loans?.all), Object.keys(whole?.files || {}));
await settle();
ok("  (the run asked for)", runs.length === 1, runs);

console.log("\na save, queued and worked out");
const club = T0.find(t => t.file === "NCH" && t.code === "SHZ"), kS = teamKey(club), K = T0.find(t => t.file === "NCH" && t.code === "SPK"), kK = teamKey(K);
const colour = club.home === "#123456" ? "#654321" : "#123456";
r = await call("/save", { method: "POST", session: boss, body: { cart: { v: 1, players: {}, teams: { [kS]: { home: colour } } } } });
ok("the save is queued at once", r.status === 202 && typeof r.data?.queued === "string", r);
const queued = r.data.queued;
await settle();
ok("  and a run asked for", runs.length === 2, runs);
r = await call(`/jobs/${queued}?t=1`, { session: stranger });
ok("nobody else can wait on it", r.status === 404, r);
r = await call(`/jobs/${queued}?t=1`, { session: boss });
ok("waiting, it is not done yet", r.data?.done === false && r.data.status === "queued", r.data);
await drain();
r = await call(`/jobs/${queued}?t=1`, { session: boss });
ok("worked out, the answer is the save's own", r.data?.done && r.data.code === 200 && r.data.result.applied >= 1 && r.data.result.sha === "d1:2" && Array.isArray(r.data.result.waiting), r.data);
const t1 = JSON.parse(atMain("src/data/teams.json")).find(t => teamKey(t) === kS);
ok("main has it, in a commit of its own with the job's trailer", t1.home === colour && new RegExp(`Registry-Job: ${queued}`).test(sh(ORIGIN, "log", "-1", "--format=%B", "main")));
r = await call(`/live?built=${head0}`);
const after = applyLive({ teams: T0, players: P0 }, r.data);
ok("the live patch carries only the side that changed", r.data.head === "d1:2" && r.data.files.teams?.put?.length === 1 && r.data.files.teams.put[0].home === colour && !r.data.files.players, Object.keys(r.data.files));
ok("  and laid over the build it gives main's records", JSON.stringify(after.teams) === JSON.stringify(JSON.parse(atMain("src/data/teams.json"))));
ok("the site is redeployed from the run", started.includes("deploy.yml") && started.includes("renames.yml"), started);

console.log("\na loan (the deal that never answered on the free plan)");
const man = S_man();
function S_man() { return club.squad.map(idOf).filter(Boolean)[12]; }
r = await change("/save", boss, { cart: { v: 1, players: {}, deals: [{ sides: [kS, kK], moves: [{ kind: "player", id: man, to: kK, loan: true }] }] } });
const loans = JSON.parse(atMain("src/data/loans.json"));
ok("the loan goes through", r.status === 200 && r.data.sha && !r.data.errors, r);
ok("  he is at the club he is lent to, and on the loans list", JSON.parse(atMain("src/data/teams.json")).find(t => teamKey(t) === kK).squad.map(idOf).includes(man) && loans.some(l => l.id === man && l.from === kS && l.to === kK));
r = await call(`/live?built=d1:2`);
ok("  the patch carries both sides and the loans", r.data.files.teams?.put?.length === 2 && r.data.files.loans?.all?.some(l => l.id === man), Object.keys(r.data.files));

console.log("\na save the rules refuse");
const h1 = originHead();
r = await change("/save", stranger, { cart: { v: 1, players: {}, teams: { [kS]: { home: "#000001" } } } });
ok("is refused with the rules' reasons, as before", r.status === 422 && Array.isArray(r.data?.errors) && r.data.errors.length > 0, r);
ok("  and main is untouched", originHead() === h1);
r = await change("/save", boss, "not json at all");
ok("a body that is not a cart is refused", r.status === 400 || r.status === 422, r);

console.log("\na commit main takes from outside");
const ver0 = +one("SELECT v FROM state WHERE k = 'ver'").v, p0 = P0[5];
const P1 = JSON.parse(atMain("src/data/players.json")).map(p => (p.id === p0.id ? { ...p, ovr: p.ovr === 60 ? 61 : 60 } : p));
const hx = outside({ "src/data/players.json": JSON.stringify(P1, null, 1) + "\n" }, "a rating pass");
r = await call("/requests");
await worker.scheduled({}, env, ctx); await settle();
ok("the clock sees main moved and asks for a run", runs.length >= 3, runs);
await drain();
r = await call(`/live?built=d1:${ver0}`);
ok("the database takes it in, one player's row", r.data.files.players?.put?.length === 1 && r.data.files.players.put[0].id === p0.id && one("SELECT v FROM state WHERE k = 'seen'").v === hx, r.data.files.players);

console.log("\na season sent for filing, and filed");
const doc = { v: 1, sides: [{ id: kS, name: club.name }], matches: [], made: { engine: "test" }, jobs: [1] };
const gz = gzipSync(Buffer.from(JSON.stringify(doc))).toString("base64");
r = await change(`/seasons?world=avium&comp=testcup&season=1936&name=t.json&size=10&matches=0&jobs=1&note=hello`, boss, null, gz);
const sid = r.data?.season?.id;
ok("it is listed, with its parts kept in the database and not on main", r.status === 200 && sid && (await call("/seasons")).data.some(e => e.id === sid) && !sh(ORIGIN, "ls-tree", "-r", "--name-only", "main").includes("subs/"), r);
r = await call(`/seasons/${sid}/file`);
ok("its file comes back as sent", r.data?.gz === gz);
r = await change(`/seasons?world=avium&comp=testcup&season=1936`, boss, null, gzipSync(Buffer.from("{}")).toString("base64"));
ok("a file that is not a season is refused, and its parts go", r.status === 400 && one("SELECT count(*) AS n FROM own WHERE path LIKE 'subs/%' AND path NOT LIKE ?", `subs/${sid}/%`).n === 1, [r, one("SELECT count(*) AS n FROM own").n]);
started.length = 0;
r = await change(`/seasons/${sid}`, boss, { action: "approve" });
const filed = JSON.parse(atMain("public/avium/pstats/testcup/1936.json"));
ok("filed, it is on main without its jobs, and its parts are gone", r.status === 200 && r.data.filed && filed.sides[0].id === kS && !("jobs" in filed) && !one("SELECT 1 AS x FROM own WHERE path LIKE ?", `subs/${sid}/%`), r);
ok("  the books are closed from it", started.includes("books.yml"), started);

console.log("\na transfer between two owners, asked and accepted, then undone");
{
  const { slotLabels } = await import("../src/data/positions.js");
  const E = await import("./engine.mjs");
  const now = () => ({ teams: JSON.parse(atMain("src/data/teams.json")), players: JSON.parse(atMain("src/data/players.json")) });
  const ids = (t) => t.squad.map(v => idOf(v) ?? null), lab = (t) => slotLabels(E.sposFor, t.formation, t.squad.length, !["AVIUM", "ARTERRA"].includes(t.file));
  const skj = await signIn("SwiftorArrow"), ale = await signIn("mrrv533-creator"), varh = await signIn("GeneralVarah");
  let rec = now();
  const buyer = rec.teams.find(t => t.file === "SKJ"), seller = rec.teams.find(t => t.file === "ALE" && t.code === "LEI");
  const star = ids(seller)[10];
  const cart = { v: 1, players: {}, deals: [{ sides: [teamKey(buyer), teamKey(seller)], moves: [{ kind: "player", id: star, to: teamKey(buyer) }] }] };
  r = await change("/save", skj, { cart });
  const reqId = r.data?.requests?.[0]?.id;
  ok("signing another owner's starter becomes a request; nobody moves", r.status === 200 && reqId && r.data.applied === 0 && JSON.stringify(now().teams) === JSON.stringify(rec.teams), r.data);
  ok("  everyone sees it, at once", (await call("/requests")).data.some(x => x.id === reqId) && (await call("/live?built=d1:1&r=")).data.requests.some(x => x.id === reqId));
  r = await change(`/requests/${reqId}`, varh, { action: "accept" });
  ok("a third editor cannot answer it", r.status === 422 && /Not yours/.test(r.data.errors[0]), r.data);
  r = await change(`/requests/${reqId}`, ale, { action: "accept" });
  const fin = now();
  ok("the other owner accepts: it goes live", r.status === 200 && r.data.done && r.data.sha && ids(fin.teams.find(t => teamKey(t) === teamKey(buyer))).includes(star), r.data);
  const entry = (await call("/activity", { session: boss })).data.find(e => e.what === "accept");
  ok("  and the log has it", !!entry, (await call("/activity", { session: boss })).data.slice(0, 2));
  r = await change(`/activity/${entry.id}`, boss, { action: "undo" });
  ok("the overseer undoes it: he is back where he was", r.status === 200 && ids(now().teams.find(t => teamKey(t) === teamKey(seller))).includes(star)
     && r.data.activity.find(e => e.id === entry.id)?.undone, r.data);
}

console.log("\na job whose commit reached main before its run stopped");
const twice = "job-done-twice";
sql.prepare("INSERT INTO jobs (id, login, route, body, at, status) VALUES (?, 'auroruse', '/save', ?, ?, 'queued')").run(twice, JSON.stringify({ cart: { v: 1, players: {}, teams: { [kS]: { away: "#0000AA" } } } }), Date.now());
outside({ "README-test.md": "x" }, `Registry: auroruse, 1 change\n\nRegistry-Job: ${twice}`);
const h2 = originHead();
await drain();
r = await call(`/jobs/${twice}?t=1`, { session: boss });
ok("is not done again", r.data?.done && r.data.result?.recovered === true && originHead() === h2, r.data);

console.log("\nwhat the worker's answers cost: the median of five, local, SQLite in process (on Cloudflare a query is I/O, not CPU)");
const hNow = originHead(), newer = outside({ "README-test2.md": "y" }, "a newer build");
const timed = [["GET /live, a known build", () => call(`/live?built=${head0}&r=&d=`)], ["GET /live, a build after the database", () => call(`/live?built=${newer}`)],
  ["GET /live, an unknown build (every file whole)", () => call(`/live?built=${"e".repeat(40)}`)], ["GET /requests", () => call("/requests")], ["GET /draft", () => call("/draft")],
  ["GET /activity, the overseer", () => call("/activity", { session: boss })], ["GET /me", () => call("/me", { session: boss })], ["GET /seasons", () => call("/seasons")],
  ["GET /jobs/<id>, done", () => call(`/jobs/${queued}?t=1`, { session: boss })], ["POST /save, queued", () => call("/save", { method: "POST", session: boss, body: { cart: { v: 1, players: {} } } })]];
const med = [];
for (const [name, f] of timed) { const t = []; for (let i = 0; i < 5; i++) { const t0 = performance.now(); await f(); t.push(performance.now() - t0); } t.sort((a, b) => a - b); med.push([name, t[2]]); }
for (const [name, ms] of med) console.log(`  ${ms.toFixed(2).padStart(7)} ms  ${name}`);
r = await call(`/live?built=${newer}`);
ok("a build from after the database's commit has nothing to lay over", r.data?.head && Object.keys(r.data.files).length === 0, Object.keys(r.data?.files || {}));
ok("every answer but every file whole is under 5 ms here", med.every(([n, ms]) => ms < 5 || /whole/.test(n)), med);

console.log(fails ? `\n${fails} failed` : "\nall passed");
if (fails) for (const l of log) console.log("  | " + l);
process.exit(fails ? 1 : 0);
