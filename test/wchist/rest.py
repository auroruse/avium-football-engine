"""THE REST OF THE INVENTED MEN, FILED AS RETIRED (user, 6 December 2026, of Rocco Bongiorno: "Players like Rocco
Bongiurno dont even exist?"). retire.py filed the men whose careers, as pools.py drew them, were over by 1936, and left out
the 179 then still of playing age. They are in no squad today and their names in the Cup files linked to nothing, so each
is filed retired the same way (retire.py: name, nation by successor, his best rating in any Cup year, the position he
played, a birthday drawn from his id), numbered after the last record, and every Cup file, the changelog and ids.json
name him by that record.

    python3 test/wchist/rest.py [--dry]
"""
import json, os, re, sys, zlib, glob, subprocess
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
dry = "--dry" in sys.argv
SUCCESSOR = {"HEE": "ALE", "CAL": "ESU", "NIT": "TUR"}
S = json.load(open(os.path.join(D, "sides.json")))["years"]
FINAL = json.load(open(os.path.join(D, "final.json")))
INV = json.load(open(os.path.join(D, "pools.json")))["invented"]
IDS = json.load(open(os.path.join(D, "ids.json")))
field = {}
for l in open(os.path.join(D, "review", "cups.json")):
    c = json.loads(l); f = FINAL.get(str(c["y"]))
    if f and f["k"] == c["k"] and f["src"] == c["src"]: field[c["y"]] = [r[0] for g in c["groups"].values() for r in g]
assert len(field) == len(FINAL)
men = {}
for y, codes in field.items():
    for code in codes:
        for m in S[str(y)][code]["men"]:
            if re.fullmatch(r"h\d{5}", str(m["id"])) and m["id"] not in IDS:
                e = men.setdefault(m["id"], {"first": m["first"], "last": m["last"], "side": code, "ovr": 0, "pos": m["own"]}); e["ovr"] = max(e["ovr"], m["ovr"])
for y in S:
    for code, s in S[y].items():
        for m in s["men"]:
            if m["id"] in men: men[m["id"]]["ovr"] = max(men[m["id"]]["ovr"], m["ovr"])
PL = json.load(open(os.path.join(E, "src/data/players.json")))
def caps(w): return "ß".join(x.upper() for x in w.split("ß"))
out = subprocess.run(["node", "--input-type=module", "-e", "import { surnameFromCaps } from './src/data/schema.js'; const a = JSON.parse(process.argv[1]);"
    "console.log(JSON.stringify(Object.fromEntries(a.map(x => [x, surnameFromCaps(x)]))))", json.dumps(sorted({caps(m["last"]) for m in men.values()}))],
    cwd=E, capture_output=True, text=True, check=True).stdout
FROMCAPS = json.loads(out)
def nameof(first, last):
    first = first.replace("_", " "); r = {"name": (first + " " if first else "") + caps(last)}
    if FROMCAPS[caps(last)] != last: r["surname"] = last
    return r
def bday(i, y): h = zlib.crc32(i.encode()); return f"{y}-{h % 12 + 1:02d}-{(h // 12) % 28 + 1:02d}"
top = max(int(r["id"][1:]) for r in PL)
taken = {re.sub(r"[^a-z]", "", r["name"].lower()) for r in PL}
newp, ids = [], {}
for k, i in enumerate(sorted(men)):
    m = men[i]; rid = "p" + str(top + k + 1).zfill(4); ids[i] = rid
    r = {"id": rid, **nameof(m["first"], m["last"]), "nat": SUCCESSOR.get(m["side"], m["side"]), "ovr": m["ovr"], "born": bday(i, INV[i]["born"]), "pos": m["pos"], "retired": True}
    assert re.sub(r"[^a-z]", "", r["name"].lower()) not in taken, r; taken.add(re.sub(r"[^a-z]", "", r["name"].lower()))
    newp.append(r)
print(f"{len(newp)} men filed, {newp[0]['id']} to {newp[-1]['id']}")
for r in newp: 
    if "BONGIORNO" in r["name"]: print("  ", r)
if dry: sys.exit()
# The files: each pool id, as a whole token, becomes his record.
rx = re.compile(r"\b(h\d{5})\b"); n = 0
for p in glob.glob(os.path.join(E, "public/avium/pstats/wc/*.json")) + [os.path.join(E, "public/avium/pstats/changelog.tsv")]:
    s = open(p, encoding="utf-8").read(); t = rx.sub(lambda x: ids.get(x.group(1), x.group(1)), s)
    if t != s:
        if p.endswith(".json"): json.loads(t)
        open(p + ".tmp", "w", encoding="utf-8").write(t); os.replace(p + ".tmp", p); n += 1
def dump(path, rows):
    with open(path + ".tmp", "w") as f: f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")
    os.replace(path + ".tmp", path)
dump(os.path.join(E, "src/data/players.json"), PL + newp)
json.dump({**IDS, **ids}, open(os.path.join(D, "ids.json"), "w"), indent=0)
print("files rewritten:", n)
