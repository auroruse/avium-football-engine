"""THE WORLD CUP HISTORY RE-SIM'S PLAYERS AND MANAGERS, 1900-1931 (5 December 2026).

Every side in test/wchist/strength.tsv gets a squad of 22 and a manager for each year it exists. Two kinds of men:

- Today's men, old enough to have played: each one's rating in 1932 (the first change in the changelog, else today's),
  worked back a year at a time along the age curve below. They play for the side their nation was then.
- Invented men, three to a birth year per side from 1858 on, each with a peak rating at 27-29 drawn around his side's
  level and the same curve either side of it. The level is fitted so each year's best eleven averages the table's rating.
  Named from new pools in each nation's naming style (test/wchist/names.json), never a name already in use.

Managers: the man in charge of each nation at the first tracked season holds it for a few years before 1932; before him
a chain of invented managers, two to seven years each, some hired from another nation's bench. Each keeps one style.

    python3 test/wchist/pools.py      writes test/wchist/pools.json and prints the fit
"""
import json, re, random, csv, collections, statistics, os, unicodedata, zlib
E = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
OUT = os.path.join(E, "test", "wchist")
FIRST, LAST = 1900, 1931
CUPS = [y for y in range(FIRST, LAST + 1) if y not in (1915, 1916, 1917)]

# ---- the table --------------------------------------------------------------------------------------------------
CODE = {"Holy Evrian Empire": "HEE", "Nordmark": "NMK", "Arlbern": "ARL", "Ymiria": "YMI", "Nitravia": "NIT",
        "U.S.E. / E.S.U.": "ESU", "Calveria": "CAL", "Slytlia": "SLY"}
teams = json.load(open(f"{E}/src/data/teams.json"))
NT = {t["name"]: t for t in teams if t.get("file") == "AVIUM"}
rows = list(csv.reader(open(f"{OUT}/strength.tsv"), delimiter="\t"))
ANCH = [int(y) for y in rows[0][2:]]
SIDES = {}
for r in rows[1:]:
    code = CODE.get(r[0]) or NT[r[0]]["code"]
    SIDES[code] = {"name": r[0], "parallel": r[1], "pts": {y: float(v) for y, v in zip(ANCH, r[2:]) if v != "-"}}
SPAN = {"HEE": (1900, 1914), "NMK": (1918, 1931), "ARL": (1918, 1931), "YMI": (1918, 1931), "NIT": (1930, 1931)}
def alive(c, y): a, b = SPAN.get(c, (FIRST, LAST)); return a <= y <= b
def target(c, y):
    p = SIDES[c]["pts"]; ks = sorted(p)
    if y <= ks[0]: return p[ks[0]]
    if y >= ks[-1]:
        return p[ks[-1]] + ((p[ks[-1]] - p[ks[-2]]) / 5 * (y - ks[-1]) if len(ks) > 1 else 0)
    for a, b in zip(ks, ks[1:]):
        if a <= y <= b: return p[a] + (p[b] - p[a]) * (y - a) / (b - a)
def sidename(c, y):
    if c == "ESU": return "U.S.E." if y < 1922 else "E.S.U."
    return SIDES[c]["name"]

# ---- the age curve: a year's change at each age (keepers three years later) ----------------------------------------
def step(age, gk):
    a = age - 3 if gk else age
    return 3 if a <= 20 else 2 if a <= 22 else 1 if a <= 25 else 0 if a <= 29 else -1 if a <= 31 else -1.5 if a <= 34 else -2
def from_peak(age, gk):   # rating at this age less the peak (peak = 26-29, keepers 29-32)
    lo, hi = (29, 32) if gk else (26, 29)
    if age < lo: return -sum(step(a, gk) for a in range(age, lo))
    if age > hi: return sum(step(a, gk) for a in range(hi + 1, age))
    return 0.0

# ---- today's men -----------------------------------------------------------------------------------------------
def tc(n): return " ".join(w if not w.isupper() else "-".join(p.capitalize() for p in w.split("-")) for w in n.split())
fold = lambda s: unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode().lower()
players = json.load(open(f"{E}/src/data/players.json"))
first_old = {}
for r in csv.DictReader(open(f"{E}/public/avium/pstats/changelog.tsv"), delimiter="\t"):
    k = fold(r["PLAYER"])
    if k not in first_old:
        try: first_old[k] = (int(r["SEASON"]), float(r["OLD"]))
        except ValueError: pass
CZ = re.compile(r"[ěščřžýůňťď]|(ák|ek|ík|ová|ský)$", re.I)
NL = re.compile(r"\b(van|de|der|den|ter|ten|vd)\b|ij|aa|oo|uu|ee[^r]|(sen|ens|ink|hof)$|^(Gijs|Joris|Stijn|Jorrit|Sjoerd|Bram|Thijs|Joost|Pieter|Wout|Kees|Ruud|Jelle|Freek|Sander|Daan|Luuk|Niek|Teun|Huub)\b", re.I)
WEST = re.compile(r"(kamp|horst|brink|hoff|beck|kötter|kötter|haus|kemper|mann|feld|rath|kirchen|bach|scheid)$", re.I)
SOUTH = re.compile(r"(huber|bauer|ma[iy]e?r|hofer|egger|inger|ler|eder|reiter|moser|gruber|wimmer|leitner|lechner|brunner|steiner|berger)$", re.I)
def ale_state(name):
    if CZ.search(name): return "ARL"
    if NL.search(name): return "YMI"
    last = name.split()[-1]
    if SOUTH.search(last): return "ARL"
    # West Germans (Rhineland, Westphalia) went to Ymiria: the usual western endings, and a share of the rest.
    if WEST.search(last) or zlib.crc32(name.encode()) % 10 < 3: return "YMI"
    return "NMK"
def side_for(nat, name, y):
    if nat == "ALE": return "HEE" if y <= 1914 else ale_state(name) if y <= 1931 else None
    return nat if nat in SIDES and alive(nat, y) else None
def group(pos):
    p = pos[0] if isinstance(pos, list) else pos
    return "GK" if p == "GK" else "CB" if p in ("CB", "SW") else "FB" if p in ("LB", "RB", "LWB", "RWB") else "MID" if p in ("DM", "CM") else "ATT"
real = []
for p in players:
    if p.get("world", "avium") != "avium" or not p.get("born"): continue
    b = int(str(p["born"])[:4])
    if b > LAST - 17 or p["nat"] not in SIDES and p["nat"] != "ALE": continue
    yr, r32 = first_old.get(fold(tc(p["name"])), (1937, float(p["ovr"])))
    gk = group(p["pos"]) == "GK"
    real.append({"id": p["id"], "name": tc(p["name"]), "nat": p["nat"], "born": b, "grp": group(p["pos"]), "pos": p["pos"],
                 "r32": r32, "gk": gk})
def real_rating(m, y):
    a32, ay = 1932 - m["born"], y - m["born"]
    if ay < 17: return None
    return m["r32"] - sum(step(a, m["gk"]) for a in range(ay, a32))
# The Hall of Fame men who are no longer in the records: born 1908, the Gorin (canon).
for r in csv.DictReader(open(f"{E}/public/avium/pstats/hof.tsv"), delimiter="\t"):
    if any(fold(m["name"]) == fold(r["PLAYER"]) for m in real): continue
    pos = r["POS"].split("/"); real.append({"id": "hof:" + r["PLAYER"], "name": r["PLAYER"], "nat": r["NAT"], "born": 1908,
        "grp": group(pos), "pos": pos, "r32": float(r["OVR"]), "gk": pos[0] == "GK", "hof": True})

# ---- names -----------------------------------------------------------------------------------------------------
used = {fold(tc(p["name"])) for p in players}
mans = json.load(open(f"{E}/src/data/managers.json"))
used |= {fold(tc(m["name"])) for m in mans}
arch = collections.defaultdict(set)
for root, _, fs in os.walk(f"{E}/public/avium/pstats"):
    for f in fs:
        if not f.endswith(".json"): continue
        st = json.load(open(os.path.join(root, f))).get("stats")
        if isinstance(st, dict):
            for r in st.get("men", []):
                if isinstance(r, list) and len(r) > 2 and isinstance(r[0], str): arch[r[2]].add(r[0]); used.add(fold(r[0]))
# New pools for the era, one per side (test/wchist/names.json, written 5 December 2026 in each nation's naming style), in
# groups by naming tradition: a man's surname and given name come from one group, except a `cross` share of given names
# from any group where intermarriage made that common. Each pick takes the least used of three draws, so no name gets
# worn out; a full name is never one already in use.
NAMES = json.load(open(f"{OUT}/names.json"))
worn = collections.Counter()
def name_for(code, rng):
    gs, cross = NAMES[code]["groups"], NAMES[code].get("cross", 0)
    w = [g["weight"] for g in gs]
    for _ in range(400):
        g = rng.choices(gs, w)[0]; fg = rng.choices(gs, w)[0] if rng.random() < cross else g
        a = min((rng.choice(fg["first"]) for _ in range(3)), key=lambda x: worn[(code, "f", x)])
        b = min((rng.choice(g["last"]) for _ in range(3)), key=lambda x: worn[(code, "s", x)])
        n = a + " " + b
        if fold(n) not in used: used.add(fold(n)); worn[(code, "f", a)] += 1; worn[(code, "s", b)] += 1; return n
    raise RuntimeError("names ran out for " + code)

# ---- invented men ---------------------------------------------------------------------------------------------
SLOTS = {"GK": 3, "CB": 4, "FB": 4, "MID": 5, "ATT": 6}
XI = {"GK": 1, "CB": 2, "FB": 2, "MID": 3, "ATT": 3}
POS_OF = {"GK": [["GK"]], "CB": [["CB"]], "FB": [["LB"], ["RB"]], "MID": [["CM"], ["DM"], ["CM", "DM"]],
          "ATT": [["ST"], ["LW"], ["RW"], ["AM"], ["ST", "LW"], ["RW", "ST"]]}
GRP_W = [("GK", 2), ("CB", 3), ("FB", 3), ("MID", 4), ("ATT", 4)]
inv = []
for code in SIDES:
    rng = random.Random("men:" + code)
    lo, hi = SPAN.get(code, (FIRST, LAST))
    for b in range(lo - 42, hi - 16):
        for k in range(3):
            g = rng.choices([g for g, _ in GRP_W], [w for _, w in GRP_W])[0]
            gk = g == "GK"
            inv.append({"id": f"h{len(inv) + 1:05d}", "side": code, "born": b, "grp": g, "pos": rng.choice(POS_OF[g]), "gk": gk,
                        "z": rng.gauss(0, 1), "debut": rng.randint(17, 20), "retire": rng.randint(34, 38) if gk else rng.randint(31, 35)})
# Each side's level by peak year, fitted below; a man's peak is his level plus his own spread.
SPREAD = 4.0
PREFER = 3.0
level = {c: {py: target(c, min(max(py, FIRST), LAST)) + 2.0 for py in range(1850, 1960)} for c in SIDES}
def inv_rating(m, y):
    a = y - m["born"]
    if a < m["debut"] or a > m["retire"]: return None
    return level[m["side"]][m["born"] + 28] + SPREAD * m["z"] + from_peak(a, m["gk"])
by_side = collections.defaultdict(list)
for m in inv: by_side[m["side"]].append(m)
real_by = collections.defaultdict(list)   # today's men are fixed: worked out once
for m in real:
    for y in range(FIRST, LAST + 1):
        c = side_for(m["nat"], m["name"], y); r = real_rating(m, y)
        if c and r is not None and y - m["born"] <= 37: real_by[(c, y)].append((r, m))
def pool(code, y):
    out = [(r, m) for r, m in ((inv_rating(m, y), m) for m in by_side[code]) if r is not None]
    return out + real_by[(code, y)]
def squad(code, y):
    # Today's men get first call over invented men within a few points: they are the careers this fills in.
    pl = sorted(pool(code, y), key=lambda x: -(x[0] + (PREFER if not x[1]["id"].startswith("h") else 0))); by = collections.defaultdict(list)
    for r, m in pl: by[m["grp"]].append((r, m))
    sq, xi = [], []
    for g, n in SLOTS.items():
        got = by[g][:n]; sq += got; xi += got[:XI[g]]
    # A line short of men takes the best left of any other, never the keeper's.
    left = [x for x in pl if x not in sq and x[1]["grp"] != "GK"]
    sq += left[:22 - len(sq)]
    return sq, xi
def fit(passes=80):
    for it in range(passes):
        err = {}
        for c in SIDES:
            for y in range(FIRST, LAST + 1):
                if alive(c, y):
                    _, xi = squad(c, y); err[(c, y)] = statistics.mean(r for r, _ in xi) - target(c, y)
        for c in SIDES:
            for py in level[c]:
                num = den = 0.0
                for y in range(FIRST, LAST + 1):
                    if (c, y) in err:
                        w = max(0.0, 1 - abs(y - py) / 9)
                        num += w * err[(c, y)]; den += w
                if den: level[c][py] -= 0.7 * num / den
    return err
err = fit()

# ---- managers --------------------------------------------------------------------------------------------------
from_key = {"Juego de Posición": "tikitaka", "Tiki-Taka": "possession", "Vertical Tiki-Taka": "verticaltiki", "Gegenpressing": "gegenpress",
            "La Nuestra": "lanuestra", "Wing Play": "wingplay", "Route One": "routeone", "Kick and Rush": "secondball",
            "Counter-Attack": "counterattack", "Cholismo": "cholismo", "Zona Mista": "zonamista", "Catenaccio": "catenaccio",
            "Park the Bus": "parkthebus", "Balanced": "balanced"}
ADJ = {"tikitaka": ["possession", "balanced", "wingplay"], "possession": ["tikitaka", "balanced", "wingplay"],
       "verticaltiki": ["balanced", "lanuestra", "wingplay"], "gegenpress": ["secondball", "wingplay", "verticaltiki"],
       "lanuestra": ["routeone", "balanced", "verticaltiki"], "wingplay": ["balanced", "verticaltiki", "gegenpress"],
       "routeone": ["lanuestra", "balanced", "secondball"], "secondball": ["gegenpress", "routeone", "lanuestra"],
       "counterattack": ["catenaccio", "zonamista", "routeone"], "cholismo": ["balanced", "zonamista", "wingplay"],
       "zonamista": ["cholismo", "balanced", "catenaccio"], "catenaccio": ["zonamista", "counterattack", "cholismo"],
       "parkthebus": ["zonamista", "cholismo", "catenaccio"], "balanced": ["wingplay", "verticaltiki", "lanuestra"]}
STYLE_NAME = {v: k for k, v in from_key.items()}
spells_src = open(f"{E}/src/data/spells.js").read()
mid = {m["id"]: m for m in mans}
def first_manager(t):
    m = re.search(r'side: "%s"[^\n]*?spells: \[\["(m\d+)"' % t["id"], spells_src)
    mg = t.get("manager")
    return m.group(1) if m else mg.get("id") if isinstance(mg, dict) else mg
home_style = {}
for c in SIDES:
    t = NT.get(SIDES[c]["name"]) or NT.get("Alemannia" if c in ("HEE", "NMK", "ARL", "YMI") else "E.S.U." if c == "ESU" else "Turulia" if c == "NIT" else "")
    home_style[c] = from_key.get(t.get("style") if t else None, "balanced")
MGR, spells = [], {}
free = []   # (free from year, manager) for hires across borders
for c in sorted(SIDES, key=lambda c: (SPAN.get(c, (FIRST,))[0], c)):
    rng = random.Random("mgr:" + c); lo, hi = SPAN.get(c, (FIRST, LAST)); chain = []
    t = NT.get(SIDES[c]["name"]) or (NT["E.S.U."] if c == "ESU" else None)
    end = hi + 1
    if t and hi == LAST:
        rid = first_manager(t); rm = mid.get(rid)
        if rm and rm.get("born"):
            b = int(rm["born"][:4]); start = max(LAST + 1 - rng.randint(1, 6), b + 35)
            if start <= LAST:
                chain.append({"id": rid, "name": tc(rm["name"]), "nat": rm.get("nat"), "born": b, "ovr": rm["ovr"], "style": rm.get("style"),
                              "from": start, "to": LAST, "real": True}); end = start
    while end > lo:
        start = max(lo, end - rng.randint(2, 7)) if end - lo > 2 else lo
        lvl = target(c, start)
        pick = [m for f, m in free if f <= start <= f + 4 and m["nat"] != c and abs(m["ovr"] - lvl) <= 3 and m["to"] < start]
        if pick and rng.random() < 0.15:
            o = rng.choice(pick); m = dict(o, **{"from": start, "to": end - 1}); m["hired"] = True
        else:
            st = home_style[c] if rng.random() < 0.5 else rng.choice(ADJ[home_style[c]])
            m = {"id": f"hm{len(MGR) + len(chain) + 1:04d}", "name": name_for(c, rng), "nat": c, "born": start - rng.randint(36, 52),
                 "ovr": int(round(lvl + rng.gauss(0, 2.5))), "style": STYLE_NAME[st], "from": start, "to": end - 1}
        chain.append(m); end = start
    for m in chain: free.append((m["to"] + 1, m))
    spells[c] = sorted(chain, key=lambda m: m["from"]); MGR += [m for m in chain if not m.get("real") and not m.get("hired")]

# ---- write ----------------------------------------------------------------------------------------------------
rng = random.Random("names")
for m in inv: m["name"] = None
years = {}
for y in CUPS:
    years[y] = {}
    for c in SIDES:
        if not alive(c, y): continue
        sq, xi = squad(c, y)
        # Where today's men make a side stronger than the table, they were not yet what their 1932 rating says: the
        # whole squad that year comes down by the gap, so the table, not the later records, sets the era.
        raw = statistics.mean(r for r, _ in xi); gap = min(0.0, target(c, y) - raw)
        sq = [(r + gap, m) for r, m in sq]; xi = [(r + gap, m) for r, m in xi]
        for r, m in sq:
            if m in inv and not m["name"]: m["name"] = name_for(m["side"], random.Random("n:" + m["id"]))
        mg = next(m for m in spells[c] if m["from"] <= y <= m["to"])
        years[y][c] = {"name": sidename(c, y), "target": round(target(c, y), 1), "xi": round(statistics.mean(r for r, _ in xi), 1), "raw": round(raw, 1),
                       "squad": [[m["id"], round(r)] for r, m in sq], "manager": mg["id"]}
picked = {i for y in years for c in years[y] for i, _ in years[y][c]["squad"]}
men = {m["id"]: {k: m[k] for k in ("name", "side", "born", "pos")} | {"peak": round(level[m["side"]][m["born"] + 28] + SPREAD * m["z"])}
       for m in inv if m["id"] in picked}
realused = {m["id"]: {"name": m["name"], "nat": m["nat"], "born": m["born"], "r1932": m["r32"]} for m in real if m["id"] in picked}
json.dump({"sides": {c: {"name": SIDES[c]["name"], "parallel": SIDES[c]["parallel"], "span": SPAN.get(c, (FIRST, LAST))} for c in SIDES},
           "years": years, "invented": men, "real": realused,
           "managers": {c: [{k: m[k] for k in m if k not in ("z",)} for m in spells[c]] for c in spells}},
          open(f"{OUT}/pools.json", "w"), ensure_ascii=False)

# ---- report ---------------------------------------------------------------------------------------------------
fits = [years[y][c]["xi"] - years[y][c]["target"] for y in years for c in years[y]]
print("cups", len(CUPS), "side-years", len(fits), "fit: mean %+.2f, worst %+.1f / %+.1f" % (statistics.mean(fits), min(fits), max(fits)))
over = sorted(((years[y][c]["xi"] - years[y][c]["target"], c, y) for y in years for c in years[y]), reverse=True)[:8]
print("most above the table:", [(c, y, round(d, 1)) for d, c, y in over if d > 0.6])
born = sorted(m["born"] for m in men.values())
print("invented men who play:", len(men), "born", born[0], "-", born[-1], "| by decade", collections.Counter(b // 10 * 10 for b in born))
print("today's men who play before 1932:", len(realused))
nmg = sum(len(v) for v in spells.values())
print("managers:", nmg, "spells;", len(MGR), "invented;", sum(1 for v in spells.values() for m in v if m.get("real")), "real;",
      sum(1 for v in spells.values() for m in v if m.get("hired")), "hired abroad")
