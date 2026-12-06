// A GOAL'S REPLAY, KEPT WITH ITS RESULT (user, 6 December 2026: "an option to save specific goals' replays while playing a
// season. Really memorable ones that people will actually watch back"). A watched match cuts each goal's clip off its
// tape (App.tsx meCelebrate); one starred (meStar) is packed here when the match is imported, kept on the result (sv) and
// filed with it, so its match report and the Saved Goals lists can play it again. Every other goal keeps only its still
// (goalstill.js). A frame is meSnap's: the twenty-two (x, y, facing), the ball (x, y, z), who has it, the ball's three
// points inside the slice, the last man to play it, the referee, and the passes, headers and shots of the slice (ev).
// The touchline beyond the referee is not kept.
//
// Stored small: every value a whole number (metres and radians to a tenth and a twentieth, the precision a 110 px pitch
// can show), each frame the change from the one before, zigzag varints, base64. About 6 KB a goal.
const Q = 10, QA = 20, NONE = -9999;
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
export function toB64(bytes) { let s = ""; for (let i = 0; i < bytes.length; i += 3) {
  const a = bytes[i], b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0, n = (a << 16) | (b << 8) | c;
  s += B64[n >> 18 & 63] + B64[n >> 12 & 63] + (i + 1 < bytes.length ? B64[n >> 6 & 63] : "=") + (i + 2 < bytes.length ? B64[n & 63] : "="); }
  return s; }
export function fromB64(s) { const out = []; for (let i = 0; i < s.length; i += 4) {
  const v = [0, 1, 2, 3].map(k => (s[i + k] === "=" || s[i + k] === undefined ? 0 : B64.indexOf(s[i + k]))), n = (v[0] << 18) | (v[1] << 12) | (v[2] << 6) | v[3];
  out.push(n >> 16 & 255); if (s[i + 2] !== "=") out.push(n >> 8 & 255); if (s[i + 3] !== "=") out.push(n & 255); }
  return out; }
export const put = (out, n) => { let z = n < 0 ? -2 * n - 1 : 2 * n; while (z >= 128) { out.push((z & 127) | 128); z = Math.floor(z / 128); } out.push(z); };
export function take(b, p) { let z = 0, m = 1; for (;;) { const c = b[p.i++]; z += (c & 127) * m; if (c < 128) break; m *= 128; } return z % 2 ? -(z + 1) / 2 : z / 2; }
const q = (v, s) => (v === null || v === undefined || Number.isNaN(v) ? NONE : Math.round(v * s));
const uq = (n, s) => (n === NONE ? NaN : n / s);
const SIDE = { home: 1, away: 2 }, SIDE_OF = [null, "home", "away"], EVK = ["pass", "head", "shot"];

// The fixed part of a frame, as whole numbers (the part each frame is stored as a change to).
function fixed(f) {
  const a = [];
  for (let k = 0; k < 44; k++) a.push(f.xy[k] < -50 ? NONE : q(f.xy[k], Q));
  for (let k = 0; k < 22; k++) a.push(q(f.fc[k], QA));
  a.push(q(f.bx, Q), q(f.by, Q), q(f.bz || 0, Q), SIDE[f.sd] || 0, f.ix ?? -1);
  a.push(f.sub ? 1 : 0); for (let k = 0; k < 9; k++) a.push(f.sub ? q(f.sub[k], Q) : 0);
  a.push(f.tk ? 1 : 0, f.tk ? SIDE[f.tk[0]] || 0 : 0, f.tk ? f.tk[1] : 0, f.tk ? f.tk[2] : 0);
  const ref = f.of && f.of[0] > -50 ? f.of : null; a.push(ref ? q(ref[0], Q) : NONE, ref ? q(ref[1], Q) : NONE);
  return a;
}
export function packFrames(frames) {
  const out = []; let prev = null;
  put(out, frames.length);
  for (const f of frames) {
    const a = fixed(f);
    for (let k = 0; k < a.length; k++) put(out, prev ? a[k] - prev[k] : a[k]);
    prev = a;
    const ev = (f.ev || []).filter(e => EVK.includes(e.k));
    put(out, ev.length);
    for (const e of ev) { put(out, EVK.indexOf(e.k)); put(out, SIDE[e.side] || 0); for (const v of [e.x0, e.y0, e.x1, e.y1]) put(out, q(v, Q)); }
  }
  return toB64(out);
}
export function unpackFrames(s) {
  const b = fromB64(s), p = { i: 0 }, n = take(b, p), frames = []; let prev = null;
  const LEN = 44 + 22 + 5 + 10 + 4 + 2;
  for (let j = 0; j < n; j++) {
    const a = []; for (let k = 0; k < LEN; k++) a.push((prev ? prev[k] : 0) + take(b, p));
    prev = a;
    let k = 0; const xy = new Float32Array(44), fc = new Float32Array(22);
    for (let i = 0; i < 44; i++, k++) xy[i] = a[k] === NONE ? -99 : a[k] / Q;
    for (let i = 0; i < 22; i++, k++) fc[i] = uq(a[k], QA);
    const bx = a[k++] / Q, by = a[k++] / Q, bz = a[k++] / Q, sd = SIDE_OF[a[k++]] || null, ix = a[k++];
    const hasSub = a[k++]; const sub = hasSub ? a.slice(k, k + 9).map(v => v / Q) : null; k += 9;
    const hasTk = a[k++]; const tk = hasTk ? [SIDE_OF[a[k]], a[k + 1], a[k + 2]] : null; k += 3;
    const rx = a[k++], ry = a[k++];
    let of = null; if (rx !== NONE) { of = new Float32Array(14).fill(-99); of[0] = rx / Q; of[1] = ry / Q; }
    const f = { xy, fc, bx, by, bz, sd, ix, sub, tk, of };
    const ne = take(b, p);
    if (ne) { f.ev = []; for (let e = 0; e < ne; e++) { const kk = EVK[take(b, p)], side = SIDE_OF[take(b, p)];
      const [x0, y0, x1, y1] = [0, 1, 2, 3].map(() => take(b, p) / Q); f.ev.push({ k: kk, side, x0, y0, x1, y1 }); } }
    frames.push(f);
  }
  return frames;
}
// A clip as a season file keeps it: everything the full-time page and the replay read, the frames packed. The two sides'
// names, competition and crests are the page's own (they come from the sides it opens with), so they are not kept.
const DROP = new Set(["frames", "hn", "an", "comp", "hb", "ab", "_ev"]);
export function packClip(c) { const o = {}; for (const [k, v] of Object.entries(c)) if (!DROP.has(k) && v !== null && v !== undefined) o[k] = v;
  o.fz = packFrames(c.frames); return o; }
export function unpackClip(c) { const { fz, ...rest } = c; return { ...rest, frames: unpackFrames(fz) }; }
