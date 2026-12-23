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
//
// A RENAMED PLAYER IS RENAMED IN THE ARCHIVE TOO (user, 7 December 2026, after 33 retired World Cup men renamed in the
// Registry kept their old names in 29 Cup files: "Yeah sure"). A season file names a man beside his record id (its squads,
// its ids map); where that name is no longer the record's, his full name and his short name ("M. Rousset") become the
// record's wherever the file has them, and his rating changelog rows follow. A file is left alone, and named, where the
// rename could touch another man: someone else in it under the old name, or a man of his own side with the new short name.
import { readFileSync, readdirSync, writeFileSync, existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { givenOf, surnameOf } from "../src/data/schema.js";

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
  for (const cl of [join(dir, "changelog.tsv"), join(dir, "changelog-old.tsv")]) if (existsSync(cl)) {
    const lgs = new Set([r.t.group, ...comps].filter(Boolean).map(x => String(x).toLowerCase())), t = readFileSync(cl, "utf8"), lines = t.split("\n"), h = lines[0].split("\t");
    const ti = h.indexOf("TEAM"), ci = h.indexOf("COMPETITION");
    if (ti >= 0 && ci >= 0) put(cl, t, lines.map((ln, i) => { if (!i) return ln; const c = ln.split("\t");
      return c[ti] === r.old && lgs.has(String(c[ci]).toLowerCase()) ? (c[ti] = r.code, c.join("\t")) : ln; }).join("\n"));
  }
}
// THE PLAYERS: every season file's names against the records, by id.
const nfc = (v) => String(v ?? "").normalize("NFC");
const players = JSON.parse(readFileSync(join(ROOT, "src/data/players.json"), "utf8"));
const pName = new Map(players.map(r => { const g = nfc(givenOf(r) || ""), sn = nfc(surnameOf(r) || "");
  return [r.id, { full: g ? g + " " + sn : sn, short: g ? [...g][0] + ". " + sn : sn, nick: r.nick ? nfc(r.nick) : null }]; }));
const nameRe = (old) => new RegExp(`(?<![\\p{L}\\p{N}])${esc(old)}(?![\\p{L}\\p{N}])`, "gu");
// (a new name that holds the old one, "Red Barlow" for "Barlow", is stepped over the way a club's is above)
const swapOne = (o, re, to, old) => (to.includes(old) ? o.split(to).map(part => part.replace(re, to)).join(to) : o.replace(re, to));
const swapNames = (v, rs, keys) => (typeof v === "string" ? rs.reduce((o, [re, to, old]) => (o.includes(old) ? swapOne(o, re, to, old) : o), v)
  : Array.isArray(v) ? v.map(x => swapNames(x, rs)) : v && typeof v === "object"
    ? Object.fromEntries(Object.entries(v).map(([k, x]) => [keys ? swapNames(k, rs) : k, swapNames(x, rs, k === "ids")])) : v);
const rowsOf = (pd) => (Array.isArray(pd) ? pd : pd && Array.isArray(pd.k) && Array.isArray(pd.v) ? pd.v.map(v => Object.fromEntries(pd.k.map((k, i) => [k, v[i]]))) : []);
const renamedMen = new Map(), leftAlone = [];
for (const world of ["avium", "arterra"]) {
  const dir = join(ROOT, "public", world, "pstats");
  if (!existsSync(dir)) continue;
  for (const comp of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name))
    for (const f of readdirSync(join(dir, comp)).filter(x => /^\d{4}\.json$/.test(x))) {
      const p = join(dir, comp, f), t = readFileSync(p, "utf8"), d = JSON.parse(t);
      // each man the file names beside his id, and the side he is in (null: named in the ids map alone)
      const named = [];
      for (const s of d.sides || []) for (const x of s.squad || []) if (x && x[0] && x[1]) named.push([x[0], nfc(x[1]), s.name]);
      for (const [nm, id] of Object.entries(d.ids || {})) if (id && !named.some(n => n[0] === id && n[1] === nfc(nm))) named.push([id, nfc(nm), null]);
      // a man the file names by his nickname ("Quico") is named right; a one-word name that is not the record's is an old
      // nickname and is left for a person to settle
      const todo = named.filter(([id, nm]) => pName.has(id) && nm !== pName.get(id).full && nm !== pName.get(id).nick && nm.includes(" "));
      if (!todo.length) continue;
      const fulls = new Map(), shorts = new Map(), sideShort = new Map(), add = (m, k, id) => (m.get(k) || m.set(k, new Set()).get(k)).add(id);
      for (const [id, nm] of named) add(fulls, nm, id);
      for (const m of d.matches || []) for (const [sd, pd] of Object.entries(m.r?.playerData || {})) for (const r of rowsOf(pd)) if (r.rid && r.name) {
        add(shorts, nfc(r.name), r.rid); add(sideShort, (sd === "home" ? m.h : m.a) + "|" + nfc(r.name), r.rid); }
      const rs = []; let clash = null;
      for (const [id, old, side] of todo) {
        const to = pName.get(id), os = [...shorts].find(([, ids]) => ids.has(id))?.[0] || null, others = (set) => [...(set || [])].some(v => v !== id);
        // his short name follows only where it was made off his name the plain way ("M. Rousset"); a nickname stays
        const plain = os && (os === old || (/^\p{L}\. /u.test(os) && old.endsWith(" " + os.slice(3))));
        if (others(fulls.get(old)) || (plain && others(shorts.get(os)))) { clash = `${old}: another man in the file has the old name`; break; }
        if (others(fulls.get(to.full)) || (plain && side && others(sideShort.get(side + "|" + to.short)))) { clash = `${old}: ${to.full} is taken in the file`; break; }
        rs.push([nameRe(old), to.full, old]); if (plain && os !== old && os !== to.short) rs.push([nameRe(os), to.short, os]);
        renamedMen.set(id, `${old} -> ${to.full}`);
      }
      if (clash) { leftAlone.push(`${p.slice(ROOT.length)} (${clash})`); continue; }
      put(p, t, JSON.stringify(swapNames(d, rs)));
    }
  for (const cl of [join(dir, "changelog.tsv"), join(dir, "changelog-old.tsv")]) if (existsSync(cl)) {
    const t = readFileSync(cl, "utf8"), lines = t.split("\n"), h = lines[0].split("\t"), pi = h.indexOf("PLAYER"), ri = h.indexOf("RID");
    if (pi >= 0 && ri >= 0) put(cl, t, lines.map((ln, i) => { if (!i) return ln; const c = ln.split("\t"), to = pName.get(c[ri]);
      return to && c[pi] && nfc(c[pi]) !== to.full ? (c[pi] = to.full, c.join("\t")) : ln; }).join("\n"));
  }
}
if (renamedMen.size) console.log(`players renamed in the archive: ${renamedMen.size}\n  ${[...renamedMen.values()].join("\n  ")}`);
if (leftAlone.length) console.log(`left alone, a rename there could touch another man:\n  ${leftAlone.join("\n  ")}`);
if (recoded.length) console.log(recoded.map(r => `${r.old} -> ${r.code} (${r.t.name})`).join("\n"));
console.log(rules.length ? rules.map(r => `${r.old} -> ${r.name}`).join("\n") : "no renamed clubs");
console.log(changed.length ? `${check ? "would change" : "changed"} ${changed.length} files:\n  ${changed.join("\n  ")}` : "archive already up to date");
if (check && changed.length) process.exit(1);
