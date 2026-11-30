#!/usr/bin/env python3
# THE CLUB WORLD CUP AND CLUB WORLD SHIELD THEMES' GROUNDS (30 November 2026), from the 1936 posters' own recipe
# (Avium Season Preview/build_qualifiers.py: COMPS, flutes(), octagons(), enhance(); build_covers.py):
#
#   src/themes/<cwc|cws>.svg              the ground behind the app: navy sky, the competition's own field spread over the
#                                         whole frame in one flat ink (the Cup's fluted lines flaring as they rise, the
#                                         Shield's octagon tiled edge to edge), light from the foot, sparks, a vignette
#
#   python3 design/cw-theme.py
#
# The match and full-time art (public/avium/banners/<cwc|cws>.png and <id>-line.png) is the Season Preview's.
import math, os, random

ENG = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
COMPS = {
    "cwc": {"title": "Club World Cup", "hi": "#ffe28c", "mid": "#d6a034", "lo": "#966216", "glow": "#ffc54a", "mark": "assets/mark_cwc.png"},
    "cws": {"title": "Club World Shield", "hi": "#f6f9ff", "mid": "#b8c4d8", "lo": "#707e98", "glow": "#d8e6ff", "mark": "assets/mark_cws_icon.png"},
}
W, H = 1440, 900
CX, AY = W / 2, H + 40          # the light rises from below the foot of the frame, where the posters stand the mark


def flutes(ink):
    out, i, x0 = [], 0, CX - 1300
    def x_at(x, y):
        t = (H + 40 - y) / (H + 80)
        return CX + (x - CX) * (1 + .85 * t ** 1.7)
    while x0 <= CX + 1300:
        pts = " L ".join(f"{x_at(x0, y):.1f} {y}" for y in range(H + 40, -41, -40))
        out.append(f'<path d="M {pts}" stroke="{ink}" stroke-width="{.8 if i % 4 else 1.6}" opacity="{.2 if i % 4 else .36}" fill="none"/>')
        x0 += 34; i += 1
    return "\n".join(out)


def octagons(ink):
    side = 44; per = side * (1 + math.sqrt(2)); r = side / (2 * math.sin(math.pi / 8))
    out = [f'<g stroke="{ink}" stroke-width="1.1" opacity=".3">']
    for i in range(-int(CX / per) - 2, int(CX / per) + 3):
        for j in range(-int(AY / per) - 2, 2):
            cx, cy = CX + i * per, AY + j * per
            pts = " ".join(f"{cx + r * math.cos(math.radians(22.5 + 45 * k)):.1f},{cy + r * math.sin(math.radians(22.5 + 45 * k)):.1f}" for k in range(8))
            fill = f' fill="{ink}" fill-opacity=".09"' if (i + j) % 2 == 0 else ' fill="none"'
            out.append(f'<polygon points="{pts}"{fill}/>')
    return "\n".join(out) + "</g>"


def field(comp, c):
    rnd = random.Random(1936)
    sparks = []
    for _ in range(80):     # in the open margins the app leaves: along the top bars and the foot
        x, y = rnd.uniform(0, W), (rnd.uniform(0, 90) if rnd.random() < .55 else H - rnd.uniform(0, 30))
        sparks.append(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="{rnd.uniform(.7, 2):.1f}" fill="url(#spark)" opacity="{rnd.uniform(.25, .8):.2f}"/>')
    art = flutes(c["mid"]) if comp == "cwc" else octagons(c["mid"])
    return f"""<svg xmlns="http://www.w3.org/2000/svg" width="{W}" height="{H}" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMax slice">
<defs>
  <radialGradient id="sky" cx=".5" cy="1" r="1.1"><stop offset="0" stop-color="#1a3cba"/><stop offset=".45" stop-color="#0b1c78"/><stop offset="1" stop-color="#030820"/></radialGradient>
  <radialGradient id="light" gradientUnits="userSpaceOnUse" cx="{CX}" cy="{AY}" r="900"><stop offset="0" stop-color="{c["glow"]}" stop-opacity=".26"/><stop offset=".4" stop-color="{c["glow"]}" stop-opacity=".07"/><stop offset="1" stop-color="{c["glow"]}" stop-opacity="0"/></radialGradient>
  <radialGradient id="spark"><stop offset="0" stop-color="#fff"/><stop offset=".4" stop-color="{c["hi"]}"/><stop offset="1" stop-color="{c["hi"]}" stop-opacity="0"/></radialGradient>
  <radialGradient id="vig" gradientUnits="userSpaceOnUse" cx="{CX}" cy="{H * .7}" r="1100"><stop offset=".55" stop-color="#020616" stop-opacity="0"/><stop offset="1" stop-color="#020616" stop-opacity=".4"/></radialGradient>
</defs>
<rect width="{W}" height="{H}" fill="url(#sky)"/>
{art}
<rect width="{W}" height="{H}" fill="url(#light)"/>
{chr(10).join(sparks)}
<rect width="{W}" height="{H}" fill="url(#vig)"/>
</svg>
"""


def main():
    os.makedirs(os.path.join(ENG, "src", "themes"), exist_ok=True)
    for comp, c in COMPS.items():
        p = os.path.join(ENG, "src", "themes", f"{comp}.svg")
        open(p, "w", encoding="utf-8").write(field(comp, c))
        print(p)


if __name__ == "__main__":
    main()
