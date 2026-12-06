# World Cup history re-sim, 1900-1931 (working notes, 5 December 2026)

Untracked work in progress. Do not commit until the user says C&P. Memory: project_wc-history-resim.

## The brief (user, 5 December 2026)

Re-sim every World Cup before 1932 as an **annual** competition from 1900 (1915, 1916, 1917 cancelled for the Great War:
29 Cups), with historical players and managers. Mostly invented men (the user will rename them later), retired ones in the
hall of fame; today's older players appear once old enough, so their careers stop starting abruptly when the old engine
added them. Match reports, no stadiums or venues. Run on cloud cores until the results are good (that sentence is the
user's go for cloud runs and lab-branch pushes; nothing else is pre-approved).

Requirements:
1. No colonies before 1932 (Avium Map `nations.tsv` STATUS column "Colony").
2. No injuries (the app's `injuries` config flag, already exists; no engine change).
3. Winners free before 1930 except: E.S.U. wins 1924, Elvester wins 1928, Nichirin has exactly one title before 1930.
   1930 (Nichirin bt Karjania 2-0, third Arverne) and 1931 (Askurias bt Auritania 1-0, third Elvester) keep winner and
   runner-up (public/avium/pstats/wc/winners.tsv is the current list, to be rewritten for 1900-1931).
4. Strengths from headcanon by era: Evria dominant before 1920, others grow after the war.
5. Cloud cores until good results.
6. Existence: Varahmehr none before 1932; Holy Evrian Empire none after 1914; Nordmark, Arlbern, Ymiria none after 1931;
   others may later be swapped for Independent XI placeholders if they had no football then.
Preference: Nichirin never loses by more than 3; solid potential, no breakout until recent times.

User clarifications:
- "Ignore Talopedia details" for this project.
- U.S.E. is the E.S.U. before 1922 (Elysian Civil War ended in the E.S.U.'s victory). Same side, code ESU, named U.S.E. to 1921.
- Calveria exists until the E.S.U. annexed it in 1933.
- Turulia replaced Genosa. Nitravia split off from Turulia in 1930 (a real IC nation).
- Ymiria also takes West Germans.
- Field: "pretend that qualifiers happened with weighted random selection" (no qualifier matches simmed).
- Parallels the user set: Eivorie = Ireland, Carestur = Occitania + Catalonia, Antiqa = Gran Colombia (football),
  Sylezyjo = Ukraine, Arverne = France + Belgium. **IRL parallels are for SKILL only.**
- Names: "create all-new, broad pools. Repetition with current names is allowed but discouraged when it gets TOO
  repetitive." Pools must follow each nation's CURRENT name composition (user, angrily, after I used parallels).
- Nichirin, E.S.U., Antiqa, Marskapia, Giathka: "tables can just be adjusted a little" where today's men are stronger.

## Files here

| File | What |
|---|---|
| `strength.tsv` | Team rating per side at 1900, 1905, 1910, 1915, 1920, 1925, 1930 (engine team-OVR scale = mean of the XI). `-` = side did not exist. Approved by the user. |
| `names.json` | 42 name pools, `{CODE: {"groups": [{name, weight, first, last}], "cross"}}`, built by six Sonnet agents from each nation's measured current names (sources: scratchpad `wcq/names/current/<CODE>.txt`). Sylezyjo cross set to the measured 0.17. |
| `pools.py` | Builds every squad and manager spell; writes `pools.json`; prints the fit. Deterministic (seeded by side code). |
| `pools.json` | `sides`, `years[year][code] = {name, target, xi, raw, squad: [[id, rating]...22], manager}`, `invented` (id h#####: name, side, born, pos, peak), `real` (player id: name, nat, born, r1932), `managers[code]` = chain of spells. |

Codes for sides with no record: HEE Holy Evrian Empire, NMK Nordmark, ARL Arlbern, YMI Ymiria, NIT Nitravia (also a
former side in App.tsx FORMER_TEAMS), CAL Calveria, SLY Slytlia. ESU = U.S.E./E.S.U.

## Sides and spans

38 sides 1900-1914, 40 in 1918-1929, 41 in 1930-1931 (42 rows in all). HEE 1900-1914; NMK, ARL, YMI 1918-1931;
NIT 1930-1931; everyone else 1900-1931. Out: every colony, Noradia (Elvesterian dependency), Uj-Pannonia, Mirovi XI,
Brestovi XI (exile XIs), The Verdanie (no engine side). Open, unasked: Turulia still 80 in 1930 despite losing Nitravia;
Selmira and Skjarnland come out up to 2.4 over the table in the late 1920s (squads lowered); Marskapia 1.4 over in 1931.

## How pools.py works

- Age curve (a year's change at each age, keepers three years later): <=20 +3, 21-22 +2, 23-25 +1, 26-29 0, 30-31 -1,
  32-34 -1.5, 35+ -2.
- Today's men: rating in 1932 = first changelog OLD for the name, else today's OVR; worked back a year at a time. Playable
  17-37. Hall of Fame men not in the records (hof.tsv: Bashira, Takanen) born 1908. Alemannia's men go to HEE until
  1914, then by name: Czech or southern endings -> ARL, Dutch markers or West German endings (-kamp, -horst, -brink, -beck,
  -mann, -feld, ...) or 30% of the rest by crc32 -> YMI, else NMK. Colonies' men do not play.
- Invented men: three per side per birth year (from span start - 42 to span end - 16), group weights GK 2 / CB 3 / FB 3 /
  MID 4 / ATT 4, debut 17-20, retire 31-35 (keepers 34-38). Peak = side level at birth+28 + 4.0 x z.
- Squad: 22 = GK 3, CB 4, FB 4, MID 5, ATT 6 (short lines filled from the best left, never a keeper). XI = GK 1, CB 2,
  FB 2, MID 3, ATT 3; team rating = XI mean. Today's men get first call within 3 points (PREFER).
- Fit: side level per peak year, 80 passes, so each year's XI mean hits the table. Then any side-year whose raw XI is
  above the table has its whole squad lowered by the gap (`raw` vs `xi` in pools.json).
- Managers: each nation's first-tracked manager (spells.js first spell, else teams.json) took over 1-6 years before 1932
  (never before age 35); before him a chain of invented managers, 2-7 years each, born 36-52 before taking over, rating
  = table level +/- 2.5, style = the nation's current style half the time else one of ME_STYLE_ADJ's neighbours; 15%
  chance of hiring a free manager from another nation within 3 of the level. HEE/NMK/ARL/YMI/CAL/SLY/NIT all invented.
- Last run: 3,252 invented men play (born 1862-1913), 807 of today's men play before 1932, every side-year within 1.4 of
  the table; 300 manager spells (247 invented, 32 real, 21 hired abroad).

## Built (5 December 2026, after compaction)

- `sides.mjs` (run with `node --experimental-strip-types`, it imports src/data/squads.js): each year's 22 slotted by
  bestSquad (free bench) into the manager's shape; shape = the nation's current one when he is today's manager, else
  current half the time and one of meFormAdj's two nearest otherwise (hash of manager id). No-record sides borrow a shape:
  HEE/ARL/NMK/YMI from ALE, NIT from TUR, CAL from ESU, SLY from AST. The squad then moves by whole points so the XI as
  slotted is within 0.5 of the table. Hall of Fame men (`hof:<name>`) take their hof.tsv positions. No traits on anyone.
  Writes `sides.json`.
- `play.mjs`: one Cup per (year, k), seed from (y, k). Field drawn weighted exp((rating - best) / FIELD_T), FIELD_T 2.5;
  in by right: 1924 ESU, 1928 ELV, 1930 NCH+KAR, 1931 ASK+AUR. Four pots by rating; group order and tiebreaks as
  test/wc1936.mjs; bracket 1A-2B...; third-place match; neutral, injuries off, managers on. One JSON line a Cup.
- `summary.py out.jsonl...`: title spread per year, pin hit rates, goals a match, KO upsets (winner 4+ below), Nichirin
  losing by 3+.
- Smoke (Mac): 1900 and 1924 Cups, 96 matches, 2.9 goals a match, ~3.7 s a match per core.
- No trials (user, 6 December: "just play the actual runs"). The rules are played in (play.mjs PIN, NEVER_BY): a pinned
  side's group replayed until it goes through (finalists on opposite halves), its ties until it wins, 1930/1931 final
  until 2-0 / 1-0 in 90 minutes; any Nichirin defeat by 4+ replayed. Nichirin's one pre-1930 title is left to selection.
- Run 1: lab/wchist-run1 (690adf6d) on 20 cloud runners, plus the Mac's 10 cores (WC_K0=1000000, WC_SRC=mac), 44 min
  each. Output in test/wchist/runs/ (cloud1.jsonl, mac1.jsonl). A kept Cup replays on its own kind of machine.

- Pick 1 (pick.py, kept as picks1.json): Nichirin's title 1919, Elvester 10 titles. User, 6 December 2026: "Have Nichirin
  finish 3rd much more often and maximize finishing places without giving more titles or big losses. Also distribute past
  titles more evenly between Evrians, not just Elvester." Run 1 alone could not do both: at Nichirin's best finish most
  years had one possible winner, Elvester in six of them.
- Run 2: play.mjs WC_DEEP=1 (Nichirin in the field, its group replayed until it goes through and sits in a different
  quarter from any pinned side, wins every tie before the semi-final, never wins the final, always wins the third-place
  match), every year but 1930. lab/wchist-run2 (a3229588, WC_K0=2000000) plus the Mac (WC_K0=3000000), 44 min each.
  A kept deep Cup replays with WC_DEEP=1. Output runs/cloud2.jsonl, runs/mac2.jsonl.
- pick2.py: most Nichirin depth (F and 3rd 4, 4th 3, QF 2, R16 1), then fewest titles outside Evria bar the pins, then
  the smallest sum of squared Evrian title counts, then the most thirds.

- Run 2 result: 897 cloud + 116 Mac Cups, no errors. A few deep Cups in pinned years run for hours (group replays until
  Nichirin and the pinned side sit in different quarters); those workers were cut off. pick2.py: Nichirin 3rd 25 times,
  runner-up twice, titles HEE, VIC, TUR, ARV, ELV, SKJ, ARL, ASK 3 each.
- Picker page (user, 6 December 2026: "Make a picker page where I can handpick cups per year"):
  https://claude.ai/artifact/5pMLptMiYVNyqPGjWvQypW, built by picker.py into review/ (cups.json, meta.json with
  picks.json as the default). His picks are in the page store, collection "picks", one doc per year {id, k, src, deep};
  no doc means the script's pick. Read them back with ArtifactData list before step 5.

- User's picks (6 December 2026) resolved into final.json (29 Cups: 26 cloud, 3 Mac). Replay: play.mjs WC_JOBS="y:k:d"
  and WC_FULL=1 (each row carries the match's whole result; a worker waits for its lines to reach the parent before it
  leaves, after a first replay lost everything that way). Cloud lab/wchist-replay2, Mac runs/replay-mac.jsonl.
  write.mjs checks each replay match-for-match against the Cup as first played, then writes wc/<year>.json and the
  1900-1931 rows of wc/winners.tsv.
- Retired (user: "File the invented men and managers who are no longer active today as retired"): retire.py. 2,096 of
  the 2,275 invented men in the kept Cups' squads (careers over before 1936) and 148 of 152 invented managers, as
  retired records p8479 on (p8476-p8478 renumbered p10576-p10578: the registry gave those ids to Antiqa's men) and m0425 on; ids.json maps pool ids to them for the season files. 179 men still of playing
  age were filed retired too by rest.py (p10579 to p10757); 4 managers in work to 1931 and under 69 are not filed. Nationality: HEE to ALE, CAL to ESU, NIT to TUR.

## Next steps

1. **Engine sides.** For each Cup year, turn each side's 22 into an engine team: positions from `pos`, formation from
   the manager (current formation or a `meFormAdj` neighbour, src/engine/formations.ts), style from the manager. Model on
   test/hist/side.mjs (the NL1 history re-sim built generic sides with E.buildSquad) but with real named men and a real
   manager object. Squads need no injuries.
2. **Fields.** 16 sides 1900-1923 (four groups of four, then quarter-finals), 32 from 1924 (the 1932 shape: eight groups,
   round of 16). Drawn each year by weighted random selection on table strength. Not objected to; confirm nothing new.
3. **Trial cloud run.** Every year ~32 times (about 40k matches, ~1 h on 20 ARM runners via lab/* branch, see memory
   engine-infra#Cloud lab: build the commit with a temp GIT_INDEX_FILE incl. untracked test files, LAB_TEST in
   test/specs/run.env, never push main). Report title spread, upsets, goals a match, Nichirin's worst defeat. Tune the
   table, rerun until the user is happy.
4. **Selection.** Run each year until a draw meets every rule (pins above, Nichirin one pre-1930 title, Nichirin never
   loses by 4+, nobody runs away with the era); keep that draw. User reviews the winners list and every final.
5. **Write.** wc/1900.json ... wc/1931.json in the 1932 archive shape (scripts/pstats.mjs, src/data/seasonfile.js
   fromPair from md+tsv; report like wc/1932: groups then knockouts, match reports, player boards), winners.tsv rewritten,
   invented men and managers filed as retired (hall of fame), App checks (type scan + vite build). C&P on the user's word.

Caveat: cloud results are not bit-identical to the Mac; write reports straight from the cloud output.
