// WHO MANAGED WHOM, SEASON BY SEASON. The season archive records matches and never who managed them, so this file says
// who ran each side from 1931/32 on, the first season with player statistics (with the 1932 World Cup). Moukden and
// Kirin's rulings, 9 October 2026:
// - Every manager has run his current side or sides since tracking began, except at the sides listed here.
// - A listed side names its managers in order, each with the first season credited to him: a year (every season of that
//   year on), "after:<season>" (every season after that one), or a season (that one on). A null manager is a spell
//   nobody recorded. The last named is the side's manager now.
// - The sheets' moves of 6 September, 2 October and 5 October 2026 are real, and fall at the first season filed after
//   them: 6 September's from the 1935 World Cup, 2 and 5 October's after it. So are 9 October's, after it as well: three
//   national sides given a coach whose style fits theirs (Albers back at Kinshū; Rautinen and Sarelainen swapping
//   Tierra Arcadia and Axerfreditenshin), since a manager owns the style his sides play. So are 12 October's, after it too:
//   the Giathkik Premier League's founding clubs took two men out of work since then, Sonobe at Zoryansk Rangers and
//   Ōkōchi at Svyatogorsk Spearmen. Every other change in the sheets' history
//   is a cleanup and not canon, and so are 6 September's swaps at Spartak, Dynamo and ISS and 5 October's at Eivorie
//   (Dæltun Leah has had Eivorie throughout). 27 October's Elvester move (Tudor out for Alferinho) was Claude's pick and
//   never happened: Tudor has had Elvester throughout.
// - 20 November 2026: Alferinho is back at Nichirin for the 1936 World Cup. Kanno, who took the side while he recovered
//   from the Shin-Chukyo attack of July 1935, keeps the 1936 qualifiers.
// Seasons are public/avium/pstats folders and seasons; sides are team records (src/data/teams.json); managers are
// src/data/managers.json. test/tenures.mjs checks the three agree.
import { nationWorlds, teamWorld } from "./worlds.js";
export const TRACKED_FROM = 1932;
const SEP_1934 = "wc/1935";           // the sheets' 6 September 2026 moves
const EARLY_1935 = "after:wc/1935";   // their 2, 5 and 9 October 2026 moves
const CLOSE_1936 = "after:cwc/1936"; // the 1936 close-season review: boards sacked and hired (2 December 2026)
// The moves of 25 and 26 November 2026 (the Nichirin League's managers, Elvester's Gallican and Winscor, two ANCC sides),
// made before any 1936 club season was filed, fall at 1936; Kalaraava's of 29 November at the first season filed after it.
const NOV_1936 = "1936";
// Three national sides changed coach on 4 December 2026, after the 1937 qualifiers: Andradinu at Karjania, Kirisaki at
// Varahmehr, Onogi at Salishia. Each keeps his club.
const DEC_1936 = "after:wcq/1937";

export const MANAGER_HISTORY = [
  // National sides.
  { side: "t0065", name: "E.S.U.", spells: [["m0059", "1932"], ["m0060", "1933"]] },                    // Kanno; Van der Bilt before 1933
  { side: "t0063", name: "Nichirin", spells: [["m0061", "1932"], ["m0244", "after:wc/1933"], ["m0059", EARLY_1935], ["m0244", "after:wcq/1936"]] },
                                                                 // Tatara; Alferinho after the 1933 World Cup; Kanno; Alferinho again
  { side: "t0067", name: "Arverne", spells: [["m0041", "1932"], ["m0061", "after:wc/1933"]] },          // De Courcelles; Tatara
  { side: "t0094", name: "Salishia", spells: [[null, "1932"], ["m0041", "after:wc/1933"], ["m0170", DEC_1936]] },
                                                                                                     // nobody recorded; De Courcelles; Onogi
  { side: "t0071", name: "Karjania", spells: [["m0065", "1932"], ["m0374", DEC_1936]] },              // Appelgren; Andradinu
  { side: "t0081", name: "Varahmehr", spells: [["m0071", "1932"], ["m0171", DEC_1936]] },             // Ostovār; Kirisaki
  { side: "t0086", name: "Shashanka", spells: [[null, "1932"], ["m0059", "1933"], ["m0179", SEP_1934], ["m0193", EARLY_1935]] },
                                                                                                     // nobody recorded; Kanno from E.S.U.; Kurobe; Hvit
  { side: "t0082", name: "Kinshū", spells: [["m0007", "1932"], ["m0072", SEP_1934], ["m0024", EARLY_1935]] },
                                                                                                     // Albers; Ōnuki; Albers
  { side: "t0095", name: "Divia", spells: [["m0072", "1932"], ["m0082", SEP_1934]] },                   // Ōnuki; Kanamori
  { side: "t0099", name: "Iriria", spells: [["m0166", "1932"], ["m0194", SEP_1934], ["m0051", EARLY_1935]] },  // Stroganov; Zarubin; Thibaudeau
  { side: "t0109", name: "Dar Hadid", spells: [["m0116", "1932"], ["m0190", SEP_1934], ["m0092", EARLY_1935]] },   // Beauchamp; Yagihara; Weber
  { side: "t0106", name: "Tierra Arcadia", spells: [["m0089", "1932"], ["m0097", EARLY_1935]] },      // Rautinen; Sarelainen
  { side: "t0114", name: "Axerfreditenshin", spells: [["m0097", "1932"], ["m0089", EARLY_1935]] },    // Sarelainen; Rautinen
  // Sides retconned out of the world (9 and 10 October 2026), their seasons in the archive under the names of the
  // players who would not play for Rudania (1 December 2026): Polabiny as the Mirovi XI, Morozia as the Brestovi XI.
  // Albinya's one World Cup is still an Independent XI. `as` gives the name each went by in each season it played, `key`
  // keeps them apart. Demâruz, removed 22 December 2026 with its men Rudanian, is the Caucasus XI.
  { former: { key: "DEM", code: "CAU", name: "Caucasus XI", nt: true,
      as: {
        "natl/1932": "Caucasus XI", "natl/1933": "Caucasus XI", "natl/1934": "Caucasus XI",
        "natl/1936": "Caucasus XI", "wc/1933": "Caucasus XI", "wc/1936": "Caucasus XI",
        "wcq/1932": "Caucasus XI", "wcq/1933": "Caucasus XI", "wcq/1934": "Caucasus XI",
        "wcq/1935": "Caucasus XI", "wcq/1936": "Caucasus XI", "wcq/1937": "Caucasus XI" } },
    spells: [["m0179", "1932"], ["m0192", SEP_1934], ["m0337", "1936"]] },                               // Kurobe; Shulha; Barza'abbad
  { former: { key: "ALB", code: "IX", name: "Independent XI", nt: true, as: { "wc/1935": "Independent XI" } },
    spells: [["m0080", "1932"]] },                                                                    // Etxebarria Zubeldia
  { former: { key: "MOR", code: "BRE", name: "Brestovi XI", nt: true,
      as: {
        "wcq/1932": "Brestovi XI", "wcq/1933": "Brestovi XI", "wcq/1934": "Brestovi XI",
        "natl/1932": "Brestovi XI", "natl/1933": "Brestovi XI", "natl/1934": "Brestovi XI",
        "wcq/1935": "Brestovi XI" } },
    spells: [["m0088", "1932"]] },                                                                    // Fazekas
  // Uj-Pannonia, removed 22 December 2026 with its men Turulian or West Bangalan, is the Arecaváros XI.
  { former: { key: "GUP", code: "ARX", name: "Arecaváros XI", nt: true,
      as: { "natl/1932": "Arecaváros XI", "natl/1933": "Arecaváros XI", "natl/1934": "Arecaváros XI", "natl/1935": "Arecaváros XI", "natl/1936": "Arecaváros XI", "wc/1934": "Arecaváros XI", "wcq/1932": "Arecaváros XI", "wcq/1933": "Arecaváros XI", "wcq/1934": "Arecaváros XI", "wcq/1935": "Arecaváros XI", "wcq/1936": "Arecaváros XI", "wcq/1937": "Arecaváros XI" } },
    spells: [["m0090", "1932"]] },                                                                    // Räisänen
  // Clubs.
  { former: { key: "CSB", code: "CSB", name: "CSKA Bramytolne" }, spells: [["m0163", "1932"]] },            // Skoryk; club removed 8 November 2026
  { side: "t0142", name: "Winscor Chaplains", spells: [["m0086", "1932"], ["m0117", SEP_1934]] },        // Khan; Rogan
  { side: "t0203", name: "Spartak Kanagawa", spells: [["m0061", "1932"], ["m0168", EARLY_1935], ["m0059", NOV_1936]] },       // Tatara; Vogelsang; Kanno
  { side: "t0205", name: "Dynamo Mizuhara", spells: [["m0194", "1932"], ["m0170", EARLY_1935], ["m0244", NOV_1936]] },        // Zarubin; Onogi; Alferinho
  { side: "t0206", name: "Imperial Sports Society", spells: [["m0244", "1932"], ["m0171", EARLY_1935]] }, // Alferinho; Kirisaki
  { side: "t0209", name: "Shizuku Athletic", spells: [["m0069", "1932"], ["m0086", SEP_1934]] },         // Argyros; Khan
  { side: "t0234", name: "Shiome Matsuumi", spells: [["m0096", "1932"], ["m0069", SEP_1934], ["m0367", NOV_1936]] },          // Sonobe; Argyros; Izumida
  { side: "t0221", name: "Kannushi", spells: [["m0170", "1932"], ["m0178", EARLY_1935], ["m0168", NOV_1936]] },               // Onogi; Kon Genjiro; Vogelsang
  { side: "t0131", name: "Gallican FC", spells: [["m0168", "1932"], ["m0109", EARLY_1935], ["m0113", NOV_1936]] },            // Vogelsang; Aretaechevarria; Faust
  { side: "t0213", name: "Takarazuka Kaigun", spells: [["m0068", "1932"], ["m0061", EARLY_1935], ["m0360", NOV_1936]] },      // von Schöning; Tatara; Hasebe
  { side: "t0223", name: "AC Shirasagi", spells: [["m0093", "1932"], ["m0068", EARLY_1935], ["m0363", NOV_1936]] },           // Horie; von Schöning; Utsunomiya
  { side: "t0235", name: "Metallurg Motohora", spells: [["m0247", "1932"], ["m0093", EARLY_1935], ["m0368", NOV_1936]] },     // Ōkōchi; Horie; Kajiwara
  { side: "t0243", name: "Concordia Hakata", spells: [["m0246", "1932"], ["m0194", EARLY_1935]] },       // Takahata; Zarubin
  { side: "t0364", name: "Zoryansk Rangers", spells: [["m0096", EARLY_1935]] },                       // Sonobe, from Shiome Matsuumi
  { side: "t0353", name: "Svyatogorsk Spearmen", spells: [["m0247", EARLY_1935]] },                   // Ōkōchi, from Metallurg Motohora
  { side: "t0220", name: "Kōshū Sentinels", spells: [["m0079", "1932"], ["m0246", NOV_1936]] },          // Todoroki; Takahata
  { side: "t0124", name: "Winscor FC", spells: [["m0066", "1932"], ["m0109", NOV_1936]] },               // Ardiles; Aretaechevarria
  { side: "t0214", name: "Kamabuchi Carnifex", spells: [["m0175", "1932"], ["m0066", NOV_1936]] },       // Bastida; Ardiles
  { side: "t0334", name: "Ōtase Threshers", spells: [["m0288", "1932"], ["m0061", NOV_1936]] },          // Kumagai; Tatara
  { side: "t0346", name: "Western Black Grizzlies", spells: [["m0300", "1932"], ["m0069", NOV_1936]] },  // Bowie; Argyros
  { side: "t0158", name: "Kalaraava JK", spells: [["m0126", "1932"], ["m0068", "cws/1936"]] },           // Erdős; von Schöning
  // The 1936 close-season review (2 December 2026): boards sacked managers who clearly fell short, and the jobs they
  // left were filled from the free list, by poaching, or with a new man; each poached side hired in turn.
  { side: "t0128", name: "Prestune-Chicheham", spells: [["m0062", "1932"], ["m0077", CLOSE_1936]] },
  { side: "t0211", name: "Locomotive Fūchumachi", spells: [["m0173", "1932"], ["m0174", CLOSE_1936]] },
  { side: "t0105", name: "Marskapia", spells: [["m0374", "1932"], ["m0175", CLOSE_1936]] },
  { side: "t0136", name: "Westend FC", spells: [["m0112", "1932"], ["m0082", CLOSE_1936]] },
  { side: "t0216", name: "Satsuno Nightingales", spells: [["m0095", "1932"], ["m0183", CLOSE_1936]] },
  { side: "t0134", name: "Estone Mansion", spells: [["m0077", "1932"], ["m0095", CLOSE_1936]] },
  { side: "t0059", name: "Deportivo Velazquita", spells: [["m0055", "1932"], ["m0374", CLOSE_1936]] },
  { side: "t0138", name: "Piswitch Town", spells: [["m0074", "1932"], ["m0356", CLOSE_1936]] },
  { side: "t0212", name: "AFC Makinohara", spells: [["m0174", "1932"], ["m0166", CLOSE_1936]] },
  { side: "t0049", name: "RC Carnelune", spells: [["m0045", "1932"], ["m0062", CLOSE_1936]] },
  { side: "t0227", name: "Dai-Ichi Sen'ninhara", spells: [["m0082", "1932"], ["m0105", CLOSE_1936]] },
  { side: "t0052", name: "ARF Brulignon", spells: [["m0048", "1932"], ["m0375", CLOSE_1936]] },
  { side: "t0200", name: "CSKA Radagorsk", spells: [["m0166", "1932"], ["m0045", CLOSE_1936]] },
  { side: "t0245", name: "Tohanto Naginomiya", spells: [["m0196", "1932"], ["m0167", CLOSE_1936]] },
  { side: "t0201", name: "Uralmash Kamengrad", spells: [["m0105", "1932"], ["m0074", CLOSE_1936]] },
  { side: "t0228", name: "Manshu Yusen Ryōgaku", spells: [["m0183", "1932"], ["m0165", CLOSE_1936]] },
  { side: "t0202", name: "Krylia Rudanii Kuybyshev", spells: [["m0167", "1932"], ["m0188", CLOSE_1936]] },
  { side: "t0199", name: "Beining Zhonghang", spells: [["m0165", "1932"], ["m0300", CLOSE_1936]] },
  { side: "t0110", name: "Neuwarnow", spells: [["m0093", "1932"], ["m0178", CLOSE_1936]] },
  // Moves the registry made before it recorded spells itself, each at the first season filed after it: 29 November 2026
  // after the Antiqan Premier League's 1936, 2 and 3 December after the 1936 Club World Shield.
  { side: "t0413", name: "FK Piqwa Hukllachasqa", spells: [["m0354", "1932"], ["m0304", "after:apl/1936"], ["m0112", "after:cws/1936"]] },
                                                                                                     // Monteiro from Westend
  { side: "t0415", name: "Pamananqa Llaqta", spells: [["m0356", "1932"], ["m0373", "after:apl/1936"], ["m0055", "after:cws/1936"]] },
                                                                                                     // Balaguer from Velazquita
  { side: "t0149", name: "Red Star Roudanjärvi", spells: [["m0121", "1932"], ["m0373", "after:cws/1936"]] },  // Qupiqi from Pamananqa
];

// SPELLS THE REGISTRY RECORDS ITSELF (Moukden and Kirin, 4 December 2026: "Make the editor record spells automatically
// ... This should never happen"). A coach changed in the editor used to inherit the side's whole history, since a side
// missing from the list above counts its manager now as having had it since tracking began. Now every change the
// registry writes (server/worker.js filesFor: a save, an accepted deal or request, an undo) puts the side's history on its
// record as `spells`, the new man from just after the latest season filed. A record's own spells stand over the list.
const SEASON_KIND = { wc: 0, wcq: -0.5, cwc: 2, cws: 2.5 };
// Where a season sits, as test/tenures.mjs orders them: a World Cup first, its qualifiers the year before, then the rest.
export const seasonPoint = (id) => { const [dir, y] = id.split("/"); return +y + (SEASON_KIND[dir] ?? 1) / 10; };
// The latest season filed, from the archive's paths ("wcq/1937.md"), as the point a coach appointed now takes over.
export function spellStamp(paths) {
  let best = null, at = -Infinity;
  for (const p of paths || []) {
    const m = /(?:^|\/)([\w-]+)\/(\d{4})\.(md|tsv|json)$/.exec(p); if (!m) continue;
    const id = m[1] + "/" + m[2], v = seasonPoint(id);
    if (v > at || (v === at && id < best)) { best = id; at = v; }
  }
  return best ? "after:" + best : null;
}
const LISTED = new Map(MANAGER_HISTORY.filter(h => h.side).map(h => [h.side, h]));
const mgrOf = (t) => (t?.manager && typeof t.manager === "object" ? t.manager.id : t?.manager) || null;
// A side's spells: its record's, else the list's, else its manager now since tracking began.
export const spellsOf = (t) => t?.spells || LISTED.get(t?.id)?.spells || [[mgrOf(t), String(TRACKED_FROM)]];
// Every side with moves: the list, each record's own spells over its entry, and the records' sides the list never named.
export function managerHistory(teams) {
  const own = new Map((teams || []).filter(t => Array.isArray(t.spells)).map(t => [t.id, t]));
  return [...MANAGER_HISTORY.map(h => (h.side && own.has(h.side) ? { ...h, spells: own.get(h.side).spells } : h)),
          ...[...own.values()].filter(t => !LISTED.has(t.id)).map(t => ({ side: t.id, name: t.name, spells: t.spells }))];
}
// The Avium sides whose manager a change moves (Arterra keeps no history).
export function sidesMoved(rec, next) {
  const was = new Map((rec.teams || []).map(t => [t.id, t])), nw = nationWorlds(next.teams);
  return (next.teams || []).filter(t => { const o = was.get(t.id); return o && mgrOf(o) !== mgrOf(t) && teamWorld(t, nw) === "avium"; }).map(t => t.id);
}
// The records after a change, each side whose manager it moved carrying the move from `stamp`. A second change before
// another season is filed replaces the first, and one that puts the old man back undoes it.
export function withSpells(rec, next, stamp) {
  const moved = new Set(sidesMoved(rec, next)); if (!moved.size) return next;
  if (!/^after:[\w-]+\/\d{4}$/.test(stamp || "")) throw new Error("A manager change needs the latest season filed to date it by");
  const was = new Map((rec.teams || []).map(t => [t.id, t]));
  return { ...next, teams: next.teams.map(t => {
    if (!moved.has(t.id)) return t;
    const s = spellsOf(was.get(t.id)).map(x => [...x]);
    if (s.length > 1 && s[s.length - 1][1] === stamp) s.pop();
    if (s[s.length - 1]?.[0] !== mgrOf(t)) s.push([mgrOf(t), stamp]);
    return { ...t, spells: s };
  }) };
}
