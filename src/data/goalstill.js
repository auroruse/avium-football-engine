// A GOAL AS A STILL (user, 6 December 2026: "most goals will only remain as the static display ... The static goal displays
// with the static pitch"). The Goals card draws the move that scored on a still pitch: where the twenty-two stood as it
// went in, the passes as dotted lines, each run with the ball, and the shot in gold (App.tsx GoalReplay). That picture is
// all a goal keeps unless it was starred: this works it out from a clip's frames (the live tape, or the tape the headless
// match keeps, src/sim/core.ts) and packs it in a few hundred bytes, so every goal of a season can carry one. A starred
// goal keeps its whole clip (clipcodec.js packClip) and its replay.
//
// stillOf(clip)          the picture: { men: 44 numbers (x, y each, -99 for a man off), gk: 22 flags, ball: [x, y, z],
//                        ps: passes [x0, y0, x1, y1], runs: polylines [[x, y]...], shot: polyline }, in pitch metres
// packStill / unpackStill  a goal's card as a season file keeps it: { min, add, side, score, txt, pen, og, g }
import { put, take, toB64, fromB64 } from "./clipcodec.js";

// WHERE A REPLAY STARTS (App.tsx meClipFrom, the reasons there): back to the last slice the other side held the ball,
// at most sixty slices and at least eight.
export const CLIP_SPAN = { max: 60, min: 8 };
export const clipFrom = (tape, side) => {
  let from = tape.length - 1;
  for (let i = tape.length - 1; i >= 0; i--) { if (tape[i].sd && tape[i].sd !== side) break; from = i; }
  from = Math.max(from, tape.length - CLIP_SPAN.max);
  from = Math.min(from, tape.length - CLIP_SPAN.min);
  return Math.max(0, from);
};

// THE SHOT AND THE MOVE, as the card has always drawn them (user, 23 and 24 November 2026): only the shot is a line, from
// where it was struck along the ball's flight into the net; every pass the scoring side played in the move, from the
// slice it last won the ball, from where it was struck to where it was taken; and each run with the ball along its path.
export function stillOf(clip) {
  const F = clip.frames, last = F.length - 1, side = clip.side, E = F[last];
  const ev = F.flatMap((f, j) => (f.ev || []).map(e => ({ ...e, t: j - 0.5 })));
  const shotE = [...ev].reverse().find(e => e.side === side && e.k === "shot") || [...ev].reverse().find(e => e.side === side && e.k === "head");
  const shotT = shotE ? shotE.t : Math.max(0, last - 6);
  const jS = shotE ? Math.round(shotT + 0.5) : last, at = (e) => Math.round(e.t + 0.5);
  let s0 = 0;
  for (let j = Math.min(jS, last); j >= 0; j--) if (F[j].sd && F[j].sd !== side) { s0 = j + 1; break; }
  const evs = ev.filter(e => e.side === side && (e.k === "pass" || e.k === "head") && at(e) >= s0 && e.t < shotT);
  const ps = [], runs = [];
  const run = (j0, j1, end) => {
    const pts = [];
    for (let j = j0; j < j1 && j <= last; j++) if (F[j].ix >= 0 && F[j].sd === side) pts.push([F[j].bx, F[j].by]);
    if (pts.length && end) pts.push(end);
    if (pts.length > 1) runs.push(pts);
  };
  run(s0, evs.length ? at(evs[0]) : jS, evs.length ? [evs[0].x0, evs[0].y0] : shotE ? [shotE.x0, shotE.y0] : null);
  evs.forEach((e, n) => {
    const nx = n + 1 < evs.length ? evs[n + 1] : shotE, jN = n + 1 < evs.length ? at(evs[n + 1]) : jS;
    let jt = -1;
    for (let j = at(e) + 1; j < jN && j <= last; j++) if (F[j].ix >= 0 && F[j].sd === side) { jt = j; break; }
    const end = jt >= 0 ? [F[jt].bx, F[jt].by] : nx ? [nx.x0, nx.y0] : [e.x1, e.y1];
    ps.push([e.x0, e.y0, end[0], end[1]]);
    if (jt >= 0) run(jt, jN, nx ? [nx.x0, nx.y0] : null);
  });
  const shot = [...(shotE ? [[shotE.x0, shotE.y0]] : []), ...F.slice(Math.ceil(shotT), last + 1).map(f => [f.bx, f.by])];
  return { men: Array.from(E.xy, v => (v < -50 ? -99 : v)), gk: Array.from({ length: 22 }, (_, k) => !!clip.gk?.[k]),
           ball: [E.bx, E.by, E.bz ?? 0], ps, runs, shot: shot.length > 1 ? shot : null };
}

// Packed: whole tenths of a metre, the lines thinned to what a card can show (a point kept where the line bends by more
// than a quarter of a metre), each point the change from the one before, zigzag varints, base64.
const Q = 10, TOL = 0.25, OFF = -9999;
function thin(pts) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  const go = (a, b) => { let k = -1, d = TOL;
    const [ax, ay] = pts[a], [bx, by] = pts[b], L = Math.hypot(bx - ax, by - ay) || 1e-9;
    for (let i = a + 1; i < b; i++) { const [px, py] = pts[i], e = Math.abs((bx - ax) * (ay - py) - (ax - px) * (by - ay)) / L; if (e > d) { d = e; k = i; } }
    if (k >= 0) { keep[k] = 1; go(a, k); go(k, b); } };
  go(0, pts.length - 1);
  return pts.filter((_, i) => keep[i]);
}
const q = (v) => Math.round(v * Q);
function putLine(out, pts) { put(out, pts.length); let px = 0, py = 0; for (const [x, y] of pts) { const a = q(x), b = q(y); put(out, a - px); put(out, b - py); px = a; py = b; } }
function takeLine(b, p) { const n = take(b, p), pts = []; let px = 0, py = 0; for (let i = 0; i < n; i++) { px += take(b, p); py += take(b, p); pts.push([px / Q, py / Q]); } return pts; }
export function packGeom(g) {
  const out = [];
  for (const v of g.men) put(out, v < -50 ? OFF : q(v));
  let gk = 0; g.gk.forEach((f, k) => { if (f) gk += 2 ** k; }); put(out, gk);
  g.ball.forEach(v => put(out, q(v)));
  put(out, g.ps.length); for (const e of g.ps) e.forEach(v => put(out, q(v)));
  put(out, g.runs.length); for (const r of g.runs) putLine(out, thin(r));
  putLine(out, g.shot ? thin(g.shot) : []);
  return toB64(out);
}
export function unpackGeom(s) {
  const b = fromB64(s), p = { i: 0 };
  const men = Array.from({ length: 44 }, () => { const v = take(b, p); return v === OFF ? -99 : v / Q; });
  let gk = take(b, p); const gkf = Array.from({ length: 22 }, () => { const f = gk % 2 === 1; gk = Math.floor(gk / 2); return f; });
  const ball = [0, 1, 2].map(() => take(b, p) / Q);
  const ps = Array.from({ length: take(b, p) }, () => [0, 1, 2, 3].map(() => take(b, p) / Q));
  const runs = Array.from({ length: take(b, p) }, () => takeLine(b, p));
  const shot = takeLine(b, p);
  return { men, gk: gkf, ball, ps, runs, shot: shot.length > 1 ? shot : null };
}
// A goal's card: the minute, whose, the score after it, its caption (scorer and maker), penalty or own goal, the picture.
const META = ["min", "add", "side", "score", "txt", "pen", "og"];
export function packStill(clip) {
  const o = {}; for (const k of META) if (clip[k] !== null && clip[k] !== undefined && clip[k] !== false && !(k === "add" && !clip[k])) o[k] = clip[k];
  o.g = packGeom(stillOf(clip)); return o;
}
export const unpackStill = (s) => ({ add: 0, ...s, still: unpackGeom(s.g) });
