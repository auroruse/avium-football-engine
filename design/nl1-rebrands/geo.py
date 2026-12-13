"""Construction kit for rebuilt marks: one tapered-line profile, true spirals and a single curl unit, so every
line and curl in a badge shares one weight and one shape."""
import math


def bez(p0, p1, p2, p3, n=48):
    return [((1 - t) ** 3 * p0[0] + 3 * (1 - t) ** 2 * t * p1[0] + 3 * (1 - t) * t * t * p2[0] + t ** 3 * p3[0],
             (1 - t) ** 3 * p0[1] + 3 * (1 - t) ** 2 * t * p1[1] + 3 * (1 - t) * t * t * p2[1] + t ** 3 * p3[1])
            for t in (i / n for i in range(n + 1))]


def chain(*segs):
    """Join cubic segments given as (p0, p1, p2, p3) tuples; each segment starts where the last ended."""
    pts = []
    for s in segs:
        b = bez(*s)
        pts += b if not pts else b[1:]
    return pts


def smooth(pts, n=16):
    """Catmull-Rom through the given points."""
    if len(pts) < 3: return pts
    P = [pts[0]] + list(pts) + [pts[-1]]
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for j in range(n):
            t = j / n
            out.append(tuple(0.5 * (2 * p1[k] + (-p0[k] + p2[k]) * t + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t
                                    + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t ** 3) for k in (0, 1)))
    out.append(pts[-1])
    return out


def _poly(pts):
    return 'M' + ' L'.join(f'{x:.2f},{y:.2f}' for x, y in pts) + 'Z'


def taper(pts, w, ends='both', bias=0.5):
    """A filled stroke along `pts`, width w at its widest. ends: 'both' points at both ends; 'start' a point at
    the start and full width at the end (rounded); 'end' the reverse. One profile everywhere."""
    n = len(pts)
    L = [0.0]
    for i in range(1, n): L.append(L[-1] + math.dist(pts[i - 1], pts[i]))
    T = L[-1] or 1
    left, right = [], []
    for i, (x, y) in enumerate(pts):
        a = pts[max(i - 1, 0)]; b = pts[min(i + 1, n - 1)]
        dx, dy = b[0] - a[0], b[1] - a[1]; d = math.hypot(dx, dy) or 1
        nx, ny = -dy / d, dx / d
        t = L[i] / T
        if ends == 'both': f = math.sin(math.pi * (t ** (math.log(0.5) / math.log(bias)))) ** 0.7
        elif ends == 'start': f = math.sin(0.5 * math.pi * t) ** 0.7
        else: f = math.sin(0.5 * math.pi * (1 - t)) ** 0.7
        h = w * f / 2
        left.append((x + nx * h, y + ny * h)); right.append((x - nx * h, y - ny * h))
    return _poly(left + right[::-1])


def spiral(cx, cy, r, turns=1.5, a0=0.0, cw=True, r_in=0.18):
    """Archimedean spiral from radius r at angle a0 inward to r*r_in; returns the centreline points."""
    n = int(64 * turns)
    s = 1 if cw else -1
    return [(cx + (r - (r - r * r_in) * i / n) * math.cos(a0 + s * 2 * math.pi * turns * i / n),
             cy + (r - (r - r * r_in) * i / n) * math.sin(a0 + s * 2 * math.pi * turns * i / n)) for i in range(n + 1)]


def curl(cx, cy, r, ang, fill, line, W, tail=2.4, cw=True, bend=0.7):
    """The curl unit, a tomoe-like comma: a disc of radius r whose body sweeps out into a tapered tail pointing at
    angle `ang` (radians), bending to one side by `bend` x r; outlined by a white band W wide, with a white spiral
    of the same weight inside the disc. Returns svg markup."""
    ux, uy = math.cos(ang), math.sin(ang)
    s = 1 if cw else -1
    px, py = -uy * s, ux * s
    L = r * (1 + tail)
    tip = (cx + ux * L + px * r * bend, cy + uy * L + py * r * bend)
    c1 = (cx + ux * L * 0.35, cy + uy * L * 0.35)
    c2 = (cx + ux * L * 0.7 + px * r * bend * 0.6, cy + uy * L * 0.7 + py * r * bend * 0.6)
    body = (f'<path d="{taper(bez((cx, cy), c1, c2, tip, 64), 2 * r, "end")}"/>'
            f'<circle cx="{cx:.2f}" cy="{cy:.2f}" r="{r:.2f}"/>')
    sp = spiral(cx, cy, r * 0.6, 1.25, ang + math.pi * 0.5 * s, cw, 0.12)
    spd = 'M' + ' L'.join(f'{x:.2f},{y:.2f}' for x, y in sp)
    return (f'<g fill="{line}" stroke="{line}" stroke-width="{2 * W}" stroke-linejoin="round">{body}</g>'
            f'<g fill="{fill}">{body}</g>'
            f'<path d="{spd}" fill="none" stroke="{line}" stroke-width="{W:.2f}" stroke-linecap="round"/>')


def flame(base, tip, width, curve, fill, line, W, peak=0.3, curve2=None):
    """A flame tongue on one smooth curve from base to tip, `curve` bending it sideways (px) near the base and
    `curve2` near the tip (opposite signs give an S), widest at `peak` of its length, outlined W."""
    bx, by = base; tx, ty = tip
    dx, dy = tx - bx, ty - by; d = math.hypot(dx, dy)
    nx, ny = -dy / d, dx / d
    if curve2 is None: curve2 = curve
    c1 = (bx + dx * 0.33 + nx * curve, by + dy * 0.33 + ny * curve)
    c2 = (bx + dx * 0.66 + nx * curve2, by + dy * 0.66 + ny * curve2)
    shape = taper(bez(base, c1, c2, tip, 64), width, 'both', peak)
    return (f'<path d="{shape}" fill="{line}" stroke="{line}" stroke-width="{2 * W}" stroke-linejoin="round"/>'
            f'<path d="{shape}" fill="{fill}"/>')
