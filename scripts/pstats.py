"""The archive as the old files, for Python (scripts/pstats.mjs). Seasons are <comp>/<season>.json since 5 December 2026;
a script that read <comp>/<season>.md and .tsv points its archive folder at pstats_dir() and reads them as before.

    sys.path.insert(0, os.path.join(ENGINE, "scripts")); from pstats import pstats_dir
    PST = pstats_dir()            # a folder with every season's .md and .tsv, rebuilt when the archive changes
"""
import hashlib, os, subprocess, tempfile

ENGINE = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))

def pstats_dir(world="avium"):
    src = os.path.join(ENGINE, "public", world, "pstats")
    h = hashlib.sha1()
    for d, _, fs in sorted(os.walk(src)):
        for f in sorted(fs):
            p = os.path.join(d, f); st = os.stat(p); h.update(("%s %d %d\n" % (os.path.relpath(p, src), st.st_size, st.st_mtime_ns)).encode())
    out = os.path.join(tempfile.gettempdir(), "avium-pstats-%s-%s" % (world, h.hexdigest()[:12]))
    if not os.path.isdir(out):
        tmp = out + ".part"
        subprocess.run(["node", os.path.join(ENGINE, "scripts", "pstats.mjs"), "mirror", tmp, world], check=True)
        os.replace(tmp, out)
    return out
