#!/usr/bin/env bash
# Gate headless (T3.2): Brave/Chrome headless sobre file:// + ?probe=N.
# Exit 0 solo si: sin errores de consola + data-ready="1" en el canvas +
# log de compilación GLSL vacío (data-glsl-log="") + data-probe="N" publicado.
# Artefactos en .browser-tmp/ (gitignored): profile, DOM volcado, stderr.
# El exit code propio del browser NO es la señal (SwiftShader puede advertir);
# la señal son el DOM y el stderr capturados.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROBE="${1:-30}"
BUDGET="${2:-4000}"
TMP="$ROOT/.browser-tmp"
PROFILE="$TMP/profile"
DOM="$TMP/dom.html"
STDERR_LOG="$TMP/stderr.log"
mkdir -p "$PROFILE"

BROWSER=""
for cand in brave brave-browser chromium chromium-browser google-chrome google-chrome-stable; do
  if command -v "$cand" >/dev/null 2>&1; then
    BROWSER="$(command -v "$cand")"
    break
  fi
done
if [ -z "$BROWSER" ]; then
  echo "browser-check: navegador no encontrado (brave/chromium/google-chrome)" >&2
  exit 2
fi

# Bundle fresco desde src (el gate prueba lo que se envía).
node "$ROOT/tools/bundle.mjs" >/dev/null

URL="file://$ROOT/index.html?probe=$PROBE"
# Timeout duro del browser: un page con WebGL fallido puede colgar el dump-dom
# (stall de SwiftShader ReadPixels observado en Brave 159). Browser colgado =
# DOM vacío = FAIL (exit ≠ 0), nunca un cuelgue indefinido del gate.
BROWSER_TIMEOUT=$(( BUDGET / 1000 + 20 ))
set +e
timeout -k 5 "$BROWSER_TIMEOUT" "$BROWSER" \
  --headless=new --disable-gpu --no-sandbox --disable-extensions \
  --enable-unsafe-swiftshader \
  --enable-logging=stderr --virtual-time-budget="$BUDGET" \
  --user-data-dir="$PROFILE" \
  --dump-dom "$URL" >"$DOM" 2>"$STDERR_LOG"
BROWSER_EXIT=$?
set -e

fail() {
  echo "browser-check: FAIL — $1" >&2
  exit 1
}

[ -s "$DOM" ] || fail "DOM vacío (browser exit=$BROWSER_EXIT)"
grep -q 'data-ready="1"' "$DOM" || fail 'canvas sin data-ready="1"'
grep -q "data-probe=\"$PROBE\"" "$DOM" || fail "canvas sin data-probe=\"$PROBE\""
grep -q 'data-glsl-log=""' "$DOM" || fail "log de compilación GLSL no vacío"
# Señal de consola: main.js loguea TODOS sus errores con prefijo "main:" y las
# excepciones no capturadas llegan como "Uncaught". Se grep-ea `"main:` (la
# comilla es del formateo de Chromium: el mensaje va entrecomillado) para no
# matchear sufijos como "remaining:". NO se grep-ea "CONSOLE" a secas: el
# driver SwiftShader loguea mensajes inofensivos como "INFO:CONSOLE ... GL
# Driver Message ... GPU stall due to ReadPixels" (falso positivo), y el ruido
# dbus/sandbox del entorno headless tampoco matchea.
if grep -qE '"main:|Uncaught|FATAL:' "$STDERR_LOG"; then
  grep -E '"main:|Uncaught|FATAL:' "$STDERR_LOG" | head -5 >&2
  fail "errores de consola capturados"
fi

echo "ok   browser-check: data-ready=1 data-probe=$PROBE glsl-log vacío (browser exit=$BROWSER_EXIT)"