// THE TEAM BRAIN. The first brain built every man's spot from a stack of layers -- formation anchor,
// duties re-dealt from nothing each slice, runs, a block, a dozen pulls -- each overwriting the last,
// and nothing above any of them knew what the SIDE was trying to do. Its phase of play was written and
// never read. This one starts from the side's plan:
//
//   1. THE PHASE. With the ball: build-up, progression, final third, or a counter. Without it: counter-
//      press, high press, block, or recovering when caught out. Held for a few slices before it changes.
//   2. THE SHAPE. With the ball, every man takes the lane and line his role asks for in this phase, the
//      side keeps its rest defence behind the ball, no two men stand on each other (one of them moves --
//      which is where the winger comes inside when the full-back overlaps), and each man then finds the
//      spot near his own where the passer can actually see him. Without it, a block of real lines that
//      slides with the ball, a back line whose height is set by the man on the ball, zonal marking that
//      leans onto whoever is in the zone, and a runner in behind followed.
//   3. THE PRESS, as a unit. One man goes, on a curve that shuts the most dangerous pass; the next covers
//      him or jumps the nearest receiver when the moment says so; the front men stand in the passing
//      lanes instead of in a row. After losing it, the nearest few counter-press for as long as the style
//      wants, and everybody else holds instead of retreating.
//   4. RUNS, announced on the side's board: in behind, overlap, underlap, coming short, attacking the box,
//      the third man, give-and-go. A run vacates a cell and the shape refills it; a striker dropping short
//      invites the run in behind he has just made room for.
//
// What a man does with the ball is the player brain (mind/decide.ts). The keeper and the man running with
// the ball keep the first brain's positioning (meKeeperPos, meCarrierPos) for now.
import { CFG, ME_DT, NO_INSTRUCTIONS } from "../config";
import { meAttrs, meBadgeFx, meSpeed } from "../attributes";
import { meHungarian } from "../assignment";
import { ME_HALF_W, ME_SIDES, PITCH_L, PITCH_W, meDanger, meDir, meGoalX, meIntercept, meLaneBlock, meOffsideLine, mePassRisk,
         meOther, mePressure, meTimeToBallMs } from "../geometry";
import { meCarrierPos, meKeeperPos } from "../brain";
import { MT } from "./tune";
import { spRnd } from "../setpiece";
import { ROLES, mindRoles } from "./roles";
import { angDiff, mindAware, mindRand, mindSenseInit } from "./perceive";
import { mindCarrier, mindJockey } from "./duel";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const PH_IX = { build: 0, progress: 1, final: 2, counter: 1 };

// ---- setup --------------------------------------------------------------------------------------
export function mindInit(s, rng) {
  const mp = s.mePos;
  const drill = {};
  for (const side of ME_SIDES) drill[side] = clamp(((s.mgmt?.[side] ?? 60) - 40) / 50, 0, 1);
  mp.mind = {
    r: rng ? (Math.floor(rng.u() * 4294967295) | 0) || 0x9e3779b9 : 0x9e3779b9,
    drill, lastSide: mp.side, epi: 1,
    ph: { home: { ph: "block", t: 0, cand: null, candT: 0, won: -999, lost: -999 },
          away: { ph: "block", t: 0, cand: null, candT: 0, won: -999, lost: -999 } },
    p1: { home: -1, away: -1 }, p2: { home: -1, away: -1 },
    L: { home: 20, away: 20 }, roster: { home: "", away: "" },
  };
  for (const side of ME_SIDES) {
    mindRoles(s, side);
    mindDefSlots(s, side);
    for (const p of s.players[side]) if (p) initMan(s, p);
    mp.mind.roster[side] = rosterKey(s, side);
  }
  mindSenseInit(s);
}

function initMan(s, p) {
  const M = s.mePos.mind;
  p._eff = MT.effJog; p._run = null; p._runT = 0; p._cool = 0; p._cut = 0;
  // Where an undrilled man takes up his cell is a little off, and it is the SAME little off all match:
  // that is his habit, not a coin flipped every slice.
  p._dn = [mindRand(M) * 2 - 1, mindRand(M) * 2 - 1];
  p._refT = 0; p._rdx = 0; p._rdy = 0;
}

const rosterKey = (s, side) => (s.plan?.[side]?.style ?? s.styles?.[side] ?? "") + "/" + s.players[side].map(p => (p ? (p.off ? "x" : p.name + ":" + p.pos) : "-")).join("|");

// THE DEFENSIVE SHAPE THE FORMATION BECOMES. Each outfielder is given a spot in the out-of-possession
// shape (ME_DEF_FORM, built in meInit as mp.dslots) by optimal assignment from his natural spot, and the
// spot is kept as a relative depth (0 the back line, 1 the furthest forward) and a width.
function mindDefSlots(s, side) {
  const mp = s.mePos, ps = s.players[side];
  let ds = mp.dslots?.[side] || [];
  const outf = [];
  for (let i = 0; i < ps.length; i++) if (ps[i] && !ps[i].off && ps[i].pos !== "GK") outf.push(i);
  if (!ds.length || !outf.length) return;
  // A MAN DOWN, THE SHAPE CHANGES: the furthest-forward spots are the ones a side gives up, so a 4-4-2
  // becomes a 4-4-1 and the back line is never the one left short.
  if (outf.length < ds.length) ds = [...ds].sort((a, b) => a.bd - b.bd).slice(0, outf.length);
  let mn = Infinity, mx = -Infinity;
  for (const d of ds) { if (d.bd < mn) mn = d.bd; if (d.bd > mx) mx = d.bd; }
  const span = Math.max(1, mx - mn);
  const n = Math.max(outf.length, ds.length);
  const a = [];
  for (let r = 0; r < n; r++) {
    const row = [];
    for (let c = 0; c < n; c++) {
      if (r >= outf.length || c >= ds.length) { row.push(0); continue; }
      const p = ps[outf[r]], d = ds[c];
      row.push((p._bd0 - d.bd) ** 2 + ((p._bw0 - d.bw) * 1.2) ** 2);
    }
    a.push(row);
  }
  const res = meHungarian(a, n);
  for (let r = 0; r < outf.length; r++) {
    const c = res[r], p = ps[outf[r]];
    const d = c >= 0 && c < ds.length ? ds[c] : { bd: p._bd0, bw: p._bw0 };
    p._dr = clamp((d.bd - mn) / span, 0, 1);
    p._dw = d.bw;
  }
}

// A substitution or a red card changes who is out there: roles and the defensive shape are re-dealt.
// A man nobody has set up yet forces it even when the roster reads the same: a squad that lists a
// player twice, once in the XI and once on the bench, can bring him on for himself, and the name and
// position the roster is keyed on never change.
function mindRoster(s, side) {
  const M = s.mePos.mind, k = rosterKey(s, side);
  if (M.roster[side] === k && !s.players[side].some(p => p && p._dn === undefined)) return;
  M.roster[side] = k;
  mindRoles(s, side);
  mindDefSlots(s, side);
  for (const p of s.players[side]) if (p && p._dn === undefined) initMan(s, p);
}

// ---- small geometry -----------------------------------------------------------------------------
const ownX = (side) => meGoalX(meOther(side));
const depthOf = (side, x) => (x - ownX(side)) * meDir(side);
const xAt = (side, d) => ownX(side) + meDir(side) * d;
const stratOf = (s, side) => s.strategy?.[side] || NO_INSTRUCTIONS;

// Where their lines are, in our depth: the back line (their deepest four), their midfield (the next
// four), and the offside line.
function oppLines(s, side) {
  const ds = [];
  for (const q of s.players[meOther(side)]) if (q && !q.off && q.pos !== "GK") ds.push(depthOf(side, q.x));
  ds.sort((a, b) => b - a);
  const avg = (a, b) => { let t = 0, n = 0; for (let k = a; k < Math.min(b, ds.length); k++) { t += ds[k]; n++; } return n ? t / n : null; };
  const back = avg(0, 4) ?? 70, mid = avg(4, 8) ?? back - 15;
  return { back, mid, off: depthOf(side, meOffsideLine(s, side)) };
}

// PATIENCE: how long a side will keep the ball going back and across before it has to go forward. A
// direct side (passingDir, approachPlay up) has almost none -- it wins it and goes, or it goes long; a
// possession side, told to play short and to hold it when it wins it, will recycle all day. It is used
// as a limit on what the man on the ball looks at (mind/decide.ts), never as a weight on what anything
// is worth.
export const mindPatience = (st) => clamp(0.5 - 0.2 * (st.passingDir || 0) - 0.15 * (st.approachPlay || 0)
                                          + ((st.possWon || 0) < 0 ? 0.15 : 0), 0, 1);

// ---- 1. THE PHASE --------------------------------------------------------------------------------
// How long after winning it a side goes for the throat, and how long after losing it it hunts the ball,
// are the possWon / possLost instructions; how high it presses is pressingLOE.
const counterWin = (st) => Math.round(((st.possWon || 0) > 0 ? 6.0 : (st.possWon || 0) < 0 ? 0 : 3.2) / ME_DT);
const cpWin = (st) => Math.round(((st.possLost || 0) > 0 ? 5.0 : (st.possLost || 0) < 0 ? 0.5 : 2.2) / ME_DT);
const engageD = (st, short) => ((st.pressingLOE || 0) - (short ? 1 : 0) >= 0 ? 66 - 8 * ((st.pressingLOE || 0) - (short ? 1 : 0)) : 999);
// Outfielders a side has on the pitch, and whether it is short of the ten it started with.
const shortOf = (s, side) => s.players[side].filter(p => p && !p.off && p.pos !== "GK").length < 10;
const blockCap = (st) => 32 + 6 * (st.defLine || 0);

function mindPhase(s, side) {
  const mp = s.mePos, M = mp.mind, P = M.ph[side], st = stratOf(s, side);
  const ours = mp.side === side, bD = depthOf(side, mp.bx);
  let ph;
  if (ours) {
    // A COUNTER IS ON when they are short at the back. Counting every man of theirs between the ball and their goal
    // missed the commonest chance of all: the ball won in our own box with their attackers standing round it, upfield
    // of the ball but sixty metres from their own goal. Traced, a third of all regains came there, with 0.6 of their
    // outfielders in their own half -- and none of them was ever a counter, because those attackers counted as
    // defenders. So it is also on when few of theirs are back where they can defend their goal: goal-side of the
    // ball and within cntBackD of it.
    let ahead = 0, back = 0;
    for (const q of s.players[meOther(side)]) if (q && !q.off && q.pos !== "GK" && depthOf(side, q.x) > bD) {
      ahead++;
      if (depthOf(side, q.x) > PITCH_L - MT.cntBackD) back++;
    }
    // ...and it lasts while they are still short: a break from our own box is seventy metres, and the window a break
    // from midfield needs ran out with the ball at our own thirty-metre line. A side that does not break (possWon
    // -1) has no window to stretch.
    // (Few of them back near their own goal is "short" only for a ball won deep: with the ball in midfield against a
    // block standing at midfield nobody is near their goal, and that is a settled side, not one caught out.)
    P.short = back <= MT.cntBack && bD < MT.cntShortD;
    const win = counterWin(st) * (P.short ? MT.cntShortX : 1);
    // ...AND ONLY WHILE THEY ARE OUTNUMBERED OR SHORT (22 November 2026). Six of their ten outfielders goal-side of the
    // ball is most of a settled block, so any ball won in midfield was a "counter" for the whole window: traced among
    // the best national sides, three-quarters of all the time a side had the ball it was countering, every forward
    // sprinting to their last line and nobody within thirty metres ahead of the man on it. A break is on with cntAhead
    // of them or fewer between the ball and their goal, or with few of them back at all.
    if (mp.tick - P.won < win && (ahead <= MT.cntAhead || P.short) && bD < 88) ph = "counter";
    else ph = bD < MT.buildTo ? "build" : bD < MT.finalFrom ? "progress" : "final";
  } else {
    let behind = 0, near = 0;
    for (const q of s.players[side]) {
      if (!q || q.off || q.pos === "GK") continue;
      if (depthOf(side, q.x) < bD - 1) behind++;
      if (Math.hypot(q.x - mp.bx, q.y - mp.by) < MT.cpRange) near++;
    }
    if (mp.tick - P.lost < cpWin(st) && near >= 2) ph = "cpress";
    else if (behind < 5 && bD < 62) ph = "recover";
    else if (bD > engageD(st, shortOf(s, side))) ph = "press";
    else ph = "block";
  }
  if (ph === P.ph) { P.t++; P.cand = null; P.candT = 0; return; }
  if (P.cand === ph) P.candT++; else { P.cand = ph; P.candT = 1; }
  // Losing or winning the ball changes the phase at once; drifting from one band to the next waits.
  const flip = (ours !== (P.ph === "build" || P.ph === "progress" || P.ph === "final" || P.ph === "counter"));
  if (flip || ph === "cpress" || ph === "counter" || ph === "recover" || P.candT >= MT.phaseHold) {
    P.ph = ph; P.t = 0; P.cand = null; P.candT = 0;
  }
}

// ---- the tick ------------------------------------------------------------------------------------
export function mindTick(s, rng, out) {
  const mp = s.mePos, M = mp.mind;
  if (!M) return;
  // Possession changed hands: the winners' counter clock and the losers' counter-press clock start, and
  // every run of the side that lost it ends.
  if (M.lastSide !== mp.side) {
    if (M.ph[mp.side]) M.ph[mp.side].won = mp.tick;
    const lostS = meOther(mp.side);
    if (M.ph[lostS]) M.ph[lostS].lost = mp.tick;
    for (const q of s.players[lostS]) if (q) { q._run = null; q._runT = 0; }
    M.lastSide = mp.side; M.epi++;
    (M.recyc = M.recyc || { home: 0, away: 0 })[mp.side] = 0;
  }
  for (const side of ME_SIDES) { mindRoster(s, side); mindPhase(s, side); }
  // A beaten man is turning and chasing for a few slices; it runs down here, every slice. And whatever a
  // man was doing with the ball -- a knock, a shield, a feint -- ends when he no longer has it.
  for (const side of ME_SIDES) {
    const ps = s.players[side];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i]; if (!p) continue;
      if (p._beat > 0) p._beat--;
      if (!(mp.side === side && mp.idx === i)) { p._knockL = 0; p._dribV = 0; p._shield = false; p._fk = 0; }
    }
  }
  for (const side of ME_SIDES) {
    if (mp.side === side) mindAttack(s, side);
    else mindDefend(s, side);
  }
  // THE RUNNER'S JUMP (22 November 2026, the user: "through balls barely work"). A man who goes in behind chose the
  // moment and is facing where he is going; the man marking him has to see it, turn and go. Here the marker moved off
  // with him in the same slice at the same pace, goal-side: traced, an opponent was first to half of all balls played
  // in behind, and half of those were the runner's own marker, who had stood 2.3 m from him as it was struck. For the
  // first slices of a run in behind (jumpLo for the most aware defender, jumpHi for the least: his reading of the game,
  // which is his rating) the men within jumpR of the runner are still reacting.
  for (const side of ME_SIDES) {
    if (mp.side !== side) continue;
    for (const q of s.players[side]) {
      if (!q || q.off) continue;
      // ...and again, more briefly, as a ball into his run is struck: the runner knew it was coming, his marker did not.
      const run = q._run === "behind" && q._goT != null && (q._runT ?? 0) > 0 ? mp.tick - q._goT : 99;
      const hit = q._thruT != null ? mp.tick - q._thruT : 99;
      if (run >= MT.jumpHi && hit >= MT.jumpHitHi) continue;
      const presser = s.players[meOther(side)][M.p1[meOther(side)]];
      for (const o of s.players[meOther(side)]) {
        // The man on the ball's presser is not slowed by somebody else's run: he is not watching the runner.
        if (!o || o.off || o.pos === "GK" || o === presser || Math.hypot(o.x - q.x, o.y - q.y) > MT.jumpR) continue;
        // (TIGHT MARKER, badge: sooner. LOSES HIS MAN, a flaw: later.)
        // (VOCAL, badge: a talker within MT.callerR of him has already told him of the runner; MT.callTight of his call.)
        let told = 0;
        for (const tm of s.players[meOther(side)]) { if (!tm || tm.off || tm === o) continue; const c = meBadgeFx(tm).call;
          if (c > told && Math.hypot(tm.x - o.x, tm.y - o.y) < MT.callerR) told = c; }
        const un = clamp(1 - mindAware(o) - (meBadgeFx(o).tight ?? 0) - told * MT.callTight, 0, 1);
        if (run < Math.round(MT.jumpLo + (MT.jumpHi - MT.jumpLo) * un) || hit < Math.round(MT.jumpHitLo + (MT.jumpHitHi - MT.jumpHitLo) * un)) {
          o._eff = Math.min(o._eff ?? 1, MT.jumpEff);
          if (globalThis.__fire) globalThis.__fire.jump = (globalThis.__fire.jump || 0) + 1;      // behaviour audit: does it bite
        }
      }
    }
  }
  // ...and a defender a dribbler has wrong-footed (mind/duel.ts) is getting his feet back.
  for (const o of s.players[meOther(mp.side)] || []) if (o && !o.off && (o._wfT ?? 0) > mp.tick) o._eff = Math.min(o._eff ?? 1, MT.wrongEff);
  // The keeper and the man on the ball, as the first brain places them.
  for (const side of ME_SIDES) {
    const ps = s.players[side];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p || p.off) continue;
      if (mp.side === side && mp.idx === i) { p._closing = false; mindCarrier(s, side, i); p._eff = 1; continue; }
      if (p.pos === "GK") { p._closing = false; p._gkGo = false; p._holdX = null; meKeeperPos(s, side, i); p._eff = 1; }
    }
  }
}

// ---- 2a. WITH THE BALL ---------------------------------------------------------------------------
function laneY(s, side, p, code, st) {
  const L = (p._bw0 ?? ME_HALF_W) < ME_HALF_W;           // the left of the pitch as his slot sits
  const w = st.width || 0;
  const wide = clamp(MT.laneWide0 - w * MT.laneWideStep, 1.5, 9);
  const half = MT.laneHalf - w * 0.8;
  switch (code) {
    case "wide": return L ? wide : PITCH_W - wide;
    case "half": return L ? half : PITCH_W - half;
    case "split": return L ? 12 - w : PITCH_W - 12 + w;
    case "center": return ME_HALF_W + ((p._bw0 ?? ME_HALF_W) - ME_HALF_W) * 0.35;
    default: return ME_HALF_W + ((p._bw0 ?? ME_HALF_W) - ME_HALF_W) * (0.82 + 0.06 * w);
  }
}

function lineD(code, g) {
  switch (code) {
    case "attack": return g.off - MT.attackOff;
    case "between": return g.between;
    case "high": return Math.min(g.between - 2, g.bD + 9);
    case "support": return g.bD + MT.supportAhead;
    case "hold": return (g.bD + MT.supportAhead + g.base) / 2;
    case "base": return g.base;
    case "deep": return g.deep;
    default: return g.bD;
  }
}

function mindAttack(s, side) {
  const mp = s.mePos, M = mp.mind, ps = s.players[side], st = stratOf(s, side), dir = meDir(side);
  const P = M.ph[side], ph = P.ph === "counter" ? "counter" : P.ph;
  const plan = s.plan[side];
  const drill = M.drill[side];
  const bD = depthOf(side, mp.bx);
  const ol = oppLines(s, side);
  const restGap = ph === "build" ? MT.restGapBuild : ph === "final" ? MT.restGapFinal : MT.restGapProg;
  const g = {
    bD, off: ol.off,
    between: clamp((ol.back + ol.mid) / 2, bD + MT.betweenMin, ol.off - 3),
    base: clamp(bD - restGap, MT.restFloor, MT.restCeil),
    deep: M.spDeep ?? clamp(Math.min(bD - 2, 14), 6, 20),
  };
  const phi = PH_IX[ph] ?? 1;
  const carrier = mp.idx >= 0 ? ps[mp.idx] : null;
  // The side's own back line, for the keeper's sweeping depth: the deepest outfield cell.
  let deepest = 99;
  // ---- CELLS ----
  const cells = [];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p || p.off || p.pos === "GK" || (mp.idx === i)) continue;
    const r = p._role2 || ROLES.cm;
    let y = laneY(s, side, p, r.lane[phi], st);
    let d = lineD(r.ln[phi], g) + (r.lnOff[phi] || 0);
    // STILL UP FROM THE CORNER (setpiece.ts, _upT): while the ball is kept in the last third he holds the edge of the
    // box for the second ball and the recycled one, in the middle, before he goes back.
    const up = !!CFG.spUpT && p._upT != null && mp.tick - p._upT < CFG.spUpT && (ph === "final" || ph === "progress") && bD > 60;
    if (up) { d = PITCH_L - CFG.spUpD; y = clamp(p.y, ME_HALF_W - 12, ME_HALF_W + 12); }
    // THE LONG SHOT MAN ON THE EDGE (CFG.lsEdge, mind/roles.ts edge): in the last third he holds the edge of the box,
    // central and a little to the ball's side, for the lay-off and the cut-back, instead of running into it. On the break
    // (lsEdgeCounter) he is the man who trails it, arriving at the edge as the others go for the box.
    const edge = !!CFG.lsEdge && !up && !!r.edge && !!meBadgeFx(p).edge && (p._runT ?? 0) <= 0
      && (ph === "final" || (ph === "progress" && bD > 64) || (CFG.lsEdgeCounter && ph === "counter" && bD > CFG.lsEdgeCounter));
    if (edge) { d = PITCH_L - CFG.lsEdge; y = clamp(ME_HALF_W + (mp.by - ME_HALF_W) * 0.25, ME_HALF_W - 9, ME_HALF_W + 9); }
    // A COUNTER IS A SPRINT. Everybody whose job is going forward goes, now: the forwards and the men who run in
    // behind to their last line, each in his own lane so the break is spread across the pitch, and the rest of
    // the attacking men to just in front of their back line. It used to be "a step higher than usual" -- eight
    // metres -- which for a side that won it on its own eighteen-yard line was nobody anywhere near the ball:
    // breaks from a deep block reached the final third one time in seven and ended in a shot one in thirty.
    if (ph === "counter" && !edge && r.ln[1] !== "base" && r.ln[1] !== "deep" && r.rest < 0.7) {
      const runner = r.ln[2] === "attack" || (r.run.behind || 0) >= 0.4;
      d = Math.max(d, runner ? g.off - 1 : Math.min(g.off - MT.cntSupport, d + 8 + MT.cntSurge * (1 - r.rest)));
    }
    // The whole shape leans toward the ball, except the far wide man, who keeps the switch on.
    const wideLane = r.lane[phi] === "wide";
    const farWide = wideLane && Math.sign(y - ME_HALF_W) !== Math.sign(mp.by - ME_HALF_W);
    if (!farWide) y += (mp.by - ME_HALF_W) * MT.ballShift * (wideLane ? 0.35 : 1);
    // Nobody but a man on the last line stands past it.
    d = Math.min(d, g.off - (r.ln[phi] === "attack" ? MT.attackOff : 2.5));
    d = clamp(d, 4, 101);
    y += p._dn[0] * MT.drillNoise * (1 - drill);
    d += p._dn[1] * MT.drillNoise * (1 - drill) * 0.7;
    cells.push({ i, p, r, y: clamp(y, 1.5, PITCH_W - 1.5), d, run: (p._runT ?? 0) > 0, up, edge,
                 prio: r.rest * 3 + (wideLane ? 1 : 0) - Math.hypot(depthOf(side, p.x) - d, p.y - y) * 0.02 });
    if (r.rest >= 0.7 && d < deepest) deepest = d;
  }
  // ---- THE BOX, WHEN THE BALL IS WIDE ----
  // With the ball out wide in the last third a side fills the box -- near post, far post, the spot, and a
  // man on the edge for the cut-back -- with the men whose job it is to get there. A wide side sends more.
  // They hold the offside line until the ball comes in (the cells are clamped to it); the run at the ball
  // is the box run that goes with the cross.
  if ((ph === "final" || (ph === "progress" && bD > 64) || ph === "counter") && Math.abs(mp.by - ME_HALF_W) > 12) {
    const nearS = mp.by < ME_HALF_W ? -1 : 1;
    // One more than there was (boxMore, 22 November 2026): traced, 1.6 attackers in the area when a cross came down
    // against three defenders, so a cross had nobody to find in front of goal and was not played.
    const boxN = 2 + MT.boxMore + ((st.width || 0) > 0 ? 1 : 0) + ((st.width || 0) > 1 ? 1 : 0) + (ph === "final" ? 1 : 0);
    const spots = [[99.5, nearS * 2.5], [98.5, -nearS * 4.5], [94, 0], [96, -nearS * 8], [87.5, -nearS * 3]];
    const cand = cells.filter(c => !c.run && !c.edge && c.r.rest < 0.7 && Math.abs(c.p.y - mp.by) + Math.abs(depthOf(side, c.p.x) - bD) > 6)
                      .sort((a, b) => ((b.r.run.box || 0) - (a.r.run.box || 0))
                                      || (Math.hypot(depthOf(side, a.p.x) - 95, a.p.y - ME_HALF_W) - Math.hypot(depthOf(side, b.p.x) - 95, b.p.y - ME_HALF_W)));
    cand.slice(0, Math.min(boxN, spots.length)).forEach((c, k) => {
      c.d = spots[k][0]; c.y = ME_HALF_W + spots[k][1]; c.prio += 1.5; c.box = true;
    });
  }
  // ---- REST DEFENCE ----
  // In the last two phases the side keeps restN outfielders behind the ball; if the roles leave too
  // few, the most defensive of the rest are held back, at a width that covers the middle.
  if (ph === "progress" || ph === "final" || ph === "counter") {
    // ...and one more than they have left up to break: a man loitering between the ball and our goal is a
    // counter waiting to happen, and he is watched (their plan.outlet).
    // ...but a man running back to his own goal is not loitering. On a break from our box every attacker of theirs is
    // between the ball and our goal, chasing it, and counting them kept six of ours at home to watch men who were
    // leaving: the break went with three.
    let loiter = 0;
    for (const q of s.players[meOther(side)])
      if (q && !q.off && q.pos !== "GK" && depthOf(side, q.x) < bD - 12 && ((q.vx || 0) / ME_DT) * dir < MT.loiterBack) loiter++;
    const need = Math.min(6, Math.max(2, loiter + 1, plan.restN - ((st.possLost || 0) > 0 ? 1 : 0) + ((st.possLost || 0) < 0 ? 1 : 0)
                             + (shortOf(s, side) ? 1 : 0)));
    let have = 0;
    for (const c of cells) if (!c.run && c.d < bD - 4) have++;
    if (have < need) {
      const extra = cells.filter(c => !c.run && !c.up && !c.edge && c.d >= bD - 4).sort(   // (a man still up from the corner is not the rest defence's to take)
        (a, b) => b.r.rest - a.r.rest || a.d - b.d);
      for (const c of extra) {
        if (have >= need) break;
        c.d = Math.min(c.d, (g.base + bD) / 2);
        c.y = clamp(c.y, 16, PITCH_W - 16);
        c.prio += 2; have++;
      }
    }
  }
  // ---- THE THREAT, WHILE WE HAVE THE BALL (manager.ts, meThreatPlan) ----
  // His marker does not go forward and leave him. Traced over nineteen matches with the plan on, the nearest defender
  // stood 4.5 m from the marked man two seconds before each goal he scored, against 3.1 m the rest of the time: he
  // scored on the break, with his marker upfield. While the man stays between the ball and our goal the marker stands
  // goal-side of him, as one of the men kept back.
  const TH = MT.thrRest && !mp.sp ? s.threat?.[side] : null;
  if (TH && TH.q && !TH.q.off && s.players[meOther(side)].includes(TH.q)) {
    const c = cells.find(c0 => c0.p === TH.m), qd = depthOf(side, TH.q.x);
    if (c && !c.run && qd < bD - 6 && Math.abs(TH.q.y - c.y) < MT.thrLeash0 + MT.thrLeash1 * TH.lvl + 6) {
      c.d = clamp(qd - 2.5, 4, 101); c.y = TH.q.y + (ME_HALF_W - TH.q.y) * 0.1; c.prio += 4; c.thr = true;
    }
  }
  // ---- NOBODY ON TOP OF ANYBODY ----
  // Placed in order of who has the better claim; a man whose cell is already taken moves to the nearest
  // free one -- inside or outside a lane, or a step up or back. This is the full-back overlapping and the
  // winger coming inside, and the striker dropping and the midfielder going past him.
  const placed = [];
  for (const c of cells) if (c.run) placed.push({ y: (c.p._ry ?? c.y), d: depthOf(side, c.p._rx ?? xAt(side, c.d)) });
  cells.sort((a, b) => b.prio - a.prio);
  const clash = (y, d) => placed.some(q => Math.abs(q.y - y) < MT.occLane && Math.abs(q.d - d) < MT.occDepth);
  for (const c of cells) {
    if (c.run) continue;
    if (clash(c.y, c.d)) {
      const ins = c.y < ME_HALF_W ? 1 : -1;
      const opts = [[ins * 9, 0], [-ins * 9, 0], [0, -8], [0, 8], [ins * 14, 0], [ins * 9, -6], [-ins * 9, -6], [ins * 9, 6], [0, -14]];
      for (const [oy, od] of opts) {
        const y2 = clamp(c.y + oy, 2, PITCH_W - 2), d2 = Math.min(c.d + od, g.off - 1.5);
        if (!clash(y2, d2)) { c.y = y2; c.d = d2; break; }
      }
    }
    placed.push({ y: c.y, d: c.d });
  }
  // ---- A RUN LEAVES A SPACE, AND SOMEBODY FILLS IT ----
  // A full-back who overlaps leaves the rest defence a man short; a midfielder who goes beyond leaves the
  // short option empty; a winger who comes inside leaves the width. The side's own principle refills it:
  // the nearest man whose own job matters less steps into it, so the shape keeps its bones while the
  // move goes on. (This is the rotation: positions are occupied, not owned.)
  {
    const imp = (c) => (c.r.rest >= 0.7 || c.r.ln[phi] === "base" || c.r.ln[phi] === "hold") ? 3
      : ((c.r.lane[phi] === "wide" && ph !== "build" && Math.sign(c.y - ME_HALF_W) === Math.sign(mp.by - ME_HALF_W))
         || (c.r.ln[phi] === "support" && Math.hypot(xAt(side, c.d) - mp.bx, c.y - mp.by) < 22)) ? 2 : 1;
    for (const v of cells) {
      if (!v.run) continue;
      const iv = imp(v);
      if (iv < 2) continue;
      const vx = xAt(side, v.d);
      if (cells.some(c => !c.run && Math.hypot(xAt(side, c.d) - vx, c.y - v.y) < 7)) continue;
      let f = null, fc = Infinity;
      for (const c of cells) {
        if (c.run || c.fill || c.up || c.edge || imp(c) >= iv) continue;
        const dd = Math.hypot(c.p.x - vx, c.p.y - v.y);
        const cost = dd + imp(c) * 6;
        if (dd < 24 && cost < fc) { fc = cost; f = c; }
      }
      if (f) { f.y = v.y; f.d = v.d; f.fill = true; }
    }
  }
  // ---- WHERE THE PASSER CAN SEE HIM ----
  // Each man looks round his cell for the spot with a lane the man on the ball can play through, away from
  // whoever is on him and not on top of a team-mate. Re-solved every few slices, staggered, and only
  // changed for something clearly better.
  for (const c of cells) {
    const p = c.p;
    if (c.run) { mindRunTarget(s, side, p, g); continue; }
    if (c.thr) {                                                     // THE THREAT: on his man, not looking for the ball
      setTarget(p, xAt(side, c.d), c.y, 0.6);
      p._duty = "hold"; p._closing = false;
      const dt = Math.hypot(p.x - p._tx, p.y - p._ty);
      p._eff = (dt > 6 ? MT.effRun : MT.effJog) * (0.86 + 0.14 * mindAware(p));
      continue;
    }
    if ((mp.tick + c.i) % MT.refineEvery === 0) {
      let best = 0, bdx = p._rdx || 0, bdy = p._rdy || 0, first = true;
      for (const [ox, oy] of REF) {
        if (c.edge && ox < 0) continue;   // the Long Shot man finds his lane across or a step up, never deeper off the edge
        const cy = clamp(c.y + oy * MT.refineR, 1.5, PITCH_W - 1.5);
        const cd = Math.min(c.d + ox * MT.refineR, g.off - (c.r.ln[phi] === "attack" ? MT.attackOff : 1.5));
        const cx = xAt(side, cd);
        const sc = refineScore(s, side, p, carrier, cx, cy) - Math.hypot(ox, oy) * MT.refineR * 0.045;
        if (first || sc > best + (ox === p._rdx0 && oy === p._rdy0 ? -0.04 : 0)) { best = sc; bdx = ox; bdy = oy; first = false; }
      }
      // A new lane is gone into, not drifted toward: eased at a third a slice and jogged, the marker reached it first.
      if (p._rdx !== undefined && (bdx !== p._rdx || bdy !== p._rdy)) p._laneT = MT.laneMoveT;
      p._rdx0 = bdx; p._rdy0 = bdy;
      p._rdx = bdx; p._rdy = bdy;
    }
    const ty = clamp(c.y + (p._rdy || 0) * MT.refineR, 1.5, PITCH_W - 1.5);
    const td = Math.min(c.d + (p._rdx || 0) * MT.refineR, g.off - (c.r.ln[phi] === "attack" ? MT.attackOff : 1.5));
    setTarget(p, xAt(side, td), ty, (p._laneT ?? 0) > 0 ? 1 : 0.35);
    p._duty = c.r.rest >= 0.7 ? "hold" : c.r.lane[phi] === "wide" ? "width" : "support";
    p._closing = false;
    // GETTING FREE. A man with somebody on his back, in range of the passer, does not stand and wait to
    // be marked out of it: he takes his man away a couple of strides, then comes back short, quick, and
    // the gap he made is where the ball goes. A good reader does it more, a drilled side does it on cue.
    if (p._chk) { p._chk.t--; if (p._chk.t <= 0 || !carrier) p._chk = null; }
    if (!p._chk && carrier && c.r.rest < 0.9 && !c.edge && (mp.tick + c.i) % 2 === 0) {
      const dc = Math.hypot(p.x - carrier.x, p.y - carrier.y);
      if (dc > 7 && dc < 26 && roomAt(s, side, p.x, p.y) < 2.6
          && mindRand(M) < 0.16 * (0.5 + mindAware(p)) * (0.6 + 0.6 * drill)) p._chk = { t: MT.chkOut + MT.chkBack };
    }
    // (2 December 2026: two slices out and two back never came back. A reversal costs him most of his acceleration, so
    // after four slices he was still drifting away and the check ended a couple of metres further from the passer. He
    // now goes chkOut slices at a run and comes back chkBack at a sprint, and he has to show for it.)
    if (p._chk) {
      const ux = p.x - carrier.x, uy = p.y - carrier.y, ul = Math.hypot(ux, uy) || 1;
      if (p._chk.t > MT.chkBack) { setTarget(p, p.x + ux / ul * 2.6, p.y + uy / ul * 2.6, 1); p._eff = MT.effRun; }
      else { setTarget(p, p.x - ux / ul * 4.5, p.y - uy / ul * 4.5, 1); p._eff = MT.effSprint; }
      p._closing = true; p._duty = "show";
      continue;
    }
    // How hard he works to get there: a counter is run at, a build-up is walked into.
    const dist = Math.hypot(p.x - p._tx, p.y - p._ty);
    let eff = dist > 14 ? 0.85 : dist > 6 ? 0.72 : MT.effJog;
    if (ph === "counter" && c.r.rest < 0.7) eff = Math.max(eff, dist > 4 ? 0.95 : 0.7);
    if (ph === "build") eff = Math.min(eff, 0.7);
    if ((p._laneT ?? 0) > 0) { p._laneT--; eff = Math.max(eff, MT.effRun); }
    p._eff = eff * (0.86 + 0.14 * mindAware(p));
  }
  // ---- THE TRIANGLE ----
  // Holding lanes is how a side keeps its shape; it is not how the man on the ball keeps it. He needs two
  // team-mates close enough to play to and on angles a defender cannot cut out together -- one ahead of
  // him and inside, one behind him and inside -- and a side that plays through the thirds gives him them.
  // When he has fewer than two open short options, the nearest men who are free to come do, to the spot
  // on that angle with the clearest lane, and the shape around them stays as it was.
  if (carrier && carrier.pos !== "GK") supportTriangle(s, side, carrier, cells, g);
  // ---- SOMEBODY TO PLAY IT FORWARD TO (mindShow) ----
  // For the man on the ball, and for the man a pass is on its way to, so the next ball is on as he takes this one.
  {
    const pp = mp.passPending;
    const anc = carrier && carrier.pos !== "GK" ? { x: carrier.x, y: carrier.y, p: carrier }
      : mp.flight && mp.fside === side && mp.fj >= 0 && ps[mp.fj] && !ps[mp.fj].off && ps[mp.fj].pos !== "GK" && pp && pp.ax != null
        ? { x: pp.ax, y: pp.ay, p: ps[mp.fj] } : null;
    if (anc) mindShow(s, side, anc, cells, g, ph);
  }
  // The keeper sweeps behind the line his side's deepest men are holding.
  (mp.blk[side] = mp.blk[side] || { line: 20, cy: ME_HALF_W, depth: 20 }).line = clamp(deepest === 99 ? bD - 25 : deepest, 6, 60);
  mindRuns(s, side, ph, g, carrier);
  mindPatterns(s, side, ph, g, carrier);
}

// ---- SIGNATURE MOVES ------------------------------------------------------------------------------
// Each style has a few moves it drills, and reaches for when the moment appears. A move is a cue (who has
// it, where, and who is placed where), the runs it sends, and the pass the man on the ball has been drilled
// to look for -- a bonus in his pricing of exactly that ball, sized by how drilled the side is and how much
// he sees. The other ten do not wait to be told: the runs start on the cue. Which moves, and how readily,
// is the plan's (plan.pats); the second ball is in mindOnPass -- the long ball's landing zone is swarmed.
function mindPatterns(s, side, ph, g, carrier) {
  const mp = s.mePos, M = mp.mind, ps = s.players[side], dir = meDir(side), drill = M.drill[side];
  const pw = s.plan[side].pats;
  M.pat = M.pat || { home: null, away: null };
  const cur = M.pat[side];
  if (cur && (mp.tick > cur.until || mp.side !== side)) M.pat[side] = null;
  if (M.pat[side] || !carrier || carrier.pos === "GK") return;
  if ((M.patCool?.[side] ?? 0) > mp.tick) return;
  const ci = ps.indexOf(carrier), cr = carrier._role2 || ROLES.cm, cD = depthOf(side, carrier.x);
  const opp = s.players[meOther(side)];
  const free = (q) => roomAt(s, side, q.x, q.y);
  const tryStart = (k, w, pat) => {
    const want = (pw[k] ?? 0) * w * (0.35 + 0.65 * drill) * (0.6 + 0.4 * mindAware(carrier));
    if (want <= 0 || mindRand(M) >= want * 0.35) return false;
    pat.k = k; pat.until = mp.tick + (pat.dur || 14); pat.from = ci;
    M.pat[side] = pat;
    (M.patCool = M.patCool || { home: 0, away: 0 })[side] = mp.tick + 20;
    (M.patN = M.patN || {})[k] = (M.patN[k] || 0) + 1;
    return true;
  };
  // THIRD MAN.
  if (pw.thirdman && cD > 25 && cD < 75 && (ph === "build" || ph === "progress")) {
    let wall = -1, wd = Infinity;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (!q || q === carrier || q.off || q.pos === "GK" || (q._runT ?? 0) > 0) continue;
      const qd = depthOf(side, q.x), d = Math.hypot(q.x - carrier.x, q.y - carrier.y);
      if (qd < cD + 6 || d > 24 || free(q) > 3.5) continue;          // ahead of the ball, marked: a wall
      if (d < wd) { wd = d; wall = j; }
    }
    if (wall >= 0) {
      let run = -1, rs = -Infinity;
      for (let j = 0; j < ps.length; j++) {
        const q = ps[j];
        if (!q || j === wall || q === carrier || q.off || q.pos === "GK" || (q._runT ?? 0) > 0) continue;
        const qr = q._role2 || ROLES.cm, qd = depthOf(side, q.x);
        if (((qr.run.behind || 0) + (qr.run.third || 0)) < 0.4 || qd < g.off - 14 || qd > g.off - 0.5) continue;
        const sc = qd - Math.abs(q.y - ps[wall].y) * 0.3;
        if (sc > rs) { rs = sc; run = j; }
      }
      if (run >= 0 && tryStart("thirdman", 1, { j: wall, kinds: ["feet"], runner: run, dur: 14 })) return;
    }
  }
  // OVERLAP AND CROSS.
  if (pw.overlap && (ph === "progress" || ph === "final") && Math.abs(carrier.y - ME_HALF_W) > 14) {
    let fb = -1, fd = Infinity;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (!q || q === carrier || q.off || (q._runT ?? 0) > 0) continue;
      const qr = q._role2 || ROLES.cm;
      if ((qr.run.overlap || 0) < 0.3 || Math.sign(q.y - ME_HALF_W) !== Math.sign(carrier.y - ME_HALF_W)) continue;
      const qd = depthOf(side, q.x), d = Math.hypot(q.x - carrier.x, q.y - carrier.y);
      if (qd > cD + 2 || d > 22) continue;
      if (d < fd) { fd = d; fb = j; }
    }
    if (fb >= 0 && tryStart("overlap", 1, { j: fb, kinds: ["through", "space", "feet"], dur: 16 })) {
      const ny = carrier.y < ME_HALF_W ? 3.5 : PITCH_W - 3.5;
      startRun(s, side, ps[fb], "overlap", Math.min(g.off + 6, cD + 14), ny);
      // ...and the box fills for the cross that is coming.
      boxRuns(s, side, carrier, ps[fb], g);
      return;
    }
  }
  // SWITCH.
  if (pw.switch && ph === "progress" && Math.abs(carrier.y - ME_HALF_W) > 8) {
    let crowd = 0;
    for (const q of opp) if (q && !q.off && Math.hypot(q.x - carrier.x, q.y - carrier.y) < 13) crowd++;
    if (crowd >= 4) {
      let far = -1, fr = 0;
      for (let j = 0; j < ps.length; j++) {
        const q = ps[j];
        if (!q || q === carrier || q.off || q.pos === "GK") continue;
        if (Math.sign(q.y - ME_HALF_W) === Math.sign(carrier.y - ME_HALF_W) || Math.abs(q.y - ME_HALF_W) < 16) continue;
        const r = free(q);
        if (r > 9 && r > fr) { fr = r; far = j; }
      }
      if (far >= 0 && tryStart("switch", 1, { j: far, kinds: ["switch", "long"], dur: 8 })) return;
    }
  }
  // OVER THE TOP.
  const cUp = Math.abs(angDiff(carrier._face ?? 0, dir > 0 ? 0 : Math.PI)) < 1.2 && mePressure(s, side, carrier.x, carrier.y) < 1.2;
  if (pw.overtop && cUp && (ph === "counter" || (cD < 60 && (cr.rest >= 0.5 || cr.risk > 0.2)))) {
    let fw = -1, fs = 0;
    for (let j = 0; j < ps.length; j++) {
      const q = ps[j];
      if (!q || q === carrier || q.off || q.pos === "GK" || (q._runT ?? 0) > 0) continue;
      const qr = q._role2 || ROLES.cm, qd = depthOf(side, q.x);
      if ((qr.run.behind || 0) < 0.4 || qd < g.off - 6) continue;
      const room = roomAt(s, side, xAt(side, Math.min(100, g.off + 12)), q.y);
      if (room > 9 && room > fs) { fs = room; fw = j; }
    }
    if (fw >= 0 && tryStart("overtop", ph === "counter" ? 1.4 : 0.4, { j: fw, kinds: ["over", "through"], dur: 10 })) {
      startRun(s, side, ps[fw], "behind", g.off + MT.runBehindL, ps[fw].y + (ME_HALF_W - ps[fw].y) * 0.3);
      ps[fw]._rHold = 0;
      return;
    }
  }
}

// THE BOX, FOR A CROSS: whoever attacks the box goes -- near post, the spot, the far post -- as the ball
// goes wide, not once it is already in the air.
function boxRuns(s, side, carrier, wide, g) {
  const ps = s.players[side];
  const near = carrier.y < ME_HALF_W ? -1 : 1;
  const spots = [[5.5, near * 2.5], [11, 0], [6.5, -near * 4.5]];
  const cand = ps.filter(q => q && q !== carrier && q !== wide && !q.off && q.pos !== "GK" && !((q._runT ?? 0) > 0)
                       && ((q._role2?.run?.box || 0) > 0.4))
                 .sort((a, b) => (b._role2.run.box - a._role2.run.box));
  cand.slice(0, 3).forEach((q, k) => startRun(s, side, q, "box", 105 - spots[k][0], ME_HALF_W + spots[k][1]));
}

function supportTriangle(s, side, c, cells, g) {
  const dir = meDir(side), ps = s.players[side];
  const laneOpen = (x, y) => 1 - Math.min(1, meLaneBlock(s, side, c.x, c.y, x, y) / 1.2);
  let open = 0;
  for (const q of ps) {
    if (!q || q === c || q.off || q.pos === "GK") continue;
    const d = Math.hypot(q.x - c.x, q.y - c.y);
    if (d > 4.5 && d < 16 && laneOpen(q.x, q.y) > 0.6 && roomAt(s, side, q.x, q.y) > 2.5) open++;
  }
  if (open >= 2) return;
  const ins = c.y < ME_HALF_W ? 1 : -1;                     // toward the middle
  const wantSpots = [[7.5, 7.5], [-6.5, 8.5], [9, -3]].map(([fx, fy]) => [c.x + dir * fx, c.y + ins * fy]);
  const used = new Set();
  for (const [sx0, sy0] of wantSpots.slice(0, 2 - open + (open === 0 ? 0 : 0))) {
    // the man: nearest free one, not a rest-defence centre-half unless the ball is deep, not on a run
    let best = null, bd = Infinity;
    for (const cl of cells) {
      const q = cl.p;
      if (cl.run || cl.edge || used.has(q) || q === c || (q._runT ?? 0) > 0) continue;   // (the Long Shot man stays on the edge)
      if (cl.r.rest >= 0.9 && depthOf(side, c.x) > 40) continue;
      const d = Math.hypot(q.x - sx0, q.y - sy0);
      if (d < bd) { bd = d; best = cl; }
    }
    if (!best || bd > 22) continue;
    used.add(best.p);
    // the spot on that angle with the clearest lane, onside and on the pitch
    let bx = sx0, by = sy0, bs = -Infinity;
    for (const [ox, oy] of [[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5], [2, 2], [-2, 2], [2, -2], [-2, -2]]) {
      const x = clamp(sx0 + ox, 2, PITCH_L - 2), y = clamp(sy0 + oy, 2, PITCH_W - 2);
      if (depthOf(side, x) > g.off - 1) continue;
      const sc = laneOpen(x, y) + Math.min(6, roomAt(s, side, x, y)) * 0.08 - Math.hypot(ox, oy) * 0.03;
      if (sc > bs) { bs = sc; bx = x; by = y; }
    }
    const p = best.p;
    setTarget(p, bx, by, 0.6);
    p._duty = "support"; p._closing = true;
    p._eff = Math.max(p._eff ?? 0, Math.hypot(p.x - bx, p.y - by) > 5 ? MT.effRun : MT.effJog);
  }
}

// SHOWING FOR THE BALL, AHEAD OF IT (22 November 2026, the user: "no real team cohesion", "bump this up to EAFC-quality
// play"). The shape gives every man a cell and lets him drift four and a half metres round it for a lane, and the
// triangle above asks only for two short options of any kind, which the men level with the ball and behind it nearly
// always are. Nothing asked for a ball FORWARD. Traced among the eight best national sides with the ball in midfield:
// one team-mate within thirty metres ahead of it, nobody at all two slices in five, and of the men who were there two
// in three stood where a defender was on the line between them and the ball -- they were free (4.7 m from the nearest
// opponent) and could not be found. So a forward pass to feet was on one slice in twenty, moves broke after two
// passes, and three shots in five came from a man who had carried it there himself.
// The side now keeps showN men open ahead of the ball. A man counts if he is far enough forward, in range, onside,
// free where he stands and the ball to him is one the passer would believe in (mePassRisk, the race the passer's own
// belief is built on). When there are too few, the men best placed to do it leave their cells for the nearest spot
// that is all of those things -- into the gap between two defenders, off the shoulder of the man screening them, into
// the pocket in front of the back line -- and hold it for as long as it stays open. Rest defence, men on runs and the
// men filling the box are left alone. How far a man will go to find the spot, and how often he looks, are his reading
// of the game: the best find it every time, the rest are a stride late.
function mindShow(s, side, anc, cells, g, ph) {
  const mp = s.mePos, dir = meDir(side), M = mp.mind;
  const fin = ph === "final";
  const fwdMin = fin ? MT.showFwdFinal : MT.showFwd;
  // Is (x, y) a ball the man at the anchor can play forward? Returns how good, or -1.
  const W = globalThis.__show;                           // harness-only: why a spot was turned down
  const rate = (x, y) => {
    const fx = (x - anc.x) * dir, L = Math.hypot(x - anc.x, y - anc.y);
    if (fx < fwdMin || L < MT.showMinD || L > MT.showMaxD) { if (W) W.rGeo++; return -1; }
    if (x < 2 || x > PITCH_L - 2 || y < 2 || y > PITCH_W - 2) { if (W) W.rPitch++; return -1; }
    if (depthOf(side, x) > g.off - 0.8) { if (W) W.rOff++; return -1; }
    const room = roomAt(s, side, x, y);
    if (room < MT.showRoom) { if (W) W.rRoom++; return -1; }
    const risk = mePassRisk(s, side, anc.x, anc.y, x, y, 0, false);
    if (risk > MT.showRisk) { if (W) W.rRisk++; return -1; }
    if (W) W.rOk++;
    return (1 - risk) + Math.min(7, room) * 0.06 + Math.min(18, fx) * 0.012;
  };
  // Who already is one, and who has been sent to be.
  let have = 0;
  const spots = [];
  const cand = [];
  for (const c of cells) {
    const p = c.p;
    if (p === anc.p) continue;
    if (p._shw && (mp.tick - p._shw.t > MT.showKeep || c.run || p._chk)) p._shw = null;
    if (c.run || p._chk) { if (c.run && rate(p._rx ?? p.x, p._ry ?? p.y) >= 0) have++; continue; }
    if (p._shw) {
      // He keeps the spot he was sent to while it is still a ball: a pocket abandoned the moment it wobbles is no option.
      if (rate(p._shw.x, p._shw.y) >= 0) { have++; spots.push(p._shw); continue; }
      p._shw = null;
    }
    if (rate(p.x, p.y) >= 0) { have++; spots.push({ x: p.x, y: p.y }); continue; }
    if (c.r.rest >= 0.7 || c.box || c.edge) continue;
    cand.push(c);
  }
  // Re-send the men already sent, whatever else happens below.
  const send = (p, sp) => {
    setTarget(p, sp.x, sp.y, 1);
    p._duty = "show"; p._closing = true;
    const d = Math.hypot(p.x - sp.x, p.y - sp.y);
    p._eff = d > 6 ? MT.effSprint : d > 2 ? MT.effRun : MT.effJog;
  };
  for (const c of cells) if (c.p._shw) send(c.p, c.p._shw);
  if (W) { W.calls++; W["have" + Math.min(3, have)]++; W.cand += cand.length; W[ph] = (W[ph] || 0) + 1; }
  if (have >= MT.showN) return;
  // EVERY SPOT AHEAD OF THE BALL THAT IS A BALL, on a three-metre grid, and for each of the men who could go, the best
  // of them inside the ground his reading of the game lets him cover for it. (Looking round each man instead, eight ways
  // at three distances, found nothing three times in five: a quarter of the ground ahead of the ball is a spot, with a
  // man within ten metres of one three times in five, but rarely on one of the bearings tried.)
  const grid = [];
  for (let fx = fin ? -1 : MT.showFwd + 1; fx <= 24; fx += 3) for (let ly = -21; ly <= 21; ly += 3) {
    const x = anc.x + dir * fx, y = anc.y + ly;
    if (spots.some(q => Math.hypot(q.x - x, q.y - y) < MT.showApart)) continue;
    const r = rate(x, y);
    if (r >= 0) grid.push({ x, y, r });
  }
  const opts = [];
  if (grid.length) for (const c of cand) {
    const p = c.p, aw = mindAware(p);
    if ((mp.tick + c.i) % (aw > 0.75 ? 1 : aw > 0.4 ? 2 : 3) !== 0) continue;
    const reach = MT.showReachLo + (MT.showReachHi - MT.showReachLo) * aw;
    let best = null, bs = -Infinity;
    for (const q of grid) {
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d > reach) continue;
      const sc = q.r - d * MT.showTravel;
      if (sc > bs) { bs = sc; best = q; }
    }
    if (best) opts.push({ c, sp: best, sc: bs });
  }
  if (W) { W.short++; W.opts += opts.length; if (!opts.length) W.none++; }
  opts.sort((a, b) => b.sc - a.sc);
  for (const o of opts) {
    if (have >= MT.showN) break;
    if (spots.some(q => Math.hypot(q.x - o.sp.x, q.y - o.sp.y) < MT.showApart)) continue;
    o.c.p._shw = { x: o.sp.x, y: o.sp.y, t: mp.tick };
    spots.push(o.c.p._shw); have++;
    send(o.c.p, o.c.p._shw);
  }
}

// Nine spots round his cell: in front, behind, either side, and the corners.
const REF = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [0.7, -0.7], [-0.7, 0.7], [-0.7, -0.7]];

function refineScore(s, side, p, carrier, x, y) {
  const opp = s.players[meOther(side)];
  let near = 99;
  for (const q of opp) if (q && !q.off) { const d = Math.hypot(q.x - x, q.y - y); if (d < near) near = d; }
  let crowd = 0;
  for (const q of s.players[side]) if (q && q !== p && !q.off) { const d = Math.hypot(q.x - x, q.y - y); if (d < 6) crowd += (6 - d) / 6; }
  let lane = 0.5;
  if (carrier) {
    const L = Math.hypot(x - carrier.x, y - carrier.y);
    if (L > 3 && L < 42) lane = 1 - Math.min(1, meLaneBlock(s, side, carrier.x, carrier.y, x, y) / 1.2);
    else if (L <= 3) lane = 0.2;
  }
  return lane * 0.55 + Math.min(9, near) * 0.05 - crowd * 0.3;
}

// Move his steering target toward a point, eased unless he must get there at once.
function setTarget(p, x, y, ease) {
  x = clamp(x, 1.5, PITCH_L - 1.5); y = clamp(y, 1.5, PITCH_W - 1.5);
  if (p._tx === undefined || ease >= 1) { p._tx = x; p._ty = y; return; }
  p._tx += (x - p._tx) * ease; p._ty += (y - p._ty) * ease;
}

// ---- 4. RUNS ---------------------------------------------------------------------------------------
const RUN_T = { behind: 12, overlap: 12, underlap: 10, drop: 8, box: 11, third: 10, wall: 8 };

function mindRuns(s, side, ph, g, carrier) {
  const mp = s.mePos, M = mp.mind, ps = s.players[side], st = stratOf(s, side), dir = meDir(side);
  const drill = M.drill[side];
  for (const p of ps) if (p && (p._cool ?? 0) > 0) p._cool--;
  if (!carrier || (mp.tick % MT.runEvery) !== 0) return;
  if (ph === "build" && (st.passingDir || 0) < 1) return;
  let active = 0;
  for (const p of ps) if (p && !p.off && (p._runT ?? 0) > 0) active++;
  const cap = MT.runMaxBase + Math.max(0, st.creativity || 0) + (ph === "counter" ? 1 : 0) + (ph === "final" ? 1 : 0);
  if (active >= cap) return;
  const cD = depthOf(side, carrier.x);
  const cAw = mindAware(carrier);
  // CAN HE PLAY IT? A run is made for the man on the ball, and only when he can see it and has time.
  const cFace = Math.abs(angDiff(carrier._face ?? 0, dir > 0 ? 0 : Math.PI));
  const cPress = mePressure(s, side, carrier.x, carrier.y);
  const canPlay = clamp((1.6 - cFace) / 1.0, 0, 1) * clamp((1.8 - cPress) / 1.2, 0, 1);
  const wide = Math.abs(carrier.y - ME_HALF_W) > 15;
  let best = null, bestU = 0;
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    if (!p || p.off || p.pos === "GK" || p === carrier || (p._runT ?? 0) > 0 || (p._cool ?? 0) > 0) continue;
    const r = p._role2 || ROLES.cm;
    const pd = depthOf(side, p.x);
    const sameFlank = Math.sign(p.y - ME_HALF_W) === Math.sign(carrier.y - ME_HALF_W);
    const consider = (kind, u, rx, ry) => {
      if (u > bestU) { bestU = u; best = { p, kind, rx, ry }; }
    };
    // IN BEHIND: a man near the last line with grass beyond it in his lane, and a passer who can play it.
    // (...and near enough to him for a ball to be played: runs were made for a passer a median 38 m away.)
    if ((r.run.behind || 0) > 0 && pd > g.off - 9 && canPlay > 0.25 && Math.hypot(p.x - carrier.x, p.y - carrier.y) < MT.runPassD) {
      const tx = g.off + MT.runBehindL, ty = p.y + (ME_HALF_W - p.y) * 0.3;
      const room = roomAt(s, side, xAt(side, Math.min(100, tx)), ty);
      if (room > MT.runSpace) consider("behind", r.run.behind * canPlay * Math.min(1, room / 14) * (ph === "counter" ? 1.4 : 1), tx, ty);
    }
    // OVERLAP / UNDERLAP: round or inside a team-mate on the ball out wide on his own flank.
    if (wide && sameFlank && pd < cD + 2 && pd > cD - 18) {
      const ny = carrier.y < ME_HALF_W ? 3.5 : PITCH_W - 3.5;
      if ((r.run.overlap || 0) > 0) consider("overlap", r.run.overlap * 0.9, Math.min(g.off + 4, cD + 12), ny);
      if ((r.run.underlap || 0) > 0)
        consider("underlap", r.run.underlap * 0.9, Math.min(g.off + 3, cD + 11), carrier.y < ME_HALF_W ? 17 : PITCH_W - 17);
    }
    // COMING SHORT: a forward with a man on his back drops into the space between the lines.
    if ((r.run.drop || 0) > 0 && pd > cD + 12 && cD > 25 && cD < 72) {
      const mk = roomAt(s, side, p.x, p.y);
      if (mk < 3.5) consider("drop", r.run.drop * 0.8, cD + 11, clamp(p.y, 22, PITCH_W - 22));
    }
    // THE BOX: with the ball wide in the last third, the box men go for the near post, the spot, the far post.
    if ((r.run.box || 0) > 0 && wide && cD > 76 - Math.max(0, st.width || 0) * 4 && pd > 58 && !(CFG.lsEdge && r.edge && meBadgeFx(p).edge)) {
      const near = carrier.y < ME_HALF_W ? -1 : 1;
      const slot = (M.boxN = ((M.boxN || 0) + 1) % 3);
      const spots = [[5.5, near * 2.5], [11, 0], [6.5, -near * 4.5]];
      const sp2 = spots[slot % spots.length];
      consider("box", r.run.box * 0.95, 105 - sp2[0], ME_HALF_W + sp2[1]);
    }
  }
  if (!best) return;
  // How often a good run is made, out of all the moments it could be: the reader, and the drilling.
  const want = clamp(bestU * 0.42 * (0.55 + 0.45 * mindAware(best.p)) * (0.65 + 0.55 * drill) * (0.8 + 0.4 * cAw), 0, 0.7);
  if (mindRand(M) >= want) return;
  startRun(s, side, best.p, best.kind, best.rx, best.ry);
  // A RUN ANSWERS A RUN. A striker coming short has dragged a centre-half with him; the man best placed
  // to go into the space he left goes now.
  if (best.kind === "drop") {
    let q2 = null, qd = Infinity;
    for (const q of ps) {
      if (!q || q.off || q === best.p || q === carrier || (q._runT ?? 0) > 0 || !((q._role2?.run?.behind || 0) > 0.3)) continue;
      const d = Math.hypot(q.x - best.p.x, q.y - best.p.y);
      if (d < qd && d < 24) { qd = d; q2 = q; }
    }
    if (q2 && mindRand(M) < 0.45 + 0.4 * drill) startRun(s, side, q2, "behind", g.off + MT.runBehindL, ME_HALF_W + (q2.y - ME_HALF_W) * 0.45);
  }
}

function startRun(s, side, p, kind, rd, ry) {
  p._run = kind === "behind" ? "behind" : kind === "overlap" || kind === "underlap" ? "overlap" : kind === "third" ? "third"
         : kind === "wall" ? "wall" : kind;
  p._rk = kind;
  p._runT = RUN_T[kind] || 10;
  p._rx = xAt(side, clamp(rd, 3, 102)); p._ry = clamp(ry, 2, PITCH_W - 2);
  p._rHold = kind === "behind" ? MT.runHoldMax : 0;
  p._cool = 0; p._goT = null;
}

// Open grass at a point: the nearest outfield opponent's distance.
function roomAt(s, side, x, y) {
  let d = 99;
  for (const q of s.players[meOther(side)]) if (q && !q.off && q.pos !== "GK") d = Math.min(d, Math.hypot(q.x - x, q.y - y));
  return d;
}

// A man on a run: where he is going, and how he times it. In behind he walks the line until the passer
// can play him, then goes; anybody else is going now. A run that has done its job, or whose passer has
// turned away, is over.
function mindRunTarget(s, side, p, g) {
  const mp = s.mePos, dir = meDir(side);
  p._runT--;
  p._closing = true;
  const played = mp.flight && mp.fside === side && mp.fj === s.players[side].indexOf(p);
  if (p._rk === "behind" && !played && (p._rHold ?? 0) > 0) {
    const carrier = mp.idx >= 0 && mp.side === side ? s.players[side][mp.idx] : null;
    const cFace = carrier ? Math.abs(angDiff(carrier._face ?? 0, dir > 0 ? 0 : Math.PI)) : 3;
    const ready = carrier && cFace < 1.15 && mePressure(s, side, carrier.x, carrier.y) < 1.6;
    if (!ready) {
      // On the shoulder, onside, drifting to where he will go from.
      p._rHold--;
      setTarget(p, xAt(side, g.off - 0.8), p._ry, 0.5);
      p._eff = MT.effJog;
      p._duty = "runner";
      if (p._rHold <= 0) { p._run = null; p._runT = 0; p._cool = MT.runCool; }
      return;
    }
    p._rHold = 0;
  }
  if (p._goT == null) p._goT = mp.tick;                 // the slice he went (see THE RUNNER'S JUMP, mindTick)
  setTarget(p, p._rx, p._ry, 1);
  p._eff = MT.effSprint;
  p._duty = "runner";
  if (Math.hypot(p.x - p._rx, p.y - p._ry) < 1.5 || p._runT <= 0) { p._run = null; p._runT = 0; p._cool = MT.runCool; }
}

// THE THROW IS A PASS, and the man who threw it is back in play the moment it leaves his hands (user, 11 October
// 2026: "the thrower threw it to a teammate, who immediately passed it back to him; he missed the touch and the ball
// went back out"). Nothing recorded who a throw went to, so the "not straight back" limit in mind/decide.ts never
// applied after one, and nobody stepped the thrower onto the pitch: he threw from half a metre inside the line and
// drifted off it, so the cheapest ball there is, a first-time side-foot back the way it came, found him with the
// touchline at his heels, and anything short of a perfect touch put it out for theirs. Now the man it is thrown to has
// got it from the thrower, and the thrower steps in off the line at once, so a ball back to him is a one-two into
// his run, away from the line.
export function mindOnThrow(s, side, by, to) {
  const mp = s.mePos, us = s.players[side], p = us[by], q = us[to];
  if (!p || p.off || p.pos === "GK") return;
  if (q && q !== p) { q._gotFrom = by; q._gotT = mp.tick; }
  const inY = p.y < ME_HALF_W ? 1 : -1;
  startRun(s, side, p, "wall", depthOf(side, p.x) + 2, p.y + inY * MT.throwStepIn);
}

// THE PASS IS STRUCK: does the passer go, and does a third man go? Instead of the first brain's dice,
// each is a run with a reason: a give-and-go needs grass beyond his marker and a man who makes them; the
// third man needs a ball into feet that will be laid off, and somebody onside with room behind the line.
export function mindOnPass(s, side, i, act) {
  const mp = s.mePos, M = mp.mind;
  if (!M) return;
  const us = s.players[side], p = us[i], q = us[act.j];
  if (!p || !q || act.k !== "pass") return;
  const st = stratOf(s, side), dir = meDir(side), drill = M.drill[side];
  mp._lastPassBack = act.ax !== undefined && (act.ax - p.x) * dir < -3 ? side : null;
  // Who gave it to whom, and which way the last switch went, for the two limits in mind/decide.ts.
  q._gotFrom = i; q._gotT = mp.tick;
  if (act.pk === "switch") M.lastSw = { side, t: mp.tick, from: Math.sign(p.y - ME_HALF_W) };
  // HOW MANY TIMES IT HAS GONE BACK OR ACROSS in our own half without going forward. A side's patience
  // (mindPatience) is how many of those it will put up with before it has to go forward.
  {
    const R = (M.recyc = M.recyc || { home: 0, away: 0 });
    const fwd = act.ax !== undefined ? (act.ax - p.x) * dir : 0;
    if (fwd > 8) R[side] = 0;
    else if (fwd < 2 && depthOf(side, p.x) < PITCH_L / 2) R[side]++;
  }
  // THE BALL IN BEHIND (mind/decide.ts): the man it is for was standing on their line, and goes now.
  if (act.rel && q.pos !== "GK") { startRun(s, side, q, "behind", depthOf(side, act.ax), act.ay); q._rHold = 0; q._goT = mp.tick; }
  // A ball into a run, struck: the men on the runner have to see it and turn (THE RUNNER'S JUMP, mindTick).
  if (act.thru && act.ax !== undefined && (act.ax - p.x) * dir > 4 && q.pos !== "GK") q._thruT = mp.tick;
  // THE DRILLED MOVE GOES ON. The ball into the wall sends the third man and asks the wall for the lay-off
  // or the ball through; the ball into the overlap fills the box.
  const pat = M.pat?.[side];
  if (pat && act.j === pat.j) {
    if (pat.k === "thirdman" && pat.runner >= 0 && us[pat.runner] && !(us[pat.runner]._runT > 0)) {
      const rn = us[pat.runner];
      startRun(s, side, rn, "third", depthOf(side, meOffsideLine(s, side)) + MT.runBehindL - 3, rn.y + (ME_HALF_W - rn.y) * 0.35);
      rn._rHold = 0;
      M.pat[side] = { k: "thirdman2", j: pat.runner, kinds: ["through", "space", "over"], back: i, until: mp.tick + 10 };
    } else M.pat[side] = null;
  }
  // THE SECOND BALL. A side that lives on it (plan.secondBall) plays every long ball forward with men already
  // going to where it will drop: one behind the man it is for, one either side of him, and somebody beyond for
  // the flick. Only a ball at a target man used to send anybody, and only the two nearest midfielders, so six
  // seconds after a long ball a direct side still had it one time in sixteen.
  const lx = act.ax ?? q.x, ly = act.ay ?? q.y, longFwd = act.high && (lx - p.x) * dir > 22;
  if (s.plan[side].secondBall && longFwd) {
    const spots = [[-6, 0], [-2.5, -8], [-2.5, 8]];
    const men = us.filter(z => z && z !== p && z !== q && !z.off && z.pos !== "GK" && (z._role2?.rest ?? 0) < 0.7 && !((z._runT ?? 0) > 0)
                               && Math.hypot(z.x - lx, z.y - ly) < 38)
                  .sort((a, b) => Math.hypot(a.x - lx, a.y - ly) - Math.hypot(b.x - lx, b.y - ly)).slice(0, spots.length);
    men.forEach((z, k) => startRun(s, side, z, "box", depthOf(side, lx) + spots[k][0], clamp(ly + spots[k][1], 3, PITCH_W - 3)));
    const pc = us.find(z => z && z !== q && !z.off && !men.includes(z) && (z._role2?.run?.behind ?? 0) >= 0.5 && !((z._runT ?? 0) > 0));
    if (pc) { startRun(s, side, pc, "behind", depthOf(side, lx) + 9, ly); pc._rHold = 0; }
  }
  let active = 0;
  for (const z of us) if (z && !z.off && (z._runT ?? 0) > 0) active++;
  const cap = MT.runMaxBase + 1 + Math.max(0, st.creativity || 0);
  const g = { off: depthOf(side, meOffsideLine(s, side)) };
  const pd = depthOf(side, p.x);
  // GIVE AND GO.
  const r = p._role2 || ROLES.cm;
  const goer = p.pos !== "GK" && r.rest < 0.7 && pd > 30;
  const d = Math.hypot(q.x - p.x, q.y - p.y);
  // A give-and-go is for getting past the man in front of him: no man to beat, no reason to go.
  let beat = false;
  for (const z of s.players[meOther(side)]) {
    if (!z || z.off || z.pos === "GK") continue;
    const ahead = (z.x - p.x) * dir;
    if (ahead > -1 && ahead < 7 && Math.abs(z.y - p.y) < 5) { beat = true; break; }
  }
  if (goer && beat && active < cap && !act.high && d < 20 && (q.x - p.x) * dir > -4) {
    const ry = clamp(p.y + (q.y > p.y ? -3 : 3), 4, PITCH_W - 4);
    const rd = Math.min(g.off + 2, pd + 11);
    const room = roomAt(s, side, xAt(side, rd), ry);
    const want = clamp(0.08 + 0.12 * ((st.passingDir || 0) < 0 ? 1 : 0) + 0.12 * drill + 0.06 * (st.creativity || 0), 0, 0.45)
               * Math.min(1, room / 6);
    if (mindRand(M) < want) { startRun(s, side, p, "wall", rd, ry); active++; }
  }
  // THE THIRD MAN: a ball into feet, a man ahead of it with room behind the line.
  if (active >= cap || act.thru || act.high) return;
  const qd = depthOf(side, q.x);
  if (qd < 38) return;
  let bi = null, bsc = -Infinity;
  for (const c of us) {
    if (!c || c === p || c === q || c.off || c.pos === "GK" || (c._runT ?? 0) > 0 || (c._cool ?? 0) > 0) continue;
    const rc = c._role2 || ROLES.cm;
    if (!((rc.run.third || 0) + (rc.run.behind || 0) > 0.3)) continue;
    const cd = depthOf(side, c.x);
    if (Math.hypot(c.x - q.x, c.y - q.y) > 24 || cd > g.off - 0.5 || cd < qd - 6) continue;
    if (roomAt(s, side, xAt(side, g.off + 8), c.y) < 5) continue;
    const sc = cd - qd - Math.abs(c.y - q.y) * 0.3 + ((rc.run.third || 0) * 6);
    if (sc > bsc) { bsc = sc; bi = c; }
  }
  if (!bi) return;
  const want = clamp(0.25 + 0.35 * drill + 0.2 * mindAware(q), 0, 0.8);
  if (mindRand(M) < want) startRun(s, side, bi, "third", g.off + MT.runBehindL - 3, bi.y + (ME_HALF_W - bi.y) * 0.35);
}

// ---- 2b/3. WITHOUT THE BALL ----------------------------------------------------------------------
function mindDefend(s, side) {
  const mp = s.mePos, M = mp.mind, us = s.players[side], them = s.players[meOther(side)];
  const st = stratOf(s, side), dir = meDir(side), own = ownX(side);
  const P = M.ph[side], ph = P.ph;
  const plan = s.plan[side], cpt = plan.compact || 0;
  const drill = M.drill[side];
  const bD = depthOf(side, mp.bx);
  const carrier = mp.idx >= 0 && mp.side !== side ? them[mp.idx] : null;
  // ---- THE BACK LINE'S HEIGHT, set by the man on the ball (the first brain's rule, kept) ----
  let gap = CFG.lnGapLoose, bDeff = bD;
  if (carrier && !mp.sp) {
    let nd = Infinity;
    for (const q of us) if (q && !q.off && q.pos !== "GK") nd = Math.min(nd, Math.hypot(q.x - carrier.x, q.y - carrier.y));
    const pr = clamp((CFG.lnPressFar - nd) / (CFG.lnPressFar - CFG.lnPressNear), 0, 1);
    const tv = -((carrier.vx || 0) / ME_DT) * dir;
    const fw = clamp(tv / CFG.lnFwdV, 0, 1), bk = clamp(-tv / CFG.lnBackV, 0, 1);
    // ...and which way he is FACING, which the first brain could not know: a man with his back to our
    // goal cannot play behind us, whoever is near him.
    const facing = carrier._face !== undefined ? Math.cos(angDiff(carrier._face, dir > 0 ? Math.PI : 0)) : 0.5;
    const threat = (1 - pr) * (CFG.lnFacing + (1 - CFG.lnFacing) * fw) * (1 - bk) * (0.55 + 0.45 * Math.max(0, facing));
    gap = CFG.lnGapPress + (CFG.lnGapFree - CFG.lnGapPress) * threat;
  } else if (mp.idx < 0 && mp.pred && !mp.sp) {
    const pd = mp.pred[CFG.lnLook];
    if (pd) bDeff = Math.min(bD, depthOf(side, pd[0]));
  }
  const dlb = st.dlBehavior || 0;
  let dlA = dlb < 0 ? -CFG.dlDrop : dlb * CFG.dlStep;
  if (dlb === 2 && carrier && mp.hold >= CFG.trapHold) dlA += CFG.trapStep;
  let cap = blockCap(st) + dlA;
  if (ph === "press" || ph === "cpress") cap += 8;
  let want = clamp(bDeff - gap + dlA, CFG.lnFloor, cap);
  if (ph === "recover") want = Math.min(want, bD - 18);
  // THE EDGE OF THE BOX. The line kept its gap behind the ball all the way down to the six-yard box, so a
  // man running at a back four was backed off until he was shooting from eleven metres: with the last
  // defender a median 6.8 m from goal when every shot was struck, a third of all shots came from inside the
  // penalty spot, the box's edge was empty, and a deep block conceded more than a high one because it
  // simply arrived on its own goal line sooner. A line holds at the edge of its box while the ball is
  // central in front of it -- there is nothing behind it left to protect that the keeper cannot -- and
  // only drops to defend the six-yard box when the ball goes wide for a cross.
  // ...AND IT DOES DROP. That rule only stopped the line going deeper than the six-yard box; it never brought a
  // high one down. Pressed, a crosser had the line six metres behind him -- a rule for balls through the middle --
  // so with him closed down at 22 m the back four stood at 22-24 m and the cross went over them into an empty box.
  // With the ball out wide in our last thirty metres the line drops toward the area as he comes on, to about
  // halfway between him and the goal, and a side sitting deep (plan.compact) further than that.
  const bNow = Math.min(bD, bDeff), crossSit = Math.abs(mp.by - ME_HALF_W) > MT.boxWideY && bNow < MT.crossD;
  {
    const hold = crossSit ? MT.crossLine : MT.boxLine;
    if (crossSit) want = Math.min(want, Math.max(MT.crossLine, bNow * MT.crossFrac * (1 - MT.crossCompact * cpt)));
    want = Math.max(want, Math.min(hold, bNow - MT.boxHoldGap));
  }
  want = clamp(want, CFG.lnFloor, CFG.blkCeil);
  const mv = MT.lineSlew * ME_DT * (want < M.L[side] ? 1.25 : 1);
  M.L[side] += clamp(want - M.L[side], -mv, mv);
  const L = M.L[side];
  (mp.blk[side] = mp.blk[side] || { line: L, cy: ME_HALF_W, depth: 20 }).line = L;
  // A LOW BLOCK IS A COMPACT ONE (plan.compact: 0 a normal block, 1 the deepest). Sitting deep used to buy nothing
  // but depth: blockLenLow applies to any side whose line falls under 22 m, so a deep block was exactly as long and
  // as wide as a Balanced side pushed back to its own box, and had 4.8 men in its area when a cross came in against
  // 4.9. Chosen, it is shorter between the lines and narrower: no room between them, more bodies around the box.
  const len = (ph === "press" || ph === "cpress" ? MT.blockLenPress : L < 22 ? MT.blockLenLow : MT.blockLen0) * (1 - MT.compactLen * cpt);
  // The far full-back stays near the far post: the block slides, it does not abandon the far side.
  const cy = clamp(ME_HALF_W + (mp.by - ME_HALF_W) * MT.blockSlide, 24, PITCH_W - 24);
  mp.blk[side].cy = cy; mp.blk[side].depth = len;
  // ---- READING A PASS INTO ONE OF THEIRS (the first brain's rule, kept) ----
  const rcv = mp.flight && mp.fj >= 0 && mp.fside === meOther(side) ? them[mp.fj] : null;
  let cutN = 0;
  for (const z of us) if (z && (z._cut ?? 0) > 0) cutN++;
  // ---- THE ZONES ----
  const zone = [];
  for (let i = 0; i < us.length; i++) {
    const p = us[i];
    if (!p || p.off || p.pos === "GK") continue;
    const r = p._dr ?? 0.5;
    let zd = L + r * (crossSit ? len * (1 - MT.crowdLen * cpt) : len), zy = cy + ((p._dw ?? p._bw0 ?? ME_HALF_W) - ME_HALF_W) * MT.blockWide * (1 - MT.compactWide * cpt);
    if (p._mr === "cb_lib") { zd = Math.max(CFG.lnFloor, L - 5); zy = cy; }
    zy = clamp(zy + p._dn[0] * MT.drillNoise * 0.6 * (1 - drill), 2, PITCH_W - 2);
    zd = clamp(zd + p._dn[1] * MT.drillNoise * 0.4 * (1 - drill), 3, 100);
    // A spot cannot jump across the pitch faster than a man can run to it.
    const zx = xAt(side, zd);
    if (p._zy !== undefined) zy = p._zy + clamp(zy - p._zy, -MT.slotSlew * ME_DT, MT.slotSlew * ME_DT);
    p._zy = zy; p._zx = zx;
    zone.push(i);
  }
  // ---- THE OUTLET (plan.outlet) ----
  // A side built to break leaves its most advanced men up when it does not have the ball, on the shoulder of
  // their last defender, so there is somebody to find the moment it is won -- and the other side has to keep
  // men back to watch them (mindAttack). They do not press, mark or come back for the block: it defends with
  // the rest.
  const outs = [];
  if ((plan.outlet || 0) > 0 && !mp.sp) {
    const cand = zone.filter(i => us[i].pos === "FWD" || (us[i]._role2?.run?.behind ?? 0) >= 0.45)
                     .sort((a, b) => (us[b]._dr ?? 0) - (us[a]._dr ?? 0));
    for (const i of cand.slice(0, plan.outlet)) outs.push(i);
    for (const i of outs) zone.splice(zone.indexOf(i), 1);
  }
  // ---- THE THREAT (manager.ts, meThreatPlan) ----
  // The one man of theirs our manager has given a marker. While that man is in or near our
  // block and within reach of the marker's own side of the pitch (the leash: further for a bigger threat), the marker
  // is his and nobody else's: he stands goal-side of him and tight wherever he goes, follows his runs, takes him in
  // the box, and leaves him for the ball only when he is clearly the man to go. His spot is left empty: that is the
  // price. Beyond the leash he passes him on to the zones like any other man.
  const T = mp.sp ? null : s.threat?.[side];
  let tj = -1, tmi = -1, tl = 0, tIn = false;
  if (T) {
    tj = them.indexOf(T.q); tmi = us.indexOf(T.m);
    if (tj < 0 || tmi < 0 || them[tj].off || us[tmi].off || us[tmi].pos === "GK" || !zone.includes(tmi)) tj = tmi = -1;
    else {
      tl = T.lvl;
      const q = them[tj], m = us[tmi];
      tIn = depthOf(side, q.x) < L + len + MT.thrAhead && Math.abs(q.y - (m._zy ?? m.y)) < MT.thrLeash0 + MT.thrLeash1 * tl;
    }
  }
  const tMark = tIn && them[tj] !== carrier;                          // he is being marked this slice
  // ---- THE PRESS ----
  let p1 = -1, p2 = -1;
  const pressing = carrier && !mp.held && (ph === "press" || ph === "cpress"
    || depthOf(side, carrier.x) < L + len + 4 || ph === "recover");
  // Last slice's runner-tracking is cleared BEFORE the press is chosen. It used to be cleared after, so whoever had
  // followed a runner last slice could not press this one, and as the nearest back-liner he was handed the runner again:
  // a centre-back once on a runner was locked out of the ball for as long as anyone ran near him, and a ball played to
  // that runner found his own marker barred from stepping to him (user, 2 December 2026: "Seen so many defenders leave
  // the dude with the ball unmarked near the box to go mark someone else on a run").
  for (const i of zone) us[i]._trk2 = false;
  // BALL FIRST near our goal: with the man on the ball inside tightD and central, the press goes to whoever can get
  // goal-side of him soonest, whatever his role or zone, and a runner is passed to the next man (the tracking below
  // skips the presser). Further out the shape decides who goes, as before. Set by reasoning, not measured.
  const ballFirst = !!carrier && depthOf(side, carrier.x) < MT.tightD && Math.abs(carrier.y - ME_HALF_W) < MT.boxDangerY;
  if (pressing) {
    const cxp = carrier.x, cyp = carrier.y;
    const gx = cxp - dir * MT.pressStand;                              // the goal-side spot he has to reach
    let bestC = Infinity, cur = M.p1[side], curC = Infinity;
    for (const i of zone) {
      const p = us[i];
      if ((p._run && p._runT > 0) || (p._beat ?? 0) > 0) continue;
      const vmax = meSpeed(meAttrs(p), p.stamina);
      let c;
      if (ballFirst) c = meTimeToBallMs(p, gx, cyp, vmax);
      else {
        const t = meTimeToBallMs(p, cxp, cyp, vmax);
        // His job, his zone: a man pressing out of his zone leaves a hole; the back line only steps out
        // for a man in its own zone.
        const zoneD = Math.hypot((p._zx ?? p.x) - cxp, (p._zy ?? p.y) - cyp);
        const isBack = (p._dr ?? 0.5) < 0.15;
        const backPen = isBack && depthOf(side, cxp) > L + 9 ? 2500 : 0;
        c = t * (1.15 - 0.35 * ((p._role2 || ROLES.cm).press)) + Math.max(0, zoneD - 12 - (meBadgeFx(p).chase ?? 0)) * 55 + backPen;
      }
      if (i === tmi && tIn) c = carrier === them[tj] ? c * (1 - MT.thrPressOn * tl) : c + MT.thrPressOff * tl * (ballFirst ? MT.thrPressOffBox : 1);   // THE THREAT: his man first
      if (i === cur) curC = c;
      if (c < bestC) { bestC = c; p1 = i; }
    }
    if (cur >= 0 && curC < Infinity && !(bestC * (ballFirst ? MT.pressKeepBox : MT.pressKeep) < curC)) p1 = cur;
  }
  M.p1[side] = p1;
  // TRIGGERS: what tells a side to go now. His back to our goal, a heavy touch, a ball that went
  // backwards to him, the touchline doing half the work.
  let trig = 0;
  if (carrier) {
    const facingAway = carrier._face !== undefined ? Math.cos(angDiff(carrier._face, dir > 0 ? Math.PI : 0)) < -0.2 : false;
    if (facingAway) trig += 0.45;
    if (Math.hypot(mp.bx - carrier.x, mp.by - carrier.y) > MT.trigTouch) trig += 0.35;
    if (Math.min(carrier.y, PITCH_W - carrier.y) < MT.trigEdge) trig += 0.3;
    if (mp.possT < 6 && mp._lastPassBack === meOther(side)) trig += 0.3;
    if (carrier.pos === "GK" || carrier.pos === "DEF") trig += 0.15;
  }
  // ---- PEOPLE ----
  const marked = new Set();
  if (tMark) { marked.add(tj); us[tmi]._mk2 = tj; }                   // THE THREAT: spoken for
  // Runners in behind are followed first: the nearest back-line man goes with him.
  const behindRunners = [];
  for (let j = 0; j < them.length; j++) {
    const q = them[j];
    if (!q || q.off || q.pos === "GK" || (carrier && q === carrier)) continue;
    const qd = depthOf(side, q.x), vq = -((q.vx || 0) / ME_DT) * dir;
    // A man merely STANDING behind our line is offside while the ball is out in the field, and following
    // him is what made him onside: his marker dropped with him, the line he was beyond was now behind him,
    // and the next forward could stand there too. Measured against a deep block, a striker parked six
    // metres from goal with the ball fifty out had a defender beside him and the rest of the line fourteen
    // metres upfield, and the long ball found him for a header. He is followed once the ball is near
    // enough for the box to be defended man for man; until then the line holds and leaves him.
    const run = ((q._runT ?? 0) > 0 && (q._run === "behind" || q._run === "third" || q._run === "wall"))
             || (vq > 4.2 && qd < L + 6) || (qd < L - 1.5 && bD < MT.boxDefD);
    if (run && qd < L + 14) behindRunners.push(j);
  }
  for (const j of behindRunners) {
    const q = them[j];
    if (j === tj && tMark) { if (tmi !== p1) { us[tmi]._trk2 = true; us[tmi]._mk2 = j; } continue; }   // THE THREAT: his marker goes with him
    let bi = -1, bd = Infinity;
    for (const i of zone) {
      const p = us[i];
      if (i === p1 || p._trk2 || (p._dr ?? 0.5) > 0.45 || (i === tmi && tMark)) continue;
      const d = Math.hypot(p.x - q.x, p.y - q.y) + ((p.x - q.x) * dir > 0 ? 6 : 0);
      if (d < bd) { bd = d; bi = i; }
    }
    if (bi >= 0 && bd < 20) { us[bi]._trk2 = true; us[bi]._mk2 = j; marked.add(j); }
  }
  // ---- THE BOX ----
  // With the ball in our last thirty metres the men in and around our box are MARKED, not zoned. The block's
  // spots only leaned onto whoever wandered into them, so with five defenders and three attackers in the
  // box as a cross was struck, seven in ten of those attackers had nobody within two metres and the man it
  // was aimed at was five and a half metres from the nearest defender. Every free defender is matched to
  // one of them by the cheapest pairing (a man already behind his attacker is further from marking him),
  // and whoever is left over holds his spot in front of goal.
  // The pairing is kept for a second unless one of its men leaves the danger: markers do not swap men every
  // quarter second, and solving it every slice was a third of the engine's time with the ball near goal.
  // ...but not past a man ARRIVING: anybody in the danger who was not there when the pairs were made -- a
  // runner just in, or one a tracker has just let go -- is picked up now by a defender with nobody, not up
  // to a second later, and the pairs already made stand.
  let boxMk = M.boxMk?.[side];
  const nearBox = bD < MT.boxDefD && !mp.sp, danger = [];
  if (nearBox) for (let j = 0; j < them.length; j++) {
    const q = them[j];
    if (!q || q.off || q.pos === "GK" || q === carrier || marked.has(j)) continue;
    if (depthOf(side, q.x) < MT.boxDangerD && Math.abs(q.y - ME_HALF_W) < MT.boxDangerY) danger.push(j);
  }
  const dg0 = M.boxDg?.[side], fresh = danger.filter(j => !dg0?.has(j));
  const stale = !boxMk || mp.tick - (M.boxMkT?.[side] ?? -99) >= MT.boxMarkHold
    || [...boxMk].some(([i, j]) => !zone.includes(i) || i === p1 || us[i]._trk2 || marked.has(j) || !them[j] || them[j].off || (tMark && i === tmi)
                                   || depthOf(side, them[j].x) >= MT.boxDangerD + 4);
  if (!nearBox) boxMk = new Map();
  else if (!stale) for (const [, j] of boxMk) marked.add(j);
  const free = nearBox ? zone.filter(i => i !== p1 && !us[i]._trk2 && !((us[i]._cut ?? 0) > 0) && !(tMark && i === tmi)) : [];
  const pairUp = (rows, cols) => {
    if (!rows.length || !cols.length) return;
    const n = Math.max(cols.length, rows.length), cost = [];
    for (let r = 0; r < n; r++) {
      const row = [];
      for (let c = 0; c < n; c++) {
        if (r >= rows.length || c >= cols.length) { row.push(0); continue; }
        const p = us[rows[r]], q = them[cols[c]];
        row.push(Math.hypot(p.x - q.x, p.y - q.y) + ((p.x - q.x) * dir > 0 ? 4 : 0));
      }
      cost.push(row);
    }
    const res = meHungarian(cost, n);
    for (let r = 0; r < rows.length; r++) {
      const c = res[r];
      if (c >= 0 && c < cols.length && cost[r][c] < MT.boxMarkMax) { boxMk.set(rows[r], cols[c]); marked.add(cols[c]); }
    }
  };
  if (nearBox && stale) {
    boxMk = new Map();
    pairUp(free, danger);
    (M.boxMkT = M.boxMkT || {})[side] = mp.tick;
    (M.boxDg = M.boxDg || {})[side] = new Set(danger);
  } else if (nearBox && fresh.length) {
    pairUp(free.filter(i => !boxMk.has(i)), fresh);
    for (const j of fresh) dg0.add(j);
  }
  (M.boxMk = M.boxMk || {})[side] = boxMk;
  let tScreened = false;
  for (const i of zone) {
    const p = us[i];
    if (p._cut > 0) p._cut--;
    // Only the first presser delays (pressTarget sets it): a flag left on a man from his last spell as the presser
    // held the second man off the carrier too.
    p._closing = false; p._duty = "hold"; p._delay = false;
    // Reading the pass.
    if (p._cut > 0) {
      if (mp.flight && mp.idx < 0) { const ic2 = meIntercept(p, mp, meSpeed(meAttrs(p), p.stamina)); p._cutx = ic2.x; p._cuty = ic2.y; }
      setTarget(p, p._cutx, p._cuty, 1); p._closing = true; p._eff = 1; continue;
    }
    if (rcv && (p._mk2 === mp.fj || cutN < CFG.cutMaxN)) {
      const ic = meIntercept(p, mp, meSpeed(meAttrs(p), p.stamina));
      const mine = meTimeToBallMs(p, ic.x, ic.y, meSpeed(meAttrs(p), p.stamina));
      const his = meTimeToBallMs(rcv, ic.x, ic.y, meSpeed(meAttrs(rcv), rcv.stamina));
      const edgeC = (p._mk2 === mp.fj ? 0 : CFG.cutEdgeOther) + CFG.cutEdge - (meBadgeFx(p).jump ?? 0);   // INTERCEPTOR gambles
      if (mine + edgeC < his) {
        p._cut = CFG.cutHold; p._cutx = ic.x; p._cuty = ic.y; cutN++;
        setTarget(p, ic.x, ic.y, 1); p._closing = true; p._eff = 1; continue;
      }
      // A BALL IN THE AIR AT HIS MAN IS CONTESTED. Waiting for a clear head start, the man marking a target
      // in our box held his spot while the cross came down and the target met it: a deep block faced half
      // as many again headed shots as a mid one, at 0.18 xG each from nine metres. He goes for where it
      // comes down, and the header is fought for.
      if (p._mk2 === mp.fj && mp.passPending?.high && depthOf(side, ic.x) < MT.contestD) {
        setTarget(p, ic.x, ic.y, 1); p._closing = true; p._eff = 1; p._duty = "mark"; continue;
      }
    }
    if (i === p1) { pressTarget(s, side, p, carrier, ph, trig, drill); continue; }
    if (p._trk2) {
      // FOLLOWING HIM IN: goal-side of the runner, whatever the line does.
      const q = them[p._mk2];
      if (q && !q.off) {
        const gx = own, gy = ME_HALF_W;
        const ux = gx - q.x, uy = gy - q.y, ul = Math.hypot(ux, uy) || 1;
        setTarget(p, q.x + ux / ul * 1.6 + (q.vx || 0) * 2, q.y + uy / ul * 1.6 + (q.vy || 0) * 2, 1);
        p._closing = true; p._eff = 1; p._duty = "mark"; continue;
      }
    }
    if (i === tmi && tMark) {
      // THE THREAT: goal-side of him and tight, wherever in the block he goes. Out in the field he does not drop behind
      // his own line to do it (a man standing beyond the line is offside, and following him is what plays him on).
      const q = them[tj];
      const ux = own - q.x, uy = ME_HALF_W - q.y, ul = Math.hypot(ux, uy) || 1;
      const bx2 = mp.bx - q.x, by2 = mp.by - q.y, bl = Math.hypot(bx2, by2) || 1;
      const gs = nearBox ? MT.boxMarkGS : MT.markGoalSide, lean = nearBox ? MT.boxMarkBall : Math.min(2, bl * MT.markBallSide * 0.1);
      let mx = q.x + ux / ul * gs + bx2 / bl * lean + (q.vx || 0) * 1.5, my = q.y + uy / ul * gs + by2 / bl * lean + (q.vy || 0) * 1.5;
      if (!nearBox && depthOf(side, mx) < L) mx = xAt(side, L);
      const pull = MT.thrPull0 + (1 - MT.thrPull0) * tl;
      setTarget(p, p._zx + (mx - p._zx) * pull, p._zy + (my - p._zy) * pull, 1);
      const dm = Math.hypot(p.x - p._tx, p.y - p._ty);
      p._closing = true; p._duty = "mark"; p._mk2 = tj;
      p._eff = (dm > 4 ? MT.effSprint : dm > 1.5 ? MT.effRun : MT.effJog) * (0.86 + 0.14 * mindAware(p));
      continue;
    }
    if (boxMk.has(i)) {
      // Goal-side of his man, a stride off him, leaning toward the ball, and going with him.
      const q = them[boxMk.get(i)];
      const ux = own - q.x, uy = ME_HALF_W - q.y, ul = Math.hypot(ux, uy) || 1;
      const bx2 = mp.bx - q.x, by2 = mp.by - q.y, bl = Math.hypot(bx2, by2) || 1;
      setTarget(p, q.x + ux / ul * MT.boxMarkGS + bx2 / bl * MT.boxMarkBall + (q.vx || 0) * 1.5,
                   q.y + uy / ul * MT.boxMarkGS + by2 / bl * MT.boxMarkBall + (q.vy || 0) * 1.5, 1);
      const dm = Math.hypot(p.x - p._tx, p.y - p._ty);
      p._closing = true; p._duty = "mark"; p._mk2 = boxMk.get(i);
      p._eff = (dm > 4 ? MT.effSprint : dm > 1.5 ? MT.effRun : MT.effJog) * (0.86 + 0.14 * mindAware(p));
      continue;
    }
    // THE SPOT, leaned onto whoever is in it.
    let tx = p._zx, ty = p._zy;
    let mk = -1, mkD = Infinity;
    const rad = (p._dr ?? 0.5) < 0.15 ? 9 : 11;
    for (let j = 0; j < them.length; j++) {
      const q = them[j];
      if (!q || q.off || q.pos === "GK" || marked.has(j) || (carrier && q === carrier)) continue;
      const d = Math.hypot(q.x - tx, q.y - ty);
      if (d < rad && d < mkD) { mkD = d; mk = j; }
    }
    if (mk >= 0) {
      const q = them[mk];
      marked.add(mk);
      // Goal-side of him and a little toward the ball, pulled as far off the spot as the danger he is
      // in and the style's appetite for man-marking say.
      const dang = meDanger(meOther(side), q.x, q.y);
      const pull = clamp(MT.markPull + plan.manMark * 0.35 + dang * 0.5, 0, 0.95);
      const ux = own - q.x, uy = ME_HALF_W - q.y, ul = Math.hypot(ux, uy) || 1;
      const bx2 = mp.bx - q.x, by2 = mp.by - q.y, bl = Math.hypot(bx2, by2) || 1;
      const ln = meBadgeFx(p).lane ?? 0;                           // INTERCEPTOR (badge): off his man, into the lane
      const lean = Math.min(3 + ln, bl * MT.markBallSide * 0.1 * (1 + ln));
      const mx = q.x + ux / ul * MT.markGoalSide + bx2 / bl * lean, my = q.y + uy / ul * MT.markGoalSide + by2 / bl * lean;
      tx += (mx - tx) * pull; ty += (my - ty) * pull;
      p._duty = "mark"; p._mk2 = mk;
    } else p._mk2 = -1;
    // THE SCREEN: a front man with nobody in his zone stands in the lane from the ball to the most
    // dangerous man he can shut out.
    // (THE THREAT: the lane into him is worth more to every front man, and one midfielder with nobody to mark stands in
    // it as well.)
    const front = (p._dr ?? 0.5) > 0.6, tScr = MT.thrScreenMid && tMark && !tScreened && !front && (p._dr ?? 0.5) > 0.3;
    if (carrier && mk < 0 && (front || tScr)) {
      let bj = -1, bv = 0;
      for (let j = 0; j < them.length; j++) {
        const q = them[j];
        if (!q || q.off || q === carrier || q.pos === "GK" || (!front && j !== tj)) continue;
        const ld = Math.hypot(q.x - carrier.x, q.y - carrier.y);
        if (ld < 6 || ld > MT.shadowMaxD) continue;
        if ((q.x - carrier.x) * -dir < 0) continue;                  // only balls toward our goal
        const v = meDanger(meOther(side), q.x, q.y) / (1 + Math.hypot(q.x - p._zx, q.y - p._zy) / 10) * (j === tj && tMark ? 1 + MT.thrScreen * tl : 1);
        if (v > bv) { bv = v; bj = j; }
      }
      if (bj >= 0 && bj === tj && !front) tScreened = true;
      if (bj >= 0) {
        const q = them[bj];
        const sx = carrier.x + (q.x - carrier.x) * MT.shadowFrac, sy = carrier.y + (q.y - carrier.y) * MT.shadowFrac;
        tx += (sx - tx) * 0.6; ty += (sy - ty) * 0.6;
        p._duty = "screen";
      }
    }
    // BLOCKER (badge): with the ball in shooting range he leaves his spot for the line of the shot, a few metres off it.
    if (carrier && meBadgeFx(p).blockLane) {
      const gd = Math.hypot(own - carrier.x, ME_HALF_W - carrier.y);
      if (gd < MT.tightD && gd > 4) {
        const lx = carrier.x + (own - carrier.x) / gd * 3.5, ly = carrier.y + (ME_HALF_W - carrier.y) / gd * 3.5;
        if (Math.hypot(lx - tx, ly - ty) < 10) { tx = lx; ty = ly; p._duty = "screen"; }
      }
    }
    setTarget(p, tx, ty, 0.5);
    const dist = Math.hypot(p.x - p._tx, p.y - p._ty);
    const behindIt = (p._tx - p.x) * dir < -2;                       // his spot is back toward our goal
    let eff = dist > 10 ? 0.85 : dist > 4 ? 0.72 : MT.effJog;
    if ((ph === "recover" || ph === "cpress" || ph === "press") && behindIt) eff = dist > 6 ? MT.effSprint : MT.effRun;
    if (p._duty === "mark") eff = Math.max(eff, dist > 3 ? MT.effRun : MT.effJog);
    p._eff = eff * (0.86 + 0.14 * mindAware(p));
  }
  if (outs.length) {
    let last = 0;
    for (const q of them) if (q && !q.off && q.pos !== "GK") last = Math.max(last, depthOf(side, q.x));
    const od = clamp(last - 1.0, PITCH_L / 2 - 6, 88);
    outs.forEach((i, k) => {
      const p = us[i];
      const oy = clamp(ME_HALF_W + (mp.by - ME_HALF_W) * 0.3 + (outs.length > 1 ? (k ? 9 : -9) : 0), 8, PITCH_W - 8);
      setTarget(p, xAt(side, od), oy, 0.5);
      p._duty = "outlet"; p._closing = false; p._mk2 = -1; p._trk2 = false;
      const dd = Math.hypot(p.x - p._tx, p.y - p._ty);
      p._eff = (dd > 8 ? MT.effRun : MT.effJog) * (0.86 + 0.14 * mindAware(p));
    });
  }
  // ---- THE SECOND MAN, AND THE COUNTER-PRESS ----
  if (p1 >= 0 && carrier) {
    const n = ph === "cpress" ? MT.cpMax - 1 : (trig + drill * 0.4 > 0.75 && (ph === "press" || ph === "block") ? 1 : 0);
    const used = new Set([p1]);
    for (let k = 0; k < n; k++) {
      // The man the carrier is most likely to give it to, and whoever can get to him first.
      let bj = -1, bv = -Infinity;
      for (let j = 0; j < them.length; j++) {
        const q = them[j];
        if (!q || q.off || q === carrier || q.pos === "GK") continue;
        const d = Math.hypot(q.x - carrier.x, q.y - carrier.y);
        if (d > 18 || d < 3) continue;
        const v = -d - meLaneBlock(s, meOther(side), carrier.x, carrier.y, q.x, q.y) * 6;
        if (v > bv && ![...used].some(u => us[u]._mk2 === j && u !== p1)) { bv = v; bj = j; }
      }
      if (bj < 0) break;
      const q = them[bj];
      let bi = -1, bt = Infinity;
      for (const i of zone) {
        if (used.has(i) || us[i]._trk2 || (us[i]._cut ?? 0) > 0) continue;
        const t = meTimeToBallMs(us[i], q.x, q.y, meSpeed(meAttrs(us[i]), us[i].stamina));
        if (t < bt) { bt = t; bi = i; }
      }
      if (bi < 0 || bt > 2600) break;
      used.add(bi);
      const p = us[bi];
      // Between him and the ball, close enough to take the pass or the touch.
      const ux = carrier.x - q.x, uy = carrier.y - q.y, ul = Math.hypot(ux, uy) || 1;
      setTarget(p, q.x + ux / ul * 1.6, q.y + uy / ul * 1.6, 1);
      p._closing = true; p._eff = MT.effSprint; p._duty = "cover"; p._mk2 = bj;
      if (k === 0) p2 = bi;
    }
    // Nobody jumped: the second man covers the presser instead, behind him on the line to goal.
    if (n === 0 || p2 < 0) {
      const c0 = us[p1];
      let bi = -1, bd = Infinity;
      const gx = own, ux = gx - carrier.x, uy = ME_HALF_W - carrier.y, ul = Math.hypot(ux, uy) || 1;
      const cvx = carrier.x + ux / ul * MT.coverBack, cvy = carrier.y + uy / ul * MT.coverBack;
      for (const i of zone) {
        if (used.has(i) || us[i]._trk2 || (us[i]._cut ?? 0) > 0 || us[i]._duty === "mark") continue;
        const d = Math.hypot(us[i].x - cvx, us[i].y - cvy);
        if (d < bd) { bd = d; bi = i; }
      }
      if (bi >= 0 && bd < 14 && c0) {
        setTarget(us[bi], cvx, cvy, 0.6);
        us[bi]._duty = "cover"; us[bi]._eff = Math.max(us[bi]._eff, MT.effRun); p2 = bi;
      }
    }
    // THE SQUEEZE. In front of our box a dribbler is not left to one man: the second closes him from the other
    // side, so the cut inside is gone as well as the way past. Half of everything that got into a box got there
    // at the feet of a man running with it, and a deep block let as much of it in as a mid one did.
    const cD = depthOf(side, carrier.x), c0 = us[p1];
    if (c0 && cD < MT.sqzD + (tj >= 0 && carrier === them[tj] ? MT.thrSqz * tl : 0) && Math.abs(carrier.y - ME_HALF_W) < MT.sqzY) {   // (THE THREAT: sooner)
      const ux = own - carrier.x, uy = ME_HALF_W - carrier.y, ul = Math.hypot(ux, uy) || 1;
      const nx = -uy / ul, ny = ux / ul;
      const s1 = Math.sign((c0.x - carrier.x) * nx + (c0.y - carrier.y) * ny) || 1;
      const tx = carrier.x + ux / ul * MT.sqzStand - nx * s1 * MT.sqzSide, ty = carrier.y + uy / ul * MT.sqzStand - ny * s1 * MT.sqzSide;
      let bi = p2, bd = p2 >= 0 ? Math.hypot(us[p2].x - tx, us[p2].y - ty) : Infinity;
      if (bi < 0) for (const i of zone) {
        if (i === p1 || us[i]._trk2 || (us[i]._cut ?? 0) > 0 || boxMk.has(i)) continue;
        const d = Math.hypot(us[i].x - tx, us[i].y - ty);
        if (d < bd) { bd = d; bi = i; }
      }
      if (bi >= 0 && bd < MT.sqzReach) {
        setTarget(us[bi], tx, ty, 1);
        us[bi]._duty = "press"; us[bi]._closing = true; us[bi]._eff = MT.effSprint; p2 = bi;
      }
    }
  }
  M.p2[side] = p2;
}

// THE FIRST PRESSER. He goes at the man on a line that shuts the pass that hurts most -- or, out wide,
// the pass back inside, so the touchline does the rest -- and settles at a stride's distance goal-side
// to jockey. Out of a recovering side, he only delays: in front of him, never diving in.
function pressTarget(s, side, p, c, ph, trig, drill) {
  const mp = s.mePos, them = s.players[meOther(side)], dir = meDir(side), own = ownX(side);
  const gx = own, ux = gx - c.x, uy = ME_HALF_W - c.y, ul = Math.hypot(ux, uy) || 1;
  const gux = ux / ul, guy = uy / ul;
  // Which side to come from.
  let shade = 0;
  // A man out wide is shown the line: the presser comes from the inside. That side was signed on his y alone, and the
  // offset turns with the way a side defends, so for the side defending the goal at x = 0 "inside" was the outside:
  // half of all wide presses showed him into the middle. And a side sitting deep (plan.compact) shows a man in front
  // of its box the same way, out toward the touchline, instead of leaving him the middle to run at.
  const wide = Math.min(c.y, PITCH_W - c.y) < 16 || ((s.plan?.[side]?.compact || 0) > 0 && depthOf(side, c.x) < MT.showOutD);
  if (wide) shade = Math.sign(gux * (ME_HALF_W - c.y)) || 1;
  else {
    let bv = -Infinity;
    for (const q of them) {
      if (!q || q.off || q === c || q.pos === "GK") continue;
      const d = Math.hypot(q.x - c.x, q.y - c.y);
      if (d < 5 || d > 32) continue;
      const v = meDanger(meOther(side), q.x, q.y);
      if (v > bv) { bv = v; shade = Math.sign((q.x - c.x) * -guy + (q.y - c.y) * gux) || 1; }
    }
  }
  const nx = -guy * shade, ny = gux * shade;
  const delay = ph === "recover" || ph === "block" && trig < 0.4;
  // IN SHOOTING RANGE HE STANDS HIS GROUND. Backing off is how a defender buys time in midfield; at the
  // edge of his own box it buys the shooter a clear sight of goal. From tightD in he stops giving ground
  // and stands in the way, so the man on the ball has to beat him, play round him or shoot through him.
  const cD = depthOf(side, c.x);
  const tight = Math.abs(c.y - ME_HALF_W) < MT.boxWideY + 6 ? clamp((MT.tightD - cD) / (MT.tightD - MT.tightFull), 0, 1) : 0;
  const [tx, ty] = mindJockey(p, c, gux, guy, nx, ny, delay && tight < 0.5, tight);
  setTarget(p, tx, ty, 1);
  const d = Math.hypot(p.x - c.x, p.y - c.y);
  p._closing = true; p._duty = "press"; p._delay = delay;
  p._eff = d > 6 || trig > 0.6 || ph === "cpress" ? MT.effSprint : MT.effRun + (MT.effSprint - MT.effRun) * drill * 0.5;
}

// ---- RESTARTS ------------------------------------------------------------------------------------
// Goal kicks, free kicks, corners and throws are positioned by the same team brain as open play, with
// the ball where it will be played from, and the parts that are rehearsed laid on top: who goes up for a
// corner and where, how a side defends one, the box at a free kick in range, the men who show for a
// throw, the second balls round a long goal kick. setpiece.ts then adds what the laws demand -- the taker,
// the keeper, the wall, the ten yards -- and decides when it is taken.
export function mindSetPiece(s) {
  const mp = s.mePos, sp = mp.sp, M = mp.mind;
  if (!sp || !M) return;
  const kind = sp.kind;
  if (kind !== "goalkick" && kind !== "freekick" && kind !== "corner" && kind !== "throw") return;
  const atk = sp.side, def = meOther(atk);
  for (const side of ME_SIDES) mindRoster(s, side);
  const bD = depthOf(atk, sp.x);
  M.ph[atk].ph = kind === "goalkick" ? "build" : bD < MT.buildTo ? "build" : bD < MT.finalFrom ? "progress" : "final";
  // A goal kick's plan carries the other side's answer (setpiece.ts meGkPlan): their press setting could not reach a ball
  // ninety-nine metres from their goal, so every value of it from nought up answered a goal kick the same way.
  const gk = kind === "goalkick" ? sp.gk : null;
  M.ph[def].ph = gk ? (gk.press === "sit" ? "block" : "press")
    : kind === "goalkick" && depthOf(def, sp.x) > engageD(stratOf(s, def), shortOf(s, def)) ? "press" : "block";
  M.spDeep = kind === "goalkick" ? 13 : null;
  mindAttack(s, atk);
  mindDefend(s, def);
  M.spDeep = null;
  for (const side of ME_SIDES) for (const p of s.players[side]) if (p && !p.off && p.pos !== "GK") { p._run = null; p._runT = 0; p._chk = null; }
  if (kind === "corner") spCorner(s, sp, atk, def);
  else if (kind === "freekick" && Math.abs(meGoalX(atk) - sp.x) < CFG.spShootRange + 6) spBox(s, sp, atk, def, 3);
  else if (kind === "throw") spThrow(s, sp, atk);
  else if (gk && !sp.quick) { gk.recv = []; gk.short = [];
    spGkShape(s, sp, atk, gk); if (gk.long) spLong(s, sp, atk, gk);
    if (gk.press === "press") spGkPress(s, sp, atk, def, gk); }
  else if (kind === "goalkick" && !gk && (stratOf(s, atk).gkDist || 0) > 0) spLong(s, sp, atk, null);
  // The keepers, as the first brain places them (setpiece.ts then sets the defending one for the kick).
  for (const side of ME_SIDES) {
    const ps = s.players[side];
    for (let i = 0; i < ps.length; i++) {
      const p = ps[i];
      if (!p || p.off || p.pos !== "GK" || (side === atk && i === sp.ti) || (p._up && s.mePos.tick - p._up < 2)) continue;
      p._closing = false; p._gkGo = false; meKeeperPos(s, side, i);
    }
  }
}

// THE CORNER. Three routines, and the side's best in the air on the marks; a man on the edge for the
// knock-down; the rest of the side's back men stay at home. Defending it: zonal or by the man as the side
// plays, a man on the near post, the edge covered, and one or two left up for the break.
const CORNER_RT = [
  [[5.0, 5.0], [10.5, 1.0], [6.0, -5.5], [8.0, -1.0]],
  [[4.0, 6.5], [5.5, 2.5], [9.5, 4.5], [7.0, -3.0]],
  [[6.5, -7.0], [11.0, -3.0], [5.0, 4.0], [8.0, 0.5]],
];
export const aerialOf = (p) => meAttrs(p).strength + ((p._role2?.hold ?? 0) > 0 ? 6 : 0);
function spCorner(s, sp, atk, def) {
  const us = s.players[atk], them = s.players[def], gx = meGoalX(atk), dir = meDir(atk);
  const near = sp.y < ME_HALF_W ? -1 : 1;
  const plan = s.plan[atk];
  const taker = us[sp.ti];
  const pool = us.filter(p => p && p !== taker && !p.off && p.pos !== "GK");
  // Who stays back: the most defensive men, as many as the side's rest defence asks, never fewer than two.
  const stayN = Math.max(2, plan.restN - 1);
  // CENTRE-BACKS GO UP. They are a side's best headers and corners are where their goals come from; the
  // rest defence is the full-backs and a holding man. Ranked on their roles' rest duty alone it was the
  // centre-backs who stayed, every corner, and defenders took 2% of the goals against a real ~11%. The
  // cover centre-back and the libero still stay, and heading now counts for something in who does.
  const upCB = (p) => /^cb(?!_cover|_lib)/.test(p._mr || "") ? 1.2 : 0;
  const stayScore = (p) => (p._role2?.rest ?? 0) - upCB(p) - aerialOf(p) / 100;
  const stay = [...pool].sort((a, b) => stayScore(b) - stayScore(a)).slice(0, stayN);
  const go = pool.filter(p => !stay.includes(p)).sort((a, b) => aerialOf(b) - aerialOf(a));
  const rt = CORNER_RT[(sp.v ?? 0) % 3];
  let k = 0;
  for (const p of go) {
    if (k < rt.length) {
      const [dd, dy] = rt[k];
      setTarget(p, gx - dir * dd, ME_HALF_W + near * dy, 1);
      p._duty = "box"; p._boxK = k; p._closing = true; k++;
    } else if (k === rt.length) {
      setTarget(p, gx - dir * 18.5, ME_HALF_W - near * 3, 1);      // the edge, for the knock-down
      p._duty = "support"; p._closing = true; k++;
    } else {
      setTarget(p, gx - dir * 24, ME_HALF_W + near * 10, 1);
      p._duty = "support"; p._closing = true;
    }
  }
  stay.forEach((p, n) => { setTarget(p, xAt(atk, 52 + n * 4), ME_HALF_W + (n - (stay.length - 1) / 2) * 14, 1); p._duty = "hold"; p._closing = true; });
  // A GOAL DOWN AT THE DEATH, THE KEEPER GOES UP. Everybody has seen it; it is the most desperate thing a
  // side can do and it is sometimes how a match is saved.
  const mp = s.mePos;
  if ((mp._min ?? 0) >= 88 && (mp.goals?.[atk] ?? 0) - (mp.goals?.[def] ?? 0) === -1) {
    const gki = us.findIndex(p => p && !p.off && p.pos === "GK");
    if (gki >= 0) { const gk = us[gki]; setTarget(gk, gx - dir * 8.5, ME_HALF_W - near * 1.5, 1); gk._duty = "box"; gk._closing = true; gk._up = mp.tick; }
  }
  // ---- defending it ----
  const dplan = s.plan[def];
  const dpool = them.filter(p => p && !p.off && p.pos !== "GK");
  const upN = dplan.cornerUp;
  const ups = [...dpool].sort((a, b) => (b._role2?.press ?? 0) + (b._mr?.startsWith("st") ? 1 : 0) - (a._role2?.press ?? 0) - (a._mr?.startsWith("st") ? 1 : 0)).slice(0, upN);
  ups.forEach((p, n) => { setTarget(p, gx - dir * (40 + n * 6), ME_HALF_W + (n ? 9 : -6), 1); p._duty = "hold"; p._closing = true; });
  const zoneN = Math.max(1, Math.round(5 * (1 - dplan.manMark)));
  const zones = [[1.0, near * 3.4], [5.5, near * 3.5], [5.5, -near * 0.5], [5.5, -near * 4.5], [11, 0]].slice(0, zoneN);
  const left = dpool.filter(p => !ups.includes(p));
  const used = new Set();
  // The men by the man: the most dangerous in the air first, each picked up by the nearest of the strong.
  const threats = go.slice(0, rt.length).sort((a, b) => aerialOf(b) - aerialOf(a));
  const byRank = !!s.managers && !globalThis.__mgrOff?.sp;
  const markers = [...left].sort((a, b) => aerialOf(b) - aerialOf(a)).slice(0, Math.max(0, left.length - zoneN));
  for (const t of threats) {
    let bi = null, bd = Infinity;
    // (With managers, by rank: his best man in the air takes theirs, and so on down; how near he stands only splits a tie.
    // 23 November 2026, the rest of the manager rework. Without them, the nearest of the strong, as it was.)
    for (const m of markers) { if (used.has(m)) continue;
      const d = byRank ? Math.hypot(m.x - t._tx, m.y - t._ty) * 0.02 - aerialOf(m) : Math.hypot(m.x - t._tx, m.y - t._ty) - aerialOf(m) * 0.05;
      if (d < bd) { bd = d; bi = m; } }
    if (!bi) break;
    used.add(bi);
    setTarget(bi, t._tx + dir * 0.9, t._ty + (t._ty < ME_HALF_W ? -0.6 : 0.6), 1);
    bi._duty = "mark"; bi._mk2 = us.indexOf(t); bi._closing = true;
  }
  const rest = left.filter(p => !used.has(p));
  zones.forEach((z, n) => {
    const p = rest[n]; if (!p) return;
    setTarget(p, gx - dir * z[0], ME_HALF_W + z[1], 1); p._duty = "hold"; p._closing = true;
  });
  rest.slice(zones.length).forEach((p, n) => { setTarget(p, gx - dir * (17 + n * 2), ME_HALF_W + (n % 2 ? 6 : -6), 1); p._duty = "screen"; p._closing = true; });
}

// A FREE KICK IN RANGE that is crossed rather than struck is a corner from further out: the box filled,
// a man on the line of the wall for the rebound; the defence holds a line and marks.
function spBox(s, sp, atk, def, n) {
  const us = s.players[atk], them = s.players[def], gx = meGoalX(atk), dir = meDir(atk);
  const taker = us[sp.ti];
  const ups = us.filter(p => p && p !== taker && !p.off && p.pos !== "GK").sort((a, b) => aerialOf(b) - aerialOf(a)).slice(0, n + 1);
  const side = sp.y < ME_HALF_W ? -1 : 1;
  ups.forEach((p, k) => {
    const spots = [[9, side * 3], [10.5, -side * 3.5], [8, 0], [14, side * 7]];
    setTarget(p, gx - dir * spots[k][0], ME_HALF_W + spots[k][1], 1); p._duty = "box"; p._boxK = k; p._closing = true;
  });
  const markers = them.filter(p => p && !p.off && p.pos !== "GK").sort((a, b) => aerialOf(b) - aerialOf(a));
  ups.forEach((t, k) => {
    const m = markers[k + 4]; if (!m) return;                    // the first few will be in the wall
    setTarget(m, t._tx + dir * 1.0, t._ty, 1); m._duty = "mark"; m._closing = true;
  });
}

// A THROW. The two nearest men show for it -- one down the line, one back inside -- and a third gives the
// longer option infield; everybody else holds the shape the ball is in.
function spThrow(s, sp, atk) {
  const us = s.players[atk], dir = meDir(atk), taker = us[sp.ti];
  const inw = sp.y < ME_HALF_W ? 1 : -1;
  const spots = [[7, 3.5], [-4.5, 6.5], [13, 11]];
  const near = us.filter(p => p && p !== taker && !p.off && p.pos !== "GK")
                 .sort((a, b) => Math.hypot(a.x - sp.x, a.y - sp.y) - Math.hypot(b.x - sp.x, b.y - sp.y)).slice(0, 3);
  near.forEach((p, k) => {
    const [ax, ay] = spots[k];
    setTarget(p, sp.x + dir * ax, sp.y + inw * ay, 1); p._duty = "show"; p._closing = true;
  });
}

// A LONG GOAL KICK: the big man where it will land, two round him for the knock-down, a runner beyond. With a plan
// (setpiece.ts meGkPlan) it goes to the wing the plan favours, and into the CHANNEL a wide man runs to, gkChanY off the
// touchline, with the big man inside him for the flick-on; where each stands is rolled a little off the restart's seed.
function spLong(s, sp, atk, gk) {
  const us = s.players[atk], jit = (k, a) => gk ? (spRnd(sp, 220 + k) * 2 - 1) * a : 0;
  const big = us.filter(p => p && !p.off && p.pos !== "GK" && p.pos !== "DEF").sort((a, b) => aerialOf(b) - aerialOf(a))[0];
  if (!big) return;
  const side = gk ? gk.wing : big.y < ME_HALF_W ? -1 : 1;
  let ly = ME_HALF_W + side * (6 + jit(0, 2)), lx = 60 + jit(1, 3);
  setTarget(big, xAt(atk, lx), ly, 1); big._duty = "box"; big._closing = true;
  if (gk) { big._eff = MT.effRun; if (gk.mode === "target") gk.recv.push(us.indexOf(big)); }
  if (gk?.mode === "channel") {
    const cy = ME_HALF_W + side * (ME_HALF_W - CFG.gkChanY - jit(2, 2)), cx = CFG.gkChanD + jit(3, 3);
    const run = us.filter(p => p && p !== big && !p.off && p.pos !== "GK" && p.pos !== "DEF")
                  .sort((a, b) => Math.hypot(a.x - xAt(atk, cx), a.y - cy) - Math.hypot(b.x - xAt(atk, cx), b.y - cy))[0];
    if (run) { setTarget(run, xAt(atk, cx), cy, 1); run._duty = "width"; run._closing = true;
      run._eff = MT.effRun; gk.recv.push(us.indexOf(run)); ly = (ly + cy) / 2; lx = cx - 2; }
  }
  const mids = us.filter(p => p && p !== big && !p.off && p.pos === "MID" && !(gk && gk.recv.includes(us.indexOf(p))))
                 .sort((a, b) => Math.hypot(a.x - xAt(atk, lx - 4), a.y - ly) - Math.hypot(b.x - xAt(atk, lx - 4), b.y - ly)).slice(0, 2);
  mids.forEach((p, k) => { setTarget(p, xAt(atk, lx - 8 + jit(4 + k, 2)), ly + (k ? 8 : -8), 1); p._duty = "support"; p._closing = true;
    if (gk) p._eff = MT.effRun; });
}

// THE GOAL KICK'S SHAPE (setpiece.ts meGkPlan), every planned one, short or long. Left to the open-play shape with its
// deep line held at thirteen metres, the whole back line stood across the six-yard box and its wide men on the byline,
// and the midfield at halfway: thirty-five metres with nobody in them (user, 2 December 2026: "Goal kicks......").
// SHORT: the two most central defenders split, to the corners of the box when the ball is for them (split) and a little
// narrower and higher when it is not; a third centre-back holds the middle in front of the keeper; the deepest
// midfielder drops between them, deeper when it is for him (pivot); the full-backs push on wide, nearer when the ball is
// for one of them (fb); the next two midfielders come into the half-spaces behind them. LONG: the back line pushes up
// to squeeze the second ball (spLong puts the men where it lands). Each spot is rolled a little off the restart's
// seed, so no two goal kicks line up the same, and every man placed runs there: the kick does not wait for him.
function spGkShape(s, sp, atk, gk) {
  const us = s.players[atk], jit = (k, a) => (spRnd(sp, 210 + k) * 2 - 1) * a, ix = (p) => us.indexOf(p);
  const out = us.filter(p => p && !p.off && p.pos !== "GK" && us.indexOf(p) !== sp.ti);
  const wOf = (p) => Math.abs((p._bw0 ?? p.y) - ME_HALF_W);
  const defs = out.filter(p => p.pos === "DEF").sort((a, b) => wOf(a) - wOf(b));
  const fbs = defs.length >= 4 ? defs.slice(-2) : [];
  const cen = defs.slice(0, defs.length - fbs.length).sort((a, b) => (a._bw0 ?? a.y) - (b._bw0 ?? b.y));
  // (A man far from his spot sprints to it: the kick does not wait, and at a run a full-back from the byline was still on
  // his way when it was struck.)
  const put = (p, d, y, duty) => { const x = xAt(atk, d); setTarget(p, x, y, 1); p._duty = duty; p._closing = true;
    p._eff = Math.hypot(p.x - x, p.y - y) > 8 ? MT.effSprint : MT.effRun; };
  const split = gk.mode === "split", long = gk.long;
  cen.forEach((p, k) => {
    const n = cen.length, mid = n % 2 === 1 && k === (n - 1) / 2, sg = k < (n - 1) / 2 ? -1 : 1;
    const d = (long ? CFG.gkLongCbD + (mid ? -4 : 0) : mid ? CFG.gkTightD - 2 : split ? CFG.gkSplitD : CFG.gkTightD) + jit(k, CFG.gkJitD);
    const w = mid ? jit(12 + k, 2) : (long ? CFG.gkLongCbY : split ? CFG.gkSplitY : CFG.gkTightY) + jit(2 + k, CFG.gkJitY);
    put(p, d, ME_HALF_W + sg * w, "show");
    if (!long) { gk.short.push(ix(p)); if (split && !mid) gk.recv.push(ix(p)); }
  });
  fbs.forEach((p, k) => {
    const sideY = (p._bw0 ?? p.y) < ME_HALF_W ? -1 : 1, mine = gk.mode === "fb" && sideY === gk.wing;
    const d = long ? CFG.gkLongFbD + jit(6 + k, 3) : CFG.gkFbD + (mine ? -3 : 4) + jit(6 + k, CFG.gkJitD * 2);
    const w = ME_HALF_W - (long ? CFG.gkLongFbY : CFG.gkFbY) - jit(8 + k, 2);
    put(p, d, ME_HALF_W + sideY * w, "width"); if (mine) gk.recv.push(ix(p));
  });
  if (long) return;
  const mids = out.filter(p => p.pos === "MID").sort((a, b) => (a._bd0 ?? 50) - (b._bd0 ?? 50));
  const piv = mids[0];
  if (piv) {
    put(piv, CFG.gkPivotD + (gk.mode === "pivot" ? -2 : 3) + jit(4, CFG.gkJitD), ME_HALF_W + jit(5, 4), "show");
    gk.short.push(ix(piv)); if (gk.mode === "pivot") gk.recv.push(ix(piv));
  }
  mids.slice(1, 3).sort((a, b) => (a._bw0 ?? a.y) - (b._bw0 ?? b.y)).forEach((p, k) =>
    put(p, CFG.gkMidD + jit(14 + k, 3), ME_HALF_W + (k ? 1 : -1) * (CFG.gkMidY + jit(16 + k, 3)), "support"));
}

// THEIR PRESS ON IT (gk.press "press"): their most advanced men go onto the men showing short, the nearest to each, a
// couple of metres off him on his far side from the ball; the law keeps them out of the area (setpiece.ts meSPShape).
function spGkPress(s, sp, atk, def, gk) {
  const them = s.players[atk], us = s.players[def], dir = meDir(atk);
  const tg = gk.short.map(j => them[j]).filter(q => q && !q.off);
  const fr = us.filter(p => p && !p.off && p.pos !== "GK").sort((a, b) => (b._bd0 ?? 50) - (a._bd0 ?? 50)).slice(0, Math.min(3, tg.length));
  const free = [...fr];
  for (const q of tg) {
    if (!free.length) break;
    free.sort((a, b) => Math.hypot(a.x - q.x, a.y - q.y) - Math.hypot(b.x - q.x, b.y - q.y));
    const p = free.shift();
    setTarget(p, q.x + dir * 2.5, q.y + (q.y < ME_HALF_W ? 1 : -1) * 1.2, 1); p._duty = "press"; p._closing = true;
  }
}

// A dead ball: every run of the open play before it is over.
export function mindDead(s) {
  if (!s.mePos?.mind) return;
  for (const side of ME_SIDES) for (const p of s.players[side]) if (p) {
    if (p._rk) { p._run = null; p._runT = 0; p._rk = null; }
    p._trk2 = false; p._cut = 0;
  }
}
