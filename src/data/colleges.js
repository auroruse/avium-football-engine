// THE COLLEGES (the All-Nichirin Collegiate Championship, Moukden and Kirin, 12 and 13 October 2026). A league whose record
// says `college` is a college competition. Its players' ratings, values and traits are hidden in the app from everyone but
// the overseer (App.tsx), and each carries `grad`, the year his course ends, which is the draft he enters.

// The season the colleges are playing, by the year it ends, which is also the draft it feeds: 1934/35 and the 1935 draft
// (the user filed the first season as 1935 beside the NL's, 14 October 2026: "Shift Back To 1935")
// to start. It moves on once a draft is held (the draft, stage 3): the 1935 draft ended 14 October 2026, its undrafted
// final-year men gone to free agency, so the colleges now play 1935/36 for the 1936 draft ("the draft will be back for
// next year"), whose record waits in src/data/drafts.json.
export const COLLEGE_SEASON = 1936;

// A course is four years, named the American way (user, 20 December 2026: "replace the years with Freshman, Sophomore, etc.").
export const YEARS = ["Freshman", "Sophomore", "Junior", "Senior"];
// A man signed for the course that starts next season, made before the colleges move on (the class of 1940, made at the
// 1936 season's end): the year before Freshman.
export const RECRUIT = "Recruit";
export const gradOk = (v) => Number.isInteger(v) && v >= 1900 && v <= 2100;
// His year, 1 to 4, from his graduation year; null once it falls outside the course.
export const yearOf = (grad, season = COLLEGE_SEASON) => { const y = 4 - (grad - season); return gradOk(grad) && y >= 1 && y <= 4 ? y : null; };
// What his year is called: Freshman to Senior, Recruit the year before, null outside both.
export const courseName = (grad, season = COLLEGE_SEASON) => { const y = yearOf(grad, season); return y ? YEARS[y - 1] : gradOk(grad) && grad - season === 4 ? RECRUIT : null; };
// The graduation year of a man joining at this age: 21 or more Senior, 20 Junior, 19 Sophomore, 18 or less Freshman.
export const gradFor = (age, season = COLLEGE_SEASON) => season + 3 - Math.max(0, Math.min(3, (age ?? 18) - 18));

// The college leagues by name, and the men at their clubs.
export const collegeLeagues = (leagues) => new Set((leagues || []).filter(l => l.college).map(l => l.name));
export function collegeMen(records) {
  const names = collegeLeagues(records.leagues), out = new Set();
  for (const t of records.teams || []) if (names.has(t.group) && t.file !== "AVIUM" && t.file !== "ARTERRA")
    for (const v of t.squad || []) { const id = v && typeof v === "object" ? v.id : v; if (id) out.add(id); }
  return out;
}
