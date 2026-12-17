#!/usr/bin/env bash
# Contrato estricto de verificación de la rama Rust (R0–R8).
# Exit != 0 ante cualquier fallo de compilación, tests, clippy o compatibilidad wasm32.
set -euo pipefail
cd "$(dirname "$0")"

echo "[verify-rust] cargo check --workspace"
./tools/cargo.sh check --workspace

echo "[verify-rust] cargo test --workspace"
./tools/cargo.sh test --workspace

echo "[verify-rust] cargo clippy --workspace -- -D warnings"
./tools/cargo.sh clippy --workspace -- -D warnings

echo "[verify-rust] cargo check -p bh-web --target wasm32-unknown-unknown"
./tools/cargo.sh check -p bh-web --target wasm32-unknown-unknown

echo "[verify-rust] OK"
