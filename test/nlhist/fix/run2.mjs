// THE SECOND REPLAY OF THE FIX ON ONE RUNNER (7 December 2026): NL1 only, the club seasons of fixlist2.json. Two runs, each
// split the same way (SHARD), kept apart by a marker line: #nl1c 1931/32 and 1932/33 with every goal's replay, #nl1 the rest.
import { spawnSync } from "node:child_process";
import { writeSync } from "node:fs";
import { fileURLToPath } from "node:url";
const play = fileURLToPath(new URL("../play.mjs", import.meta.url));
const OLD = Array.from({ length: 43 }, (_, i) => 1889 + i).join(",");
const runs = [["nl1c", { NLH_COMP: "nl1", NLH_SIDES: "fix/sides-fix2-nl1.json", NLH_YEARS: "1932,1933", NLH_CLIPS: "1" }],
  ["nl1", { NLH_COMP: "nl1", NLH_SIDES: "fix/sides-fix2-nl1.json", NLH_YEARS: OLD }]];
for (const [tag, env] of runs) {
  writeSync(1, `#${tag}\n`);
  const e = { ...process.env, ...env }; if (!env.NLH_CLIPS) delete e.NLH_CLIPS;
  const r = spawnSync(process.execPath, [play], { env: e, stdio: ["ignore", "inherit", "inherit"] });
  if (r.status) { writeSync(2, `${tag}: exit ${r.status}\n`); process.exit(r.status); }
}
