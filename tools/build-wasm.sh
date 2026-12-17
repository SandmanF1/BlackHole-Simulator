#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

echo "[build-wasm] compilando bh-web (wasm32-unknown-unknown --release)..."
./tools/cargo.sh build -p bh-web --target wasm32-unknown-unknown --release

TARGET_DIR="${CARGO_TARGET_DIR:-$HOME/.cache/blackhole-sim-target}"
WASM_SRC="$TARGET_DIR/wasm32-unknown-unknown/release/bh_web.wasm"
WASM_DST="$ROOT_DIR/web-harness/bh_web.wasm"

cp "$WASM_SRC" "$WASM_DST"
ls -lh "$WASM_DST"
echo "[build-wasm] listo. Sirve la raíz del repo (p. ej. python3 -m http.server 8080) y abre /web-harness/"
