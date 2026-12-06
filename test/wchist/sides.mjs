// THE CUP SIDES, 1900-1931 (World Cup history re-sim, test/wchist/PLAN.md step 1). Each year's 22 from pools.json slotted
// into its manager's shape the way the app picks a best eleven (src/data/squads.js bestSquad, a free bench), the style
// his, the shape his: the nation's current one half the time, else one of its two nearest (meFormAdj). Writes sides.json,
// which play.mjs turns into engine sides.
//
//   node --experimental-strip-types test/wchist/sides.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { bestSquad } from "../../src/data/squads.js";
import { slotLabels, posList } from "../../src/data/positions.js";
import { STYLE_LBL } from "../../src/data/styles.js";
const E = await import("../engine.mjs");
const D = fileURLToPath(new URL(".", import.meta.url));
const P = JSON.parse(readFileSync(D + "pools.json", "utf8")), NM = JSON.parse(readFileSync(D + "names.json", "utf8"));
const players = JSON.parse(readFileSync(D + "../../src/data/players.json", "utf8")), teams = JSON.parse(readFileSync(D + "../../src/data/teams.json", "utf8"));
const PR = new Map(players.map(p => [p.id, p]));
const NT = Object.fromEntries(teams.filter(t => t.file === "AVIUM").map(t => [t.code, t]));
const STYLE_ID = Object.fromEntries(Object.entries(STYLE_LBL).map(([k, v]) => [v, k]));
// Sides with no record today take a neighbour's shape.
const SHAPE_OF = { HEE: "ALE", ARL: "ALE", NMK: "ALE", YMI: "ALE", NIT: "TUR", CAL: "ESU", SLY: "AST" };
const h32 = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return (h >>> 0) / 4294967296; };
const shapeFor = (code, m) => {
  const base = String(NT[SHAPE_OF[code] || code].formation).trim();
  if (m.real && NT[code]?.manager === m.id) return base;
  const r = h32("shape|" + m.id);
  return r < 0.5 ? base : E.meFormAdj(base)[r < 0.75 ? 0 : 1];
};
// A man's given name and surname. Today's men by the record's capitals; invented men by the longest given name in the
// pools that opens the name.
const titled = (w) => w.toLowerCase().replace(/(^|[\s'\-’])(\p{L})/gu, (a, b, c) => b + c.toUpperCase());
const FIRSTS = Object.fromEntries(Object.entries(NM).map(([c, v]) => [c, new Set(v.groups.flatMap(g => g.first))]));
const ALLF = new Set(Object.values(FIRSTS).flatMap(s => [...s]));
function split(id, code) {
  const r = PR.get(id);
  if (r) { const w = r.name.split(" "), i = w.findIndex(x => x === x.toUpperCase() && /\p{Lu}/u.test(x));
    return i > 0 ? [w.slice(0, i).join(" "), titled(w.slice(i).join(" "))] : ["", titled(r.name)]; }
  if (HOF[id]) { const w = id.slice(4).split(" "); return [w[0], w.slice(1).join(" ")]; }
  const n = P.invented[id].name, w = n.split(" ");
  for (let k = w.length - 1; k >= 1; k--) { const f = w.slice(0, k).join(" "); if (FIRSTS[code]?.has(f) || ALLF.has(f)) return [f, w.slice(k).join(" ")]; }
  return [w[0], w.slice(1).join(" ")];
}
// Hall of Fame men with no record (hof.tsv), keyed "hof:<name>" in pools.json, born 1908 there.
const HOF = Object.fromEntries(readFileSync(D + "../../public/avium/pstats/hof.tsv", "utf8").trim().split("\n").slice(1)
  .map(l => l.split("\t")).map(([n, pos]) => ["hof:" + n, posList(pos)]));
const own = (id) => (PR.get(id) ? posList(PR.get(id).pos) : HOF[id] || P.invented[id].pos);
const born = (id) => (PR.get(id) ? +String(PR.get(id).born).slice(0, 4) : HOF[id] ? P.real[id].born : P.invented[id].born);
const mgrOf = (code, y) => P.managers[code].find(m => m.from <= y && y <= m.to);

const out = { years: {} };
let worst = 0;
for (const [y, sides] of Object.entries(P.years)) {
  out.years[y] = {};
  for (const [code, s] of Object.entries(sides)) {
    const m = mgrOf(code, +y);
    if (!m) throw new Error(`${y} ${code}: no manager`);
    const formation = shapeFor(code, m), style = STYLE_ID[m.style];
    if (!style) throw new Error(`style ${m.style}`);
    const rate = new Map(s.squad), ids = s.squad.map(([id]) => id);
    const labels = slotLabels(E.sposFor, formation, 22, false);
    const sq = bestSquad(ids, labels, (v) => rate.get(v), own, false);
    if (sq.length !== 22 || sq.some(v => !v)) throw new Error(`${y} ${code}: squad ${sq.length}`);
    const men = sq.map(id => { const [first, last] = split(id, code); return { id, first, last, ovr: rate.get(id), own: own(id), born: born(id) }; });
    // The shape's eleven is not the eleven pools.py fitted (a back three, a lone striker), so the squad moves as one by the
    // whole points it lands off the table, as pools.py lowers an over-table squad.
    const xi = () => Math.round(men.slice(0, 11).reduce((a, p) => a + p.ovr, 0) / 11 * 10) / 10;
    const shift = Math.round(s.target - xi());
    if (shift) for (const p of men) p.ovr += shift;
    const skill = xi();
    worst = Math.max(worst, Math.abs(skill - s.target));
    out.years[y][code] = { name: s.name, code, target: s.target, skill, formation, style,
      manager: { id: m.id, name: m.name, nat: m.nat, ovr: m.ovr, born: m.born }, men };
  }
}
writeFileSync(D + "sides.json", JSON.stringify(out));
const n = Object.values(out.years).reduce((a, s) => a + Object.keys(s).length, 0);
console.log(`${Object.keys(out.years).length} years, ${n} side-years; XI as slotted within ${worst.toFixed(1)} of the table`);
