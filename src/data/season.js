// A SEASON: a nation's divisions and the cup they enter, played together (DESIGN.md "Seasons"; the user, 26 November
// 2026: "simming the league and cup simultaneously, since they take place simultaneously ... some cups have more than
// one division's clubs in them ... injuries and whatever will carry over between league & cup games").
//
// A season is one tournament: each division is a group with its own table, the cup is its knockout, and one record of
// every man's bans, injuries and tiredness serves them all. What is here is everything about it that needs no screen:
// which clubs make which division, the calendar of numbered matchdays, who sits the cup's first round out, and each
// competition's own figures read back out of the results.
//
// THE CALENDAR is numbered matchdays, no dates (the user: "numbered matchdays, since each nation could have different
// scheduling"). A matchday is a league day (every division with a round that day plays it) or a cup date, never both,
// and the cup's dates are set aside for every club before a ball is kicked, so nothing ever clashes. A division with
// fewer rounds than the longest sits league days out, spread evenly, and every division finishes on the same day. The
// cup's dates are spread evenly through the league's and its final comes after the last league round.

const mean = (ts) => ts.reduce((a, t) => a + (+t.skill || 0), 0) / Math.max(1, ts.length);

// The clubs picked, split into divisions by the league each is in, the highest division first. `leagueOf` names a
// club's league; `recs` is the league records (src/data/leagues.json), which give the tier, the cup and how many go up
// and down. A league with no record (or a tier of 0) goes after the ones that have one, the stronger first.
export function seasonDivisions(teams, leagueOf, recs) {
  const rec = new Map((recs || []).map(l => [l.name, l])), by = new Map();
  for (const t of teams || []) { const k = leagueOf(t) || "Clubs"; if (!by.has(k)) by.set(k, []); by.get(k).push(t); }
  const tierOf = (name) => { const t = rec.get(name)?.tier; return t > 0 ? t : 99; };
  // A LEAGUE OF CONFERENCES (the Antiqan Premier League, the user, 28 November 2026: "two conferences -> conference
  // championship ... structure it like the ANCC") is played as its conferences, a division each at the league's tier, its
  // own cup laid over the league's. `league` names the league they make up. A club in no conference (`t.rkey` is its
  // record) plays in the first. The league's CWC and CWS places are shared out evenly ("should be split between Antiqa
  // and Hanan equally, same with Oriens and stuff", 4 December 2026), and a place that does not divide (`odd`) goes to the
  // conference whose leader has the better record ("Higher placed"; App.tsx, zonesOf).
  const split = (name, ts) => { const r = rec.get(name);
    if (!r?.conferences?.length) return [{ name, teams: ts, rec: r || null, tier: tierOf(name) }];
    const nC = r.conferences.length, KS = ["cwc", "cws", "cwcq", "cwsq"];
    const share = Object.fromEntries(KS.map(k => [k, Math.floor((+r[k] || 0) / nC)])), odd = Object.fromEntries(KS.map(k => [k, (+r[k] || 0) % nC]).filter(([, v]) => v));
    const confs = r.conferences.map(c => ({ name: c.name, teams: [], rec: { ...r, ...c, ...share, odd: Object.keys(odd).length ? odd : null, cup: r.cup, confCup: c.cup || null, clubs: undefined, conferences: undefined, league: r.name }, tier: tierOf(name), league: r.name }));
    for (const t of ts) (confs.find(c => r.conferences[confs.indexOf(c)].clubs?.includes(t.rkey)) || confs[0]).teams.push(t);
    return confs.filter(c => c.teams.length); };
  return [...by].flatMap(([name, ts]) => split(name, ts))
    .sort((a, b) => a.tier - b.tier || (a.league && a.league === b.league ? 0 : mean(b.teams) - mean(a.teams)) || (a.league && a.league === b.league ? 0 : a.name.localeCompare(b.name)));
}

// The cup most of these divisions enter, by their records; "" when none of them names one.
export function seasonCupName(divs) {
  const n = new Map();
  for (const d of divs || []) if (d.rec?.cup) n.set(d.rec.cup, (n.get(d.rec.cup) || 0) + d.teams.length);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}

// A division's places worth marking, off its league's record (src/data/leagues.js), from the top: the Club World Cup's
// places, CWC Qualifying's, the Club World Shield's and CWS Qualifying's after them (test/coeff.mjs, QUALIFYING), or who goes up and the promotion playoff's places after them; then who
// goes down. No zone for the champions (the user, 26 November 2026: "It's self-explanatory"). `f` is { cwc, cws, up,
// playoff, down, cwcq, cwsq } and `colors` the colour of each by the same names. Editable afterwards on the season's Rules page.
export function seasonZones(f, colors) {
  const n = (v) => Math.max(0, Math.round(+v || 0)), z = [];
  const run = (k, label) => { const c = n(f?.[k]); if (!c) return; const from = (z.at(-1)?.to || 0) + 1;
    z.push({ anchor: "top", from, to: from + c - 1, label, color: colors[k], type: "cosmetic" }); };
  run("cwc", "Club World Cup"); run("cwcq", "CWC Qualifying"); run("cws", "Club World Shield"); run("cwsq", "CWS Qualifying"); run("up", "Promotion"); run("playoff", "Promotion Playoff");
  if (n(f?.down)) z.push({ anchor: "bottom", from: 1, to: n(f.down), label: "Relegation", color: colors.down, type: "cosmetic" });
  // The places above the drop that meet the division below's playoff places (relPlayoff, POSTSEASON below).
  if (n(f?.relPlayoff)) z.push({ anchor: "bottom", from: n(f?.down) + 1, to: n(f?.down) + n(f.relPlayoff), label: "Relegation Playoff", color: colors.relPlayoff || colors.playoff, type: "cosmetic" });
  return z;
}

// ── THE POSTSEASON (the user, 28 November 2026: "for Nichirian and Varahmehri postseasons: 1. Add relegation playoff
// between second last in Melli and 2nd in Balande 2. Add promotion playoffs for 3-10th NL2 teams"; played by the Season
// sim after the last league round; the relegation playoff over two legs). Off the league records, each owned by one
// division (its index), played once every division it draws on has finished:
//   promotion playoff: a division's `playoff` places after its `up`, best against worst in a fixed bracket (3v10, 4v9,
//     5v8, 6v7), one leg at the higher place, its winner up. Not when the division above plays a relegation playoff:
//     then those places go to that (NL2 1936 as filed).
//   relegation playoff: a division's `relPlayoff` places above the drop against the next division down's playoff places,
//     over `relPlayoffLegs` legs (one or two), the lower division's side at home first.
//   conference final: a league of conferences (`final` names it) has its conference winners meet once, the better
//     record at home.
//   the Corona (the Superliga Coronarum, 2 December 2026, "make it novel and interesting"; the user chose "Corona Eight"):
//     a league of two conferences with `corona` places each sends its top `corona` into one knockout across the
//     conferences, each conference's first against the other's last place in it (E4 v W1, W3 v E2, W4 v E1, E3 v W2, so
//     the two winners can meet only in the final), every round over two legs with the higher seed at home second, and
//     a one-match final.
// A spec is plain data and goes in the save with the division (g.post); the bracket is drawn from the final tables. ──
export function postSpecs(divs) {
  const out = (divs || []).map(() => null), n = (v) => Math.max(0, Math.round(+v || 0));
  (divs || []).forEach((d, i) => {
    const r = d.rec || {}, below = divs.findIndex((x, j) => j > i && x.tier > d.tier && !x.league), above = divs.findIndex(x => x.tier < d.tier && !x.league);
    if (n(r.relPlayoff) && below >= 0 && n(divs[below].rec?.playoff)) out[i] = { kind: "rel", gi: i, name: "Relegation Playoff", k: Math.min(n(r.relPlayoff), n(divs[below].rec.playoff)), down: n(r.down), lower: below, lowerUp: n(divs[below].rec.up), legs: n(r.relPlayoffLegs) === 2 ? 2 : 1 };
    else if (n(r.playoff) >= 2 && !d.league && !(above >= 0 && n(divs[above].rec?.relPlayoff))) out[i] = { kind: "promo", gi: i, name: "Promotion Playoff", from: n(r.up), n: n(r.playoff), legs: n(r.playoffLegs) === 2 ? 2 : 1 };
  });
  const leagues = [...new Set((divs || []).filter(d => d.league).map(d => d.league))];
  for (const L of leagues) { const gs = divs.map((d, i) => (d.league === L ? i : -1)).filter(i => i >= 0);
    const c = n(divs[gs[0]].rec?.corona);
    if (gs.length === 2 && c >= 2 && (c & (c - 1)) === 0) out[gs[0]] = { kind: "final", gi: gs[0], name: divs[gs[0]].rec?.final || "Corona", groups: gs, legs: 2, corona: c, k: 2 * c - 1 };
    else if (gs.length >= 2 && divs[gs[0]].rec?.final !== null) out[gs[0]] = { kind: "final", gi: gs[0], name: divs[gs[0]].rec?.final || "Conference Final", groups: gs, legs: 1 }; }
  return out;
}
const ROUND_NAMES = { 1: "Final", 2: "Semi-finals", 4: "Quarter-finals", 8: "Round of 16" };
// The bracket of a spec off the final tables: `groups` the season's divisions, each with its standings in order and its
// teams. Its rounds and ties as a knockout holds them ({ name, matches: [{ home, away, result }] }), or null while a table
// it draws on is unfinished or short.
export function postBuild(spec, groups) {
  const tbl = (gi) => { const g = groups[gi]; if (!g) return null;
    const done = (g.schedule || []).every(rd => rd.every(m => !m || m.bye || !m.home || !m.away || !!m.result));
    if (!done) return null;
    const by = new Map((g.teams || []).map(t => [t.name, t]));
    return (g.standings || []).map(r => by.get(r.name)).filter(Boolean); };
  const tie = (home, away) => ({ home, away, result: null });
  const rounds = (first) => { const out = [{ name: ROUND_NAMES[first.length] || "Round 1", matches: first }];
    for (let k = first.length / 2; k >= 1; k /= 2) out.push({ name: ROUND_NAMES[k] || "Round", matches: Array.from({ length: k }, () => tie(null, null)) });
    return out; };
  if (spec.kind === "promo") { const t = tbl(spec.gi);
    if (!t) return null; const seeds = t.slice(spec.from, spec.from + spec.n); if (seeds.length < 2) return null;
    let m = 1; while (m * 2 <= seeds.length) m *= 2; const s = seeds.slice(0, m);
    return rounds(Array.from({ length: m / 2 }, (_, i) => tie(s[i], s[m - 1 - i]))); }
  if (spec.kind === "rel") { const up = tbl(spec.gi), lo = tbl(spec.lower); if (!up || !lo) return null;
    const top = up.slice(up.length - spec.down - spec.k, up.length - spec.down), bot = lo.slice(spec.lowerUp, spec.lowerUp + spec.k);
    if (!top.length || top.length !== bot.length) return null;
    return [{ name: "Final", matches: top.map((t, i) => tie(bot[bot.length - 1 - i], t)) }]; }
  if (spec.kind === "final" && spec.corona) {
    const [a, b] = spec.groups.map(tbl), c = spec.corona; if (!a || !b || a.length < c || b.length < c) return null;
    // Seeds across: a's 1st v b's last, b's 2nd v a's next-to-last, and the same mirrored, so that 1 v 1 is only a final.
    // The lower seed is named first and so plays at home first; the higher seed has the second leg at home.
    const first = []; for (let i = 0; i < c / 2; i++) first.push(tie(i % 2 ? a[c - 1 - i] : b[c - 1 - i], i % 2 ? b[i] : a[i]));
    for (let i = 0; i < c / 2; i++) first.push(tie(i % 2 ? b[c - 1 - i] : a[c - 1 - i], i % 2 ? a[i] : b[i]));
    const rs = rounds(first); rs.forEach((r, i) => { r.legs = i === rs.length - 1 ? 1 : 2; });
    return rs; }
  if (spec.kind === "final") { const w = spec.groups.map(gi => { const t = tbl(gi); return t ? { t: t[0], row: groups[gi].standings[0] } : null; });
    if (w.some(x => !x?.t)) return null;
    w.sort((a, b) => (b.row.pts - a.row.pts) || ((b.row.gf - b.row.ga) - (a.row.gf - a.row.ga)) || (b.row.gf - a.row.gf));
    return [{ name: "Final", matches: [tie(w[0].t, w[1].t)] }]; }
  return null;
}

// The cup's dates in order, off its bracket: a date a round, two for a round over two legs, the third-place match on
// the final's date. Each is { ri, leg, fin, tp }: leg 0 a tie settled on the day, 1 and 2 the legs.
export function cupDates(nRounds, twoLegs, finalOneLeg, thirdPlace) {
  const out = [];
  for (let ri = 0; ri < nRounds; ri++) {
    const fin = ri === nRounds - 1, two = twoLegs && !(fin && finalOneLeg);
    if (two) out.push({ ri, leg: 1, fin }, { ri, leg: 2, fin }); else out.push({ ri, leg: 0, fin });
    if (fin && thirdPlace) out[out.length - (two ? 2 : 1)].tp = true;
  }
  return out;
}

// The calendar: `divRounds` is the rounds each division plays, `cup` the cup's dates (cupDates). Each matchday is
// { k: "l", r: [the round each division plays that day, -1 for a division sitting it out] } or { k: "c", ...date }.
export function seasonCalendar(divRounds, cup) {
  const L = Math.max(0, ...divRounds), dates = cup || [];
  const dayOf = divRounds.map(R => Array.from({ length: R }, (_, r) => (R <= 1 || R === L ? r : Math.round(r * (L - 1) / (R - 1)))));
  const early = dates.filter(d => !d.fin), late = dates.filter(d => d.fin);
  // The league days a cup date comes after: the earlier rounds spread evenly, never before the first league day.
  const after = early.map((_, i) => Math.min(Math.max(1, L - 1), Math.max(1, Math.round((i + 1) * L / (early.length + 1)))));
  const out = [];
  for (let d = 0; d < L; d++) {
    out.push({ k: "l", r: divRounds.map((_, di) => dayOf[di].indexOf(d)) });
    early.forEach((c, i) => { if (after[i] === d + 1 && d + 1 < L) out.push({ k: "c", ...c }); });
  }
  // A league of one day, or none: every cup date follows it.
  early.forEach((c, i) => { if (after[i] >= L) out.push({ k: "c", ...c }); });
  late.forEach(c => out.push({ k: "c", ...c }));
  return out;
}

// A cup tie is played once it has its result; one whose sides are not known yet (the round before still to play, or the
// draw still to make) is still to come, never played. Only a bye stands without one.
const tiePlayed = (m, leg1) => !m || !!m.bye || (!!m.home && !!m.away && !!m.result && (leg1 || !m.result.partial));
// Is a matchday played out? A cup date's first leg is played once its ties have a first leg.
export function matchdayDone(md, groups, ko) {
  if (!md) return true;
  if (md.k === "l") return md.r.every((ri, gi) => ri < 0 || (groups[gi]?.schedule[ri] || []).every(m => !m || m.bye || !m.home || !m.away || !!m.result));
  const ms = ko?.rounds?.[md.ri]?.matches || [];
  const ties = ms.every(m => tiePlayed(m, md.leg === 1));
  return ties && (!md.tp || !ko?.thirdPlace || tiePlayed(ko.thirdPlace, false));
}
// The matchday being played: the first not played out, or the calendar's length when the season is over.
export function matchdayNow(cal, groups, ko) {
  for (let i = 0; i < (cal || []).length; i++) if (!matchdayDone(cal[i], groups, ko)) return i;
  return (cal || []).length;
}
// WHAT A MATCHDAY IS CALLED (the user, 26 November 2026: cup rounds "shouldn't count as numbered matchdays (tho function
// as ones)"). League days are numbered among themselves; a cup date between them goes by its round.
export const leagueDayOf = (cal, i) => { let n = 0; for (let j = 0; j <= i && j < (cal || []).length; j++) if (cal[j].k === "l") n++; return n; };
export const leagueDays = (cal) => (cal || []).filter(m => m.k === "l").length;
export function matchdayLabel(cal, i, ko, cupName) {
  const md = cal?.[i]; if (!md) return "";
  if (md.k === "l") return "Matchday " + leagueDayOf(cal, i);
  const rd = ko?.rounds?.[md.ri]?.name || "Cup";
  return `${cupName || "Cup"}, ${rd}${md.leg ? ", Leg " + md.leg : ""}`;
}
// The next opponents a club meets from matchday `from` on, league or cup, nearest first: what its manager weighs when
// he decides whom to rest. A cup tie counts once its two sides are known.
export function seasonHorizon(cal, from, groups, ko, name, k = 3) {
  const out = [];
  let gi = -1;
  (groups || []).forEach((g, i) => { if (gi < 0 && (g.teams || []).some(t => t.name === name)) gi = i; });
  for (let i = from; i < (cal || []).length && out.length < k; i++) {
    const md = cal[i];
    let m = null;
    if (md.k === "l") { const ri = gi >= 0 ? md.r[gi] : -1; if (ri >= 0) m = (groups[gi].schedule[ri] || []).find(x => x && (x.home?.name === name || x.away?.name === name)); }
    else m = (ko?.rounds?.[md.ri]?.matches || []).find(x => x && !x.bye && x.home && x.away && (x.home.name === name || x.away.name === name));
    if (!m || m.bye || !m.home || !m.away) continue;
    const opp = m.home.name === name ? m.away : m.home;
    out.push({ skill: opp.skill ?? 65, name: opp.name, cup: md.k === "c" });
  }
  return out;
}

// Who sits the cup's first round out: `order` is the sides best first (the higher division, then the rating). The
// bracket holds the next power of two; the best of the field take the places nobody is drawn against.
export function cupEntry(order) {
  let n2 = 1; while (n2 < order.length) n2 *= 2;
  const nb = n2 - order.length;
  return { n2, byes: order.slice(0, nb), playing: order.slice(nb) };
}

// ── Each competition's own figures. A result keeps what it gave every man (statDiffs), so a competition's table of
// goals, assists and the rest is those added up over its own matches, whatever else he played that season. ──
export const TALLY = ["matches", "subApp", "mins", "goals", "assists", "totalRating", "yellows", "reds", "passOk", "prog", "cc", "defActs", "saves"];
const diffSets = (m) => { const sd = m?.result?.statDiffs; if (!sd) return []; return sd.leg1 ? [sd.leg1.home, sd.leg1.away, sd.leg2?.home, sd.leg2?.away] : [sd.home, sd.away]; };
export function tallyMatches(matches) {
  const sum = {};
  for (const m of matches || []) for (const diffs of diffSets(m)) if (diffs) for (const [k, d] of Object.entries(diffs)) {
    const e = sum[k] || (sum[k] = {});
    for (const f of TALLY) e[f] = (e[f] || 0) + (d[f] || 0);
  }
  return sum;
}
export const koMatches = (ko) => !ko ? [] : [...(ko.rounds || []).flatMap(r => r.matches || []), ...(ko.losers || []).flatMap(r => r.matches || []),
  ko.thirdPlace, ko.grandFinal, ko.reset].filter(Boolean);
export const groupMatches = (g) => (g?.schedule || []).flat().filter(Boolean);
// A competition's players: who each man is off the season's record, his figures off the competition's matches. The
// long injuries go with the league (`long`), which is where the year's lay-offs are read from.
export function compPlayerStats(playerStats, matches, long) {
  const sum = tallyMatches(matches), out = {};
  for (const [k, t] of Object.entries(sum)) {
    const p = playerStats[k]; if (!p) continue;
    const { longSev, longApps, ...who } = p;
    out[k] = { ...who, ...t, ...(long && longSev ? { longSev, longApps } : null) };
  }
  return out;
}
