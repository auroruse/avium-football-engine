// THE ARCHIVE'S INDEX (src/data/seasonfile.js): every season file's leaderboards and whether it has a report, in one file
// the app reads at start, so opening the app fetches one file and a season's report is fetched when it is opened. `files`
// lists the archive's other files (changelog, winners, trades, finance), which the app fetches whole.
//
// Two files: `index.json` has every season, but the ones before 1932 only by name (`old`, with a few of their clubs' codes to
// tell the league by); their boards are in `index-old.json`, which the app fetches when a page first needs them.
//
// The archive is served from R2 (server/pstats), not from the site: the Archive workflow writes this index beside the
// files and uploads both. The dev server serves it from memory (vite.config.js).
//   node scripts/pstats-index.mjs        write public/<world>/pstats/index.json for each universe with an archive
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SEASON = /^[^/]+\/(\d{2}-\d{2}|\d{4})\.json$/;
export const WORLDS = ["avium", "arterra"];

export const pstatsFiles = (world = "avium") => {
  const dir = path.join(ROOT, "public", world, "pstats");
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { recursive: true })
    .map(f => String(f).split(path.sep).join("/"))
    .filter(f => /\.(tsv|md|json)$/i.test(f) && !/README\.md$/i.test(f) && !/(^|\/)index(-old)?\.json$/i.test(f))
    .map(f => f.normalize("NFC"))
    .sort();
};

export const OLD_BEFORE = 1932;
const yearOf = (f) => { const m = /(?:(\d{2})-(\d{2})|(\d{4}))\.json$/.exec(f); return m[3] ? +m[3] : +m[2] >= 50 ? 1800 + +m[2] : 1900 + +m[2]; };
const isOld = (world, f) => world === "avium" && yearOf(f) < OLD_BEFORE;
// `old`: the boards of the seasons before 1932, or null when the archive has none.
export const pstatsIndex = (world = "avium", old = false) => {
  const dir = path.join(ROOT, "public", world, "pstats"), out = {}, files = [];
  for (const f of pstatsFiles(world)) {
    if (!SEASON.test(f)) { files.push(f); continue; }
    if (old && !isOld(world, f)) continue;
    const d = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    if (!old && isOld(world, f)) { const codes = [...new Set((d.stats?.men || []).map(m => m[2]).filter(Boolean))].slice(0, 8);
      out[f] = { r: d.report ? 1 : 0, m: d.matches?.length ? 1 : 0, old: d.stats ? 1 : 0, ...(codes.length ? { codes } : null) }; continue; }
    // Who managed each side, where the file says (the World Cups of 1900-1931): before tracking began (src/data/spells.js)
    // this is the only record of it.
    const mg = Object.fromEntries((d.sides || []).filter(x => x.manager).map(x => [x.name, x.manager]));
    // Each name on its boards to the player record it is (test/archive-ids.mjs); a file filed since, by its own squads.
    const ids = { ...Object.fromEntries((d.sides || []).flatMap(x => (x.squad || []).filter(m => m[0] && m[1]).map(m => [m[1], m[0]]))), ...(d.ids || {}) };
    // How many goals were starred to keep their replays (App.tsx meStar), for the season's Saved Goals view.
    const sv = (d.matches || []).reduce((n, x) => n + (x.r?.sv?.length || 0), 0);
    out[f] = { r: d.report ? 1 : 0, m: d.matches?.length ? 1 : 0, st: d.stats || null, ...(Object.keys(mg).length ? { mg } : null), ...(Object.keys(ids).length ? { ids } : null), ...(sv ? { sv } : null) };
  }
  if (old) return Object.keys(out).length ? JSON.stringify(out) : null;
  out.files = files;
  return JSON.stringify(out);
};

export const hasArchive = (world) => fs.existsSync(path.join(ROOT, "public", world, "pstats"));

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  for (const w of WORLDS.filter(hasArchive)) {
    for (const old of [false, true]) {
    const to = path.join(ROOT, "public", w, "pstats", old ? "index-old.json" : "index.json"), text = pstatsIndex(w, old);
    if (text == null) continue;
    fs.writeFileSync(to + ".tmp", text);
    JSON.parse(fs.readFileSync(to + ".tmp", "utf8"));
    fs.renameSync(to + ".tmp", to);
    console.log(`${w}: ${path.basename(to)}, ${Object.keys(JSON.parse(text)).length - (old ? 0 : 1)} seasons, ${(text.length / 1e6).toFixed(1)} MB`);
    }
  }
}
