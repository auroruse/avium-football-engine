// CLEAN MATTING for scripts/fit-portrait.mjs (the user, 15 December 2026: "as good as Canva's, with no white residue in the hair").
// Apple's subject mask is a good outline and a poor edge: it cuts hair as a hard shape and keeps the old backdrop's colour in every
// strand. This takes the mask as a trimap only (sure subject, sure backdrop, an unknown band between), then in the band
//   1. estimates the backdrop colour under it from the sure-backdrop pixels around it, and the subject's colour from the sure-subject ones;
//   2. solves each pixel's true alpha as how far its colour sits from the backdrop's toward the subject's, falling back to the mask
//      where the two colours are too alike to tell (a white shirt on a white wall);
//   3. takes the backdrop's share out of the colour (F = (I - (1 - a) B) / a), which is what leaves no white in the hair.
// Pure JavaScript, no downloads. matte(rgb, mask, W, H) -> RGBA Buffer. rgb is 3 channels, mask 1 channel, both 0-255.

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
/** Box blur of one plane, radius r, three passes (close to a gaussian). */
function blur(src, W, H, r) {
  let a = Float32Array.from(src), b = new Float32Array(a.length);
  for (let pass = 0; pass < 3; pass++) {
    for (let y = 0; y < H; y++) { // across
      let s = 0, o = y * W; const n = 2 * r + 1;
      for (let x = -r; x <= r; x++) s += a[o + Math.min(W - 1, Math.max(0, x))];
      for (let x = 0; x < W; x++) { b[o + x] = s / n; s += a[o + Math.min(W - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; }
    }
    for (let x = 0; x < W; x++) { // down
      let s = 0; const n = 2 * r + 1;
      for (let y = -r; y <= r; y++) s += b[Math.min(H - 1, Math.max(0, y)) * W + x];
      for (let y = 0; y < H; y++) { a[y * W + x] = s / n; s += b[Math.min(H - 1, y + r + 1) * W + x] - b[Math.max(0, y - r) * W + x]; }
    }
  }
  return a;
}
/** Grow (max) or shrink (min) a 0/1 plane by r pixels, as a square. */
function morph(src, W, H, r, grow) {
  const t = new Uint8Array(src.length), o = new Uint8Array(src.length), pick = grow ? Math.max : Math.min;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = src[y * W + x]; for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < W) v = pick(v, src[y * W + xx]); } t[y * W + x] = v; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { let v = t[y * W + x]; for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < H) v = pick(v, t[yy * W + x]); } o[y * W + x] = v; }
  return o;
}
/** The colour of a region spread under the band: the weighted mean of its pixels near each place, widening until some are found. */
function spread(rgb, w, W, H, scale, square = false) {
  const n = W * H, out = [new Float32Array(n), new Float32Array(n), new Float32Array(n)], done = new Uint8Array(n);
  const wi = Float32Array.from(w);
  for (const r of [Math.round(3 * scale), Math.round(10 * scale), Math.round(32 * scale), Math.round(110 * scale)]) {
    const bw = blur(wi, W, H, Math.max(1, r)), ch = [0, 1, 2].map((c) => { const p = new Float32Array(n); for (let i = 0; i < n; i++) { const v = rgb[i * 3 + c] / 255; p[i] = (square ? v * v : v) * wi[i]; } return blur(p, W, H, Math.max(1, r)); });
    for (let i = 0; i < n; i++) if (!done[i] && bw[i] > 0.02) { done[i] = 1; for (let c = 0; c < 3; c++) out[c][i] = ch[c][i] / bw[i]; }
  }
  for (let i = 0; i < n; i++) if (!done[i]) for (let c = 0; c < 3; c++) out[c][i] = 1;
  return out;
}

export function matte(rgb, mask, W, H, opts = {}) {
  const n = W * H, s = Math.max(1, Math.min(W, H) / 500);   // sizes below are for a 500 px square
  const A0 = new Float32Array(n); for (let i = 0; i < n; i++) A0[i] = mask[i] / 255;
  const solid = new Uint8Array(n), any = new Uint8Array(n);
  for (let i = 0; i < n; i++) { solid[i] = A0[i] > 0.97 ? 1 : 0; any[i] = A0[i] > 0.03 ? 1 : 0; }
  // the band: from a little inside the mask's edge (where it has eaten into hair) to well outside it (where it has left strands)
  const fg = morph(solid, W, H, Math.round(5 * s), false), reach = morph(any, W, H, Math.round(14 * s), true);
  const bg = new Uint8Array(n); for (let i = 0; i < n; i++) bg[i] = reach[i] ? 0 : 1;
  // the backdrop is only trusted from pixels beyond the band's far edge, thinned a little so a strand never counts as backdrop
  const B = spread(rgb, bg, W, H, s), F = spread(rgb, fg, W, H, s), B2 = spread(rgb, bg, W, H, s, true);
  const out = Buffer.alloc(n * 4), a = new Float32Array(n), Ac = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const soft = blur(A0, W, H, Math.max(1, Math.round(1.5 * s)));
  for (let i = 0; i < n; i++) {
    if (fg[i]) { a[i] = 1; continue; }
    if (!reach[i]) { a[i] = 0; continue; }
    let num = 0, den = 0;
    for (let c = 0; c < 3; c++) { const d = F[c][i] - B[c][i]; num += (rgb[i * 3 + c] / 255 - B[c][i]) * d; den += d * d; }
    const solved = clamp(num / Math.max(den, 1e-6)), sep = clamp((Math.sqrt(den) - 0.12) / 0.3);   // how well the two colours tell apart
    // a backdrop that is not plain (a photo, a crowd) cannot be unmixed from one colour: there the mask decides
    let sd = 0; for (let c = 0; c < 3; c++) sd += Math.max(0, B2[c][i] - B[c][i] * B[c][i]);
    const plain = clamp(1 - (Math.sqrt(sd / 3) - 0.03) / 0.07), conf = sep * plain;
    a[i] = conf * solved + (1 - conf) * soft[i];
  }
  // HOLES IN THE HAIR (20 Dec 2026, Durí Karí: "the white edges on his hair???"). The mask counts the backdrop seen between
  // strands as subject wherever it is enclosed, and the band above only reaches 5 px inside, so those gaps stayed white at
  // full alpha. Here a pixel well inside the outline is backdrop again when it is the backdrop's colour, beside dark hair,
  // near the outline (not deep in the face, where eye whites and teeth are), above the chin (opts.chin, a row; else the
  // shoulders), never the white shirt, and as grey as the backdrop (skin, however pale, is warmer than it).
  {
    let br = 0, bgc = 0, bb = 0, k = 0;
    for (let i = 0; i < n; i += 7) if (bg[i]) { br += rgb[i * 3]; bgc += rgb[i * 3 + 1]; bb += rgb[i * 3 + 2]; k++; }
    if (k > 50) {
      const Bc = [br / k / 255, bgc / k / 255, bb / k / 255];
      const dark = new Uint8Array(n); for (let i = 0; i < n; i++) dark[i] = (0.3 * rgb[i * 3] + 0.59 * rgb[i * 3 + 1] + 0.11 * rgb[i * 3 + 2]) / 255 < 0.3 ? 1 : 0;
      const Hc = spread(rgb, dark, W, H, s);
      const hairNear = morph(dark, W, H, Math.round(4 * s), true), deep = morph(solid, W, H, Math.round(35 * s), false);
      let shoulder = H; for (let y = 0; y < H; y++) { let c = 0; for (let x = 0; x < W; x++) c += any[y * W + x]; if (c > 0.8 * W) { shoulder = y; break; } }
      const lim = Math.min(shoulder - Math.round(4 * s), opts.chin != null ? Math.round(opts.chin) : H);
      for (let y = 0; y < lim; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x; if (!a[i] || deep[i] || !hairNear[i]) continue;
        let d = 0; for (let c = 0; c < 3; c++) d += (rgb[i * 3 + c] / 255 - Bc[c]) ** 2; d = Math.sqrt(d);
        const warm = Math.abs((rgb[i * 3] - rgb[i * 3 + 2]) / 255 - (Bc[0] - Bc[2]));
        if (d > 0.45 || warm > 0.08) continue;
        // how much of it is hair: its colour between the backdrop's and the dark hair's beside it, as the band solves its edge
        let num = 0, den = 0; for (let c = 0; c < 3; c++) { const df = Hc[c][i] - Bc[c]; num += (rgb[i * 3 + c] / 255 - Bc[c]) * df; den += df * df; }
        if (den < 0.09) continue;                                  // the hair beside it is too pale to tell from the backdrop
        a[i] = Math.min(a[i], clamp(num / den)); for (let c = 0; c < 3; c++) B[c][i] = Bc[c];
      }
    }
  }
  // THE SHIRT BELOW THE CHIN (20 Dec 2026, blue slivers along Durí Karí's collar): Apple's mask cuts into the shadowed inside
  // of a collar, which the band then reads as half backdrop. Below the chin a clear patch the backdrop cannot reach (enclosed
  // by the subject on every side) is the shirt, and is made whole.
  if (opts.chin != null) {
    const out0 = new Uint8Array(n), q = [];
    for (let x = 0; x < W; x++) for (const y of [0, H - 1]) { const i = y * W + x; if (a[i] < 0.9 && !out0[i]) { out0[i] = 1; q.push(i); } }
    for (let y = 0; y < H; y++) for (const x of [0, W - 1]) { const i = y * W + x; if (a[i] < 0.9 && !out0[i]) { out0[i] = 1; q.push(i); } }
    while (q.length) { const i = q.pop(), x = i % W, y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) if (j >= 0 && !out0[j] && a[j] < 0.9) { out0[j] = 1; q.push(j); } }
    for (let y = Math.max(0, Math.round(opts.chin)); y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (a[i] < 0.9 && !out0[i]) { a[i] = 1; } }
    // and a crease the mask cut along a seam, open to the outline at one end, closed over (narrower than ~4 px at 500)
    const a8 = new Uint8Array(n); for (let i = 0; i < n; i++) a8[i] = Math.round(a[i] * 255);
    const r = Math.max(1, Math.round(4 * s)), closed = morph(morph(a8, W, H, r, true), W, H, r, false);
    for (let y = Math.max(0, Math.round(opts.chin)); y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; a[i] = Math.max(a[i], closed[i] / 255); }
    // the shirt runs off the bottom of the frame, as on every house portrait: the last rows carry the opacity above them
    const k = Math.round(8 * s), ref = (H - 1 - k) * W;
    for (let y = H - k; y < H; y++) for (let x = 0; x < W; x++) a[y * W + x] = Math.max(a[y * W + x], a[ref + x]);
  }
  // tidy: no faint haze outside, no pinholes inside
  for (let i = 0; i < n; i++) { let v = a[i]; v = v < 0.04 ? 0 : v > 0.96 ? 1 : v; a[i] = v; }
  for (let i = 0; i < n; i++) {
    const v = a[i];
    for (let c = 0; c < 3; c++) {
      const I = rgb[i * 3 + c] / 255;
      let col = v >= 0.999 ? I : clamp((I - (1 - v) * B[c][i]) / Math.max(v, 0.08));
      // a thin edge has little colour left to unmix: lean on the subject's own colour nearby
      const w = clamp((v - 0.1) / 0.5); col = w * col + (1 - w) * F[c][i];
      out[i * 4 + c] = Math.round(col * 255);
    }
    out[i * 4 + 3] = Math.round(v * 255);
  }
  return out;
}
