// THE REGISTRY'S CHANGES: every save, answer, draft step, season and undo, worked out as the worker worked them out until
// 11 December 2026, when they moved to the queue (server/queue.js, on GitHub Actions) because a save cost about 150 ms of
// CPU and Cloudflare's free plan gives a request 10 (server/tables.js). The worker now only queues the job.
//
// Each change takes who sent it and what they sent, reads main through `io`, and returns { code, body } (the answer the
// app gets, as the worker gave it) and, when it changes anything, { files, message }: the files to write (null: gone) and
// main's commit message. A path under subs/ is the database's own (the seasons sent) and never goes to main.
//
// io: readJson(path, dflt), readText(path, dflt), names(dir), pstats(world) the archive's paths under
//     public/<world>/pstats, unGz(b64) a season file's text, now() a Date, uuid().
import { applyDraft, draftChanges, dumpRecords, idOf, teamKey } from "../src/data/draft.js";
import { FINANCE_FILE, LOANS_FILE, balancesOf, booksSet, dumpLedger, parseLedger, pickValue } from "../src/data/finance.js";
import { valueContext, valueInputs, valueOf } from "../src/data/value.js";
import { sheetsFromRecords } from "../src/data/sheets.js";
import { owns, planSave, scopeOf, settleMany, settleRequest } from "../src/data/rules.js";
import { sidesMoved, spellStamp, withSpells } from "../src/data/spells.js";
import { seasonTsv } from "../src/data/seasonfile.js";
import { DRAFT_FILE, currentDraft, dumpDrafts, pickDue, ratingBoard, runDraft, startDraft, steerDraft } from "../src/data/collegedraft.js";
import { posFitCost, posList, slotLabels } from "../src/data/positions.js";
import { dumpTrades, latestWorldCup, parseTrades, tradeMoves, tradeRows, tradesFile, trendsFrom } from "../src/data/trades.js";
import { WORLDS, sealDraft } from "../src/data/worlds.js";
import { ACTIVITY_DIR, ACTIVITY_FILE, ACTIVITY_KEEP, activityEntry, archiveFile, archiveWith, dumpActivity, logWith, markUndone, mergeEntries, publicLog, rollLog, undoPlan } from "../src/data/activity.js";
import { icNow } from "../src/data/icclock.js";
import { sposFor } from "../src/engine/formations.ts";
import { SUBS_LIST, subPart } from "./tables.js";

const NATIONAL_FILES = new Set(["AVIUM", "ARTERRA"]);
// Each man's recent form and long injury, for his value (test/form.mjs).
const FORM_FILE = "src/data/form.json";
const ok = (body) => ({ code: 200, body }), refuse = (errors) => ({ code: 422, body: { errors } }), bad = (error, code = 400) => ({ code, body: { error } });

// How squads are judged, against these records.
export const judge = (rec) => { const ovr = new Map(rec.players.map(r => [r.id, r.ovr])), pos = new Map(rec.players.map(r => [r.id, posList(r.pos)]));
  return { labels: (t) => slotLabels(sposFor, t.formation, t.squad.length, !NATIONAL_FILES.has(t.file)), fit: posFitCost, ovr: (id) => ovr.get(id) ?? 0, pos: (id) => pos.get(id) || [] }; };

// The activity log read back across the archive: the live log, then its months newest first, until `keep`.
export function logView(io, live, keep = ACTIVITY_KEEP) {
  const out = [...(live || [])];
  for (const m of io.names(ACTIVITY_DIR).filter(f => /\.json$/.test(f)).map(f => f.replace(/\.json$/, "")).sort().reverse()) {
    if (out.length >= keep) break; out.push(...io.readJson(archiveFile(m), []));
  }
  return out.slice(0, keep);
}
export const logViews = (io) => { const full = logView(io, io.readJson(ACTIVITY_FILE, [])), eds = io.readJson("src/data/editors.json", {});
  return { full, public: publicLog(full, eds?.overseers) }; };

export function registryOps(io) {
  const readJson = (p, d) => io.readJson(p, d), readText = (p, d) => io.readText(p, d);
  const main = () => ({ rec: Object.fromEntries(["players", "managers", "teams", "sheets", "leagues"].map(f => [f, readJson(`src/data/${f}.json`)])),
    editors: readJson("src/data/editors.json"), requests: readJson("src/data/requests.json", []), drafts: readJson(DRAFT_FILE, []),
    activity: readJson(ACTIVITY_FILE, []), loans: readJson(LOANS_FILE, []) });
  const worldCupIn = (world) => latestWorldCup(io.names(`public/${world}/pstats/wc`));

  // ── the books (src/data/finance.js) ──
  // How the books stand, for the rules to judge a deal's money against (src/data/deals.js dealMoney): every club's balance
  // off the ledger, each man's value as the app shows it, the draft whose picks can be dealt and the loans running.
  function booksNow(rec, drafts, loans, over) {
    const ledger = readText(FINANCE_FILE, ""), changelog = readText("public/avium/pstats/changelog.tsv", ""), form = readJson(FORM_FILE, null);
    const rows = parseLedger(ledger), ctx = valueContext(rec.teams, (f) => sposFor(String(f || "4-3-3").trim()), idOf, form), trends = trendsFrom(changelog);
    const P = new Map(rec.players.map(p => [p.id, p])), d = currentDraft(drafts), now = io.now();
    return { rows, fin: { books: booksSet(rec), balance: balancesOf(rows), value: (id) => { const p = P.get(id); return p ? valueOf(valueInputs(p, ctx, trends, now)) || 0 : 0; },
      pickValue, draft: d && d.status !== "done" ? d : null, loans: loans || [], over } };
  }
  // What deals that went live did to the books (dealEffect, a list), as files: the ledger's new rows, dated now in the
  // trades season; the draft board with the picks moved; the loans begun and ended. A loan also ends when its man is no
  // longer at the club he was lent to, however he left. Returns { files, money } (money: the rows and moves made, kept in
  // the activity log so an undo can take them back).
  function booksWrite(books, effects, rec, next, drafts, loans, by) {
    const files = {}, list = (effects || []).filter(Boolean), names = new Map(next.teams.map(t => [teamKey(t), t.name.trim()]));
    const at = new Map(); for (const t of next.teams) if (!NATIONAL_FILES.has(t.file)) for (const v of t.squad || []) { const id = idOf(v); if (id) at.set(id, teamKey(t)); }
    const back = new Set(list.flatMap(e => e.back || [])), lent = list.flatMap(e => e.lent || []);
    const kept = (loans || []).filter(l => !back.has(l.id) && at.get(l.id) === l.to), ended = (loans || []).filter(l => !kept.includes(l));
    const now = io.now().toISOString(), nextLoans = [...kept, ...lent.map(l => ({ id: l.id, from: l.from, to: l.to, at: now, due: null }))];
    if (JSON.stringify(nextLoans) !== JSON.stringify(loans || [])) files[LOANS_FILE] = JSON.stringify(nextLoans, null, 1) + "\n";
    const ledger = list.flatMap(e => e.ledger || []), picks = list.flatMap(e => e.picks || []);
    let rows = [];
    if (ledger.length) {
      const season = worldCupIn("avium") ?? icNow(io.now(), "avium").getUTCFullYear();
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
    const files = {}, now = io.now().toISOString();
    if (money.rows?.length) files[FINANCE_FILE] = dumpLedger([...books.rows, ...money.rows.map(r => ({ ...r, date: now, amount: -r.amount, by }))]);
    if (money.picks?.length) files[DRAFT_FILE] = dumpDrafts(drafts.map(d => ({ ...d, picks: d.picks.map(p => { const k = money.picks.find(x => x.draft === d.id && x.n === p.n); return k && !p.player ? { ...p, club: k.from } : p; }) })));
    const gone = new Set((money.lent || []).map(l => l.id)), nextLoans = [...(loans || []).filter(l => !gone.has(l.id)), ...(money.ended || [])];
    if (JSON.stringify(nextLoans) !== JSON.stringify(loans || [])) files[LOANS_FILE] = JSON.stringify(nextLoans, null, 1) + "\n";
    return files;
  }

  // THE TRADES LOG (src/data/trades.js): the moves a change makes, each man as he stood before it, added to the log in the
  // same commit; nothing when it moves nobody. Each universe's moves go in its own log, beside its own archive, dated by
  // its own clock (src/data/worlds.js). The season is the latest World Cup on file.
  function tradeLog(rec, next, by, money = []) {
    const out = {};
    if (!tradeMoves(rec, next).length && !money.some(e => e?.picks?.length)) return out;
    for (const world of WORLDS) {
      const dir = `public/${world}/pstats`, now = io.now();
      if (!tradeRows(rec, next, { season: 0, now, world, money, slotsFor: (f) => sposFor(String(f || "4-3-3").trim()) }).length) continue;
      const old = readText(tradesFile(world), ""), changelog = readText(`${dir}/changelog.tsv`, ""), form = world === "avium" ? readJson(FORM_FILE, null) : null;
      const rows = parseTrades(old), season = worldCupIn(world) ?? icNow(now, world).getUTCFullYear();
      const add = tradeRows(rec, next, { season, now, by, world, first: rows.reduce((n, r) => Math.max(n, r.deal || 0), 0) + 1, trends: trendsFrom(changelog),
        money, pickValue, form, slotsFor: (f) => sposFor(String(f || "4-3-3").trim()) });
      if (add.length) out[tradesFile(world)] = dumpTrades([...rows, ...add]);
    }
    return out;
  }

  // The files a change to the records rewrites: each records file and each sheet that differs. Every side whose manager the
  // change moves gets the move on its record first (src/data/spells.js), so a coach never inherits his side's history.
  function filesFor(rec, next) {
    if (sidesMoved(rec, next).length) {
      const s = spellStamp(io.pstats("avium"));
      if (!s) throw new Error("No season on file to date a manager's spell by");
      next = withSpells(rec, next, s);
    }
    const out = {};
    for (const k of ["players", "managers", "teams", "leagues"]) { const a = dumpRecords(rec[k] || []), b = dumpRecords(next[k] || []); if (a !== b) out[`src/data/${k}.json`] = b; }
    const before = sheetsFromRecords(rec), after = sheetsFromRecords(next);
    for (const f of Object.keys(after)) if (after[f] !== before[f]) out[`src/presets/${f}.tsv`] = after[f];
    return out;
  }

  // THE ACTIVITY LOG'S FILES (src/data/activity.js): the live log, and any month of the archive the oldest entries roll into.
  function logFiles(log) {
    const { live, out } = rollLog(log), files = { [ACTIVITY_FILE]: dumpActivity(live) };
    for (const [m, es] of Object.entries(out)) files[archiveFile(m)] = dumpActivity(archiveWith(readJson(archiveFile(m), []), es));
    return files;
  }
  const archiveMonths = () => io.names(ACTIVITY_DIR).filter(f => /\.json$/.test(f)).map(f => f.replace(/\.json$/, "")).sort().reverse();

  // ── the college draft (src/data/collegedraft.js) ──
  // Every club picks by hand, the overseer for Nichirin's (the user, 14 October 2026, after the start picked NL2's 24 at
  // once: "Undo, You Pick NL By Hand"); a pick is made automatically only when its two hours run out.
  const BY_HAND = () => true;
  // One step of a draft: the overseer's start, pause, resume or giving a pick, a pick, or a tick; then every pick due made
  // at once.
  function draftStep(rec, editors, drafts, login, a, now) {
    const scope = scopeOf(editors, login), over = scope.role === "overseer";
    const d0 = (a.id ? drafts.find(d => d.id === a.id) : null) || currentDraft(drafts);
    if (!d0) return refuse(["There is no draft"]);
    let d = d0;
    if (["start", "pause", "resume", "give"].includes(a.action) && !over) return refuse(["That is the overseer's to do"]);
    if (a.action === "start") { const s = startDraft(rec, d, a.order, a.stats ?? null, now); if (s.errors) return refuse(s.errors); d = s.draft; }
    else if (["pause", "resume", "give"].includes(a.action)) { const s = steerDraft(rec, d, a.action, { n: a.n, club: a.club ?? null, now }); if (s.errors) return refuse(s.errors); d = s.draft; }
    else if (a.action === "pick") {
      const p = pickDue(d), t = p ? rec.teams.find(x => teamKey(x) === p.club) : null;
      if (!p || p.n !== a.n) return refuse([`Pick ${a.n} is not on the clock`]);
      if (!over && !(t && owns(scope, t))) return refuse(["That pick is not yours to make"]);
    } else if (a.action !== "tick") return refuse(["Unknown action"]);
    // The season's stats live in its season file (src/data/seasonfile.js); a draft started before that names the .tsv.
    const statsOf = (p) => { const j = readText(p.replace(/\.tsv$/, ".json"), null);
      return j != null ? seasonTsv(JSON.parse(j)) || "" : readText(p, ""); };
    const board = d.stats ? ratingBoard(statsOf(d.stats)) : [];
    const r = runDraft(rec, d, { now, hand: BY_HAND, board, h: judge(rec),
      pick: a.action === "pick" ? { n: a.n, player: a.player, out: a.out ?? null, by: login } : null });
    if (r.errors) return refuse(r.errors);
    // A pick is sealed like any other change (src/data/worlds.js).
    if (r.patch) { const z = sealDraft(rec, r.patch, applyDraft); if (z.problems.length) return refuse(z.problems); }
    if (!r.patch && JSON.stringify(r.draft) === JSON.stringify(d0)) return ok({ draft: d0, apply: null });
    const files = { [DRAFT_FILE]: dumpDrafts(drafts.map(x => (x.id === d0.id ? r.draft : x))), ...(r.patch ? filesFor(rec, applyDraft(rec, r.patch)) : null) };
    const own = a.action === "pick" ? 1 : 0, auto = r.made.slice(own), late = r.made.filter(n => r.draft.picks[n - 1].by === "clock");
    const what = a.action === "pick" ? `${login}, pick ${a.n}` : a.action === "tick" ? (late.length ? `pick ${late[0]}, time ran out` : "the clock")
      : `${login}, ${a.action}${a.action === "give" ? ` pick ${a.n}` : ""}`;
    return { code: 200, files, message: `Draft: ${what}${auto.length - late.length > 0 ? `, ${auto.length - late.length} automatic` : ""}${r.draft.status === "done" && d0.status !== "done" ? ", over" : ""}`,
             body: { draft: r.draft, apply: r.patch } };
  }

  // ── the changes, one a route ──
  // POST /save { cart }: the cart against the rules; what this person may change goes live, the rest becomes requests.
  function save(login, { cart }) {
    const { rec, editors, requests, activity, drafts, loans } = main();
    const books = booksNow(rec, drafts, loans, scopeOf(editors, login).role === "overseer");
    const plan = planSave(rec, editors, requests, login, cart, { ...judge(rec), money: books.fin }, io.now().toISOString(), () => io.uuid().slice(0, 8));
    if (plan.errors.length) return refuse(plan.errors);
    const nothing = ok({ sha: null, applied: 0, apply: null, requests: [], waiting: requests });
    if (!plan.apply && !plan.requests.length && !plan.money?.length) return nothing;
    const next = plan.apply ? applyDraft(rec, plan.apply) : rec, files = filesFor(rec, next), waiting = [...requests, ...plan.requests];
    if (plan.requests.length) files["src/data/requests.json"] = JSON.stringify(waiting, null, 1) + "\n";
    const wrote = booksWrite(books, plan.money, rec, next, drafts, loans, login);
    Object.assign(files, wrote.files);
    if (plan.apply || plan.money?.length) Object.assign(files, tradeLog(rec, next, login, plan.money || []));
    const entry = activityEntry(rec, plan.apply, { id: io.uuid().slice(0, 8), by: login, at: io.now().toISOString(), what: "save" });
    if (entry && wrote.money) entry.money = wrote.money;
    if (entry) Object.assign(files, logFiles(logWith(activity, entry)));
    const added = ["players", "managers", "teams", "leagues"].reduce((n, k) => n + (plan.apply?.add?.[k]?.length || 0), 0);
    const applied = plan.apply ? draftChanges(rec, plan.apply).filter(c => c.field !== "pos").length + added : 0;
    if (!Object.keys(files).length) return nothing;
    const parts = [applied && `${applied} change${applied > 1 ? "s" : ""}`, plan.requests.length && `${plan.requests.length} request${plan.requests.length > 1 ? "s" : ""}`].filter(Boolean);
    return { code: 200, files, message: `Registry: ${login}, ${parts.join(" and ") || "a deal"}`,
             body: { applied, apply: applied ? plan.apply : null, requests: plan.requests, waiting, money: wrote.money?.rows || [] } };
  }

  // POST /draft { action, ... }: the overseer's steering, a pick, or the clock's tick (src/data/collegedraft.js).
  function draft(login, { id, action, n, player, out, club, order, stats }) {
    const { rec, editors, drafts } = main();
    return draftStep(rec, editors, drafts, login, { id, action, n, player, out, club, order, stats }, io.now());
  }

  // POST /requests { answers }: MANY ANSWERS, ONE SAVE (src/data/rules.js settleMany): each as its own answer would be, in
  // order, in one commit. One the rules refuse says why and the rest go on; nothing is committed when none goes through.
  function answers(login, { answers }) {
    if (!Array.isArray(answers) || !answers.length || answers.length > 500) return bad("Not a list of answers");
    const { rec, editors, requests, activity, drafts, loans } = main();
    const books = booksNow(rec, drafts, loans, scopeOf(editors, login).role === "overseer");
    // Every answer is judged against the same books, each deal's money coming off them as it goes through.
    const fin = { ...books.fin, balance: new Map(books.fin.balance), draft: books.fin.draft ? JSON.parse(JSON.stringify(books.fin.draft)) : null };
    const s = settleMany(rec, editors, requests, login, answers, (cur) => ({ ...judge(cur), money: fin }));
    const wrote = s.done.length ? booksWrite(books, s.money, rec, s.rec, drafts, loans, login) : { files: {}, money: null };
    const body = { done: s.done, errors: s.errors, applies: s.applies, waiting: s.left };
    if (!s.done.length) return ok(body);
    const files = { ...(s.applies.length ? filesFor(rec, s.rec) : null), "src/data/requests.json": JSON.stringify(s.left, null, 1) + "\n", ...wrote.files };
    if (s.applies.length) Object.assign(files, tradeLog(rec, s.rec, login, s.money));
    if (s.applies.length) { let cur = rec; const parts = s.applies.map(d => { const e = activityEntry(cur, d, {}); cur = applyDraft(cur, d); return e; });
      const asked = [...new Set(requests.filter(r => s.done.includes(r.id) && answers.find(a => a.id === r.id)?.action === "accept").map(r => r.by))];
      const entry = mergeEntries(parts, { id: io.uuid().slice(0, 8), by: login, at: io.now().toISOString(), what: "accept", for: asked });
      if (entry && wrote.money) entry.money = wrote.money;
      if (entry) Object.assign(files, logFiles(logWith(activity, entry))); }
    const acts = [...new Set(answers.filter(a => s.done.includes(a.id)).map(a => a.action + "s"))].join(" and ");
    return { code: 200, files, message: `Registry: ${login} ${acts} ${s.done.length} request${s.done.length > 1 ? "s" : ""}`, body };
  }

  // POST /requests/<id> { action, edits?, note?, moves?, sides? }: one request answered.
  function answer(login, rid, { action, edits, note, moves, sides }) {
    if (!["accept", "decline", "withdraw", "counter"].includes(action)) return bad("Unknown action");
    const { rec, editors, requests, activity, drafts, loans } = main();
    const r = requests.find(x => x.id === rid);
    if (!r) return refuse(["No such request"]);
    const books = r.kind === "deal" ? booksNow(rec, drafts, loans, scopeOf(editors, login).role === "overseer") : null;
    const s = settleRequest(rec, editors, r, login, action, { ...judge(rec), money: books?.fin || null }, { edits, note, moves, sides, others: requests });
    if (s.errors?.length) return refuse(s.errors);
    const left = s.request ? requests.map(x => (x.id === r.id ? s.request : x)) : requests.filter(x => x.id !== r.id);
    const after = s.apply ? applyDraft(rec, s.apply) : rec;
    const wrote = books && (s.apply || s.money) ? booksWrite(books, [s.money], rec, after, drafts, loans, login) : { files: {}, money: null };
    const files = { ...(s.apply ? filesFor(rec, after) : null), "src/data/requests.json": JSON.stringify(left, null, 1) + "\n", ...wrote.files };
    if (s.apply || s.money) Object.assign(files, tradeLog(rec, after, login, [s.money]));
    const entry = s.apply ? activityEntry(rec, s.apply, { id: io.uuid().slice(0, 8), by: login, at: io.now().toISOString(), what: "accept", for: [r.by] }) : null;
    if (entry && wrote.money) entry.money = wrote.money;
    if (entry) Object.assign(files, logFiles(logWith(activity, entry)));
    return { code: 200, files, message: `Registry: ${login} ${action}s ${r.teamName}'s ${r.kind === "deal" ? "offer" : "request"}`,
             body: { done: !!s.done, apply: s.apply || null, request: s.request, waiting: left, money: wrote.money?.rows || [] } };
  }

  // A SEASON SENT FOR FILING (src/data/seasonfile.js): an editor's own nation's competition, simmed on their machine and
  // sent as its season file, gzipped. Its parts are already waiting under subs/ (the worker put them there); it joins the
  // list until the overseer files it into the archive or turns it down, and whoever sent it may take it back. One that is
  // not a season file, or not the sender's to send, takes its parts with it.
  function seasonSend(login, { id, world, comp, season, name, size, engine, matches, jobs, note, parts }) {
    const drop = {}; for (let i = 0; i < (+parts || 0); i++) drop[subPart(id, i)] = null;
    const no = (r) => ({ ...r, files: drop, message: null });
    let doc = null;
    try { doc = JSON.parse(io.unGz(Array.from({ length: +parts || 0 }, (_, i) => readText(subPart(id, i), "")).join(""))); } catch {}
    if (!doc || doc.v !== 1 || !Array.isArray(doc.sides) || !Array.isArray(doc.matches)) return no(bad("Not a season file"));
    const { rec, editors } = main(), scope = scopeOf(editors, login);
    if (scope.role === "viewer") return no(refuse(["Only editors can send a season"]));
    if (scope.role !== "overseer") {
      const byKey = new Map(rec.teams.map(t => [teamKey(t), t]));
      const out = doc.sides.filter(s => !(s.id && byKey.has(s.id) && owns(scope, byKey.get(s.id)))).map(s => s.name);
      if (out.length) return no(refuse([`Only your own nation's sides: ${out.slice(0, 6).join(", ")}${out.length > 6 ? ` and ${out.length - 6} more` : ""}`]));
    }
    const list = readJson(SUBS_LIST, []);
    const e = { id, by: login, at: io.now().toISOString(), world, comp, season: String(season), name: String(name || "").slice(0, 80), parts: +parts,
                size: +size || null, engine: engine || doc.made?.engine || null, matches: +matches || doc.matches.length, jobs: +jobs || 0, note: String(note || "").slice(0, 500) };
    return { code: 200, files: { [SUBS_LIST]: JSON.stringify([...list, e], null, 1) + "\n" }, message: `Registry: ${login} sends ${comp} ${season} for filing`, body: { season: e } };
  }

  // POST /seasons/<id> { action, note? }: the overseer files it into the archive or declines it; the sender may withdraw it.
  function seasonAnswer(login, sid, { action, note }) {
    if (!["approve", "decline", "withdraw"].includes(action)) return bad("Unknown action");
    const list = readJson(SUBS_LIST, []), e = list.find(x => x.id === sid), scope = scopeOf(readJson("src/data/editors.json"), login);
    if (!e || e.status) return refuse(["No such season waiting"]);
    if (action === "withdraw" ? String(e.by).toLowerCase() !== login.toLowerCase() && scope.role !== "overseer" : scope.role !== "overseer")
      return refuse([action === "withdraw" ? "Only the sender can withdraw it" : "That is the overseer's to do"]);
    const files = {}, at = io.now().toISOString();
    let filed = null;
    if (action === "approve") {
      // The reviewer's re-check needed the jobs; the archive does not.
      const doc = JSON.parse(io.unGz(Array.from({ length: e.parts }, (_, i) => readText(subPart(e.id, i), "")).join(""))); delete doc.jobs;
      filed = `public/${e.world}/pstats/${e.comp}/${e.season}.json`;
      files[filed] = JSON.stringify(doc);
    }
    for (let i = 0; i < e.parts; i++) files[subPart(e.id, i)] = null;
    const left = action === "withdraw" ? list.filter(x => x.id !== e.id)
      : list.map(x => (x.id === e.id ? { ...x, parts: 0, status: action === "approve" ? "filed" : "declined", by2: login, at2: at, ...(note ? { note2: String(note).slice(0, 500) } : null) } : x));
    files[SUBS_LIST] = JSON.stringify(left.slice(-200), null, 1) + "\n";
    return { code: 200, files, message: filed ? `Archive: ${e.comp} ${e.season}, sent by ${e.by}` : `Registry: ${login} ${action === "decline" ? "declines" : "withdraws"} ${e.comp} ${e.season}`,
             body: { list: left, filed } };
  }

  // POST /activity/<id> { action: "undo" }: UNDO (src/data/activity.js), an entry in the log taken back, by the overseer or
  // whoever made it, while nothing it touched has changed since. The undo is itself an entry, which can be undone in turn.
  function undo(login, eid, { action }) {
    if (action !== "undo") return bad("Unknown action");
    const { rec, editors, activity, drafts, loans } = main();
    // An entry rolled into the archive is found there, and marked undone there.
    let e = (activity || []).find(x => x.id === eid), month = null;
    if (!e) for (const m of archiveMonths()) { const a = readJson(archiveFile(m), []); e = a.find(x => x.id === eid); if (e) { month = [m, a]; break; } }
    const scope = scopeOf(editors, login);
    if (!e) return refuse(["No such entry"]);
    if (scope.role !== "overseer" && String(e.by).toLowerCase() !== login.toLowerCase()) return refuse(["Only the overseer or whoever made it can undo it"]);
    const p = undoPlan(rec, e, judge(rec));
    if (p.errors.length) return refuse(p.errors);
    const z = sealDraft(rec, p.apply, applyDraft);
    if (z.problems.length) return refuse(z.problems);
    const next = applyDraft(rec, p.apply), at = io.now().toISOString();
    const back = activityEntry(rec, p.apply, { id: io.uuid().slice(0, 8), by: login, at, what: "undo", undoes: e.id });
    const log = logWith(month ? activity : markUndone(activity, e.id, login, at), back);
    // The money of the deals it made goes back with it.
    const paid = e.money ? booksUndo(booksNow(rec, drafts, loans, true), e.money, drafts, loans, login) : {};
    const files = { ...filesFor(rec, next), ...logFiles(log), ...tradeLog(rec, next, login), ...paid };
    // What the app is sent back: the log as it now reads, the entry marked undone wherever it sits.
    const full = logView(io, log).map(x => (x.id === e.id && !x.undone ? { ...x, undone: { by: login, at } } : x));
    if (month) files[archiveFile(month[0])] = dumpActivity(archiveWith(files[archiveFile(month[0])] ? JSON.parse(files[archiveFile(month[0])]) : [], markUndone(month[1], e.id, login, at)));
    return { code: 200, files, message: `Registry: ${login} undoes ${e.by}'s ${e.what}`, body: { apply: p.apply, activity: scope.role === "overseer" ? full : publicLog(full, editors?.overseers) } };
  }

  // A job as the worker queued it: its route, its sender and the body they sent.
  function run(job) {
    let body = {};
    try { body = JSON.parse(job.body || "{}"); } catch { return bad("Not JSON"); }
    if (!body || typeof body !== "object") return bad("Not JSON");
    const r = job.route;
    if (r === "/save") return save(job.login, body);
    if (r === "/draft") return draft(job.login, body);
    if (r === "/requests") return answers(job.login, body);
    if (r === "/seasons") return seasonSend(job.login, body);
    let m;
    if ((m = r.match(/^\/requests\/([\w-]+)$/))) return answer(job.login, m[1], body);
    if ((m = r.match(/^\/seasons\/([\w-]+)$/))) return seasonAnswer(job.login, m[1], body);
    if ((m = r.match(/^\/activity\/([\w-]+)$/))) return undo(job.login, m[1], body);
    return bad("Not found", 404);
  }
  return { run, save, draft, answers, answer, seasonSend, seasonAnswer, undo };
}
