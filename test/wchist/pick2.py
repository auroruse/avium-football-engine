# ONE CUP A YEAR, second pass (user, 6 December 2026): Nichirin as deep as the played Cups allow without another title
# or a 4+ defeat, third place above all, and the titles spread as evenly as possible among the Evrian sides.
# Objective: most Nichirin depth (W excluded; F and 3rd count 4, 4th 3, QF 2, R16 1), then fewest titles outside Evria
# (bar the pins and Nichirin's), then fewest Evrian titles over CAP for any one side, then the winners most likely as the
# engine played the era (each year's share of titles over the unconditioned Cups, run 1), then the most thirds. A flat
# spread where the weakest Evrian side wins as often as Elvester is not the ask; the cap evens the top and the shares keep
# the order. Hill-climbs from many seeded starts.
#
#   python3 test/wchist/pick2.py out.jsonl... [--nch YEAR]     writes picks.json and prints the list
import json, sys, random, collections, os
D = os.path.dirname(os.path.abspath(__file__))
args = [a for a in sys.argv[1:] if not a.startswith("--") and not a.isdigit()]
NCH_YEAR = next((int(sys.argv[i + 1]) for i, a in enumerate(sys.argv) if a == "--nch"), None)
NON_EVRIAN = {"NCH", "ESU", "AUR", "PON", "ANT", "HOL", "SAL", "CAL", "ARU", "EIV", "AXE", "CAH", "FUR", "GAI", "GIA", "GUA", "PER", "SGD"}
cups = [json.loads(l) for f in args for l in open(f) if l.strip()]
by = collections.defaultdict(list)
for c in cups:
    if "err" not in c: by[c["y"]].append(c)
YEARS = sorted(by)
def nch(c):
    if "NCH" not in c["field"]: return "out"
    if c["win"] == "NCH": return "W"
    if c["ru"] == "NCH": return "F"
    if c["third"] == "NCH": return "3rd"
    last = "G"
    for st, h, a, *_ in c["m"]:
        if "NCH" in (h, a) and st != "3P": last = "G" if st.startswith("G") else st
    return "4th" if last == "SF" else last
CAP = 3
DEPTH = {"F": 4, "3rd": 4, "4th": 3, "QF": 2, "R16": 1}
def final(c):
    st, h, a, hg, ag, eh, ea, ph, pa = next(x for x in c["m"] if x[0] == "F")
    return f"{h} {hg + (eh or 0)}-{ag + (ea or 0)} {a}" + (" aet" if eh is not None else "") + (f" ({ph}-{pa} pens)" if ph is not None else "")
# collapse each year's Cups to one per (winner, Nichirin finish), keeping the first seen
opts = {}
for y in YEARS:
    seen = {}
    for c in by[y]: seen.setdefault((c["win"], nch(c)), c)
    opts[y] = list(seen.values())
import math
nat = {y: collections.Counter(c["win"] for c in by[y] if not c.get("deep")) for y in YEARS}
def lik(y, w): return math.log((nat[y][w] + 0.5) / (sum(nat[y].values()) + 0.5 * 40))
titles_pre = [y for y in YEARS if y < 1930 and any(c["win"] == "NCH" for c in by[y])]
def score(sel):
    deep = sum(DEPTH.get(nch(sel[y]), 0) for y in YEARS if nch(sel[y]) != "W")
    t = collections.Counter(c["win"] for c in sel.values() if c["win"] not in NON_EVRIAN)
    outside = sum(1 for y in YEARS if sel[y]["win"] in NON_EVRIAN and sel[y]["win"] != "NCH" and y != 1924)
    thirds = sum(nch(sel[y]) == "3rd" for y in YEARS)
    over = sum(max(0, n - CAP) for n in t.values())
    return (deep, -outside, -over, round(sum(lik(y, sel[y]["win"]) for y in YEARS), 6), thirds)
best = None
rng = random.Random(20261206)
for ny in ([NCH_YEAR] if NCH_YEAR else titles_pre):
    pool = {y: [c for c in opts[y] if y >= 1930 or (c["win"] == "NCH") == (y == ny)] for y in YEARS}
    for start in range(40):
        sel = {y: rng.choice(pool[y]) for y in YEARS}
        sc = score(sel); better = True
        while better:
            better = False
            for y in YEARS:
                for c in pool[y]:
                    if c is sel[y]: continue
                    old = sel[y]; sel[y] = c; s2 = score(sel)
                    if s2 > sc: sc = s2; better = True
                    else: sel[y] = old
        if best is None or sc > best[0]: best = (sc, dict(sel), ny)
sc, sel, ny = best
t = collections.Counter(c["win"] for c in sel.values())
fin = collections.Counter(nch(sel[y]) for y in YEARS)
print(f"Nichirin title {ny}; depth {sc[0]}, titles outside Evria {-sc[1]}, Evrian titles over {CAP} {-sc[2]}, log-likelihood {sc[3]:.1f}, thirds {sc[4]}")
print("Nichirin finishes:", dict(fin))
print("titles:", ", ".join(f"{k} {n}" for k, n in t.most_common()))
for y in YEARS:
    c = sel[y]
    print(f"{y}  {c['win']:<4}{c['ru']:<5}{final(c):<38}3rd {c['third']:<4} NCH {nch(c):<4} (k={c['k']}, {c['src']})")
json.dump({str(y): {"k": sel[y]["k"], "src": sel[y]["src"], "win": sel[y]["win"], "ru": sel[y]["ru"]} for y in YEARS},
          open(os.path.join(D, "picks.json"), "w"), indent=1)
