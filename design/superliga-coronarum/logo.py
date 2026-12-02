"""Superliga Coronarum mark, flat style.

A Roman corona in two halves wrapped round a purple disc: gold laurel on the left (Askurias, west, Occidens),
white oak on the right (Arverne, east, Oriens), joined at the base by the Arvernois knot.
Inside, a 1930s 18-panel laced ball, projected from a 3D model so the panels wrap round the sphere.

Art: laurel from Wikimedia Commons "Laurel 3.svg"; oak from "Couronne de chêne fruitée.svg";
knot from the Arverne flag the user supplied. Both wreaths are flattened to silhouettes.
"""
import base64, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
FLAG = "/Users/zli/Documents/NICHIRIN/Programs/Avium Season Preview/assets/flags_src/arverne.png"
OUT = os.path.join(HERE, "Superliga Coronarum.svg")

PURPLE, GOLD, WHITE = "#141414", "#eeba2b", "#ffffff"   # PURPLE is now the ink: Arverne black
LEATHER, SHADE, SEAM, LACE = "#c4844a", "#9a6234", "#3b2312", "#f1e4cc"

CX, CY = 250.0, 228.0       # centre of disc and wreath ring
R_DISC = 132
R_IN = 147                  # inner radius of the wreath ring


def uri(path, mime):
    with open(path, "rb") as f:
        return f"data:{mime};base64," + base64.b64encode(f.read()).decode()


def sil(fid, col):
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB"><feFlood flood-color="{col}"/>'
            '<feComposite operator="in" in2="SourceAlpha"/></filter>')


# ---- wreath halves: (file, natural w, h, ring centre x, y, inner radius) measured from renders
def half(name, w, h, rcx, rcy, rin, side, fid):
    s = R_IN / rin
    x, y = CX - rcx * s, CY - rcy * s
    m = f' transform="translate({2*CX} 0) scale(-1 1)"' if side == "R" else ""
    return (f'<g{m}><g filter="url(#{fid})"><image href="{uri(os.path.join(SRC, name), "image/svg+xml")}" '
            f'x="{x:.1f}" y="{y:.1f}" width="{w*s:.1f}" height="{h*s:.1f}"/></g></g>')


laurel = half("laurelL.svg", 244.14, 307.27, 191.6, 120.9, 143.0, "L", "fl")
oak = half("laurelL.svg", 244.14, 307.27, 191.6, 120.9, 143.0, "R", "fl")


# ---- ball: 18-panel (volleyball-construction) 1930s ball, projected
BR = 74
def rot(p, ax, ay):
    x, y, z = p
    ca, sa = math.cos(ax), math.sin(ax)
    y, z = y * ca - z * sa, y * sa + z * ca
    cb, sb = math.cos(ay), math.sin(ay)
    x, z = x * cb + z * sb, -x * sb + z * cb
    return x, y, z

AX, AY = math.radians(-22), math.radians(28)
def proj(p):
    n = math.sqrt(sum(c * c for c in p))
    x, y, z = rot((p[0] / n, p[1] / n, p[2] / n), AX, AY)
    return CX + x * BR, CY - y * BR, z

def poly(fn, n=60):
    return [proj(fn(-1 + 2 * i / n)) for i in range(n + 1)]

lines = []
for a in range(3):
    b, c = (a + 1) % 3, (a + 2) % 3
    for s in (1, -1):
        for e in (1, -1):                     # face edges along c
            def f(t, a=a, b=b, c=c, s=s, e=e):
                p = [0, 0, 0]; p[a] = s; p[b] = e; p[c] = t; return p
            lines.append(poly(f))
        for d in (1 / 3, -1 / 3):             # strip dividers: three strips per face
            def g(t, a=a, b=b, c=c, s=s, d=d):
                p = [0, 0, 0]; p[a] = s; p[b] = d; p[c] = t; return p
            lines.append(poly(g))

seams = []
for pts in lines:
    for (x1, y1, z1), (x2, y2, z2) in zip(pts, pts[1:]):
        z = (z1 + z2) / 2
        if z > 0.02:
            seams.append(f'<path d="M{x1:.1f},{y1:.1f} L{x2:.1f},{y2:.1f}" stroke-width="{1.2 + 3.6*z:.2f}"/>')

# the lace: on the face nearest the viewer, along its middle strip
best = max(((a, s) for a in range(3) for s in (1, -1)),
           key=lambda k: proj([k[1] if i == k[0] else 0 for i in range(3)])[2])
a, s = best
b, c = (a + 1) % 3, (a + 2) % 3
def on_face(bv, cv):
    p = [0, 0, 0]; p[a] = s; p[b] = bv; p[c] = cv; return proj(p)
lace = []
slit = [on_face(0, -0.42 + 0.84 * i / 20) for i in range(21)]
lace.append('<path d="M' + " L".join(f"{x:.1f},{y:.1f}" for x, y, _ in slit) + '" stroke-width="4.5"/>')
holes = [-0.36 + 0.72 * i / 5 for i in range(6)]
for i in range(len(holes) - 1):
    for (b1, b2) in ((-0.1, 0.1), (0.1, -0.1)):
        x1, y1, _ = on_face(b1, holes[i]); x2, y2, _ = on_face(b2, holes[i + 1])
        lace.append(f'<path d="M{x1:.1f},{y1:.1f} L{x2:.1f},{y2:.1f}" stroke-width="3"/>')

ball = (
    f'<clipPath id="bc"><circle cx="{CX}" cy="{CY}" r="{BR}"/></clipPath>'
    f'<circle cx="{CX}" cy="{CY}" r="{BR}" fill="{LEATHER}"/>'
    # flat shadow crescent, light from upper left
    f'<g clip-path="url(#bc)"><path fill-rule="evenodd" fill="{SHADE}" d="M{CX-BR},{CY} a{BR},{BR} 0 1 0 {2*BR},0 a{BR},{BR} 0 1 0 {-2*BR},0 Z '
    f'M{CX-BR*0.25 - BR*1.1},{CY-BR*0.25} a{BR*1.1},{BR*1.1} 0 1 0 {2.2*BR},0 a{BR*1.1},{BR*1.1} 0 1 0 {-2.2*BR},0 Z"/>'
    f'<g fill="none" stroke="{SEAM}" stroke-linecap="round">{"".join(seams)}</g><g fill="none" stroke="{LACE}" stroke-linecap="round">{"".join(lace[1:])}</g><g fill="none" stroke="{SEAM}">{lace[0]}</g></g>'
    f'<circle cx="{CX}" cy="{CY}" r="{BR}" fill="none" stroke="{SEAM}" stroke-width="3"/>'
)

# ---- knot at the base where the halves meet
KX, KY, KR = CX, CY + 197, 34
knot = (
    f'<circle cx="{KX}" cy="{KY}" r="{KR+5}" fill="{GOLD}"/><circle cx="{KX}" cy="{KY}" r="{KR}" fill="{PURPLE}"/>'
    f'<clipPath id="kc"><circle cx="{KX}" cy="{KY}" r="{KR-1}"/></clipPath>'
    f'<g clip-path="url(#kc)" filter="url(#kw)"><svg x="{KX-KR*0.8}" y="{KY-KR*0.8}" width="{KR*1.6}" height="{KR*1.6}" viewBox="540 206 920 920">'
    f'<image href="{uri(FLAG, "image/png")}" width="2000" height="1333"/></svg></g>'
)

defs = (
    '<filter id="fc" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0 0 0 1 0"/>'
    '<feComponentTransfer><feFuncR type="discrete" tableValues="0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.933 0.933 0.933 0.933 0.933 0.933 0.933 0.933 0.933 0.933"/>'
    '<feFuncG type="discrete" tableValues="0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.729 0.729 0.729 0.729 0.729 0.729 0.729 0.729 0.729 0.729"/>'
    '<feFuncB type="discrete" tableValues="0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.078 0.169 0.169 0.169 0.169 0.169 0.169 0.169 0.169 0.169 0.169"/></feComponentTransfer></filter>'
    # each half: flat fill, its own leaf lines in purple, and a purple contour round every leaf cluster
    + '<filter id="fl" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">'
      f'<feFlood flood-color="{GOLD}"/><feComposite operator="in" in2="SourceAlpha" result="f"/>'
      '<feGaussianBlur in="SourceAlpha" stdDeviation="1.4"/><feComponentTransfer result="d"><feFuncA type="linear" slope="20" intercept="-1.6"/></feComponentTransfer>'
      f'<feFlood flood-color="{PURPLE}"/><feComposite operator="in" in2="d" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="f"/></feMerge></filter>'
    + '<filter id="fo" x="-5%" y="-5%" width="110%" height="110%" color-interpolation-filters="sRGB">'
      '<feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0 0 0 1 0"/>'
      '<feComponentTransfer result="f"><feFuncR type="discrete" tableValues="0.173 0.173 0.173 0.173 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1"/>'
      '<feFuncG type="discrete" tableValues="0.122 0.122 0.122 0.122 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1"/>'
      '<feFuncB type="discrete" tableValues="0.212 0.212 0.212 0.212 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1"/></feComponentTransfer>'
      '<feGaussianBlur in="SourceAlpha" stdDeviation="1.4"/><feComponentTransfer result="d"><feFuncA type="linear" slope="20" intercept="-1.6"/></feComponentTransfer>'
      f'<feFlood flood-color="{PURPLE}"/><feComposite operator="in" in2="d" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="f"/></feMerge></filter>'
    + '<filter id="kw" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 0.33 0.33 0.33 0 0"/></filter>'
    + '<filter id="rim" x="-10%" y="-10%" width="120%" height="120%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceAlpha" stdDeviation="2.5"/>'
      '<feComponentTransfer result="d"><feFuncA type="linear" slope="20" intercept="-0.6"/></feComponentTransfer>'
      f'<feFlood flood-color="{PURPLE}"/><feComposite operator="in" in2="d" result="o"/><feMerge><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
)
svg = (
    '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="500" height="500" viewBox="0 0 500 500">'
    f'<defs>{defs}</defs><g filter="url(#rim)">'
    + laurel + oak
    + f'<circle cx="{CX}" cy="{CY}" r="{R_DISC + 6}" fill="{GOLD}"/><circle cx="{CX}" cy="{CY}" r="{R_DISC}" fill="{PURPLE}"/>'
    + ball
    + f'<g filter="url(#fl)"><image href="{uri(os.path.join(SRC, "bow.svg"), "image/svg+xml")}" x="{CX-56}" y="{CY+150}" width="112" height="112"/></g>'
    + f'<g filter="url(#fc)"><image href="{uri(os.path.join(SRC, "crown1.svg"), "image/svg+xml")}" x="{CX-62}" y="{CY-R_DISC-66}" width="124" height="{124*31.75/58.208:.1f}"/></g>'
    + '</g></svg>'
)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as f:
    f.write(svg)
print("ok", len(seams), "seam segments")
