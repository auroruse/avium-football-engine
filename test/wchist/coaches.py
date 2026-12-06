"""THE COACHES THE TALOPEDIA NAMES (user, 6 December 2026: "Rename Nicholson and Vaikonen managers too, and make Tatara
1920 coach"). Nichirin's manager at every Cup from 1900 to 1914 is Percy Nicholson, an Elvesterian, the man who held the
longest of those spells (Yūsaku Masahara, 1905-1911) renamed; Karjania's from 1900 to 1911 is Eesto Vaikonen, the same
for Kaino Immonen (1904-1910); Nichirin's from 1920 is Kiyoshi Tatara, the manager record he already has. The Cup files,
the pools and the records follow, and a retired manager left with no Cup to his name goes from the records.

    python3 test/wchist/coaches.py
"""
import json, os
D = os.path.dirname(os.path.abspath(__file__)); E = os.path.normpath(os.path.join(D, "..", ".."))
WC = os.path.join(E, "public/avium/pstats/wc")
NICH = {"id": "hm0157", "name": "Percy Nicholson", "nat": "ELV", "ovr": 76, "born": 1856}
VAIK = {"id": "hm0132", "name": "Eesto Vaikonen", "nat": "KAR", "ovr": 78, "born": 1861}
S = json.load(open(os.path.join(D, "sides.json"), encoding="utf-8"))
TATA = S["years"]["1929"]["NCH"]["manager"]; assert TATA["name"] == "Kiyoshi Tatara", TATA
PLAN = [("NCH", range(1900, 1915), NICH), ("KAR", range(1900, 1912), VAIK), ("NCH", range(1920, 1929), TATA)]
for code, years, who in PLAN:
    for y in years:
        side = S["years"].get(str(y), {}).get(code)
        if not side: continue
        was = side["manager"]["name"]; side["manager"] = dict(who)
        path = os.path.join(WC, f"{y}.json")
        if os.path.exists(path):
            s = open(path, encoding="utf-8").read(); a = json.dumps({"manager": was}, ensure_ascii=False, separators=(",", ":"))[1:-1]
            assert s.count(a) == 1, (y, code, was, s.count(a))
            open(path, "w", encoding="utf-8").write(s.replace(a, json.dumps({"manager": who["name"]}, ensure_ascii=False, separators=(",", ":"))[1:-1]))
open(os.path.join(D, "sides.json"), "w", encoding="utf-8").write(json.dumps(S, separators=(",", ":"), ensure_ascii=False))
# The pools' chains: who took over when.
P = json.load(open(os.path.join(D, "pools.json"), encoding="utf-8"))
def chain(code, keep):
    P["managers"][code] = sorted(keep, key=lambda m: m["from"])
by = {m["name"]: m for m in P["managers"]["NCH"]}
nch = by["Yūsaku Masahara"] | {"name": NICH["name"], "nat": "ELV", "from": 1900, "to": 1914}
mor = by["Yoshio Morita"] | {"to": 1919}
tat = by["Kiyoshi Tatara"] | {"from": 1920}
chain("NCH", [nch, by["Rokurō Kawatani"], mor, tat])
by = {m["name"]: m for m in P["managers"]["KAR"]}
chain("KAR", [by["Kaino Immonen"] | {"name": VAIK["name"], "from": 1900, "to": 1911}, by["Tõnis Unt"] | {"from": 1912}] +
      [m for m in P["managers"]["KAR"] if m["from"] >= 1914])
open(os.path.join(D, "pools.json"), "w", encoding="utf-8").write(json.dumps(P, ensure_ascii=False))
# The records: the two renamed, the four left with no Cup gone.
MG = json.load(open(os.path.join(E, "src/data/managers.json")))
GONE = {"m0518": "Sōkichi SŌMA", "m0517": "Narantuya KUROTA", "m0515": "Mitsuo HŌJŌ", "m0501": "Peeter HINT", "m0513": "Yūzō SUZUKI"}
out = []
for r in MG:
    if r["id"] in GONE: assert r["name"] == GONE[r["id"]] and r.get("retired"), r; continue
    if r["id"] == "m0516": assert r["name"] == "Yūsaku MASAHARA"; r = r | {"name": "Percy NICHOLSON", "nat": "ELV"}
    if r["id"] == "m0500": assert r["name"] == "Kaino IMMONEN"; r = r | {"name": "Eesto VAIKONEN"}
    out.append(r)
with open(os.path.join(E, "src/data/managers.json"), "w") as f:
    f.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",", ":")) for r in out) + "\n]\n")
I = json.load(open(os.path.join(D, "ids.json")))
I = {k: v for k, v in I.items() if v not in GONE}
json.dump(I, open(os.path.join(D, "ids.json"), "w"), indent=0)
print("records:", len(MG), "->", len(out))
