"""Nikaido Izumiya, rebuilt. The AI komainu (src/nik-ai.webp) supplies only the body's outline and the placement of
parts. Tail, mane, face, every interior line and the roundel are constructed (geo.py), on one line weight.
Coordinates are AI-image px (1024); the SVG renders at 2x."""
import os, re, subprocess, math, sys
from PIL import Image, ImageDraw, ImageFilter, ImageChops
from geo import bez, chain, smooth, taper, spiral, curl, flame
from trace import trace, render, finish

os.chdir(os.path.dirname(os.path.abspath(__file__)))
BLUE, GREY, BLACK, WHITE = '#3a5f8a', '#999999', '#111111', '#ffffff'
W = 6.5                                         # the one white line weight
RC, RR = (797, 758), 145                        # the roundel: centre and outer radius

TAIL_ZONE = [(100, 80), (420, 80), (420, 400), (330, 425), (270, 460), (225, 500), (160, 515), (100, 515)]
HEAD_ZONE = [(650, 140), (930, 140), (930, 398), (800, 398), (790, 394), (715, 394), (700, 260)]
MANE_ZONE = [(495, 190), (610, 165), (690, 185), (712, 250), (705, 335), (725, 420), (705, 480), (600, 500),
             (515, 490), (490, 430), (492, 330)]


def silhouette(show=False):
    """The body's outline: AI figure minus tail, mane, roundel and stray tufts; slits closed, edges smoothed."""
    S = 2
    im = Image.open('src/nik-ai.webp').convert('RGB').resize((2048, 2048), Image.LANCZOS)
    L = im.convert('L')
    sat = im.convert('HSV').getchannel('S')
    ink = L.point(lambda v: 255 if v < 200 else 0)                      # anything not white
    blk = L.point(lambda v: 255 if v < 40 else 0)                       # the AI roundel's black
    grey = ImageChops.multiply(L.point(lambda v: 255 if 110 < v < 200 else 0), sat.point(lambda v: 255 if v < 40 else 0))
    z = Image.new('L', ink.size, 0); d = ImageDraw.Draw(z)
    d.polygon([(x * S, y * S) for x, y in TAIL_ZONE], fill=255)
    d.polygon([(x * S, y * S) for x, y in MANE_ZONE], fill=255)
    d.polygon([(x * S, y * S) for x, y in HEAD_ZONE], fill=255)
    mz = Image.new('L', ink.size, 0); ImageDraw.Draw(mz).polygon([(x * S, y * S) for x, y in MANE_ZONE], fill=255)
    rz = Image.new('L', ink.size, 0)
    ImageDraw.Draw(rz).ellipse([(RC[0] - RR - 10) * S, (RC[1] - RR - 10) * S, (RC[0] + RR + 10) * S, (RC[1] + RR + 10) * S], fill=255)
    t = Image.new('L', ink.size, 0); dt = ImageDraw.Draw(t)                 # stray grey tufts by the hind legs
    dt.rectangle([130 * S, 610 * S, 200 * S, 745 * S], fill=255); dt.rectangle([318 * S, 705 * S, 372 * S, 795 * S], fill=255)
    m = ImageChops.subtract(ink, z)
    m = ImageChops.subtract(m, ImageChops.multiply(t, grey))
    m = ImageChops.subtract(m, ImageChops.multiply(rz, sat.point(lambda v: 255 if v < 70 else 0)))
    m = ImageChops.subtract(m, ImageChops.multiply(rz, ImageChops.lighter(blk, grey)))
    m = ImageChops.subtract(m, ImageChops.multiply(rz, L.point(lambda v: 255 if v < 25 else 0)))
    # fill interior white lines (they are redrawn), close slits, keep the shape whole
    # (the mane zone counts as solid while filling, so lines it cut open to the outside still get filled)
    bg = ImageChops.lighter(m, mz); ImageDraw.floodfill(bg, (0, 0), 128)
    m = ImageChops.subtract(bg.point(lambda v: 0 if v == 128 else 255), mz)
    m = m.filter(ImageFilter.MaxFilter(13)).filter(ImageFilter.MinFilter(13))
    # lines that reached the outside through thin channels are sealed now: fill again
    bg = ImageChops.lighter(m, mz); ImageDraw.floodfill(bg, (0, 0), 128)
    m = ImageChops.subtract(bg.point(lambda v: 0 if v == 128 else 255), mz)
    m = m.filter(ImageFilter.GaussianBlur(5)).point(lambda v: 255 if v >= 128 else 0)
    if show: m.save('tmp/sil.png')
    m.point(lambda v: 0 if v else 255).convert('1').save('tmp/sil.pbm')
    svg = subprocess.run(['potrace', '-s', '-t', '400', '-a', '1.2', '-O', '0.6', '-o', '-', 'tmp/sil.pbm'],
                         capture_output=True, text=True, check=True).stdout
    t = re.search(r'transform="([^"]+)"', svg).group(1)
    ds = re.findall(r' d="([^"]+)"', svg)
    # back to AI px: potrace works at 2x
    return f'<g transform="scale(0.5)"><g transform="{t}">' + ''.join(f'<path d="{d}"/>' for d in ds) + '</g></g>'


if __name__ == '__main__' and 'sil' in sys.argv:
    silhouette(True)
    im = Image.open('src/nik-ai.webp').convert('RGBA').resize((2048, 2048))
    s = Image.open('tmp/sil.png').convert('L')
    over = Image.new('RGBA', im.size, (255, 0, 0, 0)); over.putalpha(s.point(lambda v: 110 if v else 0))
    im.alpha_composite(over); im.resize((1024, 1024)).save('tmp/sil-over.png')


def kanji():
    """The 泉 from the old badge (src/nik-old.png, the committed one): dark ink inside its disc, upscaled 8x, smoothed, traced."""
    src = Image.open('src/nik-old.png').convert('RGBA')
    cx, cy, r = 249.5, 246.5, 86
    box = (round(cx - r), round(cy - r), round(cx + r), round(cy + r))
    c = src.crop(box)
    flat = Image.new('RGBA', c.size, (255, 255, 255, 255)); flat.alpha_composite(c)
    ink = flat.convert('L').point(lambda v: 255 if v < 110 else 0)
    m = Image.new('L', ink.size, 0); ImageDraw.Draw(m).ellipse([3, 3, ink.width - 3, ink.height - 3], fill=255)
    ink = Image.composite(ink, Image.new('L', ink.size, 0), m)
    d = ImageDraw.Draw(ink)                                  # the old lions' claw tips poking into the disc
    d.rectangle([0, 0, r - 64, r], fill=0); d.rectangle([r + 64, 0, 2 * r, r], fill=0)
    Z = 8
    big = ink.resize((ink.width * Z, ink.height * Z), Image.LANCZOS).filter(ImageFilter.GaussianBlur(5))
    big.point(lambda v: 0 if v >= 128 else 255).convert('1').save('tmp/kanji.pbm')
    svg = subprocess.run(['potrace', '-s', '-t', '60', '-a', '1.1', '-O', '0.4', '-o', '-', 'tmp/kanji.pbm'],
                         capture_output=True, text=True, check=True).stdout
    t = re.search(r'transform="([^"]+)"', svg).group(1)
    ds = re.findall(r' d="([^"]+)"', svg)
    k = RR / 101.5                                           # badge ring outer radius 101.5 -> RR
    ox, oy = RC[0] + (box[0] - cx) * k, RC[1] + (box[1] - cy) * k
    return (f'<circle cx="{RC[0]}" cy="{RC[1]}" r="{RR}" fill="{BLACK}"/>'
            f'<circle cx="{RC[0]}" cy="{RC[1]}" r="{RR * 88.5 / 101.5:.2f}" fill="{WHITE}"/>'
            f'<g transform="translate({ox:.2f},{oy:.2f}) scale({k / Z:.5f})"><g transform="{t}" fill="{BLACK}">'
            + ''.join(f'<path d="{d}"/>' for d in ds) + '</g></g>')


def line(pts, w=W, ends='both'):
    return f'<path d="{taper(smooth(pts), w, ends)}" fill="{WHITE}"/>'


def spiral_line(cx, cy, r, turns, a0, cw=True, w=W * 0.85):
    sp = spiral(cx, cy, r, turns, a0, cw, 0.12)
    return (f'<path d="M' + ' L'.join(f'{x:.2f},{y:.2f}' for x, y in sp) + f'" fill="none" stroke="{WHITE}" '
            f'stroke-width="{w:.2f}" stroke-linecap="round"/>')


R = math.radians


def tail():
    """One tail: a thick root curl springing from the rump, flame tongues rising out of its crown and blown the
    same way, each an S whose tip flicks back."""
    tongues = [  # (base, tip, width, curve near base, curve near tip, fill)
        ((200, 410), (178, 200), 40, -30, 22, GREY),
        ((218, 400), (240, 112), 62, -48, 30, BLUE),
        ((250, 400), (296, 150), 50, -44, 26, GREY),
        ((280, 410), (346, 226), 42, -34, 20, BLUE),
    ]
    out = ''.join(flame(b, t, w, c, c2, f, WHITE, W, 0.3) if False else flame(b, t, w, c, f, WHITE, W, 0.3, c2)
                  for b, t, w, c, c2, f in tongues)
    return out + curl(226, 438, 48, R(40), BLUE, WHITE, W, tail=1.6, cw=True, bend=0.6)


MANE_O = (650, 330)


def mane_back():
    """Flame locks streaming back from under the curls, as if blown: rooted down the neck, the top ones level, the
    lower ones sweeping down over the shoulder, longest in the middle."""
    out = ''
    for (bx, by), ang, ln, w, c, c2, f in [((605, 300), 178, 130, 40, -26, 22, BLUE),
                                            ((605, 340), 162, 188, 48, -24, 20, GREY),
                                            ((610, 380), 148, 192, 50, -26, 22, BLUE),
                                            ((630, 410), 134, 180, 48, -24, 20, GREY),
                                            ((665, 420), 120, 150, 44, -20, 16, BLUE),
                                            ((700, 420), 106, 118, 38, -14, 12, GREY)]:
        a = R(ang)
        out += flame((bx, by), (bx + ln * math.cos(a), by + ln * math.sin(a)), w, c, f, WHITE, W, 0.3, c2)
    return out


def mane():
    """A staggered cluster of round snail curls over the neck and the back of the head, big at the core."""
    out = ''
    curls = [(596, 382, 36, GREY), (670, 396, 40, BLUE),
             (574, 304, 36, BLUE), (648, 318, 42, GREY), (714, 360, 26, GREY),
             (604, 236, 36, GREY), (676, 238, 32, BLUE), (644, 176, 26, BLUE), (706, 290, 26, BLUE), (712, 196, 26, GREY)]
    for i, (x, y, r, f) in enumerate(curls):
        out += curl(x, y, r, R(150), f, WHITE, W, tail=0.35, cw=bool(i % 2), bend=0.0)
    return out


def body_lines():
    # the traced slit over the foreleg runs out to the edge; close it, the line below redraws the division
    out = [f'<path d="M640,542 L698,498 L716,498 L772,534 L772,552 L640,566Z" fill="{BLUE}"/>',line([(288, 515), (255, 545), (238, 590), (233, 640)]),
           line([(178, 682), (152, 705), (146, 760), (160, 805)]),
           line([(440, 547), (398, 572), (375, 612), (360, 652)]),
           line([(388, 624), (440, 606), (500, 612), (525, 622)]),
           line([(382, 725), (370, 770), (400, 808)]),
           line([(488, 540), (528, 556), (556, 596), (568, 640)]),
           line([(645, 562), (690, 549), (745, 548)]),
           line([(645, 610), (700, 597), (738, 592)]),
           line([(583, 655), (578, 710), (582, 770)])]
    for a, b in [((190, 850), (198, 885)), ((222, 852), (228, 885)), ((495, 845), (500, 875)), ((520, 850), (523, 878)),
                 ((600, 840), (603, 865)), ((628, 840), (632, 866)), ((812, 578), (815, 612)), ((838, 582), (845, 615))]:
        out.append(line([a, ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), b], W * 0.9, 'start'))
    return ''.join(out)


# The head is the AI's, traced: everything right of the cheek line, over a white mouth.
HEAD_CLIP = [(722, 150), (930, 150), (930, 440), (792, 440), (790, 400), (760, 398), (742, 360), (728, 320), (726, 270),
             (716, 220), (712, 170)]
NECK_FILL = [(712, 168), (728, 190), (738, 250), (748, 300), (752, 360), (772, 396), (776, 412), (778, 430),
             (712, 430), (700, 300)]
# AI white lines the clip would cut into stubs: the mane-side ends of the brow and jaw lines, the cheek line. The
# mane curls take over that edge, so the strip becomes plain blue before tracing.
HEAD_FIXES = [('poly', (700, 175, 752, 175, 752, 262, 765, 262, 765, 282, 750, 284, 746, 300, 744, 355, 746, 358,
                        746, 400, 700, 400), {0}, 1),
              ('rect', (744, 356, 792, 396), {0}, 1)]
# under the mane the body's back runs on to the neck; the zone cut out of the silhouette is filled back in
BACK_FILL = [(486, 392), (540, 380), (600, 372), (712, 372), (712, 500), (600, 500), (515, 490), (490, 430)]
MOUTH_FILL = [(745, 300), (790, 262), (850, 272), (880, 322), (848, 352), (800, 356), (760, 330)]


def underlay():
    """The white the head sits on: the AI head's ink inside the clip with its thin white lines closed and holes
    filled, plus the mouth, so lines that ran out to the background read white instead of see-through."""
    S = 2
    im = Image.open('src/nik-ai.webp').convert('L').resize((2048, 2048), Image.LANCZOS)
    m = Image.new('L', im.size, 0); d = ImageDraw.Draw(m)
    d.polygon([(x * S, y * S) for x, y in HEAD_CLIP], fill=255)
    ink = ImageChops.multiply(im.point(lambda v: 255 if v < 200 else 0), m)
    ImageDraw.Draw(ink).polygon([(x * S, y * S) for x, y in MOUTH_FILL], fill=255)
    ink = ink.filter(ImageFilter.MaxFilter(25)).filter(ImageFilter.MinFilter(25))
    bg = ink.copy(); ImageDraw.floodfill(bg, (0, 0), 128)
    ink = bg.point(lambda v: 0 if v == 128 else 255).filter(ImageFilter.GaussianBlur(3)).point(lambda v: 255 if v >= 128 else 0)
    ink.point(lambda v: 0 if v else 255).convert('1').save('tmp/under.pbm')
    svg = subprocess.run(['potrace', '-s', '-t', '200', '-a', '1.1', '-O', '0.5', '-o', '-', 'tmp/under.pbm'],
                         capture_output=True, text=True, check=True).stdout
    t = re.search(r'transform="([^"]+)"', svg).group(1)
    ds = re.findall(r' d="([^"]+)"', svg)
    return f'<g transform="scale(0.5)"><g transform="{t}" fill="{WHITE}">' + ''.join(f'<path d="{d}"/>' for d in ds) + '</g></g>'


def head():
    _, _, g = trace('src/nik-ai.webp', [(255, 255, 255), (66, 94, 129), (148, 155, 164), (255, 0, 255)],
                    [WHITE, BLUE, GREY, GREY], HEAD_FIXES, tmp='tmp/head')
    pts = lambda P: ' '.join(f'{x},{y}' for x, y in P)
    return (f'<defs><clipPath id="headclip"><polygon points="{pts(HEAD_CLIP)}"/></clipPath></defs>'
            f'<polygon points="{pts(NECK_FILL)}" fill="{BLUE}"/>'
            f'<g clip-path="url(#headclip)">{underlay()}'
            f'<g transform="scale(0.5)">{g["figure"]}{g["main"]}{g["white"]}</g></g>'
            # the beard curl, redrawn whole (the AI's ran its tail off into the mane)
            + spiral_line(772, 377, 14, 1.3, R(170), True, W * 1.2))


if __name__ == '__main__' and 'sil' not in sys.argv:
    sil = silhouette()
    svg = ('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="2048" height="2048">'
           + tail() + kanji()
           + f'<g fill="{WHITE}" stroke="{WHITE}" stroke-width="{2 * W}" stroke-linejoin="round">{sil}</g>'
           + f'<g fill="{BLUE}">{sil}</g>'
           + f'<polygon points="{" ".join(f"{x},{y}" for x, y in BACK_FILL)}" fill="{BLUE}"/>'
           + head() + body_lines() + mane_back() + mane() + '</svg>')
    open('nik.svg', 'w').write(svg)
    render(svg, 'tmp/nik-raw.png', 2048, 2048)
    print('NIK.png', finish('tmp/nik-raw.png', 'NIK.png'))
