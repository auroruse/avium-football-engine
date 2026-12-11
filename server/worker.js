// THE REGISTRY SERVER (Cloudflare Workers; wrangler.toml beside this). It signs editors in with GitHub through the
// "Avium Football Registry" GitHub App, answers the app's reads from the database, and queues every change for GitHub
// Actions to work out (server/queue.js, .github/workflows/registry.yml), which commits it to main and brings the
// database up to main.
//
// Moukden and Kirin, 11 December 2026: "Everything needs to be optimized for the free plan", then "Queue saves to
// GitHub". Cloudflare's free plan gives a request 10 ms of CPU; a save worked out here took about 150. So nothing here
// reads a whole file of records or parses one: every answer is a few small queries, put together from text the queue
// already wrote (server/tables.js).
//
//   GET  /login?return=<app url>   to GitHub's sign-in, and back to the app with a session in the address
//   GET  /callback                 where GitHub sends the person back
//   GET  /me                       { login, role, nations }
//   GET  /requests                 the requests waiting
//   GET  /live?built=<sha>         what main's records are since that commit (src/data/live.js), for the app to lay over
//                                  the records it was built with -> { v, built, head, files, stamps, requests?, drafts? }
//   GET  /activity                 the activity log, newest first (src/data/activity.js)
//   GET  /draft                    the drafts (src/data/drafts.json); /draft/wait?s=<stamp> answers when they change
//   GET  /seasons                  the seasons sent for filing; /seasons/<id>/file one of them, { gz }
//   GET  /jobs/<id>?t=<seconds>    a queued change: { done: false } until it is worked out, then { done, code, result }
//                                  (result: what the change's own route answered before the queue, server/ops.js)
//   POST /save, /draft, /requests, /requests/<id>, /seasons/<id>, /activity/<id>
//                                  -> 202 { queued: <id> }, the change waiting for GitHub Actions
//   POST /seasons?world&comp&season&name&size&engine&matches&jobs&note   the season file itself as the body (gzipped,
//                                  base64), kept in parts here -> 202 { queued }
//   (every five minutes)           a draft whose clock has run out gets its tick queued; jobs left waiting and commits
//                                  main took from outside get a run started (wrangler.toml's cron)
//
// Secrets (wrangler secret put): CLIENT_SECRET, PRIVATE_KEY (the App's key, as GitHub gave it), SESSION_SECRET.
import { LIVE_FILES } from "../src/data/live.js";
import { scopeOf } from "../src/data/rules.js";
import { currentDraft } from "../src/data/collegedraft.js";
import { DRAFTS, EDITORS, RECORDS, REQUESTS, SUBS_LIST, SUB_MAX, SUB_PART, VIEW_FULL, VIEW_PUBLIC, WHOLE, subPart } from "./tables.js";

const API = "https://api.github.com", UA = "avium-football-registry", MAX_BODY = 256 * 1024;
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

// ── GitHub, as the App: only to start the queue's run and to see whether main moved ─────────────────
let install = null;                                    // { token, until } for the App's install on the repo
const etags = new Map();                               // url -> { etag, value }: a 304 is not counted against the App
async function ghRaw(url, token, opts = {}) {
  const kept = opts.etag ? etags.get(url) : null;
  const r = await fetch(url, { ...opts, headers: { "User-Agent": UA, Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28", ...(token ? { Authorization: `Bearer ${token}` } : null), ...(kept ? { "If-None-Match": kept.etag } : null), ...(opts.headers || {}) } });
  if (r.status === 304 && kept) return kept.value;
  if (!r.ok) { let msg = ""; try { msg = (await r.json()).message || ""; } catch {} throw Object.assign(new Error(`GitHub ${r.status}${msg ? ": " + msg : ""}`), { status: r.status }); }
  const value = r.status === 204 ? null : await r.json(), et = r.headers.get("ETag");
  if (opts.etag && et) { etags.set(url, { etag: et, value }); if (etags.size > 8) etags.delete(etags.keys().next().value); }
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
const mainHead = async (env) => (await gh(env, `/repos/${env.REPO}/git/ref/heads/main`, { etag: true })).object.sha;
// Whether commit b is a, or comes after it on main: asked of GitHub once a pair while the worker stays up.
const after = new Map();
async function isAfter(env, a, b) {
  const k = a + ".." + b;
  if (!after.has(k)) { after.set(k, gh(env, `/repos/${env.REPO}/compare/${a}...${b}`).then(c => c.status === "ahead" || c.status === "identical").catch(() => false));
    if (after.size > 64) after.delete(after.keys().next().value); }
  return after.get(k);
}
// The queue's run, started (.github/workflows/registry.yml). Runs started while one waits fold into it, and a run takes
// every job waiting, so asking twice costs nothing.
let askedAt = 0;
async function startRun(env, every = 0) {
  if (every && Date.now() - askedAt < every) return;
  askedAt = Date.now();
  await gh(env, `/repos/${env.REPO}/dispatches`, { method: "POST", body: JSON.stringify({ event_type: "registry" }) }).catch((e) => console.error("start run:", e?.message || e));
}

// ── the database ────────────────────────────────────────────────────────────────────────────────
const DB = (env) => { if (!env?.DB) throw Object.assign(new Error("the registry has no database"), { status: 503 }); return env.DB; };
const ins = (n) => Array(n).fill("?").join(", ");
// Whole files as text, by path: their parts in order, those written with part 0 (server/queue.js putDoc).
function docsFrom(rows) {
  const out = new Map(), at = new Map();
  for (const r of rows) {
    if (r.n === 0) { at.set(r.path, r.ver); out.set(r.path, [r.body]); continue; }
    if (at.get(r.path) === r.ver) out.get(r.path).push(r.body);
  }
  return new Map([...out].map(([p, b]) => [p, b.join("")]));
}
const docsQ = (env, paths, since = null) => DB(env).prepare(`SELECT path, n, ver, body FROM docs WHERE path IN (${ins(paths.length)})${since == null ? "" : " AND ver > ?"} ORDER BY path, n`)
  .bind(...paths, ...(since == null ? [] : [since]));
const docs = async (env, paths) => docsFrom((await docsQ(env, paths).all()).results);
const doc = async (env, path, dflt) => (await docs(env, [path])).get(path) ?? dflt;
const stateOf = (rows) => Object.fromEntries(rows.map(r => [r.k, r.v]));
const starting = () => Object.assign(new Error("the registry is starting: try again in a minute"), { status: 503 });

// THE LIVE PATCH (src/data/live.js): the records' rows and the whole files changed since the version the app's build is,
// or every file whole for a build the database does not know. Put together as text: nothing is parsed.
const LIVE = Object.entries(LIVE_FILES), PLAIN = LIVE.map(([, p]) => p).filter(p => !RECORDS[p]);
const fileJson = (path, text) => (path.endsWith(".tsv") ? `{"text":${JSON.stringify(text)}}` : `{"all":${text}}`);
let wholeAt = null;                                    // { ver, files } kept while the database stays at that version
async function liveFiles(env, ver, since) {
  if (since == null) {
    if (wholeAt?.ver === ver) return wholeAt.files;
    const d = await docs(env, [...LIVE.filter(([, p]) => RECORDS[p]).map(([, p]) => WHOLE(p)), ...PLAIN]);
    const files = "{" + LIVE.map(([name, p]) => { const t = d.get(RECORDS[p] ? WHOLE(p) : p); return t == null ? null : `${JSON.stringify(name)}:${RECORDS[p] ? `{"all":${t}}` : fileJson(p, t)}`; })
      .filter(Boolean).join(",") + "}";
    wholeAt = { ver, files };
    return files;
  }
  if (since >= ver) return "{}";
  const db = DB(env);
  const [puts, drops, plain] = await db.batch([db.prepare("SELECT path, data FROM recs WHERE ver > ?").bind(since), db.prepare("SELECT path, key FROM drops WHERE ver > ?").bind(since), docsQ(env, PLAIN, since)]);
  const put = new Map(), drop = new Map(), d = docsFrom(plain.results);
  for (const r of puts.results) (put.get(r.path) || put.set(r.path, []).get(r.path)).push(r.data);
  for (const r of drops.results) (drop.get(r.path) || drop.set(r.path, []).get(r.path)).push(r.key);
  return "{" + LIVE.map(([name, p]) => {
    if (RECORDS[p]) return put.has(p) || drop.has(p) ? `${JSON.stringify(name)}:{"put":[${(put.get(p) || []).join(",")}],"drop":${JSON.stringify(drop.get(p) || [])}}` : null;
    return d.has(p) ? `${JSON.stringify(name)}:${fileJson(p, d.get(p))}` : null;
  }).filter(Boolean).join(",") + "}";
}
// THE APP'S ONE POLL (src/App.tsx): beside the patch, a stamp for the requests, the draft and the log, and the requests
// (r=) and the drafts (d=) themselves when the stamp the app sent is not the current one.
async function live(env, url, ctx) {
  const built = String(url.searchParams.get("built") || "");
  if (!/^[0-9a-f]{40}$/.test(built) && !/^d1:\d+$/.test(built)) return json({ error: "built must be a commit" }, 400);
  const db = DB(env);
  const [st, b, stamps] = await db.batch([db.prepare("SELECT k, v FROM state").bind(), db.prepare("SELECT ver FROM builds WHERE sha = ?").bind(built),
    db.prepare(`SELECT path, ver FROM docs WHERE n = 0 AND path IN (${ins(3)})`).bind(REQUESTS, DRAFTS, VIEW_FULL)]);
  const state = stateOf(st.results), ver = Number(state.ver || 0);
  if (!ver) { ctx?.waitUntil?.(startRun(env, 60_000)); throw starting(); }
  let since = /^d1:/.test(built) ? +built.slice(3) : b.results[0]?.ver ?? null;
  // A build the database does not know is from a commit it has not taken in: a run is started, so the next answer knows
  // it. A build from after the commit the database holds already has everything the database does: nothing to lay over.
  if (since == null) { ctx?.waitUntil?.(startRun(env, 60_000)); if (state.seen && (await isAfter(env, state.seen, built))) since = ver; }
  const files = await liveFiles(env, ver, since);
  const sv = new Map(stamps.results.map(r => [r.path, "v" + r.ver]));
  const st2 = { requests: sv.get(REQUESTS) || "v0", drafts: sv.get(DRAFTS) || "v0", activity: sv.get(VIEW_FULL) || "v0" };
  const want = [["requests", "r", REQUESTS], ["drafts", "d", DRAFTS]].filter(([k, q]) => url.searchParams.has(q) && url.searchParams.get(q) !== st2[k]);
  const extra = want.length ? await docs(env, want.map(w => w[2])) : new Map();
  const res = new Response(`{"v":1,"built":${JSON.stringify(built)},"head":"d1:${ver}","files":${files},"stamps":${JSON.stringify(st2)}`
    + want.map(([k, , p]) => `,${JSON.stringify(k)}:${extra.get(p) ?? "[]"}`).join("") + "}", { headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
  return res;
}

// THE DRAFT BOARD, AS IT HAPPENS (src/App.tsx): the board asks with the drafts' stamp it holds and is answered the moment
// they change, or after t seconds (twenty at most) that they have not. The database is looked at every second and a half.
async function draftWait(env, url) {
  const had = String(url.searchParams.get("s") || ""), until = Date.now() + 1000 * Math.min(20, Math.max(1, +url.searchParams.get("t") || 20));
  for (;;) {
    const r = await DB(env).prepare("SELECT ver FROM docs WHERE path = ? AND n = 0").bind(DRAFTS).first(), stamp = "v" + (r?.ver ?? 0);
    if (stamp !== had) return text(`{"stamp":${JSON.stringify(stamp)},"drafts":${await doc(env, DRAFTS, "[]")}}`, 200, true);
    if (Date.now() >= until) return json({ stamp }, 200, true);
    await new Promise(res => setTimeout(res, 1500));
  }
}

// A CHANGE, QUEUED: kept with who sent it, and a run asked for. The app waits on /jobs/<id> for the answer.
async function enqueue(env, ctx, login, route, body) {
  const id = crypto.randomUUID();
  await DB(env).prepare("INSERT INTO jobs (id, login, route, body, at, status) VALUES (?, ?, ?, ?, ?, 'queued')").bind(id, login, route, body, Date.now()).run();
  ctx?.waitUntil?.(startRun(env));
  return json({ queued: id }, 202);
}
// A queued change's answer, waited on for up to t seconds (twenty-five at most), the database looked at every two. A job
// still waiting after a minute gets its run asked for again, in case the first ask was lost.
async function jobWait(env, ctx, login, id, url) {
  const until = Date.now() + 1000 * Math.min(25, Math.max(1, +url.searchParams.get("t") || 25));
  let asked = false;
  for (;;) {
    const j = await DB(env).prepare("SELECT status, code, result, at FROM jobs WHERE id = ? AND login = ?").bind(id, login).first();
    if (!j) return json({ error: "No such job" }, 404);
    if (j.status === "done") return text(`{"done":true,"code":${Number(j.code) || 500},"result":${j.result || "null"}}`, 200, true);
    if (!asked && Date.now() - j.at > 60_000) { asked = true; ctx?.waitUntil?.(startRun(env, 30_000)); }
    if (Date.now() >= until) return json({ done: false, status: j.status }, 200, true);
    await new Promise(res => setTimeout(res, 2000));
  }
}

// A SEASON SENT FOR FILING (src/data/seasonfile.js): what it is goes in the address, the file itself (gzipped, base64) is
// the body, kept here in parts as it came; the queue reads it, checks it is a season and the sender's to send, and lists it.
async function seasonSend(env, ctx, login, req, url) {
  const p = (k) => url.searchParams.get(k);
  if (!["avium", "arterra"].includes(p("world"))) return json({ error: p("world") == null ? "Reload the page: the registry has changed" : "Unknown universe" }, 400);
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/.test(String(p("comp") || ""))) return json({ error: "Pick a competition" }, 400);
  if (!/^\d{4}$/.test(String(p("season") || ""))) return json({ error: "The season is the year it ends, four figures" }, 400);
  const gz = await req.text();
  if (!gz) return json({ error: "Not a season file" }, 400);
  if (gz.length > SUB_MAX) return json({ error: "Too large" }, 413);
  const id = crypto.randomUUID().slice(0, 8), n = Math.ceil(gz.length / SUB_PART), db = DB(env);
  await db.batch(Array.from({ length: n }, (_, i) => db.prepare("INSERT INTO own (path, body) VALUES (?, ?) ON CONFLICT (path) DO UPDATE SET body = excluded.body")
    .bind(subPart(id, i), gz.slice(i * SUB_PART, (i + 1) * SUB_PART))));
  return enqueue(env, ctx, login, "/seasons", JSON.stringify({ id, world: p("world"), comp: p("comp"), season: p("season"), name: p("name") || "", size: +p("size") || null,
    engine: p("engine") || null, matches: +p("matches") || 0, jobs: +p("jobs") || 0, note: p("note") || "", parts: n }));
}
async function seasonFile(env, sid) {
  const list = JSON.parse((await DB(env).prepare("SELECT body FROM own WHERE path = ?").bind(SUBS_LIST).first())?.body || "[]"), e = list.find(x => x.id === sid);
  if (!e?.parts) return json({ error: "No such season" }, 404);
  const paths = Array.from({ length: e.parts }, (_, i) => subPart(e.id, i));
  const got = new Map((await DB(env).prepare(`SELECT path, body FROM own WHERE path IN (${ins(paths.length)})`).bind(...paths).all()).results.map(r => [r.path, r.body]));
  // base64 has nothing JSON escapes, so the parts go in as they are.
  return text(`{"gz":"${paths.map(p => got.get(p) || "").join("")}"}`);
}

// ── the web ──────────────────────────────────────────────────────────────────────────────────────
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
const text = (t, status = 200, fresh = false) => new Response(t, { status, headers: { "Content-Type": "application/json", ...(fresh ? { "Cache-Control": "no-store" } : null) } });
const json = (obj, status = 200, fresh = false) => text(JSON.stringify(obj), status, fresh);
// Built by hand: Response.redirect() comes back with locked headers, and the CORS headers could not be added to it.
const redirect = (to) => new Response(null, { status: 302, headers: { Location: to } });
async function who(req, env) {
  const s = await unsign(env.SESSION_SECRET, (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""));
  return s?.login || null;
}
const editorsOf = async (env) => JSON.parse(await doc(env, EDITORS, "{}"));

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
  if (path === "/live" && req.method === "GET") return live(env, url, ctx);
  if (path === "/requests" && req.method === "GET") return text(await doc(env, REQUESTS, "[]"));
  if (path === "/draft" && req.method === "GET") return text(await doc(env, DRAFTS, "[]"));
  if (path === "/draft/wait" && req.method === "GET") return draftWait(env, url);
  if (path === "/seasons" && req.method === "GET") return text((await DB(env).prepare("SELECT body FROM own WHERE path = ?").bind(SUBS_LIST).first())?.body || "[]");
  const sf = path.match(/^\/seasons\/([\w-]+)\/file$/);
  if (sf && req.method === "GET") return seasonFile(env, sf[1]);
  // The overseer reads the whole log; everyone else what publicLog leaves (src/data/activity.js).
  if (path === "/activity" && req.method === "GET") {
    const [eds, l] = await Promise.all([editorsOf(env), who(req, env)]);
    return text(await doc(env, scopeOf(eds, l).role === "overseer" ? VIEW_FULL : VIEW_PUBLIC, "[]"));
  }

  const login = await who(req, env);
  if (!login) return json({ error: "Sign in first" }, 401);
  if (path === "/me") return json(scopeOf(await editorsOf(env), login));
  const jw = path.match(/^\/jobs\/([\w-]+)$/);
  if (jw && req.method === "GET") return jobWait(env, ctx, login, jw[1], url);

  if (req.method === "POST") {
    if (path === "/seasons") return seasonSend(env, ctx, login, req, url);
    if (["/save", "/draft", "/requests"].includes(path) || /^\/(requests|seasons|activity)\/[\w-]+$/.test(path)) {
      const body = await req.text();
      if (body.length > MAX_BODY) return json({ error: "Too large" }, 413);
      return enqueue(env, ctx, login, path, body || "{}");
    }
  }
  return json({ error: "Not found" }, 404);
}

// Every five minutes: a draft whose clock has run out gets its tick queued (src/data/collegedraft.js); a job waiting two
// minutes, or a commit main took from outside (a rating pass, the books, a hand edit), gets a run started.
async function clock(env) {
  const db = DB(env);
  const [d, old, st, ticks] = await db.batch([docsQ(env, [DRAFTS]), db.prepare("SELECT count(*) AS n FROM jobs WHERE status = 'queued' AND at < ?").bind(Date.now() - 120_000),
    db.prepare("SELECT k, v FROM state").bind(), db.prepare("SELECT count(*) AS n FROM jobs WHERE status = 'queued' AND route = '/draft' AND login = ''").bind()]);
  let go = Number(old.results[0]?.n) > 0;
  const dr = currentDraft(JSON.parse(docsFrom(d.results).get(DRAFTS) || "[]"));
  if (dr && dr.status === "running" && dr.clock?.until && Date.parse(dr.clock.until) <= Date.now() && !Number(ticks.results[0]?.n)) {
    await db.prepare("INSERT INTO jobs (id, login, route, body, at, status) VALUES (?, '', '/draft', ?, ?, 'queued')").bind(crypto.randomUUID(), JSON.stringify({ action: "tick" }), Date.now()).run();
    go = true;
  }
  const seen = stateOf(st.results).seen || null, head = await mainHead(env).catch(() => null);
  if (head && head !== seen) go = true;
  if (go) await startRun(env);
}

export default {
  async fetch(req, env, ctx) {
    try { return cors(req, env, await handle(req, env, ctx)); }
    catch (e) {
      const m = String(e?.message || e), lim = /limit|exceed|quota|too many|overloaded/i.test(m) && !e?.status;
      return cors(req, env, json({ error: lim ? "the registry is over Cloudflare's database limit for today: try again after midnight UTC" : /no such table/.test(m) ? starting().message : m },
        lim ? 429 : /no such table/.test(m) ? 503 : e?.status && e.status < 600 ? e.status : 500));
    }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil(clock(env).catch((e) => console.error("clock:", e?.message || e)));
  },
};
