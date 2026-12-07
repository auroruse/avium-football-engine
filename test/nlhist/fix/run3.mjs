// THE THIRD REPLAY OF THE FIX ON ONE RUNNER (7 December 2026): the club seasons of fixlist3.json (men on record at the
// changelog's figure). #nl1c NL1 with every goal's replay, #nl2 NL2 with shootouts left out.
import { spawnSync } from "node:child_process";
import { writeSync } from "node:fs";
import { fileURLToPath } from "node:url";
const play = fileURLToPath(new URL("../play.mjs", import.meta.url));
const runs = [["nl1c", { NLH_COMP: "nl1", NLH_SIDES: "fix/sides-fix3-nl1.json", NLH_CLIPS: "1" }],
  ["nl2", { NLH_COMP: "nl2", NLH_SIDES: "fix/sides-fix3-nl2.json", NLH_PENS: "skip" }]];
for (const [tag, env] of runs) {
  writeSync(1, `#${tag}\n`);
  const e = { ...process.env, ...env }; if (!env.NLH_CLIPS) delete e.NLH_CLIPS;
  const r = spawnSync(process.execPath, [play], { env: e, stdio: ["ignore", "inherit", "inherit"] });
  if (r.status) { writeSync(2, `${tag}: exit ${r.status}\n`); process.exit(r.status); }
}
