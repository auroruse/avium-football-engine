// THE OVERSEER'S DRAFT: changes made in the app, kept in his browser until he publishes them. A draft is a patch over
// the records, field by field --
//   { v: 1, players: { p0001: { ovr: 86, nat: "ESU", badges: ["rapid"] } },
//           managers: { m0042: { ovr: 81 } },
//           teams: { t0123: { formation: "4-4-2", style: "Gegenpressing", manager: "m0042", squad: ["p0007", ...] } } }
// -- so it lays over whatever the records are when it is applied: the ones the page was built with, or main as it
// stands at publish. A team is keyed by its permanent ID (t0001...); a squad is its slots in order, a man's ID or null.
// Beside the patches a cart can hold trades ({ id, side, other, ins: [{ kind, id }], outs: [{ kind, id }] }) and new
// records asked for ({ id, what, ...fields }), which src/data/rules.js turns into requests; and a plan that goes live can
// add records outright (add: { players: [...], managers: [...], teams: [...], leagues: [...] }), the overseer's new ones.
// A league (src/data/leagues.js) is patched by its ID too, and a new name is carried onto every one of its clubs.
import { badgeOrder, retrait } from "./badges.js";
import { gradOk } from "./colleges.js";
import { leagueNations, leagueRecord } from "./leagues.js";
import { posList } from "./positions.js";
import { teamOvr } from "./schema.js";

export const teamKey = (t) => t.id || t.file + "|" + t.code;
const KINDS = {
  // pos is kept only for a man on no team (the position he last played, for whoever signs him); retired takes a man
  // out of play for good while his record stays. born is his date of birth, "YYYY-MM-DD" (src/data/icclock.js ages it);
  // grad the year a college player's course ends (src/data/colleges.js). hof is the year a retired man went into the Hall
  // of Fame (the overseer's to give).
  players: { fields: ["name", "surname", "nick", "ovr", "nat", "born", "grad", "badges", "pos", "retired", "hof"], key: (r) => r.id, label: (r) => r.name },
  managers: { fields: ["name", "surname", "nat", "born", "style", "ovr"], key: (r) => r.id, label: (r) => r.name },
  // timeWasting is the one tactic a side keeps of its own; group and file move a club into another league, and removed
  // takes a club out of the records (both the overseer's; its men and manager go free, its seasons stay in the archive).
  teams: { fields: ["name", "code", "home", "away", "stadium", "location", "formation", "style", "manager", "squad", "timeWasting", "group", "file", "removed"], key: teamKey,
           label: (t) => t.name.trim() },
  // legs, up, down, playoff, cwc, cws, cupLegs and cupFixed are the league's season format (src/data/leagues.js): what a season of its
  // nation is played under, set on the league's page.
  leagues: { fields: ["name", "tier", "cup", "conferences", "legs", "up", "down", "playoff", "cwc", "cws", "cwcq", "cwsq", "cupLegs", "cupFixed"], key: (l) => l.id, label: (l) => l.name },
};
export const PLAYER_FIELDS = KINDS.players.fields;
// A cell kept as the sheet wrote it ({ id, tag } or { id, raw }) is still that man.
export const idOf = (v) => v && typeof v === "object" && "id" in v ? v.id : v;
// A field as compared: badges in table order, a squad or a manager as the people it names, positions as a list.
const norm = (f, v) => f === "badges" ? badgeOrder(v) : f === "squad" ? (v || []).map(s => idOf(s) ?? null)
  : f === "manager" ? idOf(v) ?? null : f === "retired" || f === "removed" ? !!v : f === "pos" ? (Array.isArray(v) ? (v.length ? v : null) : posList(v).length ? posList(v) : null)
  : f === "born" || f === "died" || f === "cup" || f === "grad" || f === "surname" || f === "nick" || f === "hof" ? v || null : f === "conferences" ? (v?.length ? v : null) : v;
// A squad kept at sixteen in a cart from before clubs had twenty-two places is the same squad with six open ones.
const padTo = (x, n) => { const out = [...x]; while (out.length < n) out.push(null); return out; };
const same = (f, a, b) => { if (f === "squad") { const x = norm(f, a), y = norm(f, b), n = Math.max(x.length, y.length);
  return JSON.stringify(padTo(x, n)) === JSON.stringify(padTo(y, n)); }
  return JSON.stringify(norm(f, a) ?? null) === JSON.stringify(norm(f, b) ?? null); };

// One player (or manager) record in the records' own key order; born, grad, pos, badges and retired only when they say
// something.
// surname is the spelling of a surname its capitals do not give back (src/data/schema.js personName).
// nick is a nickname, only ever shown; the name stays his full name (user, 2 December 2026: Quim CASALS, shown as Quico).
export const playerRecord = (r) => ({ id: r.id, name: r.name, ...(r.surname ? { surname: r.surname } : null), ...(r.nick ? { nick: r.nick } : null), nat: r.nat, ovr: r.ovr, ...(r.born ? { born: r.born } : null),
  // A man who has died: the date, and his age stays the one he died at.
  ...(r.died ? { died: r.died } : null),
  // His universe (src/data/worlds.js), kept through every edit; no patch can set it.
  ...(r.world === "arterra" ? { world: "arterra" } : null),
  ...(gradOk(r.grad) ? { grad: r.grad } : null),
  ...(posList(r.pos).length ? { pos: posList(r.pos) } : null),
  // A manager out of work keeps the style he would bring to a side (a manager in work plays his side's).
  ...(r.style ? { style: r.style } : null),
  // A manager who played: his own player record (the two pages are one man's, each a tab of the other).
  ...(r.player ? { player: r.player } : null),
  ...(r.badges?.length ? { badges: badgeOrder(r.badges) } : null), ...(r.retired ? { retired: true } : null),
  // The Hall of Fame takes retired men only: a man back in play leaves it.
  ...(r.retired && Number.isInteger(r.hof) ? { hof: r.hof } : null) });

// How many people and teams a draft touches, with its trades, the new records it asks for and the records it adds.
export const draftSize = (d) => ["players", "managers", "teams", "leagues"].reduce((n, k) => n + Object.keys(d?.[k] || {}).length + (d?.add?.[k]?.length || 0) + (d?.drop?.[k]?.length || 0), 0)
  + (d?.trades?.length || 0) + (d?.new?.length || 0) + (d?.portraits?.length || 0);

// A patch names a squad's men, and a manager, by ID. A man the sheet wrote its own way ({ id, tag } or { id, raw }) keeps
// that cell while he stays at the side, wherever in the squad he moves; one who arrives is written from his record,
// since the cell he left was his old side's sheet's (user, 11 October 2026: saving a trade stripped the nation tags off
// three of CSKA Radagorsk's men who were not in it).
const keepCells = (was, now) => {
  const cell = new Map((was || []).filter(v => v && typeof v === "object" && v.id).map(v => [v.id, v]));
  return (now || []).map(v => (typeof v === "string" && cell.has(v) ? cell.get(v) : v));
};

// The records with the draft laid over them. Nothing in the draft that names a missing record is applied. A draft that
// undoes a save (src/data/activity.js) may also drop the records that save added: drop: { players: [ids], ... }.
export function applyDraft(rec, draft) {
  if (!draftSize(draft)) return rec;
  if (draft.drop) { const gone = (k, key = (r) => r.id) => { const ids = new Set(draft.drop[k] || []); return (rows) => (ids.size ? (rows || []).filter(r => !ids.has(key(r))) : rows); };
    const { drop, ...rest } = draft;
    const out = applyDraft(rec, rest);
    return { ...out, players: gone("players")(out.players), managers: gone("managers")(out.managers), teams: gone("teams", teamKey)(out.teams),
             ...(out.leagues ? { leagues: gone("leagues")(out.leagues) } : null) }; }
  const ps = draft.players || {}, ms = draft.managers || {}, ts = draft.teams || {};
  // A cell kept as the sheet wrote it is written fresh once what it spells out is edited: raw text carries his old
  // rating and name, so any edit to the man; a tag is his nation on that sheet, so only an edit to his nationality.
  const fresh = (book) => (v) => v && typeof v === "object" && v.id && book[v.id] && ("raw" in v || "nat" in book[v.id]) ? v.id : v;
  const fp = fresh(ps), fm = fresh(ms), add = draft.add || {}, ls = draft.leagues || {};
  // A renamed league takes its clubs with it, and keeps the name it leaves in `formerly`.
  const moved = new Map();
  const leagues = [...(rec.leagues || []).map(l => { const p = ls[l.id]; if (!p) return l;
    const n = { ...l, ...Object.fromEntries(KINDS.leagues.fields.filter(f => f in p).map(f => [f, p[f]])) };
    if (n.name !== l.name) { for (const c of leagueNations(l)) moved.set(c + "|" + l.name, n.name); n.formerly = [...(l.formerly || []), l.name].filter(x => x !== n.name); }
    return leagueRecord(n); }), ...(add.leagues || [])];
  const players = [...rec.players.map(r => ps[r.id] ? playerRecord({ ...r, ...ps[r.id] }) : r), ...(add.players || [])];
  // A side's rating is its eleven's (src/data/schema.js teamOvr), worked out again whenever its men or their ratings move.
  const rated = new Set([...Object.keys(ps).filter(id => "ovr" in ps[id]), ...(add.players || []).map(r => r.id)]);
  let ovrOf = null;
  const rerate = (t, moved) => { if (!moved && !(t.squad || []).slice(0, 11).some(v => rated.has(idOf(v)))) return t;
    ovrOf ??= ((m) => (id) => m.get(id))(new Map(players.map(r => [r.id, r.ovr])));
    const o = teamOvr(t, ovrOf); return o === t.ovr ? t : { ...t, ovr: o }; };
  return byManager({ ...rec, leagues,
    players,
    managers: [...rec.managers.map(r => ms[r.id] ? playerRecord({ ...r, ...ms[r.id] }) : r), ...(add.managers || [])],
    teams: [...rec.teams.filter(t => !ts[teamKey(t)]?.removed).map(t => {
      const p = ts[teamKey(t)];
      let n = p ? { ...t, ...Object.fromEntries(KINDS.teams.fields.filter(f => f in p).map(f => [f, p[f]])) } : t;
      if (p && "squad" in p) n = { ...n, squad: keepCells(t.squad, padTo(n.squad || [], t.squad.length)) };
      if (p && "manager" in p) n = { ...n, manager: keepCells([t.manager], [n.manager])[0] };
      if (n.squad.some(v => fp(v) !== v)) n = { ...n, squad: n.squad.map(fp) };
      if (fm(n.manager) !== n.manager) n = { ...n, manager: fm(n.manager) };
      if (moved.has(n.nation + "|" + n.group)) n = { ...n, group: moved.get(n.nation + "|" + n.group) };
      // A renamed club keeps the name it leaves in `formerly`, as a league does, so its seasons under that name stay its own.
      if (p && "name" in p && String(n.name).trim() !== String(t.name).trim()) {
        const was = [...(t.formerly || []), String(t.name).trim()].filter(x => x !== String(n.name).trim());
        n = { ...n, formerly: [...new Set(was)] }; }
      // A new code keeps the old one in `formerCodes`: the badge and the archive's figures are filed under it until
      // scripts/renames.mjs moves them over.
      if (p && "code" in p && n.code !== t.code && t.code) n = { ...n, formerCodes: [...new Set([...(t.formerCodes || []), t.code])].filter(c => c !== n.code) };
      return rerate(n, !!(p && "squad" in p));
    }), ...(add.teams || []).map(t => rerate(t, true))] }, ts);
}
// A SIDE PLAYS ITS MANAGER'S STYLE (Moukden and Kirin, 5 December 2026: "WHY can NT styled be changed, and not tied to
// the manager????"). The style is the manager's record: a style set on a side is set on its manager, and every side he
// runs plays it, a national side as much as a club. A side with no manager keeps its own; a manager with no style yet
// takes his side's.
function byManager(out, ts) {
  const style = new Map(out.managers.map(m => [m.id, m.style || null]));
  for (const t of out.teams) { const m = idOf(t.manager); if (style.has(m) && ts[teamKey(t)] && "style" in ts[teamKey(t)]) style.set(m, t.style); }
  for (const t of out.teams) { const m = idOf(t.manager); if (style.has(m) && !style.get(m) && t.style) style.set(m, t.style); }
  let n = 0;
  const managers = out.managers.map(m => (style.get(m.id) && style.get(m.id) !== m.style ? (n++, { ...m, style: style.get(m.id) }) : m));
  const teams = out.teams.map(t => { const s = style.get(idOf(t.manager)); return s && s !== t.style ? (n++, { ...t, style: s }) : t; });
  return n ? { ...out, managers, teams } : out;
}

// What the draft actually changes against these records, a row a field: { kind, id, name, field, from, to }.
export function draftChanges(rec, draft) {
  const out = [];
  for (const [kind, K] of Object.entries(KINDS)) {
    const patches = draft?.[kind] || {};
    if (!Object.keys(patches).length || !rec[kind]) continue;
    const by = new Map(rec[kind].map(r => [K.key(r), r]));
    for (const [id, patch] of Object.entries(patches)) {
      const r = by.get(id);
      if (!r) continue;
      for (const f of K.fields) if (f in patch && !same(f, r[f], patch[f]))
        out.push({ kind, id, name: K.label(r), field: f, from: norm(f, r[f]), to: norm(f, patch[f]) });
    }
  }
  return out;
}

// A draft with one record's fields set, dropping any field that is back where the records have it.
export function draftWith(draft, rec, id, fields, kind = "players") {
  const K = KINDS[kind], base = (rec[kind] || []).find(r => K.key(r) === id);
  const cur = { ...(draft?.[kind]?.[id] || {}), ...fields };
  // A man's traits follow his rating across the budget bands (badges.js retrait), always worked from his record, so
  // putting the rating back gives the traits back. Traits picked by hand in this draft are left alone.
  if (kind === "players" && base && "ovr" in fields && fields.ovr !== "" && fields.ovr != null) {
    const prev = draft?.players?.[id] || {}, had = prev.badges ?? base.badges ?? [];
    const auto = (o) => retrait(base.badges || [], base.ovr, o, base.pos, id);
    const handPicked = "badges" in prev && JSON.stringify(prev.badges) !== JSON.stringify(auto(prev.ovr ?? base.ovr));
    const untouched = !("badges" in fields) || JSON.stringify(fields.badges || []) === JSON.stringify(had);
    if (untouched && !handPicked) cur.badges = auto(fields.ovr);
  }
  for (const f of Object.keys(cur)) if (same(f, cur[f], base?.[f])) delete cur[f];
  const group = { ...(draft?.[kind] || {}) };
  if (Object.keys(cur).length) group[id] = cur; else delete group[id];
  const out = { v: 1, players: {}, ...(draft || {}), [kind]: group };
  for (const k of ["managers", "teams", "leagues"]) if (out[k] && !Object.keys(out[k]).length) delete out[k];
  return out;
}

// The records' file format: one record a line, so a change reads as a change to that line.
export const dumpRecords = (rows) => "[\n" + rows.map(r => JSON.stringify(r)).join(",\n") + "\n]\n";
