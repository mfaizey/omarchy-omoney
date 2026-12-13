#!/usr/bin/env bash
# Compile the fragment shader to Qt's portable .qsb bundle. The compiled file
# is committed, so this only needs to run after editing money.frag.
# Requires qt6-shadertools (provides /usr/lib/qt6/bin/qsb).
set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/shaders"
qsb=$(command -v qsb || echo /usr/lib/qt6/bin/qsb)
"$qsb" --glsl "100 es,120,150" --hlsl 50 --msl 12 -o money.frag.qsb money.frag
"$qsb" -d money.frag.qsb | head -3
