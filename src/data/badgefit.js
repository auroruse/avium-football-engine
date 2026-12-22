// THE ONE SHAPE OF A BADGE (user, 22 December 2026: every badge gets the same white outline and the same room round it,
// "even if the user put one in themselves"). Plain RGBA arithmetic with no image library, so that scripts/badge-fit.mjs
// and an upload in the browser can share it: whoever calls it decodes and resizes.
//   500x500 transparent; the art and its white edge fill a 400 px box, centred; the edge is 6 px everywhere.
export const BADGE = { size: 500, box: 400, edge: 6 };
export const BADGE_ART = BADGE.box - 2 * BADGE.edge;

// Every pixel's squared distance to the nearest one where on(i) holds (Felzenszwalb and Huttenlocher, exact).
function dist2(w, h, on) {
  const FAR = 1e12, d = new Float64Array(w * h), n = Math.max(w, h);
  for (let i = 0; i < d.length; i++) d[i] = on(i) ? 0 : FAR;
  const f = new Float64Array(n), v = new Int32Array(n), z = new Float64Array(n + 1);
  const line = (start, step, len) => {
    for (let q = 0; q < len; q++) f[q] = d[start + q * step];
    let k = 0; v[0] = 0; z[0] = -Infinity; z[1] = Infinity;
    for (let q = 1; q < len; q++) {
      let s;
      while ((s = (f[q] + q * q - f[v[k]] - v[k] * v[k]) / (2 * q - 2 * v[k])) <= z[k]) k--;
      v[++k] = q; z[k] = s; z[k + 1] = Infinity;
    }
    for (let q = 0, j = 0; q < len; q++) { while (z[j + 1] < q) j++; d[start + q * step] = (q - v[j]) ** 2 + f[v[j]]; }
  };
  for (let x = 0; x < w; x++) line(x, w, h);
  for (let y = 0; y < h; y++) line(y * w, 1, w);
  return d;
}

// Every connected group of the pixels where on(i) holds, as lists of pixels.
function groups(w, h, on) {
  const n = w * h, seen = new Uint8Array(n), all = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || !on(i)) continue;
    const g = [i]; seen[i] = 1;
    for (let q = 0; q < g.length; q++) for (const j of near(g[q], w, n)) if (j >= 0 && !seen[j] && on(j)) { seen[j] = 1; g.push(j); }
    all.push(g);
  }
  return all;
}
const near = (i, w, n) => [i % w ? i - 1 : -1, (i + 1) % w ? i + 1 : -1, i - w, i + w < n ? i + w : -1];

// Takes off, in place, a white edge the art came with, and returns its usual width in px (0: it had none). An edge is
// white that hugs the art: from most of the rim, the nearest color is about the same short way in. A white disc with
// lettering on it is not one, and keeps its shape. The white comes off up to the art wherever the edge is thick or thin;
// where the art itself is white at the rim (a white band running off a round flag) only the edge's own width comes off.
// The largest piece of the badge sets the width, and a loose piece (a letter, a star) that has no such edge is left be.
// White left in small pockets, where the old edge filled a notch, goes too.
export function stripEdge(px, w, h) {
  const n = w * h, clear = i => px[i * 4 + 3] <= 128, low = i => Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]);
  // White, for this: also the outline's smoothing, of any color, and pale grey specks, the trace of an outline drawn over another.
  const white = new Uint8Array(n); let ink = 0;
  for (let i = 0; i < n; i++) { if (!clear(i)) ink++; white[i] = px[i * 4 + 3] < 250 || low(i) > 215 ? 1 : 0; }
  const pale = i => low(i) > 140 && Math.max(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) - low(i) < 40;
  for (const g of groups(w, h, i => !white[i])) if (g.length <= ink * 0.001 && g.every(pale)) for (const i of g) white[i] = 1;

  const out = dist2(w, h, clear), art = dist2(w, h, i => !white[i]);
  const pieces = groups(w, h, i => !clear(i)).sort((a, b) => b.length - a.length);
  if (!pieces.length) return 0;
  const runsOf = piece => piece.filter(i => out[i] === 1).map(i => Math.sqrt(art[i]));
  const runs = runsOf(pieces[0]), thin = runs.filter(r => r <= Math.sqrt(ink) * 0.08).sort((a, b) => a - b);
  const at = q => thin[Math.floor(thin.length * q)] || 0, mid = at(0.5), most = mid * 1.7 + 2;
  if (mid < 1.5 || runs.filter(r => r >= mid / 2 && r <= most).length < runs.length * 0.45) return 0;
  // A thick edge was drawn on purpose, at one width: uneven white that deep is the margin round a disc's lettering.
  if (mid > Math.max(w, h) / 50 && at(0.75) - at(0.25) > mid * 0.12) return 0;
  // Everywhere to the edge's lesser width; from there on only where the white, rim to color, is no thicker than an edge.
  const even = Math.max(1.5, at(0.25)) + 0.5, depth = Math.min(mid * 1.3 + 1.5, at(0.95)) + 1;
  const edge = i => { const o = Math.sqrt(out[i]); return o <= even || o + Math.sqrt(art[i]) <= depth + 1; };

  const kept = new Uint8Array(n);
  for (const piece of pieces.slice(1)) {
    const r = runsOf(piece);
    if (r.filter(x => x <= mid * 1.3 + 0.5).length < r.length * 0.7) for (const i of piece) kept[i] = 1;
  }
  const gone = new Uint8Array(n), queue = [];
  for (let i = 0; i < n; i++) if (clear(i)) { gone[i] = 1; queue.push(i); }
  for (let q = 0; q < queue.length; q++) for (const j of near(queue[q], w, n))
    if (j >= 0 && !gone[j] && !kept[j] && white[j] && edge(j)) { gone[j] = 1; queue.push(j); }
  for (const g of groups(w, h, i => white[i] && !gone[i] && !kept[i]))
    if (g.length <= ink * 0.004 && g.some(i => near(i, w, n).some(j => j >= 0 && gone[j]))) for (const i of g) gone[i] = 1;
  for (let i = 0; i < n; i++) if (gone[i]) px[i * 4 + 3] = 0;
  return Math.round(mid);
}

// The box round what shows: { left, top, width, height }, or null for an empty picture.
export function inkBox(px, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 128) {
    if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

// Three box blurs, near enough a Gaussian.
function blur(m, w, h, r) {
  const line = new Float32Array(Math.max(w, h)), span = 2 * r + 1;
  const run = (start, step, len) => {
    for (let q = 0; q < len; q++) line[q] = m[start + q * step];
    let sum = 0; for (let q = 0; q < r && q < len; q++) sum += line[q];
    for (let q = 0; q < len; q++) { if (q + r < len) sum += line[q + r]; if (q - r - 1 >= 0) sum -= line[q - r - 1]; m[start + q * step] = sum / span; }
  };
  for (let k = 0; k < 3; k++) { for (let x = 0; x < w; x++) run(x, w, h); for (let y = 0; y < h; y++) run(y * w, 1, w); }
}

// The art over a white edge r px wide, at the same distance from it everywhere. Called on a picture several times the
// final size: scaling that down is what smooths the line. The edge's own outer line is evened out first, so the pixel
// steps of the art's rim do not show in it; nothing in it is thinner than 2r, so nothing is lost.
// A loose piece already white most of the way round (a white star) is its own edge and gets no second one.
export function drawEdge(px, w, h, r) {
  const ink = i => px[i * 4 + 3] > 128, bare = new Uint8Array(w * h);
  const pieces = groups(w, h, ink).sort((a, b) => b.length - a.length);
  if (pieces.length > 1) {
    const out = dist2(w, h, i => !ink(i)), color = dist2(w, h, i => ink(i) && Math.min(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) <= 215);
    for (const p of pieces.slice(1)) {
      const rim = p.filter(i => out[i] === 1);
      if (rim.filter(i => color[i] > r * r).length > rim.length * 0.55) for (const i of p) bare[i] = 1;
    }
  }
  const d = dist2(w, h, i => ink(i) && !bare[i]), edge = new Float32Array(w * h);
  for (let i = 0; i < edge.length; i++) edge[i] = d[i] <= r * r ? 1 : 0;
  blur(edge, w, h, Math.round(r / 4));
  const out = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < edge.length; i++) {
    const own = px[i * 4 + 3] / 255, under = edge[i] >= 0.5 ? 1 - own : 0;
    if (!own && !under) continue;
    for (let c = 0; c < 3; c++) out[i * 4 + c] = (px[i * 4 + c] * own + 255 * under) / (own + under);
    out[i * 4 + 3] = 255 * (own + under);
  }
  return out;
}
