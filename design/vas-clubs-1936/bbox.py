"""Bounding box (in the svg's own viewBox units) of every shape element of an svg, in document order.
usage: python3 bbox.py file.svg"""
import json, os, re, subprocess, sys, tempfile
s = open(sys.argv[1]).read()
s = re.sub(r'<\?xml[^>]*\?>|<!DOCTYPE[^>]*>|<metadata.*?</metadata>', '', s, flags=re.S)
page = """<!doctype html><body>%s<pre id="o"></pre><script>
try{
const sv=document.querySelector('svg'), out=[];
const els=sv.querySelectorAll('path,circle,ellipse,rect,polygon,polyline');
const inv=sv.getScreenCTM().inverse();
const vb=sv.viewBox.baseVal, sx=vb&&vb.width?vb.width/sv.getBoundingClientRect().width:1;
els.forEach((e,i)=>{try{const b=e.getBBox(),m=inv.multiply(e.getScreenCTM());
const p=[[b.x,b.y],[b.x+b.width,b.y],[b.x,b.y+b.height],[b.x+b.width,b.y+b.height]].map(([x,y])=>[m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f]);
const xs=p.map(q=>q[0]),ys=p.map(q=>q[1]);if(e.closest('clipPath,defs,mask')){out.push([i,'def']);return;}out.push([i,Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)].map(v=>+v.toFixed(1)));}catch(err){out.push([i,'err'])}});
document.getElementById('o').textContent=JSON.stringify(out);}catch(E){document.getElementById('o').textContent=JSON.stringify([['ERR',String(E)]]);}</script></body>""" % s
fd, p = tempfile.mkstemp(suffix=".html"); os.write(fd, page.encode()); os.close(fd)
r = subprocess.run(["/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "--headless=new", "--disable-gpu",
                    "--window-size=800,800", "--virtual-time-budget=3000", "--dump-dom", "file://" + p], capture_output=True, text=True)
os.unlink(p)
for row in json.loads(re.search(r'<pre id="o">(.*?)</pre>', r.stdout, re.S).group(1).replace('null','"nan"')):
    print(*row)
