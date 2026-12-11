// THE BOOKS (src/data/finance.js; DESIGN.md, Finances and fees). Closes a season's books into the ledger and prints them.
//
//   node test/finance.mjs                 every league and the richest and poorest clubs, as the books would close today
//   node test/finance.mjs club SPK TB    those clubs, line by line, with where each is followed
//   node test/finance.mjs close           every league season on file and not yet closed goes into the ledger
//                                         (public/avium/pstats/finance.tsv), the app's copy of the books (src/data/books.json)
//                                         is written, and the loans those seasons end are marked due (src/data/loans.json).
//                                         A workflow runs this on every push (.github/workflows/books.yml).
//   node test/finance.mjs check           the ledger against itself: every row a known line, every club a known one
import { readFileSync, readdirSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { BOOKS_FILE, COSTS, FINANCE_FILE, INCOME, LINE_NAME, LOANS_FILE, balancesOf, booksDetail, booksSet, closeRows, dumpLedger, parseLedger,
  fetchCities, readArchive, seasonBooks } from "../src/data/finance.js";
import { latestWorldCup } from "../src/data/trades.js";
import { seasonMd } from "../src/data/seasonfile.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const json = (p, d) => (existsSync(join(ROOT, p)) ? JSON.parse(readFileSync(join(ROOT, p), "utf8")) : d);
const text = (p) => (existsSync(join(ROOT, p)) ? readFileSync(join(ROOT, p), "utf8") : "");
const M = (v) => (v < 0 ? "-" : "") + "$" + (Math.abs(v) >= 1e9 ? (Math.abs(v) / 1e9).toFixed(2) + "B" : Math.abs(v) >= 1e6 ? (Math.abs(v) / 1e6).toFixed(1) + "M" : Math.round(Math.abs(v) / 1e3) + "K");
const pad = (s, n) => String(s).padEnd(n), lpad = (s, n) => String(s).padStart(n);
const [cmd, ...args] = process.argv.slice(2);

const rec = { players: json("src/data/players.json"), managers: json("src/data/managers.json"), teams: json("src/data/teams.json"), leagues: json("src/data/leagues.json", []) };
const dir = join(ROOT, "public/avium/pstats"), files = [];
for (const comp of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name))
  for (const f of readdirSync(join(dir, comp)).filter(x => /^\d{4}\.json$/.test(x))) { const t = seasonMd(JSON.parse(readFileSync(join(dir, comp, f), "utf8"))); if (t) files.push({ comp, year: +f.slice(0, 4), text: t }); }
// The cities as the Avium Map is deployed now (auroruse.github.io/avium-atlas); no close without them.
// Each club's newest closed season, so a merged league's clubs leave their old league once its last season is closed.
const shut = new Map(); for (const r of parseLedger(text(FINANCE_FILE))) if (INCOME.includes(r.line)) shut.set(r.team, Math.max(shut.get(r.team) || 0, r.season));
const books = seasonBooks(rec, cmd === "check" ? [] : await fetchCities(), readArchive(files), shut);
const std = latestWorldCup(existsSync(join(dir, "wc")) ? readdirSync(join(dir, "wc")) : []);
const sum = (a, f) => a.reduce((x, c) => x + f(c), 0);

if (cmd === "close") {
  const rows = parseLedger(text(FINANCE_FILE)), add = closeRows(books, rows, { std });
  // The app's copy of the books keeps the time it was last different: a run that finds the same books writes nothing,
  // so the workflow that runs this on every archive push has nothing to commit (it used to commit a new stamp each time).
  const putBooks = () => { const now = booksDetail(books), was = json(BOOKS_FILE, null), bare = (o) => JSON.stringify({ ...o, at: null });
    if (was && bare(was) === bare(now)) return false;
    writeFileSync(join(ROOT, BOOKS_FILE), JSON.stringify(now) + "\n"); return true; };
  // Nothing to close still rewrites the app's copy where it reads differently: the model and the leagues as they stand.
  if (!add.length) { console.log(`books: nothing to close; books.json ${putBooks() ? "rewritten" : "unchanged"}`); process.exit(0); }
  const all = [...rows, ...add], closed = new Map();
  for (const r of add) if (r.line === "gate") closed.set(books.clubs.find(c => c.key === r.team).league, r.season);
  writeFileSync(join(ROOT, FINANCE_FILE), dumpLedger(all));
  putBooks();
  // A loan runs until the borrower's league closes a season: those are due back now.
  const loans = json(LOANS_FILE, []), lg = new Map(books.clubs.map(c => [c.key, c.league]));
  const due = loans.map(l => (!l.due && closed.has(lg.get(l.to)) ? { ...l, due: closed.get(lg.get(l.to)) } : l));
  if (JSON.stringify(due) !== JSON.stringify(loans)) writeFileSync(join(ROOT, LOANS_FILE), JSON.stringify(due, null, 1) + "\n");
  const bal = balancesOf(all);
  console.log(`books: closed ${[...closed].map(([l, y]) => `${l} ${y}`).join(", ")}`);
  console.log(`       ${add.length} rows, ${closed.size} leagues; ${[...bal.values()].filter(v => v < 0).length} of ${bal.size} clubs below zero`);
} else if (cmd === "check") {
  const rows = parseLedger(text(FINANCE_FILE)), known = booksSet(rec), bad = [];
  for (const r of rows) { if (!LINE_NAME[r.line]) bad.push(`unknown line ${r.line}`); if (!known.has(r.team)) bad.push(`${r.club} (${r.team}) has no books`);
    if (!Number.isFinite(r.amount) || !r.season) bad.push(`a bad row for ${r.club}`); }
  // A man bought from outside the records (BY "market", 2 December 2026: NPC clubs spending their balances on new men)
  // has nobody on the other side, so his fee is left out of the sum.
  const fees = sum(rows.filter(r => (r.line === "fee" || r.line === "cash") && r.by !== "market"), r => r.amount);
  if (Math.abs(fees) > 0.5) bad.push(`fees and cash do not add up to nothing: ${fees}`);
  console.log(bad.length ? [...new Set(bad)].join("\n") : `ledger: ${rows.length} rows, ${balancesOf(rows).size} clubs, fees and cash net to nothing`);
  process.exit(bad.length ? 1 : 0);
} else if (cmd === "club") {
  for (const code of args) for (const c of books.clubs.filter(x => x.code === code)) {
    console.log(`\n${c.name} (${c.league}, ${c.year || "standard year"}, ${c.place} of ${c.of}, rated ${c.rank})`);
    console.log(`  ${c.city} ${c.cityPop?.toLocaleString()}: ${(c.follow * 100).toFixed(0)}% follow football, ${(c.share * 100).toFixed(0)}% of them this club; followers ${c.following.toLocaleString()} (${c.home.toLocaleString()} at home)`);
    console.log(`  ground ${c.capacity.toLocaleString()}${c.capEst ? " (taken from its crowd)" : ""}, crowd ${c.crowd.toLocaleString()}, ticket $${c.ticket}, cups ${c.runs.map(r => r.comp + " " + r.reach).join(", ") || "none"}`);
    for (const k of [...INCOME, ...COSTS]) console.log("  " + pad(LINE_NAME[k], 16) + lpad(M(COSTS.includes(k) ? -c.lines[k] : c.lines[k]), 10));
    console.log(`  income ${M(c.income)}  costs ${M(c.costs)}  result ${M(c.result)}  wages ${(100 * c.lines.wages / c.income).toFixed(0)}% of income`);
    console.log("  followed in " + c.where.slice(0, 8).map(w => `${w.city} ${w.n.toLocaleString()} (${Math.round(w.share * 100)}%, ${w.km} km)`).join(", "));
  }
} else {
  const inc = sum(books.clubs, c => c.income);
  console.log(`${books.clubs.length} clubs: income ${M(inc)}, result ${(100 * sum(books.clubs, c => c.result) / inc).toFixed(0)}%, in the red ${books.clubs.filter(c => c.result < 0).length}`);
  console.log(`mix: ${INCOME.map(k => `${LINE_NAME[k]} ${(100 * sum(books.clubs, c => c.lines[k]) / inc).toFixed(0)}%`).join(", ")}\n`);
  console.log(pad("league", 34) + "t   n   qual   pull       pot  income/club   result/club  red  season");
  for (const l of [...books.leagues].sort((a, b) => b.pull - a.pull)) { const cs = books.clubs.filter(c => c.league === l.name);
    console.log(pad(l.name, 34) + l.tier + lpad(l.clubs, 4) + lpad(l.quality.toFixed(1), 7) + lpad(l.pull.toFixed(2), 7) + lpad(M(l.pot), 10) + lpad(M(l.income / cs.length), 13) + lpad(M(sum(cs, c => c.result) / cs.length), 14)
      + lpad(cs.filter(c => c.result < 0).length, 5) + lpad(cs[0].year || "std " + std, 10)); }
  const show = (c) => `${pad(c.code, 5)}${pad(c.name, 28)}${lpad(c.place + "/" + c.of, 6)} ${lpad(c.crowd.toLocaleString(), 8)}/${pad(c.capacity.toLocaleString(), 8)} income ${lpad(M(c.income), 9)} wages ${lpad(M(c.lines.wages), 9)} result ${lpad(M(c.result), 9)}`;
  console.log("\nbest results"); [...books.clubs].sort((a, b) => b.result - a.result).slice(0, 10).forEach(c => console.log(show(c)));
  console.log("\nworst results"); [...books.clubs].sort((a, b) => a.result - b.result).slice(0, 10).forEach(c => console.log(show(c)));
}
