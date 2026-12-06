// EVERY GOAL'S WHOLE REPLAY, RECORDED WHILE A HARNESS PLAYS A MATCH, so the goals worth keeping can be chosen once the
// season is known (user, 6 December 2026: "save all goals scored after the 80th minute to tie or win a game, all banger
// goals from far out, and all goals that sealed anything"; write.mjs keeps them, saves.mjs chooses). The live app keeps a
// tape of the last eighty slices and cuts a clip off it at each goal (App.tsx meStep, meCelebrate); a match played headless
// (simPositionalMatch) keeps only each goal's still, so this keeps the tape through the engine's tick hook
// (globalThis.__simTick, called before the match clears the slice's events) and cuts each goal the same way, with the
// same fields, packed (src/data/clipcodec.js). Matched to the result's stills by minute, side and score.
//
//   const rec = clipRecorder(E); rec.start(); E.simPositionalMatch(...); const clips = rec.stop();   // packed clips
import { packClip } from "../../src/data/clipcodec.js";

const ME_TAPE = 80;   // App.tsx: slices kept
export function clipRecorder(E) {
  let tape = [], clips = [], gH = 0, gA = 0, on = false;
  const hook = (st, out) => {
    if (!on) return;
    let ev = null;
    for (const e of out.fx || []) if (e.k === "pass" || e.k === "head" || e.k === "shot")
      (ev = ev || []).push({ k: e.k, side: e.side, x0: e.x0, y0: e.y0, x1: e.x1, y1: e.y1 });
    const snap = E.meSnap(st, null); if (ev) snap.ev = ev;
    tape.push(snap); if (tape.length > ME_TAPE) tape.shift();
    st.mePos._rec = 1;                                   // keep the ball's path inside each slice, for the replay
    if (out.goals.home === gH && out.goals.away === gA) return;
    const side = out.goals.home !== gH ? "home" : "away";
    gH = out.goals.home; gA = out.goals.away;
    const frames = tape.slice(E.meClipFrom(tape, side));
    if (frames.length < 2) return;
    const fe = out.feed?.[0], isGoal = fe && (fe.k === "goal" || fe.k === "pen"), last = frames[frames.length - 1];
    const sc = (out.scorers?.[side] || []).slice(-1)[0];
    const clip = { min: out.min, add: out.add || 0, side, frames, txt: isGoal ? fe.txt : null,
      scorer: isGoal && sc ? (sc.full || sc.name) : null, assist: sc?.assist || null, score: `${out.goals.home}-${out.goals.away}`,
      chain: E.meChain(st, frames), end: { x: last.bx, y: last.by },
      names: ["home", "away"].flatMap(sd => Array.from({ length: 11 }, (_, i) => { const p = st.players[sd][i]; return p ? E.shortName(p.name) : ""; })),
      gk: ["home", "away"].flatMap(sd => Array.from({ length: 11 }, (_, i) => st.players[sd][i]?.pos === "GK")) };
    clip.pen = !!isGoal && fe.k === "pen";
    if (!clip.scorer) { const o = (out.owns?.[side === "home" ? "away" : "home"] || []).slice(-1)[0];
      if (o && o.min === out.min) clip.og = o.full || o.name || null; }
    clips.push(packClip(clip));
  };
  return {
    start() { tape = []; clips = []; gH = 0; gA = 0; on = true; globalThis.__simTick = hook; },
    stop() { on = false; globalThis.__simTick = undefined; return clips; },
  };
}
