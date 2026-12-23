# The season archive

The Leagues tab reads this folder. `vite.config.js` enumerates it at build time (and watches it in
dev), so adding a season is one file drop — no code change, no manifest to keep in step.

## Season files

A season is one JSON file, `<comp>/<season>.json` (`src/data/seasonfile.js`, version 1): its report as
blocks (`report`), its leaderboards (`stats`), and for a season simmed since December 2026 the rules it ran
on (`rules`), its sides and squads (`sides`) and every match's full result (`matches`, each opened as a
match report from its score). Readers that want the old two files get them from `seasonMd` and `seasonTsv`;
scripts outside the app read a mirror of the old `.md`/`.tsv` through `scripts/pstats.mjs` or
`scripts/pstats.py`. The build writes `index.json` (every season's boards and what it holds), which the app
reads instead of fetching each file. A league season is `<comp>/<YY>-<YY>` (`nl1/33-34`) in the older
archive and `<comp>/<YYYY>` from 1934 on, named for the year it ends.

**Seasons come in through the registry.** An editor exports a finished season from the tournament page
(Season File (.json)), sends it from Editor, Seasons, and the overseer files it or turns it down there. Only
sides of the sender's own nation may be in it. The file carries each simmed match's job (its seed and
everything it was played from), so the review plays a sample again and must get the same results; it also
counts typed results and matches with no job, and says when the file was simmed on another engine. Filing
writes `<comp>/<season>.json` to main without the jobs; it shows here after the next build.

**A renamed club is renamed here too.** The registry keeps a club's old names in `formerly`; on every change to the
records `.github/workflows/renames.yml` runs `scripts/renames.mjs`, which writes the club's name now over the old ones
in the season files, `winners.tsv`, `hof.tsv` and `src/data/coeff.js`, and redeploys. `trades.tsv` and `finance.tsv`
keep the name a deal or a line was made under. A new code (the old kept in `formerCodes`) moves the club's badge to
`badges/<CODE>.png` and writes the new code over the old in the figures of the seasons it played and the changelog's
rows for those competitions.

**A league season names its own league.** The folder can be called anything (`ao`, `epl`, `ca`):
the app reads the club codes off the TSV's TEAM column, or the club names off a report-only
season's tables, and files the season under the preset league most of those clubs belong to.
Dropping a new league's season is therefore the two files and nothing else. Only competitions a
record cannot name — the international calendar, the cups — are mapped by folder in `PSTATS_COMP`
in `src/App.tsx`, plus `nl1`/`nl2`, which `changelog.tsv` keys its rows on. A folder that is
neither mapped nor detectable shows uppercased.

**Two-digit years are read with a pivot at 50**: `88-89` is 1888/89 and `00-01` is 1900/01. The
archive reaches back forty-five years, so a flat `1900 + n` filed the oldest seasons after the
newest.

## Competitions

`INTL_COMPS` in `src/App.tsx` is the international calendar, and every entry names the **field** it
draws on. That scope is what its Teams and Players tabs are filtered to, so a competition is a
proper competition rather than an archive folder: the World Cup and the Nations League field every
nation, and the Club World Cup fields every club.

A **domestic cup** is not a competition of its own: `LEAGUE_CUPS` names the cup each division's
clubs enter, and the cup then shows as a tab inside every one of those leagues. Both Nichirian
divisions enter the Sei'i Tai Shogun Cup (`stsc/`) and all three Karjanian ones enter the Karjanian
Cup (`kc/`), so one folder serves every league that enters it.

A **league** season needs no entry anywhere. The clubs in its own record vote for it -- see
`detectLeague` -- and two agreeing clubs settle it, so a new division is a drop of files and
nothing else: `ksl/33-34` carries its ten clubs 8-2 to the Karjanian Secondary League, the two
dissenters being sides promoted since. A CUP cannot work that way, because it is entered from more
than one division and its clubs never agree, so every cup is named in `PSTATS_COMP` -- which also
takes it out of detection.

The **Foundation Cup became the Nations League**, which is why the 1932 report carries an older name
than the folder it sits in: the 1932 Foundation Cup is `natl/1932.md`, and keeps the title it was
played under.

## Season reports

`<season>.md` is a markdown document and renders one of two ways.

**A domestic league season** is a run of `## Round N` headings, each with a `| Match | Score |`
table (the exporter adds `Scorers`, and a `### Table after Round N` beside it), closed by a
`## Final Table`. That shape drives the round stepper: pick a round, see its results next to the
standings they produced.

**A league season can carry sections of its own** after its `## Final Table`, each a `## Heading` of
its own: NL2 1935 closes with `## Promotion Playoff`, its `### Quarter-finals`, `### Semi-finals` and
`### Final` captions over knockout fixture tables in the formats below. Each shows as a tab beside the
rounds, drawn the way a tournament's stages are, and a club's page lists those matches with its
season. The table and the champion stay the league's own. NL2 1935's playoff statistics are not in its
boards; from NL2 1936 on, the playoff's are added to the season's. A playoff between two divisions is filed in both seasons' reports,
so each club's page and each season shows it: Varahmehr 1935 closes the Mellī's with `## Relegation
Playoff` and the Bālande's with `## Promotion Playoff`, the same tie in both.

**The Registry's pyramid reads these.** Until a division starts its next season (its clubs are still
the ones in its last table), the clubs that table sends up and down carry the arrows where they stand:
the places a league's record gives in `up` and `down` (`src/data/leagues.json`), and besides those, a
playoff's last match, its winner going up from the division below or its loser down from the one above.

**A college league's season** (the All-Nichirin Collegiate Championship, filed as `ancc/<YY>-<YY>`) is written in the tab
format below, with its two tabs named for what they are: `## Conferences` (each conference's table under `### <its
name>`, the two it sent through in bold, then its rounds as `### Round N — <its name>`) and `## Playoff` (`### Quarter-finals`,
`### Semi-finals`, `### Final`). Its clubs file it under the league, as any league season's do, and the app reads it as a
tournament for its champion, its Roll Of Honour and its Records, and as a league for a club's season: its place and record
in its conference, and how far it went in the playoff. Nobody goes up or down from it, and its tables are never read for
another league's promotion or relegation. It reads the same filed halfway, before the playoff.

**Everything else** — every tournament — is the canonical tab format: each `## Heading` renders
as a tab inside the season, what sits above the first `##` is the preamble, and a `### Sub`
heading captions whatever follows it. The tab sets are fixed: a group tournament is
`Group Stage | Knockouts`, a double-elimination one is `Upper Bracket | Lower Bracket |
Grand Final` (plus `Group Stage` when it had a group phase). The Group Stage tab is standings
first, then the rounds, the same way a league season reads. No Draw tabs, no Notes tabs, no
preamble prose, no scorer columns anywhere: title, tabs, captions, tables.

The table formats are fixed too, and every file carries exactly these:

- **Standings** — `| # | Team | P | W | D | L | GF | GA | GD | Pts |`, numbered, GD signed,
  **bold** = advanced. The 1932 World Cup recorded no group tables, so its Standings are computed
  from its fixtures, sorted advancers-first then points, goal difference, goals.
- **Group fixtures** — `| Group | Match | Score |` under `### Round N` captions (the Group column
  is absent for a single-league phase's fixtures).
- **Knockout fixtures** — `| Match | Score |` or `| Match | Leg 1 | Leg 2 | Agg |`, `MOTM`
  trailing where recorded. **The winner is the bolded side of the Match cell, always.** A decided
  score is bare (`2-1`); qualifiers are comma suffixes on the deciding cell: `2-2, 7-6 pens`
  (shootout, home side first), `1-2, aet`, `2-2, ag` (away goals — applied wherever a level
  aggregate carried no note, since that is the rule the sources assumed). The app renders pens as
  bracketed counts flanking the score and the qualifiers as coloured tags, with the bracket and
  tag space reserved across the whole table so every row keeps one shape.

The Winner column on a season's banner resolves in order: the top row of `## Final Table`; a
`**Winner:**`/`**Champions:**` line; the bolded side of the report's last `Final`/`Grand Final`
fixture. Every season currently filed resolves one.

**Medals stated over the result.** When the organiser changed the honours after the event, the preamble says so
in up to three lines: `**Winner: X**`, `**Runner-Up: X**`, `**Third: X**`. The matches stay as played; the Roll of
Honour, the titles and each side's stage read the stated medals. Arterra's 2040 Cup (`public/arterra/pstats/ac/2040.md`)
is the one case: Bassyria won the final, its player was banned out of character, and the medals went to Bjornifjordaland,
Etarria and Choppyhausen.

**The exporter writes this format directly.** `buildSeasonMd` in `src/App.tsx` decides the shape
and `test/export.mjs` checks its output against the reader, so an exported season is dropped in as
it comes — no retitling, no trailing champion line, no rewriting `(6-5p)` into `6-5 pens`. A season
with no knockout gets the league shape; one with a knockout gets the tab shape, since a round
stepper cannot show eight group tables to a round.

The reports were converted out of the vault's `Avium/Football/` (archived 11 Dec 2026 at
`~/Documents/NICHIRIN-archive-2026-12-11/Avium/Football/`) — `International/<year>/`, and
`Nichirin League One|Two/<season>/`. Seasons older than 30/31 survive only as a final table, which
is what their TSV in `Historical Seasons/` holds; the club and base-skill block beside it is not
carried in, and neither are the player boards.

The career table is ordered chronologically, and a year holding both a tournament and a league
season is broken by `PSTATS_KIND`: World Cup, then league, then Club World Cup — the same order the
changelog uses. So 1934's World Cup sits above the 33/34 league season, not below it.

Each file is the season's leaderboards side by side, one blank column between boards:

```
#  PLAYER  POS  TEAM  GP  G     #  PLAYER  POS  TEAM  GP  A     #  PLAYER  POS  TEAM  GP  RTG   ...
```

The header cell four columns right of each `PLAYER` names the stat: `G`, `A`, `RTG`, `CC`, `DC`,
`S` (saves, displayed as SV). Boards may be absent — 31/32 has only G, A and RTG, and the career
table leaves those cells blank rather than showing a zero. Player names are written in full
("Trent Hawthorne"), matched case- and diacritic-insensitively against the presets.

**31/32 is the exception, and is left alone deliberately.** It shipped with initials rather than
full names, and it is old enough that no committed version of the presets carries the full spellings
to expand them from — so about 220 of its names cannot be reconciled with anyone, and most of those
players have left the league anyway. Every other file resolves: 33/34 has no unmatched names at all
and the 1934 World Cup has nine. Do not spend time re-deriving them; the source needed to do it was
never written down.

## Rating scale

**The match-rating model changed twice, and the pre-33/34 RTG columns have been converted to the
33/34 model's scale.** All three seasons already agreed on the mean rating (6.89 / 6.82 / 6.81);
what changed was the spread (standard deviation 0.354 / 0.255 / 0.185), so a 7.9 in 31/32 was a far
commoner thing than a 7.9 would be now. The conversion matches each season's mean and standard
deviation to 33/34's, which is a change of units: every ordering and every relative gap survives it.

```
31/32   RTG' = 0.5248 x RTG + 3.1908
32/33   RTG' = 0.7323 x RTG + 1.8157
```

Across the deciles the converted values land within 0.1 of 33/34's own distribution everywhere
except the very bottom of the table, where a single outlier leaves 0.2. The original unscaled
numbers are in the archived vault, under `~/Documents/NICHIRIN-archive-2026-12-11/Avium/Football/Nichirin League One/<season>/`.

## Counting stats

Goals, assists and appearances are real events and mean the same thing in every season. Chances
created, defensive contributions and saves do not: all three were redefined between 32/33 and
33/34, so **32/33's CC, DC and SV columns have been converted too** — 31/32 recorded none of them.

The conversion is a factor per position group, not one league-wide, because the redefinition was
not even across the pitch. A defender's DC roughly doubled; a forward's more than tripled, since
pressing actions high up the pitch now count and did not before. One global factor would have
buried exactly the players the change was meant to lift.

```
CC   DEF x0.7167   MID x0.4325   FWD x0.3266
DC   DEF x2.1052   MID x2.0157   FWD x3.2087
SV   GK  x1.2807
```

Each factor is a least-squares ratio through the origin fitted on the top half of the group: through
the origin because a count of nothing converts to a count of nothing, and on the top half because
these boards list only players with a non-zero value, so their bottom ends hold different
populations (32/33 lists a keeper with 2 saves; 33/34's thinnest keeper has 16).

The World Cup files needed less. Chances created and saves already agree between 1933 and 1934 to
within a few percent per game, so neither was touched; only defensive contributions had moved, and
only for the two position groups that recorded any:

```
DC (1933 World Cup)   DEF x1.4316   MID x1.8844
```

The 1933 Club World Cup needed nothing at all: its rating spread already matches the World Cup
files it sits beside, and its defensive-contributions board lists 84 forwards, so it was recorded
under the later definition and is filed unconverted.

1933's World Cup records **no** defensive contributions for forwards or goalkeepers — under that definition they
registered none at all, where in 1934 they average 0.43 and 0.25 a game. Those are blank rather than
scaled, since there is nothing to scale. 1932 carries no CC, DC or saves boards whatsoever.

Because the factors differ by position, the converted boards were re-sorted and renumbered — that
reordering is the correction, not a side effect. Residual error against 33/34's own distribution is
around 2–5 across the top half of each board, except forwards' DC at 8.5: that group's redefinition
is the least linear of the seven and its converted figures are the roughest in the archive.

## The 1936 engine

Every season filed before the 1936 Nichirian seasons was converted to the engine those seasons were
played on, with NL1 1936, NL2 1936 and the 1936 Sei'i Tai Shogun Cup as the reference. Goals
and appearances are untouched. Assists are scaled to the reference's 0.818 a goal, the same way as
the counts below.

**RTG**: each season's mean is moved to the reference's 6.81, and its spread to what the reference
gives for a season of that length, since a season of a few matches spreads its averages wider than
one of forty. The spread of the qualified men's averages is fitted as `sd² = 0.0531 + 0.4380 / n`,
`n` the qualified men's mean appearances. A linear change of units, so every ordering survives it.

**CC, DC and SV**: a factor per position group per season, setting each group's rate per 90 minutes
(per appearance in the files without minutes) to the reference's. Counts are rounded so each group's
total is the scaled total; a man who scales to nothing leaves the board. Boards are re-sorted and
renumbered.

## The 28 November 2026 ratings

Every RTG board, 1936 included, was moved onto the rating model of 28 November 2026, which pays
against expectation and no longer gives every position the same share of high marks. A linear change
of units could not do it, because the new model moves positions against each other. Within each
position (GK, DEF, MID, FWD) a man keeps his rank; the position takes the distribution the new engine
gives a group of that size. It is a quantile map, taken separately for the qualified men and for the
rest. The reference is three NL1 seasons played on the new engine (keepers on that evening's refit, which put them
at the same par as everyone else): each man's season is re-drawn
300 times from it, his starts taken from one of its regulars and his substitute appearances from its
appearances at his minutes, so a cup of one-match men spreads like a cup and a forty-match league
like a league. Boards are re-sorted and renumbered. Goals, assists and every other board are
untouched.

The man-of-the-match figures in the 1932 knockout reports were moved the same way, onto the new
engine's man of the match, rank kept.

Season MVPs are read off these boards, so 27 of them changed hands; no World Cup's did.

## changelog.tsv and changelog-old.tsv

Two files of one shape, split on 23 December 2026: `changelog.tsv` holds the seasons from 1932 on (the registry server reads
it on every deal, so it stays small), `changelog-old.tsv` everything before. The app loads the old one with the old seasons'
boards (`index-old.json`), the first time a page past the Registry's front page is opened.


Every post-tournament rating adjustment, one row per player:

```
SEASON   COMPETITION   PLAYER   TEAM   POS   OLD   NEW
33/34    nl1           Miltiadis Galanis   VIR   FWD   87   91
```

`SEASON` and `COMPETITION` mirror the season files so the Rating Changelog sits on the same grid as
the career table above it: a `COMPETITION` matching a folder name resolves to its full title, and
anything else — a cup, an international tournament — prints verbatim.

**Rows are in chronological order and are displayed in file order**, earliest first, the same way
the career table reads. Within a year that means World Cup, then league season, then Club World Cup.
Order matters beyond presentation: a player's entries are a chain of old-to-new steps, so one batch
filed out of sequence shows up as a rating that jumps between rows.

When a gap does turn up — a tournament that adjusted somebody but was never filed — close it by
moving the **earlier** entry, keeping the delta it was filed with and shifting both its figures. The
newest entry is the one that has to stay put, because it is what the live preset carries; the size
of an adjustment is what the row is actually recording, so that is preserved rather than the
absolute figures around it.

`TEAM` is always a team code, club or national, resolved to a crest and a full name. A side that no
longer fields a team keeps its code: the badge in `public/badges` outlives the preset, so it still
renders like any other national team, just with nothing to open behind it. Give it a full name by
adding the code to `FORMER_TEAMS` in `src/App.tsx`; without an entry it shows the bare code, which
is better than an invented name.

## hof.tsv

The Hall of Fame, one row per inductee:

```
PLAYER          POS     NAT   CLUB   OVR   INDUCTED
Taiga Bashira   LW/ST   NCH   DYM    89    1934
```

A row is the identity the roster last held — position, nation and club codes, rating — and it is
what the Player page falls back on once the man has left every preset. His career table and his
changelog entries still come from the archive, keyed on his name like anyone else's, so removing
him from the presets loses nothing that was recorded. Rows display in file order. `NAT` and `CLUB`
resolve to crests and full names the same way `changelog.tsv`'s `TEAM` does, and fall back to
`FORMER_TEAMS` and then the bare code.
