#!/usr/bin/env python3
# THE NICHIRIN THEME'S GROUNDS (1 December 2026). The eclipse of the Nichirin session's ground (Avium Season Preview:
# build_nichirin.py, nichirin/ground.svg) kept where it stands, the ring off the top right with the flare low on it, and
# redrawn as a real one at the user's ask ("Make the eclipse bg more glowy, cool, realistic, aura"): the moon a black disc
# with a faint earthshine, a hot thin limb over a crimson chromosphere, the corona in tapered streamers bunched the way a
# solar corona's are, blurred in two passes for its pearly glow, the flare a diamond ring with its bloom and spikes, and a
# wide aura in the competition's colours. One ground a competition, since the chrome follows it:
#   src/themes/nichirin.svg (NL1, and the ANCC), nichirin-nl2.svg, nichirin-stsc.svg
#
#   python3 design/nichirin-theme.py
import math, os, random

ENG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, H = 1440, 900
CX, CY, R = 1160, 170, 520                     # the ring, as the Nichirin session placed it
FA = math.atan2(614 - CY, 904 - CX)             # the flare's angle on the ring (its ground put it at 904, 614)
INK = "#07060a"
PAL = {"": ("#dfe9ff", "#ff3a3a", "#ba0028"), "-nl2": ("#e6f0ff", "#4f86ff", "#14309c"), "-stsc": ("#fff1c4", "#f0a830", "#b8661a")}


def pt(r, a):
    return CX + r * math.cos(a), CY + r * math.sin(a)


def streamers(rnd, n, lo, hi, base):
    """Tapered rays off the limb. Their density and length swell in four lobes (the helmet streamers of a real corona)
    and grow toward the flare, so the light gathers where the ring is lit from."""
    out = []
    ph = rnd.uniform(0, math.pi)
    for _ in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        lobe = .55 + .45 * math.cos(4 * a + ph) ** 2
        near = math.exp(-((math.atan2(math.sin(a - FA), math.cos(a - FA))) ** 2) / .5)
        if rnd.random() > .35 + .65 * lobe: continue
        L = (lo + (hi - lo) * rnd.random() ** 2.2) * (.7 + .6 * lobe + .8 * near)
        w = base * (.5 + rnd.random()) * (1 + near)
        r0 = R - 4
        da = w / r0
        x1, y1 = pt(r0, a - da); x2, y2 = pt(r0, a + da)
        bend = rnd.uniform(-.04, .04)
        xm, ym = pt(r0 + L * .55, a + bend * .5)
        xt, yt = pt(r0 + L, a + bend)
        out.append(f'<path d="M{x1:.1f} {y1:.1f} Q{xm:.1f} {ym:.1f} {xt:.1f} {yt:.1f} Q{xm:.1f} {ym:.1f} {x2:.1f} {y2:.1f}Z" opacity="{.35 + .65 * rnd.random():.2f}"/>')
    return "".join(out)


def ground(c1, c2, c3):
    rnd = random.Random(1936)
    fx, fy = pt(R, FA)
    s = [f'<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMaxYMin slice">', "<defs>"]
    big = 'filterUnits="userSpaceOnUse" x="-400" y="-900" width="2400" height="2400"'
    s += [f'<filter id="b2" {big}><feGaussianBlur stdDeviation="2.2"/></filter>',
          f'<filter id="b3" {big}><feGaussianBlur stdDeviation="3.4"/></filter>',
          f'<filter id="b6" {big}><feGaussianBlur stdDeviation="6"/></filter>',
          f'<filter id="b18" {big}><feGaussianBlur stdDeviation="18"/></filter>',
          f'<filter id="b46" {big}><feGaussianBlur stdDeviation="46"/></filter>',
          # the aura: the competition's colours rising off the ring and falling away into the ink
          f'<radialGradient id="aura" gradientUnits="userSpaceOnUse" cx="{CX}" cy="{CY}" r="1250">'
          f'<stop offset="{R / 1250:.3f}" stop-color="{c1}" stop-opacity=".5"/><stop offset="{(R + 40) / 1250:.3f}" stop-color="{c2}" stop-opacity=".3"/>'
          f'<stop offset="{(R + 190) / 1250:.3f}" stop-color="{c3}" stop-opacity=".2"/><stop offset="{(R + 420) / 1250:.3f}" stop-color="{c3}" stop-opacity=".07"/>'
          f'<stop offset="1" stop-color="{c3}" stop-opacity="0"/></radialGradient>',
          # the corona's light by distance off the limb: white, then pale, then the competition's bright and deep
          f'<radialGradient id="cor" gradientUnits="userSpaceOnUse" cx="{CX}" cy="{CY}" r="{R + 460}">'
          f'<stop offset="{(R - 6) / (R + 460):.3f}" stop-color="#ffffff" stop-opacity=".95"/><stop offset="{(R + 30) / (R + 460):.3f}" stop-color="{c1}" stop-opacity=".7"/>'
          f'<stop offset="{(R + 120) / (R + 460):.3f}" stop-color="{c2}" stop-opacity=".32"/><stop offset="{(R + 280) / (R + 460):.3f}" stop-color="{c3}" stop-opacity=".12"/>'
          f'<stop offset="1" stop-color="{c3}" stop-opacity="0"/></radialGradient>',
          # the flare's side of the ring is the lit one
          f'<radialGradient id="lit" gradientUnits="userSpaceOnUse" cx="{fx:.0f}" cy="{fy:.0f}" r="760"><stop offset="0" stop-color="#fff" stop-opacity="1"/>'
          f'<stop offset=".45" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity=".18"/></radialGradient>',
          f'<mask id="litm" maskUnits="userSpaceOnUse" x="0" y="-900" width="{W}" height="2400"><rect x="0" y="-900" width="{W}" height="2400" fill="url(#lit)"/></mask>',
          # the moon: black, with the faintest earthshine toward the flare
          f'<radialGradient id="moon" gradientUnits="userSpaceOnUse" cx="{CX + (fx - CX) * .35:.0f}" cy="{CY + (fy - CY) * .35:.0f}" r="{R * 1.2:.0f}">'
          f'<stop offset="0" stop-color="#0f0d14"/><stop offset=".7" stop-color="#08070b"/><stop offset="1" stop-color="#030205"/></radialGradient>',
          f'<radialGradient id="bloom" gradientUnits="userSpaceOnUse" cx="{fx:.1f}" cy="{fy:.1f}" r="300"><stop offset="0" stop-color="#fff" stop-opacity="1"/>'
          f'<stop offset=".08" stop-color="#fff" stop-opacity=".85"/><stop offset=".25" stop-color="{c1}" stop-opacity=".45"/><stop offset=".6" stop-color="{c2}" stop-opacity=".14"/>'
          f'<stop offset="1" stop-color="{c3}" stop-opacity="0"/></radialGradient>',
          f'<linearGradient id="spH" gradientUnits="userSpaceOnUse" x1="{fx - 380:.0f}" y1="0" x2="{fx + 380:.0f}" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/>'
          f'<stop offset=".5" stop-color="#fff" stop-opacity=".95"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
          f'<linearGradient id="spV" gradientUnits="userSpaceOnUse" x1="0" y1="{fy - 300:.0f}" x2="0" y2="{fy + 300:.0f}"><stop offset="0" stop-color="#fff" stop-opacity="0"/>'
          f'<stop offset=".5" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>',
          f'<radialGradient id="vig" gradientUnits="userSpaceOnUse" cx="{CX - 80}" cy="{CY + 160}" r="1500"><stop offset=".45" stop-color="#000" stop-opacity="0"/>'
          f'<stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>',
          "</defs>", f'<rect width="{W}" height="{H}" fill="{INK}"/>']
    # faint stars in the dark away from the glow
    st = []
    for _ in range(140):
        x, y = rnd.uniform(0, W), rnd.uniform(0, H)
        d = math.hypot(x - CX, y - CY)
        if d < R + 220: continue
        st.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.uniform(.4, 1.1):.2f}" fill="#fff" opacity="{rnd.uniform(.08, .4):.2f}"/>')
    s.append("".join(st))
    s.append(f'<rect width="{W}" height="{H}" fill="url(#aura)"/>')
    # the corona: a wide soft glow, then the streamers in two blurs, the long faint ones under the short bright ones
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R + 30}" fill="none" stroke="url(#cor)" stroke-width="110" opacity=".5" filter="url(#b46)"/>')
    s.append(f'<g mask="url(#litm)"><g fill="url(#cor)" filter="url(#b18)" opacity=".6">{streamers(rnd, 420, 120, 520, 9)}</g>')
    s.append(f'<g fill="url(#cor)" filter="url(#b3)" opacity=".8">{streamers(rnd, 620, 40, 300, 3.2)}</g>')
    s.append(f'<g fill="url(#cor)" filter="url(#b2)" opacity=".9">{streamers(rnd, 520, 14, 120, 1.8)}</g></g>')
    # the inner corona's ring of light hugging the limb
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R + 8}" fill="none" stroke="{c1}" stroke-width="22" opacity=".42" filter="url(#b18)" mask="url(#litm)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R + 2}" fill="none" stroke="#fff" stroke-width="5" opacity=".85" filter="url(#b6)" mask="url(#litm)"/>')
    # the moon over it all, its limb a hot white line over the chromosphere's crimson, with a few prominences
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R}" fill="url(#moon)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R + .5}" fill="none" stroke="{c2}" stroke-width="3.2" opacity=".75" filter="url(#b2)"/>')
    s.append(f'<circle cx="{CX}" cy="{CY}" r="{R + .5}" fill="none" stroke="#fff" stroke-width="1.3" opacity=".9" mask="url(#litm)"/>')
    pr = []
    for _ in range(9):
        a = FA + rnd.uniform(-1.1, 1.1)
        h = rnd.uniform(6, 22); w = rnd.uniform(.006, .02)
        x1, y1 = pt(R, a - w); x2, y2 = pt(R, a + w); xt, yt = pt(R + h, a + rnd.uniform(-w, w))
        pr.append(f'<path d="M{x1:.1f} {y1:.1f} Q{xt:.1f} {yt:.1f} {x2:.1f} {y2:.1f}Z" fill="{c2}" opacity="{rnd.uniform(.5, .9):.2f}"/>')
    s.append(f'<g filter="url(#b2)">{"".join(pr)}</g>')
    # the diamond ring: the bead, its bloom, and the spikes off it
    s.append(f'<circle cx="{fx:.1f}" cy="{fy:.1f}" r="300" fill="url(#bloom)" opacity=".9"/>')
    s.append(f'<circle cx="{fx:.1f}" cy="{fy:.1f}" r="46" fill="#fff" opacity=".8" filter="url(#b18)"/>')
    s.append(f'<rect x="{fx - 380:.1f}" y="{fy - 1.4:.1f}" width="760" height="2.8" fill="url(#spH)" filter="url(#b2)"/>')
    s.append(f'<rect x="{fx - 1.2:.1f}" y="{fy - 300:.1f}" width="2.4" height="600" fill="url(#spV)" filter="url(#b2)"/>')
    for k in (1, 3):
        a = math.pi / 4 * k
        dx, dy = 150 * math.cos(a), 150 * math.sin(a)
        s.append(f'<line x1="{fx - dx:.1f}" y1="{fy - dy:.1f}" x2="{fx + dx:.1f}" y2="{fy + dy:.1f}" stroke="#fff" stroke-width="1.4" opacity=".35" filter="url(#b2)"/>')
    s.append(f'<circle cx="{fx:.1f}" cy="{fy:.1f}" r="11" fill="#fff" filter="url(#b2)"/>')
    s.append(f'<rect width="{W}" height="{H}" fill="url(#vig)"/>')
    s.append("</svg>")
    return "\n".join(s) + "\n"


def main():
    for k, pal in PAL.items():
        p = os.path.join(ENG, "src", "themes", f"nichirin{k}.svg")
        open(p, "w", encoding="utf-8").write(ground(*pal))
        print(p, os.path.getsize(p) // 1024, "KB")


if __name__ == "__main__":
    main()
