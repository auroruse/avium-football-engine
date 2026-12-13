"""Ink bounding box of each asset in its own <image> coordinates, measured in headless Chrome.
usage: python3 measure.py name:w:h ...   (data: URIs so the canvas is not tainted)"""
import base64, os, subprocess, sys, tempfile, re
HERE = os.path.dirname(os.path.abspath(__file__))
items = [a.split(":") for a in sys.argv[1:]]
js = []
for n, w, h in items:
    uri = "data:image/svg+xml;base64," + base64.b64encode(open(os.path.join(HERE, "src", n + ".svg"), "rb").read()).decode()
    js.append(f'["{n}",{w},{h},"{uri}"]')
page = """<!doctype html><body><pre id="o"></pre><script>
const L=[%s];const out=[];let left=L.length;
for(const [n,W,H,u] of L){const img=new Image();img.onload=()=>{const S=1200/Math.max(W,H),cw=Math.round(W*S),ch=Math.round(H*S);
const c=document.createElement('canvas');c.width=cw;c.height=ch;const x=c.getContext('2d');x.drawImage(img,0,0,cw,ch);
const d=x.getImageData(0,0,cw,ch).data;let x0=cw,y0=ch,x1=-1,y1=-1;
for(let j=0;j<ch;j++)for(let i=0;i<cw;i++)if(d[(j*cw+i)*4+3]>40){if(i<x0)x0=i;if(i>x1)x1=i;if(j<y0)y0=j;if(j>y1)y1=j;}
out.push(n+' '+(x0/S).toFixed(1)+' '+(y0/S).toFixed(1)+' '+((x1-x0+1)/S).toFixed(1)+' '+((y1-y0+1)/S).toFixed(1));
if(--left===0)document.getElementById('o').textContent=out.sort().join('\\n');};img.src=u;}
</script></body>""" % ",".join(js)
fd, p = tempfile.mkstemp(suffix=".html"); os.write(fd, page.encode()); os.close(fd)
r = subprocess.run(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--disable-gpu",
                    "--virtual-time-budget=8000", "--dump-dom", "file://" + p], capture_output=True, text=True)
os.unlink(p)
print(re.search(r'<pre id="o">(.*?)</pre>', r.stdout, re.S).group(1))
