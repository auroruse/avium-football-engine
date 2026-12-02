#!/usr/bin/env python3
# THE STANDARD, CONFEDERATION AND ARTERRA GROUNDS (2 December 2026). Five backgrounds in the eclipse's kit (design/nichirin-theme.py:
# circles, seeded tapered strokes, radial gradients, masks and Gaussian blurs, 1440x900, the subject off the top right on a
# dark ground, its light falling toward the content). Each takes its confederation's badge as the eclipse took the corona:
#   firmament.svg    Evria (EUFA): a lapis star dome with gold constellations and a graticule, one bright star
#   signal-fire.svg  Valtheria (VAFC): one great flame on a peak, a chain of beacons down the ridge, embers on plum
#   meridian.svg     Elysia (CONSEAF): a red orb, Deco rays and stepped rings, a searchlight rising to it
#   phosphor.svg     Pelagonia (PFA): the wave mark curling at monument scale, plankton glowing on its crests
#   radiant.svg      Arterra: the badge's gold ring with a sphinx's wing sweeping out of it, gold dust falling
#   ignis.svg        Standard: Ignis Prime blazing white-blue, Umbra Magna a black bead bending its light
# Grounds only: no theme entries, no chrome.
#
#   python3 design/conf-themes.py
import math, os, random

ENG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1440, 900
CX, CY, R = 1160, 170, 520                     # the eclipse ring's place, shared so the set sits alike
FX, FY = 904, 614                              # the eclipse's flare spot
BIG = 'filterUnits="userSpaceOnUse" x="-600" y="-900" width="2800" height="2700"'


def head(ink, extra=""):
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMin slice">', "<defs>"]
    for n, d in (("b1", 1.2), ("b2", 2.2), ("b3", 3.4), ("b6", 6), ("b10", 10), ("b18", 18), ("b30", 30), ("b46", 46), ("b80", 80)):
        s.append(f'<filter id="{n}" {BIG}><feGaussianBlur stdDeviation="{d}"/></filter>')
    s.append(extra)
    s.append(f'<radialGradient id="vig" gradientUnits="userSpaceOnUse" cx="{CX - 80}" cy="{CY + 160}" r="1500"><stop offset=".45" stop-color="#000" stop-opacity="0"/>'
             f'<stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>')
    s.append("</defs>")
    s.append(f'<rect width="{W}" height="{H}" fill="{ink}"/>')
    return s


def tail(s):
    s.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
    s.append("</svg>")
    return "\n".join(s) + "\n"


def rg(id, cx, cy, r, stops):
    st = "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops)
    return f'<radialGradient id="{id}" gradientUnits="userSpaceOnUse" cx="{cx:.0f}" cy="{cy:.0f}" r="{r:.0f}">{st}</radialGradient>'


def lg(id, x1, y1, x2, y2, stops):
    st = "".join(f'<stop offset="{o}" stop-color="{c}" stop-opacity="{a}"/>' for o, c, a in stops)
    return f'<linearGradient id="{id}" gradientUnits="userSpaceOnUse" x1="{x1:.0f}" y1="{y1:.0f}" x2="{x2:.0f}" y2="{y2:.0f}">{st}</linearGradient>'


def stars(rnd, n, keep, col="#fff", lo=.4, hi=1.1, alo=.08, ahi=.4):
    out = []
    for _ in range(n):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        if not keep(x, y): continue
        out.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.uniform(lo, hi):.2f}" fill="{col}" opacity="{rnd.uniform(alo, ahi):.2f}"/>')
    return "".join(out)


def spikes(x, y, c1, long=380, tall=300, diag=150, core=11):
    """The eclipse's diamond-ring bead, reusable: bloom, cross spikes, two faint diagonals, a hot core."""
    s = [rg("bl%d%d" % (x, y), x, y, 300, ((0, "#fff", 1), (.08, "#fff", .85), (.25, c1, .45), (.6, c1, .12), (1, c1, 0))),
         lg("sh%d%d" % (x, y), x - long, 0, x + long, 0, ((0, "#fff", 0), (.5, "#fff", .95), (1, "#fff", 0))),
         lg("sv%d%d" % (x, y), 0, y - tall, 0, y + tall, ((0, "#fff", 0), (.5, "#fff", .9), (1, "#fff", 0)))]
    k = "%d%d" % (x, y)
    g = [f'<defs>{"".join(s)}</defs>',
         f'<circle cx="{x:.1f}" cy="{y:.1f}" r="300" fill="url(#bl{k})" opacity=".85"/>',
         f'<circle cx="{x:.1f}" cy="{y:.1f}" r="40" fill="#fff" opacity=".7" filter="url(#b18)"/>',
         f'<rect x="{x - long:.1f}" y="{y - 1.3:.1f}" width="{2 * long}" height="2.6" fill="url(#sh{k})" filter="url(#b2)"/>',
         f'<rect x="{x - 1.1:.1f}" y="{y - tall:.1f}" width="2.2" height="{2 * tall}" fill="url(#sv{k})" filter="url(#b2)"/>']
    for a in (math.pi / 4, 3 * math.pi / 4):
        dx, dy = diag * math.cos(a), diag * math.sin(a)
        g.append(f'<line x1="{x - dx:.1f}" y1="{y - dy:.1f}" x2="{x + dx:.1f}" y2="{y + dy:.1f}" stroke="#fff" stroke-width="1.3" opacity=".35" filter="url(#b2)"/>')
    g.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{core}" fill="#fff" filter="url(#b2)"/>')
    return "".join(g)


def taper(x0, y0, ang, L, w, bend=0.0, tipw=0.0):
    """A tapered stroke (the corona's streamer, the flame's tongue, the wing's feather): base width w at (x0, y0),
    running L along ang, curving by bend radians, closing to tipw."""
    ca, sa = math.cos(ang), math.sin(ang)
    nx, ny = -sa, ca
    am = ang + bend * .5; at = ang + bend
    xm, ym = x0 + L * .55 * math.cos(am), y0 + L * .55 * math.sin(am)
    xt, yt = x0 + L * math.cos(at), y0 + L * math.sin(at)
    tnx, tny = -math.sin(at), math.cos(at)
    a1 = (x0 + nx * w, y0 + ny * w); a2 = (x0 - nx * w, y0 - ny * w)
    t1 = (xt + tnx * tipw, yt + tny * tipw); t2 = (xt - tnx * tipw, yt - tny * tipw)
    mn = w * .75
    m1 = (xm + nx * mn, ym + ny * mn); m2 = (xm - nx * mn, ym - ny * mn)
    return (f'M{a1[0]:.1f} {a1[1]:.1f} Q{m1[0]:.1f} {m1[1]:.1f} {t1[0]:.1f} {t1[1]:.1f} '
            f'L{t2[0]:.1f} {t2[1]:.1f} Q{m2[0]:.1f} {m2[1]:.1f} {a2[0]:.1f} {a2[1]:.1f}Z')


# ----------------------------------------------------------------------------------------------------------- Firmament
def firmament():
    rnd = random.Random(1936)
    lapis, deep, teal, gold, pale = "#1d4f9c", "#0a2558", "#4fa3b8", "#ffd27a", "#fff3d2"
    extra = (rg("dome", CX - 120, CY + 140, R * 1.15, ((0, lapis, 1), (.55, "#0f3478", 1), (1, "#071636", 1)))
             + rg("aura", CX, CY, 1300, ((R / 1300, teal, .32), ((R + 60) / 1300, lapis, .22), ((R + 300) / 1300, deep, .1), (1, deep, 0)))
             + f'<clipPath id="dc"><circle cx="{CX}" cy="{CY}" r="{R}"/></clipPath>')
    s = head("#04060c", extra)
    s.append(stars(rnd, 160, lambda x, y: math.hypot(x - CX, y - CY) > R + 200))
    s.append(f'<rect width="{W}" height="{H}" fill="url(#aura)"/>')
    # the dome, its rim lit teal and gold
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R + 24}" fill="none" stroke="{teal}" stroke-width="70" opacity=".35" filter="url(#b46)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="url(#dome)"/>')
    g = ['<g clip-path="url(#dc)">']
    # the graticule: rings and meridians in fine gold, the inlay of an observatory ceiling
    for k in range(1, 6):
        g.append(f'<circle cx="{CX}" cy="{CY}" r="{R * k / 6:.0f}" fill="none" stroke="{gold}" stroke-width=".9" opacity=".22"/>')
    for k in range(24):
        a = 2 * math.pi * k / 24
        g.append(f'<line x1="{CX}" y1="{CY}" x2="{CX + R * math.cos(a):.1f}" y2="{CY + R * math.sin(a):.1f}" stroke="{gold}" stroke-width=".7" opacity=".14"/>')
    # the ecliptic: one bolder ring off centre, as on a star chart
    g.append(f'<ellipse cx="{CX - 40}" cy="{CY + 30}" rx="{R * .86:.0f}" ry="{R * .5:.0f}" transform="rotate(-24 {CX - 40} {CY + 30})" fill="none" stroke="{gold}" stroke-width="1.4" opacity=".35"/>')
    # dense dome stars
    for _ in range(900):
        a = rnd.uniform(0, 2 * math.pi); r = R * math.sqrt(rnd.random())
        x, y = CX + r * math.cos(a), CY + r * math.sin(a)
        g.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.uniform(.4, 1.3):.2f}" fill="{pale}" opacity="{rnd.uniform(.15, .7):.2f}"/>')
    # constellations: chains of bright stars joined in gold, each star with its own small glow
    cons = []
    for c in range(9):
        while True:
            a = rnd.uniform(0, 2 * math.pi); r = R * (.15 + .75 * rnd.random())
            ox, oy = CX + r * math.cos(a), CY + r * math.sin(a)
            if oy > 0 and ox < W and math.hypot(ox - FX, oy - FY) > 260: break
        pts = [(ox, oy)]
        for _ in range(rnd.randint(4, 7)):
            px, py = pts[-1]
            b = rnd.uniform(0, 2 * math.pi)
            d = rnd.uniform(40, 95)
            pts.append((px + d * math.cos(b), py + d * math.sin(b)))
        cons.append(pts)
    line = []; glow = []; core = []
    for pts in cons:
        d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in pts)
        line.append(f'<path d="{d}" fill="none" stroke="{gold}" stroke-width="1.2" opacity=".55"/>')
        for x, y in pts:
            rr = rnd.uniform(1.6, 3.2)
            glow.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rr * 3.5:.1f}" fill="{gold}" opacity=".45"/>')
            core.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rr:.1f}" fill="#fff"/>')
    g.append(f'<g filter="url(#b6)">{"".join(line)}</g>{"".join(line)}')
    g.append(f'<g filter="url(#b6)">{"".join(glow)}</g>{"".join(core)}')
    g.append("</g>")
    s.append("".join(g))
    # the rim: a gold inlay line and a hot edge toward the lower left
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R - 10}" fill="none" stroke="{gold}" stroke-width="1.2" opacity=".5"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{gold}" stroke-width="3" opacity=".7" filter="url(#b2)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{pale}" stroke-width="1.2" opacity=".85"/>')
    # the bright star where the eclipse's flare stands, just inside the dome
    bx, by = CX + (R - 70) * math.cos(math.atan2(FY - CY, FX - CX)), CY + (R - 70) * math.sin(math.atan2(FY - CY, FX - CX))
    s.append(spikes(bx, by, teal))
    return tail(s)


# --------------------------------------------------------------------------------------------------------- Signal Fire
def ridge(rnd, pts, rough):
    """A jagged ridge through the given peaks: midpoint displacement between each pair."""
    out = [pts[0]]
    for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
        seg = [(x0, y0), (x1, y1)]
        amp = rough
        for _ in range(6):
            nxt = [seg[0]]
            for (ax, ay), (bx, by) in zip(seg, seg[1:]):
                nxt += [((ax + bx) / 2, (ay + by) / 2 + rnd.uniform(-amp, amp)), (bx, by)]
            seg = nxt; amp *= .5
        out += seg[1:]
    return out


def flame(rnd, x, y, h, w, n, grad):
    """A flame as tongues: tapered strokes rising from a base, bending and flickering, tallest in the middle."""
    t = []
    for _ in range(n):
        u = rnd.gauss(0, .35)
        bx = x + u * w
        by = y + u * u * w * .25
        L = h * (.3 + .7 * math.exp(-u * u * 2.2)) * (.55 + .45 * rnd.random())
        ang = -math.pi / 2 - u * .55 + rnd.uniform(-.08, .08)
        t.append(f'<path d="{taper(bx, by, ang, L, w * rnd.uniform(.12, .3) * (1.2 - min(abs(u), 1) * .6), rnd.uniform(-.45, .45))}" opacity="{rnd.uniform(.35, .9):.2f}"/>')
    return f'<g fill="url(#{grad})">{"".join(t)}</g>'


def signal_fire():
    rnd = random.Random(1936)
    plum, wine, crim, orng, pale = "#2a0b30", "#4a1450", "#a3304a", "#f4a060", "#ffe2b8"
    px, py = 1190, 500                         # the great beacon's peak
    extra = (lg("sky", 0, 0, 0, H, ((0, "#1a0620", 1), (.6, plum, 1), (1, wine, 1)))
             + rg("haze", px, py - 120, 1100, ((0, orng, .5), (.18, crim, .35), (.45, wine, .2), (1, plum, 0)))
             + lg("fl", 0, py + 40, 0, py - 600, ((0, "#fff", 1), (.1, pale, .95), (.3, orng, .85), (.6, crim, .55), (1, wine, 0)))
             + lg("fs", 0, 0, 0, 1, ((0, "#fff", 1), (.15, pale, .95), (.4, orng, .8), (.75, crim, .5), (1, wine, 0)))
             + lg("rk", 0, 300, 0, H, ((0, "#16050f", 1), (1, "#070207", 1))))
    s = head("#0c0310", extra)
    s.append(f'<rect width="{W}" height="{H}" fill="url(#sky)"/>')
    s.append(stars(rnd, 140, lambda x, y: y < 380 and math.hypot(x - px, y - py) > 650, alo=.05, ahi=.3))
    s.append(f'<rect width="{W}" height="{H}" fill="url(#haze)"/>')
    # the ridge: the great peak at the right, falling away in steps to the left, beacons on each lesser peak
    peaks = [(W + 40, 560), (px, py), (1010, 600), (840, 640), (700, 676), (560, 704), (420, 726), (290, 744), (160, 758), (-20, 770)]
    line = ridge(rnd, peaks, 26)
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in line) + f" L{-20} {H + 10} L{W + 40} {H + 10}Z"
    # far ridge behind, fainter
    far = ridge(rnd, [(W + 40, 640), (1100, 610), (800, 690), (500, 730), (200, 760), (-20, 780)], 18)
    fd = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in far) + f" L{-20} {H + 10} L{W + 40} {H + 10}Z"
    s.append(f'<path d="{fd}" fill="#1e0820" opacity=".9"/>')
    # the beacons down the chain, smaller with distance, each a glow and a little flame
    for (bx, by), k in zip(peaks[2:-1], range(7)):
        sc = .55 ** (k * .55)
        s.append(f'<circle cx="{bx}" cy="{by - 6 * sc}" r="{60 * sc:.1f}" fill="{orng}" opacity="{.45 * sc + .1:.2f}" filter="url(#b18)"/>')
        g = flame(rnd, bx, by, 70 * sc, 14 * sc, 24, "fs").replace('fill="url(#fs)"', f'fill="url(#fs{k})"')
        s.append(f'<defs>{lg("fs%d" % k, 0, by, 0, by - 70 * sc, ((0, "#fff", 1), (.2, pale, .95), (.5, orng, .8), (1, crim, 0)))}</defs>')
        s.append(f'<g filter="url(#b2)">{g}</g>')
        s.append(f'<circle cx="{bx}" cy="{by - 2}" r="{3.2 * sc + .8:.1f}" fill="#fff" filter="url(#b1)"/>')
    # the great flame: a wide glow, long faint tongues under short bright ones, the corona's layering turned upward
    s.append(f'<ellipse cx="{px}" cy="{py - 220}" rx="260" ry="380" fill="{crim}" opacity=".35" filter="url(#b80)"/>')
    s.append(f'<ellipse cx="{px}" cy="{py - 120}" rx="140" ry="220" fill="{orng}" opacity=".45" filter="url(#b46)"/>')
    s.append(f'<g filter="url(#b18)" opacity=".45">{flame(rnd, px, py + 40, 620, 110, 120, "fl")}</g>')
    # the body: a teardrop, broad at the peak and drawn up to a point, the tongues licking off it
    tb = (f'M{px - 120} {py + 30} C{px - 150} {py - 120} {px - 60} {py - 260} {px + 10} {py - 430} '
          f'C{px + 40} {py - 300} {px + 150} {py - 150} {px + 120} {py + 30}Z')
    s.append(f'<path d="{tb}" fill="url(#fl)" opacity=".9" filter="url(#b10)"/>')
    s.append(f'<g filter="url(#b3)" opacity=".9">{flame(rnd, px, py + 30, 560, 95, 120, "fl")}</g>')
    s.append(f'<g filter="url(#b1)">{flame(rnd, px, py + 20, 330, 70, 110, "fl")}</g>')
    s.append(f'<ellipse cx="{px}" cy="{py - 20}" rx="70" ry="40" fill="#fff" opacity=".75" filter="url(#b18)"/>')
    s.append(f'<path d="{d}" fill="url(#rk)"/>')
    # the rim of the ridge lit by the great fire, strongest near the peak
    s.append(f'<defs>{rg("rim", px, py, 700, ((0, orng, .9), (.3, crim, .5), (1, crim, 0)))}</defs>')
    rl = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in line)
    s.append(f'<path d="{rl}" fill="none" stroke="url(#rim)" stroke-width="2.2" filter="url(#b1)"/>')
    # embers: short streaks lifting off the fire and drifting up and left
    em = []
    for _ in range(340):
        t = rnd.random() ** .7
        x = px + rnd.gauss(0, 90) - t * rnd.uniform(200, 900)
        y = py - 60 - t * rnd.uniform(200, 620)
        if y < -10 or x < -10: continue
        a = -math.pi / 2 - .6 + rnd.uniform(-.3, .3)
        L = rnd.uniform(3, 14) * (1 - t * .6)
        op = (1 - t) * .9 + .1
        col = pale if rnd.random() < .3 else orng
        em.append(f'<line x1="{x:.1f}" y1="{y:.1f}" x2="{x + L * math.cos(a):.1f}" y2="{y + L * math.sin(a):.1f}" stroke="{col}" stroke-width="{rnd.uniform(.8, 2):.1f}" stroke-linecap="round" opacity="{op:.2f}"/>')
    s.append(f'<g filter="url(#b3)">{"".join(em)}</g>{"".join(em)}')
    return tail(s)


# ------------------------------------------------------------------------------------------------------------ Meridian
def meridian():
    rnd = random.Random(1936)
    navy, nav2, red, deep, pale = "#141a33", "#33416b", "#c8102e", "#6e0a20", "#f7c4b4"
    OR = 200
    bx = CX                                     # the searchlight's foot, below the orb
    extra = (rg("orb", CX - 60, CY + 70, OR * 1.3, ((0, pale, 1), (.25, "#ef5a5a", 1), (.6, red, 1), (1, deep, 1)))
             + rg("aura", CX, CY, 1300, ((OR / 1300, red, .5), ((OR + 80) / 1300, red, .28), ((OR + 400) / 1300, nav2, .18), (1, navy, 0)))
             + rg("ray", CX, CY, 1500, ((OR / 1500, pale, .5), (.35, red, .22), (.75, nav2, .08), (1, nav2, 0)))
             + lg("beam", 0, H, 0, CY, ((0, "#fff", .0), (.08, "#fff", .55), (.6, "#fff", .25), (1, pale, .05))))
    s = head("#05060e", extra)
    s.append(stars(rnd, 120, lambda x, y: math.hypot(x - CX, y - CY) > 900, alo=.05, ahi=.3))
    s.append(f'<rect width="{W}" height="{H}" fill="url(#aura)"/>')
    # the Deco radiant: wedges fanned off the orb, alternately bright and faint, a few long ones
    rays = []
    n = 36
    for k in range(n):
        a0 = 2 * math.pi * k / n
        hw = math.pi / n * (.55 if k % 2 else .28)
        L = 1600 if k % 3 == 0 else 1250
        x1, y1 = CX + L * math.cos(a0 - hw), CY + L * math.sin(a0 - hw)
        x2, y2 = CX + L * math.cos(a0 + hw), CY + L * math.sin(a0 + hw)
        rays.append(f'<path d="M{CX} {CY} L{x1:.1f} {y1:.1f} L{x2:.1f} {y2:.1f}Z" opacity="{.75 if k % 2 else 1:.2f}"/>')
    s.append(f'<g fill="url(#ray)" opacity=".55">{"".join(rays)}</g>')
    # stepped rings, the Deco set-back: three bands, each a pair of fine lines
    for r0, op in ((OR + 50, .7), (OR + 110, .5), (OR + 190, .35), (OR + 300, .22), (OR + 450, .14)):
        s.append(f'<circle cx="{CX}" cy="{CY}" r="{r0}" fill="none" stroke="{pale}" stroke-width="1.4" opacity="{op}"/>')
        s.append(f'<circle cx="{CX}" cy="{CY}" r="{r0 + 8}" fill="none" stroke="{red}" stroke-width="3" opacity="{op * .8:.2f}"/>')
    # the searchlight: a tall tapering beam from below the frame to the orb, and a faint second crossing it
    s.append(f'<path d="M{bx - 16} {H + 20} L{bx + 16} {H + 20} L{CX + 70} {CY} L{CX - 70} {CY}Z" fill="url(#beam)" filter="url(#b18)"/>')
    s.append(f'<path d="M{bx - 4} {H + 20} L{bx + 4} {H + 20} L{CX + 14} {CY} L{CX - 14} {CY}Z" fill="url(#beam)" filter="url(#b3)"/>')
    # the orb, its glow and a hard rim
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{OR + 30}" fill="{red}" opacity=".55" filter="url(#b46)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{OR}" fill="url(#orb)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{OR}" fill="none" stroke="{pale}" stroke-width="2" opacity=".6" filter="url(#b2)"/>')
    # the meridian line: one fine vertical through the orb, the length of the frame
    s.append(f'<line x1="{CX}" y1="0" x2="{CX}" y2="{H}" stroke="{pale}" stroke-width="1" opacity=".25"/>')
    return tail(s)


# ------------------------------------------------------------------------------------------------------------ Phosphor
def spiral(c, r0, k, t0, t1, w0, w1, steps=260):
    """A tapering band along a log spiral r = r0 e^(-k t), turning clockwise on screen. Returns the band's outline
    and its outer (crest) edge as points."""
    cx, cy = c
    cl, nl = [], []
    for i in range(steps + 1):
        t = t0 + (t1 - t0) * i / steps
        r = r0 * math.exp(-k * t)
        a = math.radians(135) + t
        cl.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    out_e, in_e = [], []
    for i, (x, y) in enumerate(cl):
        j0, j1 = max(i - 1, 0), min(i + 1, steps)
        tx, ty = cl[j1][0] - cl[j0][0], cl[j1][1] - cl[j0][1]
        m = math.hypot(tx, ty) or 1
        nx, ny = -ty / m, tx / m                 # points away from the centre for a clockwise turn
        u = i / steps
        w = w0 + (w1 - w0) * u ** .8
        out_e.append((x - nx * w, y - ny * w)); in_e.append((x + nx * w, y + ny * w))
    d = "M" + " L".join(f"{x:.1f} {y:.1f}" for x, y in out_e + in_e[::-1]) + "Z"
    return d, out_e


def phosphor():
    rnd = random.Random(1936)
    abyss, dark, green, lime, pale, cyan = "#03100d", "#0c3a2c", "#1aa860", "#a8e08a", "#f5f59a", "#7ff0c8"
    C = (1150, 330)
    extra = (lg("wv", 560, 900, 1380, 60, ((0, "#0a2a22", 1), (.35, "#166b45", 1), (.65, green, 1), (.85, lime, 1), (1, pale, 1)))
             + rg("aura", C[0], C[1] - 60, 1200, ((0, green, .38), (.35, dark, .3), (.7, dark, .1), (1, abyss, 0)))
             + lg("sw", 0, 0, W, 0, ((0, green, 0), (.4, green, .35), (.8, lime, .5), (1, lime, .2))))
    s = head(abyss, extra)
    s.append(stars(rnd, 120, lambda x, y: y < 330 and x < 640, alo=.05, ahi=.3))
    s.append(f'<rect width="{W}" height="{H}" fill="url(#aura)"/>')
    # the swell under the wave: long flat tapering strokes, lit where the wave's light falls
    sw = []
    for k in range(16):
        y = 620 + k * 20 + rnd.uniform(-6, 6)
        x0 = rnd.uniform(-100, 500); L = rnd.uniform(700, 1400)
        sag = rnd.uniform(-8, 8)
        sw.append(f'<path d="M{x0:.0f} {y:.0f} Q{x0 + L / 2:.0f} {y + sag:.0f} {x0 + L:.0f} {y:.0f}" fill="none" stroke="url(#sw)" stroke-width="{rnd.uniform(1, 2.6):.1f}" opacity="{.25 + .4 * (1 - k / 16):.2f}"/>')
    s.append(f'<g filter="url(#b3)">{"".join(sw)}</g>{"".join(sw)}')
    # the curl: three nested bands, the mark's three lines, each turning tighter than the last
    bands = [(760, .42, -.75, 2.05 * math.pi, 120, 6), (590, .42, -.9, 2.0 * math.pi, 70, 4), (450, .42, -1.1, 1.95 * math.pi, 40, 3)]
    crest = []
    for r0, k, t0, t1, w0, w1 in bands:
        d, edge = spiral(C, r0, k, t0, t1, w0, w1)
        s.append(f'<path d="{d}" fill="{green}" opacity=".45" filter="url(#b46)"/>')
        s.append(f'<path d="{d}" fill="url(#wv)" opacity=".95"/>')
        s.append(f'<path d="{d}" fill="none" stroke="{pale}" stroke-width="1.4" opacity=".35" filter="url(#b2)"/>')
        crest.append(edge)
    # phosphor: plankton crowding each crest, thick at the lip, thinning back along the band
    pl = []
    for edge in crest:
        n = len(edge)
        for _ in range(1100):
            i = int(n * rnd.random() ** .7)
            i = min(i, n - 1)
            x, y = edge[i]
            j = rnd.gauss(0, 6 + 10 * (1 - i / n))
            a = rnd.uniform(0, 2 * math.pi)
            x += j * math.cos(a); y += j * math.sin(a)
            if not (-10 < x < W + 10 and -10 < y < H + 10): continue
            col = cyan if rnd.random() < .35 else lime
            pl.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.uniform(.5, 1.9):.2f}" fill="{col}" opacity="{rnd.uniform(.3, 1):.2f}"/>')
    # and scattered over the swell
    for _ in range(700):
        x, y = rnd.uniform(0, W), rnd.uniform(600, H)
        pl.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.uniform(.4, 1.4):.2f}" fill="{cyan}" opacity="{rnd.uniform(.1, .6):.2f}"/>')
    s.append(f'<g filter="url(#b6)">{"".join(pl)}</g>{"".join(pl)}')
    # the lip: where the outer crest curls over, the hottest glow
    lx, ly = crest[0][int(len(crest[0]) * .5)]
    s.append(f'<circle cx="{lx:.0f}" cy="{ly:.0f}" r="160" fill="{lime}" opacity=".25" filter="url(#b46)"/>')
    return tail(s)


# ------------------------------------------------------------------------------------------------------------- Radiant
def feather(x, y, ang, L, w, bend=0.0, n=28):
    """A feather: narrow at the quill, widest past halfway, an elliptical rounded tip, curving by bend radians.
    Returns its outline and its shaft."""
    cl = [(x, y)]
    cx, cy = x, y
    for i in range(1, n + 1):
        u = i / n
        a = ang + bend * u
        cx += L / n * math.cos(a); cy += L / n * math.sin(a)
        cl.append((cx, cy))
    l, r = [], []
    for i, (px, py) in enumerate(cl):
        u = i / n
        a = ang + bend * u
        nx, ny = -math.sin(a), math.cos(a)
        hw = w * (.3 + .7 * u / .6) if u < .6 else w * math.sqrt(max(0, 1 - ((u - .6) / .4) ** 2))
        l.append((px + nx * hw, py + ny * hw)); r.append((px - nx * hw, py - ny * hw))
    d = "M" + " L".join(f"{px:.1f} {py:.1f}" for px, py in l + r[::-1]) + "Z"
    sh = "M" + " L".join(f"{px:.1f} {py:.1f}" for px, py in cl[:int(n * .93)])
    return d, sh


def radiant():
    rnd = random.Random(1936)
    green, deep, gold, pale, dim, ink = "#007c58", "#013d2b", "#fad354", "#fff2bd", "#a8862a", "#6b5214"
    WR, SH = (930, 330), (1250, 470)            # the wrist and the shoulder: the arm rises from inside the ring
    extra = (rg("grd", CX, CY, 1400, ((0, green, .9), (.35, "#015a40", .8), (.7, deep, .5), (1, "#021a12", 0)))
             + rg("aura", CX, CY, 1200, ((R / 1200, gold, .3), ((R + 60) / 1200, gold, .12), ((R + 300) / 1200, green, .08), (1, green, 0)))
             + rg("wl", 1060, 420, 820, ((0, pale, 1), (.25, gold, 1), (.7, "#d9a93a", 1), (1, dim, 1))))
    s = head("#021710", extra)
    s.append(f'<rect width="{W}" height="{H}" fill="url(#grd)"/>')
    s.append(f'<rect width="{W}" height="{H}" fill="url(#aura)"/>')
    # the badge's ring: a broad gold band with fine keylines, glowing
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="none" stroke="{gold}" stroke-width="60" opacity=".3" filter="url(#b46)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R - 32}" fill="#01402d" opacity=".55"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R - 13}" fill="none" stroke="{gold}" stroke-width="24" opacity=".85"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R - 13}" fill="none" stroke="{pale}" stroke-width="2" opacity=".6" filter="url(#b2)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R + 6}" fill="none" stroke="{dim}" stroke-width="1.5" opacity=".8"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R - 32}" fill="none" stroke="{dim}" stroke-width="1.5" opacity=".8"/>')
    # the wing, raised: primaries fanned from the wrist up and back, secondaries standing off the arm, two rows of
    # coverts over their roots. Every tip curls back toward the body, as the badge's do. Drawn back to front.
    def arm(u):
        return WR[0] + (SH[0] - WR[0]) * u, WR[1] + (SH[1] - WR[1]) * u
    layers = []
    prim = []
    for i in range(12):
        u = i / 11
        x, y = WR[0] - 30 * (1 - u) + 10 * u, WR[1] + 20 * (1 - u) - 10 * u
        ang = math.radians(192 + 66 * u)        # from back-and-low to straight up
        L = 520 + 170 * math.sin(math.pi * (.25 + .75 * u))
        prim.append(feather(x, y, ang, L, 26 + 4 * u, .32))
    layers.append(prim)
    sec = []
    for i in range(13):
        u = (i + .5) / 13
        x, y = arm(u)
        ang = math.radians(262 + 22 * u)        # straight up, raking back toward the shoulder
        L = 600 - 330 * u
        sec.append(feather(x, y, ang, L, 27, .28))
    layers.append(sec)
    for row, (n, l0, l1, wd, off) in enumerate(((15, 230, 140, 22, 0), (17, 120, 80, 17, 12))):
        cov = []
        for i in range(n):
            u = i / (n - 1)
            x, y = arm(u * .97)
            ang = math.radians(225 + 55 * u)
            cov.append(feather(x, y + off, ang, l0 + (l1 - l0) * u, wd, .3))
        layers.append(cov)
    body = []
    for fs in layers:
        for d, sh in fs:
            body.append(f'<path d="{d}" fill="url(#wl)" stroke="{ink}" stroke-width="1.3" stroke-linejoin="round"/>')
            body.append(f'<path d="{sh}" fill="none" stroke="{ink}" stroke-width="1.1" opacity=".55"/>')
    body = "".join(body)
    s.append(f'<g opacity=".5" filter="url(#b30)">{body}</g>')
    s.append(body)
    # gold dust falling toward the content
    du = []
    for _ in range(600):
        x = rnd.uniform(150, W); y = rnd.uniform(0, H)
        dd = math.hypot(x - 900, y - 380)
        if rnd.random() > math.exp(-dd / 550) + .08: continue
        du.append(f'<circle cx="{x:.1f}" cy="{y:.1f}" r="{rnd.uniform(.5, 1.8):.2f}" fill="{gold if rnd.random() < .7 else pale}" opacity="{rnd.uniform(.2, .9):.2f}"/>')
    s.append(f'<g filter="url(#b3)">{"".join(du)}</g>{"".join(du)}')
    return tail(s)


# --------------------------------------------------------------------------------------------------------------- Ignis
def ignis():
    """Ignis Prime, the A8V star every Avium picture is lit by, as a blazing white-blue disc off the top right, darker
    at its limb, in a wide cold halo with long spikes. Umbra Magna, its black-hole companion (Planets.md: a 44-day
    binary), a small black bead below and left of it: the halo swallowed around it, the star's light bent into a thin
    ring and a bright arc on its far side, the stars near it smeared into short arcs."""
    rnd = random.Random(1936)
    pale, ice, blue, deep = "#dfe9ff", "#a9c6ff", "#4f7fd0", "#1e2152"
    SX, SY, SR = 1190, 150, 190                 # the star
    BX, BY, BR = 790, 500, 26                   # the black hole and its shadow's radius
    ba = math.atan2(BY - SY, BX - SX)           # the line from the star through the hole
    extra = (rg("disc", SX, SY, SR, ((0, "#ffffff", 1), (.7, "#ffffff", 1), (.9, "#eef4ff", 1), (1, "#cfe0ff", 1)))
             + rg("halo", SX, SY, 1250, ((SR / 1250, "#ffffff", .9), ((SR + 30) / 1250, pale, .55), ((SR + 140) / 1250, ice, .3),
                                         ((SR + 380) / 1250, blue, .14), ((SR + 700) / 1250, deep, .08), (1, deep, 0)))
             + rg("ground", SX, SY, 1600, ((0, "#101a33", 1), (.5, "#0a1020", 1), (1, "#05070d", 1)))
             + rg("hole", BX, BY, BR * 5, ((0, "#000", 1), (.2, "#000", 1), (.45, "#000", .6), (1, "#000", 0))))
    s = head("#05070d", extra)
    s.append(f'<rect width="{W}" height="{H}" fill="url(#ground)"/>')
    # stars, and near the hole smeared into short arcs around it
    st = []
    for _ in range(260):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        if math.hypot(x - SX, y - SY) < SR + 420: continue
        d = math.hypot(x - BX, y - BY)
        if d > 160:
            st.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.uniform(.4, 1.1):.2f}" fill="#fff" opacity="{rnd.uniform(.08, .4):.2f}"/>')
    s.append("".join(st))
    # the halo, and a faint fringe of fine rays off the limb (the eclipse's streamers, short and cold)
    s.append(f'<rect width="{W}" height="{H}" fill="url(#halo)"/>')
    rays = []
    for _ in range(900):
        a = rnd.uniform(0, 2 * math.pi)
        L = 30 + 200 * rnd.random() ** 3
        rays.append(f'<path d="{taper(SX + (SR - 4) * math.cos(a), SY + (SR - 4) * math.sin(a), a, L, rnd.uniform(.8, 2.2), rnd.uniform(-.03, .03))}" opacity="{rnd.uniform(.06, .25):.2f}"/>')
    s.append(f'<g fill="{pale}" filter="url(#b10)">{"".join(rays)}</g>')
    # the spikes, long and cold, the diagonals fainter
    s.append(f'<defs>{lg("ih", SX - 1100, 0, SX + 1100, 0, ((0, ice, 0), (.5, "#fff", .9), (1, ice, 0)))}'
             f'{lg("iv", 0, SY - 900, 0, SY + 900, ((0, ice, 0), (.5, "#fff", .9), (1, ice, 0)))}</defs>')
    s.append(f'<rect x="{SX - 1100}" y="{SY - 2}" width="2200" height="4" fill="url(#ih)" filter="url(#b3)"/>')
    s.append(f'<rect x="{SX - 2}" y="{SY - 900}" width="4" height="1800" fill="url(#iv)" filter="url(#b3)"/>')
    for a in (math.pi / 4, 3 * math.pi / 4):
        dx, dy = 520 * math.cos(a), 520 * math.sin(a)
        s.append(f'<line x1="{SX - dx:.0f}" y1="{SY - dy:.0f}" x2="{SX + dx:.0f}" y2="{SY + dy:.0f}" stroke="{pale}" stroke-width="2" opacity=".3" filter="url(#b3)"/>')
    # the disc: a white-hot glow, then the face, darker toward the limb, with a hard bright edge
    s.append(f'<circle cx="{SX}" cy="{SY}" r="{SR + 50}" fill="#fff" opacity=".55" filter="url(#b46)"/>')
    s.append(f'<circle cx="{SX}" cy="{SY}" r="{SR}" fill="url(#disc)"/>')
    s.append(f'<circle cx="{SX}" cy="{SY}" r="{SR + 6}" fill="none" stroke="#fff" stroke-width="26" opacity=".75" filter="url(#b18)"/>')
    s.append(f'<circle cx="{SX}" cy="{SY}" r="{SR + 30}" fill="none" stroke="{ice}" stroke-width="40" opacity=".35" filter="url(#b30)"/>')
    # Umbra Magna: the halo swallowed round it, its shadow, a thin photon ring, and the star's bent light as a bright
    # arc on its far side and a fainter one on the near side
    s.append(f'<circle cx="{BX}" cy="{BY}" r="{BR * 5}" fill="url(#hole)"/>')
    s.append(f'<circle cx="{BX}" cy="{BY}" r="{BR * 1.55:.1f}" fill="none" stroke="{pale}" stroke-width="1.2" opacity=".55"/>')
    s.append(f'<circle cx="{BX}" cy="{BY}" r="{BR * 1.55:.1f}" fill="none" stroke="{ice}" stroke-width="5" opacity=".25" filter="url(#b3)"/>')
    def arc(r, a0, a1, w, op, blur=None):
        x1, y1 = BX + r * math.cos(a0), BY + r * math.sin(a0)
        x2, y2 = BX + r * math.cos(a1), BY + r * math.sin(a1)
        f = f' filter="url(#{blur})"' if blur else ""
        return (f'<path d="M{x1:.1f} {y1:.1f} A{r:.1f} {r:.1f} 0 0 1 {x2:.1f} {y2:.1f}" fill="none" stroke="#fff" '
                f'stroke-width="{w}" stroke-linecap="round" opacity="{op}"{f}/>')
    far, near = ba, ba + math.pi
    s.append(arc(BR * 2.1, far - 1.0, far + 1.0, 7, .5, "b6"))
    s.append(arc(BR * 2.1, far - .85, far + .85, 2.4, .95))
    s.append(arc(BR * 1.75, near - .5, near + .5, 1.6, .55, "b1"))
    s.append(f'<circle cx="{BX}" cy="{BY}" r="{BR}" fill="#000"/>')
    return tail(s)


GROUNDS = {"firmament": firmament, "signal-fire": signal_fire, "meridian": meridian, "phosphor": phosphor, "radiant": radiant, "ignis": ignis}


def main():
    for k, f in GROUNDS.items():
        p = os.path.join(ENG, "src", "themes", f"{k}.svg")
        open(p, "w", encoding="utf-8").write(f())
        print(p, os.path.getsize(p) // 1024, "KB")


if __name__ == "__main__":
    main()
