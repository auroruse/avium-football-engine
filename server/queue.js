// THE REGISTRY'S QUEUE, RUN ON GITHUB ACTIONS (.github/workflows/registry.yml). The worker (server/worker.js) puts every
// save, answer, draft step, season and undo in the database's jobs table and asks for this run; this works each one out
// against main (server/ops.js), commits it, pushes, and then brings the database up to main, records and all, so the
// app's live patch carries it. A job's answer is written back to the jobs table, where the app is waiting for it.
//
// Moukden and Kirin, 11 December 2026: "Everything needs to be optimized for the free plan" ... "Queue saves to GitHub".
// Here there is no CPU limit; a job takes a second or two, the run about a minute with its start.
//
//   node <bundle of this file>     in the checkout, with CLOUDFLARE_API_TOKEN, CLOUDFLARE_ACCOUNT_ID and GH_TOKEN
//
// Main stays the record. A run that cannot push (main moved) reads main again and works every job out again; a job
// whose commit reached main before a run stopped is known by its trailer (Registry-Job: <id>) and is not done twice.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { gunzipSync } from "node:zlib";
import { randomUUID } from "node:crypto";
import { registryOps, logViews } from "./ops.js";
import { DOCS, DOC_PART, RECORDS, SCHEMA, SUBS, SUBS_LIST, VIEW_FULL, VIEW_PUBLIC, WHOLE } from "./tables.js";
import { ACTIVITY_DIR, ACTIVITY_FILE } from "../src/data/activity.js";

const TRAILER = "Registry-Job";
const BOT = ["avium-football-registry[bot]", "avium-football-registry[bot]@users.noreply.github.com"];

// ── the database over Cloudflare's API ──
export function d1Rest({ account, database, token }) {
  return async (sql, params = []) => {
    for (let i = 0; ; i++) {
      const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${database}/query`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ sql, params }) });
      const j = await r.json().catch(() => null);
      if (j?.success) return j.result?.[0]?.results || [];
      if (i < 2 && (!j || r.status >= 500 || r.status === 429)) { await new Promise(res => setTimeout(res, 2000 * (i + 1))); continue; }
      throw new Error(`D1 ${r.status}: ${JSON.stringify(j?.errors || j).slice(0, 400)}`);
    }
  };
}

// ── main, in the checkout ──
export function gitAt(root) {
  const git = (args, opts = {}) => execFileSync("git", args, { cwd: root, encoding: "utf8", maxBuffer: 1 << 30, stdio: ["pipe", "pipe", opts.quiet ? "ignore" : "inherit"], ...opts });
  const tryGit = (args) => { try { return git(args, { quiet: true }); } catch { return null; } };
  return {
    git, tryGit,
    head: () => git(["rev-parse", "HEAD"]).trim(),
    show: (rev, path) => tryGit(["cat-file", "blob", `${rev}:${path}`]),
    names: (rev, dir) => (tryGit(["ls-tree", "--name-only", `${rev}:${dir}`]) || "").split("\n").filter(Boolean),
    tree: (rev, dir) => (tryGit(["ls-tree", "-r", "--name-only", `${rev}:${dir}`]) || "").split("\n").filter(Boolean),
    has: (rev) => tryGit(["cat-file", "-e", `${rev}^{commit}`]) != null,
  };
}

// The job's reads: the checkout for what it holds (the sparse paths, and every file a job before this one wrote), main's
// HEAD for the rest of the archive, and the database's own paths (the seasons sent) from `own`.
function ioFor(root, G, own, now) {
  const text = (p) => {
    if (p.startsWith(SUBS)) return own.has(p) ? own.get(p) : null;
    const f = join(root, p);
    if (existsSync(f)) return readFileSync(f, "utf8");
    return G.show("HEAD", p);
  };
  const missing = (p) => Object.assign(new Error(`${p}: not on main`), { status: 404 });
  return {
    readText: (p, d) => { const t = text(p); if (t != null) return t; if (d !== undefined) return d; throw missing(p); },
    readJson: (p, d) => { const t = text(p); if (t != null) return JSON.parse(t); if (d !== undefined) return d; throw missing(p); },
    names: (dir) => G.names("HEAD", dir),
    pstats: (world) => G.tree("HEAD", `public/${world}/pstats`),
    unGz: (b64) => gunzipSync(Buffer.from(b64, "base64")).toString("utf8"),
    now: () => (now ? now() : new Date()), uuid: () => randomUUID(),
  };
}

// ── the database brought up to main ──
const chunked = (list, size = 300_000) => { const out = []; let cur = [], n = 0;
  for (const x of list) { const k = JSON.stringify(x).length + 1; if (cur.length && n + k > size) { out.push(cur); cur = []; n = 0; } cur.push(x); n += k; }
  if (cur.length) out.push(cur); return out; };
// A whole file, in parts written in one statement, every part at version v; a reader keeps the parts at part 0's version.
async function putDoc(q, path, text, v) {
  if (text == null) { await q("DELETE FROM docs WHERE path = ?", [path]); return; }
  const parts = []; for (let i = 0; i < Math.max(1, text.length); i += DOC_PART) parts.push(text.slice(i, i + DOC_PART));
  await q(`INSERT INTO docs (path, n, ver, body) VALUES ${parts.map(() => "(?, ?, ?, ?)").join(", ")} ON CONFLICT (path, n) DO UPDATE SET ver = excluded.ver, body = excluded.body`,
    parts.flatMap((b, n) => [path, n, v, b]));
  await q("DELETE FROM docs WHERE path = ? AND n >= ?", [path, parts.length]);
}
// A records file: the rows that changed, at version v. Records only ever change in place, join at the end or go (the live
// patch's own rule, src/data/live.js); a file whose order moved otherwise is written again whole.
async function putRecs(q, path, key, was, now, v) {
  const rows = JSON.parse(now), keys = rows.map(key), here = new Set(keys);
  const upsert = async (list, keepOrd) => { for (const c of chunked(list)) await q(`INSERT INTO recs (path, key, ord, ver, data)
      SELECT ?, json_extract(value, '$.k'), json_extract(value, '$.o'), ?, json_extract(value, '$.d') FROM json_each(?) WHERE true
      ON CONFLICT (path, key) DO UPDATE SET ${keepOrd ? "" : "ord = excluded.ord, "}ver = excluded.ver, data = excluded.data`, [path, v, JSON.stringify(c)]); };
  const dropAll = async (gone) => { for (const c of chunked(gone)) {
    await q("DELETE FROM recs WHERE path = ? AND key IN (SELECT value FROM json_each(?))", [path, JSON.stringify(c)]);
    await q("INSERT INTO drops (path, key, ver) SELECT ?, value, ? FROM json_each(?) WHERE true ON CONFLICT (path, key) DO UPDATE SET ver = excluded.ver", [path, v, JSON.stringify(c)]); } };
  const back = async (ks) => { for (const c of chunked(ks)) await q("DELETE FROM drops WHERE path = ? AND key IN (SELECT value FROM json_each(?))", [path, JSON.stringify(c)]); };
  const whole = async () => {
    const had = (await q("SELECT key FROM recs WHERE path = ?", [path])).map(r => r.key);
    await dropAll(had.filter(k => !here.has(k)));
    await upsert(rows.map((r, i) => ({ k: keys[i], o: i, d: JSON.stringify(r) })), false);
    await back(keys);
  };
  if (was == null) return whole();
  const old = JSON.parse(was), oldKeys = old.map(key), before = new Map(old.map((r, i) => [oldKeys[i], JSON.stringify(r)]));
  const fresh = keys.filter(k => !before.has(k)), expect = [...oldKeys.filter(k => here.has(k)), ...fresh];
  if (expect.length !== keys.length || expect.some((k, i) => k !== keys[i])) return whole();
  const top = Number((await q("SELECT max(ord) AS m FROM recs WHERE path = ?", [path]))[0]?.m ?? -1);
  const isNew = new Set(fresh);
  let j = 0;
  const put = rows.map((r, i) => [keys[i], JSON.stringify(r)]).filter(([k, d]) => before.get(k) !== d)
    .map(([k, d]) => ({ k, o: isNew.has(k) ? top + 1 + j++ : top + 1 + rows.length, d }));
  await upsert(put, true);
  await dropAll(oldKeys.filter(k => !here.has(k)));
  await back(fresh);
}

// MAIN INTO THE DATABASE: every records file, every whole file and the activity log's views that changed between the
// commit the database last took in (state.seen) and HEAD, at one new version; then which version each commit between is.
export async function syncTo(q, root, G, { log = console.log } = {}) {
  const st = Object.fromEntries((await q("SELECT k, v FROM state")).map(r => [r.k, r.v]));
  const head = G.head(), ver = Number(st.ver || 0), seen = st.seen || null;
  if (seen === head) return ver;
  let base = seen && (G.has(seen) || G.tryGit(["fetch", "--quiet", "--filter=blob:none", "--depth=1", "origin", seen]) != null) && G.has(seen) ? seen : null;
  const changed = base ? new Set(G.git(["diff", "--name-only", base, head]).split("\n").filter(Boolean)) : null;
  const v = ver + 1, read = (p) => { const f = join(root, p); return existsSync(f) ? readFileSync(f, "utf8") : G.show(head, p); };
  let moved = 0;
  for (const [path, key] of Object.entries(RECORDS)) {
    if (changed && !changed.has(path)) continue;
    const now = read(path), was = base ? G.show(base, path) : null;
    if (now == null || was === now) continue;
    await putRecs(q, path, key, was, now, v); await putDoc(q, WHOLE(path), now, v); moved++;
  }
  for (const path of DOCS) {
    if (changed && !changed.has(path)) continue;
    const now = read(path);
    if (base && G.show(base, path) === now) continue;
    await putDoc(q, path, now, v); moved++;
  }
  if (!changed || [...changed].some(p => p === ACTIVITY_FILE || p.startsWith(ACTIVITY_DIR + "/") || p === "src/data/editors.json")) {
    const io = ioFor(root, G, new Map());
    const views = logViews(io);
    await putDoc(q, VIEW_FULL, JSON.stringify(views.full), v); await putDoc(q, VIEW_PUBLIC, JSON.stringify(views.public), v); moved++;
  }
  const to = moved ? v : ver;
  // An app built from a commit between the two is behind HEAD by some of what came in: it is told the version before, so
  // its patch carries all of it.
  const between = base && G.tryGit(["merge-base", "--is-ancestor", base, head]) != null ? G.git(["rev-list", `${base}..${head}`]).split("\n").filter(Boolean).filter(c => c !== head) : [];
  for (const c of chunked(between)) await q("INSERT INTO builds (sha, ver) SELECT value, ? FROM json_each(?) WHERE true ON CONFLICT (sha) DO NOTHING", [ver, JSON.stringify(c)]);
  await q("INSERT INTO builds (sha, ver) VALUES (?, ?) ON CONFLICT (sha) DO UPDATE SET ver = excluded.ver", [head, to]);
  await q("INSERT INTO state (k, v) VALUES ('ver', ?), ('seen', ?) ON CONFLICT (k) DO UPDATE SET v = excluded.v", [String(to), head]);
  log(`database: ${base ? `${base.slice(0, 7)}..${head.slice(0, 7)}` : `filled at ${head.slice(0, 7)}`}, ${moved} file${moved === 1 ? "" : "s"}, version ${to}`);
  return to;
}

// ── the jobs ──
// Every job waiting, worked out in order on main as it is, each commit carrying its job's trailer, then pushed. Returns
// what each came to, the database's own paths written, and the paths main changed; null when main kept moving.
const pull = (G) => { G.git(["fetch", "--quiet", "--filter=blob:none", "--depth=50", "origin", "main"]); G.git(["reset", "--quiet", "--hard", "origin/main"]); };
async function work(q, root, G, jobs, { now, log }) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    pull(G);
    const done = new Set([...(G.tryGit(["log", "-n", "300", "--format=%B"]) || "").matchAll(new RegExp(`^${TRAILER}: (\\S+)$`, "gm"))].map(m => m[1]));
    const own = new Map((await q("SELECT path, body FROM own")).map(r => [r.path, r.body])), ownPut = new Map();
    const io = ioFor(root, G, own, now), ops = registryOps(io), out = [], touched = new Set();
    let commits = 0;
    for (const job of jobs) {
      if (done.has(job.id)) { out.push({ id: job.id, code: 200, body: { recovered: true }, wrote: true }); continue; }
      let r;
      try { r = ops.run(job); }
      catch (e) { log(`job ${job.id} ${job.route}: ${e?.stack || e}`); r = { code: e?.status && e.status < 600 ? e.status : 500, body: { error: String(e?.message || e) } }; }
      let wrote = false;
      const paths = [];
      for (const [p, t] of Object.entries(r.files || {})) {
        if (p.startsWith(SUBS)) { ownPut.set(p, t); if (t == null) own.delete(p); else own.set(p, t); wrote = true; continue; }
        const f = join(root, p);
        if (t == null) { if (existsSync(f)) unlinkSync(f); } else { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, t); }
        paths.push(p);
      }
      if (paths.length) {
        G.git(["add", "--sparse", "-A", "--", ...paths]);
        if (G.tryGit(["diff", "--cached", "--quiet"]) == null) {
          G.git(["-c", `user.name=${BOT[0]}`, "-c", `user.email=${BOT[1]}`, "commit", "--quiet", "-m", `${r.message || `Registry: ${job.login}`}\n\n${TRAILER}: ${job.id}`]);
          commits++; wrote = true; paths.forEach(p => touched.add(p));
        }
      }
      out.push({ id: job.id, code: r.code, body: r.body, wrote });
      log(`job ${job.id} ${job.route} by ${job.login || "the clock"}: ${r.code}${r.code === 200 ? "" : " " + JSON.stringify(r.body).slice(0, 300)}`);
    }
    if (commits && G.tryGit(["push", "--quiet", "origin", "HEAD:main"]) == null) { log(`main moved: working the jobs out again (${attempt})`); continue; }
    return { out, ownPut, touched };
  }
  return null;
}

// ONE RUN: the jobs waiting, in rounds until none is left (a job sent while a round runs is taken in the next), the
// database brought up to main after each, the answers written, and the site's own workflows started for what changed.
export async function drain(q, root, { G = gitAt(root), now = null, log = console.log, dispatch = () => {}, rounds = 10 } = {}) {
  for (const s of SCHEMA) await q(s);
  // The seasons waiting when the registry moved to the queue (11 December 2026) were in the old store's bodies table.
  if (!(await q("SELECT 1 AS x FROM own WHERE path = ?", [SUBS_LIST])).length) {
    const old = await q("SELECT path, body FROM bodies WHERE path LIKE 'subs/%'").catch(() => []);
    for (const r of old) await q("INSERT INTO own (path, body) VALUES (?, ?) ON CONFLICT (path) DO NOTHING", [r.path, r.body]);
    if (old.length) log(`seasons sent: ${old.length} paths carried over from the old store`);
  }
  const touched = new Set();
  for (let round = 0; round < rounds; round++) {
    const jobs = await q("SELECT id, login, route, body FROM jobs WHERE status = 'queued' ORDER BY seq LIMIT 40");
    if (!jobs.length) { pull(G); await syncTo(q, root, G, { log }); break; }
    const w = await work(q, root, G, jobs, { now, log });
    if (!w) throw new Error("main kept moving: the jobs wait for the next run");
    for (const [p, t] of w.ownPut) {
      if (t == null) await q("DELETE FROM own WHERE path = ?", [p]);
      else await q("INSERT INTO own (path, body) VALUES (?, ?) ON CONFLICT (path) DO UPDATE SET body = excluded.body", [p, t]);
    }
    w.touched.forEach(p => touched.add(p));
    const ver = await syncTo(q, root, G, { log }), at = Date.now();
    for (const o of w.out) {
      const body = o.wrote && o.code === 200 && o.body && typeof o.body === "object" ? { ...o.body, sha: "d1:" + ver } : o.body;
      await q("UPDATE jobs SET status = 'done', code = ?, result = ?, done = ? WHERE id = ?", [o.code, JSON.stringify(body ?? null), at, o.id]);
    }
  }
  await q("DELETE FROM jobs WHERE status = 'done' AND done < ?", [Date.now() - 86_400_000]);
  // A push from here starts no workflow by itself (GitHub's own token), so the site's are started by name.
  if (touched.size) {
    dispatch("deploy.yml");
    if (touched.has("src/data/teams.json") || touched.has("src/data/players.json")) dispatch("renames.yml");
    if ([...touched].some(p => /^public\/avium\/pstats\/.+\.json$/.test(p))) dispatch("books.yml");
  }
}

// The run itself, on GitHub Actions.
if (process.env.GITHUB_ACTIONS === "true" && process.argv.includes("--run")) {
  const root = process.cwd(), toml = readFileSync(join(root, "server/wrangler.toml"), "utf8");
  const database = (toml.match(/database_id\s*=\s*"([^"]+)"/) || [])[1];
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!token) { console.error("CLOUDFLARE_API_TOKEN is not set: add it as a secret of the repository (Settings, Secrets and variables, Actions)"); process.exit(1); }
  // The account the token is for, unless the repository names it (variable CLOUDFLARE_ACCOUNT_ID).
  const account = process.env.CLOUDFLARE_ACCOUNT_ID || (await fetch("https://api.cloudflare.com/client/v4/accounts", { headers: { Authorization: `Bearer ${token}` } })
    .then(r => r.json()).catch(() => null))?.result?.[0]?.id;
  if (!account) { console.error("the Cloudflare account could not be found from the token: set the repository variable CLOUDFLARE_ACCOUNT_ID"); process.exit(1); }
  const q = d1Rest({ account, database, token });
  const dispatch = (wf) => { try { execFileSync("gh", ["workflow", "run", wf, "--ref", "main"], { stdio: "inherit" }); } catch (e) { console.error(`could not start ${wf}`); } };
  await drain(q, root, { dispatch }).catch((e) => { console.error(e?.stack || e); process.exit(1); });
}
