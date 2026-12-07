"""THE MANAGERS retire.py MISSED. pools.py gave the same manager id to men at different sides (19 ids, two men each), and
retire.py keyed managers by id, so it filed one man of each pair and dropped the other. Each Cup manager with no record is
filed here by retire.py's own rule, read off his own spells: retired unless his last spell ran to 1931 and he is younger
in 1936 than the oldest manager in work.

    python3 test/wchist/managers_gap.py [--dry]
"""
import json, os, sys, zlib, unicodedata, collections, subprocess
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
dry = "--dry" in sys.argv
SUCCESSOR = {"HEE": "ALE", "CAL": "ESU", "NIT": "TUR"}
P = json.load(open(os.path.join(D, "pools.json"), encoding="utf-8")); MG = json.load(open(os.path.join(E, "src/data/managers.json")))
fold = lambda s: "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()
disp = lambda r: " ".join(w.capitalize() if len(w) > 1 and w.isupper() else w for w in r["name"].split(" "))
have = {fold(disp(r)) for r in MG}
oldest = max(1936 - int(r["born"][:4]) for r in MG if r.get("born") and not r.get("retired"))
led = set()
for y in range(1900, 1932):
    f = os.path.join(E, f"public/avium/pstats/wc/{y}.json")
    if os.path.exists(f): led |= {s["manager"] for s in json.load(open(f))["sides"] if s.get("manager")}
men = collections.defaultdict(list)
for side, ch in P["managers"].items():
    for m in ch: men[m["name"]].append(m)
todo = []
for name in sorted(led):
    if fold(name) in have or name not in men: continue
    sp = men[name]; m = sp[0]
    # GAP_ALL=1 (7 December 2026): the nine whose last spell ran to 1931 and who were young enough to be in work were left
    # for "active" records that were never made; nobody manages in their name today, so they are filed retired too.
    if max(x["to"] for x in sp) >= 1931 and 1936 - m["born"] < oldest and not os.environ.get("GAP_ALL"): continue
    todo.append(m)
first, last = zip(*[m["name"].rsplit(" ", 1) for m in todo]) if todo else ((), ())
caps = lambda w: w.upper()
fromcaps = json.loads(subprocess.run(["node", "--input-type=module", "-e",
    "import { surnameFromCaps } from './src/data/schema.js'; const a = JSON.parse(process.argv[1]);"
    "console.log(JSON.stringify(Object.fromEntries(a.map(x => [x, surnameFromCaps(x)]))))", json.dumps([caps(l) for l in last])],
    cwd=E, capture_output=True, text=True, check=True).stdout)
nxt = max(int(r["id"][1:]) for r in MG) + 1
new = []
for m, f, l in zip(todo, first, last):
    h = zlib.crc32(m["name"].encode()); born = f"{m['born']}-{h % 12 + 1:02d}-{(h // 12) % 28 + 1:02d}"
    r = {"id": "m%04d" % nxt, "name": f + " " + caps(l)}; nxt += 1
    if fromcaps[caps(l)] != l: r["surname"] = l
    r |= {"nat": SUCCESSOR.get(m["nat"], m["nat"]), "ovr": m["ovr"], "born": born, "style": m["style"], "retired": True}
    new.append(r)
for r in new: print(json.dumps(r, ensure_ascii=False))
if not dry:
    with open(os.path.join(E, "src/data/managers.json"), "w") as fh:
        fh.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in MG + new) + "\n]\n")
    print("filed", len(new))
