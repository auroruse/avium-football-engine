"""Hellenican Championship mark: one style throughout, gold linework on deep navy, like an engraved medal.

A 1930s ball resting on an Ionic capital, the way a trophy rests on a plinth, inside a ring of Greek key. The Ionic
order was born in Ionia on the Anatolian coast (Selmira's Karashar parallel) and carried to Greece and Italy, so one
form runs through all three nations of the league.

- Capital: Wikimedia Commons "Pillar ionic.svg", one even line, recoloured gold with a navy fill. (The Eshmun
  elevation in src/ was tried first: its double lines merge into solid bands at logo size.)
- Ball: the 12-panel "T-model" of 1930 (each face of a cube split once), projected and drawn in line, not the
  Superliga mark's 18-panel leather ball.
- Meander: a continuous running key laid round the ring in polar coordinates.
Every line is drawn at one stroke weight.

Render (from this folder):
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \\
    --default-background-color=00000000 --allow-file-access-from-files --window-size=500,500 \\
    --screenshot="$PWD/Hellenican Championship.png" "file://$PWD/Hellenican Championship.svg"
"""
import base64, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
OUT = os.path.join(HERE, "Hellenican Championship.svg")

NAVY, GOLD = "#0f1f45", "#e2b33c"
SW = round(1.0667 * 300 / 123.3, 2)       # the one stroke weight: the pillar drawing's own line at this size

R_OUT, R_KEY_OUT, R_KEY_IN, R_IN = 228, 216, 190, 182

# ---- meander: a continuous running key, unit 10 wide by 8 high, mapped onto the ring
UNIT = [(0, 0), (0, 8), (8, 8), (8, 2), (4, 2), (4, 4), (6, 4), (6, 6), (2, 6), (2, 0), (10, 0)]
band = R_KEY_OUT - R_KEY_IN - 6
r0 = R_KEY_IN + 3
n_units = round(2 * math.pi * (r0 + band / 2) / (10 * band / 8))
def polar(u, v):
    a = -math.pi / 2 + 2 * math.pi * u / (n_units * 10)
    r = r0 + v * band / 8
    return 250 + r * math.cos(a), 250 + r * math.sin(a)
pts = []
for k in range(n_units):
    for (u1, v1), (u2, v2) in zip(UNIT, UNIT[1:]):
        steps = max(1, int(abs(u2 - u1) * 3))
        for i in range(steps):
            t = i / steps
            pts.append(polar(k * 10 + u1 + (u2 - u1) * t, v1 + (v2 - v1) * t))
meander = "M" + " L".join(f"{x:.2f},{y:.2f}" for x, y in pts) + " Z"

# ---- capital: a whole Ionic pillar in one even line, its line gold and its fill the field's navy, rising from below
# the inner ring, which clips the shaft
PIL = (2.3, 1.8, 123.3, 124.4)           # ink box of "Pillar ionic.svg" in its 128-unit viewBox
CAPW = 300.0
K = CAPW / PIL[2]
CAPTOP = 252.0
def uri(path, mime):
    with open(path, "rb") as f:
        return f"data:{mime};base64," + base64.b64encode(f.read()).decode()
capital = (f'<clipPath id="inner"><circle cx="250" cy="250" r="{R_IN - 1.5}"/></clipPath>'
           f'<g clip-path="url(#inner)"><g filter="url(#duo)"><svg x="{250 - CAPW/2:.1f}" y="{CAPTOP:.1f}" width="{CAPW:.1f}" '
           f'height="{PIL[3]*K:.1f}" viewBox="{PIL[0]} {PIL[1]} {PIL[2]} {PIL[3]}"><image href="{uri(os.path.join(SRC, "ionic4.svg"), "image/svg+xml")}" '
           f'width="128" height="128"/></svg></g></g>')

# ---- ball: 12-panel T-model, projected, drawn in line
CX, BR = 250.0, 80.0
CY = CAPTOP - BR + 1.5
def rot(p, ax, ay):
    x, y, z = p
    ca, sa = math.cos(ax), math.sin(ax)
    y, z = y * ca - z * sa, y * sa + z * ca
    cb, sb = math.cos(ay), math.sin(ay)
    x, z = x * cb + z * sb, -x * sb + z * cb
    return x, y, z
AX, AY = math.radians(-18), math.radians(-24)
def proj(p):
    n = math.sqrt(sum(c * c for c in p))
    x, y, z = rot((p[0] / n, p[1] / n, p[2] / n), AX, AY)
    return CX + x * BR, CY - y * BR, z
def poly(fn, n=80):
    return [proj(fn(-1 + 2 * i / n)) for i in range(n + 1)]
segs = []
for a in range(3):
    b, c = (a + 1) % 3, (a + 2) % 3
    for s in (1, -1):
        for e in (1, -1):                     # the cube's edges
            segs.append(poly(lambda t, a=a, b=b, c=c, s=s, e=e: [s if i == a else e if i == b else t for i in range(3)]))
        # one divider per face, alternating direction so the panels meet in T's
        if (a + (s > 0)) % 2:
            segs.append(poly(lambda t, a=a, b=b, c=c, s=s: [s if i == a else 0 if i == b else t for i in range(3)]))
        else:
            segs.append(poly(lambda t, a=a, b=b, c=c, s=s: [s if i == a else t if i == b else 0 for i in range(3)]))
seam_d = []
for p in segs:
    run = []
    for x, y, z in p:
        if z > 0:
            run.append(f"{x:.1f},{y:.1f}")
        elif run:
            if len(run) > 1:
                seam_d.append("M" + " L".join(run))
            run = []
    if len(run) > 1:
        seam_d.append("M" + " L".join(run))
# the lace, on the face nearest the viewer
best = max(((a, s) for a in range(3) for s in (1, -1)), key=lambda k: proj([k[1] if i == k[0] else 0 for i in range(3)])[2])
a, s = best
b, c = (a + 1) % 3, (a + 2) % 3
def on_face(bv, cv):
    p = [0, 0, 0]; p[a] = s; p[b] = bv; p[c] = cv; return proj(p)
lace = []
slit = [on_face(0.45, -0.4 + 0.8 * i / 20) for i in range(21)]
lace.append("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y, _ in slit))
holes = [-0.34 + 0.68 * i / 5 for i in range(6)]
for i in range(len(holes) - 1):
    for (b1, b2) in ((0.36, 0.54), (0.54, 0.36)):
        x1, y1, _ = on_face(b1, holes[i]); x2, y2, _ = on_face(b2, holes[i + 1])
        lace.append(f"M{x1:.1f},{y1:.1f} L{x2:.1f},{y2:.1f}")
ball = (f'<circle cx="{CX}" cy="{CY}" r="{BR}" fill="{NAVY}"/>'
        f'<clipPath id="bc"><circle cx="{CX}" cy="{CY}" r="{BR}"/></clipPath>'
        f'<g clip-path="url(#bc)" fill="none" stroke="{GOLD}" stroke-width="{SW}" stroke-linecap="round" stroke-linejoin="round">'
        f'<path d="{" ".join(seam_d)}"/><path d="{" ".join(lace)}" stroke-width="{SW*0.8:.2f}"/></g>'
        f'<circle cx="{CX}" cy="{CY}" r="{BR}" fill="none" stroke="{GOLD}" stroke-width="{SW}"/>')

defs = (
    # the pillar: its whole silhouette filled with the field's navy, its dark line laid over in gold with the
    # drawing's own anti-aliasing kept (alpha from darkness), so the line stays smooth
    '<filter id="duo" color-interpolation-filters="sRGB">'
    f'<feFlood flood-color="{NAVY}"/><feComposite operator="in" in2="SourceAlpha" result="fill"/>'
    '<feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0.886 0 0 0 0 0.702 0 0 0 0 0.235 '
    '-0.375 -0.7375 -0.1375 0 1.1" result="l"/><feComposite operator="in" in="l" in2="SourceAlpha" result="line"/>'
    '<feMerge><feMergeNode in="fill"/><feMergeNode in="line"/></feMerge></filter>'
)
svg = (
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="500" height="500" viewBox="0 0 500 500">'
    f'<defs>{defs}</defs>'
    f'<circle cx="250" cy="250" r="{R_OUT}" fill="{NAVY}"/>'
    f'<circle cx="250" cy="250" r="{R_OUT - 5}" fill="none" stroke="{GOLD}" stroke-width="{SW}"/>'
    f'<path d="{meander}" fill="none" stroke="{GOLD}" stroke-width="{SW}" stroke-linejoin="miter"/>'
    f'<circle cx="250" cy="250" r="{R_IN}" fill="none" stroke="{GOLD}" stroke-width="{SW}"/>'
    + capital + ball
    + '</svg>'
)
with open(OUT, "w") as f:
    f.write(svg)
print("ok", n_units, "key units; stroke", SW)
