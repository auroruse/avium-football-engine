#!/bin/zsh
# Renders trophy.html on the GPU through headless Chrome.
#   ./render.sh [out.png] [query]   (WIN=w,h for another window; the canvas is w and h in the query, at twice the window)
#   ./render.sh [out.png] [query]   e.g. ./render.sh trophy-alpha.png "bg=1"   or   ./render.sh side.png "yaw=1.2"
cd "${0:A:h}"
OUT="${1:-trophy.png}"; QS="${2:-}"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-device-scale-factor=2 \
  --default-background-color=00000000 --window-size=${WIN:-900,1200} --virtual-time-budget=60000 \
  --screenshot="$PWD/$OUT" "file://$PWD/trophy.html?$QS" 2>/dev/null
sips -g pixelWidth -g pixelHeight "$OUT" | tail -2
