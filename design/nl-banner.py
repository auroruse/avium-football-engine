#!/usr/bin/env python3
# THE NATIONS LEAGUE THEME'S MATCH ART (public/avium/banners/natl.png and natl-line.png): the logo beside "nations league"
# in lower case Instrument Sans Bold, in the logo's four colours, under the house outline (white, with an ink keyline).
# The logo spans exactly from the top of the first line's ink to the last line's baseline; stacked lines share a left edge.
#
#   "../Avium Season Preview/venv/bin/python" design/nl-banner.py
#
# Needs Chrome and the network (the face comes from Google Fonts).
import os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); ENG = os.path.dirname(HERE)
sys.path.insert(0, os.path.join(ENG, "..", "Avium Season Preview")); sys.argv = sys.argv[:1]
from PIL import Image, ImageChops, ImageDraw
import build_lockups as bl

FS = 400                                                     # drawn large, scaled once
FONT = "https://fonts.googleapis.com/css2?family=Instrument+Sans:wdth,wght@75..100,400..700&display=block"
STOPS = [(0, (45, 187, 104)), (.34, (240, 150, 92)), (.66, (217, 92, 95)), (1, (65, 153, 180))]
INK = (18, 20, 27)
OUT = {"natl": dict(h=220, r=6), "natl-line": dict(h=125, r=4)}


def word(s):
    """One line of the name as an alpha mask, with the row its baseline falls on."""
    W, H, base = 3600, 700, 500
    svg = (f'<!doctype html><meta charset=utf-8><link rel=stylesheet href="{FONT}"><style>body{{margin:0;background:transparent}}</style>'
           f'<svg width="{W}" height="{H}"><text x="60" y="{base}" font-family="Instrument Sans" font-weight="700" font-size="{FS}" '
           f'letter-spacing="2">{s}</text></svg>')
    with tempfile.TemporaryDirectory() as d:
        page, raw = os.path.join(d, "p.html"), os.path.join(d, "r.png")
        open(page, "w", encoding="utf-8").write(svg)
        subprocess.run([bl.CHROME, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--default-background-color=00000000",
                        f"--window-size={W},{H}", "--virtual-time-budget=20000", f"--screenshot={raw}", "file://" + page],
                       check=True, capture_output=True, timeout=90)
        a = Image.open(raw).convert("RGBA").getchannel("A")
    box = a.point(lambda v: 255 if v > 20 else 0).getbbox()
    return a.crop(box), base - box[1]                         # mask cut to ink, baseline measured from its top


def mark():
    """The logo without its white ground, cut to its ink."""
    im = Image.open(os.path.join(ENG, "public", "avium", "leagues", "Nations League.png")).convert("RGBA")
    px = im.load()
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]; m = min(r, g, b)
            if m > 236: px[x, y] = (r, g, b, round(a * max(0, (250 - m) / 14)))
    return im.crop(im.getchannel("A").point(lambda v: 255 if v > 20 else 0).getbbox())


def ramp(w, h):
    row = Image.new("RGB", (w, 1))
    for x in range(w):
        t = x / max(1, w - 1)
        for (a, ca), (b, cb) in zip(STOPS, STOPS[1:]):
            if a <= t <= b:
                k = (t - a) / (b - a); row.putpixel((x, 0), tuple(round(ca[i] + (cb[i] - ca[i]) * k) for i in range(3))); break
    return row.resize((w, h))


def outlined(art, r, text_from):
    """White outline r px with an ink keyline inside it. The lettering (right of text_from) takes half of both inside its
    counters, which the full width would close."""
    k = max(1, round(r * .3)); pad = r + k + 2
    a = Image.new("L", (art.width + 2 * pad, art.height + 2 * pad), 0)
    a.paste(art.getchannel("A").point(lambda v: 255 if v > 90 else 0), (pad, pad))
    inner = a.point(lambda v: 0 if v else 255); ImageDraw.floodfill(inner, (0, 0), 0)
    ImageDraw.Draw(inner).rectangle([0, 0, pad + text_from - 1, a.height], fill=0)
    out = Image.new("RGBA", a.size, (255, 255, 255, 0))
    for colour, wide, thin in (((255, 255, 255), r + k, max(2, r // 2) + 1), (INK, k, 1)):
        g = ImageChops.lighter(ImageChops.subtract(bl.grow(a, wide), inner), ImageChops.multiply(bl.grow(a, thin), inner))
        layer = Image.new("RGBA", a.size, colour + (0,)); layer.putalpha(g); out.alpha_composite(layer)
    out.alpha_composite(art, (pad, pad))
    return out.crop(out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox())


def build(name, lines, step, gap):
    words = [word(s) for s in lines]
    tops = [i * step - base for i, (m, base) in enumerate(words)]   # each mask's top, the first baseline at 0
    top, bottom = tops[0], (len(words) - 1) * step                  # the first line's ink top to the last baseline
    below = max(t + m.height for t, (m, _) in zip(tops, words))
    logo = mark(); lh = bottom - top; logo = logo.resize((round(logo.width * lh / logo.height), lh), Image.LANCZOS)
    tx = logo.width + gap; tw = max(m.width for m, _ in words)
    art = Image.new("RGBA", (tx + tw, below - top), (0, 0, 0, 0)); art.alpha_composite(logo, (0, 0))
    mask = Image.new("L", art.size, 0)
    for t, (m, _) in zip(tops, words): mask.paste(ImageChops.lighter(mask.crop((tx, t - top, tx + m.width, t - top + m.height)), m), (tx, t - top))
    colour = Image.new("RGBA", art.size, (0, 0, 0, 0)); colour.paste(ramp(tw, art.height), (tx, 0)); colour.putalpha(mask)
    art.alpha_composite(colour)
    o = OUT[name]; k = max(1, round(o["r"] * .3)); inside = o["h"] - 2 * (o["r"] + k)
    f = inside / art.height
    small = art.resize((round(art.width * f), inside), Image.LANCZOS)
    out = outlined(small, o["r"], round((tx - gap / 2) * f))
    p = os.path.join(ENG, "public", "avium", "banners", name + ".png"); out.save(p); print(name, out.size)


if __name__ == "__main__":
    build("natl", ["nations", "league"], round(FS * .86), round(FS * .34))
    build("natl-line", ["nations league"], 0, round(FS * .30))
