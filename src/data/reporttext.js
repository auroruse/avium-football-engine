// A MATCH REPORT AS TEXT (user, 8 December 2026: "Arterra posted its match reports in the RMB as just scorelines; is it
// possible to export match reports in a fully text-based format?", "aligned like a match report", "Add a box around it",
// "make sure that nothing ruins the format, e.g. long names, shittons of goals, whatever"). The full-time page, written
// out for a message board: the result, the timeline, the shootout, the numbers, the two sheets and the injuries, in a
// drawn box, inside [pre] so the board shows it in a fixed-width face (tested on the NationStates board by the user).
//
// NOTHING CAN BREAK THE BOX. Every line goes out through row(), which cuts and pads it to exactly W cells, so a name of
// any length, any number of goals and any missing field still give a straight right edge. Width is counted in cells, not
// characters (an accent written as a combining mark is no cell, a wide character two), text is put on one line, and a
// square bracket in a name is written round so it cannot close the [pre] it sits in. What gets cut is chosen field by
// field: a goal loses who made it before its scorer's name is shortened, a sending-off its reason.
//
//   reportText({ comp, home, away, goals, status, venue, top, events, kicks, poss, stats, played, sheets, injuries })
//   home/away  { name, code, manager, style, ovr }
//   events     [{ side, min, add, k, who, det }]   k: goal pen og penmiss yellow red red2 injury (the page's timeline)
//   kicks      [[ "h" | "a", name, scored ]]
//   stats      [{ head, rows: [[label, home, away]] }]   one or two groups, set side by side
//   sheets     [{ name, code, cols: ["G", ...], rows: [{ pos, ovr, name, vals: [], rtg, sub, bench }] }]
//   injuries   [{ side, min, add, who, dx, len }]
export const REPORT_W = 68;
const W = REPORT_W, IN = W - 2;

// One cell, two, or none.
const wide = (c) => (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff)
  || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || (c >= 0x1f300 && c <= 0x1faff) || (c >= 0x20000 && c <= 0x3fffd);
const cell = (ch) => { const c = ch.codePointAt(0);
  if (/\p{M}/u.test(ch) || (c >= 0x200b && c <= 0x200f) || c === 0x2060 || c === 0xfeff || (c >= 0xfe00 && c <= 0xfe0f)) return 0;
  return wide(c) ? 2 : 1; };
export const cells = (s) => { let n = 0; for (const ch of String(s)) n += cell(ch); return n; };
// A value as one line of plain text.
const clean = (v) => String(v ?? "").normalize("NFC").replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, " ").replace(/[\u200b-\u200f\u2060\ufeff]/g, "").replace(/[\u2012-\u2015]/g, "-").replace(/\[/g, "(").replace(/\]/g, ")").replace(/\s+/g, " ").trim();
// Cut to w cells, an ellipsis where it was cut.
export const fit = (s, w) => { s = String(s);
  if (w <= 0) return "";
  if (cells(s) <= w) return s;
  let out = "", n = 0;
  for (const ch of s) { const k = cell(ch); if (n + k > w - 1) break; out += ch; n += k; }
  return out.replace(/[\s,(]+$/, "") + "\u2026"; };
const sp = (n) => " ".repeat(Math.max(0, n));
const left = (s, w) => { s = fit(s, w); return s + sp(w - cells(s)); };
const right = (s, w) => { s = fit(s, w); return sp(w - cells(s)) + s; };
// A line of its own in the middle, a cell clear of each side.
const centred = (s) => " " + mid(s, IN) + " ";
const mid = (s, w) => { s = fit(s, w); const g = w - cells(s), a = g >> 1; return sp(a) + s + sp(g - a); };
// The first way of writing it that fits, else the shortest, cut.
const best = (ways, w) => ways.find(x => cells(x) <= w) ?? fit(ways[ways.length - 1], w);
// Every line: W cells between the box's sides, whatever it was given.
const row = (s = "") => "\u2502" + left(s, W) + "\u2502";
const rule = (a, b) => a + "\u2500".repeat(W) + b;
// Home's text set to the middle from the left, away's from the right.
const lanes = (l, c, r, cw) => { const L = (IN - cw) >> 1, R = IN - cw - L; return " " + right(l, L) + mid(c, cw) + left(r, R) + " "; };
const laneW = (cw) => (IN - cw) >> 1;
const minute = (e) => `${e.min ?? 0}${e.add ? "+" + e.add : ""}'`;
// A name shortened before it is cut: each forename to its initial, first to last ("Juan Carlos Ibanez" as "J. Carlos
// Ibanez", then "J. C. Ibanez"), a lower-case particle kept ("V. van Dijk"), the surname never.
const nameWays = (s) => { const t = clean(s).split(" "), out = [t.join(" ")];
  for (let i = 0; i < t.length - 1; i++) if (/^\p{Lu}/u.test(t[i]) && !/^\p{L}\.$/u.test(t[i])) { t[i] = [...t[i]][0] + "."; out.push(t.join(" ")); }
  return out; };
// A name with what happened after it ("Ibanez, Yellow"): the name gives way, never what happened (user, 9 December 2026:
// "Any other things that just disappear when they're too long").
const tagged = (who, tag, w) => { const ways = nameWays(who);
  return ways.map(n => n + tag).find(x => cells(x) <= w) ?? fit(ways[ways.length - 1], w - cells(tag)) + tag; };
// When it happened, a half's added time before the next half's first minute.
const period = (e) => { const m = e.min ?? 0; return m <= 45 ? 0 : m <= 90 ? 1 : m <= 105 ? 2 : 3; };
const byTime = (a, b) => period(a) - period(b) || (a.min ?? 0) - (b.min ?? 0) || (a.add || 0) - (b.add || 0);
const GOAL = new Set(["goal", "pen", "og"]);
// An event's line in w cells: the whole of it if it fits, else without its assist, its reason or the keeper who saved
// it, then the name shortened; what happened (P, OG, Yellow, Red, Injured, Pen Missed) is always kept.
// (a name as the timeline writes it, without its initial)
const bare = (s) => clean(s).replace(/^\p{L}\.\s+/u, "");
const eventText = (e, w) => { const who = bare(e.who), det = clean(e.det), whole = (x) => (cells(x) <= w ? x : null);
  if (e.k === "goal") { const ast = bare(det.replace(/^\(|\)$/g, "")); return (ast && whole(`${who} (${ast})`)) || tagged(who, "", w); }
  if (e.k === "pen") return tagged(who, " (P)", w);
  if (e.k === "og") return tagged(who, " (OG)", w);
  if (e.k === "penmiss") { const by = /^saved by (.+)$/i.exec(det);
    return by ? whole(`${who}, Pen Saved (${bare(by[1])})`) || tagged(who, ", Pen Saved", w) : tagged(who, ", Pen Missed", w); }
  if (e.k === "yellow") return tagged(who, ", Yellow", w);
  if (e.k === "red" || e.k === "red2") return (det && !/^sent off$/i.test(det) && whole(`${who}, Red (${det})`)) || tagged(who, ", Red", w);
  if (e.k === "injury") return tagged(who, ", Injured", w);
  return tagged(who, "", w); };

function headPart(d) {
  const L = [], h = d.home || {}, a = d.away || {}, g = d.goals || {};
  const score = `${g.home ?? 0} - ${g.away ?? 0}`, cw = cells(score) + 6;
  if (clean(d.comp)) L.push(row(centred(clean(d.comp))), row());
  L.push(row(lanes(clean(h.name), score, clean(a.name), cw)));
  const lw = laneW(cw), under = (f) => { const x = best(f(h), lw), y = best(f(a), lw); if (x || y) L.push(row(lanes(x, "", y, cw))); };
  under(t => nameWays(t.manager));
  // A style too long for its lane is written by its initials, Vertical Tiki-Taka as VTT, before it is left out (user, 9
  // December 2026: "If something too long give it an abbreviation. Like VTT").
  const initials = (s) => s.split(/[\s-]+/).filter(Boolean).map(w => [...w][0].toUpperCase()).join("");
  under(t => { const id = [t.code, t.ovr].map(clean).filter(Boolean).join(" "), st = clean(t.style);
    return id && st ? [`${id} \u00b7 ${st}`, `${id} \u00b7 ${initials(st)}`, id] : [id || st]; });
  // The ground loses its nation, then its city; the top man his forenames, never his side or rating.
  const v = clean(d.venue), top = /^(.*?)( \(.+\) [\d.]+)$/.exec(clean(d.top));
  const foot = [(d.status || []).map(clean).filter(Boolean).join(" \u00b7 "), v && best([v, v.replace(/, [^,\u00b7]*$/, ""), v.split(" \u00b7 ")[0]], IN - 2),
    d.top ? "Top Player: " + (top ? tagged(top[1], top[2], IN - 2 - 12) : clean(d.top)) : ""].filter(Boolean);
  if (foot.length) L.push(row(), ...foot.map(x => row(centred(x))));
  return L;
}
function timelinePart(d) {
  const evs = [...(d.events || [])].sort(byTime); if (!evs.length) return null;
  const n = { home: 0, away: 0 }, MW = 9, SW = 7, cw = MW + SW, lw = laneW(cw);
  return evs.map(e => { const sd = e.side === "away" ? "away" : "home", txt = eventText(e, lw);
    if (GOAL.has(e.k)) n[sd]++;
    const c = right(minute(e), MW - 1) + " " + mid(GOAL.has(e.k) ? `${n.home}-${n.away}` : "", SW);
    return row(lanes(sd === "home" ? txt : "", c, sd === "away" ? txt : "", cw)); });
}
function kicksPart(d) {
  const ks = d.kicks || []; if (!ks.length) return null;
  const n = { h: 0, a: 0 }, cw = 9, lw = laneW(cw), L = [row(centred("Penalties"))];
  for (const k of ks) { const sd = k[0] === "a" ? "a" : "h", who = clean(k[1]); if (k[2]) n[sd]++;
    const txt = tagged(who, `, ${k[2] ? "Scored" : "Missed"}`, lw);
    L.push(row(lanes(sd === "h" ? txt : "", `${n.h}-${n.a}`, sd === "a" ? txt : "", cw))); }
  return L;
}
function statsPart(d) {
  const gs = (d.stats || []).filter(g => g?.rows?.length), L = [];
  if (d.poss) L.push(row(lanes(clean(d.poss[0]), "Possession", clean(d.poss[1]), 16)));
  if (gs.length) {
    if (L.length) L.push(row());
    const n = Math.min(gs.length, 2), HW = Math.floor(IN / n), VW = 7, LW = HW - 2 * VW - 2;
    const half = (g, i) => { if (!g) return sp(HW);
      if (i < 0) return mid(clean(g.head), HW);
      const r = g.rows[i]; return r ? " " + right(clean(r[1]), VW) + mid(clean(r[0]), LW) + left(clean(r[2]), VW) + " " : sp(HW); };
    const pairs = n === 1 ? gs.map(g => [g]) : [gs.slice(0, 2), ...gs.slice(2).map(g => [g])];
    pairs.forEach((p, pi) => { if (pi) L.push(row());
      const line = (i) => row(" " + mid(p.map(g => half(g, i)).join(""), IN) + " ");
      if (p.some(g => clean(g.head))) L.push(line(-1));
      for (let i = 0; i < Math.max(...p.map(g => g.rows.length)); i++) L.push(line(i)); });
  }
  if (clean(d.played)) L.push(row(), row(centred(clean(d.played))));
  return L.length ? L : null;
}
// Both sheets on the same columns: a column only one of them fills is kept on the other.
function sheetPart(s, all) {
  const rows = s?.rows || []; if (!rows.length) return null;
  const any = (k) => all.some(x => (x?.rows || []).some(r => clean(r[k])));
  const cols = (s.cols || []).map(clean), hasOvr = any("ovr"), hasSub = any("sub");
  const PW = 3, OW = hasOvr ? 4 : 0, VW = 3, RW = 5, SW = hasSub ? 12 : 0, NW = IN - PW - 1 - OW - cols.length * VW - RW - SW;
  const line = (pos, ovr, name, vals, rtg, sub) => row(" " + left(pos, PW) + " " + (hasOvr ? right(ovr, 3) + " " : "") + left(name, NW - 1) + " "
    + cols.map((_, i) => right(vals[i] ?? "", VW)).join("") + right(rtg, RW) + (hasSub ? " " + right(best([sub, sub.replace(/'/g, "")], SW - 1), SW - 1) : "") + " ");
  const dash = (v) => (v == null || v === "" || v === 0 || v === "0" ? "-" : clean(v));
  const L = [row(" " + left(clean(s.name), IN - 6) + right(clean(s.code), 6) + " "), line("", hasOvr ? "OVR" : "", "PLAYER", cols, "RTG", "")];
  let bench = false;
  for (const r of rows) {
    if (r.bench && !bench) { bench = true; L.push(row()); }
    // A man's name stands alone (user, 9 December 2026: "You don't have to display out of position or Y/R/stuff next to
    // players"): his cards and injury are in the timeline.
    L.push(line(clean(r.pos), clean(r.ovr), best(nameWays(r.name), NW - 1), cols.map((_, i) => dash(r.vals?.[i])), dash(r.rtg), clean(r.sub)));
  }
  return L;
}
function injuriesPart(d) {
  const inj = d.injuries || []; if (!inj.length) return null;
  // A diagnosis gets 24 cells, the longest (Dislocated Shoulder, Hamstring Tightness) 19.
  const MW = 8, LW = 10, WW = 22, DW = IN - MW - 1 - WW - 1 - LW;
  return [row(centred(inj.length === 1 ? "Injury" : "Injuries")), ...inj.map(e => { const t = e.side === "away" ? d.away : d.home, code = clean(t?.code);
    const who = tagged(e.who, code ? ` (${code})` : "", WW);
    return row(" " + right(minute(e), MW - 1) + "  " + left(who, WW) + " " + left(clean(e.dx), DW) + right(clean(e.len), LW) + " "); })];
}
// The report's lines, the box included: every one W + 2 cells.
export function reportLines(d) {
  const parts = [headPart(d), timelinePart(d), kicksPart(d), statsPart(d), ...(d.sheets || []).map(s => sheetPart(s, d.sheets)), injuriesPart(d)].filter(p => p?.length);
  const L = [rule("\u250c", "\u2510")];
  parts.forEach((p, i) => { if (i) L.push(rule("\u251c", "\u2524")); L.push(...p); });
  L.push(rule("\u2514", "\u2518"));
  return L;
}
// As it is posted: the box inside [pre], nothing before its first corner or after its last.
export const reportText = (d) => "[pre]" + reportLines(d).join("\n") + "[/pre]";
