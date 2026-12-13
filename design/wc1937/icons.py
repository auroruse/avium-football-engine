#!/usr/bin/env python3
# THE 1937 WORLD CUP QUALIFIER ICONS (Discord, 1024 square), and the flat trophy the match art carries (trophy-flat.png): the format of the 1936 pair (the host's monument standing on a
# ground with its long shadow, the Western Conference at dusk with the shadow thrown left, the Eastern at dawn with it thrown
# right) drawn flat, as the Club World Cup and Shield icons are: the trophy as a flat gold mark, a faint pattern in the sky
# (the storm's spiral arcs, as the ground in the app has it) and a few stars.
#
#   "../../../avium-season-preview/venv/bin/python" icons.py     ->  qualifiers-west.png, qualifiers-east.png
import math, os, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
N = 1024
S = 60.0                       # px per trophy unit
CX, BASE_Y = 512.0, 842.0      # the trophy's axis and the foot of its base
HOR = 742.0                    # the horizon

KH = [1.62, 2.10, 2.80, 3.60, 4.40, 5.00, 5.60, 6.05, 6.32, 6.52, 6.68]
KR = [1.19, 0.98, 0.76, 0.58, 0.50, 0.53, 0.68, 0.88, 0.88, 0.55, 0.15]


def X(u): return CX + u * S
def Y(v): return BASE_Y - v * S


def robeR(y):
    """Monotone cubic through the keys, as the shader's lathe."""
    if y <= KH[0]: return KR[0]
    if y >= KH[-1]: return KR[-1]
    def slope(k):
        a, b = max(k - 1, 0), min(k + 1, len(KH) - 1)
        return (KR[b] - KR[a]) / (KH[b] - KH[a])
    for k in range(1, len(KH)):
        if y <= KH[k]:
            h = KH[k] - KH[k - 1]; t = (y - KH[k - 1]) / h
            h00, h10, h01, h11 = 2*t**3 - 3*t**2 + 1, t**3 - 2*t**2 + t, -2*t**3 + 3*t**2, t**3 - t**2
            return h00*KR[k-1] + h10*h*slope(k-1) + h01*KR[k] + h11*h*slope(k)


def robe_path():
    ys = [KH[0] + (KH[-1] - KH[0]) * i / 80 for i in range(81)]
    right = [(X(robeR(y)), Y(y)) for y in ys]
    left = [(X(-robeR(y)), Y(y)) for y in reversed(ys)]
    pts = right + [(X(0), Y(KH[-1] + 0.02))] + left
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts) + "Z"


def folds():
    """The spiral ledges, seen from the front: each a helix's near half, rising to the right."""
    out = []
    for c in [2.55 + 0.87 * k for k in range(6)]:
        pts = []
        for i in range(41):
            ang = -math.pi / 2 + math.pi * i / 40
            y = c / 1.15 + (ang / math.pi) * 0.87 - 1.0
            if y < 1.75 or y > 6.3: continue
            pts.append((X(robeR(y) * math.sin(ang)), Y(y)))
        if len(pts) > 3: out.append("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts))
    return out


def spiral(cx, cy, r, turns, sign):
    pts = []
    for i in range(121):
        t = i / 120; a = sign * t * turns * 2 * math.pi; rr = r * (0.08 + 0.92 * t)
        pts.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    return "M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts)


def frustum(y0, y1, r0, r1):
    return f"M{X(-r0):.1f},{Y(y0):.1f} L{X(r0):.1f},{Y(y0):.1f} L{X(r1):.1f},{Y(y1):.1f} L{X(-r1):.1f},{Y(y1):.1f}Z"


def cross_potent(x, y, s):
    a, b, t = s, s * 0.32, s * 0.30       # arm, bar half, stroke
    return (f'<g fill="#f3c63b"><rect x="{x-t/2:.1f}" y="{y-a:.1f}" width="{t:.1f}" height="{2*a:.1f}"/>'
            f'<rect x="{x-a:.1f}" y="{y-t/2:.1f}" width="{2*a:.1f}" height="{t:.1f}"/>'
            + "".join(f'<rect x="{x+dx*a-(b if dx==0 else t/2):.1f}" y="{y+dy*a-(t/2 if dx==0 else b):.1f}" '
                      f'width="{(2*b if dx==0 else t):.1f}" height="{(t if dx==0 else 2*b):.1f}"/>'
                      for dx, dy in ((0, -1), (0, 1), (-1, 0), (1, 0))) + '</g>')


DUSK, DAWN = ["#1a1036", "#3b2163", "#7d4a8c", "#c99ab8", "#f3e6ee"], ["#0d1d4f", "#1f4a8f", "#4f8fc4", "#a9d2e6", "#f1f7fa"]
GDUSK, GDAWN = ("#5d5566", "#3a3442"), ("#5f6b7a", "#3a4452")


def icon(west, bare=False):
    """west True: the Western Conference, at dusk; False: the Eastern, at dawn; None: both in one, dusk on the left
    passing to dawn on the right behind the trophy, each half throwing its shadow outward."""
    both = west is None
    lit = 0 if both else 1 if west else -1   # which side the light comes from: the right at dusk, the left at dawn
    sky = DAWN if west is False else DUSK
    stops = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in zip((0, .30, .58, .84, 1), sky))
    stops2 = "".join(f'<stop offset="{o}" stop-color="{c}"/>' for o, c in zip((0, .30, .58, .84, 1), DAWN))
    ground = GDAWN if west is False else GDUSK
    # the faint spiral arcs of the storm behind the ball
    bx, by = X(0), Y(8.87)
    arcs = []
    for k in range(7):
        a0 = k * 2 * math.pi / 7
        pts = []
        for i in range(90):
            t = i / 89; a = a0 + t * 2.6; r = 110 * math.exp(1.05 * t * 1.9)
            pts.append((bx + r * math.cos(a), by + r * math.sin(a) * 0.9))
        arcs.append("M" + " L".join(f"{x:.1f},{y:.1f}" for x, y in pts))
    arc_svg = "".join(f'<path d="{d}" fill="none" stroke="#f3c63b" stroke-opacity=".22" stroke-width="2.2"/>' for d in arcs)
    # a few stars, more of them at dusk, none below the paling sky
    import random
    rng = random.Random(7 if west is not False else 11)
    stars = []
    for _ in range(70 if west is not False else 26):
        x, y = rng.uniform(0, N), rng.uniform(0, HOR * (0.62 if west is not False else 0.42))
        if both and rng.random() < (x / N - 0.30) / 0.35: continue      # the stars thin out toward the dawn half
        stars.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rng.uniform(1.0, 2.6):.1f}" fill="#fff" fill-opacity="{rng.uniform(.35, .9):.2f}"/>')
    # the shadow, thrown along the ground away from the light, to the frame's edge
    fy, fx = BASE_Y, 1.74 * S
    def shadow(l):
        edge = 0 if l > 0 else N
        return f'M{CX - l*fx:.1f},{fy - 26:.1f} L{edge:.1f},{fy - 34:.1f} L{edge:.1f},{fy + 18:.1f} L{CX + l*fx*0.2:.1f},{fy + 4:.1f}Z'
    sh = " ".join(shadow(l) for l in ((1, -1) if both else (lit,)))
    # gold, lit on one side
    g1, g2 = ("#ffe7a0", "#b07a12")
    gold = (f'<linearGradient id="gold" x1="{0 if lit >= 0 else 1}" y1="0" x2="{1 if lit >= 0 else 0}" y2="0">'
            + (f'<stop offset="0" stop-color="#c48a1c"/><stop offset=".40" stop-color="{g1}"/><stop offset=".60" stop-color="{g1}"/>'
               f'<stop offset="1" stop-color="#c48a1c"/>' if both else
               f'<stop offset="0" stop-color="{g2}"/><stop offset=".45" stop-color="#e3b23c"/><stop offset=".62" stop-color="{g1}"/>'
               f'<stop offset="1" stop-color="#d9a22e"/>') + '</linearGradient>')
    arm = lambda s: (f'M{X(s*0.66):.1f},{Y(6.22):.1f} L{X(s*1.14):.1f},{Y(7.00):.1f} L{X(s*1.20):.1f},{Y(7.72):.1f} L{X(s*1.12):.1f},{Y(8.05):.1f}')
    robe = robe_path()
    fold_svg = "".join(f'<path d="{d}" fill="none" stroke="#8a5a0c" stroke-width="3.2" stroke-linecap="round"/>' for d in folds())
    ball = (f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="{1.44*S:.1f}" fill="#efe3c4"/>'
            f'<path d="{spiral(bx - 0.48*S, by - 0.30*S, 0.66*S, 2.3, 1)}" fill="none" stroke="#d8242b" stroke-width="9" stroke-linecap="round"/>'
            f'<path d="{spiral(bx + 0.62*S, by + 0.40*S, 0.46*S, 2.0, -1)}" fill="none" stroke="#e0a91a" stroke-width="7" stroke-linecap="round"/>'
            f'<circle cx="{bx:.1f}" cy="{by:.1f}" r="{1.44*S:.1f}" fill="url(#ballsh)"/>')
    dots = "".join(f'<circle cx="{X(u):.1f}" cy="{Y(0.465):.1f}" r="{(8 if u else 0):.1f}" fill="#f4f1ea"/>' for u in (-1.05, -0.55, 0.55, 1.05))
    ring = f'<circle cx="{X(0):.1f}" cy="{Y(0.465):.1f}" r="13" fill="none" stroke="#f4f1ea" stroke-width="5"/>'
    crosses = "".join(cross_potent(X(u), Y(1.225), 9) for u in (-1.1, -0.55, 0, 0.55, 1.1))
    if bare:                                                # the trophy alone, for the match art: no sky, ground or shadow
        trophy = s_trophy(locals())
        vb = (CX - 1.86*S, Y(10.36), 3.72*S, 10.40*S)
        return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{vb[2]*4:.0f}" height="{vb[3]*4:.0f}" viewBox="{vb[0]:.1f} {vb[1]:.1f} {vb[2]:.1f} {vb[3]:.1f}">'
                f'<defs><radialGradient id="ballsh" cx=".62" cy=".35" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/>'
                f'<stop offset="1" stop-color="#3a2410" stop-opacity=".35"/></radialGradient>{gold}</defs><g>{trophy}</g></svg>')
    return f'''<svg xmlns="http://www.w3.org/2000/svg" width="{N}" height="{N}" viewBox="0 0 {N} {N}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">{stops}</linearGradient>
  <linearGradient id="sky2" x1="0" y1="0" x2="0" y2="1">{stops2}</linearGradient>
  <linearGradient id="ground2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{GDAWN[0]}"/><stop offset="1" stop-color="{GDAWN[1]}"/></linearGradient>
  <linearGradient id="seam" x1="0" y1="0" x2="1" y2="0"><stop offset=".38" stop-color="#fff" stop-opacity="0"/><stop offset=".62" stop-color="#fff" stop-opacity="1"/></linearGradient>
  <mask id="dawn"><rect width="{N}" height="{N}" fill="url(#seam)"/></mask>
  <linearGradient id="ground" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="{ground[0]}"/><stop offset="1" stop-color="{ground[1]}"/></linearGradient>
  <radialGradient id="halo" cx="{bx/N:.3f}" cy="{by/N:.3f}" r=".34"><stop offset="0" stop-color="#fff3cf" stop-opacity=".55"/><stop offset="1" stop-color="#fff3cf" stop-opacity="0"/></radialGradient>
  <radialGradient id="ballsh" cx="{.5 if both else .38 if lit < 0 else .62}" cy=".35" r=".75"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#3a2410" stop-opacity=".35"/></radialGradient>
  {gold}
  <filter id="drop" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur in="SourceAlpha" stdDeviation="10"/><feOffset dy="6"/><feComponentTransfer><feFuncA type="linear" slope=".45"/></feComponentTransfer><feMerge><feMergeNode/><feMergeNode in="SourceGraphic"/></feMerge></filter>
</defs>
<rect width="{N}" height="{HOR}" fill="url(#sky)"/>
<rect y="{HOR}" width="{N}" height="{N-HOR}" fill="url(#ground)"/>
{f'<g mask="url(#dawn)"><rect width="{N}" height="{HOR}" fill="url(#sky2)"/><rect y="{HOR}" width="{N}" height="{N-HOR}" fill="url(#ground2)"/></g>' if both else ''}
{''.join(stars)}
<rect width="{N}" height="{HOR}" fill="url(#halo)"/>
<g clip-path="inset(0)"><clipPath id="skyc"><rect width="{N}" height="{HOR}"/></clipPath><g clip-path="url(#skyc)">{arc_svg}</g></g>
<path d="{sh}" fill="#14101a" fill-opacity=".72"/>
<g filter="url(#drop)">
{s_trophy(locals())}
</g>
</svg>'''


def s_trophy(v):
    """The flat trophy's layers, from icon()'s locals."""
    globals().update({k: v[k] for k in ('frustum','ring','dots','crosses','arm','robe','fold_svg','ball') if k in v})
    return f'''  <path d="{frustum(0.00, 0.07, 1.80, 1.78)}" fill="url(#gold)"/>
  <path d="{frustum(0.07, 0.86, 1.74, 1.60)}" fill="#1e2b57"/>
  <path d="{frustum(0.86, 0.97, 1.64, 1.62)}" fill="url(#gold)"/>
  <path d="{frustum(0.97, 1.48, 1.56, 1.46)}" fill="#c8232a"/>
  <path d="{frustum(1.48, 1.62, 1.50, 1.42)}" fill="url(#gold)"/>
  {ring}{dots}{crosses}
  <path d="{arm(-1)}" fill="none" stroke="url(#gold)" stroke-width="{0.32*S:.1f}" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="{arm(1)}" fill="none" stroke="url(#gold)" stroke-width="{0.32*S:.1f}" stroke-linecap="round" stroke-linejoin="round"/>
  <path d="{robe}" fill="url(#gold)"/>
  {fold_svg}
  <ellipse cx="{X(0):.1f}" cy="{Y(7.02):.1f}" rx="{0.25*S:.1f}" ry="{0.34*S:.1f}" fill="url(#gold)"/>
  {ball}
'''


def render(svg, out, w=N, h=N, bg='#000'):
    with tempfile.TemporaryDirectory() as d:
        page = os.path.join(d, "p.html")
        open(page, "w").write(f'<!doctype html><meta charset=utf-8><style>html,body{{margin:0;background:{bg}}}svg{{display:block}}</style>{svg}')
        subprocess.run([CHROME, "--headless=new", "--hide-scrollbars", "--force-device-scale-factor=1", f"--window-size={w},{h}",
                        "--default-background-color=00000000",
                        f"--screenshot={os.path.join(HERE, out)}", "file://" + page], check=True, capture_output=True, timeout=60)
    print(out)


if __name__ == "__main__":
    for west, name in ((True, "qualifiers-west.png"), (False, "qualifiers-east.png"), (None, "qualifiers.png")):
        render(icon(west), name)
    # the flat trophy for the match art (banner.html), transparent
    svg = icon(True, bare=True); import re
    w, h = (int(v) for v in re.match(r'<svg[^>]*width="(\d+)" height="(\d+)"', svg).groups())
    render(svg, "trophy-flat.png", w, h, "transparent")
    from PIL import Image                                   # cut to its ink, as banner.html measures from the image's edges
    im = Image.open(os.path.join(HERE, "trophy-flat.png")).convert("RGBA")
    im.crop(im.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()).save(os.path.join(HERE, "trophy-flat.png"))
