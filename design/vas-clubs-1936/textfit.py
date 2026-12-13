"""Measured text placement. For every (font, size, spacing, string) it asks headless Chrome for the cap height
(of "H") and the string's real ink extent, cached in metrics.json, so a label is centred by its ink rather than
by its font box. Diacritics sit above the cap line, as in any set type."""
import json, os, re, subprocess, tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "metrics.json")
M = json.load(open(CACHE)) if os.path.exists(CACHE) else {}
MISSING = {}


def key(css, spacing, s):
    return f"{css}|{spacing}|{s}"


def metrics(css, spacing, s):
    """(cap height, ink left, ink right) for text drawn with textAlign left at x=0."""
    k = key(css, spacing, s)
    if k in M:
        return M[k]
    MISSING[k] = (css, spacing, s)
    return [0.7 * float(re.search(r"(\d+(?:\.\d+)?)px", css).group(1)), 0, 0]


def flush():
    """Measure everything that was missing; returns True if anything new was measured."""
    if not MISSING:
        return False
    items = json.dumps([[k, c, sp, s] for k, (c, sp, s) in MISSING.items()], ensure_ascii=False)
    page = """<!doctype html><meta charset="utf-8"><body><pre id="o"></pre><script>
const L=%s, c=document.createElement('canvas').getContext('2d'), out={};
document.fonts.ready.then(()=>{for(const [k,css,sp,s] of L){c.font=css;c.letterSpacing=sp+'px';
const h=c.measureText('H').actualBoundingBoxAscent, m=c.measureText(s);
out[k]=[h,m.actualBoundingBoxLeft,m.actualBoundingBoxRight];}
document.getElementById('o').textContent=JSON.stringify(out);});</script></body>""" % items
    fd, p = tempfile.mkstemp(suffix=".html")
    os.write(fd, page.encode("utf-8")); os.close(fd)
    r = subprocess.run(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--disable-gpu",
                        "--virtual-time-budget=5000", "--dump-dom", "file://" + p], capture_output=True, text=True)
    os.unlink(p)
    raw = re.search(r'<pre id="o">(.*?)</pre>', r.stdout, re.S).group(1)
    raw = raw.replace("&amp;", "&").replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", '"')
    M.update(json.loads(raw))
    json.dump(M, open(CACHE, "w"), ensure_ascii=False, indent=0)
    MISSING.clear()
    return True
