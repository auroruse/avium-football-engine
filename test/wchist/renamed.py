"""THE MEN RENAMED IN THE REGISTRY, RENAMED IN THE ARCHIVE (user, 7 December 2026: "Fix", of 333 old World Cup squad places
whose name was no longer the record's). Editors renamed 34 retired Cup men in the Registry after the Cups of 1900-1931
were filed; the files, the changelog and the pools kept the names they were drawn under. Like namesakes.py, but keyed
on the record: in every season file whose squads carry the man's id under another name, his full name and his short
name ("M. Rousset") become the record's, wherever the file has them (squads, match rows, scorers and assists,
bookings, benches, boards, the ids map); his changelog rows and his pool entry follow.

A file is left alone, and named, if a rename could touch another man: someone else in it with the old full or short
name, or a man of his own side who already has the new short name (the boards key a man by side and short name).

    python3 test/wchist/renamed.py [--dry]
"""
import json, os, sys, glob, re, subprocess, collections, unicodedata
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", "..")); dry = "--dry" in sys.argv
PL = [json.loads(l.rstrip(",")) for l in open(f"{E}/src/data/players.json", encoding="utf-8").read().split("\n") if l.startswith("{")]
P = {r["id"]: r for r in PL}
parts = json.loads(subprocess.run(["node", "--input-type=module", "-e",
    "import { givenOf, surnameOf } from './src/data/schema.js'; import { readFileSync } from 'node:fs';"
    "const P = JSON.parse(readFileSync('src/data/players.json', 'utf8'));"
    "console.log(JSON.stringify(Object.fromEntries(P.filter(r => r.retired).map(r => [r.id, [givenOf(r), surnameOf(r)]]))))"],
    cwd=E, capture_output=True, text=True, check=True).stdout)
nfc = lambda s: unicodedata.normalize("NFC", s)
full_of = lambda i: nfc((parts[i][0] + " " if parts[i][0] else "") + parts[i][1])
short_of = lambda i: nfc((parts[i][0][0] + ". " if parts[i][0] else "") + parts[i][1])
def swap(v, rules, keys=False):
    if isinstance(v, str):
        for rx, new in rules:
            if rx.search(v): v = rx.sub(new, v)
        return v
    if isinstance(v, list): return [swap(x, rules) for x in v]
    if isinstance(v, dict): return {(swap(k, rules) if keys or k == "ids" and False else k): (swap(x, rules, keys=(k == "ids"))) for k, x in v.items()}
    return v
rx_of = lambda old: re.compile(r"(?<![^\W\d_])" + re.escape(old) + r"(?![^\W\d_])")
renamed = {}; skipped = []; nfiles = 0; places = 0
for f in sorted(glob.glob(f"{E}/public/avium/pstats/*/*.json")):
    if not os.path.basename(f)[:4].isdigit(): continue
    raw = open(f, encoding="utf-8").read()
    d = json.loads(raw)
    if not d.get("sides"): continue
    todo = [(s["code"], x[0], nfc(x[1])) for s in d["sides"] for x in s["squad"] if x[0] in parts and nfc(x[1]) != full_of(x[0])]
    if not todo: continue
    if raw != json.dumps(d, ensure_ascii=False, separators=(",", ":")): skipped.append((f, "not written the way this writes")); continue
    # every man's names in the file: full off the squads, short off his match rows
    fulls = collections.defaultdict(set); shorts = collections.defaultdict(set); side_short = collections.defaultdict(set)
    for s in d["sides"]:
        for x in s["squad"]: fulls[nfc(x[1])].add(x[0])
    for m in d["matches"]:
        for sd, pd in (m["r"].get("playerData") or {}).items():
            if not isinstance(pd, dict) or "k" not in pd: continue
            k = pd["k"]; a, b = k.index("name"), k.index("rid")
            for v in pd["v"]: shorts[nfc(v[a])].add(v[b]); side_short[(m["h"] if sd == "home" else m["a"], nfc(v[a]))].add(v[b])
    name_of_code = {s["code"]: s["name"] for s in d["sides"]}
    rules = []; clash = None
    for code, i, old in todo:
        os_ = next((n for n, ids in shorts.items() if i in ids), None) or nfc((old.split(" ")[0][0] + ". " + " ".join(old.split(" ")[1:])) if " " in old else old)
        if fulls[old] - {i} or shorts[os_] - {i}: clash = (P[i]["name"], "another man has the old name", old, os_); break
        if fulls.get(full_of(i), set()) - {i} or side_short.get((name_of_code[code], short_of(i)), set()) - {i}: clash = (P[i]["name"], "the new name is taken on his side", full_of(i), short_of(i)); break
        rules += [(rx_of(old), full_of(i)), (rx_of(os_), short_of(i))]; renamed[i] = (old, full_of(i)); places += 1
    if clash: skipped.append((f, clash)); continue
    out = swap(d, rules)
    left = [x for s in out["sides"] for x in s["squad"] if x[0] in parts and nfc(x[1]) != full_of(x[0])]
    if left: skipped.append((f, ("still off", left[:2]))); continue
    nfiles += 1
    if not dry: open(f, "w", encoding="utf-8").write(json.dumps(out, ensure_ascii=False, separators=(",", ":")))
# the changelog: his rows, by record
cf = f"{E}/public/avium/pstats/changelog.tsv"; src = open(cf, encoding="utf-8").read().split("\n"); nrows = 0
for n, l in enumerate(src):
    c = l.split("\t")
    if len(c) > 8 and c[8] in renamed and c[2] != renamed[c[8]][1]: c[2] = renamed[c[8]][1]; src[n] = "\t".join(c); nrows += 1
if not dry: open(cf, "w", encoding="utf-8").write("\n".join(src))
# the pools and the Cup sides, so a rerun of write.mjs names them the same
IDS = json.load(open(f"{D}/ids.json")); npool = 0
for name in ("pools.json", "sides.json"):
    path = f"{D}/{name}"; t = json.load(open(path, encoding="utf-8")); raw = open(path, encoding="utf-8").read()
    def walk(o):
        global npool
        if isinstance(o, list): [walk(x) for x in o]
        elif isinstance(o, dict):
            i = IDS.get(o.get("id"), o.get("id"))
            if i in renamed and "first" in o and "last" in o and (o["first"], o["last"]) != tuple(parts[i]): o["first"], o["last"] = parts[i]; npool += 1
            if i in renamed and isinstance(o.get("name"), str) and nfc(o["name"]) == renamed[i][0]: o["name"] = renamed[i][1]; npool += 1
            [walk(x) for x in o.values()]
    walk(t)
    if not dry:
        ind = 1 if raw.startswith("{\n ") else None
        open(path, "w", encoding="utf-8").write(json.dumps(t, ensure_ascii=False, indent=ind) if ind else json.dumps(t, ensure_ascii=False, separators=(",", ":") if '":"' in raw[:2000] or '":[' in raw[:2000] or '":{' in raw[:200] else None))
print(f"{len(renamed)} men, {places} squad places, {nfiles} files; {nrows} changelog rows; {npool} pool entries{' (dry run)' if dry else ''}")
for i, (a, b) in sorted(renamed.items()): print("  ", i, a, "->", b)
print("left alone:", len(skipped)); [print("  ", os.path.relpath(f, E), w) for f, w in skipped]
