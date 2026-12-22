// NATIONAL BADGES FROM THE ATLAS'S FLAGS (user, 22 December 2026). Every side in AVIUM.tsv without a federation crest of
// its own wears its nation's flag in a white-edged circle, cut here from ../avium-atlas/src/assets/flags. A colony with
// no flag flies its overlord's, as on the map (flagFor, avium-atlas/src/main.ts). The PNGs are written into
// public/avium/badges at the size and edge every badge has (src/data/badgefit.js).
//
//   node scripts/flag-badges.mjs [atlas dir]     (also ATLAS=<dir>; run by npm run build, nothing to do without the atlas)
import sharp from "sharp";
import { existsSync, readFileSync, writeFileSync } from "fs";
import { dirname, join, resolve } from "path";
import { fileURLToPath } from "url";
import { BADGE, BADGE_ART } from "../src/data/badgefit.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const atlas = resolve(process.argv[2] || process.env.ATLAS || join(root, "../avium-atlas"));
if (!existsSync(join(atlas, "src/assets/flags"))) { console.log(`flag badges: no atlas at ${atlas}, kept as committed`); process.exit(0); }

// The sides with a crest of their own: never written. A side given one is added here.
const CRESTS = new Set("NCH ALE ESU ASK ARV HOL VIC ELV KAR SKJ TUR VAR GAI DEM MSK KKM KFK".split(" "));

// Where the circle sits on the flag, for those whose main feature is not dead centre: x and y are the point of the flag
// (fractions of its width and height) put at the middle of the circle, h the circle's diameter as a fraction of the
// flag's height. A circle that runs past the flag's edge carries on the color it finds there. Unlisted: the middle, FULL.
const FULL = 0.98;   // clear of the thin drawn border some flags have
const FOCUS = {
  "andam-islands": { x: 0.15, y: 0.25, h: 0.56 }, arunya: { x: 0.375 }, axerfreditenshin: { x: 0.72, h: 0.59 },
  divia: { x: 0.2 }, kemet: { y: 0.29, h: 0.72 }, kogelland: { x: 0.69 }, neuhollmar: { x: 0.36 },
  "prinz-ruprecht-islands": { x: 0.6 }, noradia: { x: 0.68, y: 0.6, h: 0.68 }, perovska: { x: 0.6 }, salishia: { x: 0.24, h: 0.84 }, shashanka: { x: 0.58 },
  "south-pelagonia": { x: 0.23, h: 0.76 }, "tierra-arcadia": { x: 0.185, h: 0.76 }, vicily: { x: 0.2 },
};
// Kinshū's badge is its stars alone: this part of the flag (fractions), on the flag's own blue.
const STARS = { kinshu: [0.56, 0, 1, 1] };
// The engine's name for a nation where the atlas's differs.
const ALIAS = { "aphirica-del-nord": "vicilian-north-aphirica", sylezyjo: "sylesyjo" };
// A flag the atlas still files under the nation's old name.
const FLAG = { "baudelaire-islands": "napolyon-bonparterre-islands" };

const slug = s => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const table = f => { const [head, ...rows] = readFileSync(f, "utf8").trim().split("\n").map(l => l.split("\t").map(c => c.trim()));
  return rows.map(r => Object.fromEntries(head.map((h, i) => [h, r[i] || ""]))); };

const nations = table(join(atlas, "src/data/nations.tsv"));
const byName = new Map(nations.map(n => [slug(n["COMMON NAME"]), n]));
const flagFile = s => join(atlas, "src/assets/flags", s + ".webp");
// Own flag, else the overlord's: the first nation of the same code that is not a colony.
const flagOf = name => {
  const s = ALIAS[slug(name)] || slug(name), n = byName.get(s);
  const own = [n?.SLUG, s, FLAG[s]].find(k => k && existsSync(flagFile(k)));
  if (own) return own;
  const lord = n && nations.find(o => o["ALPHA-3 CODE"] === n["ALPHA-3 CODE"] && o.STATUS !== "Colony");
  const theirs = lord && [lord.SLUG, slug(lord["COMMON NAME"])].find(k => k && existsSync(flagFile(k)));
  return theirs || null;
};

const SIZE = BADGE.size, DISC = BADGE.box, FACE = BADGE_ART;
const svg = body => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}">${body}</svg>`);

// The square of the flag the circle shows, at FACE pixels.
async function square(key) {
  const { data, info } = await sharp(flagFile(key)).flatten({ background: "#ffffff" }).raw().toBuffer({ resolveWithObject: true });
  const W = info.width, H = info.height, raw = { raw: { width: W, height: H, channels: info.channels } };
  if (STARS[key]) {
    const [a, b, c, d] = STARS[key];
    const left = Math.round(a * W), top = Math.round(b * H), w = Math.round(c * W) - left, h = Math.round(d * H) - top;
    const part = await sharp(data, raw).extract({ left, top, width: w, height: h }).raw().toBuffer({ resolveWithObject: true });
    const bg = [part.data[0], part.data[1], part.data[2]];
    let x0 = w, x1 = -1, y0 = h, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * info.channels;
      if (Math.abs(part.data[i] - bg[0]) + Math.abs(part.data[i + 1] - bg[1]) + Math.abs(part.data[i + 2] - bg[2]) < 90) continue;
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    // Centred on the stars, with room for the furthest of them inside the circle.
    const bw = x1 - x0 + 1, bh = y1 - y0 + 1, side = Math.round(Math.max(bw, bh) * 1.5);
    const stars = await sharp(part.data, { raw: { width: w, height: h, channels: info.channels } })
      .extract({ left: x0, top: y0, width: bw, height: bh }).png().toBuffer();
    const sq = await sharp({ create: { width: side, height: side, channels: 3, background: { r: bg[0], g: bg[1], b: bg[2] } } })
      .composite([{ input: stars, left: Math.round((side - bw) / 2), top: Math.round((side - bh) / 2) }]).png().toBuffer();
    return sharp(sq).resize(FACE, FACE, { kernel: "lanczos3" }).png().toBuffer();
  }
  const f = { x: 0.5, y: 0.5, h: FULL, ...FOCUS[key] };
  const side = Math.round(f.h * H), left = Math.round(f.x * W - side / 2), top = Math.round(f.y * H - side / 2);
  const over = { left: Math.max(0, -left), top: Math.max(0, -top), right: Math.max(0, left + side - W), bottom: Math.max(0, top + side - H) };
  const wide = await sharp(data, raw).extend({ ...over, extendWith: "copy" }).png().toBuffer();
  return sharp(wide).extract({ left: left + over.left, top: top + over.top, width: side, height: side })
    .resize(FACE, FACE, { kernel: "lanczos3" }).png().toBuffer();
}

async function badge(key) {
  const at = (SIZE - FACE) / 2;
  const face = await sharp({ create: { width: SIZE, height: SIZE, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: await square(key), left: at, top: at }, { input: svg(`<circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${FACE / 2}" fill="#fff"/>`), blend: "dest-in" }])
    .png().toBuffer();
  return sharp(svg(`<circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${DISC / 2}" fill="#fff"/>`)).composite([{ input: face }]).png({ compressionLevel: 9 }).toBuffer();
}

const sides = readFileSync(join(root, "src/presets/AVIUM.tsv"), "utf8").trim().split("\n").slice(1).map(l => l.split("\t"));
sides.push(["", "SLY", "Slytlia"]);   // off the sheet, still worn by its players
let wrote = 0; const none = [];
for (const [, code, name] of sides) {
  if (!code || CRESTS.has(code)) continue;
  const key = flagOf(name);
  if (!key) { none.push(`${code} ${name}`); continue; }
  const out = join(root, "public/avium/badges", code + ".png"), png = await badge(key);
  if (existsSync(out) && readFileSync(out).equals(png)) continue;
  writeFileSync(out, png); wrote++;
}
console.log(`flag badges: ${wrote} written${none.length ? `; no atlas flag, kept: ${none.join(", ")}` : ""}`);
