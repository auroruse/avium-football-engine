// Dead-ball play: the set-piece phase.
//
// A stoppage used to be a countdown during which meTick returned immediately -- no brains, no
// movement, twenty-two men frozen where they stood -- and then the taker was TELEPORTED onto the
// ball. The renderer interpolated that jump, so a restart looked like a player rocketing across the
// pitch into a scene that had not moved for several seconds.
//
// A restart is now a phase of the match with its own shape. The ball is placed the moment the
// stoppage is called, every player is given a job for that particular restart, they walk to it, and
// play resumes when the men who matter are actually set. Then it is DELIVERED -- a corner is a
// cross, a goal kick is a punt or a pass out, a free kick near goal can be struck at goal. None of
// that is the ordinary decision code, because none of it is ordinary play.
import { CFG, ME_DT, meMinute } from "./config";
import { meAerial, meAttrs, meBadgeFx, meGkSkill, meTech } from "./attributes";
import { ME_HALF_W, ME_SIDES, PITCH_L, PITCH_W, meDir, meGoalX, meKeeper, meKeeperIx, meOther, meShotGeom } from "./geometry";
import { meFkStrike, meKickBall, meLoftT, meShootBall } from "./ball";
import { mePlanSave } from "./keeper";
import { GOAL_HALF_W } from "./ball";

// WHERE A FREE KICK IS STRUCK AT GOAL (user, 12 October 2026: "a lot of free kicks converted from ridiculously steep
// angles"). Its range was measured along the length of the pitch alone, so a foul out by the corner flag counted as in
// range and was shot at the near post from beside the byline. It has to be near the goal itself (spShootRange, in a
// straight line) and see enough of it: the angle between the posts from the ball (spShootAng). Anything else is delivered.
export function meFkAtGoal(gx, x, y) {
  const dx = Math.abs(gx - x);
  if (Math.hypot(dx, ME_HALF_W - y) >= CFG.spShootRange) return false;
  const ang = Math.abs(Math.atan2(ME_HALF_W + GOAL_HALF_W - y, dx) - Math.atan2(ME_HALF_W - GOAL_HALF_W - y, dx));
  return ang * 180 / Math.PI >= CFG.spShootAng;
}

/** How many men the defending side puts in a wall for a free kick at (x, y) toward the goal at gx (CFG.spWallD). */
export function meFkWallN(gx, x, y) {
  const dx = Math.abs(gx - x), d = Math.hypot(dx, ME_HALF_W - y);
  let k = CFG.spWallD.findIndex(r => d < r);
  if (k < 0 || Math.abs(y - ME_HALF_W) > CFG.boxHalfW + 2) return 0;
  let n = CFG.spWallBy[k];
  const ang = Math.abs(Math.atan2(ME_HALF_W + GOAL_HALF_W - y, dx) - Math.atan2(ME_HALF_W - GOAL_HALF_W - y, dx)) * 180 / Math.PI;
  if (ang < CFG.spWallAng) n--;
  return n >= 2 ? n : 0;
}

// Which foot he kicks with, from where he plays. Left only if he is clearly a left-sided player.
export const meFoot = (p) => ((p._bw0 ?? ME_HALF_W) < ME_HALF_W - CFG.spLeftOf ? -1 : 1);

const clampX = (x) => Math.max(0.6, Math.min(PITCH_L - 0.6, x));
const clampY = (y) => Math.max(0.6, Math.min(PITCH_W - 0.6, y));

// A ROLL FOR THIS PARTICULAR RESTART. Every corner used to produce the same five marks, every wall
// the same four men, every throw the same three options -- watch two corners and you have seen them
// all. Varying them needs randomness, and meSPShape runs every slice, so it cannot be re-rolled
// there: the whole box would twitch. It is rolled once when the ball goes dead and read back.
// There is no rng in meDead's eight call sites and threading one through them to choose between
// three corner routines is not worth the churn -- the tick and the spot are already downstream of
// the seeded stream, so hashing them varies the shape between restarts and repeats identically on
// a replay of the same seed.
// ...and the MATCH is in the hash too. Without vseed this is a pure function of the tick and the
// spot, so any restart taken on the same tick from the same place drew the same routine, the same
// jitter and the same wall in every match ever played, however the match rng was seeded. vseed is 0
// when meInit was given no rng, which keeps every deterministic harness bit-identical.
const spSeed = (vseed, tick, x, y) => {
  let h = (Math.imul(tick, 2654435761) ^ Math.imul(Math.round(x * 8), 40503)
                                      ^ Math.imul(Math.round(y * 8), 22273)
                                      ^ Math.imul(vseed | 0, 2246822519)) >>> 0;
  h ^= h >>> 15; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13;
  return h >>> 0;
};
/** Stream k of this restart's roll, in [0, 1). Same restart and same k always give the same number. */
export const spRnd = (sp, k) => {
  let h = (sp.seed ^ Math.imul(k + 1, 2654435761)) >>> 0;
  h ^= h >>> 16; h = Math.imul(h, 2246822519) >>> 0; h ^= h >>> 13;
  return (h >>> 8) / 16777216;
};
const spJ = (sp, k) => (spRnd(sp, k) * 2 - 1) * CFG.spJit;

/** The ball is FETCHED to the spot, not teleported onto it. Called once a slice while it is dead. */
export function meSPFetch(mp) {
  const sp = mp.sp; if (!sp || !sp.ft) return;
  const u = Math.min(1, sp.t / sp.ft), e = u * u * (3 - 2 * u);
  mp.bx = sp.fx + (sp.x - sp.fx) * e;
  mp.by = sp.fy + (sp.y - sp.fy) * e;
  // Carried rather than dragged through the grass: a little off the ground while it is in transit.
  mp.bz = CFG.ballR + Math.sin(Math.PI * u) * CFG.spFetchZ;
}

/** Where the ball is put, per restart. Called once, when play stops. */
function spotFor(s, kind, side) {
  const mp = s.mePos, dir = meDir(side), own = meGoalX(meOther(side)), gx = meGoalX(side);
  if (kind === "kickoff") return [PITCH_L / 2, ME_HALF_W];
  // A goal kick is taken from the six-yard box, on the side the ball went out.
  if (kind === "goalkick") return [own + dir * 5.5, mp.by < ME_HALF_W ? ME_HALF_W - 4 : ME_HALF_W + 4];
  if (kind === "corner") return [gx - dir * 0.4, mp.by < ME_HALF_W ? 0.6 : PITCH_W - 0.6];
  if (kind === "penalty") return [gx - dir * 11, ME_HALF_W];       // twelve yards, dead centre
  if (kind === "throw") return [clampX(mp.bx), mp.by < ME_HALF_W ? 0.3 : PITCH_W - 0.3];
  return [clampX(mp.bx), clampY(mp.by)];             // free kick: where the offence was
}

// THE GOAL KICK'S PLAN (user, 2 December 2026: "Goal kicks are very rigid and boring"). Rolled once, off the restart's
// own seed, so a replay repeats it: how the other side answers it (press, mid or sit, by their pressingLOE and the
// score late on), then what we do (split centre-backs, a dropping pivot, out to a full-back, long onto the target man
// or into a channel: by gkDist, their answer, the keeper's passing and the score late on), the wing it favours, and how
// long it takes. mind/team.ts places both sides to it; mind/decide.ts mindRestart leans the keeper toward it.
function meGkPlan(s, sp, out) {
  const atk = sp.side, def = meOther(atk), sa = s.strategy?.[atk] || {}, sd = s.strategy?.[def] || {};
  const late = meMinute(s.mePos.tick) >= CFG.gkLateMin;
  const lead = (out?.goals?.[atk] ?? 0) - (out?.goals?.[def] ?? 0);
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const pl = sd.pressingLOE || 0;
  let wP = cl(CFG.gkPress0 + CFG.gkPressK * pl, 0.02, 0.9), wS = cl(CFG.gkSit0 - CFG.gkSitK * pl, 0.02, 0.9);
  if (late && lead > 0) wP += CFG.gkLateShift;          // they are behind: they come for it
  if (late && lead < 0) wS += CFG.gkLateShift;          // they are ahead: they sit
  const wM = Math.max(0.05, 1 - wP - wS), r = spRnd(sp, 200) * (wP + wS + wM);
  const press = r < wP ? "press" : r < wP + wM ? "mid" : "sit";
  const gk = s.players[atk][sp.ti];
  let lng = CFG.gkLong0 + CFG.gkLongK * (sa.gkDist || 0);
  if (press === "press") lng += CFG.gkLongPress * (1 - (gk ? meTech(meAttrs(gk).pass) : 0.5));
  if (press === "sit") lng -= CFG.gkLongSit;
  if (late && lead < 0) lng += CFG.gkLongChase;
  lng = cl(lng, 0.03, 0.97);
  let mode;
  if (spRnd(sp, 201) < lng) mode = spRnd(sp, 202) < CFG.gkChannelP ? "channel" : "target";
  else { const r3 = spRnd(sp, 203); mode = r3 < CFG.gkSplitP ? "split" : r3 < CFG.gkSplitP + CFG.gkPivotP ? "pivot" : "fb"; }
  const near = sp.y < ME_HALF_W ? -1 : 1, wing = spRnd(sp, 204) < 0.65 ? near : -near;
  const long = mode === "channel" || mode === "target", [a, b] = CFG.gkTBy[long ? "long" : "short"];
  return { press, mode, wing, long, minT: Math.round(a + (b - a) * spRnd(sp, 205)), recv: [], want: [], short: [] };
}

/** Begin a set piece: place the ball, pick a taker, and hand every man a job. */
export function meSPBegin(s, kind, side, out) {
  const mp = s.mePos;
  const [x, y] = spotFor(s, kind, side);
  // Read spotFor FIRST -- a throw and a goal kick both decide which side of the pitch they are
  // taken from by looking at mp.by -- then remember where the ball really stopped, so it can be
  // fetched from there instead of blinking onto the spot.
  const fx = mp.bx, fy = mp.by;
  mp.bvx = 0; mp.bvy = 0; mp.bvz = 0;
  mp.idx = -1; mp.flight = false; mp.passPending = null; mp.shot = null; mp.kickBy = null; mp.gkPlan = null;
  mp.dead = 0;
  if (kind === "corner" && out) out.corners[side]++;
  const us = s.players[side];
  // Who takes it. A keeper takes his own goal kick; otherwise the nearest man who is not the keeper,
  // except at a kickoff where it is whoever is furthest forward.
  let ti = -1;
  // A penalty is taken by whoever is best at it, and nothing else about where he happens to be
  // standing matters. Everything else goes to the nearest man.
  // ...unless somebody has been NOMINATED. A shootout is a rota, not eleven deferrals to the same
  // best shooter, so meShootout hands the next man in and this consumes the nomination.
  // NO SET TAKER IN A MATCH (the user, 23 November 2026: "Do a mix of the person who won the penalty or a random player
  // in the team good at finishing, no set penalty taker"). The best striker of a ball took every one, so a side's
  // penalties were all one man's: Hawthorne ten of his 46 league goals, Galanis twelve of 27 (runs 45146812880,
  // 45149033171). Now the man who won it takes it himself as often as not (CFG.penWonTakes), when he is still on and
  // is not the keeper; otherwise, and for a handball, it goes to any one of the side's best few at it (CFG.penPool),
  // drawn off this restart's own seed.
  if (kind === "penalty" && s.mePos._penTaker != null
      && us[s.mePos._penTaker] && !us[s.mePos._penTaker].off) {
    ti = s.mePos._penTaker; s.mePos._penTaker = null;
  }
  else if (kind === "penalty") {
    // (DEAD BALL, badge: his trait counts toward being one of the few.)
    const dq = (m) => meAttrs(m).shoot + (meBadgeFx(m).dead ?? 0) * 99 + (meBadgeFx(m).setTaker ?? 0);
    const won = s.mePos._penWon, wi = won ? us.indexOf(won) : -1, sd = { seed: spSeed(mp.vseed | 0, mp.tick, x, y) };
    mp._penWon = null;
    if (wi >= 0 && !won.off && won.pos !== "GK" && spRnd(sd, 90) < CFG.penWonTakes) ti = wi;
    else {
      const pool = [];
      for (let i = 0; i < us.length; i++) if (us[i] && us[i].pos !== "GK" && !us[i].off) pool.push(i);
      pool.sort((a, b) => dq(us[b]) - dq(us[a]) || a - b);
      const n = Math.min(pool.length, CFG.penPool);
      ti = n ? pool[Math.floor(spRnd(sd, 91) * n)] : -1;
    }
  }
  else if (kind === "goalkick") ti = meKeeperIx(us);
  // A CORNER HAS A TAKER. Every dead ball except the penalty went to whoever happened to be
  // standing nearest, so the man who swung a corner in was an accident of position and no side
  // had a dead-ball specialist at all. That is most of why the league's best creator finished a
  // season on eleven assists against a real fifteen to eighteen: real set-piece assists pile up
  // on one or two men a side, and here they were shared out among all eleven. A corner and a
  // free kick within striking range now go to the man who actually strikes them -- fit dominates
  // and distance only separates men of similar quality. Everything else (throws, goal kicks, and
  // the deep free kicks that are usually played quickly) still goes to the nearest man, because
  // that is what happens on a pitch. The restart cannot hang while he walks: spMaxTBy caps a
  // corner at 86 ticks and forces it away.
  else if (kind === "corner"
           // ...MEASURED TO THE GOAL HE IS SHOOTING AT. meGoalX(meOther(side)) is his side's OWN
           // goal, so this asked "is the free kick near the net we are defending" -- and handed
           // every kick in a side's own third to the man with the best strike of a ball, who is a
           // forward. That is the attacker jogging sixty metres back to take a routine free kick,
           // and it also meant the kicks actually worth a specialist, the ones in shooting range,
           // went to whoever happened to be nearest.
           || (kind === "freekick" && Math.abs(meGoalX(side) - x) < CFG.spTakerRange)) {
    const want = kind === "corner" ? "pass" : "shoot";
    let best = -1, bsc = Infinity;
    for (let i = 0; i < us.length; i++) { const p = us[i];
      if (p.pos === "GK" || p.off) continue;
      const fit = Math.max(0, Math.min(1.6, (meAttrs(p)[want] + (meBadgeFx(p).dead ?? 0) * 99 - 60) / 39)) + (meBadgeFx(p).setTaker ?? 0) * 0.1;
      const sc = Math.hypot(p.x - x, p.y - y) - fit * CFG.spTakerW;
      if (sc < bsc) { bsc = sc; best = i; } }
    if (best >= 0) ti = best;
  }
  else if (kind === "kickoff") { let best = -1; for (let i = 0; i < us.length; i++)
      if (us[i].pos !== "GK" && !us[i].off
          && (best < 0 || (us[i]._bd0 || 0) > (us[best]._bd0 || 0))) best = i; ti = best; }
  // A SENT-OFF MAN IS NOT AVAILABLE TO RESTART. He is parked at y = -6, six metres beyond the
  // touchline, and this branch picks whoever is NEAREST the ball -- so at a throw-in on his side he
  // was routinely the closest man to a spot sitting on the line, nearer than anyone still playing.
  // Nominated, he could never reach it: the restart hung, the players stood, and the clock ran on.
  // The penalty branch above has always had this guard; the branch that takes every throw, corner
  // and free kick did not. Measured before the fix: a throw still live after 2809 slices.
  else { let bd = Infinity; for (let i = 0; i < us.length; i++) { const p = us[i];
      if (p.pos === "GK" || p.off) continue; const d = Math.hypot(p.x - x, p.y - y);
      if (d < bd) { bd = d; ti = i; } }
    // THE LONG THROW. Near their line a side with a man who can hurl it sends him over to take it,
    // the way a corner goes to the man who strikes them -- as long as he is not the far side of the
    // pitch. Strength is the arm; nothing else in the ratings is.
    if (kind === "throw" && Math.abs(meGoalX(side) - x) < CFG.longThrowX) {
      let bs2 = CFG.longThrowStr - 1e-9, lt = -1;
      for (let i = 0; i < us.length; i++) { const p = us[i];
        if (p.pos === "GK" || p.off || Math.hypot(p.x - x, p.y - y) > CFG.longThrowWalk) continue;
        const str = meAttrs(p).strength; if (str > bs2) { bs2 = str; lt = i; } }
      if (lt >= 0) ti = lt;
    } }
  // ...and the fallback cannot be slot 0 either: that is the keeper, and he may be the man off.
  if (ti < 0) ti = Math.max(0, us.findIndex(p => p && !p.off));
  // IS ANYTHING ON? A restart is either a set piece or a chance to get on with it, and this decides
  // which. Not a dice roll: it is played quickly when there is somebody to play it TO -- a team-mate
  // within range with daylight around him -- because that is the only reason anybody ever does.
  //
  // Extended past the free kick it started as. Measured, a goal kick's mean duration EQUALLED its
  // longest, 37.5 displayed seconds every single time, and a corner's 45.5 -- so readiness never
  // decided anything and the floor decided everything. Every goal kick in the match was the keeper
  // waving his defence up the pitch and nobody ever simply rolled it to a full-back.
  //
  // A corner, a penalty and a kickoff are excluded by definition: those ARE set pieces, and nobody
  // takes a penalty quickly. A free kick in shooting range is excluded for the same reason -- nobody
  // waves away a free strike at goal to tap it sideways.
  let quick = 0;
  if (kind === "freekick" || kind === "goalkick" || kind === "throw") {
    const dir2 = meDir(side), them2 = s.players[meOther(side)] || [];
    if (!(kind === "freekick" && Math.abs(meGoalX(side) - x) < CFG.spShootRange)) {
      for (let i = 0; i < us.length; i++) {
        const p = us[i];
        if (i === ti || p.pos === "GK" || p.off) continue;
        if (Math.hypot(p.x - x, p.y - y) > CFG.spQuickTo) continue;   // has to be a ball he can play
        // A free kick is played quickly to catch them before they have got back, so the man has to
        // be AHEAD of the ball for it to be worth anything. A goal kick or a throw is played quickly
        // simply because somebody is free, which is most of the time and should be.
        if (kind === "freekick" && (p.x - x) * dir2 < CFG.spQuickAhead) continue;
        let d = Infinity;
        for (const q of them2) { if (q.off) continue;
          const dd = Math.hypot(q.x - p.x, q.y - p.y); if (dd < d) d = dd; }
        // PER KIND, because the daylight a man needs is not the same thing at each. A throw-in
        // needs almost none -- you throw it to a man with a yard. A goal kick needs him genuinely
        // free, because a side that presses goal kicks is pressing exactly this: held at the free
        // kick's nine metres, 80% of goal kicks went short and the mean fell to 14.7 displayed
        // seconds against a real 25-35.
        if (d > (CFG.spQuickRoomBy[kind] ?? CFG.spQuickRoom)) { quick = 1; break; }
      }
    }
  }
  mp.sp = { kind, side, x, y, ti, t: 0, quick, fx, fy, ft: 0, seed: spSeed(mp.vseed | 0, mp.tick, x, y) };
  // A free kick with a wall is waited for longer (meSPReady): the wall has to be built.
  if (kind === "freekick" && !quick && meFkWallN(meGoalX(side), x, y)) mp.sp.maxT = CFG.spFkWallMaxT;
  // Which routine this one is. Three of each, so a corner is not the same corner every time.
  mp.sp.v = Math.floor(spRnd(mp.sp, 0) * 3);
  // A goal kick has a plan, and the other side an answer to it (meGkPlan). A long one is never rolled out quickly.
  if (kind === "goalkick") { mp.sp.gk = meGkPlan(s, mp.sp, out); if (mp.sp.gk.long) mp.sp.quick = 0; }
  // ...and it is still FETCHED. Quick used to mean the ball blinked onto the spot, which was fine
  // while only free kicks could be quick -- spotFor puts a free kick where the ball already is, so
  // there was nothing to move. A goal kick's spot is the six-yard box and the ball is behind the
  // goal line, so the same shortcut would put the snap straight back. The size below is PROVISIONAL:
  // minT is not known until meDead, which caps it with ft = min(ft, minT) so the ball can never
  // still be in transit when the restart becomes takeable. Do not read this line as the final
  // duration -- it was written as though the cap lived here, and it does not.
  mp.sp.ft = Math.min(CFG.spFetchMax,
    CFG.spFetchMin + Math.round(Math.hypot(x - fx, y - fy) * CFG.spFetchPerM));
  meSPFetch(mp);
}

/** How long a goal's celebration lasts, in slices (CFG.spCelebT and the kinds in config). */
export const meCelebT = (c) => Math.round(CFG.spCelebT * (c?.kind === "big" ? CFG.celebBigT : c?.kind === "rout" ? CFG.celebRoutT : 1));

// How far from his own goal a man waits for a kickoff (CFG.koDepth0), by his depth in the formation (_bd0, to about 95).
const koDepth = (bd) => Math.min(PITCH_L / 2 - 1.5, PITCH_L / 2 * (CFG.koDepth0 + (1 - CFG.koDepth0) * Math.min(1, (bd ?? 40) / 95)));

/** Every player's target, for as long as the set piece lasts. */
export function meSPShape(s) {
  const mp = s.mePos, sp = mp.sp; if (!sp) return;
  const side = sp.side, opp = meOther(side);
  const us = s.players[side], them = s.players[opp];
  const dir = meDir(side), gx = meGoalX(side), own = meGoalX(opp);
  const st = s.strategy?.[side] || {};
  // THE DUKED KINDS: no placed shape at all. The live brains have already positioned both sides
  // against the dead ball (see meTick); this function contributes only the taker, the defending
  // keeper, the wall, and the exclusion laws. Rows of men on pregenerated coordinates -- the
  // corner tableau, the goal-kick line-up along the byline -- were exactly what made restarts
  // read as staged, and the duties layer does the position-wrestling better than any script.
  const duked = sp.kind === "goalkick" || sp.kind === "freekick" || sp.kind === "corner"
              // ...and a throw, for the second brain, which positions both sides at it (mind/team.ts).
              || (s.brain === 2 && sp.kind === "throw");
  for (const sd of ME_SIDES) for (const p of s.players[sd]) { p._closing = p._closing && duked; p._spSet = false; p._celeb = false; p._wall = false; }

  // IT HAS JUST GONE IN. A goal restarts with a kickoff, and the kickoff shape used to begin the
  // instant the ball crossed the line -- twenty-two men turning on the spot and walking to their
  // marks while the net was still moving. For a few seconds the side that scored is not walking
  // anywhere: the scorer runs off toward the corner at the end he scored at and whoever was near
  // him goes with him. The side that CONCEDED takes the kickoff, so the taker is never one of them
  // and nothing about the restart itself is held up beyond the time it takes them to come back.
  if (sp.celeb && sp.t < meCelebT(sp.celeb)) {
    const cu = s.players[sp.celeb.side] || [];
    const sc = cu[sp.celeb.i] || cu.find(p => p.pos !== "GK" && !p.off);
    const big = sp.celeb.kind === "big", rout = sp.celeb.kind === "rout";
    if (sc && !sc.off) {
      // A CAPPED RUN, resolved once. Sending him to the corner flag itself made a goal cost 105.8
      // displayed seconds against a real 45-60, and almost none of that was the celebration: it was
      // the fifty metres back. He runs a little way toward the corner at the end he scored at, from
      // where he was when it went in, and that is what a footballer actually does. Resolved on the
      // first slice because his own position is the origin and it moves the moment he sets off.
      if (sp.celeb.rx == null) {
        const dx2 = sp.celeb.x - sc.x, dy2 = sp.celeb.y - sc.y, dl = Math.hypot(dx2, dy2) || 1;
        const run = Math.min(dl, big ? CFG.celebBigRun : rout ? CFG.celebRoutRun : sp.celeb.style === "bench" ? CFG.celebBenchD : CFG.spCelebRun);
        sp.celeb.rx = sc.x + dx2 / dl * run; sp.celeb.ry = sc.y + dy2 / dl * run;
      }
      sc._tx = clampX(sp.celeb.rx); sc._ty = clampY(sp.celeb.ry);
      sc._spSet = true; sc._closing = true; sc._celeb = true;
      // Whoever can get to him. Not the whole side sprinting the length of the pitch -- the men who
      // were already up there, fanned around him rather than stacked on the same square metre.
      // A big one is everybody, packed in on him.
      const near = cu.map((p, i) => [i, Math.hypot(p.x - sc.x, p.y - sc.y)])
                     .filter(([i, d]) => cu[i] !== sc && !cu[i].off && cu[i].pos !== "GK" && (big || d < CFG.spCelebR))
                     .sort((a, b) => a[1] - b[1]).slice(0, big ? 10 : rout ? CFG.celebRoutN : CFG.spCelebN);
      const gap = big ? CFG.celebBigGap : CFG.spCelebGap;
      near.forEach(([i], k) => {
        const p = cu[i], a2 = k * 2.1 + spRnd(sp, 90 + k), rr = gap * (1 + Math.floor(k / 5) * 0.8);
        p._tx = clampX(sp.celeb.rx + Math.cos(a2) * rr);
        p._ty = clampY(sp.celeb.ry + Math.sin(a2) * rr);
        p._spSet = true; p._closing = true; p._celeb = true;
      });

    }
  }

  // ---- the taker. A corner or a free kick is STRUCK, so he backs off the ball and to one side and
  // then runs at it; everything else he simply stands over.
  const taker = us[sp.ti];
  if (taker) {
    // Standing over it: mid run-up, or playing it quickly, which has no run-up at all. Without the
    // quick case he was sent BACKWARDS for a run-up he was never going to take, so he could never
    // satisfy a readiness check measured against the ball and the restart hung -- ball in play fell
    // from 83% to 17% and every count in the match with it.
    if (sp.run || sp.quick) { taker._tx = sp.x; taker._ty = sp.y; }
    else if (sp.kind === "corner" || sp.kind === "freekick" || sp.kind === "penalty") {
      // Back along the line he means to hit it, and off to the side his kicking foot wants.
      const ax = gx - sp.x, ay = ME_HALF_W - sp.y, al = Math.hypot(ax, ay) || 1;
      const ux = ax / al, uy = ay / al, foot = meFoot(taker);
      taker._tx = clampX(sp.x - ux * CFG.spRunup - uy * foot * CFG.spRunupSide);
      taker._ty = clampY(sp.y - uy * CFG.spRunup + ux * foot * CFG.spRunupSide);
    } else {
      const ang = sp.kind === "throw" ? (sp.y < ME_HALF_W ? Math.PI / 2 : -Math.PI / 2) : Math.atan2(0, dir);
      taker._tx = clampX(sp.x - Math.cos(ang) * CFG.spBehind);
      taker._ty = clampY(sp.y - Math.sin(ang) * CFG.spBehind);
    }
    taker._spSet = true; taker._closing = true;
  }

  // ---- A PENALTY empties the box. Nobody but the taker and the keeper may be inside the area,
  // within 9.15 m of the spot, or ahead of the ball, so the other twenty wait on the arc behind it.
  if (sp.kind === "penalty") {
    const gkD = meKeeper(them);
    if (gkD) { gkD._tx = clampX(gx - dir * 0.3); gkD._ty = ME_HALF_W; gkD._spSet = true; gkD._closing = true; }
    const taker = us[sp.ti];
    // The taker waits behind the spot rather than on it: standing on the ball put him inside the
    // area for the readiness test and, on the replay, in the middle of a box that is supposed to
    // be empty. meSPTake's run-up brings him in.
    if (taker && !taker.off && !sp.run) {
      taker._tx = clampX(sp.x - dir * CFG.spRunup);
      taker._ty = clampY(sp.y);
      taker._spSet = true; taker._closing = true;
    }
    // WHERE EVERYONE WAITS, decided once (CFG.spPenGap and the rest): the deepest of the side taking it near halfway, the
    // other side's front men with them, and everyone else in pairs on the edge of the area either side of the D, the
    // defender of each pair on the inside, one of the takers' side on the D itself for the ball that comes out.
    if (!sp.penAt) {
      sp.penAt = {};
      const key = (q) => (us.includes(q) ? "h" : "a") + (us.includes(q) ? us : them).indexOf(q);
      const put = (q, xy) => { sp.penAt[key(q)] = xy; };
      const out = (ps) => ps.filter(q => q && !q.off && q.pos !== "GK" && q !== taker);
      const atk = out(us).sort((a, b) => (a._bd0 ?? 40) - (b._bd0 ?? 40)), def = out(them).sort((a, b) => (b._bd0 ?? 40) - (a._bd0 ?? 40));
      const back = atk.splice(0, Math.min(CFG.spPenBackN, Math.max(0, atk.length - 3)));
      const up = def.splice(0, Math.min(CFG.spPenUpN, Math.max(0, def.length - 3)));
      back.forEach((q, n) => put(q, [PITCH_L / 2 + dir * 7, ME_HALF_W + (n - (back.length - 1) / 2) * 12 + spJ(sp, 120 + n)]));
      up.forEach((q, n) => put(q, [PITCH_L / 2 + dir * 3, ME_HALF_W + (n - (up.length - 1) / 2) * 10 - 4 + spJ(sp, 130 + n)]));
      // The D: the best striker of a ball left, for the one that comes out.
      if (atk.length > 2) { const fk = CFG.farOn ? "far" : "shoot"; let bi = 0; atk.forEach((q, n) => { if (meAttrs(q)[fk] > meAttrs(atk[bi])[fk]) bi = n; });
        const [dq] = atk.splice(bi, 1); put(dq, [gx - dir * (11 + 10.4), ME_HALF_W + spJ(sp, 140)]); }
      // Pairs either side of the D, nearest the spot first, a second rank two metres back once a side's edge is full.
      const g = CFG.spPenGap, slotsFor = (n) => { const r = [];
        for (let k = 0; r.length < n; k++) { const sgn = k % 2 ? 1 : -1, rank = Math.floor(k / 2), row = Math.floor(rank / 5), col = rank % 5;
          const y0 = CFG.spPenEdgeY + row * 0.6 + col * (2 * g + 0.5), ex = gx - dir * (17.2 + row * 2);
          r.push([[ex, ME_HALF_W + sgn * y0], [ex, ME_HALF_W + sgn * (y0 + g)]]); } return r; };
      const P = slotsFor(Math.max(atk.length, def.length));
      // Each man to the pair nearest where he stands, so nobody crosses the box to his place.
      const used = new Set(), placeIn = (list, inner) => { for (const q of list) { let bi = -1, bd = Infinity;
          for (let k = 0; k < P.length; k++) { if (used.has(k + (inner ? 0 : 1000))) continue;
            const [x0, y0] = P[k][inner ? 0 : 1], dd = Math.hypot(q.x - x0, q.y - y0); if (dd < bd) { bd = dd; bi = k; } }
          if (bi < 0) continue; used.add(bi + (inner ? 0 : 1000));
          const [x0, y0] = P[bi][inner ? 0 : 1]; put(q, [x0 - dir * Math.abs(spJ(sp, 150 + bi + (inner ? 0 : 50))) * 0.7, y0 + spJ(sp, 200 + bi) * 0.2]); } };
      placeIn(def, true); placeIn(atk, false);
    }
    for (const sd of ME_SIDES) for (const p of s.players[sd]) {
      // EVERYONE is claimed, _spSet or not. A penalty won at a corner arrives with half the box
      // still carrying the corner's _spSet flags, and honouring them left those men standing on
      // the goal line through the kick. Only the taker and the defending keeper keep the spots
      // this branch just gave them.
      if (p.off || p === taker || p === gkD) continue;
      // A SHOOTOUT's other eighteen wait in the centre circle (match.ts mePkLineUp) and stay there.
      if (mp._pk) { p._tx = p.x; p._ty = p.y; p._spSet = true; continue; }
      // THE OTHER KEEPER STAYS AT HIS OWN END. This loop runs over BOTH sides and only the defending
      // goalkeeper had been marked _spSet already, so the attacking side's keeper fell through into
      // the arc of men around the box and trotted seventy metres up the pitch for a penalty.
      if (p.pos === "GK") {
        p._tx = clampX(meGoalX(meOther(sd)) + meDir(sd) * 2);
        p._ty = ME_HALF_W; p._spSet = true; continue;
      }
      // A man on an active RUN is steered by meRuns, which overrides the mark he is given here --
      // the one intruder left in a sixteen-penalty sweep was a forward still running the move the
      // foul interrupted. The run is cancelled with the whistle.
      p._run = null; p._runT = 0; p._cool = 0;
      const at = sp.penAt[(sd === side ? "h" : "a") + s.players[sd].indexOf(p)] || [sp.x - dir * CFG.spPenBack, ME_HALF_W];
      p._tx = clampX(at[0]); p._ty = clampY(at[1]);
      p._spSet = true; p._closing = true;
      // ...and anyone still inside the area is WALKED out by the referee, not asked. The pair
      // involved in the foul freeze where the whistle caught them -- the fouled man down, the
      // fouler over him -- and the ordinary mover never shifts them, so the kick used to go with
      // both of them on the goal line. Direct displacement cannot be refused by whatever froze
      // them, and at a stride a slice they clear the box well inside the referee's patience.
      // ...only the two the whistle froze, and at a walk: everyone else walks out of it himself.
      // ...and only where the law has him out of: the area itself and ten metres of the spot, the same lines the kick
      // waits on (meSPReady). The rule reached half a metre further than either, and the marks nearest the D stood in
      // that half metre: each time the man on one came to rest he was shoved off it and walked back (22 Nov 2026).
      const _inArea = Math.abs(p.x - gx) < 16.5 && Math.abs(p.y - ME_HALF_W) < 20.16;
      if ((_inArea || Math.hypot(p.x - sp.x, p.y - sp.y) < 10) && Math.hypot(p.vx || 0, p.vy || 0) < 0.02 && sp.t > 2) {
        let _dx = p._tx - p.x, _dy = p._ty - p.y, _dd = Math.hypot(_dx, _dy);
        // Two men frozen on the SAME point -- the fouler standing over the man he fouled -- have
        // the same target and the same zero-length vector, so neither could be walked anywhere.
        // Push them straight out of the area instead, and fan them apart on the way.
        if (_dd < 0.05) { _dx = -dir * 1; _dy = (p.y < ME_HALF_W ? -1 : 1) * 0.4 + (sd === sp.side ? 0.01 : -0.01); _dd = Math.hypot(_dx, _dy); }
        const _st = Math.min(_dd, 0.45);
        p.x += _dx / _dd * _st; p.y += _dy / _dd * _st;
        p.vx = 0; p.vy = 0;
      }
    }
    return;
  }

  // ---- the attacking side
  const free = us.map((p, i) => i).filter(i => !us[i]._spSet && us[i].pos !== "GK");
  const place = (i, tx, ty) => { const p = us[i]; p._tx = clampX(tx); p._ty = clampY(ty); p._spSet = true; p._closing = true; };
  // Pick the man whose natural role best suits a spot: nearest by current position, so nobody
  // crosses the whole pitch when somebody else is already there.
  // THE COMMENT ABOVE WAS A LIE FOR AS LONG AS THIS EXISTED: it promised the man whose natural role
  // best suits a spot, and then picked purely on who was standing nearest. So the near post at a
  // corner went to whichever full-back happened to be closest and a centre-half took the short one.
  // Nobody was ever chosen for the job, which is most of why the restarts looked wrong.
  // Distance still decides most of it -- nobody crosses the pitch for a mark somebody else can fill
  // -- but the right KIND of player is worth a few metres of walking, and `want` names which kind.
  // strength IS the aerial attribute here: meAerial reads nothing else.
  const take = (tx, ty, want) => {
    let bi = -1, bs = Infinity;
    for (const i of free) { if (us[i]._spSet) continue;
      const q = us[i], d = Math.hypot(q.x - tx, q.y - ty);
      const fit = want ? Math.max(0, Math.min(1, (meAttrs(q)[want] - 60) / 39)) : 0;
      const sc = d - fit * CFG.spRoleW;
      if (sc < bs) { bs = sc; bi = i; } }
    if (bi >= 0) place(bi, tx, ty);
    return bi;
  };

  const marks = [];
  if (!duked) {
  const targets = [];
  if (sp.kind === "corner") {
    const nearSide = sp.y < ME_HALF_W ? -1 : 1;
    if (sp.v === 0) {                                                // spread across the six-yard box
      targets.push([gx - dir * 5.0, ME_HALF_W + nearSide * 5.0].concat('strength'));    // near post
      targets.push([gx - dir * 10.5, ME_HALF_W + nearSide * 1.0].concat('strength'));   // penalty spot
      targets.push([gx - dir * 6.0, ME_HALF_W - nearSide * 5.5].concat('strength'));    // far post
      targets.push([gx - dir * 19.0, ME_HALF_W].concat(CFG.farOn ? 'far' : 'shoot'));   // edge, for the cut-back: the best striker of a ball from there
      targets.push([sp.x - dir * 7.0, sp.y - nearSide * 5.0].concat('pass'));       // short
    } else if (sp.v === 1) {                                         // flooding the near post
      targets.push([gx - dir * 4.0, ME_HALF_W + nearSide * 6.5].concat('strength'));
      targets.push([gx - dir * 5.5, ME_HALF_W + nearSide * 2.5].concat('strength'));
      targets.push([gx - dir * 9.5, ME_HALF_W + nearSide * 4.5].concat('strength'));
      targets.push([gx - dir * 16.0, ME_HALF_W + nearSide * 3.0].concat(CFG.farOn ? 'far' : 'shoot'));
      targets.push([sp.x - dir * 6.0, sp.y - nearSide * 4.0].concat('pass'));
    } else {                                                         // held at the back post
      targets.push([gx - dir * 6.5, ME_HALF_W - nearSide * 7.0].concat('strength'));
      targets.push([gx - dir * 11.0, ME_HALF_W - nearSide * 3.0].concat('strength'));
      targets.push([gx - dir * 5.0, ME_HALF_W + nearSide * 4.0].concat('strength'));
      targets.push([gx - dir * 20.0, ME_HALF_W - nearSide * 2.0].concat(CFG.farOn ? 'far' : 'shoot'));
      targets.push([sp.x - dir * 9.5, sp.y - nearSide * 6.5].concat('pass'));
    }
  } else if (sp.kind === "goalkick") {
    const long = (st.gkDist || 0) > 0;
    if (long) {
      targets.push([own + dir * 62, ME_HALF_W - 8].concat('strength'));
      targets.push([own + dir * 62, ME_HALF_W + 8].concat('strength'));
      targets.push([own + dir * 48, ME_HALF_W].concat('strength'));
    } else {
      targets.push([own + dir * 14, 8].concat('pace'));                             // full-backs wide and short
      targets.push([own + dir * 14, PITCH_W - 8].concat('pace'));
      targets.push([own + dir * 24, ME_HALF_W - 7]);
      targets.push([own + dir * 24, ME_HALF_W + 7]);
    }
  } else if (sp.kind === "throw") {
    const inw = sp.y < ME_HALF_W ? 1 : -1;
    targets.push([sp.x + dir * 6, sp.y + inw * 3].concat('pace'));                  // short, down the line
    targets.push([sp.x - dir * 5, sp.y + inw * 5]);                  // back inside
    targets.push([sp.x + dir * 12, sp.y + inw * 9].concat('pace'));                 // longer, infield
  } else if (sp.kind === "kickoff") {
    targets.push([PITCH_L / 2 - dir * 3, ME_HALF_W + 2]);            // the partner
  } else {                                                            // free kick
    const shooting = Math.abs(gx - sp.x) < CFG.spShootRange;
    if (shooting) {
      targets.push([gx - dir * 8, ME_HALF_W - 6].concat('strength'));
      targets.push([gx - dir * 8, ME_HALF_W + 6].concat('strength'));
      targets.push([gx - dir * 13, ME_HALF_W].concat('shoot'));
      targets.push([sp.x - dir * 2, sp.y + 3]);                      // over the ball with him
    } else {
      targets.push([sp.x + dir * 16, sp.y - 10]);
      targets.push([sp.x + dir * 16, sp.y + 10]);
      targets.push([sp.x + dir * 26, ME_HALF_W]);
    }
  }
  // Nobody stands on a coordinate. Scatter is applied here rather than inside each routine so it
  // covers every restart at once, and it is a function of the mark's index so it does not move
  // underneath a man who is already walking to it.
  for (let k2 = 0; k2 < targets.length; k2++) {
    targets[k2][0] += spJ(sp, 10 + k2); targets[k2][1] += spJ(sp, 40 + k2);
  }
  // THE BIG MEN GO UP FOR CORNERS. take() weighs fitness against walking distance, and a centre-half
  // starts forty metres from the box -- so the aerial marks always went to whichever midfielder was
  // nearest and the side's best headers never came up at all. Measured: defenders won the first
  // contact on corners 94-37, and 8 header shots in 339 corners. The prime aerial marks are now
  // handed to the strongest men on the pitch outright, distance be damned, which is exactly what a
  // real corner does; everyone else still takes marks by the normal rule.
  if (sp.kind === "corner") {
    const prime = targets.filter(t => t[2] === "strength").slice(0, CFG.spCornerUp);
    const bigs = free.filter(i => !us[i]._spSet)
      .sort((a2, b2) => meAttrs(us[b2]).strength - meAttrs(us[a2]).strength);
    prime.forEach((t, k2) => {
      if (bigs[k2] !== undefined) { place(bigs[k2], t[0], t[1]); marks.push([us[bigs[k2]], t]); t._up = 1; }
    });
  }
  for (const t of targets) { if (t._up) continue;
    const i = take(t[0], t[1], t[2]); if (i >= 0) marks.push([us[i], t]); }
  // Anybody left holds a sensible shape: behind the ball for a defensive restart, up for an
  // attacking one, and never all in the same place.
  let k = 0;
  for (const i of free) {
    if (us[i]._spSet) continue;
    const p = us[i];
    // A KICKOFF IS A TEAM STANDING IN ITS SHAPE, and this put nine of them on a zigzag ladder:
    // ME_HALF_W +/- (7 + k*3), alternating, which ignores _bw0 completely -- so the left-back could
    // line up on the right and the whole side fanned out in a widening V. Depth already came from
    // the formation; width simply never did. _bw0 is his slot and it is on the player already.
    // 0.5 rather than 0.45 + 18: everyone must be in their own half at a kickoff, and _bd0 runs to
    // about 95, so half of it is the compression that guarantees it.
    const shape = sp.kind === "goalkick" || sp.kind === "kickoff";
    // A GOAL KICK IS NOT A KICKOFF. Halving formation depth is the kickoff's own-half law; applied
    // to a goal kick it stood the centre-halves at _bd0 * 0.5 = five or six metres -- level with
    // the ball at 5.5 and square in front of the goal mouth -- where the take's nearest-man draw
    // then aimed the kick at them. That is the whole own-goal-from-a-goal-kick chain: a 6 m/s
    // floor-speed ball struck goalward at a man standing on his own six-yard line. Nobody stands
    // goal-side of a goal kick; the leftovers hold at least gkShapeMin, which is where a back four
    // actually receives one.
    const base = sp.kind === "kickoff" ? own + dir * koDepth(p._bd0)
      : shape
      ? own + dir * Math.max(sp.kind === "goalkick" ? CFG.gkShapeMin : 0,
                             (p._bd0 ?? 40) * 0.5
                             + (sp.kind === "goalkick" ? (st.gkDist || 0) * CFG.gkShapePush : 0))
      : sp.x - dir * (10 + k * 7);
    const wide = shape ? (p._bw0 ?? ME_HALF_W)
                       : ME_HALF_W + ((k % 2 ? 1 : -1) * (7 + k * 3));
    place(i, base + spJ(sp, 60 + k), wide + spJ(sp, 70 + k));
    k++;
  }
  }

  // ---- the defending side
  const dfree = them.map((p, i) => i).filter(i => them[i].pos !== "GK" && !them[i].off);
  const dplace = (i, tx, ty) => { const p = them[i]; p._tx = clampX(tx); p._ty = clampY(ty); p._spSet = true; p._closing = true; };
  const dtake = (tx, ty) => {
    let bi = -1, bd = Infinity;
    for (const i of dfree) { if (them[i]._spSet) continue;
      const d = Math.hypot(them[i].x - tx, them[i].y - ty); if (d < bd) { bd = d; bi = i; } }
    if (bi >= 0) dplace(bi, tx, ty);
    return bi;
  };
  const gk = meKeeper(them);
  if (gk) {
    if (sp.kind === "corner") { gk._tx = clampX(gx - dir * 1.4); gk._ty = ME_HALF_W - (sp.y < ME_HALF_W ? -1 : 1) * 1.5; }
    // (On his line for a free kick that can be struck at goal: two metres out, a ball dipping under the bar went over
    // him. Cloud run 45080909054 and 600 staged kicks: two in three of those arriving above 1.8 m went in, from the
    // middle of the goal as often as the corner.)
    else { gk._tx = clampX(gx - dir * (sp.kind === "freekick" && meFkAtGoal(gx, sp.x, sp.y) ? CFG.spFkGkOut : 2.0)); gk._ty = ME_HALF_W; }
    gk._spSet = true; gk._closing = true;
  }
  if (!duked && sp.kind === "corner") {
    const nearSide = sp.y < ME_HALF_W ? -1 : 1;
    // Both posts covered, the near one only, or neither and everybody picks a man up instead.
    if (sp.v !== 2) dtake(gx - dir * 0.8, ME_HALF_W + nearSide * 3.4);
    if (sp.v === 0) dtake(gx - dir * 0.8, ME_HALF_W - nearSide * 3.4);
  } else if (sp.kind === "freekick" && !sp.quick && meFkWallN(gx, sp.x, sp.y)) {
    // A WALL, ten yards off the ball, as many men as where it is calls for (meFkWallN). The end man stands on the line to
    // just outside the near post and the rest build in toward the middle: the wall takes the near side, the keeper the far.
    // From the middle it is centred on the goal.
    const wall = meFkWallN(gx, sp.x, sp.y), dy0 = sp.y - ME_HALF_W, sgn = Math.abs(dy0) < 1.5 ? 0 : Math.sign(dy0);
    const ayW = ME_HALF_W + sgn * (GOAL_HALF_W + 0.4);
    const bx2 = gx - sp.x, by2 = ayW - sp.y, bl = Math.hypot(bx2, by2) || 1, ux = bx2 / bl, uy = by2 / bl;
    // the perpendicular pointing toward the middle of the goal
    let px = -uy, py = ux;
    if (sgn && (px * 0 + py * (ME_HALF_W - ayW)) < 0) { px = -px; py = -py; }
    for (let w = 0; w < wall; w++) {
      const off = sgn ? w * 0.6 : (w - (wall - 1) / 2) * 0.6;
      const wi = dtake(sp.x + ux * CFG.spWallDist + px * off, sp.y + uy * CFG.spWallDist + py * off);
      if (wi >= 0) them[wi]._wall = true;
    }
  }
  // Everyone else picks up whoever is standing in a dangerous place, goal-side of him.
  // PICK UP EVERYBODY WORTH PICKING UP. At 30 m only the men already in the box were marked, so the
  // rest of the attack stood in one group and the rest of the defence in another -- two tidy blocks
  // with a corridor between them, which is not what a set piece looks like from above. 40 m reaches
  // the edge-of-box and cut-back marks as well, and the pairs are goal-side and a stride off, so the
  // two sides end up interleaved the way they actually stand.
  if (!duked) {
  for (const [man] of marks) {
    if (Math.abs(gx - man._tx) > 40) continue;
    dtake(man._tx + dir * 1.1, man._ty + (man._ty < ME_HALF_W ? -0.9 : 0.9));
  }
  let dk = 0;
  for (const i of dfree) {
    if (them[i]._spSet) continue;
    const p = them[i];
    // A BACK LINE, NOT A CONE. This receded (14, 22, 30, 38 m from goal) and widened (+/-8, 11, 14,
    // 17) at the same time, which draws a V opening away from the keeper -- a shape no side has ever
    // defended a free kick in. Men who are not in the wall and not marking anybody drop into a flat
    // line at their OWN formation width, with a second line behind the first once four are used.
    // At a kickoff or a goal kick they are not defending a restart at all, they are just standing in
    // their shape, so they take formation depth too.
    const shape2 = sp.kind === "kickoff" || sp.kind === "goalkick";
    // HOW DEEP THE LINE SITS IS A TACTIC. A flat 13 m meant every side defended a free kick from the
    // same distance, so a team told to hold a high line dropped onto its own six-yard box like a bus
    // and the gap between the two sides was the same whoever was playing. dst is the DEFENDING
    // side's own strategy -- st above belongs to the side taking it.
    const dst = s.strategy?.[opp] || {};
    const dLine = 13 + (dst.defLine || 0) * CFG.spLineStep;
    // NOBODY RETREATS TO HIS OWN HALF FOR A GOAL KICK. The kickoff's half-depth law was applied
    // here too, so the defending side's striker stood 46 m from his own goal -- fifty-nine from
    // the ball -- and the whole side sprinted back out the moment it was struck. The only law a
    // goal kick has is the penalty area: the side stands in nearly its full shape, the front men
    // on the edge of the taker's box, which is what pressing a goal kick is.
    // ...AND A FREE KICK'S LINE IS ANCHORED TO THE BALL. dLine alone sent every leftover to his
    // own box for a free kick at halfway -- retreat, then rush back out, the same artificial
    // pulse. The block holds spDropBack goal-side of the ball wherever the ball is; a kick in
    // shooting range still gets the old deep line, because there dLine wins the max().
    let base;
    // The side waiting for a kickoff keeps out of the circle by standing off it: its central men ten metres back, only
    // the wide men up to halfway, instead of every forward and midfielder ringing the circle's edge.
    // ...AND KEEPS ITS DEPTH. It stood at the kicking side's depths, so its back line was as high as theirs and every
    // central man from midfield up was pushed onto the same line ten metres off: a side nine metres deep. Its distances
    // off halfway are the kickers' stretched by koWait, the front men held off the circle as before.
    if (sp.kind === "kickoff") base = gx - dir * (PITCH_L / 2 - Math.max(
      Math.abs((p._bw0 ?? ME_HALF_W) - ME_HALF_W) < 12 ? 10.2 : 3, CFG.koWait * (PITCH_L / 2 - koDepth(p._bd0))));
    else if (sp.kind === "goalkick")
      base = gx - dir * Math.min(PITCH_L - 17.5, (p._bd0 ?? 40) * CFG.spGkDefScale);
    else {
      const bDep = Math.abs(sp.x - gx);
      base = gx - dir * (Math.max(dLine, bDep - CFG.spDropBack) + Math.floor(dk / 4) * 7);
    }
    dplace(i, base + spJ(sp, 80 + dk), (p._bw0 ?? ME_HALF_W) + spJ(sp, 85 + dk));
    dk++;
  }
  }
  // TEN YARDS. The wall was the only part of the defending side that knew the ball had to be given
  // room -- everybody else was placed by his own rule and several of them landed inside it. A free
  // kick from twenty-four metres put the second line of leftovers on their own thirteen and twenty,
  // which is four metres in FRONT of the ball, and a centre-half standing there is simply in the
  // way: measured, the tenth percentile of every free kick blocked was struck into a body 5.1 m
  // out, well short of the wall's 9.15. The referee moves them back, so this does.
  // THE AREA IS EMPTY AT A GOAL KICK -- the law, now that the brains bring pressers to the edge
  // of the box instead of a script keeping everyone away. Targets inside the taker's area are
  // clamped to its edge; the keepOut radius below handles the other kinds.
  if (sp.kind === "goalkick") for (const p of them) {
    if (p.off || p.pos === "GK") continue;
    const txv = p._tx ?? p.x, tyv = p._ty ?? p.y;
    if (Math.abs(txv - own) < 17.5 && Math.abs(tyv - ME_HALF_W) < 20.8) {
      p._tx = clampX(own + dir * 18); p._ty = clampY(tyv); p._closing = true;
    }
  }
  const keepOut = CFG.spKeepOut[sp.kind];
  if (keepOut) for (const p of them) {
    if (p.off || p.pos === "GK") continue;
    const dx2 = (p._tx ?? p.x) - sp.x, dy2 = (p._ty ?? p.y) - sp.y;
    const d2 = Math.hypot(dx2, dy2);
    if (d2 >= keepOut) continue;
    // Straight back from the ball, or toward his own goal if he is standing on it.
    const ux = d2 > 0.05 ? dx2 / d2 : (gx - sp.x) / (Math.abs(gx - sp.x) || 1);
    const uy = d2 > 0.05 ? dy2 / d2 : 0;
    p._tx = clampX(sp.x + ux * keepOut); p._ty = clampY(sp.y + uy * keepOut);
    p._closing = true;
  }
  // Both sides stay in their own half for a kickoff, and out of the circle.
  if (sp.kind === "kickoff") {
    for (const sd of ME_SIDES) {
      const d2 = meDir(sd), mine = sd === side;
      for (const p of s.players[sd]) {
        if (mine && p === taker) continue;
        if (p._celeb) continue;                       // he is not at the kickoff yet
        if ((p._tx - PITCH_L / 2) * d2 > 0) p._tx = PITCH_L / 2 - d2 * 2;
        if (!mine && Math.hypot(p._tx - PITCH_L / 2, p._ty - ME_HALF_W) < 9.2) {
          const a2 = Math.atan2(p._ty - ME_HALF_W, p._tx - PITCH_L / 2) || Math.PI;
          p._tx = PITCH_L / 2 + Math.cos(a2) * 9.6; p._ty = ME_HALF_W + Math.sin(a2) * 9.6;
        }
      }
    }
  }
}

/** Are they set? The taker has to be over it; most of the rest have to be roughly where they belong.
 *  A hard cap stops a restart hanging on one man jogging in from the far corner. */
export function meSPReady(s) {
  const mp = s.mePos, sp = mp.sp; if (!sp) return false;
  if (sp.t < (sp.minT ?? CFG.spMinT)) return false;
  // A PENALTY WAITS FOR AN EMPTY BOX. The arc targets were always legal; what the replays kept
  // catching was the kick going while men who had been in the box for the corner that won it were
  // still jogging back out -- the referee here blows the moment the taker is set, and a real one
  // does not. Nobody but the taker and the keepers may be inside the area or within 10 m of the
  // spot when it is struck; the hard cap above still breaks a genuine deadlock.
  if (sp.kind === "penalty" && !sp.run && sp.t < (sp.minT ?? CFG.spMinT) + 150) {
    const _gx = meGoalX(sp.side), _boxW = 20.16;
    for (const sd of ME_SIDES) for (const q of s.players[sd]) {
      if (!q || q.off || q.pos === "GK") continue;
      if (sd === sp.side && s.players[sd][sp.ti] === q) continue;
      const inArea = Math.abs(q.x - _gx) < 16.5 && Math.abs(q.y - ME_HALF_W) < _boxW;
      if (inArea || Math.hypot(q.x - sp.x, q.y - sp.y) < 10) {
        // Harness-only: name the man refusing the pen at mid-ceremony -- who he is, where he
        // stands, and where his own target is. See the __pen gate in meSPTake.
        if (globalThis.__pen && sp.t === 100) globalThis.__pen.push({ probe: 1, sd,
          pos: q.pos, qx: +q.x.toFixed(1), qy: +q.y.toFixed(1),
          tx: +(q._tx ?? -1).toFixed(1), ty: +(q._ty ?? -1).toFixed(1),
          dTx: +Math.hypot(q.x - (q._tx ?? q.x), q.y - (q._ty ?? q.y)).toFixed(1),
          runT: q._runT || 0, spSet: q._spSet ? 1 : 0, closing: q._closing ? 1 : 0 });
        return false;
      }
    }
    // ...and the taker's own progress at the same instant, for the runs the box wait passes.
    if (globalThis.__pen && sp.t === 100) {
      const _tk = s.players[sp.side][sp.ti];
      if (_tk) globalThis.__pen.push({ probe: 2, tD: +Math.hypot(_tk.x - sp.x, _tk.y - sp.y).toFixed(1),
        dTx: +Math.hypot(_tk.x - (_tk._tx ?? _tk.x), _tk.y - (_tk._ty ?? _tk.y)).toFixed(1),
        tx: +(_tk._tx ?? -1).toFixed(1), ty: +(_tk._ty ?? -1).toFixed(1),
        qx: +_tk.x.toFixed(1), qy: +_tk.y.toFixed(1), spSet: _tk._spSet ? 1 : 0 });
    }
  }

  const taker = s.players[sp.side][sp.ti];
  if (!taker) return true;
  // NOTHING MAY HANG A RESTART. meSPTake has a capT meant to force one when the players cannot
  // arrange themselves, but it sits BEHIND this gate and so could never be reached -- a restart
  // this refused was refused forever. Measured: a quick throw still live after 2809 slices
  // against a cap of 52, because the taker is marked BEHIND the touchline where a throw is taken
  // from, while the quick test measures him against a ball sitting on the line. He stood 6.3 m
  // outside a 1.75 m tolerance and the game stopped. The mark is arguably the bug, but the gate
  // having no ceiling is what turned it into a frozen match, and that is true of every kind.
  if (sp.t > (sp.maxT ?? CFG.spMaxTBy[sp.kind] ?? CFG.spMaxT) + 20) return true;
  // A MAN WHO CAME ON AT THIS STOPPAGE IS WAITED FOR (user, 16 October 2026: "Askurias didn't wait for Nichirin's subs to
  // get into position before taking a free kick"). He enters at halfway (match.ts meSub) and play resumes when he has
  // reached his place, whichever side he is on, quick or not; the ceiling above still breaks a wait that cannot end.
  const since = mp.tick - sp.t;
  for (const sd of ME_SIDES) for (const q of s.players[sd]) {
    if (!q || q.off || q._onAt == null || q._onAt < since) continue;
    if (Math.hypot(q.x - (q._tx ?? q.x), q.y - (q._ty ?? q.y)) > CFG.spTol) return false;
  }
  // Taken quickly: the only man who has to be anywhere is the one taking it. Everybody else is
  // wherever the whistle left them, which is exactly the point of playing it before they set.
  if (sp.quick) return Math.hypot(taker.x - sp.x, taker.y - sp.y) < CFG.spTakerTol * 2.5;
  // A GOAL KICK IS NOT A CEREMONY. The keeper has the ball in his hands and the whole point of a
  // short one is that it goes before the other side has set -- waiting on ten outfielders to trot
  // onto their marks is what made every goal kick in the match look identical. He needs to be at the
  // ball and nothing else; the shape can arrive around him or not.
  // ...but a planned one (meGkPlan) waits for the men it is for, as far as the ordinary cap: a centre-back is not yet at
  // the corner of the box, the target man is not yet up.
  if (sp.kind === "goalkick") {
    if (Math.hypot(taker.x - sp.x, taker.y - sp.y) >= CFG.spTakerTol * 2.5) return false;
    if (sp.gk && sp.t <= (sp.maxT ?? CFG.spMaxTBy.goalkick ?? CFG.spMaxT))
      for (const j of sp.gk.want) { const q = s.players[sp.side][j];
        if (q && !q.off && Math.hypot(q.x - (q._tx ?? q.x), q.y - (q._ty ?? q.y)) > CFG.spTol) return false; }
    return true;
  }
  const struck = sp.kind === "corner" || sp.kind === "freekick" || sp.kind === "penalty";
  // Second phase: he has started his run-up, and it is struck the moment he reaches the ball.
  // (Fourteen slices from when the run-up began, not from the ordinary cap: a restart that waits past that cap, a
  // penalty or a walled free kick, was struck the instant its run-up was called, with the taker three metres off it.)
  if (sp.run) { if (sp.runAt == null) sp.runAt = sp.t;
    return Math.hypot(taker.x - sp.x, taker.y - sp.y) < CFG.spRunTol || sp.t > Math.max(CFG.spMaxT, sp.runAt) + 14; }
  // Out of patience. A struck restart still gets its run-up -- waiting on the last man to trot into
  // the box must not turn a corner into a shot from a standstill, which is what it did.
  // PER KIND. One global cap said a penalty and a throw-in deserve the same eight seconds, and
  // measured, 53% of penalties were taken because the referee gave up rather than because twenty men
  // had cleared the area -- while still finishing quicker than the real thing. A throw-in does not
  // need the patience a penalty does, and a penalty cannot be rushed at a throw-in's pace.
  const capT = sp.kind === "kickoff" ? CFG.spKickoffMaxT
             : (sp.maxT ?? CFG.spMaxTBy[sp.kind] ?? CFG.spMaxT);
  if (sp.t > capT) { if (struck) { sp.run = 1; return false; } return true; }
  // First phase: he has to be on his mark, and so does everyone whose job is near this restart.
  if (Math.hypot(taker.x - (taker._tx ?? sp.x), taker.y - (taker._ty ?? sp.y)) > CFG.spTakerTol) return false;
  // The duked kinds wait for NOBODY but the taker: there are no marks to be set on -- both sides
  // are positioning themselves live -- so the crowd fraction below would count men against brain
  // targets that move every slice and the restart would hang. The minT floor above still gives
  // the walk its time, and a struck kind still gets its run-up.
  // ...A CORNER STILL WAITS FOR ITS BOX, though, and dropping that wait with the choreography is
  // what emptied it: the delivery went the moment the taker reached the flag, forty metres before
  // his own big men arrived. Measured, 23% of corners were swung into an EMPTY box and the mean
  // was 2.63 attackers in it against the five the box duty sends. The old crowd fraction cannot
  // be used -- it counts men against brain targets that move every slice -- but the FOOTBALLING
  // condition can be asked directly, and it is the one a real taker waits on: are my men up?
  // spMaxTBy.corner still forces it away, so nothing can hang.
  if (sp.kind === "corner") {
    const gxR = meGoalX(sp.side), usR = s.players[sp.side];
    let inBox = 0;
    for (const q of usR) { if (q.off || q.pos === "GK" || q === taker) continue;
      if (Math.abs(q.x - gxR) < CFG.gkBoxR && Math.abs(q.y - ME_HALF_W) < CFG.boxHalfW) inBox++; }
    if (inBox < CFG.cnBoxReady) return false;
    // ...and the defenders too: waiting only for the attack meant the kick went while the
    // defending block was still jogging back from its midfield shape -- seven on three in the
    // area. The referee holds a corner for both sides; spMaxTBy.corner still forces it away.
    const themR = s.players[meOther(sp.side)];
    let defBox = 0;
    for (const q of themR) { if (q.off || q.pos === "GK") continue;
      if (Math.abs(q.x - gxR) < CFG.gkBoxR + 3 && Math.abs(q.y - ME_HALF_W) < CFG.boxHalfW + 3) defBox++; }
    if (defBox < CFG.cnDefReady) return false;
    if (struck) { sp.run = 1; return false; }
    return true;
  }
  if (sp.kind === "freekick") {
    // A FREE KICK WITH A WALL WAITS FOR IT (user, 23 November 2026: "they don't actually wait for people to be in
    // position before striking"). It went the moment the taker was on his mark, four to six seconds after the whistle:
    // traced over forty in shooting range, 27 were struck before the wall was built and 35 with a defender still inside
    // ten yards, which is most of why half of them hit somebody. The referee holds it until nobody is inside ten
    // yards, the wall stands on its marks, the keeper is set and the taker's own men are up; the cap above still
    // forces it away (spFkWallMaxT).
    const gxF = meGoalX(sp.side);
    if (meFkWallN(gxF, sp.x, sp.y)) {
      const themF = s.players[meOther(sp.side)];
      for (const q of themF) { if (q.off) continue;
        const off = Math.hypot(q.x - (q._tx ?? q.x), q.y - (q._ty ?? q.y));
        if (q.pos === "GK") { if (off > 1.5) return false; continue; }
        if (Math.hypot(q.x - sp.x, q.y - sp.y) < CFG.spWallDist - CFG.spFkWallTol) return false;
        if (q._wall && off > CFG.spFkWallTol) return false; }
      let up = 0;
      for (const q of s.players[sp.side]) { if (q.off || q.pos === "GK" || q === taker) continue;
        if (Math.abs(q.x - gxF) < CFG.gkBoxR + 6 && Math.abs(q.y - ME_HALF_W) < CFG.boxHalfW + 6) up++; }
      if (up < CFG.fkUpReady) return false;
    }
    if (struck) { sp.run = 1; return false; }
    return true;
  }
  // A SHOOTOUT KICK WAITS FOR NOBODY BUT THE TAKER. The check below wants most of the outfield
  // on its penalty-arc marks, and in a shootout the other eighteen are deliberately stood on the
  // halfway line -- so it could never pass and every kick sat out the full 140-slice ceiling
  // before being forced through. Measured at 144 slices a kick, thirty-six seconds of nothing.
  // The two men who matter are already checked: the taker here, the keeper on his line.
  if (mp._pk) return true;
  let set = 0, n = 0;
  for (const sd of ME_SIDES) for (const p of s.players[sd]) {
    // A man off the pitch never walks to his mark, so counting him could hold a restart to the cap.
    if (p === taker || p.off) continue;
    // A man whose job is nowhere near this restart does not hold it up -- except at a kickoff, where
    // the whole pitch has to be set and both sides in their own half before it can be taken.
    if (sp.kind !== "kickoff"
        && Math.hypot((p._tx ?? p.x) - sp.x, (p._ty ?? p.y) - sp.y) > CFG.spNearBall) continue;
    n++;
    if (Math.hypot(p.x - (p._tx ?? p.x), p.y - (p._ty ?? p.y)) < CFG.spTol) set++;
  }
  const frac = sp.kind === "kickoff" ? CFG.spKickoffFrac : CFG.spReadyFrac;
  if (!(n === 0 || set >= n * frac)) return false;
  // Everyone is set. If this one is struck he now runs at it; otherwise it is taken from a standstill.
  if (struck) { sp.run = 1; return false; }
  return true;
}

/** Take it. Each restart has its own delivery -- this is not the open-play decision code. */
export function meSPTake(s, rng, out, meBallTo, meEvt, meKickedBy, pick) {
  const mp = s.mePos, sp = mp.sp;
  const side = sp.side, us = s.players[side];
  const dir = meDir(side), gx = meGoalX(side);
  const taker = us[sp.ti] || us[0];
  const a = meAttrs(taker);
  mp.sp = null;
  meBallTo(s, side, sp.ti, sp.x, sp.y);
  // Pick the man it is aimed at: whoever the shape put in the best place for this restart.
  // A CORNER THAT ALWAYS FINDS THE SAME MAN IS THE SAME CORNER EVERY TIME, and this was an argmax:
  // nearest the goal, most central, no randomness anywhere. With the shape fixed the delivery was
  // fixed too, which is why every corner in a match looked like the one before it.
  // Now it is a weighted draw. Being well placed still dominates -- an exponential on the same value
  // keeps a man at the far post far likelier than one on the halfway line -- but who gets it varies,
  // and for a delivery into the box being able to head it is worth as much as standing in the right
  // spot. strength is the aerial attribute; meAerial reads nothing else.
  const into = sp.kind === "corner" || sp.kind === "freekick";
  const themT = s.players[meOther(side)] || [];
  // A LONG THROW IS A CORNER FROM THE TOUCHLINE: taken by a man who can reach the area, near enough
  // their line to reach it, it goes in there -- to the men in the box, scored the way a corner is.
  const inArea = (q) => Math.abs(gx - q.x) < 16.5 && Math.abs(q.y - ME_HALF_W) < 20.16;
  const longThrow = sp.kind === "throw" && Math.abs(gx - sp.x) < CFG.longThrowX
    && meAttrs(taker).strength >= CFG.longThrowStr
    && us.some((q, i) => i !== sp.ti && q && !q.off && q.pos !== "GK" && inArea(q)
                        && Math.hypot(q.x - sp.x, q.y - sp.y) <= CFG.longThrowMax);
  // THE PASS OUT OF A RESTART IS PRICED AS A PASS (mind/decide.ts mindRestart, the second brain): every team-mate on the
  // open-play passer's own arithmetic, the lane and the race to the ball included. The weighted draw below stays for the
  // deliveries -- a corner, a long throw, a free kick into the area -- and for the first brain.
  const toArea = sp.kind === "corner" || longThrow
    || (sp.kind === "freekick" && Math.abs(gx - sp.x) < CFG.spShootRange + 12);
  const priced = pick && !toArea && (sp.kind === "throw" || sp.kind === "goalkick" || sp.kind === "freekick")
    ? pick(s, sp) : null;
  if (globalThis.__spPick) globalThis.__spPick(sp, priced);       // harness-only: what the restart was priced at
  const cands = [];
  for (let i = 0; i < us.length && !priced; i++) {
    // A man parked off the pitch was the likeliest target for any throw-in taken near him.
    if (i === sp.ti || us[i].pos === "GK" || us[i].off) continue;
    // Never level with or behind the ball at a goal kick. The weighted draw below is exp(-d), so a
    // man standing two metres away owns it whoever else is free -- and a man behind the ball spot
    // is a pass struck at his own net. The shape floor above should leave nobody there; this is
    // the law for whoever ends up there anyway.
    if (sp.kind === "goalkick" && (us[i].x - sp.x) * dir < 3) continue;
    const q = us[i], d = Math.hypot(q.x - sp.x, q.y - sp.y);
    if (d > CFG.spMaxBall) continue;
    // A throw goes as far as an arm sends it, and a long one only into the area.
    if (sp.kind === "throw" && (longThrow ? !inArea(q) || d > CFG.longThrowMax : d > CFG.throwMax)) continue;
    // A CORNER IS NOT AIMED AT THE GOALMOUTH. The old value maximised proximity to the goal line
    // and the centre, which selects the man standing on the keeper -- and with the run and the
    // cross-over both pushing goalward on top, deliveries funnelled into the six-yard box where
    // the claim eats them. Real deliveries land in the scoring band around the spot, so a corner
    // scores its candidates by distance from cnAimD out, not by depth.
    // ...scored at where his RUN puts him at contact (the run fires at the strike and carries
    // spCornerRun metres goalward before the ball lands), not where he stands now.
    // A CORNER IS NOT AIMED AT THE GOALMOUTH. The old value maximised proximity to the goal line
    // and the centre, which selects the man standing on the keeper -- and with the run and the
    // cross-over both pushing goalward on top, deliveries funnelled into the six-yard box where
    // the claim eats them. Real deliveries land in the scoring band around the spot, so a corner
    // scores its candidates by where the RUN puts them at contact (the run fires at the strike
    // and carries spCornerRun metres goalward before the ball lands), against cnAimD.
    // A goal kick or a throw goes to a FREE man, not the near one: -d alone sent every goal
    // kick to the closest centre-back with a striker standing on his toes. Separation from the
    // nearest opponent buys distance at spFreeW per metre, capped so an empty far corner does
    // not outbid the whole midfield.
    // A DEEP FREE KICK IS A RESTART, NOT A DELIVERY. `into` lumped every free kick in with
    // corners and aimed at the goalmouth regardless of who stood there, so one taken inside a
    // side's own half was launched at a crowd. Only a kick within striking range of their goal
    // is a delivery; the rest are played to a free man like a goal kick.
    const deliv = sp.kind === "corner" || longThrow
      || (sp.kind === "freekick" && Math.abs(gx - sp.x) < CFG.spShootRange + 12);
    let sepT = 0;
    if (!deliv) {
      sepT = Infinity;
      for (const o of themT) { if (o.off) continue;
        const so = Math.hypot(o.x - q.x, o.y - q.y); if (so < sepT) sepT = so; }
      sepT = Math.min(sepT, 12);
    }
    // A GOAL KICK PLAYED SHORT GOES TO A FREE MAN. The draw favoured the nearest defender with a yard of
    // room, so a striker on a centre-half's shoulder got the ball given to him from a goal kick. A short
    // one needs gkFreeR of space; if nobody short has it, the kick goes long.
    if (sp.kind === "goalkick" && d < CFG.gkThrowMax && sepT < CFG.gkFreeR) continue;
    const v = sp.kind === "corner" || longThrow
      ? -Math.abs(Math.hypot(gx - q.x, ME_HALF_W - q.y) - CFG.spCornerRun - CFG.cnAimD)
        - Math.abs(q.y - ME_HALF_W) * 0.1
      : deliv ? -Math.abs(gx - q.x) - Math.abs(q.y - ME_HALF_W) * 0.35 : -d + sepT * CFG.spFreeW;
    let w = Math.exp(v * CFG.spAimSharp);
    if (into || longThrow) w *= (0.5 + meAttrs(q).strength / 99) * (1 + (meBadgeFx(q).spAir ?? 0));
    cands.push([i, w]);
  }
  let ti = priced ? priced.j : -1;
  // HIS BEST MAN IN THE AIR (23 November 2026, the rest of the manager rework): a corner or a long throw in a match with
  // managers is aimed at the side's best header among the men it can reach likelier than at anybody else (CFG.spBestHead).
  if (!priced && s.managers && !globalThis.__mgrOff?.sp && (sp.kind === "corner" || longThrow) && cands.length > 1) {
    let bc = null, ba = -Infinity;
    for (const c of cands) { const a = meAttrs(us[c[0]]).strength * (1 + (meBadgeFx(us[c[0]]).spAir ?? 0)); if (a > ba) { ba = a; bc = c; } }
    if (bc) bc[1] *= CFG.spBestHead;
  }
  if (!priced && cands.length) {
    let tw = 0; for (const c of cands) tw += c[1];
    let r = rng.u() * tw;
    for (const c of cands) { r -= c[1]; if (r <= 0) { ti = c[0]; break; } }
    if (ti < 0) ti = cands[cands.length - 1][0];
  }
  const them2 = s.players[meOther(side)];
  if (globalThis.__rst && ti >= 0) {
    let sepR = Infinity;
    for (const o of them2) { if (o.off) continue;
      const so = Math.hypot(o.x - us[ti].x, o.y - us[ti].y); if (so < sepR) sepR = so; }
    (globalThis.__rst[sp.kind] = globalThis.__rst[sp.kind] || []).push(+Math.min(sepR, 40).toFixed(1));
  }
  // Whether the keeper picks the right way. On a shot from open play he READS it -- the ball is
  // already gone and he is going with what he saw. On a penalty he is committing before it is
  // struck against a man who knows that, which is why a penalty is converted three times in four:
  // his rating buys him a little over a coin flip and no more.
  const gkRead = (aimY, base, skillW) => {
    const g = meKeeper(them2);
    if (!g) return;
    const ok = rng.u() < Math.min(0.97, base + meGkSkill(meAttrs(g)) * skillW);
    mp.shot.readY = ok ? aimY : ME_HALF_W - (aimY - ME_HALF_W);
  };
  const shooting = sp.kind === "freekick" && meFkAtGoal(gx, sp.x, sp.y);
  meKickedBy(mp, side, sp.ti);
  mp.idx = -1; mp.flight = true; mp.fside = side; mp.fj = ti; mp.lastSide = side; mp.passPending = null;
  mp.bpass = side;                                   // a restart is a kick or a throw: the back-pass law holds

  // The penalty has to sit BELOW the line above. Returning before it left mp.idx pointing at the
  // taker, so for one slice the ball counted as still being at his feet -- and the keeper's read
  // branch is inside `if (mp.idx < 0)`. He therefore never read it, dropped through to the ordinary
  // intercept path, and charged three metres off his line straight down the ball's flight. Measured:
  // he saved 100% of penalties by running out and catching them.
  if (sp.kind === "penalty") {
    const away = ME_HALF_W + (rng.u() < 0.5 ? -1 : 1) * GOAL_HALF_W * CFG.spPenAim;
    out.shots[side]++;
    // A penalty is a shot and it is worth what this engine converts it at. See CFG.spPenXg: xgS was
    // open-play only, so a side that won or conceded dead balls was invisible to the balance table.
    if (out.xgS) out.xgS[side] += CFG.spPenXg;
    if (out.shotDist) out.xg = (out.xg || 0) + CFG.spPenXg;
    // `pen` rides with the shot so whatever it turns into knows where it came from: a penalty
    // scored and a penalty missed are their own events, not a goal and a shot off target.
    mp.shot = { side, name: taker.name, full: taker.fullName || taker.name, i: sp.ti,
                t0: mp.tick, pen: true, xg: CFG.spPenXg }; mp.fj = -1;
    // THE LAW, ENFORCED AT THE KICK. Everything before this is the referee ASKING them to clear:
    // the arc marks, the walk-out, the readiness gate. All of it is timing-dependent, and a man
    // who drifts back in once the run-up has begun beats every one of them, which is the last
    // thing the replays kept catching. This is the referee refusing to allow it -- at the instant
    // the ball is struck, anyone but the taker and the keepers inside the area or the arc is
    // standing on its edge instead.
    for (const _sd of ME_SIDES) for (const _q of s.players[_sd]) {
      if (!_q || _q.off || _q.pos === "GK" || _q === taker) continue;
      const _dy = Math.abs(_q.y - ME_HALF_W);
      const _inArea = Math.abs(_q.x - gx) < 16.6 && _dy < 20.3;
      if (!_inArea && Math.hypot(_q.x - sp.x, _q.y - sp.y) >= 9.2) continue;
      _q.x = clampX(gx + dir * 16.9);
      if (_dy < 20.4) _q.y = clampY(ME_HALF_W + (_q.y < ME_HALF_W ? -1 : 1) * 20.7);
      _q.vx = 0; _q.vy = 0; _q._tx = _q.x; _q._ty = _q.y;
    }
    // Harness-only (same gate pattern as __prov): how every penalty was actually struck. tD is the
    // taker's distance to the ball at the strike -- anything over ~2 is a kick fired by a timeout
    // with the taker still walking, which is the "shot with no kick" a viewer sees. bD is the
    // ball's own distance to the spot, and t/run say which readiness path fired it.
    if (globalThis.__pen) globalThis.__pen.push({ pk: mp._pk ? 1 : 0, t: sp.t, run: sp.run ? 1 : 0,
      ti: sp.ti, tD: +Math.hypot(taker.x - mp.bx, taker.y - mp.by).toFixed(1),
      bD: +Math.hypot(mp.bx - sp.x, mp.by - sp.y).toFixed(1) });
    // PENALTY STOPPER (badge): he goes the right way more often.
    gkRead(away, (mp._pk ? CFG.spPenReadPk : CFG.spPenRead) + (meBadgeFx(meKeeper(them2)).penRead ?? 0),
                 mp._pk ? CFG.spPenReadSkillPk : CFG.spPenReadSkill);
    meEvt(out, "shot", side, sp.x, sp.y, gx, away, `${taker.fullName || taker.name} steps up`);
    meShootBall(mp, rng, gx, away, 0.35 + rng.u() * 0.95, a.shoot / 99 + (meBadgeFx(taker).dead ?? 0), 0, CFG.spPenElev);
    return;
  }

  if (shooting) {
    // Struck at goal. A free kick from twenty metres IS a shot, and it was never one before.
    const g = meShotGeom(side, sp.x, sp.y);
    // WHERE HE PUTS IT (23 November 2026; ball.ts meFkStrike). The wall takes the side of the goal the ball is on and
    // the keeper the rest. Over the wall and down into its corner more often than not, or the open side; nearer the
    // post and with more on it the better he strikes a dead ball, which is what DEAD BALL (badge) adds to. (It was a
    // straight ball at the keeper's side, which only a mishit ever scored from: across three cloud runs, 45069957270
    // to 45074579913, a side with the specialist scored no free kicks at all.)
    const fkSk = Math.min(CFG.fkSkMax, a.shoot / 99 + (meBadgeFx(taker).dead ?? 0) * CFG.fkDeadK);
    const wallSd = Math.abs(sp.y - ME_HALF_W) < 1.5 ? (rng.u() < 0.5 ? 1 : -1) : Math.sign(sp.y - ME_HALF_W);
    const fkNear = rng.u() < CFG.fkNearP, fkZ = fkNear ? CFG.fkZNear : CFG.fkZFar;
    const away = ME_HALF_W + (fkNear ? wallSd : -wallSd) * GOAL_HALF_W * (CFG.fkAimIn0 + CFG.fkAimInSkill * Math.min(1, fkSk));
    out.shots[side]++;
    // Same for the free kick, at the conversion measured in the sweep noted below. The shotDist
    // histogram is deliberately NOT fed from here -- it exists to describe open-play shot SELECTION,
    // and a dead ball is struck from wherever the foul happened.
    if (out.xgS) out.xgS[side] += CFG.spFkXg;
    if (out.shotDist) out.xg = (out.xg || 0) + CFG.spFkXg;
    mp.shot = { side, name: taker.name, full: taker.fullName || taker.name, i: sp.ti, t0: mp.tick, xg: CFG.spFkXg, fk: true };
    mp.fj = -1;
    if (globalThis.__fk) { globalThis.__fk.push({ side, d: +g.d.toFixed(1), dy: +Math.abs(sp.y - ME_HALF_W).toFixed(1), nm: taker.fullName || taker.name });
      mp.shot._fk = globalThis.__fk.length - 1; }
    meEvt(out, "shot", side, sp.x, sp.y, gx, away, `${taker.fullName || taker.name} strikes the free kick`);
    // Everybody between him and the goal is in the way, wherever the wall has got to: he strikes it past the men he sees.
    const inWay = them2.filter(q => q && !q.off && q.pos !== "GK" && Math.hypot(q.x - sp.x, q.y - sp.y) < 14 && (q.x - sp.x) * (gx - sp.x) > 0)
      .map(q => [q.x, q.y, meAerial(meAttrs(q), CFG), CFG.blockReach + (meBadgeFx(q).block ?? 0) + 0.12]);
    const hit = meFkStrike(mp, rng, { gx, ty: away, tz: fkZ[0] + rng.u() * (fkZ[1] - fkZ[0]), sk: fkSk, curl: meFoot(taker), wall: inWay });
    if (globalThis.__fk) Object.assign(globalThis.__fk[globalThis.__fk.length - 1], hit, { near: fkNear ? 1 : 0, sk: +fkSk.toFixed(2) });
    // The keeper watches it, as he watches any shot (keeper.ts): the wall is in front of him, and it
    // costs him the sight of it.
    mePlanSave(s, mp.shot);
    return;
  }
  // THE BOX ATTACKS THE DELIVERY -- and the delivery leads the run. Runs are committed BEFORE the
  // aim is computed, because a corner flight is five or six slices and a man darting goalward at
  // the strike is three metres past his mark when the ball lands on it: the first cut set the
  // runs after the aim and made every runner run AWAY from his own delivery. The ball is flighted
  // to where the target's run ends, which is what "attacking the near post" is.
  if (sp.kind === "corner" || longThrow) {
    for (const q2 of us) {
      if (q2 === taker || q2.pos === "GK" || q2.off) continue;
      const dg = Math.hypot(gx - q2.x, ME_HALF_W - q2.y);
      if (dg > 25 || dg < 2) continue;
      // (As long as the ball is in the air: six slices was the old floated corner's run, done before the ball arrived.)
      q2._run = "corner"; q2._runT = sp.kind === "corner" ? Math.max(3, Math.round(meLoftT(Math.hypot(gx - dir * CFG.cnAimD - sp.x, ME_HALF_W - sp.y), "corner") / ME_DT) - 1) : CFG.spCornerRunT;
      q2._rx = q2.x + (gx - q2.x) / dg * CFG.spCornerRun;
      q2._ry = q2.y + (ME_HALF_W - q2.y) / dg * CFG.spCornerRun;
    }
  }
  const q = ti >= 0 ? us[ti] : null;
  const aerial = sp.kind === "corner" || longThrow;
  // NOBODY TO PLAY IT TO is not a ball to nobody in the middle of the pitch. It was aimed twenty metres out at the centre
  // spot's line: along the ground for a goal kick, straight to whoever pressed it, and for a throw a 39 m "throw" across
  // the pitch. A throw goes down the line, to where the shape sends a man to show for it (meSPShape); a goal kick or a
  // free kick goes long, into their half.
  const inw = sp.y < ME_HALF_W ? 1 : -1;
  let tx = priced ? priced.ax : q ? (aerial ? (q._rx ?? q.x) : q.x)
         : sp.kind === "throw" ? sp.x + dir * 6 : sp.x + dir * (sp.kind === "goalkick" ? 55 : 35),
      ty = priced ? priced.ay : q ? (aerial ? (q._ry ?? q.y) : q.y)
         : sp.kind === "throw" ? sp.y + inw * 3 : sp.kind === "goalkick" && sp.gk ? ME_HALF_W + sp.gk.wing * (ME_HALF_W - CFG.gkChanY) : ME_HALF_W;
  tx = Math.max(1, Math.min(PITCH_L - 1, tx)); ty = Math.max(1, Math.min(PITCH_W - 1, ty));
  // A CORNER IS FLIGHTED TO HIS HEAD, NOT HIS FEET: solved to arrive at crossZ where his run ends
  // (meLoftFor), which turns the reception into the aerial duel a corner actually is. It used to be
  // aimed spCrossOver metres beyond him, to make up for a loft that landed short of wherever it was
  // pointed; the loft now lands where it is pointed.
  if (aerial && q && (gx - tx) * dir < 1.2) tx = gx - dir * 1.2;   // never flighted into the net
  if (sp.kind === "goalkick") mp._gkKick = mp.tick;   // provenance stamp; see __prov in match.ts
  // THE SECOND PHASE (25 November 2026). The defenders up for a corner, or a free kick swung in, are marked as they are
  // as it is struck; while their side keeps the ball in the last third they stay on the edge of the box a while
  // (mind/team.ts, CFG.spUpT) instead of jogging straight back, which is where a centre-half's long shot comes from.
  if (CFG.spUpT && (sp.kind === "corner" || (sp.kind === "freekick" && aerial)))
    for (const q2 of s.players[side]) if (q2 && !q2.off && q2.pos === "DEF" && Math.abs(gx - q2.x) < 20 && Math.abs(q2.y - ME_HALF_W) < 22) q2._upT = mp.tick;
  if (globalThis.__prov) mp._spLast = { k: longThrow ? "longthrow" : sp.kind, t: mp.tick, side, d: Math.hypot(meGoalX(side) - sp.x, ME_HALF_W - sp.y) };
  // ...and a throw-in is THROWN. It was struck along the ground like a pass.
  const high = priced ? priced.high : sp.kind === "corner" || sp.kind === "throw" || !q
    || (sp.kind === "goalkick" && ((sp.gk ? sp.gk.long : (s.strategy?.[side]?.gkDist || 0) > 0) || Math.hypot(tx - sp.x, ty - sp.y) > CFG.loftD))
    || (sp.kind === "freekick" && Math.hypot(tx - sp.x, ty - sp.y) > 24);
  // NO SET-PIECE DELIVERY IS COMMENTARY. A throw, a goal kick, a corner swung in and a free kick
  // played on came to nineteen lines a match between them -- restarts, not events. Whatever comes of
  // the delivery reports on its own, and the foul or the corner that won it already did. meEvt still
  // marks the pitch, and the taker is still credited with the pass in his own column.
  const label = null;
  // The taker gets credited for it like any other pass. Left off, every corner, throw, goal kick
  // and free kick completed into the match total and onto nobody's name -- about twenty-five passes
  // a match, which is where the per-player column stopped reconciling with the team's.
  // ...AND IT IS A PASS ON THE PITCH TOO. Without where it was struck from, where it was aimed and how long it had been
  // travelling, the man it was played to ran on the old reach model (the receiver law, match.ts, keys on sx) and let one
  // throw in six run past him, and the other side's reading of it was charged afresh every slice (passPending.t was never
  // set, so seenD was NaN). rs marks it a restart, so the pass bookkeeping that reads sx (progress credit, the
  // played-through press) treats it as it always has; nobody was committed to the ball at a dead ball (eng).
  mp.passPending = { side, byP: taker, k: longThrow ? "longthrow" : sp.kind, t: 0, sx: sp.x, sy: sp.y, ax: tx, ay: ty,
                     d: Math.hypot(tx - sp.x, ty - sp.y),
                     fj: ti, high: !!high, thru: false, rs: 1, pr: priced ? 1 : 0, eng: [] };
  meEvt(out, "pass", side, sp.x, sp.y, tx, ty, label);
  if (globalThis.__sp) {
    globalThis.__sp[sp.kind] = (globalThis.__sp[sp.kind] || 0) + 1;
    if (sp.kind === "corner") {
      const gxP = meGoalX(side), dP = meDir(side);
      let inBox = 0, ownHalf = 0;
      for (const q2 of us) { if (q2.off || q2.pos === "GK" || q2 === taker) continue;
        if (Math.abs(q2.x - gxP) < 16.5 && Math.abs(q2.y - ME_HALF_W) < 20.16) inBox++;
        if ((q2.x - (PITCH_L / 2)) * dP < 0) ownHalf++; }
      const phaseOK = mp.side === side ? 1 : 0;   // does the duty layer think we are attacking?
      let boxD = 0; for (const q2 of us) if (q2._duty === "box") boxD++;
      let defBox2 = 0;
      for (const q2 of s.players[meOther(side)]) { if (q2.off || q2.pos === "GK") continue;
        if (Math.abs(q2.x - gxP) < 16.5 && Math.abs(q2.y - ME_HALF_W) < 20.16) defBox2++; }
      // WHY it went with an empty box: t is how long the ceremony ran, cap is what it was allowed,
      // so t > cap is the referee forcing it away rather than the box being ready. quick bypasses
      // the wait entirely. dutyD is how far the box men still are from their stations.
      const capP = sp.maxT ?? CFG.spMaxTBy[sp.kind] ?? CFG.spMaxT;
      let far = 0, farSum = 0;
      for (const q2 of us) if (q2._duty === "box") {
        const dd = Math.hypot(q2.x - (q2._tx ?? q2.x), q2.y - (q2._ty ?? q2.y));
        farSum += dd; if (dd > 4) far++;
      }
      (globalThis.__sp.box = globalThis.__sp.box || []).push([inBox, ownHalf, phaseOK, boxD, defBox2,
        sp.t, capP, sp.quick ? 1 : 0, far, +farSum.toFixed(1)]);
      if (inBox < 3) {
        (globalThis.__sp.thin = globalThis.__sp.thin || []).push(us.filter(q2 => q2._duty === "box")
          .map(q2 => ({ k: q2._boxK,
                        dx: +((q2.x - gxP) * dP).toFixed(1), dy: +(q2.y - ME_HALF_W).toFixed(1),
                        ttx: +(((q2._tx ?? 0) - gxP) * dP).toFixed(1), tty: +((q2._ty ?? 0) - ME_HALF_W).toFixed(1),
                        run: q2._run || "", spY: +sp.y.toFixed(0) })));
      }
    }
  }
  // SWUNG IN, ONTO THE TOP OF HIS JUMP (23 November 2026; config, delSpin0). A corner, and a free kick crossed into the
  // area, which was a floated pass landing on the grass at its man's feet.
  const fkIn = sp.kind === "freekick" && high && !priced && Math.abs(tx - gx) < CFG.gkBoxR + 4 && Math.abs(ty - ME_HALF_W) < CFG.boxHalfW + 4;
  const delZ = q ? Math.max(CFG.crossZ, Math.min(CFG.delHeadMax, meAerial(meAttrs(q), CFG) - CFG.delHeadUnder)) : CFG.crossZ;
  const delSpin = meFoot(taker) * (CFG.delSpin0 + CFG.delSpinDead * (meBadgeFx(taker).dead ?? 0));
  meKickBall(mp, rng, tx, ty, high ? "high" : "ground", a.pass / 99 + (meBadgeFx(taker).dead ?? 0), 0, 0,
             sp.kind === "corner" ? { kind: "corner", zEnd: delZ, spin: delSpin }
             : fkIn ? { kind: "cross", zEnd: delZ, spin: delSpin }
             : sp.kind === "throw" ? { kind: "throw", zEnd: longThrow ? CFG.crossZ : CFG.gkThrowZ }
             : undefined);
}
