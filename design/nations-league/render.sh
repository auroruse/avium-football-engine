#!/bin/zsh
# Renders ground.html to nations-league.png (2880x1800) on the GPU through headless Chrome.
cd "${0:A:h}"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=1440,900 --virtual-time-budget=20000 --screenshot="$PWD/nations-league.png" "file://$PWD/ground.html" 2>/dev/null
sips -g pixelWidth -g pixelHeight nations-league.png | tail -2
