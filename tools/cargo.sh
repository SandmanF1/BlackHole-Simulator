#!/usr/bin/env bash
# Wrapper de Cargo para la rama Rust: exporta un CARGO_TARGET_DIR externo fijo
# (evitando rutas locales con ":" que rompen builds de Cargo y preservando caché
# incremental entre invocaciones) y reenvía todos los argumentos a cargo.
set -euo pipefail

CARGO_BIN="${HOME}/.cargo/bin/cargo"
if [ ! -x "$CARGO_BIN" ]; then
  CARGO_BIN="$(command -v cargo || true)"
fi
if [ -z "$CARGO_BIN" ] || [ ! -x "$CARGO_BIN" ]; then
  echo "tools/cargo.sh: cargo no encontrado en PATH ni en ~/.cargo/bin" >&2
  exit 2
fi

export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-${XDG_CACHE_HOME:-$HOME/.cache}/blackhole-sim-target}"
exec "$CARGO_BIN" "$@"
