// Rating changes over the 1900-1931 World Cups, as changelog rows: a man's rating at one Cup to his rating at his next.
import fs from "fs";
const P = "public/avium/pstats/", dry = process.argv.includes("--dry");
const IDS = new Set(Object.values(JSON.parse(fs.readFileSync("test/wchist/ids.json", "utf8"))));
const PL = new Map(JSON.parse(fs.readFileSync("src/data/players.json", "utf8")).map(r => [r.id, r]));
const fold = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const text = fs.readFileSync(P + "changelog.tsv", "utf8"), lines = text.replace(/\n$/, "").split("\n");
const head = lines[0], rows = lines.slice(1).map(l => l.split("\t"));
assert(!rows.some(r => +r[0] < 1932), "pre-1932 rows already there");
function assert(c, m) { if (!c) throw new Error(m); }
const firstOld = new Map(); for (const r of rows) if (!firstOld.has(fold(r[2]))) firstOld.set(fold(r[2]), +r[5]);
const seq = new Map();
const years = fs.readdirSync(P + "wc").filter(f => /^(19[0-2]\d|193[01])\.json$/.test(f)).map(f => +f.slice(0, 4)).sort((a, b) => a - b);
for (const y of years) {
  const d = JSON.parse(fs.readFileSync(`${P}wc/${y}.json`, "utf8"));
  for (const s of d.sides) for (const [id, name, pos, ovr] of s.squad) {
    if (!/^p\d+$/.test(String(id)) || ovr == null) continue;
    (seq.get(id) || seq.set(id, []).get(id)).push({ y, code: s.code, name, pos, ovr });
  }
}
const out = []; let real = 0, realLinked = 0, noRec = 0;
for (const [id, a] of seq) {
  if (!PL.has(id)) { noRec++; continue; }
  for (let i = 0; i + 1 < a.length; i++) if (a[i].ovr !== a[i + 1].ovr) out.push([a[i].y, "World Cup", a[i].name, a[i].code, a[i].pos, a[i].ovr, a[i + 1].ovr]);
  if (!IDS.has(id)) {   // a man still on the books: his last Cup runs on to the rating he started 1932 with
    real++; const L = a.at(-1), to = firstOld.get(fold(L.name)) ?? PL.get(id).ovr;
    if (firstOld.has(fold(L.name))) realLinked++;
    if (L.ovr !== to) out.push([L.y, "World Cup", L.name, L.code, L.pos, L.ovr, to]);
  }
}
out.sort((p, q) => p[0] - q[0] || p[3].localeCompare(q[3]) || p[2].localeCompare(q[2]));
console.log({ men: seq.size, rows: out.length, real, realLinked, noRec, byYear: Object.fromEntries(years.map(y => [y, out.filter(r => r[0] === y).length])) });
console.log(out.slice(0, 4).map(r => r.join(" ")));
if (!dry) { fs.writeFileSync(P + "changelog.tsv.tmp", [head, ...out.map(r => r.join("\t")), ...lines.slice(1)].join("\n") + "\n"); fs.renameSync(P + "changelog.tsv.tmp", P + "changelog.tsv"); console.log("written"); }
