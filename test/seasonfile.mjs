// A NATION'S LEAGUE SEASON, PLAYED HEADLESS THE APP'S WAY, WRITTEN AS ITS ARCHIVE FILES (28 November 2026, the user: "Run
// seasons of the three big NPC leagues in cloud cores ... load md and tsvs to engine"). What the app's Sim Season does
// for a division with no cup (App.tsx tSeasonSim, tSimGroupSteps), with the same pieces: genRR's fixture list, one
// record of every man (bans served, injuries and tiredness carried) read before each matchday and written after it, the
// home side's advantage, form, stakes, rotation for the next fixtures, the managers. The matchday's fixtures are played
// on worker threads, nothing moves until all of it is in. The files are the app's own exports (buildSeasonMd, the
// division's stats through compPlayerStats and buildSeasonStatsTsv, with the injured list).
//
//   SEASON_LEAGUES="League A/League B" SHARD=i/n node test/seasonfile.mjs > out.jsonl
//
// Shard i plays the i-th league of the list and prints one line, {league, seed, md, tsv}; a shard past the list prints
// nothing. Long injuries on file from other competitions are not read (the app reads them off the archive index); for
// a league whose men appear in no other file this year that changes nothing.
import { Worker, isMainThread, parentPort } from "node:worker_threads";
import os from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
const HERE = path.dirname(fileURLToPath(import.meta.url));
const E = await import(pathToFileURL(path.join(HERE, "engine.mjs")).href);

if (!isMainThread) {
  parentPort.on("message", ({ id, job }) => {
    try { parentPort.postMessage({ id, res: E.simJob(job) }); }
    catch (e) { parentPort.postMessage({ id, err: String(e?.stack || e) }); }
  });
} else {
  const S = await import(pathToFileURL(path.join(HERE, "..", "src", "data", "season.js")).href);
  const list = (process.env.SEASON_LEAGUES || "").split("/").map(s => s.trim()).filter(Boolean);
  const m = (process.env.SHARD || "0/1").match(/^(\d+)\/(\d+)$/), shard = +m[1];
  const league = list[shard];
  if (!league) process.exit(0);
  const recs = E.RECORDS?.leagues || [];
  const rec = recs.find(l => l.name === league) || null;
  const teams = E.PRESET_CATALOG.filter(t => t.league === league).map(t => ({ ...t, squad: t.squad.map(p => ({ ...p })), strategy: { ...t.strategy } }));
  if (teams.length < 2) { console.error("no clubs for", league); process.exit(1); }
  // The season's settings as the app's season setup leaves them (pickSeason over the tournament defaults).
  const cfg = { mode: "season", matchFormat: "roundRobin", tiebreakers: ["gd", "gf", "h2h", "wins", "manual"], homeAdvGroup: "first", homeAdvKO: "first",
    homeAdvTeams: [], injuries: true, suspensions: true, staminaCarry: true, rrLegs: 1, koLegs: 1 };
  const legs = Math.max(1, Math.min(4, +rec?.legs || 2));
  const c = { legs, up: +rec?.up || 0, down: +rec?.down || 0, playoff: +rec?.playoff || 0, cwc: +rec?.cwc || 0, cws: +rec?.cws || 0 };
  const g = { label: "A", name: league, teams, schedule: [], standings: [], legs, zones: S.seasonZones({ ...c, up: 0, playoff: 0 }, E.T_SEASON_ZONE_COLORS) };
  E.initGroup(g, "roundRobin", legs);
  const ng = [g], ko = null;
  let h = 2166136261; for (const ch of league + "|1936" + (process.env.SEASON_SALT || "")) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  const baseSeed = h >>> 0;

  const N = Math.max(1, +(process.env.SEASON_THREADS || os.cpus().length));
  const W = Array.from({ length: N }, () => new Worker(fileURLToPath(import.meta.url)));
  let nextId = 0; const wait = new Map();
  W.forEach(w => w.on("message", ({ id, res, err }) => { const p = wait.get(id); wait.delete(id); err ? p.rej(new Error(err)) : p.res(res); }));
  const run = (jobs) => { let i = 0;
    return new Promise((done, fail) => { const out = new Array(jobs.length); let left = jobs.length;
      const feed = (w) => { if (i >= jobs.length) return; const k = i++, id = nextId++;
        new Promise((res, rej) => wait.set(id, { res, rej })).then(r => { out[k] = r; if (--left === 0) done(out); else feed(w); }, fail);
        w.postMessage({ id, job: jobs[k] }); };
      if (!left) done(out); W.forEach(feed); }); };

  let ps = {};
  const cal = S.seasonCalendar(ng.map(x => x.schedule.length), []);
  const t0 = Date.now();
  for (let i = 0; i < cal.length; i++) {
    const md = cal[i], ri = md.r[0];
    if (ri < 0) continue;
    const fx = (g.schedule[ri] || []).map((mm, mi) => ({ m: mm, mi })).filter(({ m: mm }) => mm && !mm.result && mm.home?.name && mm.away?.name);
    if (!fx.length) continue;
    // Who is out, read before the matchday counts a game off every ban (tOutNow).
    const out = new Set(); for (const k in ps) { const v = ps[k]; if ((v.suspended || 0) > 0 || (v.injOut || 0) > 0) out.add(k); }
    E.statsServe(ps, new Set(fx.flatMap(f => [f.m.home.name, f.m.away.name])));
    const stam = ps, form = E.computeForm(g);
    const jobs = fx.map(({ m: mm, mi }) => {
      const key = `g_0_${ri}_${mi}`;
      const remH = E.groupRemAfter(g, ri, mm.home.name, cfg), remA = E.groupRemAfter(g, ri, mm.away.name, cfg);
      const sH = E.computeGroupStakes(g.standings, mm.home.name, g.zones, remH, E.T_SEASON_STAKES), sA = E.computeGroupStakes(g.standings, mm.away.name, g.zones, remA, E.T_SEASON_STAKES);
      const hor = (name) => S.seasonHorizon(cal, i + 1, ng, ko, name);
      const total = g.schedule.length;
      const ctx = (st, us, them, hz, rem) => ({ stakes: st, ourSkill: us.skill, oppSkill: them.skill, nextOppSkill: hz[0]?.skill ?? null, horizon: hz, totalGames: total,
        isKnockout: false, isFinal: false, isThirdPlace: false, isLastGroupGame: rem === 0, remainingGames: rem });
      const hSq = E.filterSquad(mm.home.squad, mm.home.name, out, stam, ctx(sH, mm.home, mm.away, hor(mm.home.name), remH));
      const aSq = E.filterSquad(mm.away.squad, mm.away.name, out, stam, ctx(sA, mm.away, mm.home, hor(mm.away.name), remA));
      return { seed: E.jobSeed(baseSeed, key), a: [mm.home.skill, mm.away.skill, false, mm.home.style, mm.away.style, mm.home.formation, mm.away.formation,
        E.resolveHomeAdv(mm.home.name, mm.away.name, cfg, true, mm.home.skill, mm.away.skill), mm.home.strategy, mm.away.strategy, hSq, aSq,
        { home: hSq?._matchIntensity ?? sH?.urgency ?? 0, away: aSq?._matchIntensity ?? sA?.urgency ?? 0, ...E.lastMeeting(ng, ko, mm.home.name, mm.away.name) },
        { home: E.formScore(form[mm.home.name]), away: E.formScore(form[mm.away.name]) }, cfg.injuries !== false, { home: mm.home.mgmt ?? null, away: mm.away.mgmt ?? null }] };
    });
    const res = await run(jobs);
    fx.forEach(({ m: mm }, k) => { mm.result = res[k];
      const o = { bans: true, tired: true, cup: false };
      const rH = E.statsAccum(ps, mm.home, mm.result.playerData?.home, o), rA = E.statsAccum(ps, mm.away, mm.result.playerData?.away, o);
      mm.result.statDiffs = { home: rH?.diffs, away: rA?.diffs }; });
    g.standings = E.recalcStandings(g, cfg.tiebreakers);
    console.error(`${league}: matchday ${i + 1}/${cal.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  W.forEach(w => w.terminate());
  const mdText = E.buildSeasonMd({ title: league, groups: [g], ko: null, tiebreakers: cfg.tiebreakers, koLegs: 1, stages: null });
  // The division's own figures with the long injuries (tExportComp), names and record IDs off the squads (tExportStatsTsv).
  const stats = S.compPlayerStats(ps, S.groupMatches(g), true), full = new Map(), rids = new Map();
  for (const tm of teams) for (const q of tm.squad) { if (q.fullName) full.set(tm.name + "|" + q.name, q.fullName); if (q.rid) rids.set(tm.name + "|" + q.name, q.rid); }
  const enriched = {};
  for (const [k, v] of Object.entries(stats)) enriched[k] = { ...v, fullName: v.fullName || full.get(v.team + "|" + v.name), rid: rids.get(v.team + "|" + v.name) };
  console.log(JSON.stringify({ league, seed: baseSeed, matches: g.schedule.flat().length, md: mdText, tsv: E.buildSeasonStatsTsv(enriched) }));
}
