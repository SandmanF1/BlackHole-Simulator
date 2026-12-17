#!/usr/bin/env bash
# Lanzador local de BlackHole/Alone: abre index.html en Brave/Chromium/Chrome
# con WebGPU (Vulkan) habilitado; no necesita servidor (file://, 100% offline).
set -euo pipefail
cd "$(dirname "$0")"
ROOT="$(pwd)"
BROWSER_BIN="${BROWSER_BIN:-}"
if [ -z "$BROWSER_BIN" ]; then
  for cand in brave brave-browser chromium chromium-browser google-chrome google-chrome-stable; do
    if command -v "$cand" >/dev/null 2>&1; then BROWSER_BIN="$(command -v "$cand")"; break; fi
  done
fi
if [ -z "$BROWSER_BIN" ]; then
  echo "abrir: navegador no encontrado (brave/chromium/chrome)" >&2
  exit 2
fi
PROFILE="${BLACKHOLE_PROFILE:-${XDG_DATA_HOME:-$HOME/.local/share}/blackhole-alone/browser-profile}"
mkdir -p "$PROFILE"
# Perfil dedicado: evita que una instancia previa de Brave ignore los flags
# (singleton) y garantiza el adaptador Vulkan hardware en vez de SwiftShader.
exec "$BROWSER_BIN" --enable-features=Vulkan --enable-unsafe-webgpu \
  --user-data-dir="$PROFILE" --no-first-run --no-default-browser-check \
  "file://$ROOT/index.html" "$@"
