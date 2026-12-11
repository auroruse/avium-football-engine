// THE RECORDS' SHAPE (Moukden and Kirin, 29 November 2026: "ensure that whatever the user enters they can't possibly fuck it
// up, like the surname capitalization incident, faulty club names"). One rulebook for every name and place in the records,
// read by the editor as it is typed (App.tsx), by the seal on every save and answer (src/data/worlds.js sealDraft), and by
// `node test/records.mjs check` before every deploy (.github/workflows/deploy.yml), so a hand edit or a script is held to it
// too. What is plainly a slip is put right without a word (spacing, a name typed all in capitals or all in small letters);
// what could be meant two ways is refused with the reason.
//
// A PERSON'S NAME is written "Given SURNAME": the surname in capitals, which is how every sheet, banner and tool reads it.
// It is entered in two parts, the given name and the surname as it is properly spelled ("Lánik", "van Dijk", "Strauß"),
// and the record's `name` is made from them, so the capitals cannot come out wrong. The spelling is kept in `surname` only
// when the surname's capitals do not give it back by the usual rule (titleCaseWord): "van Dijk" from VAN DIJK, "Strauß"
// from STRAUSS. Every other man's spelling is his capitals, title-cased.

// The usual rule for a surname from its capitals (App.tsx fullDisplayName and abbrevName read names through it too).
// Known Gaelic clan surnames where "Mac" is followed by its own capitalized root (MacDonald, MacKenzie): not a general
// rule, since real surnames like Machado, Machida and Macaraeg also start with "Mac" and stay plain title-case.
const MAC_SURNAMES = new Set(["macdonald", "mackenzie", "macleod", "macarthur", "macfarlane", "macgregor", "macintyre", "mackay", "macneil", "macpherson", "macqueen", "macallister", "macbride", "macdougall", "macewan", "macinnes", "macintosh", "mackinnon", "maclachlan", "maclean", "macmillan", "macnab", "macrae", "mactavish"]);
// A generational suffix is not a surname word ("Walter THURMANN III"). Bare I, V and X are initials, and XI and above
// would swallow a Xi; the test is only applied to a word written in capitals.
export const NAME_SUFFIX = /^(?:II|III|IV|VI|VII|VIII|IX)$/;
export function titleCaseWord(word) {
  if (NAME_SUFFIX.test(word)) return word;
  const capSeg = (s) => (s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : s);
  return word.split("-").map(seg => {
    let out = seg.split("'").map(capSeg).join("'");
    if (out.startsWith("Mc") && out.length > 2) out = "Mc" + capSeg(out.slice(2));
    else if (out.startsWith("Mac") && out.length > 3 && MAC_SURNAMES.has(out.toLowerCase())) out = "Mac" + capSeg(out.slice(3));
    return out;
  }).join("-");
}

// Text as the records keep it: one form of each accented letter, straight apostrophes in a person's name, single spaces,
// nothing at either end.
export const cleanText = (s) => String(s ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim();
const cleanPerson = (s) => cleanText(s).replace(/[‘’ʼ`´]/g, "'");
const hasCase = (w) => w !== w.toLowerCase() || w !== w.toUpperCase();
// The sharp s has no capital in these records ("Artur KRAUß"), so it stands in capitals as it is.
export const upperName = (s) => String(s).split("ß").map(x => x.toUpperCase()).join("ß");
export const allCaps = (w) => /\p{L}/u.test(w) && w === upperName(w) && w !== w.toLowerCase();
const allLower = (w) => w === w.toLowerCase() && w !== w.toUpperCase();
const PERSON_CHARS = /^[\p{L}\p{M}'. -]*$/u;
const WORD_START = /(^|[ -])[^\p{L}]/u;
const NAME_MAX = 60;

// A record's name in its parts: the given name, and the surname's capitals (the run of capitalised words at its end).
export function splitName(name) {
  const w = cleanPerson(name).split(" ").filter(Boolean);
  let i = w.length;
  while (i > 0 && allCaps(w[i - 1]) && !/^\p{L}\.$/u.test(w[i - 1])) i--;
  return { given: w.slice(0, i).join(" "), caps: w.slice(i).join(" ") };
}
export const surnameFromCaps = (caps) => String(caps || "").split(" ").filter(Boolean).map(titleCaseWord).join(" ");
// The surname as it is spelled, for a person record.
export const surnameOf = (r) => r?.surname || surnameFromCaps(splitName(r?.name).caps);
export const givenOf = (r) => splitName(r?.name).given;

// The two parts as typed -> { name, surname, problem }. `surname` is the spelling to keep, or null when the capitals give
// it back by themselves; `problem` says what is wrong, null when nothing is.
export function personName(givenIn, surnameIn) {
  let g = cleanPerson(givenIn), s = cleanPerson(surnameIn);
  const bad = (problem) => ({ name: null, surname: null, problem });
  if (!s) return bad("a surname");
  if (!PERSON_CHARS.test(g) || !PERSON_CHARS.test(s)) return bad("letters only");
  if (WORD_START.test(g) || WORD_START.test(s)) return bad("every word starts with a letter");
  // A part typed all in capitals or all in small letters is put the usual way; anything else is kept as typed.
  if (g && (g === upperName(g) || g === g.toLowerCase()) && hasCase(g)) g = g.split(" ").map(titleCaseWord).join(" ");
  if ((s === upperName(s) || s === s.toLowerCase()) && hasCase(s)) s = surnameFromCaps(upperName(s));
  // A given name that would read as part of the surname: a lone capital letter is an initial and takes a full stop.
  const gw = g.split(" ").filter(Boolean);
  if (gw.length && allCaps(gw[gw.length - 1]) && !/^\p{L}\.$/u.test(gw[gw.length - 1])) return bad("an initial takes a full stop");
  const name = (g ? g + " " : "") + upperName(s);
  if (name.length > NAME_MAX) return bad(`at most ${NAME_MAX} letters`);
  if (upperName(s).split(" ").some(w => !allCaps(w) && hasCase(w))) return bad("letters only");
  const back = splitName(name);
  if (back.given !== g) return bad("the given name has a word in capitals");
  return { name, surname: s === surnameFromCaps(back.caps) ? null : s, problem: null };
}

// What is wrong with a person record's name as it stands, or null.
export function personProblem(r) {
  const n = r?.name;
  if (typeof n !== "string" || !n) return "no name";
  if (n !== cleanPerson(n)) return "stray spacing or apostrophes in the name";
  if (n.length > NAME_MAX) return `a name of at most ${NAME_MAX} letters`;
  const { given, caps } = splitName(n);
  if (!caps) return "the surname goes in capitals";
  if (!PERSON_CHARS.test(n) || WORD_START.test(n)) return "letters only in a name";
  if (given && given.split(" ").some(w => allCaps(w) && !/^\p{L}\.$/u.test(w))) return "the given name has a word in capitals";
  // A NAME IS A FULL NAME, AND A NICKNAME IS ONLY SHOWN (user, 2 December 2026: "Every nicknamed player needs a full name";
  // "NICKNAME SHOULD BE DISPLAY ONLY. HE KEEPS HIS FULL NAME OTHERWISE"): the record's name is "Given SURNAME" for every
  // man, and `nick`, where he has one, is one word ("Quico").
  if (!given) return "a full name: a given name and a surname (a nickname goes in its own box)";
  if (r.nick != null && (typeof r.nick !== "string" || !r.nick || r.nick !== cleanPerson(r.nick) || /\s/.test(r.nick) || r.nick.length > 24 || !PERSON_CHARS.test(r.nick) || WORD_START.test(r.nick)))
    return "a nickname is one word of letters";
  if (r.surname != null) {
    if (typeof r.surname !== "string" || upperName(r.surname) !== caps) return "the surname's spelling does not match its capitals";
    if (r.surname === surnameFromCaps(caps)) return "the surname's spelling is kept only when the capitals do not give it";
  }
  return null;
}

// A PLACE'S NAME: a club, a league, a cup, a ground, a city. Letters, figures and the marks clubs use; written in
// ordinary capitals: not all in small letters, and not shouted (every word of five letters or more in capitals; an
// initialism like SZTE or "HVC Grunnen" is fine).
const PLACE_CHARS = /^[\p{L}\p{M}\p{N} .'’&()\/@,+-]+$/u;
export function placeProblem(v, max = 50) {
  if (typeof v !== "string" || !v) return "a name";
  if (v !== cleanText(v)) return "stray spacing";
  if (v.length > max) return `at most ${max} letters`;
  if (!PLACE_CHARS.test(v) || !/\p{L}/u.test(v)) return "letters, figures and . ' & ( ) / - only";
  if (allLower(v)) return "capitals where they belong";
  const long = v.split(/[ -]/).filter(w => (w.match(/\p{L}/gu) || []).length >= 5);
  if (long.length && long.every(allCaps)) return "not in capitals";
  return null;
}
export const placeName = (v) => cleanText(v);

// A ground as the records write it: its name, then its capacity in brackets, "Alemannisches Erdstadion (103,000)".
const STADIUM = /^(.*?)(?: \(([\d,]+)\))?$/;
export const stadiumParts = (v) => { const m = STADIUM.exec(String(v || "")); return { ground: m?.[1] || "", cap: m?.[2] ? Number(m[2].replace(/,/g, "")) : null }; };
export const stadiumText = (ground, cap) => { const g = cleanText(ground), n = Number(String(cap ?? "").replace(/[^\d]/g, ""));
  return g + (n ? ` (${n.toLocaleString("en-US")})` : ""); };
export function stadiumProblem(v) {
  if (typeof v !== "string" || !v) return "a ground";
  const { ground, cap } = stadiumParts(v), why = placeProblem(ground, 60);
  if (why) return why;
  if (cap != null && !(cap >= 100 && cap <= 250000)) return "a capacity from 100 to 250,000";
  if (v !== stadiumText(ground, cap)) return "a ground and its capacity, as Ground (12,000)";
  return null;
}

// A SIDE IS WORTH ITS STARTING ELEVEN (14 October 2026: "Team OVRs should only use starting XI"), worked out from the men
// in it whenever they or their ratings change (src/data/draft.js applyDraft), never kept apart from them.
const idIn = (v) => (v && typeof v === "object" && "id" in v ? v.id : v);
export function teamOvr(t, ovrOf) {
  const r = (t.squad || []).slice(0, 11).map(idIn).filter(Boolean).map(ovrOf).filter(x => typeof x === "number");
  return (r.reduce((a, b) => a + b, 0) / Math.max(1, r.length)).toFixed(1);
}

const HEX = /^#[0-9A-Fa-f]{6}$/;
const CODE = /^[A-Z0-9]{2,4}$/;
// Every problem with one team record (its own fields only), as short phrases.
export function teamProblems(t, ovrOf) {
  const out = [], put = (f, why) => why && out.push(`${f}: ${why}`);
  put("name", placeProblem(t.name, 40));
  if (!CODE.test(t.code || "")) out.push("code: two to four capitals or figures");
  if (!HEX.test(t.home || "")) out.push("home colour: a colour");
  if (!HEX.test(t.away || "")) out.push("away colour: a colour");
  put("stadium", stadiumProblem(t.stadium));
  if (t.location) put("city", placeProblem(t.location, 60));
  if (ovrOf && t.ovr !== teamOvr(t, ovrOf)) out.push(`rating: ${t.ovr} where its eleven make ${teamOvr(t, ovrOf)}`);
  return out;
}
export function leagueProblems(l) {
  const out = [], put = (f, why) => why && out.push(`${f}: ${why}`);
  put("name", placeProblem(l.name, 50));
  if (l.cup != null) put("cup", placeProblem(l.cup, 50));
  if (l.final != null) put("final", placeProblem(l.final, 50));
  return out;
}

// A name as two players' names are compared: accents, capitals and spacing aside. Kept by name, since every save checks
// every player's (the registry's CPU, 11 December 2026).
const folded = new Map();
const foldName = (n) => { const k = String(n || ""); let f = folded.get(k);
  if (f === undefined) { f = k.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim(); if (folded.size > 60000) folded.clear(); folded.set(k, f); }
  return f; };

// Everything wrong with these records, or with the ones `only` names ({ players, managers, teams, leagues }: sets of
// keys), as lines "<record>: <field>: <why>". Names a team shares with another of its universe, ignoring capitals, too.
export function recordProblems(rec, { only = null, teamKey = (t) => t.id, worldOf = () => "avium" } = {}) {
  const out = [], want = (k, key) => !only || only[k]?.has(key);
  const ovr = new Map((rec.players || []).map(p => [p.id, p.ovr])), ovrOf = (id) => ovr.get(id);
  for (const k of ["players", "managers"]) for (const r of rec[k] || []) if (want(k, r.id)) { const why = personProblem(r); if (why) out.push(`${r.name || r.id}: ${why}`); }
  // A player's name is his alone (user, 6 December 2026, the archive linked by record): the app joins a man's seasons,
  // stats and rating history under his name, so two players called the same would read as one.
  const fold = foldName, held = new Map();
  for (const r of rec.players || []) { const k = fold(r.name); held.set(k, (held.get(k) || 0) + 1); }
  for (const r of rec.players || []) if (want("players", r.id) && held.get(fold(r.name)) > 1) out.push(`${r.name}: another player is called that`);
  const names = new Map();
  for (const t of rec.teams || []) { const k = worldOf(t) + "|" + String(t.name || "").trim().toLowerCase(); names.set(k, [...(names.get(k) || []), t]); }
  for (const t of rec.teams || []) if (want("teams", teamKey(t))) {
    for (const why of teamProblems(t, ovrOf)) out.push(`${String(t.name || t.id).trim()}: ${why}`);
    const same = names.get(worldOf(t) + "|" + String(t.name || "").trim().toLowerCase()) || [];
    if (same.length > 1) out.push(`${String(t.name).trim()}: another side is called that`);
  }
  // A retired man is at no side, in a squad or in a dugout (user, 7 December 2026: "Why are retired managers hirable").
  // Every save is sealed through here and so is the records check, so no list or form can put one back.
  const gone = { players: new Map(), managers: new Map() };
  for (const k of ["players", "managers"]) for (const r of rec[k] || []) if (r.retired) gone[k].set(r.id, r.name);
  for (const t of rec.teams || []) for (const [id, k] of [[idIn(t.manager), "managers"], ...(t.squad || []).map(v => [idIn(v), "players"])])
    if (id && gone[k].has(id) && (want("teams", teamKey(t)) || want(k, id))) out.push(`${String(t.name || t.id).trim()}: ${gone[k].get(id)} has retired`);
  for (const l of rec.leagues || []) if (want("leagues", l.id)) for (const why of leagueProblems(l)) out.push(`${l.name || l.id}: ${why}`);
  return out;
}

// A draft with its names put the way the records keep them (the quiet fixes above): a person's name made again from its
// parts, a place's spacing tidied, a ground written as Ground (12,000). A name that cannot be read in parts (no surname in
// capitals) is left as it came, for recordProblems to refuse with its reason.
function fixPerson(r) {
  if (!r || typeof r !== "object" || typeof r.name !== "string") return r;
  const { given, caps } = splitName(r.name);
  if (!caps) return { ...r, name: cleanPerson(r.name) };
  const sur = typeof r.surname === "string" && upperName(cleanPerson(r.surname)) === caps ? r.surname : surnameFromCaps(caps);
  const p = personName(given, sur);
  if (p.problem) return { ...r, name: cleanPerson(r.name) };
  return { ...r, name: p.name, surname: p.surname };
}
function fixPlace(r, fields) {
  if (!r || typeof r !== "object") return r;
  const out = { ...r };
  for (const f of fields) if (typeof out[f] === "string") out[f] = f === "stadium" ? stadiumText(stadiumParts(cleanText(out[f])).ground, stadiumParts(cleanText(out[f])).cap) : cleanText(out[f]);
  return out;
}
const TEAM_TEXT = ["name", "stadium", "location"], LEAGUE_TEXT = ["name", "cup", "final"];
export function tidyDraft(d) {
  if (!d || typeof d !== "object") return d;
  const map = (o, f) => (o && typeof o === "object" ? Object.fromEntries(Object.entries(o).map(([k, v]) => [k, f(v)])) : o);
  const person = (v) => ("name" in (v || {}) ? (() => { const r = fixPerson(v); if (r.surname == null && !("surname" in v)) { const { surname, ...rest } = r; return { ...rest, surname: null }; } return r; })() : v);
  const out = { ...d };
  for (const k of ["players", "managers"]) if (d[k]) out[k] = map(d[k], person);
  if (d.teams) out.teams = map(d.teams, (v) => fixPlace(v, TEAM_TEXT));
  if (d.leagues) out.leagues = map(d.leagues, (v) => fixPlace(v, LEAGUE_TEXT));
  if (d.add) out.add = { ...d.add,
    ...(d.add.players ? { players: d.add.players.map(r => { const x = fixPerson(r); return x.surname ? x : (({ surname, ...rest }) => rest)(x); }) } : null),
    ...(d.add.managers ? { managers: d.add.managers.map(r => { const x = fixPerson(r); return x.surname ? x : (({ surname, ...rest }) => rest)(x); }) } : null),
    ...(d.add.teams ? { teams: d.add.teams.map(t => fixPlace(t, TEAM_TEXT)) } : null),
    ...(d.add.leagues ? { leagues: d.add.leagues.map(l => fixPlace(l, LEAGUE_TEXT)) } : null) };
  return out;
}

// The records a draft changes or adds, as recordProblems' `only`.
export function touched(rec, next, teamKey) {
  const only = {};
  for (const [k, key] of [["players", (r) => r.id], ["managers", (r) => r.id], ["teams", teamKey], ["leagues", (r) => r.id]]) {
    // A record a draft leaves alone is the same object in both (src/data/draft.js applyDraft), and is not written out.
    const was = new Map((rec[k] || []).map(r => [key(r), r])), s = new Set();
    for (const r of next[k] || []) { const o = was.get(key(r)); if (o !== r && (!o || JSON.stringify(o) !== JSON.stringify(r))) s.add(key(r)); }
    only[k] = s;
  }
  return only;
}
