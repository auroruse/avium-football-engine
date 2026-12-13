"""Badges reworked from the real parallel clubs' own vector crests (crests/<CODE>.svg): their drawing, borders and
proportions are kept, and what the crest says and carries is changed for the Avium club. Labels are centred by
measured ink (textfit.py); element indices come from bbox.py (shapes in document order).
Render: python3 rework.py && ./render.sh"""
import base64, math, os, re
import textfit

HERE = os.path.dirname(os.path.abspath(__file__))
CR, SRC, OUT = (os.path.join(HERE, d) for d in ("crests", "src", "svg"))
SHAPE = re.compile(r'<(path|circle|ellipse|rect|polygon|polyline)\b[^>]*?/>|<(path|circle|ellipse|rect|polygon|polyline)\b[^>]*?>\s*</\2>', re.S)
ART = {"owl2": (1405, 2048), "eagle": (257, 300), "bglion": (842.53, 794.66), "belgrade": (212.139, 247.854), "kingfisher": (431.06134, 442.03564)}


def load(code, drop=()):
    """The crest's markup with the shapes at the given document-order indices removed."""
    s = open(os.path.join(CR, code + ".svg")).read()
    s = re.sub(r'<\?xml[^>]*\?>|<!DOCTYPE[^>]*>|<metadata.*?</metadata>', '', s, flags=re.S)
    ms = list(SHAPE.finditer(s))
    s = clean(s, ms, drop)
    return s


def clean(s, ms, drop):
    for i in sorted(drop, reverse=True):
        m = ms[i]
        s = s[:m.start()] + s[m.end():]
    # inline the crest safely: drop editor-only elements and namespaced attributes (sodipodi:, inkscape:, ...)
    s = re.sub(r'<sodipodi:namedview\b.*?(/>|</sodipodi:namedview>)', '', s, flags=re.S)
    s = re.sub(r'\s(?!xlink:)[a-z]+:[a-zA-Z-]+="[^"]*"', '', s)
    return s


def fill_of(code, i):
    s = open(os.path.join(CR, code + ".svg")).read()
    t = list(SHAPE.finditer(s))[i].group(0)
    m = re.search(r'fill(?::|=")\s*(#[0-9a-fA-F]{3,6})', t)
    return m.group(1) if m else "#000000"


def b64(name):
    return "data:image/svg+xml;base64," + base64.b64encode(open(os.path.join(SRC, name + ".svg"), "rb").read()).decode()


def art(src, crop, cx, cy, h, filt=None, clip=None):
    vx, vy, vw, vh = crop
    w = h * vw / vh
    sw, sh = ART[src]
    cp = f'<clipPath id="cl{src}"><path d="{clip}"/></clipPath>' if clip else ""
    ca = f' clip-path="url(#cl{src})"' if clip else ""
    fa = f' filter="url(#{filt})"' if filt else ""
    return (f'<g{fa}><svg x="{cx-w/2:.2f}" y="{cy-h/2:.2f}" width="{w:.2f}" height="{h:.2f}" viewBox="{vx} {vy} {vw} {vh}" '
            f'preserveAspectRatio="xMidYMid meet">{cp}<image href="{b64(src)}" width="{sw}" height="{sh}"{ca}/></svg></g>')


def hexrgb(h):
    h = h.lstrip("#")
    return [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]


def f_duo(fid, line, fill, cut=0.5):
    l, f = hexrgb(line), hexrgb(fill)
    k = int(round(cut * 20))
    tab = lambda i: " ".join([f"{l[i]:.3f}"] * k + [f"{f[i]:.3f}"] * (20 - k))
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB">'
            '<feColorMatrix type="matrix" values="0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0.3 0.59 0.11 0 0 0 0 0 1 0"/>'
            f'<feComponentTransfer><feFuncR type="discrete" tableValues="{tab(0)}"/><feFuncG type="discrete" tableValues="{tab(1)}"/>'
            f'<feFuncB type="discrete" tableValues="{tab(2)}"/></feComponentTransfer></filter>')


def f_sil(fid, col):
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB"><feFlood flood-color="{col}"/>'
            '<feComposite operator="in" in2="SourceAlpha"/></filter>')


def f_keylight(fid, col, lo=0.55, hi=0.75):
    r, g, b = hexrgb(col)
    s = 1 / (hi - lo)
    return (f'<filter id="{fid}" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="0 0 0 0 {r:.3f} '
            f'0 0 0 0 {g:.3f} 0 0 0 0 {b:.3f} {0.3*s:.3f} {0.59*s:.3f} {0.11*s:.3f} 0 {-lo*s:.3f}" result="k"/>'
            '<feComposite operator="in" in="k" in2="SourceAlpha"/></filter>')


def star5(cx, cy, r, inner=0.42):
    pts = []
    for i in range(10):
        a = math.radians(-90 + i * 36)
        rr = r if i % 2 == 0 else r * inner
        pts.append(f"{cx + rr*math.cos(a):.2f},{cy + rr*math.sin(a):.2f}")
    return "M" + " L".join(pts) + " Z"


def css(fam, w, size):
    return f"normal {w} {size}px {fam}"


def T(cx, cy, s, size, col, fam, w, spacing=0, extra=""):
    cap, L, R = textfit.metrics(css(fam, w, size), spacing, s)
    return (f'<text x="{cx - (R - L) / 2:.2f}" y="{cy + cap / 2:.2f}" font-family="{fam}" font-weight="{w}" '
            f'font-size="{size}" fill="{col}" letter-spacing="{spacing}"{extra}>{s}</text>')


def glyph(cx, cy, ch, size, col, fam, w, rot=0):
    """One letter, its cap centred on (cx, cy), turned by rot degrees about that centre."""
    cap, L, R = textfit.metrics(css(fam, w, size), 0, ch)
    return (f'<text x="{cx - (R - L) / 2:.2f}" y="{cy + cap / 2:.2f}" font-family="{fam}" font-weight="{w}" '
            f'font-size="{size}" fill="{col}" transform="rotate({rot:.2f} {cx:.2f} {cy:.2f})">{ch}</text>')


def on_curve(word, x0, x1, cx, cy, R, size, col, fam, w, below=True):
    """Letters spread evenly from x0 to x1 on a circle (centre cx,cy, radius R through the cap centres), each upright
    to the curve: below the centre for a smile, above it for a frown."""
    n = len(word)
    out = []
    for i, ch in enumerate(word):
        x = x0 + (x1 - x0) * (i / (n - 1) if n > 1 else 0.5)
        dy = math.sqrt(max(R * R - (x - cx) ** 2, 0))
        y = cy + dy if below else cy - dy
        rot = math.degrees(math.atan2(cx - x, dy)) if below else math.degrees(math.atan2(x - cx, dy))
        out.append(glyph(x, y, ch, size, col, fam, w, rot))
    return "".join(out)


def arc(pid, s, cx, cy, rc, size, col, fam, w, top=True, spacing=0):
    cap, L, R = textfit.metrics(css(fam, w, size), spacing, s)
    rb = rc - cap / 2 if top else rc + cap / 2
    d = f"M{cx-rb:.2f},{cy:.2f} A{rb:.2f},{rb:.2f} 0 0 {1 if top else 0} {cx+rb:.2f},{cy:.2f}"
    off = math.pi * rb / 2 - (R - L) / 2
    return (f'<path id="{pid}" d="{d}" fill="none"/><text font-family="{fam}" font-weight="{w}" font-size="{size}" '
            f'fill="{col}" letter-spacing="{spacing}"><textPath href="#{pid}" startOffset="{off:.2f}">{s}</textPath></text>')


def finish(markup, extra, crop, defs=""):
    """Crest markup plus additions, cropped to `crop` (crest units), fitted into the 500 frame with the sticker edge."""
    inner = re.sub(r'^\s*<svg\b[^>]*>', '', markup.strip(), flags=re.S)
    inner = re.sub(r'</svg>\s*$', '', inner)
    vx, vy, vw, vh = crop
    k = 440 / max(vw, vh)
    w, h = vw * k, vh * k
    return ('<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="500" height="500" viewBox="0 0 500 500">'
            '<defs><filter id="edge" x="-15%" y="-15%" width="130%" height="130%" color-interpolation-filters="sRGB">'
            '<feGaussianBlur in="SourceAlpha" stdDeviation="6"/><feComponentTransfer result="d"><feFuncA type="linear" slope="20" intercept="-0.84"/></feComponentTransfer><feFlood flood-color="#ffffff"/>'
            '<feComposite operator="in" in2="d" result="w"/><feMerge><feMergeNode in="w"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>'
            f'<g filter="url(#edge)"><svg x="{250-w/2:.2f}" y="{250-h/2:.2f}" width="{w:.2f}" height="{h:.2f}" viewBox="{vx} {vy} {vw} {vh}">'
            f'<defs>{defs}</defs>{inner}{extra}</svg></g></svg>')


def build():
    B = {}

    # (Mantua FC moved back to badges.py: the user picked the roundel version.)
    return B


if __name__ == "__main__":
    B = build()
    for _ in range(3):           # measure what each pass met for the first time, then lay out again
        if not textfit.flush():
            break
        B = build()
    only = os.environ.get("ONLY")
    for k, s in B.items():
        if only and k not in only.split(","):
            continue
        open(os.path.join(OUT, k + ".svg"), "w").write(s)
    print(" ".join(B))
