"""Nikaido Izumiya, the N mark (second composition, src/nik-n2-ai.webp). Quantised to its three inks plus the blue
field, cleaned in label space, traced with potrace, recoloured to the Detroit scheme (Honolulu Blue lines, silver,
white), the AI eyes kept without their pupils. Label coordinates are 2x source px; constants are source px."""
import os, re, subprocess, sys, math
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from trace import render

os.chdir(os.path.dirname(os.path.abspath(__file__)))
S = 2
SRC = 'src/nik-n2-ai.webp'
PAL = [(255, 255, 255), (20, 55, 88), (183, 183, 187), (4, 108, 180)]   # as sampled from the AI image
W_, N_, G_, F_ = 0, 1, 2, 3                                              # white, navy line, silver, field
HONOLULU, SILVER, WHITE = '#0076b6', '#b0b7bc', '#ffffff'


def poly(P, k=S):
    return [(x * k, y * k) for x, y in P]


def mask(P, size):
    m = Image.new('L', size, 0); ImageDraw.Draw(m).polygon(poly(P), fill=255); return m


def paint(lab, m, v):
    return Image.composite(Image.new('L', lab.size, v), lab, m)


def is_(lab, *v):
    return lab.point(lambda x: 255 if x in v else 0)


def grow(m, px):
    box = m.getbbox()
    if not box: return m
    r = round(px * S); pad = r + 2
    box = (max(box[0] - pad, 0), max(box[1] - pad, 0), min(box[2] + pad, m.width), min(box[3] + pad, m.height))
    c = m.crop(box)
    for _ in range(r): c = c.filter(ImageFilter.MaxFilter(3))
    o = Image.new('L', m.size, 0); o.paste(c, box[:2]); return o


def labels():
    im = Image.open(SRC).convert('RGB')
    im = im.resize((im.width * S, im.height * S), Image.LANCZOS)
    p = Image.new('P', (1, 1)); p.putpalette(sum(map(list, PAL), []) * (256 // len(PAL)))
    q = im.quantize(palette=p, dither=Image.Dither.NONE)
    lab = Image.frombytes('L', q.size, bytes(v % len(PAL) for v in q.tobytes()))
    L = im.convert('L')
    # thin silver is anti-aliasing on a white edge, not silver: back to white or line by luminance
    g = is_(lab, G_)
    thin = ImageChops.subtract(g, g.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5)))
    light = L.point(lambda v: 255 if v > 150 else 0)
    lab = paint(lab, ImageChops.multiply(thin, light), W_)
    lab = paint(lab, ImageChops.subtract(thin, light), N_)
    # field: blue reachable from the corner. Field-blue pixels anywhere else are a line's anti-aliasing
    f = is_(lab, F_)
    ImageDraw.floodfill(f, (0, 0), 128)
    outside = f.point(lambda v: 255 if v == 128 else 0)
    lab = paint(lab, ImageChops.subtract(is_(lab, F_), outside), N_)
    # the pupils go; the AI's eyes otherwise stay
    for box in EYE_CLEAR:
        z = Image.new('L', lab.size, 0); ImageDraw.Draw(z).ellipse([v * S for v in box], fill=255)
        lab = paint(lab, ImageChops.multiply(z, is_(lab, N_, G_)), W_)
    return lab


EYE_CLEAR = [(553, 562, 564, 570), (620, 562, 631, 570)]   # the AI eyes' pupils, source px
MANE_LOW = (470, 598, 720, 692)             # the lower mane, source px: its white highlight slivers go to silver


def mane_slivers(lab, box=MANE_LOW, cap=2000):
    """White pieces lying wholly inside `box` that touch silver and are smaller than `cap` label px: the AI's
    highlight slivers inside the mane curls. The teeth touch only line, so they stay."""
    x0, y0, x1, y1 = [v * S for v in box]
    w = is_(lab, W_).crop((x0, y0, x1, y1))
    sil = grow(is_(lab, G_), 1).crop((x0, y0, x1, y1))
    out = Image.new('L', w.size, 0)
    px = w.load()
    for y in range(w.height):
        for x in range(w.width):
            if px[x, y] != 255: continue
            ImageDraw.floodfill(w, (x, y), 100)
            c = w.point(lambda v: 255 if v == 100 else 0)
            w = Image.composite(Image.new('L', w.size, 50), w, c); px = w.load()
            bb = c.getbbox(); n = c.histogram()[255]
            edge = bb[0] == 0 or bb[1] == 0 or bb[2] == w.width or bb[3] == w.height
            if not edge and n < cap and ImageChops.multiply(c, sil).getbbox():
                out = ImageChops.lighter(out, c)
    m = Image.new('L', lab.size, 0); m.paste(out, (x0, y0))
    return paint(lab, m, G_)


def show(lab, out, box=None, grid=None):
    cols = [(255, 255, 255), (0, 118, 182), (176, 183, 188), (40, 40, 48)]
    rgb = Image.new('RGB', lab.size)
    for i, c in enumerate(cols): rgb.paste(c, mask=is_(lab, i))
    if box: rgb = rgb.crop([v * S for v in box])
    if grid and box:
        d = ImageDraw.Draw(rgb)
        for x in range(box[0] - box[0] % grid + grid, box[2], grid):
            X = (x - box[0]) * S; d.line([(X, 0), (X, rgb.height)], fill=(255, 0, 0) if x % 50 == 0 else (0, 170, 0))
            if x % 50 == 0: d.text((X + 2, 2), str(x), fill=(255, 0, 0))
        for y in range(box[1] - box[1] % grid + grid, box[3], grid):
            Y = (y - box[1]) * S; d.line([(0, Y), (rgb.width, Y)], fill=(255, 0, 0) if y % 50 == 0 else (0, 170, 0))
            if y % 50 == 0: d.text((2, Y + 2), str(y), fill=(255, 0, 0))
    rgb.save(out)


def potrace(m, turd=40):
    m = m.filter(ImageFilter.GaussianBlur(2)).point(lambda v: 255 if v >= 128 else 0)
    f = 'tmp/n2.pbm'
    m.point(lambda v: 0 if v else 255).convert('1').save(f)
    svg = subprocess.run(['potrace', '-s', '-t', str(turd), '-a', '1.0', '-O', '0.3', '-o', '-', f],
                         capture_output=True, text=True, check=True).stdout
    g = re.search(r'(<g transform=.*?</g>)', svg, re.S)
    return g.group(1) if g else '<g></g>'


def svg_of(lab, extra=''):
    W, H = lab.size
    fig = ImageChops.invert(is_(lab, F_))
    layers = [(fig, WHITE), (is_(lab, G_, N_), SILVER), (is_(lab, N_), HONOLULU)]
    body = ''.join(potrace(m).replace('fill="#000000"', f'fill="{c}"') for m, c in layers)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">'
            f'{body}{extra}</svg>')


def badge(raw, out, fit=400, canvas=500):
    art = Image.open(raw).convert('RGBA')
    art = art.crop(art.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    k = fit / max(art.width, art.height)
    s = art.resize((round(art.width * k), round(art.height * k)), Image.LANCZOS)
    o = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    o.alpha_composite(s, ((canvas - s.width) // 2, (canvas - s.height) // 2))
    o.save(out)
    return s.size


if __name__ == '__main__':
    os.makedirs('tmp', exist_ok=True)
    lab = mane_slivers(labels())
    if 'face' in sys.argv:
        show(lab, 'tmp/n2-face.png', (500, 470, 690, 640), 10)
    if 'final' in sys.argv:
        svg = svg_of(lab)
        open('nikn2.svg', 'w').write(svg)
        render(svg, 'tmp/nikn2-raw.png', *lab.size)
        print('NIK-N2.png', badge('tmp/nikn2-raw.png', 'NIK-N2.png'))
