"""SŌICHIRŌ HIDAKA IS RAIZŌ TŌDŌ (user, 6 December 2026: "Just make Todo Hidaka"). namesakes.py gave the name to the
forward whose Cups end in 1914 (Takao Nagasato), a reserve rated 68 to 73 with 8 Cup goals. Tōdō fits the Talopedia's
Hidaka: 1902 to 1914, Nichirin's best-rated man of the era (79), 58 starts in 58 matches, 14 goals. Nagasato gets his
own name back; Hidaka plays up front as well as in midfield.

Only the Cups of 1900-1931, the changelog and the pools: a modern Ryūnosuke Tōdō is also "R. Tōdō".

    python3 test/wchist/hidaka.py
"""
import json, os, glob
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
STEPS = [  # in order: Hidaka's name is freed before Tōdō takes it
    [("Sōichirō Hidaka", "Takao Nagasato"), ("S. Hidaka", "T. Nagasato"),
     ('"first":"Sōichirō","last":"Hidaka"', '"first":"Takao","last":"Nagasato"'), ('"first": "Sōichirō", "last": "Hidaka"', '"first": "Takao", "last": "Nagasato"')],
    [("Raizō Tōdō", "Sōichirō Hidaka"), ("R. Tōdō", "S. Hidaka"),
     ('"first":"Raizō","last":"Tōdō"', '"first":"Sōichirō","last":"Hidaka"'), ('"first": "Raizō", "last": "Tōdō"', '"first": "Sōichirō", "last": "Hidaka"')]]
PL = json.load(open(os.path.join(E, "src/data/players.json")))
by = {r["id"]: r for r in PL}
assert by["p10228"]["name"] == "Sōichirō HIDAKA" and by["p10226"]["name"] == "Raizō TŌDŌ"
by["p10228"]["name"] = "Takao NAGASATO"
by["p10226"]["name"] = "Sōichirō HIDAKA"; by["p10226"]["pos"] = ["ST", "CM"]
with open(os.path.join(E, "src/data/players.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in PL) + "\n]\n")
files = [p for p in glob.glob(os.path.join(E, "public/avium/pstats/wc/*.json")) if os.path.basename(p)[:4].isdigit() and int(os.path.basename(p)[:4]) <= 1931]
files += [os.path.join(E, "public/avium/pstats/changelog.tsv"), os.path.join(D, "sides.json"), os.path.join(D, "pools.json")]
n = 0
for path in files:
    s = open(path, encoding="utf-8").read(); t = s
    for step in STEPS:
        for a, b in step: t = t.replace(a, b)
    if t != s: open(path, "w", encoding="utf-8").write(t); n += 1
print("records: p10226 is Sōichirō Hidaka, p10228 Takao Nagasato; files rewritten:", n)
