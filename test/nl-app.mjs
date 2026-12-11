// NICHIRIN LEAGUES' TACTICS AGAINST THE WORLD (26 Nov 2026). A League One or Two club plays a (style, formation) cell
// the way the app plays a fixture (nt-app.mjs: managers on, neutral ground), against a fixed field of the sixteen foreign
// club sides nearest its rating, so every club is measured on the same absolute footing and no club's result depends on
// what the others were given.
//
//   node test/nl-app.mjs <jobs.json> [workers] [out.jsonl]        SHARD=i/n takes every nth job
//
// A job is [CODE, style, formation, k0, n]. LAB_TEST runs it with NL_JOBS naming the jobs file.
import { fork } from "node:child_process";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { PRESET_CATALOG, STRAT_DEF, RNG, refitAs, createMatchState, meSide, meBench, meStrategyFor, meStrategyOf,
         meManagersPreMatch, meInit, pitchSlots, meFreshOut, meTick, meMinute, meAddedMin, meAdded, meFinalise,
         ME_MATCH_TICKS, RECORDS, presetsFromRecords } from "./engine.mjs";

function playApp(hT, aT, seed) {
  const st = createMatchState();
  st.players.home = meSide(hT); st.players.away = meSide(aT);
  st.bench = { home: meBench(hT), away: meBench(aT) };
  st.subCap = { home: st.bench.home.length >= 11 ? 5 : 3, away: st.bench.away.length >= 11 ? 5 : 3 };
  st.formations = { home: hT.formation, away: aT.formation };
  st.strategy = { home: meStrategyFor(hT), away: meStrategyFor(aT) };
  st.mgmt = { home: hT.mgmt ?? null, away: aT.mgmt ?? null };
  st.styles = { home: hT.style, away: aT.style };
  st.teamSkill = { home: hT.skill, away: aT.skill };
  st.homeAdv = null;
  st.injuriesOn = true;
  st.possession = "home";
  const seedInt = (seed >>> 0) || 7, r = new RNG(seedInt);
  st.managers = true;
  meManagersPreMatch(st, seedInt);
  meInit(st, pitchSlots, r);
  const out = meFreshOut();
  for (let t = 0; t < ME_MATCH_TICKS + meAdded(st); t++) { out.min = meMinute(t); out.add = meAddedMin(t); meTick(st, r, out); }
  meFinalise(st);
  return { st, out };
}

const NL = new Set(["Nichirin League One", "Nichirin League Two"]);
const NOT_CLUBS = new Set(["Avium International", "All-Nichirin Collegiate Championship", "Frederikka Cup", "Kullanmaan Cup", ...NL]);
const fields = new Map();
// NL_FIELD=nl1 (11 Dec 2026, "Minmaxx playstyles & formations ... Spartak Kanagawa to underperform next season"): the
// other clubs of the club's own league on their present tactics, instead of the world's sixteen nearest.
export function fieldOf(base, mode = process.env.NL_FIELD) {
  const key = base.code + "|" + (mode || "world");
  if (fields.has(key)) return fields.get(key);
  if (mode === "nl1") {
    const f = PRESET_CATALOG.filter(t => t.league === base.league && t.code !== base.code && t.world === base.world).sort((a, b) => a.code.localeCompare(b.code));
    fields.set(key, f);
    return f;
  }
  const self = Number(base.skill);
  const f = PRESET_CATALOG.filter(t => !NOT_CLUBS.has(t.league) && t.world === base.world && Number(t.skill) > 0)
    .sort((a, b) => Math.abs(Number(a.skill) - self) - Math.abs(Number(b.skill) - self) || a.code.localeCompare(b.code)).slice(0, 16);
  fields.set(key, f);
  return f;
}

// sel "pick": the club's best eleven for the shape from its whole squad (test/lineups.mjs's pick, precomputed into
// NL_PICKS, default test/nl-picks.json), built through the records the way the app builds it; otherwise the present
// eleven re-slotted.
let PICKS = null;
const rows = new Map();
function pickedRow(base, formation) {
  const k = base.code + "|" + formation;
  if (rows.has(k)) return rows.get(k);
  PICKS ??= JSON.parse(readFileSync(process.env.NL_PICKS || fileURLToPath(new URL("./nl-picks.json", import.meta.url)), "utf8"));
  const sq = PICKS[k];
  if (!sq) throw new Error(`no pick for ${k}`);
  const t = RECORDS.teams.find(x => x.id === base.rkey);
  const row = presetsFromRecords({ ...RECORDS, teams: [{ ...t, formation, squad: sq }] })[0];
  rows.set(k, row);
  return row;
}

// fmode, an optional eighth job entry, picks the field for that job alone ("nl1" or "world"), over NL_FIELD.
export function nlJob(CODE, style, formation, k0, n, sel = "refit", mgmt = null, fmode = process.env.NL_FIELD) {
  const base = PRESET_CATALOG.find(t => t.code === CODE && NL.has(t.league));
  if (!base) throw new Error(`no such club ${CODE}`);
  const field = fieldOf(base, fmode), F = field.length;
  const squad = sel === "pick" ? pickedRow(base, formation).squad : formation === base.formation ? base.squad : refitAs(base.squad, formation);
  const T = { ...base, style, formation, strategy: { ...STRAT_DEF, ...meStrategyOf(style) }, squad, ...(mgmt != null ? { mgmt: +mgmt } : {}) };
  let pts = 0, w = 0, d = 0, gf = 0, ga = 0, xf = 0, xa = 0, sw = 0;
  for (let k = +k0; k < +k0 + +n; k++) {
    const opp = field[k % F], home = Math.floor(k / F) % 2 === 0, side = home ? "home" : "away";
    const { st, out: r } = playApp(home ? T : opp, home ? opp : T, 77e5 + (k * 131 + 7) * 7919);
    const f = r.goals[side], a = r.goals[home ? "away" : "home"];
    if (f > a) { pts += 3; w++; } else if (f === a) { pts += 1; d++; }
    gf += f; ga += a;
    xf += r.xgS?.[side] ?? 0; xa += r.xgS?.[home ? "away" : "home"] ?? 0;
    if ((st.preLog?.[side] || []).some(e => e.k === "switch")) sw++;
  }
  return { code: CODE, style, formation, sel, mgmt: T.mgmt ?? null, field: fmode || "world", k0: +k0, n: +n, pts, w, d, gf, ga, xf, xa, sw };
}

const me = fileURLToPath(import.meta.url);
if (process.argv[2] === "--worker" && process.send) {
  process.on("message", (a) => {
    let m;
    try { m = { r: nlJob(...a) }; } catch (e) { m = { err: String(e?.stack || e) }; }
    process.send(m);
  });
  process.on("disconnect", () => process.exit(0));
} else if (process.argv[1] === me) {
  const [jobsF, wS, outF] = process.argv.slice(2);
  let jobs = JSON.parse(readFileSync(jobsF || process.env.NL_JOBS, "utf8"));
  const [si, sn] = (process.env.SHARD || "0/1").split("/").map(Number);
  jobs = jobs.filter((_, i) => i % sn === si);
  const W = Math.max(1, Math.min(jobs.length, +(wS || 0) || availableParallelism()));
  const OUT = outF || null;
  if (OUT) writeFileSync(OUT, "");
  const emit = (r) => { const l = JSON.stringify(r); if (OUT) appendFileSync(OUT, l + "\n"); else console.log(l); };
  let next = 0, live = 0, failed = 0;
  const t0 = Date.now();
  await new Promise((done) => {
    for (let i = 0; i < W; i++) {
      const c = fork(me, ["--worker"], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
      const give = () => { if (next >= jobs.length) { c.disconnect(); if (--live === 0) done(); return; } c.job = jobs[next++]; c.send(c.job); };
      c.on("message", (m) => { if (m.err) { failed++; console.error(`job ${c.job.join(" ")}: ${m.err}`); } else emit(m.r); give(); });
      c.on("exit", (code) => { if (code) { failed++; console.error(`worker exit ${code} on ${c.job?.join(" ")}`); if (--live === 0) done(); } });
      live++; give();
    }
  });
  console.error(`shard ${si}/${sn}: ${jobs.length} jobs on ${W} workers in ${((Date.now() - t0) / 60000).toFixed(1)} min, ${failed} failed`);
}
