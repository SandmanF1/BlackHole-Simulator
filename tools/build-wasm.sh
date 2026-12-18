#!/usr/bin/env bash
# BlackHole Simulator — Relativistic black hole and accretion disk simulator
# Copyright (C) 2026 Favián M. Ramírez E. (SandmanF1)
#
# This program is free software: you can redistribute it and/or modify
# it under the terms of the GNU General Public License as published by
# the Free Software Foundation, either version 3 of the License, or
# (at your option) any later version.
#
# This program is distributed in the hope that it will be useful,
# but WITHOUT ANY WARRANTY; without even the implied warranty of
# MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
# GNU General Public License for more details.
#
# You should have received a copy of the GNU General Public License
# along with this program. If not, see <https://www.gnu.org/licenses/>.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Hecho por Favián M. Ramírez E. - 201810309
cd "$ROOT_DIR"

echo "[build-wasm] compilando bh-web (wasm32-unknown-unknown --release)..."
./tools/cargo.sh build -p bh-web --target wasm32-unknown-unknown --release

TARGET_DIR="${CARGO_TARGET_DIR:-$HOME/.cache/blackhole-sim-target}"
WASM_SRC="$TARGET_DIR/wasm32-unknown-unknown/release/bh_web.wasm"
WASM_DST="$ROOT_DIR/web-harness/bh_web.wasm"

cp "$WASM_SRC" "$WASM_DST"
ls -lh "$WASM_DST"
echo "[build-wasm] listo. Sirve la raíz del repo (p. ej. python3 -m http.server 8080) y abre /web-harness/"
