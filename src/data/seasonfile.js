// THE SEASON FILE (Moukden and Kirin, 5 December 2026: "More efficient data storage. Does not have to be readable as an md.
// Saved details for every match ... Accomodation for all existing tournament structures, formats, qualification zones,
// whatever, so that there's no room for error."). One `<comp>/<season>.json` per competition-season replaces the pair of
// `<season>.md` (the report) and `<season>.tsv` (the leaderboards and the injured list).
//
//   { v: 1,
//     report: [block] | null,   the report, its tables as cells: { x: "text lines" } | { t: [[cell]], a: ["l"|"c"|"r"|""] }
//                               | { o: [team index], w? }, a league table after a round (packReport)
//     teams: [name],            the season's sides, for the tables kept as orders
//     stats: { head, men, rows } | null,  the leaderboards and the injured list, each man once (packStats)
//     made: { app, engine, by, at } | null,        who exported it and on what build (new seasons)
//     rules: {} | null,         the format as played: stages, groups, legs, zones, tiebreakers (new seasons)
//     sides: [] | null,         each side as it played: squad, manager, ratings (new seasons)
//     matches: [] | null }      every match with its report and the seed it was played on (new seasons)
//
// Every reader goes through here: seasonMd and seasonTsv give back the text the old files held (a table's cells padded
// one space, the way the exporter writes them), so a script that read the .md or .tsv reads the same thing. Nothing in
// a converted season is invented: test/seasonfile-check.mjs reads every season both ways and they must agree.

const SEP = /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;
const isRow = (l) => /^\s*\|/.test(l);
// A table line's cells: split on bars not escaped, the outer two dropped.
function cells(line) {
  const out = []; let cur = "", esc = false;
  const s = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  for (const ch of s) {
    if (esc) { cur += ch; esc = false; continue; }
    if (ch === "\\") { cur += ch; esc = true; continue; }
    if (ch === "|") { out.push(cur.trim()); cur = ""; continue; }
    cur += ch;
  }
  out.push(cur.trim());
  return out;
}
const alignOf = (c) => { const l = c.startsWith(":"), r = c.endsWith(":"); return l && r ? "c" : r ? "r" : l ? "l" : ""; };
const sepOf = (a) => (a === "c" ? ":---:" : a === "r" ? "---:" : a === "l" ? ":---" : "---");

// The report as blocks: each run of table lines one table (its separator row kept as alignments), everything between
// them one text block.
export function mdBlocks(md) {
  const lines = String(md).replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n"), out = [];
  let text = null;
  for (let i = 0; i < lines.length; i++) {
    if (isRow(lines[i]) && i + 1 < lines.length && SEP.test(lines[i + 1]) && lines[i + 1].includes("-")) {
      if (text) { out.push({ x: text.join("\n") }); text = null; }
      const t = [cells(lines[i])], a = cells(lines[i + 1]).map(alignOf);
      i += 2;
      for (; i < lines.length && isRow(lines[i]); i++) t.push(cells(lines[i]));
      i--;
      out.push(a.every(x => !x) ? { t } : { t, a });
      continue;
    }
    (text ??= []).push(lines[i]);
  }
  if (text) out.push({ x: text.join("\n") });
  return out;
}
const rowMd = (r) => "| " + r.join(" | ") + " |";
export function blocksMd(blocks) {
  return (blocks || []).map(b => (b.t
    ? [rowMd(b.t[0]), "|" + b.t[0].map((_, i) => sepOf(b.a?.[i] || "")).join("|") + "|", ...b.t.slice(1).map(rowMd)].join("\n")
    : b.x)).join("\n") + "\n";
}
// The form a report is compared in: every table written the one way blocksMd writes it.
export const normMd = (md) => blocksMd(mdBlocks(md));

export const tsvRows = (tsv) => String(tsv).replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n").map(l => l.split("\t"));
export const rowsTsv = (rows) => (rows || []).map(r => r.join("\t")).join("\n") + "\n";

// ── PACKING ──
// A league's table after each round is its results so far, counted: such a table is kept as its order alone, { o: [team
// indexes] } into the season's `teams`, with the points a win was worth (`w`). Its numbers are counted again on reading.
// A table is packed only when counting gives back exactly the table written, so a season whose tables were ever kept
// some other way keeps them as they were.
const RUN_HEAD = ["#", "Team", "P", "W", "D", "L", "GF", "GA", "GD", "Pts"];
const runCaption = (b) => !!b?.x && /(^|\n)### Table after Round \d+\s*$/.test(b.x);
function fixturesOf(b) {
  if (!b?.t || b.t[0][0] !== "Match" || b.t[0][1] !== "Score") return null;
  const out = [];
  for (const r of b.t.slice(1)) {
    const m = /^(.+?) vs (.+)$/.exec(r[0]), sc = /^(\d+)-(\d+)$/.exec(r[1] || "");
    if (!m) return null;
    if (sc) out.push([m[1], m[2], +sc[1], +sc[2]]);
    else if (r[1] && !/^(–|-|TBD|Postponed)$/i.test(r[1])) return null;
  }
  return out;
}
function count(results) {
  const by = new Map(), at = (t) => by.get(t) || by.set(t, { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 }).get(t);
  for (const [h, a, x, y] of results) {
    const H = at(h), A = at(a); H.p++; A.p++; H.gf += x; H.ga += y; A.gf += y; A.ga += x;
    if (x > y) { H.w++; A.l++; } else if (x < y) { A.w++; H.l++; } else { H.d++; A.d++; }
  }
  return by;
}
const gd = (n) => (n >= 0 ? "+" + n : String(n));
function runRows(order, teams, by, w) {
  return [RUN_HEAD, ...order.map((i, k) => { const t = teams[i], x = by.get(t) || { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0 };
    return [String(k + 1), t, String(x.p), String(x.w), String(x.d), String(x.l), String(x.gf), String(x.ga), gd(x.gf - x.ga), String(x.w * w + x.d)]; })];
}
const sameRows = (a, b) => a.length === b.length && a.every((r, i) => r.length === b[i].length && r.every((c, j) => c === b[i][j]));
function packReport(blocks, teams) {
  const results = [], ix = new Map(teams.map((t, i) => [t, i]));
  return blocks.map((b, i) => {
    const f = fixturesOf(b); if (f) { results.push(...f); return b; }
    if (!b.t || b.a || !runCaption(blocks[i - 1]) || !sameRows([b.t[0]], [RUN_HEAD])) return b;
    const by = count(results), names = b.t.slice(1).map(r => r[1]);
    for (const n of names) if (!ix.has(n)) { ix.set(n, teams.length); teams.push(n); }
    const order = names.map(n => ix.get(n));
    for (const w of [3, 2]) if (sameRows(runRows(order, teams, by, w), b.t)) return w === 3 ? { o: order } : { o: order, w };
    return b;
  });
}
function unpackReport(blocks, teams) {
  const results = [];
  return blocks.map(b => {
    const f = fixturesOf(b); if (f) results.push(...f);
    return b.o ? { t: runRows(b.o, teams, count(results), b.w || 3) } : b;
  });
}
// The leaderboards hold one block per stat, side by side, each repeating the man (PLAYER, POS, TEAM, GP, ST, MIN): the
// man is kept once in `men` and his block's cells become his index there. The header and every other cell stay as written.
const MAN = new Set(["POS", "TEAM", "GP", "ST", "MIN"]);
function packStats(rows) {
  const h = rows[0] || [], spans = [];
  h.forEach((c, i) => { if (c !== "PLAYER") return; let j = i + 1; while (j < h.length && MAN.has(h[j])) j++; spans.push([i, j - i]); });
  if (!spans.length) return { rows };
  const men = [], key = new Map();
  const body = rows.slice(1).map(r => {
    const out = []; let i = 0;
    for (const [at, n] of spans) {
      while (i < at && i < r.length) out.push(r[i++]);
      if (i >= r.length) break;
      const cell = r.slice(at, at + n);
      if (!cell[0] || cell.length < n) { while (i < at + n && i < r.length) out.push(r[i++]); continue; }
      const k = JSON.stringify(cell); if (!key.has(k)) { key.set(k, men.length); men.push(cell); }
      out.push(key.get(k)); i += n;
    }
    while (i < r.length) out.push(r[i++]);
    return out;
  });
  return { head: h, men, rows: body };
}
function unpackStats(st) {
  if (!st.head) return st.rows;
  const h = st.head, spans = [];
  h.forEach((c, i) => { if (c !== "PLAYER") return; let j = i + 1; while (j < h.length && MAN.has(h[j])) j++; spans.push([i, j - i]); });
  return [h, ...st.rows.map(r => { const out = []; let i = 0;
    for (const [at, n] of spans) {
      while (out.length < at && i < r.length) out.push(r[i++]);
      if (i >= r.length) break;
      const v = r[i];
      if (typeof v === "number") { out.push(...st.men[v]); i++; } else while (out.length < at + n && i < r.length) out.push(r[i++]);
    }
    while (i < r.length) out.push(r[i++]);
    return out.map(c => c ?? ""); })];
}

// Cells that are plain numbers ("24", "7.6", "-3") are kept as numbers, which JSON writes without quotes; everything else,
// "+3" and "07" among them, stays text. A cell comes back as exactly the text it was.
const num = (c) => (typeof c === "string" && c !== "" && /^-?\d+(\.\d+)?$/.test(c) && String(+c) === c ? +c : c);
const str = (c) => (typeof c === "number" ? String(c) : c ?? "");
const numRows = (rows) => rows.map(r => r.map(num));
const strRows = (rows) => rows.map(r => r.map(str));

// A season file from the old pair (either may be missing). Packed, then read back and compared: anything that does not
// come back exactly is kept as it was written.
export function fromPair(md, tsv) {
  const doc = { v: 1, teams: [], report: null, stats: null };
  if (md != null) {
    const raw = mdBlocks(md), packed = packReport(raw, doc.teams).map(b => (b.t ? { ...b, t: numRows(b.t) } : b));
    doc.report = seasonMd({ report: packed, teams: doc.teams }) === blocksMd(raw) ? packed : raw;
  }
  if (tsv != null) {
    const raw = tsvRows(tsv), p = packStats(raw), packed = p.head ? { head: p.head, men: numRows(p.men), rows: numRows(p.rows) } : { rows: numRows(raw) };
    doc.stats = seasonTsv({ stats: packed }) === rowsTsv(raw) ? packed : { rows: numRows(raw) };
  }
  if (!doc.teams.length || !doc.report?.some(b => b.o)) delete doc.teams;
  return doc;
}
export const seasonMd = (doc) => (doc?.report ? blocksMd(unpackReport(doc.report.map(b => (b.t ? { ...b, t: strRows(b.t) } : b)), doc.teams || [])) : null);
export const seasonTsv = (doc) => (doc?.stats ? rowsTsv(strRows(unpackStats(doc.stats))) : null);
// What a season file holds, for the archive's index: a report, boards, match reports.
export const seasonHas = (doc) => ({ md: !!doc?.report, tsv: !!doc?.stats, matches: !!doc?.matches?.length });

// ── MATCHES AND THEIR JOBS (new seasons) ──
// matches: [{ st, rd, h, a, r }], a stage's name, a round's, the two sides and the result as the tournament keeps it, its
// players' figures (playerData) as columns { k: [field], v: [[value]] } and its running totals (statDiffs) left out, since
// they are the tournament's bookkeeping and come back from the figures. `r.jk` names the jobs it was played from.
// jobs: { men: [man], at: { key: job } }, every job's squads as indexes into `men` with what differs for that match
// ({ i, d, x }: the man, the fields changed, the fields dropped), so a squad named in three hundred jobs is written once.
const isMenList = (x) => Array.isArray(x) && x.length > 0 && x.every(o => o && typeof o === "object" && !Array.isArray(o) && "name" in o);
function cols(list) { const k = []; for (const o of list) for (const f of Object.keys(o)) if (!k.includes(f)) k.push(f);
  return { k, v: list.map(o => k.map(f => (f in o ? o[f] : null))) }; }
const uncols = (c) => c.v.map(row => { const o = {}; c.k.forEach((f, i) => { if (row[i] !== null) o[f] = row[i]; }); return o; });
const isCols = (x) => x && typeof x === "object" && !Array.isArray(x) && Array.isArray(x.k) && Array.isArray(x.v) && Object.keys(x).length === 2;
function walk(x, f) { if (Array.isArray(x)) return f(x) ?? x.map(y => walk(y, f));
  if (x && typeof x === "object") { const r = f(x); if (r !== undefined) return r; const o = {}; for (const [k, v] of Object.entries(x)) o[k] = walk(v, f); return o; }
  return x; }
export function packResult(r) {
  if (!r) return null;
  const { statDiffs, ...rest } = r;
  return walk(rest, (x) => (isMenList(x) ? cols(x) : undefined));
}
export const unpackResult = (r) => (r ? walk(r, (x) => (isCols(x) ? uncols(x) : undefined)) : null);
export function packJobs(byKey) {
  const men = [], base = new Map(), at = {};
  const man = (o) => {
    const id = o.rid || o.fullName || o.name, j = base.get(id);
    if (j == null) { base.set(id, men.length); men.push(o); return { i: men.length - 1 }; }
    const b = men[j], d = {}, x = [];
    for (const [k, v] of Object.entries(o)) if (JSON.stringify(v) !== JSON.stringify(b[k])) d[k] = v;
    for (const k of Object.keys(b)) if (!(k in o)) x.push(k);
    return { i: j, ...(Object.keys(d).length ? { d } : null), ...(x.length ? { x } : null) };
  };
  for (const [k, job] of Object.entries(byKey)) if (job) at[k] = walk(job, (x) => (isMenList(x) && x.some(o => "pos" in o) ? { sq: x.map(man) } : undefined));
  return { men, at };
}
export function jobOf(jobs, key) {
  const j = jobs?.at?.[key]; if (!j) return null;
  return walk(j, (x) => (x && !Array.isArray(x) && Array.isArray(x.sq) && Object.keys(x).length === 1
    ? x.sq.map(e => { const o = { ...jobs.men[e.i], ...(e.d || {}) }; for (const k of e.x || []) delete o[k]; return o; }) : undefined));
}
