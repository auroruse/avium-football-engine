// Merge nt-shard output: node test/nt-merge.mjs <dir with lab-*.jsonl> [current style/form] [top=16]
import { readFileSync, readdirSync } from "node:fs";
const [dir, cur, top] = process.argv.slice(2);
const cells = {};
for (const f of readdirSync(dir).filter(f => /^lab-\d+\.jsonl$/.test(f)))
  for (const l of readFileSync(`${dir}/${f}`, "utf8").split("\n").filter(Boolean)) {
    const r = JSON.parse(l), k = `${r.style}/${r.formation}`, c = cells[k] ??= { k, n: 0, pts: 0, w: 0, d: 0, xf: 0, xa: 0, gf: 0, ga: 0 };
    for (const x of ["n", "pts", "w", "d", "xf", "xa", "gf", "ga"]) c[x] += r[x];
    if (r.e) { c.e ??= { n: 0, pts: 0, xf: 0, xa: 0 }; for (const x of ["n", "pts", "xf", "xa"]) c.e[x] += r.e[x]; }
  }
const sd = (c) => Math.sqrt(Math.max(0, 9 * c.w / c.n + c.d / c.n - (c.pts / c.n) ** 2) / c.n);
const rows = Object.values(cells).map(c => ({ ...c, ppm: c.pts / c.n, xgd: (c.xf - c.xa) / c.n, sd: sd(c) })).sort((a, b) => b.ppm - a.ppm);
rows.forEach((c, i) => console.log(`${String(i + 1).padStart(3)} ${c.k.padEnd(28)} n=${c.n} ppm ${c.ppm.toFixed(3)} +-${c.sd.toFixed(3)} xgd ${c.xgd.toFixed(2)}${c.e ? ` | league ${((c.pts - c.e.pts) / (c.n - c.e.n)).toFixed(2)} xgd ${(((c.xf - c.e.xf) - (c.xa - c.e.xa)) / (c.n - c.e.n)).toFixed(2)} | elite ${(c.e.pts / c.e.n).toFixed(2)} xgd ${((c.e.xf - c.e.xa) / c.e.n).toFixed(2)}` : ""}${c.k === cur ? "  <- current" : ""}`));
if (top) console.log(JSON.stringify(rows.slice(0, +top).map(c => c.k).concat(cur && !rows.slice(0, +top).some(c => c.k === cur) ? [cur] : [])));
