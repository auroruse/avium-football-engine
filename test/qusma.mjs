// Qusma seeding (buildKnockoutQusma): the worked example of the guide it comes from, slot for slot, and what the rule
// promises of any bracket it builds. No match is played.
//   zsh test/rebuild.sh && node test/qusma.mjs
import * as eng from "./engine.mjs";

let bad = 0;
const ok = (what, pass, got) => { console.log((pass ? "  ok   " : "  FAIL ") + what + (pass ? "" : "\n       " + JSON.stringify(got))); if (!pass) bad++; };
const side = (name, groupLabel, groupPos, pts, gf, ga) => ({ name, groupLabel, groupPos, pts, gf, ga, skill: 70 });
const ties = (ko) => ko.rounds[0].matches.map(m => m.home.name + " v " + (m.away ? m.away.name : "bye"));
// The first round two sides could meet in: 1 the first round, and so on up to the final.
const meets = (ko, a, b) => { const at = (n) => ko.rounds[0].matches.findIndex(m => m.home?.name === n || m.away?.name === n);
  let i = at(a), j = at(b), r = 1; while (i !== j) { i >>= 1; j >>= 1; r++; } return r; };

console.log("\nthe guide's example: six groups of four, the top two and the best four third-placed sides");
{
  const T = [
    side("Kilometer", "L", 1, 7, 4, 1), side("Meter", "L", 2, 5, 3, 2), side("Centimeter", "L", 3, 3, 5, 5),
    side("Aaa", "V", 1, 6, 7, 2), side("Eee", "V", 2, 6, 7, 3), side("Iii", "V", 3, 6, 4, 5),
    side("Red", "C", 1, 7, 5, 2), side("Orange", "C", 2, 5, 5, 3), side("Yellow", "C", 3, 4, 3, 3),
    side("Mammal", "A", 1, 5, 7, 4), side("Bird", "A", 2, 5, 6, 4), side("Amphibian", "A", 3, 5, 5, 4),
    side("North", "D", 1, 9, 8, 2), side("South", "D", 2, 4, 4, 4), side("East", "D", 3, 3, 3, 7),
    side("Ocean", "W", 1, 5, 7, 4), side("Sea", "W", 2, 5, 6, 4), side("Gulf", "W", 3, 4, 4, 5)];
  // Ocean ranks above Mammal and Bird above Sea in the guide, level on every count: the last tiebreak here is the rating.
  T.find(t => t.name === "Ocean").skill = 71; T.find(t => t.name === "Bird").skill = 71;
  const through = T.filter(t => !["Centimeter", "East"].includes(t.name));
  const ko = eng.buildKnockoutQusma(through, true);
  const want = ["North v Gulf", "Bird v Orange", "Aaa v Yellow", "Ocean v Meter", "Red v Amphibian", "Eee v Sea", "Kilometer v Iii", "Mammal v South"];
  ok("the bracket is the guide's, tie for tie", ties(ko).join("|") === want.join("|"), ties(ko));
  ok("...with a third-place match", !!ko.thirdPlace && ko.rounds.length === 4, ko.rounds.length);
  ok("...given the same whatever order the sides arrive in", ties(eng.buildKnockoutQusma([...through].reverse(), true)).join("|") === want.join("|"), null);
}

console.log("\nfour groups, the top two: the Arterra Cup's shape");
{
  const T = [];
  ["A", "B", "C", "D"].forEach((g, gi) => { T.push(side("1" + g, g, 1, 9 - gi, 6, 2), side("2" + g, g, 2, 6 - gi, 4, 3)); });
  const ko = eng.buildKnockoutQusma(T, true), t = ties(ko);
  ok("winners 1 and 4 in one half, 2 and 3 in the other, each against a runner-up", t.join("|") === "1A v 2C|1D v 2B|1B v 2D|1C v 2A", t);
  ok("a group's two can meet again only in the final", ["A", "B", "C", "D"].every(g => meets(ko, "1" + g, "2" + g) === ko.rounds.length), t);
}

console.log("\nwhat it promises of any field");
{
  let seed = 7; const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  const field = (G, perGroup, thirds) => { const T = [];
    for (let g = 0; g < G; g++) for (let p = 1; p <= 3; p++) T.push(side(`${p}${String.fromCharCode(65 + g)}`, String.fromCharCode(65 + g), p, Math.floor(rnd() * 10), Math.floor(rnd() * 9), Math.floor(rnd() * 9)));
    const third = T.filter(t => t.groupPos === 3).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf).slice(0, thirds);
    return [...T.filter(t => t.groupPos <= perGroup), ...third]; };
  const shapes = [[4, 2, 0], [8, 2, 0], [6, 2, 4], [12, 2, 8], [6, 2, 0], [5, 2, 0], [3, 2, 2]];
  for (const [G, per, thirds] of shapes) {
    let fine = true, why = null;
    for (let k = 0; k < 40 && fine; k++) {
      const T = field(G, per, thirds), ko = eng.buildKnockoutQusma(T, false), R = ko.rounds.length;
      const placed = ko.rounds[0].matches.flatMap(m => [m.home, m.away]).filter(Boolean).map(t => t.name).sort().join(",");
      if (placed !== T.map(t => t.name).sort().join(",")) { fine = false; why = "sides lost or doubled"; break; }
      for (const t of T.filter(x => x.groupPos === 2)) if (meets(ko, t.name, "1" + t.groupLabel) !== R) { fine = false; why = t.name + " in its winner's half"; }
      // The third places: no other way of sharing them among the slots they were given has fewer early rematches (counted
      // round by round, the first round first). Every way is tried.
      const th = T.filter(x => x.groupPos === 3);
      if (th.length && th.length <= 8) {
        const M = ko.rounds[0].matches, where = (n) => M.findIndex(m => m.home?.name === n || m.away?.name === n);
        const mt = (i, j) => { let r = 1; while (i !== j) { i >>= 1; j >>= 1; r++; } return r; };
        const spots = th.map(t => where(t.name)), wAt = (t) => where("1" + t.groupLabel), rAt = (t) => where("2" + t.groupLabel);
        const score = (order) => { const v = new Array(R + 1).fill(0); order.forEach((t, k) => { v[mt(spots[k], wAt(t))]++; v[mt(spots[k], rAt(t))]++; }); return v.slice(1).join(","); };
        const perms = (a) => a.length < 2 ? [a] : a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map(r => [x, ...r]));
        const low = (a, b) => { const x = a.split(",").map(Number), y = b.split(",").map(Number); for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i]; return false; };
        const mine = score(th), bestOf = perms(th).map(score).reduce((a, b) => (low(b, a) ? b : a));
        if (mine !== bestOf) { fine = false; why = `third places ${mine}, could be ${bestOf}`; }
      }
      const byes = ko.rounds[0].matches.filter(m => m.bye).map(m => m.home.name);
      const won = T.filter(x => x.groupPos === 1).sort((a, b) => b.pts - a.pts || (b.gf - b.ga) - (a.gf - a.ga) || b.gf - a.gf);
      if (byes.length >= won.length ? won.some(w => !byes.includes(w.name)) : !byes.every(n => n[0] === "1")) { fine = false; why = "a bye past a group winner"; }
      const best = won.slice(0, byes.length);
      if (byes.length && byes.length < won.length && best.some(b => !byes.includes(b.name)) && new Set(won.map(b => `${b.pts}|${b.gf - b.ga}|${b.gf}`)).size === won.length) { fine = false; why = "byes not to the best winners"; }
    }
    ok(`${G} groups, top ${per}${thirds ? ` and ${thirds} third places` : ""}: every side placed once, no runner-up in its winner's half, third places as far from their groups as can be, byes to the best winners`, fine, why);
  }
  ok("one table has no groups to keep apart, and is left to seeding", eng.buildKnockoutQusma([1, 2, 3, 4].map(p => side("T" + p, "A", p, 9 - p, 3, 1)), false) === null, null);
}

console.log(bad ? `\n${bad} failed` : "\nall passed");
process.exit(bad ? 1 : 0);
