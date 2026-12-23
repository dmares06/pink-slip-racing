#!/bin/sh
# Six still views of the scenery. usage: w6.sh ["loc-id|extra" ...]
U=test/world.html
[ $# -eq 0 ] && set -- 'forest-easy-1&s=300' 'mountain-easy-1&s=300' 'city-easy-1&s=300' 'beach-easy-1&s=300' 'desert-easy-1&s=300' 'harbor-easy-1&s=300'
i=0; for a in "$@"; do i=$((i+1)); L="$L $U?c=$a w$i"; N="$N w$i"; done
timeout 100 node test/shot.cjs $L; python3 test/sheet.py $N
