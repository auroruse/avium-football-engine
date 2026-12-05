// FORM AND LONG INJURIES, FOR A PLAYER'S VALUE (src/data/value.js; Moukden and Kirin, 28 November 2026: "for value, we
// need to make it based off recent performances as well as the current formula. Players injured for extended periods
// should be cheaper too"). Writes src/data/form.json, which the app and the registry server both read:
//   { now: the calendar unit the archive has reached (src/data/longout.js),
//     players: { id: { f: how far his recent match ratings ran above or below a man of his rating, in standard deviations
//                         and drawn toward nought on few minutes, out: the share of a year he is still out injured } } }
//
// Form: in every filed season's rating board, each man's average against what his rating should give in that
// competition (a line fitted through its men with 360 minutes or more, keepers apart), the newest year counted whole and
// the year before it at half. Injury: every long injury on file, measured from where the archive has got to.
//   node test/form.mjs           write it and print the biggest movers
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { LONG_SLOTS, LONG_YEAR, longPlaceOfFile, longSpan, parseLongBlock } from "../src/data/longout.js";
import { nameKey } from "../src/data/value.js";
import { mirrorDir } from "../scripts/pstats.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const players = JSON.parse(readFileSync(join(ROOT, "src/data/players.json"), "utf8")), teams = JSON.parse(readFileSync(join(ROOT, "src/data/teams.json"), "utf8"));
// The injury table's long rows, read out of the engine's own (src/engine/config.ts ME_INJURY).
const cfg = readFileSync(join(ROOT, "src/engine/config.ts"), "utf8"), INJ = new Map();
for (const m of cfg.matchAll(/\{\s*id:\s*"([^"]+)"[^\n]*?long:\s*"(comp|year)"(?:,\s*out:\s*\[(\d+),\s*(\d+)\])?/g)) INJ.set(m[1], { id: m[1], long: m[2], ...(m[3] ? { out: [+m[3], +m[4]] } : null) });
const clubCode = new Map(); for (const t of teams) if (t.file !== "AVIUM" && t.file !== "ARTERRA") for (const v of t.squad || []) { const id = typeof v === "string" ? v : v?.id; if (id) clubCode.set(id, t.code); }
const byKey = new Map(); for (const p of players) (byKey.get(nameKey(p.name)) || byKey.set(nameKey(p.name), []).get(nameKey(p.name))).push(p);
const idOf = (name, team) => { const l = byKey.get(nameKey(name)) || []; if (l.length === 1) return l[0].id; const hit = l.filter(p => clubCode.get(p.id) === team); return hit.length === 1 ? hit[0].id : null; };
const ovr = new Map(players.map(p => [p.id, +p.ovr]));

const dir = mirrorDir(), seasons = [];
for (const comp of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name))
  for (const f of readdirSync(join(dir, comp)).filter(x => /^\d{4}\.tsv$/.test(x))) {
    const place = longPlaceOfFile(comp, f.slice(0, 4)); if (place) seasons.push({ comp, place, text: readFileSync(join(dir, comp, f), "utf8") });
  }
const end = (pl) => pl.c * LONG_YEAR + LONG_SLOTS.slice(0, pl.slot + 1).reduce((a, x) => a + x.w, 0);
const now = Math.max(0, ...seasons.map(s => end(s.place))), newest = Math.max(...seasons.map(s => s.place.c));

// A season's rating board: { name, gk, team, min, v }.
const board = (text) => { const rows = text.replace(/\r\n/g, "\n").split("\n").filter(l => l.trim()).map(l => l.split("\t")), h = rows[0] || [];
  const i = h.findIndex((c, j) => c === "PLAYER" && h[j + 6] === "RTG"); if (i < 0) return [];
  return rows.slice(1).filter(r => r[i] && Number.isFinite(+r[i + 6]) && +r[i + 5] > 0).map(r => ({ name: r[i], gk: r[i + 1] === "GK", team: r[i + 2], min: +r[i + 5], v: +r[i + 6] })); };
const fit = (xs) => { const n = xs.length, mx = xs.reduce((a, p) => a + p.o, 0) / n, my = xs.reduce((a, p) => a + p.v, 0) / n;
  const sxx = xs.reduce((a, p) => a + (p.o - mx) ** 2, 0), b = sxx ? xs.reduce((a, p) => a + (p.o - mx) * (p.v - my), 0) / sxx : 0;
  const sd = Math.sqrt(xs.reduce((a, p) => a + (p.v - my - b * (p.o - mx)) ** 2, 0) / Math.max(1, n - 2)) || 0.3;
  return (o) => ({ pred: my + b * (o - mx), sd }); };

const acc = new Map();
for (const s of seasons) {
  const w = s.place.c >= newest ? 1 : s.place.c === newest - 1 ? 0.5 : 0; if (!w) continue;
  const men = board(s.text).map(e => ({ ...e, id: idOf(e.name, e.team) })).filter(e => e.id && ovr.has(e.id)).map(e => ({ ...e, o: ovr.get(e.id) }));
  for (const gk of [true, false]) {
    const group = men.filter(e => e.gk === gk), base = group.filter(e => e.min >= 360);
    if (base.length < 8) continue;
    const line = fit(base);
    for (const e of group) { if (e.min < 180) continue; const { pred, sd } = line(e.o), z = Math.max(-3, Math.min(3, (e.v - pred) / sd));
      const a = acc.get(e.id) || { zm: 0, m: 0 }; a.zm += w * e.min * z; a.m += w * e.min; acc.set(e.id, a); }
  }
}
const out = {};
for (const [id, a] of acc) { const f = Math.round((a.zm / a.m) * (a.m / (a.m + 700)) * 100) / 100; if (Math.abs(f) >= 0.05) out[id] = { f }; }
// Long injuries: the latest return on file for each man.
const back = new Map();
for (const s of seasons) for (const r of parseLongBlock(s.text)) {
  const sev = INJ.get(r.sev), span = longSpan(sev, s.place, r.at, r.id || r.name + "|" + r.team), id = r.id || idOf(r.name, r.team);
  if (span && id && span.to > (back.get(id) || 0)) back.set(id, span.to);
}
for (const [id, to] of back) { const o = Math.round(Math.max(0, to - now) / LONG_YEAR * 100) / 100; if (o > 0) out[id] = { ...(out[id] || {}), out: o }; }
const sorted = Object.fromEntries(Object.keys(out).sort().map(k => [k, out[k]]));
writeFileSync(join(ROOT, "src/data/form.json"), JSON.stringify({ now, players: sorted }, null, 0).replace(/},"/g, '},\n"') + "\n");
const nm = new Map(players.map(p => [p.id, p.name])), list = Object.entries(sorted);
console.log(`form.json: ${list.length} men (form on ${list.filter(([, x]) => x.f).length}, out injured ${list.filter(([, x]) => x.out).length}); archive at unit ${now}`);
for (const [id, x] of list.filter(([, x]) => x.f).sort((a, b) => b[1].f - a[1].f).filter((_, i, a) => i < 5 || i >= a.length - 5)) console.log("  form", x.f.toFixed(2).padStart(6), nm.get(id));
for (const [id, x] of list.filter(([, x]) => x.out).sort((a, b) => b[1].out - a[1].out).slice(0, 8)) console.log("  out ", x.out.toFixed(2).padStart(6), nm.get(id));
