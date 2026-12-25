#!/bin/bash
# Assemble les deux coureurs et range tout dans public/data/runner.gz. args : dossier de travail (dl/ sim/ exp/)
R="$1"; S="$(cd "$(dirname "$0")" && pwd)"; B="${BLENDER:-blender}"; P="${BLENDER_PYTHON:-python}"; D="$R/dl/mh/makehuman/data"; mkdir -p "$R/exp"
for k in m f; do "$B" -b --factory-startup -P "$S/build.py" -- "$D" "$R/dl" "$R/dl/cmu" "$R/sim" "$R/exp" $k 2>&1 | grep -E "Error|line [0-9]|RES" & done; wait
"$P" "$S/pack.py" "$R/exp" "$R/dl/cmu" "$S/../../public/data/runner.gz"
