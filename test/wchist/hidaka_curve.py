"""HIDAKA PEAKS AT 85 (user, 6 December 2026: "Change Hidaka's rating curve too to make him peak at 85"). Sōichirō Hidaka
(p10226) played the Cups of 1902-1914 at 69 rising to 79; now 69 rising to 85 by 1908, held to 1912, 84 and 83 after.
His record, his changelog rows, and the rating each Cup file has him at (his squad line, and his ovr and ovr0 in every
match he played) follow. The matches stand as filed.

    python3 test/wchist/hidaka_curve.py
"""
import json, os, re
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
RID, POOL, NAME = "p10226", "h05072", "Sōichirō Hidaka"
AT = {1902: 69, 1903: 72, 1904: 75, 1905: 78, 1906: 80, 1907: 82, 1908: 84, 1909: 85, 1910: 85, 1911: 85, 1912: 85, 1913: 84, 1914: 83}
AFTER = {1902: 72, 1903: 75, 1904: 78, 1905: 80, 1906: 82, 1907: 84, 1908: 85, 1912: 84, 1913: 83}
num = lambda v: (f"{v:.1f}".rstrip("0").rstrip(".")) if isinstance(v, float) else str(v)
for y, new in AT.items():
    p = os.path.join(E, f"public/avium/pstats/wc/{y}.json"); s = open(p, encoding="utf-8").read()
    m = re.search(r'\["' + RID + r'","' + NAME + r'","(\w+)",(\d+)\]', s); assert m, y
    old = int(m.group(2)); d = new - old
    s = s.replace(m.group(0), f'["{RID}","{NAME}","{m.group(1)}",{new}]')
    def row(x):
        o = float(x.group(3)); o = round(o + d, 1); o = int(o) if o == int(o) else o
        return f'["S. Hidaka","{NAME}","{x.group(1)}",{num(o) if isinstance(o, float) else o},{new},'
    s, n = re.subn(r'\["S\. Hidaka","' + NAME + r'","(\w+)",((\d+(?:\.\d+)?)),(\d+),', row, s)
    open(p, "w", encoding="utf-8").write(s); print(y, old, "->", new, "matches", n)
# the changelog: his rows rewritten, the new ones after their season's last row
cl = os.path.join(E, "public/avium/pstats/changelog.tsv"); L = open(cl, encoding="utf-8").read().split("\n")
L = [l for l in L if not (l.split("\t")[2:3] == [NAME] and l.startswith("19"))]
prev = None
for y, new in AFTER.items():
    old = AT[y]; line = f"{y}\tWorld Cup\t{NAME}\tNCH\tMID\t{old}\t{new}"
    i = max(k for k, l in enumerate(L) if l.startswith(f"{y}\t")); L.insert(i + 1, line)
open(cl, "w", encoding="utf-8").write("\n".join(L))
# his record, at his peak like every retired man
PL = json.load(open(os.path.join(E, "src/data/players.json")))
for r in PL:
    if r["id"] == RID: r["ovr"] = 85
with open(os.path.join(E, "src/data/players.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in PL) + "\n]\n")
# the pools, so a rerun draws him the same
sp = os.path.join(D, "sides.json"); S = json.load(open(sp, encoding="utf-8"))
for y, sides in S["years"].items():
    for m in sides.get("NCH", {}).get("men", []):
        if m["id"] == POOL and int(y) in AT: m["ovr"] = AT[int(y)]
open(sp, "w", encoding="utf-8").write(json.dumps(S, ensure_ascii=False, separators=(",", ":")))
print("record 85, changelog", len(AFTER), "rows, pools")
