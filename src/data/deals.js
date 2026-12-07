// DEALS (user, 11 October 2026): every move of a man between clubs, made on the Editor's Trades page, between any number
// of clubs ("What about multi team swaps?"). A deal is its clubs and the men moving between them --
//   { sides: [<team key>, ...], moves: [{ kind: "player" | "manager", id, to: <team key> | null }] }
// -- `sides[0]` the club it is made for. A man goes from where he stands (one of the clubs, or free agency) to another club
// in the deal, or to free agency (to: null): released, or making way for a man coming in. A deal written as { side, other }
// reads as those two. src/data/rules.js turns a deal into what goes live or an offer the other clubs answer.
//
// dealPlan works a deal out on the records (a cart's draft laid over them): a man coming in takes the place of a man
// leaving, the one that fits him best (starters first), never a keeper's place for an outfielder or the other way round;
// a starting place left with nobody coming in is filled from the bench, the man who fits it best (then the higher rated);
// any man still coming in takes an open place; the bench is then sorted into its groups; then each club is put in its
// best eleven and bench (squads.js bestSquad, Moukden and Kirin, 29 November 2026).
// A side may not end with more men than places, or with two managers: `need` says which side must pick who makes way.
// `h` judges squads as rules.js does: h.labels(team), h.fit(own, label), h.ovr(id), h.pos(id).
import { applyDraft, draftWith, idOf, teamKey } from "./draft.js";
import { clubInLeague } from "./leagues.js";
import { pickName } from "./collegedraft.js";
import { arrangeBench, bestSquad } from "./squads.js";
import { fitsPlace, posList } from "./positions.js";

const isNat = (t) => t.file === "AVIUM" || t.file === "ARTERRA";
const ids = (t) => t.squad.map(v => idOf(v) ?? null);

// A deal's clubs, each once, the one it is made for first.
export const dealSides = (deal) => [...new Set((Array.isArray(deal?.sides) ? deal.sides : [deal?.side, deal?.other]).filter(Boolean))];
// What a deal holds, as a request locks it: its men, and its draft picks.
export const dealLocks = (deal) => (deal?.moves || []).filter(m => m?.kind !== "cash")
  .map(m => (m.kind === "pick" ? `k:${m.draft}:${m.n}` : (m.kind === "manager" ? "m:" : "p:") + m.id));
// A sum of money as a deal carries it: whole dollars, nought or more, or null when it is not one.
const sum = (v) => (v == null || v === "" ? 0 : Number.isFinite(+v) && +v >= 0 && +v <= 5e9 ? Math.round(+v) : null);
// A deal's moves as a request keeps them: a man with his fee and whether he is lent, a pick with its fee.
export const dealOut = (moves) => (moves || []).map(m => (m.kind === "pick" ? { kind: "pick", draft: m.draft, n: m.n, from: m.from, to: m.to, ...(m.fee ? { fee: m.fee } : null) }
  : { kind: m.kind, id: m.id, to: m.to, ...(m.fee ? { fee: m.fee } : null), ...(m.loan ? { loan: true } : null) }));
// Whether a deal carries anything the books must see: a fee, a loan or a pick.
export const dealHasMoney = (deal) => (deal?.moves || []).some(m => m?.kind === "pick" || m?.fee || m?.loan);

// { errors, need, moves, parts, sides, d }: `moves` the deal's men with where each comes from; `parts` the clubs a man
// leaves or joins; `sides` by team key, each with
// its squad after the deal, the men coming in (id, the place he takes and whose it was), the men going (id, where to),
// its count against its places, and its manager before and after; `d` the draft with the deal laid over `draft`.
export function dealPlan(rec, draft, deal, h) {
  const next = applyDraft(rec, draft), byKey = new Map(next.teams.map(t => [teamKey(t), t]));
  const keys = dealSides(deal), sides = keys.map(k => byKey.get(k)), nm = (t) => t.name.trim();
  if (!keys.length || sides.some(t => !t)) return { errors: ["A side in the deal is gone"], need: [] };
  if (sides.some(isNat)) return { errors: ["National sides are not traded"], need: [] };
  // Two clubs to a deal (Moukden and Kirin, 29 November 2026: "Only allow 2-club trades").
  if (keys.length > 2) return { errors: ["A deal is between two clubs"], need: [] };
  // Only between leagues at the same point of the calendar (Moukden and Kirin, 29 November 2026): a league's record carries
  // `filed`, the last season it filed, and a club of a league that has played the season deals with no club of one that has
  // not, so nobody plays the same season twice.
  const filedOf = (t) => next.leagues?.find(l => clubInLeague(l, t))?.filed || 0;   // (a league of two nations: either)
  // A Miscellaneous Aviumite club (the MISC sheet: Viciliana, Rudania and the rest) plays no league season, so it keeps no
  // calendar and deals with anyone.
  const cal = sides.filter(t => t.file !== "MISC");
  if (next.leagues?.length && cal.length > 1) {
    const f = cal.map(filedOf);
    if (f.some(x => x !== f[0])) { const i = f.indexOf(Math.min(...f));
      return { errors: [`${nm(cal[i])}'s league has not filed ${Math.max(...f)} yet: no deals with clubs that have`], need: [] }; }
  }
  const clubOf = new Map(), mgrOf = new Map();
  for (const t of next.teams) if (!isNat(t)) {
    for (const id of ids(t)) if (id) clubOf.set(id, teamKey(t));
    const m = idOf(t.manager); if (m) mgrOf.set(m, teamKey(t));
  }
  const pBy = new Map(next.players.map(p => [p.id, p])), mBy = new Map(next.managers.map(m => [m.id, m]));
  const errors = [], moves = [], seen = new Set(), extra = [];
  for (const raw of Array.isArray(deal.moves) ? deal.moves : []) {
    // Money on its own is not dealt: a sum rides on the man or the pick it buys (Moukden and Kirin, 28 November 2026, after
    // a deal's money went in as cash and no man carried it: "Fees must be attached to players, not deals in general").
    if (raw?.kind === "cash") { errors.push("Money goes on a man or a pick: set his price"); continue; }
    // A draft pick: between two of the deal's clubs, at the price paid for it. Who holds it, and who can pay, is the books'
    // to say (dealMoney).
    if (raw?.kind === "pick") {
      const what = pickName(raw.draft, raw.n), k = `k${raw.draft}:${raw.n}`;
      if (!keys.includes(raw.from) || !keys.includes(raw.to) || raw.from === raw.to) { errors.push(`${what} goes between two clubs in the deal`); continue; }
      if (seen.has(k)) { errors.push(`${what} is in the deal twice`); continue; }
      seen.add(k);
      if (typeof raw.draft !== "string" || !Number.isInteger(raw.n) || raw.n < 1) { errors.push("No such pick"); continue; }
      const fee = sum(raw.fee);
      if (fee == null) { errors.push(`${what}: a fee is a sum of money`); continue; }
      extra.push({ kind: "pick", draft: raw.draft, n: raw.n, from: raw.from, to: raw.to, ...(fee ? { fee } : null) });
      continue;
    }
    const kind = raw?.kind === "manager" ? "manager" : "player", r = (kind === "manager" ? mBy : pBy).get(raw?.id);
    if (!r) { errors.push(`No such ${kind}`); continue; }
    if (seen.has(kind + raw.id)) { errors.push(`${r.name} is in the deal twice`); continue; }
    seen.add(kind + raw.id);
    if (r.retired && (kind === "player" || raw.to)) { errors.push(`${r.name} has retired`); continue; }
    const from = (kind === "manager" ? mgrOf : clubOf).get(raw.id) || null, to = raw.to || null;
    if (from && !keys.includes(from)) { errors.push(`${r.name} is at ${nm(byKey.get(from))}, which is not in the deal`); continue; }
    if (to && !keys.includes(to)) { errors.push(`${r.name} can only go to a side in the deal`); continue; }
    if (from === to) { errors.push(`${r.name} would stay where he is`); continue; }
    const fee = sum(raw.fee);
    if (fee == null) { errors.push(`${r.name}: a fee is a sum of money`); continue; }
    if ((fee || raw.loan) && !(from && to)) { errors.push(`${r.name}: a fee or a loan is between two clubs`); continue; }
    if (raw.loan && kind !== "player") { errors.push(`${r.name}: only a player is lent`); continue; }
    // A man who has played a season, a free agent included, goes to no club whose league has not filed it (`played` on his
    // record, the same day).
    if (kind === "player" && to && next.leagues?.length && byKey.get(to).file !== "MISC" && r.played > filedOf(byKey.get(to))) { errors.push(`${r.name} has played ${r.played}: ${nm(byKey.get(to))}'s league has not filed it`); continue; }
    moves.push({ kind, id: raw.id, from, to, name: r.name, ...(fee ? { fee } : null), ...(raw.loan ? { loan: true } : null) });
  }
  if (!moves.length && !extra.length && !errors.length) errors.push("A deal moves somebody");
  if (errors.length) return { errors, need: [], moves: [...moves, ...extra] };

  const own = (id, lab, i) => { const p = posList(h.pos?.(id)); return p.length ? p : [lab[i] || "CM"]; };
  const out = {}, need = [];
  let d = draft;
  for (const t of sides) {
    const k = teamKey(t), lab = h.labels(t), sq = ids(t), len = sq.length, name = nm(t);
    const posOf = (id) => own(id, lab, sq.indexOf(id));
    const going = moves.filter(m => m.kind === "player" && m.from === k), coming = moves.filter(m => m.kind === "player" && m.to === k);
    const before = sq.filter(Boolean).length, after = before - going.length + coming.length;
    // The places the men going leave, each with the man who stood there.
    const left = [];
    for (const m of going) { const i = sq.indexOf(m.id); if (i >= 0) { sq[i] = null; left.push({ i, was: m.id }); } }
    // Each man coming in takes a place left (the pair that fits best first, a starting place before a bench one, the
    // better man first), but never a keeper's place for an outfielder or an outfielder's for a keeper (h.fit's 1000).
    const placed = [], wait = [...coming], NO = 1000;
    let pool = left.map(x => x.i);
    for (;;) {
      let best = null;
      for (const m of wait) for (const i of pool) {
        const c = h.fit(own(m.id, lab, i), lab[i]) + (i < 11 ? 0 : 1e-6);
        if (c >= NO) continue;
        if (!best || c < best.c - 1e-9 || (Math.abs(c - best.c) < 1e-9 && h.ovr(m.id) > h.ovr(best.m.id))) best = { m, i, c };
      }
      if (!best) break;
      sq[best.i] = best.m.id; placed.push({ id: best.m.id, i: best.i, was: left.find(x => x.i === best.i).was });
      wait.splice(wait.indexOf(best.m), 1); pool = pool.filter(i => i !== best.i);
    }
    if (after > len) need.push({ side: k, what: "players", over: after - len });
    // A starting place left with nobody coming in: the bench man who fits it best, then the higher rated.
    const up = [];
    for (let i = 0; i < 11 && after <= len; i++) {
      if (sq[i]) continue;
      let best = -1, bc = Infinity, bo = -Infinity;
      for (let j = 11; j < len; j++) {
        if (!sq[j]) continue;
        const c = h.fit(posOf(sq[j]), lab[i]), o = h.ovr(sq[j]);
        if (c < bc - 1e-9 || (Math.abs(c - bc) < 1e-9 && o > bo)) { best = j; bc = c; bo = o; }
      }
      // No bench man for it: a man still coming in takes it, whatever it is.
      // Nobody at all: the place stays empty, and the side sits out matches until it is filled (user, 5 December 2026).
      if (best < 0) { const m = wait.shift(); if (!m) continue;
        sq[i] = m.id; placed.push({ id: m.id, i, was: left.find(x => x.i === i)?.was || null }); continue; }
      up.push({ id: sq[best], i }); sq[i] = sq[best]; sq[best] = null;
    }
    // Any man still coming in: the open place that fits him best.
    for (const m of after > len ? [] : wait) {
      const open = sq.map((v, i) => (v ? -1 : i)).filter(i => i >= 0);
      if (!open.length) break;
      const at = open.reduce((b, i) => (h.fit(own(m.id, lab, i), lab[i]) < h.fit(own(m.id, lab, b), lab[b]) ? i : b));
      sq[at] = m.id; placed.push({ id: m.id, i: at, was: left.find(x => x.i === at)?.was || null });
    }
    // Then the club reorganises for its best eleven and bench with the men it now has (squads.js bestSquad).
    const fin = after > len ? sq : bestSquad(arrangeBench(sq, lab, (id) => posList(h.pos?.(id)), fitsPlace, (id) => h.ovr(id)), lab, (id) => h.ovr(id), (id) => posList(h.pos?.(id)), true);
    // Managers: one a side. A man coming in takes the dugout and brings his style.
    const mGo = moves.filter(m => m.kind === "manager" && m.from === k), mCome = moves.filter(m => m.kind === "manager" && m.to === k);
    const mWas = idOf(t.manager) ?? null;
    let mgr = mGo.length ? null : mWas;
    if (mCome.length > 1) errors.push(`${name} would have ${mCome.length} managers`);
    else if (mCome.length) { if (mgr) need.push({ side: k, what: "manager", over: 1 }); else mgr = mCome[0].id; }
    const style = mCome.length === 1 && !(mGo.length ? null : mWas)
      ? (mCome[0].from ? byKey.get(mCome[0].from).style : mBy.get(mCome[0].id)?.style) || t.style : null;
    out[k] = { key: k, name, len, before, after, squad: fin, mWas, mgr, style,
               ins: placed.map(p => ({ ...p, i: fin.indexOf(p.id) })), up: up.map(u => ({ ...u, i: fin.indexOf(u.id) })),
               outs: going.map(m => ({ id: m.id, to: m.to })), mIn: mCome.map(m => m.id), mOut: mGo.map(m => ({ id: m.id, to: m.to })) };
  }
  for (const n of need) {
    const s = out[n.side];
    errors.push(n.what === "manager" ? `${s.name} has a manager: pick where ${mBy.get(s.mWas)?.name || "he"} goes`
      : `${s.name} would have ${s.after} men for ${s.len} places: pick who makes way`);
  }
  const parts = keys.filter(k => [...moves, ...extra].some(m => m.from === k || m.to === k));
  if (errors.length) return { errors, need, moves: [...moves, ...extra], parts, sides: out };
  for (const s of Object.values(out)) {
    const patch = { squad: s.squad };
    if (s.mgr !== s.mWas) patch.manager = s.mgr;
    if (s.style) patch.style = s.style;
    d = draftWith(d, rec, s.key, patch, "teams");
  }
  // A manager let go keeps the style he would bring to a side (draft.js playerRecord).
  for (const m of moves) if (m.kind === "manager" && m.from && !m.to) {
    const st = byKey.get(m.from)?.style; if (st && mBy.get(m.id)?.style !== st) d = draftWith(d, rec, m.id, { style: st }, "managers");
  }
  return { errors: [], need: [], moves: [...moves, ...extra], parts, sides: out, d };
}

// THE MONEY IN A DEAL (Moukden and Kirin, 28 November 2026; DESIGN.md, Finances and fees): "Trades: Should now be primarily
// fee-based, with swap deals as an option, and draft picks". `plan` is the deal as dealPlan read it; `fin` is how the books
// stand --
//   { books: Set of the clubs that have books (src/data/finance.js bookClubs), balance: Map club -> dollars,
//     value: (player id) -> his transfer value, pickValue: (n, of) -> a pick's worth, draft: the draft whose picks can be
//     dealt (or null), loans: [{ id, from, to, due }], over: the overseer is making it }
// -- and `banded` says one person answers for every club in it, so what each gives must be worth between `band[0]` and
// `band[1]` of what it gets ("Free between editors, banded inside"). Returns { errors, sides: { club: { paid, got, net,
// before, after, gives, gets } }, ledger: [{ team, line, amount, ref }], fees: { player: fee }, lent: [{ id, from, to }],
// back: [player ids returned from loan], picks: [{ draft, n, from, to }], any: whether the books are touched at all }.
export function dealMoney(rec, plan, fin, { banded = false, band = [0.5, 2] } = {}) {
  const errors = [], byKey = new Map(rec.teams.map(t => [teamKey(t), t])), nm = (k) => byKey.get(k)?.name.trim() || k;
  const dollars = (v) => "$" + (v >= 1e6 ? (v / 1e6).toFixed(1).replace(/\.0$/, "") + "M" : v >= 1e3 ? Math.round(v / 1e3) + "K" : Math.round(v));
  const sides = {}, of = (k) => sides[k] || (sides[k] = { paid: 0, got: 0, gives: 0, gets: 0 });
  const ledger = [], fees = {}, lent = [], back = [], picks = [], loanOf = new Map((fin?.loans || []).map(l => [l.id, l]));
  const pay = (from, to, amount, line, ref) => { of(from).paid += amount; of(to).got += amount; of(from).gives += amount; of(to).gets += amount;
    ledger.push({ team: from, line, amount: -amount, ref }, { team: to, line, amount, ref }); };
  let any = false;
  for (const m of plan.moves || []) {
    if (m.kind === "pick") {
      any = true;
      const d = fin?.draft, p = d && d.id === m.draft ? (d.picks || []).find(x => x.n === m.n) : null;
      const pn = pickName(m.draft, m.n);
      if (!p || d.status === "done") { errors.push(`${pn}: only a pick in the coming draft is dealt`); continue; }
      if (p.player) { errors.push(`${pn} has been made`); continue; }
      if (p.club ? p.club !== m.from : !fin.over) { errors.push(p.club ? `${pn} is ${nm(p.club)}'s` : `${pn} has no club on the board yet`); continue; }
      const v = fin.pickValue ? fin.pickValue(m.n, d.picks.length) : 0;
      of(m.from).gives += v; of(m.to).gets += v; picks.push({ draft: m.draft, n: m.n, from: m.from, to: m.to, ...(m.fee ? { fee: m.fee } : null) });
      if (m.fee) pay(m.to, m.from, m.fee, "fee", `k:${m.draft}:${m.n}`);
      continue;
    }
    if (m.kind !== "player") { if (m.fee) { any = true; pay(m.to, m.from, m.fee, "fee", "m:" + m.id); } continue; }
    // A man away on loan goes nowhere but home, and only once his season there has closed.
    const L = loanOf.get(m.id);
    if (L) {
      if (m.from === L.to && m.to === L.from && L.due && !m.fee && !m.loan) { back.push(m.id); any = true; continue; }
      errors.push(`${m.name} is on loan from ${nm(L.from)}${L.due ? ": he can only go back" : " until the season closes"}`); continue;
    }
    if (m.loan) { any = true; lent.push({ id: m.id, from: m.from, to: m.to }); if (m.fee) { if (banded) errors.push(`${m.name}: no fee for a loan between your own clubs`); else pay(m.to, m.from, m.fee, "fee", m.id); fees[m.id] = m.fee; } continue; }
    if (m.fee) { any = true; pay(m.to, m.from, m.fee, "fee", m.id); fees[m.id] = m.fee; }
    if (m.from && m.to) { const v = fin?.value ? fin.value(m.id) || 0 : 0; of(m.from).gives += v; of(m.to).gets += v; }
  }
  if (!fin) return { errors: any ? ["The books cannot be read"] : [], sides, ledger, fees, lent, back, picks, any };
  // Money moves only between clubs that have books: none for a college, a national side or anything in Arterra.
  if (any) for (const k of plan.parts || []) if (!fin.books.has(k) && (sides[k]?.paid || sides[k]?.got || lent.some(l => l.from === k || l.to === k) || picks.some(x => x.to === k)))
    errors.push(`${nm(k)} has no books: no fee, loan or pick`);
  for (const k of Object.keys(sides)) {
    const s = sides[k]; s.net = s.got - s.paid; s.before = fin.balance.get(k) || 0; s.after = s.before + s.net;
    // No club ends a deal below zero unless the deal leaves it better off than it found it.
    if (s.net < 0 && s.after < 0) errors.push(`${nm(k)} cannot pay: ${dollars(-s.after)} short`);
  }
  if (banded) for (const k of plan.parts || []) {
    const s = sides[k]; if (!s || !fin.books.has(k) || (!s.gives && !s.gets)) continue;
    if (!s.gets || !s.gives || s.gives / s.gets < band[0] - 1e-9 || s.gives / s.gets > band[1] + 1e-9)
      errors.push(`${nm(k)} gives ${dollars(s.gives)} for ${dollars(s.gets)}: between your own clubs, half to double`);
  }
  return { errors: [...new Set(errors)], sides, ledger, fees, lent, back, picks, any };
}

// What a deal that went live did to the books, for the registry server to write down (the ledger's rows, the picks moved
// on the draft board, the loans begun and ended) and for the trades log (each man's fee, who was lent).
export const dealEffect = (plan, pay) => ({ parts: plan.parts, men: (plan.moves || []).filter(m => m.kind === "player" || m.kind === "manager").map(m => m.id),
  ledger: pay.ledger, fees: pay.fees, lent: pay.lent, back: pay.back, picks: pay.picks });
// The books moved on by a deal's effect, so the next deal in the same save is judged against what this one left.
export function spend(fin, e) {
  if (!fin || !e) return fin;
  for (const r of e.ledger || []) fin.balance.set(r.team, (fin.balance.get(r.team) || 0) + r.amount);
  for (const k of e.picks || []) { const p = fin.draft?.id === k.draft ? fin.draft.picks.find(x => x.n === k.n) : null; if (p) p.club = k.to; }
  fin.loans = [...(fin.loans || []).filter(l => !(e.back || []).includes(l.id)), ...(e.lent || []).map(l => ({ ...l }))];
  return fin;
}
// A copy of the books a save can spend from without touching the ones it was given.
export const finCopy = (fin) => (fin ? { ...fin, balance: new Map(fin.balance), draft: fin.draft ? JSON.parse(JSON.stringify(fin.draft)) : null, loans: [...(fin.loans || [])] } : null);
