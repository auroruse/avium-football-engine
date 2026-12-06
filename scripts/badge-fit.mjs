// A BADGE MADE READY FOR THE SET (user, 6 December 2026: "the white outline and padding. Why isn't this fucking saved
// somewhere?"). Every crest in public/avium/badges is a 500x500 transparent PNG whose ink, white edge included, fills a
// 400 px box centred on the canvas (50 px clear on the long side), with a 6 px white sticker edge round the whole outline
// (measured on ESU, ARV, HOL, SKJ, KAR: 5-6 px). This trims the art to its ink, scales it so art plus edge fill that box,
// centres it, and draws the edge as a round dilation of its alpha (a disc kernel, so points stay sharp-cornered rather
// than blunted), white under the art.
//
//   node scripts/badge-fit.mjs <in.png> <out.png> [--edge 6] [--box 400] [--size 500] [--no-edge]
import sharp from "sharp";

const args = process.argv.slice(2), [inf, outf] = args.filter(a => !a.startsWith("--") && !/^\d+$/.test(a));
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? +args[i + 1] : d; };
const EDGE = args.includes("--no-edge") ? 0 : opt("--edge", 6), BOX = opt("--box", 400), SIZE = opt("--size", 500);
if (!inf || !outf) { console.error("node scripts/badge-fit.mjs <in.png> <out.png> [--edge 6] [--box 400] [--size 500]"); process.exit(1); }

// The art's ink: anything with alpha above 8 (a white or near-white square background must be removed first).
const src = sharp(inf).ensureAlpha();
const { data, info } = await src.clone().raw().toBuffer({ resolveWithObject: true });
let x0 = info.width, y0 = info.height, x1 = -1, y1 = -1;
for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * 4 + 3] > 8) {
  if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
if (x1 < 0) throw new Error("no ink: the image is empty");
const corner = [0, (info.height - 1) * info.width, info.width - 1].map(i => data[i * 4 + 3]);
if (corner.every(a => a > 200)) throw new Error("opaque corners: the art sits on a solid background; cut it out first");

// Scaled so art plus edge fill the box, centred.
const art = await src.clone().extract({ left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 })
  .resize(BOX - 2 * EDGE, BOX - 2 * EDGE, { fit: "inside", kernel: "lanczos3" }).png().toBuffer({ resolveWithObject: true });
const left = Math.round((SIZE - art.info.width) / 2), top = Math.round((SIZE - art.info.height) / 2);
const placed = await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: art.data, left, top }]).png().toBuffer();

let out = placed;
if (EDGE > 0) {
  // Round dilation of the alpha: a disc of radius EDGE, any covered pixel becomes edge, then a light blur to antialias.
  const n = 2 * EDGE + 1, kernel = [];
  for (let y = -EDGE; y <= EDGE; y++) for (let x = -EDGE; x <= EDGE; x++) kernel.push(x * x + y * y <= EDGE * EDGE + EDGE * 0.5 ? 1 : 0);
  const alpha = await sharp(placed).extractChannel(3).raw().toBuffer();
  const grown = await sharp(alpha, { raw: { width: SIZE, height: SIZE, channels: 1 } })
    .convolve({ width: n, height: n, kernel, scale: 1 }).threshold(24).blur(0.6).extractChannel(0).raw().toBuffer({ resolveWithObject: true })
    .then(r => { if (r.info.channels !== 1 || r.data.length !== SIZE * SIZE) throw new Error("edge mask is not one channel"); return r.data; });
  const white = Buffer.alloc(SIZE * SIZE * 4);
  for (let i = 0; i < SIZE * SIZE; i++) { white[i * 4] = white[i * 4 + 1] = white[i * 4 + 2] = 255; white[i * 4 + 3] = grown[i]; }
  out = await sharp(white, { raw: { width: SIZE, height: SIZE, channels: 4 } }).composite([{ input: placed }]).png().toBuffer();
}
await sharp(out).png({ compressionLevel: 9 }).toFile(outf);
console.log(`${outf}: art ${art.info.width}x${art.info.height} at ${left},${top}, edge ${EDGE} px, canvas ${SIZE}`);
