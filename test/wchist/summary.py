# What a batch of re-simmed Cups (test/wchist/play.mjs output) looks like: per year the title spread, how often the pins
# hold, goals a match, upsets, and Nichirin's heaviest defeats.
#
#   python3 test/wchist/summary.py out.jsonl [more.jsonl ...]
import json, sys, collections, os
D = os.path.dirname(os.path.abspath(__file__))
S = json.load(open(os.path.join(D, "sides.json")))["years"]
cups = [json.loads(l) for f in sys.argv[1:] for l in open(f) if l.strip()]
errs = [c for c in cups if "err" in c]
cups = [c for c in cups if "err" not in c]
by = collections.defaultdict(list)
for c in cups: by[str(c["y"])].append(c)
PIN = {"1924": ("ESU", None), "1928": ("ELV", None), "1930": ("NCH", "KAR"), "1931": ("ASK", "AUR")}
print(f"{len(cups)} cups, {len(errs)} errors")
for e in errs[:3]: print("  ", e["y"], e["err"][:200])
G = M = 0; up = upk = 0; worst = []; ttot = collections.Counter()
for y in sorted(by):
    cs = by[y]; t = collections.Counter(c["win"] for c in cs); ttot.update(t)
    rk = sorted(S[y], key=lambda k: -S[y][k]["target"])
    pin = ""
    if y in PIN:
        w, r = PIN[y]
        ok = sum(c["win"] == w and (r is None or c["ru"] == r) for c in cs)
        pin = f"  pin {ok}/{len(cs)}"
    nch = sum(c["win"] == "NCH" for c in cs)
    for c in cs:
        for st, h, a, hg, ag, eh, ea, ph, pa in c["m"]:
            G += hg + ag; M += 1
            fh, fa = hg + (eh or 0), ag + (ea or 0)
            if st != "3P" and not st.startswith("G"):
                upk += 1
                win = h if (fh > fa or (fh == fa and ph is not None and ph > pa)) else a
                lo = a if win == h else h
                if S[y][win]["target"] <= S[y][lo]["target"] - 4: up += 1
            if "NCH" in (h, a):
                d = (fa - fh) if h == "NCH" else (fh - fa)
                if d >= 3: worst.append((d, y, c["k"], st, h, a, fh, fa))
    top = ", ".join(f"{k} {n}" for k, n in t.most_common(6))
    print(f"{y} n={len(cs):3d}  best {rk[0]} {S[y][rk[0]]['target']:.0f}  winners: {top}  NCH {nch}{pin}")
print(f"\ngoals a match {G / max(M, 1):.2f} over {M} matches; knockout upsets (winner 4+ below) {up}/{upk} = {up / max(upk, 1):.1%}")
print("titles over every year:", ", ".join(f"{k} {n}" for k, n in ttot.most_common(15)))
worst.sort(reverse=True)
print(f"Nichirin losing by 3+: {len(worst)}; by 4+: {sum(w[0] >= 4 for w in worst)}")
for w in worst[:8]: print("  ", w)
