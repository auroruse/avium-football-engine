"""Nikaido Izumiya, the N mark. The AI composition (src/nik-n-ai.webp) is quantised to its three inks and repaired
in label space before tracing: the swoosh under the N goes, the N's left stem and diagonal are joined in one top,
and the tail is lifted so it comes up from behind that top and hooks over it into its flame cloud.
Label coordinates are 2x source px; constants are given in source px."""
import os, re, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from trace import render

os.chdir(os.path.dirname(os.path.abspath(__file__)))
S = 2
WHITE, BLUE, GREY = (255, 255, 255), (3, 118, 183), (186, 191, 197)
PAL = [WHITE, BLUE, GREY]
W_, B_, G_ = 0, 1, 2                       # labels
K, BOR = 10, 9                             # keyline and outer border widths, source px (measured)

# the tail's flame cloud as it sits in the AI image, outer white border included
CLOUD = [(278, 100), (512, 100), (512, 272), (472, 300), (436, 326), (406, 350), (380, 366), (352, 370), (296, 368),
         (266, 336), (266, 200)]
# the swoosh sweeping off the bottom of the left stem
SWOOSH = [(266, 628), (356, 628), (356, 642), (447, 648), (447, 768), (404, 772), (396, 800), (398, 860), (266, 860)]
# the swoosh hid the left edge of the komainu's foreleg: it gets its white border back
LEG_EDGE = [(438, 648), (447, 648), (447, 772), (436, 772)]
# the stem's new foot, cut on a slant like its head
FOOT = [(377.5, 560), (413.5, 560), (413.5, 650), (377.5, 676)]
# the cloud as cut for moving: up to its own bottom border, clear of the letter under it
CLOUD_CUT = [(278, 100), (512, 100), (512, 262), (470, 292), (434, 316), (400, 334), (370, 346), (340, 352),
             (296, 350), (270, 330), (270, 200)]


def poly(P, k=S):
    return [(x * k, y * k) for x, y in P]


def mask(P, size):
    m = Image.new('L', size, 0); ImageDraw.Draw(m).polygon(poly(P), fill=255); return m


def labels():
    im = Image.open('src/nik-n-ai.webp').convert('RGB')
    im = im.resize((im.width * S, im.height * S), Image.LANCZOS)
    p = Image.new('P', (1, 1)); p.putpalette(sum(map(list, PAL), []) * (256 // len(PAL)))
    q = im.quantize(palette=p, dither=Image.Dither.NONE)
    lab = Image.frombytes('L', q.size, bytes(v % len(PAL) for v in q.tobytes()))
    # anti-aliased edges between white and blue quantise to grey: thin grey goes back to white or blue
    g = lab.point(lambda v: 255 if v == G_ else 0)
    thin = ImageChops.subtract(g, g.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5)))
    light = im.convert('L').point(lambda v: 255 if v > 150 else 0)
    lab = paint(lab, ImageChops.multiply(thin, light), W_)
    return paint(lab, ImageChops.subtract(thin, light), B_)


def show(lab, out, box=None):
    rgb = Image.new('RGB', lab.size)
    for i, c in enumerate(PAL): rgb.paste(c, mask=lab.point(lambda v, i=i: 255 if v == i else 0))
    if box: rgb = rgb.crop([v * S for v in box])
    rgb.save(out)


def paint(lab, m, v):
    return Image.composite(Image.new('L', lab.size, v), lab, m)


def grow(m, px):
    """Dilate a mask by px source pixels: repeated 3x3 max filters (each grows 1 label px), on a cropped box."""
    box = m.getbbox()
    if not box: return m
    r = round(px * S); pad = r + 2
    box = (max(box[0] - pad, 0), max(box[1] - pad, 0), min(box[2] + pad, m.width), min(box[3] + pad, m.height))
    c = m.crop(box)
    for _ in range(r): c = c.filter(ImageFilter.MaxFilter(3))
    o = Image.new('L', m.size, 0); o.paste(c, box[:2]); return o


def gridshow(lab, out, box, step=10):
    show(lab, out, box)
    im = Image.open(out); d = ImageDraw.Draw(im)
    for x in range(box[0] - box[0] % step + step, box[2], step):
        X = (x - box[0]) * S; d.line([(X, 0), (X, im.height)], fill=(255, 0, 0) if x % 50 == 0 else (0, 170, 0))
        if x % 50 == 0: d.text((X + 2, 2), str(x), fill=(0, 0, 0))
    for y in range(box[1] - box[1] % step + step, box[3], step):
        Y = (y - box[1]) * S; d.line([(0, Y), (im.width, Y)], fill=(255, 0, 0) if y % 50 == 0 else (0, 170, 0))
        if y % 50 == 0: d.text((2, Y + 2), str(y), fill=(0, 0, 0))
    im.save(out)


# ---- the N's top-left, rebuilt: stem and diagonal joined under one pointed head ----
# fill edges measured off the AI letter: stem 377.5-413.5; diagonal slope 0.7 px/px, fill 480.5-547.5 at y 380
def dl(y): return 480.5 + 0.7 * (y - 380)
def dr(y): return 547.5 + 0.7 * (y - 380)
CAP_Y = 280                                 # the head's cut runs up at 45 degrees from the stem's left edge here
def cap(y): return 377.5 + (CAP_Y - y)
PEAK_Y = (377.5 + CAP_Y - 547.5 + 0.7 * 380) / 1.7
PEAK = (cap(PEAK_Y), PEAK_Y)
CROTCH_Y = (413.5 - 480.5) / 0.7 + 380
STEM_TOP = [(377.5, CAP_Y), (377.5, 430), (413.5, 430), (413.5, CAP_Y - 36)]
DIAG_TOP = [(413.5, CAP_Y - 36), PEAK, (dr(430), 430), (dl(430), 430), (413.5, CROTCH_Y)]
COUNTER = [(413.5, CROTCH_Y), (dl(430), 430), (413.5, 430)]
ZONE_Y = 372                                # the rebuilt top is painted above this line only

# the tail: up from behind the diagonal's right edge, over the head, into the cloud
BAND = [(478, 312), (494, 262), (486, 230), (460, 216), (428, 218), (398, 228), (372, 226)]
BAND_W = 26
CLOUD_K = 0.8
CLOUD_AT = (241, 55)                        # where the cloud's box corner lands


def background(lab, seal=0):
    """Blue reachable from the image border: the field, as opposed to keylines. `seal` thickens the white first
    (source px), so pinholes in the outer border do not let the field run into the lines inside."""
    blue = lab.point(lambda v: 255 if v == B_ else 0)
    bg = ImageChops.subtract(blue, grow(lab.point(lambda v: 255 if v != B_ else 0), seal)) if seal else blue.copy()
    ImageDraw.floodfill(bg, (0, 0), 128)
    bg = bg.point(lambda v: 255 if v == 128 else 0)
    return ImageChops.multiply(grow(bg, seal), blue) if seal else bg


def cloud_patch(lab):
    """The cloud cut from the AI image: its pixels resampled from the source (so lines keep their weight when
    scaled) and requantised, with its figure mask (inside the polygon, not field)."""
    m = ImageChops.subtract(mask(CLOUD_CUT, lab.size), background(lab))
    box = mask(CLOUD_CUT, lab.size).getbbox()
    im = Image.open('src/nik-n-ai.webp').convert('RGB')
    im = im.resize((im.width * S, im.height * S), Image.LANCZOS).crop(box)
    sz = (round(im.width * CLOUD_K), round(im.height * CLOUD_K))
    im = im.resize(sz, Image.LANCZOS)
    p = Image.new('P', (1, 1)); p.putpalette(sum(map(list, PAL), []) * (256 // len(PAL)))
    q = im.quantize(palette=p, dither=Image.Dither.NONE)
    patch = Image.frombytes('L', q.size, bytes(v % len(PAL) for v in q.tobytes()))
    fig = m.crop(box).resize(sz, Image.BILINEAR).point(lambda v: 255 if v >= 128 else 0)
    return patch, fig


def shape(lab, S_, avoid=None, zone=None):
    """A letter-style stroke: white fill, blue keyline, white outer border (not painted into `avoid`), all of it
    painted only inside `zone`, so a stroke can run on into the traced letter without a keyline across the join."""
    z = (lambda m: ImageChops.multiply(m, zone)) if zone is not None else (lambda m: m)
    border = grow(S_, K + BOR)
    if avoid is not None: border = ImageChops.subtract(border, avoid)
    lab = paint(lab, z(border), W_)
    lab = paint(lab, z(grow(S_, K)), B_)
    return paint(lab, z(S_), W_)


def band_mask(size, pts=BAND, w=BAND_W, clip=None):
    from geo import smooth
    m = Image.new('L', size, 0); d = ImageDraw.Draw(m)
    sm = smooth(pts, 40); r = w * S / 2
    for x, y in sm: d.ellipse([x * S - r, y * S - r, x * S + r, y * S + r], fill=255)
    if clip is not None: m = ImageChops.multiply(m, clip)
    return m


def build():
    lab = labels()
    sz = lab.size
    patch, fig = cloud_patch(lab)
    lab = paint(lab, mask(CLOUD, sz), B_)                  # cloud out
    zone = Image.new('L', sz, 0); ImageDraw.Draw(zone).rectangle([0, 0, sz[0], ZONE_Y * S], fill=255)
    lab = paint(lab, ImageChops.multiply(mask(COUNTER, sz), zone), G_)   # the counter's apex, grey as below it
    lab = shape(lab, band_mask(sz))                         # the tail, behind the letter
    top = ImageChops.lighter(mask(STEM_TOP, sz), mask(DIAG_TOP, sz))
    lab = shape(lab, top, mask(COUNTER, sz), zone)
    front = Image.new('L', sz, 0); ImageDraw.Draw(front).rectangle([0, 0, 470 * S, 262 * S], fill=255)
    lab = shape(lab, band_mask(sz), zone=front)             # ... and over the head
    # the swoosh goes; the stem gets a foot
    sw = mask(SWOOSH, sz)
    lab = paint(lab, sw, B_)
    lab = paint(lab, mask(LEG_EDGE, sz), W_)
    lab = shape(lab, mask(FOOT, sz), zone=ImageChops.lighter(sw, ImageChops.subtract(
        mask([(340, 600), (440, 600), (440, 700), (340, 700)], sz), mask([(413.5, 600), (440, 600), (440, 640), (413.5, 640)], sz))))
    # the cloud back in, its own border round it
    at = (CLOUD_AT[0] * S, CLOUD_AT[1] * S)
    fm = Image.new('L', sz, 0); fm.paste(fig, at)
    lab = paint(lab, grow(fm, 2), W_)
    full = Image.new('L', sz, 0); full.paste(patch, at)
    lab = Image.composite(full, lab, fm)
    return lab


if __name__ == '__main__':
    lab = build()
    gridshow(lab, 'tmp/n-b1.png', (220, 40, 620, 440))


def potrace(m, turd=60):
    """Trace a mask (255 = ink) at label resolution; returns svg groups in label px."""
    m = m.filter(ImageFilter.GaussianBlur(2)).point(lambda v: 255 if v >= 128 else 0)
    m.point(lambda v: 0 if v else 255).convert('1').save('tmp/nl.pbm')
    svg = subprocess.run(['potrace', '-s', '-t', str(turd), '-a', '1.0', '-O', '0.3', '-o', '-', 'tmp/nl.pbm'],
                         capture_output=True, text=True, check=True).stdout
    g = re.search(r'(<g transform=.*?</g>)', svg, re.S)
    return g.group(1) if g else '<g></g>'


def hexc(c): return '#%02x%02x%02x' % c


def svg_of(lab):
    bg = background(lab, 3)
    fig = ImageChops.invert(bg)
    layers = [(fig, WHITE), (lab.point(lambda v: 255 if v == G_ else 0), GREY),
              (ImageChops.subtract(lab.point(lambda v: 255 if v == B_ else 0), bg), BLUE)]
    W2, H2 = lab.size
    body = ''.join(potrace(m).replace('fill="#000000"', f'fill="{hexc(c)}"') for m, c in layers)
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W2} {H2}" width="{W2}" height="{H2}">'
            + body + '</svg>')


def badge(raw, out, fit=400, canvas=500):
    art = Image.open(raw).convert('RGBA')
    art = art.crop(art.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    k = fit / max(art.width, art.height)
    s = art.resize((round(art.width * k), round(art.height * k)), Image.LANCZOS)
    o = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    o.alpha_composite(s, ((canvas - s.width) // 2, (canvas - s.height) // 2))
    o.save(out)
    return s.size


if __name__ == '__main__' and 'final' in sys.argv:
    svg = svg_of(build())
    open('nikn.svg', 'w').write(svg)
    render(svg, 'tmp/nikn-raw.png', 2048, 2048)
    print('NIK-N.png', badge('tmp/nikn-raw.png', 'NIK-N.png'))
