// TRAITS FOLLOW THE RATING after a scripted change (a rebalance's apply), the way the editor does it in a draft
// (src/data/draft.js draftWith, src/data/badges.js retrait; user, 4 December 2026).
//
//   node test/retrait.mjs <commit> [--dry]
//
// Every man whose rating differs from <commit>'s and whose traits do not (nobody picked new ones by hand) has his traits
// worked again from what he carried at <commit>. Then: node test/records.mjs export && node test/records.mjs check.
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { retrait, traitsProblem } from "../src/data/badges.js";
import { dumpRecords } from "../src/data/draft.js";

const [commit, dry] = [process.argv[2], process.argv.includes("--dry")];
if (!commit) { console.error("usage: node test/retrait.mjs <commit> [--dry]"); process.exit(1); }
const was = new Map(JSON.parse(execFileSync("git", ["show", `${commit}:src/data/players.json`], { encoding: "utf8", maxBuffer: 1 << 28 })).map(p => [p.id, p]));
const P = JSON.parse(readFileSync("src/data/players.json", "utf8"));
let n = 0;
for (const p of P) {
  const w = was.get(p.id);
  if (!w || w.ovr === p.ovr || JSON.stringify(w.badges || []) !== JSON.stringify(p.badges || [])) continue;
  const next = retrait(w.badges || [], w.ovr, p.ovr, p.pos, p.id);
  if (JSON.stringify(next) === JSON.stringify(p.badges || [])) continue;
  console.log(`${p.name} ${w.ovr} → ${p.ovr}: ${(p.badges || []).join(", ") || "none"} → ${next.join(", ") || "none"}${traitsProblem(next, p.ovr) ? "  !! " + traitsProblem(next, p.ovr) : ""}`);
  if (next.length) p.badges = next; else delete p.badges;
  n++;
}
console.log(`${n} men's traits moved with their rating`);
if (!dry && n) writeFileSync("src/data/players.json", dumpRecords(P));
