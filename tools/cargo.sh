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

# Wrapper de Cargo para la rama Rust: exporta un CARGO_TARGET_DIR externo fijo
# (evitando rutas locales con ":" que rompen builds de Cargo y preservando caché
# incremental entre invocaciones) y reenvía todos los argumentos a cargo.
set -euo pipefail

# Hecho por Favián M. Ramírez E. - 201810309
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
