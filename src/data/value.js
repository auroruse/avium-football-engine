// WHAT A PLAYER IS WORTH: a transfer value in dollars, the unit the Avium Map's national statistics use, at modern
// scale. Worked out whenever it is shown and never stored, so it follows a man's rating and age on its own (the user,
// 9 Oct 2026). Seven things set it: his rating, his age, his position, how his rating moved at the last refreshes, the
// strength of the league his club plays in, his recent form and whether he is out for a long time hurt (28 Nov 2026).
// The last two come from src/data/form.json, written by test/form.mjs. The app (a player's page) and test/values.mjs (the report) both read
// the five off the records through valueContext and trendsOf below, so the two always give the same figure.
import { ageOf } from "./icclock.js";
import { posList } from "./positions.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Rating: dollars at each anchor, read between them on a log scale, so the top end climbs the way a market does. Redrawn
// 28 November 2026 (Moukden and Kirin: "a bit inflated at the top, a bit too low at the middle (89 rated Van Antwerp,
// only 70m???)"): the 75s to 89s worth about double what they were. Above 90 it climbs steeply again ("steepen the top",
// after Transfermarkt put real 91s at about 1.4 times a 90).
const BASE = [[35, 10e3], [40, 25e3], [50, 100e3], [60, 600e3], [65, 1.5e6], [70, 3.5e6], [75, 10e6], [80, 25e6], [85, 55e6],
              [88, 80e6], [90, 100e6], [91, 133e6], [93, 161e6], [99, 230e6]];
const onCurve = (curve, ovr) => {
  let i = 1;
  while (i < curve.length - 1 && ovr > curve[i][0]) i++;
  const [a, va] = curve[i - 1], [b, vb] = curve[i];
  return Math.exp(Math.log(va) + (ovr - a) * (Math.log(vb) - Math.log(va)) / (b - a));
};
export const valueBase = (ovr) => onCurve(BASE, ovr);
// The curve the wages were set on (src/data/finance.js), kept as it was so redrawing values moves no wage.
const WAGE_BASE = [[35, 10e3], [40, 20e3], [50, 60e3], [60, 250e3], [70, 1.2e6], [75, 4e6], [80, 12e6], [87, 50e6], [93, 150e6]];
export const wageBase = (ovr) => onCurve(WAGE_BASE, ovr);

// Age: full value from 24 to 27 and falling fast after 28; a keeper ages two years slower. A young man already good for
// his age is worth more than the same rating at 27.
const DECLINE = { 28: 0.9, 29: 0.8, 30: 0.68, 31: 0.55, 32: 0.43, 33: 0.33, 34: 0.25, 35: 0.18, 36: 0.13, 37: 0.09 };
const YOUTH = { 17: 0.9, 18: 0.8, 19: 0.65, 20: 0.5, 21: 0.35, 22: 0.2, 23: 0.1 };
export function ageFactor(age, ovr, gk) {
  const a = gk ? age - 2 : age;
  if (a >= 38) return 0.06;
  if (a >= 28) return DECLINE[a];
  if (a >= 24) return 1;
  return 1 + 0.8 * YOUTH[Math.max(17, a)] * clamp((ovr - 60) / 25, 0, 1);
}

// Position: keepers worth least, then defenders and midfielders, attacking midfielders and wingers, forwards most.
// Defenders x0.95 and keepers x0.75 since 28 November 2026 (an 89 centre-back was worth half an 89 striker); the wages
// keep the old weights (WAGE_POS).
const POS = { GK: 0.75, DEF: 0.95, MID: 1, ATT: 1.1, FWD: 1.2 };
const WAGE_POS = { GK: 0.6, DEF: 0.85, MID: 1, ATT: 1.1, FWD: 1.2 };
export const posGroup = (p) => {
  const s = String(p || "").toUpperCase();
  return s === "GK" ? "GK" : /^(CB|LB|RB|LWB|RWB|SW|DEF)$/.test(s) ? "DEF" : /^(AM|LW|RW|CAM|LAM|RAM)$/.test(s) ? "ATT"
    : /^(ST|CF|SS|FWD|LS|RS)$/.test(s) ? "FWD" : "MID";
};

// Trend: what his rating did, net, at the last refreshes.
const trendFactor = (net) => (net >= 4 ? 1.3 : net >= 2 ? 1.15 : net <= -4 ? 0.8 : net <= -2 ? 0.9 : 1);

// League: its clubs' average rating, from x0.6 at 55 and below to x1.15 at 80 and above; a man with no club x0.85.
const leagueFactor = (mean) => (mean == null ? 0.85 : 0.6 + 0.55 * clamp((mean - 55) / 25, 0, 1));

// Form: how far his match ratings this year and last ran above or below a man of his rating, in standard deviations
// (form.json `f`): above, worth 35% a deviation up to x1.8 (Moukden and Kirin, 28 November 2026: "Make form matter
// more"); below, 20% a deviation down to x0.7, so one poor year does not halve a good player.
const formFactor = (f) => ((+f || 0) >= 0 ? Math.min(1.8, 1 + 0.35 * (+f || 0)) : Math.max(0.7, 1 + 0.2 * +f));
// A long injury: the share of a year he is still out (form.json `out`) takes up to half his value, all of it at a year.
const outFactor = (out) => 1 - 0.5 * clamp(+out || 0, 0, 1);

// To the nearest $100K, $10K under a million, $100 under ten thousand: fine enough that two men a point or a game of
// form apart read apart (Moukden and Kirin, 28 November 2026, on two figures: "all of the values lack variation and are
// multiples of 10"), coarse enough that $12,384,551 is not claimed.
const roundV = (v) => { if (!(v > 0)) return 0; const p = v >= 1e6 ? 1e5 : v >= 1e4 ? 1e4 : 100; return Math.max(p, Math.round(v / p) * p); };

// Everything but the rating, multiplied, eased above x1 (1 + 0.75 ln m): youth, position, a strong league and form each
// count, but stacked on a 93 they no longer make him worth twice his rating's figure.
const ease = (m) => (m <= 1 ? m : 1 + 0.75 * Math.log(m));

// { ovr, age, pos, trend, leagueMean, form, out } -> dollars, or null without a rating.
export function valueOf({ ovr, age = null, pos = null, trend = 0, leagueMean = null, form = 0, out = 0 }) {
  if (ovr == null || !Number.isFinite(+ovr)) return null;
  const g = posGroup(pos);
  return roundV(valueBase(+ovr) * ease((age == null ? 1 : ageFactor(age, +ovr, g === "GK")) * POS[g] * trendFactor(trend) * leagueFactor(leagueMean)
    * formFactor(form) * outFactor(out)));
}
// What a man's wage is weighed on (src/data/finance.js): the old curve, his position and a strong league, nothing else.
const round2 = (v) => { if (!(v > 0)) return 0; const p = Math.pow(10, Math.floor(Math.log10(v)) - 1); return Math.round(v / p) * p; };
export const wageValue = (ovr, pos) => round2(wageBase(+ovr) * WAGE_POS[posGroup(pos)] * leagueFactor(80));

// A name as both the archive and the records can be matched on: accents, case, spaces and punctuation dropped.
export const nameKey = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

// What each man's rating did, net, at the last refreshes: the newest two seasons of the changelog
// (public/avium/pstats/changelog.tsv), given as rows of { season, player, old, neu }. Keyed by nameKey.
export function trendsOf(rows) {
  const years = rows.map(r => parseInt(r.season, 10)).filter(Number.isFinite), newest = years.length ? Math.max(...years) : 0;
  const out = new Map();
  for (const r of rows) if (parseInt(r.season, 10) >= newest - 1) { const k = nameKey(r.player); out.set(k, (out.get(k) || 0) + (+r.neu - +r.old)); }
  return out;
}

// The rest of what a value needs, read off the team records (src/data/teams.json, or the app's records with the cart
// laid over them). A man's position is the slot he fills, a club's XI before a national one before a bench (slotsFor
// gives a formation's eleven; a 22-man national bench mirrors the XI, a club's five are GK, CB, CM, CM, ST). His club is
// the first club sheet that names him, and a league's strength is the average rating of its clubs. `form` is
// src/data/form.json as it stands.
// Kept for the clubs' array and the form it was made from, when that array is frozen and so cannot change under it (the
// registry server's records, server/store.js; its CPU, 11 December 2026: a save that moves a man made it two or three
// times over the same clubs). What it holds is only ever read.
const contexts = new WeakMap();
export function valueContext(teams, slotsFor, idOf, form = null) {
  if (!Object.isFrozen(teams) || typeof teams !== "object") return makeContext(teams, slotsFor, idOf, form);
  const kept = contexts.get(teams);
  if (kept && kept.form === form) return kept.ctx;
  const ctx = makeContext(teams, slotsFor, idOf, form);
  contexts.set(teams, { form, ctx });
  return ctx;
}
function makeContext(teams, slotsFor, idOf, form) {
  const national = (t) => t.file === "AVIUM" || t.file === "ARTERRA";
  const posOf = new Map(), rank = new Map(), clubOf = new Map(), byLeague = new Map();
  for (const t of teams) {
    const xi = slotsFor(String(t.formation || "4-3-3").trim());
    const labels = [...xi, ...(t.squad.length > 16 ? xi : ["GK", "CB", "CM", "CM", "ST"])];
    t.squad.forEach((v, i) => { const id = idOf(v); if (!id) return;
      const r = (i < 11 ? 0 : 2) + (national(t) ? 1 : 0);
      if (!posOf.has(id) || r < rank.get(id)) { posOf.set(id, labels[i]); rank.set(id, r); } });
    if (national(t)) continue;
    (byLeague.get(t.group) || byLeague.set(t.group, []).get(t.group)).push(+t.ovr);
    for (const v of t.squad) { const id = idOf(v); if (id && !clubOf.has(id)) clubOf.set(id, t); }
  }
  const leagueMean = new Map([...byLeague].map(([g, a]) => [g, a.reduce((x, y) => x + y, 0) / a.length]));
  return { posOf, clubOf, leagueMean, form: form?.players || {} };
}

// The inputs for one man's record ({ id, name, ovr, born, pos }), and his value. His position is his own first one
// (src/data/positions.js), else the slot he fills.
export function valueInputs(p, ctx, trends, at) {
  const club = ctx.clubOf.get(p.id) || null;
  return { ovr: p.ovr, age: ageOf(p.born, at, p.world), pos: posList(p.pos)[0] || ctx.posOf.get(p.id) || null, trend: trends.get(nameKey(p.name)) || 0,
           leagueMean: club ? ctx.leagueMean.get(club.group) : null, form: ctx.form?.[p.id]?.f || 0, out: ctx.form?.[p.id]?.out || 0, club };
}
export const playerValue = (p, ctx, trends, at) => valueOf(valueInputs(p, ctx, trends, at));

// $142.7M, $8.5M, $450K, $9.5K: a tenth of a million, whole thousands under it.
export function moneyLabel(v) {
  if (v == null) return "–";
  return v >= 1e9 ? `$${(v / 1e9).toFixed(2)}B` : v >= 1e6 ? `$${(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `$${Math.round(v / 1e3)}K`
    : v >= 1e3 ? `$${(v / 1e3).toFixed(1).replace(/\.0$/, "")}K` : `$${Math.round(v)}`;
}
