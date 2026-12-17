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
exec "$BROWSER_BIN" --enable-features=Vulkan --enable-unsafe-webgpu "file://$ROOT/index.html" "$@"
