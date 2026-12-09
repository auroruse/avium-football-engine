// THE TEXT MATCH REPORT KEEPS ITS BOX (user, 8 December 2026: "make sure that nothing ruins the format, e.g. long names,
// shittons of goals, whatever"). Every line of every report is the same number of cells wide, whatever is put in it.
//   node test/reporttext.mjs          the checks
//   node test/reporttext.mjs show     a sample report as well
import { reportLines, reportText, cells, REPORT_W } from "../src/data/reporttext.js";

const man = (pos, name, o = {}) => ({ pos, ovr: 70, name, vals: [0, 0, 1, 3, 0], rtg: "6.8", sub: "", ...o });
const sheet = (name, code, names, extra = []) => ({ name, code, cols: ["G", "A", "CC", "DC", "SV"],
  rows: [...names.map((n, i) => man(["GK", "LB", "CB", "CB", "RB", "CM", "CM", "CM", "LW", "ST", "RW"][i % 11], n)), ...extra] });
const base = () => ({
  comp: "Arterra Cup · SF", home: { name: "Surpantaria", code: "SUR", manager: "Fortunatu Fleuru", style: "Tiki-Taka", ovr: "77.0" },
  away: { name: "Prosperic", code: "PRS", manager: "Maarten Van Hoorn", style: "Gegenpressing", ovr: "75.9" },
  goals: { home: 2, away: 1 }, status: ["Full Time"], venue: "Giuse II Stadium · Rasallo, Surpantaria", top: "Zacarriu de Viteru (SUR) 8.4",
  events: [{ side: "home", min: 23, k: "goal", who: "J. Marra", det: "(de Viteru)" }, { side: "away", min: 51, k: "goal", who: "Sistood", det: "(Paul)" },
    { side: "away", min: 66, k: "red", who: "Alfred", det: "Serious Foul Play" }, { side: "home", min: 78, k: "pen", who: "de Viteru", det: "" },
    { side: "away", min: 90, add: 4, k: "penmiss", who: "Steer", det: "saved by Catruvo" }, { side: "home", min: 45, add: 2, k: "yellow", who: "Nicuola", det: "" }],
  poss: ["58%", "42%"],
  stats: [{ head: "On The Ball", rows: [["xG", "1.80", "0.90"], ["Shots", 14, 9], ["On Target", 6, 3], ["Woodwork", 1, 0], ["Corners", 7, 4], ["Passes", 96, 71], ["Pass %", "84%", "77%"], ["Carries", 31, 22], ["Offsides", 2, 1]] },
    { head: "Off The Ball", rows: [["Saves", 2, 4], ["Blocks", 3, 5], ["Clearances", 11, 19], ["Tackles Won", 9, 12], ["Tackle %", "64%", "57%"], ["Fouls", 11, 13], ["Yellows", 1, 2], ["Reds", 0, 1]] }],
  played: "Played Live ×1",
  sheets: [sheet("Surpantaria", "SUR", ["Giuse Catruvo", "Girgio Bartiello", "Alebertu Nicuola", "Juanni Lieku", "Franciscu Fabyan", "Zacarriu de Viteru", "Forrnendo Marrenu", "Edeardi Dottoru", "Juli Ovianu", "Jaicobi Marra", "Nicola Pintu"],
      [man("ST", "Piedru Sancheso", { bench: true, sub: "on 71'", rtg: "6.6" }), man("GK", "Fillipu d'Elleo", { bench: true, rtg: null, vals: [] })]),
    sheet("Prosperic", "PRS", ["Johann Wolf", "Howell De Cook", "Cornwallis De Hoot", "Aart Anke", "Cellis Manfred", "Marcell Alfred", "Gedsa Powell", "Michel Paul", "Paulen Sistood", "Jacoban Steer", "Ragnar De Stood"])],
  injuries: [{ side: "away", min: 38, who: "Anke", dx: "Hamstring Strain", len: "3 Games" }],
});
const LONG = "Grzegorz Wolfgang Krauser Von Brzęczyszczykiewicz-Rathnasabapathy";
const cases = {
  plain: base(),
  empty: {},
  goalless: { ...base(), goals: { home: 0, away: 0 }, events: [], injuries: [], top: null },
  "long names": (() => { const d = base();
    d.comp = "The Grand Intercontinental Invitational Championship Of Champions · Preliminary Qualifying Round 12";
    d.home.name = "Frederikka Islands Wildflowers Athletic And Sporting Association"; d.away.name = "Shinkeisei Tech Giant Hornets Football Club 1888";
    d.home.manager = d.away.manager = LONG; d.venue = "Estadi Olimpic de Pestelliére Memorial Coliseum · " + LONG; d.top = LONG + " (SUR) 9.9";
    d.events = d.events.map(e => ({ ...e, who: LONG, det: e.k === "goal" ? `(${LONG})` : e.k === "penmiss" ? "saved by " + LONG : e.det }));
    d.sheets.forEach(s => { s.name = d.home.name; s.code = "LONGCODE"; s.rows.forEach((r, i) => { r.name = LONG; r.sub = i % 2 ? "90+12'-120+15'" : "off 120+15'"; r.pos = "CAMX"; r.ovr = 1234; r.vals = [12, 345, 6789, 1, 0]; }); });
    d.injuries = [{ side: "home", min: 120, add: 15, who: LONG, dx: "Anterior Cruciate Ligament Rupture Of The Left Knee", len: "Rest Of The Season" }];
    d.stats[0].rows.push(["A Statistic With A Very Long Name", "123456789", "987654321"]); d.poss = ["100.00%", "0.00%"]; d.played = "Played Live ×123456";
    return d; })(),
  "many goals": (() => { const d = base(); d.goals = { home: 23, away: 19 }; d.status = ["Full Time", "AET", "Agg 31–28"];
    d.events = Array.from({ length: 42 }, (_, i) => ({ side: i % 2 ? "away" : "home", min: 1 + Math.floor(i * 2.8), add: i % 9 === 8 ? 7 : 0, k: i % 11 === 0 ? "og" : i % 7 === 0 ? "pen" : "goal", who: "Scorer" + i, det: i % 3 ? "(Maker)" : "" }));
    d.kicks = Array.from({ length: 34 }, (_, i) => [i % 2 ? "a" : "h", i % 5 ? "Taker " + i : LONG, i % 4 !== 3]);
    return d; })(),
  "odd text": (() => { const d = base();
    d.home.name = "Line\nBreak\tFC [/pre][b]"; d.away.name = "東京フットボールクラブ 東京フットボールクラブ 東京";
    d.events[0].who = "Nguyễn Văn Thành"; d.events[1].who = "東京フットボールクラブ東京フットボールクラブ";
    d.sheets[0].rows[0].name = "é́́ ​​ zero‍width 😀😀😀 emoji man with a long name"; d.sheets[1].rows[3].name = null; d.sheets[1].rows[4] = { pos: null };
    d.stats = [{ rows: [["Shots", null, undefined]] }, { head: "Two", rows: [] }, { head: "Three", rows: [["A", 1, 2]] }, { head: "Four", rows: [["B", 3, 4]] }];
    return d; })(),
  "no optional columns": (() => { const d = base(); d.sheets = [{ name: "Old Result", code: "", cols: ["Min", "G", "A"], rows: [{ pos: "GK", name: "Keeper", vals: [90, 0, 0], rtg: "7.0" }] }]; d.stats = [d.stats[0]]; d.poss = null; return d; })(),
};
let bad = 0;
// A style too long for its lane goes by its initials before it is left out; one that fits is written whole.
{ const d = base(); d.home.style = "Vertical Tiki-Taka"; d.home.code = "ETA"; d.home.ovr = "78.2"; d.away.style = "La Nuestra"; d.away.code = "BFL"; d.away.ovr = "83.2";
  const L = reportLines(d).join("\n"), fine = L.includes("ETA 78.2 \u00b7 VTT") && L.includes("BFL 83.2 \u00b7 La Nuestra") && !L.includes("Vertical");
  if (!fine) { bad++; console.log("FAIL long style: not written by its initials"); } else console.log("ok   long style: Vertical Tiki-Taka as VTT"); }
// A long name gives way to what happened: every card, penalty, own goal, injury and kick keeps its word, every sheet
// name its surname, every diagnosis its whole name.
{ const d = cases["long names"], L = reportLines(d).join("\n"), want = ["(P)", "(OG)", "Yellow", "Red", "Pen Saved", "Injured", "Scored", "Missed"];
  d.events.push({ side: "home", min: 80, k: "og", who: LONG, det: "" }, { side: "away", min: 81, k: "injury", who: LONG, det: "" });
  d.kicks = [["h", LONG, true], ["a", LONG, false]]; d.injuries[0].dx = "Dislocated Shoulder"; d.injuries[0].len = "2-4 Games";
  d.sheets[0].rows[0].name = "Juan Carlos Alberto Rodriguez-Ibanez";
  d.sheets[0].rows[1].sub = "105+2'-120+3'"; d.top = LONG + " (SUR) 9.9"; d.venue = "Giuse II Stadium \u00b7 Rasallo, The Most Serene Republic Of Surpantaria";
  const T = reportLines(d).join("\n"), lost = want.filter(w => !T.includes(w));
  if (!T.includes("105+2-120+3") || !T.includes("(SUR) 9.9") || !T.includes("Giuse II Stadium \u00b7 Rasallo ")) lost.push("sub, top or venue");
  if (!T.includes("J. C. A. Rodriguez-Ibanez") || !T.includes("Dislocated Shoulder") || !T.includes("2-4 Games")) lost.push("names or diagnosis");
  if (lost.length) { bad++; console.log("FAIL long tags: lost " + lost.join(", ")); } else console.log("ok   long tags: what happened kept, names shortened"); }
for (const [name, d] of Object.entries(cases)) {
  const L = reportLines(d), off = L.filter(l => cells(l) !== REPORT_W + 2 || /[\n\r\t]/.test(l) || !/^[│┌├└]/.test(l) || !/[│┐┤┘]$/.test(l));
  const txt = reportText(d), tags = (txt.match(/\[/g) || []).length;
  if (off.length || tags !== 2 || !txt.startsWith("[pre]┌") || !txt.endsWith("┘[/pre]")) { bad++; console.log(`FAIL ${name}: ${off.length} line(s) off, ${tags} bracket(s)`); off.slice(0, 5).forEach(l => console.log("  " + cells(l) + " " + JSON.stringify(l))); }
  else console.log(`ok   ${name}: ${L.length} lines, ${txt.length} characters`);
}
if (process.argv[2] === "show") for (const k of process.argv[3] ? [process.argv[3]] : ["plain"]) console.log("\n" + reportLines(cases[k]).join("\n"));
if (bad) process.exit(1);
console.log("report text: every line the same width");
