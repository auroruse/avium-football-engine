// THE SEASON FILE READS THE SAME AS THE PAIR IT REPLACED (src/data/seasonfile.js). Every season on file, both worlds:
// the .md and .tsv beside a .json read through the app's own parsers (sliced out of App.tsx) must give exactly what the
// .json gives back, and the .tsv must come back byte for byte. Run before and after converting.
//   node test/seasonfile-check.mjs            check every .json against any .md/.tsv still beside it
//   node test/seasonfile-check.mjs convert    write a .json for every season that has none, then check
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fromPair, seasonMd, seasonTsv, normMd } from "../src/data/seasonfile.js";
import { parseLongBlock } from "../src/data/longout.js";
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const SRC = fs.readFileSync(path.join(ROOT, "src/App.tsx"), "utf8");
const fn = (name) => { const i = SRC.indexOf("function " + name + "("); let d = 0, j = i, seen = false;
  for (; j < SRC.length; j++) { if (SRC[j] === "{") { d++; seen = true; } else if (SRC[j] === "}") { d--; if (seen && d === 0) { j++; break; } } }
  return SRC.slice(i, j); };
const R = new Function(fn("parseSeasonReport") + fn("parseTournTabs") + fn("parseStatBoards") + fn("clubNamesIn") +
  "return { parseSeasonReport, parseTournTabs, parseStatBoards, clubNamesIn };")();
const SEASON = /^(?:\d{2}-\d{2}|\d{4})$/;
const convert = process.argv[2] === "convert";
let n = 0, bad = 0, before = 0, after = 0;
// A table's separator row is written in one form (|---|---|) whatever width it had: nothing reads its dashes.
const SEPROW = /^\s*\|?(\s*:?-+:?\s*\|)+\s*:?-*:?\s*$/;
const canon = (k, v) => (typeof v === "string" ? v.split("\n").map(l => (SEPROW.test(l) && l.includes("-") ? "SEP" : l)).join("\n") : v);
const same = (a, b) => JSON.stringify(a, canon) === JSON.stringify(b, canon);
const fail = (id, what, x) => { bad++; console.log(`FAIL ${id}: ${what}${x ? "  " + String(x).slice(0, 160) : ""}`); };
for (const world of ["avium", "arterra"]) {
  const dir = path.join(ROOT, "public", world, "pstats");
  if (!fs.existsSync(dir)) continue;
  for (const comp of fs.readdirSync(dir)) {
    const cd = path.join(dir, comp); if (!fs.statSync(cd).isDirectory()) continue;
    const bases = new Set(fs.readdirSync(cd).map(f => f.replace(/\.(md|tsv|json)$/i, "")).filter(b => SEASON.test(b)));
    for (const b of bases) {
      const id = `${world}/${comp}/${b}`, p = (e) => path.join(cd, b + e), has = (e) => fs.existsSync(p(e));
      const md = has(".md") ? fs.readFileSync(p(".md"), "utf8") : null, tsv = has(".tsv") ? fs.readFileSync(p(".tsv"), "utf8") : null;
      if (convert && !has(".json")) fs.writeFileSync(p(".json"), JSON.stringify(fromPair(md, tsv)) + "\n");
      if (!has(".json")) { if (md != null || tsv != null) fail(id, "no .json"); continue; }
      const doc = JSON.parse(fs.readFileSync(p(".json"), "utf8")); n++;
      before += (md?.length || 0) + (tsv?.length || 0); after += fs.statSync(p(".json")).size;
      if (md != null) {
        const m2 = seasonMd(doc);
        if (m2 == null) { fail(id, "report missing"); continue; }
        // A tab's body is markdown the page renders, so its tables are compared as tables, not as spacing.
        if (!same(R.parseTournTabs(md), R.parseTournTabs(m2))) fail(id, "parseTournTabs differs");
        if (!same(R.parseSeasonReport(md), R.parseSeasonReport(m2))) fail(id, "parseSeasonReport differs");
        if (!same([...R.clubNamesIn(md)], [...R.clubNamesIn(m2)])) fail(id, "clubNamesIn differs");
      }
      if (tsv != null) {
        const t2 = seasonTsv(doc);
        if (t2 !== tsv.replace(/\r\n?/g, "\n").replace(/\n+$/, "") + "\n") fail(id, "tsv not byte-identical");
        if (!same(R.parseStatBoards(tsv), R.parseStatBoards(t2)) || !same(parseLongBlock(tsv), parseLongBlock(t2))) fail(id, "boards differ");
      }
    }
  }
}
console.log(`${n} seasons, ${bad} failures; ${(before / 1e6).toFixed(2)} MB as .md/.tsv, ${(after / 1e6).toFixed(2)} MB as .json`);
process.exit(bad ? 1 : 0);
