#!/usr/bin/env bash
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
