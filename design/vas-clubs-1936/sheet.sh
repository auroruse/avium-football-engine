#!/bin/zsh
# Contact sheet of the given badges on dark grey and on white: sheet.sh OUT.png CODE...
cd "${0:A:h}"; out=$1; shift
{ echo '<html><body style="margin:0;background:#333;display:grid;grid-template-columns:repeat(6,250px);gap:8px;padding:8px">'
  for c in "$@"; do echo "<img src='svg/$c.svg' width=250>"; done; echo '</body></html>'; } > sheet.html
n=$#; rows=$(( (n + 5) / 6 ))
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --disable-gpu --hide-scrollbars --allow-file-access-from-files \
  --window-size=1564,$(( rows * 258 + 10 )) --screenshot="$out" "file://$PWD/sheet.html" 2>/dev/null
