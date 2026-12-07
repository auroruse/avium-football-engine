// THE WORLD CUPS OF 1900-1931, FILED (World Cup history re-sim, step 5; test/wchist/PLAN.md). Reads the replays of the
// kept Cups (play.mjs with WC_JOBS and WC_FULL=1), checks each against the Cup as first played, and writes
// public/avium/pstats/wc/<year>.json the way the app files a tournament (tSeasonFile in src/App.tsx): the report
// (buildSeasonMd: group tables, group rounds, knockouts), the boards (statsAccum, buildSeasonStatsTsv), the rules, the
// sides as they took the field and every match's full result, each opened as a match report. No venues. Then the
// years 1900-1931 of wc/winners.tsv.
//
//   node --experimental-strip-types test/wchist/write.mjs runs/replay-cloud.jsonl runs/replay-mac.jsonl [--dry]
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fromPair, packResult } from "../../src/data/seasonfile.js";
import { makeSides } from "./play.mjs";

const E = await import("../engine.mjs");
const D = fileURLToPath(new URL(".", import.meta.url)), OUT = fileURLToPath(new URL("../../public/avium/pstats/wc/", import.meta.url));
const args = process.argv.slice(2), dry = args.includes("--dry"), files = args.filter(a => !a.startsWith("--"));
const S = JSON.parse(readFileSync(D + "sides.json", "utf8")), side = makeSides(E, S);
const FINAL = JSON.parse(readFileSync(D + "final.json", "utf8"));
const TIE = ["gd", "gf", "h2h", "wins"];
// Invented men filed as retired records (retire.py) are named by their record in the files; the rest keep their pool id.
const IDS = existsSync(D + "ids.json") ? JSON.parse(readFileSync(D + "ids.json", "utf8")) : {};
const recId = (x) => { if (Array.isArray(x)) x.forEach(recId);
  else if (x && typeof x === "object") for (const [k, v] of Object.entries(x)) { if (k === "rid" && IDS[v]) x.rid = IDS[v];
    else if (k === "fullName" && typeof v === "string") x.fullName = v.replace(/_/g, " "); else recId(v); } return x; };
const PAIRS = [[[0, 1], [2, 3]], [[0, 2], [3, 1]], [[3, 0], [1, 2]]];

// The Cups as first played, to check each replay against.
const first = new Map();
for (const f of readdirSync(D + "runs").filter(f => /^(cloud|mac)\d\.jsonl$/.test(f)))
  for (const l of readFileSync(D + "runs/" + f, "utf8").split("\n")) {
    if (!l) continue;
    const c = JSON.parse(l);
    if (!c.err && FINAL[c.y]?.k === c.k && FINAL[c.y]?.src === c.src) first.set(c.y, c);
  }

const replays = new Map();
for (const f of files) for (const l of readFileSync(f, "utf8").split("\n")) {
  if (!l) continue;
  const c = JSON.parse(l);
  if (c.err) { console.log(`${c.y} k=${c.k}: ${c.err.slice(0, 200)}`); continue; }
  if (FINAL[c.y]?.k === c.k && FINAL[c.y]?.src === c.src) replays.set(c.y, c);
}

const score = (r) => `${r.ftHome + (r.et?.home || 0)}-${r.ftAway + (r.et?.away || 0)}`;
let bad = 0;
const winners = {};
for (const ys of Object.keys(FINAL)) {
  const y = +ys, c = replays.get(y), was = first.get(y);
  if (!c) { console.log(`${y}: no replay`); bad++; continue; }
  if (!was) { console.log(`${y}: the Cup as first played is missing`); bad++; continue; }
  const rows = c.m.map(x => JSON.stringify(x.slice(0, 9))), old = was.m.map(x => JSON.stringify(x));
  if (rows.length !== old.length || rows.some((r, i) => r !== old[i])) {
    const i = rows.findIndex((r, i) => r !== old[i]);
    console.log(`${y}: the replay is not the Cup picked (match ${i}: ${rows[i]} against ${old[i]})`); bad++; continue;
  }
  // Sides and matches as the app keeps them.
  const T = (code) => side(y, code), match = (x) => ({ home: T(x[1]), away: T(x[2]), result: recId(x[9]) });
  const groups = Object.keys(c.groups).sort().map((g) => {
    const ms = c.m.filter(x => x[0] === "G" + g), order = [ms[0][1], ms[0][2], ms[1][1], ms[1][2]];
    const schedule = PAIRS.map((rd, ri) => rd.map((_, j) => match(ms[ri * 2 + j])));
    const grp = { name: "Group " + g, teams: order.map(T), schedule };
    const got = E.recalcStandings(grp, TIE).map(s => s.code), want = c.groups[g].map(r => r[0]);
    if (got.join() !== want.join()) console.log(`${y} Group ${g}: the table reads ${got.join(" ")}, the Cup went ${want.join(" ")} (drawn lots)`);
    return grp;
  });
  const n = c.field.length, ko = { rounds: [] };
  const names = n === 16 ? [["QF", "Quarter-finals"], ["SF", "Semi-finals"], ["F", "Final"]]
    : [["R16", "Round of 16"], ["QF", "Quarter-finals"], ["SF", "Semi-finals"], ["F", "Final"]];
  for (const [st, name] of names) ko.rounds.push({ name, matches: c.m.filter(x => x[0] === st).map(match) });
  ko.thirdPlace = match(c.m.find(x => x[0] === "3P"));
  const title = `${y} World Cup`;
  const md = E.buildSeasonMd({ title, groups, ko, tiebreakers: TIE, koLegs: 1, stages: null });
  // The boards, every match in the order played.
  const played = [];
  groups.forEach(g => g.schedule.forEach((rd, ri) => rd.forEach(m => played.push({ st: g.name, rd: `Round ${ri + 1}`, m }))));
  ko.rounds.forEach(r => r.matches.forEach(m => played.push({ st: "Knockout", rd: r.name, m })));
  played.push({ st: "Knockout", rd: "Third Place", m: ko.thirdPlace });
  let stats = {};
  // Two men of one side with the same initial and surname share a short name, and the boards key a man by his side and
  // short name: they are counted under their full names (boards.mjs, 7 December 2026: Karjania 1921, Demâruz 1930).
  const apart = (t, rows) => { const c = new Map(); for (const p of t.squad) c.set(p.name, (c.get(p.name) || 0) + 1);
    return rows.map(p => (c.get(p.name) > 1 && p.fullName ? { ...p, name: p.fullName } : p)); };
  for (const { m } of played) {
    E.statsAccum(stats, m.home, apart(m.home, m.result.playerData.home), { bans: false, tired: false, cup: false });
    E.statsAccum(stats, m.away, apart(m.away, m.result.playerData.away), { bans: false, tired: false, cup: false });
  }
  const doc = fromPair(md, E.buildSeasonStatsTsv(stats));
  const sides = new Map();
  for (const { m } of played) for (const t of [m.home, m.away]) if (!sides.has(t.name))
    sides.set(t.name, { name: t.name, code: t.code, id: null, skill: t.skill, style: t.style, formation: t.formation, manager: t.manager,
      squad: t.squad.map(p => [IDS[p.rid] || p.rid || null, p.fullName || p.name, p.pos, p.ovr ?? null]) });
  Object.assign(doc, {
    made: { app: null, engine: null, at: new Date().toISOString(), by: null },
    rules: { mode: "single", singleType: "groups", numGroups: groups.length, advPerGroup: 2, matchFormat: "roundRobin", rrLegs: 1,
      koLegs: 1, thirdPlace: true, homeAdvGroup: "off", homeAdvKO: "off", injuries: false, tiebreakers: TIE, numPots: 4 },
    sides: [...sides.values()],
    matches: played.map(({ st, rd, m }) => ({ st, rd, h: m.home.name, a: m.away.name, r: packResult(m.result) })) });
  if (!dry) writeFileSync(`${OUT}${y}.json`, JSON.stringify(doc));
  const F = ko.rounds.at(-1).matches[0], r = F.result, wonH = (r.pen ? r.pen.home > r.pen.away : r.ftHome + (r.et?.home || 0) > r.ftAway + (r.et?.away || 0));
  const w = wonH ? F.home : F.away, l = wonH ? F.away : F.home, [a, b] = score(r).split("-"), s = wonH ? `${a}-${b}` : `${b}-${a}`;
  const pens = r.pen ? (wonH ? `${r.pen.home}-${r.pen.away}` : `${r.pen.away}-${r.pen.home}`) : null;
  const tp = ko.thirdPlace, tr = tp.result, third = tr.pen ? (tr.pen.home > tr.pen.away ? tp.home : tp.away)
    : (tr.ftHome + (tr.et?.home || 0) > tr.ftAway + (tr.et?.away || 0) ? tp.home : tp.away);
  if (w.code !== c.win || l.code !== c.ru || third.code !== c.third) { console.log(`${y}: the final does not match the Cup's record`); bad++; }
  winners[y] = [y, w.name, l.name, s + (r.et ? " AET" : "") + (pens ? ` (${pens} PEN)` : ""), third.name];
  console.log(`${y}  ${w.name} ${winners[y][3]} ${l.name}; 3rd ${third.name}; ${played.length} matches, ${Object.keys(stats).length} men`);
}
if (bad) { console.log(`${bad} problems; winners.tsv left alone`); process.exit(1); }
const wf = OUT + "winners.tsv", lines = readFileSync(wf, "utf8").trim().split("\n");
const keep = lines.slice(1).filter(l => +l.split("\t")[0] > 1931);
const out = [lines[0], ...Object.values(winners).map(r => r.join("\t")), ...keep].join("\n") + "\n";
if (!dry) writeFileSync(wf, out);
console.log(dry ? "dry run: nothing written" : `wrote ${Object.keys(winners).length} Cups and winners.tsv`);
