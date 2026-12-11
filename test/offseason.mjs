// THE OFFSEASON WINDOW (Moukden and Kirin, 11 December 2026: "automate NPC clubs using their money to improve their squad, and
// calling up new players from their youth academy", then "Enhance their negotation and scouting AI ... I want all of the NPCs
// to do their best to spend their money and improve their squad, with youth players filling up the gaps. Like real life. A
// realistic offseason window."; DESIGN.md, The offseason window). Their answers: every club not controlled directly by a
// player (a nation in editors.json `editors`; a club-only grant like Turulia's or Livonia's still counts as NPC); a review page
// before anything goes live; a bid for an editor's man only as an offer in his Requests; "Sonnet plans, rules trade".
//
//   node test/offseason.mjs packets WORK          one brief per NPC club (WORK/packets/<id>.md) and WORK/clubs.json, the list
//                                                  the plans workflow takes (.claude/skills/avium-offseason/plans.workflow.js)
//   node test/offseason.mjs plans WORK JOURNAL    the Sonnet plans out of the workflow's journal.jsonl into WORK/plans.json
//   node test/offseason.mjs run WORK [DECISIONS]  the window: WORK/window.json and WORK/review/rows.json. With DECISIONS (the
//                                                  review page's `decisions` read back), whatever was rejected is barred and
//                                                  the window runs again around it
//   node test/offseason.mjs apply WORK DECISIONS [--dry]   the window into the records, the books, the trades log and the
//                                                  loans; then node test/records.mjs export && node test/records.mjs check
//
// The plans are a club's front office: its aim, how much of its balance it spends, the places it wants, who it sells, keeps
// and lends, and eight academy prospects named from its nation's names today. The rules do the rest: retirements and
// releases, eight rounds of scouting and bidding (every club's scouts read a man's rating with an error that shrinks with
// what it spends on staff, and see further abroad the richer it is), haggling between what the seller asks and what the
// buyer will go to, chains as a club that sold goes after a replacement, free agents, loans, and the academy filling the
// places left. Everything is seeded by the season, so the same plans give the same window.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DIR = mkdtempSync(join(tmpdir(), "offseason-")), ENTRY = join(DIR, "entry.js"), OUT = join(DIR, "bundle.mjs");
const src = (f) => JSON.stringify(join(ROOT, f));
writeFileSync(ENTRY, [
  `export { ovrAt, posList, posFitCost, slotLabels, POS_GROUP, POSITIONS } from ${src("src/data/positions.js")};`,
  `export { sposFor } from ${src("src/engine/formations.ts")};`,
  `export { bestSquad } from ${src("src/data/squads.js")};`,
  `export { valueContext, valueInputs, valueOf, nameKey, moneyLabel } from ${src("src/data/value.js")};`,
  `export { parseLedger, balancesOf, dumpLedger, wageOf, booksSet, FINANCE_FILE, LOANS_FILE } from ${src("src/data/finance.js")};`,
  `export { dealPlan, dealMoney, dealEffect, spend } from ${src("src/data/deals.js")};`,
  `export { tradeRows, parseTrades, dumpTrades, trendsFrom, latestWorldCup, TRADES_FILE } from ${src("src/data/trades.js")};`,
  `export { applyDraft, draftWith, idOf, teamKey, dumpRecords } from ${src("src/data/draft.js")};`,
  `export { ageOf, icNow } from ${src("src/data/icclock.js")};`,
  `export { personProblem } from ${src("src/data/schema.js")};`,
].join("\n") + "\n");
execFileSync(join(ROOT, "node_modules/.bin/esbuild"), [ENTRY, "--bundle", "--format=esm", "--platform=node", `--outfile=${OUT}`, "--log-level=error"]);
const B = await import(pathToFileURL(OUT).href);
const { ovrAt, posList, posFitCost, slotLabels, POS_GROUP, POSITIONS, sposFor, bestSquad, valueContext, valueInputs, valueOf, nameKey, moneyLabel,
  parseLedger, balancesOf, dumpLedger, wageOf, booksSet, FINANCE_FILE, LOANS_FILE, dealPlan, dealMoney, dealEffect, spend,
  tradeRows, parseTrades, dumpTrades, trendsFrom, latestWorldCup, TRADES_FILE, applyDraft, draftWith, idOf, teamKey, dumpRecords, ageOf, icNow, personProblem } = B;

const [cmd, WORK, ARG, ...REST] = process.argv.slice(2);
if (!cmd || !WORK) { console.error("usage: node test/offseason.mjs packets|plans|run|apply WORK [...]"); process.exit(1); }
mkdirSync(WORK, { recursive: true });
const rd = (p, d) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8") : d);
const rj = (p, d) => (existsSync(join(ROOT, p)) ? JSON.parse(readFileSync(join(ROOT, p), "utf8")) : d);
const wj = (f, o) => writeFileSync(join(WORK, f), JSON.stringify(o, null, 1) + "\n");
const M = (v) => (v < 0 ? "-" : "") + moneyLabel(Math.abs(v || 0));

// ── THE FIGURES ──────────────────────────────────────────────────────────────────────────────────────────────────────
// Mine (11 December 2026), stated to the user with the design; change them here.
const W = {
  ROUNDS: 8,                       // window rounds; a club makes one move a round
  DEADLINE: 7,                     // from this round no club sells a man from its eleven
  EXTRA: 4,                        // rounds after the window for clubs still weaker than they started (no starter sold)
  LOAN_FROM: 5,                    // loans from this round on
  ASK_CUT: 0.1,                    // a listed man nobody has bought: the seller's ask comes down this much a round
  ASK_LOW: [0.5, 0.65],            // ...to no less than this share of it (a club in the red or selling up, any other)
  SQUAD_MIN: 14,                   // a seller keeps at least this many men, and two keepers
  ACADEMY_MAX: 5,                  // most academy call-ups a club makes in one window
  ACADEMY_BASE: -10, ACADEMY_SD: 3, // a call-up's rating against the club's eleven (the 17s and 18s on file sit 2.5 to 3.5 under it,
                                   // but they are established; a man straight out of the academy starts on the bench)
  ACADEMY_TOP: 76,                 // and never above this, however good the club (an 83 at 17 out of the academy is not one)
  WONDERKID: 0.03, WONDERKID_UP: 6, WONDERKID_TOP: 82,
  SHAPE: { GK: 3, DEF: 7, MID: 7, FWD: 5 },   // a squad of 22 by line, for the academy's gaps
  WAGE_CAP: 0.9, WAGE_GROW: 1.1,   // a club's wage bill after a signing may not pass this share of its income, or a tenth over what it pays now
                                   // (the books pay out about 65% of income; a club that overspends closes in the red and sells next window)
  SCOUT_SD: [0.75, 3],             // a scout's error, best staff to worst
  OFFERS_PER_EDITOR_CLUB: 2,       // bids an editor's club receives in one window
  OFFER_FROM: 2, OFFER_WEIGHT: 0.7, // offers to editors' clubs from this round on, and how much less a club counts on one than on a deal it can close
  GAIN_PAY: 0.08,                  // a buyer goes this much further over value for every point a man improves its eleven past the first
  RETIRE: { always: 38, always_gk: 40, declining: 34, declining_gk: 36, fa: 33 },
};
// A club's aim: how far over value it goes, the least it must gain to move, how many men it signs, how much of its
// balance it spends, how much it minds the price (the power on cost), and how it weighs age.
const AIMS = {
  "contender":  { amb: 1.3,  min: 1,   max: 4, spend: 0.9, price: 0.25 },
  "mid-table":  { amb: 1.1,  min: 1.5, max: 3, spend: 0.75, price: 0.5 },
  "rebuilder":  { amb: 1.15, min: 1,   max: 3, spend: 0.7, price: 0.45 },
  "survival":   { amb: 0.95, min: 1,   max: 4, spend: 0.8, price: 0.6 },
  "seller":     { amb: 0.8,  min: 2,   max: 1, spend: 0.2, price: 0.7 },
};

// ── SEEDED CHANCE ────────────────────────────────────────────────────────────────────────────────────────────────────
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const rngOf = (seed) => { let a = hash(seed); return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };
const gaussOf = (rnd) => () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const round1 = (v) => Math.round(v * 10) / 10;
const feeRound = (v) => Math.max(0, Math.round(v / 1e5) * 1e5);
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
const pct = (sorted, v) => { if (!sorted.length) return 0.5; let i = 0; while (i < sorted.length && sorted[i] < v) i++; return i / Math.max(1, sorted.length - 1); };

// ── THE WORLD AS IT STANDS ──────────────────────────────────────────────────────────────────────────────────────────
const NOW = new Date();
const rec = { players: rj("src/data/players.json"), managers: rj("src/data/managers.json"), teams: rj("src/data/teams.json"), leagues: rj("src/data/leagues.json", []), sheets: rj("src/data/sheets.json") };
const editors = rj("src/data/editors.json"), books = rj("src/data/books.json"), form = rj("src/data/form.json", null);
const ledger = parseLedger(rd(FINANCE_FILE, "")), balance = balancesOf(ledger), loans = rj(LOANS_FILE, []);
const trends = trendsFrom(rd("public/avium/pstats/changelog.tsv", ""));
const WC = latestWorldCup(existsSync(join(ROOT, "public/avium/pstats/wc")) ? readdirSync(join(ROOT, "public/avium/pstats/wc")) : []);
const IC = icNow(NOW, "avium");
const isNat = (t) => t.file === "AVIUM" || t.file === "ARTERRA";
const COLLEGE = new Set(rec.leagues.filter(l => l.college).flatMap(l => [l.name, ...(l.formerly || [])]));
const LEAGUE = new Map(rec.leagues.map(l => [l.name, l]));
const DIRECT = new Set(Object.values(editors.editors || {}).flat());
const BOOKS = booksSet(rec);
const P = new Map(rec.players.map(p => [p.id, p]));
const slotsFor = (f) => sposFor(String(f || "4-3-3").trim());
const ctx = valueContext(rec.teams, slotsFor, idOf, form);
const own = (id) => { const l = posList(P.get(id)?.pos); return l.length ? l : ["CM"]; };
const ovrOf = (v) => P.get(idOf(v))?.ovr ?? 0;
const posOf = (v) => own(idOf(v));
const ageNow = (p) => ageOf(p.born, NOW, p.world) ?? 26;
const valueNow = (p) => valueOf(valueInputs(p, ctx, trends, NOW)) || 0;
const grp = (pos) => POS_GROUP[posList(pos)[0]] || "MID";
const clubTeams = rec.teams.filter(t => !isNat(t) && BOOKS.has(teamKey(t)));
const collegeMen = new Set(rec.teams.filter(t => !isNat(t) && COLLEGE.has(t.group)).flatMap(t => t.squad.map(idOf).filter(Boolean)));
const filedOf = (t) => (t.file === "MISC" ? null : LEAGUE.get(t.group)?.filed || 0);
const onLoan = new Set(loans.map(l => l.id));
const where = new Map(); for (const t of rec.teams) if (!isNat(t)) for (const v of t.squad) { const id = idOf(v); if (id && !where.has(id)) where.set(id, teamKey(t)); }
const npcTeams = clubTeams.filter(t => !DIRECT.has(t.nation));
const NEXT = (Math.max(0, ...npcTeams.map(filedOf).filter(Boolean)) || IC.getUTCFullYear()) + 1;   // the season wages are paid in
const staffAll = clubTeams.map(t => books.clubs[teamKey(t)]?.ops?.staff || 0).sort((a, b) => a - b);
const incomeAll = clubTeams.map(t => books.clubs[teamKey(t)]?.income || 0).sort((a, b) => a - b);

// What a man of a club plays at in each slot of its eleven, and its eleven as the app would pick it.
const labelsOf = (t, n = t.squad.length) => slotLabels(sposFor, t.formation, n, true);
// AN OFFER MAKES ITS OWN ROOM (Moukden and Kirin, 11 December 2026: "The NPC clubs' offers dont release anyone on their team
// and some cant be accepted when theyre full"): a club whose squad the deal would overfill lets go its weakest men outside
// its eleven, never one on loan, one another request holds, or its second-last keeper.
// A young man is kept over an older one a few points better: a club lets a journeyman go before a prospect.
const keepOf = (id) => { const p = P.get(id); if (!p) return 0; const a = ageNow(p); return p.ovr + (a <= 21 ? 8 : a <= 23 ? 3 : 0); };
function releasesFor(t, deal, held) {
  const k = teamKey(t), ids = t.squad.map(idOf).filter(Boolean), here = new Set(ids);
  const inN = deal.moves.filter(m => m.kind === "player" && m.to === k && !here.has(m.id)).length;
  const outN = deal.moves.filter(m => m.kind === "player" && here.has(m.id) && m.to !== k).length;
  const need = ids.length + inN - outN - t.squad.length; if (need <= 0) return [];
  const xi = new Set(arrange(t, ids).slice(0, 11).filter(Boolean)), lent = new Set(loans.filter(l => !l.due).map(l => l.id)), moving = new Set(deal.moves.map(m => m.id));
  let gks = ids.filter(id => grp(P.get(id)?.pos) === "GK").length; const out = [];
  for (const id of ids.filter(id => !xi.has(id) && !lent.has(id) && !held.has(id) && !moving.has(id)).sort((a, b) => keepOf(a) - keepOf(b))) {
    if (out.length >= need) break; if (grp(P.get(id)?.pos) === "GK") { if (gks <= 2) continue; gks--; } out.push(id); }
  return out;
}
const arrange = (t, ids) => bestSquad([...ids, ...Array(Math.max(0, t.squad.length - ids.length)).fill(null)].slice(0, t.squad.length), labelsOf(t), ovrOf, posOf, true);
// The league's average starter at each place: what "weak" is read against (the Trades page's Find Players, TR_WEAK).
const leagueBar = new Map();
for (const t of clubTeams) {
  const sq = arrange(t, t.squad.map(idOf).filter(Boolean)), lab = labelsOf(t), m = leagueBar.get(t.group) || leagueBar.set(t.group, new Map()).get(t.group);
  for (let i = 0; i < 11; i++) if (sq[i]) { const k = lab[i], e = m.get(k) || m.set(k, [0, 0]).get(k); e[0] += ovrAt(P.get(sq[i]).ovr, own(sq[i]), k); e[1]++; }
}
const barAt = (group, label) => { const e = leagueBar.get(group)?.get(label); return e && e[1] >= 3 ? e[0] / e[1] : null; };
const leagueMean = (group) => ctx.leagueMean.get(group) ?? null;

function clubInfo(t) {
  const key = teamKey(t), b = books.clubs[key] || {}, ids = t.squad.map(idOf).filter(Boolean), sq = arrange(t, ids), lab = labelsOf(t);
  const xi = sq.slice(0, 11).filter(Boolean), xiMean = mean(xi.map(id => P.get(id).ovr)), xiAge = mean(xi.map(id => ageNow(P.get(id))));
  const bal = balance.get(key) || 0, income = b.income || 0, wages = ids.reduce((a, id) => a + wageOf(P.get(id), b.scale || 0, NEXT), 0);
  // What the data says the club is about: the plan may say otherwise.
  const place = b.place || null, of = b.of || null;
  const aim = bal < 0 || (b.result < 0 && bal < 0.1 * income) ? "seller"
    : place && of && place <= Math.max(2, Math.ceil(of * 0.15)) ? "contender"
    : place && of && place > of - 3 ? "survival"
    : xiAge >= 29.5 ? "rebuilder" : "mid-table";
  return { t, key, name: t.name.trim(), code: t.code, nation: t.nation, league: t.group, filed: filedOf(t), sq, lab, xiMean, xiAge, bal, income, result: b.result || 0,
    wages, scale: b.scale || 0, place, of, staff: b.ops?.staff || 0, aim };
}

// Who a club would let go and who it would not, on its rating and what it is worth against what it is paid (the user: "not
// weakest extras, least valuable should be considered too"): each man's rank in his squad on both, half each, a man of 20 or
// under kept back. A man under the line, out of the eleven, and well under it or paid more than he is worth, is let go.
function keepScores(c) {
  const men = c.sq.filter(Boolean).map((id, i) => { const p = P.get(id), v = valueNow(p), w = wageOf(p, c.scale, NEXT) || 1;
    return { id, ovr: p.ovr, age: ageNow(p), value: v, wage: w, worth: v / w, xi: c.sq.indexOf(id) < 11 }; });
  const r = (k) => { const s = [...men].sort((a, b) => a[k] - b[k]); s.forEach((m, i) => { m["r_" + k] = s.length > 1 ? i / (s.length - 1) : 0.5; }); };
  r("ovr"); r("worth");
  for (const m of men) m.keep = 0.5 * m.r_ovr + 0.5 * m.r_worth + (m.age <= 20 ? 0.3 : 0);
  return men;
}
const releaseFlag = (c, m) => !m.xi && m.keep <= 0.15 && !onLoan.has(m.id) && (m.ovr <= c.xiMean - 6 || m.value < m.wage || (m.age >= 32 && (trends.get(nameKey(P.get(m.id).name)) || 0) <= -2));
const retireWhy = (p, xi = false) => {
  const a = ageNow(p), gk = grp(p.pos) === "GK", tr = trends.get(nameKey(p.name)) || 0;
  if (a >= (gk ? W.RETIRE.always_gk : W.RETIRE.always)) return `${a}, past playing age`;
  if (a >= (gk ? W.RETIRE.declining_gk : W.RETIRE.declining) && (tr <= -1 || !xi)) return `${a}, ${tr <= -1 ? `his rating down ${-tr} at the last refreshes` : "out of the eleven"}`;
  return null;
};

// ── PACKETS: ONE BRIEF PER NPC CLUB ─────────────────────────────────────────────────────────────────────────────────
if (cmd === "packets") {
  mkdirSync(join(WORK, "packets"), { recursive: true });
  const brief = readFileSync(join(ROOT, "test/offseason-brief.md"), "utf8");
  const clubs = [];
  for (const t of npcTeams) {
    const c = clubInfo(t), lg = LEAGUE.get(c.league), lgClubs = clubTeams.filter(x => x.group === c.league).map(clubInfo).sort((a, b) => (a.place || 99) - (b.place || 99));
    const men = keepScores(c), mk = new Map(men.map(m => [m.id, m]));
    const row = (id, i) => { const p = P.get(id), m = mk.get(id), slot = i < 11 ? c.lab[i] : "Bench", at = i < 11 ? ovrAt(p.ovr, own(id), c.lab[i]) : "";
      const bar = i < 11 ? barAt(c.league, c.lab[i]) : null, tr = trends.get(nameKey(p.name)) || 0, f = form?.players?.[id]?.f;
      const flags = [onLoan.has(id) ? "on loan" : "", retireWhy(p, i < 11) ? "retires" : "", releaseFlag(c, m) ? "release candidate" : ""].filter(Boolean).join(", ");
      return `| ${slot} | ${id} | ${p.name} | ${posList(p.pos).join("/")} | ${m.age} | ${p.ovr} | ${at} | ${bar == null ? "" : bar.toFixed(1)} | ${tr > 0 ? "+" + tr : tr || ""} | ${f == null ? "" : (+f).toFixed(1)} | ${M(m.value)} | ${M(m.wage)} | ${flags} |`; };
    const md = [brief.trim(), "",
      `# ${c.name} (${c.code}), ${c.league}, ${c.nation}`, "",
      `## The club`, "",
      `- Last season: ${c.place ? `${c.place} of ${c.of}` : "no league season on file"}. Eleven's average rating ${c.xiMean.toFixed(1)}, average age ${c.xiAge.toFixed(1)}.`,
      `- Balance now: ${M(c.bal)}. Income last season ${M(c.income)}, result ${M(c.result)}. Wage bill next season ${M(c.wages)} (${c.income ? Math.round(100 * c.wages / c.income) : 0}% of income).`,
      `- A balance above one season's income is cut back to it when the next season's books close, so money held past that is lost.`,
      `- Staff, scouting and academy spend ${M(c.staff)}, ${Math.round(100 * pct(staffAll, c.staff))}th percentile of all clubs: the better it is, the truer your scouts read a man and the better your academy's intake.`,
      `- What the figures suggest the club is about: **${c.aim}**. You decide.`,
      `- Squad: ${c.sq.filter(Boolean).length} of ${c.t.squad.length} places filled. The academy fills the places still open after the window.`, "",
      `## The squad (the eleven in formation order, ${c.t.formation}, then the bench)`, "",
      `| Slot | ID | Name | Pos | Age | OVR | At slot | League avg at slot | Trend | Form | Value | Wage | Note |`,
      `|---|---|---|---|---|---|---|---|---|---|---|---|---|`,
      ...c.sq.map((id, i) => (id ? row(id, i) : null)).filter(Boolean), "",
      `Trend is how his rating moved at the last refreshes; Form is how far his match ratings ran above or below a man of his rating, in standard deviations.`, "",
      `## ${c.league}${lg?.tier ? `, tier ${lg.tier}` : ""}: last season`, "",
      `| Place | Club | Eleven | Balance |`, `|---|---|---|---|`,
      ...lgClubs.map(x => `| ${x.place || ""} | ${x.name}${x.key === c.key ? " (you)" : ""} | ${x.xiMean.toFixed(1)} | ${M(x.bal)} |`), "",
      `Return the plan for club ID ${c.key}.`].join("\n");
    writeFileSync(join(WORK, "packets", `${c.key}.md`), md + "\n");
    clubs.push([c.key, c.code, c.name]);
  }
  wj("clubs.json", clubs);
  console.log(`${clubs.length} packets in ${join(WORK, "packets")}; clubs list in ${join(WORK, "clubs.json")}`);
  process.exit(0);
}

// ── PLANS: THE SONNET FRONT OFFICES OUT OF THE JOURNAL ──────────────────────────────────────────────────────────────
if (cmd === "plans") {
  const want = new Map(npcTeams.map(t => [teamKey(t), t])), plans = {}, problems = [];
  const taken = new Set(rec.players.map(p => nameKey(p.name)));
  for (const line of readFileSync(ARG, "utf8").split("\n")) {
    if (!line.trim()) continue;
    let d; try { d = JSON.parse(line); } catch { continue; }
    const r = d?.type === "result" ? d.result : null;
    if (!r || typeof r !== "object" || !want.has(r.club)) continue;
    const t = want.get(r.club), mine = new Set(t.squad.map(idOf).filter(Boolean)), nm = t.name.trim();
    const ok = (id) => mine.has(id) || (problems.push(`${nm}: ${id} is not in the squad`), false);
    const academy = [];
    for (const a of r.academy || []) {
      // The window names call-ups from the nation's pool; a name the plan gives is kept only as a fallback.
      if (!a.name) { if (POSITIONS.includes(a.pos)) academy.push({ name: "", pos: a.pos, why: a.why || "" }); else problems.push(`${nm}: an academy prospect has no position`); continue; }
      const why = personProblem({ name: a.name });
      if (why) { problems.push(`${nm}: academy name "${a.name}": ${why}`); continue; }
      if (taken.has(nameKey(a.name))) { problems.push(`${nm}: academy name "${a.name}" is taken`); continue; }
      if (!POSITIONS.includes(a.pos)) { problems.push(`${nm}: academy ${a.name} has no position`); continue; }
      taken.add(nameKey(a.name)); academy.push({ name: a.name, pos: a.pos, why: a.why || "" });
    }
    plans[r.club] = { aim: AIMS[r.aim] ? r.aim : null, spend: clamp(+r.spend || 0, 0, 1), max: clamp(Math.round(+r.max_signings || 0), 0, 6),
      wants: (r.wants || []).filter(w => POSITIONS.includes(w.pos)).map(w => ({ pos: w.pos, priority: clamp(+w.priority || 3, 1, 3), profile: ["ready", "young", "any"].includes(w.profile) ? w.profile : "any", why: w.why || "" })),
      sell: (r.sell || []).filter(s => ok(s.id)).map(s => ({ id: s.id, why: s.why || "" })), keep: (r.keep || []).filter(ok).slice(0, 3), loan_out: (r.loan_out || []).filter(ok),
      academy, summary: r.summary || "" };
    if (!plans[r.club].aim) problems.push(`${nm}: no aim`);
  }
  const missing = [...want.values()].filter(t => !plans[teamKey(t)]).map(t => t.name.trim());
  wj("plans.json", plans);
  console.log(`${Object.keys(plans).length} of ${want.size} plans in ${join(WORK, "plans.json")}`);
  if (missing.length) console.log(`missing: ${missing.join(", ")}`);
  if (problems.length) console.log(problems.join("\n"));
  process.exit(0);
}

// ── DECISIONS: THE REVIEW PAGE'S, READ BACK ─────────────────────────────────────────────────────────────────────────
// Every *.json under the folder ArtifactData wrote (`decisions/<item id>.json`): { s: "accept" | "reject" | "", fee, note }.
// An item with no decision stands: the page shows everything accepted until it is rejected.
function readDecisions(dir) {
  const out = new Map();
  if (!dir || !existsSync(dir)) return out;
  const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p);
    else if (f.endsWith(".json")) { try { const o = JSON.parse(readFileSync(p, "utf8")); out.set(f.replace(/\.json$/, ""), o?.data || o); } catch { } } } };
  walk(dir);
  return out;
}

// ── THE WINDOW ──────────────────────────────────────────────────────────────────────────────────────────────────────
function runWindow(plans, bans) {
  const rnd = rngOf(`offseason-${NEXT}`), gauss = gaussOf(rnd);
  // An item's ID says what it is, so a decision on the review page still finds it when the window runs again around a rejection.
  const S = new Map(), items = [], seenId = new Map();
  const log = (x) => { let id = [x.type, x.player || "", x.to || x.club || "", x.type === "academy" ? nameKey(x.name) : ""].join("-").replace(/-+$/, "");
    if (x.type === "walk" || x.type === "note") id = `${x.type}-${items.length + 1}`;
    const k = seenId.get(id) || 0; seenId.set(id, k + 1); if (k) id += `-${k + 1}`;
    items.push({ id, ...x }); return items[items.length - 1]; };
  for (const t of clubTeams) {
    const c = clubInfo(t), npc = !DIRECT.has(t.nation), plan = npc ? plans[c.key] || null : null;
    const aim = plan?.aim || c.aim, A = AIMS[aim];
    const spendShare = plan ? plan.spend : A.spend;
    S.set(c.key, { ...c, npc, plan, aim, A, ids: c.sq.filter(Boolean), bill0: 0, signings: 0, soldTop: 0, soldXi: 0, maxSign: plan?.max ?? A.max, tried: new Set(), walked: new Map(), offers: 0, offered: 0, loaned: false,
      reserve: 0, keepBack: (1 - spendShare) * Math.max(0, c.bal), balance: c.bal, spent: 0, got: 0,
      keep: new Set(plan?.keep || []), listed: new Map((plan?.sell || []).map(s => [s.id, s.why])), loanOut: new Set(plan?.loan_out || []),
      want: new Map((plan?.wants || []).map(w => [w.pos, w])), scoutSd: W.SCOUT_SD[1] - (W.SCOUT_SD[1] - W.SCOUT_SD[0]) * pct(staffAll, c.staff),
      reach: pct(incomeAll, c.income), staffShift: clamp(2 * Math.log2(Math.max(0.25, (c.staff || 1) / Math.max(1, mean(staffAll)))), -2, 2) });
  }
  const C = (k) => S.get(k);
  for (const s of S.values()) s.bill0 = s.ids.reduce((a, id) => a + wageOf(P.get(id), s.scale, NEXT), 0);
  const loc = new Map(); for (const s of S.values()) for (const id of s.ids) loc.set(id, s.key);
  const free = new Set(rec.players.filter(p => !p.retired && p.world !== "arterra" && !where.has(p.id) && !collegeMen.has(p.id)).map(p => p.id));
  const NPC = [...S.values()].filter(s => s.npc);
  const pid = (id) => `${P.get(id)?.name || id}`;
  const banned = (kind, ...k) => bans.has([kind, ...k].join("|"));

  // A club's eleven now, each slot's rating as played.
  const xiOf = (s) => { const sq = arrange(s.t, s.ids); s.sq = sq; s.xiMean = mean(sq.slice(0, 11).filter(Boolean).map(id => P.get(id).ovr)); return sq; };
  // A man the club signed this window it rates as its scouts read him, so it does not buy twice for one place on a misread.
  const signedBy = new Map(), unsold = new Map();
  const curAt = (s) => { xiOf(s); const seenOvr = (id) => P.get(id).ovr + (signedBy.get(id) === s.key ? noise(s, id) : 0);
    const sq = bestSquad([...s.ids, ...Array(Math.max(0, s.t.squad.length - s.ids.length)).fill(null)].slice(0, s.t.squad.length), s.lab, (v) => (v ? seenOvr(idOf(v)) : 0), posOf, true);
    return s.lab.slice(0, 11).map((l, i) => (sq[i] ? ovrAt(seenOvr(sq[i]), own(sq[i]), l) : 0)); };
  const gks = (s) => s.ids.filter(id => grp(P.get(id).pos) === "GK").length;
  const wageAt = (s, id) => wageOf(P.get(id), s.scale, NEXT);
  const bill = (s) => s.ids.reduce((a, id) => a + wageAt(s, id), 0);
  const avail = (s) => s.balance - s.reserve - s.keepBack;
  const stCache = new Map();
  const moveMan = (id, from, to) => { stCache.delete(from); stCache.delete(to); if (to) moved.add(id); if (from) { const f = C(from); f.ids = f.ids.filter(x => x !== id); } else free.delete(id);
    if (to) { C(to).ids.push(id); loc.set(id, to); } else { loc.delete(id); free.add(id); } };

  // 1. RETIREMENTS: NPC clubs' old men, and old free agents. A man in a national squad retires like anyone; his side gets
  // a replacement at the end of the window (7). Only a nation with nobody to take his place, or a keeper's place, keeps him.
  const natOf = new Map(), spare = new Map();
  for (const t of rec.teams.filter(t => isNat(t) && t.file === "AVIUM")) for (const v of t.squad) if (idOf(v)) natOf.set(idOf(v), t);
  for (const p of P.values()) { if (p.retired || p.world === "arterra" || natOf.has(p.id) || collegeMen.has(p.id) || retireWhy(p) || (free.has(p.id) && ageNow(p) >= W.RETIRE.fa)) continue;
    const e = spare.get(p.nat) || spare.set(p.nat, { gk: 0, all: 0 }).get(p.nat); e.all++; if (grp(p.pos) === "GK") e.gk++; }
  const canGo = (id) => { const t = natOf.get(id); if (!t) return true; const e = spare.get(t.nation), gk = grp(P.get(id).pos) === "GK";
    if (!e || !e.all || (gk && !e.gk)) return false; e.all--; if (gk) e.gk--; return true; };
  for (const s of NPC) { const sq = xiOf(s);
    for (const id of [...s.ids]) { const p = P.get(id), why = retireWhy(p, sq.indexOf(id) < 11);
      if (!why || onLoan.has(id) || s.keep.has(id) || banned("retire", id) || !canGo(id)) continue;
      moveMan(id, s.key, null); free.delete(id); log({ type: "retire", player: id, name: p.name, club: s.key, ovr: p.ovr, age: ageNow(p), why }); } }
  for (const id of [...free]) { const p = P.get(id), a = ageNow(p);
    if (a >= W.RETIRE.fa && !banned("retire", id) && canGo(id)) { free.delete(id); log({ type: "retire", player: id, name: p.name, club: null, ovr: p.ovr, age: a, why: `${a}, a free agent with no club` }); } }

  // 2. WHO EACH CLUB WOULD LET GO: its plan's sell list, and the release candidates (sold if a buyer comes, else let go at the end).
  const releaseOf = new Map();
  for (const s of NPC) { xiOf(s); for (const m of keepScores(s)) if (releaseFlag(s, m) && !s.keep.has(m.id) && !banned("release", m.id)) {
    releaseOf.set(m.id, [s.key, m.value < m.wage ? `paid ${M(m.wage)} a season and worth ${M(m.value)}` : m.ovr <= s.xiMean - 6 ? `${m.ovr}, ${round1(s.xiMean - m.ovr)} under the eleven` : `${m.age} and falling`]);
    if (!s.listed.has(m.id)) s.listed.set(m.id, "surplus"); } }
  // A club in the red puts its dearest man it can spare on the market.
  for (const s of NPC) if (s.balance < 0) { const sq = xiOf(s), men = s.ids.filter(id => !s.keep.has(id) && !onLoan.has(id)).sort((a, b) => valueNow(P.get(b)) - valueNow(P.get(a)));
    if (men[0] && !s.listed.has(men[0])) s.listed.set(men[0], `the club is ${M(-s.balance)} in the red`); }

  // 3. THE MARKET: every man a club could go for, his rating as played at each place precomputed.
  const atPos = new Map(), valOf = new Map();
  // A man who has moved this window, or been offered for, is off the market until it shuts.
  const moved = new Set(), offeredFor = new Set();
  const market = () => [...loc.keys(), ...free].filter(id => !onLoan.has(id) && !collegeMen.has(id) && !moved.has(id) && !offeredFor.has(id) && P.get(id) && !P.get(id).retired);
  const seeAt = (id) => { let m = atPos.get(id); if (!m) { m = {}; for (const l of POSITIONS) m[l] = ovrAt(P.get(id).ovr, own(id), l); atPos.set(id, m); } return m; };
  const val = (id) => { if (!valOf.has(id)) valOf.set(id, valueNow(P.get(id))); return valOf.get(id); };
  // A scout's read of a man: his rating plus an error that is the same every time this club looks at him.
  const noise = (s, id) => gaussOf(rngOf(`scout|${s.key}|${id}|${NEXT}`))() * s.scoutSd;
  // Whether the club's scouts cover a league: always its own nation and its league, abroad as far as its wealth reaches.
  const sees = (s, id) => { const k = loc.get(id); if (!k) return true; const o = C(k); if (!o || o.key === s.key) return false;
    if (o.nation === s.nation || o.league === s.league) return true; return rngOf(`reach|${s.key}|${o.league}`)() < 0.15 + 0.85 * s.reach; };
  const sameCalendar = (s, id) => { const k = loc.get(id), p = P.get(id);
    if (!k) return !(s.filed != null && p.played > (s.filed || 0)); const o = C(k); return o.filed == null || s.filed == null || o.filed === s.filed; };
  // What the seller asks of this buyer for this man.
  const starters = (o) => { if (stCache.has(o.key)) return stCache.get(o.key);
    const sq = xiOf(o), xi = sq.slice(0, 11).filter(Boolean), top = [...xi].sort((a, b) => P.get(b).ovr - P.get(a).ovr).slice(0, 3);
    // A man counts as a starter, and as one of the best three, if he was one when the window opened or is one now: a
    // signing that pushes him out of the eleven does not make him a reserve to sell.
    const r = { xi: new Set([...xi, ...(o.xi0 || [])]), top: new Set([...top, ...(o.top0 || [])]) };
    stCache.set(o.key, r); return r; };
  function askOf(o, id, buyer) {
    // A club out to improve prices a starter it has not listed as one it means to keep: it sells only at a premium that pays
    // for a better man.
    const st = starters(o), building = o.npc && o.aim !== "seller" && o.balance >= 0 && !o.listed?.has(id);
    let m = st.top.has(id) ? (building ? 1.7 : 1.35) : st.xi.has(id) ? (building ? 1.4 : 1.15) : 1;
    if (o.listed?.has(id)) m *= 0.85 * Math.max(W.ASK_LOW[o.balance < 0 || o.aim === "seller" ? 0 : 1], (1 - W.ASK_CUT) ** (unsold.get(id) || 0));
    if (o.keep?.has(id)) m *= 2.2;
    if (o.league === buyer.league) m *= 1.1;
    if (o.balance > 0.5 * o.income) m *= 1.1; if (o.balance < 0) m *= 0.8;
    if (ageNow(P.get(id)) >= 31) m *= 0.9;
    const ask = val(id) * m, floor = ask * (o.listed?.has(id) ? 0.8 : o.balance < 0 ? 0.85 : 0.88);
    return { ask, floor };
  }
  // Whether the man would go: not far down from where he is, and not for much less than he earns.
  function willing(s, id) {
    const k = loc.get(id); if (!k) return true; const o = C(k);
    const lm = leagueMean(s.league) ?? 70, om = leagueMean(o.league) ?? 70;
    if (lm < om - 4 && s.income < 0.6 * o.income) return false;
    // Up a league or to a richer club he goes for what he is offered; sideways or down, for no less than 70% of his wage now.
    return lm > om + 1 || s.income > o.income || wageAt(s, id) >= 0.7 * wageAt(o, id) || o.balance < 0;
  }
  // The best target for a club this round: the most it gains at a place of its eleven for what he costs, by its aim.
  function bestTarget(s, pool, { loansOnly = false } = {}) {
    const cur = curAt(s), lab = s.lab.slice(0, 11), worst = Math.min(...cur), A = s.A, out = [];
    const room = s.ids.length < s.t.squad.length;
    for (const id of pool) {
      if (s.walked.has(id) && loc.get(id) && askOf(C(loc.get(id)), id, s).ask > 0.85 * s.walked.get(id)) continue;
      if (s.tried.has(id) || banned("deal", id, s.key) || banned("offer", id, s.key) || banned("free", id, s.key) || banned("loan", id, s.key)) continue;
      const p = P.get(id), at = seeAt(id), top = Math.max(...lab.map(l => at[l]));
      if (top + 3 * s.scoutSd < worst + A.min) continue;
      const nz = noise(s, id);
      if (top + nz < worst + A.min) continue;
      if (!sees(s, id) || !sameCalendar(s, id)) continue;
      let best = -Infinity, slot = -1;
      lab.forEach((l, i) => { const g = at[l] + nz - cur[i]; if (g > best) { best = g; slot = i; } });
      if (best < A.min) continue;
      const age = ageNow(p), k = loc.get(id), o = k ? C(k) : null;
      if (loansOnly) { if (!o?.npc || !(o.loanOut.has(id) || (age <= 21 && !starters(o).xi.has(id) && o.xiMean >= s.xiMean + 3)) || !room) continue; }
      else if (k && o.npc && o.ids.length <= W.SQUAD_MIN) continue;
      // A club that is not selling up lets one of its best three go at most, and two of its eleven.
      if (!loansOnly && k && o.npc && curRound >= W.DEADLINE && starters(o).xi.has(id)) continue;
      // A contender keeps its eleven unless its plan lists the man.
      if (!loansOnly && k && o.npc && o.aim === "contender" && !o.listed.has(id) && starters(o).xi.has(id)) continue;
      if (!loansOnly && k && o.npc && o.aim !== "seller" && o.balance >= 0) { const st = starters(o);
        if ((st.top.has(id) && o.soldTop >= 1) || (st.xi.has(id) && o.soldXi >= 2)) continue;
      }
      if (k && grp(p.pos) === "GK" && o.npc && gks(o) <= 2) continue;
      const w = s.want.get(lab[slot]) || [...s.want.values()].find(x => POS_GROUP[x.pos] === POS_GROUP[lab[slot]]);
      const pr = loansOnly || !k ? { ask: 0, floor: 0 } : askOf(o, id, s);
      const cost = pr.ask + wageAt(s, id);
      const young = s.aim === "rebuilder" || w?.profile === "young" ? (age <= 21 ? 1.5 : age <= 24 ? 1.2 : age >= 29 ? 0.5 : 1) : (w?.profile === "ready" && age <= 20 ? 0.7 : 1);
      // A place emptied by a starter the club sold comes first, as a plan's first want does.
      const boost = s.vacated?.has(lab[slot]) ? 1.6 : w ? [0, 1.6, 1.3, 1.1][w.priority] : 1;
      const score = (best + (age <= 21 ? 0.5 : 0)) * young * boost * (o && !o.npc ? W.OFFER_WEIGHT : 1) / Math.pow(1 + cost / 1e6, A.price);
      out.push({ id, gain: best, slot, seen: round1(p.ovr + nz), score, ask: pr.ask, floor: pr.floor, from: k, want: w });
    }
    out.sort((a, b) => b.score - a.score);
    return out;
  }
  // The haggle: the buyer opens under value, the seller asks, each gives ground for three rounds; a deal or a walk.
  function haggle(s, t, gain) {
    const v = val(t.id), limit = Math.min(Math.max(0, avail(s)), v * Math.min(2, s.A.amb * (1 + W.GAIN_PAY * Math.max(0, gain - 1)) * (t.want ? [1, 1.15, 1.08, 1.03][t.want.priority] : 1)));
    let b = Math.min(limit, v * 0.8), c = t.ask; const trail = [["bid", feeRound(b)]];
    if (b >= c) return { fee: feeRound(b), trail };
    trail.push(["ask", feeRound(c)]);
    for (let k = 0; k < 3; k++) {
      b = Math.min(limit, b + (c - b) / 2); trail.push(["bid", feeRound(b)]); if (b >= c - 1) return { fee: feeRound(c), trail };
      c = Math.max(t.floor, c - (c - b) / 3); trail.push(["ask", feeRound(c)]); if (b >= c - 1) return { fee: feeRound(b), trail };
    }
    // The last word: the buyer meets the ask if it is within what he will pay, else the seller takes the bid if it is above
    // the least he will take.
    if (limit >= c) { trail.push(["bid", feeRound(c)]); return { fee: feeRound(c), trail }; }
    if (b >= t.floor) { trail.push(["ask", feeRound(b)]); return { fee: feeRound(b), trail }; }
    return { fee: null, trail, limit: feeRound(limit) };
  }
  // Room for a man coming in: the open place, else the man the club would let go first (never its second-last keeper).
  function makeRoom(s, comingGk) {
    if (s.ids.length < s.t.squad.length) return null;
    xiOf(s); const ms = keepScores(s).filter(m => !m.xi && !onLoan.has(m.id) && !s.keep.has(m.id) && !(grp(P.get(m.id).pos) === "GK" && gks(s) <= 2 && !comingGk)).sort((a, b) => a.keep - b.keep);
    return ms[0]?.id || null;
  }
  const wageOk = (s, id, out) => { const after = bill(s) + wageAt(s, id) - (out ? wageAt(s, out) : 0); return after <= Math.max(W.WAGE_CAP * s.income, W.WAGE_GROW * s.bill0); };

  // 4. THE ROUNDS
  const offersTo = new Map(), xi0 = new Map(NPC.map(s => [s.key, (xiOf(s), s.xiMean)]));
  for (const s of NPC) { stCache.delete(s.key); const st = starters(s); s.xi0 = [...st.xi]; s.top0 = [...st.top]; stCache.delete(s.key); }
  let curRound = 0;
  // Whether a club out to improve can replace a starter it is asked to sell: a man its scouts see on the market, as good
  // at his place less a point, that it could afford with the fee. If not, it keeps him.
  const replaceable = (o, id, fee, pool) => {
    const sq = xiOf(o), slot = sq.slice(0, 11).indexOf(id); if (slot < 0) return true;
    const l = o.lab[slot], need = ovrAt(P.get(id).ovr, own(id), l) - 1, money = Math.max(0, avail(o)) + fee;
    for (const c of pool) { if (c === id || loc.get(c) === o.key || !P.get(c) || o.tried.has(c) || moved.has(c) || !willing(o, c) || !wageOk(o, c, id)) continue;
      if (seeAt(c)[l] + 3 * o.scoutSd < need || seeAt(c)[l] + noise(o, c) < need || !sees(o, c) || !sameCalendar(o, c)) continue;
      const k = loc.get(c); if (!k) return true; const h = C(k); if (!h?.npc) continue;
      if (askOf(h, c, o).ask <= money) return true; }
    return false; };
  for (let round = 1; round <= W.ROUNDS + W.EXTRA; round++) {
    curRound = round;
    const pool = market(), bids = new Map(), extra = round > W.ROUNDS;
    for (const s of [...NPC].sort((a, b) => avail(b) - avail(a))) {
      if (extra && (xiOf(s), s.xiMean) >= xi0.get(s.key)) continue;
      // A starter sold is a place to fill again, whatever the plan's count.
      if (s.signings >= s.maxSign + s.soldXi) continue;
      const DBG = process.env.OFF_DEBUG === s.name; let why = {};
      const cand = bestTarget(s, pool); if (DBG) console.error(`r${round} ${s.name} avail ${M(avail(s))} cands ${cand.length} bill ${M(bill(s))} income ${M(s.income)}`);
      for (const t of cand) {
        const o = t.from ? C(t.from) : null, out = makeRoom(s, grp(P.get(t.id).pos) === "GK");
        if (DBG) { const k = s.ids.length >= s.t.squad.length && !out ? "full" : !wageOk(s, t.id, out) ? "wage" : !willing(s, t.id) ? "unwilling" : o && t.ask > Math.max(0, avail(s)) * 1.05 ? "dear" : o && !o.npc ? "editor" : "ok"; why[k] = (why[k] || 0) + 1; }
        if (s.ids.length >= s.t.squad.length && !out) continue;
        if (!wageOk(s, t.id, out)) continue;
        if (!willing(s, t.id)) { s.tried.add(t.id); continue; }
        if (!o) { (bids.get(t.id) || bids.set(t.id, []).get(t.id)).push({ s, t, out, free: true }); break; }
        if (t.ask > Math.max(0, avail(s)) * 1.05) continue;
        if (!o.npc) {
          if (round < W.OFFER_FROM || s.offers >= 1 || t.gain < 3 || (offersTo.get(o.key) || 0) >= W.OFFERS_PER_EDITOR_CLUB) { if (round >= W.OFFER_FROM) s.tried.add(t.id); continue; }
          const v = val(t.id), limit = Math.min(Math.max(0, avail(s)), v * Math.min(2, s.A.amb * (1 + W.GAIN_PAY * Math.max(0, t.gain - 1))));
          if (limit < 0.95 * t.ask) { s.tried.add(t.id); continue; }
          const fee = feeRound(Math.min(limit, t.ask));
          s.offers++; s.signings++; s.reserve += fee; offeredFor.add(t.id); offersTo.set(o.key, (offersTo.get(o.key) || 0) + 1); s.tried.add(t.id);
          log({ type: "offer", round, player: t.id, name: pid(t.id), from: o.key, to: s.key, fee, ovr: P.get(t.id).ovr, seen: t.seen, age: ageNow(P.get(t.id)), gain: round1(t.gain), place: s.lab[t.slot],
            why: `${round1(t.gain)} better at ${s.lab[t.slot]} as the scouts read him (${t.seen})`, ask: feeRound(t.ask), value: val(t.id) });
          break;
        }
        (bids.get(t.id) || bids.set(t.id, []).get(t.id)).push({ s, t, out });
        break;
      }
      if (DBG) console.error("   ", JSON.stringify(why));
    }
    // Each man's bids: a free agent goes to the club with the biggest wage he would earn there (then the bigger club); a
    // man at a club to the best fee haggled, a close second losing to the bigger club.
    for (const [id, list] of bids) {
      if (list[0].free) {
        const win = list.sort((a, b) => wageAt(b.s, id) - wageAt(a.s, id) || b.s.income - a.s.income)[0];
        for (const x of list) x.s.tried.add(id);
        const s = win.s; if (win.out) { moveMan(win.out, s.key, null); }
        moveMan(id, null, s.key); signedBy.set(id, s.key); s.signings++;
        log({ type: "free", round, player: id, name: pid(id), to: s.key, ovr: P.get(id).ovr, seen: win.t.seen, age: ageNow(P.get(id)), gain: round1(win.t.gain), place: s.lab[win.t.slot], wage: wageAt(s, id),
          out: win.out ? [{ id: win.out, name: pid(win.out) }] : [], why: `a free agent ${round1(win.t.gain)} better at ${s.lab[win.t.slot]} as the scouts read him (${win.t.seen})`, rivals: list.length - 1 });
        continue;
      }
      const o = C(loc.get(id)); if (!o) continue;
      // The limits on a club's starters hold across the round: several buyers bidding for several of its men in one round
      // cannot take more than it lets go in the whole window.
      { const st = starters(o);
        if (o.npc && o.aim !== "seller" && o.balance >= 0 && ((st.top.has(id) && o.soldTop >= 1) || (st.xi.has(id) && o.soldXi >= 2))) { for (const x of list) x.s.tried.add(id); continue; }
        // A club out to improve sells a starter it has not listed only while its eleven is as good as when the window
        // opened: it buys back up before it lets another go.
      }
      let done = list.map(x => ({ ...x, h: haggle(x.s, x.t, x.t.gain) })).filter(x => x.h.fee != null);
      if (done.length && o.npc && o.aim !== "seller" && o.balance >= 0 && starters(o).xi.has(id) && !o.listed.has(id) && !replaceable(o, id, Math.max(...done.map(x => x.h.fee)), pool)) {
        for (const x of list) { x.s.tried.add(id); log({ type: "walk", round, player: id, name: pid(id), from: o.key, to: x.s.key, ask: feeRound(x.t.ask), trail: x.h?.trail || [], why: `${o.name} sees nobody to replace him` }); }
        continue; }
      if (done.length) for (const x of list) x.s.tried.add(id); else for (const x of list) x.s.walked.set(id, x.t.ask);
      if (!done.length) { for (const x of list) log({ type: "walk", round, player: id, name: pid(id), from: o.key, to: x.s.key, ask: feeRound(x.t.ask), trail: haggle(x.s, x.t, x.t.gain).trail }); continue; }
      done.sort((a, b) => b.h.fee - a.h.fee || b.s.income - a.s.income);
      let win = done[0]; const close = done.find(x => x !== win && x.h.fee >= 0.95 * win.h.fee && x.s.income > win.s.income); if (close) win = close;
      const s = win.s, fee = win.h.fee;
      if (win.out) moveMan(win.out, s.key, null);
      { const st = starters(o); if (st.top.has(id)) o.soldTop++; if (st.xi.has(id)) o.soldXi++;
        const at = xiOf(o).slice(0, 11).indexOf(id); if (at >= 0) (o.vacated ||= new Set()).add(o.lab[at]); }
      moveMan(id, o.key, s.key); signedBy.set(id, s.key);
      s.balance -= fee; s.spent += fee; o.balance += fee; o.got += fee; s.signings++;
      o.listed.delete(id);
      log({ type: "deal", round, player: id, name: pid(id), from: o.key, to: s.key, fee, value: val(id), ask: feeRound(win.t.ask), trail: win.h.trail, ovr: P.get(id).ovr, seen: win.t.seen,
        age: ageNow(P.get(id)), gain: round1(win.t.gain), place: s.lab[win.t.slot], wage: wageAt(s, id), rivals: done.length - 1,
        out: win.out ? [{ id: win.out, name: pid(win.out) }] : [],
        why: `${round1(win.t.gain)} better at ${s.lab[win.t.slot]} as the scouts read him (${win.t.seen})${win.t.want ? `; wanted: ${win.t.want.why || win.t.want.pos}` : ""}` });
    }
    // Loans: from round LOAN_FROM, a club short at a place takes a young man a bigger club will not play.
    if (round >= W.LOAN_FROM && !extra) for (const s of NPC) {
      if (s.loaned || s.ids.length >= s.t.squad.length) continue;
      const t = bestTarget(s, market(), { loansOnly: true }).find(x => x.gain >= 2);
      if (!t) continue;
      const o = C(t.from); moveMan(t.id, o.key, s.key); signedBy.set(t.id, s.key); s.loaned = true; s.tried.add(t.id);
      log({ type: "loan", round, player: t.id, name: pid(t.id), from: o.key, to: s.key, ovr: P.get(t.id).ovr, age: ageNow(P.get(t.id)), gain: round1(t.gain), place: s.lab[t.slot],
        why: `${o.name} will not play him; ${round1(t.gain)} better at ${s.lab[t.slot]} here` });
    }
    // Every listed man still unsold at the round's end: his club asks less next round.
    for (const s of NPC) for (const id of s.listed.keys()) if (s.ids.includes(id)) unsold.set(id, (unsold.get(id) || 0) + 1);
  }

  // 5. RELEASES: the candidates nobody bought.
  for (const [id, [at, why]] of releaseOf) { const k = loc.get(id); if (k !== at) continue; const s = C(k);
    if (!s?.npc || s.ids.length <= W.SQUAD_MIN || (grp(P.get(id).pos) === "GK" && gks(s) <= 2)) continue; moveMan(id, k, null);
    log({ type: "release", player: id, name: pid(id), club: k, ovr: P.get(id).ovr, age: ageNow(P.get(id)), value: val(id), wage: wageAt(s, id), why }); }

  // 6. THE ACADEMY: the places left, by the line the squad is shortest in, from the club's own prospects.
  // Each call-up is named from the nation's pool (test/wchist/names.json, built 5 December 2026 from each nation's measured
  // names today): given name and surname from one tradition, a `cross` share of given names from another, the least worn of
  // three draws, never a name already in use. The plan's prospect gives the position and the sentence.
  const POOLS = rj("test/wchist/names.json", {}), worn = new Map();
  const usedNames = new Set([...rec.players.map(p => nameKey(p.name)), ...(rec.managers || []).map(m => nameKey(m.name))]);
  const poolName = (code, seed) => { const pool = POOLS[code]; if (!pool?.groups?.length) return null; const r = rngOf(seed), gs = pool.groups;
    const pickG = () => { let x = r() * gs.reduce((a, g) => a + g.weight, 0); for (const g of gs) if ((x -= g.weight) <= 0) return g; return gs[gs.length - 1]; };
    const least = (arr, tag) => { let b = null; for (let i = 0; i < 3; i++) { const c = arr[Math.floor(r() * arr.length)]; if (b == null || (worn.get(tag + c) || 0) < (worn.get(tag + b) || 0)) b = c; } return b; };
    for (let i = 0; i < 400; i++) { const g = pickG(), fg = r() < (pool.cross || 0) ? pickG() : g, a = least(fg.first, `${code}|f|`), b = least(g.last, `${code}|s|`);
      const name = `${a} ${/turk/i.test(g.name) ? b.toLocaleUpperCase("tr-TR") : b.toUpperCase()}`;
      if (usedNames.has(nameKey(name)) || banned("academy", seed.split("|")[1], name)) continue;
      usedNames.add(nameKey(name)); worn.set(`${code}|f|${a}`, (worn.get(`${code}|f|${a}`) || 0) + 1); worn.set(`${code}|s|${b}`, (worn.get(`${code}|s|${b}`) || 0) + 1); return name; }
    return null; };
  const newIds = []; let n = Math.max(...rec.players.map(p => +String(p.id).slice(1) || 0));
  for (const s of NPC) {
    const open = Math.min(W.ACADEMY_MAX, s.t.squad.length - s.ids.length), pros = [...(s.plan?.academy || [])];
    if (open <= 0) continue;
    if (!pros.length) { log({ type: "note", club: s.key, why: `${open} places open and no academy prospects in the plan` }); continue; }
    xiOf(s); const base = s.xiMean, scale = s.t.squad.length / 22;
    for (let k = 0; k < open && pros.length; k++) {
      const have = { GK: 0, DEF: 0, MID: 0, FWD: 0 }; for (const id of s.ids) have[grp(P.get(id).pos)]++;
      const need = Object.keys(W.SHAPE).sort((a, b) => (have[a] - W.SHAPE[a] * scale) - (have[b] - W.SHAPE[b] * scale));
      const i = Math.max(0, need.map(g => pros.findIndex(a => POS_GROUP[a.pos] === g)).find(x => x >= 0) ?? 0), a = { ...pros.splice(i, 1)[0] };
      a.name = poolName(s.nation, `academy-name|${s.key}|${k}|${NEXT}`) || a.name;
      const r = rngOf(`academy|${s.key}|${a.name}|${NEXT}`), g = gaussOf(r), kid = r() < W.WONDERKID;
      // The ceiling is soft: a call-up who would pass it lands a few points under it, so a great academy's intake still spreads.
      const raw = base + W.ACADEMY_BASE + s.staffShift + g() * W.ACADEMY_SD + (kid ? W.WONDERKID_UP : 0), top = kid ? W.WONDERKID_TOP : W.ACADEMY_TOP;
      const ovr = Math.round(clamp(raw > top ? top - Math.abs(g()) * 2.5 : raw, 40, top));
      const age = r() < 0.5 ? 17 : 18, born = new Date(Date.UTC(IC.getUTCFullYear() - age, IC.getUTCMonth(), IC.getUTCDate()) - Math.floor(r() * 364 + 1) * 864e5).toISOString().slice(0, 10);
      const id = `p${String(++n).padStart(4, "0")}`, nat = s.nation;
      P.set(id, { id, name: a.name, nat, ovr, born, pos: [a.pos] }); s.ids.push(id); loc.set(id, s.key); newIds.push(id);
      log({ type: "academy", player: id, name: a.name, club: s.key, nat, ovr, age, born, pos: a.pos, kid, why: a.why || (kid ? "a rare talent" : `fills the ${POS_GROUP[a.pos] === "GK" ? "keepers" : POS_GROUP[a.pos].toLowerCase()}`) });
    }
  }
  // 7. NATIONAL SIDES (Moukden and Kirin, 11 December 2026: "they can retire. Pick a replacement for this automatically"):
  // a man who retired leaves his national squad, and his place goes to the best man of that nation at it, as he is after
  // the window, who is not in the squad and not retiring. A bench place is filled at the retired man's own position.
  const gone = new Set(items.filter(i => i.type === "retire").map(i => i.player));
  for (const t of rec.teams.filter(isNat)) {
    if (t.file !== "AVIUM" || !t.squad.some(v => gone.has(idOf(v)))) continue;
    const lab = slotLabels(sposFor, t.formation, t.squad.length, false), inSq = new Set(t.squad.map(idOf).filter(Boolean));
    t.squad.forEach((v, i) => { const id = idOf(v); if (!id || !gone.has(id)) return;
      const l = lab[i] && POSITIONS.includes(lab[i]) ? lab[i] : own(id)[0];
      let best = null, bv = -1;
      const gk = grp(P.get(id).pos) === "GK";
      for (const p of P.values()) { if (p.nat !== t.nation || p.retired || p.world === "arterra" || collegeMen.has(p.id) || gone.has(p.id) || inSq.has(p.id) || (gk && grp(p.pos) !== "GK")) continue;
        const x = ovrAt(p.ovr, own(p.id), l); if (x > bv || (x === bv && p.ovr > best.ovr)) { bv = x; best = p; } }
      if (!best) { log({ type: "note", club: teamKey(t), why: `${pid(id)} retired and ${t.name.trim()} has nobody left to take his place` }); return; }
      inSq.add(best.id);
      log({ type: "national", player: id, name: pid(id), club: teamKey(t), side: t.name.trim(), in: best.id, inName: best.name, ovr: best.ovr, at: bv, place: l, slot: i,
        why: `${pid(id)} retired; ${best.name}, ${bv} at ${l}, is the best ${t.name.trim()} man there not in the squad` }); });
  }
  // 8. EACH CLUB'S WINDOW
  const clubs = NPC.map(s => { xiOf(s); return { key: s.key, name: s.name, code: s.code, league: s.league, nation: s.nation, aim: s.aim, planned: !!s.plan, summary: s.plan?.summary || "",
    before: round1(clubInfo(s.t).xiMean), after: round1(s.xiMean), withOffers: (() => { const off = items.filter(i => i.type === "offer" && i.to === s.key).map(i => i.player);
      if (!off.length) return round1(s.xiMean); const ids = [...off, ...[...s.ids].sort((a, b) => P.get(b).ovr - P.get(a).ovr)].slice(0, s.t.squad.length);
      return round1(mean(arrange(s.t, ids).slice(0, 11).filter(Boolean).map(id => P.get(id).ovr))); })(), balance0: s.bal, balance: s.balance, reserve: s.reserve, spent: s.spent, got: s.got, men: s.ids.length, places: s.t.squad.length }; });
  return { season: NEXT, at: NOW.toISOString(), items, clubs, newPlayers: newIds.map(id => P.get(id)), names: Object.fromEntries([...S.values()].map(s => [s.key, s.name])) };
}

// The bars a rejected item puts on the next run: the same move between the same men and clubs.
function bansOf(dec, prev) {
  const bans = new Set();
  for (const it of prev?.items || []) { const d = dec.get(it.id); if (d?.s !== "reject") continue;
    if (it.type === "deal" || it.type === "offer" || it.type === "free" || it.type === "loan") bans.add(`${it.type}|${it.player}|${it.to}`);
    if (it.type === "retire" || it.type === "release") bans.add(`${it.type}|${it.player}`);
    if (it.type === "academy") bans.add(`academy|${it.club}|${it.name}`); }
  for (const b of prev?.bans || []) bans.add(b);
  return bans;
}

if (cmd === "run") {
  const plans = existsSync(join(WORK, "plans.json")) ? JSON.parse(readFileSync(join(WORK, "plans.json"), "utf8")) : {};
  const prev = existsSync(join(WORK, "window.json")) ? JSON.parse(readFileSync(join(WORK, "window.json"), "utf8")) : null;
  const bans = ARG ? bansOf(readDecisions(ARG), prev) : new Set(prev?.bans || []);
  const win = runWindow(plans, bans); win.bans = [...bans];
  wj("window.json", win);
  // The review page's rows: one per item, with the names it shows.
  mkdirSync(join(WORK, "review"), { recursive: true });
  const nm = (k) => (k ? win.names[k] || rec.teams.find(t => teamKey(t) === k)?.name.trim() || k : "");
  const lg = (k) => (k ? clubTeams.find(t => teamKey(t) === k)?.group || "" : "");
  const posOfItem = (i) => i.pos || posList((P.get(i.player) || win.newPlayers.find(p => p.id === i.player))?.pos).join("/");
  const rows = win.items.filter(i => i.type !== "note" && i.type !== "walk").map(i => ({ ...i, pos: posOfItem(i), fromName: nm(i.from || (i.type === "retire" || i.type === "release" ? i.club : null)), toName: nm(i.to || (i.type === "academy" ? i.club : null)),
    league: lg(i.to || i.club || i.from) }));
  writeFileSync(join(WORK, "review/index.html"), readFileSync(join(ROOT, "test/offseason-review.html"), "utf8").replaceAll("{TITLE}", `${win.season - 1} Offseason`));
  writeFileSync(join(WORK, "review/rows.json"), JSON.stringify({ season: win.season, at: win.at, rows, clubs: win.clubs.map(c => ({ ...c })), walks: win.items.filter(i => i.type === "walk").length }) + "\n");
  const by = (t) => win.items.filter(i => i.type === t);
  const sum = (a, k) => a.reduce((x, i) => x + (i[k] || 0), 0);
  console.log(`window ${win.season}: ${by("deal").length} deals (${M(sum(by("deal"), "fee"))}), ${by("offer").length} offers to editors' clubs (${M(sum(by("offer"), "fee"))}), ${by("free").length} free signings, ${by("loan").length} loans, ${by("walk").length} walked away`);
  console.log(`         ${by("retire").length} retirements, ${by("release").length} releases, ${by("academy").length} academy call-ups (${by("academy").filter(i => i.kid).length} rare talents), ${by("national").length} national squad replacements`);
  for (const n of by("note")) console.log(`  note: ${nm(n.club)}: ${n.why}`);
  const lgs = [...new Set(win.clubs.map(c => c.league))];
  for (const l of lgs) { const cs = win.clubs.filter(c => c.league === l);
    console.log(`  ${l}: eleven ${mean(cs.map(c => c.before)).toFixed(1)} -> ${mean(cs.map(c => c.after)).toFixed(1)}, spent ${M(sum(cs, "spent"))}, took ${M(sum(cs, "got"))}, balances ${M(sum(cs, "balance0"))} -> ${M(sum(cs, "balance"))}`); }
  console.log(`rows in ${join(WORK, "review/rows.json")}`);
  process.exit(0);
}

// ── BENCHLIFT: NPC BENCHES BROUGHT UP TOWARD THEIR ELEVENS ───────────────────────────────────────────────────────────
// Moukden and Kirin, 11 December 2026: "throughout a lot of NPCs clubs, the bench players are too far below the starters, so
// a lot of transfers are detrimental for them. Upgrade them (manipulate rating changelog to match appropriately) on the
// condition that they don't make their national team." Measured that day: NPC benches sat 5.6 under their elevens, editors'
// leagues 3 to 5 (NL2 4.0, Allskyärnskan 3.7). Each man on an NPC bench closes three quarters of the way to his eleven's
// average less 4, never to his national squad's weakest man in his line or past it, and a man in a national squad not at
// all. His changelog rows move with him, so his history ends on his new figure as if he had always been that good.
if (cmd === "benchlift") {
  const INTL = process.env.BL_INTL === "1";
  const dry = REST.includes("--dry") || ARG === "--dry", TARGET = +(process.env.BL_TARGET ?? 2), CLOSE = +(process.env.BL_CLOSE ?? 0.75);
  // BL_SCOPE=editors lifts the editors' leagues instead (Moukden and Kirin, 11 December 2026: "lift the editor leagues too"):
  // every club of a nation an editor runs, never a college club or an Arterra one.
  const scope = process.env.BL_SCOPE === "editors" ? rec.teams.filter(t => !isNat(t) && t.group && DIRECT.has(t.nation) && !COLLEGE.has(t.group) && t.file !== "ARTERRA" && t.world !== "arterra") : npcTeams;
  const capped = new Set(), natMin = new Map();
  for (const t of rec.teams.filter(t => t.file === "AVIUM")) { const m = {};
    for (const v of t.squad) { const id = idOf(v), p = id && P.get(id); if (!p) continue; capped.add(id); const g = grp(p.pos); m[g] = Math.min(m[g] ?? 99, p.ovr); }
    natMin.set(t.nation, m); }
  const lift = new Map(); let held = 0;
  for (const t of scope) { const ids = t.squad.map(idOf).filter(Boolean), sq = arrange(t, ids), xi = sq.slice(0, 11).filter(Boolean);
    if (!xi.length) continue; const xm = mean(xi.map(id => P.get(id).ovr));
    // BL_INTL=1 lifts the bench's internationals too, with no cap (Moukden and Kirin, 11 December 2026: "lift the bench
    // internationals too"); a man outside his national squad is still held under it.
    for (const id of sq.slice(11).filter(Boolean)) { const p = P.get(id); if (!p || (capped.has(id) && !INTL) || collegeMen.has(id) || p.retired) continue;
      const gap = xm - TARGET - p.ovr; if (gap <= 0) continue;
      let d = Math.round(CLOSE * gap); const cap = capped.has(id) ? null : natMin.get(p.nat)?.[grp(p.pos)];
      if (cap != null && p.ovr + d > cap - 1) { held++; d = Math.max(0, cap - 1 - p.ovr); }
      if (d > 0) lift.set(id, { d, club: t.name.trim(), name: p.name, from: p.ovr, to: p.ovr + d }); } }
  // The records, through the draft so traits follow the rating as they do for any change.
  let d = null; for (const [id, x] of lift) d = draftWith(d, rec, id, { ovr: x.to }, "players");
  const next = applyDraft(rec, d);
  // The changelog: every row of a lifted man, by his id (by name where an old row has none), moved by his lift.
  const CL = join(ROOT, "public/avium/pstats/changelog.tsv"), lines = readFileSync(CL, "utf8").split("\n"), head = lines[0].split("\t");
  const ci = (k) => head.indexOf(k), iO = ci("OLD"), iN = ci("NEW"), iR = ci("RID"), iP = ci("PLAYER");
  // An old row with no id is matched by name only where one man in the records carries that name.
  const nameCount = new Map(); for (const p of rec.players) nameCount.set(nameKey(p.name), (nameCount.get(nameKey(p.name)) || 0) + 1);
  const byName = new Map([...lift].filter(([, x]) => nameCount.get(nameKey(x.name)) === 1).map(([id, x]) => [nameKey(x.name), id])); let rows = 0; const shifted = new Set();
  for (let i = 1; i < lines.length; i++) { if (!lines[i]) continue; const c = lines[i].split("\t");
    const id = c[iR] ? (lift.has(c[iR]) ? c[iR] : null) : byName.get(nameKey(c[iP]));
    if (!id) continue; const x = lift.get(id); c[iO] = String(+c[iO] + x.d); c[iN] = String(+c[iN] + x.d); lines[i] = c.join("\t"); rows++; shifted.add(id); }
  const by = new Map(); for (const x of lift.values()) by.set(x.d, (by.get(x.d) || 0) + 1);
  console.log(`${lift.size} men lifted (${[...by].sort((a, b) => a[0] - b[0]).map(([k, v]) => `+${k} x${v}`).join(", ")}), ${held} held under their national squads; ${rows} changelog rows moved for ${shifted.size} men`);
  const gapOf = (players) => { const PP = new Map(players.map(p => [p.id, p])), g = [];
    for (const t of scope) { const ids = t.squad.map(idOf).filter(Boolean), sq = arrange(t, ids), xi = sq.slice(0, 11).filter(Boolean), bn = sq.slice(11).filter(Boolean);
      if (xi.length && bn.length) g.push(mean(xi.map(id => PP.get(id).ovr)) - mean(bn.map(id => PP.get(id).ovr))); } return mean(g); };
  console.log(`${process.env.BL_SCOPE === "editors" ? "Editors'" : "NPC"} bench under its eleven: ${gapOf(rec.players).toFixed(2)} -> ${gapOf(next.players).toFixed(2)}`);
  if (process.env.BL_TOP) for (const [id, x] of [...lift].sort((a, b) => b[1].d - a[1].d).slice(0, +process.env.BL_TOP)) console.log(`  ${x.club}: ${x.name} ${x.from} -> ${x.to}, ${ageNow(P.get(id))}`);
  if (!dry) { writeFileSync(join(ROOT, "src/data/players.json"), dumpRecords(next.players)); writeFileSync(CL, lines.join("\n"));
    wj("benchlift.json", Object.fromEntries(lift)); }
  else console.log("(dry run: nothing written)");
  process.exit(0);
}

// ── REROOM: OPEN OFFSEASON OFFERS GIVEN THE RELEASES THEY NEED ───────────────────────────────────────────────────────
// For offers already filed: every open one from the offseason window whose NPC club would be overfull gets its releases,
// then each is checked as an accept would check it.
if (cmd === "reroom") {
  const reqs = rj("src/data/requests.json", []), dry = REST.includes("--dry") || ARG === "--dry";
  const npcKey = (k) => { const t = rec.teams.find(x => teamKey(x) === k); return t && !isNat(t) && !Object.values(editors.editors || {}).some(n => n.includes(t.nation)) ? t : null; };
  const held = new Set(reqs.flatMap(r => (r.locks || []).filter(l => l.startsWith("p:")).map(l => l.slice(2))));
  const h = { labels: (t) => slotLabels(sposFor, t.formation, t.squad.length, !isNat(t)), fit: posFitCost, ovr: (id) => (P.get(id)?.ovr ?? 0), pos: (id) => posList(P.get(id)?.pos) };
  let n = 0;
  for (const r of reqs) {
    if (r.declined || r.kind !== "deal" || !String(r.note || "").startsWith("Offseason window")) continue;
    for (const k of r.sides || []) { const t = npcKey(k); if (!t) continue;
      for (const id of releasesFor(t, r, held)) { r.moves.push({ kind: "player", id, to: null }); r.locks = [...(r.locks || []), `p:${id}`]; held.add(id); n++;
        console.log(`${r.id} ${t.name.trim()}: releases ${P.get(id).name} (${P.get(id).ovr}) to make room`); } }
    const plan = dealPlan(rec, null, { sides: r.sides, moves: r.moves }, h);
    if (plan.errors?.length || plan.need?.length) console.log(`${r.id} ${r.names?.[r.team] || r.team}: still fails: ${(plan.errors || []).join("; ") || "no room"}`);
  }
  if (n && !dry) writeFileSync(join(ROOT, "src/data/requests.json"), JSON.stringify(reqs, null, 1) + "\n");
  console.log(`${n} releases added${dry ? " (dry run: nothing written)" : ""}`); process.exit(0);
}

// ── RENATIONAL: A NATIONAL PLACE THE WINDOW GAVE A COLLEGE MAN, GIVEN AGAIN ───────────────────────────────────────────
// Moukden and Kirin, 11 December 2026: "the replacements cant be ANCC PLAYERS". For a window already applied: each national
// place it filled with a man now at a college club goes to the best man of that nation at it who is not; where there is
// nobody, the man who retired comes back for it (a free agent, as the window left him), as he would have played on.
if (cmd === "renational") {
  const win = JSON.parse(readFileSync(join(WORK, "window.json"), "utf8")); let n = 0;
  for (const it of win.items.filter(i => i.type === "national")) {
    const t = rec.teams.find(x => teamKey(x) === it.club), i = t ? t.squad.findIndex(v => idOf(v) === it.in) : -1;
    if (i < 0 || !collegeMen.has(it.in)) continue;
    const lab = slotLabels(sposFor, t.formation, t.squad.length, false), l = lab[i] && POSITIONS.includes(lab[i]) ? lab[i] : own(it.in)[0], gk = grp(P.get(it.in).pos) === "GK";
    const inSq = new Set(t.squad.map(idOf).filter(Boolean)); let best = null, bv = -1;
    for (const p of P.values()) { if (p.nat !== t.nation || p.retired || p.world === "arterra" || collegeMen.has(p.id) || inSq.has(p.id) || (gk && grp(p.pos) !== "GK")) continue;
      const x = ovrAt(p.ovr, own(p.id), l); if (x > bv || (x === bv && p.ovr > best.ovr)) { bv = x; best = p; } }
    const back = !best && rec.players.find(p => p.id === it.player);
    if (!best && !back) { console.log(`${t.name.trim()}: nobody for ${it.inName}'s place; left as it is`); continue; }
    const to = best ? best.id : back.id, v = t.squad[i]; t.squad[i] = typeof v === "object" && v ? { ...v, id: to } : to; n++;
    if (back) { delete back.retired; console.log(`${t.name.trim()}: ${it.inName} (college) -> ${back.name} comes out of retirement, nobody else`); }
    else console.log(`${t.name.trim()}: ${it.inName} (college) -> ${best.name}, ${bv} at ${l}`);
  }
  if (n && !REST.includes("--dry") && ARG !== "--dry") { writeFileSync(join(ROOT, "src/data/teams.json"), dumpRecords(rec.teams)); writeFileSync(join(ROOT, "src/data/players.json"), dumpRecords(rec.players)); }
  console.log(`${n} national places given again`); process.exit(0);
}

// ── APPLY ───────────────────────────────────────────────────────────────────────────────────────────────────────────
// Every item not rejected, in the window's order, each as the registry would make it (dealPlan and dealMoney): a deal or a
// free signing with the man it makes room for released in the same deal, a loan, a release, a retirement, an academy man
// added and placed. Whatever no longer goes through (a man moved meanwhile, a club short) is skipped and said.
if (cmd === "apply") {
  const dry = REST.includes("--dry") || ARG === "--dry";
  const win = JSON.parse(readFileSync(join(WORK, "window.json"), "utf8")), dec = readDecisions(dry && ARG === "--dry" ? null : ARG);
  const h = { labels: (t) => slotLabels(sposFor, t.formation, t.squad.length, !isNat(t)), fit: posFitCost, ovr: (id) => (P.get(id)?.ovr ?? 0), pos: (id) => posList(P.get(id)?.pos) };
  const fin = { books: BOOKS, balance: new Map(balance), value: (id) => val0(id), pickValue: null, draft: null, loans: loans.map(l => ({ ...l })), over: true };
  function val0(id) { const p = P.get(id); return p ? valueNow(p) : 0; }
  let d = null; const effects = [], done = [], skipped = [], steps = [];
  const take = (it, deal, extra) => {
    const plan = dealPlan(rec, d, deal, h);
    if (plan.errors?.length || plan.need?.length) { skipped.push(`${it.id} ${it.type} ${it.name}: ${(plan.errors || []).join("; ") || "no room"}`); return false; }
    const pay = dealMoney(applyDraft(rec, d), plan, fin);
    if (pay.errors.length) { skipped.push(`${it.id} ${it.type} ${it.name}: ${pay.errors.join("; ")}`); return false; }
    const e = dealEffect(plan, pay); spend(fin, e);
    steps.push({ type: it.type, before: d, after: plan.d, effect: e }); d = plan.d; effects.push(e); done.push(it.id); if (extra) extra(); return true;
  };
  const newMen = new Map((win.newPlayers || []).map(p => [p.id, p]));
  for (const it of win.items) {
    const x = dec.get(it.id); if (x?.s === "reject" || it.type === "walk" || it.type === "note") continue;
    const fee = x?.fee != null && x.fee !== "" ? Math.round(+x.fee) : it.fee;
    const out = (it.out || []).map(o => ({ kind: "player", id: o.id, to: null }));
    if (it.type === "deal") take(it, { sides: [it.to, it.from], moves: [{ kind: "player", id: it.player, to: it.to, ...(fee ? { fee } : null) }, ...out] });
    else if (it.type === "free") take(it, { sides: [it.to], moves: [{ kind: "player", id: it.player, to: it.to }, ...out] });
    else if (it.type === "loan") take(it, { sides: [it.to, it.from], moves: [{ kind: "player", id: it.player, to: it.to, loan: true }] });
    else if (it.type === "release") take(it, { sides: [it.club], moves: [{ kind: "player", id: it.player, to: null }] });
    else if (it.type === "retire") {
      if (it.club && !take(it, { sides: [it.club], moves: [{ kind: "player", id: it.player, to: null }] })) continue;
      if (!it.club) done.push(it.id);
      const before = d; d = draftWith(d, rec, it.player, { retired: true }, "players"); steps.push({ type: "retire", before, after: d, effect: null });
    } else if (it.type === "academy") {
      const p = newMen.get(it.player); if (!p) { skipped.push(`${it.id} academy ${it.name}: not in the window`); continue; }
      P.set(p.id, p);
      const before = d; d = { v: 1, players: {}, ...(d || {}), add: { ...(d?.add || {}), players: [...(d?.add?.players || []), { id: p.id, name: p.name, nat: p.nat, ovr: p.ovr, born: p.born, pos: p.pos }] } };
      steps.push({ type: "academy", before, after: d, effect: null });
      take(it, { sides: [it.club], moves: [{ kind: "player", id: p.id, to: it.club }] });
    }
  }
  // Offers go to the editors' Requests, as the app files a deal for another owner's club (src/data/rules.js): the overseer
  // makes them for the NPC club; the editor accepts, counters or declines.
  const owners = (k) => { const t = rec.teams.find(x => teamKey(x) === k); return Object.entries(editors.editors || {}).filter(([, n]) => n.includes(t.nation)).map(([u]) => u)
    .concat(Object.entries(editors.clubs || {}).filter(([, n]) => n.includes(t.nation)).map(([u]) => u)); };
  const over = (editors.overseers || [])[0] || "", tName = (k) => rec.teams.find(x => teamKey(x) === k)?.name.trim() || k;
  const requests = rj("src/data/requests.json", []), newReq = [], pending = [];
  for (const it of win.items.filter(i => i.type === "offer")) {
    const x = dec.get(it.id); if (x?.s === "reject") continue;
    const fee = x?.fee != null && x.fee !== "" ? Math.round(+x.fee) : it.fee;
    if (where.get(it.player) !== it.from) { skipped.push(`${it.id} offer ${it.name}: no longer at ${tName(it.from)}`); continue; }
    newReq.push({ by: over, at: NOW.toISOString(), approved: [], id: hash(`offer|${it.player}|${it.to}|${win.at}`).toString(16).padStart(8, "0").slice(0, 8), kind: "deal", team: it.to, teamName: tName(it.to),
      sides: [it.to, it.from], names: { [it.to]: tName(it.to), [it.from]: tName(it.from) }, moves: [{ kind: "player", id: it.player, to: it.to, fee }], rounds: 1,
      needs: { [it.from]: owners(it.from) }, locks: [`p:${it.player}`], note: `Offseason window ${win.season}: ${it.why}` });
    done.push(it.id);
  }
  const next = applyDraft(rec, d);
  { const held = new Set([...requests, ...newReq].flatMap(r => (r.locks || []).filter(l => l.startsWith("p:")).map(l => l.slice(2))));
    for (const r of newReq) { const t = next.teams.find(x => teamKey(x) === r.team); if (!t) continue;
      for (const id of releasesFor(t, r, held)) { r.moves.push({ kind: "player", id, to: null }); r.locks.push(`p:${id}`); held.add(id); } } }
  // National squads: each retired man's place to the man the window picked, unless that man has since gone.
  for (const it of win.items.filter(i => i.type === "national")) {
    const x = dec.get(it.id); if (x?.s === "reject") continue;
    const t = next.teams.find(tt => teamKey(tt) === it.club), np = next.players.find(p => p.id === it.in);
    const i = t ? t.squad.findIndex(v => idOf(v) === it.player) : -1;
    if (i < 0 || !np || np.retired || t.squad.some(v => idOf(v) === it.in)) { skipped.push(`${it.id} national ${it.name}: no longer goes`); continue; }
    const v = t.squad[i]; t.squad[i] = typeof v === "object" && v ? { ...v, id: it.in } : it.in; done.push(it.id);
  }
  // The trades log, a deal at a time so each keeps its own number; the books' rows with BY "offseason".
  const oldTrades = parseTrades(rd(TRADES_FILE, "")); let first = oldTrades.reduce((n, r) => Math.max(n, r.deal || 0), 0) + 1; const addTrades = [];
  // Never a new man or a man retiring (src/data/trades.js): an academy call-up and a retirement write no row.
  for (const st of steps) { if (st.type === "academy" || st.type === "retire") continue;
    const a = applyDraft(rec, st.before), b = applyDraft(rec, st.after);
    const rows = tradeRows(a, b, { season: WC ?? IC.getUTCFullYear(), now: NOW, by: "offseason", first, trends, money: st.effect ? [st.effect] : [], form, slotsFor });
    if (rows.length) { addTrades.push(...rows); first = Math.max(...rows.map(r => r.deal)) + 1; } }
  const names = new Map(next.teams.map(t => [teamKey(t), t.name.trim()]));
  const addLedger = effects.flatMap(e => e.ledger || []).map(r => ({ season: WC ?? IC.getUTCFullYear(), date: NOW.toISOString(), team: r.team, club: names.get(r.team) || "", line: r.line, amount: r.amount, ref: r.ref || "", by: "offseason" }));
  const lent = effects.flatMap(e => e.lent || []).map(l => ({ id: l.id, from: l.from, to: l.to, at: NOW.toISOString(), due: null }));
  console.log(`${done.length} items through, ${skipped.length} skipped; ${addTrades.length} trades log rows, ${addLedger.length} ledger rows, ${lent.length} loans, ${newReq.length} offers to editors' clubs`);
  if (skipped.length) console.log(skipped.join("\n"));
  if (dry) { console.log("(dry run: nothing written)"); process.exit(0); }
  writeFileSync(join(ROOT, "src/data/players.json"), dumpRecords(next.players));
  writeFileSync(join(ROOT, "src/data/teams.json"), dumpRecords(next.teams));
  if (addLedger.length) writeFileSync(join(ROOT, FINANCE_FILE), dumpLedger([...ledger, ...addLedger]));
  if (addTrades.length) writeFileSync(join(ROOT, TRADES_FILE), dumpTrades([...oldTrades, ...addTrades]));
  if (lent.length) writeFileSync(join(ROOT, LOANS_FILE), JSON.stringify([...loans, ...lent], null, 1) + "\n");
  if (newReq.length) writeFileSync(join(ROOT, "src/data/requests.json"), JSON.stringify([...requests, ...newReq], null, 1) + "\n");
  wj("applied.json", { at: NOW.toISOString(), done, skipped });
  console.log("written: players.json, teams.json" + (addLedger.length ? ", finance.tsv" : "") + (addTrades.length ? ", trades.tsv" : "") + (lent.length ? ", loans.json" : "") + (newReq.length ? ", requests.json" : ""));
  console.log("next: node test/records.mjs export && node test/records.mjs check && node test/finance.mjs check");
  process.exit(0);
}
console.error(`unknown command ${cmd}`); process.exit(1);
