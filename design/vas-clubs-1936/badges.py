"""Badges for the 15 new Vicilian / Selmiran / Astriyan clubs. 500x500, transparent, white sticker edge.

Each one is built from its real parallel's crest (reference: the club's own badge): that crest's structure,
layout and colours, loosely, with real heraldic art from Wikimedia Commons (src/) for every complex charge.
Every label is centred by its measured ink (textfit.py). Render: python3 badges.py && ./render.sh
"""
import base64, math, os, sys
import textfit

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
OUT = os.path.join(HERE, "svg")
os.makedirs(OUT, exist_ok=True)

# one face per club
F = {
    "PAN": ("'Optima'", 700, "normal"),
    "MFC": ("'Futura'", 700, "normal"),
    "SPE": ("'Big Caslon'", 500, "normal"),
    "PAL": ("'Avenir Next Condensed'", 700, "normal"),
    "TAS": ("'DIN Condensed'", 700, "normal"),
    "SCB": ("'Copperplate'", 700, "normal"),
    "CON": ("'Hoefler Text'", 900, "normal"),
    "ISK": ("'Rockwell'", 700, "normal"),
    "AZM": ("'Gill Sans'", 700, "normal"),
    "GZA": ("'PT Sans Narrow'", 700, "normal"),
    "KRS": ("'Avenir Next'", 900, "normal"),
    "YBR": ("'Avenir Next'", 800, "normal"),
    "AET": ("'Didot'", 700, "normal"),
    "LEO": ("'Baskerville'", 700, "normal"),
    "ODE": ("'Skia'", 700, "normal"),
}


def font(key):
    fam, w, st = F[key]
    return f'font-family="{fam}" font-weight="{w}" font-style="{st}"'


def css(key, size):
    fam, w, st = F[key]
    return f"{st} {w} {size}px {fam}"


def b64(name):
    with open(os.path.join(SRC, name + ".svg"), "rb") as f:
        return "data:image/svg+xml;base64," + base64.b64encode(f.read()).decode()


def hexrgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


# ---------------------------------------------------------------- filters
def f_sil(fid, col, dilate=0):
    m = f'<feMorphology operator="dilate" radius="{dilate}" in="SourceAlpha" result="a"/>' if dilate else ""
    src = "a" if dilate else "SourceAlpha"
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB">{m}<feFlood flood-color="{col}"/>'
            f'<feComposite operator="in" in2="{src}"/></filter>')


def f_offset(fid, col, blur, cut):
    """A smooth outward offset of the art's silhouette (blur then threshold), filled flat: a die-cut plate."""
    k = 30
    return (f'<filter id="{fid}" x="-25%" y="-25%" width="150%" height="150%" color-interpolation-filters="sRGB">'
            f'<feGaussianBlur in="SourceAlpha" stdDeviation="{blur}"/>'
            f'<feComponentTransfer result="a"><feFuncA type="linear" slope="{k}" intercept="{-k*cut:.2f}"/></feComponentTransfer>'
            f'<feFlood flood-color="{col}"/><feComposite operator="in" in2="a"/></filter>')


def f_duo(fid, line, fill, cut=0.5):
    """Two-tone: pixels darker than `cut` become `line`, lighter become `fill`."""
    l, f = hexrgb(line), hexrgb(fill)
    n = 20
    k = int(round(cut * n))
    def tab(i):
        return " ".join([f"{l[i]:.3f}"] * k + [f"{f[i]:.3f}"] * (n - k))
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB">'
            '<feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0 0 0 1 0"/>'
            f'<feComponentTransfer><feFuncR type="discrete" tableValues="{tab(0)}"/>'
            f'<feFuncG type="discrete" tableValues="{tab(1)}"/><feFuncB type="discrete" tableValues="{tab(2)}"/>'
            '</feComponentTransfer></filter>')


def f_key(fid, col, lo=0.35, hi=0.6):
    """Keep only the dark ink as `col` (drops a light field)."""
    r, g, b = hexrgb(col)
    s = 1 / (hi - lo)
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB">'
            f'<feColorMatrix type="matrix" values="0 0 0 0 {r:.3f} 0 0 0 0 {g:.3f} 0 0 0 0 {b:.3f} '
            f'{-0.3*s:.3f} {-0.59*s:.3f} {-0.11*s:.3f} 0 {hi*s:.3f}" result="k"/>'
            '<feComposite operator="in" in="k" in2="SourceAlpha"/></filter>')


def f_keylight(fid, col, lo=0.45, hi=0.6):
    """Keep only the light ink as `col` (drops a dark field)."""
    r, g, b = hexrgb(col)
    s = 1 / (hi - lo)
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB">'
            f'<feColorMatrix type="matrix" values="0 0 0 0 {r:.3f} 0 0 0 0 {g:.3f} 0 0 0 0 {b:.3f} '
            f'{0.3*s:.3f} {0.59*s:.3f} {0.11*s:.3f} 0 {-lo*s:.3f}" result="k"/>'
            '<feComposite operator="in" in="k" in2="SourceAlpha"/></filter>')


SIZES = {"zagreb_green": (356, 426), "tughra_ab": (428.93399, 320.651), "pao_shamrock": (252, 252), "sabres": (290, 300), "shamrock2": (48.625, 65.305061), "anchor": (248, 324), "naples": (252.79, 352.43),
         "turin": (79.375, 132.29167), "belgrade": (212.139, 247.854), "foi": (200, 90),
         "hittite": (617.19818, 539.92792), "oakleaf": (603, 763), "sword": (275, 300),
         "tulip": (503, 534.3), "eagle": (257, 300), "bglion": (842.53, 794.66),
         "kingfisher": (431.06134, 442.03564), "cedar": (900, 600)}


_n = [0]
def art(src, crop, x, y, w, h, filt, clip=None, flip=False):
    """Place a crop (vx,vy,vw,vh) of a source svg into box x,y,w,h; clip is a path in source coordinates."""
    vx, vy, vw, vh = crop
    sw, sh = SIZES[src]
    _n[0] += 1
    cp = f'<clipPath id="ac{_n[0]}"><path d="{clip}"/></clipPath>' if clip else ""
    ca = f' clip-path="url(#ac{_n[0]})"' if clip else ""
    fa = f' filter="url(#{filt})"' if filt != "id" else ""
    fl = f' transform="translate({2*x + w:.1f} 0) scale(-1 1)"' if flip else ""
    return (f'<g{fa}><g{fl}><svg x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" viewBox="{vx} {vy} {vw} {vh}" '
            f'preserveAspectRatio="xMidYMid meet">{cp}<image href="{b64(src)}" width="{sw}" height="{sh}"{ca}/></svg></g></g>')


def fit(crop, cx, cy, h=None, w=None):
    """Box of the given height (or width) for a crop, centred on cx,cy by its measured ink."""
    vx, vy, vw, vh = crop
    if h is None:
        h = w * vh / vw
    else:
        w = h * vw / vh
    return cx - w / 2, cy - h / 2, w, h


# ---------------------------------------------------------------- type, centred by measured ink
def T(cx, cy, s, size, col, fkey, spacing=0, extra="", rot=None):
    """Caps centred on (cx, cy): cap height split about cy, ink extent split about cx."""
    cap, L, R = textfit.metrics(css(fkey, size), spacing, s)
    x, y = cx - (R - L) / 2, cy + cap / 2
    tr = f' transform="rotate({rot} {cx} {cy})"' if rot is not None else ""
    return (f'<text x="{x:.1f}" y="{y:.1f}" {font(fkey)} font-size="{size}" fill="{col}" '
            f'letter-spacing="{spacing}"{extra}{tr}>{s}</text>')


def arc(pid, s, rc, size, col, fkey, top=True, spacing=2, cx=250, cy=250):
    """Text on a circle with its caps centred on radius rc; top reads clockwise, bottom left to right."""
    cap, L, R = textfit.metrics(css(fkey, size), spacing, s)
    rb = rc - cap / 2 if top else rc + cap / 2
    sweep = 1 if top else 0
    d = f"M{cx-rb},{cy} A{rb},{rb} 0 0 {sweep} {cx+rb},{cy}"
    off = math.pi * rb / 2 - (R - L) / 2
    return (f'<path id="{pid}" d="{d}" fill="none"/><text {font(fkey)} font-size="{size}" fill="{col}" '
            f'letter-spacing="{spacing}"><textPath href="#{pid}" startOffset="{off:.1f}">{s}</textPath></text>')


def banner(word, fkey, size, col, band, tail, fold, key, x0=92, x1=408, yt=342, sag=30, bh=58, tl=22, tr=50, spacing=3, pid="bm"):
    """A scroll banner: a band sagging by `sag` from x0 to x1, tails behind each end with swallowtail notches, dark
    folds where the band turns under, white keylines, and the word set along the band's centre line by measured ink."""
    def q(t, p0, p1, p2):
        return [(1-t)**2*p0[i] + 2*(1-t)*t*p1[i] + t*t*p2[i] for i in (0, 1)]
    top = (x0, yt), (250, yt + 2*sag), (x1, yt)
    bot = (x0, yt + bh), (250, yt + bh + 2*sag), (x1, yt + bh)
    mid = (x0, yt + bh/2), (250, yt + bh/2 + 2*sag), (x1, yt + bh/2)
    plen = sum(math.dist(q(i/200, *mid), q((i+1)/200, *mid)) for i in range(200))
    bandp = (f"M{top[0][0]},{top[0][1]} Q{top[1][0]},{top[1][1]} {top[2][0]},{top[2][1]} L{bot[2][0]},{bot[2][1]} "
             f"Q{bot[1][0]},{bot[1][1]} {bot[0][0]},{bot[0][1]} Z")
    lt = f"M{x0+26},{yt+tl} H{x0-tr} L{x0-tr+18},{yt+tl+bh/2} L{x0-tr},{yt+tl+bh} H{x0+26} Z"
    rt = f"M{x1-26},{yt+tl} H{x1+tr} L{x1+tr-18},{yt+tl+bh/2} L{x1+tr},{yt+tl+bh} H{x1-26} Z"
    lf = f"M{x0},{yt+bh} L{x0+26},{yt+bh} L{x0+26},{yt+tl+bh} Z"
    rf = f"M{x1},{yt+bh} L{x1-26},{yt+bh} L{x1-26},{yt+tl+bh} Z"
    cap, L, R = textfit.metrics(css(fkey, size), spacing, word)
    mp = f"M{mid[0][0]},{mid[0][1]+cap/2:.1f} Q{mid[1][0]},{mid[1][1]+cap/2:.1f} {mid[2][0]},{mid[2][1]+cap/2:.1f}"
    k = f'stroke="{key}" stroke-width="3" stroke-linejoin="round"'
    return (f'<path d="{lt}" fill="{tail}" {k}/><path d="{rt}" fill="{tail}" {k}/><path d="{lf}" fill="{fold}"/><path d="{rf}" fill="{fold}"/>'
            f'<path d="{bandp}" fill="{band}" {k}/><path id="{pid}" d="{mp}" fill="none"/>'
            f'<text {font(fkey)} font-size="{size}" fill="{col}" letter-spacing="{spacing}"><textPath href="#{pid}" '
            f'startOffset="{plen/2 - (R - L)/2:.1f}">{word}</textPath></text>')


def envelope(word, base, x0, x1, gapk, ccy, r, pad, col, fkey, size=100, slices=18, pid="ev"):
    """Word warped to fill the segment of a circle (centre 250,ccy, radius r) above `base`, between x0 and x1: the
    baseline stays straight and the top follows the arc minus `pad`. Each letter is cut into thin vertical strips and
    each strip is stretched to the arc's height at that point, so the warp runs continuously through the letters."""
    m = [textfit.metrics(css(fkey, size), 0, ch) for ch in word]
    cap = m[0][0]
    wid = [(R + L) or size * 0.6 for _, L, R in m]      # placeholder until the first measuring pass
    gap = gapk * sum(wid) / len(wid)
    sx = (x1 - x0) / (sum(wid) + gap * (len(word) - 1))
    height = lambda x: base - (ccy - math.sqrt(max(r * r - (x - 250) ** 2, 0)) + pad)
    clips, out, x = [], [], x0
    for n, (ch, (c, L, R), w) in enumerate(zip(word, m, wid)):
        xl, xr = x, x + w * sx
        glyph = (f'<text transform="translate({xl:.2f} {base}) scale({sx:.4f} {1/cap:.5f}) translate({L:.2f} 0)" '
                 f'{font(fkey)} font-size="{size}" fill="{col}">{ch}</text>')
        for k in range(slices):
            a0 = xl + (xr - xl) * k / slices
            a1 = xl + (xr - xl) * (k + 1) / slices
            cid = f"{pid}{n}_{k}"
            clips.append(f'<clipPath id="{cid}"><rect x="{a0-0.35:.2f}" y="0" width="{a1-a0+0.7:.2f}" height="500"/></clipPath>')
            h = height((a0 + a1) / 2)
            out.append(f'<g clip-path="url(#{cid})"><g transform="translate(0 {base}) scale(1 {h:.3f}) translate(0 {-base})">{glyph}</g></g>')
        x = xr + gap * sx
    return "<defs>" + "".join(clips) + "</defs>" + "".join(out)


# ---------------------------------------------------------------- motifs
def star(cx, cy, r, n=5, inner=0.42, rot=-90):
    pts = []
    for i in range(2 * n):
        a = math.radians(rot + i * 180 / n)
        rr = r if i % 2 == 0 else r * inner
        pts.append(f"{cx + rr*math.cos(a):.1f},{cy + rr*math.sin(a):.1f}")
    return "M" + " L".join(pts) + " Z"


def stripes(x, y, w, h, n, c1, c2, vertical=True):
    s = []
    for i in range(n):
        c = c1 if i % 2 == 0 else c2
        if vertical:
            s.append(f'<rect x="{x + i*w/n:.2f}" y="{y}" width="{w/n + 0.6:.2f}" height="{h}" fill="{c}"/>')
        else:
            s.append(f'<rect x="{x}" y="{y + i*h/n:.2f}" width="{w}" height="{h/n + 0.6:.2f}" fill="{c}"/>')
    return "".join(s)


def crescent(cx, cy, r, col, rot=0):
    return (f'<path transform="rotate({rot} {cx} {cy})" d="M{cx+r*0.35},{cy-r*0.94} A{r},{r} 0 1 0 {cx+r*0.35},{cy+r*0.94} '
            f'A{r*0.8},{r*0.8} 0 1 1 {cx+r*0.35},{cy-r*0.94} Z" fill="{col}"/>')


def ring_arc(cx, cy, r, a0, a1):
    """Arc path from angle a0 to a1 (degrees, clockwise from 3 o'clock)."""
    p0 = (cx + r * math.cos(math.radians(a0)), cy + r * math.sin(math.radians(a0)))
    p1 = (cx + r * math.cos(math.radians(a1)), cy + r * math.sin(math.radians(a1)))
    large = 1 if (a1 - a0) % 360 > 180 else 0
    return f"M{p0[0]:.1f},{p0[1]:.1f} A{r},{r} 0 {large} 1 {p1[0]:.1f},{p1[1]:.1f}"


def spanish(x, y, w, h):
    r = w / 2
    return f"M{x},{y} H{x+w} V{y+h-r} A{r},{r} 0 0 1 {x},{y+h-r} Z"


def heater_poly(x, y, w, h, n=40):
    """The heater shield as a polygon, for measuring."""
    def cub(p0, p1, p2, p3, t):
        return tuple((1-t)**3*p0[i] + 3*(1-t)**2*t*p1[i] + 3*(1-t)*t*t*p2[i] + t**3*p3[i] for i in (0, 1))
    pts = [(x, y), (x + w, y), (x + w, y + h * 0.5)]
    pts += [cub((x + w, y + h * .5), (x + w, y + h * .78), (x + w * .72, y + h * .92), (x + w / 2, y + h), k / n) for k in range(1, n + 1)]
    pts += [cub((x + w / 2, y + h), (x + w * .28, y + h * .92), (x, y + h * .78), (x, y + h * .5), k / n) for k in range(1, n + 1)]
    return pts


def inside(poly, p):
    x, y, c = p[0], p[1], False
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            c = not c
    return c


def dist_poly(poly, p):
    best = 1e9
    for (x1, y1), (x2, y2) in zip(poly, poly[1:] + poly[:1]):
        dx, dy = x2 - x1, y2 - y1
        t = max(0, min(1, ((p[0] - x1) * dx + (p[1] - y1) * dy) / (dx * dx + dy * dy or 1)))
        best = min(best, math.hypot(p[0] - x1 - t * dx, p[1] - y1 - t * dy))
    return best


def heater(x, y, w, h):
    return (f"M{x},{y} H{x+w} V{y+h*0.5} C{x+w},{y+h*0.78} {x+w*0.72},{y+h*0.92} {x+w/2},{y+h} "
            f"C{x+w*0.28},{y+h*0.92} {x},{y+h*0.78} {x},{y+h*0.5} Z")


def ecu(x, y, w, h):
    return (f"M{x},{y} H{x+w} V{y+h*0.62} Q{x+w},{y+h*0.9} {x+w/2},{y+h} Q{x},{y+h*0.9} {x},{y+h*0.62} Z")


def arched(x, y, w, h):
    return (f"M{x},{y+38} C{x+w*0.25},{y-12} {x+w*0.75},{y-12} {x+w},{y+38} V{y+h*0.56} "
            f"C{x+w},{y+h*0.8} {x+w*0.7},{y+h*0.93} {x+w/2},{y+h} C{x+w*0.3},{y+h*0.93} {x},{y+h*0.8} {x},{y+h*0.56} Z")


def wrap(body, defs=""):
    return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="500" height="500" viewBox="0 0 500 500">'
            '<defs><filter id="edge" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">'
            '<feGaussianBlur in="SourceAlpha" stdDeviation="6"/><feComponentTransfer result="d"><feFuncA type="linear" slope="20" intercept="-0.84"/></feComponentTransfer><feFlood flood-color="#ffffff"/>'
            '<feComposite operator="in" in2="d" result="w"/><feMerge><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
            f'{defs}</defs><g filter="url(#edge)">{body}</g></svg>')


def build():
    B = {}

    # ======================================================== Vicily
    # Panattenzese (Panathinaikos): the shamrock on its own, green with white veins, like the real club's mark.
    # ACCEPTED 3 Dec 2026 (the user's pick of the round-2 version).
    G, W = "#00703c", "#ffffff"
    SHAM = (0, 0, 48.6, 65.3)
    B["PAN"] = wrap(art("shamrock2", SHAM, *fit(SHAM, 250, 250, h=424), "p1"), f_duo("p1", W, G, 0.15))

    # Mantua FC (AC Milan): roundel, black chief, rossoneri pales and the Milan cross (the user's pick of the round-1
    # version, 3 Dec 2026). MANTUA is warped to the chief: baseline on the gold line, each letter as tall as the arc
    # allows at its outer edge, so the word fills the segment.
    R, K, W, GD = "#c8102e", "#111111", "#ffffff", "#c9a227"
    cy, ri = 262, 194
    B["MFC"] = wrap(
        f'<circle cx="250" cy="{cy}" r="208" fill="{K}"/>'
        f'<clipPath id="c"><circle cx="250" cy="{cy}" r="{ri}"/></clipPath><g clip-path="url(#c)">'
        f'<rect x="40" y="40" width="420" height="440" fill="{W}"/>{stripes(56,150,194,330,6,R,K)}'
        f'<rect x="327" y="150" width="40" height="330" fill="{R}"/><rect x="250" y="250" width="210" height="40" fill="{R}"/>'
        f'<rect x="40" y="40" width="420" height="110" fill="{K}"/><rect x="40" y="146" width="420" height="5" fill="{GD}"/>'
        f'<rect x="247" y="150" width="6" height="330" fill="{K}"/></g>'
        f'<circle cx="250" cy="{cy}" r="{ri}" fill="none" stroke="{GD}" stroke-width="5"/>'
        + envelope("MANTUA", 137, 132, 368, 0.14, cy, ri, 12, W, "MFC"))

    # Speranza Efricia (Esperance de Tunis): round-bottomed shield of blood-and-gold pales, red chief with the name,
    # a red inescutcheon carrying the gold anchor of hope.  ACCEPTED 3 Dec 2026 (the user's pick of the round-2 version).
    R, GD, DR = "#9b0d14", "#f2b705", "#5c070b"
    sp = spanish(108, 56, 284, 396)
    ANC = (4.3, 4.3, 238.9, 316.2)
    B["SPE"] = wrap(
        f'<clipPath id="c"><path d="{sp}"/></clipPath>'
        f'<g clip-path="url(#c)">{stripes(108,56,284,396,7,R,GD)}<rect x="108" y="56" width="284" height="74" fill="{R}"/>'
        f'<rect x="108" y="128" width="284" height="6" fill="{GD}"/></g>'
        f'<path d="{heater(168,158,164,214)}" fill="{R}" stroke="{GD}" stroke-width="8"/>'
        + art("anchor", ANC, *fit(ANC, 250, 262, h=172), "a1")
        + T(250, 93, "SPERANZA", 38, GD, "SPE", 3) +
        f'<path d="{sp}" fill="none" stroke="{GD}" stroke-width="11"/>',
        f_duo("a1", DR, GD, 0.5))

    # SSC Palatina (Napoli): azure roundel, white ring, the Neapolitan horse in white where Napoli has its N.
    AZ, W, NV = "#12a0d7", "#ffffff", "#0b5c8a"
    NAP = (14, 22, 230, 290)
    B["PAL"] = wrap(
        f'<circle cx="250" cy="250" r="226" fill="{NV}"/><circle cx="250" cy="250" r="214" fill="{AZ}"/>'
        f'<circle cx="250" cy="250" r="158" fill="none" stroke="{W}" stroke-width="7"/>'
        + art("naples", NAP, *fit(NAP, 252, 252, h=262), "h1")
        + arc("a1", "S.S.C. PALATINA", 187, 42, W, "PAL", True, 5)
        + arc("a2", "TRINACRIA", 187, 32, W, "PAL", False, 9)
        + f'<path d="{star(63,250,11)}" fill="{W}"/><path d="{star(437,250,11)}" fill="{W}"/>',
        f_key("h1", W))

    # Taurasiana Calcio 1899 (Juventus): the old Juve oval, Turin's crown and bull above, name band, black and white pales.
    K, W, BL, GD = "#111111", "#ffffff", "#104fa4", "#e8c547"
    ov = "M250,96 A140,186 0 1 0 250.1,96 Z"
    CROWN = (8, 0.9, 63, 27)
    BULL = (12, 38, 56, 70)
    B["TAS"] = wrap(
        f'<clipPath id="c"><path d="{ov}"/></clipPath><g clip-path="url(#c)">'
        f'<rect x="100" y="90" width="300" height="400" fill="{W}"/>{stripes(110,276,280,210,9,K,W)}'
        f'<rect x="100" y="90" width="300" height="140" fill="{BL}"/>'
        + art("turin", BULL, *fit(BULL, 250, 164, h=122), "id") +
        f'<rect x="100" y="228" width="300" height="50" fill="{K}"/></g>'
        f'<path d="{ov}" fill="none" stroke="{K}" stroke-width="10"/>'
        + art("turin", CROWN, *fit(CROWN, 250, 74, w=150), "id")
        + T(250, 253, "TAURASIANA", 46, W, "TAS", 5)
        + T(250, 437, "1899", 22, GD, "TAS", 4, ' stroke="#111111" stroke-width="5" paint-order="stroke"'))

    # SC Brellino (BSK, today OFK Beograd): scalloped shield, S and C either side of Belgrade's white tower,
    # BRELLINO on a white bar, blue and white pales below.
    BL, W, NV = "#1d5fb4", "#ffffff", "#0a3474"
    sh = ("M112,78 Q181,104 250,72 Q319,104 388,78 L383,300 C378,372 312,420 250,450 "
          "C188,420 122,372 117,300 Z")
    TOWER = (86, 10, 40, 46)
    B["SCB"] = wrap(
        f'<clipPath id="c"><path d="{sh}"/></clipPath>'
        f'<path d="{sh}" fill="{BL}"/><g clip-path="url(#c)">'
        f'<rect x="100" y="214" width="300" height="58" fill="{W}"/>{stripes(100,272,300,200,7,W,BL)}</g>'
        + art("belgrade", TOWER, *fit(TOWER, 250, 148, h=112), "t1", clip="M86,10 H126 V56 H86 Z")
        + T(171, 150, "S", 64, W, "SCB") + T(329, 150, "C", 64, W, "SCB")
        + T(250, 243, "BRELLINO", 38, BL, "SCB", 3) +
        f'<path d="{sh}" fill="none" stroke="{W}" stroke-width="5"/>'
        f'<path d="{sh}" fill="none" stroke="{NV}" stroke-width="5" transform="translate(250 262) scale(1.035) translate(-250 -262)"/>',
        f_keylight("t1", W, 0.55, 0.75))

    # Concordia Zacrebba: Zagreb's own arms (castle, gate, star, crescent, hill) with the field in the club's green,
    # over a green scroll banner carrying the name.
    G, W, DG, DDG = "#0b6e4f", "#ffffff", "#085239", "#043322"
    ZG = (0, 0, 356, 426)
    B["CON"] = wrap(
        art("zagreb_green", ZG, *fit(ZG, 250, 200, h=330), "id")
        + banner("CONCORDIA", "CON", 34, W, G, DG, DDG, W, yt=330, sag=22, spacing=4, pid="cb"))

    # ======================================================== Selmira
    # Iskendergucu (Ankaragucu, whose crest splits ANKARA / GUCU): the Hittite sun disk in solid white on a red disc,
    # a white ring around it carrying ISKENDER over the top and GUCU along the bottom, in red.
    R, W, DR = "#c8102e", "#ffffff", "#7a0a1c"
    HIT = (9.8, 9.8, 597.7, 520.5)
    B["ISK"] = wrap(
        f'<circle cx="250" cy="250" r="226" fill="{R}"/><circle cx="250" cy="250" r="217" fill="{W}"/>'
        f'<circle cx="250" cy="250" r="160" fill="{R}"/><circle cx="250" cy="250" r="150" fill="none" stroke="{W}" stroke-width="3"/>'
        + art("hittite", HIT, *fit(HIT, 250, 248, w=236), "s1")
        + arc("a1", "İSKENDER", 189, 44, R, "ISK", True, 8)
        + arc("a2", "GÜCÜ", 189, 44, R, "ISK", False, 14)
        + f'<path d="{star(61,250,11)}" fill="{R}"/><path d="{star(439,250,11)}" fill="{R}"/>',
        f'<filter id="s1" color-interpolation-filters="sRGB"><feComponentTransfer in="SourceAlpha"><feFuncA type="linear" slope="4"/></feComponentTransfer>'
        f'<feMorphology operator="dilate" radius="0.7" result="a"/><feFlood flood-color="{W}"/><feComposite operator="in" in2="a"/></filter>')

    # Azmasirspor (Fenerbahce): white ring with the name, red line, yellow and navy halves, the green oak leaf.
    Y, NV, R, G, DG = "#ffed00", "#1b2a4a", "#d3122a", "#00843d", "#004d23"
    LEAF = (38.8, 36.9, 522, 692.4)
    B["AZM"] = wrap(
        f'<circle cx="250" cy="250" r="226" fill="#ffffff" stroke="{NV}" stroke-width="7"/>'
        f'<circle cx="250" cy="250" r="160" fill="{R}"/>'
        f'<clipPath id="c"><circle cx="250" cy="250" r="150"/></clipPath><g clip-path="url(#c)">'
        f'<rect x="100" y="100" width="150" height="300" fill="{Y}"/><rect x="250" y="100" width="150" height="300" fill="{NV}"/></g>'
        + art("oakleaf", LEAF, *fit(LEAF, 250, 268, h=236), "l1")
        + arc("a1", "AZMAŞİRSPOR", 193, 40, NV, "AZM", True, 6)
        + arc("a2", "KULÜBÜ", 193, 32, NV, "AZM", False, 8)
        + f'<path d="{star(57,250,10)}" fill="{NV}"/><path d="{star(443,250,10)}" fill="{NV}"/>',
        f_duo("l1", DG, G, 0.5))

    # Gazi Aintab (Gaziantepspor): battlemented shield with an inner battlement keyline, a red bar with the name,
    # red and black halves below carrying an Ottoman tughra in white, the seal a Gazi title came under.
    R, K, W = "#d2001f", "#111111", "#ffffff"
    def batt(x0, x1, y, m, notch, n=4):
        """Battlemented top edge from x0 to x1: n merlons of width m, notches `notch` deep."""
        gap = (x1 - x0 - n * m) / (n - 1)
        d = f"M{x0},{y}"
        x = x0
        for i in range(n):
            d += f" H{x+m:.1f}"
            if i < n - 1:
                d += f" V{y+notch} H{x+m+gap:.1f} V{y}"
            x += m + gap
        return d
    sh = batt(108, 392, 56, 46, 28) + " V300 C392,378 322,428 250,452 C178,428 108,378 108,300 Z"
    inner = batt(120, 380, 68, 38, 28) + " V300 C380,370 316,414 250,437 C184,414 120,370 120,300 Z"
    TUG = (0, 0, 428.9, 320.6)
    B["GZA"] = wrap(
        f'<clipPath id="c"><path d="{sh}"/></clipPath>'
        f'<path d="{sh}" fill="{K}"/><g clip-path="url(#c)">'
        f'<rect x="100" y="196" width="150" height="270" fill="{R}"/>'
        f'<rect x="90" y="136" width="320" height="60" fill="{R}"/></g>'
        f'<path d="{inner}" fill="none" stroke="{W}" stroke-width="3"/>'
        + art("tughra_ab", TUG, *fit(TUG, 250, 310, w=232), "w1")
        + T(250, 166, "GAZİ AİNTAB", 40, W, "GZA", 4) +
        f'<path d="{sh}" fill="none" stroke="{K}" stroke-width="8"/>',
        f_sil("w1", W, 0.6))

    # Karasarspor (Karsiyaka): red shield crossed by a white-edged green bend carrying the name, and Karsiyaka's own
    # crescent and star in white, drawn to the Turkish flag's proportions. Everything is placed by measurement: the
    # crescent and star are centred in the largest circle the upper red field holds, and the name is sized and
    # tracked to run the band's visible length inside the shield.
    G, R, W, DG = "#009639", "#e30a17", "#ffffff", "#005a22"
    sx0, sy0, sw_, sh_ = 108, 52, 284, 400
    sp = heater(sx0, sy0, sw_, sh_)
    ang, P0, half = -42, (250, 226), 48               # the shield's diagonal, top-right corner to the lower-left curve
    poly = heater_poly(sx0, sy0, sw_, sh_)
    inner = [(250 + (x - 250) * .95, 252 + (y - 252) * .95) for x, y in poly]
    d = (math.cos(math.radians(ang)), math.sin(math.radians(ang)))
    n = (d[1], -d[0])                                   # normal pointing to the upper-left field
    if (sx0 - P0[0]) * n[0] + (sy0 - P0[1]) * n[1] < 0:
        n = (-n[0], -n[1])
    # the band's usable length: where lines just outside the letters' tops and bottoms are inside the inner keyline
    spans = []
    for off in (-27, 27):                               # the letters' own height (cap about 44) plus a little air
        ts = [t for t in range(-420, 421) if inside(inner, (P0[0] + t * d[0] + off * n[0], P0[1] + t * d[1] + off * n[1]))]
        spans.append((ts[0], ts[-1]))
    t0, t1 = max(sp_[0] for sp_ in spans), min(sp_[1] for sp_ in spans)
    tc, length = (t0 + t1) / 2, (t1 - t0) - 2 * 14
    cxb, cyb = P0[0] + tc * d[0], P0[1] + tc * d[1]
    word = "KARAŞARSPOR"
    cap100, L100, R100 = textfit.metrics(css("KRS", 100), 0, word)
    w100 = (R100 + L100) or 600
    size = min(length / w100 * 100, 0.56 * 80 / (cap100 / 100 or 0.7))
    spacing = max(0, (length - w100 * size / 100) / (len(word) - 1))
    # the upper field's largest inscribed circle
    best = (0, 0, 0)
    for gx in range(110, 300, 3):
        for gy in range(54, 300, 3):
            if not inside(inner, (gx, gy)):
                continue
            sd = (gx - P0[0]) * n[0] + (gy - P0[1]) * n[1] - half
            r_ = min(sd, dist_poly(inner, (gx, gy)))
            if r_ > best[0]:
                best = (r_, gx, gy)
    rc, fx, fy = best
    Gs = 2 * rc * 0.86 / 0.708                          # the group is 0.708 Gs wide; fill 86% of the circle's width
    ox, oy = fx - 0.104 * Gs, fy                        # crescent centre, so the group's box is centred on the circle
    B["KRS"] = wrap(
        f'<mask id="cm"><circle cx="{ox:.1f}" cy="{oy:.1f}" r="{0.25*Gs:.1f}" fill="#fff"/><circle cx="{ox+0.0625*Gs:.1f}" cy="{oy:.1f}" r="{0.2*Gs:.1f}" fill="#000"/></mask>'
        f'<clipPath id="c"><path d="{sp}"/></clipPath>'
        f'<path d="{sp}" fill="{R}"/><g clip-path="url(#c)"><g transform="rotate({ang} {P0[0]} {P0[1]})">'
        f'<rect x="-200" y="{P0[1]-40}" width="920" height="80" fill="{G}"/>'
        f'<rect x="-200" y="{P0[1]-48}" width="920" height="8" fill="{W}"/><rect x="-200" y="{P0[1]+40}" width="920" height="8" fill="{W}"/></g></g>'
        f'<rect x="{ox-0.25*Gs:.1f}" y="{oy-0.25*Gs:.1f}" width="{0.5*Gs:.1f}" height="{0.5*Gs:.1f}" fill="{W}" mask="url(#cm)"/>'
        f'<path d="{star(ox + Gs/3, oy, 0.125*Gs, 5, 0.382, 180)}" fill="{W}"/>'
        + T(cxb, cyb, word, round(size, 1), W, "KRS", round(spacing, 2), rot=ang) +
        f'<path d="{sp}" fill="none" stroke="{DG}" stroke-width="10"/>'
        f'<path d="{sp}" fill="none" stroke="{W}" stroke-width="3" transform="translate(250 252) scale(.95) translate(-250 -252)"/>')

    # Yildiz Berytar (Nejmeh, "the star"): the faceted red star on its own, each point split light and dark.
    R, RL, RD, W, GD = "#c8102e", "#e0293f", "#9a0b22", "#ffffff", "#c9a227"
    cx, cy, ro, ri = 250, 262, 236, 236 * 0.4
    facets = []
    for i in range(5):
        a = math.radians(-90 + i * 72)
        tip = (cx + ro * math.cos(a), cy + ro * math.sin(a))
        lv = (cx + ri * math.cos(a - math.radians(36)), cy + ri * math.sin(a - math.radians(36)))
        rv = (cx + ri * math.cos(a + math.radians(36)), cy + ri * math.sin(a + math.radians(36)))
        facets.append(f'<path d="M{cx},{cy} L{lv[0]:.1f},{lv[1]:.1f} L{tip[0]:.1f},{tip[1]:.1f} Z" fill="{RL}"/>')
        facets.append(f'<path d="M{cx},{cy} L{tip[0]:.1f},{tip[1]:.1f} L{rv[0]:.1f},{rv[1]:.1f} Z" fill="{RD}"/>')
    B["YBR"] = wrap("".join(facets))

    # ======================================================== East Astriya
    # Aetos Aspadanas (Besiktas, the Black Eagles): square-shouldered shield, black chief with the name,
    # per pale black and white with the eagle counterchanged.  ACCEPTED 3 Dec 2026.
    K, W = "#111111", "#ffffff"
    sp = ecu(110, 56, 280, 396)
    EAG = (4.5, 4.0, 247.3, 292.0)
    ex = fit(EAG, 250, 280, h=262)
    B["AET"] = wrap(
        f'<clipPath id="c"><path d="{sp}"/></clipPath><clipPath id="L"><rect x="100" y="130" width="150" height="340"/></clipPath>'
        f'<clipPath id="R"><rect x="250" y="130" width="150" height="340"/></clipPath>'
        f'<g clip-path="url(#c)"><rect x="100" y="40" width="150" height="430" fill="{K}"/><rect x="250" y="40" width="150" height="430" fill="{W}"/>'
        f'<rect x="100" y="40" width="300" height="92" fill="{K}"/><rect x="100" y="128" width="300" height="5" fill="{W}"/></g>'
        f'<g clip-path="url(#L)">' + art("eagle", EAG, *ex, "e1") + '</g>'
        f'<g clip-path="url(#R)">' + art("eagle", EAG, *ex, "e2") + '</g>'
        + T(250, 92, "AETÓS", 44, W, "AET", 10) +
        f'<path d="{sp}" fill="none" stroke="{K}" stroke-width="11"/>',
        f_duo("e1", K, W) + f_duo("e2", W, K))

    # Leontikos Melkartas (Levski Sofia, "lion-like"): Levski's square in blue with a white keyline, the Bulgarian lion
    # large in white, the name above, and Levski's yellow and red at the foot.
    BL, W, NV, Y, RD = "#0047ab", "#ffffff", "#002a66", "#f2c230", "#d1202f"
    LION = (322, 266, 200, 224)
    LCLIP = "M322,276 H524 V450 L512,450 L478,500 H382 L322,466 Z"
    B["LEO"] = wrap(
        f'<rect x="78" y="62" width="344" height="376" rx="26" fill="{BL}"/>'
        f'<rect x="92" y="76" width="316" height="348" rx="16" fill="none" stroke="{W}" stroke-width="3"/>'
        f'<clipPath id="c"><rect x="92" y="76" width="316" height="348" rx="16"/></clipPath>'
        f'<g clip-path="url(#c)"><rect x="80" y="388" width="340" height="18" fill="{Y}"/><rect x="80" y="406" width="340" height="20" fill="{RD}"/></g>'
        + art("bglion", LION, *fit(LION, 250, 254, h=228), "k1", clip=LCLIP)
        + T(250, 116, "LEONTIKÓS", 32, W, "LEO", 5) +
        f'<rect x="78" y="62" width="344" height="376" rx="26" fill="none" stroke="{NV}" stroke-width="8"/>',
        f_keylight("k1", W))

    # Galini Odessou (Cherno More Varna): round-shouldered shield of teal and white pales, a medallion ringed
    # with the name, the halcyon (kingfisher) where the real one has its ball.
    T_, W, DT = "#0e7c86", "#ffffff", "#064a50"
    sh = "M118,60 H382 Q394,60 394,74 V292 C394,372 326,424 250,452 C174,424 106,372 106,292 V74 Q106,60 118,60 Z"
    KF = (0, 0, 431, 442)
    B["ODE"] = wrap(
        f'<clipPath id="c"><path d="{sh}"/></clipPath>'
        f'<path d="{sh}" fill="{W}"/><g clip-path="url(#c)">{stripes(106,60,288,400,7,T_,W)}</g>'
        f'<circle cx="250" cy="236" r="122" fill="{DT}"/><circle cx="250" cy="236" r="86" fill="{W}"/>'
        + art("kingfisher", KF, *fit(KF, 252, 238, h=118), "q1")
        + arc("a1", "GALÍNI", 104, 24, W, "ODE", True, 6, cy=236)
        + arc("a2", "ODESSOÚ", 104, 24, W, "ODE", False, 6, cy=236)
        + f'<circle cx="146" cy="236" r="4" fill="{W}"/><circle cx="354" cy="236" r="4" fill="{W}"/>'
        + f'<path d="{sh}" fill="none" stroke="{DT}" stroke-width="10"/>',
        f_sil("q1", T_))
    return B


B = build()
for _ in range(3):           # measure the labels each pass met for the first time, then lay out again
    if not textfit.flush():
        break
    B = build()
ONLY = os.environ.get("ONLY")
for k, s in B.items():
    if ONLY and k not in ONLY.split(","):
        continue
    with open(os.path.join(OUT, k + ".svg"), "w") as f:
        f.write(s)
print(" ".join(B))
