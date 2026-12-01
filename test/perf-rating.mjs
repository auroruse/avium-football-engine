// THE PERFORMANCE RATING both rankings are solved with: the AFA National Rankings (test/afa.mjs) and the AFA Club
// Rankings (test/coeff.mjs). Moukden and Kirin, 1 December 2026: "Club ranking should take three things into account.
// Performance, average difficulty of domestic opponents, average difficulty of international opponents", difficulty
// measured by the opponents' own ranking points, then "Make AFA national rankings use the same opponent difficulty
// system as clubs, for international. It seems fair."
//
// Each match gives a side its opponent's points, plus 400 for a win, minus 400 for a loss, the opponent's points alone
// for a draw; a side's points are the weighted mean over its matches, the chess performance rating. Every side's points
// rest on its opponents' and theirs on it, so the whole table is one symmetric system, solved by conjugate gradients.
// Each side also carries `prior` matches' worth of draws: with its group's average side (a club's league) when
// `groupOf` names one, else with a side on `base`, so a side seen in a few matches is not ranked off them alone. ANCHOR,
// a hundredth of a match drawn with a side on `base`, fixes a group no other group has met, which nothing else could.
// The table is then shifted so the mean side stands on `base`.
//
// matches: [{ a, b, s (a's result: 1, 0.5, 0), f (its weight), intl }]. Returns a Map, side -> { str (points), perf
// (points above its average opponent), dom and int (its domestic and international opponents' mean points, null if
// none), intW (its international weight), intRaw (its international opponents plus how far it beat them) }.
const ANCHOR = 0.01;
export function rateTable(matches, { base, prior, groupOf = () => null, start = new Map() }) {
  const opp = new Map(), perf = new Map(), perfInt = new Map();
  const add = (c, o, f, s, intl) => {
    let e = opp.get(c); if (!e) opp.set(c, e = { dom: new Map(), int: new Map() });
    const m = intl ? e.int : e.dom; m.set(o, (m.get(o) || 0) + f);
    perf.set(c, (perf.get(c) || 0) + f * 400 * (2 * s - 1));
    if (intl) perfInt.set(c, (perfInt.get(c) || 0) + f * 400 * (2 * s - 1));
  };
  for (const m of matches) { add(m.a, m.b, m.f, m.s, m.intl); add(m.b, m.a, m.f, 1 - m.s, m.intl); }
  const ids = [...opp.keys()], ix = new Map(ids.map((c, i) => [c, i])), N = ids.length;
  const groups = new Map(); for (const c of ids) { const g = groupOf(c); if (g) (groups.get(g) || groups.set(g, []).get(g)).push(ix.get(c)); }
  const mateOf = ids.map(c => { const m = groups.get(groupOf(c)); return m && m.length > 1 ? m.filter(i => i !== ix.get(c)) : null; });
  const edges = ids.map(c => { const e = opp.get(c); return [...e.dom, ...e.int].map(([o, f]) => [ix.get(o), f]); });
  const diag = ids.map((c, i) => edges[i].reduce((a, [, f]) => a + f, 0) + prior + ANCHOR);
  const rhs = ids.map((c, i) => perf.get(c) + ANCHOR * base + (mateOf[i] ? 0 : prior * base));
  const mul = (x) => x.map((xi, i) => { let v = diag[i] * xi; for (const [o, f] of edges[i]) v -= f * x[o];
    if (mateOf[i]) { const k = prior / mateOf[i].length; for (const o of mateOf[i]) v -= k * x[o]; } return v; });
  let x = ids.map(c => start.get(c) ?? base), r = mul(x).map((v, i) => rhs[i] - v), d = r.slice(), rr = r.reduce((a, v) => a + v * v, 0);
  for (let it = 0; it < 5000 && rr > 1e-8; it++) {
    const Ad = mul(d), a = rr / d.reduce((t, v, i) => t + v * Ad[i], 0);
    x = x.map((v, i) => v + a * d[i]); r = r.map((v, i) => v - a * Ad[i]);
    const rr2 = r.reduce((t, v) => t + v * v, 0); d = r.map((v, i) => v + (rr2 / rr) * d[i]); rr = rr2;
  }
  if (rr > 1e-4) throw new Error(`the table did not settle (${rr})`);
  const m0 = x.reduce((a, b) => a + b, 0) / N;
  const R = new Map(ids.map((c, i) => [c, x[i] - m0 + base]));
  const wOf = (M) => [...M.values()].reduce((a, b) => a + b, 0);
  const avg = (M) => { const w = wOf(M); return w ? [...M].reduce((t, [o, f]) => t + f * R.get(o), 0) / w : null; };
  const target = (c) => { const m = mateOf[ix.get(c)]; return m ? m.reduce((a, o) => a + R.get(ids[o]), 0) / m.length : base; };
  return new Map([...opp].map(([c, e]) => { const w = wOf(e.dom) + wOf(e.int);
    const opps = ([...e.dom, ...e.int].reduce((a, [o, f]) => a + f * R.get(o), 0) + prior * target(c)) / (w + prior);
    return [c, { str: R.get(c), perf: R.get(c) - opps, dom: avg(e.dom), int: avg(e.int), intW: wOf(e.int),
      intRaw: wOf(e.int) ? avg(e.int) + (perfInt.get(c) || 0) / wOf(e.int) : null }]; }));
}
