// THE NL1 SEASONS OF 1888/89-1930/31, PLAYED AGAIN WITH PLAYERS (user, 6 December 2026: "Re-simulate all past records
// with no match reports to have match reports. One tournament's past seasons at a time. Match by match winners must be
// the same. Scores don't matter, per-game scores matter only for knockout matches."). NL1 is a league, so every match is
// played until it ends the way the record has it, a home win, a draw or an away win; the score is the engine's own.
// Each try is a fresh draw of the same fixture (its seed is a function of the season, round, match and try alone), so
// the result kept is the engine's football given the rule, never an edited score. Home advantage on, no injuries, no
// managers (the record names none before 1931/32). Sides from test/nlhist/sides.json (sides.mjs).
//
// From 1931/32 (sides32.mjs, NLH_SIDES=sides32.json) each side has its manager of the time (mgmt), and NLH_CLIPS=1 records
// every goal's whole replay (clips.mjs) in the line as `c`, packed, for write.mjs to keep the ones worth keeping.
//
//   SHARD=i/n [NLH_PART=a/b] [NLH_YEARS=1925,1926] [NLH_SIDES=sides32.json] [NLH_CLIPS=1] node test/nlhist/play.mjs > out.jsonl
//
// NLH_PART splits the jobs between machines before SHARD splits them between a machine's runners (the cloud takes some
// parts, the Mac the rest). One line a match: { y, rd, i, h, a, k (tries), r (the whole result, as the archive packs it
// later) }, or { y, rd, i, err }.
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(import.meta.url), D = fileURLToPath(new URL(".", import.meta.url));
const ROOT = D + "../../";
const MAXTRY = 3000, SIDES = process.env.NLH_SIDES || "sides.json", CLIPS = !!process.env.NLH_CLIPS;
const seedOf = (...xs) => { let h = 2166136261; for (const c of "nlhist|" + xs.join("|")) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) || 7; };
const sign = (h, a) => (h > a ? "H" : h < a ? "A" : "D");

// Every NL1 match of the seasons the sides cover, in the order played, with the result the record keeps.
export function jobsOf(S) {
  const jobs = [];
  for (const y of Object.keys(S.years)) {
    const f = JSON.parse(readFileSync(`${ROOT}public/avium/pstats/nl1/${y}.json`, "utf8"));
    let rd = 0;
    for (const b of f.report) {
      if (b.x && /^## Round (\d+)/m.test(b.x)) rd = +b.x.match(/^## Round (\d+)/m)[1];
      if (!b.t || b.t[0][0] !== "Match") continue;
      b.t.slice(1).forEach(([m, sc], i) => {
        const [h, a] = m.split(" vs "), [hg, ag] = String(sc).split("-").map(Number);
        jobs.push({ y: +y, rd, i, h: h.trim(), a: a.trim(), want: sign(hg, ag) });
      });
    }
  }
  return jobs;
}

export function makeSides(E, S) {
  const cache = new Map();
  return (y, name) => {
    const key = y + "|" + name;
    if (cache.has(key)) return cache.get(key);
    const s = S.years[y][name];
    if (!s) throw new Error(`${y}: no side ${name}`);
    const names = s.men.map(m => `(${m.ovr}) ${m.first ? m.first[0] + ". " : ""}${m.last}`);
    const squad = E.buildSquad(s.formation, names, 11, false);
    squad.forEach(p => { const m = s.men[p.slot]; p.fullName = (m.first ? m.first + " " : "") + m.last; p.own = m.own; p.age = +y - m.born; p.rid = m.id; });
    const side = { name: s.name, code: s.code, skill: s.skill, style: s.style, formation: s.formation, mgmt: s.mgmt ?? null,
      strategy: { ...E.STRAT_DEF, ...E.meStrategyOf(s.style) }, squad };
    cache.set(key, side);
    return side;
  };
}

// One try of a fixture: the result, and every goal's clip when a recorder is given.
export function playTry(E, H, A, seed, rec) {
  if (rec) rec.start();
  const r = E.simPositionalMatch(new E.RNG(seed), H.skill, A.skill, false, H.style, A.style, H.formation, A.formation,
    "home", H.strategy, A.strategy, H.squad, A.squad, null, null, false, H.mgmt != null || A.mgmt != null ? { home: H.mgmt, away: A.mgmt } : null);
  return { r, c: rec ? rec.stop() : null };
}
export function playOne(E, side, j, rec) {
  const H = side(j.y, j.h), A = side(j.y, j.a);
  for (let k = 0; k < MAXTRY; k++) {
    const { r, c } = playTry(E, H, A, seedOf(j.y, j.rd, j.i, k), rec);
    if (sign(r.ftHome, r.ftAway) === j.want) return { k: k + 1, r, c };
  }
  throw new Error(`no ${j.want} in ${MAXTRY} tries`);
}

if (process.env.NLH_CHILD) {
  const E = await import("../engine.mjs");
  const S = JSON.parse(readFileSync(D + SIDES, "utf8")), side = makeSides(E, S);
  const rec = CLIPS ? (await import("./clips.mjs")).clipRecorder(E) : null;
  // One match at a time from the parent's queue (user, 6 December 2026: "That mac part was painstakingly slow. Split
  // workload better."): a fixed slice per worker left the efficiency cores finishing long after the rest.
  process.on("message", (j) => {
    if (j === null) process.exit(0);
    let line;
    try { const { k, r, c } = playOne(E, side, j, rec); line = { y: j.y, rd: j.rd, i: j.i, h: j.h, a: j.a, k, r, ...(c ? { c } : null) }; }
    catch (e) { line = { y: j.y, rd: j.rd, i: j.i, err: String(e).slice(0, 300) }; }
    process.send(JSON.stringify(line));
  });
  process.send("ready");
}

// The parent only: a forked child runs this same file, and must never fork workers of its own (6 December 2026: without
// this guard every child forked six more, and the probe took the Mac's load to nine hundred).
if (process.argv[1] === HERE && !process.env.NLH_CHILD) {
  const S = JSON.parse(readFileSync(D + SIDES, "utf8"));
  const years = process.env.NLH_YEARS ? new Set(process.env.NLH_YEARS.split(",").map(Number)) : null;
  const [pa, pb] = (process.env.NLH_PART || "0/1").split("/").map(Number), [s, n] = (process.env.SHARD || "0/1").split("/").map(Number);
  // Part by match index modulo pb (a contiguous a..: "0-6/10" takes 0 to 6), then every nth of those for this shard.
  const pset = (process.env.NLH_PART || "0/1").split("/")[0].split("-").map(Number), lo = pset[0], hi = pset[1] ?? pset[0];
  const all = jobsOf(S).filter(j => !years || years.has(j.y)).filter((_, x) => x % pb >= lo && x % pb <= hi).filter((_, x) => x % n === s);
  const W = Math.max(1, Math.min(+process.env.NLH_WORKERS || availableParallelism(), all.length || 1));
  let done = 0, live = W, tries = 0;
  const t0 = Date.now();
  let next = 0;
  const feed = (c) => c.send(next < all.length ? all[next++] : null);
  for (let w = 0; w < W; w++) {
    const c = fork(HERE, [], { env: { ...process.env, NLH_CHILD: "1" } });
    c.on("message", (m) => { if (m === "ready") return feed(c);
      process.stdout.write(m + "\n"); done++; tries += JSON.parse(m).k || 0; feed(c);
      if (done % 100 === 0) process.stderr.write(`${done}/${all.length} matches, ${tries} played, ${((Date.now() - t0) / 60000).toFixed(1)} min\n`); });
    c.on("exit", () => { if (--live === 0) process.stderr.write(`done ${done}/${all.length}, ${tries} played, ${((Date.now() - t0) / 60000).toFixed(1)} min\n`); });
  }
}
