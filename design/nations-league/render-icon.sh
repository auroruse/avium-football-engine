#!/bin/zsh
# Renders icon.html to nations-league-icon.png (1024x1024) on the GPU through headless Chrome.
cd "${0:A:h}"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --hide-scrollbars --force-device-scale-factor=2 \
  --window-size=512,512 --virtual-time-budget=20000 --screenshot="$PWD/nations-league-icon.png" "file://$PWD/icon.html" 2>/dev/null
sips -g pixelWidth -g pixelHeight nations-league-icon.png | tail -2
