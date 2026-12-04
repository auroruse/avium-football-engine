// On-the-ball decisions: shoot, pass, carry or clear, scored as expected goals.
import { CFG, ME_DT } from "./config";
import { meAttrs, meGkLow, meGkSkill, meShootAt } from "./attributes";
import { meKeeper, ME_HALF_W, meDir, meGoalX, meLaneBlock, meOther, mePressure, meRun01, meShotGeom } from "./geometry";
import { GOAL_HALF_W } from "./ball";

import { meDefQ } from "./attributes";

import { meTick } from "./match";

// CLEAN THROUGH. Outfield opponents goal-side of a point; zero means nobody but the keeper is left
// between it and the goal. No lateral corridor on purpose -- a man level with the aim point out on
// the far touchline is still ahead of it, and every caller uses this to switch a tactic OFF, so it
// has to read tight. This is the count escThruW has always used; it is a function now because the
// instruction waivers below need exactly the same question answered.
export function meCoverGoalSide(s, side, x) {
  const dir = meDir(side);
  let n = 0;
  for (const o of s.players[meOther(side)]) if (o && !o.off && o.pos !== "GK" && (o.x - x) * dir > 0) n++;
  return n;
}

// Live-tunable: xgK and shotWorth moved onto CFG so calibration sweeps actually reach them --
// as module constants they were dead knobs and a sweep over them measured pure seed noise.
export const ME_XG_K = 0.143;

// The recorded-xG calibration. Applied by the RECORDING sites to whatever the rec-mode model
// says (headers after their headXg discount), never by the decision path.
export const meXgCal = (q) => {
  const c = Math.max(0.005, Math.min(0.97, q));
  return 1 / (1 + Math.exp(-(CFG.xgCal0 + CFG.xgCalB * Math.log(c / (1 - c)))));
};
// `gkRef`, recorder only: price the shot against an ORDINARY keeper of that skill (CFG.gkRefSkill)
// standing where this one stands, rather than against this one. The keeper's own rating is judged on that.
export function meShotP(s, side, p, x, y, rec, gkRef) {
  const g = meShotGeom(side, x, y);
  if (g.d > 40) return 0;
  const a = meAttrs(p);
  // Base conversion from geometry alone, then the finisher, then how hurried he is.
  // The 0.78 was inline and is now a knob, because flattening xgK from 0.165 to 0.135 raised the
  // value of every shot beyond six metres and took goals a match from about 2.8 to 3.0. The decay
  // decides the SHAPE of the distribution and this decides its LEVEL, so they are set separately:
  // the shape is now right (71.3% of shots inside the box against a real 70-75%, long-range efforts
  // up from 2.1% to 6.2%) and this puts the level back where it was calibrated.
  let q = Math.exp(-g.d * (CFG.xgK ?? ME_XG_K)) * Math.min(1, g.ang / 0.42) * CFG.xgBase;
  // The finisher. This slope dates from when execution noise was nearly flat and sp carried the
  // whole of what a finisher was worth; meShootBall now takes meTech, so real skill spread lives in
  // the strike itself and a steep slope HERE double-counts it -- worse, it is a slope on the
  // ESTIMATE, so a poor finisher rationally declines shots a real one takes. Measured, shots per
  // final-third entry fell 0.55 -> 0.38 from the 85 band to the 55 band while real shot counts are
  // nearly flat across divisions. Kept on attr/99, anchored at 75, sweepable.
  q *= CFG.shotFinBase + Math.max(20, Math.min(99, meShootAt(a, g.d))) / 99 * CFG.shotFinSkill;   // from range, his long-shot skill
  q *= 1 / (1 + mePressure(s, side, x, y) * 0.35);
  // Bodies between him and the goal, which is most of what separates a chance from a half-chance.
  // Tried and rejected: scoring this as the share of the GOAL MOUTH screened -- each defender's
  // shadow projected onto the goal plane and unioned -- instead of as a pass corridor, on the
  // finding that a block with 6.24 men in its own box returned 1.03 here where one with 4.82
  // returned 0.98. The geometry was right -- project each defender onto the goal plane along the ray
  // from the striker, union the intervals, divide by 7.32 -- and it is not worth writing again.
  // It fails, and it fails for a reason worth writing down: CONDITIONAL ON A SHOT BEING TAKEN, THE
  // SHOOTER HAS ALREADY FOUND A CLEAR LINE. He chose the spot. So a measure of "is my line blocked"
  // reads about the same whoever is defending, however many of them are in the area -- swept over
  // coverScale 2 / 3.5 / 5 / 6.5 / 8, the deep block conceded MORE xG than the mid block at every
  // single setting (1.09 / 1.04 / 1.05 / 1.00 / 0.89 against 0.77 / 0.77 / 0.80 / 0.90 / 0.88), so
  // the ordering this was built to invert never inverted. The quantity is also much smaller than
  // the one it replaced -- lane0 came out 0.30-0.47 against 0.98 -- which halved the crowding
  // penalty, took shots conceded from 5.8-8.4 up to 9-12 and goals a match from 2.80 to 2.73-3.57.
  // A low block cannot be made to pay in the QUALITY of the shots it allows. It has to pay in how
  // many it allows and from where, which is the carry and pass models, not this line.
  const lane0 = meLaneBlock(s, side, x, y, meGoalX(side), ME_HALF_W);
  const clearMax = 1 + (CFG.shotClear - 1)
    * Math.max(0, Math.min(1, 1 - (g.d - CFG.shotClearD) / CFG.shotClearFade));
  q *= Math.max(CFG.shotCrowd, Math.min(clearMax, clearMax - lane0 * CFG.shotLaneK));
  // PACE IS PART OF THE CHANCE, and only from range. This is the same momentum meShootBall puts on
  // the ball, priced so the decision believes what the physics is about to do -- otherwise a man
  // running onto one hits it harder and still rates the shot as though he had not. It rides on top
  // of the lane term above on purpose: a cannonball into somebody's shins is not a chance, so the
  // crowding discount has already been taken before the momentum is paid.
  q *= 1 + meRun01(p, side) * CFG.shotRunK
         * Math.max(0, Math.min(1, (g.d - CFG.shotRunD) / CFG.shotRunFade));
  // The keeper -- and WHICH keeper term depends on who is asking. The decision layer gets the
  // estimate every choice in the engine was balanced against; making the estimate honest about a
  // beaten keeper re-tuned the whole game three runs in a row (shots a side fell from 10.0 to 7.6
  // while claimed xG doubled), because sp feeds shoot-or-pass, passShotW and carryShotW. The
  // RECORDER (rec = true) prices the keeper's true state instead: his shadow on the goal plane as
  // the shooter sees him, reach projected by the same factor as his position, and a beaten goal
  // lifted toward a distance-decayed open-net cap. That is what out.xgS, the shot's own xg and
  // the keeper's save credit carry -- measured, the physics converts the rebound left in front of
  // an open net at 88% while the set-keeper estimate said 37%.
  const gk = meKeeper(s.players[meOther(side)]);
  if (!rec) {
    if (gk) {
      const dr = meDir(side);
      const behind = Math.max(0, (x - gk.x) * dr);        // shooter nearer the goal than the keeper
      const lat = Math.abs(gk.y - y);
      const beat = Math.max(0, Math.min(1, (behind / CFG.gkBeatX + lat / CFG.gkBeatY) / 2));
      const D = Math.max(0.22, CFG.gkBeatLo - meGkSkill(meAttrs(gk)) * CFG.gkBeatW) + meGkLow(meAttrs(gk)) * CFG.gkBeatLow;
      q *= (D + (1 - D) * beat) * (gk.emergencyGK ? 1.35 : 1);
    }
  } else {
    const gxg = meGoalX(side), dr = meDir(side);
    const D = !gk ? 1 : gkRef !== undefined ? Math.max(0.22, CFG.gkBeatLo - gkRef * CFG.gkBeatW)
      : Math.max(0.22, CFG.gkBeatLo - meGkSkill(meAttrs(gk)) * CFG.gkBeatW) + meGkLow(meAttrs(gk)) * CFG.gkBeatLow;
    let open01 = 1;
    if (gk) {
      const behind = Math.max(0, (x - gk.x) * dr);
      let miss = 0;
      const depth = (gk.x - x) * dr;
      if (depth > 0.5) {
        const proj = (gxg - x) / (gk.x - x);
        const shadowY = y + (gk.y - y) * proj;
        miss = Math.max(0, Math.abs(shadowY - ME_HALF_W) - 3.66 - CFG.gkOpenReach * Math.max(1, Math.abs(proj)));
      }
      open01 = Math.max(0, Math.min(1, Math.max(behind / CFG.gkBeatX, miss / CFG.gkOpenLat)));
    }
    const cap = CFG.xgOpenCap * Math.exp(-g.d * CFG.xgOpenDecay);
    q *= D * (gk && gk.emergencyGK ? 1.35 : 1);
    q += Math.max(0, cap - q) * open01;
  }
  return Math.max(0, Math.min(0.95, q));
}

// POINT BLANK, THE KEEPER IS THE GOAL (12 October 2026). Close in, the ball reaches him before he can move, so what he
// stops is what he already covers standing -- and from two metres a keeper a stride in front covers the whole mouth.
// meShotP's keeper term only asks whether the shooter has got BEHIND him, so a man a metre from the keeper, square in
// front of him, rated his chance at a quarter and hit it into him: traced, two in five close-range shots through the
// middle were struck with the keeper inside two metres of the ball, and came back off him to be struck again. This is
// the share of the mouth, as the man on the ball sees it, inside the keeper's reach standing (keeper.ts `set`), in full
// within gkFillNear of him and fading out by gkFillD, where the dive takes over. It belongs to the shot he can take NOW,
// from where he is with the keeper where he is: priced into a pass or a carry it would read today's keeper into
// tomorrow's chance.
export function meKeeperFill(s, side, x, y) {
  const gk = meKeeper(s.players[meOther(side)]);
  if (!gk || !CFG.gkFillK) return 0;
  const dr = meDir(side), fwdK = (gk.x - x) * dr, dk = Math.hypot(gk.x - x, gk.y - y);
  if (fwdK <= 0 || dk >= CFG.gkFillD) return 0;
  const fwdG = Math.max(0.3, (meGoalX(side) - x) * dr);
  const a1 = Math.atan2(ME_HALF_W - GOAL_HALF_W - y, fwdG), a2 = Math.atan2(ME_HALF_W + GOAL_HALF_W - y, fwdG);
  const reachK = CFG.gkSetReach * (CFG.gkSetLo + (1 - CFG.gkSetLo) * meGkSkill(meAttrs(gk))) + CFG.bodyR;
  const ak = Math.atan2(gk.y - y, fwdK), hk = Math.atan2(reachK, Math.max(0.3, dk));
  const cover = Math.max(0, Math.min(a2, ak + hk) - Math.max(a1, ak - hk)) / Math.max(1e-3, a2 - a1);
  const near = Math.max(0, Math.min(1, (CFG.gkFillD - dk) / Math.max(0.1, CFG.gkFillD - CFG.gkFillNear)));
  return Math.min(1, CFG.gkFillK * cover * near);
}

// THE WIND-UP. Nobody near him, the ball sitting right and not coming at him first time, and enough
// distance for pace to matter: a man with time and space at range sets himself and hits through it,
// and a long shot from him is a different thing from one snatched under a challenge. 0..1, the product
// of the room he has (meShotSit under shotSetSit), how cleanly the ball sits (execution difficulty under
// shotSetExD) and a range gate of its own, from shotSetD out to shotSetD + shotSetFade: inside the box a
// man with time places it anyway, and it is from range that a clean strike is what beats a keeper.
export function meWindUp(d, sit, exD, ft) {
  if (ft) return 0;
  const room = Math.max(0, 1 - sit / CFG.shotSetSit), clean = Math.max(0, 1 - (exD || 0) / CFG.shotSetExD);
  return room * clean * Math.max(0, Math.min(1, (d - CFG.shotSetD) / CFG.shotSetFade))
    * Math.max(0, Math.min(1, 1 - (d - CFG.shotSetFar) / CFG.shotSetFarFade));
}

// HOW CLEANLY HE CAN STRIKE IT, from everything around the shot but the ball itself (the ball's own
// difficulty -- first time, bouncing, turning it -- is mePassExecD's). A shot used to be struck the same
// with a man on top of him as in ten yards of grass, give or take a few degrees for a 6 m headcount, so
// half of all shots hit the target where real football manages about a third. Now it is:
//   CLOSED DOWN: every opponent inside sitFar, fully at sitNear, sitBehind of that for a man chasing
//     rather than standing in front of him (the one in front takes the angle and the backlift);
//   ACROSS HIS RUN: how fast he is going (full at sitRunV) times how far the shot turns from his run;
//   STRETCHING: the ball further from him than sitReach0, fully at sitReach0 + sitReachSpan.
// The sum widens the strike, sends it higher and takes pace off it (meShootBall), and the man deciding
// whether to shoot knows it (shotSitLoss) -- so a pressured shot is both worse and rarer.
export function meShotSit(s, side, p, tx, ty) {
  const mp = s.mePos;
  const ox = tx - p.x, oy = ty - p.y, ol = Math.hypot(ox, oy) || 1, ux = ox / ol, uy = oy / ol;
  let pr = 0;
  for (const q of s.players[meOther(side)]) {
    if (!q || q.off || q.pos === "GK") continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d >= CFG.sitFar) continue;
    const close = Math.min(1, (CFG.sitFar - d) / (CFG.sitFar - CFG.sitNear));
    const front = d > 0.05 ? Math.max(0, (dx * ux + dy * uy) / d) : 1;
    pr += close * (CFG.sitBehind + (1 - CFG.sitBehind) * front) * meDefQ(q);   // each by the man he is
  }
  const vx = (p.vx || 0) / ME_DT, vy = (p.vy || 0) / ME_DT, v = Math.hypot(vx, vy);
  const body = v > 0.5 ? Math.min(1, v / CFG.sitRunV) * (1 - (vx * ux + vy * uy) / v) / 2 : 0;
  const reachD = Math.max(0, Math.min(1, (Math.hypot(mp.bx - p.x, mp.by - p.y) - CFG.sitReach0) / CFG.sitReachSpan));
  return CFG.sitPressW * Math.min(CFG.sitPressCap, pr) + CFG.sitBodyW * body + CFG.sitReachW * reachD;
}

                              // chanceCreation has something to scale. See mecal.mjs.

// Set to an array to have every decision record what it considered. Off in normal play.
export let ME_DBG = null;

export const meSetDbg = (v) => { ME_DBG = v; };

