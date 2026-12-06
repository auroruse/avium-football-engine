"""THE HALL OF FAME, CHOSEN BY HAND (user, 6 December 2026: "Reselect hall of fame manually, 30 people, not based on
stats"). The men the Talopedia remembers, then the men who decided the early World Cups: a final won, a first title for
their nation, a side's figure across a decade. Every other induction is cleared. Each goes in the year he last appeared in
a Cup squad, unless his story says otherwise.

    python3 test/wchist/hof.py [--dry]
"""
import json, os, glob, sys
E = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
HOF = {
    # The Talopedia's own (Nichirin and Karjanian national team articles).
    "p10226": None,   # Sōichirō Hidaka: Nichirin's record scorer, killed in 1915
    "p10242": None,   # Kiyoshi Tatara: the 1914 squad, survived the war, won the 1930 Cup as head coach
    "p10289": None,   # Maglinti Catacutan: Seignid's captain in 1912 and 1913
    "p8929": 1907,    # Juhani Korpelainen: Karjania's most capped, 1889 to 1907
    "p8932": None,    # Taito Vaastela: Karjania's second most capped
    "p10572": 1934, "p10573": 1934, "p10574": 1934, "p10575": 1934,   # Bashira, Mitsui, Nagumo, Takanen: killed 30 September 1934
    # The men who decided the early Cups.
    "p8551": None,    # Wilfrid Barlow: scored in the first final, Elvester 1900
    "p8563": None,    # Iorwerth Harries: Elvester's centre-back through three titles
    "p8578": None,    # Rufus Varley: two in the 1909 final, one in 1912
    "p8482": None,    # Berthold Brunner: the Holy Evrian Empire's 1901 final, twice
    "p8503": None,    # Gregor Schuster: the Empire's defence through both its titles
    "p8714": None,    # Maxime Rousset: Arverne's keeper in fifteen Cups, three titles
    "p8723": None,    # Roland Garcia: the only goal of the 1908 final
    "p8727": None,    # Damien Verdon: the forward of Arverne's three titles
    "p9003": None,    # Gennaro Pitrè: Vicily's 1902 final
    "p8647": None,    # Ottó Vámos: twice in Turulia's 1903 final
    "p8794": None,    # Ture Marklund: Skjarnland's 1907 final
    "p8872": None,    # Hipólito Cantero: the 1911 winner, fifteen Cups for Askurias
    "p8897": None,    # Valentí Parés: a hat-trick in the 1914 final
    "p9216": None,    # Kallistrat Afanasyev: the only goal of Rudania's 1913 final
    "p9172": None,    # Willem Looijen: a hat-trick in Ymiria's 1918 final
    "p10014": None,   # Harvey Yazhe: Calveria's only title, 1919
    "p9861": None,    # Frank Kingsley: the U.S.E.'s 1920 winner and two in the E.S.U.'s 1924 final
    "p9084": None,    # Tassilo Dorner: Arlbern's 1921 winner
    "p10097": None,   # Pirmin Unterbach: twice in Ponurvia's 1922 final
    "p9317": None,    # Carlos Sarmento: Cortesia's 1925 winner in extra time
    "p10159": None,   # Pascual Reyes: Auritania's 1929 final
}
assert len(HOF) == 30
last = {}
for f in glob.glob(os.path.join(E, "public/avium/pstats/wc/*.json")):
    y = int(os.path.basename(f)[:4]); d = json.load(open(f))
    for s in d.get("sides", []):
        for m in s.get("squad", []):
            if m[0] in HOF: last[m[0]] = max(last.get(m[0], 0), y)
P = os.path.join(E, "src/data/players.json"); rows = json.load(open(P))
by = {r["id"]: r for r in rows}
for i in HOF: assert by[i].get("retired"), by[i]
for r in rows: r.pop("hof", None)
for i, y in HOF.items(): by[i]["hof"] = y or last[i]
for i in HOF: print(i, by[i]["name"], by[i]["nat"], by[i]["hof"])
if "--dry" in sys.argv: sys.exit()
with open(P + ".tmp", "w") as f: f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in rows) + "\n]\n")
os.replace(P + ".tmp", P); print("written")
