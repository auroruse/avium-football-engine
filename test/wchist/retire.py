"""THE INVENTED MEN AND MANAGERS OF THE 1900-1931 WORLD CUPS, FILED AS RETIRED (user, 6 December 2026: "File the invented
men and managers who are no longer active today as retired").

Who: every invented man (h#####) in the squad of a side at a kept Cup (test/wchist/final.json), and every invented
manager (hm####) who led one there.
- A man is no longer active when his career, as pools.py drew it (debut 17-20, retirement 31-35, keepers 34-38), ended
  before today's season, 1936. A man young enough to still be playing is left out: he is in no squad today.
- A manager is no longer active unless his last spell ran to 1931 and he is younger in 1936 than the oldest manager in
  work in the records. Nobody who matches is filed.

Each becomes a retired record in src/data/players.json or managers.json, numbered after the last there, and the season
files name him by that record (write.mjs reads test/wchist/ids.json). His name is "Given SURNAME"; his nationality is the
nation he played for, a nation gone since then by its successor (the Holy Evrian Empire's men are Alemannian, as
pools.py drew them; Calveria went into the E.S.U.; Nitravia's men are Turulian, as pools.py styled them). His rating is
the best he played at in any Cup year, his position the one he played. A birthday is drawn from his id, since the pools
keep only the year.

    python3 test/wchist/retire.py [--dry]
"""
import json, os, re, sys, zlib, collections
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
dry = "--dry" in sys.argv
NOW = 1936
SUCCESSOR = {"HEE": "ALE", "CAL": "ESU", "NIT": "TUR"}

# The pools as drawn, with each man's debut and retirement, which pools.json does not keep: pools.py run up to the draw.
src = open(os.path.join(D, "pools.py")).read()
g = {"__file__": os.path.join(D, "pools.py"), "__name__": "pools"}
exec(src[:src.index("# Each side's level by peak year")], g)
career = {m["id"]: m for m in g["inv"]}
P = json.load(open(os.path.join(D, "pools.json")))
for i, m in P["invented"].items():
    c = career[i]
    assert (c["side"], c["born"], c["pos"]) == (m["side"], m["born"], m["pos"]), i

S = json.load(open(os.path.join(D, "sides.json")))["years"]
FINAL = json.load(open(os.path.join(D, "final.json")))
field = {}
for l in open(os.path.join(D, "review", "cups.json")):
    c = json.loads(l)
    f = FINAL.get(str(c["y"]))
    if f and f["k"] == c["k"] and f["src"] == c["src"]: field[c["y"]] = [r[0] for g_ in c["groups"].values() for r in g_]
assert len(field) == len(FINAL), (len(field), len(FINAL))

men, mgrs = {}, {}
for y, codes in field.items():
    for code in codes:
        s = S[str(y)][code]
        for m in s["men"]:
            if not re.fullmatch(r"h\d{5}", str(m["id"])): continue
            e = men.setdefault(m["id"], {"first": m["first"], "last": m["last"], "side": code, "ovr": 0, "pos": m["own"]})
            e["ovr"] = max(e["ovr"], m["ovr"])
        mg = s["manager"]
        if str(mg["id"]).startswith("hm"): mgrs[mg["id"]] = mg
# A man's best rating over every Cup year, not only the kept Cups' (he played the years between).
for y in S:
    for code, s in S[y].items():
        for m in s["men"]:
            if m["id"] in men: men[m["id"]]["ovr"] = max(men[m["id"]]["ovr"], m["ovr"])

spells = collections.defaultdict(list)
for code, chain in P["managers"].items():
    for m in chain: spells[m["id"]].append(m)
PL = json.load(open(os.path.join(E, "src/data/players.json"))); MG = json.load(open(os.path.join(E, "src/data/managers.json")))
oldest = max(NOW - int(r["born"][:4]) for r in MG if r.get("born") and not r.get("retired"))

def caps(w): return "ß".join(x.upper() for x in w.split("ß"))   # schema.js upperName
def titled(w): return re.sub(r"(^|[\s'\-’])(\w)", lambda x: x.group(1) + x.group(2).upper(), w.lower())
# The surname rule is the records' own (src/data/schema.js surnameFromCaps), asked of node once for every surname.
FROMCAPS = {}
def fromcaps(lasts):
    import subprocess
    out = subprocess.run(["node", "--input-type=module", "-e",
        "import { surnameFromCaps } from './src/data/schema.js'; const a = JSON.parse(process.argv[1]);"
        "console.log(JSON.stringify(Object.fromEntries(a.map(x => [x, surnameFromCaps(x)]))))", json.dumps(lasts)],
        cwd=E, capture_output=True, text=True, check=True).stdout
    FROMCAPS.update(json.loads(out))
def nameof(first, last):
    first = first.replace("_", " ")
    r = {"name": (first + " " if first else "") + caps(last)}
    if FROMCAPS[caps(last)] != last: r["surname"] = last
    return r
def bday(i, y):
    h = zlib.crc32(i.encode()); mo = h % 12 + 1; return f"{y}-{mo:02d}-{(h // 12) % 28 + 1:02d}"
def nid(rows, letter, k): return letter + str(max(int(r["id"][1:]) for r in rows) + k).zfill(4)

FIRSTS = set()
for v in json.load(open(os.path.join(D, "names.json"))).values():
    for grp in v["groups"]: FIRSTS.update(grp["first"])
def split(n):
    w = n.split(" ")
    for k in range(len(w) - 1, 0, -1):
        if " ".join(w[:k]) in FIRSTS: return " ".join(w[:k]), " ".join(w[k:])
    return w[0], " ".join(w[1:])

fromcaps(sorted({caps(m["last"]) for m in men.values()} | {caps(split(sp[0]["name"])[1]) for sp in (spells[i] for i in mgrs)}))
ids, newp, newm, active = {}, [], [], []
for i in sorted(men):
    m, c = men[i], career[i]
    if NOW - c["born"] <= c["retire"]: active.append(i); continue
    rid = nid(PL, "p", len(newp) + 1); ids[i] = rid
    newp.append({"id": rid, **nameof(m["first"], m["last"]), "nat": SUCCESSOR.get(m["side"], m["side"]), "ovr": m["ovr"],
                 "born": bday(i, c["born"]), "pos": m["pos"], "retired": True})
still = []
for i in sorted(mgrs):
    sp = spells[i]; last = max(s["to"] for s in sp); m = sp[0]
    if last >= 1931 and NOW - m["born"] < oldest: still.append(i); continue
    rid = nid(MG, "m", len(newm) + 1); ids[i] = rid
    first, lastn = split(m["name"])
    newm.append({"id": rid, **nameof(first, lastn), "nat": SUCCESSOR.get(m["nat"], m["nat"]), "ovr": m["ovr"],
                 "born": bday(i, m["born"]), "style": m["style"], "retired": True})

print(f"men: {len(men)} invented in the kept Cups' squads; {len(newp)} retired, {len(active)} still of playing age in {NOW}")
print(f"managers: {len(mgrs)} invented led a side there; {len(newm)} retired, {len(still)} still in work in 1931 and under {oldest}")
print("by nation:", collections.Counter(r["nat"] for r in newp).most_common())
for r in newp[:3] + newm[:3]: print("  ", json.dumps(r, ensure_ascii=False))
if dry: sys.exit()
def dump(path, rows):
    with open(path, "w") as f: f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")
dump(os.path.join(E, "src/data/players.json"), PL + newp)
dump(os.path.join(E, "src/data/managers.json"), MG + newm)
json.dump(ids, open(os.path.join(D, "ids.json"), "w"), indent=0)
print("written: players.json, managers.json, test/wchist/ids.json")
