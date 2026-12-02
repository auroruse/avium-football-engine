// THE PLAYER BRAIN ON THE BALL. Grown out of meDecide (../decide.ts), which is kept untouched for the
// first brain. The option menu and the way each option is priced are the same calibrated machinery --
// shot by expected goals, every pass by where it is going and who can reach it first, the carry, the
// clearance, the ball into the stand -- and five things change:
//
//   1. HE DECIDES ON WHAT HE HAS SEEN. Called with mindLens's view, every position he reads is his
//      memory of it. A team-mate he has lost track of is not on his menu at all.
//   2. A MISREAD IS HELD. The first brain re-drew its judgement noise every quarter second, so a poor
//      player's error was a fresh coin each slice and he dithered between options he had misjudged
//      differently each time. Here the error belongs to the man, the option and the possession: he
//      keeps believing the wrong thing until the moment changes.
//   3. HE HOLDS A PLAN. A new option has to beat the one he is already set on by a margin (mindChoose).
//   4. THE BEST READERS SEE TWO MOVES. The few best passes are credited with what the man receiving
//      them can do next -- the ball before the assist -- in proportion to how much he sees.
//   5. HE CARRIES IT WHERE HE SCORES IT. The first brain priced a carry eight metres straight upfield
//      and then ran wherever an eight-way search pointed. The carry is now priced on several headings
//      and the one chosen is the one he takes. And the point a carry or a better shot is priced at no
//      longer runs past the goal line, which handed a free chance to any man inside eight metres.
import { meCoachSt, CFG, ME_DT, ME_HOME_ADV, ME_PAT_MAP, NO_INSTRUCTIONS, meZone } from "../config";
import { meAtkW, meAttrs, meBadgeFx, meGkSkill, meMind, mePassBadge, meTech, meSpeed, meShootAt, meLsFade } from "../attributes";
import { meKeeper, ME_HALF_W, PITCH_L, PITCH_W, meDanger, meDir, meGoalX, meGroundT, meLaneBlock, meOffsideLine,
         meOther, mePassCut, mePassRisk, mePressure, meShotGeom, meThruCover, meTimeToBallMs, meVal, meValHere } from "../geometry";
import { GOAL_HALF_W, meGroundMaxD, meLoftT } from "../ball";
import { meLeadFeet, meMeetGround, meMeetLoft, mePassExecD } from "../pass";
import { meTouchNear } from "../touch";
import { meOppDist } from "../brain";
import { meCoverGoalSide, meKeeperFill, meShotP, meShotSit, meWindUp } from "../decide";
import { MT } from "./tune";
import { mindAware, mindIx, mindLens } from "./perceive";
import { dribSkill, tackSkill } from "./duel";
import { mindPatience } from "./team";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// HIS OWN READ OF AN OPTION, fixed for the possession. A hash rather than a draw: the same man asking
// about the same option in the same possession gets the same answer, drifting slowly over a few
// seconds, and nothing is taken from the match's own random stream.
function hu(a, b, c, d) {
  let h = 0x811c9dc5 ^ (a | 0);
  h = Math.imul(h ^ (b | 0), 0x01000193);
  h = Math.imul(h ^ (c | 0), 0x01000193);
  h = Math.imul(h ^ (d | 0), 0x01000193);
  h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; h = Math.imul(h, 0x297a2d39); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const tri = (a, b, c, d) => hu(a, b, c, d) + hu(a ^ 0x5bd1e995, b, c, d) - 1;

const KIND_K = { feet: 1, long: 2, switch: 3, through: 4, space: 5, over: 6, cross: 7, throw: 8, punt: 9 };

// THE MAN IN THE WAY. mePassRisk asks who can RACE the ball to its line, and a defender a metre off it two
// strides away loses that race on paper -- he cannot react before it is past him. But he does not need to
// react: the ball goes into his legs. Measured among the strongest sides, one ball to feet in ten was
// blocked within four metres of the man who played it, two in three of them first time, with the blocker
// a median 0.9 m off the line. A footballer does not play it through a man standing in front of him; he
// sees the body, and so does this. Ground balls over their first few metres, a lofted ball only as it
// leaves the foot; a man alongside him counts for less than one in front.
function blockRisk(s, side, x0, y0, x1, y1, high) {
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L;
  const lim = high ? 2.2 : Math.min(L - 0.5, 6);
  let p = 0;
  for (const q of s.players[meOther(side)]) {
    if (!q || q.off) continue;
    const rx = q.x - x0, ry = q.y - y0, along = rx * ux + ry * uy;
    if (along < -1.2 || along > lim) continue;
    const perp = Math.abs(-rx * uy + ry * ux);
    const reach = CFG.bodyR + CFG.ballR + 0.55 + Math.max(0, along) * 0.12;
    if (perp >= reach + 0.35) continue;
    const b = (perp <= reach ? 0.85 : 0.85 * (reach + 0.35 - perp) / 0.35) * (along < 0 ? 0.55 : 1);
    if (b > p) p = b;
  }
  return p;
}

// `v` is the world as he sees it (mindLens); everything else is as meDecide.
export function mindDecide(v, side, i, dwell, noCarry, ft) {
  const s = v, ps = s.players[side], p = ps[i], a = meAttrs(p), st = meCoachSt(s.strategy?.[side] || NO_INSTRUCTIONS, p);
  const isGK = p.pos === "GK";
  const mp = s.mePos, M = mp.mind, press = mePressure(s, side, p.x, p.y), here = meVal(side, p.x, p.y);
  const off = meOffsideLine(s, side), dir = meDir(side);
  const role = p._role2 || {};
  const aw = mindAware(p), mind = meMind(p);
  // His identity and the moment his reads belong to.
  const me = mindIx(side, i), epi = M?.epi ?? 0, slow = Math.floor(mp.tick / 12);
  let goalSide = 0;
  for (const q of s.players[meOther(side)]) {
    if (q.pos === "GK" || q.off) continue;
    if ((q.x - p.x) * dir > 0 && Math.abs(q.y - p.y) < 20) goalSide++;
  }
  const runAtGoal = !meThruCover(s, side, p)
    || (meLaneBlock(s, side, p.x, p.y, meGoalX(side), ME_HALF_W) < CFG.noBackLane
        && Math.abs(meGoalX(side) - p.x) < CFG.noBackRange);
  const shut = clamp(Math.min(1, goalSide / 3.5) * 0.65
                   + Math.min(1, meLaneBlock(s, side, p.x, p.y, meGoalX(side), ME_HALF_W) / 3) * 0.35, 0, 1);
  const obey = (CFG.obeyBase + CFG.obeySpan * (1 - mind)) * (1 - (st.creativity || 0) * CFG.creObey);
  const styleW = CFG.styleW * obey;
  const held = (st.possWon || 0) < 0 && mp.side === side && mp.possT < CFG.transT ? CFG.holdSafe : 0;
  // His role's own appetite for risk sits on top of the side's.
  const fxP = meBadgeFx(p);
  const riskM = Math.max(0.3, 1 - (st.creativity || 0) * CFG.styleRiskW * obey + held - (role.risk || 0) * 0.18) * (fxP.safe ? 1 + fxP.safe : 1);
  const lose = CFG.loss * riskM * (0.35 + meDanger(meOther(side), p.x, p.y));
  // AWAY FROM HOME he misjudges a little more: the crowd, the strange ground (ME_HOME_ADV.nerves).
  const guest = (s.homeAdv === "home" || s.homeAdv === "away") && side !== s.homeAdv;
  const miss = CFG.judgeErr * (1 - mind) * (guest ? 1 + (ME_HOME_ADV.nerves || 0) * ME_HOME_ADV.k : 1);
  const clsW = Math.sqrt(CFG.judgeShare), ownW = Math.sqrt(1 - CFG.judgeShare);
  const cls = { shot: tri(me, epi, 11, slow), pass: tri(me, epi, 12, slow), carry: tri(me, epi, 13, slow), clear: tri(me, epi, 14, slow) };
  const jit = (c, key) => (clsW * cls[c] + ownW * tri(me, epi, 1000 + key, slow)) * miss;
  const opts = [];
  const push = (o, sc, key, c) => { o.sc0 = sc; o.jit = jit(c, key); o.sc = sc + o.jit; o.key = key; opts.push(o); };
  const sbx = ft ? ft.bvx : mp.bvx, sby = ft ? ft.bvy : mp.bvy, sbz = ft ? ft.bz : mp.bz;
  const spvx = (p.vx || 0) / ME_DT, spvy = (p.vy || 0) / ME_DT, snear = meTouchNear(s, side, p.x, p.y);
  // (ON THE RUN, badge: striking it on the move or first time costs him less.)
  const exD = (ox, oy) => mePassExecD(sbx, sby, sbz, spvx, spvy, ox, oy, snear) * (1 - (meBadgeFx(p).onRun ?? 0));
  // ---- SHOOT -------------------------------------------------------------------------------------
  const shotD = exD(meGoalX(side) - p.x, ME_HALF_W - p.y);
  const shotSit = meShotSit(s, side, p, meGoalX(side), ME_HALF_W);
  // A man with time and room at range knows he can set himself and pick his corner (meWindUp).
  // ...and with the keeper filling the goal in front of him, there is not much of a shot (meKeeperFill).
  // ...NOR THROUGH A MAN STANDING IN FRONT OF HIM (12 October 2026). The pass already knows a body in its first few
  // metres takes it (blockRisk); the shot did not, and at the byline, closed down, the best-scoring thing left was a
  // shot struck into the defender a metre away -- which came back off him to his feet to be struck into him again.
  // Traced, half of all six-yard shots from beside the posts were blocked, one man hitting the same defender up to six
  // times running. Read against the corner he would actually aim for, the side away from the keeper.
  const gkS = meKeeper(s.players[meOther(side)]);
  const shAimY = ME_HALF_W + (gkS && gkS.y > ME_HALF_W ? -1 : 1) * GOAL_HALF_W * 0.8;
  const sp = meShotP(s, side, p, p.x, p.y) * Math.max(0, 1 - shotD * CFG.execShotLoss)
           * Math.max(0, 1 - shotSit * CFG.shotSitLoss) * (1 - meKeeperFill(s, side, p.x, p.y))
           * (1 - blockRisk(s, side, p.x, p.y, meGoalX(side), shAimY, false) * MT.shotBlockK)
           * (1 + meWindUp(Math.hypot(meGoalX(side) - p.x, ME_HALF_W - p.y), shotSit, shotD, !!ft) * CFG.shotSetK)
           // LONG SHOT (badge): from outside the box he curls it (match.ts lsCurl), and knows the curled one goes in more
           // often than the book says, curlP more of it: measured on the cloud, 6.4% against 3.3% with the curl taken off.
           * (fxP.curlP && (Math.abs(meGoalX(side) - p.x) > CFG.gkBoxR || Math.abs(p.y - ME_HALF_W) > CFG.boxHalfW)
              ? 1 + fxP.curlP * meLsFade(Math.hypot(meGoalX(side) - p.x, ME_HALF_W - p.y)) : 1);
  // Where a few strides more would take him: toward the goal mouth, and never past the line.
  const gdx = meGoalX(side) - p.x, gdy = ME_HALF_W - p.y, gdl = Math.hypot(gdx, gdy) || 1;
  const adv = Math.max(0, Math.min(CFG.carryAdv, gdl - 3));
  const _cx = p.x + gdx / gdl * adv, _cy = p.y + gdy / gdl * adv;
  // ...and only as likely as he is to get there. With their men packed between him and the goal (shut), the better
  // chance a few strides on is one he will mostly not be allowed to reach, and the sight of goal he has now is what there
  // is: the man at the edge of a crowded area has a go (CFG.aheadShut; 0 prices the stride ahead as though it were free).
  const spAhead = adv < 0.5 ? sp : meShotP(s, side, p, _cx, _cy)
                / (1 + press * CFG.carryDelay)
                * Math.min(1, meOppDist(s, side, _cx, _cy) / (CFG.carryAdv * CFG.carryReach))
                * (1 - (CFG.aheadShut || 0) * shut);
  // What a shot of his own is worth to him per point of chance, kept for the pass to a better-placed man (consider).
  let shotApp = (1 + meAtkW(p) * 0.30) * (CFG.shotWorth ?? 1);
  if (sp > CFG.shotMinP) {
    const gsh = meShotGeom(side, p.x, p.y);
    const lane = meLaneBlock(s, side, p.x, p.y, meGoalX(side), ME_HALF_W);
    const clear = Math.max(0, 1 - lane / CFG.shotLaneClear);
    const range = CFG.shotRange + Math.max(20, Math.min(99, meShootAt(a, gsh.d))) / 99 * CFG.shotRangeSkill + clear * CFG.shotClearRange + (meBadgeFx(p).range ?? 0) * (CFG.lsRangeK ?? 1);
    const sight = clear * clamp(1 - (gsh.d - range) / CFG.shotRangeFade, 0, 1);
    const nowBetter = sp > spAhead ? (sp - spAhead) / Math.max(sp, 1e-4) : 0;
    const sightHold = gsh.d < CFG.sightHoldD ? 1 : Math.pow(Math.min(1, sp / Math.max(sp, spAhead, 1e-4)), 2);
    // WHO HAS A GO FROM RANGE (25 November 2026, the user: "Midfielders need to meaningfully take more long shots than
    // strikers, like IRL, and even some defenders"). From outside the box his role's far decides how much the sight of
    // goal and his attacking weight tempt him: the midfielder arriving with room hits it, the striker on the edge with
    // his back to goal lays it off and gets into the box (mind/roles.ts). farRoleK 0 is every role alike, as before.
    // farWhole 1: the whole of his appetite from there (the shot itself, his attacking weight, the sight of goal, and
    // shooting now before he is closed down); 0, only the attacking weight and the sight, which measured too weak to
    // turn a striker on the edge (he still shot on 40% of his spells there against a midfielder's 44%).
    // His Long Shot trait (farM) multiplies his role's far: the specialist in a box-to-box role has a go more often
    // than the man beside him in the same role (25 November 2026, the user: "Oe is still not a top 5 long shot taker??").
    // ...and without the trait a midfielder or forward is farNoTrait of his role's appetite from there. The trait's pull
    // tapers past lsFadeFrom metres as the curl does (meLsFade): the specialist hits it from 20 to 28, not from 33.
    const farK = gsh.d > CFG.farFromD ? Math.pow((role.far ?? 1) * (fxP.farM ? Math.pow(fxP.farM, CFG.farTraitK * meLsFade(gsh.d)) : p.pos === "DEF" ? 1 : CFG.farNoTrait ?? 1), CFG.farRoleK) * (p.pos === "DEF" ? CFG.farDefK : 1) : 1;
    const appetite = CFG.farWhole ? (1 + meAtkW(p) * 0.30 + sight * CFG.shotSight * sightHold + nowBetter * CFG.shotNowW) * farK
                                  : 1 + (meAtkW(p) * 0.30 + sight * CFG.shotSight * sightHold) * farK + nowBetter * CFG.shotNowW;
    const wantD = CFG.shotWant + st.chanceCreation * CFG.shotWantStep;
    const offWant = Math.max(0, gsh.d - wantD - CFG.shotBand) - Math.max(0, gsh.d - CFG.shotWant - CFG.shotBand);
    const waitCost = Math.max(0, spAhead - sp) * CFG.shotWaitW / (1 + press * CFG.shotWaitPress);
    shotApp = (CFG.shotWorth ?? 1) * appetite;
    let sc = sp * (CFG.shotWorth ?? 1) * appetite - (1 - sp) * lose * CFG.shotMissW - offWant * CFG.shotWantW - waitCost;
    // LONG SHOT (badge): with room, from outside the box he has a go.
    if (fxP.farW && gsh.d > 16) sc += fxP.farW * clamp((gsh.d - 16) / 6, 0, 1) * Math.max(0, 1 - shotSit);
    push({ k: "shot", p: sp, execD: shotD }, sc, 1, "shot");
  }
  // ---- PASS --------------------------------------------------------------------------------------
  const toLine = Math.abs(meGoalX(side) - p.x);
  // A WIDE SIDE CROSSES EARLY: from further out, the moment there is a man to find.
  const crossZone = toLine < CFG.crossFromX + Math.max(0, st.width || 0) * 3 + (fxP.crossDeep ?? 0) && Math.abs(p.y - ME_HALF_W) > CFG.crossFromY;
  const inHands = isGK && mp.held && mp.side === side && mp.idx === i;
  const passTech = meTech(a.pass);
  const kindTech = (t, kn) => kn === 1 ? t
    : clamp(1 - kn * (1 - t) - (kn - 1) * CFG.passNoiseDeg / CFG.passNoiseSkill, 0, 1);
  const loftAt = Math.min(CFG.loftD - (st.passingDir || 0) * CFG.loftDir, meGroundMaxD());
  // NOT A BALL FOR THEIR KEEPER (user, 11 October 2026: through balls "forward ones straight into the keeper"). A ball
  // into a runner's path is his only if he gets there before their keeper does: the keeper comes for it at the pace he
  // actually comes at (gkScramble), and a ball he reaches first, or with the runner, is a ball to him.
  const gkThem = meKeeper(s.players[meOther(side)]);
  const gkFirst = (ax, ay, tRun) => !!gkThem && meTimeToBallMs(gkThem, ax, ay, meSpeed(meAttrs(gkThem), gkThem.stamina) * CFG.gkScramble)
                                            < tRun * 1000 + CFG.gkFirstMs;
  const inBox = (x, y) => Math.abs(meGoalX(side) - x) < CFG.crossBoxX && Math.abs(y - ME_HALF_W) < CFG.crossBoxY;
  const ownHalf = (p.x - meGoalX(meOther(side))) * dir < PITCH_L / 2;
  let crossOn = false;
  if (crossZone && (st.width || 0) > 0)
    for (const q of ps) if (q && q !== p && !q.off && q.pos !== "GK"
        && Math.abs(meGoalX(side) - q.x) < CFG.crossBoxX + 9 && Math.abs(q.y - ME_HALF_W) < CFG.crossBoxY + 4) { crossOn = true; break; }
  const recycOut = ownHalf && !isGK && (M?.recyc?.[side] ?? 0) >= 1 + Math.round(mindPatience(st) * 6);
  // How deep he is in his own half, for the build-up and progression limits below.
  const myDepth = (p.x - meGoalX(meOther(side))) * dir;
  const longBuild = !!s.plan?.[side]?.longBuild && !isGK && myDepth < MT.longBuildTo && press < MT.longBuildPress;
  const fwdOnly = !!s.plan?.[side]?.fwdOnly && !isGK && myDepth >= MT.longBuildTo && myDepth < MT.fwdOnlyTo && press < MT.fwdOnlyPress;
  const minOk = s.plan?.[side]?.minOk || 0; const minCarry = s.plan?.[side]?.minCarry || 0;
  const breakNow = (st.possWon || 0) > 0 && mp.side === side && (mp.possT ?? 99) < MT.cntT && !isGK
    && (p.x - meGoalX(meOther(side))) * dir < PITCH_L / 2;
  const clearNow = !!s.plan?.[side]?.clearLines && !isGK && press > MT.clrPress
    && (p.x - meGoalX(meOther(side))) * dir < MT.clrDepth;
  // HOW SURE HE HAS TO BE (22 November 2026). See the floor in consider. By his reading of the game, which is his rating
  // (the user: "scale anything mental that EAFC scales by OVR by OVR"); a side told to play direct or to take risks
  // accepts a less certain ball, and one told to keep it asks for a surer one.
  const sure = clamp(MT.sureLo + (MT.sureHi - MT.sureLo) * mind - (st.passingDir || 0) * MT.sureDir - (st.creativity || 0) * MT.sureCre, 0.3, 0.9);
  const cntOn = M?.ph?.[side]?.ph === "counter" && M.ph[side].short && mp.side === side;
  const consider = (q, j, c) => {
    let aimX = c.ax, aimY = c.ay;
    // PLACEMENT (badges): his kind of ball lands on the side away from the receiver's marker.
    if (fxP.place && mePassBadge(p, c.k, Math.hypot(aimX - p.x, aimY - p.y), !!c.high) > 0) {
      let md = 4, mx = 0, my = 0;
      for (const o of s.players[meOther(side)]) {
        if (!o || o.off || o.pos === "GK") continue;
        const dd = Math.hypot(aimX - o.x, aimY - o.y);
        if (dd < md) { md = dd; mx = o.x; my = o.y; }
      }
      if (md < 4 && md > 0.05) { const k2 = fxP.place * (1 - md / 4) / md; aimX += (aimX - mx) * k2; aimY += (aimY - my) * k2; }
    }
    const dx = aimX - p.x, dy = aimY - p.y, d = Math.hypot(dx, dy) || 0.1;
    if (d > (c.kind === "punt" ? 65 : c.rel ? MT.relMaxD : 55)) return;
    // Nobody passes to a man standing next to him. Under three metres he keeps it, or the man moves.
    if (d < 3) return;
    // NEVER INTO HIS OWN GOAL MOUTH (22 November 2026). A ball is led into the path of the man it is for, and a defender
    // running back toward his own goal had it led to a metre off the line between the posts: traced, a keeper with the
    // ball in his hands twelve metres out rolled it there, the defender never reached it, and it ran in. A ball played
    // back toward his own line does not finish in front of the goal; the keeper, who is standing there, is the exception.
    if (q.pos !== "GK") {
      const og = meGoalX(meOther(side)), aimDep = (aimX - og) * dir;
      if (aimDep < MT.ownMouthD && aimDep < (p.x - og) * dir && Math.abs(aimY - ME_HALF_W) < MT.ownMouthW) return;
    }
    const slack = c.thru ? CFG.offsideGrace : 0.4;
    const seen = (q.x - off) * dir + tri(me, epi, 3000 + j, slow) * CFG.offBlind * (1 - mind);
    if (seen > slack && (q.x - p.x) * dir > 0 && (q.x - PITCH_L / 2) * dir > 0) return;
    const fwd = (aimX - p.x) * dir;
    // OUT OF PATIENCE. A side that has already recycled it as often as its style allows does not look
    // back or across again in its own half -- unless he is being closed down, when anybody plays the
    // safe one. A limit on what he considers, not a price on what it is worth.
    // THE PLAN'S LIMITS YIELD WHEN ITS OWN BALL IS NOT ON (22 November 2026). Each of the five below took a pass off his
    // menu outright, and for a side whose plan has several of them that left nothing: traced with the ball in midfield,
    // a man of a side that plays forward only had 2.4 team-mates he was allowed to pass to out of nine and a ball he
    // believed in one slice in four, where a possession side had 6.6 and five in six. With no forward ball on he ran
    // with it until his time was up and then hit the least bad thing left. A footballer told to play forward plays
    // forward when he can and keeps the ball when he cannot. So the pass is marked, not removed, and after the whole
    // menu is priced the marked ones go only if a ball the plan allows is there to be played (planOkP or better).
    let planOut = false;
    if (fwd < 2 && recycOut && press < 1.2) planOut = true;
    // LONG FROM THE BACK (plan.longBuild). A side that builds long does not pass it about in its own third: the
    // ball goes forward and far, to the front men or the channel, or it is carried out. Left to the arithmetic, a
    // Route One side played 152 passes a match at 83%, exactly what Balanced did. Pressed, he plays what he can.
    if (longBuild && (fwd < MT.longBuildFwd || d < MT.longBuildD)) planOut = true;
    // FORWARD (plan.fwdOnly). Through the middle a direct side plays it forward, never square or back to start
    // again: it takes the risk the ball goes, and pays in how often it keeps it.
    if (fwdOnly && fwd < MT.fwdOnlyMin) planOut = true;
    if (clearNow && fwd < MT.clrFwd) planOut = true;
    if (breakNow && fwd < MT.cntFwdMin && press < MT.cntPress) planOut = true;
    // ...and a wide side's crosser with somebody to find does not turn it back inside.
    if (fwd < -2 && crossOn && press < 1.2) return;
    // NEVER ACROSS YOUR OWN AREA IN THE AIR. A lofted ball played square across the face of your own box
    // is the one pass every coach forbids: if it is cut out, the man who cuts it out is through on goal.
    // Under pressure in his own third a footballer goes down the line, back to the keeper, or clears it.
    if (c.high && !isGK) {
      const og = meGoalX(meOther(side)), aimDep = (aimX - og) * dir, myDep = (p.x - og) * dir;
      if (aimDep < 32 && Math.abs(aimY - ME_HALF_W) < 22 && Math.abs(aimY - p.y) > 18 && aimDep - myDep < 10) return;
    }
    // NOT STRAIGHT BACK TO HIM. The man who has just given it to him gets it back only as a one-two (he is
    // running past his man), as a ball forward, or when there is no time to do anything else.
    if (j === p._gotFrom && mp.tick - (p._gotT ?? -99) < 10 && !((q._runT ?? 0) > 0) && fwd < 3 && press < 1.0) return;
    // NOR THE SWITCH STRAIGHT BACK. A switch is played to attack the space on that side; the man it finds
    // goes at it, he does not send it back across while the block is still shifting.
    if (c.k === "switch" && M?.lastSw && M.lastSw.side === side && mp.tick - M.lastSw.t < 14
        && Math.sign(aimY - ME_HALF_W) === M.lastSw.from && press < 1.0) return;
    const spq = meShotP(s, side, q, aimX, aimY) * (c.k === "cross" ? CFG.crossHeadK : 1)
      // FIND THE SHOOTER (CFG.lsFindK): his team-mates know the Long Shot man curls it in from out there, as he does
      // (curlP above), and read his chance on the edge of the box that much better.
      * (CFG.lsFindK && c.k !== "cross" && (Math.abs(meGoalX(side) - aimX) > CFG.gkBoxR || Math.abs(aimY - ME_HALF_W) > CFG.boxHalfW)
         ? 1 + (meBadgeFx(q).curlP ?? 0) * CFG.lsFindK * meLsFade(Math.hypot(meGoalX(side) - aimX, ME_HALF_W - aimY)) : 1);
    if (fwd < -CFG.noBackDist && (sp > CFG.noBackShot || runAtGoal) && spq <= sp) return;
    if (runAtGoal && fwd < CFG.sideAdvance) {
      const betterSight = spq > sp * CFG.sideBetter;
      const freer = mePressure(s, side, aimX, aimY) < press - CFG.sideFreer;
      if (!betterSight && !freer) return;
    }
    // NOT IN BEHIND FOR A MAN WHO HAS NO START ON HIS MARKER (22 November 2026). Traced over 113 balls in behind: with a
    // defender goal-side of the runner inside three metres as it was struck he was first to it 38% of the time, 61%
    // otherwise; already at pace 63%, slower 47%. A passer sees the difference. The ball in behind is for a man with
    // nobody goal-side of him that close, or one already running at thruStartV and more.
    if (c.thru && fwd > 4 && (q.x - PITCH_L / 2) * dir > -10) {
      const qf = ((q.vx || 0) / ME_DT) * dir;
      if (qf < MT.thruStartV) for (const o of s.players[meOther(side)]) {
        if (!o || o.off || o.pos === "GK") continue;
        if ((o.x - q.x) * dir > 0.2 && Math.hypot(o.x - q.x, o.y - q.y) < MT.thruMarkR) return;
      }
    }
    const blk = c.blk;
    const fxQ = meBadgeFx(q);
    const rPress = mePressure(s, side, aimX, aimY);
    let val0 = 0;
    // ...and a man about to hit it first time does not have to keep it: the men round him count for less (MT.squareRecv).
    const rp = (c.high && c.k !== "over" ? CFG.recvPressHigh : CFG.recvPress) * (spq >= MT.surePrize && d <= 18 ? MT.squareRecv : 1);
    const distK = CFG.passDistK * (1 - (c.thru && q._run === "behind" ? Math.min(1, meOppDist(s, side, aimX, aimY) / CFG.roomFull) * CFG.escDistRelief : 0));
    const xD = exD(dx, dy);
    const tech = kindTech(passTech + mePassBadge(p, c.k, d, !!c.high), c.high ? (CFG.kindNoise[c.kind] ?? 1) : 1) * Math.max(0, 1 - xD * CFG.execSkillLoss);
    const okBase = (CFG.passBase - d * distK) * Math.exp(-blk * CFG.laneK) * (CFG.passSkillLo + tech * CFG.passSkillW)
           * (1 / (1 + press * 0.20 * (1 - (fxP.calm ?? 0)))) * (1 / (1 + rPress * rp * (1 - (fxQ.recvPress ?? 0))))
           * (CFG.rcvPosLo + meTech(meAttrs(q).position) * CFG.rcvPosW);
    const loft = c.high ? { T: c.tb, z1: c.zEnd ?? CFG.ballR } : null;
    const risk = mePassRisk(s, side, p.x, p.y, aimX, aimY, c.high ? d / c.tb : 0, c.high, c.va, loft) * (c.high ? CFG.riskHigh : 1);
    // HE DOES NOT PLAY IT INTO A MAN (user, 2 December 2026: "Some (elite) players are passing the ball into OBVIOUS
    // interceptions"). The belief above barely moved for a ball a defender reached first (a certain cut-out still read
    // half a chance), and for the best readers the "on" rules then played it at once. A ball an opponent he can see gets
    // his leg to before it arrives (mePassCut) is not on his menu; how close a race he will still try is his reading of
    // the game: the best refuse even a dead heat, the least aware try one a defender wins by cutVetoHi. Closed down, out
    // of time, or crossing into the box, he plays what he can. Set by reasoning, not measured.
    if (!noCarry && press < MT.surePress && c.k !== "cross"
        && mePassCut(s, side, p.x, p.y, aimX, aimY, c.high ? d / c.tb : 0, c.high, c.va, loft) > MT.cutVetoLo + (MT.cutVetoHi - MT.cutVetoLo) * (1 - aw)) return;
    const okRisk = 1 - risk * CFG.riskW;
    const tBall = c.tb * 1000;
    const late = meTimeToBallMs(q, aimX, aimY, meSpeed(meAttrs(q), q.stamina), CFG.rcvLag) - tBall;
    const okLate = late > CFG.rcvLateMs ? 1 - Math.min(1, (late - CFG.rcvLateMs) / CFG.riskSpanMs) * CFG.riskW : 1;
    if (isGK) val0 += (d > CFG.gkLongD ? 1 : -1) * (st.gkDist || 0) * CFG.gkDistW;
    let ok = 1 / (1 + Math.exp(-(CFG.passCal0 + CFG.passCalB * Math.log(Math.max(0.01, okBase))
                                 + CFG.passCalR * Math.log(Math.max(0.01, okRisk))
                                 + CFG.passCalL * Math.log(Math.max(0.01, okLate)) + (c.high ? CFG.passCalH : 0))));
    if (c.k === "throw") ok *= CFG.gkThrowOk + (fxP.gkThrow ?? 0);   // QUICK RELEASE (badge): a surer throw
    else if (isGK && !c.high && d < CFG.gkRollD) ok *= CFG.gkRollOk;
    ok *= 1 - blockRisk(s, side, p.x, p.y, aimX, aimY, c.high) * MT.blockK;
    // A BALL INTO A RUN ARRIVES LESS OFTEN THAN HE THINKS (MT.thruBelief). The belief is one fit over every kind of pass, and
    // for a ball along the ground into a man's path it reads high: traced on this build among the best national sides,
    // 475 of them believed at 0.82 and kept at 0.59, where balls to feet believed at 0.82 were kept at 0.81. Until the
    // belief is refitted by kind, he is told the difference, so the floor below and the price both see the real ball.
    if (c.thru && !c.high) ok *= MT.thruBelief;
    ok = clamp(ok, CFG.passFloor, 0.985);
    // A team-mate he last saw a while ago is a guess: the ball goes to where he thinks the man is.
    if ((q._age ?? 0) > 1.0) ok *= Math.max(0.55, 1 - ((q._age ?? 0) - 1.0) * 0.08);
    // HE PLAYS WHAT HE IS SURE OF (user, 22 November 2026: "unnecessary passes", "passes that don't account for pressing
    // opponents at all", "like watching lobotomized people"). Every ball was a bet weighed on its return, and the sums
    // pay for ground gained and charge little for a ball lost far from his own goal: traced among the eight best national
    // sides, half of all passes played were ones the passer himself gave under seven chances in ten, and a third were
    // long balls, switches and crosses an opponent reached first more often than not. A footballer of that level does
    // not play a ball he does not expect to arrive. Below `sure` a pass is not on his menu, unless it is the ball that
    // makes a chance (to a man who can shoot, in behind their line, a cross to a man in the box, and then at sureMin or
    // better), the ball his side's plan asks for (long from the back, clear the lines, the break), or he is being closed
    // down, when anybody plays what he can. With nothing sure on he keeps it and looks again. A limit on what he
    // considers, not a price on what it is worth. Lifted when his time on the ball is finally up (noCarry).
    let prize = false, ex = "";
    if (!isGK && !noCarry && press < MT.surePress && ok < sure) {
      const behind = c.thru && meCoverGoalSide(s, side, aimX) <= 1;
      // (A long ball or a switch at a man near their box is not that ball: he has to bring it down with a man on him.)
      prize = (spq >= MT.surePrize && !c.high) || behind || c.k === "cross";
      const planned = !planOut && ((longBuild && c.high) || clearNow || breakNow || (cntOn && fwd >= MT.cntGo && ok >= MT.cntGoOk));
      if (!((planned || prize) && ok >= MT.sureMin)) return;
      ex = planned ? (longBuild && c.high ? "longBuild" : clearNow ? "clear" : breakNow ? "break" : "counter") : behind ? "behind" : c.k === "cross" ? "cross" : "shot";
      prize = true;
    }
    // CLEAR YOUR LINES (plan.clearLines). A side that builds long does not play short or across in its own
    // third with a man on it: it gets the ball forward, to somebody or into the channel, or out. Traced, a deep
    // side lost a fifth of the balls it won in its own third again within seconds, before anybody could run.
    // THE FIRST BALL GOES FORWARD. A side set up to break (possWon > 0) that has just won it does not play
    // back or across to the man beside him: from its own half the first ball goes forward, to the man left up
    // or into the space behind them. Traced against a pressing side, its breaks from its own third went
    // short to feet half the time and a quarter of them were lost where they were won.
    // KEEP IT (plan.minOk). A side that plays for control does not play a forward ball it is not sure of
    // short of the last third: it goes back or across and asks again. A limit on what he considers, not a
    // price on what it is worth -- it buys the ball and pays in ground. Being closed down, anybody plays it.
    if (minOk && fwd > 2 && ok < minOk && press < 1.0 && (aimX - meGoalX(meOther(side))) * dir < MT.keepUpTo) return;
    let val = meVal(side, aimX, aimY) + CFG.keep + (fwd <= 0 ? CFG.keepBuild * shut : 0) + val0;
    val += fwd * CFG.fwdPull;
    const want = CFG.passWant + st.passingDir * CFG.passWantStep + (fxP.passLen ?? 0);
    const breaking = mp.side === side && (mp.possT ?? 99) < CFG.transT && (st.possWon || 0) > 0;
    if (!breaking && meCoverGoalSide(s, side, aimX) > 0)
      val -= Math.max(0, Math.abs(d - want) - CFG.passBand) * CFG.passWantW;
    const edgeUse = clamp((Math.min(aimY, PITCH_W - aimY) - CFG.edgeMin) / CFG.edgeFull, 0, 1);
    const roomRaw = Math.min(1, meOppDist(s, side, aimX, aimY) / CFG.roomFull);
    const room = roomRaw * (CFG.edgeLo + (1 - CFG.edgeLo) * edgeUse);
    val += room * Math.max(0, fwd) * CFG.roomFwd;
    // The second brain's sides hold their width, so the far side is usually there to be found; the room a
    // switch finds is worth less to it than the first brain paid (MT.switchW, not CFG.switchW).
    if (c.k === "switch") val += roomRaw * MT.switchW + (fxP.switchW ?? 0);
    // His habits, and the ones his team-mates play to (badges): the cross, the man on a run, the target in the air.
    if (fxP.crossW && c.k === "cross") val += fxP.crossW;
    if (fxP.shortW && c.k === "feet" && d <= 18) val += fxP.shortW;
    if (fxQ.wantIt && rPress > 0.6) val += fxQ.wantIt;
    if (fxP.runnerW && (q._runT ?? 0) > 0) val += fxP.runnerW;
    if (fxQ.aimAir && c.k === "cross") val += fxQ.aimAir;
    if (fxQ.aimLong && c.high && c.k !== "cross") val += fxQ.aimLong;
    // THE BALL TO THE MAN WHO SCORES (user, 22 November 2026: "a very big lack of passing when there's actual good
    // chances"). His own shot is worth its chance times an appetite of up to seven and a half (shotSight, shotNowW), and
    // the pass to a team-mate with a far better one was worth 0.45 of the difference: traced, a man with one chance in a
    // hundred and a team-mate free on one in three found him once in nineteen and shot himself in nine. The better
    // chance is now worth to him what a chance of his own is (MT.squareK of it), never less than before.
    val += Math.max(0, spq - sp) * Math.max(CFG.passShotW, shotApp * MT.squareK * Math.max(0, 1 + (fxP.square ?? 0)));   // SQUARES IT (badge), GREEDY (a flaw)
    if (c.thru && q._run === "behind") {
      const _gs = meCoverGoalSide(s, side, aimX);
      val += Math.max(0, 1 - _gs / 2) * CFG.escThruW;
    }
    if (q.pos !== "GK") val += Math.max(0, meMind(q) - mind) * CFG.passRecvW;
    if (q._pmk && q !== p) val += q._pmk * CFG.pmkRecvW;
    if (q._role && q !== p) val += q._role * CFG.roleRecvW;
    const seeHard = Math.min(1, (c.thru ? CFG.visThru : 0) + blk * CFG.visLane + Math.max(0, d - CFG.visD0) / CFG.visDSpan);
    val -= CFG.visMiss * seeHard * (1 - mind);
    const _pat = s.plan?.[side] ? s.plan[side].zones : ME_PAT_MAP[s.styles?.[side]];
    if (_pat) {
      const _gx = meGoalX(side);
      const _w = _pat.get(meZone(Math.abs(_gx - p.x), p.y) * 9 + meZone(Math.abs(_gx - aimX), aimY));
      if (_w) val += _w * CFG.patW;
    }
    // THE DRILLED BALL. A side running one of its moves (mind/team.ts, mindPatterns) has rehearsed this
    // pass; the man on the ball looks for it first, as much as the side is drilled and he can see it.
    const pat = M?.pat?.[side];
    if (pat && ((pat.j === j && pat.kinds.includes(c.k)) || (pat.k === "thirdman2" && pat.back === j && c.k === "feet")))
      val += MT.patW * (0.4 + 0.6 * (M.drill?.[side] ?? 0.4)) * (0.5 + 0.5 * aw);
    const giveUp = Math.max(0, here - meVal(side, aimX, aimY)) * CFG.surrender;
    const sc = ok * (val - giveUp) - (1 - ok) * CFG.loss * riskM * (0.35 + meDanger(meOther(side), aimX, aimY))
             + (q.pos === "GK" ? -0.020 : 0);
    // THE THOUGHT IT TAKES (mindReady): how hard this pass is to find, by how aware he is, less the pressure on him.
    const drilled = !!pat && ((pat.j === j && pat.kinds.includes(c.k)) || (pat.k === "thirdman2" && pat.back === j && c.k === "feet"));
    // His habits (badges): VISION sees the hard one sooner, SHOULDER CHECK already knows who is behind him, PASS AND MOVE
    // needs no thought for the short ball to feet once he is closed down, and a man who DWELLS ON IT is not hurried by
    // being closed down at all. (Measured, cloud run 45055086971: a ball let go sooner with nobody on him is a worse
    // ball, so the quick ones act under pressure only.)
    const search = clamp(MT.thinkEasy + MT.thinkSee * seeHard * (1 - (fxP.see ?? 0)) + MT.thinkDoubt * (1 - ok) + (c.high ? MT.thinkHigh : 0)
                         + ((q._age ?? 0) > MT.ftSeen ? MT.thinkFind * (1 - (fxP.find ?? 0)) : 0) - (drilled ? MT.thinkDrill : 0), MT.thinkEasy, 1);
    const need = isGK ? 0 : Math.max(MT.thinkMin, (MT.thinkLo + (MT.thinkHi - MT.thinkLo) * (1 - aw)) * search * (1 + (fxP.slow ?? 0))
                                                  * (fxP.quick && c.k === "feet" && !c.high && d <= 20 ? 1 - fxP.quick * clamp(press, 0, 1) : 1)
                                                  - Math.max(0, press) * MT.thinkPress * Math.max(0, 1 - (fxP.noHurry ?? 0)));
    push({ k: "pass", j, p: ok, ax: aimX, ay: aimY, high: c.high, thru: !!c.thru, pk: c.k, kind: c.kind, zEnd: c.zEnd,
           va: c.va, execD: xD, rel: !!c.rel, prize, ex, planOut, c: [okBase, okRisk, okLate, d, blk, press, rPress], _q: q,
           need, known: q._known ?? 0, mk: MT.memK + (fxP.memK ?? 0) },
         sc, 100 + j * 16 + (KIND_K[c.k] || 0), "pass");
  };
  for (let j = 0; j < ps.length; j++) {
    if (j === i) continue;
    const q = ps[j];
    if (!q || q.off) continue;
    const qvx = (q.vx || 0) / ME_DT, qvy = (q.vy || 0) / ME_DT, qsp = Math.hypot(qvx, qvy);
    const qTop = meSpeed(meAttrs(q), q.stamina);
    {
      // Led across the line of the pass by all of his run, along it by part (pass.ts meLeadFeet).
      let [fx, fy] = meLeadFeet(p.x, p.y, q.x, q.y, qvx, qvy);
      // HE IS GOING SOMEWHERE, AND STOPS THERE (22 November 2026). The lead takes him to keep running as he is for the
      // whole of the ball's flight, and a man coming to show for it (mind/team.ts mindShow) or settling into his place
      // is about to stop: traced, balls led six metres and more were kept three times in four where shorter leads were
      // kept nineteen in twenty, and two in five of the sure balls nobody touched were for a man running to a spot. A
      // team-mate knows where he is going. The lead ends at the place he is making for.
      if (qsp > CFG.feetMoveV && q._tx != null && !((q._runT ?? 0) > 0)) {
        const rx = q._tx - q.x, ry = q._ty - q.y, rem = Math.hypot(rx, ry), lx0 = fx - q.x, ly0 = fy - q.y, ld = Math.hypot(lx0, ly0);
        if (ld > rem && rem < 12 && (lx0 * rx + ly0 * ry) > 0.6 * ld * rem) { fx = q._tx; fy = q._ty; }
      }
      const fd = Math.hypot(fx - p.x, fy - p.y);
      // A BALL IN THE AIR TO HIM IS LED FOR ITS OWN FLIGHT. The lead above is the ground ball's, and a lofted one takes twice
      // as long to get there: traced in Askurias v Nichirin (16 October 2026), a long ball to a man running was led 4.5 m
      // where his run over its flight was 9 to 13, a quarter of them came down behind him and a third were kept. Where he
      // and it meet if he keeps running as he is; no meeting, the ground ball's point.
      const inAir = (kd) => { const o = qsp > CFG.feetMoveV ? meMeetLoft(p.x, p.y, q.x, q.y, qvx, qvy, qvx / qsp, qvy / qsp, qsp, kd, 0) : null;
        return o ? [o.ax, o.ay, o.d] : [fx, fy, fd]; };
      if (inHands) {
        if (fd <= CFG.gkThrowMax && meOppDist(s, side, fx, fy) < CFG.gkFreeR) { /* marked */ }
        else if (fd <= CFG.gkRollMax)
          consider(q, j, { ax: fx, ay: fy, k: "feet", high: false, tb: meGroundT(fd, fd), blk: meLaneBlock(s, side, p.x, p.y, fx, fy) });
        else {
          const kd = fd <= CFG.gkThrowMax ? "throw" : "punt", [lx, ly, ld] = inAir(kd);
          const sh = kd === "throw" ? Math.min(CFG.gkThrowShort, ld * 0.2) / Math.max(0.1, ld) : 0;
          consider(q, j, { ax: lx - (lx - p.x) * sh, ay: ly - (ly - p.y) * sh, k: kd === "throw" ? "throw" : "long", high: true, kind: kd,
                           zEnd: undefined, tb: meLoftT(ld, kd), blk: meLaneBlock(s, side, p.x, p.y, lx, ly, true) });
        }
      } else {
        const blkG = meLaneBlock(s, side, p.x, p.y, fx, fy);
        let high = fd > loftAt, blk = blkG;
        if (high) blk = meLaneBlock(s, side, p.x, p.y, fx, fy, true);
        else if (fd > 10) {
          const blkH = meLaneBlock(s, side, p.x, p.y, fx, fy, true);
          if (blkH * CFG.laneK + CFG.loftBar < blkG * CFG.laneK) { blk = blkH; high = true; }
        }
        if (isGK && fd <= CFG.gkThrowMax && meOppDist(s, side, fx, fy) < CFG.gkFreeR) { /* marked */ }
        else if (!high) consider(q, j, { ax: fx, ay: fy, k: "feet", high: false, tb: meGroundT(fd, fd), blk });
        else {
          const lat = Math.abs(fy - p.y);
          const sw = lat > CFG.switchLat && fd > CFG.switchD && lat > Math.abs(fx - p.x);
          const kd = sw ? "driven" : "loft", [lx, ly, ld] = inAir(kd);
          consider(q, j, { ax: lx, ay: ly, k: sw ? "switch" : "long", high: true, kind: kd, zEnd: sw ? 0.25 : undefined, tb: meLoftT(ld, kd),
                           blk: lx === fx && ly === fy ? blk : meLaneBlock(s, side, p.x, p.y, lx, ly, true) });
        }
      }
    }
    if (inHands) continue;
    {
      const rk = (q._runT ?? 0) > 0 ? q._run : null;
      let ux = 0, uy = 0, vd = 0, committed = false;
      if (rk === "behind" || rk === "wall" || rk === "overlap" || rk === "third") {
        const rx = q._rx - q.x, ry = q._ry - q.y, rl = Math.hypot(rx, ry);
        if (rl > 0.5) { ux = rx / rl; uy = ry / rl; vd = qTop; committed = true; }
      }
      if (!committed && qsp > CFG.thruMoveV && qvx * dir > -0.3) {
        ux = qvx / qsp; uy = qvy / qsp; vd = Math.max(qsp, qTop * CFG.spaceVd);
      }
      if (vd > 0) {
        const g = meMeetGround(p.x, p.y, q.x, q.y, qvx, qvy, ux, uy, vd);
        const gOk = !!g && g.d <= CFG.groundMaxD;
        const gBlk = gOk ? meLaneBlock(s, side, p.x, p.y, g.ax, g.ay) : Infinity;
        if (gOk && !gkFirst(g.ax, g.ay, g.t)) consider(q, j, { ax: g.ax, ay: g.ay, k: committed ? "through" : "space", high: false, va: g.va, tb: g.t, thru: true, blk: gBlk });
        if (committed && (rk === "behind" || rk === "wall")) {
          const o = meMeetLoft(p.x, p.y, q.x, q.y, qvx, qvy, ux, uy, vd, "over", CFG.overLand);
          if (o && o.d >= CFG.overMinD && !gkFirst(o.ax, o.ay, o.t)) {
            const oBlk = meLaneBlock(s, side, p.x, p.y, o.ax, o.ay, true);
            if (!gOk || o.d > loftAt || oBlk * CFG.laneK + CFG.loftBar < gBlk * CFG.laneK)
              consider(q, j, { ax: o.ax, ay: o.ay, k: "over", high: true, kind: "over", tb: meLoftT(o.d, "over"), thru: true, blk: oBlk });
          }
        }
      }
    }
    // THE BALL IN BEHIND, for a man standing on the shoulder of their last defender with grass behind it. He
    // is a target before he has moved, and goes the moment it is struck (mindOnPass). Only a man already
    // running was ever offered the ball over the top, and nobody runs while the man on the ball is being
    // pressed -- so a pressed side never went over a high line and pressing high cost nothing: against a
    // last line 31 m off its own goal, 11% of long balls went in behind it, 4% to a man running.
    // ...AND ALONG THE GROUND (22 November 2026, the user: "through balls barely work... Once through balls are fixed
    // we'll be golden"). The ball slid in behind was only ever offered to a man already on a run, and a run in behind
    // cannot wait: traced among the best national sides, fifty runs a match were made for a team-mate on the ball and
    // the ball into the run was never on his menu for seven in ten of them -- the runner had gone a slice or two before
    // the passer could play it and was offside, more than half of them, or had gone for a passer forty metres away.
    // Eight balls in behind a match were played and the runner was first to half. The pass now starts the run, as the
    // ball over the top's does: a man on the shoulder of their last line, onside, is offered the ball along the ground
    // into the grass behind it, solved for him sprinting from the moment it is struck, and goes as it is (mindOnPass).
    if (!((q._runT ?? 0) > 0) && (q._role2?.run?.behind ?? 0) >= MT.relRun * 0.6 && q.pos !== "GK") {
      const onLine = (q.x - off) * dir, room = (meGoalX(side) - off) * dir;
      if (onLine > -MT.relShoulder && onLine < 0.5 && room > MT.relGroundRoom) {
        const tx = meGoalX(side) - dir * 6, ty = ME_HALF_W + (q.y - ME_HALF_W) * 0.6;
        const tl = Math.hypot(tx - q.x, ty - q.y) || 1;
        const g2 = meMeetGround(p.x, p.y, q.x, q.y, qvx, qvy, (tx - q.x) / tl, (ty - q.y) / tl, qTop);
        if (g2 && g2.d <= MT.relGroundD && (g2.ax - off) * dir > 1 && !gkFirst(g2.ax, g2.ay, g2.t))
          consider(q, j, { ax: g2.ax, ay: g2.ay, k: "through", high: false, va: g2.va, tb: g2.t, thru: true, rel: true,
                           blk: meLaneBlock(s, side, p.x, p.y, g2.ax, g2.ay) });
      }
    }
    if (!((q._runT ?? 0) > 0) && (q._role2?.run?.behind ?? 0) >= MT.relRun && q.pos !== "GK") {
      const onLine = (q.x - off) * dir, room = (meGoalX(side) - off) * dir;
      if (onLine > -MT.relShoulder && onLine < 0.5 && room > MT.relRoom) {
        const tx = meGoalX(side) - dir * 6, ty = ME_HALF_W + (q.y - ME_HALF_W) * 0.6;
        const tl = Math.hypot(tx - q.x, ty - q.y) || 1;
        const o = meMeetLoft(p.x, p.y, q.x, q.y, qvx, qvy, (tx - q.x) / tl, (ty - q.y) / tl, qTop, "over", CFG.overLand);
        if (o && o.d >= CFG.overMinD && (o.ax - off) * dir > 1 && !gkFirst(o.ax, o.ay, o.t))
          consider(q, j, { ax: o.ax, ay: o.ay, k: "over", high: true, kind: "over", tb: meLoftT(o.d, "over"), thru: true, rel: true,
                           blk: meLaneBlock(s, side, p.x, p.y, o.ax, o.ay, true) });
      }
    }
    // A CROSS IS FOR A MAN WHO WILL BE IN THE BOX, not one who already is: with their line on the edge of
    // the area, the men attacking it are standing on that line until the ball comes, and they meet it inside
    // (the meeting point below has to be in the box).
    const nearBox = Math.abs(meGoalX(side) - q.x) < CFG.crossBoxX + 9 && Math.abs(q.y - ME_HALF_W) < CFG.crossBoxY + 4;
    if (crossZone && nearBox) {
      // ...AND IT IS PUT WHERE HE CAN ATTACK IT, in front of goal (user, 22 November 2026: headers "never pose a threat,
      // and are so rare"). A man standing on their line was led at six-tenths of his pace, and a man already moving
      // along whatever line he happened to be on, so the ball came down where he stood: traced, three crosses in four
      // were met twelve metres or more from goal, where nobody heads at goal and he brings it down instead, and a side
      // headed 0.4 of its six crosses a match at goal. Every man it could be for is now led toward the front of the
      // six-yard box at crossLead of his pace -- a run he makes as the ball is struck -- unless he is already running
      // at goal faster than that. Not into the keeper's hands: a ball he gets to first is not on.
      let ux, uy, vd;
      // He keeps part of his own lane (crossAimY), so the near-post man and the far-post man are not sent to one spot,
      // and the ball never goes beyond the place he is running to: with time to spare he is there waiting for it.
      const gx6 = meGoalX(side) - dir * MT.crossAimD, gy6 = ME_HALF_W + (q.y - ME_HALF_W) * MT.crossAimY;
      const tl = Math.hypot(gx6 - q.x, gy6 - q.y) || 1, gux = (gx6 - q.x) / tl, guy = (gy6 - q.y) / tl;
      if (qsp > 1.5 && (qvx * gux + qvy * guy) / qsp > MT.crossRunCos && qsp > qTop * MT.crossLead) { ux = qvx / qsp; uy = qvy / qsp; vd = qsp; }
      else { ux = gux; uy = guy; vd = qTop * MT.crossLead; }
      let o = meMeetLoft(p.x, p.y, q.x, q.y, qvx, qvy, ux, uy, vd, "cross", 0);
      if (o && Math.hypot(o.ax - q.x, o.ay - q.y) > tl) { const d6 = Math.hypot(gx6 - p.x, gy6 - p.y); o = { ax: gx6, ay: gy6, d: d6, t: meLoftT(d6, "cross") }; }
      // ...AND ONLY WHERE IT CAN BE HEADED AT GOAL (crossMeetD, crossMeetY). "In the box" was nineteen metres deep, so the
      // early ball from twenty metres out went to a man arriving at the edge of the area before anybody was in it:
      // traced, 1.6 attackers in the area when a cross came down, the ball aimed thirteen metres off the goal line.
      // That ball is still there as a pass. A cross waits for the box to fill and goes in front of goal.
      if (o && Math.abs(meGoalX(side) - o.ax) < MT.crossMeetD && Math.abs(o.ay - ME_HALF_W) < MT.crossMeetY && !gkFirst(o.ax, o.ay, o.t))
        consider(q, j, { ax: o.ax, ay: o.ay, k: "cross", high: true, kind: "cross", zEnd: CFG.crossZ,
                         tb: meLoftT(o.d, "cross"), blk: meLaneBlock(s, side, p.x, p.y, o.ax, o.ay, true) });
    }
  }
  // VISION (badge): with time, space and several good balls on, he reads it far better -- his misjudgement shrinks
  // and he sees further ahead.
  let vis = 0;
  if (fxP.read) {
    let good = 0;
    for (const o of opts) if (o.k === "pass" && o.p > 0.7) good++;
    vis = fxP.read * clamp(1 - press, 0, 1) * Math.min(1, good / 4);
  }
  // ---- TWO MOVES AHEAD ----------------------------------------------------------------------------
  // For his best few passes, what the receiver can do next from where he takes it: shoot, or play the
  // man beyond. Paid only in proportion to how much this man sees, and only for the gain over the
  // receiver's own spot, so it re-ranks passes and never invents one.
  const lk = MT.lookK * aw * aw * (1 + vis * (fxP.readLook ?? 1));
  if (lk > 0.01) {
    const passes = opts.filter(o => o.k === "pass").sort((x, y) => y.sc - x.sc).slice(0, MT.lookTop);
    for (const o of passes) {
      const q = o._q, qx = o.ax, qy = o.ay;
      let nextV = 0;
      for (let k = 0; k < ps.length; k++) {
        const t = ps[k];
        if (k === i || k === o.j || !t || t.off || t.pos === "GK") continue;
        const dd = Math.hypot(t.x - qx, t.y - qy);
        if (dd < 5 || dd > 30) continue;
        if ((t.x - qx) * dir < 2) continue;                               // only the ball forward
        if ((t.x - off) * dir > 0.5 && (t._runT ?? 0) <= 0) continue;     // and not to a man standing offside
        const okN = clamp(0.95 - dd * 0.012, 0.3, 0.9) * Math.exp(-meLaneBlock(s, side, qx, qy, t.x, t.y) * CFG.laneK);
        const vN = (meVal(side, t.x, t.y) + Math.min(1, meOppDist(s, side, t.x, t.y) / CFG.roomFull) * 0.02) * okN;
        if (vN > nextV) nextV = vN;
      }
      const gain = Math.max(0, nextV - meVal(side, qx, qy));
      const add = lk * gain * o.p;
      o.sc += add; o.sc0 += add; o.look = add;
    }
  }
  // ---- CARRY -------------------------------------------------------------------------------------
  // On several headings now, each priced where it goes, and the chosen heading is his dribble.
  const thruMe = runAtGoal;
  const atk = dir > 0 ? 0 : Math.PI;
  const K = MT.carryDirs;
  for (let h = 0; h < K + 1; h++) {
    let ang;
    if (h < K) ang = atk + (h - (K - 1) / 2) * (Math.PI / (K - 1));            // -90 .. +90 degrees
    else if (p._drbA != null) ang = p._drbA; else continue;                    // and the way he is already going
    const cdx = p.x + Math.cos(ang) * CFG.carryAdv, cdy = p.y + Math.sin(ang) * CFG.carryAdv;
    if (cdx < 1 || cdx > PITCH_L - 1 || cdy < 1.5 || cdy > PITCH_W - 1.5) continue;
    const carryPress = Math.max(press, mePressure(s, side, cdx, cdy) * CFG.carryAhead);
    // A MAN IN HIS PATH IS A DUEL, and he knows roughly how his duels go: a dribbler backs himself against
    // a slow full-back, a centre-half does not take on a winger.
    let duel = 0;
    for (const q of s.players[meOther(side)]) {
      if (!q || q.off || q.pos === "GK") continue;
      const qx = q.x - p.x, qy = q.y - p.y, qd = Math.hypot(qx, qy);
      if (qd > 4.5 || qd < 0.1 || (qx * Math.cos(ang) + qy * Math.sin(ang)) / qd < 0.6) continue;
      duel = Math.min(duel === 0 ? 9 : duel, dribSkill(p) - tackSkill(q));
    }
    if (duel === 9) duel = 0;
    const drb = Math.max(CFG.carryFloor, Math.min(0.97, (1 - (0.05 + carryPress * CFG.carryRisk) * (1.7 - a.pace / 99 * 0.7))
                                                       * (1 + clamp(duel * 0.4, -0.3, 0.3))))
              * Math.pow(CFG.dwellDrop, Math.max(0, dwell || 0));
    const spH = meShotP(s, side, p, cdx, cdy) / (1 + press * CFG.carryDelay)
              * Math.min(1, meOppDist(s, side, cdx, cdy) / (CFG.carryAdv * CFG.carryReach));
    const spGain = Math.max(0, spH - sp);
    const fwdC = (cdx - p.x) * dir;
    const roomC = Math.min(1, meOppDist(s, side, cdx, cdy) / CFG.roomFull);
    const dsc = drb * (meValHere(s, side, cdx, cdy) + CFG.keep * 0.72 + spGain * CFG.carryShotW
                       + roomC * Math.max(0, fwdC) * CFG.roomFwd * CFG.carryRoomW)
              - (1 - drb) * CFG.loss * riskM * (0.35 + meDanger(meOther(side), cdx, cdy));
    let jd = dsc + (thruMe ? CFG.carryThruW * drb * Math.max(0, fwdC / CFG.carryAdv)
                             : CFG.carryInstrW * obey * (st.dribbling || 0) + (role.carry || 0) * 0.004);
    // QUICK STEP (badge): any grass in front of him, he is away into it.
    if (fxP.dash) jd += fxP.dash * drb * Math.max(0, fwdC / CFG.carryAdv) * roomC;
    // ...and a side playing for control does not run it into a man it is not sure of beating (plan.minCarry),
    // short of the last third: it gives it to somebody instead. The same limit as minOk, for the carry.
    if (minCarry && drb < minCarry && carryPress > 0.4 && (cdx - meGoalX(meOther(side))) * dir < MT.keepUpTo) continue;
    // KEEP IT SIMPLE (dribbling < 0): he does not run it into a man unless that is his job. Into open grass he
    // still goes -- the old rule took the carry off him altogether after three slices, and at -0.57 xG a match it
    // was the most expensive thing on the sheet: half of all box entries are carries.
    if ((st.dribbling || 0) < 0 && carryPress > MT.simplePress && (role.carry || 0) < 0.3) continue;
    if (clearNow) continue;
    if (!noCarry) push({ k: "carry", p: drb, ang }, jd, 50 + h, "carry");
  }
  // ---- CLEAR -------------------------------------------------------------------------------------
  const ownGoal = meGoalX(meOther(side)), ownDepth = (p.x - ownGoal) * dir;
  if (isGK && ownDepth > CFG.gkSafeOut) {
    let cx = clamp(p.x + dir * 40, 2, PITCH_L - 2), cy = ME_HALF_W, cw = -Infinity;
    for (const q of ps) {
      if (q === p || q.off) continue;
      const up = (q.x - p.x) * dir;
      if (up < 8) continue;
      const w = up - mePressure(s, side, q.x, q.y) * 12;
      if (w > cw) { cw = w; cx = q.x; cy = q.y; }
    }
    const bx1 = cx - p.x, by1 = cy - p.y, bl1 = Math.hypot(bx1, by1) || 1;
    const want1 = Math.max(CFG.clearMinD, bl1 + CFG.clearPast);
    cx = clamp(p.x + bx1 / bl1 * want1, 2, PITCH_L - 2);
    cy = clamp(p.y + by1 / bl1 * want1, 2, PITCH_W - 2);
    return { k: "clear", p: 0.5, cx, cy, sc: 9, key: 2, alts: [] };
  }
  if (ownDepth < CFG.clearPanic || (ownDepth < CFG.clearDepth && press > CFG.clearPress)) {
    let cx = clamp(p.x + dir * 40, 2, PITCH_L - 2), cy = ME_HALF_W, cw = -Infinity;
    for (const q of ps) {
      if (q === p || q.pos === "GK" || q.off) continue;
      const up = (q.x - p.x) * dir;
      if (up < CFG.clearMinUp) continue;
      const w = up - mePressure(s, side, q.x, q.y) * 9 - Math.abs(q.y - p.y) * 0.25;
      if (w > cw) { cw = w; cx = q.x; cy = q.y; }
    }
    const bx0 = cx - p.x, by0 = cy - p.y, bl0 = Math.hypot(bx0, by0) || 1;
    const want0 = Math.max(CFG.clearMinD, bl0 + CFG.clearPast + press * CFG.clearOver);
    cx = clamp(p.x + bx0 / bl0 * want0, 2, PITCH_L - 2);
    cy = clamp(p.y + by0 / bl0 * want0, 2, PITCH_W - 2);
    const ok2 = CFG.clearOk;
    const relief = Math.max(0, meDanger(meOther(side), p.x, p.y) - meDanger(meOther(side), cx, cy)) * CFG.clearRelief;
    const urgency = Math.min(1, press / CFG.clearPress);
    const sc = ok2 * (meVal(side, cx, cy) + CFG.keep * 0.40) + relief * (0.2 + 0.8 * urgency)
             - (1 - ok2) * CFG.loss * riskM * (0.35 + meDanger(meOther(side), cx, cy));
    push({ k: "clear", p: ok2, cx, cy }, sc + (thruMe ? 0 : styleW * (st.approachPlay || 0) * CFG.apClearW) - (fxP.noPanic ?? 0), 2, "clear");
  }
  if (ownDepth < CFG.touchDepth && press > CFG.touchPress) {
    const sc = meDanger(meOther(side), p.x, p.y) * CFG.clearRelief * (0.2 + 0.8 * Math.min(1, press / CFG.touchPress))
             - CFG.loss * riskM * CFG.touchDiscount;
    push({ k: "touch", p: 1 }, sc - (fxP.noPanic ?? 0), 3, "clear");
  }
  // ---- THE PLAN'S LIMITS, WHERE ITS OWN BALL IS ON (see planOut in consider) ----
  if (opts.some(o => o.planOut)) {
    const has = opts.some(o => o.k === "pass" && !o.planOut && o.p >= MT.planOkP);
    if (has) for (let n = opts.length - 1; n >= 0; n--) if (opts[n].planOut) opts.splice(n, 1);
  }
  // ---- WHAT THE PLAN RULES OUT (after every option is on the table, carries and clearances included) ----
  // GET IT IN (plan.crossFirst). A side that attacks down the wings puts the ball into the box from the crossing
  // area whenever there is a cross on: not back inside, not across, not a lay-off -- a cross, or a ball along
  // the ground into the area. Measured without it, a wing side reached the crossing area two-fifths more often
  // than a Balanced one and then crossed from it LESS, a fifth of its passes from there against two-fifths.
  // Being closed down, he plays whatever gets him out. A limit on what he considers, not a price on any of it.
  if (s.plan?.[side]?.crossFirst && crossZone && press < MT.crossPress && opts.some(o => o.k === "pass" && o.pk === "cross"))
    for (let n = opts.length - 1; n >= 0; n--) {
      const o = opts[n];
      if (o.k === "pass" && o.pk !== "cross" && !inBox(o.ax, o.ay)) opts.splice(n, 1);
    }
  // TAKE HIM ON (plan.takeOn). A side built on its dribblers does not have them give it back or play it square
  // in the last forty metres when there is a man to go at: he goes at him, plays it forward, or shoots. Only a
  // man who can dribble is held to it, and being closed down, he plays whatever gets him out.
  if (s.plan?.[side]?.takeOn && toLine < MT.takeOnD && press < MT.crossPress && dribSkill(p) >= MT.takeOnSkill
      && opts.some(o => o.k === "carry" && o.ang != null && Math.cos(o.ang - (dir > 0 ? 0 : Math.PI)) > 0.3))
    for (let n = opts.length - 1; n >= 0; n--) {
      const o = opts[n];
      if (o.k === "pass" && (o.ax - p.x) * dir < 2 && !inBox(o.ax, o.ay)) opts.splice(n, 1);
    }
  // THE BALL GOES FORWARD (plan.earlyBall). On a break nobody plays it back or square to start again: with a man
  // going beyond him and a ball to him on, he plays that, or he runs with it. Traced, a counter side's ball-winner
  // ran on for four and six seconds while its striker stood on their last line and the cover got back. Ruling the
  // carry out as well helped against a Balanced side and cost two-thirds of the breaks' shots against a pressing one,
  // where running past the first man IS the break -- so the carry stays. Closed down, as above.
  if (s.plan?.[side]?.earlyBall && mp.side === side && (mp.possT ?? 99) < MT.earlyT && toLine > MT.earlyLast && press < MT.crossPress
      && opts.some(o => o.k === "pass" && o.thru && (o.ax - p.x) * dir > MT.earlyFwd && o.p > MT.earlyOk))
    for (let n = opts.length - 1; n >= 0; n--) {
      const o = opts[n];
      if (o.k === "pass" && (o.ax - p.x) * dir < 2) opts.splice(n, 1);
    }
  // IN BEHIND (plan.thruFirst). A side whose last third is the ball in behind plays it the moment it is on: from
  // their half to the edge of the area, with a man running beyond their last line and a ball into his path that
  // arrives often enough, the passes to feet go -- back, square and forward alike, unless into the box. He plays
  // the ball in behind, runs with it or shoots. Ruling out only the backward and square ones moved Vertical Tiki-Taka's
  // through balls 7%, because a ball to feet further up outbid the one in behind; this way it plays 7-10% more of them
  // than Balanced where it played 5% fewer (7 Oct 2026). The limit is how rarely a run in behind is on at all. Closed
  // down, he plays whatever gets him out.
  if (s.plan?.[side]?.thruFirst && toLine < MT.thruTo && toLine > MT.thruLast && !crossZone && press < MT.crossPress
      && opts.some(o => o.k === "pass" && o.thru && (o.ax - p.x) * dir > MT.thruFwd && o.p > MT.thruOk))
    for (let n = opts.length - 1; n >= 0; n--) {
      const o = opts[n];
      if (o.k === "pass" && !o.thru && !inBox(o.ax, o.ay)) opts.splice(n, 1);
    }
  // THE COUNTER IS ON. Breaking with them short at the back (team.ts mindPhase), the ball goes forward into the
  // space they left, now: with a ball on that gains cntGo metres and arrives often enough, the shorter passes go
  // (a run with it stays). Traced before this, a side that won it in its own box with their attackers still round
  // it kept it, played an 18-metre ball after three seconds, and had the ball 30 m from its goal ten seconds on --
  // positional value is flat that far out, so the safe ball always won and the space was gone before it moved.
  // Closed down, he plays whatever gets him out.
  const breaking = M?.ph?.[side]?.ph === "counter" && M.ph[side].short && mp.side === side && press < MT.crossPress;
  if (breaking && opts.some(o => o.k === "pass" && (o.ax - p.x) * dir >= MT.cntGo && o.p >= MT.cntGoOk))
    for (let n = opts.length - 1; n >= 0; n--) {
      const o = opts[n];
      if (o.k === "pass" && (o.ax - p.x) * dir < MT.cntGo) opts.splice(n, 1);
    }
  // ...AND THE MAN WITH IT RUNS AT THEM. Watched, a midfielder found on a break with nobody within eight metres and two
  // of theirs back carried it sideways for four seconds: thirty-odd metres from our goal the value of the ground is
  // flat, so going forward bought him nothing his sums could see. With room to run forward he runs: the carries that
  // do not go forward and the passes that do not go forward go. Closed down, as above.
  if (breaking && !isGK && opts.some(o => o.k === "carry" && o.ang != null && Math.cos(o.ang - atk) > MT.cntRunCos && o.p >= MT.cntRunOk))
    for (let n = opts.length - 1; n >= 0; n--) {
      const o = opts[n];
      if ((o.k === "carry" && o.ang != null && Math.cos(o.ang - atk) <= MT.cntRunCos)
          || (o.k === "pass" && (o.ax - p.x) * dir < MT.cntRunFwd)) opts.splice(n, 1);
    }
  // THE FORWARD BALL THAT IS ON IS PLAYED (22 November 2026). Traced, a ball forward of eight metres and more that the
  // man on it rated four in five or better was on in fifty-two of his spells a match and played in a quarter of them:
  // it scored a shade under running with the ball, so he ran, and the window shut. With one on, and nobody closing him
  // down, he does not turn back or square and does not dawdle on it: the passes that do not go forward go, and so do
  // the carries, unless he is through on goal or it is a clear run forward. How sure "on" has to be is his awareness:
  // the best see it at onP, the rest need it plainer.
  {
    const onP = MT.onP + (1 - aw) * MT.onPaw;
    if (!isGK && press < MT.crossPress && opts.some(o => o.k === "pass" && o.p >= onP && (o.ax - p.x) * dir >= MT.onFwd))
      for (let n = opts.length - 1; n >= 0; n--) {
        const o = opts[n];
        if (o.k === "pass" ? (o.ax - p.x) * dir < 2 && !inBox(o.ax, o.ay)
                           : o.k === "carry" && !thruMe && !(o.p >= MT.onCarryP && o.ang != null && Math.cos(o.ang - atk) > 0.5)) opts.splice(n, 1);
      }
  }
  // THE BALL THAT PUTS A MAN CLEAR IS PLAYED (22 November 2026). Traced, where a ball into a run in behind was on the
  // menu and not played, the man on the ball had preferred to run with it four slices in five: a carry is nearly sure
  // and a ball in behind is not, and the sums cannot see that the second is a chance. With one on that leaves no more
  // than one of theirs goal-side of where it arrives, sure enough for his reading of the game (behindP), and nobody
  // closing him down, he plays it, or shoots, or plays into the box: the carries go, and the other passes with them.
  {
    const bp = MT.behindP + (1 - aw) * MT.behindPaw;
    if (!isGK && !thruMe && press < MT.crossPress
        && opts.some(o => o.k === "pass" && o.thru && o.p >= bp && (o.ax - p.x) * dir >= 6 && meCoverGoalSide(s, side, o.ax) <= 1))
      for (let n = opts.length - 1; n >= 0; n--) {
        const o = opts[n];
        if (o.k === "carry" || (o.k === "pass" && !(o.thru && o.p >= bp) && !inBox(o.ax, o.ay))) opts.splice(n, 1);
      }
  }
  if (!opts.length) return { k: "carry", p: 0.5, sc: 0, key: 0, ang: p._drbA ?? atk, alts: [] };
  if (vis > 0) for (const o of opts) o.sc = o.sc0 + o.jit * (1 - vis);
  opts.sort((x, y) => y.sc - x.sc);
  const best = opts[0];
  best.alts = opts.slice();
  return best;
}

// HE HOLDS HIS PLAN. Re-asked every slice, a footballer does not abandon what he is set on for an option
// that is only a shade better on this slice's arithmetic: the new one must clear the one he holds by
// hystAbs or hystRel of it. The plan lasts the possession (mp.mind.epi) and goes when its option does.
export function mindChoose(s, side, i, dwell, noCarry, ft) {
  const mp = s.mePos, M = mp.mind, p = s.players[side][i];
  // (KEEP IT SIMPLE and GET IT IN used to take the carry away here after a few touches: the first is now a
  // limit on carrying into a man, in mindDecide's carry loop, and the second is the crossFirst plan.)
  const view = mindLens(s, side, i);
  const res = mindDecide(view, side, i, dwell, noCarry, ft);
  let pick = res;
  const plan = p._plan;
  if (plan && plan.epi === M.epi && plan.key !== res.key && res.alts?.length) {
    const kept = res.alts.find(o => o.key === plan.key);
    if (kept && kept.sc + Math.max(MT.hystAbs, MT.hystRel * Math.abs(kept.sc)) >= res.sc) pick = kept;
  }
  p._plan = { key: pick.key, epi: M.epi, t: mp.tick, k: pick.k };
  // The carry he chose is the line he runs it on.
  if (pick.k === "carry" && pick.ang != null) { p._drbWant = pick.ang; p._drbT = CFG.carryCommit; }
  return pick;
}

// THE LOOK (user, 22 November 2026: "they're still passing too much - real players don't process things as fast as
// them"; "add some sort of memory, so that simple obvious passes won't require much thought, and the opposite for
// passes you have to kind of search for"). Every man chose his pass from the whole pitch in the slice the ball reached
// him: traced in League One, a quarter of all passes were played first time and another four in ten within a quarter
// of a second of the touch, for 25 passes a minute of play against a real 16 or 17. Settling on a pass takes time, and
// how much is the pass and the man. Each pass on his menu carries what it takes (`need`, in slices, priced in
// mindDecide): little for a short open ball to a man in front of him, more for one that is far, through a crowded
// lane, into a run, in the air, one he is not sure of, or to a man he is not looking at; all of it longer for a less
// aware player and shorter when he is closed down (he plays what he has already seen). MEMORY pays part of it before
// the ball arrives: the time he has had that man in sight (mind/perceive.ts) counts memK a slice, up to memCap. So the
// obvious ball to a man he has been watching goes first time, and the one he has to look for waits. Nothing about how
// well the ball is struck changes. `hold` is the slices he has had the ball (0: it is only now reaching him).
export function mindReady(act, hold) {
  if (!act || act.k !== "pass" || act.need === undefined) return true;
  return hold + (act.mk ?? MT.memK) * Math.max(0, Math.min(MT.memCap, (act.known ?? 0) - hold)) >= act.need;
}

// FIRST TIME, through his own eyes. The same question as meFirstTime asks, on what he has seen.
export function mindFirstTime(s, side, i, z) {
  const mp = s.mePos, p = s.players[side][i];
  const act = mindChoose(s, side, i, 0, false, { bvx: mp.bvx, bvy: mp.bvy, bz: z });
  if (!act || (act.k !== "pass" && act.k !== "shot" && act.k !== "clear")) return null;
  const press = mePressure(s, side, p.x, p.y);
  // A PASS FIRST TIME IS ONE HE HAD ALREADY SETTLED ON (mindReady). A shot or a clearance asks nothing.
  if (!mindReady(act, 0)) return null;
  // ...and a GOAL POACHER the ball that has just come loose in the area.
  const fxF = meBadgeFx(p), poachNow = mp.tick - (mp._loose ?? -99) < 12 && Math.abs(p.x - meGoalX(side)) < CFG.gkBoxR;
  const ftK = act.k === "shot" ? Math.max(0.1, 1 - (fxF.ftShot ?? 0) - (poachNow ? fxF.poach ?? 0 : 0)) : act.k === "pass" && (act._q?._runT ?? 0) > 0 ? 1 - (fxF.early ?? 0) : 1;
  if ((act.sc ?? 0) <= CFG.ftActNow * Math.max(0, 1 - press * CFG.pressActNow) * ftK) return null;
  act.ft = true;
  return act;
}

// THE FIRST TOUCH GOES WHERE THE NEXT ACTION IS. He takes it on the line he means to carry it, toward the
// pass he means to play, or out of his feet toward goal for the shot -- the touch sets up the plan.
export function mindTouchAngle(s, side, i) {
  const mp = s.mePos, p = s.players[side][i];
  const act = mindChoose(s, side, i, 0, false, { bvx: mp.bvx, bvy: mp.bvy, bz: mp.bz });
  const dir = meDir(side), atk = dir > 0 ? 0 : Math.PI;
  if (!act) return null;
  if (act.k === "carry") return act.ang ?? atk;
  if (act.k === "shot") return Math.atan2(ME_HALF_W - p.y, meGoalX(side) - p.x);
  const ax = act.k === "pass" ? act.ax : act.cx, ay = act.k === "pass" ? act.ay : act.cy;
  if (ax === undefined) return null;
  // Toward the pass, but never more than a quarter turn off facing play: the touch opens the angle, it
  // does not take him away from it.
  const want = Math.atan2(ay - p.y, ax - p.x);
  const off = Math.atan2(Math.sin(want - atk), Math.cos(want - atk));
  return atk + clamp(off, -1.6, 1.6) * 0.6;
}

// THE RESTART, PRICED AS A PASS (user, 16 October 2026, the Nations League final: throw-ins and goal kicks "don't account
// for opponents between the ball and receivers at all"; Nichirin's keeper rolled one to Askurias's striker for a goal).
// setpiece.ts chose who a throw, a goal kick or a deep free kick went to by how near he stood and how far his nearest
// opponent was from him, and by nothing else: a man in the lane counted for nothing, and neither did a presser bearing
// down on the receiver while the ball travelled. Priced afterwards on twelve traced finals, a third of the throws and over
// a quarter of the deep free kicks went where the open-play passer would have seen them cut out (mePassRisk 0.3 and over).
// The taker now prices every team-mate the way a passer does in open play -- the race to the ball's path, the receiver's
// own race to it, the lane and the body in it, the man on the receiver, the calibrated belief (passCal*) -- worth what that
// passer would score it: where it puts the ball, and his side's goal kick instruction, against what losing it there costs.
// At a dead ball he has had time to look, so he reads the true pitch, and misjudges it only as much as his reading of the
// game allows (judgeErr), as in open play. The ball is the one meSPTake strikes: a throw is thrown (loftK.throw, arriving at
// gkThrowZ); a goal kick goes along the ground to a man inside loftD unless the side kicks long, in the air past it and as
// far as a keeper's punt carries in open play (65 m); a deep free kick along the ground inside 24 m, as far as spMaxBall.
// Returns the option he plays, or null when nobody can be reached. `sp` is the restart itself: meSPTake has cleared
// mp.sp by the time it asks.
export function mindRestart(s, sp, onOpt) {
  const side = sp?.side, ti = sp?.ti, kind = sp?.kind, ps = s.players[side], p = ps?.[ti];
  if (!sp || !p) return null;
  const a = meAttrs(p), dir = meDir(side), mind = meMind(p);
  const st = s.strategy?.[side] || {};
  const here = meVal(side, sp.x, sp.y), passTech = meTech(a.pass);
  const longGK = kind === "goalkick" && (sp.gk ? sp.gk.long : (st.gkDist || 0) > 0);
  const maxD = kind === "throw" ? CFG.throwMax : kind === "goalkick" ? 65 : CFG.spMaxBall;
  const miss = CFG.judgeErr * (1 - mind);
  const me = mindIx(side, ti), seed = sp.seed | 0;
  // How good the men who will close him down are: the better the side, the more of a restart's ball it wins back.
  const opp = (s.players[meOther(side)] || []).filter(q => q && !q.off);
  const lvl = ((opp.reduce((t, q) => t + (q.ovr ?? 70), 0) / (opp.length || 1)) - CFG.passCalSQ0) / 10;
  const ball = (d) => kind === "throw" ? { high: true, lk: "throw", zEnd: CFG.gkThrowZ }
    : kind === "goalkick" ? { high: longGK || d > CFG.loftD, lk: "loft", zEnd: undefined }
    : { high: d > 24, lk: "loft", zEnd: undefined };
  const tOf = (b, d) => b.high ? meLoftT(d, b.lk) : meGroundT(d, d);
  let best = null;
  for (let j = 0; j < ps.length; j++) {
    const q = ps[j];
    if (j === ti || !q || q.off || q.pos === "GK") continue;
    const d0 = Math.hypot(q.x - sp.x, q.y - sp.y);
    if (d0 > maxD + CFG.feetLeadMax) continue;
    // A man on the move is led, as a ball to feet leads him in open play.
    let ax = q.x, ay = q.y;
    const qvx = (q.vx || 0) / ME_DT, qvy = (q.vy || 0) / ME_DT, qsp = Math.hypot(qvx, qvy);
    if (qsp > CFG.feetMoveV) {
      const l0 = Math.min(CFG.feetLeadMax, qsp * tOf(ball(d0), d0) * CFG.feetLeadFrac);
      ax = q.x + qvx / qsp * l0; ay = q.y + qvy / qsp * l0;
    }
    ax = clamp(ax, 1, PITCH_L - 1); ay = clamp(ay, 1, PITCH_W - 1);
    const d = Math.hypot(ax - sp.x, ay - sp.y);
    if (d < 3 || d > maxD) continue;
    // Never level with or behind the ball at a goal kick: that is a pass struck at his own net.
    if (kind === "goalkick" && (ax - sp.x) * dir < 3) continue;
    const b = ball(d), tb = tOf(b, d);
    const blk = meLaneBlock(s, side, sp.x, sp.y, ax, ay, b.high);
    const kn = b.high ? (CFG.kindNoise[b.lk] ?? 1) : 1, t0 = passTech + mePassBadge(p, b.high ? "long" : "feet", d, b.high);
    const tech = kn === 1 ? t0 : clamp(1 - kn * (1 - t0) - (kn - 1) * CFG.passNoiseDeg / CFG.passNoiseSkill, 0, 1);
    const fxQ = meBadgeFx(q), rPress = mePressure(s, side, ax, ay);
    const okBase = (CFG.passBase - d * CFG.passDistK) * Math.exp(-blk * CFG.laneK) * (CFG.passSkillLo + tech * CFG.passSkillW)
      / (1 + rPress * (b.high ? CFG.recvPressHigh : CFG.recvPress) * (1 - (fxQ.recvPress ?? 0)))
      * (CFG.rcvPosLo + meTech(meAttrs(q).position) * CFG.rcvPosW);
    const risk = mePassRisk(s, side, sp.x, sp.y, ax, ay, b.high ? d / tb : 0, b.high, undefined,
                            b.high ? { T: tb, z1: b.zEnd ?? CFG.ballR } : null) * (b.high ? CFG.riskHigh : 1);
    const okRisk = 1 - risk * CFG.riskW;
    const late = meTimeToBallMs(q, ax, ay, meSpeed(meAttrs(q), q.stamina), CFG.rcvLag) - tb * 1000;
    const okLate = late > CFG.rcvLateMs ? 1 - Math.min(1, (late - CFG.rcvLateMs) / CFG.riskSpanMs) * CFG.riskW : 1;
    const blkR = blockRisk(s, side, sp.x, sp.y, ax, ay, b.high) * MT.blockK;
    let ok = 1 / (1 + Math.exp(-(CFG.passCalS0 + CFG.passCalSB * Math.log(Math.max(0.01, okBase))
                                 + CFG.passCalSR * Math.log(Math.max(0.01, okRisk * (1 - blkR)))
                                 + CFG.passCalSL * Math.log(Math.max(0.01, okLate)) + (b.high ? CFG.passCalSH : 0)
                                 + (okRisk * (1 - blkR) < 0.999 ? CFG.passCalSC : 0) + CFG.passCalSQ * lvl)));
    ok = clamp(ok, CFG.passFloor, 0.985);
    const vAim = meVal(side, ax, ay), fwd = (ax - sp.x) * dir;
    let val = vAim + CFG.keep + fwd * CFG.fwdPull;
    // The goal kick instruction, as it prices the keeper's ball in open play.
    if (kind === "goalkick") val += (d > CFG.gkLongD ? 1 : -1) * (st.gkDist || 0) * CFG.gkDistW;
    // ...and the plan his side set up for this one (setpiece.ts meGkPlan): a lean, so a planned man who is marked still
    // loses to one who is free -- the keeper choosing by the press.
    if (kind === "goalkick" && sp.gk?.recv?.includes(j)) val += CFG.gkPlanW;
    const giveUp = Math.max(0, here - vAim) * CFG.surrender;
    const sc0 = ok * (val - giveUp) - (1 - ok) * CFG.loss * (0.35 + meDanger(meOther(side), ax, ay));
    const sc = sc0 + tri(me, seed, 5000 + j, 0) * miss;
    if (onOpt) onOpt({ j, d, high: b.high, okBase, okRisk, okLate, ok, risk, val, giveUp, danger: meDanger(meOther(side), ax, ay), sc0, sc });
    if (!best || sc > best.sc) best = { j, ax, ay, high: b.high, lk: b.lk, zEnd: b.zEnd, d, risk, ok, sc, sc0,
                                        cr: [okBase, okRisk * (1 - blkR), okLate, b.high ? 1 : 0] };
  }
  return best;
}
