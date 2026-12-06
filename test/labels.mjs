// UI WORDS CHECK (Moukden and Kirin, 5 December 2026: "Ensure this never happens again"). Every label, status,
// heading, tooltip, refusal and empty state names the thing with its football or software term. It never narrates it
// in plain words ("Goes In / Right Away", "Waits For Review", "Leave Out", "Who Makes Way"), never runs as a sentence,
// and is Title Case. Run after any change to src/App.tsx:  node test/labels.mjs   (exit 1 on a new breach)
// test/labels-allow.txt lists reviewed exceptions, one string a line.
import fs from "node:fs";
const here = new URL(".", import.meta.url);
const src = fs.readFileSync(new URL("../src/App.tsx", here), "utf8").split("\n");
const allow = new Set((fs.existsSync(new URL("labels-allow.txt", here)) ? fs.readFileSync(new URL("labels-allow.txt", here), "utf8") : "")
  .split("\n").map(s => s.trim()).filter(s => s && !s.startsWith("#")));

// Narrating phrases: a verb phrase or sentence standing where a status, field or action name belongs.
const BANNED = [
  /\bGoes (In|Live|Out|Through)\b/i, /\bWaits? For\b/i, /\bWaiting For\b(?! Review)/i, /\bMakes? Way\b/i, /\bOn (Save|Send)\b/,
  /\bRight Away\b/i, /\bOverseer\b/i, /\bLeave Out\b/i, /\bTake Out\b/i, /\bLet Go\b/i, /\bPick (Beside|Who)\b/i,
  /\bMove A \w+ In\b/i, /\bDrag To\b/i, /\bNot Given\b/i, /\bIs Gone\b/i, /\bOn File\b/i, /\bNot Yet\b/i, /\bFirst$/,
  /\bAnd Next\b/i, /\bHas To\b/i, /\bNeeds Its\b/i, /\bAsked For\b/i, /\bThe Rules Say\b/i, /\bEvery \w+ Is\b/i,
  /\bOne A Line\b/i, /\bBut You\b/i, /\bStill Without\b/i, /\bHow To\b/i, /\bWho (Goes|Makes)\b/i, /\bLegs Gone\b/i,
  /\bWith The Ball\b/i, /\bWithout It\b/i, /\bPart Of The\b/i, /\bRead Of\b/i, /\bFrom The (Dugout|Next)\b/i,
  /^As [A-Z]/, /^(Viewing|Switch To|Go To) /i,
  /\bNothing To\b(?! Do| Send)/i, /\bon record\b/i, /\byet\b/, /\bplease\b/i, /\bclick\b/i, /\btap\b/i,
];
// Short readouts that are fine as phrases (football and app vocabulary).
const OK_LOWER = /^(of|and|or|to|in|on|at|by|for|vs|a|the|with|from|per|into|up)$/;

const out = [], seen = new Set();
const pats = [
  /(?:^|[^=])>([A-Za-z][^<>{}\n]*[A-Za-z.:])</g,                                    // JSX text
  /(?:title|aria-label|placeholder|label)=\{?"([^"]{2,})"/g,                         // attributes
  /\b(?:uxPanel|uxFRow|kv|shSay|uxMini|uxAct|setTScoreError|setTNotice|empty|card|line|uxPick|uxPickG|uxSegIn|uxNumIn|uxFRow|uxCbRow|uxTCan|probs\.push)\(\s*["`]([^"`]{2,})["`]/g,
  /\?\s*"([A-Z][^"]{2,})"\s*:\s*"([A-Z][^"]{2,})"/g,
  /\bpageTab\(\s*"[^"]*",\s*"([^"]{2,})"/g,                                        // a page's tabs                                 // a ? "X" : "Y"
];
src.forEach((l, i) => {
  const t = l.trim();
  if (t.startsWith("//") || t.startsWith("*") || t.startsWith("/*") || t.startsWith("{/*")) return;
  for (const p of pats) for (const m of l.matchAll(p)) for (const s0 of m.slice(1)) {
    if (!s0) continue;
    const s = s0.replace(/\$\{[^}]*\}/g, "N").trim();
    if (!s || /^[A-Z0-9 %+\-/·.,:()&;#!?']+$/.test(s) && !/[a-z]/.test(s)) continue;   // codes, numbers, caps
    if (/[\\{}=<>]|https?:|\.(png|tsv|md|json)\b|^[a-z-]+$/.test(s0)) continue;        // code, paths, class names
    if (allow.has(s0.trim())) continue;
    const why = [];
    const b = BANNED.find(r => r.test(s)); if (b) why.push("narrates: " + b.source);
    const words = s.split(/\s+/);
    if (words.length > 5) why.push("sentence, " + words.length + " words");
    if (/[a-z]\.$/.test(s)) why.push("ends in a full stop");
    if (words.slice(1).some(w => /^[a-z]/.test(w) && !OK_LOWER.test(w))) why.push("not Title Case");
    if (why.length && !seen.has(i + s0)) { seen.add(i + s0); out.push(`App.tsx:${i + 1}  "${s0.trim()}"  (${why.join("; ")})`); }
  }
});
if (out.length) { console.log(out.join("\n")); console.log(`\n${out.length} label${out.length === 1 ? "" : "s"} to fix (or review into test/labels-allow.txt)`); process.exit(1); }
console.log("labels: all clean");
