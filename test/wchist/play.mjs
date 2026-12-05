// THE WORLD CUPS OF 1900-1931, PLAYED (World Cup history re-sim, test/wchist/PLAN.md). One line of JSON per Cup.
//
//   SHARD=i/n WC_MINUTES=45 node test/wchist/play.mjs > out.jsonl     (WC_N=k caps the Cups a worker plays; WC_YEARS=1900,1924)
//
// The field: no qualifiers were played (user, 5 December 2026: "pretend that qualifiers happened with weighted random
// selection"), so each Cup draws its sides from every side alive that year, weighted exp((rating - best) / FIELD_T),
// 16 to 1923 and 32 from 1924. The finalists the record keeps (1930, 1931) and the pinned winners (1924, 1928) are in by
// right. Four pots by rating, one of each to a group. Groups as the 1936 World Cup (test/wc1936.mjs): points, goal
// difference, goals, head-to-head, wins, lots. Then the bracket, winners against runners-up, extra time and kicks, a
// third-place match. Neutral grounds, no injuries, managers on. Sides from sides.json (test/wchist/sides.mjs).
//
// A line: { y, k, seed, field, groups: {A: [[code, P, W, D, L, GF, GA, Pts]...]}, m: [[stage, home, away, hg, ag, etH,
// etA, penH, penA]...], win, ru, third }. Cup k of year y is a function of (y, k) alone, so a replay of a kept Cup on the
// same kind of machine plays the same football.
import { fork } from "node:child_process";
import { readFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";

const HERE = fileURLToPath(import.meta.url), D = fileURLToPath(new URL(".", import.meta.url));
const FIELD_T = +(process.env.FIELD_T || 2.5);
const IN_BY_RIGHT = { 1924: ["ESU"], 1928: ["ELV"], 1930: ["NCH", "KAR"], 1931: ["ASK", "AUR"] };
const lots = (seed) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const seedOf = (y, k) => { let h = 2166136261; for (const c of `wchist|${y}|${k}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

export function makeSides(E, S) {
  const cache = new Map();
  return (y, code) => {
    const key = y + code;
    if (cache.has(key)) return cache.get(key);
    const s = S.years[y][code];
    const names = s.men.map(m => `(${m.ovr}) ${m.first ? m.first[0] + ". " : ""}${m.last}`);
    const squad = E.buildSquad(s.formation, names, 11, false);
    squad.forEach(p => { const m = s.men[p.slot]; p.fullName = (m.first ? m.first + " " : "") + m.last; p.own = m.own; p.age = +y - m.born;
      p.nat = code; p.rid = m.id; });
    const side = { name: s.name, code, skill: s.skill, style: s.style, formation: s.formation,
      strategy: { ...E.STRAT_DEF, ...E.meStrategyOf(s.style) }, squad, mgmt: s.manager.ovr, manager: s.manager.name };
    cache.set(key, side);
    return side;
  };
}

export function cup(E, S, side, y, k) {
  const seed = seedOf(y, k), rnd = lots(seed), all = S.years[y];
  const n = +y <= 1923 ? 16 : 32, G = n / 4, GROUPS = "ABCDEFGH".slice(0, G).split("");
  // The field.
  const forced = IN_BY_RIGHT[y] || [], best = Math.max(...Object.values(all).map(s => s.target));
  let pool = Object.keys(all).filter(c => !forced.includes(c)), field = [...forced];
  while (field.length < n) {
    const w = pool.map(c => Math.exp((all[c].target - best) / FIELD_T)), tot = w.reduce((a, b) => a + b, 0);
    let r = rnd() * tot, i = 0; while (r > w[i] && i < w.length - 1) { r -= w[i]; i++; }
    field.push(pool[i]); pool.splice(i, 1);
  }
  // The draw: four pots by rating, each shuffled into the groups.
  const ranked = [...field].sort((a, b) => all[b].skill - all[a].skill || (a < b ? -1 : 1)), draw = Object.fromEntries(GROUPS.map(g => [g, []]));
  for (let p = 0; p < 4; p++) {
    const pot = ranked.slice(p * G, p * G + G);
    for (let i = pot.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [pot[i], pot[j]] = [pot[j], pot[i]]; }
    GROUPS.forEach((g, i) => draw[g].push(pot[i]));
  }
  const m = [];
  const play = (stage, a, b, ko) => {
    const H = side(y, a), A = side(y, b);
    const r = E.simPositionalMatch(new E.RNG((rnd() * 2 ** 31) >>> 0 || 7), H.skill, A.skill, ko, H.style, A.style, H.formation, A.formation,
      null, H.strategy, A.strategy, H.squad, A.squad, null, null, false, { home: H.mgmt, away: A.mgmt });
    const h = r.ftHome + (r.et?.home || 0), w = r.ftAway + (r.et?.away || 0);
    m.push([stage, a, b, r.ftHome, r.ftAway, r.et?.home ?? null, r.et?.away ?? null, r.pen?.home ?? null, r.pen?.away ?? null]);
    return { h, w, win: h > w ? a : w > h ? b : r.pen ? (r.pen.home > r.pen.away ? a : b) : null };
  };
  const groups = {}, order = {};
  for (const g of GROUPS) {
    const t = draw[g], row = Object.fromEntries(t.map(c => [c, { P: 0, W: 0, D: 0, L: 0, F: 0, A: 0, pts: 0 }])), res = [];
    for (const [i, j] of [[0, 1], [2, 3], [0, 2], [3, 1], [3, 0], [1, 2]]) {
      const r = play("G" + g, t[i], t[j], false); res.push([t[i], t[j], r.h, r.w]);
      const X = row[t[i]], Y = row[t[j]];
      X.P++; Y.P++; X.F += r.h; X.A += r.w; Y.F += r.w; Y.A += r.h;
      if (r.h > r.w) { X.W++; Y.L++; X.pts += 3; } else if (r.w > r.h) { Y.W++; X.L++; Y.pts += 3; } else { X.D++; Y.D++; X.pts++; Y.pts++; }
    }
    const lot = Object.fromEntries(t.map(c => [c, rnd()]));
    const h2h = (c, set) => res.reduce((s, [x, z, gx, gz]) => !set.has(x) || !set.has(z) ? s
      : s + (x === c ? (gx > gz ? 3 : gx === gz ? 1 : 0) : z === c ? (gz > gx ? 3 : gx === gz ? 1 : 0) : 0), 0);
    const key = (c) => [row[c].pts, row[c].F - row[c].A, row[c].F];
    order[g] = [...t].sort((x, z) => { const kx = key(x), kz = key(z);
      for (let i = 0; i < 3; i++) if (kx[i] !== kz[i]) return kz[i] - kx[i];
      const tied = new Set(t.filter(c => key(c).every((v, i) => v === kx[i])));
      return (h2h(z, tied) - h2h(x, tied)) || (row[z].W - row[x].W) || (lot[z] - lot[x]); });
    groups[g] = order[g].map(c => { const r = row[c]; return [c, r.P, r.W, r.D, r.L, r.F, r.A, r.pts]; });
  }
  const pos = (s) => order[s[1]][+s[0] - 1];
  const first = G === 4 ? [["1A", "2B"], ["1C", "2D"], ["1B", "2A"], ["1D", "2C"]]
    : [["1A", "2B"], ["1C", "2D"], ["1E", "2F"], ["1G", "2H"], ["1B", "2A"], ["1D", "2C"], ["1F", "2E"], ["1H", "2G"]];
  let cur = first.map(([a, b]) => [pos(a), pos(b)]), lost = [];
  while (cur.length) {
    const stage = cur.length === 8 ? "R16" : cur.length === 4 ? "QF" : cur.length === 2 ? "SF" : "F";
    const wins = cur.map(([a, b]) => { const r = play(stage, a, b, true); if (stage === "SF") lost.push(r.win === a ? b : a); return r.win; });
    if (stage === "F") {
      const t = play("3P", lost[0], lost[1], true);
      return { y: +y, k, seed, field: ranked, groups, m, win: wins[0], ru: wins[0] === cur[0][0] ? cur[0][1] : cur[0][0], third: t.win };
    }
    cur = []; for (let i = 0; i < wins.length; i += 2) cur.push([wins[i], wins[i + 1]]);
  }
}

if (process.env.WCH_CHILD) {
  const E = await import("../engine.mjs");
  const S = JSON.parse(readFileSync(D + "sides.json", "utf8")), side = makeSides(E, S);
  const YEARS = (process.env.WC_YEARS ? process.env.WC_YEARS.split(",") : Object.keys(S.years));
  const [w, W] = process.env.WCH_CHILD.split("/").map(Number), [s, N] = (process.env.SHARD || "0/1").split("/").map(Number);
  const end = Date.now() + (+(process.env.WC_MINUTES || 45)) * 60000, cap = +(process.env.WC_N || Infinity);
  for (let t = 0, done = 0; Date.now() < end && done < cap; t++, done++) {
    const j = (t * N + s) * W + w, y = YEARS[j % YEARS.length], k = Math.floor(j / YEARS.length);
    let line;
    try { line = cup(E, S, side, y, k); } catch (e) { line = { y: +y, k, err: String(e?.stack || e).slice(0, 400) }; }
    process.send(JSON.stringify(line));
  }
  process.exit(0);
} else if (process.argv[1] === HERE) {
  const W = +(process.env.WC_WORKERS || availableParallelism());
  let live = W, n = 0;
  for (let w = 0; w < W; w++) {
    const c = fork(HERE, [], { env: { ...process.env, WCH_CHILD: w + "/" + W } });
    c.on("message", (l) => { process.stdout.write(l + "\n"); if (++n % 10 === 0) process.stderr.write(`${n} cups\n`); });
    c.on("exit", () => { if (--live === 0) process.stderr.write(`done: ${n} cups\n`); });
  }
}
