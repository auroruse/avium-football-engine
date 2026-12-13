#!/bin/zsh
# Rasterises svg/<CODE>.svg to badges/<CODE>.png, 500x500 with a transparent background, through headless Chrome.
cd "${0:A:h}"; mkdir -p badges
for f in svg/*.svg; do c=${f:t:r}
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars \
    --default-background-color=00000000 --allow-file-access-from-files --window-size=500,500 \
    --screenshot="$PWD/badges/$c.png" "file://$PWD/$f" 2>/dev/null
done
ls badges
