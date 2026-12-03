// CLUB FINANCES (Moukden and Kirin, 28 November 2026; DESIGN.md, Finances and fees): "Full club books, but simplified –
// maintained entirely by the engine and not by players or the overseer. Income can be based on stadium capacity and
// popularity of the league, wages worked out from player values, miscellaneous revenue & expenses, and then transfer
// budget." Nobody sets a figure here: a season's books are worked out from the records, the archive and the map's cities,
// once, when the season is filed (test/finance.mjs close), and kept as rows of a ledger nobody edits
// (public/avium/pstats/finance.tsv). A club's balance, its transfer budget, is the sum of its rows: its books' results
// and the fees of its deals (src/data/deals.js). Avium's clubs only: no national side, no college, nothing in Arterra.
import { idOf, teamKey } from "./draft.js";
import { posList } from "./positions.js";
import { nameKey, wageBase, wageValue } from "./value.js";
import { nationWorlds, teamWorld } from "./worlds.js";
import { MAP_SITE } from "./atlas.js";

export const FINANCE_FILE = "public/avium/pstats/finance.tsv";
export const BOOKS_FILE = "src/data/books.json";
export const LOANS_FILE = "src/data/loans.json";

// The map's cities as it is deployed now: each one's population, product and income a head off its cities.json, and
// where it is off its coordinates.tsv. Read when the books close, so a city the map changes counts from the next close.
export async function fetchCities(site = MAP_SITE) {
  const get = async (f) => { const r = await fetch(site + f, { cache: "no-cache" }); if (!r.ok) throw new Error(`the Avium Map's ${f}: ${r.status}`); return r; };
  const [list, tsv] = await Promise.all([get("cities.json").then(r => r.json()), get("coordinates.tsv").then(r => r.text())]);
  return citiesFrom(list, tsv);
}
export function citiesFrom(list, tsv) {
  const rows = String(tsv).replace(/\r/g, "").split("\n").filter(Boolean).map(l => l.split("\t")), head = rows.shift() || [];
  const [K, N, NA, LA, LO] = ["KIND", "NAME", "NATION", "LATITUDE", "LONGITUDE"].map(n => head.indexOf(n)), at = new Map();
  if ([K, N, LA, LO].some(i => i < 0)) throw new Error("not the map's coordinates table");
  for (const r of rows) if (r[K] === "city" && !at.has(r[N])) at.set(r[N], [+r[LA], +r[LO], NA < 0 ? "" : r[NA] || ""]);
  // `land` is the country the city stands in on the map: a colony keeps its nation's code and has a land of its own.
  const out = (list || []).filter(c => at.has(c.name)).map(c => ({ name: c.name, code: c.alpha3, pop: c.population, grdp: c.gdp, pc: c.gdpPerCapita, lat: at.get(c.name)[0], lon: at.get(c.name)[1], land: at.get(c.name)[2] }));
  if (!out.length) throw new Error("the Avium Map's cities came back empty");
  return out;
}

// ── THE FIGURES ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const F = {
  // A league's pull: its tier, how good its clubs are, and how big and rich its nation is.
  TIER: [1, 0.55, 0.3, 0.18],          // tier 1, 2, 3, 4 and below
  QUAL_AT: 75, QUAL_STEP: 5,           // the pull doubles for every 5 points of average club rating over 75
  MARKET_POW: 0.3,                     // and rises with the nation's economy, less than in step
  // The league's money: a pot a season for a league of pull 1 with 20 clubs; 60% shared equally (League Share), 40% by place.
  POT: 420e6, POT_EQUAL: 0.6,
  // Crowds: a league game draws K x following^POW, never more than the ground holds.
  CROWD_K: 32, CROWD_POW: 0.6, CROWD_TIER: [1, 0.7, 0.5, 0.35],
  FORM_SWING: 0.25,                    // a side well above its rating's place fills this much more, well below this much less
  TICKET: 32, TICKET_TIER: [1, 0.7, 0.5, 0.4], WEALTH_POW: 0.6,
  // Commercial: sponsors and shirts, off the following, the city's wealth and the league's pull.
  COMM: 14000, COMM_POW: 0.5, COMM_WEALTH: 0.8, COMM_PULL: 0.9,
  // Cups, by the round a club went out in (the winner last): a share of the cup's pot, each round's pay kept. A domestic
  // cup's pot follows its nation's top league; the Club World Cup and Shield pay the same to everyone.
  CUP_ROUNDS: { "Round of 64": 0.004, "Round of 32": 0.008, "Round of 16": 0.016, "Quarter-finals": 0.032, "Semi-finals": 0.06, "Final": 0.1, Winner: 0.18 },
  CUP_POT: 20e6, CWC: { Group: 14e6, "Round of 16": 22e6, "Quarter-finals": 32e6, "Semi-finals": 46e6, Final: 64e6, Winner: 90e6 }, CWS_SHARE: 0.35,
  // Wages: a league pays out WAGE_SHARE of what its clubs take in (0.55 until 29 November 2026). A man's wage is his share of that, by his weight: what a
  // man of his rating and position is worth at his peak, to the power 0.82, so the best are paid most and the rest are
  // not paid nothing. A manager is paid as MANAGER of a player of his rating. Above WAGE_KNEE of peak value the weight
  // climbs only to the power WAGE_TOP_POW (the user, 29 November 2026: a 93 was paid a quarter of his club's income, 32%
  // of his value a year, where a real star is nearer 15%; "fix that without ruining the middle and bottom"). What a league
  // pays a weight of 1 is still set on the uncut weights, so a man below the knee is paid what he was, and a league with
  // stars pays out less than WAGE_SHARE by what they no longer take.
  WAGE_SHARE: 0.65, WAGE_POW: 0.82, WAGE_KNEE: 20e6, WAGE_TOP_POW: 0.45, MANAGER: 0.6,
  // A club pays what it can (the user, 29 November 2026, after the stars were flattened and the clubs with them kept what
  // they no longer paid): its pay is the league's times (WAGE_SHARE / the share of its income the league's pay would take)
  // to the power WAGE_PULL, within WAGE_CLUB. A rich club pays its whole squad more, a poor one less, and every club's
  // wages come toward WAGE_SHARE of its income. A man's wage is his weight times his club's pay.
  WAGE_PULL: 0.6, WAGE_CLUB: [0.6, 1.8],
  // Running the club: a share of what its ground would take sold out all season, and a share of everything it takes in.
  GROUND: 0.12,
  // Overheads, the club's own (the user, 29 November 2026: "Raise overheads, variable per club based on whatever variables
  // we have"; 15% of income until then, where a real club spends a quarter to a third of its revenue outside wages):
  // running its matchdays, a share of its gate; selling, a share of its commercial; handling its league share and prizes;
  // a base for its staff, academy and offices, OPS_BASE times its league's pull and its city's income a head to the power
  // OPS_WEALTH; and travel, every away game the mean distance to its league's other grounds at OPS_KM a kilometre, times
  // the league's pull to the power OPS_KM_PULL (a lower league's trip is cheaper). On the 1936 books overheads came to 27.5%
  // of the world's income (League One 25% to 42% a club), 4.7% of it left, a third of the clubs below nothing.
  OPS: { gate: 0.22, commercial: 0.3, media: 0.08 }, OPS_BASE: 2.5e6, OPS_WEALTH: 0.5, OPS_KM: 150, OPS_KM_PULL: 0.8,
  // A club is followed in every city of its nation, less the further away: its weight reaches a city as
  // weight x e^(-km / REACH_KM), whole at home, half a hundred kilometres off. How much of a city follows football: from
  // FOLLOW_MIN of it, toward FOLLOW_MAX as the weights reaching it add up (1 - e^(-weights / FOLLOW_W)). Those people
  // are split between the clubs by the weights that reach them.
  REACH_KM: 150, RADIUS_KM: 6371, FOLLOW_MIN: 0.05, FOLLOW_MAX: 0.35, FOLLOW_W: 3,
  // A club followed overseas, in a city of its nation on another land (a colony; the user, 29 November 2026: "colony
  // followers should still exist but be less, since it's overseas"): OVERSEAS of what it would have there.
  OVERSEAS: 0.3,
  // A club's weight: its league's level, its honours and its last three finishes.
  SPLIT_TIER: [1, 0.45, 0.2, 0.1], HONOUR_POW: 0.5, RECENT_LO: 0.7, RECENT_HI: 1.3,
  HONOUR: { title: 1, cup: 0.5, cwc: 2, cws: 0.75, season: 0.05 },
  // An honour counts in full the season it is won and halves every HONOUR_HALF years toward HONOUR_KEEP of itself, which
  // history keeps for good. A run in the Club World Cup or the Shield counts as RUN of a win, by the round reached.
  HONOUR_HALF: 5, HONOUR_KEEP: 0.25, RUN: { Final: 0.5, "Semi-finals": 0.3, "Quarter-finals": 0.15, "Round of 16": 0.05 },
  // Success is followed the length of the nation: a club reaches every city of it as weight x NATION x (1 - e^(-glory /
  // NATION_G)) on top of its regional reach, where glory is its honours counted without the part history keeps.
  NATION: 0.1, NATION_G: 3,
  // THE CLUB YOU CAN GO AND WATCH (the user, 2 December 2026: "Cities' home club should have a bigger share of their
  // fanbase", then "if you're the only club in a city, at least more than half of the city's fans should be following
  // you ... clubs provide PHYSICAL football to cities and towns near them without"). On top of its fame, a club pulls
  // weight^LOCAL_POW times HOME in its own city, so a small club holds its town against a famous one down the road, and
  // times REGION fading over REGION_KM everywhere, so the towns around it with no club of their own follow it before a
  // distant giant.
  HOME: 20, REGION: 12, REGION_KM: 40, LOCAL_POW: 0.1,
  // Deals: what a club gives against what it gets between one person's own clubs; a draft pick's worth, first to last.
  BAND: [0.5, 2], PICK_CURVE: [[1, 35e6], [5, 25e6], [10, 20e6], [20, 14e6], [30, 8e6], [44, 6e6], [88, 4e6]],
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const tierOf = (l) => Math.max(1, l?.tier || 1);
const byTier = (a, l) => a[Math.min(a.length, tierOf(l)) - 1];
const round = (v) => Math.round(v / 1000) * 1000;
const num = (s) => +String(s ?? "").replace(/[^0-9.\-]/g, "") || 0;

// The eight lines of a season's books, income then costs, as the ledger and the screens name them.
export const INCOME = ["gate", "tv", "prize", "commercial"], COSTS = ["wages", "staff", "ground", "ops"];
export const LINE_NAME = { gate: "Gate Receipts", tv: "League Share", prize: "Prize Money", commercial: "Commercial", wages: "Player Wages", staff: "Manager",
  ground: "Ground", ops: "Overheads", cap: "Over The Cap", fee: "Fees", cash: "Cash" };
// The same lines in a word, for a chart's axis.
// Overheads in their parts (29 November 2026: "Overhead should be broken down into subsections in the accounts"): a
// season closed since then has a ledger row of its overheads for each, its part in REF.
export const OPS_PARTS = ["matchday", "selling", "admin", "staff", "travel"];
export const OPS_NAME = { matchday: "Matchday", selling: "Selling", admin: "Administration", staff: "Staff And Offices", travel: "Travel" };
export const LINE_SHORT = { gate: "Gate", tv: "League", prize: "Prizes", commercial: "Commercial", wages: "Wages", staff: "Manager", ground: "Ground", ops: "Overheads" };

// ── WHO HAS BOOKS ────────────────────────────────────────────────────────────────────────────────────────────────────
// Avium's clubs in a league that is not the colleges': the keys of those teams.
export function bookClubs(rec) {
  const natW = nationWorlds(rec.teams), college = new Set((rec.leagues || []).filter(l => l.college).flatMap(l => [l.name, ...(l.formerly || [])]));
  return (rec.teams || []).filter(t => t.file !== "AVIUM" && t.file !== "ARTERRA" && !t.removed && teamWorld(t, natW) === "avium" && !college.has(t.group));
}
export const booksSet = (rec) => new Set(bookClubs(rec).map(teamKey));

// ── WAGES ────────────────────────────────────────────────────────────────────────────────────────────────────────────
// A man's weight in his league's wages, and a manager's. A wage is the weight times what the league pays a weight of 1
// (`scale`, in the latest closed books).
export const wageWeight = (peak, uncut = false) => { const v = Math.max(peak || 0, 1), k = F.WAGE_KNEE;
  return uncut || v <= k ? Math.pow(v / 1e6, F.WAGE_POW) : Math.pow(k / 1e6, F.WAGE_POW) * Math.pow(v / k, F.WAGE_TOP_POW); };
// AN ANCC ROOKIE (user, 2 December 2026: "make ANCC rookies have lower wage demands"; three seasons, half): a man out of
// the colleges earns half a man's wage for his rating and position until two seasons after the year his class left
// (grad): in 1937 the classes of 1935 and 1936, and any man out early. `season` is the season the wage is paid in; without
// one nobody counts as a rookie. The league's pay per weight is set on the full weights (uncut), so the saving is the
// club's.
export const ROOKIE_SEASONS = 2, ROOKIE_PAY = 0.5;
export const isRookie = (p, season) => p?.grad != null && season != null && +p.grad >= season - ROOKIE_SEASONS;
export const playerWeight = (p, uncut = false, season = null) => (p?.ovr == null ? 0
  : wageWeight(wageValue(p.ovr, posList(p.pos)[0] || "CM"), uncut) * (!uncut && isRookie(p, season) ? ROOKIE_PAY : 1));
export const managerWeight = (m) => (m?.ovr == null ? 0 : F.MANAGER * wageWeight(wageBase(m.ovr)));
export const wageOf = (p, scale, season = null) => round(playerWeight(p, false, season) * (scale || 0));
export const managerWage = (m, scale) => round(managerWeight(m) * (scale || 0));

// A draft pick's worth by its number, about two-thirds of what the man that deep in a class is worth (ratings hidden, the
// automatic picks going by match rating): straight between the points of PICK_CURVE, flat past its last (the user, 29
// November 2026, the pick-1 price having been a fifth of the class's best man). `of` is kept for the callers; the price
// is the slot's whatever the draft's length.
export const pickValue = (n, of = 88) => {
  const c = F.PICK_CURVE, x = Math.max(1, n);
  let v = c[c.length - 1][1];
  for (let i = 1; i < c.length; i++) if (x <= c[i][0]) { const [a, va] = c[i - 1], [b, vb] = c[i]; v = va + (vb - va) * (x - a) / (b - a); break; }
  return Math.round(v / 1e5) * 1e5;
};

// ── THE ARCHIVE, AS THE BOOKS READ IT ────────────────────────────────────────────────────────────────────────────────
// Season reports ([{ comp, year, text }], public/avium/pstats/<comp>/<year>.md) into every league season's final table and
// every cup's rounds, clubs by their names' keys.
const CUPS = { stsc: "NCH", kc: "KAR", jym: "VAR" }, WORLD_CUPS = new Set(["cwc", "cws"]);
const bare = (s) => s.replace(/\*\*/g, "").trim();
export function readArchive(files) {
  const tables = [], cups = [];
  for (const { comp, year, text } of files || []) {
    if (CUPS[comp] || WORLD_CUPS.has(comp)) {
      const reach = new Map(); let rnd = null, groups = false;
      for (const line of String(text).split(/\r?\n/)) {
        const h = line.match(/^###? (.+)$/);
        if (h) { const t = h[1].trim(); rnd = /^(Round of \d+|Quarter-finals|Semi-finals|Final)$/.test(t) ? t : null; groups = /^Group /.test(t); continue; }
        if (groups) { const m = line.match(/^\|\s*\d+\s*\|\s*(.+?)\s*\|/); if (m && !reach.has(nameKey(bare(m[1])))) reach.set(nameKey(bare(m[1])), "Group"); }
        if (!rnd) continue;
        const m = line.match(/^\|\s*(.+?) vs (.+?)\s*\|/); if (!m) continue;
        for (const side of [m[1], m[2]]) reach.set(nameKey(bare(side)), rnd === "Final" && /^\*\*/.test(side.trim()) ? "Winner" : rnd);
      }
      cups.push({ comp, year, reach });
      continue;
    }
    const at = String(text).indexOf("## Final Table"); if (at < 0) continue;
    const rows = [];
    for (const line of String(text).slice(at).split(/\r?\n/).slice(1)) {
      if (/^## /.test(line)) break;
      const c = line.split("|").map(x => x.trim()); if (!/^\d+$/.test(c[1] || "")) continue;
      rows.push({ pos: +c[1], key: nameKey(bare(c[2])), name: bare(c[2]), p: +c[3], pts: +c[10] });
    }
    if (rows.length) tables.push({ comp, year, rows });
  }
  return { tables, cups };
}

// ── A SEASON'S BOOKS ─────────────────────────────────────────────────────────────────────────────────────────────────
// Every club's season worked out from the records as they stand: `cities` the map's ([{ name, code, pop, pc, grdp, lat,
// lon }], fetchCities), `arc` the archive (readArchive). Returns { clubs: [...], leagues: [...] }: a club with
// its league, the season it is (the league's newest on file, or null for a standard year), its place, its following and
// crowd, its eight lines (costs as positive figures), income, costs and result; a league with its pull, pot, income and
// what it pays a weight of 1.
export function seasonBooks(rec, cities, arc, closed = null) {
  const clubs = bookClubs(rec), lgOf = new Map();
  for (const l of rec.leagues || []) { lgOf.set(l.name, l); for (const f of l.formerly || []) lgOf.set(f, l); }
  const lg = (t) => lgOf.get(t.group) || { name: t.group, tier: 1, nation: t.nation };
  const cityBy = new Map((cities || []).map(c => [c.name.toLowerCase(), c])), market = new Map();
  for (const c of cities || []) market.set(c.code, (market.get(c.code) || 0) + (c.grdp || 0));
  const cityOf = (t) => cityBy.get(String(t.location || "").replace(/\s*\([\d,]+\)\s*$/, "").trim().toLowerCase()) || null;
  const capOf = (t) => num((String(t.stadium || "").match(/\(([\d,]+)\)\s*$/) || [])[1]) || null;
  const pBy = new Map(rec.players.map(p => [p.id, p])), mBy = new Map(rec.managers.map(m => [m.id, m]));
  const key = (t) => nameKey(t.name), byName = new Map(clubs.map(t => [key(t), t]));
  const voteOf = (s, f) => { const votes = new Map(); for (const r of s.rows) { const t = byName.get(r.key); if (t) votes.set(f(t).name, (votes.get(f(t).name) || 0) + 1); }
    return [...votes].sort((a, b) => b[1] - a[1])[0]?.[0]; };
  // THE LEAGUE A MERGER ENDED (user, 2 December 2026, the Superliga Coronarum's books: "its clubs prize money need to point to
  // CA / PD right now, not this. it'll happen next year"). Until a league made of others (`nations`) has a season of its own on
  // file, a club of it is booked in the league of its nation it replaced (`ended`, that league's last season): its table, its
  // place, its pot. Read as the merged league, both old tables were one league's seasons and only the newest was read, so
  // half its clubs had no place and the other half split a thirty-club pot seven ways. A club new with the merger joins its
  // nation's old league at the place its rating gives it. Once the ledger has closed that last season for the club (`closed`,
  // its newest closed season; the user, 3 December 2026, the club season over: the Finance page "still shows Championnat
  // Arvernois and Primera División"), the merger has happened and the club is booked in the league it plays in now; the old
  // tables stay the ended league's seasons, never the merged league's.
  const natsOf = (l) => (l?.nations?.length ? l.nations : [l?.nation]), endedLgs = (rec.leagues || []).filter(l => l.ended);
  const endedOf = (t) => { const l = lg(t); if (l.ended || natsOf(l).length < 2) return null;
    return endedLgs.find(x => x.nation === t.nation && x.name !== l.name && natsOf(l).includes(x.nation)) || null; };
  const at = (y) => (t) => { const e = endedOf(t); return e && y <= e.ended ? e : lg(t); };
  const ownYear = new Map(); for (const s of arc.tables) { const n = voteOf(s, at(s.year)); if (n) ownYear.set(n, Math.max(ownYear.get(n) || 0, s.year)); }
  const was = (t) => { const e = endedOf(t);
    return e && !((ownYear.get(lg(t).name) || 0) > e.ended) && !((closed?.get(teamKey(t)) || 0) >= e.ended) ? e : null; };
  const bl = (t) => was(t) || lg(t);

  // Whose season a table is: the league most of its clubs play in now. Each league's seasons, newest first.
  const seasons = new Map();
  for (const s of arc.tables) {
    const name = voteOf(s, (t) => (was(t) ? bl(t) : at(s.year)(t))); if (!name) continue;
    s.league = name; (seasons.get(name) || seasons.set(name, []).get(name)).push(s);
  }
  for (const a of seasons.values()) a.sort((x, y) => y.year - x.year);

  // Each league: its clubs, their average rating, its nation's market, its pull and pot.
  const byLeague = new Map(); for (const t of clubs) (byLeague.get(bl(t).name) || byLeague.set(bl(t).name, []).get(bl(t).name)).push(t);
  const markets = [...new Set(clubs.map(t => t.nation))].map(n => market.get(n) || 0).filter(Boolean).sort((a, b) => a - b);
  const marketRef = markets[markets.length >> 1] || 1, pcs = (cities || []).map(c => c.pc).filter(Boolean).sort((a, b) => a - b), pcRef = pcs[pcs.length >> 1] || 1;
  const L = new Map();
  for (const [name, list0] of byLeague) {
    // (An ended league is weighed on the clubs that played its last season, not the ones new with the merger.)
    const last = lgOf.get(name)?.ended ? (seasons.get(name) || [])[0] : null;
    const kept = last ? list0.filter(t => last.rows.some(r => r.key === key(t))) : [], list = kept.length ? kept : list0;
    const l = lgOf.get(name) || { name, tier: 1 }, q = list.reduce((a, t) => a + +t.ovr, 0) / list.length, m = market.get(list[0].nation) || marketRef;
    const pull = byTier(F.TIER, l) * Math.pow(2, (q - F.QUAL_AT) / F.QUAL_STEP) * Math.pow(m / marketRef, F.MARKET_POW);
    L.set(name, { name, tier: tierOf(l), nation: list[0].nation, clubs: list.length, quality: q, pull, pot: F.POT * pull * list.length / 20 });
  }
  const placesOf = (t) => arc.tables.filter(s => s.league && s.rows.some(r => r.key === key(t))).sort((a, b) => b.year - a.year)
    .map(s => ({ year: s.year, tier: tierOf(lgOf.get(s.league)), n: s.rows.length, pos: s.rows.find(r => r.key === key(t)).pos }));

  // A club's weight: league level, honours and history, the last three finishes.
  const fame = new Map(), now = Math.max(0, ...arc.tables.map(s => s.year || 0));
  for (const t of clubs) {
    const k = key(t), pl = placesOf(t), won = (ok) => arc.cups.filter(c => ok(c.comp) && c.reach.get(k) === "Winner");
    const fresh = (y) => Math.pow(0.5, Math.max(0, now - y) / F.HONOUR_HALF);
    // Each honour as [its worth, the year], then counted twice: with history's share kept, and fresh only.
    const runs = (comp, w) => arc.cups.filter(c => c.comp === comp && c.reach.has(k)).map(c => [w * (c.reach.get(k) === "Winner" ? 1 : F.RUN[c.reach.get(k)] || 0), c.year]);
    const got = [...pl.filter(p => p.tier === 1 && p.pos === 1).map(p => [F.HONOUR.title, p.year]), ...pl.filter(p => p.tier === 1).map(p => [F.HONOUR.season, p.year]),
      ...won(c => !!CUPS[c]).map(c => [F.HONOUR.cup, c.year]), ...runs("cwc", F.HONOUR.cwc), ...runs("cws", F.HONOUR.cws)];
    const titles = pl.filter(p => p.tier === 1 && p.pos === 1).length, top = pl.filter(p => p.tier === 1).length;
    const cup = won(c => !!CUPS[c]).length, cwc = won(c => c === "cwc").length, cws = won(c => c === "cws").length;
    const honours = got.reduce((a, [w, y]) => a + w * (F.HONOUR_KEEP + (1 - F.HONOUR_KEEP) * fresh(y)), 0);
    const glory = got.reduce((a, [w, y]) => a + w * fresh(y), 0);
    const last = pl.slice(0, 3), wts = [3, 2, 1];
    const recent = last.length ? last.reduce((a, p, i) => a + wts[i] * (p.n > 1 ? 1 - (p.pos - 1) / (p.n - 1) : 0.5) * byTier(F.SPLIT_TIER, { tier: p.tier }) / byTier(F.SPLIT_TIER, lg(t)), 0)
      / last.reduce((a, _, i) => a + wts[i], 0) : 0.5;
    fame.set(teamKey(t), { titles, cup, cwc, cws, top, honours, glory, nation: F.NATION * (1 - Math.exp(-glory / F.NATION_G)), weight: byTier(F.SPLIT_TIER, lg(t)) * Math.pow(1 + honours, F.HONOUR_POW) * (F.RECENT_LO + (F.RECENT_HI - F.RECENT_LO) * clamp(recent, 0, 1)) });
  }

  // The following, city by city: every club of the nation reaches every city of it, and each city's followers are split.
  const rad = (x) => x * Math.PI / 180;
  const km = (a, b) => { const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 2 * F.RADIUS_KM * Math.asin(Math.sqrt(h)); };
  const fans = new Map(clubs.map(t => [teamKey(t), { total: 0, home: 0, share: 1, follow: F.FOLLOW_MIN, where: [] }]));
  const byNation = new Map();
  for (const t of clubs) { const c = cityOf(t); if (c && c.lat != null) (byNation.get(c.code) || byNation.set(c.code, []).get(c.code)).push(t); }
  for (const [code, list] of byNation) for (const j of cities) {
    if (j.code !== code || j.lat == null || !j.pop) continue;
    const reach = list.map(t => { const f = fame.get(teamKey(t)); return f.weight * (Math.exp(-km(cityOf(t), j) / F.REACH_KM) + f.nation)
      + Math.pow(f.weight, F.LOCAL_POW) * ((cityOf(t) === j ? F.HOME : 0) + F.REGION * Math.exp(-km(cityOf(t), j) / F.REGION_KM)); }),
      sum = reach.reduce((a, x) => a + x, 0);
    if (!(sum > 0)) continue;
    // How many follow is set by the clubs' weights alone: the home pull splits a city's football differently, never grows it.
    const wsum = list.reduce((a, t) => { const f = fame.get(teamKey(t)); return a + f.weight * (Math.exp(-km(cityOf(t), j) / F.REACH_KM) + f.nation); }, 0);
    const follow = F.FOLLOW_MIN + (F.FOLLOW_MAX - F.FOLLOW_MIN) * (1 - Math.exp(-wsum / F.FOLLOW_W));
    list.forEach((t, i) => { const f = fans.get(teamKey(t)), at = cityOf(t), away = !!(at.land && j.land && at.land !== j.land);
      const n = j.pop * follow * reach[i] / sum * (away ? F.OVERSEAS : 1);
      f.total += n; if (cityOf(t) === j) { f.home = n; f.share = reach[i] / sum; f.follow = follow; }
      if (n >= 1) f.where.push({ city: j.name, n: Math.round(n), share: +(reach[i] / sum).toFixed(4), km: Math.round(km(cityOf(t), j)) }); });
  }
  for (const f of fans.values()) f.where = f.where.sort((a, b) => b.n - a.n);

  const out = [];
  for (const t of clubs) {
    const l = L.get(bl(t).name), city = cityOf(t), fan = fans.get(teamKey(t)), f = fame.get(teamKey(t));
    const following = fan.total || (city?.pop || 20000) * F.FOLLOW_MIN, wealth = (city?.pc || pcRef) / pcRef;
    // The season: the league's newest on file, the club at its place in it; else a standard year at the place its rating gives it.
    const rank = [...byLeague.get(l.name)].sort((a, b) => +b.ovr - +a.ovr).findIndex(x => x === t) + 1;
    const filed = (seasons.get(l.name) || [])[0] || null, row = filed?.rows.find(r => r.key === key(t)) || null;
    const n = filed ? filed.rows.length : l.clubs, place = row ? row.pos : Math.min(rank, n), played = row ? row.p : 2 * (n - 1), year = filed ? filed.year : null;
    const form = 1 + F.FORM_SWING * clamp((rank - place) / Math.max(1, n - 1) * 2, -1, 1);
    const cap0 = capOf(t), demand = F.CROWD_K * Math.pow(following, F.CROWD_POW) * byTier(F.CROWD_TIER, l) * Math.pow(l.pull, 0.15) * form;
    const capacity = cap0 || Math.round(demand / 500) * 500 || 500, crowd = Math.min(capacity, demand), ticket = F.TICKET * Math.pow(wealth, F.WEALTH_POW) * byTier(F.TICKET_TIER, l);
    // Cups that season: the domestic cup's pot follows the nation's top league.
    const top = [...L.values()].filter(x => x.nation === t.nation).sort((a, b) => a.tier - b.tier || b.pull - a.pull)[0], runs = [];
    let prizeCup = 0, cupHome = 0;
    for (const c of row ? arc.cups.filter(c => c.year === year && c.reach.has(key(t))) : []) {
      const r = c.reach.get(key(t)), ko = Object.keys(F.CUP_ROUNDS), i = ko.indexOf(r);
      if (CUPS[c.comp]) { const pay = F.CUP_POT * top.pull * ko.slice(0, i + 1).reduce((a, x) => a + F.CUP_ROUNDS[x], 0); prizeCup += pay; cupHome += (Math.min(i, 5) + 1) / 2; runs.push({ comp: c.comp, reach: r, pay: round(pay) }); }
      else { const pay = F.CWC[r] * (c.comp === "cws" ? F.CWS_SHARE : 1), at = Object.keys(F.CWC).indexOf(r); prizeCup += pay; cupHome += 3 + Math.min(at, 4); runs.push({ comp: c.comp, reach: r, pay: round(pay) }); }
    }
    const home = played / 2, gate = (home + cupHome) * crowd * ticket;
    const tv = l.pot * F.POT_EQUAL / n, wsum = n * (n + 1) / 2, prizeLeague = l.pot * (1 - F.POT_EQUAL) * (n - place + 1) / wsum;
    const commercial = F.COMM * Math.pow(following, F.COMM_POW) * Math.pow(wealth, F.COMM_WEALTH) * Math.pow(l.pull, F.COMM_PULL);
    const lines = { gate: round(gate), tv: round(tv), prize: round(prizeLeague + prizeCup), commercial: round(commercial) };
    const income = INCOME.reduce((a, k) => a + lines[k], 0);
    lines.ground = round(F.GROUND * capacity * home * ticket);
    const rivals = city ? byLeague.get(l.name).map(cityOf).filter(c => c && c !== city && c.lat != null) : [];
    const away = rivals.length ? rivals.reduce((a, c) => a + km(city, c), 0) / rivals.length : 0;
    const ops = { matchday: round(F.OPS.gate * lines.gate), selling: round(F.OPS.commercial * lines.commercial), admin: round(F.OPS.media * (lines.tv + lines.prize)),
      staff: round(F.OPS_BASE * l.pull * Math.pow(wealth, F.OPS_WEALTH)), travel: round(home * away * F.OPS_KM * Math.pow(l.pull, F.OPS_KM_PULL)) };
    lines.ops = OPS_PARTS.reduce((a, k) => a + ops[k], 0);
    const mgr = mBy.get(idOf(t.manager)) || null;
    out.push({ key: teamKey(t), code: t.code, name: t.name.trim(), nation: t.nation, league: l.name, tier: l.tier, city: city?.name || String(t.location || ""), cityPop: city?.pop || null,
      wealth, follow: fan.follow, share: fan.share, following: Math.round(following), home: Math.round(fan.home), where: fan.where,
      capacity, capEst: !cap0, crowd: Math.round(crowd), ticket: +ticket.toFixed(2), games: home + cupHome,
      year, filed: !!row, place, of: n, rank, runs, ops, away: Math.round(away), honours: { titles: f.titles, cup: f.cup, cwc: f.cwc, cws: f.cws }, lines, income,
      weight: t.squad.map(idOf).filter(Boolean).reduce((a, id) => a + playerWeight(pBy.get(id), false, year), 0),
      uncut: t.squad.map(idOf).filter(Boolean).reduce((a, id) => a + playerWeight(pBy.get(id), true), 0), mgrWeight: managerWeight(mgr) });
  }
  // What each league pays: a share of its clubs' income, over its men's weights.
  for (const l of L.values()) {
    const cs = out.filter(c => c.league === l.name), inc = cs.reduce((a, c) => a + c.income, 0), w = cs.reduce((a, c) => a + c.uncut, 0);
    l.income = inc; l.scale = w ? F.WAGE_SHARE * inc / w : 0;
    for (const c of cs) {
      const at = c.weight * l.scale / (c.income || 1);
      c.scale = l.scale * (at > 0 ? clamp(Math.pow(F.WAGE_SHARE / at, F.WAGE_PULL), F.WAGE_CLUB[0], F.WAGE_CLUB[1]) : 1);
      c.lines.wages = round(c.weight * c.scale); c.lines.staff = round(c.mgrWeight * c.scale);
      c.costs = COSTS.reduce((a, k) => a + c.lines[k], 0); c.result = c.income - c.costs;
    }
  }
  return { clubs: out, leagues: [...L.values()] };
}

// ── THE LEDGER ───────────────────────────────────────────────────────────────────────────────────────────────────────
// public/avium/pstats/finance.tsv, a row a figure: a closed season's eight lines (income positive, costs negative), a cut to
// the cap, a deal's fees and cash. REF says what a row is for: the man of a fee, the other club of a line of cash.
export const LEDGER_HEAD = ["SEASON", "DATE", "TEAM", "CLUB", "LINE", "AMOUNT", "REF", "BY"];
const COLS = ["season", "date", "team", "club", "line", "amount", "ref", "by"];
export const dumpLedger = (rows) => [LEDGER_HEAD, ...(rows || []).map(r => COLS.map(c => String(r[c] ?? "").replace(/[\t\r\n]/g, " ")))].map(l => l.join("\t")).join("\n") + "\n";
export const parseLedger = (text) => String(text || "").replace(/\r\n/g, "\n").split("\n").slice(1).filter(l => l.trim())
  .map(l => { const c = l.split("\t"); return { season: +c[0] || 0, date: c[1] || "", team: c[2] || "", club: c[3] || "", line: c[4] || "", amount: +c[5] || 0, ref: c[6] || "", by: c[7] || "" }; });
// Every club's balance, and one club's.
export function balancesOf(rows) { const m = new Map(); for (const r of rows || []) m.set(r.team, (m.get(r.team) || 0) + r.amount); return m; }
export const balanceOf = (rows, team) => (rows || []).reduce((a, r) => a + (r.team === team ? r.amount : 0), 0);
// A club's closed seasons, newest first: [{ season, lines: { gate, ... } (costs positive), income, costs, result }].
export function seasonsOf(rows, team) {
  const by = new Map();
  for (const r of rows || []) if (r.team === team && (INCOME.includes(r.line) || COSTS.includes(r.line))) {
    const s = by.get(r.season) || by.set(r.season, { season: r.season, lines: {} }).get(r.season); s.lines[r.line] = (s.lines[r.line] || 0) + Math.abs(r.amount);
    if (r.line === "ops" && OPS_NAME[r.ref]) { s.ops ||= {}; s.ops[r.ref] = (s.ops[r.ref] || 0) + Math.abs(r.amount); } }
  return [...by.values()].sort((a, b) => b.season - a.season).map(s => { const income = INCOME.reduce((a, k) => a + (s.lines[k] || 0), 0), costs = COSTS.reduce((a, k) => a + (s.lines[k] || 0), 0);
    return { ...s, income, costs, result: income - costs }; });
}
// The fees and cash of a club in a season: { paid, got } as positive figures.
export function feesOf(rows, team, season) {
  let paid = 0, got = 0;
  for (const r of rows || []) if (r.team === team && (r.line === "fee" || r.line === "cash") && (season == null || r.season === season)) { if (r.amount < 0) paid -= r.amount; else got += r.amount; }
  return { paid, got };
}

// CLOSING: the rows a set of books adds to the ledger. A club closes when it has no closed season as new as its books'
// (`std`, the year of a standard season, stands for a league with none on file). A balance above the season's income is
// cut to it first, then the eight lines go in.
export function closeRows(books, rows, { std, now = new Date(), by = "books" } = {}) {
  const bal = balancesOf(rows), newest = new Map(), date = now.toISOString(), add = [];
  for (const r of rows || []) if (INCOME.includes(r.line) || COSTS.includes(r.line)) newest.set(r.team, Math.max(newest.get(r.team) || 0, r.season));
  for (const c of books.clubs) {
    const season = c.year ?? std;
    if (!season || (newest.get(c.key) || 0) >= season) continue;
    const base = { season, date, team: c.key, club: c.name, ref: "", by }, b = bal.get(c.key) || 0;
    if (b > c.income) add.push({ ...base, line: "cap", amount: c.income - b });
    for (const k of INCOME) add.push({ ...base, line: k, amount: c.lines[k] });
    for (const k of COSTS) if (k === "ops" && c.ops) { for (const p of OPS_PARTS) add.push({ ...base, line: k, ref: p, amount: -c.ops[p] }); }
      else add.push({ ...base, line: k, amount: -c.lines[k] });
  }
  return add;
}

// What the app keeps of the latest books (src/data/books.json): each club's season as it was read (place, following,
// crowd, where it is followed) and each league's pull, pot and pay, for the screens and for today's wages.
export function booksDetail(books, at = new Date()) {
  const r3 = (v) => +(+v).toFixed(3);
  return { at: at.toISOString(),
    leagues: Object.fromEntries(books.leagues.map(l => [l.name, { tier: l.tier, nation: l.nation, clubs: l.clubs, quality: +l.quality.toFixed(2), pull: r3(l.pull), pot: round(l.pot), income: l.income, scale: Math.round(l.scale) }])),
    clubs: Object.fromEntries(books.clubs.map(c => [c.key, { league: c.league, season: c.year, place: c.place, of: c.of, rank: c.rank, city: c.city, cityPop: c.cityPop, follow: r3(c.follow), share: r3(c.share),
      following: c.following, home: c.home, where: c.where.filter(w => w.n >= 1000), capacity: c.capacity, crowd: c.crowd, ticket: c.ticket, games: c.games, runs: c.runs, income: c.income, wages: c.lines.wages, result: c.result, scale: Math.round(c.scale),
      lines: Object.fromEntries(Object.entries(c.lines).filter(([k]) => k !== "wages" && k !== "staff")), ops: c.ops }])) };
}

// THE SEASON TO COME, as it would close today: its income, ground and running costs as the books read them now (`detail`,
// the club's entry in src/data/books.json, on the model as it stands), else last season's; and today's wages. So a change
// to the model shows in next season's figures without restating a season already closed (29 November 2026).
export function projection(last, wages, staff, detail) {
  if (!last) return null;
  const now = detail?.lines ? detail.lines : last.lines, income = INCOME.reduce((a, k) => a + (now[k] || 0), 0);
  const lines = { ...now, wages, staff }, costs = COSTS.reduce((a, k) => a + (lines[k] || 0), 0);
  return { lines, ops: (detail?.lines ? detail.ops : last.ops) || null, income, costs, result: income - costs };
}
