// THE ARCHIVE AS THE OLD FILES (src/data/seasonfile.js). For scripts written against <comp>/<season>.md and .tsv:
//   node scripts/pstats.mjs mirror <dir> [avium|arterra]   write every season's .md and .tsv, and every other archive file
//                                                          as it is, under <dir> (what scripts/pstats.py hands Python)
//   node scripts/pstats.mjs md|tsv <file.json>             print one season's report or boards
// From Node: import { seasonText, mirror } from "<engine>/scripts/pstats.mjs".
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { seasonMd, seasonTsv } from "../src/data/seasonfile.js";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEASON = /^(\d{2}-\d{2}|\d{4})\.json$/;
// A season's .md or .tsv text, given its old path (or its .json): null when it has none.
export function seasonText(p) {
  if (fs.existsSync(p) && !p.endsWith(".json")) return fs.readFileSync(p, "utf8");
  const j = p.replace(/\.(md|tsv)$/i, ".json");
  if (!fs.existsSync(j)) return null;
  const d = JSON.parse(fs.readFileSync(j, "utf8"));
  return /\.md$/i.test(p) ? seasonMd(d) : seasonTsv(d);
}
export function mirror(out, world = "avium") {
  const src = path.join(ROOT, "public", world, "pstats");
  for (const f of fs.readdirSync(src, { recursive: true })) {
    const rel = String(f), from = path.join(src, rel), to = path.join(out, rel);
    if (fs.statSync(from).isDirectory()) { fs.mkdirSync(to, { recursive: true }); continue; }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (!SEASON.test(path.basename(rel))) { fs.copyFileSync(from, to); continue; }
    const d = JSON.parse(fs.readFileSync(from, "utf8")), md = seasonMd(d), tsv = seasonTsv(d), base = to.replace(/\.json$/, "");
    if (md != null) fs.writeFileSync(base + ".md", md);
    if (tsv != null) fs.writeFileSync(base + ".tsv", tsv);
  }
  return out;
}
// The mirror kept in the temp folder under a hash of the archive, rebuilt when a file in it changes (scripts/pstats.py
// does the same for Python).
export function mirrorDir(world = "avium") {
  const src = path.join(ROOT, "public", world, "pstats"), h = crypto.createHash("sha1");
  for (const f of fs.readdirSync(src, { recursive: true }).map(String).sort()) {
    const st = fs.statSync(path.join(src, f)); if (st.isFile()) h.update(`${f} ${st.size} ${st.mtimeMs}\n`); }
  const out = path.join(os.tmpdir(), `avium-pstats-js-${world}-${h.digest("hex").slice(0, 12)}`);
  if (!fs.existsSync(out)) { fs.rmSync(out + ".part", { recursive: true, force: true }); mirror(out + ".part", world); fs.renameSync(out + ".part", out); }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === "mirror") mirror(path.resolve(a), b || "avium");
  else if (cmd === "md" || cmd === "tsv") process.stdout.write(seasonText(path.resolve(a).replace(/\.json$/, "." + cmd)) ?? "");
  else { console.error("usage: pstats.mjs mirror <dir> [world] | md|tsv <file.json>"); process.exit(2); }
}
