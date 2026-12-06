"""THE FORMER PLAYERS AND MANAGERS WHO HAVE DIED (user, 6 December 2026: "Kill off a number of former players/managers who
are old enough, using the RIP symbol for Mitsui, Bashira, etc. next to their ages"). A retired man's record takes a date
of death (`died`, as Mitsui's and Bashira's carry); his age then stays the one he died at and the app marks it.

Who: retired players and managers with no date yet. Each year from the later of his fiftieth and the year after his last
football on file, he runs that year's risk for a man his age: 1.8% a year in his fifties, 3.6% in his sixties, 8% in his
seventies, 17% in his eighties, 28% after. Drawn from his record id, so the same run gives the same men. Nobody dies
after today in the world (src/data/icclock.js) or before his last season, and nobody under fifty.
Left alone: a man who is also a manager in work (Tatara), a manager with a spell since 1932 (src/data/spells.js), and
anyone the Talopedia names (its articles say who is alive; none of these men's deaths are in them).

    python3 test/wchist/deaths.py [--dry]
"""
import json, os, re, sys, glob, zlib, collections, unicodedata, subprocess, datetime
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", "..")); PS = f"{E}/public/avium/pstats"
dry = "--dry" in sys.argv
NOW = datetime.date.fromisoformat(subprocess.run(["node", "-e", 'import("./src/data/icclock.js").then(m=>console.log(m.icNow().toISOString().slice(0,10)))'], cwd=E, capture_output=True, text=True, check=True).stdout.strip())
RISK = lambda a: 0 if a < 50 else .018 if a < 60 else .036 if a < 70 else .08 if a < 80 else .17 if a < 90 else .28
fold = lambda s: unicodedata.normalize("NFC", s).lower()
def disp(n):   # "Given SURNAME" as it is written out
    return " ".join("-".join(p.capitalize() for p in w.split("-")) if w.isupper() and len(w) > 1 else w for w in n.split())
PLf, MGf = f"{E}/src/data/players.json", f"{E}/src/data/managers.json"
PL, MG = json.load(open(PLf)), json.load(open(MGf))
# the last year each man is on file: a player by his record id, a manager by his name on a side
last = {}
for f in glob.glob(f"{PS}/*/*.json"):
    b = os.path.basename(f)[:4]
    if not b.isdigit(): continue
    t = open(f, encoding="utf-8").read(); y = int(b)
    for rid in set(re.findall(r'"(p\d{4,5})"', t)): last[rid] = max(last.get(rid, 0), y)
    for nm in set(re.findall(r'"manager":"([^"]+)"', t)): last["m:" + fold(nm)] = max(last.get("m:" + fold(nm), 0), y)
spells = set(re.findall(r"m\d{4}", open(f"{E}/src/data/spells.js").read()))
inwork = {t.get("manager") if isinstance(t.get("manager"), str) else (t.get("manager") or {}).get("id") for t in json.load(open(f"{E}/src/data/teams.json"))}
talo = " ".join(open(f, encoding="utf-8").read() for f in glob.glob(os.path.join(E, "..", "The Talopedia", "src", "content", "articles", "*.md")))
linked = {m["player"] for m in MG if m.get("player")}
out, skip = {}, collections.Counter()
for kind, recs in (("p", PL), ("m", MG)):
    for r in recs:
        if not r.get("retired") or r.get("died") or not r.get("born"): continue
        if r.get("world") == "arterra": skip["another world"] += 1; continue
        if kind == "p" and r["id"] in linked: skip["a manager too"] += 1; continue
        if kind == "m" and (r["id"] in spells or r["id"] in inwork): skip["managed since 1932"] += 1; continue
        if disp(r["name"]) in talo: skip["named in the Talopedia"] += 1; continue
        born = datetime.date.fromisoformat(r["born"]); la = last.get(r["id"] if kind == "p" else "m:" + fold(r["name"]), 0)
        for y in range(max(born.year + 50, la + 1), NOW.year + 1):
            age = y - born.year
            if zlib.crc32(f"{r['id']}:{y}".encode()) / 2 ** 32 >= RISK(age): continue
            day = datetime.date(y, 1, 1) + datetime.timedelta(days=zlib.crc32(f"{r['id']}:day".encode()) % 365)
            if day > NOW: break                      # this year's days not yet come: he lives
            out[r["id"]] = day.isoformat(); break
def write(path, recs):
    L = open(path, encoding="utf-8").read().split("\n"); n = 0
    for i, l in enumerate(L):
        m = re.match(r'\{"id":"([pm]\d+)"', l)
        if m and m.group(1) in out:
            new = re.sub(r'("born":"[^"]+")', r'\1,"died":"' + out[m.group(1)] + '"', l, count=1); assert new != l; L[i] = new; n += 1
    if not dry: open(path + ".tmp", "w", encoding="utf-8").write("\n".join(L)); os.replace(path + ".tmp", path)
    return n
np, nm = write(PLf, PL), write(MGf, MG)
ret = lambda recs: [r for r in recs if r.get("retired")]
age = lambda r: int(out[r["id"]][:4]) - int(r["born"][:4])
dead = [r for r in PL + MG if r["id"] in out]
print(f"today in the world: {NOW}. Died: {np} of {len(ret(PL))} retired players, {nm} of {len(ret(MG))} retired managers{' (dry run)' if dry else ''}. Left alone: {dict(skip)}")
print("by decade of death:", dict(sorted(collections.Counter(out[r['id']][:3] + "0s" for r in dead).items())))
print("age at death:", dict(sorted(collections.Counter(age(r) // 10 * 10 for r in dead).items())), "| Hall of Fame men among them:", sum(1 for r in dead if r.get("hof")))
