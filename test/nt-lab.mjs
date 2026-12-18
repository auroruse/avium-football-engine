// CLOUD SHARD OF ONE SIDE'S TACTICS SEARCH (lab.yml LAB_TEST=nt-lab.mjs; SHARD=i/N). Builds the jobs of a stage and hands
// them to nt-app.mjs (the app-way harness, managers on), which takes its share and prints one JSON line a job.
//   NT_CODE=MNS NT_LEAGUE="All-Nichirin Collegiate Championship" NT_K0=0 NT_N=30 [NT_CELLS='["style/form",...]']
// Without NT_CELLS the whole 13 styles x 16 shapes grid is played (Park The Bus left out). Merge with test/nt-merge.mjs.
import { spawnSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { tmpdir, availableParallelism } from "node:os";
const STYLES = ["gegenpress", "verticaltiki", "lanuestra", "wingplay", "secondball", "routeone", "balanced", "tikitaka",
  "possession", "cholismo", "counterattack", "zonamista", "catenaccio"];
const FORMS = ["3-4-1-2", "3-4-2-1", "3-4-3", "3-5-2", "4-1-2-1-2", "4-1-4-1", "4-2-2-2", "4-2-3-1", "4-2-4", "4-3-1-2",
  "4-3-2-1", "4-3-3", "4-4-1-1", "4-4-2", "5-3-2", "5-4-1"];
const code = process.env.NT_CODE, league = process.env.NT_LEAGUE, k0 = +(process.env.NT_K0 || 0), n = +process.env.NT_N;
const cells = process.env.NT_CELLS ? JSON.parse(process.env.NT_CELLS) : STYLES.flatMap(s => FORMS.map(f => `${s}/${f}`));
const jobs = [];
for (const c of cells) { const [s, f] = c.split("/"); for (let k = k0; k < k0 + n; k += 10) jobs.push([code, s, f, k, Math.min(10, k0 + n - k), league]); }
const file = `${tmpdir()}/nt-jobs.json`;
writeFileSync(file, JSON.stringify(jobs));
const r = spawnSync("node", [new URL("./nt-app.mjs", import.meta.url).pathname, file, String(availableParallelism())], { stdio: "inherit", env: process.env });
process.exit(r.status ?? 1);
