// THE MOCK'S DATA (DESIGN.md "Finances and fees"): what the four screens draw, cut from the model's books of every club.
// The deals on the Trades screens are samples: the men, values and wages are real, the fees are examples.
//
//   node design/mock/finance/prep.mjs [deals.json]      writes design/mock/finance/data.js (window.FIN = ...)
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { F, books } from "./model.mjs";

const HERE = fileURLToPath(new URL(".", import.meta.url));
const B = books();
const by = (code, nation = "NCH") => B.clubs.find(c => c.code === code && c.nation === nation);
const lite = (c) => ({ id: c.id, code: c.code, name: c.name, league: c.league, city: c.city, place: c.place, of: c.of, capacity: c.capacity, crowd: c.crowd,
  following: c.following, share: c.share, lines: c.lines, income: c.income, costs: c.costs, result: c.result, value: c.value, ovr: c.ovr });
const NL1 = "Nichirin League One", FOCUS = "SPK", OTHER = "SHZ";
const league = B.clubs.filter(c => c.league === NL1).sort((a, b) => a.place - b.place).map(lite);
const avg = (k) => Math.round(league.reduce((a, c) => a + c.lines[k], 0) / league.length);
const focus = by(FOCUS), other = by(OTHER);
const pickOf = (c) => { const two = B.clubs.filter(x => x.league === "Nichirin League Two").length; return c.league === NL1 ? two + (c.of - c.place + 1) : c.of - c.place + 1; };
const pickValue = (n) => Math.round((F.PICK_FIRST - (F.PICK_FIRST - F.PICK_LAST) * (n - 1) / 43) / 1e5) * 1e5;
const club = (c) => ({ ...squad(c), cityPop: c.cityPop, follow: c.follow, home: c.home, where: c.where.slice(0, 8), ticket: c.ticket, year: c.year, runs: c.runs, wealth: c.wealth, fill: c.fill });
const squad = (c) => ({ ...lite(c), manager: c.manager, pick: pickOf(c), pickValue: pickValue(pickOf(c)),
  men: c.men.map(m => ({ id: m.id, name: m.name, pos: m.pos, ovr: m.ovr, age: m.age, value: m.value, wage: m.wage })) });

// The sample log: deals from a file of proposals when one is given ({ deals: [{ id, name, pos, age, ovr, val, frm, to, fee }] }).
let log = [];
const src = process.argv[2];
if (src && existsSync(src)) {
  const T = JSON.parse(readFileSync(src, "utf8"));
  log = T.deals.slice(0, 40).map((d, i) => ({ n: 40 - i, name: d.name, pos: d.pos, age: d.age, ovr: d.ovr, value: d.val * 1e6, fee: d.fee * 1e6, from: d.frm, to: d.to,
    fromName: by(d.frm)?.name, toName: by(d.to)?.name }));
}
const deals1935 = new Set(readFileSync(join(HERE, "../../../public/avium/pstats/trades.tsv"), "utf8").split(/\r?\n/).slice(1).map(r => r.split("\t")).filter(c => c[1] === "1935").map(c => c[0])).size;
const data = {
  focus: club(focus), toyama: club(by("TOY")),
  other: squad(other), league, leagueName: NL1,
  leagueAvg: Object.fromEntries(Object.keys(focus.lines).map(k => [k, avg(k)])),
  leagues: B.leagues.map(l => { const cs = B.clubs.filter(c => c.league === l.name); return { name: l.name, nation: l.nation, tier: l.tier, clubs: l.clubs, quality: l.quality, pull: l.pull, pot: l.pot,
    income: cs.reduce((a, c) => a + c.income, 0), red: cs.filter(c => c.result < 0).length, scale: l.scale }; }).filter(l => l.clubs >= 4).sort((a, b) => b.income - a.income),
  log, deals1935, F: { BAND: F.BAND, WAGE_SHARE: F.WAGE_SHARE },
};
writeFileSync(join(HERE, "data.js"), "window.FIN = " + JSON.stringify(data) + ";\n");
console.log("data.js", league.length, "clubs,", data.leagues.length, "leagues,", log.length, "log rows; focus", focus.name, "pick", data.focus.pick, "other", other.name, "pick", data.other.pick);
