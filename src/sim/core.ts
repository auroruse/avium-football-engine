// THE SIMULATION, ON ITS OWN. Lifted out of App.tsx unchanged -- same code, same order, same
// numbers -- for one reason: a Web Worker cannot import a .tsx file in development. Vite's dev
// server prepends `import { createHotContext } from "/@vite/client"` to every React module, and
// the HMR client wants a window and a document. A worker has neither, so every worker died on
// load and the pool quietly ran everything on the main thread. The production build was fine,
// which is exactly what made it confusing.
//
// Nothing here is a copy. App.tsx imports these back, so there is still one implementation of a
// football match in the project and the worker and the interface run the identical code.
import { FORMATIONS, FORM_SPOS, FPOS2, ME_MATCH_TICKS, formAtkW, meAdded, meAddedMin, meFinalise, meInit, meManagersPreMatch, meMinute, meShootout, meTick, pitchSlots, sposFor } from "../engine";
import { CLUB_BENCH, POS_GROUP, clubBenchOrder, clubBenchRest, ovrAt } from "../data/positions.js";
// The formation tables live in the engine now (src/engine/formations.ts); the app still reads them here.
export { FORMATIONS, FORM_SPOS, FPOS2, pitchSlots, sposFor };

export class RNG {
  constructor(seed) { this.s = seed || Date.now(); }
  next() { this.s = (this.s * 1664525 + 1013904223) & 0xffffffff; return (this.s >>> 0) / 0xffffffff; }
  u() { return this.next(); }
}

export const pick = (rng, a) => a[Math.floor(rng.u() * a.length)];

export const fill = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? k);

export const CM = {
  goal:["{n} strikes and it's in! {t} score!","Drilled low into the corner by {t}'s {n}!","{t}'s {n} picks the spot! Past the keeper!","Swept home by {t}'s {n}! First-time finish!","Buried! {n} makes no mistake for {t}!","Cool as ice from {t}'s {n}. Placed into the far corner.","Side-footed past the keeper by {t}'s {n}!","Emphatic from {t}'s {n}! Hammered into the roof of the net!","{n} slots it through the keeper's legs! {t} score!","Instinctive finish! {t}'s {n} reacted first!","{t}'s {n} volleys it home! Sweet connection!","Tucked away by {t}'s {n}. The keeper was rooted.","One touch, one finish. {t}'s {n} is deadly.","{n} ghosts in at the back post and finishes! {t} score!","Bent past the keeper's despairing dive! {t}'s {n}!","Smashed home by {t}'s {n}! Keeper had zero chance!","{t}'s {n} opens the body and guides it in!","Guided into the bottom corner! Sublime from {t}'s {n}!","Wrong-footed the keeper! {n} scores for {t}!","Low drive from {t}'s {n} squirms under the keeper!","{n} pounces! Close range and in for {t}!","{t}'s {n} squeezes it inside the near post!","Half-volley from {t}'s {n}! Thumped into the net!","Dinked over the onrushing keeper! Audacity from {t}'s {n}!","{t}'s {n} finds the far corner from a tight angle!","Controlled and dispatched in one movement! {t}'s {n}!","Lashed into the top corner by {t}'s {n}! Rocket!","{n} scores and wheels away! {t} celebrate!","Clinical from {t}'s {n}. Picked the spot and buried it.","Rifled into the net! {t}'s {n} gave the keeper no chance!","{t}'s {n} takes a touch to steady and drills it home!","First-time finish from {t}'s {n}! Pure instinct!","Chested down and slotted home. Composure from {t}'s {n}.","Curled into the far corner by {t}'s {n}! Exquisite!","{t}'s {n} cracks it across goal and in at the far post!"],
  goal_ctr:["GOAL on the counter! {t}'s {n} finishes the break!","{t}'s {n} completes the counter-attack! Ruthless!","Caught them cold! {t}'s {n} slots it home on the break!","From their box to ours! {t}'s {n} finishes a devastating break!","Counter-attack football at its finest! {t}'s {n} converts!","{t} caught {o} flat-footed! {n} finishes!","Lightning break and {t}'s {n} makes no mistake!","Blistering counter! {t}'s {n} caps it with a cool finish!","{o} left exposed and {t}'s {n} punishes them!","Three passes and it's in! {t}'s {n} completes the devastation!","{t}'s {n} races clear and beats the keeper! Textbook counter!","From defense to attack in seconds! {t}'s {n} applies the finish!"],
  goal_lr:["{t}'s {n} tries from distance... IT'S IN! What a hit!","THUNDERBOLT from {t}'s {n}! From 25 yards! Incredible!","{t}'s {n} lets fly from range and it sails in! Screamer!","Long-range effort from {t}'s {n}! Dips under the bar! GOAL!","Arrowed into the net from 30 yards! {t}'s {n} with a worldie!","{t}'s {n} catches it perfectly from outside the box! It flies in!","From downtown! {t}'s {n} hammers it past the keeper from range!","{t}'s {n} fancies it from distance... and he's right to! GOAL!","Knuckling effort from {t}'s {n}! The keeper could only watch!","Outside the boot from {t}'s {n}! Bends and dips in from 25 yards!","What a strike from {t}'s {n}! Keeper beaten all ends up from distance!","{t}'s {n} lines one up from range... top corner! Sensational!"],
  corner_goal:["{t}'s {n} rises highest! Towering header from the corner!","Planted into the net! {t}'s {n} heads home from the set piece!","Bullet header from {t}'s {n}! Perfect delivery, perfect finish!","Flicked in at the near post by {t}'s {n}! Great movement!","Back-post header! {t}'s {n} was completely unmarked!","Volleyed home from the corner! {t}'s {n} with a sweet connection!","{t}'s {n} powers the header in! Nothing the keeper could do!","Glanced in off {t}'s {n}! Clever header redirecting the ball!","Up rises {t}'s {n}! Headed home with conviction!","{t}'s {n} beats the marker and nods it in!","Thumping header from {t}'s {n}! Inch-perfect delivery!","{t}'s {n} climbs above the defender and heads it home!"],
  own_goal:["{o}'s {n} turns it into his own net! Disaster!","{o}'s {n} can only watch as it deflects past his own keeper!","Calamitous from {o}'s {n}! Sliced into his own goal!","Own goal! {o}'s {n} gets the final touch! Wrong net!","Horrible moment for {o}'s {n}! Past his own goalkeeper!","{o}'s {n} tries to clear and puts it in his own net!","Unlucky deflection off {o}'s {n}! Into the corner of his own goal!","It comes off {o}'s {n} and loops over the keeper! Own goal!","{o}'s {n} misjudges it completely! Past his keeper and in!","Nightmare for {o}'s {n}! The ball ricochets off him and in!"],
  deflection:["Deflection! Wicked bounce off a defender and past the keeper! {t}'s {n} gets the credit.","Cruel deflection wrong-foots the keeper! {t}'s {n} will take it!","It took a nick! Nothing the keeper could do. Goal {t}, {n}.","Deflected past the keeper! {t}'s {n} won't care how it went in!","Ricochets off a defender and nestles in the corner! {t}'s {n} claims it.","Big deflection sends it past the rooted keeper! Lucky break for {t}'s {n}!","Off one defender, off another, and in! {t}'s {n} gets the goal!","A huge deflection loops the ball into the net! {n} for {t}!","Struck goalward and it clips a heel! In! {t}'s {n} takes it!","Fortune favours {t}! {n}'s shot wrong-foots everyone off a defender!","The keeper had it covered... until the deflection! {t}'s {n} scores!","Nicked on its way through! {t}'s {n} won't care one bit!","Via a defender's shin and in! {t}'s {n} claims the goal!","Looped up off the block and over the keeper! Goal for {t}'s {n}!","There's a touch! The shot from {t}'s {n} diverts past the helpless keeper!"],
  gk_error:["HOWLER from the keeper! {t}'s {n} can't believe his luck!","Fumbled! The keeper spills it and {t}'s {n} pounces!","Gift-wrapped! Keeper misjudges and {t}'s {n} rolls it into an empty net!","The keeper makes a hash of it! {t}'s {n} taps into an open goal!","Terrible backpass! {t}'s {n} nips in and the keeper is stranded!","Keeper caught off his line! {t}'s {n} lobs it home!","Horror show in goal! Through the keeper's legs and {t}'s {n} scores!","Spilled by the keeper! {t}'s {n} first to react! Pokes it home!","Keeper error! Tried to play out and {t}'s {n} intercepts and finishes!","The keeper palms it straight to {t}'s {n}! Gift of a goal!"],
  pen_scored:["Sends the keeper the wrong way! {t}'s {n} converts!","Rolls it home! {t}'s {n} makes no mistake from the spot!","Coolly dispatched by {t}'s {n}! Into the corner!","Smashed down the middle! The keeper dived and {t}'s {n} buried it!","Stuttered run, keeper commits, and {t}'s {n} rolls it in!","BURIED into the top corner! {t}'s {n} gives the keeper no chance!","Ice cold from {t}'s {n}! Side-footed into the bottom corner!","Power and placement from {t}'s {n}! Smashes it home!","{t}'s {n} waits for the keeper to move... rolls it the other way!","Driven low and hard by {t}'s {n}! Converted from twelve yards!"],
  goal_desc:["right footed shot from the center of the box to the bottom left corner","left footed shot from the right side of the box to the bottom right corner","right footed shot from the left side of the box to the top right corner","left footed shot from very close range to the center of the goal","right footed shot from the center of the box to the top left corner","side footed finish from the center of the box to the bottom right corner","right footed shot from the right side of the box to the bottom left corner","left footed shot from the left side of the six yard box to the center of the goal","header from very close range to the bottom right corner","left footed shot from the center of the box to the top right corner","right footed shot from the center of the box to the bottom right corner","volley from the center of the box to the top right corner","tap-in from very close range after a low cross","first time right footed shot from the center of the box to the bottom left corner","placed finish from the right side of the box to the far corner","left footed shot from the left side of the box to the bottom left corner","right footed shot from the right side of the six yard box to the top left corner","close range finish from the center of the six yard box to the bottom right corner","left footed volley from the left side of the box to the far corner","right footed shot from the center of the box into the roof of the net","backheel from very close range to the bottom left corner","left footed shot on the turn from the center of the box to the bottom right corner","low right footed shot from the right side of the box to the near post","chipped finish from the center of the box over the goalkeeper","first time left footed shot from the left side of the box to the top right corner"],
  goal_lr_desc:["stunning right footed shot from outside the box to the top left corner","left footed shot from outside the box to the bottom right corner","right footed shot from outside the box to the top right corner","thunderbolt from 25 yards to the top left corner","curling effort from outside the box to the far corner","right footed shot from outside the box to the bottom left corner","left footed shot from long range to the top right corner","powerful strike from 30 yards to the bottom left corner","knuckling shot from outside the box that dips under the crossbar","right footed shot from outside the box to the center of the goal","swerving right footed shot from 28 yards to the top right corner","left footed drive from outside the box to the bottom left corner","rising strike from 22 yards to the top left corner","half volley from outside the box to the bottom right corner","dipping left footed shot from 30 yards under the crossbar","right footed shot from long range into the top corner off the underside of the bar","skidding low drive from 25 yards to the bottom left corner","curling left footed effort from outside the box to the top right corner"],
  corner_goal_desc:["header from the center of the box to the bottom right corner","towering header from the center of the box to the top left corner","header from the left side of the six yard box to the bottom left corner","glancing header from close range to the far corner","bullet header from the center of the box to the top right corner","header from very close range to the center of the goal","back post header from the right side of the six yard box","powerful header from the center of the box to the bottom left corner","flick-on header at the near post to the far corner","header from the penalty spot to the bottom right corner","looping header from the center of the box over the goalkeeper","stooping header from close range to the bottom left corner","downward header from the center of the box that bounces in","near post header glanced to the far corner","volley from the edge of the six yard box after a flick-on"],
  deflection_desc:["right footed shot from the center of the box that deflects off a defender into the bottom left corner","left footed shot from outside the box deflected past the wrong-footed goalkeeper","shot from the right side of the box takes a wicked deflection and loops into the net","effort from the edge of the area deflected into the far corner","cross-shot from the left side deflected past the keeper at the near post","right footed shot from the edge of the box deflected in off a defender's heel","low drive from the center of the box that takes a heavy deflection and rolls in at the near post","left footed effort from the right side of the box deflected over the goalkeeper","shot from distance clipped by a sliding defender and turned into the bottom corner","driven cross-shot deflected in off a covering defender at the back post","toe-poked effort from close range that goes in off a defender's knee","left footed shot from outside the box that flicks off a shoulder and beats the goalkeeper"],
  gk_error_desc:["capitalizes on a goalkeeper error, tapping into an empty net from close range","pounces after the goalkeeper spills a routine shot, finishing from very close range","intercepts a poor goal kick and slots into an empty net","finishes from close range after the goalkeeper fumbles the cross","rounds the stranded goalkeeper and slots into an empty net","collects a miscued clearance and slots into the unguarded net","lobs the goalkeeper after he strays off his line","taps in at the far post after the goalkeeper misjudges a routine cross","steals in as the goalkeeper dallies on the ball and finishes into the empty net","fires into the open goal after the goalkeeper's pass is cut out on the edge of the area","heads into the vacant net after the goalkeeper flaps at a corner","pokes home after the goalkeeper lets a soft shot squirm through his grasp"],
  pen_scored_desc:["converts the penalty with a right footed shot to the bottom left corner","converts the penalty with a left footed shot to the bottom right corner","sends the keeper the wrong way with a right footed shot to the top right corner","converts the penalty with a powerful right footed shot down the middle","side foots the penalty into the bottom left corner as the keeper dives the wrong way","converts the penalty with a left footed shot to the top left corner","drills the penalty into the bottom right corner, sending the keeper the wrong way","converts the penalty with a low left footed shot to the bottom left corner","waits for the goalkeeper to commit and rolls the penalty down the middle","strikes the penalty high into the top left corner","sends the goalkeeper the wrong way with a calm left footed penalty to the bottom right corner","converts the penalty with a stuttered run-up, placing it in the bottom right corner"],
  own_goal_desc:["header turned into his own net from a corner","attempted clearance deflected past his own goalkeeper","slices a clearance into his own net under pressure","unlucky deflection off his body loops over the keeper and in","misjudged header back to his keeper sails into the far corner","turns a low cross into his own net at the near post","diverts a driven cross past his own goalkeeper under pressure","stretches to cut out a cross and steers it into his own goal","inadvertently chests a cross past his own goalkeeper","blocks a shot but the rebound cannons off his back and in","slides to intercept and turns the ball into his own bottom corner","attempted interception loops up and drops over his own goalkeeper"],
  gx_opener:[" First blood!"," That opens the scoring!"," The deadlock is broken!"," First goal of the match!"," And that's the breakthrough!"," The wait is over!"," The opener!"," They've broken through!"," Nil-nil no more!"," Breakthrough!"," Someone had to blink first!"," Now the scoreboard has something to say!"," Goalless no longer!"," Up and running!"," Lift-off!"],
  gx_equal:[" Level!"," The equalizer!"," All square!"," Pegged back!"," Drawn level!"," {t} are back on terms!"," Back to parity!"," That changes everything!"," Honours even!"," The response arrives!"," Cancelled out!"," Slate wiped clean!"," {t} haul themselves level!"," Everything to play for again!"," Parity restored!"],
  gx_lead:[" {t} take the lead!"," {t} go in front!"," Advantage {t}!"," {t} are ahead!"," {t} with their noses in front!"," {t} move into the lead!"," {t} hit the front!"," {t} edge ahead!"," Advantage swings to {t}!"," The lead belongs to {t}!"," In front, {t}!"," {t} seize the lead!"," {t} force their way in front!"," {t} lead!"," It's {t} with the lead!"],
  gx_extend:[" {t} pulling away!"," Breathing room for {t}!"," {t} extend the advantage!"," {t} are running away with it!"," Comfortable now for {t}!"," The lead grows!"," {t} turning the screw!"," This is becoming a rout for {t}!"],
  gx_pull:[" {t} pull one back!"," Game on!"," {t} are back in this!"," Lifeline for {t}!"," {t} give themselves hope!"," The deficit is cut!"," Not done yet, {t}!"," {t} claw one back!"," Hope flickers for {t}!"," The gap narrows!"," No white flags from {t}!"," A way back for {t}!"," {t} halve the deficit!"," Comeback on!"," One more and it's level!"],
  gx_consol:[" Consolation for {t}."," Small comfort for {t}."," {t} get one back, but it's too late."," A matter of pride for {t}."," Too little too late for {t}."," {t} salvage some dignity."," A footnote, nothing more."," Respectability, of a sort, for {t}."," The damage was done long ago."," {t} at least have something to show for it."," Cold comfort for {t}."," That won't change the story of this one."],
  gx_late:[" In the dying minutes!"," Late drama!"," What a time to score!"," Scenes at the death!"," Against the clock!"," You couldn't write this!"," Stoppage time heroics!"," The stadium erupts!"," With seconds left on the clock!"," Right at the death!"," The late, late show!"," Bedlam, this late on!"," Talk about leaving it late!"," Never in doubt!"," Drama in the final act!"],
  save:["Straight at {g} from {t}'s {n}. Comfortable save.","{g} dives low and holds {t}'s {n}'s effort.","Great save! {g} denies {t}'s {n}!","Fingertip save! {t}'s {n} thought that was in!","Strong hands from {g} to keep out {t}'s {n}'s drive.","Parried away! {g} pushes {t}'s {n}'s shot wide!","Point-blank save! {t}'s {n} denied from close range!","Reflex save! {g} reacts brilliantly to {t}'s {n}!","Smothered by {g}! {t}'s {n} couldn't find a way past!","Low save! {t}'s {n}'s effort kept out.","{t}'s {n} tests {g}, who holds comfortably.","Diving save! {g} gets a glove to {t}'s {n}'s effort!","Blocked by {g}! {t}'s {n} frustrated!","Pushed wide by {g} at full stretch!","Acrobatic stop! {t}'s {n}'s effort tipped over!","Palmed over the bar! Big save to deny {t}'s {n}!","{g} reads it early and smothers {t}'s {n}'s shot.","What a stop! {g} springs across to deny {t}'s {n}!","One-handed save! {t}'s {n} can't believe it!","Tipped wide! Superb reflexes to deny {t}'s {n}!","{t}'s {n} forces a save. Tipped around the post.","Beaten the defense but not {g}! {t}'s {n} denied!","Right at him. {t}'s {n} should have placed it better.","Decent save. {t}'s {n}'s shot lacked conviction.","Sharp stop to palm away {t}'s {n}'s drive!"],
  corner_save:["Header from {t}'s {n}... {g} saves! Good reflexes!","Powerful header from {t}'s {n} but {g} holds!","{t}'s {n} gets a head on it... saved! Tipped over!","Firm header from {t}'s {n}. Straight at {g}.","Diving header from {t}'s {n}! {g} pushes it wide!","{t}'s {n} meets the delivery but {g} reacts well!","Glancing header from {t}'s {n}! {g} plucks it out of the air!","Strong header from {t}'s {n} but {g} was equal to it!","{g} punches away {t}'s {n}'s header! Commanding!","{t}'s {n} rises well but can't beat {g}! Good save!"],
  save_lr:["Effort from distance by {t}'s {n}. {g} holds.","Struck from range by {t}'s {n}! {g} pushes it away!","Long-range drive from {t}'s {n}. Good save, pushed wide!","{t}'s {n} tries from outside the box. {g} tips it over!","Ambitious from {t}'s {n} but {g} reads it all the way.","Dipping shot from {t}'s {n}! {g} backpedals and saves!","{t}'s {n} lets rip from 25 yards. Beaten away!","Long-range effort from {t}'s {n} stings {g}'s palms!","Swerving effort from {t}'s {n}! Beaten out by {g}!","From 30 yards! {g} flings himself across to save from {t}'s {n}!","{t}'s {n} unloads from range. Held at the second attempt.","Fizzing drive from distance! {g} takes no chances and parries!","Arrowing toward the corner until {g} intervenes! {t}'s {n} denied from range!","Speculative from {t}'s {n}. Gathered low.","Rasping hit from {t}'s {n}! {g} equal to it!"],
  miss:["{t}'s {n} fires wide! Off target.","Over the bar from {t}'s {n}! Leaned back too far.","{n} drags it just wide for {t}.","Blazed over by {t}'s {n}! Inches too high.","Pulled across the face of goal by {t}'s {n}. Wide.","{n} snatches at it! Over the bar for {t}.","Into the stands from {t}'s {n}! Way too much on it.","Wide of the mark from {t}'s {n}. So close to hitting the target.","Miscued from {t}'s {n}! Gets it all wrong.","Clips the outside of the post! {t}'s {n} will be gutted.","{t}'s {n} had time but couldn't find the target.","Sliced horribly by {t}'s {n}! Miles off target.","{t}'s {n} curls it over from a promising position.","Wild effort from {t}'s {n}! Row Z.","Shanked by {t}'s {n}! Terrible connection.","{t}'s {n} swings a boot and misses the ball entirely!","Grazes the far post on the way past! {t}'s {n} so close.","Hurried his shot. {t}'s {n} needed another touch.","Ballooned over from {t}'s {n}! Had the goal at his mercy.","Just wide of the far post. {t}'s {n} will wonder how that stayed out.","Scooped over by {t}'s {n}! Agonizing.","Side-netting from {t}'s {n}. Close but wrong side of the post.","{t}'s {n} leans back and lifts it over the crossbar.","Inches wide! {t}'s {n} will replay that one in his head.","{t}'s {n} catches it on the shin. Harmless.","Fizzes just over the bar! {t}'s {n} unlucky not to score.","Drags it just past the near post. {t}'s {n} will be furious with himself."],
  corner_miss:["Header from {t}'s {n}... over the bar! Couldn't keep it down.","{t}'s {n} gets a free header but can't direct it! Over.","Glanced wide by {t}'s {n}. Needed to hit the target.","Completely miscued by {t}'s {n}! Should have scored.","Free header for {t}'s {n}... off target! Big miss.","{t}'s {n} can't keep the header down! Over from six yards.","Headed wide from point-blank! {t}'s {n} kicking himself.","{t}'s {n} gets across the front post but the header drifts wide.","Up rises {t}'s {n} but the header sails over. So close.","{t}'s {n} heads it into the ground. Bounces wide.","The delivery finds {t}'s {n}... header over. Chance wasted.","Six yards out and {t}'s {n} puts it wide! How?","Met with power by {t}'s {n} but no accuracy. Off target.","Corner swung in, {t}'s {n} rises... nothing on the header. Wide.","All alone at the back stick, {t}'s {n} heads over! Huge let-off!"],
  miss_lr:["{t}'s {n} tries from range. Sails over.","Ambitious from {t}'s {n}! The shot from distance curls wide.","{t}'s {n} lets fly from 30 yards. Not troubling anyone.","Speculative from {t}'s {n}. Drifts wide of the far post.","{t}'s {n} has a go from outside the box. Over the bar.","{t}'s {n} strikes from distance. Whistles past the post.","{t}'s {n} fancies one from range but fires over.","Long-range punt from {t}'s {n}. Easy for the keeper.","Row Z. {t}'s {n} got that one all wrong.","Optimistic from {t}'s {n}. Never coming down.","{t}'s {n} takes aim from 25 yards... well wide.","Swerving, dipping... and missing. {t}'s {n} from distance.","Better options available. {t}'s {n} shoots from range and wastes it.","The dip never came. {t}'s {n}'s effort clears the bar.","Troubling the fans, not the keeper. {t}'s {n} from range."],
  woodwork:["{t}'s {n} hits the post! So close!","Off the bar! {t}'s {n} inches away!","Rattles the crossbar! {t}'s {n} nearly had it!","Against the post from {t}'s {n}! Agonizing!","Crashes against the frame of the goal! {t}'s {n} can't believe it!","Off the inside of the post and away! Denied by the woodwork!","Thunderbolt from {t}'s {n} smacks the crossbar!","Thumps the upright! {t}'s {n} had the keeper beaten!","The post comes to {o}'s rescue! {t}'s {n} was so close!","It comes back off the bar! {t}'s {n} holds his head!","Cannons off the crossbar! Millimeters away for {t}'s {n}!","The frame of the goal denies {t}'s {n}! It just wouldn't go in!"],
  woodwork_save:["Tipped onto the post by {g}! Incredible!","Fingertips push it onto the bar! Brilliant save!","Pushed onto the frame of the goal by {g}!","Onto the woodwork via {g}'s glove! What a save!","{g} gets just enough to divert it onto the post!","Superb save pushed onto the crossbar! {t}'s {n} denied!","{g} stretches and pushes it onto the frame!","Off the bar from {g}'s save! {t}'s {n} so close!","A glove and the post combine to deny {t}'s {n}!","Somehow it stays out! Fingertips, then the bar! {t}'s {n} robbed!","Turned onto the upright! Magnificent stop!","Clawed onto the crossbar! Unbelievable save to deny {t}'s {n}!"],
  woodwork_hdr:["Header crashes off the crossbar! {t}'s {n} so close from the corner!","{t}'s {n}'s header thunders against the bar!","Off the bar! {t}'s {n} unlucky with that header!","Header off the post! {t}'s {n} smacks the frame!","Powered against the bar by {t}'s {n}! The woodwork saves {o}!","The crossbar rattles! {t}'s {n}'s header stays out!","Inches! {t}'s {n} plants the header against the post!","Nodded onto the woodwork! {t}'s {n} can't believe it!","Bar! {t}'s {n}'s header bounces down and away! No goal!","So near! The header from {t}'s {n} clips the bar!","Denied by the frame! {t}'s {n} met it perfectly!","Upright! {t}'s {n}'s header thuds back out! {o} survive!"],
  foul:["Foul by {t}'s {n}. Free kick {o}.","Late challenge from {t}'s {n}. Free kick {o}.","{t}'s {n} clips the ankle. Referee blows.","{t}'s {n} goes through the back. Free kick.","{t}'s {n} pulls the shirt. Easy call.","{t}'s {n} bundles into the challenge. Foul.","Clumsy from {t}'s {n}. Free kick {o}.","Body check from {t}'s {n}. Stopped the attack.","{t}'s {n} catches the man. Free kick.","Wrestled to the ground by {t}'s {n}. Foul.","{t}'s {n} slides in recklessly. Free kick {o}.","Trip from {t}'s {n}. No hesitation from the referee.","Cynical foul from {t}'s {n}. Killed the counter.","{t}'s {n} uses an arm across the chest. Free kick.","Stands on the ankle. {t}'s {n} gives away a foul.","Shoulder barge from {t}'s {n}. Too aggressive.","{t}'s {n} goes in studs showing. Free kick {o}.","Blocked off by {t}'s {n}. Impedes the run. Foul.","Tugged back by {t}'s {n}. Clear foul.","Shove from {t}'s {n}. Easy decision."],
  foul_pen:["Brought down in the box by {o}'s {n}! PENALTY!","{o}'s {n} clips the attacker in the area! Penalty given!","Fouled in the box! {o}'s {n} couldn't pull out! PENALTY!","{o}'s {n} drags down the attacker! Referee points to the spot!","Handball by {o}'s {n}! PENALTY!","Crunching challenge from {o}'s {n} in the area! PENALTY!","{o}'s {n} catches the attacker's legs in the box! Penalty!","Tripped in the box by {o}'s {n}! PENALTY!","Penalty! {o}'s {n} with a needless shove in the area!","Pointing to the spot! {o}'s {n} the guilty man!","Clumsy from {o}'s {n} in the box! PENALTY!","Wiped out in the area by {o}'s {n}! Spot kick!","{o}'s {n} times it horribly! Penalty conceded!","Arm up from {o}'s {n}! The referee has no doubt! PENALTY!","Reckless in the box from {o}'s {n}! It's a penalty!"],
  yellow:["Yellow card for {t}'s {n}. Into the book.","Booking for {t}'s {n}. Can't argue with that.","Card shown to {t}'s {n}. Cynical challenge.","{t}'s {n} picks up a caution. Reckless.","In the book. {t}'s {n} needs to be careful now.","{t}'s {n} booked for persistent fouling.","Yellow. {t}'s {n} knew what he was doing.","{t}'s {n} carded. Walking a tightrope.","Cautioned. {t}'s {n} catches the referee's eye.","{t}'s {n} goes in the book.","Booking for {t}'s {n}. That was needless.","{t}'s {n} picks up a yellow. One more and he walks."],
  second_yellow:["Second yellow! {t}'s {n} is OFF! Down to {c}!","Two yellows make a red! {t}'s {n} sees the early bath! {c} men.","That's his second booking! {t}'s {n} has to go! Down to {c}!","Off for two yellows! {t}'s {n} leaves {t} with {c}!","{t}'s {n} can't believe it! Second yellow! {c} remain.","He'd been warned! {t}'s {n} picks up a second yellow! Down to {c}!","Dismissed! {t}'s {n} gets a second booking! {t} down to {c}!","Second booking for {t}'s {n}! Off he goes! {c} men left!","Yellow... and red! {t}'s {n} walks! Down to {c}!","Foolish from {t}'s {n}! A second caution and off he goes! {c} left!","The tightrope snaps! {t}'s {n} sent off for a second yellow! {c} men!","No complaints. {t}'s {n} earned both bookings. Down to {c}.","Gone! A second yellow for {t}'s {n}! {c} remain!","Madness from {t}'s {n}! Already booked and he dives in! Off! Down to {c}!","Out comes yellow, then red! {t}'s {n} is off! {c} men!"],
  red_sfp:["Serious foul play! {t}'s {n} gone! {c} men for {t}.","Awful challenge! {t}'s {n} gets a straight red! {c} remain.","Red card all day long! {t}'s {n} is off! Down to {c}!","Dangerous tackle from {t}'s {n}! Straight red! Reduced to {c}!","Horror tackle! {t}'s {n} sees straight red! Down to {c}!","No debate about that one. {t}'s {n} is off. {c} men for {t}.","Shocking from {t}'s {n}! The red card is out! {c} left!","The early bath for {t}'s {n}! Straight red! {t} down to {c}!","Disgraceful challenge from {t}'s {n}! Off without argument! {c} remain!","That's a leg-breaker! {t}'s {n} is rightly sent off! Down to {c}!","Moment of madness from {t}'s {n}! Red! {t} reduced to {c}!","Studs up, knee high! {t}'s {n} walks! Down to {c}!"],
  red_dogso:["Last man! {t}'s {n} brings down the attacker! Red! Down to {c}!","DOGSO! {t}'s {n} denied a clear goalscoring opportunity! Off! {c} men.","Professional foul from {t}'s {n}! Last defender! Red! {c} remain!","Denied a goalscoring opportunity! {t}'s {n} takes one for the team! Down to {c}!","{t}'s {n} hauls down the attacker! Last man! Off! Down to {c}!","He had to! {t}'s {n} brings down the forward with no one else back! Off! {c} men!","Clear goalscoring opportunity denied! {t}'s {n} walks! {c} for {t}!","Tactical foul, last man, red card. {t}'s {n} had no choice. Down to {c}.","Through on goal and brought down by {t}'s {n}! Off he goes! {c} men!","Cynical from {t}'s {n}! Pulls back the attacker clean through! Red! {c} remain!","The keeper was beaten, the defender wasn't having it! {t}'s {n} off! Down to {c}!","One-on-one denied! {t}'s {n} clips the heels! Straight red! {c} left!"],
  red_violent:["Violent conduct! {t}'s {n} throws an elbow! Straight red! Down to {c}!","Disgusting! {t}'s {n} lashes out off the ball! Red card! {c} men!","That's violent conduct! {t}'s {n} headbutts the opponent! Off! {c} remain!","Hands to the face from {t}'s {n}! Straight red! {t} down to {c}!","Inexcusable from {t}'s {n}! Red card! Down to {c}!","{t}'s {n} stamps on the opponent! Violent conduct! Off! {c} left!","Lost his head! {t}'s {n} shoves the opponent to the ground! Red! {c} men!","Off the ball incident! {t}'s {n} elbows the defender! Dismissed! Down to {c}!","Completely lost it! {t}'s {n} kicks out! Red card! {t} reduced to {c}!","Retaliatory kick from {t}'s {n}! Caught on camera! Violent conduct! Off! {c} men!","Ugly scenes! {t}'s {n} goes after the opponent! Red! Down to {c}!","Grabbed him by the shirt and threw him! {t}'s {n} off for violent conduct! {c} remain!"],
  red_abusive:["Sent off for abusive language! {t}'s {n} said too much! Down to {c}!","Red card for dissent! {t}'s {n} crossed the line! {c} men for {t}!","Offensive language toward the officials! {t}'s {n} is off! Down to {c}!","{t}'s {n} loses it at the referee! Red for abusive language! {c} remain!","Whatever {t}'s {n} said, the referee didn't like it! Straight red! Down to {c}!","Dismissed for foul and abusive language! {t}'s {n} only has himself to blame! {c} left!","Mouthed off one too many times! {t}'s {n} walks! Down to {c}!","The referee has had enough! {t}'s {n} sent off for verbal abuse! {c} remain!","Screaming at the linesman! {t}'s {n} shown a straight red! {t} down to {c}!","Gone for dissent! {t}'s {n} went too far! {c} men for {t}!","Words you can't repeat! {t}'s {n} dismissed for offensive language! Down to {c}!","That's a mouthful at the fourth official! {t}'s {n} gets a straight red! {c} men!"],
  pen_saved:["SAVED! {g} guesses right and denies {t}'s {n}!","Penalty saved! {g} springs low to keep {t}'s {n} out!","Read it perfectly! {g} saves from {t}'s {n}!","Kept out! {t}'s {n} goes left and so does {g}!","{g} is the hero! Saves {t}'s {n}'s penalty!","SAVED! Low to his right! {g} denies {t}'s {n}!","Guessed correctly! {g} palms away the spot-kick!","What a save from the penalty! {t}'s {n} denied!","Denied! {g} stands tall and beats it away!","Stopped! {t}'s {n} sees his penalty smothered!","Big hand! The spot kick is turned aside!","Twelve yards, no reward! {g} keeps out {t}'s {n}!","Full stretch! {g} denies {t}'s {n} from the spot!","Down goes {g}... and it stays out! {t}'s {n} denied!","Brilliant from {g}! The penalty is repelled!"],
  pen_missed:["Over the bar! {t}'s {n} blazes the penalty high!","Wide! {t}'s {n} drags the penalty off target!","Off the post! {t}'s {n} can't believe it!","Skied! The pressure got to {t}'s {n}!","Slipped on the run-up! {t}'s {n} balloons it over!","Weak penalty from {t}'s {n}. Way off target.","Hits the bar! {t}'s {n}'s penalty crashes off the crossbar!","{t}'s {n} puts the penalty wide! Terrible miss!","High, wide and anything but handsome! {t}'s {n} misses!","Dragged past the post! {t}'s {n} buries his head in his hands!","The post saves the keeper! {t}'s {n} denied by the frame!","Nowhere near! {t}'s {n} snatches at the penalty!","Ballooned into the stands! Awful from {t}'s {n}!","Too casual! {t}'s {n} chips it wide of the post!","Horrible penalty. {t}'s {n} never looked confident."],
  offside:["Offside against {t}. {n} mistimed the run.","Flag up. {t}'s {n} caught offside.","{t}'s {n} went too early. Offside.","Linesman's flag. {t}'s {n} beyond the last man.","{t}'s {n} is offside. Good call.","Well-timed trap from {o}. {t}'s {n} caught out.","Offside. {t}'s {n} strayed ahead of the line.","Marginal but correct. {t}'s {n} flagged offside.","{t}'s {n} drifts offside. Move is dead.","The flag goes up. {t}'s {n} a fraction offside.","Run timed too early by {t}'s {n}. Offside.","{t}'s {n} springs forward but the flag is up."],
  corner_retain:["Corner half-cleared. Still {t}'s ball.","Loose clearance, {t} recycle it.","Headed out but only as far as {t}.","Partially cleared. {t} keep the pressure on.","Punched away by the keeper but {t} gather.","Cleared to the edge. {t} reload.","Knocked away but it falls to {t}.","Weak clearance from {o}. {t} maintain possession.","Scrambled out, but {t} come again.","Only as far as the edge. {t} still have it.","Nodded clear... and straight back to {t}.","{o} can't get it away. {t} probing again.","Second phase. {t} work it back in.","Half-punched by the keeper. {t} recycle.","The clearance lands at a {t} boot. Pressure stays on."],
  corner_clear:["{n} clears {o}'s lines decisively.","Headed away by {n}. Danger over.","{n} deals with the corner comfortably.","Strong defending from {n}. Corner neutralized.","{n} claims it. Dealt with.","{n} punches it clear. No danger.","{n} with a decisive header. Threat over.","{n} gets in the way. Corner cleared.","Cleared with authority by {n}.","{n} stands firm. Headed away."],
  corner_won:["Corner {t}.","Pushed behind! Corner to {t}.","Behind for a corner! {t} send men forward.","Deflected behind. Corner {t}.","Another set piece opportunity. Corner {t}.","Behind off the last defender. Corner {t}.","Cleared for a corner! {t} sending bodies up.","Last touch {o}. Corner {t}."],
  miss_corner:["Takes a wicked deflection off {o}, behind for a corner.","Nicks off a defender's boot. Corner {t}.","Cannons off {o} and behind. Corner {t}.","Deflects off a despairing challenge. Corner {t}.","Inside out off a defensive leg. Corner {t}."],
  corner_again:["Another corner {t}.","Taken short... and another corner {t}!","Still {t}'s corner. The pressure builds.","Worked back in... and it's another corner!","The corner leads to another! {t} keep the pressure on.","Blocked behind. Corner number two in quick succession for {t}.","In it comes, out it goes... and behind again. Corner {t}.","{o} can only put it behind. {t} will go again.","Deflected over. {t} keep the set-piece pressure coming.","Same routine, same result. Another {t} corner."],
  corner_delivery:["{t}'s {n} stands over the corner. In it comes!","The delivery from {t}'s {n}! Into the mixer!","{t}'s {n} whips it into the box!","{t}'s {n} curls it toward the six-yard area!","In it comes from {t}'s {n}! Looking for heads!","{t}'s {n} delivers to the far post!","{t}'s {n} floats it to the near post!","Swinging delivery from {t}'s {n}!","{t}'s {n} fires it in low! Near post!","Inswinger from {t}'s {n}! Bodies everywhere!"],
  corner_rebound:["Off the woodwork and behind for a corner!","Parried behind! Corner {t}.","Tipped over! Corner to {t}.","Rebounds for a corner!","The save deflects behind for a corner!","Pushed behind by the keeper! Corner {t}."],
  free_kick:["Free kick in a shooting position for {t}. {n} stands over it.","{t} with a direct free kick in range. {n} steps up.","Foul leaves {t} a real sight of goal. {n} eyes the wall.","{t}'s {n} places the ball down for the free kick.","Dangerous free kick for {t}. {n} takes the run-up.","Wall's set. {t}'s {n} ready to strike it.","{n} fancies this one for {t}. Free kick in a good area.","{t} have a direct shot at goal. {n} over the ball.","Promising free kick for {t}. {n} lines it up.","{t}'s {n} steps back, sizing up the free kick."],
  buildup:["{t}'s {n} drives forward into {o}'s half.","{t} working it wide. {n} has options.","{t} probing through the middle. {n} on the ball.","{t}'s {n} carries it forward. Space opening up.","Ball switched by {t}. {n} receives in space.","{t} patient in possession. {n} picks the pass.","Good move from {t}. {n} advancing.","{n} plays a one-two and surges forward for {t}.","{t}'s {n} finds space between the lines.","{t} building nicely. {n} turns and looks forward.","Neat combination from {t}. {n} carrying it forward.","{t}'s {n} clips one over the top. {t} progressing.","Quick passing from {t}. {n} picks it up on the half turn.","{t}'s {n} beats the press and drives on.","{t} overloading the flank. {n} involved.","{t}'s {n} drops deep, collects, turns and plays forward.","Sharp pass from {t}'s {n}. Through the first line.","Crossfield ball from {t}'s {n}. Play shifted wide.","{t}'s {n} threads it through the midfield. On the move.","Lovely first touch from {t}'s {n}. Turns and plays it forward."],
  z_neutral:["{t} controlling the tempo.","Midfield contest. {o} pressing.","Cagey. Neither side committing.","Throw-in {t}. Worked short.","Loose ball in midfield. Scramble.","Ball bobbling around. {t}'s {n} tidies up.","{t} knocking it around. No urgency.","Both sides keeping the ball for now.","{t}'s {n} sprays it wide. Tempo drops.","{o} win it back. Sideways.","Nothing happening in this spell.","Stalemate in midfield.","{t} trying to find a rhythm. {o} denying space.","{t}'s {n} holds it up. Waiting for runners.","Neither side in control.","Physical battle in the center. No quarter given.","{t}'s {n} plays it backwards. Lacking options.","{t} probing without threatening.","{o} sitting back. {t} circulating.","{t}'s {n} clips one sideways. Patience."],
  enter_box:["{t}'s {n} feeds it into the area! Dangerous!","Chance! {t}'s {n} in space inside the box!","{t} work it through! {n} in behind!","{n} picks it up in a dangerous position for {t}!","{t}'s {n} cuts inside and gets a sight of goal!","Lovely pass! {t}'s {n} is through on goal!","{t}'s {n} drives into the penalty area!","Threaded through! {t}'s {n} latches onto it!","One on one! {t}'s {n} bearing down on the keeper!","{t}'s {n} peels off the defender! Ball played in!","In behind! {t}'s {n} is clean through!","{t}'s {n} bursts into the box! This is a chance!","Slipped in! {t}'s {n} is free inside the area!","{t}'s {n} picks it up on the edge of the six-yard box!","Dangerous position! {t}'s {n} has the goal in his sights!"],
  chance_created:["{t}'s {n} threads it through! That's a chance!","What a ball from {t}'s {n}! Someone's in!","{t}'s {n} plays a killer ball into the box!","Incisive pass from {t}'s {n}! In behind!","{t}'s {n} picks out the run perfectly!","{t}'s {n} splits the defence wide open!","Slide-rule pass from {t}'s {n}! Chance created!","{t}'s {n} finds the gap with a sublime through ball!","Vision from {t}'s {n}! Plays it in behind!","{t}'s {n} releases it at the perfect moment!","Wonderful ball from {t}'s {n}! The defence is carved open!","{t}'s {n} clips it over the top! Someone's through!"],
  pressure:["Still {t}. Relentless pressure.","{o} under the cosh. {t} keep coming.","{t} camped in {o}'s half. Wave after wave.","{o} pinned deep. {t} won't relent.","{t} keep recycling. {o} can't escape.","{t} suffocating {o}. All hands defending.","{o} haven't touched the ball in minutes. {t} dominant.","{t} laying siege to {o}'s goal.","Bombardment from {t}. {o}'s defense under strain.","{t} camping in the final third. Feels inevitable.","All {t}. {o} clinging on.","{t} sustaining the pressure. {o} scrambling."],
  counter:["COUNTER! {t} catch {o} up the pitch! {n} leads the charge!","{t} break at pace! {n} driving forward!","Long ball over the top! {t}'s {n} racing clear!","Turnover! {t}'s {n} sprints into space!","{t} hit {o} on the break! {n} carrying it!","Quick transition! {t}'s {n} has support!","Intercepted! {t}'s {n} launches the counter!","{o} caught out! {t}'s {n} breaks with pace!","{t} spring forward! {n} galloping into {o}'s half!","Three on two! {t}'s {n} leading the break!","{o} overcommitted! {t}'s {n} exploits the gap!","Released! {t}'s {n} in behind with acres!","Stolen! {t}'s {n} picks it off and drives forward!","{t} on the counter! {n} has options either side!","Rapid break from {t}! {n} surging through the middle!"],
  sustain:["{t} working it around the edge of the box.","{t} keep probing. {o} holding firm.","{t}'s {n} looking for an opening. Recycled.","Patient from {t}. Waiting for the gap.","{t}'s {n} tries to thread it through. Blocked.","{t} shifting it side to side. {o} staying compact.","{t}'s {n} feints one way, goes the other. Still blocked.","{o} standing firm. {t} can't break through.","{t} patient in the final third. Looking for the killer ball.","{t}'s {n} drops a shoulder. The defender reads it.","Good defending from {o}. {t} recycling.","{t} recycling possession outside the box. {o} resolute.","{t}'s {n} looks for the channel. Cut out.","{t} knocking on the door. {o} barricading it.","{t}'s {n} whips it across the box. Cleared!"],
  neutral:["{t} passing it around at the back. No rush.","Cagey spell. Neither side committing.","{t} probe down the flank. Cross blocked.","Midfield tussle. Every second ball contested.","{o} press high. {t} play through it.","{t} in {o}'s half. Searching for openings.","Half chance breaks down. {t}'s {n} loses possession.","Long ball from {o}. Headed away.","{t} building from the back. Methodical.","{t} trying to find a route through. {o} compact.","Sideways from {t}. Looking for the gap.","Ball out for a throw. {t} regroup.","Scrappy phase of play. Nobody in control.","{o} soaking up pressure. Well-organized.","{t}'s {n} tries a through ball. Intercepted.","Lots of {o} bodies behind the ball.","Quiet passage. {t} keeping the ball without penetrating.","Midfield pinball. Neither team in command.","{t} switching play from side to side.","Tactical foul from {o}. Breaks {t}'s momentum.","{o} sitting deep. Inviting {t} onto them.","Nothing doing for {t}. {o} have numbers back.","Getting heated in midfield. Referee has a word.","End-to-end briefly. Ball bouncing between halves.","Drinks break. Managers issuing instructions."],
  time_waste:["{t} taking their time over the restart.","{t} in absolutely no hurry.","Ball boy taking his time. {t} happy to wait.","{t} slowing the game down. {o} frustrated.","{t} running down the clock. Crowd getting restless.","Every restart takes an age. {t} know exactly what they're doing.","The keeper examines the ball at length. {t} in no rush.","A leisurely stroll to the corner flag from {t}.","Cramp, apparently. The physio jogs on. {t} happy with the delay.","{t} argue over who takes the throw. The clock ticks on.","Substitution board up... eventually. {t} milking every second.","Watch-tapping from the referee. {t} unmoved."],
  press_won:["{t} press and win it back!","Turnover! {t}'s pressing pays off!","{t} win the ball high up the pitch!","Good press from {t}! Won the ball!","{t} force the error! Ball turned over!","High press from {t} forces the turnover!","Hunted down! {t} strip the ball loose in {o}'s half!","{o} play their way into trouble! {t} pounce!","Swarmed! Three {t} shirts and the ball is won!","The press bites! {t} regain it high!","Nowhere to go for {o}! {t} steal it back!","Trapped by the touchline! {t} win it off the press!"],
  chance_magic:["{t}'s {n} nutmegs the defender and bursts through!","{t}'s {n} drops a shoulder, cuts inside and drives into the box!","{t}'s {n} flicks it over the defender's head and collects! Through on goal!","{t}'s {n} beats two men with a drag-back and accelerates clear!","{t}'s {n} dances past three challenges on a mazy dribble!","{t}'s {n} spins away from the marker with a Cruyff turn! Space ahead!","{t}'s {n} rolls the ball through the defender's legs and races on!","{t}'s {n} chops inside off the right and leaves the fullback for dead!","{t}'s {n} knocks it past the defender and wins the footrace!","{t}'s {n} takes on two with quick feet and emerges in space!","{t}'s {n} feints left, shifts right, and surges past the last man!","{t}'s {n} picks up the ball on the halfway line and drives at the defense!"],
  trap_beaten:["{t}'s {n} times the run perfectly! Clean through behind the high line!","{t}'s {n} stays onside and latches onto the through ball! One on one!","{t}'s {n} beats the offside trap! Sprints clear into the channel!","Ball over the top and {t}'s {n} is in behind! The trap has failed!","{t}'s {n} peels off the last defender and collects! Racing through on goal!","{t}'s {n} holds the run and goes! Past the high line and clear!","The flag stays down! {t}'s {n} is away! Clean through!","Caught square! {o}'s line is breached and {t}'s {n} is gone!","One ball undoes the whole back line! {t}'s {n} through on goal!","{o} step up... too late! {t}'s {n} is in behind!","Timed to the centimetre! {t}'s {n} bursts through the gap!","Gambled and lost! {o}'s high line is torn open by {t}'s {n}!"],
  clearance_edge:["{n} clears, but only to the edge.","Headed out by {n}. Ball at the edge of the box.","{n} can't clear the lines properly. Ball falls loose.","Last-ditch clearance from {n}. Not convincing.","{n} scrambles it away. Still in {o}'s half.","Cleared under pressure by {n}. Just about.","Booted away by {n}. Not out of danger yet.","{n} hacks it clear. Temporary relief.","Anywhere will do! {n} smashes it clear, but not far.","Half a clearance from {n}. The danger lingers.","{n} throws a body at it. The ball squirts to the edge.","Desperate stuff from {n}. It drops just outside the box."],
  clearance_mid:["Cleared by {n}. Midfield.","{n} wins the ball and clears it long.","Headed out by {n}. Back in the middle third.","{n} deals with it comfortably. Ball in midfield.","Cleared to halfway by {n}.","{n} clears it. {o} regroup."],
  tackle_won:["{o}'s {n} slides in! Won it cleanly!","Crunching tackle from {o}'s {n}! Ball won!","What a challenge from {o}'s {n}! Timed it perfectly!","{o}'s {n} gets a foot in! Possession won!","{o}'s {n} reads it and nips in! Dispossessed!","{o}'s {n} commits and wins it! Great tackle!","In hard from {o}'s {n}! Clean as a whistle!","{o}'s {n} stands tall! Tackles and wins it!","{o}'s {n} puts in a trademark challenge!","{o}'s {n} recovers and tackles! Superb!","Textbook from {o}'s {n}! Ball cleanly won!","{o}'s {n} sticks a leg out and takes it! Well timed!"],
  interception:["{o}'s {n} reads it! Steps across and intercepts!","Intercepted by {o}'s {n}! Saw it coming a mile off!","{o}'s {n} cuts out the pass! Great anticipation!","Sharp from {o}'s {n}! Picks it off before it arrives!","{o}'s {n} gets across the lane! Intercepted!","Read like a book by {o}'s {n}! Cut out!","{o}'s {n} jumps the passing lane! Snuffed out!","{o}'s {n} pounces on a loose ball! Chance gone!","Brilliant reading from {o}'s {n}! Never getting through!","{o}'s {n} anticipates the through ball! Picked off!","The pass was telegraphed. {o}'s {n} takes it gratefully!","{o}'s {n} steps in front! Intercepted cleanly!"],
  def_block:["{o}'s {n} throws himself in front of it! Blocked!","Last-ditch block from {o}'s {n}! Heroic!","{o}'s {n} gets a vital block in! Saved his team!","Blocked! {o}'s {n} puts his body on the line!","{o}'s {n} sticks out a boot! Crucial block!","Hurls himself at it! {o}'s {n} blocks the danger!","{o}'s {n} stands firm! Shuts the door!","Flung himself in the way! {o}'s {n} denies it!","{o}'s {n} slides across! Gets something on it!","The ball crashes into {o}'s {n}! Smothered!","Brave from {o}'s {n}! Takes it on the chest!","{o}'s {n} closes the angle and blocks!"],
  transition:["{o} win it and break forward.","Turnover. {o} have the ball.","{t} lose it in midfield. {o} advance.","Loose ball falls to {o}. {t} retreating.","{t} lose it cheaply. {o} looking to exploit.","{o} win it back in the middle.","Possession flips. {o} on the move.","Sloppy from {t}. {o} take full advantage of the loose pass.","{o} pick the pocket and push forward.","Given away by {t}. {o} spring upfield.","The pass is cut out. {o} in possession now.","{t} overplay it. {o} pounce and advance."],
  long_ball:["{t} go direct. Second ball contested.","{t} play it long. {o} head it away.","{t} bypass the midfield. Ball launched forward.","{t} send it long. Aerial battle.","Route one from {t}. {o} deal with it.","Channel ball from {t}. Shepherded out.","Up it goes from {t}. Knocked down and scrapped for.","No messing from {t}. Launched toward the front line.","Straight over the top from {t}. Long and hopeful.","Direct from {t}. The flick-on comes to nothing.","A raking ball forward from {t}. Dealt with in the end.","Long from {t}. The striker can't bring it down."],
  sub_in:["Fresh legs. {t}'s {n} replaces {x}.","{t} make a change. {x} off, {n} on.","Change for {t}. {n} enters, {x} makes way.","Here comes {n} for {t}. {x}'s work is done.","The board goes up. {t} swap {x} for {n}.","{x} trudges off. {n} sprints on for {t}.","Tactical switch from {t}. {n} on for {x}.","Straight to the bench for {t}. {n} replaces {x}.","Applause for {x} as he makes way. {n} joins the fray for {t}.","That's it for {x}. {n} takes over for {t}.","{n} strips off the bib and enters for {t}. {x} comes off.","A roll of the dice from {t}. {n} on, {x} off.","Off comes {x}, shaking his head. On goes {n} for {t}.","Like-for-like change from {t}. {n} in for {x}."],
  injury_event:["{t}'s {n} is down and staying down.","Concern for {t}. {n} clutching his ankle.","The physio is on for {t}'s {n}.","Just a knock for {t}'s {n}. He'll run it off.","Down goes {t}'s {n}. Nothing malicious, just awkward.","Hamstring, by the look of it. {t}'s {n} pulls up sharply.","Treatment needed for {t}'s {n}. The bench looks worried.","A hobble to the touchline for {t}'s {n}.","Nasty collision. {t}'s {n} comes off worse.","Straight away {t}'s {n} signals to the bench. Not a good sign.","Lengthy stoppage here. {t}'s {n} in real discomfort.","Up and moving again. {t}'s {n} shakes it off.","Ice and a bandage for {t}'s {n}. He'll soldier on."],
  ht_whistle:["That's the break.","Referee blows for half-time.","Half-time. Time to regroup.","The whistle goes. Forty-five in the books.","And that's the half.","Time for a breather. Half-time.","There's the whistle. Down the tunnel they go.","Break time. Oranges and instructions.","Forty-five minutes gone.","One half done, one to go.","Whistle. Interval.","Players head for the tunnel. Half-time."],
  ft_whistle:["It's all over!","That's it. Final whistle.","The referee ends it.","Full-time. Done and dusted.","There goes the whistle! It's finished!","All over. Handshakes all round.","Peep peep peep! That's full-time!","No more time. The final whistle sounds.","Nothing more to play. The whistle ends it.","Finished. The referee brings it to an end.","And there it is. Full-time.","One last whistle. It's over.","Over. Done. Full-time."],
  et_start:["Thirty more minutes to settle this.","Extra time. Here we go again.","Deadlocked after ninety. Extra time beckons.","Nothing separates them. Extra time it is.","On to extra time. Tired legs everywhere.","An additional half hour to find a winner.","Here comes extra time. Who has anything left?","The players gather themselves. Extra time under way.","No decision yet. Thirty minutes more.","Half an hour more. Someone has to blink.","Cramp, courage and fine margins. Extra time.","Still level. We play on."],
  kickoff:["We're underway!","And they're off.","{t} get us started.","The referee's whistle. Game on.","Kick-off. Here we go.","First touch to {t}.","Under way at last.","Whistle blown, ball rolling. We're off.","Away we go.","Tapped off by {t}. Up and running.","Game on. {t} in possession from the start.","Off we go then."],
  drink_break:["Quick drinks break.","Water break. Managers have a word.","A pause for fluids.","Drinks on the touchline. Brief huddle from both benches.","Cooling break. The tempo can wait.","Bottles out. A minute to reset.","The referee signals a drinks break.","Hydration stop. Coaches make the most of it.","Time for water. Tactical whiteboards appear.","Play pauses. Everyone takes on water.","Brief stop for drinks. Some walk, some listen, some just breathe.","Out come the bottles and the clipboards."],
};


// WHICH PLAYERS A STYLE LEANS ON, and how hard. Weights sum to 1.0 in every entry so fits are
// comparable between styles; span is the rating gap (times FIT_SPAN) that moves fit by one.
// EVERY STYLE HAS ITS OWN ROW. Four of them used to share a neighbour's curve -- Possession as
// Tiki-Taka, Route One and Second Ball as Counter, Catenaccio and Zona Mista as Park The Bus,
// La Nuestra as Gegenpress -- which made each shared pair indistinguishable to fit by construction:
// no squad could be built for Route One rather than Second Ball, so whichever of the pair carried
// the stronger stamp was the right choice for every side in the game. Across NL1 that left seven
// of thirteen styles as nobody's best, and nothing about a squad could ever have changed it.
// Balanced deliberately has NO entry: it asks nothing of your squad, which is what makes it the
// honest fallback, and it collects no fit rating either way.
export const STYLE_FIT_SPOS = {
  // Width wins it: the wide men, and the full-backs who overlap them.
  wingplay:      { wide: 0.45, fb: 0.20, fwd: 0.20, gk: 0.15, span: 74 },
  // Everything runs through the middle third.
  tikitaka:      { cmid: 0.50, def: 0.20, fwd: 0.15, gk: 0.15, span: 63 },
  // Builds from the back: the centre-halves and the keeper are on the ball as much as midfield is.
  possession:    { cmid: 0.40, def: 0.30, gk: 0.15, fwd: 0.15, span: 63 },
  // Tiki-Taka pointed at goal: the men beyond the ball matter as much as the men on it.
  verticaltiki:  { cmid: 0.35, fwd: 0.30, wide: 0.15, def: 0.10, gk: 0.10, span: 63 },
  // There is nowhere to hide in a press -- every outfielder has to be able to do it.
  gegenpress:    { all: 0.40, cmid: 0.20, def: 0.20, gk: 0.20, span: 58 },
  // La gambeta: the dribblers, wide and through the middle, and the men they play in.
  lanuestra:     { cmid: 0.30, wide: 0.25, fwd: 0.25, def: 0.10, gk: 0.10, span: 58 },
  // Absorb, then hurt them: pace to break with, and a back line that survives until then.
  counterattack: { fwd: 0.40, wide: 0.20, def: 0.25, gk: 0.15, span: 63 },
  // A target man, and a back line that can launch it. Midfield is bypassed.
  routeone:      { fwd: 0.45, def: 0.30, gk: 0.15, cmid: 0.10, span: 63 },
  // The knock-down is a midfield fight: the front men win the first ball, midfield the second.
  secondball:    { fwd: 0.35, cmid: 0.35, def: 0.20, gk: 0.10, span: 63 },
  // The block, the keeper behind it, and the one man who finishes the break.
  catenaccio:    { def: 0.45, gk: 0.25, fwd: 0.20, cmid: 0.10, span: 60 },
  // The deep block that builds rather than clears: midfield is on the ball.
  zonamista:     { def: 0.40, gk: 0.20, cmid: 0.25, fwd: 0.15, span: 60 },
  // A back line and a goalkeeper, and enough legs in front of them to screen it.
  parkthebus:    { def: 0.55, gk: 0.30, cmid: 0.15, span: 60 },
  // A mid-block is midfield-AND-defence led.
  cholismo:      { cmid: 0.40, def: 0.35, gk: 0.15, fwd: 0.10, span: 61 },
};

// What a full weight of missing personnel costs. 0.60 puts a style whose entire key group is absent
// at roughly 0.73 fit, which through ME_FIT is the whole of the drill floor: playing a system you
// have none of the players for is as bad as having no plan, and no worse.
export const FIT_MISS = 0.60;

// A SYSTEM IS LIMITED BY ITS WORST KEY MAN, NOT ITS AVERAGE ONE. Fit took the mean of a role group,
// so an 85 winger alongside a 57 scored exactly what two 71s scored -- and in football those are not
// the same side, because the weak flank gets attacked for ninety minutes.
// It is also where the only real signal is. Measured across all 61 clubs: the gap between a group's
// average and the squad's own average has a standard deviation of 2.0 rating points, which through
// the old span is worth 0.03 of fit and is why 52% of club-by-style pairs sat inside 0.98-1.02. The
// spread WITHIN a role averages 4.2 points and reaches 28. Fit was reading the flat quantity and
// discarding the varied one.
// FIT_WEAK 0.5 is a half-and-half blend of the group mean and its worst member.
// ...and the spans were fitted for the old population-centred mapping that `mid` served, which the
// zero-mean rewrite retired without re-fitting them. At 58-74 in the denominator a six-point deficit
// moved fit by a tenth. Halved, so the quality term has range comparable to the supply term.
export const FIT_WEAK = 0.5, FIT_SPAN = 0.5;

// A MAN OUT OF POSITION IS NOT THE PLAYER HIS RATING SAYS HE IS. natPos has existed on every player
// since the formation-change work and is read NOWHERE in src/engine -- a striker fielded at centre
// half was worth his full OVR to the shape, the block and the fit alike. Fit is the honest place to
// charge it: the question it asks is whether this squad can carry out this system, and eleven men
// in the wrong shirts cannot.
// Positions sit on a depth/width grid, so the cost is a distance rather than a table of pairs.
// Depth is the expensive axis -- a striker at the back is a catastrophe, a left-back on the right is
// an inconvenience -- and the keeper is its own case, because there is no such thing as nearly a
// goalkeeper.
export const FIT_POS_XY = { GK:[0,0], CB:[1,0], LB:[1,-1], RB:[1,1], DEF:[1,0],
                     LWB:[2,-1], RWB:[2,1], DM:[2,0],
                     CM:[3,0], LM:[3,-1], RM:[3,1], MID:[3,0],
                     AM:[4,0], LW:[4,-1], RW:[4,1], CF:[4.5,0],
                     ST:[5,0], FWD:[5,0] };

export const FIT_OOP_DEPTH = 4, FIT_OOP_SIDE = 3, FIT_OOP_GK = 25;

export const fitEffOvr = (p) => {
  const o = p.ovr || 65, np = p.natPos || p.spos || p.pos, sp = p.spos || p.pos;
  // A man with positions of his own (src/data/positions.js) is worth what the app shows him at in this place: his
  // rating in either of his, about what his own position's skills cost him anywhere else.
  if (p.own?.length && sp) return Math.max(20, ovrAt(o, p.own, sp));
  if (!np || np === sp) return o;
  if ((np === "GK") !== (sp === "GK")) return Math.max(20, o - FIT_OOP_GK);
  const a = FIT_POS_XY[np], b = FIT_POS_XY[sp];
  if (!a || !b) return o;
  return Math.max(20, o - Math.abs(a[0] - b[0]) * FIT_OOP_DEPTH - Math.abs(a[1] - b[1]) * FIT_OOP_SIDE);
};

// A WING-BACK IS NOT A WINGER, AND A DM IS NOT AN ATTACKING MIDFIELDER. Membership of a role used to
// be a yes/no: six different positions all counted as fully "wide", so a 3-5-2's wing-backs made it a
// perfect Wing Play side and a holding midfielder was worth exactly what a number ten was worth to
// Tiki-Taka. That is the same flattening as the missing-winger bug, one level down -- the shape
// technically fields the role, so nothing is charged.
// Each position now contributes a WEIGHT to each role. Supply is the sum of those weights, so two
// wing-backs are 1.2 wingers rather than 2, and quality is their weighted mean. Full-backs carry a
// quarter of the width, which is why a back four gives a shape SOME wide presence without being a
// wide system, and the wide men carry a little of the full-back role, which retires the old
// no-fullbacks special case: a 3-4-3 is covered by its wide players rather than exempted by a branch.
export const FIT_ROLE_W = {
  LW:  { wide: 1.00, fb: 0.15 },              RW:  { wide: 1.00, fb: 0.15 },
  LM:  { wide: 0.80, fb: 0.40, cmid: 0.30 },  RM:  { wide: 0.80, fb: 0.40, cmid: 0.30 },
  LWB: { wide: 0.60, fb: 1.00, def: 0.70 },   RWB: { wide: 0.60, fb: 1.00, def: 0.70 },
  LB:  { wide: 0.25, fb: 1.00, def: 1.00 },   RB:  { wide: 0.25, fb: 1.00, def: 1.00 },
  CB:  { def: 1.00 },
  DM:  { cmid: 0.80, def: 0.40 },
  CM:  { cmid: 1.00 },
  AM:  { cmid: 0.85, fwd: 0.30 },
  CF:  { fwd: 0.85, cmid: 0.30 },              // a second striker: mostly a forward, a little of a ten
  ST:  { fwd: 1.00 },
  GK:  { gk: 1.00 },
  // Squads carrying only a broad pos rather than a specific one. Deliberately blunt: an unspecified
  // defender is most of a centre-half and a bit of a full-back, and nothing is a winger by accident.
  DEF: { def: 0.90, fb: 0.35, wide: 0.10 },
  MID: { cmid: 0.85, wide: 0.20 },
  FWD: { fwd: 0.95 },
};

export const fitRoleW = (sp, role) => (role === "all" ? (sp === "GK" ? 0 : 1) : (FIT_ROLE_W[sp]?.[role] ?? 0));

// HOW MANY OF EACH A STYLE NEEDS ON THE PITCH, not just how good they are. Anything unlisted needs
// one. This is the half computeStyleFit never had: it asked whether your wide men were good and
// never whether you had any.
export const STYLE_FIT_NEED = {
  // DEMANDING SPECIALISTS, NOT ADEQUATE COVERAGE. These were headcounts of what an ordinary shape
  // already fields, so a plain 4-3-3 satisfied nearly every style and the supply term went silent for
  // three quarters of club-by-style pairs. A system should want MORE of its key role than a generic
  // formation supplies, or picking it says nothing about your squad.
  // Graded units (see FIT_ROLE_W), and what the common shapes actually supply:
  //             wide   cmid    def    fwd
  //   4-3-3     2.50   3.00   4.00   1.00
  //   4-4-2     2.10   2.60   4.00   2.00
  //   4-2-3-1   2.50   2.45   4.80   1.30
  //   3-5-2     1.20   3.00   4.40   2.00
  // Two actual wingers with the full-backs behind them. A 3-5-2 supplies 1.2 of it.
  wingplay:      { wide: 2.5, fb: 2, fwd: 1 },
  tikitaka:      { cmid: 3.5, def: 4, fwd: 1 },
  possession:    { cmid: 3.2, def: 4, fwd: 1 },
  // Somebody beyond the striker: an AM is 0.3 of a forward, so a 4-2-3-1 supplies exactly this.
  verticaltiki:  { cmid: 3.0, fwd: 1.3, def: 4 },
  cholismo:      { cmid: 3.2, def: 4, fwd: 1 },
  // Pressing is legs in midfield as much as a back line -- there is nowhere to hide in it. 3.4, not
  // 3: at 3 every common shape cleared it and Gegenpress asked nothing of anybody.
  gegenpress:    { def: 4, cmid: 3.4 },
  // Actual wide dribblers, not wing-backs: a 3-5-2 supplies 1.2 of the 2.
  lanuestra:     { cmid: 3.0, wide: 2.0, def: 4 },
  // A front two and runners wide of them.
  counterattack: { fwd: 2.0, wide: 1.5, def: 4 },
  // The target man and his partner. A flat 4-4-2 supplies exactly 2.0 and is a shade short.
  routeone:      { fwd: 2.2, def: 4 },
  // A front two AND bodies arriving on the knock-down.
  secondball:    { fwd: 2.0, cmid: 3.0, def: 4 },
  // Five at the back, which is what these shapes are for: a back four supplies 4.0 against 4.5, a
  // back five with wing-backs 4.4. Plus a screen in front of it rather than a lone holder.
  parkthebus:    { def: 4.5, cmid: 2.5 },
  catenaccio:    { def: 4.5, cmid: 2.5 },
  // ...and for the block that builds, the extra man in midfield is who builds.
  zonamista:     { def: 4.5, cmid: 3.0 },
};

// One pass over the XI, resolved per role, then collapsed into the one number meFitFor hands the match.
// Ratings here are fitEffOvr, not raw OVR: a man in the wrong position is not the player his rating
// says he is, and until now nothing in the project charged for that.
export function _fitParts(style, squad) {
  const w = STYLE_FIT_SPOS[style]; if (!w) return null;
  const starters = squad.filter(p => !p.bench);
  const own = starters.length ? starters.reduce((a, p) => a + fitEffOvr(p), 0) / starters.length : 65;
  const need = STYLE_FIT_NEED[style] || {};
  const roles = {};
  const grp = (key) => {
    const m = starters.filter(p => fitRoleW(p.spos || p.pos, key) > 0);
    // A MISSING POSITION IS NOT A 65-RATED PLAYER. An empty group used to score a flat 65, so a
    // shape with nobody wide "had" two average wingers and Wing Play on a 75-rated side computed
    // 0.94 -- the entire basis of the style absent, for six per cent. Empty now scores the squad's
    // own average, which is neutral on QUALITY, and the absence is charged as SUPPLY below.
    // Weighted by how much of this role each man actually is, so a wing-back lifts the wide group
    // less than a winger does and drags it less when he is poor.
    const ws = m.map(p => fitRoleW(p.spos || p.pos, key)), os_ = m.map(fitEffOvr);
    const wsum = ws.reduce((a, b) => a + b, 0);
    const mean = wsum ? os_.reduce((a, o, i) => a + o * ws[i], 0) / wsum : own;
    // How far this role's WORST man falls below its own average. Charged relative to how lopsided
    // the squad is in general (see penBar), because a blend toward the minimum is always negative --
    // uncentred it is a flat tax on having a style at all, and Balanced pays no fit, so it would
    // quietly make the no-instruction style the strongest thing in the game.
    // Supply is the SUM of the weights, not a headcount: two wing-backs are 1.2 wingers.
    roles[key] = { avg: mean, pen: os_.length ? FIT_WEAK * (mean - Math.min(...os_)) : 0,
                   miss: Math.max(0, 1 - wsum / (need[key] ?? 1)) };
  };
  for (const k of ["wide", "fb", "fwd", "cmid", "def", "gk", "all"]) grp(k);
  // The squad's typical lopsidedness across the four outfield roles, so the weak-link term measures
  // whether THIS role is unusually top-heavy rather than whether the squad has any spread at all.
  const ks = ["wide", "cmid", "def", "fwd"].filter(k => roles[k]);
  const penBar = ks.length ? ks.reduce((a, k) => a + roles[k].pen, 0) / ks.length : 0;
  return { w, own, span: (w.span ?? 20) * FIT_SPAN, roles, penBar };
}

// MEASURED AGAINST THE SQUAD'S OWN LEVEL, not a population median. Centring on the population
// conflated squad QUALITY with style SUITABILITY: a strong side scored high fit for every style, so
// the sixteen best national teams all sat at ~1.13 and collected a flat bonus that had nothing to do
// with whether the system suited them. Quality is already priced in OVR. What decides whether a side
// can carry out a system is whether its strength sits WHERE the system needs it, plus whether the
// bodies are there at all.
export const _fitOf = (avg, miss, own, span) =>
  Math.max(0.3, Math.min(1.25, 1 + (avg - own) / span - miss * FIT_MISS));

export function computeStyleFit(style, squad) {
  const P = _fitParts(style, squad); if (!P) return 1;
  let avg = 0, miss = 0, pen = 0;
  for (const k of ["wide", "fb", "fwd", "cmid", "def", "gk", "all"]) {
    const wt = P.w[k]; if (!wt) continue;
    avg += wt * P.roles[k].avg; miss += wt * P.roles[k].miss; pen += wt * (P.roles[k].pen - P.penBar);
  }
  return _fitOf(avg - pen, miss, P.own, P.span);
}

export const STRAT_DEF = { tempo:0, width:0, passingDir:0, chanceCreation:0, pressingLOE:0, defLine:0, possWon:0, approachPlay:0, dribbling:0, creativity:0, timeWasting:0, possLost:0, gkDist:0, dlBehavior:0, tackling:0 };

// A team's identity is its playstyle and its formation. These ten axes ARE that identity, so they
// are no longer set per team: STYLE_PRESET stamps them and the UI does not offer them. The engine
// still reads every one of them exactly as before -- nothing here changes what an instruction does,
// only who decides it. This is what retires the stacked "best of every slider" build: it cannot be
// constructed any more, because nine of its ten axes are no longer separately selectable.
export const IDENTITY_KEYS = ["approachPlay","passingDir","width","chanceCreation","dribbling","creativity",
                       "possLost","possWon","pressingLOE","defLine","tackling"];

// THE STAMP IS THE STAMP. Squad fit used to damp every identity axis toward zero here, which made
// suitability a volume knob on the style's own instructions rather than a claim about whether the
// system suits the squad: a side built for a weak stamp executed it more faithfully and lost MORE,
// and one that did not suit it drifted toward Balanced and lost less. Measured on the built-for-it
// harness (XI mean held identical, only where the quality sits moved), the squad built FOR a style
// played it worse than the squad built AGAINST it for all four styles tried, by 0.12 to 0.34 points
// a game. Fit now lands as rating in meInit (ME_FIT), and the instructions are carried out at full
// strength whoever the players are -- which is also what keeps thirteen styles looking like
// thirteen styles instead of thirteen distances from Balanced.
export const meStrategyFor = (t) => ({ ...STRAT_DEF, ...(t?.strategy || {}) });

// How well this squad can carry out this system, as the one number meInit spends as rating.
// Computed here beside the strategy because src/engine does not import the sim core.
export const meFitFor = (t) => computeStyleFit(t?.style || "balanced", t?.squad || []);

export function createMatchState() {
  return { phase:"pre_match",minute:0,stoppageElapsed:0,stoppageTotal:0,stoppageBank:0,score:[0,0],events:[],stats:{home:{shots:0,onTarget:0,fouls:0,yellows:0,reds:0,corners:0,penalties:0,woodwork:0,injuries:0,injuriesNoSub:0},away:{shots:0,onTarget:0,fouls:0,yellows:0,reds:0,corners:0,penalties:0,woodwork:0,injuries:0,injuriesNoSub:0}},players:{home:[],away:[]},bench:{home:[],away:[]},booked:{home:[],away:[]},goalscorers:{home:[],away:[]},subbedOff:{home:[],away:[]},forceResult:false,penalties:null,ball:2,pressure:0,tactics:{home:"bal",away:"bal"},possession:"home",possCount:{home:0,away:0},styles:{home:"balanced",away:"balanced"},fit:{home:1,away:1},allowTacChange:{home:true,away:true},autoSubs:{home:true,away:true},momentum:{home:0,away:0},formations:{home:"4-3-3",away:"4-3-3"},homeAdv:null,venue:null,subs:{home:0,away:0},subCap:{home:3,away:3}, startScore:[0,0], isSecondLeg:false, pendingPenalty:null, activeChance:null, xG:{home:0,away:0},momHist:[],strategy:{home:{...STRAT_DEF},away:{...STRAT_DEF}},matchUrg:{home:0,away:0}, teamForm:{home:0,away:0}, injuriesEnabled:true, brain:2 };
}

// The second leg is played with the sides swapped into the home and away slots, so what a tie is
// worth to each of them has to be swapped with them. Urgency follows the men, not the slot.
export const flipUrg = (u) => u ? { home: u.away ?? 0, away: u.home ?? 0,
  ...(u.last ? { last: { home: u.last.away, away: u.last.home } } : null),
  ...(u.lastSc ? { lastSc: { home: u.lastSc.away, away: u.lastSc.home } } : null) } : u;

export function quickPenShootout(rng) {
  let h = 0, a = 0;
  for (let i = 0; i < 5; i++) { if (rng.u() < 0.75) h++; if (rng.u() < 0.75) a++; }
  while (h === a) { if (rng.u() < 0.75) h++; else a++; if (h !== a) break; if (rng.u() < 0.75) a++; else h++; }
  return { home: h, away: a };
}

export function simTwoLegMatch(rng, homeSkill, awaySkill, homeStyle, awayStyle, homeForm, awayForm, leg1HA, leg2HA, homeStrat, awayStrat, awayGoals, homeSquad, awaySquad, urg, injuriesOn, mgmt) {
  const l1 = simPositionalMatch(rng, homeSkill, awaySkill, false, homeStyle, awayStyle, homeForm, awayForm, leg1HA, homeStrat, awayStrat, homeSquad, awaySquad, urg, null, injuriesOn, mgmt);
  const l2f = leg2HA === "home" ? "away" : leg2HA === "away" ? "home" : null;
  // THE AGGREGATE comes into the second leg with them: whoever is behind on it has a comeback to make (manager.ts,
  // match.ts meChase). The second leg's home side is the first leg's away side.
  const lead1 = l1.ftHome - l1.ftAway;
  const l2 = simPositionalMatch(rng, awaySkill, homeSkill, false, awayStyle, homeStyle, awayForm, homeForm, l2f, awayStrat, homeStrat, awaySquad, homeSquad, flipUrg(urg), null, injuriesOn, { home: mgmt?.away ?? null, away: mgmt?.home ?? null }, { home: -lead1, away: lead1 });
  const aggH = l1.ftHome + l2.ftAway, aggA = l1.ftAway + l2.ftHome;
  const awayH = l2.ftAway, awayA = l1.ftAway;
  const result = { twoLeg:true, leg1:{home:l1.ftHome,away:l1.ftAway}, leg2:{home:l2.ftHome,away:l2.ftAway}, agg:{home:aggH,away:aggA}, awayGoals:{home:awayH,away:awayA}, awayGoalsRule:!!awayGoals, et:null, pen:null, cards:{leg1:l1.cards,leg2:l2.cards}, scorers:{leg1:l1.scorers,leg2:l2.scorers}, ogs:{leg1:l1.ogs,leg2:l2.ogs}, playerData:{leg1:l1.playerData,leg2:l2.playerData} };
  if (aggH !== aggA) return result;
  if (awayGoals && awayH !== awayA) return result;
  // Aggregate tied (and away goals don't decide) — use L2 ET if it happened, else generate pens
  if (l2.et) { result.et = {home:l2.et.away, away:l2.et.home}; result.agg.home += l2.et.away; result.agg.away += l2.et.home; if (result.agg.home !== result.agg.away) return result; }
  if (l2.pen) { result.pen = {home:l2.pen.away, away:l2.pen.home}; }
  else { const p = quickPenShootout(rng); result.pen = { home: p.away, away: p.home }; }
  return result;
}

export function simFirstLeg(rng, homeSkill, awaySkill, homeStyle, awayStyle, homeForm, awayForm, leg1HA, homeStrat, awayStrat, homeSquad, awaySquad, urg, injuriesOn, mgmt) {
  const l1 = simPositionalMatch(rng, homeSkill, awaySkill, false, homeStyle, awayStyle, homeForm, awayForm, leg1HA, homeStrat, awayStrat, homeSquad, awaySquad, urg, null, injuriesOn, mgmt);
  return { twoLeg:true, partial:true, leg1:{home:l1.ftHome,away:l1.ftAway}, leg2:null, agg:null, awayGoals:null, awayGoalsRule:false, et:null, pen:null, cards:{leg1:l1.cards}, scorers:{leg1:l1.scorers}, ogs:{leg1:l1.ogs}, playerData:{leg1:l1.playerData} };
}

export function simSecondLeg(rng, partial, homeSkill, awaySkill, homeStyle, awayStyle, homeForm, awayForm, leg2HA, homeStrat, awayStrat, awayGoals, homeSquad, awaySquad, urg, injuriesOn, mgmt) {
  const l2f = leg2HA === "home" ? "away" : leg2HA === "away" ? "home" : null;
  // THE AGGREGATE comes into the second leg with them: whoever is behind on it has a comeback to make (manager.ts,
  // match.ts meChase). The second leg's home side is the first leg's away side.
  const lead1 = partial.leg1.home - partial.leg1.away;
  const l2 = simPositionalMatch(rng, awaySkill, homeSkill, false, awayStyle, homeStyle, awayForm, homeForm, l2f, awayStrat, homeStrat, awaySquad, homeSquad, flipUrg(urg), null, injuriesOn, { home: mgmt?.away ?? null, away: mgmt?.home ?? null }, { home: -lead1, away: lead1 });
  const l1 = partial.leg1, aggH = l1.home + l2.ftAway, aggA = l1.away + l2.ftHome;
  const awayH = l2.ftAway, awayA = l1.away;
  const result = { twoLeg:true, partial:false, leg1:l1, leg2:{home:l2.ftHome,away:l2.ftAway}, agg:{home:aggH,away:aggA}, awayGoals:{home:awayH,away:awayA}, awayGoalsRule:!!awayGoals, et:null, pen:null, cards:{leg1:partial.cards?.leg1,leg2:l2.cards}, scorers:{leg1:partial.scorers?.leg1,leg2:l2.scorers}, ogs:{leg1:partial.ogs?.leg1,leg2:l2.ogs}, playerData:{leg1:partial.playerData?.leg1,leg2:l2.playerData} };
  if (aggH !== aggA) return result;
  if (awayGoals && awayH !== awayA) return result;
  if (l2.et) { result.et = {home:l2.et.away, away:l2.et.home}; result.agg.home += l2.et.away; result.agg.away += l2.et.home; if (result.agg.home !== result.agg.away) return result; }
  if (l2.pen) { result.pen = {home:l2.pen.away, away:l2.pen.home}; }
  else { const p = quickPenShootout(rng); result.pen = { home: p.away, away: p.home }; }
  return result;
}

export function parseOvr(raw) { if (!raw) return {name:raw,ovr:null,nat:null}; let s=raw.trimEnd().replace(/\s*\[[*+]\]$/, ""); let nat=null; const nm=s.match(/\s*\[([A-Za-z]{2,4})\]$/); if(nm){nat=nm[1].toUpperCase();s=s.slice(0,nm.index).trim();} const pre=s.match(/^\((\d{1,2})\)\s*/); if(pre) return {name:s.slice(pre[0].length).trim(),ovr:Math.max(1,Math.min(99,+pre[1])),nat}; const suf=s.match(/\((\d{1,2})\)$/); if(suf) return {name:s.slice(0,suf.index).trim(),ovr:Math.max(1,Math.min(99,+suf[1])),nat}; return {name:s,ovr:null,nat}; }



export function buildSquad(formation, names, benchSize, club = false) {
  const n = names || [];
  // benchSize is explicit where the caller knows it (the TSV parser reads it off the row
  // width); otherwise it is inferred from the name count, which is how a rebuild from an
  // existing squad keeps whatever bench that squad already had.
  const dg = (formation || "4-3-3").split("-").map(Number);
  const sq = [];
  const fm = formation || "4-3-3";
  const sposArr = sposFor(fm);
  const atkGrad = formAtkW(fm);
  sq.push({ name: n[0] || "#1", pos: "GK", spos: "GK", atkW: 0 });
  let idx = 1;
  for (let i = 0; i < dg[0]; i++) { sq.push({ name: n[idx] || "#"+(idx+1), pos: "DEF", spos: sposArr[idx] || "CB", atkW: atkGrad[idx] || 4 }); idx++; }
  for (let d = 1; d < dg.length - 1; d++)
    for (let i = 0; i < dg[d]; i++) { sq.push({ name: n[idx] || "#"+(idx+1), pos: "MID", spos: sposArr[idx] || "CM", atkW: atkGrad[idx] || 20 }); idx++; }
  for (let i = 0; i < dg[dg.length - 1]; i++) { sq.push({ name: n[idx] || "#"+(idx+1), pos: "FWD", spos: sposArr[idx] || "ST", atkW: atkGrad[idx] || 48 }); idx++; }
  // Bench size follows the roster: 22 names = the 11-man international bench (avium.tsv),
  // anything else keeps the classic 5. An 11-man bench mirrors the starting XI slot for slot,
  // so every starter has a like-for-like understudy; the 5-man bench keeps its own generic shape.
  const benchN = benchSize === 11 || benchSize === 5 ? benchSize : (n.length > 16 ? 11 : 5);
  // A CLUB'S ELEVEN-MAN BENCH (Moukden and Kirin, 12 October 2026) starts with the five a club bench always had, exactly as
  // they were, so a club that has not yet filled its six new places plays exactly as before; the six after them stand in
  // for the starters those five do not (src/data/positions.js clubBenchRest), each with that starter's place and duty.
  const FIVE = { pos: ["GK", "DEF", "MID", "MID", "FWD"], spos: ["GK", "CB", "CM", "CM", "ST"], atk: [0, 8, 20, 25, 42] };
  let rest = [];
  if (benchN === 11 && club) {
    const left = [...CLUB_BENCH], want = clubBenchRest(sq.map(p => p.pos)), taken = new Set();
    for (const p of sq) { const i = left.indexOf(p.pos); if (i >= 0) { left.splice(i, 1); taken.add(p); } }
    rest = want.map(g => { const p = sq.find(q => q.pos === g && !taken.has(q)); if (p) { taken.add(p); return p; }
      return { pos: g, spos: g === "DEF" ? "CB" : g === "FWD" ? "ST" : g === "GK" ? "GK" : "CM", atkW: 20 }; }); }
  const benchPos0 = benchN === 11 ? (club ? [...FIVE.pos, ...rest.map(p => p.pos)] : sq.map(p => p.pos)) : FIVE.pos;
  const benchSpos0 = benchN === 11 ? (club ? [...FIVE.spos, ...rest.map(p => p.spos)] : sq.map(p => p.spos)) : FIVE.spos;
  const benchAtk0 = benchN === 11 ? (club ? [...FIVE.atk, ...rest.map(p => p.atkW)] : sq.map(p => p.atkW)) : FIVE.atk;
  // The eleven places in line order (Moukden and Kirin, 13 October 2026), as the app lays them out (src/data/positions.js
  // clubBenchOrder): each place moves with the duty it had, so a man keeps the place he held.
  const ord = benchN === 11 && club ? clubBenchOrder(sposArr.map(p => POS_GROUP[p] || "MID")) : null;
  const benchPos = ord ? ord.map(i => benchPos0[i]) : benchPos0, benchSpos = ord ? ord.map(i => benchSpos0[i]) : benchSpos0, benchAtk = ord ? ord.map(i => benchAtk0[i]) : benchAtk0;
  // A roster with gaps simply has a smaller bench. An unfilled slot is left out rather than filled
  // with a "#14" placeholder, because a placeholder is a selectable substitute rated at the team's
  // own skill — a nation listing 6 subs was getting 5 more for free. With no real names at all this
  // is a blank template (the national-team selector builds one), so the slots are kept.
  // benchSize records the DECLARED width so a short bench still knows it plays international rules,
  // and slot records where the name came from so callers can zip their own per-slot data back on.
  const named = n.some(v => v && !String(v).startsWith("#"));
  sq.forEach((p, i) => { p.slot = i; });
  for (let i = 0; i < benchN; i++) {
    const nm = n[11 + i];
    if (named && (!nm || String(nm).startsWith("#"))) continue;
    sq.push({ name: nm || "#"+(12+i), pos: benchPos[i], spos: benchSpos[i], bench: true, atkW: benchAtk[i], benchSize: benchN, slot: 11 + i,
              ...(club && benchN === 11 ? { clubBench: true } : null) });
  }
  sq.forEach(p => { const {name,ovr} = parseOvr(p.name); p.name = name; p.ovr = ovr; if (!p.natPos) p.natPos = p.spos; });
  return sq;
}


// ─── DESIGN SCALE ────────────────────────────────────────────────────────────
// Before this the file carried 13 corner radii and 17 letter-spacings, so the same kind of
// control looked slightly different depending on which screen you were on. These are the
// allowed values; reach for a token rather than a new number.
export const R = { sm: 3, md: 6, lg: 10, pill: 999 };            // chips/inputs · buttons/rows · panels

export const meFreshOut = () => ({ poss:{home:0,away:0}, shots:{home:0,away:0}, goals:{home:0,away:0},
  onTarget:{home:0,away:0}, saves:{home:0,away:0}, corners:{home:0,away:0}, fouls:{home:0,away:0},
  passes:0, passOk:0, passFail:0, tackles:0, carries:0, clears:0, inplay:0, blocked:0,
  // The engine fills these only if they are offered. Without them every "does this style pass more"
  // question was being answered with both teams' passes added together.
  passSide:{home:0,away:0}, passOkSide:{home:0,away:0},
  possX:{home:0,away:0}, passFwd:{home:0,away:0},
  // xG, WHICH THE ENGINE ONLY KEEPS IF ASKED. Both writes are guarded -- `if (out.xgS)` and
  // `if (out.shotDist)` -- so leaving these out did not zero the numbers, it stopped them being
  // recorded at all, silently. Every sweep run through runPositionalMatch was therefore
  // measuring goals, a Poisson count with a mean around 1.4 a side, when the engine was already
  // able to hand back the same question answered from eight or so continuous samples per match.
  // That is the difference between needing 300 fixtures to see an effect and needing 60.
  xg: 0, xgS:{home:0,away:0}, shotDist: new Array(10).fill(0),
  evt: null, feed: [], min: 0, add: 0 });

// The XI, however the team happens to be defined: a real squad if it has one, otherwise eleven
// players synthesised at the team's own rating so an unfilled preset is still testable.
export const meSide = (t) => {
  const xi = (t?.squad || []).filter(p => !p.bench).slice(0, 11);
  const base = xi.length === 11 ? xi : buildSquad(t?.formation || "4-3-3", null).filter(p => !p.bench);
  // THE LEGS HE ARRIVES WITH. A tournament's team sheet carries each man's stamina from his last
  // match (managerSelect), and this pinned it to 100: the carry chose who started, then everyone
  // kicked off fresh. A squad carrying no stamina -- a preset, a harness -- still starts on 100.
  return base.map((p, i) => ({ ...p, name: p.name || (p.pos + i), ovr: p.ovr ?? t?.skill ?? 70,
    stamina: p.stamina ?? 100, rating: 6.5, _rr: 6.5, goals: 0, assists: 0, saves: 0, passOk: 0, defActs: 0, _att: null,
    // What the deepened rating is built out of. Zeroed here so a man who did none of it reads 0
    // rather than undefined, and so the app can show any of them without a guard.
    passFail: 0, duelWon: 0, duelLost: 0, dribbles: 0, beaten: 0, aerials: 0 }));
};

// Everyone who is not in the XI, in the same shape meSide gives the starters. A substitute comes on
// with the stamina he carried in, like the men he replaces.
export const meBench = (t) => (t?.squad || []).filter(p => p.bench).slice(0, 12)
  .map((p, i) => ({ ...p, name: p.name || (p.pos + "B" + i), ovr: p.ovr ?? t?.skill ?? 70,
                    stamina: p.stamina ?? 100, rating: 6.5, _rr: 6.5, goals: 0, assists: 0, saves: 0, chances: 0,
                    defActs: 0, _att: null, passOk: 0, passFail: 0, duelWon: 0, duelLost: 0,
                    dribbles: 0, beaten: 0, aerials: 0 }));

// Set once at kickoff from the bench each side actually named. Stored rather than derived:
// red cards and unsubbed injuries also move players out, so a live count would drift.
// Five substitutions is a property of the DECLARED bench width, not of how many names are in it —
// a nation that lists 8 of its 11 subs still plays international rules. The length test stays as a
// fallback for squads built before benchSize existed, including those inside older saves.
// A club's eleven-man bench plays to five as well (Moukden and Kirin, 12 October 2026: "Put clubs on 5").
// Sim All plays to the same rule (14 October 2026, "fix the Sim All cap too"): it read the named bench's length alone, so
// a club naming five of its eleven places made three changes there and five in Live Match.
export const subCapFor = (bench) => ((bench || []).some(p => p.benchSize >= 11) || (bench || []).length >= 11 ? 5 : 3);

// A whole positional match, start to whistle, with no React anywhere near it. This is the shape the
// tournament will eventually call instead of simInstantMatch.
// homeAdv is optional and names the side playing at its own ground, or null for a neutral venue,
// which is what the balance harnesses want and therefore what they get by leaving it off.
export function runPositionalMatch(hT, aT, seed, homeAdv, injuriesOn, brain) {
  const st = createMatchState();
  // Which brain plays it: 2 (src/engine/mind, what the app plays) unless a harness asks for the first.
  st.brain = brain === 1 ? 1 : 2;
  st.homeAdv = homeAdv || null;
  // Default on, like every other caller: the harnesses that leave it off want a normal match.
  st.injuriesOn = injuriesOn !== false;
  st.players.home = meSide(hT); st.players.away = meSide(aT);
  st.bench = { home: meBench(hT), away: meBench(aT) };
  st.subCap = { home: subCapFor(st.bench.home), away: subCapFor(st.bench.away) };
  st.formations = { home: hT.formation || "4-3-3", away: aT.formation || "4-3-3" };
  st.strategy = { home: meStrategyFor(hT), away: meStrategyFor(aT) };
  st.fit = { home: meFitFor(hT), away: meFitFor(aT) };
  st.mgmt = { home: hT.mgmt ?? null, away: aT.mgmt ?? null };
  st.styles = { home: hT.style || "balanced", away: aT.style || "balanced" };
  st.teamSkill = { home: hT.skill, away: aT.skill };
  st.possession = "home";
  const rng = new RNG(seed >>> 0 || 7);
  meInit(st, pitchSlots, rng);
  const out = meFreshOut();
  // The clock has to be advanced by the caller, and this one never did: every goal, card and feed
  // line it produced was stamped minute 0.
  //
  // ...and so does the FINISH LINE. meAdded counts every slice the ball spent dead and hands back a
  // share of it, which is all stoppage time is -- but only the watched match was reading it, so a
  // simulated ninety ended on the whistle while the same fixture played live ran to 90+8. Measured,
  // a match banks around 570 ticks of it, about twelve minutes of football that was never played:
  // the last chance of every close game, missing from every season table. The engine's own note
  // above meAdded spells this loop out. It is recomputed each tick because the board goes up during
  // the match, not before it.
  for (let t = 0; t < ME_MATCH_TICKS + meAdded(st); t++) {
    out.min = meMinute(t); out.add = meAddedMin(t); meTick(st, rng, out); }
  meFinalise(st);
  return { s: st, out };
}

// THE TOURNAMENT'S ENGINE. Same signature as simInstantMatch and the same result shape, so the
// fixture-scoring call sites swap in place -- everything downstream (accumulateMatchStats, the
// suspension counters, the player-stat tables) keeps working untouched.
//
// Three things the abstract sim modelled that had to be rebuilt rather than ported:
//   MATCH URGENCY and TEAM FORM reach the pitch through meChase, which is the manager on the
//     touchline: what a fixture is worth and what sort of run a side is on both feed the intent it
//     reads the game with. In the abstract sim both were multipliers on effectiveness -- form was
//     two per cent, well under the noise floor, and urgency only ever moved a tactic label. Here
//     they move where the team stands and what it looks for, which is what they always meant.
//   HOME ADVANTAGE is ME_HOME_ADV: the host plays with its tail up, and the referee's marginal
//     calls lean its way. The abstract sim's `hE *= 1.03` and the rating bump that followed it both
//     said a crowd makes the players better, which it does not. Passed through as st.homeAdv and
//     applied to the instructions and the whistle, never to anybody's numbers.
// THE ROLES ON THE TEAM SHEET: what each starter will play, dealt exactly as a match deals them (meInit), so the
// sheet and the pitch cannot disagree. Keyed by name; a bench player has no role until he comes on.
export function rolesFor(t) {
  const st = createMatchState();
  const T = { skill: t.skill, style: t.style || "balanced", formation: t.formation || "4-3-3", strategy: t.strategy, squad: t.squad };
  st.players.home = meSide(T); st.players.away = meSide(T);
  st.bench = { home: [], away: [] };
  st.formations = { home: T.formation, away: T.formation };
  st.strategy = { home: meStrategyFor(T), away: meStrategyFor(T) };
  st.styles = { home: T.style, away: T.style };
  st.injuriesOn = false;
  meInit(st, pitchSlots, new RNG(7));
  const out = {};
  for (const p of st.players.home) if (p && p._mr) out[p.name] = p._mr;
  return out;
}

export function simPositionalMatch(rng, homeSkill, awaySkill, forceResult, homeStyle, awayStyle, homeForm,
                            awayForm, homeAdv, homeStrat, awayStrat, homeSquad, awaySquad,
                            matchUrg, teamForm, injuriesOn, mgmt, aggLead) {
  const hT = { skill: homeSkill, style: homeStyle || "balanced", formation: homeForm || "4-3-3",
               strategy: homeStrat, squad: homeSquad };
  const aT = { skill: awaySkill, style: awayStyle || "balanced", formation: awayForm || "4-3-3",
               strategy: awayStrat, squad: awaySquad };
  const st = createMatchState();
  st.players.home = meSide(hT); st.players.away = meSide(aT);
  st.bench = { home: meBench(hT), away: meBench(aT) };
  st.subCap = { home: subCapFor(st.bench.home), away: subCapFor(st.bench.away) };
  st.formations = { home: hT.formation, away: aT.formation };
  st.strategy = { home: meStrategyFor(hT), away: meStrategyFor(aT) };
  st.fit = { home: meFitFor(hT), away: meFitFor(aT) };
  // The managers' ratings, which the second brain drills and manages the match by.
  st.mgmt = { home: mgmt?.home ?? null, away: mgmt?.away ?? null };
  st.styles = { home: hT.style, away: aT.style };
  st.teamSkill = { home: homeSkill, away: awaySkill };
  st.homeAdv = homeAdv || null;
  st.injuriesOn = injuriesOn !== false;
  if (matchUrg) st.matchUrg = matchUrg;
  if (teamForm) st.teamForm = teamForm;
  if (aggLead) st.aggLead = aggLead;
  // A tie that has to be settled tonight: its coaches keep a change for extra time when it is level late (meCoachSubs).
  st.needWin = !!forceResult;
  st.possession = "home";
  // RNG.next() returns a FLOAT in [0,1). `float >>> 0` is always 0, and `0 || 7` is 7 -- so every
  // jobbed sim played from seed 7 and a knockout tie produced the same score on every re-run.
  // Scale the float to a 31-bit int instead: the job's seed stream reaches the match again.
  const seedInt = (Math.floor((rng?.next?.() ?? Math.random()) * 2 ** 31) >>> 0) || 7;
  const r = new RNG(seedInt);
  // THE MANAGERS (src/engine/manager.ts): each reads this opponent before kick-off and may start in the style
  // beside his own. A real fixture only; the lab and the tests build their matches without them.
  st.managers = !globalThis.__noManagers;                // a harness can measure the styles without them
  meManagersPreMatch(st, seedInt);
  meInit(st, pitchSlots, r);
  const out = meFreshOut();
  if (st.preLog) out.mgrLog = { home: [...(st.preLog.home || [])], away: [...(st.preLog.away || [])] };
  // out.min is what a goal stamps its minute from; without it every scorer reads 0'.
  for (let t = 0; t < ME_MATCH_TICKS + meAdded(st); t++) {
    out.min = meMinute(t); out.add = meAddedMin(t); meTick(st, r, out);
    if (globalThis.__simTick) globalThis.__simTick(st, out); }                     // a harness watching the pitch; the app never sets it
  const ftH = out.goals.home, ftA = out.goals.away;
  let et = null, pen = null;
  // Extra time is a third of a match, the same proportion thirty minutes is of ninety, and then
  // kicks. meShootout drives itself to a conclusion in one call.
  if (forceResult && ftH === ftA) {
    const etLen = Math.round(ME_MATCH_TICKS / 3), etAt = st.mePos.tick, etAdd0 = meAdded(st);
    st.mePos._et = 1;                                     // the coaches' extra window (meCoachSubs)
    for (let t = 0; t < etLen + Math.max(0, meAdded(st) - etAdd0); t++) {
      out.min = 90 + Math.min(30, Math.floor(t / (ME_MATCH_TICKS / 90)));
      out.add = Math.max(0, Math.floor((t - etLen) / ME_MATCH_TICKS * 90));
      meTick(st, r, out); }
    void etAt;
    if (out.goals.home !== ftH || out.goals.away !== ftA)
      et = { home: out.goals.home - ftH, away: out.goals.away - ftA };
    if (out.goals.home === out.goals.away) {
      const sh = meShootout(st, r, out, 40);
      if (sh) pen = { home: sh.home ?? 0, away: sh.away ?? 0 };
    }
  }
  meFinalise(st);
  globalThis.__mgrLog?.(out.mgrLog || null);            // a harness reading the dugout log (the result does not carry it)
  globalThis.__simOut?.(out);                           // ...or the match's own counters (test/lab.mjs: corners, shots)
  const allP = (sd) => [...st.players[sd], ...((st.subbedOff && st.subbedOff[sd]) || [])];
  // A second yellow shows up in the engine as a red on a man already booked, so it is counted rather
  // than reported -- accumulateMatchStats needs it separately for the suspension rules.
  const cardsOf = (sd) => ({
    yellows: out.yellows?.[sd] || 0,
    reds: out.reds?.[sd] || 0,
    secondYellows: allP(sd).filter(p => p.rc && (p.yc || 0) >= 2).length,
    injuries: out.injuries?.[sd] || 0,
  });
  // What a result keeps of each man: the figures a tournament's tables read (accumulateMatchStats), copied off the live
  // engine object. The object itself carries the brain's memory and plans, about 160KB a match in a tournament's save,
  // so a group stage of 32 sides ran out of browser storage in its second round.
  const PD = ["name", "fullName", "pos", "ovr", "ovr0", "sub", "_onAt", "_offAt", "mins", "goals", "assists", "rating", "yc", "rc",
              "rcVariant", "inj", "injSev", "injPart", "hurt", "passOk", "prog", "cc", "defActs", "saves", "stamina"];
  const pdOf = (p) => { const o = {}; for (const k of PD) if (p[k] !== undefined) o[k] = p[k]; return o; };
  return { ftHome: ftH, ftAway: ftA, et, pen,
           cards: { home: cardsOf("home"), away: cardsOf("away") },
           scorers: out.scorers || { home: [], away: [] },
           ogs: out.ogs || { home: [], away: [] },
           playerData: { home: allP("home").map(pdOf), away: allP("away").map(pdOf) } };
}

// THE ONE DOOR INTO THE ENGINE FROM ANOTHER THREAD. Everything a fixture needs arrives as plain
// data and a result goes back as plain data, so the same call works on this thread or on a worker
// and there is exactly one implementation of a football match in the project.
export function simJob(job) {
  const rng = new RNG(job.seed >>> 0 || 7), a = job.a;
  switch (job.kind) {
    case "twoLeg": return simTwoLegMatch(rng, ...a);
    case "leg1":   return simFirstLeg(rng, ...a);
    case "leg2":   return simSecondLeg(rng, ...a);
    default:       return simPositionalMatch(rng, ...a);
  }
}
