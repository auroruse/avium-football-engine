// THE ARCHIVE BY RECORD (user, 6 December 2026: "Link the archive by record id"). A season file's stat boards and the
// changelog name a man as text; this writes each file's name-to-record map (`ids`) and the changelog's RID column, so the
// app can name every filed line by the record it belongs to. A file's own squads and match rows give their men's ids
// outright; any other name is matched to a player record by name, only where his birth year lets him have played that
// season (14 to 46), and only where one record fits.
//   node test/archive-ids.mjs [--dry]
import fs from "node:fs"; import path from "node:path";
import { seasonTsv, unpackResult } from "../src/data/seasonfile.js";
import { titleCaseWord } from "../src/data/schema.js";
const dry = process.argv.includes("--dry");
const fold = (s) => String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").toLowerCase().trim();
// The name the app shows a record by (App.tsx plainName): a word in capitals put the usual way.
const plain = (n) => n.trim().split(/\s+/).map(w => /\p{L}/u.test(w) && w === w.toUpperCase() && w !== w.toLowerCase() ? titleCaseWord(w) : w).join(" ");
const PL = JSON.parse(fs.readFileSync("src/data/players.json", "utf8"));
const byName = new Map(), byNick = new Map();
for (const r of PL) { const k = fold(plain(r.name)); byName.set(k, [...(byName.get(k) || []), r]); if (r.nick) byNick.set(fold(r.nick), [...(byNick.get(fold(r.nick)) || []), r]); }
const fits = (r, y) => !r.born || !y || (y - +r.born.slice(0, 4) >= 14 && y - +r.born.slice(0, 4) <= 46);
// Names the records have since changed, read off their git history (--alias <file>: { "old name": "p0000" }).
const ai = process.argv.indexOf("--alias"), ALIAS = ai > 0 ? JSON.parse(fs.readFileSync(process.argv[ai + 1], "utf8")) : {};
const resolve = (name, y) => { for (const m of [byName, byNick]) { const c = (m.get(fold(name)) || []).filter(r => fits(r, y)); if (c.length === 1) return c[0].id; if (c.length > 1) return null; } return ALIAS[name] || null; };
const yearOf = (f) => { const b = path.basename(f, ".json"); return /^\d{4}$/.test(b) ? +b : /^\d{2}-\d{2}$/.test(b) ? 1900 + +b.slice(3) : null; };
const files = [];
const walk = (d) => { if (!fs.existsSync(d)) return; for (const f of fs.readdirSync(d)) { const p = path.join(d, f); if (fs.statSync(p).isDirectory()) walk(p); else if (/^(\d{4}|\d{2}-\d{2})\.json$/.test(f)) files.push(p); } };
walk("public/avium/pstats"); walk("public/arterra/pstats");
const perYear = new Map(); let tot = 0, own = 0, byRec = 0, miss = 0; const missed = [];
for (const f of files) {
  const raw = fs.readFileSync(f, "utf8"), d = JSON.parse(raw); if (!d.stats) continue;
  const y = yearOf(f), known = {};
  for (const s of d.sides || []) for (const [rid, nm] of s.squad || []) if (rid && nm) known[nm] = rid;
  for (const m of d.matches || []) { const r = unpackResult(m.r); for (const sd of ["home", "away"]) for (const p of r?.playerData?.[sd] || []) if (p.rid && p.fullName) known[p.fullName] = p.rid; }
  const rows = seasonTsv(d).split("\n").map(l => l.split("\t")), head = rows[0], cols = head.flatMap((h, i) => h === "PLAYER" || h === "INJURED" ? [i] : []);
  const names = new Set(rows.slice(1).flatMap(r => cols.map(i => r[i]).filter(Boolean)));
  const ids = {};
  for (const n of names) { tot++; const rid = known[n] || resolve(n, y); if (known[n]) own++; else if (rid) byRec++; else { miss++; missed.push(`${f.replace("public/", "")}: ${n}`); }
    if (rid) { ids[n] = rid; const py = perYear.get(y) || new Map(); py.set(n, py.has(n) && py.get(n) !== rid ? false : rid); perYear.set(y, py); } }
  d.ids = ids;
  if (!dry) fs.writeFileSync(f, JSON.stringify(d) + (raw.endsWith("\n") ? "\n" : ""));
}
console.log(`boards: ${tot} names, ${own} from the file's own squads, ${byRec} matched to a record, ${miss} unmatched`);
// The changelog: a RID column, from that season's files, else by name the same way.
const CL = "public/avium/pstats/changelog.tsv", L = fs.readFileSync(CL, "utf8").split("\n");
let cr = 0, cm = 0; const cmiss = new Set();
const out = L.map((l, i) => { if (!l) return l; const c = l.split("\t");
  if (i === 0) { while (c.length < 8) c.push(c.length === 7 ? "BATCH" : ""); return [...c.slice(0, 8), "RID"].join("\t"); }
  const y = +c[0], rid = perYear.get(y)?.get(c[2]) || resolve(c[2], y) || "";
  if (rid) cr++; else { cm++; cmiss.add(c[2]); }
  while (c.length < 8) c.push(""); return [...c.slice(0, 8), rid].join("\t"); });
console.log(`changelog: ${cr} rows linked, ${cm} not (${cmiss.size} names)`);
if (!dry) fs.writeFileSync(CL, out.join("\n"));
fs.writeFileSync("/private/tmp/claude-505/-Users-zli-Documents-NICHIRIN/6e5e2e2f-dc48-4563-81a2-ac5eaa27d648/scratchpad/unmatched.txt", missed.join("\n") + "\n--- changelog\n" + [...cmiss].join("\n"));
