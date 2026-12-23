#!/bin/sh
# High-quality 1600x900 stills of real races. usage: hq.sh a|b
S='"save":{"wins":20,"money":99999,"settings":{"quality":"high","view":0,"units":"kmh","sound":0.5,"music":0.3,"shake":true,"assist":true}}'
j() { printf '{"w":1600,"h":900,"race":true,"secs":%s,%s,"frames":5,"set":{%s}}' "$1" "$S" "$2"; }
case $1 in
a) timeout 110 node test/play.cjs h1 "$(j 9 '"time":"day","loc":"city","course":"city-easy-1"')" h2 "$(j 12 '"time":"sunset","loc":"beach","course":"beach-easy-1"')" h3 "$(j 10 '"time":"day","loc":"forest","course":"forest-easy-1"')"; python3 test/sheet.py h1 h2 h3;;
b) timeout 110 node test/play.cjs h4 "$(j 14 '"time":"night","weather":"rain","loc":"city","course":"city-medium-1"')" h5 "$(j 12 '"time":"day","loc":"mountain","course":"mountain-easy-1"')" h6 "$(j 12 '"time":"dawn","loc":"harbor","course":"harbor-easy-1"')"; python3 test/sheet.py h4 h5 h6;;
esac
