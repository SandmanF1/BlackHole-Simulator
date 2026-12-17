#!/usr/bin/env bash
# Compila el frontend WASM y genera dist/frontend.wasm + src/frontend/wasm_bytes.js
# Requiere rustup con target wasm32-unknown-unknown (rustup target add wasm32-unknown-unknown).
set -euo pipefail
cd "$(dirname "$0")/.."
CARGO="${HOME}/.cargo/bin/cargo"
if [ ! -x "$CARGO" ]; then CARGO="$(command -v cargo || true)"; fi
if [ -z "$CARGO" ] || [ ! -x "$CARGO" ]; then
  echo "build-wasm: cargo no encontrado" >&2
  exit 2
fi
if ! "$CARGO" --version >/dev/null 2>&1; then
  echo "build-wasm: cargo inválido" >&2
  exit 2
fi
if ! "$CARGO" rustc --print target-list >/dev/null 2>&1; then :; fi
# El path del repo contiene ":" (benchmark Qwen4:35b); cargo/rustc falla al
# unir LD_LIBRARY_PATH con ":" en el target dir. Target fuera del repo.
TARGET_DIR="${CARGO_TARGET_DIR:-${TMPDIR:-/tmp}/blackhole-wasm-target}"
export CARGO_TARGET_DIR="$TARGET_DIR"
"$CARGO" build --release --target wasm32-unknown-unknown --manifest-path wasm/frontend/Cargo.toml
WASM="$TARGET_DIR/wasm32-unknown-unknown/release/blackhole_frontend.wasm"
mkdir -p dist
cp "$WASM" dist/frontend.wasm
node tools/embed-wasm.mjs
echo "build-wasm: dist/frontend.wasm ($(wc -c < dist/frontend.wasm) bytes)"
