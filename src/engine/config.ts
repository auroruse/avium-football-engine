// Every tuning number the match engine has, in one place and mutable at runtime, so a sweep or a
// tactical preset is DATA rather than an edit to source. Nothing here changes behaviour on its own;
// each field is read live by the module named in its comment.
// The clock. A slice is a quarter of a second; everything downstream is stated in these.
export const ME_HZ = 4, ME_DT = 1 / ME_HZ, ME_TPM = 60 * ME_HZ;

// How many minutes of actual football a match is, and the 1-90 clock painted over it. A positional
// engine at this density produces far more football per minute than ninety real minutes' worth --
// so rather than tune the life out of it to hit a per-90 scorecard, a match IS shorter and the clock
// runs fast over it, which is how every football game you have played does it.
// 18 -> 13 on 22 November 2026 (the user: fine with passing "more like EAFC instead of real football, and then we can
// shorten the games"; "shorten the match after stage 3 is done"). With the passing, the headers and the ball in behind
// rebuilt, the same fixtures scored 1.36 times what they did (80 matches over four pools, 10.70 goals to 14.55), so the
// match is that much shorter and scores about what it scored. ME_LEN is what a rate that was set per match of eighteen
// minutes is multiplied by to stay a rate per match: how fast legs tire, how often a foul is a card or an injury.
// 13 -> 17 the same day, with the mistakes in (the user, having watched it at 13: "literally too good to be true right
// now and every attack is a perfect tiki taka goal"). Hurried by the man on them, at pace and by their own level, sides
// score about a fifth less a minute, and a defender who throws a leg at the ball squared across his own area takes more:
// at 16 minutes League One scored 2.82 a match and the best national sides 2.50 (cloud, 1,200 fixtures a side each), and
// with the last settings about 0.1 less. Seventeen puts League One back near 2.85.
// 17 -> 18 the same day (cloud run 45055086971, 2,880 matches a level). Two things since took goals off: a shot the
// keeper catches no longer comes back off him, and with the look (mind/decide.ts mindReady) men are challenged more, so
// penalties were brought back down to one goal in ten (MT.boxTackleFoul, boxContactFoul). The look itself moved goals by
// +0.03 (se 0.04). Measured at seventeen minutes before the penalties came down: League One 2.73, the twelve best
// national sides 2.50; with them down about 2.60 and 2.42 by the earlier penalty arm; eighteen minutes puts those near
// 2.75 and 2.56. By interpolation, not measured at eighteen.
// 18 -> 15 on 24 November 2026 (cloud run 45484006483, test/mistab.mjs, 1,200 fixtures at each of 14-18 minutes): the
// dribbler no longer runs past his ball (match.ts meMove) and the look was halved, and both made attacks work. A line
// through the five lengths gives League One 2.81 and the sixteen best national sides 2.68 at fifteen (2.65 and 2.54 at
// fourteen); fifteen puts League One on its mark and leaves the national sides about a tenth high.
export const ME_SIM_MIN = 15;
export const ME_LEN = 18 / ME_SIM_MIN;
// Restart delays are written in real seconds -- nineteen for a throw, thirty-four for a corner -- and
// they have to shrink with a compressed match or the ball is dead for most of it. Scaled by match
// length alone the ball was in play 90% of the time, which is its own kind of wrong; this is set so
// it lands near the real 63%.
// How much of a restart's nominal budget is actually spent. This is the ONLY dial that sets how
// much of the match is dead, and it was being calibrated against the wrong yardstick: restarts were
// timed so their DISPLAYED length looked right next to a real throw-in, but the 90-minute clock is a
// fiction laid over 18 simulated minutes. What has to be right is the SHARE -- a real match is dead
// for 30-40% of itself, and this one was dead for 17%, which is why ball in play read 83%.
export const ME_DEAD_SCALE = 0.75;

// ---- set pieces ------------------------------------------------------------------------------
// A restart takes as long as it takes: play resumes when the taker is over the ball and most of the
// rest are where they belong, with a hard cap so one man jogging in from the far corner can never
// hang the match. spMinT stops a restart being instant even when everybody happens to be in place.
export const SP = {
  spBehind: 0.9,        // how far behind the ball the taker sets himself, so he strikes through it
  spMinT: 6, spMaxT: 68,
  // How long the referee will wait, per restart. A penalty needs the box genuinely cleared and a
  // throw-in needs nobody; one number for both meant half of all penalties were taken on the
  // referee's patience running out rather than on anyone being ready.
  spMaxTBy: { penalty: 140, corner: 62, goalkick: 74, freekick: 68, throw: 52 },
  // A corner's nominal stoppage (meDead ticks), which sets its minimum before it can be taken: 236 put a
  // floor of about nine seconds on every one, cut with spMaxTBy.corner when corners became more common.
  cornerTicks: 140,
  // A free kick is played quickly when a team-mate is already this far beyond the ball with this
  // much daylight around him. Both in metres, and both deliberately generous: if it is on, take it.
  spQuickAhead: 12, spQuickRoom: 9,
  // WHAT THE RIGHT MAN IS WORTH IN METRES OF WALKING. Set-piece marks were filled purely by who
  // stood nearest, so nobody was ever picked for the job -- the near post at a corner went to a
  // full-back if he happened to be closest. A full attribute advantage now buys 12 m of travel,
  // enough that your best header of a ball attacks the near post and your best striker of one
  // takes the edge, without anybody crossing the pitch for a spot somebody else can fill.
  spRoleW: 12,
  // THE DEAD-BALL SPECIALIST. spTakerW is how many metres of walking a corner or a shooting free
  // kick is worth handing to a better striker of one -- large enough that fit decides it and
  // distance only separates men of similar quality. spTakerRange is how near goal a free kick has
  // to be before it is a shooting chance rather than a ball to be played quickly.
  spTakerW: 70, spTakerRange: 30,
  // Corners: how many aerial targets are sent up REGARDLESS of distance (the big centre-halves).
  // The delivery is flighted to arrive at crossZ -- a head -- where the aimed man's run ends; it used
  // to be aimed spCrossOver metres beyond him to make up for a loft that landed short.
  spCornerUp: 2,
  // The moment a corner is struck, every attacker in the box breaks goalward on a committed run:
  // metres of dart and slices it lasts. See meSPTake.
  spCornerRun: 4.5, spCornerRunT: 6,
  // How many attackers take the box duty at their own corner (strongest aerial men first, taker
  // excluded). The rest keep ordinary possession duties, which is the rest defence.
  cnBoxN: 5,
  // How many of them must actually BE in the area before the corner is swung in. Below cnBoxN so
  // one man caught upfield cannot hold the kick to its timeout; spMaxTBy.corner forces it anyway.
  cnBoxReady: 4,
  // ...and the DEFENDING side's numbers back before it is swung: the pack needs to arrive or the
  // area is a seven-on-three. The block's corner span while defending one:
  cnDefReady: 6, cnDefDepth: 12,
  // The defending side at an opponent's GOAL KICK stands in nearly its full shape (share of
  // formation depth), front men clamped outside the taker's box -- pressing a goal kick, not
  // retreating to its own half. And at a free kick or throw anywhere upfield, the leftover block
  // holds spDropBack metres goal-side of the BALL rather than dropping to its own box.
  spGkDefScale: 0.85, spDropBack: 26,
  // How far a step of the defensive-line instruction moves the block at a free kick, and how far
  // a keeper has to be out of position before the goal counts as open. gkBeatX is along the pitch
  // (behind him is behind him), gkBeatY across it.
  spLineStep: 2.5, gkBeatX: 8, gkBeatY: 10, clearPress: 1.6,
  // How far onto the line between his man and our goal a marker is drawn off his block slot. 0
  // is the old behaviour -- goal-side on x and anywhere at all across the pitch. 1 abandons the
  // block entirely for man-marking, which measured worse every time it was tried.
  markLine: 0.6,
  // How hard the delivery favours the best-placed man. The choice used to be an argmax, so every
  // corner of a match found the same player; this is the exponent on the same value, turning it
  // into a weighted draw. Higher is more predictable, 0 is a lottery. 0.22 keeps a man at the far
  // post several times likelier than one on the edge without making him certain.
  spAimSharp: 0.22,
  // A restart is played to a FREE man, not the near one. The target value was -distance alone, so
  // a goal kick went to the closest centre-back with a striker standing on him. Each metre of
  // separation from the nearest opponent (capped at 12) buys spFreeW metres of distance.
  spFreeW: 1.1,
  // ...and how far away the man he plays it to may be. A restart nobody can reach quickly is not a
  // quick restart, it is a long ball, and those are taken from a set position like everything else.
  spQuickTo: 30,
  spQuickRoomBy: { goalkick: 14, throw: 11, freekick: 9 },
  // FETCHING THE BALL. How many slices it takes to be brought back to the spot: a floor, plus a bit
  // per metre it has to travel, capped -- and capped again at the restart's own minT, because it has
  // to be on the spot before anybody may strike it. spFetchZ is how far off the ground it is carried.
  spFetchMin: 3, spFetchPerM: 0.45, spFetchMax: 14, spFetchZ: 0.5,
  // How far off his mark a man stands at a restart. Three routines per set piece is variety in the
  // SHAPE; this is variety within one, and it is what stops twenty-two men landing on coordinates.
  spJit: 1.0,
  // THE CELEBRATION. How long before they walk back, how far away a team-mate will come from, how
  // many of them, and how close they get. spCelebOut/In place the corner he runs to.
  spCelebT: 18, spCelebR: 30, spCelebN: 4, spCelebGap: 2.2, spCelebOut: 7, spCelebIn: 5,
  spCelebRun: 14,
  // ...and how it fits the goal (match.ts, at the goal; setpiece.ts meSPShape). A goal from celebLateMin, or in extra
  // time, that levels it or puts a side one up is "big": celebBigT times as long, a run of up to celebBigRun metres, the
  // whole side to him and packed in at celebBigGap. One that puts a side three up is a handshake: celebRoutT of the time,
  // celebRoutRun metres, celebRoutN men. He runs to his own bench only from within celebBenchD of it. The side that
  // conceded walks, at celebSlump of its pace, until it is over.
  celebLateMin: 80, celebBigT: 1.8, celebBigRun: 32, celebBigGap: 1.3, celebRoutT: 0.45, celebRoutRun: 5, celebRoutN: 2,
  celebBenchD: 42, celebSlump: 0.3,
  spTol: 2.6, spTakerTol: 0.7, spReadyFrac: 0.62,
  // A kickoff is the one restart where the WHOLE pitch has to be set -- twenty-two men back in their
  // own halves, some of them sixty metres away. Sharing the ordinary eight-second cap meant it timed
  // out long before they arrived and was taken with half the side still walking back.
  spKickoffMaxT: 210, spKickoffFrac: 0.95,
  // Only the men who MATTER to this restart have to be set. Waiting on all twenty-two meant a goal
  // kick took twelve seconds -- the far winger strolling back across the halfway line held up the
  // game. Everyone else keeps walking into position while play goes on, which is what you see.
  spNearBall: 32,
  // Inside this of his restart mark a man stops having momentum and simply walks onto it. The
  // ordinary steering filter only sheds 42% of his velocity per slice while he covers over a metre
  // in one, so against a 0.12 m mark he sailed straight past, turned, and sailed past again --
  // measured, the taker was near his spot but not settling on up to 48% of slices. That circling is
  // what a restart looked like: a man orbiting the ball instead of standing over it.
  spArrive: 1.5,
  // A struck restart has a RUN-UP. He sets himself back from the ball and off to one side, waits for
  // the box to fill, then runs at it and strikes it. Which side he stands depends on which foot he
  // kicks with, and that comes from where he plays: a man whose natural place is on the left of the
  // XI is left-footed. Central players are right-footed, as most footballers are.
  spRunup: 3.0, spRunupSide: 1.7, spRunTol: 0.60, spLeftOf: 4,
  // A free kick nearer the goal than spShootRange in a straight line, from where the posts stand at least spShootAng degrees
  // apart, is struck at goal; any other is delivered (setpiece.ts meFkAtGoal). 12 degrees keeps every kick from the middle
  // out to 27 m and sends the box's corner (10) and anything wider in as a cross.
  spShootRange: 25, spShootAng: 14,
  spWall: 4, spWallDist: 9.15,
  // THE WALL IS A DECISION (user, 16 October 2026: "more natural positioning during all set pieces"). How many men go in
  // it came from a coin (spWall plus the routine), and a free kick just outside shooting range had none at all. Now by
  // where it is: spWallBy[k] men inside spWallD[k] metres of the goal, one fewer from a tight angle (under spWallAng
  // degrees between the posts) and none from wider than the box's edge at that range; lined up from the near post in.
  spWallD: [21, 25.5, 30, 35], spWallBy: [5, 4, 3, 2], spWallAng: 14,
  // THE PENALTY LINE-UP. Everyone else waits on the edge of the area beside the D, side by side with a man of the other
  // side, the defender on the inside, spPenGap metres apart -- where the rebound is fought for -- and a side's rest
  // defence (spPenBackN men) and the other side's spPenUpN forwards wait near halfway. It was one bunched line ten metres
  // behind the spot, the two sides standing on each other, walked out of the box by the referee at nine metres a second.
  spPenGap: 1.15, spPenBackN: 2, spPenUpN: 1,
  // The floor under an open-play penalty's wait, in slices (six seconds): the referee's whistle, the ball placed. The
  // kick then goes when the area is clear and the taker is on his mark (match.ts meDead). And how far from the middle
  // the pairs nearest the D stand: 8.9 puts them 10.85 m from the spot, clear of the ten metres the law keeps empty
  // (8.2 was 10.28, inside the reach of the rule that walks a standing man out).
  spPenMinT: 24, spPenEdgeY: 8.9,
  // A DEAD BALL IS WALKED TO. Everybody sprinted to every restart's mark, the length of the pitch to a kickoff included.
  // Not playing it quickly, a man goes at spWalkFar of his pace from beyond spWalkFarD of his mark and spWalkNear inside
  // it, until the restart has used spWalkHurry of its patience; the man on the ball, the keepers and a throw are exempt.
  spWalkFar: 0.62, spWalkFarD: 12, spWalkNear: 0.42, spWalkHurry: 0.6,
  // THE KICKOFF SHAPE. Each man stands at koDepth0 of halfway's distance from his own goal plus the rest of it in
  // proportion to his formation depth, so the back line waits about fifteen metres behind halfway, not on its own box.
  koDepth0: 0.62,
  // The side waiting for it stands koWait times as far off halfway, so its back line is about twenty-four metres back,
  // deeper than the kickers', with the midfield between it and the forwards on the circle.
  koWait: 1.5,
  // How far the defending side has to stand off the ball, per restart. Ten yards at a free kick and
  // a corner, two metres at a throw; a goal kick, a kickoff and a penalty each have their own rule
  // and are not in here. Enforced on the TARGETS, so they walk back rather than being teleported.
  spKeepOut: { freekick: 9.15, corner: 9.15, throw: 2 },
  spMaxBall: 45,        // how far a restart will be played
};
export const ME_MATCH_TICKS = ME_SIM_MIN * ME_TPM;
// Thirty minutes on the same scale the ninety uses, so extra time needs no second clock.
export const ME_ET_TICKS = Math.round(ME_MATCH_TICKS / 3);
export const meMinute = (tick) => Math.min(90, Math.floor(tick / ME_MATCH_TICKS * 90));
// ...and what the board shows on top of it. meMinute stops at 90 on purpose -- the clock a
// footballer plays to does, and meChase reads it as "minutes left" -- but a goal in stoppage still
// has to be WRITTEN 90+4, so the two halves of the time are stamped separately. `at` is the tick
// the current period began on: 0 for normal time, the first tick of extra time after that.
export const meAddedMin = (tick, at = 0, len = ME_MATCH_TICKS) =>
  Math.max(0, Math.floor((tick - at - len) / ME_MATCH_TICKS * 90));

export const CFG = {
  // The worth of simply still having the ball afterwards. Without it a safe sideways pass scores near
  // zero and nobody ever recycles possession.
  keep: 0.030,
  // How much a ball is worth for the ground it gains, per metre. Without a real term here the safest
  // option is always to pass sideways, and since keeping the ball scores the same wherever it is, the
  // optimal policy is to recycle in your own third for ninety minutes -- which is exactly what the
  // engine did once midfield pressing was correctly switched off: 527 passes at 96% and no shots.
  // meVal is exponential, so fifteen metres of progress seventy metres from goal is worth 0.0026
  // while simply keeping the ball is worth 0.030 -- out there, recycling was TEN TIMES better than
  // going forward. Measured: 55% of all passes went backwards, teams finished a ten-second
  // possession further from goal than they started, and the ball reached the final third only by
  // turnover. Ground gained has to be worth something where the value surface is flat.
  // WHAT GROUND IS WORTH AGAINST SIMPLY KEEPING IT. The value surface is nearly flat through
  // midfield -- twelve metres of progress reads 0.007 on it while merely still having the ball is
  // worth keep, 0.030 -- so retention beat progression four to one before risk was even counted and
  // these two nudges are what argue the other way. At 0.0010 and 0.0030 they could not: the average
  // pass in this engine went 0.5 m BACKWARDS, 60% of passes were played backwards, and only 9.4% of
  // moves starting in a side's own third ever reached the final third against a real fifth.
  // Doubled, with room half again: measured over 40 matches a cell, progression from deep goes to
  // 15.7%, the average pass to +4.4 m and backward passes to 44%. It is not free -- completion falls
  // from 81.9% to 77.3%, which is the honest price of attempting the harder ball, and it is the
  // reason this is a pair of numbers rather than one: pull alone moves direction without moving
  // progression, and room alone moves neither far enough.
  // 0.0020 was set against the pessimistic belief; see passCal* -- 0.0013 with the belief honest.
  fwdPull: 0.0013,
  // The pass length a side is looking for, and how far each step of the passing instruction moves
  // it. passWantW is what a metre away from that length costs in the pass score -- the whole of the
  // instruction's authority now, and deliberately a preference rather than a veto.
  // passBand is the free half-width around the preferred length -- inside it every ball costs
  // nothing, outside it the charge starts. loftD/loftDir are the ground-to-air crossover and
  // how far a notch of directness moves it. Both sweepable; see meDecide.
  // passWantW was 0.0006 and could not bite at all: mean pass length ran 17.6-20.2 m across all
  // fourteen styles and Route One sat a metre from Tiki-Taka. Swept at 0.0040 and 0.0025 with the
  // band in place -- mean pass length from the shortest style to the longest, then the lofted share,
  // then the blocked spread and goals a match:
  //   0.0040   12.7 -> 23.5 m   13% -> 62%   spread 0.445   goals 2.85
  //   0.0025   14.1 -> 22.6 m   16% -> 56%   spread 0.452   goals 2.77
  // Real football runs about 15 m for a short side to 22 for a direct one, so 0.0025 is the honest
  // match; it also recovers Control Possession, which 0.0040 left toothless at 1.03 goals and 7.3
  // shots a match. The two settings are indistinguishable on spread.
  passWant: 16, passWantStep: 4, passWantW: 0.0025,
  // loftD: past this a ball to feet goes in the air. It sat at 26 m when the grass could not carry a
  // ground pass beyond 19; on real grass a firm ball along the floor reaches thirty-odd metres, and a
  // side that lifted everything past 26 was playing a heading contest every time it went long.
  passBand: 6, loftD: 32, loftDir: 3,
  // How much clearer the AIR has to be before a ball inside loftD goes over instead of along the
  // grass. At 0.45 the marginal chip flew constantly and died half the time: 10-18 m lofted balls
  // completed 51% against 83% for the same ball on the ground, 8% of all passes. The chip has to
  // be clearly the better ball, not slightly.
  loftBar: 0.75,
  // THE KINDS OF BALL (decide.ts, pass.ts). Each is its own flight and its own reason to be played.
  // A SWITCH is a ball across the field, more than switchLat metres of it and longer than switchD:
  // driven flat rather than floated, so it gets there before the block can shift. switchW is what
  // the room it lands in is worth to a side that has moved the ball away from a crowd.
  switchLat: 22, switchD: 24, switchW: 0.02,
  // A CROSS comes from out wide in the last crossFromX metres of the pitch, at least crossFromY off
  // the centre, to a man in (or running into) the area -- within crossBoxX of the goal line and
  // crossBoxY of the centre -- and is flighted to arrive at crossZ, a head. A header from a cross is
  // worth crossHeadK of a shot from the same spot to the man deciding whether to cross it.
  crossFromX: 32, crossFromY: 11, crossBoxX: 19, crossBoxY: 13, crossZ: 1.85, crossHeadK: 2.6,   // 0.55 until the header was given its pace, 1.0 then; 2.6 with the goal mix (22 Nov 2026, below)
  // PASS AND MOVE: the give-and-go. A man who plays a short ball forward of his own third goes past
  // his marker for the return: wallP of the time, more for a side that passes short (wallShort per
  // step of passingDir) or plays with freedom (wallCre per step of creativity). The run is wallRunL
  // metres goalward, wallRunT slices long, and only from a pass shorter than wallMaxD.
  wallFrom: 36, wallMaxD: 22, wallRunL: 12, wallRunT: 10, wallP: 0.30, wallShort: 0.12, wallCre: 0.10,
  // THE THIRD MAN: a ball played into a team-mate's feet sends somebody else in behind, off the
  // shoulder, for the lay-off. tmP of the time, tmCre more per step of creativity, from a pass
  // received beyond tmFrom metres of our own goal, by a man within tmMaxD of the receiver.
  tmFrom: 40, tmMaxD: 26, tmP: 0.30, tmCre: 0.10,
  // FIRST TIME. At the moment a ball reaches him he may play it on without stopping it -- the lay-off,
  // the wall pass, the ball round the corner -- if what is on NOW beats what is on after a touch by
  // ftActNow, and the ball is below ftMaxZ.
  ftActNow: 0.08, ftMaxZ: 1.0,
  // THE KEEPER'S HANDS. Out of his hands he rolls it inside gkRollMax metres, throws it inside
  // gkThrowMax, and past that he kicks it; a throw is gkThrowOk more likely to arrive than a kick.
  gkRollMax: 20, gkThrowMax: 32, gkThrowOk: 1.10, gkThrowZ: 0.35, gkThrowShort: 2.5,
  // THROW-INS are thrown, inside throwMax metres. A man strong enough (longThrowStr) takes the ones
  // within longThrowX of their goal line, from as far as longThrowWalk away, and hurls them into the
  // area from up to longThrowMax -- a corner from the touchline.
  throwMax: 24, longThrowX: 30, longThrowStr: 78, longThrowWalk: 22, longThrowMax: 34,
  // A FLICK-ON is a header played on to a team-mate running beyond, in the direction the ball was
  // already travelling (within flickCos of it), flickMinD-flickMaxD away, from further than
  // flickGoalD from goal: the knock-on of a long ball, never a header teed up in the box. Its pace is the header's law
  // (headE), and it is flickNoise degrees wide at the worst.
  flickCos: 0.70, flickMinD: 5, flickMaxD: 22, flickGoalD: 26, flickNoise: 14,
  // The range he is looking to shoot from, and how far each step of chance creation moves it.
  // shotBand is the free zone beyond the preferred range before distance starts costing him, and it
  // is ZERO because the band was the wrong idea here. A threshold only works if it sits inside the
  // distribution it is filtering: mean shot distance is about 12.5 m, so shotWant 14 plus a band of
  // 3 put the neutral cutoff at 17 and the term was inactive for nine shots in ten. Swept 3 / 1.5 /
  // 0, the gap between Work Ball Into Box and Shoot On Sight ran 0.79 / 1.34 / 1.83 m and the share
  // of shots from beyond 16 m went 10-20% / 9-25% / 9-34%, with goals a match flat at 2.86 / 2.73 /
  // 2.88. Kept as a named zero rather than deleted: if the shot distribution ever moves, this is the
  // knob that has to move with it.
  shotWant: 14, shotWantStep: 5, shotWantW: 0.004, shotBand: 0,
  // Extra touches per step of the dribbling instruction, before he has to release it.
  // Halved. dribbling turned out to account for ~70% of the entire territorial difference between
  // playstyles -- zeroing it collapsed the field-position spread from 26.4 m to 7.6 m and every style
  // landed between 36 and 44 m up the pitch. It reached the game twice: here, as how long a man keeps
  // running with it, and (added at the same time as this comment) as whether he chooses to carry at
  // all. The same double-count that made tackling the loudest instruction in the engine. Swept
  // together, 0.005/1.0 puts the spread at 15.0 m -- dribbling still shapes territory, it no longer
  // decides it -- while keeping a shot spread of 5.8 across the fourteen.
  dribHold: 1.0,
  // Metres the whole side shifts while its own keeper has the ball, per step of GK distribution.
  gkDistPush: 9,
  // ...and metres the men who are NOT the intended receivers shift at a goal kick. Going long with
  // the whole side still standing on the eighteen-yard line means conceding every second ball.
  gkShapePush: 12,
  // The shallowest any leftover outfielder stands at his side's own goal kick, in metres from his
  // own goal line. The kick is taken at 5.5; halved formation depth stood the centre-halves level
  // with it in front of the goal mouth, and the take then aimed the kick at them. Thirteen is a
  // back line receiving on the edge of its own box, comfortably clear of the ball, jitter included.
  gkShapeMin: 13,
  // How much of the usual depth gate a counter-attack is allowed to ignore. A break starts deep.
  brkDepth: 0.35,
  // How deep the ball has to be for a side to count as building, and how far the midfield shifts
  // for it per step of the approach instruction: back to offer a short one, or up to go beyond.
  buildDepth: 38, buildDrop: 9,
  // How much the passing instruction squeezes the shape toward the ball. Short passing without it
  // is an order to play a ball that is not on.
  compactDir: 0.15,
  // Slices of extra dwell per step of time-wasting, and only while in front. wasteHold is on the
  // ball; wasteT is the one that matters -- how much longer a restart takes, per step, capped at
  // spMaxT so a stoppage cannot hang. wasteCard is the chance per step that the referee has had
  // enough of it, and a second yellow is a sending off like any other.
  wasteHold: 2, wasteT: 10, wasteCard: 0.05,
  // What it costs to give the ball away here: the opponent starts a possession, and the closer to your
  // own goal the worse that is. Without this term the expected value of a pass was ok*value with no
  // downside, so a 50% ball into the box outscored a 95% square pass every time -- completion sat at
  // 70% against a real 80% and far too much of it reached the box.
  // 0.12 was calibrated against a belief that undersold every risky ball; with the belief honest
  // the same cost of losing it buys less caution, so 0.18. See passCal*.
  // Raised 0.18 -> 0.28 in the completion rework: the league attempted passes down to whatever
  // belief this tolerated, so every physical completion gain was spent on extra aggression until
  // the marginal ball was as risky as before. Swept 0.18/0.26/0.34: completion 69.6/71.2/73.9 and
  // goals 2.74/2.63/2.38 -- 0.34 is catatonic, 0.28 prices a professional's actual respect for
  // possession. The manager instructions scale risk appetite around whatever this is.
  // 0.36 -> 0.395 with the balance overhaul: pressActNow makes pressed men release the least-bad
  // ball early, which is the point, and it costs completion at the league level -- 77.8% fell to
  // 76.9. loss is the equilibrium dial (0.18 -> 0.36 bought 69.6 -> 80.0, ~0.58pp per 0.01), so the
  // level is put back here rather than by softening the release change that bought the balance.
  loss: 0.395,
  // How fast running with it stops working as defenders close. At 0.055 a carry retained 88% with a
  // man on him, so the safest option was always to keep running and passing collapsed to a fifth of
  // its real rate. Real dribble success under genuine pressure is closer to half.
  carryRisk: 0.16,
  carryAdv: 8,
  // A carry is a RUN, not a jump. Moving him four metres in one slice is a teleport, and that is what
  // it looked like. It now sets a drive lasting several slices, during which he runs with the ball at
  // carrying pace and can be tackled the whole way.
  // How long a player dwells on the ball before doing anything. It used to be SEVEN slices -- nearly
  // two seconds -- for a player in space and two for a player under pressure, so the commonest sight
  // in the match was an unmarked man standing still until a defender arrived. A touch and a look is
  // half a second; being closed down makes you quicker, not slower.
  // Floors. A positional engine resolves a few hundred duels a match in sequence, so a 1.2x edge per
  // duel compounds to 200:1 over a chain -- measured, a 29-point gap produced a 9.75 goal difference
  // against the old engine's 3.31. Real football has floors everywhere: the best side in the country
  // still gives the ball away to the worst, and a hurried clearance still travels. These are what stop
  // small per-duel edges from multiplying into routs.
  // NO floor on the pass DECISION. Resolution is physical -- there is no completion roll left to
  // bound -- so a floor here does nothing but make hopeless balls look viable. The risk model drove a
  // pass through three men down to 0.08 and this clamped it straight back up to 0.34, which is
  // exactly the "why on earth did he play that" ball. A man with no pass on should dribble.
  passFloor: 0.02,
  carryFloor: 0.46,
  // Tackling, per tick of contact. Ablation put almost the entire rating-gap blowup here and nowhere
  // else: switching this duel off alone took a +20 game from 8.71 GD to 3.29, and took the weaker
  // side from 2.3 shots to 20. The cause is that this is rolled every tick a defender is in reach, so
  // whatever edge it carries is raised to the power of the ticks in contact -- a 1.28x per-tick edge
  // became 1.5x per possession and a rout over a match. Hence a deliberately narrow band.
  // A tackle is CONTACT, not a transfer of ownership. Winning the duel used to teleport the ball to
  // the tackler's feet with no event emitted at all, which is why it read on screen as the ball
  // simply changing colour. How often he comes away with it under control depends on how well he got
  // there: a good tackler who is properly set keeps it, a man stretching at arm's length pokes it
  // loose and it is anybody's.
tackleCleanSkill: 0.34, tackleCleanGap: 0.10, tackleLoose: 7,
  // What "get stuck in" and "stay on feet" are actually worth. Both were dead settings in this
  // engine: more challenges won, more free kicks conceded.
  // foulAggr was 0.0014 -- the tackling instruction moved the foul rate by fourteen HUNDREDTHS of a
  // percent, which is indistinguishable from not reading it at all. A quarter either way is a real
  // difference between a side that dives in and one that stays on its feet.
foulAggr: 0.25,
  // Marking distance. This is geometry, not skill, so tightening it makes the game harder for everyone
  // equally -- it lowers chance quality without touching the rating gap, which is exactly the knob to
  // reach for once the skill-dependent duels are bounded.
  // How far goal-side of his man a marker is held, as a floor rather than a target. markBase is
  // where he would like to be; this is the line he may never be caught upfield of.
  // Swept 0 / 1.2 / 1.8 / 2.5 against the whole regression, not just the marking metric. 2.5 buys
  // goal-side 61% -> 69% and unguarded men in our own box 30% -> 26%, but it drops the line with it:
  // offsides fall 2.06 -> 1.49 and shots from outside 15 m rise 51% -> 58%, and the score goes 13/21
  // to 11. 1.2 takes the nearest defender to a man in our box from 3.5 m to 3.2 and costs nothing.
  markGoalSide: 1.2,
  markBase: 2.10,
  markTighten: 1.10,
  // How fast a marker's target follows his man, and how far ahead of him it is aimed. An exponential
  // filter at 0.22 lags a target moving at 6 m/s by nearly a second of running -- measured, markers
  // in the box sat 5.3 m off the man they were supposedly on, and that gap WAS the filter. He is
  // tracking one person, not reading a noisy field, so he can follow properly.
  markSmooth: 0.55, markLead: 1.4,
  // How fast a player's target is allowed to move. Recomputed raw it twitched every slice and the
  // whole side looked like it was vibrating; at 0.22 a run takes about a second to redirect, which is
  // roughly how long a footballer takes to change his mind.
  targetSmooth: 0.22,
  // The execution layer. A footballer has mass: he takes about a second to reach top speed and cannot
  // reverse instantly. Steering the velocity toward what he wants rather than snapping to it is what
  // turns a set of positions into running, and it is the last thing between this and looking natural.
  // Separation, straight out of Reynolds. Five of the nine duties place a man relative to the ball or
  // to an opponent who is near it, so under contest the whole side converged and stood on each other.
  // A short-range repulsion between team-mates is the standard fix and costs almost nothing.
  sepR: 7.0,
  sepW: 0.25,
  // And a leash: however urgent the job, a player may not stray more than this from the zone his role
  // gives him. This is what stops one contested ball dragging eleven men into the same square.
  leash: 15,
  leashPress: 24,
  leashRun: 30,
  jockeyR: 3.4,
  // Where the presser stands once he has closed: this far off the ball, on the line between it and
  // his own goal. Goal-side, and in the way of the shot.
  //
  // TRIED AND REJECTED twice before the real cause turned up. Scaling the jockey distance down in
  // the shooting zone made the defence WORSE (nearest defender 4.0 m -> 4.3 m). Moving the presser
  // onto the ball-to-goal line as a separate zone rule did nothing (1-3% blocked at every stride
  // from 0.9 to 2.8 m). Both failed for one reason: he was never reaching ANY target he was given,
  // so rewriting the target could not matter. Measured, the presser stood on his own target 7% of
  // the time and 4.14 m off it. The fix is closeStop, not this. Kept at a plain standoff.
  jockeyStand: 1.5,
  // The two halves of the anti-freeze (both born of a 90-minute 95%-possession statue match):
  // a presser walks onto the ball once the carrier has camped pressTakeHold slices, and the
  // carrier's own carry option is hard-banned holdHardT slices past his touch budget.
  pressTakeHold: 10, holdHardT: 40,
  // ...and the third: a stationary ball further than this from the man who nominally holds it is
  // nobody's ball. Control reach is 0.70; the slack covers a settling touch without ever letting
  // "possession" stand for a ball the holder cannot reach.
  // ...and a touch now PLACES it (touch.ts): a first touch into space stops a stride or two ahead of a
  // man who was standing when he took it, and he is on his way to it. At 1.6 m that was taken off him
  // as he set off, 25 times a match; 3.0 still lets go of a ball he has genuinely left behind.
  holdLostR: 3.0,
  interceptW: 1.9,
  // Only the man actually going for the ball runs flat out. Everyone else -- markers, the man
  // getting back into shape, a runner in behind -- works hard but does not sprint, because a
  // footballer cannot and does not. Being "committed" used to grant TOP SPEED, and with 44% of the
  // pitch flagged committed at any moment the whole match was played at a sprint: mean 3.7 m/s
  // against a real 2, and a third of all player-slices above 5.5 m/s against a real three per cent.
  effortHard: 0.68,
  // How far from his target a committed man has to be before he stops working and starts running,
  // and over how many metres that ramps to a flat sprint. Inside recoverNear he is jockeying or
  // taking up a position; past it he is recovering, and recovering is done at full pace.
  recoverNear: 6, recoverSpan: 12,
  // How far out of his block slot a defending player has to be before he is getting back into shape
  // rather than standing in it, and the pace he does that at. trackBase MUST exceed blkSlew / top
  // speed (5.5 / 7.3 = 0.75) or the shape moves away from him faster than he may follow it.
  // trackBase 0.82 of a 7.3 m/s top speed is 5.99, against a block that slides at blkSlew 5.5 --
  // half a metre per second of margin, so a man 6.5 m out of shape needs thirteen seconds to get
  // back into it and in an eighteen-minute match never does. Measured, the median defender stood
  // 6.5 m off the slot he had been given with a 90th percentile of 17.6, and 4.5 of ten outfielders
  // were still in the opponent's half while their own side defended.
  trackFrom: 3, trackBase: 0.94,
  // A beaten man chases rather than returns to shape: the ball has to be at least recoverBehind
  // metres goal-side of him, and inside recoverZone of his own goal for it to be worth the run.
  recoverBehind: 2.0, recoverZone: 45,
  // ...and only the man who was beaten, only if he is near enough to the ball to have been the one
  // beaten by it (recoverFrom), and he runs to a point recoverAhead metres goal-side of the ball
  // rather than trailing it.
  recoverFrom: 16, recoverAhead: 9,
  accel: 0.42,
  turnPenalty: 0.55,
  // Line of engagement, in metres from your own goal: how far up the pitch you will go to close the
  // ball down. Beyond it the side just holds its shape and waits, which is what a block IS. The
  // default sits around halfway; pressingLOE pushes it into their half or drops it onto your own box.
  loeBase: 72,
  loeStep: 15,
  // How tightly the side without the ball squeezes toward it, and how far a man will travel to close
  // it down. Too loose and nobody ever gets near the ball; too tight and eleven players chase it.
  compactDef: 0.22,
  compactAtk: 0.06,
  // WIDTH. widthStep is what one notch moves the distance of a slot from the centre line, so the
  // full range runs about 0.68x to 1.32x of the formation's own shape. widthPull is how much the
  // same notch stops a man drifting toward the ball when it goes to the other side -- holding width
  // is the half of the instruction that keeps a switch of play on. widthEdge keeps the widest
  // setting from posting a full-back on the paint. See meAnchor for what this was fixing.
  widthStep: 0.16, widthPull: 0.20, widthEdge: 3,
  // The old literal 14 out of meFindSpace, now a named constant so width can scale it.
  crowdR: 14,
  // holdDev is how much a metre of deliberate displacement stiffens the base pull in
  // meFindSpace, so an instruction defends its own slot. spaceInner is the second search ring,
  // as a fraction of ME_SPACE_R, which is what lets the search adjust instead of jump.
  holdDev: 0.35, spaceInner: 0.5,
  // How many defenders leave their zonal spot to pick up a man, by how deep the ball is in our half.
  // Ten was the old value and it destroyed the shape entirely; these are tuned against shots conceded.
  laneK: 0.70,
  // Real football completes about 80% of its passes and wins maybe half its take-ons. Getting that
  // ratio wrong is what makes a side dribble instead of playing: at 66% passing and 85% carrying, the
  // engine ran 963 carries to 554 passes, which is the opposite of the sport.
  passBase: 1.06,
  // How much the passer's own skill lifts his BELIEF that a ball will arrive: passSkillLo +
  // pass/99 * passSkillW, anchored near 1.0 at a 75-rated midfielder (pass attr 80).
  // ON THE OCCUPIED BAND, not attr/99. Execution has always used meTech -- see its note: forty OVR
  // points squeeze into thirty attribute points, so attr/99 makes everybody identical -- while the
  // BELIEF stayed on the compressed scale, so the engine struck a pass on one measure of a player
  // and decided it on another. Measured: a 90-rated playmaker thought a ball 5% likelier to arrive
  // than a 77-rated one did, which is why no midfielder ever became his side's creator. Re-anchored
  // so a 75-rated midfielder (pass attr 80, meTech 0.80) keeps the 0.995 everything was calibrated
  // against; the spread around him widens from 11% to 27% across the league.
  passSkillLo: 0.515, passSkillW: 0.60,
  // WHAT IT TAKES TO SEE A PASS. Hardness is the through ball, the blocked lane and the long ball,
  // capped at one; visMiss is what a man who reads nothing gives up on the hardest of them, in the
  // same units meDecide scores everything else (roughly 0.1 to 1). Scaled by (1 - meMind), so an
  // elite player pays none of it.
  visMiss: 0.12, visThru: 0.60, visLane: 0.50, visD0: 18, visDSpan: 25,
  // WHAT THE DECISION BELIEVES AGAINST WHAT HAPPENS. Measured over 76,000 passes (test/ratings.mjs
  // logs them): balls the decision rated at 0.19 reached the man they were played to 62% of the
  // time, 0.61 reached him 70%, 0.94 reached him 87%. The estimate was far too pessimistic low
  // down and a little optimistic at the top, so the objective every player optimised was a
  // conservative one -- and that was the ceiling on what judgement is worth: a sharp player
  // picked the safe ball precisely, a noisy one stumbled into the forward ball that came off.
  // The belief is now P = logistic(passCal0 + passCalB ln okBase + passCalR ln okRisk + passCalL
  // ln okLate), fitted on the chosen passes' outcomes. Re-fit with `node test/ratings.mjs` if
  // any term of okBase, mePassRisk or the late-receiver ramp moves; the fit is printed.
  // WHAT IT DID TO THE GAME, AND WHAT WAS RE-TUNED AROUND IT. Honest beliefs made every forward
  // ball rational: completion fell 74% -> 64%, balls into space rose from 38% to 52% of passes,
  // goals 2.80 -> 3.18. The brake on that had been the pessimism itself, so the ground terms that
  // were set high to overcome it came down (roomFwd 0.0045 -> 0.001, fwdPull 0.0020 -> 0.0013) and
  // the cost of giving it away went up (loss 0.12 -> 0.18). Swept loss / keep / roomFwd / fwdPull
  // one and two at a time over 400 matches each: loss alone was weak (0.30 bought five points of
  // completion and crushed shooting), keep only added volume (131 passes a side at 0.12 with the
  // same mix), the ground terms were the lever. Landed: completion 70.7%, into space 39%, lofted
  // 33%, 16.8 m a pass, 2.85 goals, 9.4 shots a side at higher xG each. The payoff, which was the
  // point: a midfielder ten OVR above his own XI's mean now gets +1.8 more balls a match and
  // rates +0.28 higher, against +1.1 and +0.15 before, and a better passer's sharper judgement
  // finally buys him something because the objective he sharpens is the real one.
  // Refitted at the landing (400 matches); `node test/ratings.mjs check` holds it within 0.30.
  // passCal0 carries +0.10 over the joined fit's 2.35: the 0.3-0.5 belief band sat 0.06 under
  // its real completion across three independent fits -- a residual of the model's shape, not of
  // any one sample -- and recentering the intercept closes it while the high bands stay inside
  // tolerance. Do not chase that band with more derive cycles; it oscillates.
  // Refit 29 Aug 2026 (the check had been printing the drift for five reworks): the shipped
  // belief ran about five points optimistic everywhere and priced a late-arriving receiver far
  // too kindly (L 3.08 against a fitted 3.43) -- players attempted interceptable balls because
  // the model told them they would keep them, and in their own third the honest clearance kept
  // losing the argument to a dishonest pass. Passing for its own sake was this line.
  // Second iteration 29 Aug (the fit's own note says the chosen passes move with the belief):
  // L was still chasing at 3.87 on the new distribution -- late balls still over-believed.
  // Refit 30 Sep 2026 after the touch rebuild (real grass, timed contests, receivers who watch the
  // ball in): fitted 2.32 / 1.30 / 1.32 / 13.78 against shipped 2.17 / 1.17 / 1.84 / 6.78, with balls
  // believed at 0.42 completing 0.55. A late receiver now costs twice what it did -- the pass is
  // quicker, so arriving late for it matters more -- and lane risk less, for the same reason.
  // NOT TAKEN: a second iteration once the economy settled fitted 2.80 / 1.63 / 1.29 / 12.42 -- the
  // belief still four points pessimistic where most passes live -- and shipping it made passing
  // braver and scoring rise from 2.73 to 3.01 a match. Passing is rebuilt next and refits then; until
  // it is, the slight caution holds the scorelines.
  // Refit 15 Oct 2026 (400 matches, cloud run 38766807350) once defenders read a pass once from the strike (match.ts,
  // seenD): the belief ran ten points optimistic where most passes live (0.79 believed, 0.67 kept) and completion fell
  // 81.6% -> 75.5%. L keeps its shipped figure: fitted on the few dozen late passes it swung to 0.29.
  // Refit 15 Oct 2026 again (400 matches, cloud run 38790625332) once the man a ground pass is played to met it on the law
  // he moves by (match.ts, the passers rework): fitted 1.49 / 0.80 / 0.66 against shipped 1.37 / 0.72 / 0.80, completion
  // 75.5% -> 76.7%. L keeps its figure again: the fit's 6.05 stood on 40 late passes of 39,121.
  // Refit 16 Oct 2026 (400 matches, cloud run 38884573393) once passes led a running man into his stride, a high ball was led
  // for its own flight, and the man it was for and the men contesting it read that flight (match.ts): the belief ran seven
  // points pessimistic on the ground (0.71 believed, 0.78 kept) and ten optimistic in the air (0.66, 0.56), so passCalH, a
  // ball in the air, joins it. Fitted 1.85 / 0.78 / 0.71 / -0.82; L keeps its figure, fitted on the few late passes.
  // passCal0 1.85 -> 2.30 and passCalH -0.82 -> -1.27 on 22 November 2026, PROVISIONAL, off eight traced matches of the
  // best national sides with the firmer ball (passArrive*): the belief topped out at 0.86 whatever the pass, and balls to
  // feet believed at 0.5-0.7, 0.7-0.85 and 0.85+ were kept 69%, 82% and 89% of the time. The same shift on every ground
  // ball puts those at 0.70, 0.85 and 0.91; a ball in the air keeps the belief it had. Refit all five at the next
  // calibration (test/ratings.mjs fit).
  // ...and refitted on the cloud the same day (run 45021085859, 86,740 open-play passes of every league and the national
  // sides on the rebuilt engine): 2.53 / 0.58 / 0.98 / 25.20 / -1.62. The late term keeps 13.78 as before (few passes are late).
  passCal0: 2.53, passCalB: 0.58, passCalR: 0.98, passCalL: 13.78, passCalH: -1.62,
  // THE RESTART'S OWN BELIEF (mind/decide.ts mindRestart, 16 October 2026): whether his side still has the ball five
  // seconds after a throw, a goal kick or a deep free kick -- a restart is almost never cut out on its way (98% reached a
  // team-mate), and what a press takes is the ball the man receives under it. The open-play components plus a ball in the
  // air (passCalSH) and one term for any contest at all (passCalSC): any defender who can reach the ball's path cost a
  // restart about ten points however slim his chance. Priced on the open-play belief instead, an unmarked centre-back
  // eight metres away looked like the 84% that belief tops out at, no safer than a punt, and keepers went long. Fitted by
  // test/specs/restarts.mjs (its `fit`) on the restarts the taker chose.
  // ...and the men who will close the receiver down (passCalSQ, per ten points of their eleven's rating above passCalSQ0):
  // fitted on League One alone and the nations, the first fit believed League Two's restarts kept 71% when they kept 81%,
  // and the nations' 73% for 68%. Fitted 16 October 2026 on 83,010 restarts chosen by the taker on the first fit (cloud
  // runs 38832347871 League One, 38832333090 League Two, 38832362499 nations): every field within two points, every kind
  // and length within six. okLate never binds at a restart (the man is set), so its term is nought.
  passCalS0: 1.77, passCalSB: 0.26, passCalSR: 0.40, passCalSL: 0, passCalSH: -0.74, passCalSC: -0.34,
  passCalSQ: -0.81, passCalSQ0: 79.6,
  // Completion lost per metre of pass length -- see meDecide, the sole price of directness.
  // Swept 0.0072 / 0.0100 / 0.0130 against Much More Direct: its edge held at +0.167 / +0.162 /
  // +0.258 and its territory at 45.3 / 46.3 / 46.7 m. Making long balls fail more does NOT price
  // directness, because a long ball that fails still moves the ball forty metres upfield -- the
  // opponent wins it in their own half either way. Completion is not the lever; what a side can do
  // after winning it deep is. Left where it was.
  passDistK: 0.0072,
  recvPress: 1.40,
  // The same thing for a ball played OVER the man marking him rather than into his feet. See the rp
  // term in meDecide -- a lofted ball into an area is an aerial contest, and being tight to a man
  // does far less to stop a header than it does to stop a pass being received. Sharing one
  // coefficient priced a cross at a defended box's GROUND-pass completion.
  // Swept 1.40 / 0.55 / 0.30 / 0.15 at blkDrop 14, 36 matches a cell -- balls landing in the box a
  // match, then crosses, then pass completion and goals:
  //   2.8 / 0.8 / 79.5% / 2.83     4.4 / 1.1 / 78.4% / 2.92
  //   4.9 / 1.1 / 77.0% / 2.67     6.0 / 1.4 / 77.7% / 2.83
  // 0.55 buys 57% more balls into the area for a point of completion. Past it the returns go flat
  // and the whole game's completion starts paying for it.
  recvPressHigh: 0.55,
  // ---- distribution and clearances ---------------------------------------------------------
  // Getting rid of it was gated at press > 2.1 -- three opponents inside six metres. Below that bar
  // it did not exist as an option at all, so a keeper being closed down had nothing to choose from
  // but the least-bad short ball, and played it into an opponent. Anyone in his own third has it
  // now, and it is AIMED: a clearance is still a football action, so it goes toward the best-placed
  // man upfield rather than blindly down the middle.
  // clearPanic: this deep it is always on the menu, pressure or not. Between there and clearDepth it
  // needs somebody actually on him. Beyond clearDepth it is not a clearance at all.
  clearPress: 1.1, clearPanic: 22, clearDepth: 40, clearOk: 0.46, clearMinUp: 12,
  // A CLEARANCE IS NOT A PASS. It used to fly on the identical loft solver as a high ball to a
  // teammate, so it arrived catchable on somebody's chest and read as a long pass. It is struck
  // harder and flatter (clearPow on the launch, clearFlat off the arc), never solved for less
  // than clearMinD of carry, and its landing is pushed clearPast metres BEYOND the outlet man --
  // relief that has to be chased in their half, not received.
  clearMinD: 40, clearPow: 1.18, clearFlat: 0.85, clearPast: 8,
  // What a clearance is actually WORTH: the danger it removes from your own goal. Scored as an
  // ordinary pass -- the value of the patch of grass it lands on, minus the cost of losing it there
  // -- it came out negative every single time, because meVal forty metres upfield is almost nothing
  // while the loss term is not. Measured: not one clearance in 1652 slices of a side on the ball in
  // its own third. They lobbed it around their own box instead and lost 31% of those balls.
  clearRelief: 0.07,
  // Into touch. Deep and swamped, the ball goes into the stand. A throw-in against you is a much
  // cheaper outcome than a turnover in your own box, and that difference IS the option -- it is
  // scored as the same loss every other action pays, discounted for the ball being dead.
  // THE ESCAPE VALVE, widened. A press's goals were measured coming off balls won in the pressed
  // side's OWN THIRD -- 73 of 93 traceable goals in the verticaltiki-catenaccio cell started from a
  // turnover at a mean 71.6 m up the pitch, 69% converted inside ten seconds -- and the reason the
  // pressed side kept coughing it up there is that its two escape options were rigged: into touch
  // only existed nearly on the goal line under maximum press, and a pressed clearance was aimed AT
  // a team-mate, so its failure mode was a charged-down ball at 33 m from goal with the block
  // scattered. A throw-in against you resets both shapes; a live strip does not. touchDepth now
  // covers the defensive third and touchPress opens at real rather than desperate pressure.
  touchDepth: 38, touchPress: 1.15, touchDiscount: 0.16,
  // ...and a clearance struck under press carries OVER its man rather than into the contest -- per
  // unit of pressure on the kicker, in metres. The ball lands beyond the target running forward,
  // which is where an outlet chases it, instead of dropping into the second-ball scrum at the
  // exact height the press wants it back.
  clearOver: 4.0,
  // The keeper's own distribution. Out of the hands is more accurate than a stroked pass, and what
  // he is really choosing between is playing out and going long -- which is exactly what the gkDist
  // instruction says. It was declared in the strategy object and read by nothing in this engine.
  gkRollD: 24, gkRollOk: 1.16, gkLongD: 32, gkDistW: 0.014,
  // THE GOAL KICK'S PLAN (setpiece.ts meGkPlan; user, 2 December 2026: "Goal kicks are very rigid and boring"). Every
  // goal kick was the same: the same line-up by formation slot, the same 25-slice wait, the keeper's one best ball, and the
  // other side's press setting unable to reach a ball 99 m from their goal. Now each is rolled off the restart's own seed.
  // Their answer first: press (front men onto the men showing), mid (their block up, nobody sent) or sit. gkPress0 plus
  // gkPressK per step of their pressingLOE is the weight of press, gkSit0 less gkSitK per step that of sit; mid is the
  // rest. Late on (gkLateMin) a side behind presses and a side ahead sits, by gkLateShift.
  gkPress0: 0.25, gkPressK: 0.18, gkSit0: 0.25, gkSitK: 0.10, gkLateMin: 75, gkLateShift: 0.3,
  // Then ours: the share that goes long is gkLong0 plus gkLongK per step of gkDist, more against a press (gkLongPress,
  // less the keeper's passing) and chasing late (gkLongChase), less against a side that sits (gkLongSit). A long one
  // goes into the channel gkChannelP of the time, else onto the target man. A short one splits the centre-backs (gkSplitP),
  // drops a midfielder between them (gkPivotP), or goes out to a full-back (the rest).
  gkLong0: 0.30, gkLongK: 0.40, gkLongPress: 0.25, gkLongSit: 0.12, gkLongChase: 0.25, gkChannelP: 0.45,
  gkSplitP: 0.45, gkPivotP: 0.25,
  // Where they stand (m from our goal, m off the middle, and how far each is rolled either way): the split centre-backs
  // at the corners of the box, the narrower pair when they are not the ball, the pivot, the full-backs; the long ball's
  // channel, gkChanY from the touchline.
  gkSplitD: 10.5, gkSplitY: 16.5, gkTightD: 13, gkTightY: 11, gkPivotD: 18, gkFbD: 22, gkFbY: 5, gkJitD: 2, gkJitY: 1.5,
  gkChanD: 63, gkChanY: 11,
  // The rest of a short one's shape: the next two midfielders in the half-spaces, gkMidY off the middle. A long one's back
  // line, pushed up for the second ball: its centre-backs gkLongCbD out and gkLongCbY off the middle, its full-backs.
  gkMidD: 32, gkMidY: 12, gkLongCbD: 26, gkLongCbY: 11, gkLongFbD: 34, gkLongFbY: 8,
  // How long it takes, in slices, rolled between the two: a short one goes when the shape is there, a long one waits for
  // the big men to get up the pitch. (The old fixed wait was 25, 37.5 displayed seconds, every time.)
  gkTBy: { short: [16, 26], long: [20, 30] },
  // The keeper's lean toward the ball his side planned: on his value, like gkDistW, so a planned man who is marked
  // still loses to one who is free.
  gkPlanW: 0.03,
  // THE FOUL. foulR is how near a challenge has to be to be one at all; foulBase is the chance per
  // slice that a man already that close goes through him. It is then multiplied by how fast he came
  // in (foulPace, per m/s of closing speed), reduced by how good a tackler he is (foulSkill: a
  // 99-rated tackler commits half as many), and scaled by the tackling instruction (foulAggr).
  // Calibrated against a real eleven fouls a side; the old flat roll gave 1.58.
  // Swept: foulBase 0.010 / 0.016 / 0.022 / 0.030 gives 6.2 / 10.1 / 12.4 / 14.9 fouls a side.
  foulR: 2.2, foulBase: 0.018, foulPace: 0.55, foulSkill: 0.50,
  // THE CARD. Severity is the same two things that made it a foul -- the pace of the challenge and
  // what he had to gain by stopping the move -- so a trip in midfield is a free kick and the same
  // challenge on a man running at goal is a booking. Real football: about 1.8 yellows a side and a
  // red every fifteen or twenty matches.
  cardPaceFull: 7, cardPaceW: 0.65, cardDangerW: 0.9,
  // cardYellow swept against foulBase: at 0.16/0.24 with eleven fouls the yellows come out at
  // 1.44 / 2.25 a side. Straight reds cut to 0.002 because most dismissals here arrive as second
  // yellows and the two together were running about three times the real rate.
  cardYellow: 0.148, cardStraightRed: 0.0065,
  // A BOOKED MAN IS A DIFFERENT PLAYER. Measured, second yellows came out at 0.265 a match against
  // a real 0.06 -- not because the yellow rate is wrong, 3.5 a match is right, but because nothing
  // here knew he was already on one, and independent rolls over eleven men predict 0.26 exactly.
  // The first fix damped the CARD, which says the referee goes soft on him. Referees do not; the
  // player does. He pulls out of challenges he would otherwise make (foulBooked), he needs the ball
  // to be a certainty before he goes to ground for it (tkGoBooked), and his manager starts looking
  // at the bench (subBooked). All three cost his side something real, which is the point: a booking
  // is a handicap you carry, not a dice roll you survive. Measured together: second yellows 0.19 to
  // 0.09 a match, and the number of booked men hooked before the end more than doubles.
  foulBooked: 0.50, tkGoBooked: 0.10, subBooked: 10,
  // How much less readily a challenge in the penalty area is given as a foul.
  // Swept against the penalty count: 0.30 gave 0.55 penalties a match from fouls alone against a
  // real 0.28 for all causes. At 0.115 the foul-derived share is about 0.21, leaving room for the
  // handball to make up the rest.
  foulBoxScale: 0.115,
  // INJURY, off the same challenge that made the foul. injP is the base chance a foul hurts the man
  // fouled, injPace scales it by how fast he was gone through, and injSerious is the share of those
  // he cannot continue with. Serious ones are rare on purpose: nothing can replace him yet.
  injP: 0.030, injPace: 0.25, injSerious: 0.16, injKnockT: 240, injKnockSpd: 0.86,
  // WHY HE WALKED, where the engine can tell. A challenge red is DOGSO if the man fouled had a
  // clear run at goal and nobody but the keeper behind him, and serious foul play otherwise --
  // dogsoDanger is how close to goal that run has to be pointing (meDanger units, 1.0 at the goal
  // line, about 0.05 at twenty-five metres). flashP is the chance per restart of an off-the-ball
  // flashpoint, which is the only way violent conduct and dissent can happen at all: everything
  // else the referee does here comes out of a tackle, and neither of those is a tackle.
  // dogsoCover is how many outfield defenders may still be goalside and it still count: the letter
  // of the law is the last man, but a single defender chasing back from behind the play does not
  // save a chance, and at zero the engine produced DOGSO on 9% of straight reds against a real
  // third or so -- a back four means almost nobody is ever the genuine last man.
  // dogsoRed is its OWN gate, not a label stuck on a straight red after the fact. A straight red
  // here is rolled off how hard he came in, and the foul that denies a goal is usually the opposite
  // of that -- a shirt pulled, a heel clipped, nothing violent about it. Labelling produced DOGSO
  // on 5% of dismissals against a real third, because cynical fouls were never reaching the roll.
  // A genuine denial outside the area is a sending off almost every time -- the residue is the
  // referee not seeing it that way. dogsoCover is retained only by the old headcount's ghost; the
  // test is meThruCover now. spaDanger/cardSpa are stopping a promising attack, handCardY is the
  // caution for a deliberate handball that did not deny a goal.
  dogsoRed: 0.88, dogsoDanger: 0.34, dogsoCover: 1, spaDanger: 0.075, cardSpa: 0.30,
  handCardY: 0.45, flashP: 0.00044, flashViolent: 0.62,
  // ADVANTAGE (match.ts meAdvOn, meAdvStep; the user, 24 November 2026: advantage in, and "it should expire after a
  // bit"). A foul given outside the area, on a man at least advFrom metres up the pitch from his own goal line, is
  // played on when he rides it: advRide of the time (0.42 measured 7.3 a match on the cloud, run 45299932594; 0.25 aims at four), less advPace for each metre a second the challenge came in at,
  // more for a strong man. It runs advT slices (four seconds). The ball lost to the other side inside that brings play
  // back for the free kick; after it the foul is gone and only the card remains, shown at the next stoppage.
  advT: 16, advFrom: 35, advRide: 0.16, advPace: 0.04, advStrong: 0.25,
  // SUBSTITUTIONS. subFromTick is how far into the match before a manager makes a change for tired
  // legs -- an injury is replaced whenever it happens. subStamina is the level he goes at, and a man
  // carrying a knock is treated as this much more tired than he reads. subSamePos favours a like-for
  // -like change over a better player out of position.
  subCap: 5, subFromTick: 1700, subStamina: 74, subKnockBias: 14, subSamePos: 8,
  // THE SECOND BRAIN'S BENCH (match.ts meCoachSubs; user, 11 October 2026), set by reasoning, not measured: before the
  // hour (subLateMin) a change for tired legs only once his legs are gone (pressLegs); the coach weighs every change
  // (match.ts meCoachSubs), seeing tiredness up to subReadPts / 2 points sooner for the best manager and as much later for
  // the worst. At most subWindows stoppages for changes in the ninety (the break not counted, one more in extra time),
  // subWinGap minutes or more apart. subLegsW is what a point of stamina costs a man, in points of rating: measured, a
  // side held at each stamina against the same side held fresh and some points down (test/specs/fatigue.mjs).
  // subLegsW measured 16 October 2026 (test/specs/fatigue.mjs): an eleven held at 85 / 70 / 55 / 40 stamina against the
  // same eleven held fresh and some points of rating down, by goal difference (xG misses the tired strike and the tired
  // keeper, and reads about two thirds as much). League One (run 38823429549, eleven 79.6 on average, 1,200 paired fixtures
  // an arm) lost 0.21 / 0.43 / 0.74 / 1.02 a match, which a fresh eleven loses 1.3 / 2.7 / 4.4 / 5.5 points down: 0.09 a
  // point of stamina. The twelve strongest nations (run 38825530405, 84.5, 720 an arm) lost about as much to their legs but
  // far less to a point of rating -- a rating point buys less at the top -- and read 0.16; League Two (run 38826379541,
  // 73.2, 1,200 an arm) the other way, 0.05. So a point of stamina is worth more of a better man's rating: [rating, worth]
  // pairs, read between them by the tired man's rating at the place, and held at the ends beyond them.
  // subTolerance: how much of a change's worth (rating points, above) a manager gives up for fresh legs. Set by reasoning,
  // not measured: real managers make about four of their five changes, and the usual gap from a starter to the man who
  // comes on for him is three or four points (League One 4.0, League Two 3.0, nations 3.0, the medians).
  subLateMin: 60, subReadPts: 6, subWindows: 3, subWinGap: 8, subLegsW: [[73.2, 0.05], [79.6, 0.09], [84.5, 0.16]], subTolerance: 2,
  // WHAT ELSE TAKES A MAN OFF (match.ts meCoachSubs; 23 November 2026, the rest of the manager rework; only in a match
  // that has managers). All set by reasoning from what managers do, none of it swept.
  //   subWon / subLost: [goals in front (behind), from the minute] at which a match is over: three up on the hour, two
  //   up with a quarter of an hour left; three down from the 70th minute, unless the tie has to be settled tonight. In a
  //   match that is over the gap to the reserve stops counting, and a man comes off for his legs or for being one of the
  //   side's best: subWonStar points for each rating point he stands above the eleven's mean.
  //   subPoorBar / subPoorPts: from the hour, a man whose match rating is under the bar is priced as the player he has
  //   been today: subPoorPts rating points off him for each point of match rating under it. (On the hour one outfield man
  //   in sixteen is under 6.3 and one in thirty-five under 6.0: 24 League One matches traced, 23 November.)
  //   subRiskFrom / subRiskPts: a booked man who has fouled again since the booking is worth subRiskPts to take off, from
  //   the break on (before the hour as well, the one change besides gone legs that is).
  subWon: [[3, 60], [2, 75]], subLost: [[3, 70]], subWonStar: 1,
  subPoorBar: 6.3, subPoorPts: 8, subRiskFrom: 46, subRiskPts: 4,
  //   subChaseMin: one or two behind from this minute, a forward comes on for a man of the line the more attacking
  //   neighbouring shape drops, and the side moves to that shape (manager.ts meShapeChase).
  subChaseMin: 75,
  // The corner's delivery, in a match with managers: the side's best man in the air among those it can reach is this
  // much likelier to be the one it is aimed at (setpiece.ts).
  spBestHead: 1.5,
  // Where a substitute comes on (match.ts meSub): this far from halfway on his own bench's side, this far inside the
  // benches' touchline. Ten and a half metres is the middle of his technical area as the Live Match draws it (user, 23
  // November 2026: the replacement comes on from the technical area; it was 2.5, by the halfway line).
  subEnterX: 10.5, subEnterIn: 0.5,
  // Stamina per metre run. Swept in test/stamsweep.mjs against what it does to the bench, because
  // the two are one question -- a threshold cannot fire if nobody ever gets near it:
  //   0.0026 -> half time 93.8, full time median 87.8, 0.29 subs a match   (what shipped)
  //   0.0050 -> 88.1 / 77.1 / 1.50
  //   0.0075 -> 82.5 / 68.4 / 5.86
  // 0.0065 lands half time near 85 and full time near 72, which is roughly four changes a match.
  // Goals and pass completion barely move across that whole range, so this is a free axis.
  drain: 0.0065,
  // STOPPAGE TIME: the fraction of dead-ball time played back, and a ceiling on it.
  addedFrac: 0.55, addedMax: 900,
  // Bodies in the way. About a third of real shots never reach the keeper, and this is the honest place
  // to put that: it depends on how many defenders are between the shooter and the goal, not on how
  // good anybody is, so it lowers scoring without touching the rating gap.
  // How much a spot is devalued by the men standing on it. See meValHere.
  valPress: 0.30, valPressMax: 0.80,
  // A clear sight of goal is a reason to shoot in its own right. How far out that reason survives is
  // a property of the finisher -- shotRange metres plus what his shooting buys him, so 14 m for a
  // centre-half and about 23 for a striker -- and it fades over shotRangeFade rather than switching
  // off at a line. Without this nobody ever elected to shoot from outside ten metres all match.
  // How much a carry is discounted for the time it takes, per unit of pressure already on the man.
  // At 1.4 a carrier with a defender engaged reads the spot eight metres on as roughly half what a
  // frozen defence would make it, which is what forces the ball to be struck rather than improved.
  carryDelay: 1.4,
  // Metres of room the spot ahead needs, DERIVED rather than picked: he covers carryAdv in about
  // 1.6 s and a defender covers the same ground in the same time, so anybody within roughly carryAdv
  // of the destination is standing on it when he arrives. carryReach adds the margin he needs beyond
  // that to actually get the ball out of his feet. At 9 the radius was smaller than the distance he
  // was travelling, which is why a clear sight from twenty-five metres still read as a free carry:
  // the lane was empty NOW and nothing modelled it closing.
  carryReach: 1.6,
  // Shape of the positional value surface, exp(-(d/13)^valP). SWEPT AND LEFT AT 1.0, the plain
  // exponential. 0.7 was tried on the reasoning that real possession value is steep in front of goal
  // and flat far from it, which is true, and that a stretched exponential delivers it, which is not:
  // p below 1 flattens the GRADIENT far out but also lifts the LEVEL there -- 0.038 to 0.054 at 25 m
  // -- so midfield became a comfortable place to stand, the drive to progress fell, and goals a
  // match went 2.90 -> 2.61 while the carry before a shot got LONGER, 13.1 m -> 13.9.
  // The algebra says no single exponential can do it. Steep near goal and flat far out are in
  // tension: the curve has to get from high to low, so steepening one stretch flattens another, and
  // p above 1 steepens the near range and the midfield together. A knee -- flat outside the box,
  // sharp inside it -- needs a different function, not a different exponent, and it re-prices every
  // pass, carry and clearance in the engine at once. Do not retry this as a one-line change.
  valP: 1.0,
  // Metres of extra range a completely unobstructed sight of goal buys.
  shotClearRange: 8,
  shotRange: 14, shotRangeSkill: 9, shotRangeFade: 7, shotLaneClear: 1.6,
  // 0.8 -> 1.8. What a clear sight of goal is worth to a man's appetite, and the knob that decides
  // how many efforts come from range. TRIED AND REVERTED at 1.15: long-range shots fell to 13.8%,
  // under the real 15-20% band, and goals a match went 2.83 -> 3.16 because the shots that survived
  // were closer and better. Fewer long efforts is not a free saving; it concentrates the mix.
  shotSight: 1.8,
  // A clear sight of goal is worth a great deal at ten metres and very little at twenty-five: past
  // that the keeper, not the bodies in front of him, is what stops it. Flat, it made a clean look
  // from twenty-two metres score like a chance and he shot instead of running at the goal.
  shotClearD: 10, shotClearFade: 14,
  // A long shot is right when going closer would make the chance WORSE. Distance always argues for
  // carrying; the bodies that will converge on him as he does argue the other way. A clean sight from
  // twenty metres with the box packed in front of him is a better chance than a crowded one from
  // twelve, and that -- not distance alone -- is when a man should hit it.
  // The mirror of shotNowW: what a man gains by carrying INTO a better chance rather than striking
  // the one he has. See the drive-at-goal term in meDecide.
  // Swept 0 / 0.25 / 0.45 / 0.8 over 1,645 shots, both sides Balanced. Worked chances (twelve
  // seconds or more on the ball) and the shot they produce:
  //   0     0.118 xG from 12.1 m   6.9 shots a match   0.741 xG a match
  //   0.25  0.123 from 11.4        5.7                 0.756
  //   0.45  0.160 from 10.8        4.9                 0.738
  //   0.8   0.169 from 10.8        4.3                 0.680
  // 0.45 buys a 36% better worked chance from a metre and a bit closer at NO cost in total output --
  // it redistributes rather than adds, which is what driving at goal instead of striking from range
  // looks like. Past that the carry starts beating shots it should not and the total falls away.
  // NOTE WHAT IT DOES NOT FIX: turnover chances improved too, 0.167 to 0.234, so transition still
  // out-creates possession by about the same ratio. This corrects an asymmetric decision; it does
  // not make keeping the ball pay.
  carryShotW: 0.45,
  shotNowW: 4.5,
  // How clear the sight of goal is, in the SHOT PROBABILITY itself rather than merely in appetite.
  // Two shots from fourteen metres -- one with five bodies in the way, one clean through on the
  // keeper -- were scored identically, because the only defensive term in meShotP was pressure ON
  // THE SHOOTER. Measured: a man one-on-one from 14 m was given a 5.9% chance, so he dribbled
  // instead of shooting 77% of the time. Real conversion from there is about 0.06 in a crowd and
  // 0.3 or so clean through, and this is the term that tells them apart.
  // A LOW BLOCK HAS TO ACTUALLY STOP GOALS. It did not: Park The Bus faced a middling 11.0 shots and
  // allowed 16.0% conversion, the worst in the game, while sides defending high allowed 11.9%. Every
  // one of its own defensive instructions -- Much Lower press, Much Lower line, Regroup -- made it
  // concede MORE, which on the one style that exists to not concede is backwards.
  // It was never conceding more shots, it was conceding better ones. meShotP prices proximity
  // exponentially, exp(-d * 0.165), so an 8 m chance is worth seven 20 m ones -- while density was
  // priced linearly AND floored: clamp(shotCrowd, clearMax - blk*shotLaneK, clearMax), clearMax up to
  // 3.2 close in. At 0.40/0.80 it took about three and a half bodies on the shot line to reach the
  // floor, and even a wall kept 40% of the chance. A block trading distance for bodies was trading an
  // exponential for a capped linear and losing every time.
  // At 0.25/1.10 it takes ~2.7 bodies, and deep sides now allow 12.3% against a high line's 17.2%.
  // ...BUT A BODY IN THE WAY IS NOT A WALL (12 October 2026). Read against what the shots actually did, the man deciding
  // was too afraid of traffic: from 16.5-25 m with a defender or two in the line he believed 3.2% and scored 5.7%, while
  // with a clear line he believed 5.9% and scored 5.5% -- so from the edge of a crowded area he carried it in or gave it
  // to the striker, and only one shot in five came from outside the area against a real third. At 0.65 that belief is
  // honest, and over 1,520 League One fixtures of the app's Sim All shots from outside the area went 18.7% -> 26.4%
  // (real 33-37%), shots a side 9.6 -> 10.7, blocked shots up with them; goals 2.73 -> 2.66 with handP and
  // MT.boxContactFoul putting back the penalties that fewer carries into the area cost (test/specs/spread.mjs).
  shotClear: 3.2, shotCrowd: 0.25, shotLaneK: 0.65,
  // ---- the defensive block ------------------------------------------------------------------
  // blkDrop is how far behind the ball the deepest line sits; blkDepth is how deep the whole thing
  // is when defending its own box (real: 20-25 m) and blkStretch how much it lengthens as it steps
  // up the pitch. blkSlide is how far it shifts sideways toward the ball -- never all the way, or
  // the far side is abandoned. blkZone is how far into your patch a man has to come before you go
  // with him, and blkTight how far goal-side of him you sit once you do.
  // blkMin was 7: the block line was allowed to collapse to seven metres from its own goal line, so
  // the deepest settings put all ten men inside the six-yard box WITH the attackers and every chance
  // conceded was point-blank. That is why sitting deep measured as the two worst edges on the board
  // from opposite directions -- defLine at its lowest conceded the most of any setting (0.87 xG) and
  // pressingLOE at its lowest conceded the least of any (0.55), which cannot both be right. A real
  // low block defends the edge of its area, not its own goalmouth.
  // blkDrop is how far behind the ball the block sits, and it was the whole of the offside problem.
  // Measured: 21.8% of on-ball slices already had a man beyond the line, by 3.6 m on average, and
  // only 1.2 offsides a match were given -- the opportunity was there and the line was too deep to
  // punish it. Sweeping it: 16 -> 0.58 offsides a side, 12 -> 1.31, 8 -> 2.33. The passer's own
  // judgement (offBlind) and how far a runner aims beyond the line (runBehindX) were both swept
  // first and neither moved it: 0.58/0.75/0.92/0.90 and 0.58/0.65/0.71/0.56 respectively. It was
  // never about who could see the line -- it was about where the line was.
  // blkMax caps how far from its own goal the block line may be ordered. At 58 it never bound in
  // practice: wantLine is a flat blkDrop behind the ball wherever the ball is, so with the ball 62 m
  // upfield the back line was sent to 54.3 m -- past halfway -- and the block ORDERED 8.5 of ten
  // outfielders into the opponent's half, with six or more of them up there on 81% of slices. The
  // men were BEHIND their slots in every band, so this was never anybody failing to track back: the
  // shape was telling them to stay, which is why every effort lever measured as noise.
  // Swept 58 / 50 / 44 / 38 with the ball in the opponent's half (ordered upfield, 6+ share):
  // 8.5 / 81%, 6.1 / 80%, 5.8 / 68%, 5.4 / 52%. Goals 1.3-1.6 and shots 9.4-10.2 across the whole
  // range, so the high setting was buying nothing. 44 keeps a genuinely high line and leaves eight
  // metres of recovery room behind halfway.
  // blkDrop is the gap the block holds BEHIND the ball, and at 8 m it was the reason nobody in this
  // game ever stood in a penalty area. The chain: every attacker's off-ball target is clamped to the
  // offside line (meShape), the offside line is the second-deepest defender, and the second-deepest
  // defender is this line -- so where the block stands is where the whole attack stands. Measured,
  // the most advanced attacker was aimed within a metre or two of the offside line in every band on
  // the pitch. With the ball 20 m out the line sat on 17.3 m and the eighteen-yard box starts at
  // 16.5, so being in the area was illegal for the entire match: 75% of every pass struck in the
  // final third had nobody in the box to aim at. A real back four defending a ball 20 m out is on
  // its own six-yard box, not six metres in front of the ball.
  // Swept 8 / 11 / 14 / 17 over 36 matches a cell -- offside line with the ball 16-25 m out, then
  // men in the box with the ball in the final third, then goals and shots a match:
  //   17.3 / 0.51 / 3.06 / 19.4     16.6 / 0.55 / 2.92 / 17.0
  //   14.7 / 0.63 / 2.83 / 17.1     14.0 / 0.78 / 2.53 / 16.5
  // 14 takes the goal rate to 2.83 against a real 2.7-2.8 rather than away from it, which is the
  // tell that 8 was buying chances by leaving the box undefended. 17 keeps going and costs half a
  // goal a match for it.
  // HOW FAR defLine MOVES THE SHAPE THE SIDE ATTACKS WITH. lineA is the in-possession line -- the
  // comment above it in brain.ts says so -- and it carried the same 7 m a rung as the defending line
  // did, so an instruction labelled "Def. Line" was also deciding where the side sets up WITH the
  // ball. At -2 that is fourteen metres, and it is most of what Park The Bus pays for parking:
  // measured against the field, its shooter receives the ball 33.2 m from goal against 29.4 for a
  // neutral line, carries it 28.3 m against 24.7, and takes 18% fewer shots at identical quality
  // (0.124 xG against 0.132). It also explains why telling it to counter does nothing -- possWon +1
  // measured -0.05, because there is nobody up the pitch to counter with.
  // MEASURED AND INERT -- 7 stays. Swept 7 / 5 / 3 / 0 against the full field, 180 blocked fixtures
  // an arm: Park The Bus moved +0.01, +0.00 and +0.01. Nothing. The reason is the clamp on the same
  // line: at defLine -2 the expression `ballDepth - 30 - 14` is negative for most of a match, so
  // lineA is already pinned at its floor of 18 and the coefficient never reaches the pitch. The
  // sweep of that same floor recorded above this line found the same nothing for the same reason.
  // Kept as a named constant rather than reverted to a literal 7, because the next person to look
  // at "defLine also moves the attacking shape" should find this note instead of running it again.
  // What a header at goal is worth against a strike from the same spot. It shipped at parity, 1, on
  // the grounds that both are resolved by the ball physics and nothing said the estimate should
  // differ until it was measured. Measured (6 Oct 2026, 747 headed shots in 600 matches): headers
  // went in 9.0% of the time against a recorded 18.9%, while every kind of strike scored at or a
  // little above its own xG. A header is neither as hard nor as placed as a shot from the same spot,
  // so it is the same chance taken a worse way. The factor now applies after the calibration, as
  // a straight share of what the strike would have been worth. It feeds the recorder only -- xG,
  // the keeper's save credit, the ratings' big-miss and goal terms -- and never a decision.
  // 0.47 -> 0.62 (12 October 2026) with the header rebuilt (headSigma, headV, headAim): 3.2 headers a match booked 0.31
  // xG and scored 0.41 (1,600 League One matches). Open-play xG and open-play goals now agree to a percent.
  headXg: 0.62,
  // How much of a system a side has drilled, and what it costs not to have drilled one. commit is
  // scored in units of instruction set, capped, less what its contradictions take back; the result
  // is then read as a SHORTFALL against a full plan and charged in rating points.
  // At 0.077 goals a rating point, drillCap 5 and indecision 2.0 means a side with no instructions
  // at all plays 10 points below its squad -- about 0.77 goals -- while every designed style in the
  // game sits within 1.2 points of its true rating. That asymmetry is the entire mechanism.
  // RESTORED to 2.0. It was cut to 1.0 on a blocked run that read 0.018 goals a rating point, and
  // that reading was wrong: it came from a regression across fourteen styles of which nine carried a
  // penalty of exactly zero and contributed only noise, so the line was anchored flat. Measured
  // properly afterwards -- the home-advantage shape emptied so only rating moved, 250 fixtures a
  // rung, five rungs, paired -- a rating point is worth 0.092 goals, and +10 came out at +0.920
  // against a standard error of 0.159. Five and a half sigma, and dead on what the home-advantage
  // calibration had assumed all along.
  // At 2.0 a side with no instructions plays 6.7 points below its squad, worth about 0.62 goals,
  // while every designed style sits within 0.1 of its true rating. Cutting it to 1.0 handed Balanced
  // back 0.31 goals -- five times the margin that separated it from the styles below it.
  // (That 6.7 was measured on the contaminated harness whose "Balanced" carried the pool clubs'
  // own instructions. Built the way the app builds a side, a no-instruction side pays the full cap
  // and it converts at the rating slope: the pure ladder read Balanced at -10.00 applied, -1.02
  // goals against the field, dead last.)
  //
  // THE CAP RESIZED, 5 -> 4, WITH INDECISION RAISED TO KEEP THE FLOOR EXACTLY WHERE IT WAS. A cap
  // of 5 demanded ~4.5 normalized axes before a plan counted as fully drilled, which defined
  // "complete system" as "big system": Control Possession's four live instructions ARE a complete
  // football identity and were paying -2.89 applied for compactness, Wing Play -1.16, and both sat
  // in the ladder's bottom half carrying a tax their football never earned. At cap 4 a coherent
  // eight-notch identity is a full system. The arithmetic that matters:
  //   Balanced:      (0 - 4) x 2.5 = -10.0, unchanged to the decimal -- the floor does not move.
  //   Full commit:   still 0. Nothing is lifted above its squad, same as always.
  //   Compact plans: Control Possession -2.3 -> -0.4 nominal, Wing Play and Zona Mista similar
  //                  relief in proportion. This is the whole intent of the change.
  //   Contradictions: a unit of clash now costs 2.5 rating points of penalty instead of 2.0, since
  //                  indecision multiplies it. Deliberate -- no shipped stamp carries a clash, so
  //                  only a hand-authored contradiction pays, and it should.
  drillOvr: 1.1, drillCap: 4, clashOvr: 3.0, indecision: 2.5,
  lineADefL: 7,
  //
  // FOUR THINGS THAT DO NOT FIX PARK THE BUS. It sits at -0.28 against the field where Balanced is
  // +0.02, and defLine -2 is the whole of the gap: at defLine 0 it is +0.20. What that costs splits
  // two thirds attacking (goals for 0.98 -> 1.30) and one third defending (against 1.21 -> 1.06).
  //   1. ANOTHER AXIS IN THE STAMP FIGHTING IT. Taken apart axis by axis, no. Every other
  //      instruction it sets is EARNING: approachPlay -0.30, width -0.22, passingDir -0.19.
  //   2. THE BLOCK'S CEILING. At -2 the block may not push past 32 m against 38 at -1. Raising it
  //      32 -> 44: goals for 1.185 -> 1.155, against 1.230 -> 1.240, GD -0.04 +/- 0.15.
  //   3. TELLING IT TO COUNTER. possWon -1 -> +1 measured -0.05 +/- 0.17, and -> 0 measured +0.02.
  //      It wins the ball in the best counter-attacking situation in football -- against a side
  //      committed forward -- and takes 39.6% of its shots from turnovers against a neutral line's
  //      44.1%. The intent is not what is missing.
  //   4. THE IN-POSSESSION LINE, above.
  // What is actually true of it, measured: its shooter receives the ball 33.2 m from goal against
  // 29.4 for a neutral line and carries it 28.3 m against 24.7, for 18% fewer shots at identical
  // quality. And it concedes MORE shots from CLOSER while standing 7.81 men in its own box against
  // 6.97 -- inside 8 m, 1.08 a match against 0.93. More bodies, more shots, nearer the goal.
  // Metres of front-to-back spread per rung of DIRECTNESS, one-sided on purpose. Stretching a direct
  // side measured well -- Wing Play 730 -> 876 metres of ground and +0.43 goals, Route One's box
  // entries 2.40 -> 3.50, Catenaccio +0.30 goals. COMPRESSING a short-passing side measured badly
  // and is not done: Tiki-Taka's ground gained fell 296 -> 162 metres, because bunching everyone
  // behind the ball does not create a short ball FORWARD, it just makes every forward ball tiny.
  // Whatever short passing is missing, it is not a tighter shape.
  // What a pattern step is worth on top of the option's own score. val terms here run about 0.03 for
  // simply keeping the ball and 0.04 for twenty metres of ground, so 0.045 is decisive without being
  // overwhelming -- enough to make a square ball that starts a switch beat a square ball that does
  // not, which is the entire point.
  // What a pass is paid for the shot it creates, in the same units and the same role as carryShotW,
  // which ships at 0.45. Same starting value for the same reason: the two are the same idea applied
  // to the two ways a man can move the ball.
  passShotW: 0.45,
  // The escape ball, priced -- both terms fire only on through balls to a man running in behind,
  // and both are keyed on what the DEFENDING side's height actually concedes, so they price
  // aggression without touching any stamp. escDistRelief is the fraction of the distance charge
  // returned when the aim point is genuinely empty (meOppDist against roomFull); escThruW is the
  // matured-chance bonus for a runner put clean through, scaled down by each outfield man still
  // goal-side of the aim.
  // CALIBRATED 25 Aug 2026 at 0.08/0.06, the mildest cell with a real effect: the worst counter
  // in the game (zonamista vs gegenpress, restamped equal squads) compresses -2.13 to -1.85 xGD
  // and completion pays about two points, which the pass-belief refit below absorbs. Sweeping
  // hotter (0.15/0.12) bought only -1.71 for twice the completion damage -- the rest of the
  // ladder is press-side machinery, not the escape ball, and raising these past 0.08/0.06 buys
  // almost nothing. Re-sweep with escsweep.mjs before ever moving them.
  escDistRelief: 0.08, escThruW: 0.06,
  // WHO HE IS PLAYING IT TO. passShotW above values a receiver by what he can FINISH, and nothing
  // valued him by what he can DO: a ball to the best midfielder on the pitch and a ball to the
  // worst scored identically, so the ball never looked for the good player -- measured, a
  // midfielder ten OVR better completed one pass FEWER a match than the man beside him. This pays
  // for the better head the ball is going to, relative to the passer's own (floored at zero: a
  // pass to a worse man is not a worse pass), so it re-ranks receivers and never inflates passing
  // against carrying or shooting. Swept 0 / 0.03 / 0.06 over 400 matches each: a midfielder ten
  // OVR above his own side's mean received +0.4 / +0.7 / +1.1 more balls a match, and only at
  // 0.06 did his completion stop falling as his rating rose. Team completion and possession did
  // not move at any setting.
  passRecvW: 0.06,
  // THE PLAYMAKER. pmkAbsLo/Span read his own quality off meOvr (so ovr 77 is about 0.2 and ovr 90
  // about 0.83); pmkRelFull is how far clear of his own outfield mean he has to be to count as
  // fully the difference; pmkRelLo is what a man in a completely flat squad still gets, since
  // somebody takes the ball even when nobody stands out. pmkRecvW is what a team-mate adds to the
  // value of giving it to him, and pmkSupport is how many metres of walking the support duty --
  // the short option for the carrier, which is where touches come from -- is worth handing him.
  // pmkRelLo is what a man who is NOT clear of his peers still gets. At 0.35 it was too generous:
  // a midfielder level with the other three took a third of the hub for nothing, which is how a
  // side with no playmaker ended up with one anyway. Somebody still takes the ball in a flat
  // midfield, so it is not zero -- it is small.
  pmkAbsLo: 72, pmkAbsSpan: 12, pmkRelFull: 4, pmkRelLo: 0.15,
  pmkRecvW: 0.40,
  // TRIED AND MEASURED, and it is OFF: handing the hub the support duty -- the short option BEHIND
  // the carrier -- moved creation barely at all (top creator's share of his club's key passes 15%
  // to 16%) and cost 0.28 goals a match, with the best side's GF falling 75 to 65 and the league's
  // top scorer 27 to 22. It drags a side's best midfielder backwards, away from the places chances
  // are made. A hub receives in ADVANCED space, which is what pmkDanger and pmkRoam do instead.
  pmkSupport: 0,
  // How much more a hub wants the dangerous pocket, added to the 1.30 every player weighs it at,
  // and how much of the pull back toward his formation slot he is released from. Both scale by
  // _pmk, so a squad with nobody who stands out plays exactly as it did.
  pmkDanger: 1.40, pmkRoam: 0.55,
  // FORM AND UNIT ROLES -- see meRoles. roleFormSd is the per-match draw in compressed-OVR units:
  // 1.6 puts a peer 2.4 points back ahead about one match in seven; three such peers leave the best man
  // leading roughly three in five. roleSpan is the band gap that counts as
  // fully leading the unit. roleRecvW is what a unit leader adds to a pass's value, less than a
  // third of the hub's pmkRecvW and centred, so it moves the ball within a unit and never adds any.
  // ...AND NOT AS MUCH AS THE BALL ITSELF (12 October 2026). At 0.12 the leader of a pair of strikers was worth 0.24
  // more to give it to than his partner -- more than the whole positional value of a ball into the box (meVal tops
  // out at 0.26) -- so a side's better striker had nearly every ball the pair was offered: one took 51% of his side's
  // goals and the other 29%. At 0.04 the better man still gets more of it (League One Sim All, 1,520 fixtures, with
  // the box runs of mind/roles.ts: a club's top scorer 34.4% -> 32.9%, clubs with a man over 40% 9 -> 4 in 40).
  roleFormSd: 1.6, roleSpan: 4, roleRecvW: 0.04, roleRunOrder: 1,
  patW: 0.045,
  spanDir: 5,
  // WHY POSSESSION FOOTBALL DOES NOT WORK IN THIS ENGINE. Written down because four separate
  // attempts tonight aimed at the wrong link, and the funnel says exactly where the break is.
  // Per match, against the same rotating field:
  //   style          passes  fwd%  metres  final 3rd  into box  shots   box/3rd
  //   Tiki-Taka       104.8   49%     296       11.0      1.17   3.60     10.6%
  //   Control Poss     98.1   54%     352        9.1      0.97   4.03     10.6%
  //   Balanced         82.1   64%     570       15.2      1.37   4.00      9.0%
  //   Gegenpress       79.4   75%     869       27.4      4.40   6.30     16.1%
  // Tiki-Taka plays more passes than any side in the game and moves the ball less than any side in
  // the game. It reaches the final third 11 times where Gegenpress reaches it 27.
  //
  // THE LAST LINK IS FINE. Possession sides turn final-third entries into box entries at 10.6%,
  // BETTER than Wing Play's 8.9%. Once they arrive they do the right things. So every fix aimed at
  // chance quality -- the rejected screening model, passShotW, carryShotW's mirror -- is aimed at a
  // chain that breaks four steps earlier.
  //
  // THE BREAK IS GROUND PER PASS. A possession side gains 5.3 m of goalward progress per forward
  // pass; Gegenpress gains 14.0. Crossing thirty metres therefore costs one side about eleven
  // completed passes and the other about three. Completion is already correctly steep with length
  // (92.9% at 0-6 m, 86.0% at 6-10, 68.6% at 18-24, 56.9% at 24-32, all physical interception
  // geometry rather than a coefficient), so eleven passes at 85% is 0.17 against three at 69% for
  // 0.31. Short passing loses to compounding attrition and would break even at about 90% in the
  // 6-14 m band, which is where real tiki-taka sides actually sit.
  //
  // AND 5.3 m FROM A 10 m BALL MEANS THE FORWARD OPTIONS ARE DIAGONAL. That is an off-ball
  // positioning problem: the men a short passer can reach are beside him rather than ahead of him.
  // TRIED AND REJECTED, same night: compressing the shape for short-passing sides (spanDir applied
  // to negative passingDir). It made it worse, not better -- Tiki-Taka's ground gained fell 296 to
  // 162 metres -- because bunching everyone behind the ball does not create a short ball FORWARD,
  // it makes every forward ball tiny. The answer is not a tighter shape and not the shot model.
  // It is whether a short-passing side has anybody standing in front of it.
  blkMin: 10, blkMax: 44, blkDrop: 14, blkDefLine: 6, blkLoe: 3,
  // THE LINE'S HEIGHT BY THE MAN ON THE BALL, and the marking that hangs off it (meBlock). See the block
  // there. lnFloor is how deep a line goes with the ball at its goal -- the edge of the six-yard box --
  // whatever the instruction. The gap behind the ball: lnGapPress with him pressed (a defender inside
  // lnPressNear; none outside lnPressFar) or turned away (lnBackV m/s from our goal), lnGapFree with him
  // free and coming at us (lnFwdV m/s); a free man standing still is lnFacing of that threat. A ball
  // nobody has is lnGapLoose behind where it will be lnLook slices on.
  lnFloor: 5, lnGapPress: 6, lnGapFree: 16, lnGapLoose: 10, lnPressNear: 2, lnPressFar: 6,
  lnFwdV: 3, lnBackV: 2, lnFacing: 0.55, lnLook: 3,
  // Marking: a man coming at the line quicker than lnTrackV within lnTrackAhead of it, or on a run, is a
  // runner; one lnBehindM deeper than it (and onside) is through. Either is followed while he is within
  // lnTrackHold, until he is back lnTrackRelease in front of the line; a goal-side defender counts as
  // lnWrongSide metres nearer. A strip keeps its man to lnHandM past its edge; a band marks to
  // lnZoneFront in front of it. The tracker stands trkGoalSide goal-side of where his man will be in
  // trkLead s; a marker comes lnMarkY of the way across to his man, and a midfielder steps up lnMidStep.
  lnTrackV: 4, lnTrackAhead: 6, lnBehindM: 1, lnTrackHold: 22, lnTrackRelease: 2, lnWrongSide: 6,
  lnHandM: 4, lnBandM: 5, lnZoneFront: 9, lnRunW: 0.8, lnBehindW: 1.5, trkLead: 0.4, trkGoalSide: 1.2,
  lnMarkY: 0.8, lnMidStep: 4,
  // The window blkMin/blkMax describe moves WITH defLine, at the same step the value moves, so the
  // instruction survives the clamp instead of being eaten by it -- see meBlock. These two are the
  // absolute stops that remain: a back four never inside its own six-yard box, and never past the
  // halfway line, whatever it was told.
  blkFloor: 6, blkCeil: 52,
  // How deep the block is, from defending your own box to camped in their half. A real low block is
  // about thirteen metres from the last man to the first, not twenty-one: held at 21 the front band
  // sat on the edge of the area while the ball was in it, so only the back four were ever inside.
  // A real low block with the ball in your box: back four at six to ten metres, midfield at sixteen
  // to twenty-two, forwards nearer thirty. Thirteen asked the midfield to stand on the six-yard box
  // and the forwards inside the area, which is not a shape any side has ever held -- and it put every
  // one of them twenty metres from a slot they were sprinting at and never reaching.
  // With the line correctly on 10 m and the block 21 m deep, the bands sit at 10 / 20 / 31 -- so
  // only the back four are ever inside the eighteen-yard box, by construction. A side defending its
  // own area is genuinely compact: back four on the six-yard line, midfield on the penalty spot,
  // forwards on the edge.
  blkDepthLow: 15, blkDepth: 32, blkStretch: 14, blkSlide: 0.55,
  // Inertia. chaseFrom is when a possession has outlasted an ordinary one and the block starts to
  // tire (24 ticks, six seconds -- the point the box has finished refilling); chaseRamp is how long
  // it takes to tire fully; chaseSlow is how much of its recovery speed it loses at the end of that.
  // OFF, AND THE REASON IS THE FINDING. Swept 0 / 0.45 / 0.75 over 1,645 shots. It WORKS -- at 0.75 a
  // side that has kept the ball twelve seconds faces 3.71 defenders in the box against 4.27 -- and it
  // buys nothing: the chance is worth 0.110 instead of 0.118, and turnover chances got BETTER, 0.167
  // to 0.191. Emptying the box does not improve the shot, for the third time tonight and for the
  // reason meShotP already gives: conditional on shooting, the shooter has already found his line.
  // What actually separates a turnover chance from a worked one is DISTANCE and nothing else --
  // 10.7 m against 12.1 -- through the exponential in meShotP. Chance quality here is geometry.
  // So possession can only pay if a side with space gets CLOSER before shooting, and it does not:
  // at chaseSlow 0.75 the box emptied and the shot distance went the wrong way, 12.1 m to 12.5.
  // The missing decision is shoot-versus-carry -- a man with nobody in front of him should drive at
  // the goal rather than strike it from where he stands. That is the next thing, and it is the first
  // lever tonight that has not already been measured and refuted.
  // AND IT FAILED AGAIN AFTER THAT LEVER LANDED. Re-tested at 0.6 head to head once carryShotW was
  // in and players would actually use the space: the spread went 0.92 to 1.18 and it hurt the styles
  // it was built for. Control Possession -- the biggest ball-holder in the game -- lost 0.21 a match,
  // Park The Bus 0.09. The side that GAINED most was Gegenpress, +0.23, which barely holds the ball
  // at all: it wins possession back so fast that its own block never tires while everyone else's
  // does, so slowing recovery is a straight gift to the highest press in the game.
  // Twice measured, twice refuted, both before and after the decision it was supposedly waiting on.
  // Do not try a third dose; whatever possession is missing here, it is not defensive inertia.
  // chaseStretch MEASURED NULL at 0.45 and is off. Stretching a chased block's front bands was
  // meant to open the between-lines pocket for patient sides; the matrix moved tikitaka 0.13 ->
  // 0.13 exactly, and verticaltiki 0.99 -> 1.13 -- because every strong side holds the ball, so a
  // mechanism keyed on possession length pays the styles that already win. Same grave as chaseSlow,
  // one row over. Do not re-run either; possession length is the wrong key for a possession payoff.
  chaseFrom: 24, chaseRamp: 40, chaseSlow: 0, chaseStretch: 0,
  // THE OUTLET. A deep side that intends to counter leaves its most advanced man OUT of the block,
  // stood on the opponent's last line, and defends with nine. Every earlier attempt to make
  // possWon +1 mean something moved anchors AFTER the turnover -- "telling it to counter" measured
  // -0.05 because the box refills in three seconds and there was nobody up the pitch to counter
  // with; the note above blkMidDrop found pulling the front band back "just shortens the block, and
  // the men it moves stop being an out-ball". This is the inverse: the out-ball is permanent, paid
  // for with a defender. Gated structurally on possWon > 0 AND pressingLOE < 0 -- the sit-off
  // counter identity (Counter, Catenaccio, Zona Mista) -- so a pressing side cannot have it: its
  // press IS its transition game. outletBack is how far onside of the line he stands; outletWide
  // how much of his natural width he keeps, pulled toward the centre where the out-ball goes.
  outletBack: 1.5, outletWide: 0.5,
  // THE STIR, tried and reverted in one night: bank "disorganisation" while the other side holds
  // the ball, decay it on a clock, spend it as deterministic positional error on every man in the
  // block (worse for a poor position attribute), so lanes that do not exist against a set block
  // exist against a stirred one and the existing scorers price the gaps. The SPEND was sound and
  // cheap; the CURRENCY refused to point at possession five times, paired probes at 15 fixtures a
  // cell, TT / Control Poss / Route One vs four blocks, bank quoted as inflicted-vs-eaten:
  //   commanded slide |d wantCy|          2.5 vs 8.9   backwards: proportional to ball speed, one
  //                                                    cleared diagonal banked 27 m in two seconds
  //   performed slide |d bs.cy|           2.5 vs 9.3   backwards: transitions chase at the slew
  //                                                    ceiling, eight-metre passing barely moves
  //   + settled gate (possT > 24)         2.8 vs 5.4   still backwards, goals clean -- the gate
  //                                                    fixed the drift, not the direction
  //   pressed completions (mePressure)    2.8 vs 1.9   right way at last, and inert: bank ~3 of 16
  //   ...dosed 9.0 / tau 14               2.6 vs 3.4   levels would not rise, CP backwards again --
  //                                                    mePressure is PROXIMITY, so a compact block
  //                                                    "presses" every pass played near it by
  //                                                    standing there, and beats-a-press cannot be
  //                                                    read off it
  // Two structural reasons it kept failing, both worth keeping: every metres-per-second currency
  // crowns whoever moves the ball FASTEST, and the shortest-passing side in the game is by
  // construction the slowest; and at any bank level the styles actually reach, ~1 m of per-man
  // error is small against 8.5 m of band spacing, so the spend never opened a lane a scorer could
  // take. Do not re-attempt a bank-and-jitter stir without first building a probe that separates a
  // Tiki-Taka settled spell from a Balanced one in the engine's own texture -- the one channel
  // measured to move possession arrival remains the patterns (ME_PATTERN, +89% ground progression,
  // +104% box entries), and that is where the next attempt belongs.
  // Metres between adjacent men in a band, and how much wider the bands in front space out. The
  // whole band is capped at blkWidthMax so a seven-man midfield does not span the touchlines.
  blkSpacing: 8.5, blkSpaceStep: 2.0, blkWidthMax: 44,
  // How far the middle band drops toward the back line as the ball nears our goal, as a fraction of
  // the block's depth, and how much the whole thing tucks in laterally at the same time.
  // Swept: the drop alone leaves the sprint tail where it was (6.8% of player-slices above 5.5 m/s
  // against a baseline 7.0%); adding the lateral squeeze on top pushed it to 11.1%, because the band
  // then has to chase sideways as well as back. The narrowing is off until that is worth paying for.
  blkMidDrop: 0.22, blkSiegeNarrow: 0,
  // ---- SHAPE DEBT -------------------------------------------------------------------------
  // The engine's creation economy is inverted at the source and every stamp-level fix bounced off
  // it: a chance taken within a second of the turnover is worth 0.167 xG, one worked for three to
  // six seconds 0.089, and the box refills inside three seconds. So transition creates and
  // possession does not, which is why the three transition styles finish top and the two
  // possession styles finish bottom whatever their stamps say.
  // Two previous attempts to pay possession -- chaseSlow and chaseStretch -- both measured dead
  // null, and both failed the same way: they keyed on POSSESSION LENGTH, which is a quantity the
  // strong sides maximise anyway, so the payoff landed on whoever was already winning.
  // This keys on DEFENSIVE WORK instead: how far the block has had to drag itself, and how many of
  // its men are out of it chasing. A side that is moved about pays; a side that wins the ball back
  // in two seconds pays nothing, however long the opponent had it. That is the asymmetry the other
  // two lacked, and it is what "making the ball do the work" is supposed to buy.
  // debtMove is per metre of block slide, debtChase per man out of the shape per second, debtRest
  // how fast it is paid back once the side is on the ball or the whistle has gone.
  // Rates set so the CURVE is right rather than the endpoint: at 0.055/0.020 the debt hit its cap
  // inside five seconds of any defending at all, which is a flat tax on defending -- it would have
  // charged the deep blocks this exists to help. At these rates an ordinary three-second spell
  // costs about 0.03, ten seconds of being moved about costs ~0.44, and only a sustained siege of
  // twenty-plus seconds reaches the cap. Repayment at 0.30 clears a full debt in about three
  // seconds, roughly the life of a transition, so winning it back and immediately losing it again
  // does not wipe the slate.
  debtMove: 0.008, debtChase: 0.004, debtRest: 0.30,
  // What the debt BUYS the side in possession, at full debt. Spacing is the pocket between men --
  // the gap a worked ball is played into -- and markLoss is the share of the marking assignments
  // that stop being made at all, so the late runner arrives unattended. Both are shape quality,
  // not shooting or passing coefficients: the chance still has to be created and taken.
  // Sized against the debt's REAL range, not its nominal one. Measured on the accrual above, the
  // debt runs 0.03 at three seconds, 0.12 at ten to twenty, 0.18 on a sustained siege and peaks
  // near 0.33 -- the cap is unreachable by construction, because repayment is fast and a side has
  // to be genuinely dragged about to climb. Coefficients set so the siege end of that range does
  // what the original 0.30/0.45 were meant to do at a full debt: a twenty-second spell opens the
  // pocket about 13% and drops one marking assignment in six, and the worst spells in a match roughly
  // double that. Effect size beyond that shape is unverified -- this has not been measured yet.
  debtGap: 0.75, debtMarkLoss: 0.90,
  // Rest defence: how deep a man has to naturally be to hold the block while his own side attacks,
  // over what span of depth that fades out, and how strongly he holds it against his attacking job.
  // At 0.55 / 0.25 it is the back line plus the deepest midfielder, which is a 4+1 rest shape.
  restMind: 0.55, restTaper: 0.25, restW: 0.7,
  // How much a notch of WIDTH releases a wide player from rest defence. At 0.35 the widest
  // setting frees a touchline full-back about half way; a narrow side is untouched, because
  // its full-backs were never the thing providing the width.
  restWide: 0.35,
  blkZone: 8, blkTight: 1.6,
  // How far out of his slot a man will step to pick somebody up, and how much he prefers to stay
  // with the man he already had. Without the stickiness the greedy assignment swapped defenders
  // between attackers from slice to slice and BOTH their slots jumped several metres each time --
  // measured, the side sat 10.7 m off the block it was being asked to hold.
  // Once a man is in your zone you mark him PROPERLY. The step used to scale with 1 - gap/blkZone,
  // so the further into your patch he came the less you went with him -- a defender leaning half a
  // metre toward a man six metres away. Measured, that left the nearest defender to an attacker in
  // the box at 4.9 m. Full commitment inside the zone, tapering only over the last blkTaper metres
  // of it, and still capped by blkStep so nobody abandons the block to chase.
  blkStep: 5, blkStick: 3, blkTaper: 3.0,
  // How fast the block itself can travel, in metres per second. It is a body of men, not a formula:
  // deriving its position straight from the ball moved the slots 3-6 m per slice while a footballer
  // covers 1.7, so the whole side spent the match chasing a shape it could never reach -- measured
  // at 10.8 m out of position on average. Lagging a fast ball is not a defect, it is what a
  // counter-attack IS.
  blkSlew: 5.5,
  // ...and the same limit on the spot an INDIVIDUAL chases, which blkSlew never covered: band
  // membership, row spacing and siege width all moved him instantly. Set below a defender's working
  // pace so that closing on his mark is always possible -- a target that moves as fast as he does
  // can be followed but never caught.
  slotSlew: 4.5,
  // Dropping is quicker than stepping up -- men sprint back and jog forward. Symmetric at 5.5 m/s the
  // block could not follow a direct attack at all: it has to cover 26 m while the ball covers 30, so
  // it arrived a full second late and the whole side spent every attack twelve metres too high.
  blkSlewBack: 9.0,
  // A man caught this far upfield of his slot while his side defends is TRACKING BACK, and a player
  // tracking back runs. Left to the lazy gate the front three jogged home at four metres a second
  // from fifteen metres out and were never part of the block at all -- snapshotted at 52 m from
  // their own goal while the block was asking them for 40 and the ball was in their box.
  blkRecover: 7,
  // A defender who is out of shape is RECOVERING, not easing onto a mark. The arrival ramp cut
  // anyone 4-9 m from his target to 55% of his pace -- which in a block is nearly everybody, all the
  // time -- so the side closed at 4.2 m/s while the block itself slides at 5.5 and it outran them by
  // construction. Measured at exactly 58% of top speed, invariant to every other lever I ablated.
  blkChase: 8,
  // ============ TACTICAL BRAIN ==============================================================
  // A pyramid, not a pile of rules. One brain per team reads the game and classifies the phase; two
  // coordinators hand out jobs from that; each player then solves only his own small problem; the
  // steering layer makes it look like running. The thing this fixes is the one every football game
  // gets wrong first -- six players charging the ball at once -- because "press" is now a job that
  // exactly one player holds, and everyone else has been given something better to do.
  settleTicks: 40,
  // Ticks from settled to the full step-up, and how far the whole shape climbs once a possession
  // has stopped being contested. See meAnchor: this is the only thing in the engine that converts
  // TIME on the ball into GROUND, and without it a possession side's anchor is measured from the
  // ball it is passing sideways, so keeping it bought nothing at all.
  // OFF, AND BLOCKED BEHIND MESHAPE RATHER THAN WRONG. Two findings, in order.
  // The gate was set where possessions end. At settleTicks 40 -- ten seconds of unbroken
  // possession before the ramp even starts -- settlePush 8 and 16 both moved Tiki-Taka's fieldX
  // by NOTHING: 37.2 stock, 36.6 and 36.6 swept, with Control Possession equally flat. Reopened at
  // settleTicks 8 / settleRamp 16 the mechanism does reach: Tiki-Taka 37.2 -> 38.0, Zona Mista
  // 36.5 -> 38.1, Park The Bus 36.8 -> 37.9.
  // And that is the second finding, because it is a metre of arrival for a TWELVE metre ask, and
  // Park The Bus is not a possession side. The push is being eaten between meAnchor and the pitch
  // exactly as the width instruction is -- see the long note in meAnchor, "asked 19.73, targeted
  // 13.81, stood 13.00" -- and what survives is a small universal nudge rather than a possession
  // side's reward. Control Possession, one of the two styles this exists for, did not move at all
  // and its xGD fell to -0.243.
  // So territory is not reachable from the anchor by ANY term, and that is now three independent
  // confirmations of the same wall: width, this, and the general finding that defensive
  // instructions bite because they feed meBlock's wantLine while possession instructions do not.
  // The bottom of the balance table -- Tiki-Taka, Control Possession, Catenaccio, Park The Bus --
  // is downstream of meShape's erosion, and no constant in this file can fix it. Left at 0 with the
  // mechanism intact, because it is one number away from live once the target pipeline is fixed.
  settleRamp: 40, settlePush: 0,
  // How much of the anchor's deliberate displacement is restored after the positioning chain has
  // eroded it. 1 is the principled value -- the instruction arrives -- and anything less is an
  // arbitrary fraction of a thing that is already being divided three ways. Left as a knob because
  // the shape of a real side is a tuned quantity and this is the one lever over all of it.
  devRestore: 1,
  phaseHyst: 2,
  // Off-ball brains are staggered rather than run every slice: a quarter of the side re-evaluates each
  // tick, so the cost is spread and nobody twitches.
  brainStride: 4,
  // ---- off-ball runs -------------------------------------------------------------------------
  // A run is a committed movement through time, not a position. This is most of what attacking
  // movement actually IS, and its absence is why the side looked like eleven men standing in a shape:
  // the "runner" duty only held a higher line, and nobody ever went anywhere.
  // A run is committed movement. The old caps meant at most TWO players in the entire match could be
  // running at once, each with a twenty-seven second cooldown, so the pitch was eleven men standing
  // in a shape waiting for the ball.
  // FREEDOM: men allowed on a run at once, how far off the shoulder one may start, and how much
  // less certain the grass beyond the line has to be before he goes anyway.
  creRuns: 1, creBehind: 5, creRisk: 0.18,
  // How far beyond the offside line a man running in behind actually aims. A runner is timing a
  // break, not sprinting to a spot; at 15 m he arrived so far offside that no passer would ever
  // serve him, which is why 21.8% of on-ball slices had somebody beyond the line and only 1.2
  // offsides a match were given.
  runBehindX: 15,
  // THE BACK LINE: metres conceded by dropping off, metres held by stepping up per step, and the
  // trap -- how long the man on the ball must have had it before the line jumps, and how far.
  dlDrop: 4, dlStep: 3, trapHold: 3, trapStep: 6,
  // How much closer Get Stuck In stands to the man on the ball, as a fraction of jockeyStand.
  tkClose: 0.10,
  // How far the ball must get past him to count as beaten, and how long he is out of the play for
  // it, per step of Get Stuck In. Zero at Stay On Feet and at no instruction: only committing costs.
tkBeatT: 14, tkBeatSpd: 0.55,
  // THE PRICE OF THE PRESS. Measured (80 fixtures, gegenpress vs possession, restamped equal
  // squads): the press dividend is 55 turnovers a match won in the opponent's half feeding 1.99
  // of its 2.72 xG through transition shots, while settled play is dead even -- and a press
  // engagement that FAILED cost nothing, because only a missed tackle set _beat. Two prices:
  // a designated presser whom the ball completes past, forward, from inside his engagement
  // radius is beaten exactly as a missed tackle leaves him (pressThruR metres from the strike,
  // pressThruT ticks); and a man's press REACH decays with his legs -- at zero stamina he
  // arrives on loeStamLo of the distance a fresh man covers, so the 90th-minute gegenpress is
  // a jog, which is the cost every real press pays.
  // The second brain names the committed men at the strike (match.ts, passPending.eng) and beats those the ball went
  // past within pressThruR of its line; until 7 Oct 2026 the rule only knew the first brain's men and never fired.
  // ...and only men caught further than pressThruFrom from their own goal: the press, not the box.
  pressThruR: 6, pressThruT: 14, pressThruFrom: 35, loeStamLo: 0.55,
  // The free carry's room-times-forward mirror (see decide.ts): 1.0 is parity with the pass
  // term's pricing of the same metres.
  carryRoomW: 1.0,
  // Execution fatigue: at zero stamina a man strikes and passes at fatExLo of his technique.
  // Movement already slows with stamina (meSpeed, 20%); this is the other half -- the mishit --
  // and it is what finally sends the press a bill: measured before it, gegenpress's BEST phase
  // was 75-90 minutes despite being ten stamina points down.
  fatExLo: 0.72,
  // THE TACKLE. tkRange is how close he must be to go at all; the tkw* weights are what "his options
  // are closed" is made of, summing to 1 at best. tkGo is the bar, lowered by his own tackle rating
  // and by Get Stuck In. tkCool stops one man lunging every slice.
  // Inside this of his own goal a beaten man drops goal-side; beyond it he turns and chases.
  beatDeep: 34,
  tkRange: 2.8, tkEdge: 8, tkCoverR: 14, tkCool: 10,
  // Reweighted 28 Aug 2026 with the first-touch rework: the old mix leaned 0.20 on a slow
  // carrier, and most of "slow" was the reception drag artifact -- a claimed ball pinned at a
  // man's heels for half a second. With first touches going in front, carriers move at real pace
  // and the slow term stopped firing: tackle attempts fell 25% and goals rose 0.6 on nothing but
  // uncontested carries. A defender AT the man goes in whatever pace the man carries at -- that
  // is what a challenge on the run is -- so the weight lives on proximity now.
  tkwNear: 0.50, tkwSide: 0.22, tkwSlow: 0.10, tkwEdge: 0.08, tkwCover: 0.14,
  // Swept 0.60 / 0.78 / 0.84 / 0.88: attempts a side 103.9 / 27.3 / 9.3 / 2.8 and won 57 / 62 / 62
  // / 68%. A real match is 15-20 tackles a side at about 65%, and this engine runs a fifth of a real
  // one's event volume, so 4-6 attempts is the target -- 0.86.
  // 0.72 since the touch rebuild: a dribbler now keeps the ball a stride from his feet instead of
  // tripping over it, and at 0.76 defenders went in a third less often than they had -- 25 tackles won
  // a match against 37. This restores the duel count, and it does not move the scoring.
  tkGo: 0.72, tkGoSkill: 0.16, tkGoInstr: 0.02,
  // tkGo was 0.86 and the whole game tackled 7.1 times a MATCH across both sides, winning 81% of
  // them, because the threshold only ever let through the near-certain challenge. Real football is
  // 15-20 tackles a side at 50-60%. The gate is violently non-linear -- 0.86 gives 2.5 outfield
  // tackles a side and 0.74 gives 21.3 -- so it was swept finely: 0.76 lands 15.9 a side at 62%,
  // with pass completion (79.7%) and fouls (18.0) unmoved.
  // tkGoInstr was 0.10 and tkClose 0.45. `angle` is CAPPED AT 1.0, so shifting the threshold by
  // 0.10 near the top of that range is not a nudge, it is a switch: Stay On Feet sat at ~0.90-0.96
  // and tackled 0.0 times a match, Get Stuck In at ~0.70-0.76 and tackled 15.8. The two compounded,
  // because tkClose also pulled the jockey distance from 2.18 m to 0.83 m, which RAISES angle
  // through its own distance term -- the instruction opened the gate and then walked through it.
  // Measured, that made tackling the loudest instruction in the engine at 328% of mean, and it set
  // the possession table outright: the four Get Stuck In styles were the top four for possession and
  // Park The Bus led the game at 60.4% while passing most and carrying least. Ball-winning was
  // buying possession that nothing on the ball had earned. At 0.02/0.10 the spread is 167% and Park
  // The Bus sits at 49.6%, which is a real difference between a side that dives in and one that
  // does not, rather than a different sport.
  // tkSkillW is the whole of what being a better tackler is worth once he has gone in. At 0.24 on
  // a rating difference already squeezed by ME_COMPRESS, a defender fifteen points better than the
  // man he was challenging won four per cent more of his tackles -- while tkGoSkill had him going
  // in more often, so he was beaten more often too and the two charges cancelled: measured across
  // a league, defenders' ratings did not move with their OVR. tkSkillMid is the population mean of
  // the (tackle - pace)/99 term, so the league-wide win rate stays where tkBase calibrated it and
  // only the spread between good and bad tacklers widens.
  // ---- THE POKE, derived rather than swept ---------------------------------------------------
  // The style imbalance closes to one equation. GF = S_t*C_t + S_w*C_w with the engine's own
  // measured chance values C_t 0.167 (shot within 1s of the turnover) and C_w 0.089 (worked for
  // 3-6s). Decomposed from the probes: a press archetype runs S_t ~12.5, S_w ~9; the possession
  // archetype S_t ~2.9, S_w ~16.3. The gap that equation predicts, (9.6 x 0.167) - (7.2 x 0.089)
  // = 0.96 goals, is the 2.90 - 1.94 the screens measured -- the model closes to two decimal
  // places, so the model is the diagnosis. Parity requires dS_t = (C_w/C_t) x dS_w ~ 0.53 x dS_w:
  // the press may keep about +4 transition chances against +7 worked ones, and it currently keeps
  // +9.6. S_t must fall ~45% and nothing else needs to move.
  // WHERE: every won tackle handed the winner clean, controlled possession at the strip point
  // (meBallTo immediately after the roll), facing a side still shaped to attack. Real tackles do
  // not do that -- roughly half are "tackle without possession": the ball is poked loose, runs
  // 3-8 m, and becomes a fifty-fifty that the stripped side's eight goal-side men are well placed
  // to win, or a throw-in. tkLooseP is the share of wins that poke rather than keep; retention of
  // the loose ball then falls out of the pickup physics that already exist. At 0.7, with scramble
  // recovery biased toward the tackler's supporting press, effective clean-chance retention lands
  // near the 0.55 the parity equation asks for. Incidence is automatic: chaos-sourced play is 72%
  // of a press's GF and 25% of a possession side's, so the same physical rule discounts one three
  // times harder than the other without touching a style coefficient.
  // The league-level cost is also arithmetic, not hope: transition share of all goals ~0.45-0.5,
  // so goals/match falls roughly 2.96 x (0.5 x 0.55 + 0.5) ~ 2.3-2.5, and the difference comes
  // back on the global keeper dial (gkSaveReach), which is style-blind. Fit both from ONE
  // instrumented validation, not from sweeps.
  // Fit round 1 (6-archetype decomposition, 40/pair): worked play reached parity (S_w 0.67 press
  // vs 0.71 possession) and the whole residual gap is S_t volume, 1.36 vs 0.76. The retention
  // arithmetic saturates in tkLooseP -- the scramble bias floors clean retention near 0.62 -- so
  // the second notch is scatter DISTANCE: a longer poke runs to open grass, the stripped side's
  // goal-side eight, or dead, all of which deny the instant chance.
  tkLooseP: 0.78, tkLooseD: 8, tkLooseV: 6.5,
  tkBase: 0.34, tkAngleW: 0.34, tkSkillW: 0.80, tkSkillMid: 0.05, rateTackle: 0.10,
  runTicks: 14,
  // Threat-list bonus for an opponent standing goal-side of our own trap line. Above the active-run
  // bonus (0.8) on purpose: being through does not time out the way a run's fourteen slices do,
  // and losing this man is losing the match. He also counts toward the nMark budget like a runner.
  markThruW: 1.2,
  // How much more the assignment cares about reaching the DANGEROUS man than the harmless one.
  // The Hungarian minimises a total, so without this every man on the shortlist was worth the
  // same and the one through on goal could be handed a defender from the far side of the pitch.
  markPrio: 2.5,
  // How many men may be reserved to shadow opponents nobody is covering, before the ball-chasing
  // duties are handed out, and how far up the pitch that reservation applies (metres from our own
  // goal). Two is a defence keeping its head; more would be a side that stops defending the ball.
  markResN: 2, markResDepth: 78,
  // How far his man may get from him before a standing mark is released. Beyond this he is not
  // marking anybody, he is following somebody around, and the assignment should be re-thought.
  markHoldD: 26,
  // A man with nobody covering him, this deep in the attacking half, runs at the goal instead of
  // holding his lane: he aims thruRunStop short of the line and keeps thruRunKeep of his own
  // width so the run arcs in rather than snapping to the middle.
  thruRunDepth: 62, thruRunStop: 6, thruRunKeep: 0.35,
  // Through-on-goal is a race (meThruCover): the run to goal is sampled to thruShotAt short of the
  // goal, and a defender covers if he reaches a sample no later than the runner plus thruCovSlack
  // seconds -- arriving together is contesting. A goal-side man two channels wide no longer counts
  // as cover, and a diagonal chaser who really does get across now does.
  thruShotAt: 15, thruCovSlack: 0.15,
  // Where a corner wants its contact: the scoring band around the penalty spot, in metres from
  // goal centre. The aim scores candidates by |their distance to goal - cnAimD|.
  cnAimD: 9.5,
  // The press approach: how much of the closing distance bends toward the ball-to-own-goal line,
  // and the cap. Zero reproduces the tail-chase.
  pressCut: 0.35, pressCutMax: 6,
  // When closing down is worth a sprint: inside pressSprintD of the ball (the last few metres,
  // where the challenge is), or with the ball inside pressOwnD of your own goal. Everything else
  // is closed at a working pace -- see the chase gate in meMove. A side told to press high sprints
  // regardless, which is what the instruction buys.
  pressSprintD: 7, pressOwnD: 40,
  // How much further off his man a marker stands at a restart taken beyond spMarkNear of his own
  // goal. Tight marking belongs in the box, not at a halfway-line throw-in.
  spMarkNear: 30, spMarkOff: 3.5,
  runMax: 4,
  // Runs are TIMED off the carrier: nobody breaks in behind while the man on the ball is being
  // smothered past runFreeP of pressure -- he cannot deliver, and the run is spent for nothing.
  runFreeP: 1.2,
  runCool: 28,
  // THE BOX IS OCCUPIED, at last. With the ball in the final third the side's most attacking men
  // take stations in the penalty area -- near post, penalty spot, far post -- clamped to the legal
  // frontier: level with the second-last defender, or with the ball when the ball is deeper, which
  // is exactly what the offside law allows. Nothing else changes; the cross valuation, the aerial
  // duel and the cutback were all built years of sessions ago and measured as "outscored because
  // there is nobody there": 74% of final-third passes were struck with ZERO team-mates in the box
  // (0.65 men on average, 65% of samples empty), because the anchor never asked for the area and
  // the space search never proposes what the anchor does not ask for. That emptiness is why match
  // xG was a count of ~1.5 rare big chances a side -- blowout or nothing -- with the whole
  // 0.08-0.2 band of ordinary box chances missing.
  // boxFrom is ballDepth (distance from the ATTACKER'S OWN goal) past which stations engage, and
  // boxHold is how many ticks they persist after the ball drops back out. Both exist because of
  // the same measurement: engaged only inside the final third, the front men averaged 20.8 m from
  // their stations and reached them on 7% of sampled ticks -- a final-third spell lasts seconds,
  // and a twenty-metre commute does not fit inside one. A striker is not commuting; he is already
  // pinned on the last shoulder while the ball is still being worked forward, which is what
  // engaging from 56 with six seconds of hold actually is.
  boxFrom: 56, boxHold: 24, boxMen: 3, boxNear: 6.5, boxSpot: 11, boxFar: 9, boxSlack: 0.3,
  // How far up the pitch the ball must be before ANYBODY runs beyond it. A counter-attack starts by
  // definition with the ball deep, so this number decides whether the engine can counter at all.
  runMinDepth: 30,
  runThirdDepth: 52,
  // How far beyond the line the PASSER will still play him. At 2.2 this was a standing gamble on
  // a ball the rule flags at offTol 0.5 -- the engine deliberately playing men it knew were off,
  // which from the stand is a side with no offside awareness at all. Just over the tolerance now:
  // a runner arriving level is playable, a runner already gone is not.
  offsideGrace: 0.9,
  // How far beyond the line he can misjudge it, at the bottom of the rating scale -- a top player
  // sees it almost exactly, a poor one is up to this many metres wrong in either direction. This is
  // what lets offside HAPPEN: with a perfect view nobody ever plays one, and the trap wins nothing.
  offBlind: 3.0,
  // How far beyond the line the linesman actually gives it. Not zero -- benefit of the doubt.
  offTol: 0.5,
  // THE BALL INTO HIS STRIDE (pass.ts). A ball into space is solved for the moment the man and the
  // ball get to the same place: his run from where he is and how fast he is already going, at the
  // rate his legs turn and build pace, against the ball's own roll on this grass. The lead used to be
  // his top speed times the flight to a point fourteen metres up his run, struck firm -- a runner
  // parked on the line was taken to be sprinting already, and the ball arrived at twelve metres a
  // second and ran on past him.
  // THE WEIGHT: the ball reaches him thruOver m/s quicker than he is going along its line, so it runs
  // into his path and never behind him, clamped to [thruVaMin, thruVaMax]. A man invited onto a ball
  // he is not already running for goes at spaceVd of his pace. Meetings sooner than meetTMin are a
  // ball to feet, and later than meetTMax are not a pass.
  // 11 Oct 2026 (user: through balls "struck way too powerfully for the receiver"): mostly the runner checking back onto
  // it (match.ts, thruRun, fixed). Softened to 2.0 as well, the ball sat in the lane longer and was cut out more: through
  // and space balls completed 74% -> 66% between the top twelve nations (cloud A/B). Back to 3.5, capped at 9.5.
  // thruOver 3.5 -> 5, thruVaMin 6 -> 12, thruVaMax 9.5 -> 16 (22 November 2026, the user: "through balls barely work").
  // A ball into a man's path was weighted to arrive at little more than his own pace, six metres a second across his
  // run: traced among the best national sides, an opponent was first to one such ball in two, a man three metres off
  // its line a third of the way along, while the passer gave it four chances in five. It is struck like a pass now.
  thruOver: 5, thruVaMin: 12, thruVaMax: 16, spaceVd: 0.8, meetTMin: 0.35, meetTMax: 4.2,
  // How far a ball along the ground is ever played into space, and how long before a runner gets
  // there a ball over the top lands (so it is bouncing into his path, not dropping behind him).
  groundMaxD: 40, overLand: 0.15, overMinD: 14,
  // The gate on the into-space option: a receiver moving slower than thruMoveV (m/s) and on no run
  // has no ball into space at all -- the ball to his feet is already on the menu.
  thruMoveV: 1.6,
  // A pass to FEET still leads a moving man: above feetMoveV he is led by his own pace across the
  // flight, at feetLeadFrac of the solve and never more than feetLeadMax metres -- enough that he
  // runs onto it, short of the through ball that mode 1 exists to be.
  // ...and ACROSS the line of the pass he is led by all of it, up to feetLeadAcross (pass.ts meLeadFeet): a ball that
  // reaches his line after he has crossed it is behind him. A lofted ball to him is led for its own flight (meMeetLoft).
  feetMoveV: 1.2, feetLeadFrac: 0.55, feetLeadMax: 4.5, feetLeadAcross: 9,
  // ...and space is only space if there is pitch around it. Within edgeMin of a touchline the room
  // bonus is worth edgeLo of itself, whole again edgeFull metres infield.
  edgeMin: 3.5, edgeFull: 13, edgeLo: 0.25,
  // How much clear grass around the receiver counts as fully free, and what a metre of ground gained
  // INTO that grass is worth on top of the flat fwdPull.
  // Swept against ground gained per pass. With space unpriced the side gained HALF A METRE a pass --
  // it went sideways and backwards all afternoon. 0.0016 gives +2.9 m, 0.005 gives +6.6 m and 55%
  // forward, which is a side that only knows one direction. Real football is about +4 m.
  // ...and 0.0045 was measured against a belief that priced a ball into space at a fifth of what
  // it was worth. With the belief honest (passCal*), 0.0045 had sides playing into space 52% of
  // the time; 0.001 with fwdPull at 0.0013 puts the mix back where it was measured to be right.
  roomFull: 12, roomFwd: 0.001,
  // How much the pressure at the spot he is dribbling INTO counts against him, next to the pressure
  // he is already under. This is what makes a packed penalty area something to be broken down
  // rather than walked through.
  // Swept 1.0 / 1.8 / 2.2 / 2.6 over 90 fixtures a cell, against the finding that EVERY close-range
  // shot in this engine is carried in -- 0% arrive from a pass into the area, and the man shooting
  // from 11.5 m against a six-man block picked the ball up at 21.5 and dribbled 15.9 m through it.
  // Raising this does bite in the right direction: the deep block's xG-conceded penalty over the mid
  // block runs +0.148 / +0.155 / +0.118 / +0.028 (se ~0.08). But it never inverts -- parity is the
  // ceiling -- and parity costs goals a match 2.95 -> 2.67. A 30-fixture pass at the same values DID
  // show an inversion; it was noise, and it is only recorded here so nobody chases it again.
  carryAhead: 1.0,
  // ── GameplayFootball ports below ─────────────────────────────────────────────────────────
  // These used to arrive through Object.assign(CFG, {...}) after the literal was closed, and
  // that one call was costing more than any algorithm in the engine: adding eight hundred
  // properties to a finished object drops it out of fast properties into a hash dictionary, so
  // every CFG read anywhere -- and this engine does millions a match -- became a hash lookup.
  // Measured on the same object with the same contents: 7 ms for five million reads as one
  // literal, 97 ms as a dictionary. Folded in here, where a later duplicate key overrides an
  // earlier one exactly as Object.assign did, so the values are unchanged.

// ---- GameplayFootball ports (constants verified against the C++; see docs/gameplayfootball-gap-report.md)
  // GetLazyVelocity (elizacontroller.cpp:437-474). start/end are the distances from the action
  // between which effort falls off; both shrink as a player tires so a tired side stays compact.
  lazyStart: 20, lazyEnd: 65, breathExp: 0.7, lazyFloor: 3.5,
  // The in-possession movement floor, as a share of top pace: liveLo + liveMind * meMind. The
  // lazy ramp above strolled every off-ball attacker at 0.30-0.55 flat; now the elite work at
  // ~0.60 of pace between spots and the poor keep their stroll. See meMove.
  liveLo: 0.30, liveMind: 0.30,
  // Role-scaled opponent avoidance in the space search: a centre-half clears out of traffic, a
  // striker stands on the centre-half's toes on purpose (GF repel x2.2 CB .. x1.0 CF).
  oppAvoidW: 0.35,
  // Ball physics (ball.cpp:167-232). Drag is quadratic on the 3D speed; the linear bounce and
  // rolling terms are what let the ball come to rest in finite time.
  ballDrag: 0.015, ballBounce: 0.62, ballBounceLin: 0.06,
  // REAL GRASS. The rolling ball lost 0.07v^2 + 2.1 m/s^2, several times a real pitch: no ground
  // pass could reach past 19 m and a 30 m/s strike stopped dead at 24.5 m, so every longer ball had
  // to be lofted and every touch died at the man's feet. A cut lawn is rolling resistance of about
  // 0.6 m/s^2 (a ball off the FIFA test ramp at 3.4 m/s rolls 6-10 m) on top of the air drag
  // ballDrag already takes, with next to no extra speed term from the grass itself.
  ballFric: 0.002, ballFricLin: 0.65, grassH: 0.025, ballR: 0.11,
  // Grip on the BOUNCE. A ball in the air only ever met air drag, and a bouncing ball spends nearly
  // all its time above the grass band -- so a lofted pass landed and skidded on almost unchecked.
  // Turf takes a real bite out of the horizontal every time the ball hits it.
  // ...only on a REAL impact. Gravity drives bvz negative on every one of the hundred substeps a
  // second, so a ball sitting on the grass counted as bouncing continuously and lost 26% of its pace
  // each time: it died in three tenths of a second.
  bounceGrip: 0.74, bounceMin: 1.2,
  // Kicking. A ground pass is aimed to ARRIVE at passArriveLo + passArriveK * d m/s, capped at
  // passArriveHi; execution noise replaces the old outcome roll -- degrees of aim error by skill and
  // pressure, and a power wobble. The arrival grows with the distance because a real pass does: on
  // real grass a flat 6 m/s left a fifteen-metre ball two seconds in the lane, where a crisp one is
  // struck at 12 m/s and still carries 8 when it arrives, 1.3 s later. Firmer than this and every
  // pass a receiver just missed ran on over the touchline: at 7 + 0.22 d, six passes a match went
  // out for throws and completion fell to 78.6%; here it is 82% with passes out as before.
  // 5.5 + 0.18 d (cap 13) -> 9 + 0.30 d (cap 17) on 22 November 2026 (user: passing "abysmal", fine with it reading like
  // EAFC). The old ball took 1.20 s over ten metres and 1.53 s over fifteen, and an opponent was first to one ball to
  // feet in four: traced, seven in ten of those were men standing four to five metres off its line who crossed to it
  // while it travelled. A professional's pass covers fifteen metres in about a second. Now 0.75 s, 0.96 s and 1.11 s
  // over ten, fifteen and twenty.
  passArriveLo: 9, passArriveK: 0.30, passArriveHi: 17,
  // THE MISTAKES (user, 22 November 2026, after watching the rebuilt passing: "literally too good to be true right now
  // and every attack is a perfect tiki taka goal"; asked where the mistakes should come from: pressure, rating and the
  // speed of play; and the best sides to stay fluid only against weaker ones). Pressure: passNoisePress 2.5 -> 6.5 degrees
  // a unit, the unit now each man closing by what he is (pressQLo..pressQHi, attributes.ts meDefQ), less pressMind of it
  // for the most composed man on the ball. Rating: passNoiseSkill 6.8 -> 8, powerNoiseSkill 0.11 -> 0.13, judgeErr
  // 0.06 -> 0.082, the least aware man's shoulder checks 0.14 -> 0.11 a second (MT.scanLo), and a defender reads a
  // pass sooner the better he is (ttbAnticip 0.5 -> 0.9). Speed of play: a ball struck first time or on the move costs
  // more (execNoiseDeg 7 -> 11, execPow 0.10 -> 0.145), the best pay more of it than they did (execSkill 0.6 -> 0.45),
  // and a first-time finish loses more of the finisher (execShotLoss 0.45 -> 0.68). The first touch under a man:
  // ftDp 0.30 -> 0.45. Set in two steps on the cloud (test/specs/mix.mjs): the first step cost half a goal a match at
  // both levels, nearly all of it first-time goals; this one a fifth of a goal more; a step harder changed nothing.
  // RETUNED 24 November 2026 (cloud, test/mistab.mjs, by situation): what nobody forced went back to where it was. The
  // unpressed strike (passNoiseSkill 8 -> 6.8, powerNoiseSkill 0.13 -> 0.11), the choice (judgeErr 0.082 -> 0.06) and the
  // look around (MT.scanLo 0.11 -> 0.14) cost goals without showing as mistakes made under a man; the touch under a man was
  // eased (ftDp 0.45 -> 0.36) and a free man's touch made surer (ftFree 0.7). Pressure by who applies it, the first-time
  // ball and the defenders' reading of a pass stay as set on the 22nd.
  passMaxV: 30, passNoiseDeg: 2.5, passNoiseSkill: 6.8, passNoisePress: 6.5,
  pressQLo: 0.4, pressQHi: 1.45, pressMind: 0.35,
  // Weight, trimmed 26 Aug 2026 as part of the completion rework: at 0.05 + 0.15 the mean player
  // put +-20% swings on the ball and the overrun tail fed the ran-past-the-receiver class above.
  // The skill slope stays meaningful -- weight is still the half of passing that separates levels.
  powerNoise: 0.028, powerNoiseSkill: 0.11,
  // LOFTED BALLS LAND WHERE THEY ARE AIMED. The launch used to be split from a flight time with no
  // drag in it and then stretched by a flat 1.12, so a 30 m ball first bounced at 25.2 m and a 40 m
  // one at 31.1 m -- every long pass and every cross fell short of its man. meLoftFor now solves the
  // launch against the same air the ball flies through, so the ball reaches the aim point, at the
  // height asked for, at the end of the flight time below. Each kind of ball is its own flight:
  // [T0, Tk] gives a flight of T0 + Tk * d seconds for d metres, which sets how high it goes.
  //   loft    an ordinary lofted pass or long ball, dropped onto the man (the old flight time)
  //   over    the ball over the top: higher and softer, dropping into the space in front of a runner
  //   driven  a switch of play: flatter and quicker than a long ball, and still a ball he can take --
  //           [0.55, 0.030] reached him at 16-18 m/s, where a ball comes off a man; this is about 14
  //   cross   whipped in from the flank to arrive at a head in the box
  //   corner  the flight a corner has always had
  //   throw   a throw-in or a keeper's overarm throw
  //   punt    a keeper kicking out of his hands
  // 30 Sep: driven [0.8, 0.032] struck switches at 25-35 m/s and cross [0.62, 0.030] crosses at up to 32;
  // switches slowed to a real long pass's 20-25; crosses whipped (a floated one was headed away). Through balls firmed up (thruOver 1.5 -> 3.5, min 3.5 -> 6):
  // they left the foot at a median 10 m/s and a tenth at 6, and were rolled into defenders.
  loftK: { loft: [0.9, 0.035], over: [1.05, 0.042], driven: [1.0, 0.04], cross: [0.55, 0.027],
           // (corner [0.9, 0.035] until 23 November 2026: two seconds and more in the air, seven metres up, and dropped
           // on the grass before anybody went up for it. Whipped now, about a second and two thirds to the spot.)
           corner: [0.7, 0.03], throw: [0.6, 0.045], punt: [1.4, 0.036] },
  // How wide each kind of ball is of the aim, against an ordinary pass along the ground: a throw
  // leaves the hand where it is meant to, a cross is hit at pace across a body, a punt is a punt.
  kindNoise: { ground: 1, loft: 1.15, over: 1.15, driven: 1.1, cross: 1.3, corner: 1, throw: 0.55, punt: 1.7 },
  // STRIKING A MOVING BALL. A first-time ball, or one struck while it is still rolling off his last
  // touch, is harder to place than one he has stopped, by how hard it is coming, how high, how much
  // he has to turn it and whether somebody is on him (mePassExecD). That difficulty widens the aim by
  // execNoiseDeg and the weight by execPow per unit, and the decision reads the same number off his
  // skill (execSkillLoss) and off a first-time shot (execShotLoss) so it knows what it is choosing.
  // It replaced a flat division of every quick pass's skill by 1.75, which charged a ball laid into
  // his stride exactly what it charged one driven at his shins.
  execNoiseDeg: 11, execPow: 0.145, execSkillLoss: 0.62, execShotLoss: 0.68,
  execSkill: 0.45,     // how much of a first-time ball's cost in aim and weight the best passers do not pay (ball.ts)
  exD0: 0.02, exDv: 0.30, exVEasy: 5, exVSpan: 14, exDz: 0.35, exDa: 0.25, exDp: 0.20, exPressR: 2.5,
  // Receiving. Reach is a radius around the receiver against the ball's path this tick; a ball
  // quicker than your touch can handle squirts off you instead of sticking.
  // Touching distance: how far a footballer gets a FOOT to the ball, measured from his centre. A man
  // taking it reaches a little further than one poking at it. These are the circles drawn on the
  // pitch -- what you see touching is what the engine counts as a touch.
  // A boot's length past his body: 0.28 m of him plus a leg. At 0.88 he was sweeping up anything
  // that came within nearly a metre, which reads on the pitch as a reach far bigger than the man.
  // How much further than a controlling touch he can stretch to KICK it -- a toe-poke reaches a
  // little past the foot that shepherds it, but not four metres past.
  playReach: 1.10,
  // cutReach trimmed 0.60 -> 0.53 in the completion rework: at 0.60 a marker's poke matched 88%
  // of the receiver's own reach, so 27% of all interceptions were clean picks AT the target man's
  // feet -- real markers arrive a beat late and tackle after the touch instead. The anticipation
  // span (cutAntLo/W below) still separates a reader of the game from a statue.
  // controlV is now only the ball NOBODY controls -- a shot, a clearance, a hammered cross -- which
  // comes off whoever it hits. Everything slower goes through the first touch below, where how hard
  // it is to take and how good he is decide it together, instead of one speed line for everybody.
  reach: 0.70, cutReach: 0.53, controlV: 17, controlVSkill: 6,
  // The man a pass is played to (match.ts reachOf, 22 Nov 2026): his reach for it, and how far up the scale from a
  // firm pass (12 m/s, 0) to a struck shot (26 m/s, 1) the ball's pace starts to take any of it away.
  rcvReach: 0.90, rcvFast0: 0.6,
  // How far a defender throws himself at a shot: a leg out, a slide. See reachOf.
  // 0.60 -> 0.9 (12 October 2026): 13.6% of shots were blocked against a real 25-28%. With the shooter's own read of a
  // body in his way (MT.shotBlockK) it is 16-17%; a block is now as wide as the leg a defender actually throws out.
  blockReach: 0.9,
  // ---- THE TOUCH (see touch.ts) ------------------------------------------------------------------
  // A first touch is a PLACEMENT: he picks where he wants the ball and plays it there, and how well
  // depends on how hard the ball is to take and how good he is. Difficulty D starts at ftD0 and adds:
  //   ftDv  the ball's pace against his own, nothing below ftVEasy m/s, all of it by ftVEasy+ftVSpan;
  //   ftDz  a ball off the grass -- thigh, chest, a bouncing one -- by its height and how fast it drops;
  //   ftDs  a ball at the end of his reach, on the square of the stretch;
  //   ftDt  turning his body onto the line he wants, on (1 - cos turn) / 2, only ftTurnLo of it
  //         with nobody near him;
  //   ftDp  a man on him, all of it inside a metre and none of it past 1 + ftPressR.
  ftD0: 0.05, ftDv: 0.35, ftVEasy: 6, ftVSpan: 12, ftDz: 0.30, ftChestZ: 0.45, ftDs: 0.25, ftDt: 0.25,
  ftTurnLo: 0.35, ftDp: 0.36, ftPressR: 2.7,
  ftFree: 0.7,         // how much of all that (the man on him apart) a touch costs with nobody near him: 1 is all of it
  // The line a first touch takes costs ftTurnCost per radian per m/s of his pace to leave his run by.
  ftTurnCost: 0.008,
  // Whether it sticks at all: ftFailK * D^2 * (1 - ftFailTech * touch)^1.5, capped at ftFailMax. The
  // square on D and the power on skill are the "big gap": an elite man loses an ordinary ball about
  // once in two hundred and a poor one about once in fifteen, while a hard ball troubles everybody.
  ftFailK: 1.2, ftFailTech: 0.92, ftFailMax: 0.9,
  // A miscontrol comes off him at ftMissV0-ftMissV1 of its pace, within ftMissArc radians of its line.
  ftMissV0: 0.2, ftMissV1: 0.5, ftMissArc: 0.8,
  // A controlled touch still carries error, per unit of difficulty: ftAng0 + ftAngTech * (1-touch)^2
  // radians of direction, ftW0 + ftWTech * (1-touch)^2 of weight. The weight error is the heavy touch.
  ftAng0: 0.08, ftAngTech: 0.6, ftW0: 0.10, ftWTech: 0.9,
  // How far ahead of himself he puts it: touchLeadK of the room in front, between touchLeadMin and
  // touchLeadMax; with a man inside touchPressR it is touchCloseL, kept at his feet. The roll it plans
  // stays touchEdge inside every line.
  touchLeadK: 0.05, touchLeadNear: 0.15, touchLeadMin: 0.35, touchLeadMax: 0.9, touchPressR: 5.5,
  touchCloseL: 0.1,
  touchEdge: 1.0,
  // ...judged on where it will be touchLook seconds on, plus the lead: the next touch's worth of travel.
  touchLook: 1.0,
  // DRIBBLING IS TOUCHES. He plays it again when it is back inside dribTouchR of him and not running
  // away, never twice inside dribGap seconds, and follows dribBehindD behind it along his line. Each
  // touch aims it at where he will be dribTClose seconds on with a man inside touchPressR, otherwise
  // dribTK seconds per metre of room in front, between dribTMin and dribTMax; a first touch looks ftT
  // seconds on when he is free.
  dribTouchR: 0.95, dribGap: 0.25, dribBehindD: 0.35, dribCloseV: 0.7,
  // ...and no touch sends it quicker than dribCapV of the pace he means to carry it at, plus the push.
  dribCapV: 1.05,
  // A ball of his own more than dribSprintGap ahead of him is a ball he sprints after at full pace --
  // he is not carrying it, he is getting back onto it.
  dribSprintGap: 2.0,
  dribTClose: 0.35, dribTK: 0.04, dribTMin: 0.45, dribTMax: 0.7, ftT: 0.5,
  // Dribble difficulty: drD0, plus drDv at full pace (drVSpan m/s), drDp with a man on him, drDt for
  // turning it; errors drAng0 + drAngTech * (1-touch)^2 radians, drW0 + drWTech * (1-touch)^2 weight.
  drD0: 0.10, drDv: 0.30, drVSpan: 8, drDp: 0.40, drPressR: 3, drDt: 0.30,
  drAng0: 0.05, drAngTech: 0.5, drW0: 0.08, drWTech: 0.8,
  // MEETING THE BALL. The man it is played to stopped dead a stride short and let it come; he now
  // walks into it at recvMeetV, quicker by recvMeetPress with a man on him.
  // (2 December 2026, by reasoning: 1.5 and 1.0 had him strolling into a ball a defender was closing on. Pressure is
  // now also the race: urgency full when their best man reaches the ball as soon as he does, none recvRaceMs behind.)
  recvMeetV: 2.0, recvMeetPress: 2.0, recvRaceMs: 600,
  // A ball to his feet he cannot make in time is still his to stretch for (pass.ts meMeetAir): the point of its path
  // inside recvStretchT s he comes nearest to, if that is within recvStretch m beyond his reach.
  recvStretch: 2.5, recvStretchT: 1.5,
  // ...and plans his route to it with rcvLag of the reaction time a defender reading the pass is given.
  rcvLag: 0.3,
  // How much of the pass-cutting reach is anticipation. cutAntLo + meTech(position) * cutAntW,
  // anchored to 1.0 at a 75-rated centre-half (position attr ~81, meTech ~0.82) so the calibrated
  // baseline is untouched and only the spread across bands is new.
  // The spread used to be DELIBERATELY SHALLOW -- 0.20, on the finding that a wider one cancelled
  // against worse passing and left team completion flat across bands. At 0.20 the whole of the
  // rating scale moved the reach by about five centimetres, which is to say reading the game was
  // switched off: a 55-rated back four cut passes as well as a 90-rated one, and measured across a
  // league the interceptions a defender made did not move with his rating at all. Widened, with
  // the POPULATION mean held: outfielders average meTech(position) ~0.72, which the old pair put
  // at 0.98 of cutReach, and cutAntLo is set so the new pair puts it at exactly the same place.
  // Only the spread around the mean is new, so pass completion and possession are untouched.
  // 0.404 / 0.80 -> 0.27 / 1.0 (22 November 2026, the mistakes): the same reach for League One's ordinary reader of the
  // game, more for the best and less for the worst, so a good back line breaks up the passing a poor one lets through.
  // boxCutK: in his own penalty area a man cutting out a pass throws a leg at it as he would at a shot. The ball
  // squared across the area to a man with a tap-in was getting through a crowd: one goal in four was a first-time
  // finish from inside eleven metres (cloud, 1,200 fixtures a side).
  cutAntLo: 0.27, cutAntW: 1.0, boxCutK: 1.75,
  // THE OTHER TWO POSITIONING CHANNELS, moved onto the same band as the interception reach above.
  // `position` reaches the pitch three ways -- cutting a pass out, getting to a loose ball first,
  // and how reliably a ball played to him arrives -- and only the first was ever read over the
  // occupied band. The other two sat on position/99, where twenty OVR is twelve attribute points:
  // measured, they were worth 3% and 2% between a 70 and a 90 while judgement was worth 100%.
  // Both are anchored on the league's mean man (OVR ~77, position attr ~76) so the calibration he
  // was fitted to does not move; the ends separate.
  chaseAntW: 0.20,                 // loose-ball chase: 3% spread -> 7%
  rcvPosLo: 0.8025, rcvPosW: 0.30, // ball played to him arrives: 2% spread -> 9%
  // ---- bodies -------------------------------------------------------------------------------
  // Players are SOLID. A ball cannot pass through one and two men cannot stand in the same place.
  // bodyR is shoulder to shoulder, bodyH is how high you can block a ball before it goes over you,
  // and bodyE is how much of its pace a ball keeps when it hits somebody who is not controlling it.
  // Shoulder to shoulder a footballer is about 0.55 m across, so this is his radius. At 0.42 he was
  // a 0.84 m-wide barrel and two of them could not stand closer than that; the ball met him 0.53 m
  // from his centre. Everything drawn on the pitch reads these, so the hitbox and the dot can never
  // disagree again.
  bodyR: 0.28, bodyH: 1.9, bodyE: 0.45,
  // The old steering force (touchGain, touchMin, dribSet, dribCtrl, ctrlPull/Force/Skill) and the old
  // first-touch formula (ftKeep/Max/Ahead, ftStretch/Hot/Pace/Fail/Squirt, ftStretchTech) went with the
  // touch rebuild of 30 Sep 2026: a touch is a placement now -- see the touch block by controlV, and
  // touch.ts. Their history is in git.
  // Checking his run for a ball that has arrived behind him: how much of his pace he sheds, and how
  // far behind him it has to be (metres of his own direction, so 0 is level with him).
  // ftCheckDot is METRES of ball ahead along his own line, not a cosine: below it he checks.
  // Widening it to 0.35 was measured and rejected (goals 3.58 -> 3.89, passes +6): the brake
  // slows INTERCEPTING defenders as much as receivers, and a defender braked to 30% on his own
  // cut is re-pressed and stripped. Leave it on the strictly-behind ball.
  ftCheck: 0.30, ftCheckDot: 0,
  // ---- the ball is its own object -----------------------------------------------------------
  // It is never attached to anybody. A man in possession pushes it ahead of himself and runs onto
  // it, which is what dribbling IS, and a defender takes it by getting to the BALL -- not by winning
  // a dice roll three metres away from the man. Before this, "possession" was a flag: the ball was
  // teleported to a player's feet and stayed glued there, so a tackle could only ever be a
  // probability, a dribble could only ever be a status, and a defender's effective reach was the
  // 3.2 m at which that roll was allowed to fire.
  touchZ: 1.6,         // and how low it has to be
  touchStick: 0.55,    // head start, in metres, for the man already running with it
  // Dribbling is TOUCHES (touch.ts), each placed where he will next meet it; what is left here is how
  // he runs after his own ball.
  // Pursuit. How hard he closes the remaining gap, in 1/seconds: at 2.6 a metre of lag is worth
  // 2.6 m/s of extra pace. This is the term that replaces the arrival ramp for the man on the ball,
  // and it is why his speed no longer depends on how near his own target happens to be.
  pursueGain: 2.6,
  // How hard he can brake as he settles on his mark, a boot's length behind the ball (dribBehindD).
  recvBrake: 3.0,
  // How sharply the man on the ball changes pace and line, in m/s a second, to stay a boot's length behind it
  // (match.ts meMove). A change inside it is made in full in the slice.
  carryAcc: 8,
  touchWin: 0.35,      // how much of an edge strength buys in a shoulder-to-shoulder for a loose ball
  // How much further a good tackler gets a foot in, in metres, when challenging a man in possession.
  // The carrier holds it out at touchStick + strength; this is the other half of that duel, and the
  // only channel `tackle` has ever had.
  tackleReach: 0.35,
  // How far the ball may get from him before it is no longer his. It has to exceed touchLen, or he
  // loses possession on his OWN touch every time he knocks it forward -- which is exactly what
  // happened: completion fell to 39% because every dribble became a loose ball.
  touchKeep: 4.6,
  // You cannot receive your own pass. The pickup test asks how near a man is to the ball's PATH this
  // slice, and that path begins at the kicker's feet -- so he sat zero metres from it and swept the
  // ball straight back up before it had gone anywhere. Measured: 82% of all passes were re-collected
  // by the man who struck them, one slice later, with the ball 0.6 m away. Every symptom came from
  // here -- the pass line drawn with no pass behind it, seven per cent of passes reaching a team-mate,
  // and a match in which the ball only ever neared a goal because one man walked it there.
  // How many touches back the assist search may look. Long enough to cross a passing move, short
  // enough that it never reaches into a previous phase of play.
  // Twelve so a move can be paid back through its pre-assist and to the man who won it. Every
  // reader of the log breaks on the first change of side or bounds itself in time, so the extra
  // length never reaches a previous phase of play.
  tlogMax: 12,
  // MATCH RATING deltas, on the abstract sim's scale so the two engines agree about what a 7 means.
  // rateGoalXgW is how much of a goal's credit is taken back for it having been an easy one;
  // rateGoalXgDef is what a goal with no shot attached to it is assumed to have been worth.
  // rateGoal raised 0.9 -> 1.15 in the board rebalance: through ctx and the xg discount the
  // effective credit was ~0.7 a goal against the ~1.0-1.2 the reference systems pay, and goals
  // are the one currency concentrated in the players a season board is FOR -- the top scorers.
  // Uniform cuts to hub pay could never reorder the board (the positional par re-centers the
  // mean and hands most of it back); paying the striker's currency properly is the symmetric fix.
  // ...then cut to 0.80 when the curve was set against a real distribution: at 1.15 a lone goal put
  // 1G0A at a mean of 7.89 where a real curve puts it near 7.5.
  // REBUILT ON SOFASCORE'S OWN RATINGS (user, 16 October 2026: "rebuild the rating system to SofaScore's again, because it's
  // slipping"). SofaScore's algorithm changed for 2025/26; its ratings were read for 142 matches (4,270 rated performances,
  // the Premier League, the other four big leagues, the 2026 World Cup's first round) and each position's full matches
  // regressed on goals, assists, goals against, the result, errors, own goals and saves. The engine's own ratings, over
  // 5,932 matches of every league and the national sides (cloud run 38826234147), were moved onto those coefficients:
  // a goal from deeper is worth more (rateGoalPos, raw per goal over rateGoal's own), an assist is worth about half what
  // it was (0.46 -> 0.22), a goal against costs the men on the pitch by their line (rateConcede), the result pays by line
  // (rateResult), errors and own goals cost about half (rateError 1.0 -> 0.58, rateOwnGoal 1.25 -> 0.85), and a save
  // pays for itself (rateSaveVol). Fitted offline on the dumps, the finish then refitted (test/ratings.mjs derive).
  rateGoal: 0.80, rateGoalXgW: 0.4, rateGoalXgDef: 0.3, rateAssist: 0.22,
  // (a forward's 0.37 -> 0.11 on 28 November 2026, the rebuild at rateSave: on one scale for every position it made a
  // forward's goal worth half as much again as anyone's, and a goalless forward read 6.40.)
  rateGoalPos: { DEF: 0.25, MID: 0.08, FWD: 0.11 },
  // THE KEEPER IS RATED ON GOALS PREVENTED. A save paid rateSave x xg and a goal cost rateConcede x
  // (1 - xg), at 1.3 and 0.18, so every shot on target was worth about +0.2 to him on average --
  // a busy keeper rated well for being busy, and the good keeper on the good side, facing three
  // shots a match, had no way to earn. Measured: saves a match fell 0.30 per ten OVR and rating
  // rose 0.07, when the same keepers were preventing 0.21 more goals a match per ten OVR.
  // Now one weight, on his performance against what an ORDINARY keeper concedes from that shot:
  // a save pays rateSave x gExp and a goal costs rateSave x (1 - gExp), so a keeper who concedes
  // exactly what his shots deserved nets zero however many he faces, and the rating is W times the
  // goals he kept out. gExp is NOT the pre-shot xg, which predicts conversion on target badly in
  // this engine: measured over 3,650 shots on target, the near-zero band (xg < 0.05) goes in 17%
  // of the time, the 0.30-0.40 band 83% (rebounds and tap-ins the model underprices) and the
  // 0.40-0.60 band 54%. A straight line through that charged a keeper 0.4 for a rebound he could
  // do nothing about and paid him 0.2 for a tap-in he kept out, and the bias moved with the shot
  // mix a side faced. So it is the engine's OWN conversion curve, by band: each pair is
  // [upper xg bound, share scored]. Penalties carry no xg and convert at 85%, so they have their
  // own figure. Re-derive both from the probe if the shot model or the keeper physics move.
  // 0.65 because a busy clean sheet (five saves) lands near 7.7 and three conceded from five
  // shots near 5.7, which is where the systems this is modelled on put them; 0.85 put the latter
  // at 5.4 and had one keeper in nine finishing below 5.5.
  // Re-derived 23 Aug 2026 (600 matches) after the keeper's sweep fix and the wider spans, and
  // again after the pass-belief recalibration changed what he faces.
  // 28 November 2026 (the user, "good saves should be rewarded instead of drowned out"): rateSave 0.65 -> 1.0 and rateSaveVol
  // 0.13 -> 0.03. Better keepers prevent more (85+ about a quarter of a goal a match over 65-75), but they face fewer shots, so
  // the pay a save took every bit of it back: keepers' ratings rose 0.01 per ten OVR. Read offline on 2,086 matches, this
  // triples how much of the rating his prevention decides.
  // ...and nothing for the save itself (rateSaveVol 0.03 -> 0, the rebuild below): a shot any keeper holds is worth what an
  // ordinary keeper concedes from it, which is next to nothing.
  // rateSave 1.0 -> 0.7 with it: at 1.0 on the common scale a keeper's full match was at 6.0 or under one time in eight,
  // and at 0.8 one in forty-five was a 9.0, more than a midfielder's.
  // ...and 1.2 that evening, when it stopped being a weight on goals prevented (THE KEEPER'S AFTERNOON, below).
  rateSave: 1.2, gkExpPen: 0.77, rateOwnGoal: 0.85, rateSaveVol: 0,
  // THE RATINGS, REBUILT ON WHAT A MAN DID AGAINST WHAT WAS EXPECTED OF IT (28 November 2026, the user: "ratings that
  // ACTUALLY reflect how WELL the player played and contributed in the match instead of rewarding volume", after a first
  // attempt that day moved who was charged for a goal and re-centred the midfield by role). What was wrong, measured on
  // 1,200 League One and Two fixtures: a defender's season average followed his count of defensive actions (0.83), the
  // second division's best-rated man was a centre-half on 7.4 of them a match with no goal, a midfielder's followed his
  // passes, progressive passes and defensive actions (0.7 each), and because every position was fitted to one shape the
  // best three hundred match ratings were 117 defenders to 52 forwards: a 10.0 for eight defensive actions, 9.37 for a
  // hat-trick. The user's answers, in order: the top ratings to decisive games, a real league's scale and mix on the
  // season board, routine work paid against expectation, nothing for the result, a defender moved by his duels, the
  // danger he stopped, what came through him and the back line's result, the keeper by how saveable each shot was, no
  // finish by midfield role, and SofaScore's share of bad games earned by mistakes.
  //   THE PASS (match.ts mePassPay): ratePassX x (arrived - the chance it had) x what was at stake, which is 1, more by
  //   ratePassFwd for the ground it was aimed to gain (to ratePassProgCap metres) and by ratePassThru for a ball in behind.
  ratePassX: 0.09, ratePassFwd: 1.0, ratePassThru: 1.0,
  //   ...the chance it had being what a ball believed at that completes, measured (mePassReal; 294,910 passes, cloud run
  //   46140711920): [believed, completed].
  ratePassReal: [[0.20, 0.31], [0.39, 0.46], [0.50, 0.55], [0.60, 0.66], [0.70, 0.705], [0.79, 0.735], [0.84, 0.794],
                 [0.87, 0.853], [0.90, 0.916], [0.92, 0.953], [0.99, 0.989]],
  //   THE CHALLENGE (meDuelPay): an ordinary one is won rateDuelP of the time; the tackler takes rateDuelX x (1 - rateDuelP)
  //   for winning it and loses rateDuelX x rateDuelP for being beaten, the man on the ball the mirror on rateDribX.
  rateDuelP: 0.70, rateDuelX: 0.40, rateDribX: 0.25,
  //   THE HEADER: the winner of a contested one takes rateAirX x the chance he would lose it, off the loser.
  rateAirX: 0.40,
  //   WHAT CAME THROUGH HIM (meThruPay): rateThruXg x the chance, to the shooter's marker by how loose he was, or to the
  //   nearest man at rateThruNear of it, and rateThruBeat of it to each man beaten in the move; handed back across the
  //   side by line (rateThruShare).
  rateThruXg: 1.30, rateThruNear: 0.6, rateThruBeat: 0.5, rateThruShare: { DEF: 1, MID: 0.5, FWD: 0.15 },
  //   THE BACK LINE'S RESULT (meFinalise): rateUnitClean for a clean sheet and rateUnitXg for each goal of open-play
  //   chances conceded under rateUnitPar (a side's ordinary match), by line (rateUnitPos) and share of the match.
  rateUnitClean: 0.20, rateUnitXg: 0.20, rateUnitPar: 1.7, rateUnitPos: { DEF: 1, MID: 0.4 },
  //   THE SHOT AFTER IT IS STRUCK (meGkPs; keeper.ts planFor): what an ordinary keeper (gkRefK on the skill band) concedes,
  //   a logistic on the metres his reach had in hand (mg, held to mgLo..mgHi), the metres it came above gkZHi (zHi), whether
  //   it was along the floor under gkZLo (zLo) and the chance before the shot (xg, to xgHi). Fitted on the engine's own
  //   shots on target (test/ratings.mjs derive): on 23,582 of them it leaves 0.074 of the 0.185 a shot's outcome varies
  //   by, where the chance alone (gkExp) left 0.158. Null prices a shot on the chance before it (gkExp), which is also
  //   what a ball with no save plan falls back to.
  //   THE KEEPER'S AFTERNOON (match.ts meGkScore, where it is set out; the user's second round that day, "only clear
  //   mistakes cost" and busy and idle keepers levelled). rateSave is now an ordinary match's worth of saves, paid by
  //   the share of an ordinary keeper's pay his came to; rateBigSave the same for the saves the ordinary keeper does
  //   not reach, against rateGkBig of his shots on target; rateGkMistake a goal that was his, rateGkSoft where a shot
  //   starts to be one that should not go in; rateGkDamp what a match under an ordinary keeper's counts for (0 since the
  //   same evening: "only clear mistakes cost", so saving less than usual of what could go either way costs nothing); and an
  //   ordinary match is rateGkPar of pay and rateGkShots shots on target, drawn toward by rateGkLevel of itself.
  rateBigSave: 1.40, rateGkMistake: 0.70, rateGkSoft: 0.25, rateGkDamp: 0, rateGkLevel: 1.0, rateGkPar: 0.40, rateGkShots: 5.0,
  rateGkBig: 0.11,
  //   ...WHAT THE LEDGER DID, on three League One seasons played as seasons (lab/rate9-season) against goals prevented
  //   priced after the strike as it stood that afternoon (lab/rate7-season). A keeper's full match is at 6.5 or under
  //   10.8% of the time (18.9%) and at 6.0 or under 1.9% (3.7%). Three or more conceded reads 6.79 (6.57): 6.92 when none
  //   was his, 6.17 when one was. A match with one save the ordinary keeper does not reach reads 7.14, two 7.80, three or
  //   more 8.37; with nothing to do, 6.95. It does not follow the shots he faced (0.01) or the chances his side gave up
  //   (0.05). Keepers of 86 and over average 7.21 and those under 78 7.01, where 84 and over read 7.08 and under 78 6.98:
  //   that is most of what there is to show, because in League One a keeper of 86 keeps out a quarter of a goal a match
  //   more than one of 80, and widening that is the keeper's physics (gkReact*, gkDiveV*), not his rating. One keeper's
  //   match in fifty is a 9.0: 5.5 saves, nearly three of them beyond the ordinary keeper, seven in ten a clean sheet.
  gkRefK: 0.3, gkPs: { b0: -3.97, mg: -3.56, zHi: 2.66, zLo: -0.87, xg: 12.80, mgLo: -2.5, mgHi: 0.6, xgHi: 0.4 },   // 28 Nov 2026, lab/rate8-*
  //   WHAT IT DID, on the same 1,200 League One and Two fixtures before and after (cloud runs on lab/rate2-nl and
  //   lab/rate5-nl). A keeper's season average rises 0.17 for ten OVR of his own (0.13) and does not move with the chances
  //   his side gives up (-0.01 for half a goal a match more of them); from a clean sheet to three or more conceded it
  //   runs 7.34 to 6.50 (7.63 to 6.21). A defender's season average follows his count of defensive actions at 0.13 where
  //   it was 0.83. The best three hundred match ratings are 123 forwards, 107 midfielders, 47 defenders and 23 keepers
  //   (52, 90, 117, 41), and all but two in a hundred of a midfielder's nines have a goal or an assist in them.
  //   ...and on three League One seasons played as seasons (380 fixtures each, lab/rate7-season): the best season average
  //   7.71, 7.72 and 7.90, the tenth 7.30, the thirtieth 7.15, the top ten's mean OVR 89 in a league of 78.5; the regulars'
  //   averages spread 0.22 (SofaScore's 0.20, its best one in twenty 7.26 and one in ten 7.16; ours 7.25 and 7.15).
  // A goal against, to each man of the side on the pitch, by his line (raw): SofaScore's defenders lose 0.28 a goal, its
  // midfielders 0.08 and its forwards nothing. Was 0.06 to the defenders alone.
  // ...cut to a share the back line carries together (28 November 2026), DEF 0.29 -> 0.05: the rest of a goal is charged
  // to the men in it (rateBlame*, below), so a good defender behind a poor side is no longer a poor defender.
  // ...and gone (the rebuild above): the side's share is the back line's result, a bonus (rateUnit*).
  rateConcede: { DEF: 0, MID: 0, FWD: 0 },
  // THE MEN WHO LET IT IN (match.ts, the goal; meBlameAt reads them at the strike). The scorer's marker pays rateBlameMark
  // scaled from rateBlameMarkMin of it when he was within rateBlameTight metres to all of it at rateBlameLoose or more;
  // with nobody marking him, the nearest outfielder within rateBlameNearR pays rateBlameNear; every man beaten in the move
  // within rateErrWin of the goal pays rateBlameBeat. Set by reasoning to replace the flat charge they share out of; the
  // finish (rateFin) is refitted on top, so they move who pays, not what a defender averages.
  rateBlameMark: 0.25, rateBlameMarkMin: 0.4, rateBlameTight: 1.5, rateBlameLoose: 5.0,
  rateBlameNear: 0.15, rateBlameNearR: 10, rateBlameBeat: 0.12,
  // The result, to every man who played, by his share of the match (raw, [won, drawn]): SofaScore's keeper +0.16 / +0.09
  // over a defeat, defender +0.11 / +0.08, midfielder +0.09 / +0.06, forward +0.27 / +0.12, net of everything else.
  // GONE, all of it (28 November 2026, the user: "No, only what he did"). It read { GK: [0.17, 0.12], DEF: [0.07, 0.07],
  // MID: [0.04, 0.01], FWD: [0.21, 0.06] }.
  // THE EVENT WEIGHTS, REBUILT FOR THE REBUILT GAME (user, 22 November 2026: "rebuild the rating system from a
  // SofaScore-inspired system again, taking into consideration everything we have available in our engine. I expect the
  // current one to be very attacker-biased"). The weights were fitted on 16 October to SofaScore's own, per event, for a
  // match with 72 passes a side, 49 headers and ten tackles. The match now has 126 passes, six headers and six tackles,
  // in thirteen minutes: read on 2,971 cloud matches before this, a full match was 6.67 for a defender, 7.00 for a
  // midfielder and 7.01 for a forward, 8.0 or better for 1.8% of defenders and 9.4% of midfielders. A forward completes
  // two and a half times the passes he did and a midfielder 1.6 times; a defender makes half the tackles, clearances and
  // blocks and a sixth of the headers. Each weight is moved so that an ordinary match of that work is worth about what
  // the October fit made it: a completed pass 0.023 -> 0.014 (and a metre of progress 0.0016 -> 0.0009), a clearance
  // 0.035 -> 0.063, a block 0.12 -> 0.20, a duel won 0.066 -> 0.085, an interception 0.063 -> 0.080, a dribble 0.094 ->
  // 0.13, being beaten 0.075 -> 0.10, losing the ball in a duel 0.062 -> 0.07. A header won is now a real contest for
  // the ball where it was one of fifty knock-ons: 0.052 -> 0.20. And the ball in behind that reaches its man is paid
  // for itself (rateThru), which nothing was: it is the pass the engine now plays twelve times a match.
  // (rateThru, 0.08 for a ball in behind that found its man, went on 28 November 2026 into ratePassThru.)
  // The keeper's clean sheet (raw, match.ts meFinalise; 22 November 2026): 0.20 for the nought and 0.08 for each save
  // in it, to eight of them, and a floor of 7.0 under a full match of it. With rateFin.GK.mid moved to keep the keepers'
  // mean, a clean sheet with nothing to do reads 7.0, one with five saves a little over 8.0. This is above SofaScore's
  // own keepers, whose clean sheets average 7.37 (ours will sit near 7.7): the user asked for it. SofaScore's breakdown
  // by saves could not be pulled (its API refused the request), so the split by workload is set by reasoning.
  // REBUILT 28 November 2026: a flat 0.20 and a floor of 7.0 rewarded a poor keeper behind a good defence for the nought
  // the defence kept. Now rateCleanXg for each goal an ordinary keeper would have expected to concede from the shots on
  // target he faced, to rateCleanXgMax of them: nothing to do reads par, five ordinary saves about what they did before.
  // ...0.40 -> 0.25 the same day with the common scale (rateFin): the saves in a clean sheet are already paid in full.
  // ...and 0.15 with the keeper's ledger (rateBigSave, below).
  rateCleanXg: 0.15, rateCleanXgMax: 2.5,
  // ...AND THE SHOT IS PRICED AGAINST AN ORDINARY KEEPER, not against him. The recorder's xg carries the
  // keeper's own skill, so the worse he was the likelier every shot he faced looked: an island side's 37,
  // facing shots the recorder rated as going in because he was in goal, was paid for each save as though
  // he had kept out a sure thing, and finished on 9 or better three times in ten while conceding six. His
  // ledger reads xgN instead (meShotP with gkRef), a keeper of gkRefSkill -- the league's 77 -- standing
  // where he stood.
  gkRefSkill: 0.80,
  // Re-derived 28 Aug 2026 after the fluidity rework's keeper-reach offset: with more reach the
  // keeper concedes less per shot, so the whole expectation table shifts down a few points.
  // Re-derived 29 Aug 2026 (goalkeeping rework). The [0.6,1) band keeps its prior figure: the
  // derive sample holds under ten shots there and the instruction above says not to trust one.
  // Re-derived 2 Oct 2026 (1,000 league matches, second brain) on the ordinary keeper's xg (xgN) and the
  // re-levelled recorder; [0.3, 0.4) is the open net, [0.4, 0.6) keeps its old figure on three shots.
  // ...and again after the set keeper's reach came down the same day (800 matches).
  // ...and once more for the sharper open-play strike (800 matches).
  // Re-derived 3 Oct 2026 (1,200 matches): the keepers had drifted 0.09 a match into credit, so a busy
  // afternoon paid for being busy again -- and once more on the widened keeper spans the same day, and
  // on the costlier defending below League One (defLowK).
  // Re-derived 7 Oct 2026 (test/ratings.mjs derive) after the keepers' set reach went to 1.5 and headers were priced
  // at what they score: keepers had been averaging 7.15 with their save/concede share at +0.23.
  // Re-derived 12 Oct 2026 (800 matches) for the goal economy rebuilt that day (keepers' reach standing, the header,
  // the shot's reads of the keeper and of a body in the way) and the penalties made the same day. [0.6, 1) has no shots
  // in the sample and is set level with the band below rather than left under it.
  // Re-derived again that afternoon (1,200 matches) for the box runs, the long shot and its penalties (shotLaneK): the
  // keepers had drifted to +0.09 a match of credit.
  // Re-derived 15 Oct 2026 for crosses met on the flight and the header made a collision, on 800 matches pooled from the
  // derive (cloud run 38748626857) and its check on fresh seeds (38749814702): shots of 0.1-0.3 went in more often,
  // headers among them, and keepers had 9% of their full matches at 6.0 or below against 6%. The derive alone put the
  // 0.3-0.4 band at 0.90 and its check found 0.79. Pooled again with the derive after defenders read a pass once
  // (38767912910, 1,200 matches in all).
  // Re-derived 16 October 2026 with the ratings rebuilt on SofaScore's (5,932 matches of every league and the national
  // sides, cloud run 38829851976), and gkExpPen with it.
  // Re-derived 22 November 2026 for the rebuilt game (2,971 matches of every league and the national sides at thirteen
  // minutes, cloud run 45021080612), with gkExpPen (0.76 -> 0.78).
  // Re-derived 23 November 2026 after the free kick, the corner and the swing were rebuilt (2,971 matches, cloud run 45084196754).
  gkExp: [[0.05, 0.07], [0.10, 0.14], [0.20, 0.23], [0.30, 0.62], [0.40, 0.84], [0.60, 0.88], [1.01, 0.89]],   // 28 Nov 2026, lab/rate2-*
  rateYellow: 0.3, rateRed: 1.5, ratePenWon: 0.4, ratePenGave: 0.72,
  // PHASE B: what only a positional engine can see. rateError is the giveaway that led to the goal
  // and rateErrWin is how long, in slices, it stays his fault. The rest are the ways a defender is
  // finally able to GAIN, which is the whole reason the position means were 0.42 apart.
  // (rateBlock is now for a big chance blocked, less by the chance it was; rateClear and rateIntercept are paid by the
  // danger alone: match.ts meDefPay, 28 November 2026.)
  // (rateKeyPass 0.08 -> 0, same day: a pass before any shot paid whatever the shot was, and the chance it made is
  // already paid by what it was worth, rateChanceBuild. The big chance made, rateBigChance, stands.)
  rateError: 0.58, rateErrWin: 32, rateBlock: 0.25, rateClear: 0.10, rateKeyPass: 0,
  // THE READER AND THE MOVE. An interception was the one defensive act that paid nothing: the passer
  // was charged and the man who stepped across the ball was paid nothing and counted nowhere, so
  // anticipation -- the channel `position` reaches the pitch through -- had no way into the rating.
  // rateBuild is what the pre-assist earns, decaying by rateBuildDecay a step further back through
  // the scoring side's unbroken run of touches; rateRecover is for the man who won the ball that
  // started it, if it was won in open play -- his first kick within recoverWin ticks of the other
  // side's last one, which a tackle or an interception-and-short-carry is and a restart never is
  // (the quickest, a throw, is taken eleven ticks after the ball died). Both are small on
  // purpose: they are how a deep midfielder finishes a 3-0 on 7.6 rather than on exactly what he
  // started with.
  rateIntercept: 0.08, rateBuild: 0.18, rateBuildDecay: 0.6, rateRecover: 0.20, recoverWin: 12,
  // THE CHANCE IS THE CONTRIBUTION, not the goal. The build walk above only ran when the move
  // scored, so a winger who manufactured two goals of expected chances on the striker's blank
  // afternoon finished on par -- his rating tracked the statline, not the football. Every
  // recorded shot now pays its own build chain in proportion to the chance's xG: the last
  // different man before the shooter earns rateChanceBuild per unit of xG, decaying a step at a
  // time exactly like the goal walk, and the goal walk itself is unchanged on top -- scoring
  // still pays like scoring.
  // ...and the man who REACHED the end of it gets the same currency: rateChanceGet per unit of
  // xG for arriving where the chance was, from the same per-match cap pool as the build credit.
  // Without it a striker's whole afternoon was the binary of conversion -- the board's forwards
  // vanished behind defenders the moment defensive actions started paying properly.
  // rateChanceCap cut 1.1 -> 0.75 with the board rebalance (27 Aug 2026): the playmaker role
  // concentrates the build chains on one man, and at 80% completion he hit the old cap most
  // afternoons -- the cap is what keeps a hub's season from towering over every striker's.
  // The cap is the hub's board rating: he saturates it nearly every match, so whatever it is
  // set to lands on his season as a flat bonus the rest of his position never collects. 1.1
  // built a board of nine midfielders; 0.30 is what keeps the credit real without deciding the
  // whole table by itself.
  // ...AND THE CAP IS OFF (28 November 2026, the rebuild at rateSave). At 0.25 more than half of all forwards' full
  // matches reached it (55%, and 24% of midfielders'), so it was a flat bonus for playing up front and said nothing of
  // which forward got on the end of more. 0.35 -> 0.12 a goal of chances each, to rateChanceCap 1.0, which nobody meets.
  rateChanceBuild: 0.12, rateChanceGet: 0.12, rateChanceCap: 1.0,
  // ...and STOPPING the chance is worth what the chance was. A flat tackle rate said cutting out
  // a square ball on halfway and an interception on the six-yard line were the same act. Every
  // defensive action -- tackle, interception, block, clearance -- now scales with the danger of
  // the spot it happened on: base pay in safe space, up to (1 + rateDefDanger) of it at the
  // goalmouth. 1.5 handed the top of the season board to full-minute defenders (16 of the top
  // 25, four of them on 0g 0a), and 0.7 with the base rates below still paid ACCUMULATION: a
  // centre-half with no goal, one assist and four chances created all season rated 7.3 purely on
  // volume, alongside one who had genuinely played well. So the danger premium goes UP and the
  // base rates come DOWN by about a third together -- the mean is unchanged and the same
  // afternoon's worth of routine work pays less, while the block on the line and the interception
  // in the six-yard box pay more. The standout defender separates from his own back four, which
  // is the whole point of rating a defender at all.
  // ...and on 28 November 2026 the base went altogether: the danger is all a defensive act pays (match.ts meDefPay).
  // PHASE D: THE ROUTINE. Everything above is a moment -- a goal, a card, an error -- and a match
  // is mostly not moments. A full-back who played ninety composed minutes and a midfielder who
  // completed eighty passes both finished on exactly 6.50, because nothing either of them did all
  // afternoon was on the list. Measured over a full season, every rated player in the division fell
  // between 6.29 and 7.08: a 0.79 band standing in for the difference between the best footballer
  // in the league and the worst.
  // These are the contributions that happen dozens of times a match. They are what makes two men
  // who neither scored nor conceded rate differently, which is the whole job.
  //
  // THE SHAPE IS DELIBERATELY ASYMMETRIC, because the real distribution is: the mode sits just
  // ABOVE the 6.5 start, the left tail is thin, and the right tail is long and reaches 10. So the
  // routine positives are small and frequent, the routine punishments are smaller still, and only
  // goals, saves, errors and dismissals reach far from par.
  // (The pass's own pay, 0.014 completed and its ground and 0.054 off a failed one, went on 28 November 2026 for
  // ratePassX above: it paid the man who saw most of the ball for seeing it.)
  ratePassProgCap: 26,
  // A pass is PROGRESSIVE by the Wyscout rule: the gain toward the opponent's goal that counts
  // shrinks as play moves higher, so a defender lumping it forward from all that free grass does
  // not out-count a midfielder threading it in traffic. Both ends in own half: 28 m. Crossing
  // halves: 14 m. Both in the opponent's half: 9 m. Measured at a flat 10 m, DEF still topped the
  // table (2.4/match vs MID 1.5); tiered, the table belongs to the men who play forward.
  progOwn: 28, progCross: 14, progOpp: 9,
  // (A duel won 0.085, lost 0.07, a dribble 0.13, a man beaten 0.10 and any header 0.20 went on 28 November 2026 for
  // rateDuelX, rateDribX and rateAirX above.)
  rateShotOn: 0.05, rateShotOff: 0.018,
  // A chance is big when the model says roughly a third of them go in. Creating one is worth more
  // than the key pass it already scores; spurning one is a real cost, and it is charged whether the
  // keeper saved it or it went wide, exactly as it is in the systems this is modelled on.
  bigChanceXg: 0.30, rateBigChance: 0.20, rateBigMiss: 0.40, rateBigMissCap: 1.7,
  // The moments that were missing. A penalty saved and a tackle made with nobody behind you are two
  // of the biggest single things a keeper or a defender can do in a match, and neither existed.
  ratePenSave: 0.85, ratePenMiss: 1.00, rateLastMan: 0.22, tkLastManR: 34,
  // PHASE C. rateFullFrac is the share of a match a man has to play before his rating is taken at
  // face value; below it he is pulled back toward par (see rateFin).
  rateFullFrac: 0.667,
  // The ceiling on the per-ninety projection above. 1/rateFullFrac, so a man who plays the
  // qualifying share reaches his full rate and anything shorter is damped by the shrink.
  rateProjMax: 1.5,
  // THE FINISH: one scale for every position. A rating is how far a man's afternoon sat from an
  // ordinary afternoon IN HIS OWN POSITION, read on one SofaScore-shaped curve, so a keeper, a
  // centre-half and a striker who each had the best game of their week land on the same number.
  // It replaced a par and a swing set per position to shape the season board (forwards widest,
  // keepers wide, midfielders narrow), which was a positional bias by design: keepers held 13% of
  // the full matches but 20% of the top 1% and 31% of the bottom 5%, at a mean 0.13 above the rest.
  // Every man starts on 6.5, as SofaScore's do. `mid` is his position's ordinary afternoon (raw, per
  // ninety) and maps to ratePar; the swing above it is scaled by `up`, below it by `dn`, and past
  // rateKnee it bends with slope `tail`, later or sooner by rateBend. Each is set so that every
  // position puts the same share of its full matches at 8.0 or better, at 9.0 or better and at 6.0
  // or worse, on SofaScore's shape: a full-match mean of 6.85, 6% at 8.0+, 0.7% at 9.0+, 6% at 6.0
  // or below -- and rateBend so that a 10.0 comes about once in three thousand performances, as
  // SofaScore's does.
  // Measured, not chosen: `node test/ratings.mjs derive` fits the sixteen in rateFin from the raw
  // ratings and prints them. Re-derive whenever a rating delta, or the football, moves. rateBend is
  // set by hand -- the tens are too rare to fit it on -- and the harness reports how many there are.
  // ratePar 6.85 -> 6.95 (16 October 2026): SofaScore's full ninety now averages 6.95, with 7.7% at 8.0 or better, 1.41% at
  // 9.0 or better and 6.8% at 6.0 or worse (it was 6.85 / 6% / 0.7% / 6% on the old algorithm).
  ratePar: 6.95, rateKnee: 8.0, rateBend: 4.0,
  // Re-derived 12 Oct 2026 (800 matches) with gkExp above, and again that afternoon (1,200 matches) with it.
  // Re-derived 15 Oct 2026 (400 matches, cloud run 38748626857) with gkExp, for crosses met on the flight and the header
  // made a collision: forwards had drifted to a 7.06 mean with 12% of full matches at 8.0+ (6.99 before either change).
  // ...and again the same day (400 matches, 38767912910) once defenders read a pass once (match.ts, seenD).
  // ...and the outfield again that evening (400 matches, 38790625332) once the man a ground pass is played to met it on
  // the law he moves by (match.ts, the passers rework): forwards had fallen to a 6.76 mean with 2.8% of full matches at
  // 8.0+. Keepers held every par as shipped and keep theirs, with gkExp: neither the shot nor the keeper moved.
  // Rebuilt 16 October 2026 on SofaScore's 2025/26 shape (6.95, 7.7% / 1.41% / 6.8%) with the event weights above, the
  // result, the cameo set against an ordinary spell of its own length, and gkExp; fitted on 5,932 matches of every league
  // and the national sides (cloud run 38829851976). Every position now has that shape: they had drifted to keepers 6.79
  // and forwards 7.08 with 11.6% of forwards' full matches at 8.0 or better.
  rateFin: {
    // Rebuilt 22 November 2026 with the event weights (see rateThru): the finish fitted on 2,971 matches of every league
    // and the national sides on the rebuilt engine (cloud run 45021080612). Before it a full match read 6.67 for a
    // defender and 7.01 for a forward; with it every position has the same shape (6.95, 7.7% at 8.0 or better, 1.4% at
    // 9.0, 6.8% at 6.0 or under) and its own share of the best one in a hundred. The keeper's line includes his clean sheet.
    // Refitted the same day on the seventeen-minute match with the mistakes in (2,971 matches, cloud run 45036587586):
    // a longer match is more events a man, and unrefitted a full match read 7.09 with 11.8% at 8.0 or better.
    // Refitted again the same day (2,971 matches, cloud run 45059651165) on the eighteen-minute match with the look: a
    // quarter fewer passes a match, and a caught shot staying caught. 2.84 goals a match on these.
    // Refitted 23 November 2026 (2,971 matches, cloud run 45084196754) after the free kick, the corner and the swing
    // were rebuilt: more headed and set-piece goals, and unrefitted a keeper's full match was at 6.0 or under 8.8% of
    // the time against 6.8%. 2.85 goals a match in League One on these.
    // ONE SCALE FOR EVERYBODY (28 November 2026, the rebuild at rateSave: the user's "decisive games"). Every position
    // had its own up, dn and tail, fitted so each put the same share of its matches at 8, at 9 and at 6: a defender's
    // best afternoon of the year read as a hat-trick whatever it was made of. The swing and the bend are now the same
    // for all four, so how far a rating travels is what the man did, in the one currency the weights are in; only `mid`
    // is still his position's, so an ordinary afternoon is par wherever he plays. Fitted on all the full matches together
    // to SofaScore's shape (test/ratings.mjs derive): 2,383 matches, every league and League One and Two (cloud runs on
    // lab/rate8-mix and lab/rate8-nl, with the keeper's ledger). On them 7.7% of full matches are at 8.0 or better, 1.4%
    // at 9.0 and 6.8% at 6.0 or under, as SofaScore's are; by position 8.0 or better is a forward's 12.8%, a midfielder's
    // 8.5%, a keeper's 6.0% and a defender's 5.1%, and 6.0 or under 9.5%, 6.3%, 2.2% and 7.5%. A win reads 7.22, a
    // draw 6.93 and a defeat 6.69 with nothing paid for the result (SofaScore's 7.23, 6.97, 6.62); one goal 7.93, two
    // 8.98, three 9.64.
    // GK's mid refitted the same evening on the seasons played on the final engine (lab/rate9-season, 2,275 full matches):
    // 0.173 had keepers at 7.07, 0.12 over every other position. At 0.321, with rateGkDamp 0, they read 6.95; 16.9% at
    // 6.5 or under (a defender's 19.8%) and 2.6% at 6.0 or under, the fewest of any position.
    GK:  { mid: 0.321, up: 1.133, dn: 1.060, tail: 1.156 },
    DEF: { mid: 0.348, up: 1.133, dn: 1.060, tail: 1.156 },
    MID: { mid: 0.368, up: 1.133, dn: 1.060, tail: 1.156 },
    FWD: { mid: 0.597, up: 1.133, dn: 1.060, tail: 1.156 },
  },

  kickLock: 3,
  // How much a fast ball shrinks an outfielder's reach. A struck shot is not controllable at arm's
  // length -- at a flat 1.7 m a twenty-metre shot swept a 68 square-metre corridor and somebody in
  // the crowd absorbed six of every ten before they reached the goal.
  fastDodge: 0.62, fastDodgeV0: 12, fastDodgeV1: 26,
  // THE AIR. headBase..headBase+headSpan is how high a man can get to the ball, by strength -- there
  // is no height attribute and strength already means "how big is he". Everything above his own
  // ceiling passes over him, which is what a flat 1.6 m used to do to all twenty-two at once.
  headBase: 1.80, headSpan: 0.80,
  // Above headMinZ he is heading it rather than touching it: reach stops being a boot's span and
  // becomes how well he gets up, scaled headLo..1 by strength. That IS the aerial duel.
  // Swept over headMinZ 1.25/1.50/1.70/1.90: headers a match come out at 30 / 22 / 15 / 11 and pass
  // completion is FLAT at 75-77% across all of them. A 68% reading that looked like headers knocking
  // ordinary passes clear was regress at six matches, not an effect. 1.50 is chest-high: below it he
  // controls it, above it he heads it.
  headMinZ: 1.50, headReach: 0.62, headLo: 0.55,
  // The drop-wait veto (zNext, in the aerial gate) is waived when an opponent stands inside this:
  // letting it fall to your feet in a crowd is how you get robbed, so a marked man attacks it
  // with his head -- which is most of the box at a corner.
  headDuelR: 1.6,      // was 2.4, which nine balls in ten had a man inside (22 Nov 2026: see the header gate, match.ts)
  // The header to a team-mate (match.ts meHeadPass): how near and how far he can find one, how free the man has to be
  // where it reaches him, how far up the pitch out of his own third, and the error on it in degrees for the worst header.
  headPassMin: 4, headPassMax: 18, headPassFree: 2.0, headPassRelief: 5, headPassNoise: 14,
  // A relief header is a clearance and travels like one: its loft. The old knock (vz 0.9) carried six to ten metres
  // against an 18 m aim -- a fifty-fifty on the edge of his own box. How hard it goes is the header's law (headE).
  headClearVz: 3.5,
  // THE AERIAL DUEL (match.ts, THE DUEL): an opponent inside airR of a man about to head a ball delivered to him
  // wins it with airDef, plus airStr of their strength gap over 99, plus or minus airGoalSide for being goal-side
  // of him or not, less airDist for every metre past 0.8 m he is from him. At 2.0 / 0.45 crosses into a deep block
  // still found their man 31% of the time; at 2.6 / 0.55, 26% (80 matches, 6 Oct 2026; real football ~20-25%).
  // THE GOAL MIX (user, 22 November 2026: "the vast majority of goals are coming from a bunch of quick passes, low cross
  // into box, tap-in. Almost never seeing any long shots/goals, headed goals, etc. Not even penalties"; asked what mix:
  // real football's). Measured on the cloud, 1,200 fixtures a side in League One and among the twelve best national
  // sides, each setting as an arm on the same fixtures (test/specs/mix.mjs): one goal in twenty was headed, one in
  // twenty a penalty, more than one in four a first-time finish from inside eleven metres.
  //   Headers: a cross is valued at crossHeadK 2.6 of the foot shot from where it lands (1.0) and the man attacking it
  //   wins more of the duels (airDef 0.55 -> 0.38), heads at goal from 14.5 m (headShotR 12), and the cross itself is
  //   led in front of goal (MT.crossLead and the rest). 0.16 headed goals a match became 0.33 in League One, one in
  //   eight. Not the real one in six: half of real headed goals come from corners and free kicks, and a match here has
  //   two corners, not ten, each costing thirty-five seconds of it.
  //   Penalties: handP 0.016 -> 0.022, MT.boxTackleFoul 0.3 -> 0.45, MT.boxContactFoul 0.2 -> 0.32: one goal in ten.
  //   The tap-in: boxCutK (above). 1.5 measured 0.66 a match, 2.0 measured 0.54; 1.75 is between.
  airR: 2.6, airDef: 0.38, airStr: 1.0, airGoalSide: 0.10, airDist: 0.15,
  // What a header DOES. Inside headShotR of the goal he is attacking he heads it at goal, headAim of the way to the
  // post; anywhere else he heads it away from his own.
  // HOW HARD IS A COLLISION (ball.ts meHeadV; user, 15 October 2026: "Make header velocity dependent on two things.
  // Momentum of the player going into it, and momentum of the ball"). Every header left the head at a flat headV 15 m/s
  // scaled by strength, whatever was coming at it: one off a driven cross was no harder than one off a lob, a header
  // met a 15 m/s cross at 13.6 m/s, and keepers saved three in four of the ones on target against the Premier League's
  // two in three (cloud run 38712328164). Now the forehead goes through the ball at the man's run plus a nod of headSnap
  // (by strength, headLo..1), and the ball comes off it headE of its approach and the rest of its own pace. Set so a
  // header of a ball at rest leaves at 6.4 m/s standing and about 8 at a run, which is what Becker et al. measured
  // (2021: amateurs heading a pendulum ball, 6.4 standing, 8.3 running): (1 + 0.5) x 5 x 0.85 = 6.4. A knock-down is
  // nodded at headKnock of that, into an area rather than through it. Set by that study, not measured here; the old
  // pace of the knock-down and the flick was worth 0.19 goals a match between headV 12 and 15 (12 October 2026).
  // headSnap 5 -> 7.5 (22 November 2026, the user: headers "slow as fuck and never pose a threat"): off the head at goal
  // a median 14.1 m/s traced, half a struck shot's pace. The nod is now a real attack of the ball.
  headShotR: 14.5, headAim: 0.8, headE: 0.5, headSnap: 7.5, headKnock: 0.5,
  // How far a header travels. Inside clearDepth of his own goal it is a clearance, aimed away;
  // beyond it, a knock-down aimed at the best man he can reach within headOut * 1.4.
  headOut: 18,
  // A ball slower than this, arriving barely above headMinZ, is one a footballer kills rather than
  // heads. Diagnostic only until the header gate reads it.
  headSlowV: 7, headSlowLift: 0.45,
  // How high the ball must STILL be one slice from now for heading it to be the only thing on.
  // Zero is not a no-op: it excludes the ball that will already be on the floor by the time he would
  // have headed it, which is 40% of the population. Swept 0 / 0.2 / 0.4 / 0.6 -> headers 12.3 / 10.4
  // / 8.7 / 6.6 a match against a 12-15 target, and knock-downs retained by the heading side
  // 41.1% / 49.5% / 56.2% / 41.8% against a real 35-50%. Zero is the only cell with both in band.
  // THE DROP-WAIT VETO, RE-ARMED. At 0 the test `zNext > headHoldZ` was true for any ball still
  // off the grass next slice, so the veto it guards never fired and every ball above head height
  // was headed -- including the 73% measured as reaching ordinary touch range a quarter-second
  // later. A ball that will still be above this when he next touches it is genuinely a header;
  // one dropping below it is a ball to take down. The duel arm still overrides in a crowd, which
  // is what keeps corners headed.
  headHoldZ: 1.15,
  // ...but a man throwing himself in front of a SHOT is not trying to trap it, he is trying to be in
  // the way, and he does not need a controlling touch to do it. Shrinking his reach to 0.7 m on a
  // struck ball meant nothing was ever blocked: about a third of real shots never reach the keeper,
  // and here they all did.
  // Swept against the share of shots blocked: 1.55 gave 39%, 1.25 gives 28%, 1.05 gives 21%. Real
  // football blocks about 25-30%. At 1.55 a defender swept a 3.1 m corridor -- five times his own
  // body -- so almost nothing got through a crowded box and the shot count was inflated with efforts
  // that were never going to arrive.
  // The man on the ball is a PLAYER, not a state machine. He steers like everyone else; having the
  // ball costs him top speed and nothing else. Before this he was excluded from the movement system
  // and could only shuffle 0.14 m per slice -- measured, 84% of all ball-possession time was
  // somebody walking at 0.56 m/s, which is the "slow nudging" that made the match unwatchable.
  // ...0.72 SINCE THE TOUCH WORKS. At 0.86 the old dribble's trips over its own ball kept the real pace
  // down around 5.2 m/s; once the ball stayed with him he ran at the whole 0.86 -- 6.5 m/s at the
  // median, outrunning the man pressing him, and tackles halved while shots came under less pressure.
  // TRIED AND DROPPED (7 Oct 2026, 240 matches a style each): carrying at 0.88 with nobody inside 12 m. For every
  // carrier, Gegenpressing fell from +0.34 to +0.09 xG a match against the field, but every side running at the space
  // in front of a deep block got faster too (Park the Bus -0.21 -> -0.33, La Nuestra -0.03 -> +0.24). On breaks only,
  // it did nothing for the deep blocks and Gegenpressing went back to +0.33.
  carrySpeed: 0.72, carryLook: 6,
  // Running onto one. strideT is how many touches the momentum survives, strideVTol how far the
  // ball's pace may miss his before he has to check, strideMinV the speed below which he is not
  // running onto anything, and strideTouch what the worst technician in the game still gets.
  strideT: 3, strideVTol: 7, strideMinV: 2.2, strideTouch: 0.55,
  // He commits to a direction and runs with it for about a second before looking up again, and
  // turning costs him. Re-solving an eight-way argmax every quarter-second in a steep value field is
  // what made him shuffle: measured, the steering reversed by more than 90 degrees on 13% of the
  // slices a man had the ball, which on screen is a player dribbling back and forth in the box.
  carryCommit: 4, carryVal: 3.2, carryAvoid: 0.075, carryTurn: 0.012,
  // THE DRIVE AT AN OPEN GOAL, per metre of ground gained on the goal mouth, paid only while the
  // carrier has a clear run (the runAtGoal corridor in meShape). Sized off the terms it has to
  // beat: the goalward step at carryLook = 6 is worth about 0.083 of carryVal from twenty metres
  // and the keeper standing in the lane costs up to 0.075 of carryAvoid -- the pair that cancelled
  // and left a through man steering around the goal. 0.03/m is 0.18 per step: the drive wins
  // against a keeper, and an outfield body back in the corridor (which drops the gate) frees the
  // search to swerve as before.
  carryGoalW: 0.03,
  // How fast he can change the line he is taking the ball ALONG, in radians per slice, and how much
  // running hard takes off that. A footballer rearranges his feet to keep the ball in front of him:
  // he cannot knock it across his own body at a sprint. The touch angle used to snap straight to a
  // freshly picked direction while his momentum carried him the old way, and the ball was left
  // behind him -- he was dribbling backwards.
  dribTurn: 0.60, dribTurnV: 0.42,
  // How far across his own line he can PUT the ball, in degrees, and the pace at which he is squeezed
  // down to the tight figure. Nobody knocks the ball thirty degrees across himself at a sprint --
  // traced, his intended line and the way he was actually running sat 33-40 degrees apart for as
  // long as he had it, and the ball went with the line while he went with his body.
  touchOffWide: 180, touchOffTight: 30, touchOffV: 6,
  // What running it over each line costs him, against a carry worth up to 0.83. Seen from outSee
  // metres out, so he drifts away from a line rather than swerving at the last moment.
  outSee: 9, outThrow: 0.06, outGoalkick: 0.12, outCorner: 0.45,
  // ...and what a direction that is simply OFF the pitch costs. Large enough that no carry value
  // can outbid it, so the search always resolves onto the grass instead of returning nothing.
  outHard: 4,
  // How far along his own dribble line he is held to the pitch, and how far inside the line the
  // clamped aim point sits. dribEdge is roughly the ball's roll over one commit window.
  // Swept over 0 / 3 / 4.5 / 6 / 8. Carried-out balls fall 5.6 -> 4.3 by 6 m and only to 3.8 by 8,
  // and 6 is where the regression turns over: it takes pass completion 74% -> 79% and block depth
  // under siege 15.2 -> 18.8 m, both into range, where 3 leaves both short.
  dribEdge: 6, dribEdgeM: 1.0,
  // ...AND HIS LEGS SEE IT TOO (match.ts meMove; user, 15 October 2026: "players running out of bounds with the ball
  // fully in their control. Realistically, even bad players would have more control of it"). Turning the heading was
  // never the whole of it: traced over four Arminia-Viridia matches, 17 of 122 balls out came off a man who still had
  // it, the ball half a metre in front of him, his heading already turned off the line in 14 of them and his body still
  // going at it at 4-6 m/s -- at seven he needs over two metres to stop -- and the ball under his feet is put in front of
  // him along his run (ball.ts hitBodies), so he carried it over himself. The man on the ball now slows for a line he
  // is running at as a footballer does: no quicker toward it than its distance less lineStop, over lineT s -- the goal
  // mouth he is attacking excepted. His legs shed 42% of the difference a slice (meMove), so a braking curve set to stop
  // him at 1.4 m let a man arriving at seven still put it out (traced: 17 -> 5); worked through that law, this one stops
  // him 0.8 m inside from 8 m/s and 1.2 m from 3. Set by reasoning, not measured.
  lineStop: 1.4, lineT: 1.0,
  // Below this much of "the ball is the way I am facing" he has overrun it, and recovering it is the
  // whole of his next action. -0.2 is about a hundred degrees off his line.
  dribBehind: -0.2,
  // You cannot be offside with the ball at your feet. The dribble search applied the offside line to
  // the CARRIER, so on 23% of on-ball slices every forward direction was illegal and a man with
  // twenty metres of grass in front of him could only go sideways or backwards.
  carrierOffside: false,
  // A touch budget rather than a mandatory stop. He may play it on any slice; a first-time ball is
  // harder to strike, and being closed down makes him release SOONER, not later. The old rule had a
  // pressed player dwelling 6 slices against a free player's 4 -- exactly backwards.
  // pressActNow: how fast the act-now bar FALLS with pressure. The bar said "only play early if
  // the option is genuinely good" -- and under press every option is degraded, so the harder a man
  // was pressed the longer he stood there holding it, which handed the press its duel. Measured in
  // the verticaltiki-catenaccio cell: 52 possession-wins a match in the pressed side's own half,
  // all ground duels and loose balls off the carrier, feeding 69% of the presser's goals inside ten
  // seconds. A pressed man plays the least-bad ball NOW; the inaccuracy of doing so is already
  // priced by the pass noise and risk terms, which is what makes this a release change and not a
  // buff. At press 1.8 the bar is gone entirely.
  holdBase: 5, holdPress: 1.4, actNow: 0.10, pressActNow: 0.55,
  // A keeper with the ball IN HIS HANDS surveys before he distributes -- nobody may take it off
  // him, so his budget gets gkHoldT extra slices and the press term is ignored while held. He was
  // on the outfielder's five-slice budget, which is the instant punt and the bad kick after it.
  gkHoldT: 10,
  // THE PATIENCE TERM. What an unpressed shooter pays for striking a chance that is still
  // maturing: (spAhead - sp) * shotWaitW, faded by pressure at shotWaitPress. On a free
  // breakaway at twenty metres the charge is comparable to the shot's whole score, so he
  // carries in; with a defender arriving it fades and he takes what he has.
  shotWaitW: 0.5, shotWaitPress: 1.2,
  // Inside this range the sight bonus is unconditional -- the chance is already made and
  // finishing is right; beyond it the bonus is scaled by (sp/spAhead)^2, so a man who can carry
  // into a much better chance loses his urge to hit it from range. See appetite in decide.ts.
  sightHoldD: 11,
  // The keeper filling the goal at point blank (decide.ts meKeeperFill, the shot a man can take now): the share of the
  // mouth he covers standing comes off the chance at gkFillK, in full within gkFillNear m of him and nothing past gkFillD m.
  gkFillK: 1, gkFillNear: 3, gkFillD: 8,
  // How much of the better chance a few strides on (spAhead, mind/decide.ts) a packed goal takes away: at 1 a goal shut
  // by their whole block leaves him nothing ahead, at 0 the stride ahead is priced as though nobody stood in it.
  // 0 -> 1 (12 October 2026): shots from outside the area 12.6% -> 19% of all (real 32-38%; the rest of that gap is how
  // easily a carry still gets into the box), goals and the balance of the styles unchanged.
  aheadShut: 1,
  // SPEED OF THOUGHT IS A RATING. The touch budget was flat: a 92 looked up on exactly the
  // schedule a 58 did, so elite football had the same standing-on-the-ball cadence as a second
  // division. Slices shaved off (or added to) the budget per unit of meMind, centred near the
  // check leagues' mean so the league-wide tempo barely moves while the top of it visibly plays
  // quicker and the bottom dwells longer.
  holdMind: 2.4,
  // How much a spot being OWNED is worth, on top of where it is. 0 reproduces the engine that
  // had no idea where the opponent's shape was. Kept a dial rather than a rewrite because this
  // is the value surface every calibrated number in the file sits on.
  // 0 -- MEASURED AND REJECTED, kept as a dial so nobody has to run this again. Wiring meCtrl
  // into the value surface was meant to create matchup structure: in isolation it plainly
  // works, the direct-vs-high-line gap going +0.054 to +0.291 to +0.561 across 0/0.40/0.60.
  // In the round it does nothing. Five archetypes, fifteen cells, measured at 0, 0.20 and
  // 0.50: real interaction came out 0.000 every time, with the residual spread BELOW the
  // measurement noise in all three. It rebalances the ladder -- Counter +0.245 to +0.153, and
  // width finally beats a block -- but it buys no matchup, and it costs half a goal a match
  // that has to be bought back through xgK, which is not the clean conversion dial it looks.
  // The likely reason a meta does not appear is not spatial blindness at all: brain.ts
  // re-solves the whole shape every tick, so no side is ever COMMITTED to anything long enough
  // to be exploited. That would be inertia, and it is a far deeper change than a weight.
  valCtrlW: 0,
  // TEMPO, on two channels so neither end is a flat tax -- the mistake dribbling: -1 made, where a
  // shortened budget met a dwell charge measured from natBase and so bought nothing at all.
  // Quick: less time on the ball AND a firmer pass that arrives before the lane shuts.
  // Slow:  more time to find the right ball AND a softer, safer weight into feet -- paid for by
  // press rising while he dwells and dwellDrop compounding, which is where a slow side's cost has
  // always come from. Both values pending the +/-1 measurement; nothing stamps tempo yet.
  // tempoNoise stays 0: the aim cone was the first idea and stamina is the better one. Kept as a
  // hook in case quick tempo still needs an immediate cost on top of the deferred one.
  // tempoDrain 0.30, calibrated so tempo is a CHOICE and not a default. At 0 Much Quicker was worth
  // +0.292 xG for nothing; at 0.22 the extremes were neutral but +1 still read +0.198, which is the
  // reason to test every rung rather than the ends. At 0.30 all four sit within a quarter of a
  // standard error of zero: -0.019, -0.013, -0.024, -0.024.
  // Slow is untouched at every setting -- the Math.max(0, ...) clamp means negative tempo never
  // reaches the drain term, so its neutrality is structural rather than tuned.
  // End-of-match stamina runs 83 / 75 / 68 / 60 across the drain sweep: smooth, so this is a price
  // paid across ninety minutes, not a collapse after the hour.
  tempoHold: 0.8, tempoPace: 0.10, tempoNoise: 0, tempoDrain: 0.30,
  // Per notch of pressingLOE, the drain surcharge while DEFENDING -- see the phase-scoping note at
  // the drain line. 0.30 against the old always-on 0.18: a side that defends half the match pays
  // about what it always did, and one made to defend sixty per cent pays more precisely because
  // the opponent is making it. The counterweight a possession game never had.
  // 0.30 -> 0.80 (7 Oct 2026) with the rebuilt styles: at 0.30 a side pressing from the front finished only ten
  // stamina points down on a Balanced one and Gegenpressing beat every other style. At 0.80 it ends about 26 down,
  // fades in the last half hour, and its edge over Balanced falls from +0.42 to +0.26 xG a match (1.5 took it to
  // +0.07, but with men finishing 45 points down, spent rather than tired).
  // 0.80 -> 1.20 (7 Oct 2026, against an even mix of all fourteen styles, 240 fixtures an arm): Gegenpressing -0.20
  // xG a match, Juego de Posicion -0.10, Kick and Rush level; a side pressing from the front ends about 37 stamina
  // points below a Balanced one.
  pressDrain: 1.20,
  // The press fades with the legs (11 Oct 2026): the surcharge scales from full at 100 stamina to nothing at pressLegs,
  // and a man under pressLegsRun no longer sprints to press on the instruction alone. At 1.20 paid in full a pressing
  // side stood near 65 at half time and 34-46 at full time, and made about 60% of its changes before the hour.
  pressLegs: 40, pressLegsRun: 60,
  // TRIED AND DROPPED (7 Oct 2026): the same surcharge for the counter-press (possLost +1) at 0.8. The counter-press
  // adds xG to every style it is tried on, Park the Bus included (+0.24, and it CONCEDES less), so it looked like the
  // free lunch to price -- but priced in legs the fourteen styles came out exactly as spread as before (0.62 xG a
  // match from top to bottom, against 0.63). What it lacks is a cost in the match: a press that is played through
  // leaves nobody exposed.
  // What every extra slice on the ball past that budget costs his chance of keeping it. Geometric,
  // so a man with genuinely nothing on can drive on for another second or two and a man dwelling in
  // his own box runs out of reasons to.
  // Swept: at 0.80 the longest anyone kept the ball was 2.8 s and the match went dead; with no tax
  // at all one man once held it for 18.5 s. At 0.97 he averages 1.2 s on it, 5% of possessions run
  // past 3.3 s, and the longest carry in sixteen matches was 8.8 s -- which is a mazy dribble.
  // THE TAX ON KEEPING IT, and the one lever that makes a carrier take the grass in front of him.
  // Measured, he releases after a median 1.00 s and 91.4% of releases are FORCED by the touch budget
  // expiring -- but raising the budget (holdBase) lengthens his spells while DEGRADING how much of
  // the ground he covers is toward goal, in every cell swept. Easing the dwell tax is the only cell
  // that improves it. 0.97 -> 0.99 -> 1.00: path per spell 5.9 / 6.5 / 7.1 m, of which toward goal
  // 21.1% / 23.2% / 26.2%, spells gaining 20 m or more 2.4 / 3.0 / 4.3 a side, and the population the
  // complaint is actually about -- a man in the opponents' half with a clear twelve-metre wedge ahead
  // who is not moving at goal -- 31.0% / 29.2% / 26.3% of such slices. Removing it entirely reads
  // best there and costs the regression (10/21 against 12), and it would also hand Run At Defence
  // back the free lunch this constant exists to charge for. 0.99 keeps both.
  // WHAT HOLDING ON COSTS. At 0.99 four extra ticks on the ball cost four per cent of retention,
  // which is nothing -- so Run At Defence bought territory for free and the axis was a gradient
  // rather than a tactic: swept at 300 blocked fixtures a cell it read -0.072 / -0.019 / +0.091 xGD,
  // the two ends 3.7 standard errors apart.
  // The thumb on the carry score was not the cause -- zeroing carryInstrW left the gradient WIDER --
  // because the territory comes from dribHold extending the touch budget, and a longer budget was
  // free. This is the price of using it. Swept 0.99 / 0.96 / 0.92 / 0.88 on the isolated axis:
  //   gradient  0.226 / 0.279 / 0.066 / 0.097     fieldX span  5.4 / 4.2 / 3.0 / 3.0 m
  // 0.92 is where it stops being a gradient (0.066 against a standard error of 0.038) while three
  // metres of territory and a dozen passes still separate the ends.
  // AND IT IS NOT SHIPPABLE, because it charges EVERY side that dwells rather than the instructed
  // one. At 0.92 the isolated axis is healthy and the whole game is not: the blocked table went to
  // a spread of 0.523 with GOALS A MATCH AT 2.21, down from 2.77, with shots falling across every
  // style (5.4-10.9 against 7-11) and carries from about 600 to 510. A fifth of the scoring, to
  // convert one axis. Left at 0.99.
  // The lever is real and the diagnosis stands -- dribHold buys territory for free and this is what
  // it should cost -- so the fix has to charge the dwell of a side that ASKED to run at people,
  // rather than everybody's. That means the penalty belongs on the instruction rather than on the
  // global constant.
  // TRIED, AND IT FAILS THE SAME WAY. dwellDrib steepened this drop by max(0, dribbling), so only
  // the side that bought the extra slices paid for them and the neutral game was untouched by
  // construction. Swept on the isolated axis, 90 blocked fixtures a cell:
  //   dwellDrib     0        0.03      0.06      0.09      (span se ~0.085)
  //   xGD span   +0.156    +0.176    -0.137    -0.104
  //   fieldX +1    41.6      38.1      35.7      34.8      (neutral ~38.5)
  //   passes +1      88        98       105       109      (neutral ~103)
  // The territory dies before the edge does. At 0.03 the whole 3.5 m Run At Defence gains is already
  // gone and the span has not moved; at 0.06 the span has flipped but so has the identity -- a side
  // told to run at people now plays DEEPER than a neutral one and passes MORE. Territory parity is
  // near 0.028 and the span crosses zero near 0.047, so no setting buys the trade.
  // WHY ALL THREE ATTEMPTS FAIL: `drb` in decide.ts is a SCORE, never a roll. The carry handler in
  // match.ts returns without reading it, and the only thing that takes the ball off a carrier is
  // meTackle. So charging this number cannot make carrying cost possession, only make him stop
  // choosing it -- carryInstrW, the global dwellDrop and the targeted dwellDrib all removed the
  // option rather than pricing it.
  // THE AXIS IS FLAT NOW, AND NOT BECAUSE OF ANY OF THIS. Re-measured at 180 blocked fixtures a cell
  // after the positioning fix (devRestore, in meShape) landed, it reads -0.018 / -0.009 / +0.028
  // against a standard error of 0.042: a span of 0.046, inside one se end to end, where it was
  // -0.072 / -0.019 / +0.091 at 3.7 se. Delivering the instruction faithfully to the pitch removed
  // the free lunch that four attempts at pricing it could not.
  // The outcome-side lever WAS then tried, since it was the one thing left: a sixth term in
  // meTackle's `angle`, scaling with slices past the touch budget, so a man who has been running
  // with it is easier to dispossess. It reads mp.hold rather than the instruction, so it prices the
  // behaviour and not the stamp, and it is the right shape. It is also strictly harmful here --
  // against the tkwDwell = 0 control on the same seeds it reopened the gradient to 0.261 at six
  // standard errors, pointing the WRONG WAY, with Run At Defence conceding 1.09 against the
  // control's 1.41. Reverted whole; match.ts is untouched.
  // The lesson for the next person: measure whether the defect still exists before fixing it. This
  // one had already been fixed somewhere else.
  dwellDrop: 0.99,
  // Build-up: what a safe ball is worth when nothing forward is on. Higher means more recycling
  // between attacks, which is what real possessions are made of.
  // ZEROED, 25 Aug 2026, the settled-creation surgery's one real mover. The term paid BACKWARD
  // passes extra precisely when the defence was set (times `shut`), which made recycling against
  // a block a standing bribe: 68% of a possession side's settled spells died before the middle
  // third, tikitaka created 0.18 settled xG a match against a deep block, and every patient style
  // starved. Its original job -- stopping suicidal forward forcing -- is done by the risk model
  // now (the pass-belief logistic prices what a forward ball actually costs). Measured at 0:
  // settled xG 0.18 to 0.52, final-third spells 1.5 to 2.1, tikitaka-vs-verticaltiki -1.30 to
  // -0.94, goals level; completion pays about three points because sides finally attempt the
  // forward ball, and the belief refit absorbs the honesty.
  keepBuild: 0.000,
  // What you GIVE UP by playing it. A pass was scored purely on where the ball ENDS UP, so turning
  // away from a shooting position cost precisely nothing -- which is the only reason a man through on
  // goal could ever be found passing backwards. Handing back a good position is a real price and it
  // belongs in the score. Deep in your own half, where every spot is worth about the same, this is
  // near zero and a defender can still recycle freely; it only bites where position is worth having.
  surrender: 0.85,
  // And a hard rule on top of the price, because this one is absolute: a man in a shooting position
  // does not turn and play it BACKWARDS. He shoots, he runs at goal, or he plays somebody else in --
  // he does not hand the chance back. No amount of scoring makes that read as football, so it is not
  // scored, it is simply not on the menu. Square and forward balls stay available: a team-mate in a
  // better position is a real reason to pass, turning round is not.
  // Keyed on the SITUATION, not on the arithmetic. Gated on shot probability alone it missed the
  // two cases that were left -- a man with a clear run at goal from twenty metres whose chance the
  // engine prices at 0.024, below any sensible threshold. He is still through, and he still does not
  // turn round.
  // Two ways of being through, and it is the UNION of them: near enough to goal with a clear sight,
  // OR nobody in front of him at all, wherever on the pitch that happens.
  noBackShot: 0.035, noBackDist: 3, noBackLane: 1.2, noBackRange: 32,
  // A man through on goal may only play a ball that does not advance it if the receiver is properly
  // better off: sideBetter times the sight of goal he has himself, or sideFreer fewer men on him.
  sideAdvance: 6, sideBetter: 1.15, sideFreer: 0.6,
  // Reading a pass into your own man. cutEdge is how comfortably you have to beat him to the ball
  // before stepping in front is worth it -- a coin-flip read is not one a defender makes -- and
  // cutHold is how long the gamble commits you for, in slices. The commitment is what makes it cost
  // something: guess wrong and you are past the ball with your man behind you.
  // How many men a side may commit to cutting one pass out. The gate used to be "only the
  // receiver's marker", which left every other lane unguarded.
  cutMaxN: 2, cutEdgeOther: 260,
  // A receiver with an opponent inside recvPressR checks to the ball instead of waiting for it,
  // meeting it as early in the flight as he can reach within recvHurry ms of the ball passing.
  // Showing for the ball: a marked man between showMinD and showMaxD of it, with an opponent
  // inside showPressR, drifts showStep metres toward it while his side has possession.
  showMinD: 6, showMaxD: 34, showPressR: 5.0, showStep: 2.6,
  cutEdge: 150, cutHold: 3,
  // How close the race for a ball has to be before the man it was played to stops pacing himself
  // and simply goes and gets it, in milliseconds of margin over the best-placed opponent.
  contestMs: 400,
  // How far short of the interception point the man going for the ball settles. Putting him exactly
  // on the spot reads as the obviously right thing -- 1.3 m short is further than his own reach, so
  // he has to take another step as it arrives -- but it cost five points of pass completion (83% to
  // 78%) and put three more balls a match out of play; 0.9, 0.7 and 0.5 all measured worse.
  // TRACED, and it splits in two. Standing off is right for a ball still TRAVELLING: it is coming
  // to him, and running onto it is how a man overruns his own pass. It is indefensible for a ball at
  // REST, which is going nowhere and has to be walked onto -- and that half of it was a deadlock,
  // because 1.3 m is outside the 0.6 m at which anybody may touch the ball. A ball that rolled to a
  // stop in that 0.7 m band could not be picked up by anyone, and both sides' designated chasers
  // stood over it having "arrived". Measured: six matches in twelve froze solid and never restarted.
  scrambleStop: 1.3,
  // THE STAND-OFF IS FROM THE BALL'S LINE, NOT THE MEETING POINT. scrambleStop stops the chaser
  // 1.3 m short of his intercept point so a travelling ball is not overrun -- but reach is 0.70,
  // so a man 1.3 m PERPENDICULAR to the path watched the ball roll past untouchable and chased
  // the re-solve, which is the whole of "he can't receive a ball that isn't straight at him".
  // Standing off is only legal once he is within lineStand of the path itself.
  lineStand: 0.55,
  // THE GATHER. Winning the race to a through ball is a sprint; taking a ball that is dying in
  // front of you is not. With no arrival control the receiver closed on a 2.3 m/s ball at 8 and
  // ran straight over it -- inside gatherR of a ball receding along his approach, his pace is
  // capped at the ball's plus gatherOver, so he arrives with it playable instead of behind him.
  gatherR: 2.5, gatherOver: 1.5,
  // A HIGH BALL IS TAKEN AS IT COMES DOWN (match.ts): unchallenged, the man it is played to goes to where the ball has
  // dropped to recvAirZ m, unless the other side's best man would reach the ball recvAirMs sooner than he gets there,
  // when he goes up for it. While it is above recvAirZ the ground-ball stand-off and walk-in do not apply.
  recvAirZ: 1.0, recvAirMs: 300,
  // ...but not the balls a side puts INTO THE BOX to be headed (match.ts boxBall/boxHead): the kinds listed here are
  // attacked in the air when they meet the man in the area, and headed at goal inside headShotR.
  boxBallK: { cross: 1, corner: 1, longthrow: 1, freekick: 1 },
  // THE CROSS IS MET WHERE IT CAN BE HEADED (match.ts, pass.ts meMeetAir; user, 15 October 2026: "the vast majority of
  // crosses were too fast to be threatening, whizzing past the striker in front"). Traced over six Arminia-Viridia
  // matches, a third of all open-play crosses went past the man they were for at a height he could have met, a median
  // 1.4 m from him against a header's half a metre: he was still running at it in 13 of those 30 (late) and had gone
  // past the spot in 11. The intercept he was sent to was the first quarter-second slot of the forecast he could "make" on a time
  // model that charges him rcvLag of the reading but every metre of the movement that comes with it (5 m in a fifth of
  // a second), and a cross covers 4-5 m between two slots, so the stretch of it at head height usually fell between
  // them. The men attacking an open-play cross now solve the meeting on the flight itself, stepped every airFineSub
  // substeps, at the pace and turn meMove actually moves them (pass.ts meRunAt's law), after the rest of a reading that
  // starts at the strike, and go to the first point where it can be headed -- or, failing that, met lower -- that they
  // can reach airMeetEarly s before the ball, within airMeetTol of their reach. There the man going for it plants on the
  // spot (inside airArrive m his last steps put him on it) and holds inside airHoldR until it arrives, where he used to
  // run on through it; the point he is already going for is kept while he can still make it. Set by reasoning, not
  // measured. Traced after, the same six fixtures: of 49 crosses met by a man planted on a solved spot the ball went
  // through untouched twice, and his side had the first touch on 61%.
  // A cross used to be put where he would arrive a beat before it (crossLead 0.2, 15 October 2026, the same morning):
  // it landed behind 40% of the men it was for where it had been 26%, because most of them were still running -- a
  // cross goes in front of a runner -- and the user saw "passing behind the receiver". It is put where he will be.
  airFineSub: 3, airMeetEarly: 0.1, airMeetTol: 0.75, airArrive: 2.0, airHoldR: 0.25, runPaceMin: 0.4,
  // The man a through ball is played to runs his line to its aim until the ball is within thruRunNear m of him -- timed
  // to the ball (match.ts meMove): no quicker than gets him to the aim when it does, never under runPaceMin of his pace.
  // Flat out, traced over the same four matches, he got to the aim of a ball into space a median 0.5 s before it and
  // stood 2 m past it when it came, three in four of them over a metre: the pass looked under-hit and went behind him.
  thruRunNear: 3.0,
  // A ball knockLooseR m or more off its dribbler's foot is won by their quickest man when he gets to it knockBeatMs
  // before the dribbler does (match.ts).
  knockLooseR: 1.6, knockBeatMs: 150,
  // Inside looseAttackR m of a ball nobody has played, the man named for it goes at the ball, led by looseLead s of
  // its travel, rather than at the forecast's next slot (match.ts).
  looseAttackR: 2.5, looseLead: 0.1,
  // A ball into a runner's path is not offered when their keeper, coming at gkScramble pace, would reach its meeting
  // point sooner than gkFirstMs after the runner (mind/decide.ts): a ball he gets to first or with him is his.
  gkFirstMs: 150,
  // How near a man COMMITTED to a spot has to get before he counts as arrived. It was 1.6 -- LOOSER
  // than the 1.3 for a man committed to nothing -- left over from set pieces, which take the mp.sp
  // branch above it and have not needed it for a long time. That spare metre and a half is what kept
  // every presser standing off the man he was pressing, and with him the whole defence.
  closeStop: 0.5,
  // Under this, the ball is not going anywhere on its own and nobody stands off it. Also what the
  // stall watchdog counts as a ball that has stopped.
  deadBallV: 1.0,
  // Slices of a ball nobody owns and nobody is moving before the watchdog simply gives it to the
  // nearest man. Two seconds: far longer than any real scramble, far shorter than a lost match.
  stallGrace: 8,
  // Time-to-ball, the two-phase growing circle in closed form (AIfunctions.cpp:499-598): a player
  // drifts on his momentum for 700 ms while his reachable circle grows; only then is he free.
  ttbChangeMs: 700, ttbDrift: 0.35, ttbRadius: 0.28, ttbRadiusV: 0.329, ttbVmax: 0.94,
  // How much of that commitment lag `position` buys or costs, either side of an average player:
  // at 0.50 the best reader commits in 525 ms and the worst in 805.
  ttbAnticip: 0.90,
  // Possession currency (team.cpp:319-326): the contest ratio smoothed hard and slew-limited, so a
  // full swing takes seconds. This is the hysteresis the entire AI keys off.
  possEmaAlpha: 0.118, possSlew: 0.125,
  // TRIED AND REJECTED. The idea was that losing the ball should snap the shape to the defending
  // line instead of fading there over the EMA. It made the transition SLOWER: the losing side kept
  // going forward until slice 5 instead of slice 3. The reason is that the "defending" line is not
  // deeper -- lineD sits 18 m behind the ball and lineA sits 30 m behind it, so the defending shape
  // is actually TIGHTER TO THE BALL, and forcing it on pulled them up the pitch rather than back.
  // The block follows the BALL; right after a turnover the ball is still in the final third, so
  // there is nothing in this blend that can bring a side home before the ball travels. That needs a
  // transition state, not a different blend -- see possLost.
  dropSnap: 1.0,
  // THE TRANSITION WINDOW, in slices, and what a side does inside it. transDrop is how far the
  // block pulls back from where the ball would otherwise put it, at the instant possession is lost,
  // decaying to nothing by transT. possLost scales it: -1 regroups harder, +1 cancels the drop and
  // sends a second man at the ball instead, which is a counter-press. transPush is the mirror for
  // the side that has just WON it, driven by possWon: break now, or keep it and stay compact.
  transT: 14, transDrop: 15, transPressW: 1.0, transPush: 12,
  // How much deeper a regrouping side sits for the WHOLE of the opposition's possession, as against
  // transDrop's pulse. About one step of blkDefLine, so Regroup reads as a line-step lower while
  // they have it and nothing at all while we do -- which is what makes it a transition instruction
  // rather than a second copy of defLine.
  regroupDrop: 7,
  // What Hold Shape adds to riskM for the length of the window: how much dearer losing it is to a
  // side that has just won it and been told to make sure of it. An addend rather than a factor
  // because it stacks with creativity, which is the same quantity for the whole match.
  holdSafe: 0.7,
  // CREATIVE FREEDOM IS OBEDIENCE, and this engine already had the variable: obey is how hard a man
  // takes his orders as against his own read of what is in front of him. Every other channel the
  // instruction had was an expressive-end perk -- an extra runner, a wider shoulder, a discount on
  // losing it -- so Disciplined was an instruction with nothing on the other side of it, and it
  // measured as no instruction at all: 79.8 completion against neutral's 79.6, 50.4 possession
  // against 49.9. Now Disciplined EXECUTES THE REST OF THE PLAN HARDER, which is a benefit rather
  // than the absence of a licence, and Expressive plays what he sees at the cost of the side's shape
  // being what the coach asked for.
  // Swept 0 / 0.15 / 0.30 on the isolated axis at 90 blocked fixtures a cell, reading the gap
  // between Disciplined and neutral: completion 0.6 / 0.8 / 1.5 points and possession 0.8 / 2.1 /
  // 2.9. Monotone, and 0.30 is where the end that used to be invisible is plainly a different side.
  creObey: 0.30,
  // The team defensive line (teamAIcontroller.cpp:91-128): a default height moved by mentality,
  // dragged back by whichever threat is deepest, never below 6 m. The trap band compresses
  // stragglers UP onto the line so the back four holds its stagger while stepping together.
  trapStart: 30, trapStartOff: 20, trapForce: 6, trapBand: 2, trapCaution: 4,
  // Below this the trap stops applying: you do not hold an offside line on your own six-yard box,
  // you drop and get goal-side. The compression was pinning the back four SIX METRES IN FRONT of a
  // ball twenty metres from goal, which is why only 2.2 of ten defenders were ever in the box.
  trapDropBelow: 30,
  // How much the block squeezes as the ball nears our goal. A side defending its box is about 22 m
  // deep, not the 32 m it was holding while under siege.
  // A LOW BLOCK BLOCKS NOTHING. Measured across the whole defensive-line range, shots blocked per
  // match run 4.5 / 4.8 / 4.8 / 4.9 -- dead flat -- and the deepest line concedes 81% of its shots
  // from inside the box against a high line's 67%. Sitting deep is supposed to buy exactly that
  // trade: they have the ball all game and get nothing but distance and blocked efforts. Here it
  // buys neither, which is why defLine measures as a real 0.69 buff. The fix is resistance to
  // entering a crowded area, not more squeezing of the shape -- see the siegeWide experiment.
  // WHERE IT STANDS NOW: the top half of the axis works and the bottom half is inert. Isolated on a
  // Balanced side, 180 blocked fixtures a rung:
  //   defLine   -2      -1       0      +1      +2      (se ~0.045)
  //   xGD    +0.053  +0.032  +0.023  -0.033  -0.076
  //   GA       1.02    1.11    1.08    1.26    1.56
  // Raising the line moves xGD by -0.099 over two rungs; lowering it moves +0.030, inside one se,
  // and GA across 0 / -1 / -2 is indistinguishable. So defLine is a three-rung instruction wearing
  // five, and the deep rungs are what make Catenaccio and Park The Bus the worst styles on the
  // table. It is NOT a delivery problem: passes from own third run 37.3 / 39.2 / 40.9 as it drops,
  // so the side genuinely plays deeper and gains nothing by it.
  // Two of the three candidate causes are now closed. Shot QUALITY is correctly blind to bodies and
  // must stay that way (see meShotP: conditional on a shot, the shooter already found his line) --
  // measured, 5.83 defenders in the box and 3.56 both yield 0.097 xG a shot. And the PASS route is
  // already stopped: Park The Bus allows 0.1 balls into its area against Gegenpress's 3.6.
  // What is left is volume, and it does not respond. Broken down by origin against a Balanced
  // opponent, 60 matches a cell, everything below is what the deep side CONCEDED per match:
  //   defLine   total  open play  dead ball  goals |  from a pass  carried >5m  off a turnover
  //     -2       8.33     6.13      2.20      1.37 |     4.68         0.50          2.75
  //      0       7.57     5.87      1.70      1.22 |     4.58         0.47          2.52
  //     +2      10.02     8.10      1.92      1.88 |     6.23         0.85          2.87
  // Two things fall out. CARRYING IS NOT THE ROUTE -- 0.50 shots a match, 8% of open play -- so the
  // never-rolled carry score is not how a low block gets opened up, and no amount of contesting the
  // dribbler will fix this. 76% arrive from a PASS. And dropping below neutral does not merely fail
  // to help, it HURTS: more shots, more open-play xG, more goals and 29% more dead balls than a
  // neutral line.
  // THE DEAD BALLS ARE INVISIBLE TO THE BALANCE TABLE. out.xgS is incremented in exactly one place,
  // the open-play shot branch in match.ts, so set-piece xG is counted NOWHERE while set-piece goals
  // count in GF/GA like any other. Dead balls are 20-27% of the shots conceded here and deep sides
  // concede disproportionately many, so xGD -- the statistic every balance reading in this file is
  // built on -- is blind to a fifth of the game and blind unevenly across the styles it compares.
  // Fix the metric before tuning anything else on this axis; a deep block may be being judged on
  // three quarters of its own defensive record.
  siegeDepth: 28, siegeSpan: 0.58,
  // Markers when the ball is in and around our box. Four was a midfield number.
  markSiege: 5, markSiegeDepth: 26,
  // In your own box you defend SPACE. Men not on a specific job fill the corridor between the ball
  // and your goal instead of holding a zonal slot. Marking alone cannot do this: the block's shape
  // just mirrors wherever the attackers stand, so with four of them in the area only four defenders
  // followed and the shooter had 0.71 men near him.
  screenOn: 0.30, screenDeep: 0.66, screenMind: 0.44, screenFan: 0.26,
  // Goal-side marking against the SHOOTING POINT (playercontroller.cpp:53-122).
  shootThreshCarrier: 24, shootThreshOther: 8, markBuffer: 4, defK: 1.9, defKMind: 0.6,
  // The second presser (elizacontroller.cpp:326-390). OFF by default: GF's hunter runs to a goal-
  // side CONTAINING point, which in our duty system is what "cover" already does -- ported as a
  // second ball-charger it measured +14 shots a game of loose-ball chaos. huntBase > 0 re-enables.
  huntBase: 0, huntMind: 10,
  // How far a man will travel to close the ball down, inside and outside the line of engagement.
  // The press used to be gated OFF entirely beyond the line, so while a side built from the back
  // nobody was assigned to press at all -- measured, a presser existed on only 31% of slices and
  // somebody was in tackling range on 15%. The line should govern how hard you go, not whether
  // anyone goes.
  engageIn: 30, engageOut: 15,
  // THE HANDOVER. handEngage is jockeying distance: inside it a man who was already pressing counts
  // as ON the carrier and keeps the job against anyone merely nearer. handTake is how close another
  // man must be to have genuinely taken it off him -- close enough to be on the ball himself.
  handEngage: 4, handTake: 2,
  // How deep the ball must be before a block stops sending one man and starts swarming, how many
  // extra go, and how close they have to be already. Same units as engageIn.
  swarmDepth: 26, swarmMax: 1, swarmR: 11,
  // Slices after a ricochet (_loose) during which the ball counts as live for the press and the
  // swarm even though mp.flight still says a strike is in the air. A parry, a block and a poked
  // tackle have no intended receiver, so the flight exclusion built for passes left the rebound
  // unassigned -- the defence stood in shape while it sat in the six-yard box. Two seconds covers
  // the scramble window; the keeper's own claim (gkLooseWin) stays wider.
  loosePressWin: 8,
  // Reading a pass: how late an opponent can be and still be a threat, and over what span of
  // timing the risk runs from nothing to certain.
  riskLateMs: 160, riskSpanMs: 620, riskW: 0.92,
  // How late the RECEIVER may be to the ball and still collect it. A ground ball keeps rolling, so
  // arriving a little after it is not a failure; arriving a second after it is a ball that has run
  // away from him or into somebody else. Judged on the same span the opponents are, so the two sides
  // of the race are commensurable.
  // Swept 120/200/300: the residual bias on balls into space is about -12 points at EVERY setting,
  // so this is not what is left wrong with them -- it only decides how many get played. At 300 they
  // were 17% of all passes, which is several times what a real side attempts.
  rcvLateMs: 200,
  // How much a lofted ball's risk is discounted for being over people's heads. At 0.45 the decision
  // thought a lob was barely half as cuttable as a ground ball; measured, balls lofted out of a
  // side's own third were lost 31% of the time against 17% for everything else.
  riskHigh: 0.78,
  // Force-field terms (elizacontroller.cpp:597-789): the 12-21 m orbit band around the carrier, and
  // a base pull that grows with how far out of shape you already are.
  // WHERE HIS TEAM-MATES STAND RELATIVE TO HIM, and it used to be a fixed 12-21 m ring measured on
  // raw distance. Both halves of that were wrong for anybody not passing at 16 m.
  // The band is now the side's OWN preferred length, orbitBand either side of it, so a side told to
  // keep it short stands inside its own range instead of outside it. At passingDir -2 the old ring
  // asked for 12-21 m against a pass band of 2-14: the men it positioned were, by construction,
  // beyond the balls it wanted to play. orbitMin stops a very short side standing on the carrier.
  // ...AND IN FRONT OF HIM. A spot seven metres behind the carrier scored exactly what one seven
  // metres ahead did, because Math.hypot does not know which way the goal is. That is the whole of
  // why a short-passing side's reachable options were beside and behind it: measured, Tiki-Taka
  // gained 0.50 m of ground per completed pass against Gegenpress's 5.24, and 40.9% of its completed
  // passes went backwards against 40.5% forwards. orbitBackLo is what a spot directly behind is
  // worth against the same spot ahead, reached orbitBackSpan metres back. Not zero: a side still
  // needs an out-ball, and the support duty is a separate mechanism that provides one regardless.
  orbitBand: 6, orbitMin: 5, orbitBackLo: 0.35, orbitBackSpan: 12, orbitW: 0.30, basePullW: 0.7,
  // SHOWING FOR IT. A short-passing side's whole game is receivers who keep presenting a clean lane,
  // and the space search priced a blocked lane identically for every style -- so Tiki-Taka stood in
  // traffic exactly as often as Route One and completed 87.6% against Balanced's 91.4%, backwards
  // for the side taking the shortest, safest balls in the game. Per notch of NEGATIVE passingDir
  // the lane term scales up by this much; direct sides are untouched -- a target man does not care
  // about the lane, the ball arrives over it.
  laneSeekShort: 0.6,
  // WHERE THE OUTLET STANDS, and it follows the passing length now. suppBack is where he stands at
  // passingDir 0 -- seven metres behind the ball, which is the right place for a side that hits it
  // forward and needs somewhere to recycle to. For a side told to keep it short it was dead centre
  // of its own preferred range, so the single most attractive option on the pitch was the backward
  // one, by construction, and only for the styles least able to afford it.
  // ONE-SIDED, on the shotWant pattern: only NEGATIVE passingDir moves him, because a direct side's
  // outlet behind it is already correct and nothing measured says it wants to be deeper. At
  // passingDir 0 this is exactly the number that was hard-coded here, so a side carrying no
  // instruction is unchanged. At -2 he stands five metres in FRONT of the ball, clamped to the
  // offside line so the shortest option is never an illegal one.
  // MEASURED, AND IT IS A NULL. Three runs at 40 fixtures a style: the two styles this is for moved
  // less than the passingDir-0 control did. The instruction is issued and never executed. Where the
  // outlet is ASKED to stand against where he ACTUALLY stands, metres ahead of the ball:
  //   tikitaka -0.67 asked / -7.02 actual     balanced -7.01 asked / -8.25 actual
  // Balanced's outlet is 0.2 m from his target; Tiki-Taka's is 5.8 m behind it, which is to say
  // exactly where he was before any of this. Two things eat it, and the second is fatal. The offside
  // clamp takes +5 down to about level on its own, because a side camped in the final third has its
  // offside line behind the ball. Then the man picked as nearest to a point in FRONT of the ball is,
  // in practice, always a man behind it -- and he is walking forward while the ball moves, so he
  // never arrives. One man cannot be moved across the ball by asking him to.
  // A forward short option has to come from somebody ALREADY in front: the runner and hold
  // population, which is what attackingRing reaches. Do not re-tune suppDirStep expecting this to
  // land; the next attempt has to change WHO is picked, not where he is sent.
  suppBack: 7, suppDirStep: 6,
  // Shot decision knobs, mirrored from decide.ts so sweeps reach them live.
  // What a shot is worth against keeping the ball. At 0.6 a man through on goal preferred a safe
  // ball sideways: real footballers shoot considerably more than the expected-goals-optimal rate,
  // and a chance that is not taken is worth nothing at all.
  // 0.165 -> 0.135. A single exponential at 0.165 decays far faster than real chance quality does,
  // and the error is all at range: against an eleven-metre shot, this engine valued a twenty-five
  // metre one at 0.099 of it where real xG puts that ratio at about 0.21. Half. No appetite term can
  // rescue a base value that is half of reality, which is why efforts from distance were 2.1% of all
  // shots -- against something nearer 15-20% in the real game -- and why nobody ever has a go with
  // the goal wide open. Fitted across 6-28 m against real xG by distance (0.35 / 0.12 / 0.06 / 0.03
  // / 0.018 at 6 / 11 / 16 / 22 / 28 m central), one exponential lands at k = 0.135.
  // Real xG is steeper than one exponential close in and flatter far out; 0.135 splits that, so
  // six-yard chances are slightly under-valued and twenty-five yard ones slightly over. That is the
  // right way round for a model that has to pick ONE curve.
  // shotWorth scales the shot in the DECISION only -- act.p, the recorded xG and the resolution are
  // untouched -- so it buys willingness to have a go without making any shot better than it is. That
  // separation is what lets the mix and the goal level be set independently: this decides how often
  // the ball is struck, xgBase decides what the strikes are worth.
  xgK: 0.135, xgBase: 0.68, shotWorth: 1.6,
  // Below this chance it is not a shot worth taking at all. Set to clear hopeless efforts from
  // 35 m+ (worth about 0.001) without touching real long-range attempts from 20-25 m (about 0.007).
  // What a missed shot costs against what an open-play giveaway costs. It has to sit well under a
  // failed dribble's (1 - drb), which is about 0.20, or the engine is telling everyone to run with
  // it instead of hitting it -- which is exactly what it was doing at 0.32.
  shotMissW: 0.10,
  shotMinP: 0.004,
  // Shooting, as a real kick. Speed is what carries a shot past defenders before anyone reaches it;
  // the error cone is wider than a pass because a shot is struck, not stroked.
  // Where he aims, as a fraction of the half-goal off centre. At 0.25 + 0.60 a decent finisher put
  // it 2.12 m off centre against a keeper whose dive reaches 1.96 m from ten metres -- clearing him
  // by sixteen centimetres, which execution noise swallows. Measured: clean one-on-ones converted at
  // 4.3% against a real 35-40%, and turning the dive off entirely took it to 93%.
  // Swept against clean one-on-ones: 0.25+0.60 with the old dive gave 4.3%, this gives 37%. A poor
  // finisher still rolls it 1.7 m off centre and into the keeper's arms; a good one finds 3.1 m.
  // How far a player's own valuation of an option strays from its true worth, at the bottom of the
  // rating scale; a top player's is barely off. Scores in meDecide run about 0.1 to 1, so this is a
  // large error for a poor player and that is the intention.
  // Swept: 0 / 0.03 / 0.06 / 0.10 / 0.15 gives shots 16.3 / 14.8 / 15.4 / 13.3 / 11.1 and pass
  // completion 77.6 / 75.9 / 74.8 / 71.5 / 67.3. It does what it is for -- a poorer player takes
  // the shot that is not on and plays the pass that is not there -- but completion is already at
  // the bottom of its band before any of it, so this is what the match can currently carry.
  // It is NOT a conversion fix: conversion sat between 32% and 38% at every setting.
  // --- WHAT THE COACH ACTUALLY CHANGES -------------------------------------------
  // A playstyle is an instruction to the players, so it belongs on the DECISION, not on the outcome
  // and not only on where men stand. meDecide already scores every option as gain*P - loss*(1-P);
  // these put a thumb on that scale. Before this, ten of the thirteen instruction axes only moved
  // positions (brain.ts) or resolved outcomes (match.ts), which is why measured on the pitch the
  // styles separated hard on defensive signals and came out BACKWARDS on attacking ones -- Control
  // Possession held less of the ball than Catenaccio, Park The Bus more than Tiki-Taka.
  // The approachPlay thumb on the CLEAR score, extracted from a literal 0.8 so a sweep can
  // reach it. See the gradient note in meDecide.
  apClearW: 0.8,
  styleW: 0.020,
  // The carry choice gets its own weight rather than borrowing styleW, which also drives the
  // approachPlay clear term -- they need to move independently.
  carryInstrW: 0.005, carryThruW: 0.03,
  // Nudge for a good player, order for a poor one. meMind is the same read-the-situation term that
  // scales judgement error, so a man who cannot see the better option for himself leans harder on
  // what he was told, and an elite player's own read can overrule the touchline. obeyBase keeps even
  // the best from ignoring the coach outright -- meMind saturates at OVR 84, and (1 - meMind) alone
  // would mean every world-class player plays whatever he likes.
  obeyBase: 0.55,
  obeySpan: 0.75,
  // Be More Expressive discounts what losing it costs; Be More Disciplined inflates it. This is the
  // only one of these that touches every option at once, because risk appetite is not a preference
  // between actions, it is how much the downside of any of them weighs.
  // NAMED styleRiskW, NOT riskW: CFG already has a riskW (0.92, the pass-success discount at
  // config.ts:946, packed mid-line with riskLateMs/riskSpanMs). Adding a second riskW silently
  // overrode it and moved pass completion 80.3% -> 65.0% across every match in the game, with the
  // four new keys appearing completely inert on inspection. Object.assign(CFG, {...}) spans 600
  // lines with several keys per line, so grep for a name before adding one.
  styleRiskW: 0.30,
  judgeErr: 0.06,
  // How much of the judgement error is the shared misreading of the situation (one draw per option
  // class) as against per-option scatter. See meDecide: at 0 the old raffle returns in full.
  judgeShare: 0.75,
  // Where in the goal he aims, as a fraction of the half-width out from centre. At 0.55 a good
  // finisher aimed 2.99 m off centre with the post at 3.66 m -- 0.67 m of margin -- and 30% of every
  // shot struck went wide against a real 25%. He is not that brave.
  // Back to 0.42 -> 0.55 once the elevation error was restored: aiming nearer the post is where
  // wide misses come from, and with the height misses working again the two together land the
  // funnel. Swept in test/convsweep.mjs.
  shotAimBase: 0.35, shotAimSkill: 0.6,
  // shotNoisePress is now degrees per unit of meShotSit -- the whole of the circumstances of the shot,
  // not a headcount inside six metres -- with shotSitElev more height error and shotSitPow less pace per
  // unit, and shotSitLoss what the man deciding to shoot takes off the chance for it.
  shotV0: 17, shotVSkill: 11, shotNoiseDeg: 3.2, shotNoiseSkill: 11, shotNoisePress: 6,
  shotSitElev: 0.8, shotSitPow: 0.12, shotSitLoss: 0.35,
  sitNear: 0.8, sitFar: 3.5, sitBehind: 0.5, sitPressCap: 1.5, sitPressW: 1.0,
  sitRunV: 6, sitBodyW: 0.6, sitReach0: 0.45, sitReachSpan: 0.35, sitReachW: 0.4,
  // A header at goal: headNoise degrees wide at the worst, headNoiseSkill of that off for the strongest,
  // headNoiseDuel more with a man jumping with him, headNoisePace more on a ball coming at 20 m/s, and
  // up to headNoiseZ m/s of error in how it comes off his head vertically.
  // 11 -> 15 and 3 -> 7 (15 October 2026, the user: "more header can then go over, and wider too"), with the header's
  // pace made a collision (ball.ts meHeadV). Measured on the cloud (run 38745612550, 4000 paired League One fixtures, Sim
  // All) against the Premier League's headed shots of 2019/20-2023/24: on target 56% -> 42% (36-39%), scored 13.8% ->
  // 13.9% (10-13.5%), the ones on target scored 25% -> 33% (28-35%), 15% over the bar and 24% wide (about a third of the
  // misses over, as in the real game), 16% of all goals (13-20%); goals a match 2.76 -> 2.74, xG booked 0.140 a header
  // against 0.139 scored. The new pace at the old 11 / 3 put 37% of the ones on target in and headers at 21% of shots
  // scored (2.97 goals a match); 13 / 5.5 left them too accurate, 47% on target and 16% scored.
  // 15 -> 13, 0.5 -> 0.65 and 7 -> 5.5 (22 November 2026, the user: headers "rare and inaccurate"; fine with the game
  // reading like EAFC over the real one): 41% of headers at goal were on the frame among the best national sides. 11 and
  // 4.5 with the new pace scored 15 of 50 traced headers, which is too many. Set by reasoning, to be read at the next
  // calibration.
  // ...and 13 -> 11.5 with crossHeadK 0.75 -> 1.0 after the cloud's old-against-new (6,120 paired fixtures): headed goals
  // had halved, 0.35 a match to 0.17, a sixteenth of all goals, with headers themselves down from a hundred a match to
  // twelve. handP went 0.0085 -> 0.016 on the same reading: penalties had halved with the fouls.
  headNoise: 11.5, headNoiseSkill: 0.65, headNoiseDuel: 0.6, headNoisePace: 0.3, headNoiseZ: 5.5,
  // headSigma 0 keeps that triangular error; above 0 the error is a gaussian of headSigma times it, aimed headVz0 m/s up.
  // 1.1 (12 October 2026): headers on the frame 91% -> 56%, the real game's two in five of all headers once the
  // blocked ones are counted.
  headSigma: 1.1, headVz0: 0.35,
  // THE RUN-UP. shotRunV is the closing speed that buys all of it -- 5 m/s, which is a man properly
  // running onto it rather than a man shuffling forward. shotVRun is what it adds to the strike and
  // shotNoiseRun is what it costs in accuracy, because hitting one on the run is harder as well as
  // harder-struck and a free +5 m/s would simply be a buff. shotRunK is what the DECISION is allowed
  // to believe the momentum is worth, and it is gated to range: inside shotRunD the keeper has no
  // time whatever the ball is doing, and by shotRunD + shotRunFade pace is most of what beats him.
  // shotRunK is set from the flight, not swept: at twenty-two metres +5 m/s takes the ball's time to
  // the goal line from 1.04 s to 0.87, a sixth of the keeper's window, and the decision is allowed to
  // believe about that much. 0.45 was a guess and it cost goals -- an over-valued shot is a
  // misjudged one, and the shot model is roughly right, so misjudging it can only lose.
  shotRunV: 5, shotVRun: 5, shotNoiseRun: 0.6, shotRunK: 0.2, shotRunD: 11, shotRunFade: 8,
  // THE WIND-UP (meWindUp): set fully with meShotSit at 0 and gone at shotSetSit, the ball clean under
  // shotSetExD, from shotSetD out to shotSetD + shotSetFade. A man with time and room at range strikes it
  // the way he would a free kick with no wall: shotVSet more pace, shotAimSet nearer the post (a share of
  // the half-width, never past shotAimMax), shotSetZ further up the frame into the top corner, shotNoiseSet
  // of the open-play aim error gone, and shotElevSet of the way to a free kick's height error (spFkElev).
  // shotSetK is what the man deciding is allowed to believe it adds to the chance. Measured in a shot lab
  // (one shooter, the keeper at the 2.6 m a match puts him, nobody screening): an 80-rated midfielder set
  // at 20-25 m scored 0.5% and sent 45% of them over the bar, a striker 3%. A long-range goal only came
  // from a ball that happened to fly high, so a cleaner strike on its own scored LESS -- he has to pick
  // the corner too.
  shotSetSit: 0.6, shotSetExD: 0.5, shotSetD: 14, shotSetFade: 8,
  // ...AND FADES BACK OUT WITH RANGE (25 November 2026, the user: long shots going in from "near the halfway line" when
  // the keeper "should be saving these"). Full to shotSetFar, gone shotSetFarFade beyond it: a ball struck from
  // thirty-five metres is a long way from the corner it was picked for, set or not. Measured on the cloud lab, 2,100
  // national-side matches an arm: goals from 25 m and beyond 163 -> 96, 35-40 m shots 203 -> 18, the edge of the box as
  // it was (16.5-20 m 6.9% -> 6.8%, 20-25 m 3.5% both), 2.29 goals a match both. On at any range, as it was, those
  // 35-40 m strikes scored 13% (real football: under 1%). Trimming the long-shot trait's finishing and range, and the
  // keeper reading a curler better the longer it flies, were tried with it and measured no better.
  shotSetFar: 25, shotSetFarFade: 13,
  // The trait that lets a Long Shot holder curl it with the outside of his foot, the trivela (match.ts). Null lets anyone.
  lsTrivela: "trickster",
  // THE DIPPING SHOT (25 November 2026, the user: "Make long shot and finisher combine for dipping shots scaling by
  // level"). A man with both strikes it from outside the box through the laces with top-spin: it climbs over the
  // keeper's eyeline and drops under the bar. Top-spin of lsDip times the product of the two traits' level shares (dipL,
  // dipF: Long Shot 2 with Finisher 3 is the whole of it; Long Shot 2 with Finisher 2, two thirds; Long Shot 1 with
  // Finisher 1, a sixth), the same pull per metre a second of pace a free kick's dip is (fkSpin0, fkSpinSkill).
  lsDip: 0.25,
  shotVSet: 4, shotSetK: 1.2, shotAimSet: 0.15, shotAimMax: 0.95, shotNoiseSet: 0.5, shotElevSet: 1.0, shotSetZ: 0.6,
  // HOW BADLY HE CAN GET UNDER IT. At 0.30 the elevation error was worth about +/-0.94 m/s of launch
  // vz, half a metre of height over a normal flight, so with aimZ topping out at 1.68 m the very
  // highest a shot could arrive was 2.67 m and 0.3% of them cleared a 2.44 m bar. Measured by
  // projecting every shot to the goal plane: width misses had a proper tail (99th percentile 12.55 m
  // off centre) and height misses had none at all, so HALF the ways a real shot misses did not
  // exist. That, not the finish and not the keeper, was the missing 11 points of off-target -- and
  // it is why widening the aim cone alone never moved conversion however far it was pushed.
  // ...scaled by the shooter: a top finisher keeps shotElevSkill of it off, a poor one gets all of it.
  // REGRESSION, found late and worth recording: shotElevSkill was added to stop penalties flying
  // over, and it multiplies this by (1 - skill*0.72) -- 0.36 for a good finisher. That quietly cut
  // open-play elevation error to a third and took shots-over-the-bar from 16.1% to 4.1%, which was
  // most of the missing off-target. 1.8 was set BEFORE that scaling existed; this is the same
  // effective error with it. Swept against conversion: 1.8/3.5/5.0/6.5/8.0 -> 24.4/22.5/17.5/15.7/
  // and goals 2.4/2.4/1.8/1.6.
  // shotElevSkill is THE TOP-END DIAL. Elevation error is shotElevErr * (1 - skill*this), so
  // raising it takes the ballooned shot away from an elite finisher and leaves it with a poor one:
  // measured over a full season, 0.72 / 0.85 / 0.90 give a club's top scorer a mean of
  // 16.3 / 18.1 / 17.5 and the league's best 25 / 32 / 25, with the best side's GF 75 / 95 / 86.
  // It concentrates goals in the good sides and the good strikers rather than floating the whole
  // league, which is what the keeper dial does. 0.90 overshoots and flattens again.
  shotElevErr: 8.0, shotElevSkill: 0.95,
  // OPEN PLAY ONLY (a dead ball keeps its own calibration): shotNoiseOpen degrees more aim error and
  // shotElevOpen times the elevation error. On the old heavy pitch a low shot that bounced before the
  // line lost most of its pace to the grass and died, which quietly did the work of misses; on real
  // grass it carries on, and with the touch rebuild's cleaner chances goals rose to 3.9 a match. This
  // puts open-play finishing back where the scorelines were: 2.73 goals a match against the 2.62
  // before the rebuild, draws 23% against 25%, 27% of shots off target against 25% -- still less
  // wayward than the real game, where about 40% miss.
  // ...and 30 Sep, with the keeper that watches the shot (keeper.ts): most of the open-play noise
  // moved from this flat term onto the finisher's own skill (shotNoiseSkill 7 -> 11, shotAimSkill
  // 0.55 -> 0.6), because a flat 6.8 degrees buried the difference between a good finish and a poor
  // one -- measured in the shot lab, a top finisher beat a keeper four more times in a hundred than a
  // weak one while a top keeper saved sixteen more than a weak one. Now both count about the same.
  // 2 Oct 2026, the goals dial for the second brain: its sides make about twenty shots a match however
  // they are set up (31 settings of shot appetite, runs, shape, press, pass judgement and tempo all
  // landed 19.5-21), because realistic possessions in eighteen minutes only reach the box twelve times
  // a side. So the extra goals come from the strike: 3.5 / 2.0 -> 2.6 / 0.7 took a league match from
  // 2.3 goals to about 3 with shots on target 9.1 -> ~11.
  // 2.6 / 0.7 -> 3.4 / 0.85 (12 October 2026) with the keeper's reach standing cut (gkSetReach): strikes on the frame
  // 58% -> 51%, the real game's ~45-47% once its blocked shots are counted with them, and the keeper keeping out 71% of
  // what is on target (real ~70%) instead of 77%.
  shotNoiseOpen: 3.4, shotElevOpen: 0.85,
  // THE FINISH PAST THE BAND (meFinish): the best finisher reaches finMax, and the floors that keep his
  // strike physical there -- shotNoiseMin degrees of aim error, shotElevMin of the height error's scale.
  finMax: 1.13, finAbove: 0.009, shotNoiseMin: 1.5, shotElevMin: 0.02,
  // Where meTech and meGkSkill stop: the values a 90-rated defender's tackling and a 90-rated keeper reach.
  techMax: 1.25, gkSkillMax: 1.075,
  // See meDefLow: League One's average rating, the band skill a point under it costs a defender, and how
  // many points down it keeps counting. Measured with home advantage, 1,000 matches a league: League Two
  // 2.50 -> 2.96 goals a match, League One 2.94 -> 3.01, Liga-ye Balande (a 58 league) 1.82 -> 2.66.
  defLowAt: 78, defLowK: 0.05, defLowCap: 10,
  // How much an attacking role adds to a man's shooting on top of his position's tilt (ME_TILT.shoot).
  // 3 Oct 2026: the shooting tilts were cut (FWD +11 -> +4, MID -3 -> -1, DEF -16 -> -10) and this 16 -> 8.
  // At the old gap a striker shot twenty points above his rating and a midfielder just under his, and
  // over 200 league matches forwards scored 1.36 times what their chances were worth and midfielders
  // 0.85 (real football: about 1.05-1.1 and 1.0), so forwards took 68% of the goals against a real ~55%.
  shootAtkW: 8,
  // THE LONG-SHOT SKILL (attributes.ts farRaw, meShootAt): on (1) or the finish at every range (0); the share of
  // shootAtkW the attacking role adds to it; and where it takes over from the finish, wholly by farFrom + farOver.
  farOn: 1, farAtkW: 0.4, farFrom: 14, farOver: 8,
  // ...and how far each role's appetite for it (mind/roles.ts far) reaches, from farFromD metres out (0: not at all).
  farRoleK: 1.5, farFromD: 16.5, farWhole: 1, farDefK: 1.8,
  // ...and how much of the Long Shot trait's own pull on it (ME_BADGES farM) applies, 0 none.
  farTraitK: 1,
  // LONG SHOT DECIDES WHO RIPS IT (25 November 2026, the user: "People like those three, with long shot in meaningfully
  // long shotty roles, should be ripping it the most and be on the top"). farNoTrait: a midfielder or forward without
  // Long Shot is that much of his role's far (1: as keen as the role says). farBase: every man's long-shot skill moves
  // by that many points (0: none), so the trait's farShot (times farShotK) is what lifts a man above the rest; lsRangeK
  // the share of the trait's extra range he keeps (1: all six metres), so his extra shots come from 18 to 28 m.
  farNoTrait: 0.85, farBase: -2, farShotK: 1.6, lsRangeK: 0.35,
  // ...and the Long Shot man in a central midfield, attacking midfield or inside-forward role holds the edge of the box,
  // lsEdge metres out and central, once the attack is in the last third, instead of running into it: the lay-off and
  // the cut-back come to him there (0: he plays his role's positions).
  // ...and on the break too, once the ball is lsEdgeCounter metres up the pitch (0: not on the break).
  lsEdge: 21, lsEdgeCounter: 55,
  // ...and his team-mates read his chance from outside the box with lsFindK of the curl's worth he reads it with
  // (ME_BADGES curlP, mind/decide.ts), so the lay-off and the cut-back go to him (0: as anyone's).
  lsFindK: 1,
  // ...and the curl and the dip give less past lsFadeFrom metres, down to lsFadeMin of themselves at lsFadeTo, so a
  // Long Shot man scores less from 33 m than from 26, as anyone does (0 lsFadeTo: the whole of them at any distance).
  lsFadeFrom: 28, lsFadeTo: 36, lsFadeMin: 0.35,
  // ...and how long (ticks) the defenders up for a corner stay on the edge of the box afterwards, and how far out (m).
  // 0: they go straight back, as before.
  spUpT: 30, spUpD: 22,
  // The highest he aims: under the bar, which a finisher past the band would otherwise aim over.
  shotAimZMax: 2.25,
  // Scales the gaussian shot error against the old triangular one. A triangle on [-1,1] has a
  // standard deviation of 0.41, so this keeps the everyday spread comparable while the tail -- the
  // part that actually misses the target -- finally exists.
  shotSigma: 0.42,
  frameBand: 0.35,                 // how near a post or the bar still counts as hitting the frame
  // The keeper as a physical claimant: he dives, and a shot struck harder than he can hold is
  // parried rather than caught -- which is where rebounds come from.
  // A keeper cannot teleport. His reach is arm's length plus however far he can actually dive in
  // the flight time he is given, minus reaction. As a flat 3.5 m he covered the whole goal instantly
  // and shots from outside the box converted at zero -- he saved literally everything.
  // ---- THE KEEPER --------------------------------------------------------------------------
  // His save range IS his reach. It starts at his WINGSPAN -- arms, not a boot, so half again what
  // an outfielder gets -- and grows by however far he can throw himself in the time he has actually
  // had, which is the flight so far minus his reaction. Both ends of that come off his rating.
  // gkDiveV swept on the same test and the cliff is brutal: 3.9 converts 4.3% of one-on-ones, 2.9
  // converts 40%, 2.4 converts 51%. At 3.9 his reach from ten metres was 1.96 m against a shooter
  // aiming 2.12 m off centre -- sixteen centimetres, which execution noise ate every time.
gkDiveV: 2.9,
  // THE SPANS, widened 23 Aug 2026 with the league's mean keeper held where he was. meGkSkill
  // runs 0.43 to 0.94 across the keepers in the registries, and at 0.28-0.18 / 6-9 / 0.45-0.82
  // nearly all of them sat in the top third of every span: measured, a keeper ten OVR better
  // prevented +0.01 goals a match on the shots that reached him, against a standard error of
  // 0.06. The mean keeper (skill ~0.76) keeps his read at 0.73, his reaction near 0.20 s and his
  // dive near 8.3 m/s; the ends move. Conversion on target came back from 30.0% to 31.2% because
  // the worse keepers lose more than the better ones gain, and a 10-OVR step is now worth about
  // +0.13 goals a match on target with the gradient visible in his rating.
  // WIDENED 3 Oct 2026, the mean keeper held where he was. With every keeper's rating the only thing
  // changed between matches, ten OVR in goal was worth 0.10 goals a match -- two saves in a hundred on
  // target, against the three or four that separate a top keeper from a poor one -- and spread over a
  // season it disappeared under the noise, so an 85 and a 65 rated alike. Reading the shot is what
  // separates them: 0.28 s to 0.20 s across the band, with the dive (gkDiveVmin/max) opening the same
  // way, both anchored on League One's average keeper (an 80) so that League One scores what it did.
  // Measured on the same test: 0.19 goals a match and +0.13 of rating per ten OVR.
  gkReactSlow: 0.282, gkReactFast: 0.202,   // seconds, worst keeper to best, from the strike to going
  // THE PART-TIMER (meGkLow): under gkLowAt reflex (a 60-rated keeper) and fully at gkLowAt - gkLowSpan (a
  // 35), on top of the band: gkReactLow seconds later off the mark, gkDiveLow m/s slower across, gkGrabLow
  // and gkSetLow (a share) off his reach, gkCatchLow more to spill, gkPanicLow more goal he thinks he has
  // to cover, and gkBeatLow on how beatable the shooter and the recorder take him to be.
  // gkReactLow 0.08 -> 0.045 and gkDiveLow 0.6 -> 0.1 when the band itself widened (3 Oct 2026): a keeper
  // at the bottom of the band now starts slower, so a 37 keeps the reaction he had rather than paying twice.
  gkLowAt: 82, gkLowSpan: 15, gkReactLow: 0.045, gkDiveLow: 0.1, gkGrabLow: 0.06, gkSetLow: 0.15,
  gkCatchLow: 0.4, gkPanicLow: 0.25, gkBeatLow: 0.25,
  // THE SAVE AS IT HAPPENS (keeper.ts). He no longer guesses a side as it is struck -- that guess,
  // right 34% of the time for the worst keeper and 92-97% for the best, WAS the whole of goalkeeping,
  // and a right guess put him on the shooter's aim. He sets, sees it after his reaction (gkScreen
  // later through a crowd: each body within gkScreenR of his line of sight costs its share), and
  // goes across to where it will cross his line at his dive pace, stretching to full length (gkSpan
  // either side of his centre, arms one way and legs the other) over gkSpanT; beyond his body he
  // grabs gkSaveReachLo-Hi. A ball crossing his line more than gkWideM outside the frame is left, and
  // a ball within gkSetStep of him is taken standing, not dived at.
  gkScreen: 0.12, gkScreenR: 0.9, gkSpanT: 0.2, gkWideM: 0.4, gkSetStep: 0.3,
  // How high he gets a glove to a shot at all (a ball over that at his line has beaten him -- the lob,
  // the dipping shot over a keeper caught off his line), and what the corners cost him at full stretch:
  // every metre above gkZHi or below gkZLo takes gkZCost off his reach, standing nothing.
  gkReachZ: 2.8, gkZHi: 1.7, gkZLo: 0.25, gkZCost: 1.0,
  // A save against a ball nobody shot (a cross, a ricochet) is given up after gkPlanMax seconds.
  gkPlanMax: 3,
  // The open goal, as meShotP prices it: a keeper gkOpenLat off the shot line (past a 0.7 m body
  // allowance) is fully beaten, and a fully beaten goal converts at xgOpenCap decayed with
  // distance. See the keeper block in meShotP for the measurement that forced this.
  gkOpenLat: 2.4, gkOpenReach: 1.3, xgOpenCap: 0.93, xgOpenDecay: 0.015,
  // HOW BEATABLE THE SHOOTER THINKS HE IS. Same bug the pass belief had, and worse: this DECIDED
  // on reflex/99 while the save RESOLVES on meGkSkill, so a striker saw the division's best keeper
  // as 11% different from its worst while the save itself separated them by 55%. Nobody shot
  // differently against a great goalkeeper. On the band the resolution uses, anchored so the mean
  // league keeper (77.4 OVR) keeps the 0.586 everything was calibrated against.
  // Widened 3 Oct 2026 with the reaction and dive spans, by the same 1.64 the save gradient grew, and
  // still anchored on that keeper (gkRefSkill 0.80), so the ordinary keeper's ledger price does not move.
  gkBeatLo: 1.107, gkBeatW: 0.65,
  // The recorder's calibration: P = sigma(xgCal0 + xgCalB * logit(q)), fitted on 7,193 attempts
  // joined to their outcomes by shot id (test/ratings.mjs collects the data). After the open-goal
  // term the raw recorder ran monotonically hot close in and cold from range; through this map
  // every band lands within a few points of what the physics actually converts. Re-fit whenever
  // the shot or keeper physics move.
  // The intercept is raised over the joined fit's -1.135 because the join can only see goals
  // that resolve with a live shot attached: about thirty percent go in off a deflection or a
  // scramble and resolve with none, so a map calibrated to the joined outcomes booked 2.50 xG a
  // match against 3.17 goals. The deflected goal was still created by the attempt that produced
  // it, so its mass is returned to the attempts proportionally -- +0.24 in logit space is the
  // 3.17/2.50 ratio -- and the season's xG ledger balances against its goals.
  // (A rebound bonus keyed on mp._parry was tried here and reverted: post-parry strikes realize
  // 19-31%, not the 82% a bookkeeping artefact suggested -- goals with no live shot fall back to
  // rateGoalXgDef 0.3 in the KEEPER's ledger and had pooled into one measurement band.)
  // Intercept dropped 0.24 in logit space (ln 2.64/3.34) when the keeper's save reach and the
  // loose-ball claim took goals a match from 3.7 to ~2.6 and the recorder kept booking the old
  // conversion. Slope untouched; gkExp re-derived against the new physics the same day.
  // Intercept dropped 0.77 more (2 Oct 2026) when the second brain became the only one: over 200 league
  // fixtures its open-play attempts booked 2.64 xG a match against 1.37 open-play goals, a ledger that
  // had drifted since the September behaviour rebuild and was hidden under a penalty count three times
  // too high. Slope untouched again; the bands land within about ten per cent either side.
  // ...and back up 0.34 the same day when the set keeper's reach came down (gkSetReach) and goals rose
  // to 2.3 a match, and up 0.25 more when the open-play strike was sharpened (shotNoiseOpen/shotElevOpen)
  // and goals went to about 2.9.
  xgCal0: -0.80, xgCalB: 0.468,
  // How fast he throws himself once he has read it, in m/s, worst keeper to best. This is the dive
  // as a MOVEMENT -- it replaced the old dive-as-reach entirely.
  // Real dive launch speed is 4-6 m/s; 9.5 was superhuman late coverage papering over positioning.
  // The compensation is positional: gkOutSkill below, the angle already sharpens with skill
  // through gkPanic, and the cross claim plus the shot-patience term take chances away upstream.
  // ...spread 3 Oct 2026 from 3.5-3.7, about the same mean keeper: a better keeper gets across faster,
  // not just sooner. See gkReactSlow.
  gkDiveVmin: 2.83, gkDiveVmax: 3.83,
  // How far past his own wingspan still counts as barely moving. Inside this he catches it; beyond
  // it he has had to dive, and a dive is a deflection. Pace does not come into that: a rocket
  // straight at his chest is a comfortable take and a gentle one into the corner is a fingertip.
  // Swept against goals: a step past his arms is still a catch. Tighter and every save is a parry,
  // so the box fills with rebounds and scoring runs away.
  // How near his middle it has to hit him to be gathered rather than parried, and how far off that
  // still counts as getting something behind it. Both measured across his body now, not across a
  // dive that no longer exists.
  // gkCatchDive swept against gkParryPush once `dive` began measuring from his CENTRE rather than
  // from the nearest bit of a capsule. 0.55 / 16 was the best of twelve cells at 25.4% conversion;
  // catching more than this did not help, because the goals left are second balls in an empty box
  // rather than shots he failed to hold.
  gkCatchR: 0.14, gkCatchDive: 0.55,
  // A parry is a MIRROR off his hands, and how much of a hand he got on it is how far he had to go.
  // At a comfortable height he gets a firm palm behind it and the ball comes back off him properly;
  // at full stretch it is fingertips and the ball mostly carries on the way it was going. The floor
  // stops a touch at the very limit changing nothing at all, which would score as a save and then
  // go in anyway.
  // The floor is NOT a taste knob. In v' = v - 2*firm*(v.n)n the normal component comes out as
  // (1 - 2*firm)*v_n, so at firm below 0.5 the ball is still travelling the way it came -- goalwards
  // -- and the keeper has "parried" it into his own net. Half is the break-even for a deflection
  // being a deflection at all, so even fingertips sit just above it.
  // How long after a parry a goal is still that shot's goal rather than an own goal, in slices.
  // How much pace a ball keeps when it comes off somebody who was not trying to control it. At 0.35
  // and against this pitch's friction a deflection travelled about three metres and died, which is
  // why 91% of loose balls came free more than eight metres from a touchline and there were 5.5
  // throw-ins a match against a real 40-50 -- the ball simply never got near the line.
  deflectKeep: 0.35,
  // A deflection off a man is not uniform. His body arrived between the ball and whatever he was
  // protecting, so a ball travelling goalward leaves off him biased AWAY from his own net -- the
  // knock target shifts this many metres off the goalward line. Uniform here was worth a goal a
  // match: 63 of 154 no-live-shot goals in 150 matches were deflected crosses and passes rolling
  // in, plus most of the deflected-strike class. Applied only when the incoming ball is moving
  // at his own goal above walking pace, so attacking flicks and neutral squirts stay uniform.
  deflectAway: 3.0,
  // A ball coming at his goal that a defender cannot control, in his own area, deflects physically when deflectPhys is
  // on (match.ts): out along the contact normal at bodyE of the pace it hit him with, keeping deflectTan of the pace
  // along him, deflectJit degrees of shin either way, and up to deflectVz m/s of loop.
  // On since 12 October 2026: own goals 0.01 -> 0.09 a match (real 0.08-0.13, with ogReal), and a few more corners.
  deflectPhys: 1, deflectTan: 0.8, deflectJit: 12, deflectVz: 2.5,
  deflectWin: 12,
  // HOW RECENTLY AN ATTACKER HAD TO HAVE TOUCHED IT for a goal off a defender to be his rather than
  // an own goal. Without this the test was only "was the last touch theirs", which made every box
  // scramble an own goal: 10.5% of all goals against a real 2-3%.
  // Measured at 400 matches a value, ~1,160 goals each: 3 -> 6.45%, 5 -> 3.51%, 6 -> 2.66%,
  // 8 -> 2.33%, standard error under 0.5pp. Six sits in the middle of the real-football 2-3% band.
  // Every goal is accounted for at all four settings -- each one is either credited to a scorer or
  // recorded as an own goal, never dropped.
  ogWin: 6,
  // ogReal: own goals by the real game's rule instead (match.ts, the goal): a deflected shot is the shooter's only if it
  // was on target, and any other ball a defender puts in his own net is his.
  ogReal: 1,
  // The floor was 0.55: every fingertip pretended to be a half-firm palm, which both overdrove
  // weak deflections and made every touch look like a botched save. A real fingertip barely
  // bends the line -- and above gkParrySafe the WHOLE result (mirror and shove) refuses the
  // goalward component: a firm palm does not put the ball in its own net. Below it, a genuine
  // fingertip can still deflect one in, which is the real, rare, deflected own-net goal.
  gkParryFloor: 0.25, gkParrySafe: 0.32, gkLiveV: 8,
  // The chance a sub-gkParrySafe fingertip genuinely beats the hand and keeps its goalward line.
  gkGrazeP: 0.15,
  // A keeper at full stretch, fingertip to toe, is about 1.9 m: gkSpan is the half of that either
  // side of his middle. It opens up with how hard he is going -- nothing at a standstill, all of it
  // at gkSpanV1 -- because a man standing on his line is a body and only a man in the air is a span.
  gkSpan: 0.95, gkSpanV0: 3, gkSpanV1: 6,
  gkHoldOut: 0.5,     // how far in front of him the ball sits while he holds it
  gkHigh: 2.5,        // how high a ball a keeper can still claim; an outfielder is capped at 1.6
  // Where the keeper stands: on the line from the goal centre to the ball, stepping out to narrow
  // the angle. He used to track the ball only 22% laterally, which put him three metres the wrong
  // side of a shot from the left -- invisible while saves were dice, fatal once they were not.
  ...SP,
  gkOutMin: 0.7, gkOutK: 0.08, gkOutShot: 2.5, gkShotZone: 30,
  // Depth is awareness too, and it was skill-flat while only the angle (gkPanic) scaled. A better
  // keeper takes a smarter starting depth -- narrowing the angle is the real-life compensation for
  // not being able to fly 9.5 m/s -- and a poor one hugs his line. Multiplies the resting out2.
  gkOutSkill: 0.35,
  // How far off the centre of his goal he may shade. Clamped to the width of the posts he could not
  // get across to a ball out wide -- he was never actually between it and the goal.
  gkSide: 5.5,
  // The finisher term in meShotP: base + shoot/99 * skill. Anchored at a 75-rated striker
  // (shoot ~0.85 on /99): base + 0.85 * skill = 1.28, the value everything was calibrated against.
  shotFinBase: 0.60, shotFinSkill: 0.80,   // swept 0.18-0.80: no effect on the band gradient
  // HOW A FIXTURE VARIES BETWEEN STAGINGS. lineJit is the most a man's kickoff position may sit off
  // his formation slot, in metres, drawn triangular so the typical offset is about a third of it --
  // his SLOT is untouched, so the shape and everything built on it are unchanged. koTakers is how
  // many of the men highest up the pitch might be the one who rolls it. Both are inert unless meInit
  // is given an rng.
  lineJit: 2.0, koTakers: 3,
  // GF's `panic`: how much wider than the real frame a POOR keeper behaves as though his goal is,
  // as a fraction. It drags him toward the middle and concedes the near post, which is what bad
  // goalkeeping looks like from the stand. 0 makes every keeper position identically.
  // ...cut 30 Sep: at 0.55 a poor keeper bisected a frame half as wide again as the real one, which put
  // him well off his near post -- the post a keeper never gives away, and the one he kept giving away.
  gkPanic: 0.25,
  // Coming for it. A keeper who never leaves his line is as wrong as one who always does: if the ball
  // is loose in or around his box and he gets there first by a clear margin, he goes.
  // He comes for a ball he can actually GET, at a point that is still near his goal. Judged against
  // the ball's current spot he chased balls that were already leaving, and judged by distance from
  // goal rather than by where he would meet it he was lured a long way out and then beaten. He also
  // commits: once he has gone he keeps going, rather than flip-flopping every slice.
  // ...and OUTSIDE his box he sweeps only for a man who would actually be through -- the race
  // being winnable is not a reason to leave the goal when a defender has the runner covered.
  gkRushR: 17, gkRushEdge: 280, gkRushV: 0.98, gkRushHold: 8, gkMaxOut: 18,
  // COMING FOR IT (the keeper in meShape). He goes only when he believes he beats their best man to the
  // ball by gkClaimEdge ms (in his area, a ball he may handle), gkBoxEdge (in his area, feet only) or
  // gkRushEdge (outside it); never when a defender of his gets there gkLeaveMs before anyone; and he gives
  // it up when it has gone gkAbortMs against him with his line still within gkAbortOut behind him. How
  // wrong he can be about a race is gkJudgeMs for the worst keeper, nothing for the best. gkAreaD is the
  // depth of the penalty area.
  gkClaimEdge: 60, gkBoxEdge: 150, gkLeaveMs: 250, gkAbortMs: 250, gkAbortOut: 6, gkJudgeMs: 300, gkAreaD: 16.5,
  // THE CROSS: with the ball wide (gkWideY off the middle) inside gkCrossFrom of his goal he stands
  // gkCrossOut off his line, on his angle but no nearer the post than gkCrossNear from the middle; with a
  // high ball dropping into his area that is not his, gkCrossOut off it and gkCrossTrack of the way
  // across toward where it will be met, at most gkCrossSpan.
  gkCrossOut: 1.2, gkCrossNear: 3.1, gkCrossSpan: 2.2, gkCrossTrack: 0.35, gkCrossFrom: 32, gkWideY: 16,
  // ONE ON ONE: a man through on goal inside gk1v1From is met gk1v1Keep in front of him, no further than
  // gk1v1Max off the line. SWEEPING: with the ball far away he stands gkSweepFrac of his own back line's
  // height off his line, up to gkSweepMax, reached over gkSweepBlend metres beyond the shooting zone.
  gk1v1From: 28, gk1v1Keep: 7, gk1v1Max: 6, gkSweepFrac: 0.25, gkSweepMax: 11, gkSweepBlend: 15,
  // HIS STYLE (meShape): how commanding a keeper is, from his rating (gkStyleSkill per unit of keeper
  // skill off the middle) and his side's line and press (gkStyleTeam). It scales his edge for coming out,
  // how far out he claims a ball in his hands (gkClaimD0 + gkClaimDA x style metres off his line), how
  // high he sweeps and how far he comes in a one-on-one.
  gkStyleSkill: 0.8, gkStyleTeam: 0.35, gkClaimD0: 6, gkClaimDA: 6,
  // THE BALL IN HIS HANDS: a roll or throw only to a man gkFreeR clear of anybody; he holds it gkSettleT
  // slices while his side spreads, unless a free man gkQuickFwd metres up the pitch is on with gkCounterN
  // of theirs caught in our half, when he throws it at once. Opponents stand gkRespectR off him.
  gkFreeR: 7, gkSettleT: 8, gkQuickFwd: 15, gkCounterN: 5, gkRespectR: 9,
  // Holding it he stands and steps gkHoldStep up toward the edge of his area. A ball rolling at him
  // slower than gkPlanV he goes and gets; only a quicker one is saved like a shot.
  gkHoldStep: 2, gkPlanV: 10,
  // The six-yard box, where anything he can handle is his (gkSixD deep, gkSixW either side of the middle),
  // and how many slices a keeper with it at his feet takes before he has to play it.
  gkSixD: 5.5, gkSixW: 9.16, gkFeetT: 2,
  // A ball in the air (over gkAirZ now, or going over gkHigh) needs gkAirEdge ms of lead, scaled by his
  // style like the other edges. He goes to meet a man who beats him to a loose ball only within gkMeetR,
  // arriving no more than gkMeetMs behind him, with the ball below gkMeetZ. A ball plan is dropped once
  // the ball is slower than gkPlanSlow of gkPlanV. A dive gkFlatL long lays him flat (see the probe).
  // Closing a man in on goal, he stops no nearer him than gkCloseStand (brain.ts, one on one).
  gkCloseStand: 1.5,
  // His reaction to a ball loose in his own area, as a share of the ordinary one (ttbChangeMs).
  gkLag: 0.3,
  // A diving keeper who has got where he was going is set again gkResetT later. A ball at his feet is his
  // out to gkKeepR, not the dribbler's touchKeep.
  gkResetT: 0.25, gkKeepR: 2.0,
  // A shot slower than shotOverV, or older than shotMaxT seconds, is a loose ball (match.ts).
  shotOverV: 3, shotMaxT: 4,
  // A keeper going for a loose ball throws himself at it inside gkBurstR (the dive's burst, match.ts).
  gkBurstR: 3,
  // Slices a keeper is kept off the ball he has just parried (everybody else: kickLock).
  gkParryLock: 1, missLock: 1, passDeadV: 7,
  // Set for where their man will take a pass: fully when it is gkRefMs0 away, not at all gkRefMs1 later.
  // Near his line no further outside the post than gkPostOut, gkSideK a metre wider for each metre out past
  // gkOutShot. Going back more than gkBackRun for a dropping ball he runs at gkBackV of his pace.
  // How much of the change in his movement a keeper makes each slice (outfielders: accel, less turnPenalty).
  gkAccel: 0.65,
  gkRefMs0: 250, gkRefMs1: 750, gkPostOut: 0.3, gkSideK: 0.6, gkBackRun: 1.0, gkBackV: 0.85,
  gkAirZ: 1.2, gkAirEdge: 200, gkMeetR: 4.5, gkMeetMs: 300, gkMeetZ: 1.0, gkPlanSlow: 0.75, gkFlatL: 2.5,
  // CATCHING (respond, in match.ts): a ball struck at him more than gkCatchEasy off his middle, quicker
  // than gkCatchV0 m/s, or with men within gkCatchCrowdR of him, is harder to hold -- per gkCatchSpan m,
  // per gkCatchVSpan m/s, gkCatchCrowd a man -- and a keeper's hands take gkCatchLo less gkCatchSkill x
  // skill of that difficulty. What he does not hold he parries.
  gkCatchEasy: 0.35, gkCatchSpan: 0.9, gkCatchV0: 14, gkCatchVSpan: 25, gkCatchCrowdR: 1.5, gkCatchCrowd: 0.3,
  gkCatchLo: 1.15, gkCatchSkill: 0.5,
  // Inside his own area he goes for balls he would reach LATER than an opponent: he has hands, he is
  // bigger than the man, and the alternative is watching it roll in.
  gkBoxR: 16.5,
  // Half the width of the penalty area. Used with gkBoxR to ask whether something happened in it.
  boxHalfW: 20.16,
  // THE PENALTY. spPenBack/Spread put the other twenty on the arc: outside the area, behind the
  // ball and more than 9.15 m off it. spPenAim is how near the post he goes, as a fraction of the
  // half-width. spPenRead is the keeper's chance of going the right way -- he commits before it is
  // struck, so it is close to a coin flip and his rating adds only spPenReadSkill on top.
  // spPenRead swept over 500 penalties a cell in test/pensim.mjs, which stands a match up, awards a
  // penalty and throws the match away -- a penalty happens 0.15 times a match, so measuring it in
  // open play gave six per cell and every figure was four-out-of-five noise.
  //   aim 0.72 / read 0.30 -> 58% scored     aim 0.90 / read 0.10 -> 63% scored, 9% off the frame
  //   aim 0.72 / read 0.10 -> 74% scored, 23% saved, against a real 76/19
  // Aiming NEARER THE POST measured worse, not better: the woodwork takes what the keeper does not.
  // Note this is not "which way he dives" -- with the capsule, a correct read is very nearly a
  // certain save, so this number is really his chance of getting it right AND reaching it.
  // 12 October 2026: 89% scored over 750 open-play penalties (test/specs/setpieces.mjs), the keeper changes of early
  // October and the Dead Ball trait having moved it. Aim 0.72 alone took it to 82%, read 0.25 alone to 87%; together, aim
  // 0.66 and read 0.20 aim at the real 76-77%.
  spPenBack: 10, spPenSpread: 12, spPenAim: 0.66, spPenRead: 0.20, spPenReadSkill: 0.25,
  // WHO TAKES A PENALTY IN A MATCH (setpiece.ts meSPBegin; the user's rule, 23 November 2026): the man who won it this
  // often, otherwise any one of the side's best penPool strikers of a dead ball.
  penWonTakes: 0.5, penPool: 3,
  // A SHOOTOUT KICK READS DIFFERENTLY, and the reason is positional rather than psychological.
  // The numbers above are right for open play and measurably so -- pensim puts an in-match penalty
  // at 73.6% scored and 19.8% saved against a real 76/19 -- but they are right there partly by
  // accident: meSPShape gives the keeper his spot as a TARGET and the kick often arrives while he is
  // still travelling to it, so a read that is too strong is paid for by a keeper who is not set.
  // A shootout removes that. Everyone is reset, the pre-kick is long, and he is stood exactly on his
  // line dead centre every single time -- perfectly set, which is also what the laws require of him.
  // With the same read that produced 28% saves and 63% scored, against a real shootout's 19 and 73.
  // Swept over ~400 kicks a cell: skill 0.25 -> 63.0%, 0.16 -> 66.5%, 0.10 -> 68.3%, 0.05 -> 72.7%.
  spPenReadPk: 0.10, spPenReadSkillPk: 0.05,
  // The manager's order for a shootout's five (match.ts mePkInit): the best taker kept for the fifth kick this often,
  // first with the second best last this often, best first the rest.
  pkBestLast: 0.45, pkBestBoth: 0.2,
  // A shootout kick is walked up to and struck; it does not need the full pre-kick an open-play
  // penalty gets, and at 470 each one cost about thirty-six seconds of real time before anyone
  // touched the ball. Shorter here only -- in-match penalties keep their ceremony.
  // 470 is the open-play ceremony. This is shorter but not absent: it sets the minimum before
  // anyone may strike, which is the pause and the run-up. Cut to 150 there was no wind-up at
  // all -- he arrived and it was already gone.
  // ...and shorter again now the app stages the kick: the carry to the spot and the step-back
  // happen on screen before the engine is armed, so this is pure wind-up from a placed ball --
  // about nine seconds from placement to strike.
  spPenTicksPk: 220,
  // How much of open play's elevation error a SET strike carries. A penalty is a stationary kick at
  // a known target with nobody near him and it should be the most accurate shot in the game; a free
  // kick is struck from further out and over a wall, so it sits between the two.
  // Swept over 500 penalties a cell: 1.00 -> 64.4% scored with 5.2% off the frame (the damage that
  // widening open-play elevation did), 0.55 -> 73.8%, 0.30 -> 78.0%, 0.16 -> 77.8%. Real is 76%
  // scored, 19% saved, 2% woodwork. 0.40 sits between the two cells that bracket it.
  spPenElev: 0.40, spFkElev: 0.60,
  // WHAT A DEAD BALL IS WORTH, because until now it was worth nothing. out.xgS was incremented in
  // exactly one place -- the open-play shot branch in match.ts -- so a penalty and a free kick
  // struck at goal counted in out.shots and in the SCORE, and contributed no xG at all. Dead balls
  // are 20-27% of the shots a side concedes and a deep block concedes disproportionately many, so
  // xGD, the statistic every balance reading in this file rests on, was blind to a fifth of the game
  // and blind unevenly across the styles it was comparing.
  // Both figures are this engine's own measured conversion, not an outside model: the penalty from
  // the spPenRead sweep above (74% scored at the shipped aim and read, against a real 76%), the free
  // kick from the 150-match sweep recorded at the shooting branch in setpiece.ts (9.5% and 9.9% at a
  // standard error of 1.2). They are constants because both are the same shot every time -- a
  // distance model for direct free kicks is the obvious refinement and is not needed to unbias the
  // comparison, which is all this fixes.
  // WHAT IT CHANGED, at 360 blocked fixtures before and after. The behaviour table is byte-identical
  // -- possession, territory, passes, tackles, carries, fouls, and goals a match at 2.74 -- because
  // this is a measurement change and moves nothing on the pitch. Only the xGD column moved, and it
  // moved along exactly the axis predicted: sides that WIN dead balls gained (Vertical Tiki-Taka
  // +0.145, Wing Play +0.109, La Nuestra +0.088, Gegenpress +0.076) and sides that CONCEDE them lost
  // (Park The Bus -0.136, Zona Mista -0.122, Control Possession -0.085, Catenaccio -0.074).
  // The spread went 0.486 -> 0.611, so the old metric was under-reporting the imbalance by about a
  // quarter, and flattering the deep styles specifically. Every balance reading taken before this
  // is biased in that direction; do not compare across the fix.
  spPenXg: 0.75, spFkXg: 0.097,
  // THE FREE KICK AT GOAL (ball.ts meFkStrike; 23 November 2026). He strikes it between spFkVMin and fkV0 + fkVSkill
  // of his skill (never past spFkVMax), with spin fkSpin0 + fkSpinSkill of it to spend (radians a second of swing, and
  // the same figure as top-spin's pull per metre a second of pace), fkCurlLo to fkCurlHi of that as swing and the rest
  // as dip. It has to pass fkWallOver above the heads in the wall. His error: fkAim degrees of heading, fkLift metres a
  // second of lift, fkSpinErr of the spin, each a floor plus what he lacks in skill. He goes for the wall's side of the
  // goal fkNearP of the time, fkAimIn of the way from the middle to the post, between fkZ metres high (near: over the
  // wall and down; far: anywhere). A walled free kick waits spFkWallMaxT slices at most for the ten yards, the wall
  // within spFkWallTol of its marks, the keeper, and fkUpReady of his own men up. The keeper reads gkCurlRead of the
  // swing at the strike, from the worst keeper to the best (keeper.ts). His skill for it is his shooting plus fkDeadK of
  // DEAD BALL (badge), never past fkSkMax. Sized on free kicks staged out of live play, 300 a setting (not on matches):
  // an ordinary taker scores 9% (3% before), the wall takes 26%, the keeper 27%, 21% miss; Dead Ball at level three 15%.
  spFkVMin: 13, spFkVMax: 30,
  fkV0: 17, fkVSkill: 7, fkSpin0: 0.10, fkSpinSkill: 0.22, fkCurlLo: 0.35, fkCurlHi: 0.85, fkWallOver: 0.12, fkWallR: 0.65,
  // RE-SIZED ON MATCHES (cloud run 45080909054, 17,280 of them): as first set a free kick scored one time in ten and
  // there were 0.19 free kick goals a match where real football has about 0.07. Two in three of the kicks arriving
  // over 1.8 m went in wherever they were placed, because the keeper stood two metres out and they dipped over him;
  // he stands on his line now (spFkGkOut) and what scores is the top corner. Staged after, 600 kicks: 5% scored,
  // wall 23%, saved 33%, off target 25%; Dead Ball at level three 11%. Fewer are shot at all (spShootRange 27 to 25,
  // spShootAng 12 to 14).
  fkAim0: 2.8, fkAimSkill: 12, fkLift0: 0.55, fkLiftSkill: 4, fkSpinErr0: 0.08, fkSpinErrSkill: 0.5,
  fkNearP: 0.6, fkAimIn0: 0.45, fkAimInSkill: 0.30, fkZNear: [1.4, 2.2], fkZFar: [0.8, 2.1],
  fkSkMax: 1.15, fkDeadK: 0.75,
  // A BALL SWUNG INTO THE AREA (23 November 2026). A corner, a free kick crossed in and a cross from open play carry
  // side-spin: delSpin0 radians a second for anybody (a metre or so of swing on a corner), plus delSpinDead for each
  // unit of DEAD BALL's skill on a dead one and delSpinCross for each of CROSSER's on a cross, so the big swing is the
  // specialist's. It is flighted to delHeadUnder below the top of the jump of the man it is for (never under crossZ,
  // never over delHeadMax) instead of onto a standing man's forehead, where anybody beside him who jumps higher had it
  // first. In an air duel the defender's chance falls by airSpin for each radian a second of swing on it: the men it
  // was struck for know where it is going.
  // A dead ball is delivered into a defence that has set itself and picked its men up: airSetDef on the defender's
  // chance in the duel for it.
  delSpin0: 0.05, delSpinDead: 0.45, delSpinCross: 0.15, delHeadUnder: 0.2, delHeadMax: 2.45, airSpin: 0.6, airSetDef: 0.55,
  spFkWallMaxT: 100, spFkWallTol: 0.7, fkUpReady: 2, gkCurlRead: [0.8, 0.98], spFkGkOut: 0.7,
  // HANDBALL: how high the ball has to strike him to be arm rather than body, and how often the
  // referee gives it when it does.
  // Measured by forcing handP to 1: the geometry -- a ball striking an outfielder above waist
  // height, inside his own area, off an opponent's touch -- comes up about 1.1 times a match, so
  // 0.06 of them given is the real rate of roughly one handball penalty every fifteen matches.
  // ...and by 2 Oct 2026 the same geometry came up 6.4 times a match on either brain (crosses, blocks and
  // the substep contest all put more balls into bodies at height), so 0.06 gave 0.42 handball penalties a
  // match, a third of them with a red for a blocked shot, and a third of all goals were penalties.
  // 0.0105 is the same one in fifteen matches on today's geometry.
  // handP 0.0105 -> 0.0063 (12 October 2026): handballs gave 0.10 penalties a match, about a third of all of them by then,
  // against a real 0.06 (see MT.boxTackleFoul).
  // ...and 0.0085 the same day, with shotLaneK 0.65: shooting from range instead of carrying it in took penalties scored
  // from 0.19 a match to 0.14; this and MT.boxContactFoul 0.2 put them back at 0.19.
  handMinZ: 0.85, handP: 0.022,
  // How close he gets to a man carrying it in his area before he sets himself. Inside gkSmotherR,
  // so standing him up and taking it off him are the same movement.
  // How far in front of the ball he sets himself when closing a carrier in his area, ON his angle.
  // 1.2 m was tuned when he never actually arrived; once he is given keeper pace and a correct
  // bisector he does, and at 1.2 m the shot is struck inside his own reaction time and beats him
  // every time. Swept 1.2 / 2.2 / 3.2 / 4.5: conversion 15 / 14 / 11 / 14%, and 3.2 also reads best
  // on the angle itself at every percentile.
  gkStand: 3.2,
  // HANDS. In his own area, and only when the last man to touch it was NOT a team-mate, he picks it
  // up -- and once it is in his hands nobody can take it off him. That makes collecting it the
  // safest thing he can possibly do, so he goes for those balls even when he would arrive after an
  // opponent: the alternative is a contest, and this is not one.
  // Outside his own area a keeper is not a footballer. He clears it, or plays it somewhere safe --
  // he has nothing behind him and no hands to use.
  gkSafeOut: 16.5,
  // A parry goes AWAY from goal -- wide and up the pitch. It used to be knocked to a random point in
  // a fourteen-metre square, which is where deflections that made no sense came from: a keeper could
  // palm the ball back toward his own net.
  // A parry REFLECTS: angle in, angle out, about the line from his hands to the ball, plus however
  // hard he pushes it away. It used to be knocked in a fixed "away and wide" direction regardless of
  // where the shot came from, which is why the angles never matched the shot that produced them.
  // gkParryPushV scales the shove with how hard the shot arrived. TRIED AND MEASURED: it does not
  // move the parry-into-net rate at all (15% before, 17% after), so it is off. Whatever is putting
  // parries into the net is not the size of the shove.
  gkParryPush: 16, gkParryPushV: 0, gkParryE: 0.55,
  // And once it is STRUCK he goes where it is actually going. Standing on the goal-centre-to-ball
  // line is the right place to be before the strike; after it he is a post. Measured in isolation
  // the aim point sits about 2.6 m off centre while he stayed on centre, so he was permanently a
  // few centimetres outside his own dive radius and saved essentially nothing from any range.
  gkLineOut: 0.9, gkScramble: 1.25,
  // A keeper smothers. He was excluded from the challenge loop entirely, so a carrier could dribble
  // the ball past him into the six-yard box unopposed -- which is where every shot was coming from.
  // Smother success runs on the keeper's rating through the same band meGkSkill normalises over,
  // not on reflex/99 -- ME_COMPRESS squeezes the raw attribute so badly that a 40-rated and a
  // 90-rated keeper differed by a tenth. Measured before the change: rush episodes ended in a
  // smother 5.6% of the time and in a shot against 55%.
  gkSmotherR: 2.6, gkSmotherP: 0.52, gkSmotherLo: 0.62, gkSmotherSkill: 0.68,
  // THE POUNCE. A keeper facing a carrier in his box attacks the ball the moment a heavy touch
  // puts it outside the carrier's playable reach (gkPounceGap of it) -- but only when he judges
  // he can win the race: his distance against the carrier's, allowed up to gkPounceLo +
  // gkPounceMind * meMind of the gap. Judgement is the skill: a sharp keeper recognises the
  // real chances, a dull one hesitates and stays on his feet.
  gkPounceGap: 0.95, gkPounceLo: 0.55, gkPounceMind: 0.55,
  // ...and when he gets there, HANDS. A keeper claiming an opponent's loose touch on the floor of
  // his own box is diving on it, not toeing it: his reach at a ground ball there is a dive's span,
  // where everywhere else he keeps the strict body radius a shot save demands. Without this the
  // pounce entered races it could not win -- the carrier's re-take always beat a 0.5 m body.
  gkClaimReach: 1.05,
  // ...and his hands ABOVE head height, in his own box, on a ball the opponents delivered: the
  // cross claim. He had bodyR + ballR up there -- 0.51 m, less than an outfielder's header reach --
  // so the six-yard box belonged to whoever attacked the delivery. Slightly wider than the ground
  // claim: arms up and a step of jump. meIntercept's keeper ceiling is gkHigh for the same reason.
  gkClaimAir: 1.15,
  // A live opposing SHOT he plays with his arms along its whole path -- that is what a save is.
  // The body-only rule was measured against through-balls and stands for them; lumping shots in
  // with passes gave him 0.46 m of reach against a strike, which is why 16-25 m converted at 19%
  // on target and the median conceded goal crossed 0.6 m from his body. Not his full claim span:
  // he is reacting to a strike, not gathering a roller -- swept 0.46/0.60/0.70/0.80/1.05 against
  // goals a match. THE LEAGUE'S GOALS DIAL, and it must be set on the full 380-fixture season
  // rather than a 120-fixture sample -- the sample frame ran 0.4 goals hot, so 0.58 measured 2.64
  // there and 2.24 over a real season. Paired on the season fixtures with the foot-reach floor
  // below: 0.44 / 0.48 / 0.52 / 0.58 give 2.75 / 2.60 / 2.40 / 2.24 goals a match, with the top
  // scorer on 25 / 23 / 23 / 22 in thirty-eight. 0.44 is a real league.
  // ...AND IT IS NOT ONE NUMBER FOR EVERY KEEPER. Shipped flat, it handed the worst goalkeeper in
  // the division exactly the arms of the best, and since this reach is most of what a save now is,
  // it flattened goalkeeping itself: measured, a keeper ten OVR better prevented +0.01 goals a
  // match against +0.28 before the reach existed, so no keeper could have a season worth putting
  // on a board -- there was nothing to have. The reach spans by meGkSkill between Lo and Hi, and
  // the league's mean keeper (skill about 0.76) still lands on the 0.44 the goals dial was set at.
  // The span is wide because meGkSkill only runs 0.43 to 0.94 across the keepers in the registries:
  // at 0.28-0.50 the actual spread between the division's worst keeper and its best was 0.11 m and
  // bought +0.07 goals prevented per ten OVR. These put the real spread near 0.19 m with the mean
  // keeper still on 0.44.
  // gkSaveReach is the INFORMATIONAL centre only -- the live pair is Lo/Hi, spanned by meGkSkill.
  // Shifted down 26 Aug 2026 as the completion rework's goals offset: the safer league creates
  // fewer chances, so the keeper gives back what the passing took (about +0.45 goals a match,
  // per the dial's measured ~0.17 per 0.04 of reach).
  // Shifted up 28 Aug 2026 as the fluidity rework's goals offset, the mirror of the 26 Aug move:
  // first touches going in front (ftFwdV) raised shot volume 17% at IDENTICAL conversion-on-
  // target, so the league scores more on pure throughput. The attack got quicker; the keeper gets
  // the reach to answer it. Both ends move together so the keeper spread is untouched. Sized off
  // the dial's measured rate scaled to the new volume (~0.21 a match per 0.04 of reach).
  // ...and nudged again 29 Aug with the goalkeeping rework: real dive speed (gkDiveVmax 9.5 ->
  // 7.0) plus breakaways carried in close cost 0.34 goals a match; the claims and the patience
  // term bought back some, the reach dial covers the rest (+0.055 for -0.29 at the measured rate).
  // ...and back down 29 Aug with the pass-belief refit: honest passing took 0.43 goals out of
  // the league, so the keeper returns 0.3 of the flat reach he was given as the dive-cut offset.
  // The skill terms (gkOutSkill, gkPanic, the claim) are untouched -- only the level moves.
  // CUT 29 Aug: at 0.215/0.645 the arm ring covered so much of the frame that 18.7% of ALL
  // goals went in off the keeper (real: 2-5%) -- every goal-bound ball got a fingertip and every
  // goal read as a parry-in. The save load moves from blanket reach to the read and the
  // reaction (gkReactSlow below), which is what a keeper's rating is supposed to buy.
  // Partially restored once the crossing steer landed: a reach contact now turns the ball
  // round the post instead of carrying it in, so reach reads as saves again, not own-nets.
  // RAISED 30 Sep with the timed contest. The ring used to be tested against the keeper's whole
  // slice of movement at once; he now has to be where the ball is when it is there, and the dive
  // reach below the set keeper's (gkSetReach) never came into play. With open-play finishing
  // recalibrated (shotNoiseOpen) this lands 2.69 goals a match against 2.65 before the rebuild, draws
  // 27% against 25%; parry-ins stay at 3%.
  // ...AND IT IS NOW ONLY THE GRAB. The ring was a radius added to a keeper's body along the whole of
  // the planned dive (keeper.ts), on top of a body already stretched gkSpan either way -- fingertips
  // two metres from his middle, the reach of a man who guesses right being able to save anything.
  // Beyond his outstretched body it is a hand's grab, worst keeper to best.
  gkSaveReach: 0.42, gkSaveReachLo: 0.18, gkSaveReachHi: 0.24,
  // How long after his reaction the arms take to reach full extension. With the ring now on a
  // clock (see reachOf), THIS is what makes a good keeper good: gkReact* sets when he starts and
  // this sets how fast he opens, so the save that separates levels is the one that was always
  // going to be close. A ball arriving inside his reaction beats him whoever he is.
  gkReachSpan: 0.17,
  // The set keeper's reach before he has reacted: gkSetReach, gkSetLo of it for the worst. See reachOf.
  // ...and in the planned save (keeper.ts) it is the whole of him standing: feet, legs and hands spread
  // at a ball he has not yet seen the line of, which close in is the save he makes by being big.
  // 1.6 -> 1.0 (2 Oct 2026), the goals dial now: with the second brain keepers kept out 76% of shots on
  // target against a real ~70% and matches averaged 1.8 goals. At 1.0 they keep out 66% and it is 2.3.
  // Neither the grab (gkSaveReachLo/Hi) nor the dive moved goals; this and the reaction did.
  // 1.0 -> 1.5 (7 Oct 2026) with the rebuilt styles and their managers: the styles make more chances than the
  // old ones did, and matches ran 3.37 goals in both leagues; at 1.25 3.25, at 1.5 2.98 / 3.02 (200 fixtures each).
  // 1.5 -> 1.3 (7 Oct 2026, later) once the styles were balanced and pressing cost more legs: League One fell to
  // 2.60 and League Two to 2.90; at 1.3 they run 2.82 / 3.12 (400 fixtures each, managers on).
  // ...and NOT 1.6 (tried 7 Oct 2026): past 1.5 the dial is a cliff. On the same 180 fixtures a league, managers on,
  // League One / League Two: 1.3 3.19 / 3.08, 1.5 3.24 / 3.18, 1.7 2.57 / 2.79 (1.6: 2.70 / 3.11 on 300 others).
  // League One's better keepers go over the edge between 1.5 and 1.6, League Two's between 1.6 and 1.7, so up there
  // a few points of keeper rating swing a whole league's goals. Why it is a cliff is not traced yet. Keep it on the flat.
  // 1.3 -> 0.85 (12 October 2026), with open-play accuracy (shotNoiseOpen/shotElevOpen) and blocks (blockReach): at 1.3
  // a keeper kept out 77% of what was on target and 80% from inside six metres (real ~70% and ~35%), so shots had to be
  // too accurate and too close for goals to come at all. With the shooter now reading a keeper who fills the goal
  // (gkFillK), the app's Sim All runs 2.71 goals a match in League One, 2.65 in League Two and 2.69 among the top nations.
  gkSetReach: 0.85, gkSetLo: 0.92,
  // ...and a ball squirting off anybody UNCONTROLLED is loose for this many ticks: a ricochet is
  // not a backpass, and mp.flight staying up through a deflection is bookkeeping, not football.
  // 108 of 121 no-live-shot goals crossed the line under 10 m/s with the keeper a step away,
  // frozen by the flight flag and the backpass gate.
  gkLooseWin: 16,
};

export type EngineConfig = typeof CFG;

// A side with no instructions set. The engine owns this rather than importing the app's STRAT_DEF,
// which is what keeps the dependency one-way: the UI imports the engine, never the reverse.
export const NO_INSTRUCTIONS = { passingDir:0, chanceCreation:0, pressingLOE:0, defLine:0, possWon:0,
  approachPlay:0, dribbling:0, creativity:0, timeWasting:0, possLost:0, gkDist:0,
  dlBehavior:0, tackling:0 };

// COHERENCE: BUILT, MEASURED, NOT SHIPPED. The real bug it was aimed at is still here and is worth
// restating, because it explains most of the balance table. This engine's rule is that instructions
// move the SCORES and never the success rolls, and the engine then takes the highest-scoring option
// -- so if the evaluation is honest, the UNMODIFIED choice is already the best one available and
// every instruction by construction makes it pick something it rated worse. The rule was written to
// stop instructions being free buffs and it overshot into making them guaranteed debuffs. That is
// why an all-zero stamp finished mid-table against thirteen designed systems, why damping a weak
// style toward zero improved it by 0.2 to 0.5 goals, and why squad fit -- whose only effect is
// damping toward zero -- measured as a REWARD for not having the players for your system.
//
// The attempt: score each stamp for internal consistency over nine authored axis pairs (a high line
// wants a high press; sit deep and BREAK or hold high and keep it; direct passing wants width and
// early shots), then spend that as its own term in meKickBall's aim cone beside pressure and tempo.
// A side with no instructions scores exactly zero and is byte-identical, which would have made "no
// plan" the floor by construction instead of by being nerfed into one.
//
// Why it is not in the tree: measured blocked, 80 fixtures a style, coherence on against off with
// identical seeds. Correlation between how coherent a style is and what coherence was worth to it
// came out 0.53 with a slope of 0.61 goals -- but exactly ONE style moved in the predicted direction
// above two standard errors (Catenaccio, +0.76), one moved AGAINST it above two (Zona Mista, -0.53),
// and the least coherent style in the game gained nearly as much as the most coherent (Park The Bus,
// +0.45 on a coherence of 0.125). Balanced did not sink, which was the entire point.
// The idea is probably right and the aim cone is probably the wrong channel to spend it through.
// Re-attempt it somewhere with more leverage than pass accuracy, and keep the blocked design.

// A SIDE THAT DRILLS SOMETHING GETS GOOD AT IT.
// This reverses the engine's oldest rule, deliberately. That rule -- instructions move the SCORES
// and never the success rolls -- was written to stop instructions being free buffs, and it worked so
// well that it made them guaranteed debuffs: the engine takes the highest-scoring option, so if its
// evaluation is honest then the UNMODIFIED choice is already the best available and every
// instruction makes it pick something it rated worse. Measured, that is exactly what happened. An
// all-zero stamp finished mid-table against thirteen designed systems, damping a weak style toward
// zero improved it by 0.2 to 0.5 goals, and squad fit -- whose only effect is damping toward zero --
// came out as a REWARD for not having the players for your system.
//
// The design now is the other way round. Setting an instruction is a small competence gain in the
// thing you set, because a side that has drilled something is better at it. Nothing is earned for
// agreeing with yourself, so there is no stacking bonus; what a contradiction does is take some of
// it back. A side with no instructions collects nothing and is therefore the floor by construction,
// which is the point -- "no plan" should be the worst plan, not the safest one.
//
// Spent as effective rating rather than through the aim cone. The first attempt spent it on pass
// accuracy and it had nowhere near enough leverage: blocked over 80 fixtures a style, exactly one
// style of fourteen moved in the predicted direction above two standard errors, one moved against
// it, and Balanced did not sink at all. Rating is the channel this engine actually turns into
// goals, it is already measured at 0.077 goals a point, and meInit spends fit and the style price
// the same way, so it is one code path.
export const ME_AXIS_MAX = { defLine: 2, pressingLOE: 2, passingDir: 2, width: 2, tempo: 2,
  approachPlay: 1, chanceCreation: 1, creativity: 1, dribbling: 1, possLost: 1, possWon: 1,
  tackling: 1, timeWasting: 2, gkDist: 1, dlBehavior: 2 };

// WHICH INSTRUCTIONS FIGHT EACH OTHER. This is an opinion and the only one in the engine -- it says
// what this game thinks good football is, and it is the right thing to argue about. It is used for
// the PENALTY ONLY: a pair that agrees earns nothing, because the two instructions were already
// each paid for on their own.
//   +1  the two agree when they point the SAME way, so opposite directions are the contradiction
//   -1  the two agree when they point OPPOSITE ways
export const ME_CLASH = [
  ["defLine", "pressingLOE", 1],      // press where you defend from, or do neither
  ["defLine", "possLost", 1],         // a high line counter-presses; a deep one drops off
  // Gated to deep blocks only. A side that sits in and then KEEPS the ball is the contradiction --
  // measured on Park The Bus, which wins it in the best counter-attacking position in football and
  // takes 39.6% of its shots from turnovers against a neutral line's 44.1%. The mirror is not true:
  // winning it high and going straight at them is what a high press IS, not a contradiction, and
  // an ungated rule charged Vertical Tiki-Taka three rating points for pressing properly.
  ["defLine", "possWon", -1, "neg"],
  // Gated to DIRECT only. Playing it long and then insisting on building from the back is the
  // contradiction. Short passing into space is not -- it is the whole of what "vertical" means in
  // vertical tiki-taka, and an ungated rule charged that style for being itself.
  ["passingDir", "approachPlay", 1, "pos"],
  ["passingDir", "chanceCreation", 1],// hit it long and shoot early, or work it in patiently
  // Gated to SHORT only. Combining in tight spaces needs licence, so short-and-disciplined is the
  // contradiction. Direct-and-expressive is not: getting it wide for a winger to beat his man is
  // Wing Play, and the ungated rule charged it three rating points for having wingers.
  ["passingDir", "creativity", -1, "neg"],
  // Gated to HIGH press only. Pressing high while staying on your feet is the contradiction -- you
  // arrive and then decline to win it. The mirror is not a contradiction, it is Cholismo: a
  // mid-to-low block that bites the moment you enter it is how Simeone's football works, and the
  // ungated rule charged that style three rating points for its own signature. Measured with the
  // charge still on: tackling +1 was worth +0.46 goals to Cholismo across a twelve-style field.
  ["pressingLOE", "tackling", 1, "pos"],
];
// REMOVED, both of them my error rather than the stamps':
//   approachPlay vs dribbling -- the single largest clash in the table at -3.00, charged to Park The
//     Bus and Second Ball for playing into space with disciplined dribbling. Balls into space are
//     for RUNNERS. Hit it into the channel, run onto it, do not try to beat a man. Coherent.
//   passingDir vs width -- charged for being direct and narrow, which is a long ball through the
//     middle to a target man. That is Route One, not a contradiction.

// Rating points a side earns for how far it commits, minus what its contradictions cost. Positive
// for any consistent plan, zero for no plan, and negative only for a genuinely self-defeating one.
export function meDrill(st) {
  if (!st) return 0;
  let commit = 0, clash = 0;
  for (const k in ME_AXIS_MAX) {
    const v = (st[k] || 0) / ME_AXIS_MAX[k];
    commit += Math.abs(v);
  }
  for (const [a, b, w, gate] of ME_CLASH) {
    const va = (st[a] || 0) / (ME_AXIS_MAX[a] || 1), vb = (st[b] || 0) / (ME_AXIS_MAX[b] || 1);
    if (!va || !vb) continue;
    // Some rules only run one way -- see the notes on each. "neg" fires only when the first axis is
    // set low, "pos" only when it is set high.
    if (gate === "neg" && va >= 0) continue;
    if (gate === "pos" && va <= 0) continue;
    clash += Math.max(0, -w * va * vb);        // only the disagreements; agreeing pays nothing
  }
  // NEGATIVE OR ZERO, never positive. A side that has drilled a full system plays at its rating; one
  // that has drilled nothing plays below it. Expressed as a penalty rather than a bonus on purpose:
  // a bonus inflates real styles above what their squad is worth, which breaks the rule that squad
  // quality should outweigh system, and that ceiling is what stopped the effect being pushed hard
  // enough to matter. Nothing here lifts anybody -- it only declines to penalise the committed.
  const drilled = Math.min(CFG.drillCap, commit * CFG.drillOvr) - clash * CFG.clashOvr;
  return (Math.max(0, drilled) - CFG.drillCap) * CFG.indecision;
}

// WHAT A STYLE IS TRYING TO DO, rather than what it prefers.
// The engine scores every option with one global utility and takes the argmax, and that utility is
// well calibrated and exactly ONE MOVE DEEP. Those two facts together are why a side with no
// instructions finished mid-table against thirteen designed systems: it plays the argmax of the
// engine's own definition of good football, and every instruction moves it off a maximum. No
// coefficient fixes that. It is the shape of the thing.
//
// It is also why possession football cannot move the ball. A short-passing side gains 5.3 m of
// ground per forward pass where Gegenpress gains 14.0, because a greedy scorer looking at eight
// metre options takes the safest one and the safest one is sideways. That pass is not wrong -- a
// square ball is the first move of a switch, a cutback, a third man through the seam -- but its
// worth lives three actions later and a one-move utility cannot see three actions later.
//
// A pattern is that missing knowledge, and it is what a tactical system actually is: the manager
// knows what comes next and the player choosing greedily does not. Nine zones, three depth bands by
// three lateral, in attacking orientation. A pattern says moving the ball from this zone to that one
// is worth more than it looks. Balanced declares NOTHING, plays one move deep, and is last by
// construction rather than by penalty.
export function meZone(dGoal, y) {
  const depth = dGoal < 35 ? 2 : dGoal < 70 ? 1 : 0;   // 0 own third, 1 middle, 2 final
  const lat = y < 20.4 ? 0 : y > 47.6 ? 2 : 1;         // 0 left, 1 centre, 2 right
  return depth * 3 + lat;
}
// [fromZone, toZone, worth 0..1]. Zones: 0-2 own L/C/R, 3-5 middle L/C/R, 6-8 final L/C/R.
// EXTENDED FOR CONTROL POSSESSION ALONE, and the two reversions are the finding. The extension
// was authored for all three circulation styles -- deeper sequences being the one channel with a
// positive record (+89% progression, +104% box entries on the first pattern pass) -- and the
// paired probes kept exactly one third of it:
//   Control Possession: the carousel legs (3->6, 5->8 advances, 6->7, 8->7 half-space entries)
//     bought 12% more box entries at +0.02 goal difference, arrival for free. Kept.
//   Tiki-Taka: the identical legs read -0.21 to -0.35 in two doses. It is the narrowest style in
//     the game and width -1 pulls its men off the very wings the patterns aimed at, so the balls
//     went to nobody. Do not hand the narrow style wide patterns; its shipped table already IS
//     its optimum. Reverted whole.
//   Zona Mista: seam releases (3->7, 5->7) read -0.03 against a se of 0.10. A knob that reads as
//     noise is a knob that should not exist. Reverted whole.
//   All three: the own-third play-out legs (1->4, 0->3, 2->5) at 0.5-0.6 gained CP 36% forward
//     metres and cost 0.22 a match -- ambition out of the defensive third flips marginal balls
//     under the press, and a turnover there feeds the transition economy at 0.167 xG a shot.
//     Ambition is priced only where its failures are cheap: the opponent's half.
// The outward halves 4->3 and 4->5 stay absent everywhere, because pricing both directions of the
// carousel pays perpetual ping-pong, and that is a bribe to the objective rather than a plan.
export const ME_PATTERN = {
  // Combine through the middle, and switch to move them before you do.
  tikitaka:      [[4,7,1.0],[3,5,0.6],[5,3,0.6],[3,4,0.5],[5,4,0.5]],
  possession:    [[4,7,0.9],[3,5,0.7],[5,3,0.7],[3,4,0.5],[5,4,0.5],
                  [3,6,0.5],[5,8,0.5],[6,7,0.8],[8,7,0.8]],
  lanuestra:     [[4,7,0.9],[3,4,0.6],[5,4,0.6],[6,7,0.6],[8,7,0.6]],
  // Straight through the seam, fast.
  verticaltiki:  [[4,7,1.0],[3,7,0.8],[5,7,0.8],[1,4,0.5]],
  gegenpress:    [[4,7,0.9],[6,7,0.8],[8,7,0.8],[3,7,0.6],[5,7,0.6]],
  // Get it wide, then cut it back. The cutback is the whole style and nothing priced it.
  wingplay:      [[4,6,0.8],[4,8,0.8],[6,7,1.0],[8,7,1.0],[3,6,0.5],[5,8,0.5]],
  // Skip the midfield entirely; win what comes off it.
  routeone:      [[1,7,1.0],[4,7,0.8],[0,6,0.6],[2,8,0.6]],
  secondball:    [[1,7,0.9],[4,7,0.7],[6,7,0.7],[8,7,0.7]],
  // Absorb, win it deep, release into the channel.
  catenaccio:    [[1,6,0.9],[1,8,0.9],[0,3,0.6],[2,5,0.6],[4,7,0.5]],
  counterattack: [[1,7,1.0],[3,7,0.8],[5,7,0.8],[1,6,0.7],[1,8,0.7]],
  parkthebus:    [[1,6,0.8],[1,8,0.8],[0,3,0.5],[2,5,0.5]],
  cholismo:      [[1,4,0.6],[4,7,0.8],[3,7,0.5],[5,7,0.5]],
  zonamista:     [[4,7,0.7],[1,4,0.6],[3,4,0.5],[5,4,0.5]],
  // balanced: deliberately absent. No plan, no lookahead.
};
// Flattened once at module load: from*9+to -> worth.
export const ME_PAT_MAP = Object.fromEntries(Object.entries(ME_PATTERN).map(
  ([k, rows]) => [k, new Map(rows.map(([a, b, w]) => [a * 9 + b, w]))]));

export const DEFAULT_OVR = 60;

// THE MANAGER ON THE TOUCHLINE. Every instruction in this engine is read fresh off s.strategy on
// every tick, in brain, decide, match and setpiece alike -- and until now nothing ever wrote to it.
// meStrategyFor ran once at kickoff and that was the side's football for ninety minutes. A team
// losing 0-1 at 85 played exactly as it had at 0-0 in the first minute: it never pushed the line up,
// never went more direct, never stopped running the clock down. Protecting a lead did not exist
// either, which is the likeliest reason the two styles built to do nothing else sit at the bottom of
// the balance table. Catenaccio and Park The Bus had no mechanism for the one thing they are for.
//
// ds and as are MINUTES OF SHIFT on the clock a side reads, lifted from the abstract sim's autoTac
// so the fourteen styles keep the reactions they were tuned with. ds positive means this style
// starts protecting a lead that many minutes earlier than neutral; as positive means it starts
// chasing that many minutes earlier. ceil and floor cap how far it will ever go either way, so Park
// The Bus will not throw everybody forward however far behind it gets and La Nuestra will not park.
// bias is where the style leans with the game level.
export const ME_CHASE = {
  gegenpress:   { ds:-12, as: 10, ceil:2.0, floor:-1.5, bias: 0.15 },
  verticaltiki: { ds: -6, as:  6, ceil:2.0, floor:-1.5, bias: 0.15 },
  wingplay:     { ds: -5, as:  5, ceil:2.0, floor:-1.2, bias: 0.20 },
  lanuestra:    { ds:-14, as: 11, ceil:2.3, floor:-1.0, bias: 0.20 },
  secondball:   { ds: -3, as:  6, ceil:2.0, floor:-1.5, bias: 0.05 },
  routeone:     { ds:  0, as:  5, ceil:2.0, floor:-1.5, bias: 0.00 },
  balanced:     { ds:  0, as:  0, ceil:2.0, floor:-2.0, bias: 0.00 },
  tikitaka:     { ds:  3, as: -5, ceil:1.6, floor:-1.5, bias: 0.10 },
  possession:   { ds:  6, as: -8, ceil:1.6, floor:-1.5, bias: 0.00 },
  cholismo:     { ds: 10, as: -6, ceil:1.6, floor:-2.0, bias:-0.20 },
  zonamista:    { ds: 12, as: -8, ceil:1.5, floor:-2.0, bias:-0.25 },
  counterattack:{ ds: 15, as: -8, ceil:1.3, floor:-2.0, bias:-0.40 },
  catenaccio:   { ds: 18, as:-10, ceil:1.2, floor:-2.0, bias:-0.50 },
  parkthebus:   { ds: 20, as:-12, ceil:1.0, floor:-2.0, bias:-0.60 },
};

// Intent is one scalar, positive to chase and negative to protect, and these turn it into football.
// Chasing is the line up the pitch, the press up with it, the ball forward faster, shots taken
// earlier and the clock left alone. Protecting is the line dropped, the press pulled off, the tempo
// killed and the clock run down. One step of defLine is six metres of block (CFG.blkDefLine), so a
// hard chase at 1.5 lifts the line about four metres and a side protecting at -1.0 drops it under
// three: a real shift in where the team stands, not a wholesale change of identity.
//
// Deliberately a shift in WHERE THE TEAM STANDS AND WHAT IT LOOKS FOR, never a multiplier on
// anything that resolves. Pushing up has to be genuinely beatable in behind, and here it is, because
// the space is simulated. That is the one thing the abstract sim could never have priced honestly,
// and it is why this belongs on the positional engine rather than being ported onto the old one.
export const ME_CHASE_W = {
// TRIED AND REJECTED: width 0.40 and possLost 0.45 on the chase, meant as the exposure a desperate
// side leaves behind it -- wide men gone and no drop-off when it loses the ball. Both read as
// exposure and neither is. Over 400 fixtures with the first seventy minutes held bit-identical, they
// cost the chaser 0.054 goals SCORED (0.313 down to 0.259) and moved his goals against by 0.007,
// which is nothing. width widens crowdR at brain.ts:673, so a wider side engages the ball over a
// bigger radius rather than being stretched thin by it, and possLost positive is a counter-press,
// which wins the ball back instead of conceding the break. Two axes that sound like a gamble and
// score like a downgrade.
  atk: { defLine: 0.45, pressingLOE: 0.40, passingDir: 0.35, tempo: 0.40,
         chanceCreation: 0.30, timeWasting: -0.80 },
  def: { defLine:-0.45, pressingLOE:-0.30, tempo:-0.35, timeWasting: 0.80 },
  on: true,     // the A/B switch. The harness flips this to measure chasing against not chasing.
  // Ships at 0, which is every minute of the match. It exists because the obvious A/B is not a valid
  // one: chasing starts long before the seventy-minute mark you want to measure from, so by then the
  // two arms have already diverged and "the side behind at 70" is a DIFFERENT SET OF MATCHES in each
  // (278 against 302 on the first run). Holding the layer off until the snapshot makes everything
  // before it bit-identical, so the arms share one population and the window is a clean comparison.
  fromTick: 0,
  urg: 0.60,    // must-win adds to intent, dead rubber subtracts. Stakes reach the pitch here.
  form: 0.25,   // a side on a run is marginally braver. Small on purpose: form was always ~2%.
  every: 48,    // ticks between decisions, which is one football minute at ME_MATCH_TICKS over 90.
  slew: 0.34,   // fraction of the gap closed per decision, so a change takes about three minutes.
};
// MEASURED, 400 fixtures, identical clubs, styles and seeds, chasing live from the first minute:
//   goals per match          2.82 -> 2.85    it is a reaction, not a goal-printer
//   goals after 70 minutes   0.66 -> 0.58    FEWER, because the side in front now sees it out
//   draws                   22.8% -> 25.0%   real football sits around a quarter
//   four goals or more      30.3% -> 29.5%   the tail does not bloat
//   behind at 70, rescues it  5.8% -> 12.6%  real football is 12 to 15 per cent; 5.8 was nonsense
//
// One thing this does NOT do, and it is worth writing down because two rounds of work went into
// trying: chasing does not cost the chaser goals at his own end. Holding the first seventy minutes
// bit-identical so both arms shared one population, a trailing side that pushed conceded 0.44 -> 0.34
// LESS, and it made no difference which axes did the pushing -- the block half and the on-the-ball
// half each bought about the same drop on their own. The mechanism is possession: a side that
// attacks more has the ball more, and it cannot concede while it has it. Adding exposure did not
// touch it and only cost goals at the other end (see the rejected width/possLost note above).
// That is not a bug to fix here. Chasing SHOULD beat not chasing when you are behind -- nobody sits
// back at 0-1 with fifteen left -- and the trailing side still ends the last twenty net negative
// even at full tilt. If anything is undermodelled it is the counter-attack, which is an engine
// question and a much larger one than the touchline.
//
// PLAYING AT HOME. The abstract sim made this a three per cent bump to effectiveness, and the first
// positional adapter carried that over as HOME_ADV_OVR on every player of the favoured side -- which
// says a crowd makes the goalkeeper better at saving and the striker better at finishing. It does
// not. What a crowd does is push one side up the pitch and pin the other one back, so that is what
// this is: the home side defends from further forward and presses from further forward, the away
// side sits deeper and plays slower. Nobody gets better at football.
//
// Applied in meInit before the kickoff instructions are stamped, so it lands on the baseline the
// touchline manager works out from and a chase stacks on top of it rather than replacing it. Kept
// out of the fit damping on the same reasoning as the chase: where you play is not a claim about
// whether your squad suits the system.
//
// TRIED AND REJECTED: the territorial version, host pushed up the pitch and visitor pinned back.
// It is the obvious model of a home crowd and it does NOTHING. Swept at 0.10, 0.20, 0.30 and 0.45
// over 320 blocked fixtures a row, every magnitude landed inside one standard error of zero with no
// monotonic response: -0.016 goals at the setting meant to be worth a third of one. The reason is
// that pushing up and dropping off are BOTH defensive gains in this engine (see the chase note
// above, where each half of the block bought the same drop on its own), so tilting the two sides in
// opposite directions cancels. A visitor made cautious instead was worth +0.113, and both together
// +0.075, which is worse than either alone; all three sit inside their own error.
//
// What is left is the host playing with its tail up, quicker and shooting earlier, and the referee.
// The rating nudge that used to sit beside the tilt said a crowd makes every man on the pitch
// better. It had also drifted: its three points were calibrated at +0.36 goals and, measured again
// on 26 September 2026, came to +0.62 a match, nearly twice real football, because the rating
// channel grew under it (the style-fit rework spends fit as rating too). It is gone.
//
// THE REFEREE. The marginal call goes the host's way: the visitor's challenges are whistled and
// booked a little more readily and the host's a little less (`ref`, a fraction each way, on the foul
// roll and the discretionary cards in match.ts); a denied goalscoring chance is the law and is left
// alone. Measured with test/homeadv.mjs, every ordered NL1 pair once a cycle, 1,520 matches an arm,
// host goal difference, team strength cancelling across the two orders:
//   neutral venue          -0.023 (se 0.050)   37.0/25.5/37.5   the harness itself is fair
//   tilt alone             +0.113 (se 0.052)   40.8/24.1/35.1
//   tilt + ref 0.30        +0.163 (se 0.051)   fouls 7.1/11.9 a side, yellows 1.0/2.4
//   tilt + ref 0.60        +0.215 (se 0.050)   fouls 4.2/14.3, yellows 0.6/3.3
//   tilt + 3 ovr (old)     +0.621 (se 0.051)   49.3/24.1/26.6
// The referee buys about 0.017 goals per 0.1 of lean, and the foul count goes lopsided long before
// it buys much: +0.18 needed a visitor committing twice the fouls and three times the cards. 0.15 is
// where it still looks like refereeing, a quarter more fouls and half again the cards against the
// host, for about +0.14 overall. A deliberate nerf, chosen over matching real football. Confirmed
// on its own run of 1,520: +0.145 (se 0.052), 39.7/25.4/34.9, fouls 8.3/10.7, yellows 1.3/2.0.
//
// k scales the whole thing, tilt and referee together, so it is one dial.
export const ME_HOME_ADV = {
  k: 1,
  ref: 0.15,
  host:  { chanceCreation: 0.50, tempo: 0.50, passingDir: 0.40 },
  guest: {},
  // 2 Oct 2026, the second brain. The tilt above only opened the host up: on 380 NL1 matches an arm it
  // came to +0.01 host goal difference with the visitor scoring more, and the `ref` lean never reached
  // the second brain's foul roll, so hosts committed MORE fouls (9.3 / 8.4). tiltK 0 retires the tilt;
  // refRoll is the referee at the foul roll (mind/duel.ts) and `duel` the crowd behind the host in a
  // 50-50, on his chance of winning it: 0.04 measured +0.09, 0.08 +0.49 (47/24/28), 0.06 is aimed at a
  // real +0.3. `nerves` (the visitor misjudging more) measured nothing and stays at 0.
  // 24 Nov 2026: refRoll is read only with the old referee switched back on (globalThis.__refOff). The referee is a
  // man on the pitch now and the crowd works on his doubtful calls: referee.ts ME_CALL.homePull.
  // duel 0.06 -> 0.072 with it: the referee's share of the home advantage is smaller now that the crowd moves only his
  // doubtful calls, and this dial makes it up. Cloud, 3,040 League One matches an arm on the same fixtures (run
  // 45305381212), host goal difference: the old game +0.116 (se 0.032), the new at 0.064 +0.077, the new at 0.072 +0.113.
  // (duelOld is what the old game switched back on plays with: globalThis.__refOff.)
  // 24 Nov 2026, later: `duel` is now only on his chance of winning it (mind/duel.ts pWin), no longer in the chance he
  // believes he has, which had the host trying 23.3 tackles a match to the visitor's 7.1. Cloud, 3,040 League One
  // matches an arm (runs 45332817745 and 45332817448), host goal difference / xG difference / tackle % host-visitor:
  //   as it was, 0.072     +0.113 / +0.170 / 71-60      neutral ground   +0.029 / +0.031 / 66-66
  //   pWin only, 0.072     +0.086 / +0.103 / 74-58      0.100            +0.093 / +0.111 / 76-55
  //   0.130                +0.113 / +0.109 / 79-52      0.160            +0.073 / +0.118 / 82-49
  // On pWin alone the dial buys next to nothing in xG and only widens the gap in tackle %, so it stays at 0.072.
  // 25 Nov 2026: the user, "Remove the 1 on 1 thing. Just have the ref one." The duel edge is off; the host's advantage is
  // the referee's doubtful calls alone (referee.ts ME_CALL.homePull, and the card lean above).
  tiltK: 0, nerves: 0, duel: 0, duelOld: 0.06, refRoll: 0.15,
};

// SQUAD FIT, SPENT AS RATING. computeStyleFit says how well the squad can carry out the system it
// has been given: 1 when its strength sits where the system needs it and the shape supplies the
// bodies, below when it does not, a little above when it is built for exactly this. It used to be
// spent by damping the instructions, which only ever said how LOUDLY a side played its stamp; see
// meStrategyFor for what that measured. Rating is the channel the engine turns into goals (about
// 0.09 a point, the same path the drill and the crowd already use), so it goes there, two-sided.
// ovr is rating points per unit of fit. The band is clamped so that a system the squad cannot
// supply at all costs exactly the drill floor -- as bad as no plan, and no worse -- and a squad
// built precisely for its system plays up to eight points above itself.
export const ME_FIT = { ovr: 40, lo: 0.75, hi: 1.20 };

// PLAYER BADGES. A rating is all a player is made of (attributes.ts, meAttrs): two 75-rated centre-backs are the same
// man. A badge is what he is known for, one notch past what his rating gives him in one thing, so a squad can suit a
// style without anybody authoring a number for every player every year. Each is a fixed effect, the same for everyone
// who has it, and a player without badges plays exactly as before. Attribute badges add to the attribute (8 points is
// what about thirteen points of rating buys in that one skill); the rest act on the mechanic they name: acceleration
// (acc) and stamina drain (drain) multiply, passing badges add to the strike's technique for their kind of ball
// (meTech's scale, 0.2 = 8 points), mind and aware to meMind and mindAware, block and claim are metres of reach, cmd is
// the keeper's command of his area, foul multiplies the chance a challenge is a foul, range is metres of shooting range,
// farShot the finish beyond 18 m, and dead the set-piece strike (attr/99 scale).
export const ME_BADGES = {
  // Sized 7 Oct 2026 to about three rating points for each player who carries it (one rating point on one player is
  // about 0.012 xG a match), from a factorial run of 10,080 matches with every badge on its natural positions. Where
  // the skill barely moves a match in this engine, the badge is capped at about two and a half times its first size and
  // falls short: Short Passing, Crosser, Trickster, Long Shot, Vision, Composed, Blocker, Disciplined and Strong. Those
  // wait on the engine rewarding the skill, not on a bigger number.
  // AS TRAITS (user, 7 Oct 2026): "some of these just read as straight buffs instead of badges that highlight special
  // player traits". Each now changes what the man CHOOSES to do -- a habit in his decisions, his runs, his pressing or
  // his positioning -- and keeps a skill edge only where the trait is itself a skill. Habit fields: run (added to his
  // role's run weights, roles.ts), press (his role's appetite to press first), chase (metres further out of his zone
  // he will go to press), dash (decision units for running with it into open grass), passLen (metres added to the
  // pass length he likes), safe (share more he minds losing it), switchW (decision units for a switch), crossDeep
  // (metres further from the byline he crosses from), crossW (decision units for a cross), farW (decision units for
  // a shot from range with room), shortW (for a short ball to feet), runnerW (for a pass to a man on a run), early (share off the bar for playing it
  // early or first time), ftShot (share off the bar for shooting first time), calm (share of the pressure he does not
  // let hurry him), noPanic (what a clearance or the ball into touch costs him), aimAir/aimLong (what a team-mate's
  // cross or long ball to him is worth more), spAir (weight as the
  // target of a corner), recvPress (share of his marker team-mates discount), wantIt (what a ball into him under pressure
  // is worth more to them), gkSweep (times how far the keeper sweeps behind his line), tkBar (on his bar to go into a tackle),
  // lane (how far he leans off his man into the passing lane), jump (ms less of a head start he needs to go for a
  // pass in flight), blockLane (he gets into the line of a shot),
  // setTaker (he takes the set pieces), place (metres his kind of ball lands away from the receiver's marker), read (share
  // of his misjudgement gone with time, space and several options), lineReflex (reflex points on his line, gone 7.5 m off it),
  // crisp (share of the receiver's first-touch difficulty gone on his kind of ball: into the right foot, in his stride),
  // readLook (share of read that also lengthens his look two moves ahead), crispRun (crisp, on any ball to a man on a run).
  // Measured: read at full strength took Vision from +0.6 to -2.7 (cloud, 10,080 matches) -- a man who follows this
  // engine's own values without error repeats their mistakes, so a share of his judgement noise stays.
  // ONE POINT BUYS ABOUT THE SAME EVERYWHERE (22 November 2026, before the traits were dealt again; asked, the user: yes).
  // Measured on the man who carries one (cloud runs 45055086971 and 45059646100): Composed 1.9 to 2.1 rating points and
  // Short Passing 1.8 for one point, First Touch 0.2, Trickster 0.0 and Incisive 0.4 for two. Composed and Short Passing
  // are about halved (at level three Composed is what it was at one). First Touch also shrugs off the man on him and the
  // challenge, Trickster rides tackles and draws fouls, Incisive is read late: the levers the same runs showed are
  // worth something, where a higher touch or dribbling figure was worth nothing. Not measured since.
  // EVERY TRAIT MEASURED AGAIN, 23 November 2026 (user: "the bare minimum is that all positive traits add OVR and all
  // negative traits subtract OVR"): cloud runs 45069957270, 45072401985 and 45074579913, 16,800 matches each, both sides
  // of a match carrying their own placements (test/specs/traits4.mjs to traits6.mjs). Forty-eight of fifty-one read
  // clear of the noise on the right side. Strengthened between the runs, each read as nothing first and clear after:
  // Alert (now also tight and position, the mirror of Unaware), Slick (place), Vocal (the men near him pick up a runner
  // sooner, mind/team.ts MT.callTight), Elusive (ride), Predatory (shoot, ftShot), Unselfish (plate: the shot off his pass
  // is easier, match.ts mePlay), Aerial (air 22 to 28), Erratic (judge), Firm (wrists 0.7 to 1). Dead Ball's free kick
  // read as a loss in all three; the free kick was rebuilt after them (ball.ts meFkStrike) and on staged kicks the trait
  // now takes it from 9% to 15% scored, not yet measured over matches. Right side but not clear: Crosser (+0.4 on the man over two runs) and
  // Quick (+0.8 over three). DESIGN.md has the table.
  rapid:       { pace: 20, run: { behind: 0.5 } },     // the runner in behind: goes beyond their last line, and wins the race
  quickstep:   { acc: 1.05, dash: 0.03 },              // the burst: runs with it into any grass in front of him
  relentless:  { drain: 0.5, press: 0.35, chase: 10 }, // presses first, further from his post, and keeps going all match
  aerial:      { air: 28, aimAir: 0.1, spAir: 5 },    // the aerial threat: crosses and corners are aimed at him
  strong:      { strength: 20, aimLong: 0.06 },        // the target man: long balls go up to him and he holds them up
  firsttouch:  { touch: 20, recvPress: 0.8, wantIt: 0.02, resist: 0.6, ride: 0.08 }, // wants it under pressure: team-mates find him even when he is marked
  trickster:   { drib: 0.35, ride: 0.1, draw: 0.3 },                      // takes men on: feints, cuts, the knock past a man
  tikitaka:    { pShort: 0.28, passLen: -6, safe: 0.1, shortW: 0.01, place: 0.45, crisp: 0.45, touch: 10 }, // keeps it short and simple, into the right foot, and takes it already knowing the next one
  incisive:    { pThru: 0.33, place: 0.8, crisp: 0.2, disguise: 0.12 }, // the ball into a runner's path and over the top, away from his marker
  longball:    { pLong: 0.43, passLen: 12, switchW: 0.03, place: 1.2, crisp: 0.8, touch: 12 }, // goes long: switches and diagonals, dropped onto the receiver's foot
  crosser:     { pCross: 0.6, crossDeep: 12, crossW: 0.02 }, // crosses early, from deep
  // FINISHER, LONG SHOT AND PREDATORY CUT TO ABOUT A THIRD (23 November 2026). Five League One seasons on the cloud (run
  // 45086062957) against two with every trait stripped (45088260537): Finisher at level three took Hawthorne from 26
  // goals a season to 44 (56 in one), at level two it was worth six to eight to a striker, Long Shot three with Dead
  // Ball took Szabo from 16 to 30, and the league had three to five men on thirty goals where it had none or one.
  // Sized for the best striker's Finisher to be worth about five goals a season, not eighteen. (shoot 14, box 0.5,
  // ftShot 0.6; range 10, farShot 0.35; poach 0.8, box 0.4, shoot 5, ftShot 0.3 before.)
  finisher:    { shoot: 5, run: { box: 0.25 }, ftShot: 0.25, dipF: 1 }, // gets into the box and hits it first time
  // LONG SHOT CURLS IT (23 November 2026; the user: "make long shot give holders the ability to curve shots outside of
  // the box. Also make them more likely to attempt long shots"). From outside the box his strike carries curl rad/s of
  // spin (ball.ts bsp), started at the keeper and bending away into the corner he picked; the keeper reads part of the
  // swing as it is struck (gkCurlRead) and the rest is what beats him. More often from range because the curled shot is
  // worth more (curlP, mind/decide.ts), not by a flat urge: range 8 and farW 0.08 measured no better than nothing, the
  // goals the curl added given back on shots he should not have taken.
  longshot:    { range: 6, farShot: 0.15, farW: 0.03, curl: 0.5, curlP: 0.6, dipL: 1, farM: 1.7, edge: 1 }, // shoots from distance whenever he has room, and curls it
  deadball:    { dead: 0.2, setTaker: 1 },             // takes the corners and the free kicks, and is one of the few who take penalties
  vision:      { aware: 0.5, early: 0.5, runnerW: 0.015, read: 0.6, readLook: 0, crispRun: 0.6, touch: 15, see: 0.4 }, // reads it better with time and options, receives it knowing the next ball; early to a runner
  composed:    { mind: 0.1, calm: 0.55, noPanic: 0.02 },  // pressure does not hurry him: he keeps playing forward, strikes it clean, never panics it away
  tackler:     { tackle: 6, tkBar: -0.12, foul: 1.4 }, // dives in, early and often, and gives away fouls for it
  interceptor: { position: 7, lane: 2, jump: 200 },    // leaves his man to sit in the lane, and gambles on cutting it out
  blocker:     { block: 0.5, blockLane: 1 },           // gets into the line of the shot and throws himself at it
  disciplined: { foul: 0.3, tkBar: 0.05, tackle: 4 },  // stays on his feet: picks his moment, and the tackles he makes are clean
  shotstopper: { lineReflex: 2, cmd: -0.3, gkSweep: 0.6 }, // stays on his line, and on it his reflexes are sharper (bronze, user)
  // REWORKED 22 November 2026 (user: "Rework commanding, maybe increase collection range / reach when out?"). As first
  // written it only made him come: for a tighter race, further, and higher behind his line, and twice it measured as a
  // loss to his own side (cloud runs 45055086971 and 45059646100, about two rating points and one). Now the man who
  // comes is the man who gets there: he reaches further for a cross or a loose ball in his area (claim, metres), further
  // again for a ball at his feet once he is off his line (outReach, metres), and misjudges the race less (judge, the
  // share of his error gone); he sweeps a little less far than before (1.4). Not measured since.
  commanding:  { cmd: 0.4, gkSweep: 1.25, claim: 0.4, outReach: 0.45, judge: 0.6 },   // the sweeper-keeper: off his line for balls in behind and crosses, and he gets to them
  // THE MIND AND THE KEEPER (22 November 2026), for what the engine has gained since: the look (mind/decide.ts mindReady),
  // the memory of who he has had in sight (mind/perceive.ts), the catch and the parry. Written at level three (std 3)
  // and set by reasoning; to be sized at the next calibration. New fields: scan (share more often he checks his
  // shoulder), mem (seconds longer he counts a man he cannot see), find (share of the thought a man he is not looking
  // at costs him, gone), see (share of the thought a pass that is hard to see costs him, gone: Vision's, at its std),
  // memK (more a slice of having had the man in sight counts toward the pass), quick (share of the thought a short
  // ball to feet takes, gone), ftPass (share of what striking it first time costs his pass, gone), hold (slices longer
  // he keeps it with nobody on him), call (more often team-mates within MT.callerR of him are told "man on"), catch
  // (share easier, or for a flaw harder, a ball is to hold), wrists (share of the fingertip that carries in, gone, and
  // further his parry is pushed), release (share of the wait before he distributes, gone), gkThrow (surer his throw),
  // penRead (more often he goes the right way at a penalty), slow (share more thought every pass takes: a flaw), set
  // (slices longer before the ball is out of his feet: a flaw), selfCall (more often he knows of the man closing on
  // his own blind side), noHurry (share of what being closed down takes off his thinking, gone: a flaw).
  // (Cloud run 45055086971 sized these as first written: Man On +1.6 rating points on the man, Dictates Tempo +0.5,
  // Shoulder Check nothing, Ball Watcher nothing, and two the wrong way: Pass And Move -3.1 (a ball let go sooner is a
  // worse ball when nobody is on him) and Dwells On It +0.6 (taking longer made him better). Rewritten after it, and
  // NOT measured since: Pass And Move is now First-Time Ball, the quality of the ball and not how soon it goes, and
  // Dwells On It acts only when he is closed down.)
  shouldercheck: { scan: 1.0, mem: 2.0, find: 1, selfCall: 0.5, mind: 0.1, tight: 0.3, position: 3 }, // checks his shoulder: he knows who is behind him, team-mate or the man closing on him
  passandmove:   { ftPass: 0.9, crisp: 0.6, pShort: 0.45, place: 0.5 }, // First-Time Ball: no oftener than anyone, but struck as clean as a set one and easy to take
  tempo:         { hold: 5, safe: 0.15, read: 0.5, mind: 0.15 }, // puts his foot on it: with nobody on him he waits for the right ball and picks it better
  manon:         { call: 0.45 },                       // the talker: team-mates near him are told about the man closing on their blind side
  safehands:     { catch: 0.4 },                       // holds what he reaches: fewer parries, fewer rebounds
  strongwrists:  { wrists: 1 },                      // a firm hand: his parries go wide and away, not into the net or back to their striker
  quickrelease:  { release: 0.8, gkThrow: 0.25, pLong: 0.8 }, // lets it go early and well: the throw or the kick that starts the break
  penstopper:    { penRead: 0.2 },                     // reads the taker
  // THE BALL, THE BODY, FINISHING AND DEFENDING (22 November 2026), for pressure by who is closing him down, the strike
  // on the move, the leg thrown at a pass in the area and fouls in it. Level three; set by reasoning. New fields: resist
  // (share of the pressure on his first touch, and most of it on his pass, gone), onRun (share of what striking it on
  // the move or first time costs, gone), disguise (share of a defender's reach for his pass, gone: it is read late),
  // draw (more often a challenge on him is given as a foul), ride (off a tackler's chance of winning it from him), poach
  // (share of a strike's difficulty gone, and of the bar to hit it first time, inside the area off a ball that has just
  // come loose), square (more a team-mate's better chance is worth to him; less for a flaw), harry (more his closing
  // down hurries a man), boxCut (further he reaches for a pass in his own area), tight (sooner he reacts to his man's
  // run, in shares of how unaware he is; later for a flaw), pAll (on his technique for every pass: a flaw).
  pressresistant: { resist: 0.9, calm: 0.4 },                  // takes it and plays it with a man on him as if nobody were there
  ontherun:      { onRun: 0.9 },                       // strikes it in his stride: the pass and the shot at a run cost him little
  disguise:      { disguise: 0.25, pThru: 0.15 },      // shapes to play one ball and plays another: defenders read it late
  drives:        { dash: 0.08, drib: 0.2 },            // carries it out and up the pitch whenever there is grass in front of him
  drawsfoul:     { draw: 0.7, drib: 0.2, ride: 0.12 },            // gets his body in the way: challenges on him are fouls more often
  ridestackles:  { ride: 0.20, strength: 8 },          // stays on his feet through the challenge
  poacher:       { poach: 0.5, run: { box: 0.25 }, shoot: 2, ftShot: 0.12 },    // lives in the area: first to what comes loose there, and puts it away
  squares:       { square: 0.1, crisp: 0.6, pShort: 0.3, pThru: 0.3, place: 0.8, plate: 0.6 }, // the ball to the man with the better chance, played so that he can hit it
  closesdown:    { harry: 0.6, press: 0.3 },           // gets tight quickly: the man he closes is hurried more
  lastditch:     { boxCut: 0.45, block: 0.2 },         // the leg thrown at the square ball and the shot in his own area
  tightmarker:   { tight: 0.6, position: 4 },                    // stays with his man: he is not caught by the run in behind
  // SIZED (cloud run 45059646100, rating points on the man, about +-0.5): Disguised Pass +3.5 and right; Closes Down
  // +1.0, Last Ditch +0.8 (more on goals conceded), Press Resistant, On The Run, Drives Forward, Draws The Foul, Rides
  // Tackles and Goal Poacher +0.6 to +0.8, all turned up after it; Tight Marker nothing (given positioning as well);
  // Squares It -1.5 and Greedy +1.1, both the wrong way: this engine's passer already squares it as often as pays, so
  // Squares It is now how well the square ball is played and Greedy also snatches at his chances. Flaws: Heavy Touch
  // -7.3 (four times too much: touch -14 to -4), Runs Out Of Legs, Hot Head and Loses His Man about -0.7 (turned up),
  // Gives It Away nothing (turned up). Composed +2.1 and Interceptor +6.1 as anchors against the first run's 1.9 and
  // 4.6. Everything turned up or rewritten here is NOT measured since.
  // FLAWS, written at level two (std 2): a man carries one at most and it gives its level back in points.
  heavytouch:    { touch: -4 },                        // the ball gets away from him
  givesaway:     { pAll: -0.4, resist: -0.5 },                      // loose in his passing
  outoflegs:     { drain: 2.2 },                       // tires quickly
  greedy:        { square: -0.3, farW: 0.06, calm: -0.5 }, // shoots when a team-mate is better placed, from anywhere, and snatches at it
  hothead:       { foul: 2.2, tkBar: -0.14 },          // goes in when he should not, and gives away fouls
  losesman:      { tight: -0.6, position: -5 },                    // switches off: late to his man's run
  ballwatcher:   { scan: -0.8, mem: -2, aware: -0.3, tight: -0.4, position: -4 }, // watches the ball: rarely checks his shoulder, forgets who he cannot see, late to his man's run
  dwells:        { noHurry: 1, ride: -0.12, set: 2 },  // dwells on it: closed down he takes as long as ever, and is robbed more easily
  flaps:         { claim: -0.5, cmd: 0.3, judge: -0.8 },            // comes for crosses and does not get there
  spills:        { catch: -0.45 },                      // does not hold what he reaches
};

// WHAT EACH SYSTEM COSTS AT THE DOOR, in rating points. The engine's physics under-charges
// aggression: pressing from a low line, winning it and breaking, clearing into space and shooting
// early are all net gains in play, while patience and depth are net costs, and on a neutral squad
// the thirteen stamps came out 1.0 points a game apart -- 39 league points a season, with the
// twenty NL1 clubs agreeing on the order at rho 0.77. No squad-dependent term can overturn a main
// effect that size, so until the physics charges for aggression the drill settles the account
// here: the styles the engine favours pay in, the ones it penalises are made whole, and what is
// left to decide between systems is whether the squad suits them. Zero-mean over the thirteen
// real styles, Park The Bus included; Balanced is the drill's own business and pays nothing here.
// MEASURED, never authored: test/style-ladder.mjs plays every NL1 club in every style against the
// division with this table zeroed and prints the row. Re-measure after any engine change that
// moves the ladder -- the numbers decay like every other calibration constant in this file.
// Measured 5 September 2026: 20 NL1 clubs x 14 styles x 30 fixtures with the stamps un-damped and
// ME_FIT.ovr at zero, 0.61 points a game per goal of goal difference, so one rating point is worth
// 0.056 points a game and the 1.06 ppm spread below is 19 rating points end to end.
// SECOND PASS, damped. The row is a fixed point of the field it is applied to: once every side in the
// division carried its price and its fit, the field moved by -7.4 rating on average and unevenly
// (thirteen of twenty NL1 clubs had been steered onto the four styles the bias favoured), and the
// re-measured ladder put Gegenpress +0.38 and La Nuestra -0.37 where the first row predicted level.
// This row is the midpoint of the first pass and the full correction the second ladder printed.
export const ME_STYLE_PRICE = {
  gegenpress: 5.2, verticaltiki: 5.8, secondball: 5.5, lanuestra: 5.2, routeone: 2.9, wingplay: 1.7,
  cholismo: 1.4, parkthebus: -1.0, catenaccio: -1.9, tikitaka: -3.8, counterattack: -3.9,
  possession: -8.6, zonamista: -8.6,
};

// THE SECOND BRAIN'S PRICE AT THE DOOR (user, 7 Oct 2026), keyed by the style each sheet name plays (ME_STYLE_DEF).
// The second brain plays its style rather than having it stood in for, and still the styles came out 0.40 xG a match
// apart end to end against an even mix of all fourteen (cover rule, 240 matches a style): about 3 rating points on
// every player between the best and the worst. Until the engine pays possession and depth what they are worth, each
// style pays its measured edge here, the way ME_STYLE_PRICE did for the first brain: edge / 0.20, the net xG a match
// one rating point on every player is worth. That rate is the WHOLE side's, measured by pricing it: the first row,
// converted at 0.135 (eleven times one player's 0.0123, the badges' +5 control), moved the table 0.20 a point and
// overshot, Juego -0.21 to +0.17 (cloud run 37678935755). This row is each style's edge from both runs, 480 matches
// a style. Only this: no drill floor and no fit, which stay the first brain's. Zero-mean. MEASURED, never authored --
// re-measure after any engine change that moves the style table, and shrink it as the engine closes the gap.
export const ME_MIND_PRICE = {
  gegenpress: 1.1, flair: 0.9, vertical: 0.8, balanced: 0.5, secondball: 0.4, routeone: 0.4, counter: 0.1,
  zonamista: -0.2, wing: -0.3, catenaccio: -0.3, cholismo: -0.6, control: -0.6, positional: -0.9, bus: -1.3,
};

// What the UI could legally set. A chase must not push an instruction somewhere a manager could not.
// THE STYLE STAMPS, moved here from App.tsx so the engine itself can restamp a side (the
// half-time emergency switch in meChase). App.tsx imports this back; there is one copy.
export const STYLE_PRESET = {
  balanced:      {},
  // Win it back high and go again. The only style that maxes both press and line.
  gegenpress:    { pressingLOE: 2, defLine: 2, approachPlay: 1, possLost: 1, possWon: 1, tackling: 1 },
  // Keep it, move it, never hurry. Presses to restart possession, not to score off the turnover.
  // ELEVEN INSTRUCTIONS AND NINE OF THEM COST. Last in the head-to-head, beating two of thirteen and
  // losing to the side that carries no instructions at all. The two dropped here are the two that are
  // NOT what Tiki-Taka is: gkDist is classified in this file as an execution choice rather than an
  // identity axis (it is in STRAT_EDITABLE, excluded from fit damping) and costs 0.08 whichever way
  // it is set, and tackling -1 is incidental at 0.10. Together that is a fifth of a goal of pure tax
  // for nothing anyone would call tiki-taka.
  // What makes it the style is untouched: shortest passing in the game, narrow, high line, presses to
  // restart possession, holds shape, works the ball in, expressive.
  tikitaka:      { pressingLOE: 1, defLine: 1, passingDir: -2, approachPlay: -1, possLost: 1,
                   possWon: -1, chanceCreation: -1, creativity: 1, width: -1 },
  // Tiki-Taka pointed at the goal: same short passing, opposite intent on the ball and in transition.
  verticaltiki:  { pressingLOE: 1, defLine: 2, passingDir: -1, approachPlay: 1, possLost: 1,
                   possWon: 1, dribbling: 1, creativity: 1, width: -1 },
  // Patient without the press: shortest passing outside Tiki-Taka, plays out from the back, holds
  // shape, keeps the ball. It used to carry SEVEN negative instructions and not one positive -- a
  // style defined entirely by refusal -- and measured as the worst side in the game on territory,
  // shots and goals. Leave-one-out showed no single culprit: removing ANY of the seven gained shots,
  // between +0.5 and +2.7. It was the accumulation.
  // dribbling and chanceCreation are gone because they contradict the name as well as the numbers:
  // a possession side's midfielders carry the ball, that is how positional play advances, and a side
  // that works it into the box then declines to shoot has no way to finish what it starts.
  // ...AND THE LINE IS HIGH, which it was not. "Patient without the press" was read as a standard
  // line, and with short passing and playing out on top of it the side held the ball DEEPER THAN
  // PARK THE BUS -- a mean possession position of 35.8 m, the lowest of all fourteen. Controlling
  // possession without controlling territory is not a style, it is sterile possession, and it left
  // this a notch of line and a notch of press away from Zona Mista: 0.34 apart on twelve behaviour
  // columns, the closest pair in the game and the only one too close to tell apart.
  // A high line with NO press is a combination nobody else holds -- Tiki-Taka presses from its high
  // line, Zona Mista sits deep and does not -- so this is what separates all three.
  // IT DID NOT FIX THE TERRITORY, and the honest number belongs here rather than the intention: a
  // full notch of defensive line moved the mean possession position 35.8 m to 36.4, and the distance
  // to Zona Mista 0.34 to 0.41. Where a side HOLDS the ball is contested -- it is capped by the
  // opponent's block and by the offside line -- so its own defensive line does not push the ball up
  // the pitch. Kept because a control side genuinely should hold a high line and because it is now
  // two notches of line from Zona Mista rather than one, but a possession side that cannot gain
  // territory is a progression problem in the pass model, not something a stamp can reach.
  // ...AND THE LINE IS GONE, on this stamp's own evidence. The note above records what it bought:
  // 0.6 m of possession position and 0.07 of separation from Zona Mista. Measured since, a notch of
  // defensive line is the most expensive instruction in the game at ANY setting -- 0.23 at one notch,
  // 0.37 at two -- and this side had six instructions of which every single one was a net cost, which
  // is why it finished last of fourteen head to head, beating one opponent.
  // gkDist goes with it: this file classifies it as an execution choice rather than an identity axis
  // (STRAT_EDITABLE, excluded from fit damping) and it costs about 0.08 whichever way it is set.
  // What a control side IS survives intact -- shortest passing outside Tiki-Taka, plays out from the
  // back, holds shape rather than countering, stays on its feet, and presses at nobody.
  // REVERTED to possWon -1. Flipping it measured +0.49 goals against the field, the largest gain
  // anyone found for this style -- and it still did not clear Balanced (-0.70 to -0.22), so it paid
  // distinctness for a result it did not achieve. The reason it looked like a gain is the same
  // reason every style below Balanced looked fixable by deletion: an all-zero stamp IS the engine's
  // unconstrained optimum, so ANY instruction reads as a cost. That is an engine problem, not a
  // stamp problem, and it is being fixed at the source. Do not re-apply this without re-measuring
  // once instruction coherence is in.
  possession:    { pressingLOE: 0, passingDir: -1, approachPlay: -1, possLost: 0,
                   possWon: -1, tackling: -1 },
  // Width, overlaps, and licence to take a man on.
  wingplay:      { passingDir: 1, approachPlay: 1, creativity: 1, dribbling: 1, width: 2 },
  // Sit off, then hurt them the moment it breaks.
  counterattack: { gkDist: 1, pressingLOE: -2, defLine: -1, passingDir: 2, approachPlay: 1, possLost: -1,
                   possWon: 1, chanceCreation: 1 },
  // Skip the middle third entirely. Distinct from Counter by NOT sitting deep to earn the ball.
  routeone:      { gkDist: 1, pressingLOE: 0, defLine: 0, passingDir: 2, approachPlay: 1, possWon: 1,
                   chanceCreation: 1, creativity: -1, dribbling: -1, tackling: 1 },
  // The deep block that still intends to score: absorbs like Park The Bus, breaks like Counter,
  // and sits deeper and more disciplined than either. Its whole value is the transition.
  // dribbling: -1 is gone for the same reason it left Cholismo, and the measurement is the same
  // shape: worst style in the game at -0.30 goal difference, fewest shots (8.2) and fewest goals
  // (1.03) despite allowing a mid-table 14.9%. It was not defending badly, it was not breaking.
  // Five candidates at 260 fixtures each, where a real difference needs about 0.26 GD: dropping
  // dribbling was worth +0.31 and nothing else cleared the bar. Shots 8.2 -> 9.1, scored 1.03 ->
  // 1.23, conceded 1.33 -> 1.22 -- it improves at BOTH ends, which is what a side that can finally
  // carry the ball out looks like.
  // The block itself is untouched: pressingLOE -2 is where it presses from. What moves is where the
  // ball is when this side HAS it, 35.3 m to 40.0 m, and that is the counter actually happening.
  //
  // defLine -2 -> -1, AND IT IS THE ONLY INSTRUCTION IN THIS STAMP THAT WAS COSTING ANYTHING.
  // Taken apart axis by axis against the full field, 180 blocked fixtures an arm: dropping defLine
  // was worth +0.73 goals and nothing else in the stamp cleared its own error. Every other
  // instruction is EARNING -- possWon -0.30, width -0.28, passingDir -0.17, approachPlay -0.12, so
  // the side is worse without them. It is not a broken setting at -2 either; depth is penalised
  // about 0.25 goals a rung all the way down, because the four styles at the top of the table
  // (Route One, Wing Play, Second Ball, Gegenpress) all feast on a deep line and nothing punishes
  // them back. One rung up puts this style at +0.16 against Balanced's +0.02, which is the whole
  // point of the change, and it is still in the deepest tier in the game beside Zona Mista.
  // Park The Bus is NOT fixable this way -- at -1 it is still -0.09, below Balanced. See its note.
  catenaccio:    { gkDist: 1, pressingLOE: -2, defLine: -1, passingDir: 2, approachPlay: 1, possLost: -1,
                   possWon: 1, chanceCreation: 1, creativity: -1, tackling: -1, width: -1 },
  // The deep block that does not. Holds shape, kills the game, concedes the ball on purpose --
  // except it did not concede it. Measured at 52.1% possession, second most in the game and ahead of
  // Tiki-Taka, while passing more (120 a match) and completing more (80.8%) than any side in the
  // list. A bus that outpasses Tiki-Taka is not a bus.
  // Leave-one-out found one axis responsible and it was not the obvious one: dropping `tackling`
  // alone was worth -4.7pp, five times any other instruction in the vector. Get Stuck In was winning
  // it 17.4 times a match and every one of those is a turnover in its own favour. Stay On Feet is
  // also how a low block actually defends -- diving in is what breaks the block, which is why
  // Catenaccio has carried -1 all along.
  // approachPlay biases the CLEAR option in decide.ts, so at 0 this side never hoofed it, it
  // recycled among the back four; and passingDir 1 asked for 20 m balls, which in its own third
  // means short, safe and kept. The three together land it at 44.6% with MORE clearances, and it
  // both scores more (1.11 -> 1.23) and concedes less (1.34 -> 1.14) than the version that hogged
  // the ball. Two axes still separate it from Catenaccio, and they are the two that matter:
  // possWon -1 rather than +1, and no Shoot On Sight. It absorbs and it does not break.
  // timeWasting is what keeps it from BEING Catenaccio. Taking tackling out fixed the possession
  // profile and left the two indistinguishable -- 45.2 / 44.9 possession, 36.2 / 35.7 up the pitch,
  // 6.8 / 6.7 clearances, a 0.03 gap in goal difference against a 0.09 standard error -- because
  // possWon and chanceCreation, the two axes meant to carry the difference, are both worth less than
  // the noise. Killing the game is the one thing this style does that a side trying to counter must
  // not, and the engine charges for it properly: dead time comes back at 55% and the caution is the
  // price, and it only applies while in front. Measured separation goes 0.66 to 2.12 with goal
  // difference untouched.
  // The cost, stated: holding the ball longer means carriers travel further before releasing it, so
  // this sits 2.6 m higher up the pitch than it did and Catenaccio is now the deeper of the two.
  // MEASURED, +0.90 goals against the field (se 0.16), -0.53 to +0.37 -- the largest single gain in
  // the table, and it clears Balanced at +0.02. Three axes, each measured as a cost INSIDE this
  // stamp rather than guessed: defLine -2 -> -1, possLost -1 -> 0, pressingLOE -2 -> -1.
  // It still parks, and it is still the deepest tier in the game beside Zona Mista. What it stops
  // doing is parking so far back that it cannot get out. At -2 its shooter received the ball 33.2 m
  // from goal and carried it 28.3 m, taking 18% fewer shots than a neutral line at identical chance
  // quality (0.124 xG against 0.132) -- and it conceded MORE shots from CLOSER while standing 7.81
  // men in its own box against 6.97. More bodies, more shots, nearer the goal.
  // Two thirds of what depth cost this side was at the OTHER end: goals for 0.98 against 1.30.
  // Four things that did NOT fix it are recorded in engine/config.ts beside lineADefL, with their
  // numbers. Read those before touching this again.
  // possWon -1 -> +1. A side that parks the bus and then KEEPS the ball is the one contradiction
  // left in this stamp, and it is measured rather than argued: it takes 39.6% of its shots from
  // turnovers where a neutral line takes 44.1%, and the engine had it at 52.1% possession, second
  // most in the game. Park it and hit them on the break, which is what the style is.
  parkthebus:    { gkDist: 1, pressingLOE: -1, defLine: -1, passingDir: 2, approachPlay: 1, possLost: 0,
                   possWon: 1, creativity: -1, dribbling: -1, tackling: -1,
                   timeWasting: 2, width: -1 },
  // ── The four below fill holes the first ten left. Measured before being named: the press-by-line
  // grid had FOUR styles stacked on (0,0), nothing at all on pressingLOE -1, and nothing anywhere
  // off the diagonal -- every style either pressed high from a high line or sat deep behind a low
  // one. These occupy the empty cells.
  //
  // Compact in the middle third, deny the centre, never chase. The only style on pressingLOE -1,
  // and the answer to "what sits between Gegenpress and Counter", which was nothing.
  // A mid-block defends narrow and deep; it does not refuse to run with the ball. dribbling: -1 was
  // the only axis in this vector doing real damage -- leave-one-out moved shots by at most 1.5 for
  // everything else, while dropping dribbling was worth +0.54 goals and 4.9 m of territory. The rest
  // of the vector measured as working: sitting deeper IS the style, and 33 m up the pitch is a
  // mid-block behaving like one rather than a fault.
  // tackling +1, measured once the drill equilibrium was fixed: +0.46 goals against a twelve-style
  // field on paired seeds -- and it earned that while still being CHARGED for the old clash rule
  // that called a low press with hard tackling a contradiction. A mid-block that bites when you
  // enter it is the whole brand; the rule was wrong, not the stamp, and it is gated one-way in
  // engine/config.ts now. possWon +1 was measured alongside and rejected at -0.51: a mid-block
  // that sends breakers the moment it wins it leaks the shape it just defended with.
  cholismo:      { pressingLOE: -1, defLine: 0, passingDir: 1, possLost: -1, creativity: -1, width: -1,
                   tackling: 1 },
  // Go long, then hunt the knock-down. The one style that presses HIGH from a LOW line, which
  // nothing else in the list does. possLost Counter-Press is the whole point rather than a
  // trimming: swarming the second ball IS the style, and without it this was two axes from
  // Counter and read as a rename of it.
  // ...AND IT WAS A RENAME OF ROUTE ONE INSTEAD. Measured at 0.45 rms z-distance, the closest pair
  // in the game, and the stamps say why: eight of the instructions were byte-identical to Route
  // One's and all three differences were defensive, so the two had the same attack by construction.
  // Pass length 21.1 against 21.2, long balls 51% against 52%, shot distance 13.7 against 13.6,
  // fouls 13.4 against 13.4.
  // The high-press-from-a-low-line signature does not separate them because it cancels ITSELF:
  // pressingLOE and defLine both feed meBlock's wantLine at blkDefLine 6 m a step against blkLoe's
  // 3, so -1 line and +1 press nets to three metres DEEPER, and this side wins its tackles at 50.8 m
  // against Route One's 53.6 -- pressing lower than a side carrying no press instruction at all.
  // The signature is kept because it is the design; the separation comes from the one thing the
  // concept names that Route One has no claim on. You do not spread out to contest a knock-down,
  // you compress around where it lands.
  // DIRECT, NOT ROUTE ONE. passingDir 2 is the biggest single buff in the game -- worth +0.37 on the
  // isolated axis, more than twice anything else -- and the two styles that maxed it finished first
  // and second head to head, with this one beating all thirteen opponents and its WORST result still
  // a win. Nothing else in the game has no bogey team.
  // Dropped to 1, which also sharpens the pair: Route One keeps 2 and is THE long-ball style; this
  // one goes direct and contests the knock-down, which is what its name says and what the width
  // stamp already expresses.
  // defLine -1 -> 0. A second-ball side fights for knock-downs from a compact MID block; it does
  // not defend deep AND press high at the same time, which is what -1 alongside pressingLOE +1
  // was asking for.
  secondball:    { gkDist: 1, pressingLOE: 1, defLine: 0, passingDir: 1, approachPlay: 1, possLost: 1,
                   possWon: 1, chanceCreation: 1, creativity: -1, dribbling: -1, tackling: 1, width: -1 },
  // The deep block that builds instead of clearing. Catenaccio's line with Control Possession's
  // patience, then Counter's intent once it is out.
  zonamista:     { pressingLOE: -1, defLine: -1, passingDir: -1, approachPlay: -1, possWon: 1,
                   possLost: -1 },
  // Everything forward, nobody disciplined. This is the build that used to be worth +3.3 a season
  // when a user could assemble it slider by slider; it measures under +1 now, which is the only
  // reason it can exist as a named option instead of a exploit.
  // ...BUT NOT LONG. It carried passingDir 1 and approachPlay 1 together, which is a preference for
  // the longer ball plus a taste for clearing it, and once directness became an instruction that
  // actually reaches the pitch that is what it played: a mean pass of 20.7 m with 43% of them
  // lofted, which is Route One's profile under the name of the most technical style in football.
  // La Nuestra is la gambeta -- short, on the deck, through the middle, with the licence to beat a
  // man. The expression stays (dribbling, creativity, shoot on sight, and pressing high to get it
  // back); the long ball goes, and it no longer hoofs it clear.
  // chanceCreation +1 -> 0. Short passing and shoot-on-sight pull against each other. La Nuestra is
  // about working the opening and individual brilliance, not speculative efforts -- but this is the
  // most arguable of the five, so it goes to NO instruction rather than asserting the opposite.
  lanuestra:     { pressingLOE: 1, defLine: 1, passingDir: -1, approachPlay: 0, chanceCreation: 0,
                   dribbling: 1, creativity: 1, possWon: 1, possLost: 1 },
};

// A player carrying coach instructions (p._ci, written by the manager layer in meChase) plays
// the side's instructions plus his own, clamped to the legal range. Everyone else costs one
// truthy check and no allocation.
export const meCoachSt = (st, p) => {
  if (!p || !p._ci) return st;
  const o = { ...st };
  for (const k in p._ci) {
    const r = ME_STRAT_RANGE[k] || [-2, 2];
    o[k] = Math.max(r[0], Math.min(r[1], (o[k] || 0) + p._ci[k]));
  }
  return o;
};
// THE MANAGER'S READ OF THE FLOW. meChase reads the scoreline; this reads the match underneath
// it -- the windowed xG a side is conceding minus creating -- and answers a fixture that is going
// wrong before the score says so. There is no fixed minute: a side clearly being railed at 0-0 in
// the 25th gets its answer then.
//
// The window is an EWMA updated once a football minute: steady-state reads roughly
// netXgPerMin / (1 - decay), so a sustained deficit of ~1.0 xG per 90 sits near 0.17 and a true
// railing (~2.4 per 90) near 0.45. tau maps the MGMT rating between those: a sharp manager
// (99) steps in at tauSharp, a dinosaur (25) needs tauDull, and everyone stands down with
// hysteresis at tau * off so the response does not flap.
//
// Two prepared answers, chosen by where the side HOLDS the ball when it steps in (mean
// possession metres): pinned deep = break the siege (line up, press up, directer, faster);
// holding the ball but creating nothing = stop the sterile passing (directer, shoot sooner,
// wider, carry it). One notch per axis, always -- the leash is identity's, not the manager's --
// and MGMT gates only WHEN he moves and how fast, never how far. Like chasing, this is a
// reaction rather than a claim the squad suits the system, so squad fit does not damp it.
export const ME_MGR = {
  // THE TALK. What a manager is worth is guaranteed positive and scales with his rating, by
  // construction: at half time he retunes the whole side -- every behaviour his players run on
  // reads off OVR through meAttrs, so the talk lands as OVR points to every man (the drill
  // channel's own mechanism, ovr0 keeps the reports honest) plus legs back for the second half.
  // A sharper manager gives a better talk; nobody's talk makes his side worse.
  coach: true,
  htBase: 0.3, htSlope: 1.7,     // OVR points at the break: 0.73 at MGMT 25, 2.0 at 99
  // ...and DURING STOPPAGES: conceding stops the match, and the reorganisation while the ball
  // walks back is the same channel in miniature, on-pitch men only, capped across the match.
  stopInc: 0.15, stopCap: 0.6,
  // THE HALF-TIME SWITCH. In an extreme situation -- two down, or a goal down and clearly
  // outplayed, or level but battered -- the manager may abandon the plan, once, at the break,
  // and only for the ADJACENT style: each style's desperate pivot is the more aggressive
  // sibling that shares its football (tikitaka is already verticaltiki without the verticals;
  // a catenaccio that must chase becomes a counterattack, not a tiki-taka). His rating is his
  // read: a sharp manager recognises a lost cause at a smaller deficit, a dull one needs the
  // scoreboard to spell it out. The switch restamps the whole instruction vector, exactly as
  // the app does on the tactics panel, and the emergency plan keeps the kickoff drill bonus --
  // an undrilled restamp would be a second punishment for already losing.
  swAdj: { balanced: "secondball", tikitaka: "verticaltiki", possession: "tikitaka",
           zonamista: "counterattack", catenaccio: "counterattack", counterattack: "cholismo",
           cholismo: "secondball", parkthebus: "catenaccio", routeone: "secondball",
           secondball: "gegenpress", wingplay: "lanuestra", lanuestra: "verticaltiki",
           verticaltiki: "gegenpress", gegenpress: "verticaltiki" },
  sw1Xg: 0.9, sw0Xg: 1.8, swMgmt: 0.55,   // deficits shrink by swMgmt * (mgmt/99) of their base
  // THE FLOW-RESPONSE, delivered man by man. The trigger (the xG a side is conceding minus
  // creating, EWMA'd) and the MGMT gates are unchanged; what changed is where the answer lands.
  // A side-wide instruction stamp was measured useless against a railing (+0.02 at best), so the
  // manager now re-instructs INDIVIDUALS: the pin answer goes to the back line and midfield, the
  // blunt answer to the midfield and front line, each man carrying his own p._ci overlay on top
  // of the side's instructions -- read on the ball in meDecide, in the tackle in meTackle, and
  // as his own line and width in meShape.
  on: true,
  pinPos: { DEF: 1, MID: 1 }, bluntPos: { MID: 1, FWD: 1 },
  // The order MENU. The old design had two fixed vectors, so every railed match produced the
  // same order sheet -- the manager now composes his orders from what is actually failing, one
  // entry per diagnostic, in priority order, and his rating decides how many he may give: a
  // sharp manager reads four problems, a dull one grabs the first two. Conditions read the
  // match's own counters at the moment he steps in.
  ordMax: 2, ordMgmt: 2,          // orders = ordMax + round(mgmt01 * ordMgmt)
  sigCompLo: 0.62, sigCompHi: 0.74, sigShotsLow: 0.09,
  mgmtDef: 60,          // a club with no rated manager gets a league-average touchline
  decay: 0.94,
  tauSharp: 0.16, tauDull: 0.42,
  off: 0.5,             // stand-down threshold as a fraction of tau
  slewSharp: 0.30, slewDull: 0.10,
  pinBelow: 36,         // held deeper than this = pinned; the deepest style tier lives near 35
  pin:   { defLine: 1, pressingLOE: 1, passingDir: 1, tempo: 1 },
  blunt: { passingDir: 1, chanceCreation: 1, width: 1, dribbling: 1 },
};
export const ME_STRAT_RANGE = { defLine:[-2,2], pressingLOE:[-2,2], passingDir:[-2,2], tempo:[-2,2],
  chanceCreation:[-1,1], timeWasting:[0,2] };

// ── WHY HE WALKED ───────────────────────────────────────────────────────────────────────────
// A dismissal is not one offence and the difference is the ban: violent conduct costs three
// matches and a second yellow costs one, so a competition cannot count them the same. The engine
// decides DOGSO and serious foul play from the challenge itself -- where it happened and who was
// left behind it -- and rolls the two off-the-ball offences at a stoppage.
export const ME_RED_WHY = { second: "2nd Yellow", dogso: "DOGSO", sfp: "Serious Foul Play",
                            violent: "Violent Conduct", abusive: "Abusive Language" };
// How the feed says it. Same five reasons, worded to follow "is sent off,".
export const ME_RED_SAID = { second: "second yellow", dogso: "denying a goalscoring opportunity",
                             sfp: "serious foul play", violent: "violent conduct",
                             abusive: "abusive language" };

// ── WHAT HE DID TO HIMSELF ──────────────────────────────────────────────────────────────────
// One table, joint over the part and the injury, because those two are not independent and the
// old model treated them as though they were: it rolled a severity, rolled a body part, and had
// to carry an exclusion list to stop itself producing head sprains. Worse, a "Tear" was four to
// seven matches whether it was a hamstring or a cruciate ligament -- so the injury that ends a
// career and the one that costs a fortnight were the same event with different words on them.
//
// dur is MATCHES missed, min to max inclusive. The shape follows the UEFA elite-club injury
// picture: muscle strains are most of it and cost a week or two, thigh is roughly a third of
// everything, and the long ones are rare but real. THERE IS NO CEILING. A cruciate, an Achilles
// and a broken leg take the rest of the season, which is what they take.
//
// w is the relative weight. Totals land near: thigh 31%, knee 15%, ankle 13%, groin 11%,
// calf 10%, foot 7%, trunk 6%, head 4%, shoulder 3%.
export const ME_INJURY = [
  // ── thigh: the most-injured part of a footballer, and the hamstring most of that ──
  { id: "ham-strain",   part: "hamstring",   label: "Strain",            dur: [1, 2],   w: 95, how: "p" },
  { id: "ham-tear",     part: "hamstring",   label: "Tear",              dur: [4, 9],   w: 30, how: "p" },
  { id: "quad-strain",  part: "quadriceps",  label: "Strain",            dur: [1, 3],   w: 32, how: "p" },
  { id: "thigh-dead",   part: "thigh",       label: "Dead Leg",          dur: [1, 1],   w: 30, how: "c" },
  // ── knee ──
  { id: "knee-mcl",     part: "knee",        label: "Ligament Sprain",   dur: [3, 7],   w: 50, how: "cp" },
  { id: "knee-bruise",  part: "knee",        label: "Contusion",         dur: [1, 2],   w: 20, how: "c" },
  { id: "knee-cart",    part: "knee",        label: "Cartilage Damage",  dur: [6, 14],  w: 14, how: "cp", long: "comp", out: [2, 4], carry: 1 },
  { id: "knee-acl",     part: "knee",        label: "Cruciate Rupture",  dur: [30, 42], w: 8, how: "cpa", long: "year", carry: 1 },
  // ── ankle ──
  { id: "ank-sprain",   part: "ankle",       label: "Sprain",            dur: [2, 5],   w: 60, how: "cap" },
  { id: "ank-lig",      part: "ankle",       label: "Ligament Damage",   dur: [6, 12],  w: 14, how: "ca", long: "comp", out: [1, 3], carry: 1 },
  { id: "ank-frac",     part: "ankle",       label: "Fracture",          dur: [12, 20], w: 4, how: "c", long: "comp", out: [3, 5], carry: 1 },
  // ── calf and Achilles ──
  { id: "calf-strain",  part: "calf",        label: "Strain",            dur: [2, 4],   w: 45, how: "p" },
  { id: "ach-tend",     part: "Achilles",    label: "Tendinitis",        dur: [3, 8],   w: 10, how: "p" },
  { id: "ach-rupt",     part: "Achilles",    label: "Rupture",           dur: [32, 44], w: 4, how: "p", long: "year", carry: 1 },
  { id: "leg-frac",     part: "lower leg",   label: "Fracture",          dur: [18, 30], w: 3, how: "c", long: "year", carry: 1 },
  // ── groin and hip ──
  { id: "groin-strain", part: "groin",       label: "Strain",            dur: [2, 5],   w: 50, how: "p" },
  { id: "add-tear",     part: "adductor",    label: "Tear",              dur: [5, 10],  w: 12, how: "p" },
  { id: "hip-imp",      part: "hip",         label: "Impingement",       dur: [4, 10],  w: 6, how: "p" },
  // ── foot ──
  { id: "foot-bruise",  part: "foot",        label: "Contusion",         dur: [1, 2],   w: 22, how: "c" },
  { id: "foot-sprain",  part: "foot",        label: "Sprain",            dur: [2, 4],   w: 12, how: "c" },
  { id: "meta-frac",    part: "metatarsal",  label: "Fracture",          dur: [9, 15],  w: 6, how: "cp", long: "comp", out: [2, 3] },
  // ── head and face. A concussion is short and non-negotiable; nobody plays on. ──
  { id: "concussion",   part: "head",        label: "Concussion",        dur: [1, 3],   w: 14, how: "ac", carry: 1 },
  { id: "head-cut",     part: "head",        label: "Laceration",        dur: [1, 1],   w: 8, how: "a" },
  { id: "face-frac",    part: "cheekbone",   label: "Fracture",          dur: [2, 5],   w: 5, how: "a" },
  // ── trunk ──
  { id: "back-strain",  part: "back",        label: "Strain",            dur: [2, 4],   w: 18, how: "pa" },
  { id: "rib-bruise",   part: "ribs",        label: "Contusion",         dur: [1, 2],   w: 14, how: "ca" },
  { id: "rib-frac",     part: "ribs",        label: "Fracture",          dur: [3, 6],   w: 5, how: "ca", carry: 1 },
  // ── shoulder ──
  { id: "sh-sprain",    part: "shoulder",    label: "Sprain",            dur: [2, 4],   w: 12, how: "ac" },
  { id: "sh-disloc",    part: "shoulder",    label: "Dislocation",       dur: [5, 10],  w: 5, how: "ac", carry: 1 },
  { id: "clav-frac",    part: "collarbone",  label: "Fracture",          dur: [8, 14],  w: 3, how: "ac", long: "comp", out: [2, 3], carry: 1 },
];
// Anything past this is gone for the season on any ordinary calendar; used only to say so.
export const ME_INJ_SEASON = 30;

// `cause` (24 November 2026): what did it, so the diagnosis fits the event -- "c" a challenge (a foul or a hard fair
// tackle), "a" a clash in the air or a bad landing, "p" a pull with nobody near him. Each row's `how` says which it can
// come from; with no cause given every row is in, as before. `long` marks the ones that outlast the competition
// (DESIGN.md, long injuries): "comp" for `out` units of the calendar, "year" for the rest of the year. `carry`: he
// goes off on a stretcher.
export function mePickInjury(rng, cause) {
  const rows = cause ? ME_INJURY.filter(v => v.how.includes(cause)) : ME_INJURY;
  let t = 0;
  for (const v of rows) t += v.w;
  let r = rng.u() * t;
  for (const v of rows) { r -= v.w; if (r <= 0) return { sev: v, part: v.part }; }
  const last = rows[rows.length - 1];
  return { sev: last, part: last.part };
}
