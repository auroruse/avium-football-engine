# The Cup picker page's data (test/wchist/review/): every Cup played, one JSON line each, for the user to handpick a Cup
# a year (user, 6 December 2026: "Make a picker page where I can handpick cups per year"). The page keeps its picks in its
# own store; picks.json, the script's pick, is what it shows before anything is picked.
#
#   python3 test/wchist/picker.py runs/*.jsonl
import json, sys, os, collections
D = os.path.dirname(os.path.abspath(__file__))
S = json.load(open(os.path.join(D, "sides.json")))["years"]
names = {c: S[y][c]["name"] for y in S for c in S[y]}
def nch(c):
    if "NCH" not in c["field"]: return "out"
    if c["win"] == "NCH": return "W"
    if c["ru"] == "NCH": return "F"
    if c["third"] == "NCH": return "3rd"
    last = "G"
    for st, h, a, *_ in c["m"]:
        if "NCH" in (h, a) and st != "3P": last = "G" if st.startswith("G") else st
    return "4th" if last == "SF" else last
out = open(os.path.join(D, "review", "cups.json"), "w")
n = collections.Counter()
for f in sys.argv[1:]:
    for l in open(f):
        if not l.strip(): continue
        c = json.loads(l)
        if "err" in c: continue
        ko = [x for x in c["m"] if not x[0].startswith("G")]
        ng = [x for x in c["m"] if x[0].startswith("G") and "NCH" in x[1:3]]
        worst = max([(x[4] + (x[6] or 0)) - (x[3] + (x[5] or 0)) if x[1] == "NCH" else (x[3] + (x[5] or 0)) - (x[4] + (x[6] or 0))
                     for x in c["m"] if "NCH" in x[1:3]] or [0])
        goals = sum(x[3] + x[4] for x in c["m"]) / len(c["m"])
        out.write(json.dumps({"id": f'{c["y"]}-{c["src"]}-{c["k"]}', "y": c["y"], "k": c["k"], "src": c["src"], "deep": c.get("deep", 0),
            "win": c["win"], "ru": c["ru"], "third": c["third"], "nch": nch(c), "worst": worst, "gpm": round(goals, 2),
            "replays": c["replays"], "groups": c["groups"], "ko": ko, "ng": ng}, separators=(",", ":")) + "\n")
        n[c["y"]] += 1
out.close()
json.dump({"names": names, "picks": json.load(open(os.path.join(D, "picks.json")))}, open(os.path.join(D, "review", "meta.json"), "w"))
print(sum(n.values()), "cups;", os.path.getsize(os.path.join(D, "review", "cups.json")) // 1024, "KB")
