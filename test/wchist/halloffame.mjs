// THE HALL OF FAME BY RULE (user, 6 December 2026): a retired man goes in if his career weighted average rating is above
// HOF_WAVG and his peak rating above HOF_WOVR, or his peak rating is above HOF_PEAK. The weighted average is the Players page's (uxWAvg in
// src/App.tsx, career): every season's RTG board, an international competition's rating as it stands at one and a half
// times its minutes, a league's put on the top-level scale by its strength (its clubs' best elevens now), a cup's at half
// its minutes, each man drawn towards his position's mean by 900 minutes. Inducted in the in-RP year it is done.
//
//   node test/wchist/halloffame.mjs [--dry]
import fs from "fs";
import { seasonTsv } from "../../src/data/seasonfile.js";
import { icNow } from "../../src/data/icclock.js";
const dry = process.argv.includes("--dry"), P = "public/avium/pstats/";
const fold = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const PL = JSON.parse(fs.readFileSync("src/data/players.json", "utf8")), TM = JSON.parse(fs.readFileSync("src/data/teams.json", "utf8"));
const LGS = JSON.parse(fs.readFileSync("src/data/leagues.json", "utf8"));
const ovr = new Map(PL.map(r => [r.id, r.ovr])), idOf = (v) => (v && typeof v === "object" ? v.id : v);
const now = new Map(LGS.flatMap(l => (l.formerly || []).map(f => [f, l.name])));
const college = new Set(LGS.filter(l => l.college).flatMap(l => [l.name, ...(l.formerly || [])]));
// Each league's strength: its clubs' best elevens, the national sides and Arterra's apart.
const lg = new Map(), clubLeague = new Map();
for (const t of TM) {
  if (["AVIUM", "ARTERRA"].includes(t.file) || t.removed || college.has(t.group)) continue;
  clubLeague.set(t.code, t.group);
  const o = (t.squad || []).map(v => ovr.get(idOf(v))).filter(Number.isFinite).sort((a, b) => b - a).slice(0, 11);
  if (!o.length) continue;
  const a = lg.get(t.group) || { n: 0, s: 0 }; a.n++; a.s += o.reduce((x, y) => x + y, 0) / o.length; lg.set(t.group, a);
}
const cups = new Map();
for (const l of LGS) {
  const pairs = [...(l.cup ? [l.cup] : []), ...(l.conferences || []).filter(c => c.cup).map(c => c.cup)];
  for (const c of pairs) { const a = lg.get(l.name); if (!a) continue; const b = cups.get(c) || { n: 0, s: 0 }; b.n += a.n; b.s += a.s; cups.set(c, b); }
}
const NAMED = { nl1: "Nichirin League One", nl2: "Nichirin League Two", wc: "World Cup", stsc: "Sei'i Tai Shogun Cup", cwc: "Club World Cup",
  cws: "Club World Shield", kc: "Karjanian Cup", kpl: "Karjanian Premier League", lyb: "Liga-ye Bālande", jym: "Jām-e Mellī",
  ao: "Alemannische Oberliga", "2ao": "2. Alemannische Oberliga", "3l": "3. Liga", "1aa": "1. Alemannische Amateursliga", ca: "Championnat Arvernois",
  pd: "Primera División", epl: "Elvesterian Premier League", apl: "Antiqan Premier League", anc: "Antiqan National Cup", ncup: "Northern Cup",
  scup: "Southern Cup", afv: "AFV-Pokal", natl: "Nations League", wcq: "World Cup Qualifiers" };
const INTL = new Set(["World Cup", "World Cup Qualifiers", "Nations League", "Club World Cup", "Club World Shield"]);
const tle = (v, S) => 6.902 + Math.max(0.1, 0.522 + 0.0212 * (S - 78.5)) * (v - 6.7) + 0.0167 * (S - 78.5);
const acc = new Map();
for (const dir of fs.readdirSync(P).filter(d => fs.statSync(P + d).isDirectory())) {
  for (const f of fs.readdirSync(P + dir).filter(f => /\.json$/.test(f))) {
    const d = JSON.parse(fs.readFileSync(P + dir + "/" + f, "utf8")), tsv = seasonTsv(d); if (!tsv) continue;
    const lines = tsv.split("\n").filter(Boolean).map(l => l.split("\t")), head = lines[0];
    const at = head.indexOf("RTG"), start = head.lastIndexOf("#", at), cols = head.slice(start, at + 1);
    const ci = (h) => cols.indexOf(h), body = lines.slice(1).map(r => r.slice(start, at + 1)).filter(r => r[ci("PLAYER")]);
    let comp = NAMED[dir];
    if (!comp) {   // a league no folder names: its clubs vote
      const v = new Map(); for (const r of body) { const g = clubLeague.get(r[ci("TEAM")]); if (g) v.set(g, (v.get(g) || 0) + 1); }
      comp = [...v].sort((a, b) => b[1] - a[1])[0]?.[0];
    }
    comp = now.get(comp) || comp; if (!comp) continue;
    for (const r of body) {
      const gp = +r[ci("GP")] || 0, min = (ci("MIN") >= 0 ? +r[ci("MIN")] : 0) || gp * 80, rv = +r[ci("RTG")];
      if (!min || !rv) continue;
      let v, w;
      if (INTL.has(comp)) { v = rv; w = 1.5 * min; }
      else { const c = cups.get(comp), a = c || lg.get(comp); if (!a) continue; v = tle(rv, a.s / a.n); w = (c ? 0.5 : 1) * min; }
      const k = fold(r[ci("PLAYER")]), x = acc.get(k) || { num: 0, w: 0, min: 0, bands: {} };
      x.num += v * w; x.w += w; x.min += min; const b = r[ci("POS")]; x.bands[b] = (x.bands[b] || 0) + min; acc.set(k, x);
    }
  }
}
const band = (x) => Object.entries(x.bands).sort((p, q) => q[1] - p[1])[0]?.[0];
const pri = {};
for (const x of acc.values()) if (x.min >= 900) { const b = band(x), p = pri[b] || (pri[b] = { s: 0, n: 0 }); p.s += x.num / x.w; p.n++; }
const all = Object.values(pri).reduce((a, p) => ({ s: a.s + p.s, n: a.n + p.n }), { s: 0, n: 0 }), mean = all.n ? all.s / all.n : 6.8;
const wavg = (k) => { const x = acc.get(k); if (!x) return null; const p = pri[band(x)], m = p ? p.s / p.n : mean; return (x.num + 900 * m) / (x.w + 900); };
// "Given SURNAME" as the boards print it.
const disp = (r) => r.surname ? r.name.slice(0, r.name.length - r.surname.length).trim() + " " + r.surname
  : r.name.split(" ").map(w => (w.length > 1 && w === w.toUpperCase() && /\p{L}/u.test(w) ? w.split(/([-'’])/).map(x => x.charAt(0) + x.slice(1).toLowerCase()).join("") : w)).join(" ");
const year = icNow().getUTCFullYear();
// The standard (user, 6 December 2026: "increase the standard for HOF, so that only ~30 people are in it right now"),
// a man who never played a minute never in it. Rule-made inductions are redrawn each run; one made by hand (another year)
// stays.
const W = +(process.env.HOF_WAVG || 7.2), WO = +(process.env.HOF_WOVR || 82), PO = +(process.env.HOF_PEAK || 87);
const rows = PL.filter(r => r.retired).map(r => ({ r, v: wavg(fold(disp(r))) }));
if (process.argv.includes("--grid")) {
  for (const [w, wo, po] of [[7.1, 82, 88], [7.2, 82, 88], [7.2, 83, 89], [7.25, 83, 89], [7.3, 82, 89], [7.2, 84, 90], [7.3, 84, 90], [7.15, 85, 90], [7.25, 84, 89], [7.35, 83, 90]])
    console.log(w, wo, po, rows.filter(({ r, v }) => v != null && ((v > w && r.ovr > wo) || r.ovr > po)).length);
  process.exit();
}
const inn = [];
for (const { r, v } of rows) {
  if (r.hof === year) delete r.hof;
  if (v != null && ((v > W && r.ovr > WO) || r.ovr > PO)) { if (!r.hof) r.hof = year; }
  if (r.hof) inn.push([disp(r), r.nat, r.ovr, v?.toFixed(2) ?? "–", r.hof]);
}
inn.sort((a, b) => b[2] - a[2]);
console.log({ W, WO, PO, inTheHall: inn.length }); console.log(inn.map(x => x.join(" ")).join("\n"));
if (!dry) { fs.writeFileSync("src/data/players.json", "[\n" + PL.map(r => JSON.stringify(r)).join(",\n") + "\n]\n"); console.log("written"); }
