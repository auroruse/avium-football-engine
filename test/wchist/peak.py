"""EVERY RETIRED MAN AT HIS PEAK (user, 6 December 2026: "Make them all peak rating"). A retired player's record carries
the best rating he ever held: the highest of his record, every rating he took a World Cup squad of 1900-1931 at (by his
record id) and every rating the changelog gives him, old and new (by his name, only where no other record shares it).

    python3 test/wchist/peak.py [--dry]
"""
import json, os, re, sys, unicodedata, collections
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
P = os.path.join(E, "public/avium/pstats"); dry = "--dry" in sys.argv
PL = json.load(open(os.path.join(E, "src/data/players.json")))
fold = lambda s: "".join(c for c in unicodedata.normalize("NFD", s) if not unicodedata.combining(c)).lower()
def disp(r):   # "Given SURNAME" shown as the changelog writes it
    if r.get("surname"): given = r["name"][: len(r["name"]) - len(r["surname"])].strip(); return (given + " " + r["surname"]).strip()
    return " ".join(w if not (w.isupper() and len(w) > 1) else w.capitalize() if "-" not in w else "-".join(x.capitalize() for x in w.split("-")) for w in r["name"].split(" "))
names = collections.Counter(fold(disp(r)) for r in PL)
best = collections.defaultdict(int)
for f in os.listdir(os.path.join(P, "wc")):
    if not re.fullmatch(r"\d{4}\.json", f): continue
    for side in json.load(open(os.path.join(P, "wc", f))).get("sides") or []:
        for rid, _, _, ovr in side.get("squad") or []:
            if ovr is not None: best[rid] = max(best[rid], ovr)
cl = collections.defaultdict(int)
for l in open(os.path.join(P, "changelog.tsv"), encoding="utf-8").read().split("\n")[1:]:
    c = l.split("\t")
    if len(c) >= 7: k = fold(c[2]); cl[k] = max(cl[k], int(c[5]), int(c[6]))
moved, shared = [], 0
for r in PL:
    if not r.get("retired"): continue
    k = fold(disp(r)); peak = max(r["ovr"], best.get(r["id"], 0))
    if names[k] == 1: peak = max(peak, cl.get(k, 0))
    elif cl.get(k): shared += 1
    if peak != r["ovr"]: moved.append((r["id"], r["name"], r["ovr"], peak)); r["ovr"] = peak
print(f"retired: {sum(1 for r in PL if r.get('retired'))}; raised to peak: {len(moved)}; name shared with another record, changelog not read: {shared}")
for m in moved[:15]: print("  ", m)
if not dry:
    with open(os.path.join(E, "src/data/players.json"), "w") as f:
        f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in PL) + "\n]\n")
    print("written")
