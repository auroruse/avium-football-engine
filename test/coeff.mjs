// THE CLUB AND LEAGUE COEFFICIENTS, A YEAR AT A TIME (src/data/coeff.js), beside the AFA ranking of national sides
// (test/afa.mjs). Moukden and Kirin, 1 December 2026: "brainstorming like the UEFA coefficient for clubs, scaled like the
// AFA rankings", then "Club coefficient, same 1000 baseline, both", counting domestic matches "accounting for opponent
// difficulty and mattering less than international matches", from 1932, the league coefficient setting the CWC and CWS
// places.
//
// CLUBS: two thirds achievement, one third strength (ACHIEVE; Moukden and Kirin, 1 December 2026: "Should probably be more
// an achievement table, with strength still factored, just less so", when NL1 clubs that played no international match
// stood 9th to 44th). Achievement is the international half of the rating below alone, drawn toward a floor of a fifth
// of the club's league's lead over 1000 (SHARE, UEFA's association share) by six international matches' worth; a club
// that played none sits on the floor. Strength is the rating below whole.
//
// STRENGTH: a performance rating, solved for every club at once (Moukden and Kirin, 1 December 2026: "Club ranking should
// take three things into account. Performance, average difficulty of domestic opponents, average difficulty of
// international opponents", difficulty measured by "their ranking points", international matches "4x a domestic
// match"). Each match gives a club its opponent's points, plus 400 for a win, minus 400 for a loss, the opponent's
// points alone for a draw (a shootout is a draw); a club's points are the weighted mean over its matches, the chess
// performance rating. So a club's points are how hard its domestic opponents were, how hard its international opponents
// were, and how far it beat them, the two kinds of match mixed by weight: a CWC or CWS match counts INTL times a league
// or cup match. Every club's points rest on its opponents' and theirs on it, so the table is solved together until it
// settles; a league's level comes only from the matches its clubs play outside it (the CWC and CWS, the cups between
// divisions, a club promoted or relegated carrying its record). No squad rating goes in. A match counts in full in its
// own year and two thirds as much in each year after (KEEP, the AFA fade), and every club carries PRIOR matches' worth
// of draws with its own league's average club, so a club seen in one cup tie is not ranked off that tie alone. (Drawn
// toward 1000 instead, a league that rarely meets another settled near 1000 whatever it was: the 3. Liga and the
// Amateursliga stood above the 2. Oberliga.) The table is then shifted so the mean club stands on 1000.
//
// LEAGUES: ranked on how strong their best clubs are and how many clubs they have (Moukden and Kirin, 1 December 2026:
// "League coefficient should take league size into account", then took the recommendation). A league's score is the
// mean strength of its six best clubs that year, plus half as much again for size: each club above the mean top division
// adds half of the top six's spread over the sizes' spread. On the 1936 table this lands four places from the allocation
// Moukden and Kirin set by hand; the UEFA coefficient alone landed eighteen away. Size is the clubs its record carries
// (src/data/teams.json). A nation with no league (Viciliana, Rudania: "They're non-league", Moukden and Kirin, 1 December
// 2026) has no league depth to credit and counts only the clubs on its record, the ones that reach the CWC; counted at
// the mean size instead, both rose two places past where the allocation puts them. The last year's places are written into
// src/data/leagues.json for the season after it ("For next season").
//
// The UEFA association coefficient that first ranked them, and then sat beside the score for reading, is gone ("Is the
// UEFA section in leagues necessary???", 1 December 2026): it placed nothing. The top divisions take the CWC and CWS places on the ladder Moukden and Kirin set on 1 December 2026, in
// score order: the strongest league takes the ladder's first rung.
//
// QUALIFYING (Moukden and Kirin, 3 December 2026: "Most top league places should stay direct, at least for CWC.
// Qualifying: Can't we do the UEFA system? Bracket with multiple clubs qualifying. Also have CWC winner and CWS winner
// qualify for CWC next year automatically"). From the 1936 table on (the 1937 competitions), each rung of QLADDER gives a
// league its direct CWC places, its places in CWC Qualifying, its direct CWS places and its places in CWS Qualifying, in
// that order down its table. The CWC is the two holders, 26 direct and the 4 that come through CWC Qualifying's one round
// of 8; its losers go into the CWS beside its 28 direct. There is no CWS Qualifying ("No CWS qualifying round", 4 December
// 2026: with 64 clubs entered for two fields of 32 it could only have shortened the Shield), so its places are direct ones. A holder is taken out of its league's places, and the clubs below it move
// up into them. A league of the overseer's own clubs (`npc`: the Superliga Coronarum, the Elvesterian Premier League and the
// Hellenican Championship) holds NPC_PLACES whatever its rank ("hold Superliga, EPL, and Hellenican to a static 2 CWC and
// 2 CWS direct each. Recalc from there", 3 December 2026, after "Drop EPL weight too so player leagues get more weight";
// their CWC Qualifying place dropped on 4 December), and the players' leagues take the rest of the ladder in rank order, the NPC leagues passed over.
//
// The tables are worked from 1932 and shown from 1935 (SHOWN; "Only from 1935"): the early years have few leagues with
// match results, and every club starts on today's squad, so they stand on squads they did not have yet. The year before
// the first shown one is written too, so the first shown year's moves have something to move from.
//
//   node test/coeff.mjs           print every year
//   node test/coeff.mjs write     write src/data/coeff.js and the places into src/data/leagues.json
import { readFileSync, writeFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { rateTable } from "./perf-rating.mjs";
import { mirrorDir } from "../scripts/pstats.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const PS = mirrorDir();
const nfc = (x) => String(x || "").replace(/\*/g, "").trim().normalize("NFC");
const teams = JSON.parse(readFileSync(join(ROOT, "src/data/teams.json"), "utf8"));
const leagues = JSON.parse(readFileSync(join(ROOT, "src/data/leagues.json"), "utf8"));
const clubs = teams.filter(t => t.file !== "AVIUM" && t.file !== "ARTERRA" && !t.removed && t.group !== "All-Nichirin Collegiate Championship");
const rec = new Map(clubs.map(t => [nfc(t.name), t]));

const YEARS = [1932, 1933, 1934, 1935, 1936], SHOWN = YEARS.filter(y => y >= 1935);
const BASE = 1000, KEEP = 2 / 3, INTL = 4, PRIOR = 5, ACHIEVE = 2 / 3, SHARE = 0.2, ACH_K = 6 * INTL;
// National sides' competitions and the college championship are not club football.
const SKIP = new Set(["wc", "natl", "wcq", "eufa", "pfa", "vafc", "conseaf", "ancc"]);
// Cups are entered from more than one division, so their clubs never vote for one league.
const CUPS = new Set(["stsc", "kc", "jym", "afv", "anc", "ncup", "scup"]);
// The CWC and CWS places, best league first (Moukden and Kirin, 1 December 2026).
const LADDER = [[4, 2], [4, 2], [4, 2], [2, 4], [2, 3], [2, 3], [2, 2], [2, 2], [2, 2], [2, 1], [1, 2], [1, 2], [1, 2], [1, 1], [1, 1], [1, 1]];
// From 1936: [CWC, CWS, CWC Qualifying, CWS Qualifying] by the players' leagues' rank, the last rung repeated for any
// league beyond; with the NPC leagues' fixed places, 26, 28, 8 and 0. The top three: "NL1 and ALE should have 4 CWC,
// 1 CWS, 1 CWS Q. Not fixed, jsut fix your distribution for that" (3 December 2026), the CWS Q place since made direct.
// The Rudanian First League is an NPC league held to 1/1/0/1 ("Keep Rudania to 1 CWC 1 CWS 1 CWS Q. It's also an NPC
// league"), its CWS Q likewise direct: 1/2/0/0.
const QFROM = 1936, QLADDER = [...Array(3).fill([4, 2, 0, 0]), [2, 2, 1, 0], ...Array(3).fill([1, 2, 1, 0]), ...Array(2).fill([1, 2, 1, 0]), [0, 1, 1, 0]];
const NPC_FIXED = { "Rudanian First League": [1, 2, 0, 0] }, NPC_LGS = new Set(leagues.filter(l => l.npc).map(l => l.name));
const NPC_PLACES = [2, 2, 0, 0], npcPlaces = (g) => NPC_FIXED[g] || NPC_PLACES;
const placesAt = (y, i) => (y >= QFROM ? QLADDER[Math.min(i, QLADDER.length - 1)] : [...(LADDER[i] || [0, 0]), 0, 0]);
const PLACED = leagues.filter(l => (l.cwc || l.cws || l.cwcq || l.cwsq) && !l.ended).map(l => l.name);
const SIZE = new Map(); for (const t of clubs) SIZE.set(t.group, (SIZE.get(t.group) || 0) + 1);
const topOf = new Map(leagues.map(l => [l.name, leagues.find(x => x.nation === l.nation && x.tier === 1)?.name || null]));


// A season file's matches, in order: [home, away, goals, goals, the heading it sat under].
function matches(file) {
  const out = [];
  let head = [], sect = "";
  for (const L of readFileSync(file, "utf8").replace(/\r/g, "").split("\n")) {
    if (L.startsWith("#")) { sect = L.replace(/^#+\s*/, ""); continue; }
    if (!L.startsWith("|")) { head = []; continue; }
    if (/^[-:\s|]+$/.test(L)) continue;
    const c = L.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(x => x.trim());
    const mi = c.findIndex(x => / vs /.test(x));
    if (mi < 0) { head = c.map(x => x.toLowerCase()); continue; }
    if (/\(bye\)/.test(c[mi])) continue;
    const [a, b] = c[mi].split(" vs ").map(nfc);
    const cols = head.length ? head.map((h, i) => (/^(score|leg 1|leg 2)$/.test(h) ? i : -1)).filter(i => i >= 0) : [mi + 1];
    for (const i of cols) { const m = (c[i] || "").match(/^(\d+)-(\d+)/); if (m) out.push([a, b, +m[1], +m[2], sect]); }
  }
  return out;
}

// Each year's season files by kind, and the league a league file is (its clubs' records vote).
const kindOf = (f) => (f === "cwc" || f === "cws" ? f : CUPS.has(f) ? "cup" : "league");
const seasons = new Map();
for (const f of readdirSync(PS)) {
  if (SKIP.has(f) || !existsSync(join(PS, f)) || f.includes(".")) continue;
  for (const y of YEARS) {
    const p = join(PS, f, `${y}.md`); if (!existsSync(p)) continue;
    const ms = matches(p); if (!ms.length) continue;
    let league = null;
    if (kindOf(f) === "league") {
      const votes = new Map();
      for (const [a, b] of ms) for (const x of [a, b]) { const g = rec.get(x)?.group; if (g) votes.set(g, (votes.get(g) || 0) + 1); }
      league = [...votes].sort((p, q) => q[1] - p[1])[0]?.[0] || null;
      if (!league) throw new Error(`${f}/${y}: no club on record`);
    }
    (seasons.get(y) || seasons.set(y, []).get(y)).push({ f, kind: kindOf(f), league, ms });
  }
}
// A league's club count is shown once it has a season filed, or its whole division is on record (`listed`: the Hellenican
// Championship before its first season). Rudania's three are only its CWC sides, so it stays blank.
const FILED = new Set([...[...seasons.values()].flat().map(s => s.league).filter(Boolean), ...leagues.filter(l => l.listed).map(l => l.name)]);

// THE TITLES EACH CLUB HOLDS at a year's close, shown as badges by its name ("If a club or NT is holding a title domestic or
// international, put it as an icon next to the team name", 1 December 2026): the latest winner of every league, cup, CWC
// and CWS on file, read the way the app's seasonWinner reads a report (a Final Table's first row, else a Winner line,
// else the side in bold in the last Final), winners-only seasons included.
const CUP_NAMES = { stsc: "Sei'i Tai Shogun Cup", kc: "Karjanian Cup", jym: "J\u0101m-e Mell\u012b", afv: "AFV-Pokal", anc: "Antiqan National Cup",
  ncup: "Northern Cup", scup: "Southern Cup", cwc: "Club World Cup", cws: "Club World Shield" };
const cellsOf = (L) => L.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(x => x.trim());
function winnerOfText(text) {
  const L = text.replace(/\r/g, "").split("\n");
  const fi = L.findIndex(x => /^#{1,3}\s.*Final Table\s*$/i.test(x) && !/^#\s/.test(x));
  if (fi >= 0) { let head = null;
    for (const x of L.slice(fi + 1)) {
      if (x.startsWith("#")) break;
      if (!x.startsWith("|")) { if (head) break; continue; }
      if (/^[-:\s|]+$/.test(x)) continue;
      const c = cellsOf(x); if (!head) { head = c.map(h => h.toLowerCase()); continue; }
      const ti = head.findIndex(h => /team|club/.test(h)); if (ti >= 0) return nfc(c[ti]); break;
    } }
  const w = text.match(/^\*\*(?:Winner|Champions?):\s*([^,*]+)|^(?:Winner|Champions?):\s*\*\*([^*]+)\*\*/m);
  if (w) return nfc(w[1] || w[2]);
  for (const re of [/^#{2,3}\s+Grand Final Reset\s*$/i, /^#{2,3}\s+Grand Final\s*$/i, /^#{2,3}\s+Final\s*$/i]) {
    const i = L.findIndex(x => re.test(x)); if (i < 0) continue;
    const row = L.slice(i + 1).find(x => / vs /.test(x)); const m = row && row.match(/\*\*([^*]+)\*\*/);
    if (m) return nfc(m[1]);
  }
  return null;
}
// Each folder's competition: a cup by name, a league by its clubs' records (every season's names, so a winners-only
// season's folder is named too).
const WON = new Map();   // comp -> [[year, club]]
for (const f of readdirSync(PS)) {
  if (SKIP.has(f) || f.includes(".")) continue;
  const texts = YEARS.map(y => [y, join(PS, f, `${y}.md`)]).filter(([, p]) => existsSync(p)).map(([y, p]) => [y, readFileSync(p, "utf8")]);
  let comp = CUP_NAMES[f];
  if (!comp) { const votes = new Map();
    for (const [, t] of texts) for (const L of t.split("\n")) if (L.startsWith("|")) for (const x of cellsOf(L).flatMap(c => c.split(" vs "))) { const g = rec.get(nfc(x))?.group; if (g) votes.set(g, (votes.get(g) || 0) + 1); }
    comp = [...votes].sort((p, q) => q[1] - p[1])[0]?.[0]; }
  if (!comp) continue;
  for (const [y, t] of texts) { const w = winnerOfText(t); if (w) (WON.get(comp) || WON.set(comp, []).get(comp)).push([y, w]); }
}
// Every Club World Cup's and Shield's sides, by year, off their reports (Moukden and Kirin, 3 December 2026: "NL1 1934 has
// no CWC zone?? 1932 and 1933 just have bolding?"): a group table's rows and both sides of every tie, as the report names
// them, so a league table of the same year can mark the clubs it sent.
const FIELDS = {};
for (const kind of ["cwc", "cws"]) if (existsSync(join(PS, kind))) for (const f of readdirSync(join(PS, kind)).filter(x => /^\d{4}\.md$/.test(x))) {
  const names = new Set();
  for (const L of readFileSync(join(PS, kind, f), "utf8").replace(/\r/g, "").split("\n")) { if (!L.startsWith("|") || /^\|\s*-/.test(L)) continue;
    const c = cellsOf(L);
    if (/^\d+$/.test(c[0]) && c[1]) names.add(nfc(c[1]));
    for (const x of c) if (/ vs\.? /.test(x)) for (const side of x.split(/\s+vs\.?\s+/)) names.add(nfc(side)); }
  names.delete(""); (FIELDS[+f.slice(0, 4)] ||= {})[kind] = [...names].sort();
}
// The Club World Cup's and Shield's winners of a year, who enter the next year's Club World Cup.
const HOLDERS = (y) => ["Club World Cup", "Club World Shield"].map(c => (WON.get(c) || []).find(([yr]) => yr === y)?.[1] || null).filter(Boolean);
const TITLE_ORDER = (c) => (c === "Club World Cup" ? 0 : c === "Club World Shield" ? 1 : Object.values(CUP_NAMES).includes(c) ? 3 : 2);
const heldAt = (y) => { const out = new Map();
  for (const [comp, list] of WON) { const last = list.filter(([yr]) => yr <= y).sort((a, b) => b[0] - a[0])[0]; if (last) (out.get(last[1]) || out.set(last[1], []).get(last[1])).push(comp); }
  for (const v of out.values()) v.sort((a, b) => TITLE_ORDER(a) - TITLE_ORDER(b) || a.localeCompare(b));
  return out; };
const ORDER = { league: 0, cup: 1, cwc: 2, cws: 3 };
for (const list of seasons.values()) list.sort((a, b) => ORDER[a.kind] - ORDER[b.kind] || a.f.localeCompare(b.f));

const lgOf = new Map(), ALL = [];
const clubRows = {}, leagueRows = {};
let prevPts = new Map();
// The table at a year's close: every match to then, faded by age and weighted by kind, solved until it settles.
function solve(y, lgNow) {
  const ms = ALL.filter(m => m.y <= y).map(m => ({ ...m, f: KEEP ** (y - m.y) * (m.intl ? INTL : 1) }));
  const parts = rateTable(ms, { base: BASE, prior: PRIOR, groupOf: lgNow, start: prevPts });
  // Achievement: its international opponents plus how far it beat them, drawn toward its league's floor (a fifth of the
  // league's lead over 1000, UEFA's association share) by ACH_K, six international matches; a club that played none sits
  // on the floor. Points are two thirds achievement, one third strength, recentred on 1000.
  const lgSum = new Map(); for (const [c, x] of parts) { const g = lgNow(c); if (!g) continue; const t = lgSum.get(g) || [0, 0]; t[0] += x.str; t[1]++; lgSum.set(g, t); }
  const floorOf = (c) => { const t = lgSum.get(lgNow(c)); return t ? BASE + SHARE * (t[0] / t[1] - BASE) : BASE; };
  for (const [c, x] of parts) { x.ach = ((x.intRaw ?? 0) * x.intW + ACH_K * floorOf(c)) / (x.intW + ACH_K); x.pts = ACHIEVE * x.ach + (1 - ACHIEVE) * x.str; }
  const pm = [...parts.values()].reduce((a, x) => a + x.pts, 0) / parts.size;
  for (const x of parts.values()) x.pts += BASE - pm;
  return parts;
}
for (const y of YEARS) {
  const tally = new Map(), goals = new Map();
  const yearLg = new Map();
  for (const s of seasons.get(y) || []) if (s.league) for (const [a, b] of s.ms) { yearLg.set(a, s.league); yearLg.set(b, s.league); }
  const leagueOfClub = (c) => yearLg.get(c) || rec.get(c)?.group || lgOf.get(c) || null;
  for (const s of seasons.get(y) || []) {
    const intl = s.kind === "cwc" || s.kind === "cws";
    for (const [a, b, ga, gb] of s.ms) {
      ALL.push({ y, a, b, s: ga > gb ? 1 : ga < gb ? 0 : 0.5, intl });
      for (const [c, gf, gg] of [[a, ga, gb], [b, gb, ga]]) {
        const r = tally.get(c) || [0, 0, 0, 0]; r[0]++; r[gf > gg ? 1 : gf === gg ? 2 : 3]++; tally.set(c, r);
        goals.set(c, (goals.get(c) || 0) + gf - gg);
      }
    }
  }
  for (const c of tally.keys()) lgOf.set(c, leagueOfClub(c));
  const sol = solve(y, (c) => lgOf.get(c) || rec.get(c)?.group || null), r0 = (v) => (v == null ? null : Math.round(v));
  const held = heldAt(y);
  clubRows[y] = [...tally.keys()].map(c => { const x = sol.get(c);
    return [c, r0(x.pts), prevPts.has(c) ? r0(x.pts - prevPts.get(c)) : null, lgOf.get(c) || "", ...tally.get(c), r0(x.perf), r0(x.dom), r0(x.int), r0(x.ach), r0(x.str),
      goals.get(c) || 0, ...(held.has(c) ? [held.get(c)] : [])]; })
    .sort((p, q) => q[1] - p[1] || p[0].localeCompare(q[0]));
  prevPts = new Map([...sol].map(([c, x]) => [c, x.pts]));
  // The score, over the top divisions with places.
  // On strength (r[12]), not the achievement-led points: so ranked, the leagues land four places from the allocation
  // Moukden and Kirin set by hand, against six on points.
  const top6 = (g) => { const v = clubRows[y].filter(r => r[3] === g).map(r => r[12]).sort((a, b) => b - a).slice(0, 6); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null; };
  const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length, sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map(x => (x - m) ** 2))); };
  const placed = PLACED.map(g => ({ g, t: top6(g), n: SIZE.get(g) || 0 })).filter(x => x.t != null);
  const nMean = mean(placed.map(x => x.n));
  const perClub = 0.5 * sd(placed.map(x => x.t)) / sd(placed.map(x => x.n));
  const score = new Map(placed.map(x => [x.g, x.t + perClub * (x.n - nMean)]));
  let rung = 0;
  leagueRows[y] = [...score.keys()].sort((p, q) => score.get(q) - score.get(p) || p.localeCompare(q))
    .map(g => [g, Math.round(score.get(g)), Math.round(top6(g)), FILED.has(g) ? SIZE.get(g) || null : null, ...(y >= QFROM && NPC_LGS.has(g) ? npcPlaces(g) : placesAt(y, rung++))]);
}
for (const y of YEARS) {
  console.log(`${y} clubs ${clubRows[y].length}: ${clubRows[y].slice(0, 8).map(r => `${r[0]} ${r[1]}`).join(", ")}`);
  console.log(`${y} leagues: ${leagueRows[y].map(r => `${r[0]} ${r[1]} (${r[4]}+${r[6]}q/${r[5]}+${r[7]}q)`).join(", ")}`);
  const hy = HOLDERS(y); if (hy.length) console.log(`${y} holders: ${hy.join(", ")}`);
}

if (process.argv[2] === "write") {
  const J = (x) => JSON.stringify(x), KEPT = YEARS.filter(y => y >= SHOWN[0] - 1);
  const out = `// THE CLUB AND LEAGUE COEFFICIENTS, A YEAR AT A TIME, written by test/coeff.mjs (read it for the method).
// CLUB_RANKINGS[year]: every club that played that year, strongest first: [club, points, the change since the year
// before (null if new), its league that year, P, W, D, L, performance (strength above its average opponent), its
// domestic opponents' mean strength, its international opponents' mean strength (null if it played none), achievement,
// strength, goal difference, the titles it holds (absent if none)]. Points are two thirds achievement (its CWC and CWS results) and one third strength (a performance rating
// over every recorded league, cup, CWC and CWS match from ${YEARS[0]}, solved together), on a ${BASE} baseline.
// LEAGUE_COEFF[year]: every top division with CWC and CWS places, strongest first: [league, score (its six best clubs'
// mean strength, plus size), that mean, clubs (null
// for a nation with no league), CWC places, CWS places, CWC Qualifying places, CWS Qualifying places], each the season
// after (a league of the overseer's own clubs, from ${QFROM}, fixed: ${NPC_PLACES.join("/")}, or its own). CWC_FIELDS[year]:
// every side of that year's Club World Cup and Club World Shield, off the reports. CWC_HOLDERS[year]: that year's Club World Cup and Club World Shield winners, in the next year's Club World Cup.
// A year is added when it closes; COEFF_YEARS are the years shown.
export const COEFF_YEARS = ${J(SHOWN)};
export const CLUB_RANKINGS = {
${KEPT.map(y => `  ${y}: [\n${clubRows[y].map(r => "    " + J(r)).join(",\n")}]`).join(",\n")},
};
export const LEAGUE_COEFF = {
${KEPT.map(y => `  ${y}: [\n${leagueRows[y].map(r => "    " + J(r)).join(",\n")}]`).join(",\n")},
};
export const CWC_FIELDS = {
${Object.keys(FIELDS).sort().map(y => `  ${y}: ${J(FIELDS[y])}`).join(",\n")},
};
export const CWC_HOLDERS = {
${KEPT.filter(y => y >= QFROM && HOLDERS(y).length).map(y => `  ${y}: ${J(HOLDERS(y))}`).join(",\n")},
};
`;
  writeFileSync(join(ROOT, "src/data/coeff.js"), out);
  // Next season's places, onto each top division's record, one record a line as the file keeps them.
  const last = new Map(leagueRows[YEARS[YEARS.length - 1]].map(r => [r[0], r.slice(4, 8)]));
  const lp = join(ROOT, "src/data/leagues.json");
  const lines = readFileSync(lp, "utf8").split("\n").map(L => {
    if (!L.startsWith("{")) return L;
    const o = JSON.parse(L.replace(/,$/, "")), pl = last.get(o.name);
    if (!pl || o.ended || !(o.cwc || o.cws || o.cwcq || o.cwsq)) return L;
    const was = [o.cwc || 0, o.cws || 0, o.cwcq || 0, o.cwsq || 0];
    if (was.join() !== pl.join()) console.error(`${o.name}: ${was.join("/")} -> ${pl.join("/")}`);
    // The league's own places, in the key order src/data/leagues.js writes (cwc, cws, cwcq, cwsq, where cwc stood); a
    // conference's own stay as they are (Antiqa, the Superliga: set by hand).
    const n = {}, put = () => { for (const [k, v] of [["cwc", pl[0]], ["cws", pl[1]], ["cwcq", pl[2]], ["cwsq", pl[3]]]) if (v) n[k] = v; };
    let done = false;
    for (const [k, v] of Object.entries(o)) { if (["cwc", "cws", "cwcq", "cwsq"].includes(k)) { if (!done) { put(); done = true; } continue; } n[k] = v; }
    if (!done) put();
    return JSON.stringify(n) + (L.trimEnd().endsWith(",") ? "," : "");
  });
  writeFileSync(lp, lines.join("\n"));
  console.error("wrote src/data/coeff.js");
}
