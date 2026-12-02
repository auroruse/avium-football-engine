"""Badges for the 15 new Arvernois / Askurian clubs. 500x500, transparent, white sticker edge.

Every club gets its own container (taken from the real crest's shape) and its own typeface.
"""
import base64, math, os

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "src")
OUT = os.path.join(HERE, "svg")
os.makedirs(OUT, exist_ok=True)

# one face per club
F = {
    "SOL": ("'Optima'", 900, "normal"),
    "VBP": ("'Bodoni 72'", 700, "italic"),
    "MLC": ("'Rockwell'", 700, "normal"),
    "UBR": ("'Copperplate'", 700, "normal"),
    "LUC": ("'Futura'", 700, "normal"),
    "LUC2": ("'Futura'", 500, "normal"),
    "SNA": ("'Didot'", 700, "normal"),
    "RSL": ("'Gill Sans'", 900, "normal"),
    "SUG": ("'Phosphate'", 400, "normal"),
    "AND": ("'Baskerville'", 700, "normal"),
    "ROS": ("'Avenir Next'", 800, "normal"),
    "GAZ": ("'Charter'", 900, "normal"),
    "STB": ("'Cochin'", 700, "normal"),
}


def font(key):
    fam, w, st = F[key]
    return f'font-family="{fam}" font-weight="{w}" font-style="{st}"'


def b64(name):
    with open(os.path.join(SRC, name + ".svg"), "rb") as f:
        return "data:image/svg+xml;base64," + base64.b64encode(f.read()).decode()


def hexrgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def f_sil(fid, col):
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB"><feFlood flood-color="{col}"/>'
            f'<feComposite operator="in" in2="SourceAlpha"/></filter>')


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


SIZES = {"lion": (659.21875, 675), "eagle": (1905, 2048), "stork": (177.36182, 339.1272),
         "tower": (204.49777, 292.54019), "bizkaia": (848.31927, 742.13806), "castle_sky": (500.0004, 599.00006), "nantes_flat": (600, 660), "popinjay": (292.5, 274.5), "geneve_v": (406.539, 492.824), "antwerp": (501.07015, 406.01724), "liege_flat": (600, 660), "grenoble_g": (600, 660)}


_n = [0]
def art(src, crop, x, y, w, h, filt, clip=None):
    """Place a crop (vx,vy,vw,vh) of a source svg into box x,y,w,h; clip is a path in source coordinates."""
    vx, vy, vw, vh = crop
    sw, sh = SIZES[src]
    _n[0] += 1
    cp = f'<clipPath id="ac{_n[0]}"><path d="{clip}"/></clipPath>' if clip else ""
    ca = f' clip-path="url(#ac{_n[0]})"' if clip else ""
    fa = f' filter="url(#{filt})"' if filt != "id" else ""
    return (f'<g{fa}><svg x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" viewBox="{vx} {vy} {vw} {vh}" '
            f'preserveAspectRatio="xMidYMid meet">{cp}<image href="{b64(src)}" width="{sw}" height="{sh}"{ca}/></svg></g>')


# ---------------------------------------------------------------- containers
def heater(x, y, w, h):
    return (f"M{x},{y} H{x+w} V{y+h*0.5} C{x+w},{y+h*0.78} {x+w*0.72},{y+h*0.92} {x+w/2},{y+h} "
            f"C{x+w*0.28},{y+h*0.92} {x},{y+h*0.78} {x},{y+h*0.5} Z")


def spanish(x, y, w, h):
    r = w / 2
    return f"M{x},{y} H{x+w} V{y+h-r} A{r},{r} 0 0 1 {x},{y+h-r} Z"


def arched(x, y, w, h):
    return (f"M{x},{y+38} C{x+w*0.25},{y-12} {x+w*0.75},{y-12} {x+w},{y+38} V{y+h*0.56} "
            f"C{x+w},{y+h*0.8} {x+w*0.7},{y+h*0.93} {x+w/2},{y+h} C{x+w*0.3},{y+h*0.93} {x},{y+h*0.8} {x},{y+h*0.56} Z")


def vpoint(x, y, w, h):
    return f"M{x},{y} H{x+w} V{y+h*0.62} L{x+w/2},{y+h} L{x},{y+h*0.62} Z"


def chamfer(x, y, w, h, c):
    return f"M{x+c},{y} H{x+w-c} L{x+w},{y+c} V{y+h*0.7} L{x+w/2},{y+h} L{x},{y+h*0.7} V{y+c} Z"


def spade(x, y, w, h):
    return (f"M{x-10},{y} C{x+w*0.3},{y+24} {x+w*0.7},{y+24} {x+w+10},{y} "
            f"C{x+w-8},{y+h*0.3} {x+w+4},{y+h*0.62} {x+w/2},{y+h} "
            f"C{x-4},{y+h*0.62} {x+8},{y+h*0.3} {x-10},{y} Z")


def gonfalon(x, y, w, h):
    return (f"M{x},{y} H{x+w} V{y+h} L{x+w*0.75},{y+h*0.87} L{x+w/2},{y+h} "
            f"L{x+w*0.25},{y+h*0.87} L{x},{y+h} Z")


def hexagon(cx, cy, r):
    pts = [(cx + r * math.cos(math.radians(a)), cy + r * math.sin(math.radians(a))) for a in range(-90, 270, 60)]
    return "M" + " L".join(f"{px:.1f},{py:.1f}" for px, py in pts) + " Z"


# ---------------------------------------------------------------- type
def text(x, y, s, size, col, fkey, spacing=0):
    # letter-spacing is also added after the last glyph; shift right by half of it to stay centred
    return (f'<text x="{x + spacing/2:.1f}" y="{y}" text-anchor="middle" {font(fkey)} font-size="{size}" '
            f'fill="{col}" letter-spacing="{spacing}">{s}</text>')


def arc_text(pid, s, rc, size, col, fkey, top=True, spacing=2, cx=250, cy=250):
    """Text centred on the ring's middle radius rc, top arc reading clockwise, bottom arc reading left to right."""
    sweep = 1 if top else 0
    d = f"M{cx-rc},{cy} A{rc},{rc} 0 0 {sweep} {cx+rc},{cy}"
    off = math.pi * rc / 2 + spacing / 2
    return (f'<path id="{pid}" d="{d}" fill="none"/><text {font(fkey)} font-size="{size}" fill="{col}" '
            f'letter-spacing="{spacing}" text-anchor="middle" dominant-baseline="central">'
            f'<textPath href="#{pid}" startOffset="{off:.1f}">{s}</textPath></text>')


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


def crown(cx, by, w, col, line):
    h = w * 0.55
    x0 = cx - w / 2
    pts = [(0, 1), (0, .25), (.2, .62), (.35, .1), (.5, .5), (.65, .1), (.8, .62), (1, .25), (1, 1)]
    d = "M" + " L".join(f"{x0 + px*w:.1f},{by - h + py*h:.1f}" for px, py in pts) + " Z"
    balls = "".join(f'<circle cx="{x0 + px*w:.1f}" cy="{by - h + py*h - 7:.1f}" r="7" fill="{col}" stroke="{line}" stroke-width="3"/>'
                    for px, py in pts[1:-1] if py < .3)
    return (f'<path d="{d}" fill="{col}" stroke="{line}" stroke-width="4" stroke-linejoin="round"/>'
            f'<rect x="{x0-4}" y="{by-2}" width="{w+8}" height="{w*0.12}" rx="4" fill="{col}" stroke="{line}" stroke-width="4"/>' + balls)


def castle(cx, by, w, col, door):
    h = w * 0.78
    x0 = cx - w / 2
    p = []
    def tower(tx, tw, th):
        p.append(f'<rect x="{tx:.1f}" y="{by-th:.1f}" width="{tw:.1f}" height="{th:.1f}" fill="{col}"/>')
        m = tw / 5
        for i in (0, 2, 4):
            p.append(f'<rect x="{tx + i*m:.1f}" y="{by-th-m*1.1:.1f}" width="{m:.1f}" height="{m*1.15:.1f}" fill="{col}"/>')
    tower(x0, w * .27, h * .78)
    tower(x0 + w * .73, w * .27, h * .78)
    p.append(f'<rect x="{x0 + w*.2:.1f}" y="{by - h*.55:.1f}" width="{w*.6:.1f}" height="{h*.55:.1f}" fill="{col}"/>')
    tower(cx - w * .16, w * .32, h)
    dw = w * .2
    p.append(f'<path d="M{cx-dw/2:.1f},{by} V{by-h*.24:.1f} A{dw/2:.1f},{dw/2:.1f} 0 0 1 {cx+dw/2:.1f},{by-h*.24:.1f} V{by} Z" fill="{door}"/>')
    for tx in (x0 + w * .135, x0 + w * .865, cx):
        yy = by - h * (.62 if tx != cx else .8)
        p.append(f'<rect x="{tx-w*.025:.1f}" y="{yy:.1f}" width="{w*.05:.1f}" height="{h*.1:.1f}" rx="{w*.025:.1f}" fill="{door}"/>')
    return "".join(p)


def ermine(cx, cy, s, col):
    return (f'<g fill="{col}"><circle cx="{cx}" cy="{cy - s*.55}" r="{s*.16}"/><circle cx="{cx - s*.3}" cy="{cy - s*.3}" r="{s*.16}"/>'
            f'<circle cx="{cx + s*.3}" cy="{cy - s*.3}" r="{s*.16}"/>'
            f'<path d="M{cx},{cy - s*.25} C{cx - s*.1},{cy + s*.2} {cx - s*.35},{cy + s*.45} {cx - s*.4},{cy + s*.7} '
            f'L{cx},{cy + s*.5} L{cx + s*.4},{cy + s*.7} C{cx + s*.35},{cy + s*.45} {cx + s*.1},{cy + s*.2} {cx},{cy - s*.25} Z"/></g>')


def rose(cx, cy, r, petal, heart, barb):
    p = []
    for i in range(5):
        a = math.radians(-90 + i * 72)
        p.append(f'<circle cx="{cx + r*.52*math.cos(a):.1f}" cy="{cy + r*.52*math.sin(a):.1f}" r="{r*.5:.1f}" fill="{petal}"/>')
        b = math.radians(-54 + i * 72)
        p.append(f'<path d="M{cx + r*.78*math.cos(b):.1f},{cy + r*.78*math.sin(b):.1f} L{cx + r*1.12*math.cos(b):.1f},{cy + r*1.12*math.sin(b):.1f}" '
                 f'stroke="{barb}" stroke-width="{r*.16:.1f}" stroke-linecap="round"/>')
    p.append(f'<circle cx="{cx}" cy="{cy}" r="{r*.3:.1f}" fill="{heart}"/>')
    return "".join(p)


def oak(cx, top, col, trunk):
    leaves = "".join(f'<circle cx="{cx+dx}" cy="{top+dy}" r="{r}" fill="{col}"/>'
                     for dx, dy, r in ((0, 40, 40), (-33, 70, 32), (33, 70, 32), (-25, 25, 26), (25, 25, 26), (0, 90, 30)))
    return (f'<rect x="{cx-7}" y="{top+90}" width="14" height="80" fill="{trunk}"/>'
            f'<path d="M{cx},{top+152} L{cx-25},{top+172} M{cx},{top+152} L{cx+25},{top+172}" stroke="{trunk}" stroke-width="8" stroke-linecap="round"/>'
            + leaves)


# Riselde's dogue: mastiff head in profile facing right, collar in the club red.
DOG = (
    '<path d="M110,640 L150,420 C140,350 140,280 168,232 C188,196 222,170 262,166 C290,164 306,172 316,190 '
    'C336,190 362,192 382,198 C396,202 402,214 400,228 L398,256 C400,284 392,306 370,314 '
    'C360,330 344,334 328,330 C316,328 306,322 298,316 C300,350 316,390 340,420 L420,640 Z" fill="{W}"/>'
    '<path d="M212,186 C232,170 258,170 270,184 C262,204 248,226 226,236 C214,222 208,204 212,186 Z" fill="{NV}"/>'
    '<path d="M296,198 C304,192 316,193 320,200 C312,205 302,205 296,198 Z" fill="{NV}"/>'
    '<path d="M290,186 C302,180 318,182 326,190" fill="none" stroke="{NV}" stroke-width="5" stroke-linecap="round"/>'
    '<ellipse cx="388" cy="214" rx="14" ry="11" fill="{NV}"/>'
    '<path d="M398,252 C384,258 366,268 350,290" fill="none" stroke="{NV}" stroke-width="6" stroke-linecap="round"/>'
    '<path d="M322,204 C326,216 328,228 326,242" fill="none" stroke="{NV}" stroke-width="5" stroke-linecap="round"/>'
    '<path d="M338,206 C342,214 344,222 343,232" fill="none" stroke="{NV}" stroke-width="4" stroke-linecap="round"/>'
    '<path d="M150,348 C200,360 262,362 306,352 L312,378 C264,390 198,388 144,374 Z" fill="{R}"/>'
    '<circle cx="186" cy="368" r="5" fill="{W}"/><circle cx="226" cy="372" r="5" fill="{W}"/><circle cx="266" cy="371" r="5" fill="{W}"/>'
)


def wrap(body, defs=""):
    return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="500" height="500" viewBox="0 0 500 500">'
            '<defs><filter id="edge" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">'
            '<feGaussianBlur in="SourceAlpha" stdDeviation="6"/><feComponentTransfer result="d"><feFuncA type="linear" slope="20" intercept="-0.84"/></feComponentTransfer><feFlood flood-color="#ffffff"/>'
            '<feComposite operator="in" in2="d" result="w"/><feMerge><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
            f'{defs}</defs><g filter="url(#edge)">{body}</g></svg>')


B = {}

# ======================================================== Askurias
# Sporting Olisibonense (Sporting CP): heater, gold header with the name, hoops, lion on a green inner shield.
G, W, GD = "#00563f", "#ffffff", "#d4a72c"
sp = heater(110, 80, 280, 370)
B["SOL"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<g clip-path="url(#c)">{stripes(110,140,280,310,7,G,W,False)}<rect x="110" y="80" width="280" height="62" fill="{GD}"/></g>'
    + text(250, 126, "SPORTING", 38, G, "SOL", 5) +
    f'<path d="{heater(172,168,156,190)}" fill="{G}" stroke="{GD}" stroke-width="7"/>'
    + art("lion", (25, 40, 230, 290), 184, 180, 132, 160, "s1") +
    f'<path d="{sp}" fill="none" stroke="{GD}" stroke-width="10"/>',
    f_sil("s1", W))

# Virenia Balompie (Betis): Spanish round-bottomed shield, stripes, white bend with VB, star above.
G, W = "#00954c", "#ffffff"
sp = spanish(110, 78, 280, 360)
B["VBP"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<g clip-path="url(#c)">{stripes(110,78,280,360,9,G,W)}'
    f'<g transform="rotate(-36 250 258)"><rect x="40" y="216" width="420" height="84" fill="{W}" stroke="{G}" stroke-width="8"/>'
    + text(250, 282, "VB", 76, G, "VBP", 6) + '</g></g>'
    f'<path d="{sp}" fill="none" stroke="{G}" stroke-width="14"/>'
    f'<path d="{star(250,50,28)}" fill="{G}"/>')

# CD Malacitano (Malaga): arched-top shield, real triple-towered castle on white, navy fess, sky/white pales.
SK, NV, W = "#6cace4", "#0f2341", "#ffffff"
sp = arched(105, 60, 290, 385)
B["MLC"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<g clip-path="url(#c)"><rect x="105" y="40" width="290" height="420" fill="{W}"/>{stripes(105,268,290,190,7,SK,W)}'
    f'<rect x="105" y="254" width="290" height="16" fill="{NV}"/></g>'
    + art("castle_sky", (70, 25, 355, 430), 165, 66, 170, 182, "id") +
    f'<path d="{sp}" fill="none" stroke="{NV}" stroke-width="13"/>')

# Union Brigantina (Deportivo): crowned roundel, blue bend, the tower in gold.
BL, W, GD = "#1d5dae", "#ffffff", "#e3b23c"
B["UBR"] = wrap(
    f'<circle cx="250" cy="278" r="198" fill="{BL}"/><circle cx="250" cy="278" r="140" fill="{W}"/>'
    f'<clipPath id="c"><circle cx="250" cy="278" r="140"/></clipPath>'
    f'<g clip-path="url(#c)"><rect x="40" y="248" width="420" height="60" fill="{BL}" transform="rotate(38 250 278)"/></g>'
    + art("tower", (0, 0, 204.5, 292.5), 197, 198, 108, 160, "t1") +
    f'<circle cx="250" cy="278" r="140" fill="none" stroke="{GD}" stroke-width="6"/>'
    + arc_text("a1", "UNIÓN", 169, 36, W, "UBR", True, 8, cy=278)
    + arc_text("a2", "BRIGANTINA", 169, 36, W, "UBR", False, 5, cy=278)
    + f'<circle cx="81" cy="278" r="7" fill="{GD}"/><circle cx="419" cy="278" r="7" fill="{GD}"/>'
    + crown(250, 76, 100, GD, "#7a5a12"),
    f_duo("t1", "#0d2f60", GD, 0.62))

# Athletic Becedo (Athletic Club): straight-pointed shield, red/white pales, the oak. No lettering, like the original.
R, W, K, GR = "#e30613", "#ffffff", "#111111", "#1f7a3a"
sp = vpoint(105, 55, 290, 390)
B["ATB"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<g clip-path="url(#c)"><rect x="105" y="55" width="290" height="390" fill="{W}"/>{stripes(105,55,145,390,5,R,W)}'
    f'<rect x="246" y="55" width="8" height="390" fill="{K}"/></g>'
    + '<clipPath id="tr"><circle cx="322" cy="155" r="64"/><rect x="311.5" y="200" width="20" height="100"/></clipPath><g clip-path="url(#tr)">'
    + art("bizkaia", (322, 150, 206, 300), 256, 84, 134, 214, "kw") + '</g>' +
    f'<path d="{sp}" fill="none" stroke="{K}" stroke-width="13" stroke-linejoin="round"/>',
    '<filter id="kw" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="1 0 0 0 0 0 1 0 0 0 0 0 1 0 0 -4 2 -1 3 -0.3"/></filter>')

# Lucentino CF (Hercules; Lucentum, "city of light"): double-ringed roundel, sun over stripes.
NV, GD, W, BL = "#1a3d8f", "#f0b400", "#ffffff", "#1a3d8f"
rays = "".join(
    f'<path d="M250,262 L{250 + 150*math.cos(math.radians(a-4)):.1f},{262 + 150*math.sin(math.radians(a-4)):.1f} '
    f'L{250 + 150*math.cos(math.radians(a+4)):.1f},{262 + 150*math.sin(math.radians(a+4)):.1f} Z" fill="{GD}"/>'
    for a in range(180, 361, 15))
B["LUC"] = wrap(
    f'<circle cx="250" cy="250" r="226" fill="{NV}"/><circle cx="250" cy="250" r="216" fill="none" stroke="{GD}" stroke-width="3"/>'
    f'<circle cx="250" cy="250" r="158" fill="{W}"/>'
    f'<clipPath id="c"><circle cx="250" cy="250" r="158"/></clipPath>'
    f'<g clip-path="url(#c)">{rays}<circle cx="250" cy="262" r="60" fill="{GD}"/>{stripes(90,262,320,170,9,BL,W)}</g>'
    f'<circle cx="250" cy="250" r="158" fill="none" stroke="{GD}" stroke-width="6"/>'
    + arc_text("a1", "LUCENTINO", 187, 44, W, "LUC", True, 7)
    + arc_text("a2", "CLUB DE FÚTBOL", 187, 28, GD, "LUC2", False, 5)
    + f'<path d="{star(63,250,11)}" fill="{GD}"/><path d="{star(437,250,11)}" fill="{GD}"/>')

# ======================================================== Arverne
# Stade Namnetais (FC Nantes, the Canaris): heater, real ermine chief from the Nantes arms, a canary on green.
Y, G, DG = "#fcd700", "#007a33", "#0b3d1c"
sp = heater(100, 58, 300, 392)
B["SNA"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<path d="{sp}" fill="{G}"/><g clip-path="url(#c)">'
    + art("nantes_flat", (0, 6, 600, 178), 100, 58, 300, 89, "id") +
    f'<rect x="100" y="146" width="300" height="4" fill="#111"/></g>'
    + art("popinjay", (0, 0, 292.5, 274.5), 142, 186, 214, 201, "py") +
    f'<path d="{sp}" fill="none" stroke="{Y}" stroke-width="11"/>',
    f_duo("py", DG, Y, 0.5))

# Red Star Lutece: heavy green ring, the red star.
G, R, W = "#00703c", "#e2231a", "#ffffff"
B["RSL"] = wrap(
    f'<circle cx="250" cy="250" r="226" fill="{G}"/><circle cx="250" cy="250" r="154" fill="{W}"/>'
    f'<path d="{star(250,262,146,inner=0.4)}" fill="{R}" stroke="{G}" stroke-width="9" stroke-linejoin="round"/>'
    + arc_text("a1", "RED STAR", 190, 50, W, "RSL", True, 8)
    + arc_text("a2", "LUTÈCE", 190, 50, W, "RSL", False, 10)
    + f'<circle cx="60" cy="250" r="8" fill="{W}"/><circle cx="440" cy="250" r="8" fill="{W}"/>')

# Sportive Uranie Geneveau (Urania Geneve Sport / Servette): the Geneva arms with the red made violet, under a gold sun.
GD = "#e8b923"
sun = "".join(
    f'<path d="M250,96 L{250 + 62*math.cos(math.radians(a-5)):.1f},{96 + 62*math.sin(math.radians(a-5)):.1f} '
    f'L{250 + 62*math.cos(math.radians(a+5)):.1f},{96 + 62*math.sin(math.radians(a+5)):.1f} Z" fill="{GD}"/>'
    for a in range(0, 360, 20))
B["SUG"] = wrap(
    sun + f'<circle cx="250" cy="96" r="34" fill="{GD}" stroke="#7a5a12" stroke-width="4"/>'
    f'<path d="{star(250,96,22,8,0.45,-90)}" fill="#5b2c8f"/>'
    + art("geneve_v", (0, 0, 406.539, 492.824), 126, 150, 248, 300, "id"))

# Andovere FC (Royal Antwerp): the Antwerp crown and shield, castle with the two hands.
SHC = "M180,133 H323 V280 Q323,290 300,290 H265 L251.5,298 L238,290 H203 Q180,290 180,280 Z"
B["AND"] = wrap(
    art("antwerp", (178, 36, 147, 50), 140, 70, 220, 75, "id")
    + art("antwerp", (178, 131, 147, 169), 140, 142, 220, 253, "id", clip=SHC))

# Riselde OSC (LOSC): chamfered shield, red band with the name, the dogue on navy.
R, NV, W = "#e4002b", "#1c2659", "#ffffff"
sp = chamfer(105, 58, 290, 390, 38)
B["ROS"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<path d="{sp}" fill="{NV}"/><g clip-path="url(#c)"><rect x="105" y="58" width="290" height="68" fill="{R}"/>'
    '<g transform="translate(250 142) scale(.92) translate(-271 -166)">' + DOG.format(W=W, NV=NV, R=R) + '</g></g>'
    + f'<g transform="translate(250 111) scale(1.55 1)">' + text(0, 0, "ROSC", 52, W, "ROS", 9) + '</g>' +
    f'<path d="{sp}" fill="none" stroke="{R}" stroke-width="11" stroke-linejoin="round"/>')

# Sportunion Passance (RC Strasbourg): flared spade shield, white bend, the stork.
BL, W, NV = "#0055a4", "#ffffff", "#0b2a55"
sp = spade(120, 62, 260, 390)
B["SUP"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<path d="{sp}" fill="{BL}"/><g clip-path="url(#c)"><rect x="20" y="228" width="460" height="58" fill="{W}" transform="rotate(42 250 257)"/></g>'
    + art("stork", (0, 0, 177.4, 339.1), 160, 92, 180, 312, "k1") +
    f'<path d="{sp}" fill="none" stroke="{NV}" stroke-width="12" stroke-linejoin="round"/>',
    f_duo("k1", NV, W, 0.55))

# Gallia Azurea (OGC Nice): heater, eagle chief, GALLIA bar, red/black pales.
K, R, W = "#141414", "#d0102c", "#ffffff"
sp = heater(100, 55, 300, 390)
B["GAZ"] = wrap(
    f'<clipPath id="c"><path d="{sp}"/></clipPath>'
    f'<g clip-path="url(#c)"><rect x="100" y="55" width="300" height="390" fill="{W}"/>{stripes(100,262,300,190,7,R,K)}'
    f'<rect x="100" y="214" width="300" height="50" fill="{K}"/></g>'
    + art("eagle", (0, 0, 1905, 2048), 175, 64, 150, 146, "e1")
    + text(250, 251, "GALLIA", 34, W, "GAZ", 9) +
    f'<path d="{sp}" fill="none" stroke="{K}" stroke-width="13"/>',
    f_sil("e1", K))

# Standard Eburonne (Standard Liege): red gonfalon on a gold bar, the real Liege perron. No lettering.
R, GD = "#e90909", "#d9a530"
sp = gonfalon(140, 62, 220, 400)
PER = "M222,20 H370 V445 H480 V560 H120 V445 H222 Z"
B["STB"] = wrap(
    f'<path d="{sp}" fill="{R}"/>'
    f'<rect x="118" y="50" width="264" height="16" rx="8" fill="{GD}"/><circle cx="118" cy="58" r="13" fill="{GD}"/><circle cx="382" cy="58" r="13" fill="{GD}"/>'
    + art("liege_flat", (120, 20, 360, 540), 150, 78, 200, 300, "id", clip=PER) +
    f'<path d="{sp}" fill="none" stroke="{GD}" stroke-width="8" stroke-linejoin="round"/>')

# FC Brogesnois (Grenoble): the real Grenoble arms, three roses, in garnet and gold with a garnet border.
GSH = "m300 658.5s298.50001-112.32031 298.50001-397.77183c0-285.451524 0-258.5516935 0-258.5516935h-597.00001v258.5516935c0 285.45152 298.5 397.77183 298.5 397.77183z"
s_ = 0.62
B["FBR"] = wrap(
    art("grenoble_g", (0, 0, 600, 660), 250 - 300*s_, 250 - 330*s_, 600*s_, 660*s_, "id")
    + f'<path d="{GSH}" transform="translate({250 - 300*s_} {250 - 330*s_}) scale({s_})" fill="none" stroke="#8c1d40" stroke-width="30"/>')


for k, s in B.items():
    with open(os.path.join(OUT, k + ".svg"), "w") as f:
        f.write(s)
print(" ".join(B))
