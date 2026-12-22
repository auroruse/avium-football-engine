// A BADGE MADE READY FOR THE SET (user, 6 December 2026: "the white outline and padding. Why isn't this fucking saved
// somewhere?"). Any white edge the art came with comes off, it is trimmed and scaled to the standard box, and the
// standard edge goes on: src/data/badgefit.js holds the sizes and the rules.
//
//   node scripts/badge-fit.mjs <in.png> <out.png>
import sharp from "sharp";
import { BADGE, BADGE_ART, stripEdge, inkBox, drawEdge } from "../src/data/badgefit.js";

const [inf, outf] = process.argv.slice(2);
if (!inf || !outf) { console.error("node scripts/badge-fit.mjs <in.png> <out.png>"); process.exit(1); }
const UP = 4, S = BADGE.size * UP, none = { r: 0, g: 0, b: 0, alpha: 0 };
const raw = (width, height) => ({ raw: { width, height, channels: 4 } });

const shrunk = await sharp(inf).ensureAlpha().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).png().toBuffer();
const { data, info: { width: W, height: H } } = await sharp(shrunk).extend({ top: 2, bottom: 2, left: 2, right: 2, background: none })
  .raw().toBuffer({ resolveWithObject: true });
const corner = (x, y) => data[(y * W + x) * 4 + 3] > 200;
if (corner(3, 3) && corner(W - 4, 3) && corner(3, H - 4) && corner(W - 4, H - 4)) throw new Error("opaque corners: the art sits on a solid background; cut it out first");

const had = stripEdge(data, W, H), box = inkBox(data, W, H);
if (!box) throw new Error("no ink: the image is empty");
const art = await sharp(data, raw(W, H)).extract(box).resize(BADGE_ART * UP, BADGE_ART * UP, { fit: "inside", kernel: "lanczos3" })
  .png().toBuffer({ resolveWithObject: true });
const placed = await sharp({ create: { width: S, height: S, channels: 4, background: none } })
  .composite([{ input: art.data, left: Math.round((S - art.info.width) / 2), top: Math.round((S - art.info.height) / 2) }]).raw().toBuffer();
const drawn = drawEdge(placed, S, S, BADGE.edge * UP), full = inkBox(drawn, S, S), B = BADGE.box * UP;
let whole = sharp(drawn, raw(S, S));
// Short of the box where a piece at the rim took no edge: brought up to it and centred again.
if (Math.max(full.width, full.height) < B - UP) {
  const up = await whole.extract(full).resize(B, B, { fit: "inside", kernel: "lanczos3" }).png().toBuffer({ resolveWithObject: true });
  whole = sharp(await sharp({ create: { width: S, height: S, channels: 4, background: none } })
    .composite([{ input: up.data, left: Math.round((S - up.info.width) / 2), top: Math.round((S - up.info.height) / 2) }]).png().toBuffer());
}
await whole.resize(BADGE.size, BADGE.size).png({ compressionLevel: 9 }).toFile(outf);
console.log(`${outf}: art ${art.info.width / UP}x${art.info.height / UP}, own edge ${had} px of ${W - 4}x${H - 4} taken off, ${BADGE.edge} px put on`);
