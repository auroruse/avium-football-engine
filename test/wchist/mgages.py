"""MANAGERS' AGES (user, 6 December 2026: "Change ages of all current managers with portraits to match their appearance and
make both historical and current managers have a wider age range that fits their time active").

- A manager with a portrait takes the age he looks (read off public/avium/players by eye), kept inside his active years.
- Every other manager keeps his place in the order of ages, spread over a wider curve: a man in work today over a normal
  curve of mean 50 and spread 9.5, from 31 to 74; a retired man by his age when he first managed, mean 42 and spread 7.5,
  from 28 to 64.
- Then what he managed must fit: 28 or older the first year he managed (the Cup files of 1900-1931, the pools' spells,
  a side's listed spells, else 1932 for a man in work), and 76 or younger the last.
- His day and month stay; only the year moves.

    python3 test/wchist/mgages.py [--dry]
"""
import json, os, re, sys, unicodedata, collections, statistics
from statistics import NormalDist
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
dry = "--dry" in sys.argv
NOW = (1936, 4, 26)
fold = lambda s: "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()
disp = lambda n: " ".join(w[0] + w[1:].lower() if len(w) > 1 and w.isupper() else w for w in n.split(" "))
MG = json.load(open(os.path.join(E, "src/data/managers.json"))); T = json.load(open(os.path.join(E, "src/data/teams.json")))
byname = {fold(disp(m["name"])): m for m in MG}

# The ages the portraits show. Tatara looks older, but he played for Nichirin from 1909 to 1914: 58 keeps him 31 to 36 then.
LOOKS = {"m0001": 42, "m0004": 63, "m0041": 67, "m0042": 55, "m0060": 50, "m0061": 58, "m0062": 63, "m0063": 38,
         "m0064": 45, "m0065": 65, "m0067": 38, "m0075": 50, "m0077": 33, "m0171": 31, "m0244": 38, "m0358": 62}
# A first year the files do not show: Vaikonen coached Karjania from its foundation in 1886 (the Talopedia).
FIRST = {"m0500": 1886}

act = collections.defaultdict(set)
for y in range(1900, 1932):
    f = os.path.join(E, f"public/avium/pstats/wc/{y}.json")
    if os.path.exists(f):
        for s in json.load(open(f))["sides"]:
            m = byname.get(fold(s.get("manager") or ""))
            if m: act[m["id"]].add(y)
P = json.load(open(os.path.join(D, "pools.json")))
for side, ch in P["managers"].items():
    for x in ch:
        m = byname.get(fold(x["name"]))
        if m and x["from"] <= 1931: act[m["id"]] |= {x["from"], min(x["to"], 1931)}
listed = set()
for t in T:
    for mid, pt in t.get("spells") or []:
        if mid: act[mid].add(int(re.search(r"\d{4}", pt).group(0))); listed.add(mid)
    mg = t.get("manager"); mg = mg.get("id") if isinstance(mg, dict) else mg
    if mg:
        if mg not in listed: act[mg].add(1932)
        act[mg].add(1936)
for k, y in FIRST.items(): act[k].add(y)

def age_now(born):
    y, m, d = map(int, born.split("-")); return NOW[0] - y - ((m, d) > NOW[1:])
def year_for(age, born):
    _, m, d = map(int, born.split("-")); return NOW[0] - age - ((m, d) > NOW[1:])
def spread(rows, mean, sd, lo, hi):
    # rank -> the same quantile of the wider curve
    rows = sorted(rows, key=lambda r: r[1]); n = len(rows); N = NormalDist(mean, sd); out = {}
    for i, (mid, _) in enumerate(rows): out[mid] = max(lo, min(hi, round(N.inv_cdf((i + 0.5) / n))))
    return out

cur = [(m["id"], m["born"][5:] and -int(m["born"].replace("-", ""))) for m in MG if not m.get("retired") and m.get("born") and age_now(m["born"]) > 0]
ret = [(m["id"], min(act[m["id"]]) - int(m["born"][:4])) for m in MG if m.get("retired") and m.get("born") and act.get(m["id"])]
tgt_now = spread(cur, 50, 9.5, 31, 74)
tgt_first = spread(ret, 42, 7.5, 28, 64)

new, moved = {}, []
for m in MG:
    i, b = m["id"], m.get("born")
    if not b or age_now(b) <= 0: continue          # Arterra's managers, born after today in Avium's clock
    ys = act.get(i)
    if i in LOOKS: a = LOOKS[i]
    elif i in tgt_now: a = tgt_now[i]
    elif i in tgt_first: a = tgt_first[i] + (NOW[0] - min(ys))
    else: continue                                  # retired with no years on file: as he was
    if ys:
        first, last = min(ys), max(ys)
        a = max(a, 28 + (NOW[0] - first))           # 28 or older when he first managed
        if i not in LOOKS: a = min(a, 76 + (NOW[0] - last))
    y = year_for(a, b); mmdd = b[5:]
    if mmdd == "02-29" and not (y % 4 == 0 and (y % 100 != 0 or y % 400 == 0)): mmdd = "02-28"
    nb = f"{y}-{mmdd}"
    if nb != b: moved.append((i, disp(m["name"]), b, nb, age_now(b), age_now(nb))); m["born"] = nb

c2 = [age_now(m["born"]) for m in MG if not m.get("retired") and age_now(m["born"]) > 0]
r2 = [min(act[m["id"]]) - int(m["born"][:4]) for m in MG if m.get("retired") and act.get(m["id"])]
print(f"moved {len(moved)} of {len(MG)}")
print(f"in work: {min(c2)}-{max(c2)}, mean {statistics.mean(c2):.1f}, spread {statistics.pstdev(c2):.1f}")
print(f"retired, age first managed: {min(r2)}-{max(r2)}, mean {statistics.mean(r2):.1f}, spread {statistics.pstdev(r2):.1f}")
for x in moved:
    if x[0] in LOOKS or x[0] in FIRST: print("  ", *x)
if dry: sys.exit()
with open(os.path.join(E, "src/data/managers.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in MG) + "\n]\n")
# Tatara the player is the same man.
PL = json.load(open(os.path.join(E, "src/data/players.json")))
for r in PL:
    if r["id"] == "p10242": r["born"] = next(m["born"] for m in MG if m["id"] == "m0061")
with open(os.path.join(E, "src/data/players.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in PL) + "\n]\n")
print("written: managers.json, players.json (Tatara)")
