# ONE CUP A YEAR (World Cup history re-sim, step 4). From every Cup played (play.mjs output), the set that keeps the rules:
# Nichirin wins exactly one before 1930 (the pins and the 4+ rule are already played in), and no breakout before then:
# outside its title year Nichirin's deepest runs count against a set (then four titles in a row). Otherwise each year is a
# Cup as the engine played it, so the era keeps the engine's spread. Seeded, so it is the same set every run.
#
#   python3 test/wchist/pick.py out.jsonl... [--nch YEAR]       writes picks.json beside it and prints the list
import json, sys, random, collections, os
D = os.path.dirname(os.path.abspath(__file__))
args = [a for a in sys.argv[1:] if not a.startswith("--")]
NCH_YEAR = next((int(sys.argv[i + 1]) for i, a in enumerate(sys.argv) if a == "--nch"), None)
S = json.load(open(os.path.join(D, "sides.json")))["years"]
cups = [json.loads(l) for f in args for l in open(f) if l.strip()]
by = collections.defaultdict(list)
for c in cups:
    if "err" not in c: by[c["y"]].append(c)
YEARS = sorted(by)
DEPTH = {"G": 0, "R16": 1, "QF": 2, "SF": 3, "F": 4}
def nch(c):
    if "NCH" not in c["field"]: return "out"
    if c["win"] == "NCH": return "W"
    last = "G"
    for st, h, a, *_ in c["m"]:
        if "NCH" in (h, a) and st != "3P": last = "G" if st.startswith("G") else st
    return last
def final(c):
    f = next(x for x in c["m"] if x[0] == "F")
    st, h, a, hg, ag, eh, ea, ph, pa = f
    s = f"{h} {hg + (eh or 0)}-{ag + (ea or 0)} {a}" + (" aet" if eh is not None else "") + (f" ({ph}-{pa} pens)" if ph is not None else "")
    return s
rng = random.Random(20261206)
choices = [y for y in YEARS if y < 1930 and any(c["win"] == "NCH" for c in by[y])]
if NCH_YEAR and NCH_YEAR not in choices: sys.exit(f"no Cup of {NCH_YEAR} has Nichirin winning; years that do: {choices}")
def score(sel):
    t = collections.Counter(c["win"] for c in sel.values())
    run = max(sum(1 for j in range(i, min(i + 4, len(YEARS))) if sel[YEARS[j]]["win"] == sel[YEARS[i]]["win"]) for i in range(len(YEARS)))
    deep = sum(DEPTH.get(nch(sel[y]), 0) for y in YEARS if y < 1930 and sel[y]["win"] != "NCH")
    return (deep, run >= 4)
best = None
for it in range(300):
    ny = NCH_YEAR or rng.choice(choices)
    sel = {}
    for y in YEARS:
        pool = by[y]
        if y < 1930: pool = [c for c in pool if (c["win"] == "NCH") == (y == ny)]
        sel[y] = rng.choice(pool)
    sc = score(sel)
    if best is None or sc < best[0]: best = (sc, sel)
sc, sel = best
t = collections.Counter(c["win"] for c in sel.values())
print(f"Nichirin depth outside its title {sc[0]}, four in a row {'yes' if sc[1] else 'no'}")
print("titles:", ", ".join(f"{k} {n}" for k, n in t.most_common()))
for y in YEARS:
    c = sel[y]
    print(f"{y}  {c['win']:<4}{c['ru']:<5}{final(c):<34}3rd {c['third']:<4} NCH {nch(c):<4} ({len(by[y])} played, k={c['k']}, {c['src']})")
json.dump({str(y): {"k": sel[y]["k"], "src": sel[y]["src"], "win": sel[y]["win"], "ru": sel[y]["ru"]} for y in YEARS},
          open(os.path.join(D, "picks.json"), "w"), indent=1)
