"""Trace an AI composition into flat colour layers with potrace.
Layers stack figure -> main -> shade -> inner white, so no seams can open between traced shapes.
Labels: 0 white, 1 dark, 2 main colour, 3 shade; 255 = background (white reachable from the border)."""
import subprocess, re, os
from PIL import Image, ImageDraw, ImageFilter, ImageChops

S = 2  # trace at twice the source size for smoother curves
TURD = {'figure': 80, 'main': 250, 'shade': 700, 'white': 250}


def zone(size, kind, box):
    z = Image.new('L', size, 0); d = ImageDraw.Draw(z)
    pts = [v * S for v in box]
    if kind == 'ellipse': d.ellipse(pts, fill=255)
    elif kind == 'rect': d.rectangle(pts, fill=255)
    else: d.polygon(list(zip(pts[::2], pts[1::2])), fill=255)
    return z


def trace(src, pal, fills, fixes=(), keep_shade=None, tmp='tmp'):
    """fixes: (kind, box, from_labels, to_label) recolours applied before tracing, box in source px.
    keep_shade: (kind, box) zones outside which the shade layer is dropped (None keeps all of it)."""
    im = Image.open(src).convert('RGB')
    im = im.resize((im.width * S, im.height * S), Image.LANCZOS)
    p = Image.new('P', (1, 1)); p.putpalette(sum(map(list, pal), []) * (256 // len(pal)))
    q = im.quantize(palette=p, dither=Image.Dither.NONE)
    lab = Image.frombytes('L', q.size, bytes(v % len(pal) for v in q.tobytes()))
    for kind, box, frm, to in fixes:
        hit = ImageChops.multiply(zone(lab.size, kind, box), lab.point(lambda v: 255 if v in frm else 0))
        lab = Image.composite(Image.new('L', lab.size, to), lab, hit)
    W, H = lab.size
    for c in [(0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)]:
        if lab.getpixel(c) == 0: ImageDraw.floodfill(lab, c, 255)
    os.makedirs(tmp, exist_ok=True)

    def m(pred):
        return lab.point(lambda v: 255 if pred(v) else 0)

    shade = m(lambda v: v == 3)
    if keep_shade is not None:
        keep = Image.new('L', lab.size, 0)
        for kind, box in keep_shade: keep = ImageChops.lighter(keep, zone(lab.size, kind, box))
        shade = ImageChops.multiply(shade, keep)
    # grown past its edge so no rim of the main colour survives round it; the caller clips it to the main layer
    shade = shade.filter(ImageFilter.MaxFilter(11))
    masks = [('figure', m(lambda v: v != 255), fills[1]),
             ('main', m(lambda v: v in (2, 3)), fills[2]),
             ('shade', shade, fills[3]),
             ('white', m(lambda v: v == 0), fills[0])]
    out = {}
    for name, mk, fill in masks:
        r = 7 if name == 'shade' else 2                               # blur-threshold: smooth stair-stepped edges
        mk = mk.filter(ImageFilter.GaussianBlur(r)).point(lambda v: 255 if v >= 128 else 0)
        f = os.path.join(tmp, name + '.pbm')
        mk.point(lambda v: 0 if v else 255).convert('1').save(f)       # potrace: black = ink
        svg = subprocess.run(['potrace', '-s', '-t', str(TURD[name]), '-a', '1.0', '-O', '0.3', '-o', '-', f],
                             capture_output=True, text=True, check=True).stdout
        g = re.search(r'(<g transform=.*?</g>)', svg, re.S)
        g = g.group(1) if g else '<g></g>'
        out[name] = g.replace('fill="#000000"', f'fill="{fill}"').replace('<g ', f'<g id="{name}" ', 1)
    return W, H, out


def clip_of(group, cid):
    """A clipPath holding a traced group's paths (clipPath cannot hold a <g>, but it takes a transform)."""
    t = re.search(r'transform="([^"]+)"', group).group(1)
    ds = re.findall(r' d="([^"]+)"', group)
    return f'<clipPath id="{cid}" transform="{t}">' + ''.join(f'<path d="{d}"/>' for d in ds) + '</clipPath>'


def render(svg, raw, W, H):
    """Rasterise an SVG at its own size through headless Chrome on a transparent page."""
    html = os.path.join(os.path.dirname(raw), 'render.html')
    open(html, 'w').write('<html><body style="margin:0;background:transparent">' + svg + '</body></html>')
    subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--hide-scrollbars',
                    '--force-device-scale-factor=1', '--default-background-color=00000000', f'--window-size={W},{H}',
                    f'--screenshot={os.path.abspath(raw)}', 'file://' + os.path.abspath(html)],
                   stderr=subprocess.DEVNULL, check=True)


def finish(raw, out, fit=400, canvas=500, edge=6):
    """The set's badge format: art fitted to `fit` px on its longer side, white sticker edge (blur-and-threshold, so
    points stay sharp-rounded), centred on a transparent `canvas`."""
    art = Image.open(raw).convert('RGBA')
    art = art.crop(art.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
    k = fit / max(art.width, art.height)
    e = round(edge / k); pad = e * 3
    big = Image.new('RGBA', (art.width + 2 * pad, art.height + 2 * pad), (0, 0, 0, 0)); big.alpha_composite(art, (pad, pad))
    ring = big.getchannel('A').filter(ImageFilter.GaussianBlur(e / 1.41)).point(lambda v: 255 if v > 10 else 0)
    ring = ring.filter(ImageFilter.GaussianBlur(1.5))
    white = Image.new('RGBA', big.size, (255, 255, 255, 0)); white.putalpha(ring)
    white.alpha_composite(big)
    s = white.resize((round(white.width * k), round(white.height * k)), Image.LANCZOS)
    s = s.crop(s.getchannel('A').getbbox())
    o = Image.new('RGBA', (canvas, canvas), (0, 0, 0, 0))
    o.alpha_composite(s, ((canvas - s.width) // 2, (canvas - s.height) // 2))
    o.save(out)
    return s.size
