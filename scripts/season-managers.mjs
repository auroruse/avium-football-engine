// A season file names each side's manager as a name is written out ("Lars Löfgren"), never as the records spell it
// ("Lars LÖFGREN"). Puts right any file that carries the records' spelling: the surname his record gives where it keeps
// one, else the capitals read back (src/data/schema.js surnameFromCaps).
//   node scripts/season-managers.mjs [--dry]
import { readFileSync, writeFileSync, readdirSync, renameSync, statSync } from "node:fs";
import { allCaps, surnameFromCaps } from "../src/data/schema.js";
const DRY = process.argv.includes("--dry"), PS = "public/avium/pstats";
const rec = new Map(JSON.parse(readFileSync("src/data/managers.json", "utf8")).map(m => [m.name, m]));
const caps = (w) => allCaps(w) && w.replace(/[^\p{L}]/gu, "").length > 1;
const fix = (nm) => { const w = nm.trim().split(/\s+/), i = w.findIndex(caps); if (i < 1) return nm;
  const given = w.slice(0, i).join(" "), tail = w.slice(i).join(" "), r = rec.get(nm);
  return given + " " + (r?.surname || surnameFromCaps(tail)); };
let files = 0, n = 0; const seen = new Map();
for (const comp of readdirSync(PS)) { if (!statSync(`${PS}/${comp}`).isDirectory()) continue;
  for (const f of readdirSync(`${PS}/${comp}`).filter(f => /^\d{4}\.json$/.test(f))) { const p = `${PS}/${comp}/${f}`, d = JSON.parse(readFileSync(p, "utf8")); let hit = 0;
    for (const s of d.sides || []) { if (typeof s.manager !== "string") continue; const v = fix(s.manager); if (v !== s.manager) { seen.set(s.manager, v); s.manager = v; hit++; } }
    if (hit) { files++; n += hit; if (!DRY) { writeFileSync(p + ".tmp", JSON.stringify(d)); renameSync(p + ".tmp", p); } } } }
console.log(`${files} files, ${n} sides' managers written out, ${seen.size} names${DRY ? " (dry run)" : ""}`);
console.log([...seen].filter(([a, b]) => /['’\-]| (VAN|DE|DI|DA|VON|MC|O)/.test(a)).slice(0, 12).map(([a, b]) => `${a} -> ${b}`).join("; "));
