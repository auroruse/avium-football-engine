"""Kamabuchi Centauro: AI composition (src/kam-ai.webp) traced to vectors, artifacts repaired, eyes, nostrils and
muzzle drawn by hand, sticker edge, 500x500 PNG. Trace coordinates are 2x source px."""
import os, subprocess, math
from PIL import Image, ImageFilter
from trace import trace, clip_of

os.chdir(os.path.dirname(os.path.abspath(__file__)))
CHAR, CRIM, SHADE, GLOW = '#2a2a35', '#970e24', '#6a0f1d', '#e3243a'
PAL = [(255, 255, 255), (0x29, 0x22, 0x28), (0x91, 0x15, 0x26), (0x6b, 0x18, 0x24)]

FIXES = [
    # eyes: the googly rings go; the lid and brow planes round them stay, and the new eyes sit in the opening
    ('ellipse', (457, 381, 505, 429), {0}, 1), ('ellipse', (759, 381, 807, 429), {0}, 1),
    # muzzle: nostril holes and their shade rings back to plain crimson; nostrils are redrawn
    ('ellipse', (524, 634, 608, 742), {1, 3}, 2), ('ellipse', (660, 640, 736, 738), {1, 3}, 2),
    ('rect', (530, 700, 740, 772), {3}, 2),
    # the AI's white arc curling over the right eye and the sliver under it
    ('rect', (722, 318, 800, 392), {0}, 1), ('rect', (748, 446, 800, 472), {0}, 1),
]
# shade survives only on the two face planes it models: the bridge of the nose and the near cheek
KEEP_SHADE = [('rect', (570, 340, 640, 620)), ('rect', (462, 447, 562, 630))]

W, H, g = trace('src/kam-ai.webp', PAL, ['#ffffff', CHAR, CRIM, SHADE], FIXES, KEEP_SHADE)


def P(pts, cx, cy, o, s=1.0):
    """Map outward-positive local points to trace coordinates (o = +1 outward is image-right)."""
    return [(cx + o * x * s, cy + y * s) for x, y in pts]


def path(cmds):
    out = []
    for c, pts in cmds:
        out.append(c + ' '.join(f'{x:.1f},{y:.1f}' for x, y in pts))
    return ''.join(out) + 'Z'


def eye(cx, cy, o):
    """Red Hare's eye: a slanted lens burning red from a white-hot core, a bloom of red light round it, a flare
    streak through the pupil and a wisp of fire trailing from the outer corner. Clipped to the head.
    Local x points outward from the face."""
    k = f'e{cx}'
    L = lambda pts: P(pts, cx, cy, o, 1.25)
    E = lambda pts: P(pts, cx, cy, o)                      # the eye itself fills the original opening
    lens = path([('M', E([(-60, 6)])), ('C', E([(-30, -32), (30, -38), (64, -10)])),
                 ('C', E([(36, 26), (-24, 32), (-60, 6)]))])
    trail = path([('M', L([(30, -34)])), ('C', L([(130, -64), (225, -104), (318, -178)])),
                  ('C', L([(240, -100), (160, -44), (80, 6)]))])
    px, py = E([(4, -3)])[0]
    rot = -7 * o
    flare = f'M-190,0 Q0,-9 280,0 Q0,9 -190,0Z' if o > 0 else f'M190,0 Q0,-9 -280,0 Q0,9 190,0Z'
    sparkle = 'M0,-64 Q4,0 0,64 Q-4,0 0,-64Z'
    tx, ty = L([(318, -178)])[0]
    return (f'<defs><radialGradient id="{k}c" cx="{px}" cy="{py}" r="64" gradientUnits="userSpaceOnUse">'
            f'<stop offset="0" stop-color="#ffffff"/><stop offset=".28" stop-color="#ffd0c8"/>'
            f'<stop offset=".62" stop-color="{GLOW}"/><stop offset="1" stop-color="#c8102a"/></radialGradient>'
            f'<linearGradient id="{k}t" x1="{px}" y1="{py}" x2="{tx}" y2="{ty}" gradientUnits="userSpaceOnUse">'
            f'<stop offset="0" stop-color="{GLOW}"/><stop offset=".55" stop-color="{GLOW}" stop-opacity=".8"/>'
            f'<stop offset="1" stop-color="{GLOW}" stop-opacity="0"/></linearGradient></defs>'
            f'<g clip-path="url(#figclip)">'
            f'<path d="{lens}" transform="translate({px},{py}) scale(3) translate({-px},{-py})" fill="{GLOW}" '
            f'opacity=".75" filter="url(#bloomW)"/>'
            f'<path d="{lens}" transform="translate({px},{py}) scale(1.6) translate({-px},{-py})" fill="{GLOW}" filter="url(#bloom)"/>'
            f'<path d="{trail}" fill="url(#{k}t)" filter="url(#soft)"/>'
            f'<path d="{trail}" fill="url(#{k}t)"/>'
            f'<path d="{lens}" fill="{CHAR}" stroke="{CHAR}" stroke-width="8" stroke-linejoin="round"/>'
            f'<path d="{lens}" fill="url(#{k}c)"/>'
            f'<g transform="translate({px},{py}) rotate({rot})">'
            f'<path d="{flare}" fill="{GLOW}" filter="url(#soft)" transform="scale(1,2.2)"/>'
            f'<path d="{flare}" fill="#ffffff"/><path d="{sparkle}" fill="#ffffff" opacity=".9"/>'
            f'<ellipse rx="15" ry="12" fill="#ffffff"/></g></g>')


def nostril(cx, cy, o):
    """A comma-shaped nostril whose tail rises toward the centre line, under a flared fold on its outer side.
    o = -1: the outer side is image-left."""
    def T(pts, a=math.radians(-18 * o), sc=0.82):
        return [(cx + sc * (o * x * math.cos(a) - y * math.sin(a)), cy + sc * (o * x * math.sin(a) + y * math.cos(a)))
                for x, y in pts]
    hole = T([(-14, -96), (12, -60), (62, -10), (58, 30), (54, 72), (22, 92), (-8, 90), (-45, 86), (-64, 50),
              (-60, 10), (-56, -35), (-40, -70), (-14, -96)])
    hole = path([('M', hole[:1]), ('C', hole[1:4]), ('C', hole[4:7]), ('C', hole[7:10]), ('C', hole[10:13])])
    fold = T([(-30, -128), (50, -122), (104, -50), (92, 42)])
    fold = 'M' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in fold[:1]) + 'C' + ' '.join(f'{x:.1f},{y:.1f}' for x, y in fold[1:])
    return (f'<path d="{hole}" fill="{CHAR}"/>'
            f'<path d="{fold}" fill="none" stroke="{CHAR}" stroke-width="16" stroke-linecap="round"/>')


AX = 1264                                                     # the muzzle's centre line
muzzle = f'<g clip-path="url(#mainclip)">{nostril(AX - 136, 1384, -1)}{nostril(AX + 136, 1384, +1)}</g>'

svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}">\n'
       f'<defs>{clip_of(g["main"], "mainclip")}{clip_of(g["figure"], "figclip")}'
       '<filter id="bloom" x="-4" y="-4" width="9" height="9"><feGaussianBlur stdDeviation="20"/></filter>'
       '<filter id="bloomW" x="-4" y="-4" width="9" height="9"><feGaussianBlur stdDeviation="46"/></filter>'
       '<filter id="soft" x="-4" y="-4" width="9" height="9"><feGaussianBlur stdDeviation="9"/></filter></defs>\n'
       + '\n'.join(f'<g clip-path="url(#mainclip)">{g[k]}</g>' if k == 'shade' else g[k] for k in ('figure', 'main', 'shade', 'white')) + '\n'
       + muzzle + eye(962, 812, -1) + eye(1564, 810, +1) + '\n</svg>\n')
open('kam.svg', 'w').write(svg)
open('tmp/kam.html', 'w').write('<html><body style="margin:0;background:transparent">' + svg + '</body></html>')
subprocess.run(['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '--headless=new', '--hide-scrollbars',
                '--force-device-scale-factor=1', '--default-background-color=00000000', f'--window-size={W},{H}',
                f'--screenshot={os.path.abspath("tmp/kam-raw.png")}', 'file://' + os.path.abspath('tmp/kam.html')],
               stderr=subprocess.DEVNULL, check=True)

# sticker edge: blur-and-threshold of the alpha, so points stay sharp-rounded rather than squared off
art = Image.open('tmp/kam-raw.png').convert('RGBA')
art = art.crop(art.getchannel('A').point(lambda v: 255 if v > 8 else 0).getbbox())
FIT, CANVAS, EDGE = 400, 500, 6                     # ink height, canvas, edge width (px at 500)
k = FIT / art.height
e = round(EDGE / k)
pad = e * 3
big = Image.new('RGBA', (art.width + 2 * pad, art.height + 2 * pad), (0, 0, 0, 0)); big.alpha_composite(art, (pad, pad))
ring = big.getchannel('A').filter(ImageFilter.GaussianBlur(e / 1.41)).point(lambda v: 255 if v > 10 else 0)
ring = ring.filter(ImageFilter.GaussianBlur(1.5))
white = Image.new('RGBA', big.size, (255, 255, 255, 0)); white.putalpha(ring)
white.alpha_composite(big)
s = white.resize((round(white.width * k), round(white.height * k)), Image.LANCZOS)
s = s.crop(s.getchannel('A').getbbox())
out = Image.new('RGBA', (CANVAS, CANVAS), (0, 0, 0, 0))
out.alpha_composite(s, ((CANVAS - s.width) // 2, (CANVAS - s.height) // 2))
out.save('KAM.png')
print('KAM.png', s.size)
