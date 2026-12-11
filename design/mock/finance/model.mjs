// CLUB FINANCES, THE MODEL AS PROPOSED (Moukden and Kirin, 28 November 2026; DESIGN.md "Finances and fees"). A prototype for the
// mock and for settling the figures: it reads the records, the archive and the Avium Map's cities, and works every Avium
// club's season out. Nothing here is read by the app yet; on approval it moves to src/data/finance.js.
//
//   node design/mock/finance/model.mjs            the world's totals, each league, the richest and poorest clubs
//   node design/mock/finance/model.mjs club AYA   one club's accounts, line by line
//   node design/mock/finance/model.mjs json       everything, as the mock reads it (design/mock/finance/books.json)
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { idOf } from "../../../src/data/draft.js";
import { valueBase, valueOf, posGroup, trendsOf, valueContext, valueInputs, nameKey } from "../../../src/data/value.js";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const ROOT = resolve(HERE, "../../..");
const load = (f) => JSON.parse(readFileSync(join(ROOT, "src/data", f), "utf8"));
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (s) => +String(s ?? "").replace(/[^0-9.\-]/g, "") || 0;

// ── THE FIGURES ──────────────────────────────────────────────────────────────────────────────────────────────────────
export const F = {
  // A league's pull: its tier, how good its clubs are, and how big and rich its nation is.
  TIER: [1, 0.55, 0.3, 0.18],          // tier 1, 2, 3, 4 and below
  QUAL_AT: 75, QUAL_STEP: 5,           // the pull doubles for every 5 points of average club rating over 75
  MARKET_POW: 0.3,                     // and rises with the nation's economy, less than in step
  // The league's money: a pot a season for a league of pull 1 with 20 clubs; 60% shared equally (Broadcasting), 40% by place.
  POT: 420e6, POT_EQUAL: 0.6,
  // Crowds. The following a club draws on is its share of its city's football followers; a league game draws K x following^POW.
  CROWD_K: 32, CROWD_POW: 0.6, CROWD_TIER: [1, 0.7, 0.5, 0.35],
  FORM_SWING: 0.25,                    // a side well above its rating's place fills this much more, well below this much less
  TICKET: 32, TICKET_TIER: [1, 0.7, 0.5, 0.4], WEALTH_POW: 0.6,
  // Commercial: sponsors and shirts, off the following, the city's wealth and the league's pull.
  COMM: 14000, COMM_POW: 0.5, COMM_WEALTH: 0.8, COMM_PULL: 0.9,
  // Cups, by the round a club went out in (the winner last): a share of the cup's pot. A domestic cup's pot follows its
  // nation's top league; the Club World Cup and Shield pay the same to everyone.
  CUP_ROUNDS: { "Round of 64": 0.004, "Round of 32": 0.008, "Round of 16": 0.016, "Quarter-finals": 0.032, "Semi-finals": 0.06, "Final": 0.1, Winner: 0.18 },
  CUP_POT: 20e6, CWC: { Group: 14e6, "Round of 16": 22e6, "Quarter-finals": 32e6, "Semi-finals": 46e6, Final: 64e6, Winner: 90e6 }, CWS_SHARE: 0.35,
  // Wages: a league pays out WAGE_SHARE of what its clubs take in. A man's wage is his share of that, by his weight: what a
  // man of his rating and position is worth at his peak, to the power 0.82, so the best are paid most and the rest are
  // not paid nothing. A manager is paid as MANAGER of a player of his rating.
  WAGE_SHARE: 0.55, WAGE_POW: 0.82, MANAGER: 0.6,
  // Running the club: a share of what its ground would take sold out all season, and a share of everything it takes in.
  GROUND: 0.12, OPS: 0.15,
  // A club is followed in every city of its nation, less the further away: its weight reaches a city as
  // weight x e^(-km / REACH_KM), whole at home, half a hundred kilometres off. How much of a city follows football: from
  // FOLLOW_MIN of it, toward FOLLOW_MAX as the weights reaching it add up (1 - e^(-weights / FOLLOW_W)). Those people
  // are split between the clubs by the weights that reach them.
  REACH_KM: 150, RADIUS_KM: 6371, FOLLOW_MIN: 0.05, FOLLOW_MAX: 0.35, FOLLOW_W: 3,
  SPLIT_TIER: [1, 0.45, 0.2, 0.1], HONOUR_POW: 0.5, RECENT_LO: 0.7, RECENT_HI: 1.3,
  HONOUR: { title: 1, cup: 0.5, cwc: 2, cws: 0.75, season: 0.05 },
  // Deals.
  BAND: [0.5, 2], PICK_FIRST: 12e6, PICK_LAST: 3e6,
};
const tierOf = (l) => Math.max(1, l?.tier || 1);
const byTier = (a, l) => a[Math.min(a.length, tierOf(l)) - 1];

// ── THE RECORDS ──────────────────────────────────────────────────────────────────────────────────────────────────────
export function world() {
  const players = load("players.json"), teams = load("teams.json"), leagues = load("leagues.json"), managers = load("managers.json");
  const national = (t) => t.file === "AVIUM" || t.file === "ARTERRA";
  const natW = new Map(teams.filter(national).map(t => [t.code, t.file === "ARTERRA" ? "arterra" : "avium"]));
  const lgOf = new Map(); for (const l of leagues) { lgOf.set(l.name, l); for (const f of l.formerly || []) lgOf.set(f, l); }
  const clubs = teams.filter(t => !national(t) && natW.get(t.nation) !== "arterra" && !lgOf.get(t.group)?.college);
  const slots = new Map(readFileSync(join(ROOT, "src/presets/Slots.tsv"), "utf8").split(/\r?\n/).slice(1).filter(Boolean)
    .map(r => r.split("\t")).map(c => [c[0].replace(/^'/, ""), c.slice(3, 14)]));
  const ctx = valueContext(teams, (f) => slots.get(f) || slots.get("4-3-3"), idOf);
  const trends = trendsOf(readFileSync(join(ROOT, "public/avium/pstats/changelog.tsv"), "utf8").split(/\r?\n/).slice(1).filter(Boolean)
    .map(r => r.split("\t")).map(c => ({ season: c[0], player: c[2], old: c[5], neu: c[6] })));
  const pBy = new Map(players.map(p => [p.id, p])), mBy = new Map(managers.map(m => [m.id, m]));
  // The Avium Map's cities: population and income a head.
  const cityTsv = join(ROOT, "../avium-atlas/src/data/cities.tsv");
  const cities = new Map(), market = new Map();
  for (const r of readFileSync(cityTsv, "utf8").split(/\r?\n/).slice(1).filter(Boolean).map(x => x.split("\t"))) {
    const c = { name: r[0].trim(), pop: num(r[2]), grdp: num(r[3]), pc: num(r[4]), code: (r[7] || "").trim() };
    cities.set(c.name.toLowerCase(), c); market.set(c.code, (market.get(c.code) || 0) + c.grdp);
  }
  // Where each city is (the map's coordinates: latitude and longitude).
  for (const r of readFileSync(join(ROOT, "../avium-atlas/src/data/coordinates.tsv"), "utf8").split(/\r?\n/).slice(1).filter(Boolean).map(x => x.split("\t"))) {
    const c = r[0] === "city" ? cities.get(r[1].trim().toLowerCase()) : null; if (c) { c.lat = +r[6]; c.lon = +r[7]; }
  }
  return { players, teams, leagues, managers, clubs, lgOf, ctx, trends, pBy, mBy, cities, market, national };
}

// ── THE ARCHIVE ──────────────────────────────────────────────────────────────────────────────────────────────────────
// Every league season's final table and every cup's rounds, by the clubs' names as the records have them.
const CUPS = { stsc: "NCH", kc: "KAR", jym: "VAR" }, WORLD_CUPS = { cwc: "cwc", cws: "cws" };
const bare = (s) => s.replace(/\*\*/g, "").trim();
export function archive(w) {
  const dir = join(ROOT, "public/avium/pstats"), byName = new Map(w.clubs.map(t => [nameKey(t.name), t]));
  const tables = [], cups = [];
  for (const comp of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)) {
    for (const f of readdirSync(join(dir, comp)).filter(x => /^\d{4}\.md$/.test(x))) {
      const year = +f.slice(0, 4), text = readFileSync(join(dir, comp, f), "utf8");
      if (CUPS[comp] || WORLD_CUPS[comp]) {
        const reach = new Map(); let round = null, groups = false;
        for (const line of text.split(/\r?\n/)) {
          const h = line.match(/^###? (.+)$/);
          if (h) { round = /^(Round of \d+|Quarter-finals|Semi-finals|Final)$/.test(h[1].trim()) ? h[1].trim() : null; groups = /^Group /.test(h[1].trim()); continue; }
          if (groups) { const m = line.match(/^\|\s*\d+\s*\|\s*(.+?)\s*\|/); if (m && !reach.has(nameKey(bare(m[1])))) reach.set(nameKey(bare(m[1])), "Group"); }
          if (!round) continue;
          const m = line.match(/^\|\s*(.+?) vs (.+?)\s*\|/); if (!m) continue;
          for (const side of [m[1], m[2]]) reach.set(nameKey(bare(side)), round === "Final" && /^\*\*/.test(side.trim()) ? "Winner" : round);
        }
        cups.push({ comp, year, reach });
        continue;
      }
      const at = text.indexOf("## Final Table"); if (at < 0) continue;
      const rows = [];
      for (const line of text.slice(at).split(/\r?\n/).slice(1)) {
        if (/^## /.test(line)) break;
        const c = line.split("|").map(x => x.trim()); if (!/^\d+$/.test(c[1] || "")) continue;
        rows.push({ pos: +c[1], key: nameKey(bare(c[2])), name: bare(c[2]), p: +c[3], pts: +c[10] });
      }
      if (!rows.length) continue;
      // Whose season it is: the league most of its clubs play in now.
      const votes = new Map(); for (const r of rows) { const t = byName.get(r.key); if (t) votes.set(t.group, (votes.get(t.group) || 0) + 1); }
      const league = [...votes].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
      tables.push({ comp, year, league: league && w.lgOf.get(league) ? w.lgOf.get(league).name : league, rows });
    }
  }
  return { tables, cups };
}

// ── A SEASON'S ACCOUNTS ──────────────────────────────────────────────────────────────────────────────────────────────
export const wageWeight = (peak) => Math.pow(Math.max(peak, 1) / 1e6, F.WAGE_POW);
const round = (v) => Math.round(v / 1000) * 1000;

export function books(w = world(), arc = archive(w)) {
  const { clubs, lgOf, ctx, trends, pBy, mBy, cities, market } = w;
  const lg = (t) => lgOf.get(t.group) || { name: t.group, tier: 1, nation: t.nation };
  const cityOf = (t) => cities.get(String(t.location || "").replace(/\s*\([\d,]+\)\s*$/, "").trim().toLowerCase()) || null;
  const capOf = (t) => num((String(t.stadium || "").match(/\(([\d,]+)\)\s*$/) || [])[1]) || null;
  // Each league: its clubs, their average rating, its nation's market, its pull.
  const byLeague = new Map(); for (const t of clubs) (byLeague.get(lg(t).name) || byLeague.set(lg(t).name, []).get(lg(t).name)).push(t);
  const markets = [...new Set(clubs.map(t => t.nation))].map(n => market.get(n) || 0).filter(Boolean).sort((a, b) => a - b);
  const marketRef = markets[markets.length >> 1], pcs = [...cities.values()].map(c => c.pc).filter(Boolean).sort((a, b) => a - b), pcRef = pcs[pcs.length >> 1];
  const L = new Map();
  for (const [name, list] of byLeague) {
    const l = lgOf.get(name) || { name, tier: 1 }, q = list.reduce((a, t) => a + +t.ovr, 0) / list.length, m = market.get(list[0].nation) || marketRef;
    const pull = byTier(F.TIER, l) * Math.pow(2, (q - F.QUAL_AT) / F.QUAL_STEP) * Math.pow(m / marketRef, F.MARKET_POW);
    L.set(name, { name, tier: tierOf(l), nation: list[0].nation, clubs: list.length, quality: q, market: m, pull, pot: F.POT * pull * list.length / 20 });
  }
  // Each league's seasons on file, newest first, and every club's place in each.
  const seasons = new Map(); for (const s of arc.tables) if (s.league) (seasons.get(s.league) || seasons.set(s.league, []).get(s.league)).push(s);
  for (const a of seasons.values()) a.sort((x, y) => y.year - x.year);
  const placesOf = (t) => arc.tables.filter(s => s.rows.some(r => r.key === nameKey(t.name))).sort((a, b) => b.year - a.year)
    .map(s => ({ year: s.year, league: s.league, tier: tierOf(lgOf.get(s.league)), n: s.rows.length, ...s.rows.find(r => r.key === nameKey(t.name)) }));
  // Honours and history, and the last three finishes, for the split of a city.
  const fame = new Map();
  for (const t of clubs) {
    const k = nameKey(t.name), pl = placesOf(t);
    const titles = pl.filter(p => p.tier === 1 && p.pos === 1).length, top = pl.filter(p => p.tier === 1).length;
    const won = (set) => arc.cups.filter(c => set(c.comp) && c.reach.get(k) === "Winner").length;
    const cup = won(c => !!CUPS[c]), cwc = won(c => c === "cwc"), cws = won(c => c === "cws");
    const honours = titles * F.HONOUR.title + cup * F.HONOUR.cup + cwc * F.HONOUR.cwc + cws * F.HONOUR.cws + top * F.HONOUR.season;
    const last = pl.slice(0, 3), wts = [3, 2, 1];
    const recent = last.length ? last.reduce((a, p, i) => a + wts[i] * (p.n > 1 ? 1 - (p.pos - 1) / (p.n - 1) : 0.5) * byTier(F.SPLIT_TIER, { tier: p.tier }) / byTier(F.SPLIT_TIER, lg(t)), 0) / last.reduce((a, _, i) => a + wts[i], 0) : 0.5;
    const weight = byTier(F.SPLIT_TIER, lg(t)) * Math.pow(1 + honours, F.HONOUR_POW) * (F.RECENT_LO + (F.RECENT_HI - F.RECENT_LO) * clamp(recent, 0, 1));
    fame.set(t.id, { titles, cup, cwc, cws, top, honours, recent, weight, places: pl });
  }
  const inCity = new Map(); for (const t of clubs) { const c = cityOf(t); if (c) (inCity.get(c.name) || inCity.set(c.name, []).get(c.name)).push(t); }

  // THE FOLLOWING, city by city: every club of the nation reaches every city of it, and each city's followers are split.
  const rad = (x) => x * Math.PI / 180;
  const km = (a, b) => { const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2;
    return 2 * F.RADIUS_KM * Math.asin(Math.sqrt(h)); };
  const fans = new Map(clubs.map(t => [t.id, { total: 0, home: 0, homeShare: 1, follow: F.FOLLOW_MIN, where: [] }]));
  const byNation = new Map(); for (const t of clubs) { const c = cityOf(t); if (c && c.lat != null) (byNation.get(c.code) || byNation.set(c.code, []).get(c.code)).push(t); }
  for (const [code, list] of byNation) for (const j of cities.values()) {
    if (j.code !== code || j.lat == null || !j.pop) continue;
    const reach = list.map(t => { const d = km(cityOf(t), j); return fame.get(t.id).weight * Math.exp(-d / F.REACH_KM); }), sum = reach.reduce((a, x) => a + x, 0);
    const follow = F.FOLLOW_MIN + (F.FOLLOW_MAX - F.FOLLOW_MIN) * (1 - Math.exp(-sum / F.FOLLOW_W));
    list.forEach((t, i) => { const f = fans.get(t.id), n = j.pop * follow * reach[i] / sum, home = cityOf(t) === j;
      f.total += n; if (home) { f.home = n; f.homeShare = reach[i] / sum; f.follow = follow; }
      f.where.push({ city: j.name, n: Math.round(n), share: reach[i] / sum, km: Math.round(km(cityOf(t), j)) }); });
  }
  for (const f of fans.values()) f.where = f.where.sort((a, b) => b.n - a.n).slice(0, 10);

  const out = [];
  for (const t of clubs) {
    const l = L.get(lg(t).name), city = cityOf(t), f = fame.get(t.id), mates = city ? inCity.get(city.name) : [t];
    const fan = fans.get(t.id), share = fan.homeShare, follow = fan.follow;
    const following = fan.total || (city?.pop || 20000) * F.FOLLOW_MIN, wealth = (city?.pc || pcRef) / pcRef;
    // The season: the league's newest on file with this club in it, else a standard year at the place its rating gives it.
    const rank = [...byLeague.get(l.name)].sort((a, b) => +b.ovr - +a.ovr).findIndex(x => x.id === t.id) + 1;
    const filed = (seasons.get(l.name) || []).find(s => s.rows.some(r => r.key === nameKey(t.name))) || null;
    const row = filed?.rows.find(r => r.key === nameKey(t.name)), n = filed ? filed.rows.length : l.clubs;
    const place = row ? row.pos : rank, played = row ? row.p : 2 * (n - 1), year = filed ? filed.year : null;
    const form = 1 + F.FORM_SWING * clamp((rank - place) / Math.max(1, n - 1) * 2, -1, 1);
    const cap0 = capOf(t), demand = F.CROWD_K * Math.pow(following, F.CROWD_POW) * byTier(F.CROWD_TIER, l) * Math.pow(l.pull, 0.15) * form;
    const cap = cap0 || Math.round(demand / 500) * 500 || 500, crowd = Math.min(cap, demand), ticket = F.TICKET * Math.pow(wealth, F.WEALTH_POW) * byTier(F.TICKET_TIER, l);
    // Cups that season: the domestic cup's pot follows the nation's top league.
    const k = nameKey(t.name), runs = [];
    const top = [...L.values()].filter(x => x.nation === t.nation).sort((a, b) => a.tier - b.tier || b.pull - a.pull)[0];
    let prizeCup = 0, cupHome = 0;
    for (const c of arc.cups.filter(c => c.year === year && c.reach.has(k))) {
      const r = c.reach.get(k), ko = Object.keys(F.CUP_ROUNDS), i = ko.indexOf(r);
      if (CUPS[c.comp]) { const pay = F.CUP_POT * top.pull * ko.slice(0, i + 1).reduce((a, x) => a + F.CUP_ROUNDS[x], 0); prizeCup += pay; cupHome += (Math.min(i, 5) + 1) / 2; runs.push({ comp: c.comp, reach: r, pay }); }
      else { const pay = F.CWC[r] * (c.comp === "cws" ? F.CWS_SHARE : 1); prizeCup += pay; cupHome += 3 + Math.max(0, Object.keys(F.CWC).indexOf(r) - (r === "Winner" ? 1 : 0)) * (r === "Group" ? 0 : 1); runs.push({ comp: c.comp, reach: r, pay }); }
    }
    const home = played / 2, gate = (home + cupHome) * crowd * ticket;
    const tv = l.pot * F.POT_EQUAL / n, wsum = n * (n + 1) / 2, prizeLeague = l.pot * (1 - F.POT_EQUAL) * (n - place + 1) / wsum;
    const commercial = F.COMM * Math.pow(following, F.COMM_POW) * Math.pow(wealth, F.COMM_WEALTH) * Math.pow(l.pull, F.COMM_PULL);
    const income = gate + tv + prizeLeague + prizeCup + commercial;
    // Every man in the squad with his weight in the league's wages, and the manager's.
    const men = t.squad.map(idOf).filter(Boolean).map(id => pBy.get(id)).filter(Boolean).map(p => {
      const inp = valueInputs(p, ctx, trends), peak = valueOf({ ovr: inp.ovr, pos: inp.pos, age: null, trend: 0, leagueMean: 80 });
      return { id: p.id, name: p.name, nat: p.nat, pos: inp.pos, ovr: p.ovr, age: inp.age, value: valueOf(inp), w: wageWeight(peak) };
    });
    const mgr = mBy.get(idOf(t.manager)), mgrW = mgr ? F.MANAGER * wageWeight(valueBase(mgr.ovr)) : 0;
    const ground = F.GROUND * cap * home * ticket, ops = F.OPS * income;
    out.push({ mgrW, _mgr: mgr, id: t.id, code: t.code, name: t.name.trim(), nation: t.nation, league: l.name, tier: l.tier, city: city?.name || t.location, cityPop: city?.pop || null,
      wealth, share, follow, following: Math.round(following), home: Math.round(fan.home), where: fan.where, mates: mates.length, capacity: cap, capEst: !cap0, crowd: Math.round(crowd), fill: crowd / cap, ticket,
      year, place, of: n, rank, form, runs, fame: f,
      lines: { gate: round(gate), tv: round(tv), prizeLeague: round(prizeLeague), prizeCup: round(prizeCup), commercial: round(commercial),
               wages: 0, staff: 0, ground: round(ground), ops: round(ops) },
      income: round(income), value: men.reduce((a, m) => a + (m.value || 0), 0), ovr: +t.ovr, men });
  }
  // What each league pays: its clubs' income, a share of it, over its men's weights.
  for (const l of L.values()) {
    const cs = out.filter(c => c.league === l.name), inc = cs.reduce((a, c) => a + c.income, 0), wsum = cs.reduce((a, c) => a + c.men.reduce((x, m) => x + m.w, 0), 0);
    l.income = inc; l.scale = wsum ? F.WAGE_SHARE * inc / wsum : 0;       // dollars a year for a weight of 1 (a man worth $1M at his peak)
    for (const c of cs) {
      for (const m of c.men) m.wage = round(m.w * l.scale);
      c.lines.wages = c.men.reduce((a, m) => a + m.wage, 0); c.lines.staff = round(c.mgrW * l.scale);
      c.manager = c._mgr ? { id: c._mgr.id, name: c._mgr.name, ovr: c._mgr.ovr, wage: c.lines.staff } : null; delete c._mgr; delete c.mgrW;
      c.costs = c.lines.wages + c.lines.staff + c.lines.ground + c.lines.ops; c.result = c.income - c.costs;
    }
  }
  return { clubs: out, leagues: [...L.values()], pcRef, marketRef };
}

// ── THE REPORT ───────────────────────────────────────────────────────────────────────────────────────────────────────
const M = (v) => (v < 0 ? "-" : "") + "$" + (Math.abs(v) >= 1e9 ? (Math.abs(v) / 1e9).toFixed(2) + "B" : Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(1) + "M" : Math.round(Math.abs(v) / 1e3) + "K");
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const B = books(), [cmd, ...args] = process.argv.slice(2);
  const sum = (a, f) => a.reduce((x, c) => x + f(c), 0);
  if (cmd === "json") { writeFileSync(join(HERE, "books.json"), JSON.stringify(B)); console.log("books.json", B.clubs.length, "clubs"); }
  else if (cmd === "club") for (const code of args) {
    const c = B.clubs.find(x => x.code === code); if (!c) { console.log("no club", code); continue; }
    console.log(`\n${c.name} (${c.league}, ${c.year || "standard year"}, ${c.place} of ${c.of}, rated ${c.rank})  ${c.city} ${c.cityPop?.toLocaleString()} follow ${(c.follow * 100).toFixed(0)}%, home ${c.home.toLocaleString()} (${(c.share * 100).toFixed(0)}% of ${c.mates}), in all ${c.following.toLocaleString()}`);
    console.log(`  ground ${c.capacity.toLocaleString()}${c.capEst ? " (est.)" : ""}, crowd ${c.crowd.toLocaleString()} (${(c.fill * 100).toFixed(0)}%), ticket $${c.ticket.toFixed(0)}, honours ${c.fame.honours.toFixed(1)}, cups ${c.runs.map(r => r.comp + " " + r.reach).join(", ") || "none"}`);
    for (const [k, v] of Object.entries(c.lines)) console.log("  " + pad(k, 14) + lpad(M(v), 10));
    console.log(`  income ${M(c.income)}  costs ${M(c.costs)}  result ${M(c.result)}  wages ${(100 * c.lines.wages / c.income).toFixed(0)}% of income  squad value ${M(c.value)}`);
  } else {
    const inc = sum(B.clubs, c => c.income);
    console.log(`${B.clubs.length} clubs: income ${M(inc)}, wages ${(100 * sum(B.clubs, c => c.lines.wages) / inc).toFixed(0)}%, staff ${(100 * sum(B.clubs, c => c.lines.staff) / inc).toFixed(1)}%, ground+ops ${(100 * sum(B.clubs, c => c.lines.ground + c.lines.ops) / inc).toFixed(0)}%, result ${(100 * sum(B.clubs, c => c.result) / inc).toFixed(0)}%; in the red ${B.clubs.filter(c => c.result < 0).length}`);
    console.log(`mix: gate ${(100 * sum(B.clubs, c => c.lines.gate) / inc).toFixed(0)}% tv ${(100 * sum(B.clubs, c => c.lines.tv) / inc).toFixed(0)}% prize ${(100 * sum(B.clubs, c => c.lines.prizeLeague + c.lines.prizeCup) / inc).toFixed(0)}% commercial ${(100 * sum(B.clubs, c => c.lines.commercial) / inc).toFixed(0)}%\n`);
    console.log(pad("league", 34) + "t  n   qual   pull     pot    income/club  wages%  result/club  red  fill  value/club");
    for (const l of B.leagues.sort((a, b) => b.pull - a.pull)) {
      const cs = B.clubs.filter(c => c.league === l.name), i = sum(cs, c => c.income);
      console.log(pad(l.name, 34) + l.tier + lpad(l.clubs, 4) + lpad(l.quality.toFixed(1), 7) + lpad(l.pull.toFixed(2), 7) + lpad(M(l.pot), 9) + lpad(M(i / cs.length), 12) + lpad((100 * sum(cs, c => c.lines.wages) / i).toFixed(0), 8) + lpad(M(sum(cs, c => c.result) / cs.length), 12) + lpad(cs.filter(c => c.result < 0).length, 6) + lpad((100 * sum(cs, c => c.fill) / cs.length).toFixed(0), 6) + lpad(M(sum(cs, c => c.value) / cs.length), 11));
    }
    const show = (c) => `${pad(c.code, 5)}${pad(c.name, 28)}${pad(c.league.slice(0, 22), 23)}${lpad(c.place + "/" + c.of, 6)} ${lpad(c.crowd.toLocaleString(), 8)}/${pad(c.capacity.toLocaleString(), 8)} inc ${lpad(M(c.income), 9)} wag ${lpad(M(c.lines.wages), 9)} res ${lpad(M(c.result), 9)}  val ${lpad(M(c.value), 8)}`;
    const s = [...B.clubs].sort((a, b) => b.income - a.income);
    console.log("\nrichest"); s.slice(0, 25).forEach(c => console.log(show(c)));
    console.log("\nworst results"); [...B.clubs].sort((a, b) => a.result - b.result).slice(0, 15).forEach(c => console.log(show(c)));
    console.log("\nbest results"); [...B.clubs].sort((a, b) => b.result - a.result).slice(0, 10).forEach(c => console.log(show(c)));
  }
}
