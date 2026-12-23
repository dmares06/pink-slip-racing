#!/bin/sh
# Race still in a given car: car.sh name car view [look json overrides]
cd "$(dirname "$0")/.."; L='{"paint":"#1c4fc4","finish":"gloss","rim":"five","rimColor":"#8a8d92","wing":"none","kit":"stock","hood":"stock","decal":"none","decalColor":"#fff","number":7,"tint":"light","glow":"none","ride":"stock"}'
timeout 100 node test/play.cjs $1 '{"w":1280,"h":720,"race":true,"secs":'${T:-9}',"view":'$3',"save":{"current":"'$2'","cars":{"'$2'":{"up":{},"look":'"${4:-$L}"'}},"wins":20,"money":99999,"settings":{"quality":"high","view":0,"units":"kmh","sound":0.5,"music":0.3,"shake":true,"assist":true}},"frames":5,"set":{"time":"day","weather":"clear","loc":"'${LOC:-mountain}'","course":"'${LOC:-mountain}'-easy-1"}}'
