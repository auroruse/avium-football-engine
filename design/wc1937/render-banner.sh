#!/bin/zsh
# Renders banner.html to the match art: 1937vic.png (stacked, in-match banner) and 1937vic-line.png (full-time strip),
# outlined in the page itself (banner.html, #ring), then trimmed and scaled down here.
cd "${0:A:h}"
CHROME="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
PY="../../../avium-season-preview/venv/bin/python"
for MODE in stacked line; do
  "$CHROME" --headless=new --hide-scrollbars --force-device-scale-factor=1 --default-background-color=00000000 \
    --allow-file-access-from-files --window-size=5200,700 --virtual-time-budget=10000 \
    --screenshot="$PWD/banner-$MODE-raw.png" "file://$PWD/banner.html?mode=$MODE" 2>/dev/null
done
"$PY" - <<'EOF'
from PIL import Image
for mode, name, h in (("stacked", "1937vic.png", 228), ("line", "1937vic-line.png", 129)):
    im = Image.open(f"banner-{mode}-raw.png").convert("RGBA")
    im = im.crop(im.getchannel("A").point(lambda v: 255 if v > 4 else 0).getbbox())
    im = im.resize((round(im.width * h / im.height), h), Image.LANCZOS)
    im.save(name); print(name, im.size)
EOF
rm -f banner-stacked-raw.png banner-line-raw.png
