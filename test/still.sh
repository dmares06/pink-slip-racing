#!/bin/sh
# One high-quality race still: still.sh name secs '"time":"day","loc":..,"course":..' [extra json]
cd "$(dirname "$0")/.."; timeout 100 node test/play.cjs $1 '{"w":1600,"h":900,"race":true,"secs":'$2',"save":{"wins":20,"money":99999,"settings":{"quality":"'${Q:-high}'","view":'${V:-0}',"units":"kmh","sound":0.5,"music":0.3,"shake":true,"assist":true}},"frames":5,"set":{'"$3"'}'"$4"'}'
