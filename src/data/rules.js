// THE REGISTRY'S RULES: who may change what, and what a saved cart becomes. The registry server (server/worker.js)
// enforces them, and it is the only place that counts; the app reads the same rules to show each person what they can
// touch. `h` is how squads are judged: h.labels(team) its slot positions (and each bench place's group), h.fit(a, b) the
// position cost, h.ovr(id) a man's rating and h.pos(id) his own positions.
//
// The overseer changes everything. An editor changes their own nation's sides (its national side and its clubs): names,
// kits and grounds outright; codes and cities by request to the overseer; formations, slots, and who plays for and
// manages them, by moving men. A man from another nation's club comes by a trade, which that nation answers (the
// overseer where it has no editor). New players, managers, clubs and leagues are requests the overseer answers, editing
// them first if he likes; a new man's rating may wait for him. A player's or manager's own record (rating, age,
// nationality, traits) is never an editor's, but an editor may ask the overseer to change one of their own players'
// positions. A league's name, tier and cup are its nation's editors' to change outright.
import { applyDraft, draftChanges, draftWith, idOf, teamKey } from "./draft.js";
import { arrangeBench, openBench, placeFor, without } from "./squads.js";
import { dealEffect, dealHasMoney, dealLocks, dealMoney, dealOut, dealPlan, dealSides, finCopy, spend } from "./deals.js";
import { tradeMoves } from "./trades.js";
import { STYLE_LBL } from "./styles.js";
import { POS_ROLE, fitsPlace, posFitCost, posList } from "./positions.js";
import { FORMATIONS } from "../engine/formations.ts";
import { birthDateOk } from "./icclock.js";
import { clubInLeague, conferencesProblem, leagueNameFree, leagueRecord } from "./leagues.js";
import { badgeOrder, traitsProblem } from "./badges.js";
import { gradOk } from "./colleges.js";
import { pickName } from "./collegedraft.js";
import { manWorld, nationWorlds, outsideWorld, requestWorlds, sealDraft, teamWorld, WORLD_NAME, WORLDS } from "./worlds.js";
import { personProblem, placeProblem, stadiumProblem, tidyDraft } from "./schema.js";

export const NATIONAL = new Set(["AVIUM", "ARTERRA"]);
const lc = (s) => String(s || "").toLowerCase();
export const isNational = (t) => NATIONAL.has(t.file);
// A team's nation: a national side is its own code, a club the nation it belongs to.
export const nationOf = (t) => (isNational(t) ? t.code : t.nation);
// What stands in a request's needs for the overseer, when only he answers it: a new record, a change of code, ground or
// city.
export const OVERSEER = "@overseer";

// Someone's standing: the overseer has every right; an editor has the nations listed against their GitHub name, and
// any nations whose clubs and leagues alone they keep (editors.json "clubs": the user, 11 October 2026, "Give the
// Karjanian access to the Turulian LEAGUE (not NT)"); and any nations whose managers alone they may make (editors.json
// "managers": Moukden and Kirin, 15 October 2026, "Give Karjania the ability to make Turulian managers").
//
// A UNIVERSE'S OVERSEER (editors.json "worldOverseers") has every right in that universe alone: pass `world`, the one
// being acted on, and they stand as overseer there; with none, or in the other, they are only what the lists above make
// them. `worlds` says which universes they oversee, and `keeper` that the standing comes from that and nothing else.
export function scopeOf(editors, login, world) {
  const l = lc(login), mine = (book) => Object.entries(book || {}).filter(([u]) => lc(u) === l).flatMap(([, n]) => n);
  const global = (editors?.overseers || []).some(o => lc(o) === l);
  const worlds = WORLDS.filter(w => (editors?.worldOverseers?.[w] || []).some(o => lc(o) === l));
  const overseer = global || worlds.includes(world);
  const nations = mine(editors?.editors), clubs = mine(editors?.clubs).filter(c => !nations.includes(c));
  const managers = mine(editors?.managers).filter(c => !nations.includes(c));
  return { login: String(login || ""), role: overseer ? "overseer" : nations.length || clubs.length || managers.length ? "editor" : "viewer", nations, clubs, managers,
    ...(worlds.length ? { worlds } : null), ...(overseer && !global ? { keeper: world } : null) };
}
// The same standing as the app shows it in one universe (/me answers with none named).
export const scopeIn = (scope, world) => (scope?.role !== "overseer" && scope?.worlds?.includes(world) ? { ...scope, role: "overseer", keeper: world } : scope);
// Everyone who oversees anything, for what the public log leaves out.
export const allOverseers = (editors) => [...(editors?.overseers || []), ...Object.values(editors?.worldOverseers || {}).flat()];
// Why a universe's overseer may not have a change: it reaches the other. None for anyone else.
function keeperProblems(rec, scope, apply, requests = [], money = []) {
  const w = scope?.keeper;
  if (!w) return [];
  const names = apply ? outsideWorld(rec, applyDraft(rec, apply), w) : [];
  if (names.length || money.length || requests.some(r => r && requestWorlds(rec, r).some(x => x !== w)))
    return [`You oversee ${WORLD_NAME[w]} alone${names.length ? `: ${names.slice(0, 6).join(", ")}` : ""}`];
  return [];
}
// The nations whose clubs and leagues someone keeps: their own, and those whose clubs alone they were given.
export const clubNations = (scope) => [...(scope.nations || []), ...(scope.clubs || [])];
// The nationalities someone may make new managers of: their own, and those whose managers alone they were given.
export const mgrNations = (scope) => [...(scope.nations || []), ...(scope.managers || [])];
export const owns = (scope, t) => scope.role === "overseer" || (!!t && scope.role === "editor"
  && (scope.nations.includes(nationOf(t)) || (!isNational(t) && (scope.clubs || []).includes(nationOf(t)))));
// The people who answer for a team: its nation's editors, and for a club anyone given that nation's clubs (the overseer
// can answer for any).
export const ownersOf = (editors, t) => [...new Set([
  ...Object.entries(editors?.editors || {}).filter(([, n]) => n.includes(nationOf(t))).map(([u]) => u),
  ...(isNational(t) ? [] : Object.entries(editors?.clubs || {}).filter(([, n]) => n.includes(nationOf(t))).map(([u]) => u))])];

// What an editor may change on a team of their own outright, and what goes to the overseer as a request.
// A side's ground is its editors' outright (Moukden and Kirin, 26 October 2026: "Let editors change their own grounds directly"),
// and its city and capacity with it (21 November 2026, the editor rethought: "a ground, a city or a capacity, at once").
export const EDITOR_TEAM_FIELDS = new Set(["name", "home", "away", "stadium", "location", "formation", "style", "manager", "squad", "timeWasting"]);
const BY_REQUEST = new Set(["code"]);
const squadIds = (t) => t.squad.map(v => idOf(v) ?? null);
// EVERY SQUAD HAS TWENTY-TWO PLACES, a club's as a national side's (Moukden and Kirin, 12 October 2026: "clubs will also be
// given 11-man benches"). A club squad of sixteen (asked for before then, or kept on a form) takes its six new places open.
export const PLACES = 22;
const padPlaces = (sq) => { const out = Array.isArray(sq) ? [...sq] : []; while (out.length < PLACES) out.push(null); return out; };
// THE TWO UNIVERSES (src/data/worlds.js). A code names one team in its universe; a new man is of his nation's, or of the
// side or nation he is made for, and his date of birth is read on that universe's clock.
const worldFor = (rec, nat, ctx) => { const natW = nationWorlds(rec.teams); return natW.get(nat) || ctx || "avium"; };
const sideWorld = (rec, key) => { const t = key ? rec.teams.find(x => teamKey(x) === key) : null; return t ? teamWorld(t, nationWorlds(rec.teams)) : null; };
// A NATION'S LEVEL: its national side's rating as the app shows it, the average of its squad's ratings to a tenth and
// then to a whole number. An editor may make a player of another nation rated below it (user, 11 October 2026). Null
// when the nation has no national side with a rated man.
export function natLevel(rec, code) {
  const t = rec.teams.find(x => isNational(x) && x.code === code);
  if (!t) return null;
  const ovr = new Map(rec.players.map(p => [p.id, p.ovr]));
  const rs = squadIds(t).map(id => ovr.get(id)).filter(v => typeof v === "number");
  return rs.length ? Math.round(Math.round(rs.reduce((a, b) => a + b, 0) / rs.length * 10) / 10) : null;
}
// What stops an editor's new player of another nation: none when he is rated below that nation's level.
function foreignProblem(rec, nat, ovr) {
  const lvl = natLevel(rec, nat);
  if (lvl == null) return "not a nationality of yours";
  return rating(ovr) && ovr < lvl ? null : `a ${rec.teams.find(x => isNational(x) && x.code === nat).name.trim()} national needs a rating below ${lvl}`;
}

// Whether each changed value can go into the records and the sheets written from them. A sheet is tab-separated, so a
// tab or a line break in a name would break every tool that reads it. A code names one team in its world. (Badges and
// retirement need no check: the records keep only the badges the table knows, and retired is yes or no.)
const TEXT = /^[^\u0000-\u001f\u007f]*$/;
const text = (v, max, empty) => typeof v === "string" && v === v.trim() && v.length <= max && TEXT.test(v) && (empty || v.length > 0);
const rating = (v) => Number.isInteger(v) && v >= 25 && v <= 99;
const nationCode = (v) => typeof v === "string" && /^[A-Z]{2,4}$/.test(v);
const STYLE_NAMES = new Set(Object.values(STYLE_LBL));
const styleName = (v) => STYLE_LBL[v] || (STYLE_NAMES.has(v) ? v : null);
const TEAM_VALUE = {
  name: (v) => text(v, 40) && !placeProblem(v, 40), code: (v) => typeof v === "string" && /^[A-Z0-9]{2,4}$/.test(v),
  home: (v) => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v), away: (v) => typeof v === "string" && /^#[0-9A-Fa-f]{6}$/.test(v),
  stadium: (v) => text(v, 70) && !stadiumProblem(v), location: (v) => text(v, 60, true) && (!v || !placeProblem(v, 60)),
  formation: (v) => FORMATIONS.includes(v), style: (v) => STYLE_NAMES.has(v),
  timeWasting: (v) => TIME_WASTING.includes(v),
  // A club moved into another league (the overseer's): the league's name, and the sheet it is written on.
  group: (v) => text(v, 60), file: (v) => typeof v === "string" && /^[A-Z]{2,10}$/.test(v),
  removed: (v) => v === true,
};
const TEAM_FIELD = { name: "name", code: "code", home: "home colour", away: "away colour", stadium: "stadium", location: "city",
                     formation: "formation", style: "style", manager: "manager", squad: "squad", timeWasting: "time wasting", group: "league", file: "sheet",
                     removed: "removal" };
const TIME_WASTING = ["Never", "Sometimes", "Constantly"];
// Why a name or a place will not do, in the schema's words (src/data/schema.js).
const TEAM_WHY = { name: (v) => placeProblem(v, 40), stadium: stadiumProblem, location: (v) => (v ? placeProblem(v, 60) : null) };
const codeClash = (teams, code, t) => { const natW = nationWorlds(teams); return teams.find(x => x !== t && x.code === code && teamWorld(x, natW) === teamWorld(t, natW)); };
const tierOk = (v) => Number.isInteger(v) && v >= 0 && v <= 5;
const cupOk = (v, leagues) => text(v, 50) && !(leagues || []).some(l => l.name.toLowerCase() === v.toLowerCase());
const isNew = (v) => !!v && typeof v === "object" && !Array.isArray(v);
// A new man's surname spelling, when its capitals do not give it back (src/data/schema.js personName).
const sur = (m) => ({ ...(typeof m?.surname === "string" && m.surname ? { surname: m.surname } : null), ...(typeof m?.nick === "string" && m.nick ? { nick: m.nick } : null) });
// A player's positions as a record keeps them: one or two real positions, each once.
const posOk = (v) => { const raw = Array.isArray(v) ? v : typeof v === "string" && v ? v.split("/") : [];
  return raw.length >= 1 && raw.length <= 2 && posList(raw).length === raw.length; };
function valueProblems(rec, next, changes) {
  const out = [], mgrs = new Set(next.managers.map(m => m.id)), goneM = new Set(next.managers.filter(m => m.retired).map(m => m.id)), nextBy = new Map(next.teams.map(t => [teamKey(t), t]));
  for (const c of changes) {
    const bad = (what) => out.push(`${c.name}: ${what}`);
    if (c.kind === "players" || c.kind === "managers") {
      if (c.field === "name" && !text(c.to, 60)) bad("not a usable name");
      else if (c.field === "name" || c.field === "nick") { const r = next[c.kind].find(x => x.id === c.id), why = personProblem(r || { name: c.to }); if (why) bad(why); }
      if (c.field === "ovr" && !rating(c.to)) bad("a rating is a whole number from 25 to 99");
      if (c.field === "nat" && !nationCode(c.to)) bad("not a nationality");
      if (c.field === "born" && c.to != null && !birthDateOk(c.to, undefined, manWorld(rec[c.kind].find(r => r.id === c.id)))) bad("a date of birth is a real date, for a man at least 14");
      if (c.field === "grad" && c.to != null && !gradOk(c.to)) bad("a graduation year is a year");
      if (c.field === "style" && c.to != null && !STYLE_NAMES.has(c.to)) bad("not a style");
      if (c.kind === "players" && c.field === "pos" && !posOk(c.to)) bad("a player has one or two positions");
      if (c.kind === "players" && c.field === "hof" && c.to != null) {
        if (!(Number.isInteger(c.to) && c.to >= 1850 && c.to <= 2100)) bad("an induction is a year");
        else if (!next.players.find(r => r.id === c.id)?.retired) bad("only a retired man goes into the Hall of Fame"); }
    }
    if (c.kind === "leagues") {
      if (c.field === "name") { if (!text(c.to, 50)) bad("not a usable name"); else if (!leagueNameFree(next.leagues, c.to, c.id)) bad(`a league is already called ${c.to}`); }
      if (c.field === "tier" && !tierOk(c.to)) bad("a tier is 1 to 5, or none");
      if (c.field === "cup" && c.to != null && !cupOk(c.to, next.leagues)) bad("not a usable cup");
      // A season's format (src/data/leagues.js).
      if (c.field === "legs" && c.to != null && !(Number.isInteger(c.to) && c.to >= 1 && c.to <= 4)) bad("a league is played over one to four legs");
      if ((c.field === "up" || c.field === "down") && c.to != null && !(Number.isInteger(c.to) && c.to >= 0 && c.to <= 10)) bad(`${c.field === "up" ? "promotion" : "relegation"} is nought to ten places`);
      if (["playoff", "cwc", "cws", "cwcq", "cwsq", "relPlayoff"].includes(c.field) && c.to != null && !(Number.isInteger(c.to) && c.to >= 0 && c.to <= 10)) bad("a league's places are nought to ten");
      // Its postseason (src/data/season.js postSpecs): a playoff tie over one leg or two, a conference final's name.
      if ((c.field === "relPlayoffLegs" || c.field === "playoffLegs") && c.to != null && c.to !== 1 && c.to !== 2) bad("a playoff tie is one leg or two");
      if (c.field === "final" && c.to != null && !text(c.to, 50)) bad("not a usable name");
      if (c.field === "cupLegs" && c.to != null && c.to !== 1 && c.to !== 2) bad("a cup tie is one leg or two");
      if (c.field === "cupFixed" && c.to != null && typeof c.to !== "boolean") bad("not a usable cup bracket");
      if (c.field === "conferences") { const l = next.leagues.find(x => x.id === c.id);
        const why = conferencesProblem(c.to, new Set(next.teams.filter(t => !isNational(t) && t.group === l?.name).map(teamKey))); if (why) bad(why); }
      continue;
    }
    if (c.kind !== "teams") continue;
    if (TEAM_VALUE[c.field] && !TEAM_VALUE[c.field](c.to)) { const why = typeof c.to === "string" && TEAM_WHY[c.field]?.(c.to);
      bad(why ? `${TEAM_FIELD[c.field]}: ${why}` : `not a usable ${TEAM_FIELD[c.field]}`); }
    if (c.field === "manager" && c.to != null && !mgrs.has(c.to)) bad("no such manager");
    // A retired manager takes no side (user, 7 December 2026: "Why are retired managers hirable").
    else if (c.field === "manager" && goneM.has(c.to)) bad(`${next.managers.find(m => m.id === c.to).name} has retired`);
    if (c.field === "removed" && isNational(rec.teams.find(t => teamKey(t) === c.id))) bad("a national side is never removed");
    if (c.field === "code" && TEAM_VALUE.code(c.to)) {
      const clash = codeClash(next.teams, c.to, nextBy.get(c.id));
      if (clash) bad(`${clash.name.trim()} already has the code ${c.to}`);
    }
  }
  return out;
}

// Whether a set of changed teams still adds up: squads the same size, no man twice in one squad or at two clubs, eleven
// starters each, nobody retired.
export function squadProblems(rec, next, keys, h) {
  const out = [], base = new Map(rec.teams.map(t => [teamKey(t), t])), retired = new Set(next.players.filter(r => r.retired).map(r => r.id));
  const known = new Set(next.players.map(r => r.id));
  const clubs = new Map();
  for (const t of next.teams) if (!isNational(t)) for (const id of squadIds(t)) if (id) clubs.set(id, [...(clubs.get(id) || []), t.name.trim()]);
  for (const t of next.teams.filter(t => keys.has(teamKey(t)))) {
    const sq = squadIds(t), was = base.get(teamKey(t)), name = t.name.trim();
    const keep = was ? was.squad.length : PLACES;
    if (sq.length !== keep && !(keep === 16 && sq.length === PLACES)) out.push(`${name}: the squad must keep ${keep} places`);
    const seen = new Set();
    for (const id of sq.filter(Boolean)) {
      if (!known.has(id)) { out.push(`${name}: no such player`); continue; }
      if (seen.has(id)) out.push(`${name}: a player is listed twice`);
      seen.add(id);
      if (retired.has(id)) out.push(`${name}: a retired player is in the squad`);
      if (!isNational(t) && clubs.get(id)?.length > 1) out.push(`${name}: a player would be at two clubs (${clubs.get(id).join(", ")})`);
    }
  }
  return [...new Set(out)];
}

// Who stands where: each player's club and each manager's club, in these records.
function placesOf(rec) {
  const clubOf = new Map(), mgrClubOf = new Map();
  for (const t of rec.teams) if (!isNational(t)) {
    for (const id of squadIds(t)) if (id) clubOf.set(id, teamKey(t));
    if (idOf(t.manager)) mgrClubOf.set(idOf(t.manager), teamKey(t));
  }
  return { clubOf, mgrClubOf };
}

// A TRADE, worked out on whatever the records are now: the men going out leave the side (its bench filling in behind
// them), the men coming in take the places that opens, the best fit first, and the other way round for the other side.
// A manager coming in takes the side's dugout and brings his style; his old side is left without one.
// Each bench place keeps its group (src/data/positions.js): after men come and go the substitutes are sorted into the
// places their positions fit, where the bench allows. A place that cannot be fitted shows in the app; it refuses nothing.
const benchSorted = (sq, lab, h) => (h.pos ? arrangeBench(sq, lab, (id) => h.pos(id), fitsPlace, (id) => h.ovr?.(id)) : sq);
function tradeDraft(rec, d, tr, h) {
  const errors = [], now = () => applyDraft(rec, d), cur = (k) => now().teams.find(t => teamKey(t) === k);
  const A = cur(tr.side), B = cur(tr.other), name = (id) => rec.players.find(p => p.id === id)?.name || id;
  if (!A || !B) return { errors: ["A side in the trade is gone"] };
  const ins = (tr.ins || []).filter(m => m.kind === "player").map(m => m.id), outs = (tr.outs || []).filter(m => m.kind === "player").map(m => m.id);
  const mgrs = (tr.ins || []).filter(m => m.kind === "manager").map(m => m.id);
  let sa = squadIds(A), sb = squadIds(B);
  for (const id of ins) if (!sb.includes(id)) errors.push(`${B.name.trim()} no longer has ${name(id)}`);
  for (const id of outs) if (!sa.includes(id)) errors.push(`${A.name.trim()} no longer has ${name(id)}`);
  for (const id of mgrs) if (idOf(B.manager) !== id) errors.push(`${B.name.trim()} no longer has that manager`);
  if (errors.length) return { errors };
  const la = h.labels(A), lb = h.labels(B), own = (id) => posList(h.pos?.(id));
  const posAt = (sq, lab, id) => (own(id).length ? own(id) : lab[sq.indexOf(id)] || "CM");
  const posIn = new Map(ins.map(id => [id, posAt(sb, lb, id)])), posOut = new Map(outs.map(id => [id, posAt(sa, la, id)]));
  for (const id of outs) sa = without(sa, id, la, h.fit, h.ovr, h.pos);
  for (const id of ins) sb = without(sb, id, lb, h.fit, h.ovr, h.pos);
  for (const id of ins) { const i = placeFor(sa, la, h.fit, posIn.get(id)); if (i < 0) errors.push(`${A.name.trim()} has no free place for ${name(id)}`); else sa[i] = id; }
  for (const id of outs) { const i = placeFor(sb, lb, h.fit, posOut.get(id)); if (i < 0) errors.push(`${B.name.trim()} has no free place for ${name(id)}`); else sb[i] = id; }
  if (errors.length) return { errors };
  if (ins.length || outs.length) {
    d = draftWith(d, rec, tr.side, { squad: benchSorted(sa, la, h) }, "teams");
    d = draftWith(d, rec, tr.other, { squad: benchSorted(sb, lb, h) }, "teams");
  }
  for (const id of mgrs) {
    d = draftWith(d, rec, tr.side, { manager: id, style: B.style }, "teams");
    d = draftWith(d, rec, tr.other, { manager: null }, "teams");
  }
  return { errors: [], d };
}

// A NEW RECORD asked for, checked: { what: "players" | "managers" | "teams", ...its fields }. An editor's must be of
// their own nations, a player joining one of their own sides, or a player of another nation rated below its level; the
// overseer's may be anything.
function newProblems(rec, n, scope, over, h) {
  const out = [], label = n?.name || "A new record", bad = (what) => out.push(`${label}: ${what}`);
  if (!n || !["players", "managers", "teams", "leagues", "batch"].includes(n.what)) return ["Not a new record"];
  if (n.what === "leagues") return leagueProblems(rec, n, scope, over);
  if (n.what === "batch") return batchProblems(rec, n, scope, over, h);
  if (!text(n.name, n.what === "teams" ? 40 : 60)) bad("not a usable name");
  const mine = (code) => over || scope.nations.includes(code), mineClubs = (code) => over || clubNations(scope).includes(code);
  if (n.what !== "teams") {
    if (!nationCode(n.nat)) bad("not a nationality");
    else if (!(n.what === "managers" ? over || mgrNations(scope).includes(n.nat) : mine(n.nat))) { const why = n.what === "players" ? foreignProblem(rec, n.nat, n.ovr) : "not a nationality of yours"; if (why) bad(why); }
    if (!(n.born && birthDateOk(n.born, undefined, worldFor(rec, n.nat, sideWorld(rec, n.side))))) bad("a date of birth is a real date, for a man at least 14");
    if (n.grad != null && !gradOk(n.grad)) bad("a graduation year is a year");
    // An editor may leave the rating for the overseer, who sets it to let the man in.
    if (over ? !rating(n.ovr) : n.ovr != null && !rating(n.ovr)) bad("a rating is a whole number from 25 to 99");
  }
  if (n.what === "players") {
    if (!posOk(n.pos)) bad("a player has one or two positions");
    if (!over) { const why = traitsProblem(n.badges, n.ovr); if (why) bad(why); }
    if (n.side) { const t = rec.teams.find(x => teamKey(x) === n.side);
      if (!t) bad("no such side"); else if (!owns(scope, t)) bad(`${t.name.trim()} is not one of your sides`);
      else if (isNational(t) && t.code !== n.nat) bad(`not a ${t.name.trim()} national`);
      else if (placeFor(squadIds(t), h.labels(t), h.fit, posList(n.pos)) < 0) bad(`${t.name.trim()} has no free place`); }
  }
  if (n.what === "managers") {
    if (!styleName(n.style)) bad("not a style");
    // One made in a side's manager cell (the sheet) takes it over.
    if (n.side) { const t = rec.teams.find(x => teamKey(x) === n.side);
      if (!t) bad("no such side"); else if (!owns(scope, t)) bad(`${t.name.trim()} is not one of your sides`); }
  }
  if (n.what === "teams") {
    const nation = n.nation, clubs = rec.teams.filter(t => !isNational(t) && t.nation === nation);
    if (!clubs.length) bad("a new club belongs to a nation with a league"); else if (!mineClubs(nation)) bad("not a nation of yours");
    if (!TEAM_VALUE.code(n.code)) bad("not a usable code");
    else if (codeClash(rec.teams, n.code, { nation })) bad(`the code ${n.code} is taken`);
    for (const f of ["home", "away", "stadium", "location", "formation"]) if (!TEAM_VALUE[f](n[f])) bad(`not a usable ${TEAM_FIELD[f]}`);
    if (!clubs.some(t => t.group === n.group)) bad("not one of the nation's leagues");
    const { clubOf, mgrClubOf } = placesOf(rec), sq = Array.isArray(n.squad) ? n.squad : [];
    if (sq.length !== PLACES && sq.length !== 16) bad("a new club needs twenty-two places");
    if (n.timeWasting != null && !TIME_WASTING.includes(n.timeWasting)) bad("not a usable time wasting");
    const seen = new Set();
    for (const v of sq.filter(isNew)) newManProblems(rec, v, "players", scope, over, bad, worldFor(rec, nation));
    for (const id of sq.filter(v => typeof v === "string")) {
      const p = rec.players.find(x => x.id === id), at = clubOf.get(id);
      if (!p || p.retired) { bad("a man in the squad is not available"); continue; }
      if (seen.has(id)) bad("a player is listed twice"); seen.add(id);
      if (at && !owns(scope, rec.teams.find(t => teamKey(t) === at))) bad(`${p.name} is at another nation's club`);
    }
    // A manager made for the new club on the Sheet comes in it as a new man, the way a new league's clubs carry theirs.
    if (isNew(n.manager)) newManProblems(rec, n.manager, "managers", scope, over, bad, worldFor(rec, nation));
    else if (n.manager) { const m = rec.managers.find(x => x.id === n.manager), at = mgrClubOf.get(n.manager);
      if (!m) bad("no such manager"); else if (m.retired) bad(`${m.name} has retired`); else if (at && !owns(scope, rec.teams.find(t => teamKey(t) === at))) bad(`${m.name} manages another nation's club`); }
  }
  return out;
}
// A new man inside a request (a league's club, a list of new players): an editor's of their own nation, his rating left for
// the overseer if they like, who must set it to let him in; or a player of another nation, rated below its level. Traits
// within what his rating can afford.
function newManProblems(rec, m, kind, scope, over, bad, ctx) {
  const w = m?.name || (kind === "players" ? "A new player" : "A new manager");
  if (!m || typeof m !== "object") { bad(`${w}: not a ${kind === "players" ? "player" : "manager"}`); return; }
  if (!text(m.name, 60)) bad(`${w}: not a usable name`);
  else { const why = personProblem(m); if (why) bad(`${w}: ${why}`); }
  if (!nationCode(m.nat)) bad(`${w}: not a nationality`);
  else if (!over && !(kind === "managers" ? mgrNations(scope) : scope.nations).includes(m.nat)) { const why = kind === "players" ? foreignProblem(rec, m.nat, m.ovr) : "not a nationality of yours"; if (why) bad(`${w}: ${why}`); }
  if (!(m.born && birthDateOk(m.born, undefined, worldFor(rec, m.nat, ctx)))) bad(`${w}: a date of birth is a real date, for a man at least 14`);
  if (kind === "players" && m.grad != null && !gradOk(m.grad)) bad(`${w}: a graduation year is a year`);
  if (over ? !rating(m.ovr) : m.ovr != null && !rating(m.ovr)) bad(`${w}: a rating is a whole number from 25 to 99`);
  if (kind === "players" && !posOk(m.pos)) bad(`${w}: a player has one or two positions`);
  // An editor's new player may carry traits his rating can afford (badges.js traitsProblem); the overseer's anything.
  if (kind === "players" && !over) { const why = traitsProblem(m.badges, m.ovr); if (why) bad(`${w}: ${why}`); }
  if (kind === "managers" && !styleName(m.style)) bad(`${w}: not a style`);
}
// Where a list of new men goes in a side: each in turn, keepers first, to the open place that fits him best.
const POS_ORDER = Object.keys(POS_ROLE).sort((a, b) => POS_ROLE[a][0] - POS_ROLE[b][0] || POS_ROLE[a][1] - POS_ROLE[b][1]);
const firstPos = (m) => posList(m.pos)[0] || "CM";
const byPosition = (men) => men.map((m, i) => [m, i]).sort((a, b) => POS_ORDER.indexOf(firstPos(a[0])) - POS_ORDER.indexOf(firstPos(b[0])) || a[1] - b[1]);
function placesForMen(t, men, h) {
  const sq = squadIds(t), lab = h.labels(t), at = new Map();
  for (const [m, i] of byPosition(men)) { const k = placeFor(sq, lab, h.fit, posList(m.pos)); if (k < 0) continue; sq[k] = "#" + i; at.set(i, k); }
  return { sq, at };
}
// A LIST OF NEW PLAYERS asked for at once (Moukden and Kirin, 11 October 2026): { what: "batch", name, side, men: [{ name, pos,
// nat, born, ovr }] }, every man free or joining the one side named, which must have room for all of them.
function batchProblems(rec, n, scope, over, h) {
  const out = [], men = Array.isArray(n.men) ? n.men : [];
  if (!men.length || men.length > 40) out.push("A list of new players holds one to forty");
  for (const m of men) newManProblems(rec, m, "players", scope, over, (what) => out.push(what), sideWorld(rec, n.side));
  if (n.side) {
    const t = rec.teams.find(x => teamKey(x) === n.side);
    if (!t) out.push("No such side");
    else if (!owns(scope, t)) out.push(`${t.name.trim()} is not one of your sides`);
    else {
      if (isNational(t)) for (const m of men) if (m?.nat !== t.code) out.push(`${m?.name || "A new player"}: not a ${t.name.trim()} national`);
      const room = placesForMen(t, men.filter(m => m && posOk(m.pos)), h).at.size;
      if (room < men.length) out.push(`${t.name.trim()} has room for ${room} of the ${men.length}`);
    }
  }
  return out;
}
// A NEW LEAGUE asked for: { what: "leagues", name, nation, tier, cup, clubs: [{ name, code, home, away, stadium, location,
// formation, manager, squad }] }. A club's manager is a manager's ID, a new manager ({ name, nat, born, style, ovr }) or
// none; each of its sixteen places is empty, a player's ID or a new player ({ name, pos, nat, born, ovr, badges }). An
// editor's is of their own nation, its men of their own sides or free, its new men their own nationals; a new man's
// rating may wait for the overseer, who sets every one before he lets the league in.
function leagueProblems(rec, n, scope, over) {
  const out = [], bad = (who, what) => out.push(`${who}: ${what}`), L = n.name || "A new league";
  if (!text(n.name, 50)) bad(L, "not a usable name"); else if (!leagueNameFree(rec.leagues, n.name)) bad(L, `a league is already called ${n.name}`);
  if (!rec.teams.some(t => isNational(t) && t.code === n.nation)) bad(L, "not a nation");
  else if (!over && !clubNations(scope).includes(n.nation)) bad(L, "not a nation of yours");
  if (!tierOk(n.tier)) bad(L, "a tier is 1 to 5, or none");
  if (n.cup != null && !cupOk(n.cup, rec.leagues)) bad(L, "not a usable cup");
  const clubs = Array.isArray(n.clubs) ? n.clubs : [];
  if (!clubs.length || clubs.length > 40) bad(L, "a league starts with one to forty clubs");
  const { clubOf, mgrClubOf } = placesOf(rec), codes = new Set(), men = new Set(), mgrs = new Set();
  const ownedAt = (at) => !at || owns(scope, rec.teams.find(t => teamKey(t) === at));
  const newMan = (m, kind, C) => newManProblems(rec, m, kind, scope, over, (what) => bad(C, what), worldFor(rec, n.nation));
  for (const c of clubs) {
    if (!isNew(c)) { bad(L, "not a club"); continue; }
    const C = c.name || "A founding club";
    if (!TEAM_VALUE.name(c.name)) bad(C, "not a usable name");
    if (!TEAM_VALUE.code(c.code)) bad(C, "not a usable code");
    else if (codes.has(c.code) || codeClash(rec.teams, c.code, { nation: n.nation })) bad(C, `the code ${c.code} is taken`);
    codes.add(c.code);
    for (const f of ["home", "away", "stadium", "location", "formation"]) if (!TEAM_VALUE[f](c[f])) bad(C, `not a usable ${TEAM_FIELD[f]}`);
    if (!c.stadium) bad(C, "a club needs a ground");
    if (!c.location) bad(C, "a club needs a city");
    const sq = Array.isArray(c.squad) ? c.squad : [];
    if (sq.length !== PLACES && sq.length !== 16) bad(C, "a club needs twenty-two places");
    for (const v of sq) {
      if (!v) continue;
      if (isNew(v)) { newMan(v, "players", C); continue; }
      const p = typeof v === "string" ? rec.players.find(x => x.id === v) : null;
      if (!p || p.retired) { bad(C, "a man in the squad is not available"); continue; }
      if (men.has(v)) bad(C, `${p.name} is in two of its squads`); men.add(v);
      if (!ownedAt(clubOf.get(v))) bad(C, `${p.name} is at another nation's club`);
    }
    if (isNew(c.manager)) newMan(c.manager, "managers", C);
    else if (c.manager != null) {
      const m = rec.managers.find(x => x.id === c.manager);
      if (!m) bad(C, "no such manager");
      else if (m.retired) bad(C, `${m.name} has retired`);
      else {
        if (mgrs.has(c.manager)) bad(C, `${m.name} manages two of its clubs`); mgrs.add(c.manager);
        if (!ownedAt(mgrClubOf.get(c.manager))) bad(C, `${m.name} manages another nation's club`);
      }
    }
  }
  return out;
}
// A CLUB'S LEVEL FOR A MAN (Moukden and Kirin, 21 November 2026: "Club level: best starter at his position"): the rating
// of the best starter at his position, the nearest position where nobody in the eleven plays his (as src/data/roll.js
// finds the starters a bench man backs up). `skip` is a place left out (his own, for a man already in the eleven). Null
// for an empty eleven.
export function clubLevel(t, pos, h, skip = -1) {
  const sq = squadIds(t), lab = h.labels(t), own = posList(pos);
  let best = Infinity, at = [];
  for (let k = 0; k < Math.min(11, sq.length); k++) { if (!sq[k] || k === skip) continue;
    const c = posFitCost(own.length ? own : lab[k], lab[k]);
    if (c < best) { best = c; at = [k]; } else if (c === best) at.push(k); }
  return at.length ? Math.max(...at.map(k => h.ovr(sq[k]) ?? 0)) : null;
}
// WHAT GOES LIVE WITHOUT THE OVERSEER (Moukden and Kirin, 21 November 2026, the editor rethought: "Your 3 others are good"):
// an editor's new player rated at or under his side's level for him, made into one of their own sides. A man with no
// rating, or rated over it, waits for the overseer as before. `t` is the side as it stands.
export const liveNewMan = (t, m, h) => !!t && rating(m?.ovr) && posOk(m.pos) && (() => { const lvl = clubLevel(t, m.pos, h); return lvl != null && m.ovr <= lvl; })();
// SETTLING MANY AT ONCE (Moukden and Kirin, 21 November 2026, with 143 new men waiting from one save: one answer for a
// whole approval). answers: [{ id, action: "accept" | "decline" | "withdraw", edits?, note? }], taken in order, each
// against the records as the ones before it left them, exactly as if answered one after another; `judgeOf` gives how
// squads are judged against those records. One that fails says why under its id and the rest go on. Returns { rec, the
// records after all of them; applies, each draft that went live, in order; left, the requests still open; done, the
// ids answered; errors, { id: [why] } }.
export function settleMany(rec, editors, requests, login, answers, judgeOf) {
  let cur = rec, left = requests;
  const applies = [], done = [], errors = {}, money = [];
  for (const a of Array.isArray(answers) ? answers : []) {
    const r = left.find(x => x.id === a?.id);
    if (!r) { if (a?.id) errors[a.id] = ["No such request"]; continue; }
    if (!["accept", "decline", "withdraw"].includes(a.action)) { errors[r.id] = ["Unknown action"]; continue; }
    const h = judgeOf(cur), s = settleRequest(cur, editors, r, login, a.action, h, { edits: a.edits, note: a.note, others: left });
    if (s.errors?.length) { errors[r.id] = s.errors; continue; }
    // A deal's money comes off the books the next answer is judged against (the server hands every answer the same books).
    if (s.money) { money.push(s.money); spend(h.money, s.money); }
    left = s.request ? left.map(x => (x.id === r.id ? s.request : x)) : left.filter(x => x.id !== r.id);
    if (s.apply) { cur = applyDraft(cur, s.apply); applies.push(s.apply); }
    done.push(r.id);
  }
  return { rec: cur, applies, left, done, errors, money };
}
// The next free ID of a kind (p0001, m0001, t0001, l0001), counting the records and any added in this draft.
const nextId = (rows, letter) => { const top = rows.reduce((m, r) => Math.max(m, Number(String(r.id).slice(1)) || 0), 0);
  return letter + String(top + 1).padStart(4, "0"); };
// A NEW RECORD put into the records: the player with his positions (on his side, or a free agent), the manager, or
// the club, its men leaving their old clubs (benches filling in) and its manager his.
function createDraft(rec, d, n, h) {
  const next = applyDraft(rec, d), add = { players: [...(d?.add?.players || [])], managers: [...(d?.add?.managers || [])], teams: [...(d?.add?.teams || [])],
    ...(d?.add?.leagues?.length || n.what === "leagues" ? { leagues: [...(d?.add?.leagues || [])] } : null) };
  let out = { v: 1, players: {}, ...(d || {}) };
  if (n.what === "players") {
    const id = nextId(next.players, "p"), side = n.side ? next.teams.find(t => teamKey(t) === n.side) : null;
    add.players.push({ id, name: n.name, ...sur(n), nat: n.nat, ovr: n.ovr, born: n.born, pos: posList(n.pos), ...(n.badges?.length ? { badges: badgeOrder(n.badges) } : null), ...(gradOk(n.grad) ? { grad: n.grad } : null) });
    out = { ...out, add };
    if (side) { const sq = squadIds(side), lab = h.labels(side), at = Number.isInteger(n.at) && n.at >= 0 && n.at < sq.length && !sq[n.at] ? n.at : -1,
        i = at >= 0 ? at : placeFor(sq, lab, h.fit, posList(n.pos));
      if (i < 0) return { errors: [`${side.name.trim()} has no free place for ${n.name}`] };
      // A man typed into a place of his own choosing stays in it (the Editor's Sheet, 12 October 2026): to the bench sort
      // he fits wherever he stands. One placed by best fit is sorted with the rest.
      // A club bench has no places (2 December 2026): there he takes his line and rating like the rest.
      const free = openBench(lab);
      sq[i] = id; out = draftWith(out, rec, n.side, { squad: benchSorted(sq, lab, { ...h, pos: (x) => (x === id ? (at >= 0 && !free ? [] : posList(n.pos)) : h.pos?.(x)),
        ovr: (x) => (x === id ? n.ovr : h.ovr?.(x)) }) }, "teams"); }
    return { errors: [], d: out, id };
  }
  if (n.what === "managers") {
    const id = nextId(next.managers, "m"), side = n.side ? next.teams.find(t => teamKey(t) === n.side) : null;
    add.managers.push({ id, name: n.name, ...sur(n), nat: n.nat, ovr: n.ovr, born: n.born, style: styleName(n.style) });
    out = { ...out, add };
    // Made for a side, he takes it over and it plays his style, a national side as much as a club (src/data/draft.js
    // byManager); the man he replaces goes free.
    if (side) out = draftWith(out, rec, n.side, { manager: id }, "teams");
    return { errors: [], d: out, id };
  }
  if (n.what === "batch") {
    // Each man on file with his positions; joining a side, into the place that fits him, keepers first.
    const side = n.side ? next.teams.find(t => teamKey(t) === n.side) : null, ids = [];
    for (const m of n.men) { const id = nextId([...next.players, ...add.players], "p"); ids.push(id);
      add.players.push({ id, name: m.name, ...sur(m), nat: m.nat, ovr: m.ovr, born: m.born, pos: posList(m.pos), ...(m.badges?.length ? { badges: badgeOrder(m.badges) } : null), ...(gradOk(m.grad) ? { grad: m.grad } : null) }); }
    out = { ...out, add };
    if (side) { const { sq, at } = placesForMen(side, n.men, h);
      if (at.size < n.men.length) return { errors: [`${side.name.trim()} has room for ${at.size} of the ${n.men.length}`] };
      const placed = sq.map(v => (typeof v === "string" && v.startsWith("#") ? ids[+v.slice(1)] : v)), mine = new Map(ids.map((x, k) => [x, posList(n.men[k].pos)]));
      const mOvr = new Map(ids.map((x, k) => [x, n.men[k].ovr]));
      out = draftWith(out, rec, n.side, { squad: benchSorted(placed, h.labels(side), { ...h, pos: (x) => mine.get(x) || h.pos?.(x), ovr: (x) => (mOvr.has(x) ? mOvr.get(x) : h.ovr?.(x)) }) }, "teams"); }
    return { errors: [], d: out };
  }
  if (n.what === "leagues") {
    // The league, then each club with its new men, then the men and managers it takes leaving their old clubs.
    add.leagues.push(leagueRecord({ id: nextId([...(next.leagues || []), ...add.leagues], "l"), name: n.name, nation: n.nation, tier: n.tier,
      cup: n.cup || null, listed: true }));
    const { clubOf, mgrClubOf } = placesOf(next), everyone = () => [...next.players, ...add.players];
    for (const c of n.clubs) {
      const squad = padPlaces(c.squad).map(v => {
        if (!isNew(v)) return v || null;
        const id = nextId(everyone(), "p");
        add.players.push({ id, name: v.name, ...sur(v), nat: v.nat, ovr: v.ovr, born: v.born, pos: posList(v.pos), ...(v.badges?.length ? { badges: badgeOrder(v.badges) } : null), ...(gradOk(v.grad) ? { grad: v.grad } : null) });
        return id;
      });
      let manager = null, style = "Balanced";
      if (isNew(c.manager)) {
        manager = nextId([...next.managers, ...add.managers], "m"); style = styleName(c.manager.style) || "Balanced";
        add.managers.push({ id: manager, name: c.manager.name, ...sur(c.manager), nat: c.manager.nat, ovr: c.manager.ovr, born: c.manager.born, style });
      } else if (c.manager) {
        manager = c.manager;
        const side = next.teams.find(t => teamKey(t) === mgrClubOf.get(manager)), m = next.managers.find(x => x.id === manager);
        style = side?.style || styleName(m?.style) || "Balanced";
      }
      // A side is worth its starting eleven (14 October 2026: "Team OVRs should only use starting XI").
      const ratings = squad.slice(0, 11).filter(Boolean).map(pid => everyone().find(p => p.id === pid)?.ovr || 0);
      add.teams.push({ id: nextId([...next.teams, ...add.teams], "t"), file: n.nation, nation: n.nation, at: "", code: c.code, name: c.name,
        ovr: (ratings.reduce((a, b) => a + b, 0) / Math.max(1, ratings.length)).toFixed(1), style, formation: c.formation, timeWasting: TIME_WASTING.includes(c.timeWasting) ? c.timeWasting : "Never",
        gkPassing: "Short", dlBehavior: "No Instruction", manager, squad, home: c.home, away: c.away, location: c.location, stadium: c.stadium, group: n.name });
    }
    out = { ...out, add };
    for (const c of n.clubs) {
      for (const pid of c.squad.filter(v => typeof v === "string")) {
        const at = clubOf.get(pid); if (!at) continue;
        const t = applyDraft(rec, out).teams.find(x => teamKey(x) === at);
        out = draftWith(out, rec, at, { squad: without(squadIds(t), pid, h.labels(t), h.fit, h.ovr, h.pos) }, "teams");
      }
      if (typeof c.manager === "string" && mgrClubOf.get(c.manager)) out = draftWith(out, rec, mgrClubOf.get(c.manager), { manager: null }, "teams");
    }
    return { errors: [], d: out };
  }
  // A new club goes on the sheet its league's clubs are on.
  const clubs = next.teams.filter(t => !isNational(t) && t.nation === n.nation), file = (clubs.find(t => t.group === n.group) || clubs[0]).file;
  const id = nextId(next.teams, "t");
  const { clubOf, mgrClubOf } = placesOf(next), mgrNew = isNew(n.manager);
  const mgrSide = n.manager && !mgrNew ? next.teams.find(t => teamKey(t) === mgrClubOf.get(n.manager)) : null;
  const mgrRec = n.manager && !mgrNew ? next.managers.find(m => m.id === n.manager) : null;
  const style = mgrSide?.style || styleName(mgrNew ? n.manager.style : mgrRec?.style) || "Balanced";
  let manager = mgrNew ? null : n.manager || null;
  if (mgrNew) { manager = nextId([...next.managers, ...add.managers], "m");
    add.managers.push({ id: manager, name: n.manager.name, ...sur(n.manager), nat: n.manager.nat, ovr: n.manager.ovr, born: n.manager.born, style }); }
  // Its new men first, each a record of his own in his place.
  const squad = padPlaces(n.squad).map(v => { if (!isNew(v)) return v || null; const pid = nextId([...next.players, ...add.players], "p");
    add.players.push({ id: pid, name: v.name, ...sur(v), nat: v.nat, ovr: v.ovr, born: v.born, pos: posList(v.pos), ...(v.badges?.length ? { badges: badgeOrder(v.badges) } : null), ...(gradOk(v.grad) ? { grad: v.grad } : null) }); return pid; });
  const ovrs = squad.slice(0, 11).filter(Boolean).map(pid => [...next.players, ...add.players].find(p => p.id === pid)?.ovr || 0);
  const team = { id, file, nation: n.nation, at: "", code: n.code, name: n.name, ovr: (ovrs.reduce((a, b) => a + b, 0) / Math.max(1, ovrs.length)).toFixed(1),
                 style, formation: n.formation, timeWasting: TIME_WASTING.includes(n.timeWasting) ? n.timeWasting : "Never", gkPassing: "Short", dlBehavior: "No Instruction",
                 manager, squad, home: n.home, away: n.away, location: n.location, stadium: n.stadium, group: n.group };
  add.teams.push(team); out = { ...out, add };
  for (const pid of n.squad.filter(v => typeof v === "string")) { const at = clubOf.get(pid); if (!at) continue;
    const t = applyDraft(rec, out).teams.find(x => teamKey(x) === at);
    out = draftWith(out, rec, at, { squad: without(squadIds(t), pid, h.labels(t), h.fit, h.ovr, h.pos) }, "teams"); }
  if (mgrSide) out = draftWith(out, rec, teamKey(mgrSide), { manager: null }, "teams");
  return { errors: [], d: out, id };
}

// The men a request holds: locked against every other change until it is settled.
const menLocks = (r) => [...(r.ins || []).map(m => (m.kind === "manager" ? "m:" : "p:") + m.id), ...(r.outs || []).map(m => "p:" + m.id),
  ...(r.rec?.squad || []).filter(v => typeof v === "string").map(id => "p:" + id), ...(typeof r.rec?.manager === "string" ? ["m:" + r.rec.manager] : []),
  ...(r.rec?.clubs || []).flatMap(c => [...(c.squad || []).filter(v => typeof v === "string").map(id => "p:" + id),
    ...(typeof c.manager === "string" ? ["m:" + c.manager] : [])])];

// WHAT A SAVED CART BECOMES. Returns { scope, errors, apply, requests }: `apply` is the part that goes live now (a
// draft), `requests` the parts waiting on someone's answer. A cart with any error applies nothing.
// THE SEAL (src/data/worlds.js). Whatever a save or an answer would put live is sealed first: its new men are given their
// universe, and nothing goes in that would put a man, a manager or a nationality of one universe in the other. An offer
// or a trade between sides of the two is refused when it is asked, since nobody could ever accept it.
const sealed = (rec, out) => { if (!out.apply || out.errors?.length) return out;
  const z = sealDraft(rec, out.apply, applyDraft); return z.problems.length ? { ...out, errors: z.problems, apply: null } : { ...out, apply: z.d }; };
export function planSave(rec, editors, pending, login, cart, ...rest) {
  // A cart's names are tidied before anything is judged (src/data/schema.js tidyDraft): a stray space is no refusal.
  const plan = sealed(rec, planSave0(rec, editors, pending, login, tidyDraft(cart), ...rest));
  if (plan.errors.length) return { scope: plan.scope, errors: plan.errors, apply: null, requests: [] };
  const over = keeperProblems(rec, plan.scope, plan.apply, plan.requests, plan.money || []);
  if (over.length) return { scope: plan.scope, errors: over, apply: null, requests: [] };
  const natW = nationWorlds(rec.teams), by = new Map(rec.teams.map(t => [teamKey(t), t])), bad = [];
  for (const r of plan.requests || []) { const ws = new Set([r.team, r.other, ...(r.sides || [])].filter(k => by.has(k)).map(k => teamWorld(by.get(k), natW)));
    if (ws.size > 1) bad.push(`${r.teamName}: ${[...ws].map(w => WORLD_NAME[w]).join(" and ")} never trade`); }
  return bad.length ? { scope: plan.scope, errors: bad, apply: null, requests: [] } : plan;
}
function planSave0(rec, editors, pending, login, cart, h, now = new Date().toISOString(), newId = () => crypto.randomUUID().slice(0, 8)) {
  const scope = scopeOf(editors, login, h?.world), over = scope.role === "overseer";
  const none = { scope, errors: [], apply: null, requests: [] };
  if (scope.role === "viewer") return { ...none, errors: ["Not an approved editor"] };
  const group = (g) => g == null || (typeof g === "object" && !Array.isArray(g) && Object.values(g).every(p => p && typeof p === "object" && !Array.isArray(p)));
  const list = (l) => l == null || (Array.isArray(l) && l.every(x => x && typeof x === "object" && !Array.isArray(x)));
  if (!cart || typeof cart !== "object" || !["players", "managers", "teams", "leagues"].every(k => group(cart[k])) || !list(cart.trades) || !list(cart.deals) || !list(cart.new) || cart.add
      || Object.values(cart.teams || {}).some(p => "squad" in p && !Array.isArray(p.squad))) return { ...none, errors: ["Not a cart"] };
  const draft = { v: 1, ...(cart.managers ? { managers: cart.managers } : null), ...(cart.leagues ? { leagues: cart.leagues } : null), teams: cart.teams || {},
    players: cart.players || {} };
  const changes = draftChanges(rec, draft), trades = cart.trades || [], deals = cart.deals || [], news = cart.new || [];
  // PORTRAITS ARE MADE ON REQUEST (the user, 25 November 2026: "Portraits are generated by request"): an editor asks for
  // one of their own men's portrait, or a new man's with him; the overseer makes it, and his Accept says it is done.
  const portraits = Array.isArray(cart.portraits) ? cart.portraits.filter(x => x && typeof x === "object") : [];
  if (cart.portraits != null && !Array.isArray(cart.portraits)) return { ...none, errors: ["Not a cart"] };
  if (!changes.length && !trades.length && !deals.length && !news.length && !portraits.length) return none;
  const errors = [], teamBy = new Map(rec.teams.map(t => [teamKey(t), t])), leagueBy = new Map((rec.leagues || []).map(l => [l.id, l]));
  // What waits on an open request: the men it names, or, for a request filed before men were locked, whole sides.
  const open = (pending || []).filter(r => !r.declined);
  const lockedSides = new Set(open.flatMap(r => (r.locks || []).filter(l => !/^[pmk]:/.test(l))));
  const lockedMen = new Set(open.flatMap(r => (r.locks || []).filter(l => /^[pmk]:/.test(l))));
  const { clubOf, mgrClubOf } = placesOf(rec);
  const nextAll = applyDraft(rec, draft);
  const playerBy = new Map(rec.players.map(r => [r.id, r])), mgrBy = new Map(rec.managers.map(r => [r.id, r]));
  const who = (k) => (k.startsWith("k:") ? pickName(k.split(":")[1], k.split(":")[2]) : k.startsWith("m:") ? mgrBy.get(k.slice(2))?.name : playerBy.get(k.slice(2))?.name) || k.slice(2);

  // Every man and manager who changes club in the patches, and every man in a changed squad.
  const moves = [];
  for (const c of changes.filter(c => c.kind === "teams" && c.field === "squad")) {
    const t = teamBy.get(c.id), joined = c.to.filter(x => x && !c.from.includes(x)), left = c.from.filter(x => x && !c.to.includes(x));
    for (const id of [...joined, ...left]) if (lockedMen.has("p:" + id)) errors.push(`${who("p:" + id)}: waiting on a request`);
    for (const id of joined) {
      if (isNational(t)) {
        if (!over && playerBy.get(id)?.nat !== t.code) errors.push(`${t.name.trim()}: ${playerBy.get(id)?.name || id} is not a ${t.name.trim()} national`);
        continue;                                                     // a call-up moves nobody
      }
      const from = clubOf.get(id) || null;
      if (from !== c.id) moves.push({ kind: "player", id, from, to: c.id });
    }
  }
  for (const c of changes.filter(c => c.kind === "teams" && c.field === "manager")) {
    for (const id of [c.from, c.to]) if (id && lockedMen.has("m:" + id)) errors.push(`${who("m:" + id)}: waiting on a request`);
    if (!c.to) continue;
    const t = teamBy.get(c.id), from = mgrClubOf.get(c.to);
    if (!isNational(t) && from && from !== c.id) moves.push({ kind: "manager", id: c.to, from, to: c.id });
  }

  errors.push(...valueProblems(rec, nextAll, changes));
  // A club removed (the overseer's) while an offer or request still names it, or holds one of its men, would break it.
  for (const c of changes.filter(c => c.kind === "teams" && c.field === "removed" && c.to)) {
    const t = teamBy.get(c.id), held = [...squadIds(t), idOf(t.manager)].filter(Boolean);
    if (open.some(r => r.team === c.id || r.other === c.id || (r.sides || []).includes(c.id) || r.rec?.side === c.id)
        || held.some(id => lockedMen.has("p:" + id) || lockedMen.has("m:" + id))) errors.push(`${c.name}: waiting on a request`);
  }

  // What may be touched at all, and what an editor sends to the overseer.
  const details = new Map();                                          // team -> { code, stadium, location } asked for
  const posAsks = new Map();                                          // player -> the positions asked for
  const myMan = (id) => scope.nations.includes(playerBy.get(id)?.nat) || owns(scope, teamBy.get(clubOf.get(id)))
    || rec.teams.some(t => isNational(t) && owns(scope, t) && squadIds(t).includes(id));
  const mgrStyle = (id) => { const at = mgrClubOf.get(id); return at ? teamBy.get(at).style : mgrBy.get(id)?.style || null; };
  for (const c of changes) {
    // A league's name, tier and cup are its nation's editors' to change outright.
    if (c.kind === "leagues") { if (!over && !clubNations(scope).includes(leagueBy.get(c.id)?.nation)) errors.push(`${c.name}: not one of your leagues`); continue; }
    // An editor asks the overseer to change a player's positions: one of their nation's, or a man at one of their sides.
    if (c.kind === "players" && c.field === "pos" && !over) { if (!myMan(c.id)) errors.push(`${c.name}: not one of your players`); else posAsks.set(c.id, c.to); continue; }
    if ((c.kind === "players" || c.kind === "managers") && !over) { errors.push(`${c.name}: a ${c.kind === "players" ? "player" : "manager"}'s record is the overseer's to change`); continue; }
    if (c.kind !== "teams" || over) continue;
    const t = teamBy.get(c.id);
    if (!owns(scope, t)) {
      // Another owner's club, changed only by the men leaving it for this editor's clubs within the cart: the selling
      // side of a move made outright. That is a trade's to make now.
      errors.push(`${c.name}: not one of your teams`); continue;
    }
    if (lockedSides.has(c.id)) errors.push(`${c.name}: waiting on a request`);
    if (BY_REQUEST.has(c.field)) {
      if (c.field === "code" && isNational(t)) errors.push(`${c.name}: a national side's code is the overseer's to change`);
      else details.set(c.id, { ...(details.get(c.id) || {}), [c.field]: c.to });
      continue;
    }
    if (!EDITOR_TEAM_FIELDS.has(c.field)) { errors.push(`${c.name}: ${c.field} is the overseer's to change`); continue; }
    // A side's style follows its manager: it changes only with him, to his.
    if (c.field === "style") { const m = idOf(nextAll.teams.find(x => teamKey(x) === c.id)?.manager);
      if (!(m && m !== idOf(t.manager) && c.to === mgrStyle(m))) errors.push(`${c.name}: a side's style follows its manager`); }
  }
  // A man moved outright: a free signing, or between this person's own clubs (the cart must take him off the old one).
  // A man at another nation's club comes by a trade.
  for (const m of moves) {
    const name = m.kind === "player" ? playerBy.get(m.id)?.name : mgrBy.get(m.id)?.name;
    if (m.kind === "player" && playerBy.get(m.id)?.retired) { errors.push(`${name} has retired`); continue; }
    if (!m.from) continue;
    const from = teamBy.get(m.from), fromNext = nextAll.teams.find(t => teamKey(t) === m.from);
    if (!over && !owns(scope, from)) { errors.push(`${name} is at ${from.name.trim()}: ask for him with a trade`); continue; }
    if (!fromNext) continue;                                          // a club removed in the same cart holds nobody
    if (m.kind === "player" && squadIds(fromNext).includes(m.id)) errors.push(`${name} would be at two clubs: take him out of ${from.name.trim()} too`);
    if (m.kind === "manager" && idOf(fromNext.manager) === m.id) errors.push(`${name} already manages ${from.name.trim()}: change their manager too`);
  }

  // The part that goes live now: the patches less the changes sent to the overseer.
  let live = { v: 1, players: over ? draft.players : {}, ...(draft.managers ? { managers: draft.managers } : null), ...(draft.leagues ? { leagues: draft.leagues } : null),
               teams: Object.fromEntries(Object.entries(draft.teams).map(([k, p]) => [k, details.has(k) ? Object.fromEntries(Object.entries(p).filter(([f]) => !BY_REQUEST.has(f))) : p])
                 .filter(([, p]) => Object.keys(p).length)) };
  // The squads are checked once, after the new men take their places below: checked here, a place a new man is about to
  // fill reads as a hole in the eleven (user, 5 December 2026: "The starting XI has an empty place" on a side of new men).
  const touched = new Set(Object.keys(live.teams));

  const requests = [], base = { by: scope.login, at: now, approved: [] };
  for (const [k, patch] of details) {
    const t = teamBy.get(k);
    requests.push({ ...base, id: newId(), kind: "details", team: k, teamName: t.name.trim(), patch, needs: { [OVERSEER]: editors?.overseers || [] }, locks: [] });
  }
  for (const [id, pos] of posAsks)
    requests.push({ ...base, id: newId(), kind: "pos", player: id, teamName: playerBy.get(id)?.name || id, patch: { pos }, needs: { [OVERSEER]: editors?.overseers || [] }, locks: [] });
  // A portrait asked for: one of this editor's own men, or a new man in this cart (by his name and side). The overseer
  // makes his own, so his asks file nothing.
  const portraitAsk = (player, name, side) => requests.push({ ...base, id: newId(), kind: "portrait", player, teamName: name, ...(side ? { side } : null),
    needs: { [OVERSEER]: editors?.overseers || [] }, locks: [] });
  if (!over) {
    for (const x of portraits) { const p = playerBy.get(x.player);
      if (!p || p.retired) { errors.push("A portrait is asked for a man who is not there"); continue; }
      if (!myMan(p.id)) { errors.push(`${p.name}: not one of your players`); continue; }
      if ((pending || []).some(r => r.kind === "portrait" && r.player === p.id && !r.declined)) continue;
      portraitAsk(p.id, p.name, null); }
    for (const n of news) {
      if (n.what === "players" && n.portrait && text(n.name, 60)) portraitAsk(null, n.name, n.side || null);
      if (n.what === "batch") for (const m of n.men || []) if (m?.portrait && text(m.name, 60)) portraitAsk(null, m.name, n.side || null);
    }
  }

  // Trades: the other nation answers; the overseer's go live as they stand.
  const h2 = h;
  for (const tr of trades) {
    const A = teamBy.get(tr.side), B = teamBy.get(tr.other);
    if (!A || !B || !Array.isArray(tr.ins) || !Array.isArray(tr.outs)) { errors.push("Not a trade"); continue; }
    const label = `${A.name.trim()} and ${B.name.trim()}`;
    if (isNational(A) || isNational(B)) { errors.push(`${label}: trades are between clubs`); continue; }
    if (!owns(scope, A)) { errors.push(`${A.name.trim()}: not one of your teams`); continue; }
    if (!over && owns(scope, B)) { errors.push(`${label}: both are yours, so move him outright`); continue; }
    if (!over && h.money?.books.has(tr.side) && h.money.books.has(tr.other)) { errors.push(`${label}: make it a deal on Trades`); continue; }
    if (!tr.ins.length && !tr.outs.length) { errors.push(`${label}: a trade moves somebody`); continue; }
    const men = menLocks(tr);
    for (const l of men) if (lockedMen.has(l)) errors.push(`${who(l)}: waiting on a request`);
    for (const m of tr.ins) if ((m.kind === "player" ? playerBy : mgrBy).get(m.id)?.retired) errors.push(`${who((m.kind === "player" ? "p:" : "m:") + m.id)} has retired`);
    // Whether it would fit both squads as they will stand once this cart is in.
    const fit = tradeDraft(rec, live, tr, h2);
    if (fit.errors.length) { errors.push(...fit.errors.map(e => `${label}: ${e}`)); continue; }
    if (over) { live = fit.d; for (const k of [tr.side, tr.other]) touched.add(k); continue; }
    requests.push({ ...base, id: newId(), kind: "trade", team: tr.side, teamName: A.name.trim(), other: tr.other, otherName: B.name.trim(),
      ins: tr.ins.map(m => ({ kind: m.kind === "manager" ? "manager" : "player", id: m.id })), outs: tr.outs.map(m => ({ kind: "player", id: m.id })),
      needs: { [tr.other]: ownersOf(editors, B) }, locks: men });
  }

  // DEALS (src/data/deals.js), between any number of clubs: live at once when this person answers for every club in it
  // (free agency needs nobody); otherwise an offer, which each other club's editors accept, the same version for all. The
  // overseer's go live unless he sends one as an offer, which then waits on every club whose nation has another editor.
  // THE MONEY (src/data/deals.js dealMoney; the user, 28 November 2026): a deal's fees, cash, loans and picks are judged
  // against the books as the deals before it in this save left them (h.money, from the registry server; the app passes
  // its own reading so the same refusals show before a save). What went live is handed back as `money`.
  const dealt = new Set(), fin = finCopy(h.money), monies = [], dealMen = new Set();
  const answers = (k) => { const t = teamBy.get(k);
    return over ? scope.nations.includes(nationOf(t)) || !ownersOf(editors, t).some(u => lc(u) !== lc(scope.login)) : owns(scope, t); };
  for (const dl of deals) {
    const sides = dealSides(dl);
    if (!sides.length || !Array.isArray(dl.moves) || sides.some(k => !teamBy.get(k))) { errors.push("Not a deal"); continue; }
    const A = teamBy.get(sides[0]);
    if (!owns(scope, A)) { errors.push(`${A.name.trim()}: not one of your teams`); continue; }
    for (const l of dealLocks(dl)) if (lockedMen.has(l)) errors.push(`${who(l)}: waiting on a request`);
    const fit = dealPlan(rec, live, { sides, moves: dl.moves }, h);
    if (fit.errors.length) { errors.push(...fit.errors); continue; }
    const parts = [sides[0], ...fit.parts.filter(k => k !== sides[0])];
    // A man due back from a loan goes home on either club's word: nobody else is asked.
    const loose = dealMoney(rec, fit, fin), home = loose.back.length > 0 && loose.back.length === fit.moves.length;
    const ask = home || (over && !dl.offer) ? [] : parts.filter(k => k !== sides[0] && !answers(k));
    if (over && dl.offer && !ask.length) { errors.push(`Nobody else answers for ${parts.slice(1).map(k => teamBy.get(k).name.trim()).join(" or ") || "it"}: apply it now`); continue; }
    // One person answering for every club in it sets both ends of a fee, so what each club gives is held to what it gets.
    const pay = !over && !ask.length && !home ? dealMoney(rec, fit, fin, { banded: true }) : loose;
    if (pay.errors.length) { errors.push(...pay.errors); continue; }
    if (!ask.length) { live = fit.d; for (const k of fit.parts) dealt.add(k); for (const m of fit.moves) if (m.id) dealMen.add(m.id);
      if (pay.any) { const e = dealEffect(fit, pay); monies.push(e); spend(fin, e); } continue; }
    const moves = dealOut(fit.moves);
    requests.push({ ...base, id: newId(), kind: "deal", team: sides[0], teamName: A.name.trim(), sides: parts,
      names: Object.fromEntries(parts.map(k => [k, teamBy.get(k).name.trim()])), moves, rounds: 1,
      needs: Object.fromEntries(ask.map(k => [k, ownersOf(editors, teamBy.get(k))])), locks: dealLocks({ moves }) });
  }

  // New records: the overseer answers an editor's; the overseer's own go straight in.
  const sideNow = (k) => (k ? applyDraft(rec, live).teams.find(t => teamKey(t) === k) : null);
  for (const n of news) {
    // Checked against the records as they will stand once this cart is in: a place it opens is a place he can take.
    const probs = newProblems(applyDraft(rec, live), n, scope, over, h);
    if (probs.length) { errors.push(...probs); continue; }
    const fields = Object.fromEntries(Object.entries(n).filter(([f]) => f !== "id"));
    const make = (f) => { const made = createDraft(rec, live, f, h); if (made.errors.length) { errors.push(...made.errors); return false; }
      live = made.d; for (const t of live.add?.teams || []) touched.add(teamKey(t)); if (f.side) dealt.add(f.side); return true; };
    if (over) { make(fields); continue; }
    // An editor's new man at or under his side's level goes in now; a list's men who pass go in now, the rest wait.
    if (n.what === "players" && n.side && liveNewMan(sideNow(n.side), fields, h)) { make(fields); continue; }
    if (n.what === "batch" && n.side) {
      const T = sideNow(n.side), pass = (fields.men || []).filter(m => liveNewMan(T, m, h)), rest = (fields.men || []).filter(m => !pass.includes(m));
      if (pass.length && !make({ ...fields, men: pass })) continue;
      if (!rest.length) continue;
      fields.men = rest;
    }
    requests.push({ ...base, id: newId(), kind: "new", what: n.what, teamName: n.name, rec: fields, needs: { [OVERSEER]: editors?.overseers || [] }, locks: menLocks({ rec: fields }) });
  }
  errors.push(...squadProblems(rec, applyDraft(rec, live), new Set([...touched, ...dealt]), h));
  // A MOVE BETWEEN CLUBS IS A DEAL (the same day): an editor moving a man from one club with books to another outside a
  // deal would skip its fee, and a man away on loan is nobody's to move.
  if (!over && fin && !errors.length) for (const m of tradeMoves(rec, applyDraft(rec, live))) {
    if (m.kind !== "player" || dealMen.has(m.id)) continue;
    if ((fin.loans || []).some(l => l.id === m.id)) errors.push(`${who("p:" + m.id)} is on loan`);
    else if (m.from && m.to && fin.books.has(m.from) && fin.books.has(m.to)) errors.push(`${who("p:" + m.id)}: a move between clubs is a deal now, made on Trades`);
  }
  // A man who has played a season goes to no club whose league has not filed it (Moukden and Kirin, 29 November 2026): a free
  // agent signed outside a deal included. `played` is on his record, `filed` on the league's.
  if (!errors.length && rec.leagues?.length) { const nx = applyDraft(rec, live), byK = new Map(nx.teams.map(t => [teamKey(t), t])), pB = new Map(nx.players.map(p => [p.id, p]));
    for (const m of tradeMoves(rec, nx)) { const t = m.kind === "player" && m.to ? byK.get(m.to) : null, p = t && pB.get(m.id);
      if (!p?.played || isNational(t) || t.file === "MISC") continue;
      const f = nx.leagues.find(l => clubInLeague(l, t))?.filed || 0;
      if (p.played > f) errors.push(`${p.name} has played ${p.played}: ${t.name.trim()}'s league has not filed it`); } }
  if (errors.length) return { ...none, errors: [...new Set(errors)] };
  return { scope, errors: [], apply: draftSizeOf(live) ? live : null, requests, money: monies };
}
const draftSizeOf = (d) => ["players", "managers", "teams", "leagues"].reduce((n, k) => n + Object.keys(d[k] || {}).length + (d.add?.[k]?.length || 0), 0);

// SETTLING A REQUEST. action: "accept" | "decline" | "withdraw" | "counter"; `extra` carries the overseer's edits to a new
// record, the note a decline sends back, and a counter's deal (moves, sides) with every other request (others), whose men
// it may not take. Returns { errors, done, apply, request }: `request` is the request as it now stands (null once gone; a
// declined one stays, with its note, until its maker dismisses it), `apply` the draft to go live when the last answer is
// in. A counter is the deal changed by a club it waits on, from that club's side: the new version, which every other club
// then accepts again.
export function settleRequest(rec, editors, request, login, ...rest) {
  // A request is in the universe it reaches into; one reaching both is no universe overseer's to answer.
  const ws = requestWorlds(rec, request), world = ws.length === 1 ? ws[0] : undefined, scope = scopeOf(editors, login, world);
  const s = sealed(rec, settleRequest0(rec, editors, request, login, world, ...rest));
  if (s.errors?.length) return s;
  const over = keeperProblems(rec, scope, s.apply, s.request ? [s.request] : [], s.money ? [s.money] : []);
  return over.length ? { errors: over } : s;
}
function settleRequest0(rec, editors, request, login, world, action, h, extra = {}) {
  const scope = scopeOf(editors, login, world), over = scope.role === "overseer";
  const teamBy = new Map(rec.teams.map(t => [teamKey(t), t]));
  const answersFor = Object.keys(request.needs || {}).filter(k => over || (k !== OVERSEER && owns(scope, teamBy.get(k))));
  if (action === "withdraw") {
    if (!over && lc(login) !== lc(request.by)) return { errors: ["Only the person who asked can withdraw it"] };
    return { errors: [], done: true, apply: null, request: null };
  }
  if (request.declined) return { errors: ["Already declined"] };
  if (!answersFor.length) return { errors: ["Not yours to answer"] };
  if (action === "counter") {
    if (request.kind !== "deal" || !Array.isArray(extra.moves)) return { errors: ["Only an offer can be countered"] };
    const mine = answersFor.find(k => k !== request.team) || answersFor[0];
    const sides = [mine, ...dealSides({ sides: Array.isArray(extra.sides) && extra.sides.length ? extra.sides : request.sides }).filter(k => k !== mine)];
    if (sides.some(k => !teamBy.get(k))) return { errors: ["Not a deal"] };
    const held = new Set((extra.others || []).filter(r => r.id !== request.id && !r.declined).flatMap(r => (r.locks || []).filter(l => /^[pmk]:/.test(l))));
    const busy = dealLocks({ moves: extra.moves }).filter(l => held.has(l));
    if (busy.length) return { errors: busy.map(l => `${l.startsWith("k:") ? pickName(l.split(":")[1], l.split(":")[2]) : (l.startsWith("m:") ? rec.managers : rec.players).find(x => x.id === l.slice(2))?.name || l.slice(2)}: waiting on a request`) };
    const fit = dealPlan(rec, null, { sides, moves: extra.moves }, h);
    if (fit.errors.length) return { errors: fit.errors };
    const pay = dealMoney(rec, fit, h.money || null);
    if (pay.errors.length) return { errors: pay.errors };
    const parts = [mine, ...fit.parts.filter(k => k !== mine)];
    const answers = (k) => { const t = teamBy.get(k);
      return over ? scope.nations.includes(nationOf(t)) || !ownersOf(editors, t).some(u => lc(u) !== lc(scope.login)) : owns(scope, t); };
    const ask = parts.filter(k => k !== mine && !answers(k));
    if (!ask.length) return { errors: ["Nobody else answers for this deal: accept it instead"] };
    const moves = dealOut(fit.moves);
    return { errors: [], done: false, apply: null, request: { ...request, team: mine, teamName: teamBy.get(mine).name.trim(), sides: parts,
      names: Object.fromEntries(parts.map(k => [k, teamBy.get(k).name.trim()])), moves, by: scope.login, at: new Date().toISOString(),
      rounds: (request.rounds || 1) + 1, needs: Object.fromEntries(ask.map(k => [k, ownersOf(editors, teamBy.get(k))])), approved: [], locks: dealLocks({ moves }) } };
  }
  // A deal is checked at every accept, not just the last: one that no longer fits cannot be agreed to.
  let dealFit = null, dealPay = null;
  if (request.kind === "deal" && action === "accept") {
    dealFit = dealPlan(rec, null, { sides: request.sides, moves: request.moves }, h);
    if (dealFit.errors.length) return { errors: dealFit.errors };
    // And so is its money: a club that can no longer pay cannot agree to.
    dealPay = dealMoney(rec, dealFit, h.money || null);
    if (dealPay.errors.length) return { errors: dealPay.errors };
  }
  if (action === "decline") {
    if (!request.kind) return { errors: [], done: true, apply: null, request: null };
    const note = text(extra.note, 200, true) ? extra.note : "";
    return { errors: [], done: true, apply: null, request: { ...request, declined: { by: scope.login, at: new Date().toISOString(), note } } };
  }
  const approved = [...new Set([...request.approved, ...answersFor])];
  if (Object.keys(request.needs).some(k => !approved.includes(k))) return { errors: [], done: false, apply: null, request: { ...request, approved } };

  if (request.kind === "details") {
    const t = teamBy.get(request.team);
    if (!t) return { errors: ["The team is gone"] };
    const d = draftWith(null, rec, request.team, request.patch, "teams"), next = applyDraft(rec, d);
    const probs = valueProblems(rec, next, draftChanges(rec, d));
    return probs.length ? { errors: probs } : { errors: [], done: true, apply: d, request: null };
  }
  // A portrait asked for: Accept says it is made; nothing in the records changes.
  if (request.kind === "portrait") return { errors: [], done: true, apply: null, request: null };
  if (request.kind === "pos") {
    if (!rec.players.some(p => p.id === request.player)) return { errors: ["The player is gone"] };
    const d = draftWith(null, rec, request.player, request.patch, "players"), probs = valueProblems(rec, applyDraft(rec, d), draftChanges(rec, d));
    return probs.length ? { errors: probs } : { errors: [], done: true, apply: d, request: null };
  }
  if (request.kind === "deal") {
    const problems = squadProblems(rec, applyDraft(rec, dealFit.d), new Set(dealFit.parts), h);
    return problems.length ? { errors: problems } : { errors: [], done: true, apply: dealFit.d, request: null, money: dealPay.any ? dealEffect(dealFit, dealPay) : null };
  }
  if (request.kind === "trade") {
    const r = tradeDraft(rec, null, { side: request.team, other: request.other, ins: request.ins, outs: request.outs }, h);
    if (r.errors.length) return { errors: r.errors };
    const problems = squadProblems(rec, applyDraft(rec, r.d), new Set([request.team, request.other]), h);
    return problems.length ? { errors: problems } : { errors: [], done: true, apply: r.d, request: null };
  }
  if (request.kind === "new") {
    const n = { ...request.rec, ...(over && extra.edits && typeof extra.edits === "object" ? extra.edits : null), what: request.what };
    const probs = newProblems(rec, n, scope, over, h);
    if (probs.length) return { errors: probs };
    const made = createDraft(rec, null, n, h);
    if (made.errors.length) return { errors: made.errors };
    const keys = new Set(Object.keys(made.d.teams || {}).concat((made.d.add?.teams || []).map(teamKey)));
    const problems = squadProblems(rec, applyDraft(rec, made.d), keys, h);
    return problems.length ? { errors: problems } : { errors: [], done: true, apply: made.d, request: null };
  }

  // A request filed before trades: the receiving team's whole change, its men from the selling clubs.
  const t = teamBy.get(request.team);
  if (!t) return { errors: ["The team is gone"] };
  for (const [f, was] of Object.entries(request.base)) {
    const now = f === "squad" ? squadIds(t) : f === "manager" ? idOf(t[f]) ?? null : t[f];
    if (JSON.stringify(now) !== JSON.stringify(was)) return { errors: [`${t.name.trim()} has changed since the request: ask again`] };
  }
  let d = draftWith(null, rec, request.team, request.patch, "teams");
  for (const m of request.moves) {
    const from = teamBy.get(m.from), cur = applyDraft(rec, d).teams.find(x => teamKey(x) === m.from);
    if (m.kind === "player") {
      if (!squadIds(from).includes(m.id)) return { errors: [`${m.fromName} no longer has that player`] };
      d = draftWith(d, rec, m.from, { squad: without(squadIds(cur), m.id, h.labels(cur), h.fit, h.ovr, h.pos) }, "teams");
    } else {
      if (idOf(from.manager) !== m.id) return { errors: [`${m.fromName} no longer has that manager`] };
      d = draftWith(d, rec, m.from, { manager: null }, "teams");
    }
  }
  const problems = squadProblems(rec, applyDraft(rec, d), new Set([request.team, ...request.moves.map(m => m.from)]), h);
  if (problems.length) return { errors: problems };
  return { errors: [], done: true, apply: d, request: null };
}
