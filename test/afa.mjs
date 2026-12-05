// THE AFA NATIONAL RANKINGS, A YEAR AT A TIME (src/data/afa.js). Moukden and Kirin, 24 October 2026: "Add AFA ranking
// history back to national teams, one per year", then "Actually use points for 1934 and 1935 rankings too": every year
// is ranked by results over every recorded World Cup, World Cup qualifying and Nations League match from 1932.
//
// Since 1 December 2026 ("Make AFA national rankings use the same opponent difficulty system as clubs, for
// international. It seems fair.") the table is the clubs' performance rating (test/perf-rating.mjs): each match is worth
// the opponent's points, 400 more for a win and 400 less for a loss, a side's points the weighted mean over its matches,
// solved for every side at once, so beating a strong side pays and beating a weak one barely does. It replaced an Elo
// table, which also carried the margin (a two-goal win swung half as much again); the clubs' rating has none, a shootout
// a draw in both. On a 1000 baseline (BASE; it was 1500 until "can we make the baseline 1000 instead of 1500?").
//
// A World Cup match counts most, a Nations League match two thirds as much, a qualifier a quarter (Moukden and Kirin,
// 24 November 2026: "qualifiers still seem like theyre worth more than the actual WC, also NL should be worth more than
// qualifiers"): a side plays ten qualifiers, mostly against sides far below it, to a World Cup's three to seven. A match
// counts two thirds as much for each year it is old ("Lead Fades Each Year"). Every side carries PRIOR World Cup
// matches' worth of draws with a 1000-point side ("Shrink thin records toward 1500", when Antiqa went to 8th on five
// World Cup matches). The confederation championships are left out, matches and titles ("Don't use championships at
// all"). A year's matches are its World Cup's qualifying, then its World Cup and Nations League ("qualifiers should count
// for the year its for not the year its in"). Sides that no longer exist (Calveria, Slytlia, Nitravia, the Independent XI and the Rudanian exile XIs) play
// in the table but are not ranked. A year is added when it closes: add its files to YEARS and write.
//
//   node test/afa.mjs           print every year
//   node test/afa.mjs write     write src/data/afa.js
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { rateTable } from "./perf-rating.mjs";
import { mirrorDir } from "../scripts/pstats.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const teams = JSON.parse(readFileSync(join(ROOT, "src/data/teams.json"), "utf8"));
const avium = teams.filter(t => t.file === "AVIUM" && !t.removed);
const codeOf = new Map(avium.map(t => [t.name.trim(), t.code]));
codeOf.set("NB Islands", "ANB");
const byName = (a, b) => (avium.find(t => t.code === a[0])?.name || a[0]).localeCompare(avium.find(t => t.code === b[0])?.name || b[0]);
const rank = (rows) => rows.sort((a, b) => b[1] - a[1] || byName(a, b));

// PRIOR is in World Cup matches. At 5 Antiqa stood 6th on five World Cup matches (four wins), the thin-record bias the
// shrink was brought in to stop; at 10 it stands 10th, its squad's place.
const BASE = 1000, KEEP = 2 / 3, PRIOR = 10;
const K = { wc: 60, natl: 40, wcq: 15 };
const YEARS = {
  1932: ["wc/1932", "natl/1932"],
  1933: ["wcq/1933", "wc/1933", "natl/1933"],
  1934: ["wcq/1934", "wc/1934", "natl/1934"],
  1935: ["wcq/1935", "wc/1935", "natl/1935"],
  1936: ["wcq/1936", "wc/1936", "natl/1936"],
  1937: ["wcq/1937"],
};
const played = new Set(), ALL = [];
// A year's record a side (P, W, D, L, GF, GA, every leg a match, a shootout a draw) and the titles it won that year.
const NAMES = { wc: "World Cup", natl: "Nations League" };
let rec = new Map(), won = new Map();
const tally = (s, gf, ga) => { const r = rec.get(s) || [0, 0, 0, 0, 0, 0]; r[0]++; r[gf > ga ? 1 : gf === ga ? 2 : 3]++; r[4] += gf; r[5] += ga; rec.set(s, r); };
// Its winner: the Grand Final Reset's, else the Grand Final's, else the Final's, the side in bold.
function winnerOf(text) {
  for (const re of [/^#{2,3}\s+Grand Final Reset\s*$/i, /^#{2,3}\s+Grand Final\s*$/i, /^#{2,3}\s+Final\s*$/i]) {
    const L = text.replace(/\r/g, "").split("\n"), i = L.findIndex(x => re.test(x)); if (i < 0) continue;
    const row = L.slice(i + 1).find(x => / vs /.test(x)); const m = row && row.match(/\*\*([^*]+)\*\*/);
    if (m) return codeOf.get(m[1].trim()) || m[1].trim();
  }
  return null;
}
const score = /^(\d+)-(\d+)/;
function season(year) {
  let n = 0;
  for (const file of YEARS[year]) {
    const comp = file.split("/")[0];
    const text = readFileSync(join(mirrorDir(), `${file}.md`), "utf8");
    const w = NAMES[comp] && winnerOf(text); if (w) won.set(w, [...(won.get(w) || []), NAMES[comp]]);
    let head = [];
    for (const L of text.replace(/\r/g, "").split("\n")) {
      if (!L.startsWith("|")) { head = []; continue; }
      const c = L.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(x => x.trim());
      if (/^[-:\s|]+$/.test(L.replace(/\|/g, ""))) continue;
      const mi = c.findIndex(x => / vs /.test(x));
      if (mi < 0) { head = c.map(x => x.toLowerCase()); continue; }
      if (/\(bye\)/.test(c[mi])) continue;
      // A side is scored under its code, so a name written two ways ("NB Islands") is one side.
      const [ra, rb] = c[mi].split(" vs ").map(x => { x = x.replace(/\*/g, "").trim(); return codeOf.get(x) || x; });
      // Each leg its own match, read from the first-named side; an aggregate column is not a match.
      const cols = head.length ? head.map((h, i) => (/^(score|leg 1|leg 2)$/.test(h) ? i : -1)).filter(i => i >= 0) : [mi + 1];
      for (const i of cols) {
        const m = (c[i] || "").match(score); if (!m) continue;
        const ga = +m[1], gb = +m[2];
        ALL.push({ y: year, a: ra, b: rb, s: ga > gb ? 1 : ga < gb ? 0 : 0.5, w: K[comp] / K.wc });
        played.add(ra); played.add(rb); tally(ra, ga, gb); tally(rb, gb, ga); n++;
      }
    }
  }
  return n;
}
const results = {}, detail = {};
let prev = new Map();
for (const y of Object.keys(YEARS).map(Number)) {
  const n = season(y);
  const live = new Set(avium.map(t => t.code));
  const unknown = [...played].filter(x => !live.has(x) && !/^Independent XI$|^(Mirovi|Brestovi) XI$|^Calveria$|^Slytlia$|^Nitravia$/.test(x));
  if (unknown.length) throw new Error(`${y}: sides with no record: ${unknown.join(", ")}`);
  const table = rateTable(ALL.map(m => ({ a: m.a, b: m.b, s: m.s, f: KEEP ** (y - m.y) * m.w, intl: true })), { base: BASE, prior: PRIOR, start: prev });
  // [code, points, the change since the year before (null if new), points above its average opponent, its opponents' mean]
  results[y] = rank([...played].filter(x => live.has(x)).map(x => { const t = table.get(x);
    return [x, Math.round(t.str), prev.has(x) ? Math.round(t.str - prev.get(x)) : null, Math.round(t.perf), Math.round(t.int)]; }));
  prev = new Map([...table].map(([c, t]) => [c, t.str]));
  detail[y] = Object.fromEntries(results[y].map(([c]) => [c, [...(rec.get(c) || [0, 0, 0, 0, 0, 0]), ...(won.get(c) ? [won.get(c)] : [])]]));
  rec = new Map(); won = new Map();
  console.error(`${y}: ${n} matches, ${results[y].length} sides ranked`);
}
const years = results;
for (const [y, list] of Object.entries(years)) console.log(y, list.slice(0, 10).map(([c, v]) => `${c} ${v}`).join(", "), `... (${list.length})`);

if (process.argv[2] === "write") {
  const fmt = (list) => list.map(([c, ...v]) => `["${c}", ${v.join(", ")}]`).reduce((rows, x, i) => { if (i % 8 === 0) rows.push([]); rows[rows.length - 1].push(x); return rows; }, [])
    .map(r => "    " + r.join(", ")).join(",\n");
  const out = `// THE AFA RANKING, A YEAR AT A TIME, written by test/afa.mjs (read it for the method): every Avium national side that
// has played, ranked by its points at the year's close, strongest first, ties by name: [code, points, the change since
// the year before (null if new), points above its average opponent, its opponents' mean points]. A performance rating
// over every recorded World Cup, qualifying and Nations League match from 1932 on a ${BASE} baseline, the clubs' method
// (test/perf-rating.mjs). A year is added when it closes.
export const AFA_BASE = ${BASE};
export const AFA_RANKINGS = {
${Object.entries(years).map(([y, list]) => `  ${y}: [\n${fmt(list)}]`).join(",\n")},
};
// A side's year (the AFA Rankings page): P, W, D, L, GF, GA in international matches that year, and the titles it won.
export const AFA_YEARS = {
${Object.entries(detail).map(([y, d]) => `  ${y}: {\n${Object.entries(d).map(([c, r]) => `    ${c}: ${JSON.stringify(r)}`).reduce((rows, x, i) => { if (i % 4 === 0) rows.push([]); rows[rows.length - 1].push(x); return rows; }, []).map(r => r.join(", ")).join(",\n")} }`).join(",\n")},
};
`;
  writeFileSync(join(ROOT, "src/data/afa.js"), out);
  console.error("wrote src/data/afa.js");
}
