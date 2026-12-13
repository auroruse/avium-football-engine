#!/bin/zsh
# Renders the 1937 World Cup ground: splices the trophy model from trophy.html into ground.tpl.html, renders 2880x1800 on the
# GPU through headless Chrome, and writes ground.png here and src/themes/1937vic.webp for the app.
cd "${0:A:h}"
PY="../../../avium-season-preview/venv/bin/python"
"$PY" - <<'EOF'
t = open("trophy.html").read()
a = t.index("const float PI"); b = t.index("vec3 backdrop(")
g = open("ground.tpl.html").read()
assert g.count("//@MODEL") == 1
open("ground.html", "w").write(g.replace("//@MODEL", t[a:b]))
EOF
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=1440,900 --virtual-time-budget=120000 --screenshot="$PWD/ground.png" "file://$PWD/ground.html" 2>/dev/null
"$PY" -c "
from PIL import Image
im = Image.open('ground.png').convert('RGB'); print('ground.png', im.size)
im.save('../../src/themes/1937vic.webp', quality=86, method=6)
im.resize((1200, 750), Image.LANCZOS).save('ground-preview.jpg', quality=88)
"
