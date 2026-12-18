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

# Contrato estricto de verificación de la rama Rust (R0–R8).
# Exit != 0 ante cualquier fallo de compilación, tests, clippy, unicidad wgpu o compatibilidad wasm32.
# Uso: ./verify-rust.sh [--bench]
set -euo pipefail
cd "$(dirname "$0")"

RUN_BENCH=0
for arg in "$@"; do
  case "$arg" in
    --bench) RUN_BENCH=1 ;;
    *)
      echo "verify-rust: opción desconocida '$arg' (válida: --bench)" >&2
      exit 2
      ;;
  esac
done

# Hecho por Favián M. Ramírez E. - 201810309
echo "[verify-rust] cargo check --workspace"
./tools/cargo.sh check --workspace

echo "[verify-rust] cargo test --workspace"
./tools/cargo.sh test --workspace

echo "[verify-rust] cargo clippy --workspace -- -D warnings"
./tools/cargo.sh clippy --workspace -- -D warnings

echo "[verify-rust] cargo check -p bh-web --target wasm32-unknown-unknown"
./tools/cargo.sh check -p bh-web --target wasm32-unknown-unknown

echo "[verify-rust] unicidad de wgpu (cargo tree -d --depth 0)"
if ./tools/cargo.sh tree -d --depth 0 | grep -qiE '^wgpu\b'; then
  echo "verify-rust: FAIL — versiones duplicadas de wgpu detectadas en Cargo.lock" >&2
  ./tools/cargo.sh tree -d --depth 0 | grep -iE '^wgpu' >&2
  exit 1
fi

if [ "$RUN_BENCH" -eq 1 ]; then
  echo "[verify-rust] benchmark GPU release (780x580 y 1920x1080)"
  ./tools/cargo.sh run --release -p bh-native -- --bench --width 780 --height 580 --frames 120
  ./tools/cargo.sh run --release -p bh-native -- --bench --width 1920 --height 1080 --frames 120
fi

echo "[verify-rust] OK"
