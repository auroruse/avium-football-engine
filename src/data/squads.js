// SQUAD MOVES, as the record editor makes them. A squad is its slots in order (a man's ID or null): eleven starters,
// then the bench. `labels` names each slot's position (the formation's, then each bench place's group), and `fit(a, b)`
// is how far a man who plays `a` (a position or his list of them) is from slot `b` (the app's posFitCost). `posOf(id)`,
// where given, is a man's own positions; without it a man is judged by the place he stands in. Squads stay at twenty-two
// places, club and country alike (a club's six newest open until they are filled), so a man comes in only where a place is open.

import { GROUPS, POS_GROUP, SUB, fitsPlace, ovrAt, posFitCost, posList } from "./positions.js";
import { meHungarian } from "../engine/assignment.ts";

// A man leaving. A starting place he leaves goes to the bench player who fits it best (then the higher rated), whose
// bench place stays open; a bench place he leaves simply opens.
export function vacate(squad, i, labels, fit, ovrOf, posOf) {
  const sq = [...squad];
  sq[i] = null;
  if (i >= 11) return openBench(labels) ? sortBench(sq, ovrOf, posOf) : sq;
  let best = -1, bestCost = Infinity, bestOvr = -Infinity;
  for (let j = 11; j < sq.length; j++) {
    if (!sq[j]) continue;
    const own = posOf?.(sq[j]), c = fit(own && own.length ? own : labels[j], labels[i]), o = ovrOf(sq[j]);
    if (c < bestCost - 1e-9 || (Math.abs(c - bestCost) < 1e-9 && o > bestOvr)) { best = j; bestCost = c; bestOvr = o; }
  }
  if (best >= 0) { sq[i] = sq[best]; sq[best] = null; }
  return openBench(labels) ? sortBench(sq, ovrOf, posOf) : sq;
}

// A CLUB'S BENCH IN LINE ORDER (user, 2 December 2026): its places are all SUB (src/data/positions.js slotLabels), and its
// men stand keeper, defenders, midfielders, forwards, by the first of their own positions, strongest first in each line
// (equal ratings keep the order they stood in), the open places after them.
export const openBench = (labels) => { const b = (labels || []).slice(11); return b.length > 0 && b.every(l => l === SUB); };
export function sortBench(squad, ovrOf, posOf) {
  const sq = [...squad], men = sq.slice(11).map((v, i) => [v, i]).filter(([v]) => v);
  const line = (v) => { const g = POS_GROUP[posList(posOf?.(v))[0]]; return g ? GROUPS.indexOf(g) : 2; };
  men.sort(([a, i], [b, j]) => line(a) - line(b) || (Number(ovrOf?.(b)) || 0) - (Number(ovrOf?.(a)) || 0) || i - j);
  return [...sq.slice(0, 11), ...men.map(([v]) => v), ...Array(Math.max(0, sq.length - 11 - men.length)).fill(null)];
}

// Where a man coming in goes: an open starting place first (the one his position fits best), else the open bench
// place that fits him best. -1 when the squad is full.
export function placeFor(squad, labels, fit, pos) {
  const open = squad.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
  if (!open.length) return -1;
  const xi = open.filter(i => i < 11), pool = xi.length ? xi : open;
  return pool.reduce((b, i) => (fit(pos, labels[i]) < fit(pos, labels[b]) ? i : b), pool[0]);
}

// A squad with this man taken out of it, wherever he stands (and the bench filling in behind him).
export const without = (squad, id, labels, fit, ovrOf, posOf) => {
  const i = squad.indexOf(id);
  return i < 0 ? squad : vacate(squad, i, labels, fit, ovrOf, posOf);
};

// THE BENCH IN ITS PLACES (Moukden and Kirin, 11 October 2026: a bench place keeps its group). After a man comes or
// goes, the substitutes are put in the places their own positions fit -- as many as the bench allows, a man who fits
// where he stands staying there -- and the rest keep the order they had. `fits(own, label)` is positions.js fitsPlace;
// `posOf(v)` a man's positions, for an ID or a new man.
export function arrangeBench(squad, labels, posOf, fits, ovrOf) {
  if (openBench(labels)) return sortBench(squad, ovrOf, posOf);
  const sq = [...squad], idx = [];
  for (let i = 11; i < sq.length; i++) idx.push(i);
  if (!posOf || !fits || !idx.some(i => sq[i])) return sq;
  const ok = (m, i) => fits(posOf(m), labels[i]);
  const manAt = new Map(), placeOf = new Map();
  for (const i of idx) { const m = sq[i]; if (m && ok(m, i)) { manAt.set(i, m); placeOf.set(m, i); } }
  const take = (m, seen) => {
    for (const i of idx) { if (seen.has(i) || !ok(m, i)) continue; seen.add(i);
      const o = manAt.get(i); if (o === undefined || take(o, seen)) { manAt.set(i, m); placeOf.set(m, i); return true; } }
    return false; };
  for (const i of idx) { const m = sq[i]; if (m && !placeOf.has(m)) take(m, new Set()); }
  const out = [...sq.slice(0, 11), ...idx.map(() => null)];
  for (const [i, m] of manAt) out[i] = m;
  for (const i of idx) { const m = sq[i]; if (!m || placeOf.has(m)) continue;
    const at = out[i] == null ? i : idx.find(j => out[j] == null); if (at != null) out[at] = m; }
  return out;
}

// THE BEST ELEVEN AND ITS BENCH (test/lineups.mjs, 14 October 2026; and after every deal, Moukden and Kirin, 29 November
// 2026: "Make clubs reorganize their roster for the best XI automatically after completing a trade"). One optimal
// assignment of the whole squad to the formation's eleven places: rating as played first (ovrAt, out-of-position drops
// counted), then the man nearest his own position (posFitCost), then the man already in that place. A club's bench keeps
// its places by group, each filled by men of that group, strongest first; a national bench covers its eleven slot for slot.
// `labels` are the squad's slot labels (the formation's eleven, then the bench places); `ovrOf(v)` and `posOf(v)` a man's
// rating and own positions, for whatever a squad entry is.
function assign(places, men, score) {
  const n = Math.max(places.length, men.length);
  if (!n || !men.length) return places.map(() => null);
  const a = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i < places.length && j < men.length ? -score(i, men[j]) : 0)));
  const res = meHungarian(a, n);
  return places.map((_, i) => (res[i] >= 0 && res[i] < men.length ? men[res[i]] : null));
}
export function bestSquad(squad, labels, ovrOf, posOf, club = true) {
  const sq = squad, n = sq.length, xiPos = labels.slice(0, 11), benchLab = labels.slice(11);
  const own = (v) => posOf(v) || [], at = (v, place) => ovrAt(ovrOf(v), own(v), place);
  const men = sq.filter(Boolean);
  const xi = assign(xiPos, men, (i, v) => at(v, xiPos[i]) * 1000 - posFitCost(own(v), xiPos[i]) * 10 + (sq[i] === v ? 1 : 0));
  const left = men.filter(v => !xi.includes(v));
  let bench;
  if (club && openBench(labels)) {
    return sortBench([...xi, ...left, ...Array(Math.max(0, n - 11 - left.length)).fill(null)].slice(0, n), ovrOf, own);
  } else if (club) {
    // Men of a place's group in it, strongest first, a man staying out of a place he does not fit wherever he can.
    bench = assign(benchLab, left, (i, v) => (fitsPlace(own(v), benchLab[i]) ? 1e6 : 0) + ovrOf(v) * 100 - i * 0.01 * ovrOf(v));
    // Within each group the strongest first (equal ratings keep the order they stand in, or two trade places every run).
    for (const g of new Set(benchLab)) {
      const idx = benchLab.map((l, i) => (l === g ? i : -1)).filter(i => i >= 0);
      const got = idx.map(i => bench[i]).filter(Boolean).sort((a, b) => ovrOf(b) - ovrOf(a) || sq.indexOf(a) - sq.indexOf(b));
      idx.forEach((i, k) => { bench[i] = got[k] ?? null; });
    }
  } else {
    // Each bench place covers the starter in the same slot: the best man left for his position, his group first.
    bench = assign(benchLab, left, (i, v) => (fitsPlace(own(v), benchLab[i]) ? 1e6 : 0) + at(v, xiPos[i]) * 100);
  }
  return [...xi, ...bench].slice(0, n).concat(Array(Math.max(0, n - 11 - bench.length)).fill(null)).slice(0, n);
}
