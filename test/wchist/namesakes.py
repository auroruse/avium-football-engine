"""THE PAST PLAYERS THE TALOPEDIA NAMES, GIVEN TO THE RETIRED MEN WHO FIT THEM (user, 6 December 2026: "Edit historical
retired players who fit the descriptions of the past players", in the Nichirin and Karjanian national team articles).
Each record is renamed, and every Cup file, the changelog and the pools that drew him follow: his full name, his short
name ("T. Nagasato") and his pool entry.

    python3 test/wchist/namesakes.py
"""
import json, os, glob
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
# id: (old given, old surname, new given, new surname, record changes)
MEN = {
    # Sōichirō Hidaka: Nichirin's centre-forward from 1901, record scorer, killed in July 1915. The forward whose Cups end in 1914.
    "p10228": ("Takao", "Nagasato", "Sōichirō", "Hidaka", {"pos": ["ST", "RW"]}),
    # Kiyoshi Tatara: of the 1914 squad, survived the war, head coach from 1920. Born in 1888 like the manager record.
    "p10242": ("Daisuke", "Ueyama", "Kiyoshi", "Tatara", {"born": "1888-02-11"}),
    # Juhani Korpelainen: Karjania's most capped man, 1889 to 1907, six matches at the 1904 World Cup.
    "p8929": ("Tauno", "Toppinen", "Juhani", "Korpelainen", {}),
    # Taito Vaastela: Karjania's second most capped.
    "p8932": ("Sulo", "Rissanen", "Taito", "Vaastela", {}),
    # Maglinti Catacutan: Seignid's captain in 1912 and 1913, Narra Catacutan's father. A centre-back of the 1912 side.
    "p10289": ("Tahir", "Andaya", "Maglinti", "Catacutan", {}),
}
pairs = []
for og, os_, ng, ns, _ in MEN.values():
    pairs += [(f"{og} {os_}", f"{ng} {ns}"), (f"{og[0]}. {os_}", f"{ng[0]}. {ns}")]
PL = json.load(open(os.path.join(E, "src/data/players.json")))
for r in PL:
    if r["id"] in MEN:
        og, os_, ng, ns, ch = MEN[r["id"]]
        assert r["name"] == f"{og} {os_.upper()}", r
        r["name"] = f"{ng} {ns.upper()}"; r.pop("surname", None); r.update(ch)
with open(os.path.join(E, "src/data/players.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in PL) + "\n]\n")
n = 0
for path in glob.glob(os.path.join(E, "public/avium/pstats/*/*.json")) + [os.path.join(E, "public/avium/pstats/changelog.tsv")]:
    s = open(path, encoding="utf-8").read(); t = s
    for a, b in pairs: t = t.replace(a, b)
    if t != s: open(path, "w", encoding="utf-8").write(t); n += 1
# The pools, so a rerun of write.mjs names them the same.
for name in ("sides.json", "pools.json"):
    path = os.path.join(D, name); s = open(path, encoding="utf-8").read(); t = s
    for og, os_, ng, ns, _ in MEN.values():
        t = t.replace(f'"first":"{og}","last":"{os_}"', f'"first":"{ng}","last":"{ns}"').replace(f'"first": "{og}", "last": "{os_}"', f'"first": "{ng}", "last": "{ns}"')
        t = t.replace(f'"name": "{og} {os_}"', f'"name": "{ng} {ns}"')
    if t != s: open(path, "w", encoding="utf-8").write(t); n += 1
print("records renamed:", len(MEN), "files rewritten:", n)
