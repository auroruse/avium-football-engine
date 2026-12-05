// A RENAMED CLUB IS RENAMED IN THE ARCHIVE TOO (user, 5 December 2026: "Just make renaming clubs rename its name in records
// as well???"). A rename keeps the old name in the club's `formerly` (src/data/draft.js); this writes the club's name now
// over every old one in the season files, the winners and hall of fame lists, and the coefficients. The trades and the
// books keep the name a deal or a line was made under: they are dated logs, keyed on the club's id.
//
//   node scripts/renames.mjs          rewrite, and say what changed
//   node scripts/renames.mjs check    say what would change, exit 1 if anything would
//
// An old name another club now bears is left alone. Run by .github/workflows/renames.yml whenever the records change.
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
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
console.log(rules.length ? rules.map(r => `${r.old} -> ${r.name}`).join("\n") : "no renamed clubs");
console.log(changed.length ? `${check ? "would change" : "changed"} ${changed.length} files:\n  ${changed.join("\n  ")}` : "archive already up to date");
if (check && changed.length) process.exit(1);
