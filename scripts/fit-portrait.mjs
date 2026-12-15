#!/usr/bin/env node
// FITS A NEW PORTRAIT TO THE HOUSE ONES (the user, 15 December 2026: "New-portrait tool, for new portraits, to match our current
// portraits"). The face finder and the cut are the Avium Anthology's (its scripts/pictures.mjs and faces.swift), set to this app's
// standard: a 500 x 500 PNG whose face is 0.452 of the width across, centred at 0.5 across and 0.486 down, the medians of the
// portraits in public/<world>/players (src/imgnorm.js's FACE). Players and managers are alike: one file, <name>.png, in players/.
//
//   node scripts/fit-portrait.mjs <picture> [<picture> ...]             a file is named as the man is: "Trent Hawthorne.png"
//   node scripts/fit-portrait.mjs --world avium --replace <picture> ...
//   node scripts/fit-portrait.mjs --keep-background <picture>            fits it without taking its background off
//   node scripts/fit-portrait.mjs --out <folder> <picture> ...           a trial: written there, not into the app
//   node scripts/fit-portrait.mjs --check                                  how far each portrait on disk is from the standard
//
// The cut never reaches past the picture, so it carries no padded edge: where the picture is too tight to give the face its size
// the square shrinks to the picture and slides to keep the face as near the standard as it can, and the run says so. A picture
// with no face found is not written. macOS only (Apple's Vision finds the face). The new face is also written into
// src/data/faces.json, so the app's own evening-out (src/imgnorm.js) finds it where the fit left it. An existing portrait is
// only replaced with --replace.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import sharp from 'sharp';
import { matte } from './matte.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FACE = { N: 500, cx: 0.5, cy: 0.486, w: 0.452 };       // src/imgnorm.js
const args = process.argv.slice(2), flag = (f) => args.includes(f);
const world = args.includes('--world') ? args[args.indexOf('--world') + 1] : 'avium';
const out = args.includes('--out') ? path.resolve(args[args.indexOf('--out') + 1]) : null;   // --out <folder>: a trial run, written there and not into the app
const files = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--world' && args[i - 1] !== '--out');
const DIR = out || path.join(ROOT, 'public', world, 'players'), RECORD = path.join(ROOT, 'src', 'data', 'faces.json');
if (process.platform !== 'darwin') { console.error('Only macOS can find a face (Apple Vision).'); process.exit(1); }

function find(paths) {
  const source = path.join(ROOT, 'scripts', 'faces.swift'), tool = path.join(ROOT, 'node_modules', '.cache', 'avium', 'faces');
  if (!fs.existsSync(tool) || fs.statSync(tool).mtimeMs < fs.statSync(source).mtimeMs) {
    fs.mkdirSync(path.dirname(tool), { recursive: true });
    execFileSync('swiftc', ['-O', source, '-o', tool], { stdio: 'ignore' });
  }
  const out = execFileSync(tool, paths, { maxBuffer: 1 << 26 }).toString().split('\n').filter(Boolean).map((l) => JSON.parse(l));
  return Object.fromEntries(out.map((l) => [l.file, l]));
}
function build(name) {
  const source = path.join(ROOT, 'scripts', `${name}.swift`), tool = path.join(ROOT, 'node_modules', '.cache', 'avium', name);
  if (!fs.existsSync(tool) || fs.statSync(tool).mtimeMs < fs.statSync(source).mtimeMs) { fs.mkdirSync(path.dirname(tool), { recursive: true }); execFileSync('swiftc', ['-O', source, '-o', tool], { stdio: 'ignore' }); }
}
build('cutout');
const asFraction = (s) => s?.face ? [s.face.x + s.face.w / 2, s.face.y + s.face.h / 2, s.face.w].map((v, i) => Math.round(v / (i === 1 ? s.h : s.w) * 1e4) / 1e4) : null;
const record = () => JSON.parse(fs.readFileSync(RECORD, 'utf8'));
const write = (r) => fs.writeFileSync(RECORD, '{\n' + Object.keys(r).sort().map((k) => `${JSON.stringify(k)}:[${r[k].join(',')}]`).join(',\n') + '\n}\n');

if (flag('--check')) {
  const all = fs.readdirSync(DIR).filter((f) => f.endsWith('.png')).map((f) => path.join(DIR, f)), seen = find(all);
  const rows = all.map((f) => { const l = asFraction(seen[f]); return l ? { f: path.basename(f), d: Math.max(Math.abs(l[0] - FACE.cx), Math.abs(l[1] - FACE.cy), Math.abs(l[2] - FACE.w)) } : { f: path.basename(f), d: null }; });
  const off = rows.filter((r) => r.d == null || r.d > 0.06).sort((a, b) => (b.d ?? 9) - (a.d ?? 9));
  console.log(`${rows.length} portraits; ${off.length} are more than 0.06 off the standard or have no face found`);
  for (const r of off) console.log(`  ${r.d == null ? 'no face' : r.d.toFixed(3)}  ${r.f}`);
  process.exit(0);
}
if (!files.length) { console.error('Which pictures? (or --check)'); process.exit(1); }

// The subject on its own, cleaned: specks the mask left apart from him are dropped (the edge itself is scripts/matte.mjs's).
async function clean(buffer, size) {
  const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), { width: W, height: H } = info, n = W * H;
  const seen = new Uint8Array(n), keep = new Uint8Array(n), stack = [], comps = [];
  for (let i = 0; i < n; i++) {
    if (seen[i] || data[i * 4 + 3] < 24) continue;
    const at = [i]; seen[i] = 1; stack.push(i);
    while (stack.length) { const j = stack.pop(), x = j % W, y = (j - x) / W;
      for (const k of [x > 0 ? j - 1 : -1, x < W - 1 ? j + 1 : -1, y > 0 ? j - W : -1, y < H - 1 ? j + W : -1]) if (k >= 0 && !seen[k] && data[k * 4 + 3] >= 24) { seen[k] = 1; stack.push(k); at.push(k); } }
    comps.push(at);
  }
  const biggest = Math.max(0, ...comps.map((c) => c.length));
  for (const c of comps) if (c.length >= Math.max(biggest * 0.02, n * 0.002)) for (const j of c) keep[j] = 1;
  const alpha = Buffer.alloc(n); for (let i = 0; i < n; i++) alpha[i] = keep[i] ? data[i * 4 + 3] : 0;
  for (let i = 0; i < n; i++) data[i * 4 + 3] = alpha[i];
  return sharp(data, { raw: { width: W, height: H, channels: 4 } }).png().toBuffer();
}
const hasAlpha = async (f) => { const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); let t = 0; for (let i = 3; i < data.length; i += 4) if (data[i] < 250) t++; return t / (info.width * info.height) > 0.05; };

if (out) fs.mkdirSync(out, { recursive: true });
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'fit-portrait-'));
const upright = {};   // a picture as it is shown (EXIF turned), which is what the finder is shown, so its measures are the cut's
const lifted = {};    // the same picture with its background taken off, where it had one
const opaque = files.filter((f) => !flag('--keep-background'));
for (const [i, f] of files.entries()) {
  upright[f] = path.join(tmp, `${i}.png`);
  const turned = await sharp(f).rotate().png().toBuffer();
  await sharp(turned).flatten({ background: '#ffffff' }).png().toFile(upright[f]);
  if (opaque.includes(f) && !(await hasAlpha(f))) { await sharp(turned).toFile(path.join(tmp, `${i}-in.png`)); lifted[f] = path.join(tmp, `${i}-out.png`); }
}
const jobs = Object.entries(lifted).flatMap(([f]) => [path.join(tmp, `${files.indexOf(f)}-in.png`), lifted[f]]);
if (jobs.length) { const out = execFileSync(path.join(ROOT, 'node_modules', '.cache', 'avium', 'cutout'), jobs, { maxBuffer: 1 << 26 }).toString(); for (const l of out.split('\n').filter(Boolean)) { const r = JSON.parse(l); if (r.error) console.log(`background not taken off (${r.error}): ${path.basename(r.file)}`); } }
const seen = find(Object.values(upright)), faces = record();
let made = 0;
for (const f of files) {
  const name = path.basename(f, path.extname(f)).normalize('NFC'), to = path.join(DIR, `${name}.png`), s = seen[upright[f]];
  if (!s?.face) { console.log(`no face found, not written: ${name}`); continue; }
  if (fs.existsSync(to) && !flag('--replace')) { console.log(`already there, not written (--replace to replace): ${name}`); continue; }
  const { w, h, face } = s, ideal = Math.round(face.w / FACE.w), side = Math.min(ideal, w, h);
  const left = Math.round(Math.max(0, Math.min(w - side, face.x + face.w / 2 - FACE.cx * side))), top = Math.round(Math.max(0, Math.min(h - side, face.y + face.h / 2 - FACE.cy * side)));
  const subject = fs.existsSync(lifted[f] || '') ? lifted[f] : null, region = { left, top, width: side, height: side };
  let cut;
  if (subject) {
    // matted at up to 1000 px from the picture itself, the mask serving only as its outline, then brought down to the frame
    const S = Math.min(side, 1000), shape = { width: S, height: S, fit: 'fill', kernel: 'lanczos3' };
    const rgb = await sharp(upright[f]).extract(region).resize(shape).removeAlpha().raw().toBuffer();
    const mask = await sharp(subject).extract(region).resize(shape).ensureAlpha().extractChannel(3).raw().toBuffer();
    cut = await sharp(matte(rgb, mask, S, S), { raw: { width: S, height: S, channels: 4 } }).resize(FACE.N, FACE.N, { kernel: 'lanczos3' }).png().toBuffer();
    cut = await clean(cut);
  } else {
    const transparent = await hasAlpha(f), from = transparent || flag('--keep-background') ? await sharp(f).rotate().png().toBuffer() : upright[f];
    cut = await sharp(from).extract(region).resize(FACE.N, FACE.N, { kernel: 'lanczos3' }).png().toBuffer();
    if (transparent) cut = await clean(cut);
  }
  fs.writeFileSync(to, cut);
  const after = asFraction(find([to])[to]);
  if (after && !out) faces[`${world}/${name}`] = after;
  made++;
  const note = side < ideal ? ` (picture too tight: face ${(face.w / side).toFixed(3)} of the frame, not ${FACE.w})` : '';
  console.log(`${name}: ${w}x${h}, face ${(face.w / w).toFixed(3)} wide; cut ${side}px square at ${left},${top}${note}`);
}
if (made && !out) write(faces);
if (out) fs.mkdirSync(out, { recursive: true });
fs.rmSync(tmp, { recursive: true, force: true });
console.log(`${made} portrait${made === 1 ? '' : 's'} written to ${out || `public/${world}/players`}`);
