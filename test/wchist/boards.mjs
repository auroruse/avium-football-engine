// THE OLD WORLD CUPS' BOARDS, NAMESAKES APART (user, 7 December 2026: "Fix", of two Cups whose boards were a man short).
// The boards key a man by his side and short name (App.tsx statsAccum), so two men of one side with the same initial and
// surname came out as one row: Karjania's Ernesti and Eetu Lehtinen in 1921, Demâruz's Valgr and Volodmir Volgodonsk in
// 1930. The boards are counted again off the filed matches, in the order filed, with such men under their full names;
// the matches are untouched. First every Cup's boards are counted the old way and must come out exactly as filed, which
// proves the count; only then is a file whose boards change written. The ids map gains the men the boards gain.
//
//   node --experimental-strip-types test/wchist/boards.mjs [--dry]
import { readFileSync, writeFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { fromPair, unpackResult } from "../../src/data/seasonfile.js";
const E = await import("../engine.mjs");
const DIR = fileURLToPath(new URL("../../public/avium/pstats/wc/", import.meta.url)), dry = process.argv.includes("--dry");
const canon = (x) => JSON.stringify(x);
let off = 0, wrote = 0;
for (const f of readdirSync(DIR).filter(f => /^\d{4}\.json$/.test(f) && +f.slice(0, 4) <= 1931).sort()) {
  const raw = readFileSync(DIR + f, "utf8"), d = JSON.parse(raw);
  const team = new Map(d.sides.map(s => [s.name, { name: s.name, code: s.code, squad: [] }]));
  const ms = d.matches.map(m => ({ h: team.get(m.h), a: team.get(m.a), r: unpackResult(m.r) }));
  const twins = new Map(d.sides.map(s => { const c = new Map();
    for (const m of ms) for (const [t, rows] of [[m.h, m.r.playerData.home], [m.a, m.r.playerData.away]]) if (t.name === s.name) for (const p of rows) (c.get(p.name) || c.set(p.name, new Set()).get(p.name)).add(p.rid || p.fullName);
    return [s.name, new Set([...c].filter(([, ids]) => ids.size > 1).map(([nm]) => nm))]; }));
  const count = (apart) => { const stats = {};
    const rows = (t, l) => (apart && twins.get(t.name).size ? l.map(p => (twins.get(t.name).has(p.name) && p.fullName ? { ...p, name: p.fullName } : p)) : l);
    for (const m of ms) { E.statsAccum(stats, m.h, rows(m.h, m.r.playerData.home), { bans: false, tired: false, cup: false });
      E.statsAccum(stats, m.a, rows(m.a, m.r.playerData.away), { bans: false, tired: false, cup: false }); }
    return fromPair(null, E.buildSeasonStatsTsv(stats)).stats; };
  if (canon(count(false)) !== canon(d.stats)) { off++; console.log(`${f}: counted the old way, the boards do not come out as filed; left alone`); continue; }
  const next = count(true);
  if (canon(next) === canon(d.stats)) continue;
  const had = new Set(d.stats.men.map(b => b[0] + "|" + b[2])), gained = next.men.filter(b => !had.has(b[0] + "|" + b[2]));
  const idOf = new Map(d.sides.flatMap(s => s.squad.map(x => [x[1], x[0]])));
  d.stats = next; if (d.ids) for (const b of next.men) if (!d.ids[b[0]] && idOf.has(b[0])) d.ids[b[0]] = idOf.get(b[0]);
  console.log(`${f}: ${[...twins].filter(([, s]) => s.size).map(([t, s]) => `${t} ${[...s].join(", ")}`).join("; ")}; the boards gain ${gained.map(b => b[0]).join(", ")}`);
  if (!dry) writeFileSync(DIR + f, JSON.stringify(d));
  wrote++;
}
console.log(`${wrote} files ${dry ? "would be " : ""}written; ${off} files whose boards could not be reproduced`);
