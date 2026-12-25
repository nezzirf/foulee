#!/bin/bash
# Simule les vêtements sur les vrais cycles de foulée (quatre à la fois). args : dossier de travail (dl/ sim/ exp/)
R="$1"; S="$(cd "$(dirname "$0")" && pwd)"; B="${BLENDER:-blender}"; D="$R/dl/mh/makehuman/data"; mkdir -p "$R/sim"
one(){ "$B" -b --factory-startup -P "$S/cloth.py" -- "$D" "$R/dl" "$R/dl/cmu" $1 $2 $3 "$R/sim" $4 2>&1 | grep -E "RES|Error|line [0-9]" | tail -4; }
one m short debout 2 & one f short debout 2 & one m jupe debout 2 & one f jupe debout 2 & wait
one m tee course35a 3 & one f tee course35a 3 & one m tee debout 2 & one f tee debout 2 & wait
one m tee marche07 3 & one f tee marche07 3 & one m short course35a 4 & one f short course35a 4 & wait
one m short marche07 4 & one f short marche07 4 & one m jupe course35a 4 & one f jupe course35a 4 & wait
one m jupe marche07 4 & one f jupe marche07 4 & wait
