// THE FIX'S REPLAY ON ONE RUNNER (7 December 2026): the three runs one after another, each split the same way (SHARD),
// their lines kept apart by a marker line (#nl1c, #nl1, #nl2) so one output file carries all three.
//   nl1c  NL1 1931/32-1935/36, every goal's replay recorded      nl1  NL1 to 1930/31      nl2  NL2, shootouts left out
import { spawnSync } from "node:child_process";
import { writeSync } from "node:fs";
import { fileURLToPath } from "node:url";
const play = fileURLToPath(new URL("../play.mjs", import.meta.url));
const NEW = "1932,1933,1934,1935,1936", OLD = Array.from({ length: 43 }, (_, i) => 1889 + i).join(",");
const runs = [["nl1c", { NLH_COMP: "nl1", NLH_SIDES: "fix/sides-fix-nl1.json", NLH_YEARS: NEW, NLH_CLIPS: "1" }],
  ["nl1", { NLH_COMP: "nl1", NLH_SIDES: "fix/sides-fix-nl1.json", NLH_YEARS: OLD }],
  ["nl2", { NLH_COMP: "nl2", NLH_SIDES: "fix/sides-fix-nl2.json", NLH_PENS: "skip" }]];
for (const [tag, env] of runs) {
  writeSync(1, `#${tag}\n`);
  const e = { ...process.env, ...env }; if (!env.NLH_CLIPS) delete e.NLH_CLIPS;
  const r = spawnSync(process.execPath, [play], { env: e, stdio: ["ignore", "inherit", "inherit"] });
  if (r.status) { writeSync(2, `${tag}: exit ${r.status}\n`); process.exit(r.status); }
}
