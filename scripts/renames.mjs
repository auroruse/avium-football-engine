// A RENAMED OR RECODED CLUB IS RENAMED IN THE ARCHIVE TOO (user, 5 December 2026: "Just make renaming clubs rename its name in records
// as well???"). A rename keeps the old name in the club's `formerly` (src/data/draft.js); this writes the club's name now
// over every old one in the season files, the winners and hall of fame lists, and the coefficients. The trades and the
// books keep the name a deal or a line was made under: they are dated logs, keyed on the club's id.
//
//   node scripts/renames.mjs          rewrite, and say what changed
//   node scripts/renames.mjs check    say what would change, exit 1 if anything would
//
// A new code (the old kept in `formerCodes`) moves the club's badge to its new code and writes the new code over the old
// in the archive's figures: the season files where the club played (its name, now or before, in the report) and the
// rating changelog's rows for those competitions and its league. A code is not unique across leagues, so nowhere else.
//
// An old name or code another club now bears is left alone. Run by .github/workflows/renames.yml whenever the records change.
import { readFileSync, readdirSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), check = process.argv[2] === "check";
const teams = JSON.parse(readFileSync(join(ROOT, "src/data/teams.json"), "utf8"));
const now = new Set(teams.map(t => String(t.name).trim().normalize("NFC")));
const pairs = [];
for (const t of teams) for (const f of t.formerly || []) {
  const old = String(f).trim().normalize("NFC"), name = String(t.name).trim().normalize("NFC");
  if (old && old !== name && !now.has(old)) pairs.push([old, name]);
}
// The old name as a whole name: not inside a longer word, and never inside the name it becomes ("Thunderbolts" to
// "Esshū Thunderbolts" leaves "Esshū Thunderbolts" as it is).
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const rules = pairs.map(([old, name]) => ({ old, name, re: new RegExp(`(?<![\\p{L}\\p{N}])${esc(old)}(?![\\p{L}\\p{N}])`, "gu") }));
const fix = (s) => {
  let out = s.normalize("NFC");
  for (const r of rules) if (out.includes(r.old)) out = r.name.includes(r.old) ? out.split(r.name).map(part => part.replace(r.re, r.name)).join(r.name) : out.replace(r.re, r.name);
  return out;
};
const deep = (v) => (typeof v === "string" ? fix(v) : Array.isArray(v) ? v.map(deep) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, deep(x)])) : v);

const changed = [];
const put = (p, before, after) => { if (after === before) return; changed.push(p.slice(ROOT.length)); if (!check) writeFileSync(p, after); };
// THE CODES: each recoded club, its names now and before, and its world's folder.
const worldOf = (t) => (t.file === "ARTERRA" || t.world === "arterra" ? "arterra" : "avium");
const codesNow = new Map(); for (const t of teams) { const w = worldOf(t); codesNow.set(w + "|" + t.code, t); }
const recoded = teams.flatMap(t => (t.formerCodes || []).filter(c => c && c !== t.code && !codesNow.has(worldOf(t) + "|" + c))
  .map(old => ({ t, old, code: t.code, world: worldOf(t), names: [t.name, ...(t.formerly || [])].map(n => String(n).trim().normalize("NFC")) })));
const swapCells = (v, old, code) => (v === old ? code : Array.isArray(v) ? v.map(x => swapCells(x, old, code)) : v && typeof v === "object"
  ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, swapCells(x, old, code)])) : v);
if (rules.length) {
  for (const world of ["avium", "arterra"]) {
    const dir = join(ROOT, "public", world, "pstats");
    if (!existsSync(dir)) continue;
    for (const f of ["hof.tsv"]) { const p = join(dir, f); if (existsSync(p)) { const t = readFileSync(p, "utf8"); put(p, t, fix(t)); } }
    for (const comp of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name)) {
      for (const f of readdirSync(join(dir, comp))) {
        const p = join(dir, comp, f);
        if (/^winners\.tsv$/.test(f)) { const t = readFileSync(p, "utf8"); put(p, t, fix(t)); continue; }
        if (!/\.json$/.test(f)) continue;
        const t = readFileSync(p, "utf8");
        if (!rules.some(r => t.normalize("NFC").includes(r.old))) continue;
        put(p, t, JSON.stringify(deep(JSON.parse(t))));
      }
    }
  }
  const cf = join(ROOT, "src/data/coeff.js"), ct = readFileSync(cf, "utf8");
  put(cf, ct, fix(ct));
}
for (const r of recoded) {
  const bd = join(ROOT, "public", r.world, "badges"), from = join(bd, r.old + ".png"), to = join(bd, r.code + ".png");
  if (existsSync(from) && !existsSync(to)) { changed.push(from.slice(ROOT.length) + " -> " + r.code + ".png"); if (!check) renameSync(from, to); }
  const dir = join(ROOT, "public", r.world, "pstats"), comps = new Set();
  if (!existsSync(dir)) continue;
  for (const comp of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name))
    for (const f of readdirSync(join(dir, comp)).filter(x => /\.json$/.test(x))) {
      const p = join(dir, comp, f), t = readFileSync(p, "utf8");
      if (!t.includes(`"${r.old}"`) || !r.names.some(n => t.normalize("NFC").includes(n))) continue;
      const d = JSON.parse(t), out = { ...d, ...(d.stats ? { stats: swapCells(d.stats, r.old, r.code) } : null),
        ...(d.sides ? { sides: d.sides.map(s => (s.code === r.old && r.names.includes(String(s.name).trim().normalize("NFC")) ? { ...s, code: r.code } : s)) } : null) };
      const after = JSON.stringify(out);
      if (after !== JSON.stringify(d)) { comps.add(comp); put(p, t, after); }
    }
  const cl = join(dir, "changelog.tsv");
  if (existsSync(cl)) {
    const lgs = new Set([r.t.group, ...comps].filter(Boolean).map(x => String(x).toLowerCase())), t = readFileSync(cl, "utf8"), lines = t.split("\n"), h = lines[0].split("\t");
    const ti = h.indexOf("TEAM"), ci = h.indexOf("COMPETITION");
    if (ti >= 0 && ci >= 0) put(cl, t, lines.map((ln, i) => { if (!i) return ln; const c = ln.split("\t");
      return c[ti] === r.old && lgs.has(String(c[ci]).toLowerCase()) ? (c[ti] = r.code, c.join("\t")) : ln; }).join("\n"));
  }
}
if (recoded.length) console.log(recoded.map(r => `${r.old} -> ${r.code} (${r.t.name})`).join("\n"));
console.log(rules.length ? rules.map(r => `${r.old} -> ${r.name}`).join("\n") : "no renamed clubs");
console.log(changed.length ? `${check ? "would change" : "changed"} ${changed.length} files:\n  ${changed.join("\n  ")}` : "archive already up to date");
if (check && changed.length) process.exit(1);
