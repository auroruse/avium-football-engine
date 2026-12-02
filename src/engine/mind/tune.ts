// THE SECOND BRAIN'S NUMBERS. Everything the new player and team brain reads lives here rather than in
// CFG, so the first brain's calibration stays exactly where it is while this one is built beside it.
// Units are stated per line. Anything marked "first cut" has not been measured yet.
export const MT = {
  // ---- the senses ------------------------------------------------------------------------------
  fovHalf: 1.65,       // rad either side of where his head points that he takes in (about 95 degrees)
  viewR: 75,           // m; past this a man is a dot he does not read
  feelR: 2.2,          // m; a man this close is felt and heard whichever way he is looking
  hearR: 6.5,          // m; behind him and nearer than this, he may still sense him...
  hearP: 0.30,         // ...with this chance a slice, scaled by awareness
  scanLo: 0.14,        // shoulder checks a second, the least aware player on the pitch (first cut)
  scanHi: 0.58,        // ...and the most aware (elite midfielders measure around 0.6-0.8)
  scanRecv: 1.9,       // he checks this much more often when the ball may be coming to him
  scanOnBall: 0.40,    // ...and this much less with it at his feet, where his eyes are on the ball
  scanTicks: 1,        // a shoulder check lasts one slice, and in it he is not watching the ball
  headMax: 1.75,       // rad his head turns off his body before the body has to come round too
  posNoise: 0.032,     // m of misjudged position per metre away, for the least aware player
  velNoise: 0.10,      // share of a man's velocity he misjudges, least aware
  memFade: 1.4,        // s of straight-line guessing he trusts on a man he has stopped watching
  visMemLo: 2.5,       // s he still counts a team-mate he has not seen as an option, least aware...
  visMemHi: 7.0,       // ...and most aware
  visRangeLo: 50,      // m he looks for a pass at all, least aware (seeing the hard ball is priced in the pass)...
  visRangeHi: 72,      // ...and most aware
  callLo: 0.10,        // chance a slice that a team-mate shouts "man on" for him, an undrilled side...
  callDrill: 0.45,     // ...plus this much for a perfectly drilled one
  callR: 5.5,          // m; the shout is for a man this close
  callerR: 25, callTight: 0.6,         // m; a team-mate with Man On (badge) is heard this far
  // ---- the body --------------------------------------------------------------------------------
  turnStill: 11.0,     // rad/s his body turns standing
  turnRun: 2.6,        // rad/s at a full sprint
  turnRunV: 8.0,       // m/s that counts as a full sprint for the turn
  runFaceV: 3.0,       // m/s above which his body faces where he is running
  walkFaceV: 0.6,      // ...and at a dead ball, above which he faces the way he is walking (perceive.ts)
  openBody: 0.55,      // share of the angle toward their goal he opens up when he expects the ball
  openMax: 1.25,       // rad; most he opens up
  // ---- effort ----------------------------------------------------------------------------------
  effWalk: 0.30, effJog: 0.55, effRun: 0.78, effSprint: 1.0,
  easeD: 2.6,          // m; inside this he settles into his spot instead of running through it
  easeMin: 0.22,       // the least of his pace he keeps while settling
  // ---- phases ----------------------------------------------------------------------------------
  buildTo: 35,         // m from own goal: below this the ball is in build-up
  finalFrom: 68,       // m from own goal: past this it is the final third
  phaseHold: 3,        // slices a phase must hold before a new one replaces it
  // ---- the shape in possession -----------------------------------------------------------------
  laneHalf: 19.5,      // m from a touchline: the middle of the half-space
  laneWide0: 4.5,      // m from a touchline the wide lane sits at with width 0; width moves it
  laneWideStep: 1.6,   // m per width step
  ballShift: 0.22,     // share of the ball's distance from the middle the whole shape slides toward it
  attackOff: 1.0,      // m inside the offside line a man on the last line stands
  betweenMin: 6,       // m ahead of the ball the space between the lines starts, at least
  supportAhead: 1.5,   // m: a support man stands level with the ball, a step ahead, off to the side
  occLane: 7.5,        // m; two men in one lane closer than this along it are standing on each other
  occDepth: 7.0,       // m...
  refineR: 4.5,        // m he will drift off his cell to find a lane the passer can see
  refineEvery: 3,      // slices between re-solving it
  laneMoveT: 4,        // slices he runs (effRun, no easing) into a new lane he has found
  chkOut: 3,           // slices a check goes away at a run...
  chkBack: 4,          // ...and comes back short at a sprint
  restGapBuild: 9,     // m behind the ball the rest defence sits, in build-up...
  restGapProg: 17,     // ...in progression...
  restGapFinal: 24,    // ...and in the final third
  restFloor: 9,        // m from own goal the rest defence never drops below while attacking
  restCeil: 58,        // m from own goal it never pushes past
  drillNoise: 3.0,     // m of slack in where an undrilled man takes up his cell
  // ---- the shape out of possession -------------------------------------------------------------
  blockLen0: 24,       // m from the back line to the front line, a settled mid block
  blockLenPress: 30,   // m in a high press, which has to stretch
  blockLenLow: 18,     // m in a low block
  compactLen: 0.35,    // share of that a side set to sit deepest (plan.compact 1) takes off the distance between its lines...
  compactWide: 0.15,   // ...and off its width
  blockWide: 0.74,     // share of the formation's own width a defending line keeps
  blockSlide: 0.45,    // share of the ball's distance from the middle the block slides toward it
  lineSlew: 5.2,       // m/s the back line moves at
  slotSlew: 6.5,       // m/s a man's spot in the block may move across
  // THE THREAT (manager.ts meThreatPlan; mindDefend, mindAttack). Set by reasoning, 23 November 2026, then measured over
  // whole League One seasons on the same dice (380 matches each): with no plan 2.98 goals a match and four men on thirty
  // goals; as set here 2.68 and one (run 45150667531); the marker alone, without the screens and the second man, 2.79 and
  // three (the same run); without the marker staying while we have the ball, 2.66 and three (run 45149033171).
  thrAhead: 8,         // m in front of our block within which the marker has him...
  thrLeash0: 16, thrLeash1: 12,   // ...and m across the pitch from the marker's own spot, plus this much for the full plan
  thrPull0: 0.6,       // how far off his spot the marker goes for him at the least plan (the full plan: all the way)
  thrPressOn: 0.35,    // the marker's head start to the ball when his man has it (share of his cost)...
  thrPressOff: 1800,   // ...and what going to anybody else costs him (ms, at the full plan)
  thrScreen: 1.5,      // how much more the lane into him is worth to a screening man
  thrScreenMid: 1,     // whether one midfielder with nobody to mark screens him as well (1 or 0)
  thrRest: 1,          // whether his marker stays on him while we have the ball (1 or 0)
  thrSqz: 10,          // m further from our goal at which he is closed by two
  markPull: 0.55,      // how far a zonal defender leaves his spot for the man in it (0 spot, 1 man)
  markGoalSide: 1.4,   // m goal-side of his man a marker stands
  markBallSide: 0.35,  // share of a metre per metre of separation he leans toward the ball
  // ---- the box -------------------------------------------------------------------------------------
  boxLine: 12.5,       // m from goal a back line holds with the ball central outside the box (first cut)
  // TRIED AND DROPPED (7 Oct 2026, 140 fixtures an arm against an even mix of all fourteen styles): a deep block
  // (plan.compact) holding its line 3.5 m higher, at the edge of its box, and squeezing a dribbler from 30 m out
  // instead of 24. Every deep style got worse: Park the Bus -0.26 xG a match, Catenaccio and Cholismo -0.16, Zona
  // Mista -0.07. The chances a deep block gives up are shots from twelve metres by a man who carried it there,
  // and neither rule stopped the carry. Nor did a third: its presser standing his ground from 30 m out instead of
  // 25 (tightD / tightFull, 5 and 10 m further out) -- shots against rose, their distance did not move.
  crossLine: 9,        // ...and drops to with the ball wide in the last thirty metres: the penalty spot, not the six-yard box
  boxWideY: 20.2,      // m off the middle the ball is wide (the box's own half-width)
  crossD: 30,          // m from goal inside which a wide ball is a cross coming
  crossFrac: 0.5,      // ...where, with the ball out there, the line drops to at most this share of the ball's distance from goal...
  crossCompact: 0.25,  // ...less this share again for the deepest block (plan.compact 1)...
  crowdLen: 0.4,       // ...whose midfield also closes this share of the gap to its line, into the box
  boxHoldGap: 1.5,     // m the line always stays goal-side of the ball
  tightD: 25,          // m from goal at which the man on the ball's marker starts to stand his ground...
  tightFull: 15,       // ...and by which he no longer backs off at all
  showOutD: 30,        // m from our goal inside which a deep block (plan.compact) shows a man on the ball out wide
  boxDefD: 32,         // m from our goal: with the ball inside this, the men in and around our box are marked
  boxDangerD: 26,      // m from our goal an attacker has to be inside to be one of them...
  boxDangerY: 24,      // ...and this close to the middle
  boxMarkMax: 16,      // m a defender will come across to pick one up
  boxMarkGS: 0.9,      // m goal-side of his man a box marker stands...
  boxMarkBall: 1.0,    // ...and this far toward the ball, between the man and the passer
  boxMarkHold: 4,      // slices a box pairing holds before it is solved again
  sqzD: 24,            // m from our goal inside which a dribbler is closed by two...
  sqzY: 22,            // ...while he is this central
  sqzStand: 1.4,       // m goal-side of him the second man closes...
  sqzSide: 1.8,        // ...and this far across, on the side the first is not
  sqzReach: 16,        // m the second man will come to do it
  contestD: 26,        // m from our goal inside which a marker goes for a high ball at his man
  // ---- the press -------------------------------------------------------------------------------
  pressStand: 1.8,     // m off the man the first presser settles at, goal-side
  pressShade: 1.4,     // m he leans across to sit in the lane he is shutting
  pressKeep: 1.30,     // a new first presser has to be this much quicker to take the job over
  pressKeepBox: 1.10,  // ...near our goal with the ball central (tightD, boxDangerY), where the ball comes first
  thrPressOffBox: 0.3, // ...and the share of thrPressOff the threat's marker still pays there to leave his man for the ball
  coverBack: 7.5,      // m behind the presser the cover man sits, on the line to goal
  coverR: 5,           // m from the carrier a team-mate, level or goal-side, covers the man on the ball: he stops delaying
  // TRIED AND DROPPED together (7 Oct 2026, 240 fixtures a style against the even mix, paired with the run before):
  // a man the carrier has run past giving up the first-presser job to the next man in front; the first brain's press
  // fatigue (CFG.loeStamLo) on the counter-press, the presser's leash and the jumpers; possWon -1 keeping only what it
  // won in its own half; a deep block's spare men standing on the shot line; and each extra defender within airR adding
  // 0.10 to an aerial duel. Every one fired in traces; none moved the result. Gegenpressing's high regains 13.1 -> 13.4,
  // Park the Bus's xG conceded 1.64 -> 1.65, the field's xG, regains and tackles unchanged; every style moved within noise.
  cpRange: 14,         // m; a counter-presser is one this close to the ball when it goes
  cpMax: 3,            // most men who counter-press
  shadowFrac: 0.40,    // where along a passing lane a screening man stands, from the passer
  shadowMaxD: 30,      // m; lanes longer than this are not worth a screen
  trigTouch: 1.25,     // m; a ball this far off the carrier's foot is a heavy touch, and a trigger
  trigEdge: 9,         // m from a touchline the carrier is trapped
  // ---- showing for the ball ahead of it (mind/team.ts mindShow; 22 Nov 2026, set by reasoning) ----
  showN: 2,            // men the side keeps open ahead of the ball
  showFwd: 5,          // m forward of the ball a man has to be to count...
  showFwdFinal: -1,    // ...and in the final third, where the ball that matters is square or pulled back
  showMinD: 6,         // m from the ball, at least...
  showMaxD: 26,        // ...and at most
  showRoom: 2.4,       // m to the nearest opponent where he stands
  showRisk: 0.35,      // the most of a race for the ball (mePassRisk) the pass to him may be
  showReachLo: 8,      // m the poorest reader of the game will leave his cell by to find the spot...
  showReachHi: 15,     // ...and the best
  showApart: 7,        // m two such men keep between them
  showTravel: 0.03,    // what a metre of that run costs against how good the spot is
  showKeep: 14,        // slices a man holds a spot he was sent to before the side looks again
  // ---- runs ------------------------------------------------------------------------------------
  cntShortD: 42,       // m from our goal inside which "few of them back" makes a ball just won a break
  cntAhead: 4,         // of their outfielders goal-side of the ball, at most, for a ball just won to be a break (was 6)
  jumpLo: 2,           // slices the most aware defender takes to react to a run in behind off him (mindTick)...
  jumpHi: 5,           // ...and the least aware
  jumpR: 4.5,          // m from the runner a defender has to be for it to be his man going
  wrongBase: 1,        // slices a defender is wrong-footed by a move from a dribbler as good as he is a tackler (mind/duel.ts)...
  wrongGap: 5,         // ...and more by this much per point the dribbler's skill is clear of his tackling...
  wrongMax: 4,         // ...at most
  wrongEff: 0.4,       // the share of his pace he has meanwhile
  jumpHitLo: 1,        // slices the most aware defender takes to react to a ball struck into his man's run...
  jumpHitHi: 3,        // ...and the least aware
  jumpEff: 0.3,        // the share of his pace he has while he is still reacting
  runEvery: 2,         // slices between looking for a run
  runCool: 10,         // slices before the same man runs again
  throwStepIn: 5,      // m infield the thrower steps after a throw-in, to offer the return off the line (set by reasoning)
  runMaxBase: 2,       // men allowed on runs at once, before creativity
  runHoldMax: 8,       // slices a runner waits on the shoulder for the passer to look up
  runBehindL: 13,      // m beyond the line a run in behind goes
  runSpace: 7,         // m of room behind the line his run needs
  // ---- decisions -------------------------------------------------------------------------------
  hystAbs: 0.006,      // a new choice must beat the one he is holding by this much...
  hystRel: 0.18,       // ...or by this share of it, whichever is larger
  lookK: 0.55,         // how much of the next ball's value the best reader adds to a pass (first cut)
  lookTop: 4,          // passes he looks two moves ahead from
  carryDirs: 7,        // headings he considers carrying it on
  patW: 0.012,         // what a drilled move's ball is worth on top of its own price (first cut)
  relRun: 0.3,         // a man whose role runs in behind at least this readily is a target over the top...
  relShoulder: 3.5,    // ...standing no more than this far goal-side of their last line...
  relRoom: 16,         // ...with at least this much grass between that line and their goal (m)
  relMaxD: 65,         // m: the longest ball in behind a man will strike
  boxMore: 1,          // men more than the old count sent into the box with the ball wide in the last third
  crossLead: 0.85,     // share of his top pace a man is led at by a cross, toward the front of the six-yard box
  crossAimD: 6,        // ...m off their goal line that run is aimed at
  crossAimY: 0.5,      // ...and the share of his distance off the middle he keeps on the way
  crossRunCos: 0.5,    // ...unless he is already running that way (cosine of his run to it) and faster
  crossMeetD: 12.5,    // m off their goal line inside which a cross has to be met to be a cross
  crossMeetY: 10,      // ...and m off the middle
  crossPress: 1.2,     // pressure on a crosser above which a crossing side plays whatever gets him out (plan.crossFirst)
  takeOnD: 40,         // m from goal inside which a side built on its dribblers takes men on (plan.takeOn)...
  takeOnSkill: 0.55,   // ...the dribbling (mind/duel.ts dribSkill) a man needs before he is held to it...
  takeOnGo: 0.2,       // ...and how much more readily he goes at a man
  thruTo: 60,          // m from goal inside which a side playing in behind (plan.thruFirst) keeps it going forward...
  thruLast: 18,        // ...short of this (in the area it is a different game)...
  thruFwd: 8,          // ...when a ball at least this far forward into a runner's path...
  thruOk: 0.4,         // ...is on at least this often
  longBuildTo: 35,     // m from our goal a side that builds long hits it long from (plan.longBuild)...
  longBuildD: 28,      // ...no pass shorter than this...
  longBuildFwd: 12,    // ...or less than this far forward...
  longBuildPress: 1.2, // ...unless he is closed down this hard
  fwdOnlyTo: 75,       // m from our goal a direct side plays only forward to (plan.fwdOnly)...
  fwdOnlyMin: 4,       // ...at least this far forward...
  fwdOnlyPress: 1.0,   // ...unless closed down this hard
  earlyT: 32,          // slices after winning it that a breaking side plays the early ball (plan.earlyBall)...
  earlyLast: 25,       // ...until the ball is this close to their goal line...
  earlyFwd: 10,        // ...to a man at least this far ahead...
  earlyOk: 0.45,       // ...when it is at least this likely to reach him
  simplePress: 0.6,    // pressure on the spot he would carry it to above which a side told to keep it simple does not
  keepUpTo: 70,        // m from his own goal: past this the plan's minOk no longer holds a forward ball back
  loiterBack: 2,       // m/s toward their own goal faster than which a man of theirs behind the ball is going home, not loitering
  cntBack: 4,          // a counter is on when this few of theirs are back: goal-side of the ball...
  cntBackD: 45,        // ...and within this many metres of their own goal
  cntShortX: 2.5,      // ...and the break's window (counterWin) is this many times as long while they are
  cntGo: 15,           // m forward the ball has to go, breaking with them short at the back...
  cntGoOk: 0.5,        // ...when one that far is on at least this often
  cntRunCos: 0.7,      // ...and a man with it runs at them: a carry within ~45 degrees of straight at their goal...
  cntRunOk: 0.6,       // ...that he keeps the ball on this often rules out the carries that go anywhere else...
  cntRunFwd: 5,        // ...and the passes that do not go this far forward
  cntT: 14,            // slices after winning it that a breaking side's first ball must go forward...
  cntFwdMin: 6,        // ...at least this far (m)...
  cntPress: 1.4,       // ...unless he is being closed down harder than this
  cntSupport: 9,       // m short of their last line the men who break in support of the runners get to
  cntSurge: 18,        // m further than usual they go to get there (less for the more defensive roles)
  clrDepth: 32,        // m from his own goal inside which a side that clears its lines does...
  clrPress: 0.9,       // ...once he is being closed down this hard...
  clrFwd: 12,          // ...and a pass has to go this far forward to count as getting it out
  switchW: 0.008,      // what the room a switch finds is worth (CFG.switchW 0.02 was the first brain's)
  // What he will play (mind/decide.ts, 22 November 2026; set by reasoning, to be read at the next calibration).
  sureLo: 0.50,        // the least sure a pass may be for the poorest reader of the game...
  sureHi: 0.74,        // ...and for the best (meMind 1, a rating of 84 and over)
  sureDir: 0.05,       // off it for each step of More Direct passing, on it for Shorter
  sureCre: 0.08,       // ...and for each step of creative freedom
  surePress: 1.0,      // pressure on him above which he plays whatever he can
  surePrize: 0.10,     // the chance a receiver has to have for the pass to be worth a risk
  sureMin: 0.35,       // and the least sure even that ball may be
  squareK: 0.8,        // of his own shot's worth per point of chance, for the pass to a man with a better one
  squareRecv: 0.5,     // how much of the pressure on a man about to shoot first time still counts
  cutVetoLo: -40,      // ms: a ball an opponent reaches this close behind it is refused by the most aware (mePassCut)...
  cutVetoHi: 150,      // ...and only one he wins by this much by the least aware
  onP: 0.80,           // how sure a forward ball has to be to be "on" for the most aware...
  onPaw: 0.10,         // ...and how much surer for the least
  onFwd: 6,            // m forward it has to go
  onCarryP: 0.9,       // a run with it survives a forward ball being on only if it is this safe, and forward
  forceP: 0.6,         // out of time on it, a pass less sure than this is not forced (match.ts, the on-ball step)
  // THE LOOK (mind/decide.ts mindThink; user, 22 November 2026: "they're still passing too much - real players don't
  // process things as fast as them", and "add some sort of memory, so that simple obvious passes won't require much
  // thought, and the opposite for passes you have to kind of search for"). Set by reasoning and local traces; to be
  // read at the next calibration.
  // Halved 24 November 2026 (cloud, test/mistab.mjs): at 6.5 / 10.5 the first-time share fell from 25% to 10% and men were
  // caught on the ball half as often again as in the engine of the 22nd; at half it is 19%, goals unchanged.
  thinkLo: 3.25,       // slices the hardest pass to find takes the most aware man on the pitch to settle on...
  thinkHi: 5.25,       // ...and the least aware
  thinkEasy: 0.20,     // the share of that a short open ball to a man in front of him takes
  thinkSee: 0.55,      // ...more for one that is hard to see (far, through a crowded lane, into a run: seeHard)
  thinkDoubt: 0.9,     // ...per point he is unsure it arrives
  thinkHigh: 0.15,     // ...for a ball in the air
  thinkFind: 0.30,     // ...for a man he is not looking at (last seen longer ago than ftSeen)
  thinkDrill: 0.15,    // ...less for the ball his side has rehearsed
  thinkPress: 0.7,     // slices off per point of pressure on him: closed down he plays what he has already seen
  thinkMin: 0,         // and never fewer than this
  memK: 0.35,          // each slice he had the man in sight before the ball came counts this much toward it...
  memCap: 8,           // ...up to this many slices
  memGap: 3,           // slices he can look away from a man without starting that count again
  touchSet: 2,         // slices from the touch that controls it to the earliest pass: the ball has to be set (first time aside)
  ftSeen: 0.5,         // s: a man last seen longer ago than this is one he is not looking at
  lookHold: 3,         // slices more on the ball before his time is up, for a man with nobody on him
  ownMouthD: 9,        // m off his own goal line inside which a ball played back toward it may not be aimed...
  ownMouthW: 7,        // ...within this far of the middle of the goal (the posts are 3.66 either side)
  planOkP: 0.5,        // a ball the plan allows has to be this sure for the plan's limits to hold (else they yield)
  thruBelief: 0.70,    // how much of his belief in a ground ball into a run is real (PROVISIONAL: refit the belief by kind)
  // The ball in behind (mind/decide.ts, 22 Nov 2026; set by reasoning).
  relGroundD: 34,      // m: the longest ball along the ground he will slide in behind for a man on their last line
  relGroundRoom: 9,    // m of grass between that line and their goal it needs
  behindP: 0.45,       // how sure a ball that puts a man clear has to be for the most aware to play it at once...
  behindPaw: 0.15,     // ...and how much surer for the least
  thruMarkR: 3.0,      // m: a defender goal-side of the runner this close, and...
  thruStartV: 5,       // ...the runner going forward slower than this (m/s), and the ball in behind is not on
  runPassD: 34,        // m from the man on the ball inside which a run in behind is worth making for him (mind/team.ts)
  blockK: 1.0,         // how much of blockRisk (a man in the way of the ball's first metres) he believes
  shotBlockK: 0.5,     // ...and of it in the way of a shot he could take now (mind/decide.ts; 12 Oct 2026)
  // ---- duels -----------------------------------------------------------------------------------
  tkBar: 0.62,         // the chance of winning it a defender wants before he goes in, all else even
  cynBase: 0.035,      // a slice's chance of the foul on purpose to stop a break, before temperament
  // IN HIS OWN AREA HE PULLS OUT OF IT: what is left there of a missed tackle's chance of being a foul, of the foul on
  // purpose, and of holding or pushing a man (contact). The first brain had it (CFG.foulBoxScale); the second only for
  // contact (0.22), and gave 0.89 penalties a match against a real 0.28, half a goal a match on its own (12 October 2026,
  // test/specs/setpieces.mjs, 2000 NL1 matches an arm). Tackles at 0.3 and the foul on purpose at 0.1 took it to 0.38
  // (0.15 or 0.5 moved it by 0.03 either way: what was left was contact, 0.18 a match, and handballs, 0.10); contact at
  // 0.12 and CFG.handP at 0.0063 aim at the real 0.28. Contact 0.2 and handP 0.0085 the same day, when the long shot came
  // in (CFG.shotLaneK) and men carried it into the area less: penalties scored stayed at 0.19 a match.
  // (22 November 2026, cloud run 45055086971: with the look a man has the ball longer and is challenged more, and
  // penalty goals went from 0.28 a match to 0.41 in League One, 15% of all goals. 0.45 and 0.32 before.)
  // (Measured at these two on eighteen minutes, cloud run 45059646100: penalty goals 0.34 a match in League One, 12%
  // of goals, and 0.26 among the national sides, 10%. Trimmed a ninth more for League One: 0.27 and 0.19 before.)
  boxTackleFoul: 0.24, boxCynFoul: 0.1, boxContactFoul: 0.17,
  contactFoul: 0.05,   // a slice's chance a man tight on the carrier holds, pushes or climbs on him
  sepR: 3.2,           // m; team-mates closer than this ease apart (the shape does the real spacing)
  sepW: 0.25,
};
