#!/usr/bin/env bash
# Gate headless (T3.2/T3.3a/T3.3b/T3.4/T4.2): Brave/Chrome headless sobre file:// +
# ?probe=N. Exit 0 solo si: sin errores de consola + data-ready="1" + log de
# compilación GLSL vacío + data-probe="N" (ticks simulados) + data-phase="flying"
# + máscara de sombra presente
# (data-black-frac en [0.02, 0.10], centroide en ±0.15, borde ≈ analítico ±3 px)
# + fondo estelar presente (data-bg-max en [0.20, 1.0]) + run &steps=1 con
# fracción ≈ 0 (el uniform de budget es efectivo) + cobertura de disco en
# [0.30, 0.85] (run &disk=1) + evidencia visual .browser-tmp/shot.png y
# shot-disk.png (runs &shot=1; opt-out con arg3=0).
# Artefactos en .browser-tmp/ (gitignored): profile, DOM volcado, stderr.
# El exit code propio del browser NO es la señal (SwiftShader puede advertir);
# la señal son el DOM y el stderr capturados.
# Uso: bash tools/browser-check.sh [probe=30] [budgetMs=4000] [shot=1] [windowSize=780,580]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PROBE="${1:-30}"
BUDGET="${2:-4000}"
SHOT="${3:-1}"
# Tamaño de ventana (T6.5): default 780,580 = baseline determinista documentada
# (inner 780×443). Argumento opcional para correr el gate a otra resolución
# (p. ej. 1920,1080); las métricas de sombra se derivan del canvas real
# (tools/shadow-edge.mjs), los rangos de frac son estables en NDC (uFocal).
WS="${4:-780,580}"
# Piso del contraste de disco (T17.6): baseline medido 0.5765 (780×580 y 1080p,
# post-Hito 17). Un disco difuminado sin nubes no llega al piso; override por env.
CONTRAST_MIN="${CONTRAST_MIN:-0.40}"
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

BASE="file://$ROOT/index.html"
# Timeout duro del browser: un page con WebGL fallido puede colgar el dump-dom
# (stall de SwiftShader ReadPixels observado en Brave 159). Browser colgado =
# DOM vacío = FAIL (exit ≠ 0), nunca un cuelgue indefinido del gate.
BROWSER_TIMEOUT=$(( BUDGET / 1000 + 20 ))

run_probe() { # $1 = query con '?' inicial, $2 = archivo DOM destino; eco: exit del browser
  set +e
  timeout -k 5 "$BROWSER_TIMEOUT" "$BROWSER" \
    --headless=new --disable-gpu --no-sandbox --disable-extensions \
    --enable-unsafe-swiftshader \
    --enable-logging=stderr --virtual-time-budget="$BUDGET" \
    --user-data-dir="$PROFILE" \
    --window-size="$WS" \
    --dump-dom "$BASE$1" >"$2" 2>"$STDERR_LOG"
    # --window-size fijo: headless=new persiste el tamaño de ventana en el
    # perfil entre corridas; sin flag explícito el framebuffer (y las métricas
    # de sombra) dependen del estado residual del perfil => gate no determinista.
    # 580 => inner 780x443 (baseline documentada): este build de Brave resta
    # 137 px de chrome vertical en headless (medido: 600->463, 443->306).
  local rc=$?
  set -e
  echo "$rc"
}

attr() { # $1 = archivo DOM, $2 = nombre de atributo (sin prefijo data-)
  grep -o "data-$2=\"[^\"]*\"" "$1" | head -1 | cut -d'"' -f2
}

fail() {
  echo "browser-check: FAIL — $1" >&2
  exit 1
}

# Señal de consola: main.js loguea TODOS sus errores con prefijo "main:" y las
# excepciones no capturadas llegan como "Uncaught". Se grep-ea `"main:` (la
# comilla es del formateo de Chromium: el mensaje va entrecomillado) para no
# matchear sufijos como "remaining:". NO se grep-ea "CONSOLE" a secas: el
# driver SwiftShader loguea mensajes inofensivos como "INFO:CONSOLE ... GL
# Driver Message ... GPU stall due to ReadPixels" (falso positivo), y el ruido
# dbus/sandbox del entorno headless tampoco matchea.
check_console() {
  if grep -qE '"main:|Uncaught|FATAL:' "$STDERR_LOG"; then
    grep -E '"main:|Uncaught|FATAL:' "$STDERR_LOG" | head -5 >&2
    fail "errores de consola capturados"
  fi
}

# --- Run 1: máscara de sombra con budget de steps por defecto (T3.3a) ---
RC=$(run_probe "?probe=$PROBE" "$DOM")
[ -s "$DOM" ] || fail "DOM vacío (browser exit=$RC)"
grep -q 'data-ready="1"' "$DOM" || fail 'canvas sin data-ready="1"'
grep -q "data-probe=\"$PROBE\"" "$DOM" || fail "canvas sin data-probe=\"$PROBE\""
grep -q 'data-glsl-log=""' "$DOM" || fail "log de compilación GLSL no vacío"
grep -q 'data-phase="flying"' "$DOM" || fail "run 1 sin fase flying (la sonda arranca la simulación; T4.2)"
check_console
# Sombra presente y centrada. RECALIBRACIÓN T14.6 (2026-12-15, aprobada por el
# usuario): cámara default 10M → √701M ≈ 26.48M (encuadre del disco completo).
# Antes: frac ∈ [0.15, 0.40], baseline 0.3456. Ahora: frac ∈ [0.02, 0.10],
# baseline medido 0.0401 (radio angular del borde ∝ b_crit/r_obs; el borde
# analítico ±3 px sigue anclado y mide ±0.5 px: [324,455] vs [323.5,455.5]).
# T15.1 (2026-12-15): la medición pasa de "píxeles casi negros del canvas" a la
# alpha de máscara del FBO de escena — el fondo es negro puro (fidelity a
# Example.webp) y el color ya no distingue sombra de cielo. UMBRALES SIN
# CAMBIOS: la máscara reproduce el baseline bit a bit (780×580: frac=0.0401,
# borde [324,455]; 1080p: frac=0.0347, borde [819,1100]).
FRAC=$(attr "$DOM" black-frac)
[ -n "$FRAC" ] || fail "canvas sin data-black-frac"
awk -v f="$FRAC" 'BEGIN { exit !(f >= 0.02 && f <= 0.10) }' || fail "fracción de sombra $FRAC fuera de [0.02, 0.10]"
CX=$(attr "$DOM" black-cx)
CY=$(attr "$DOM" black-cy)
[ -n "$CX" ] && [ -n "$CY" ] || fail "canvas sin data-black-cx/cy"
awk -v c="$CX" 'BEGIN { exit !(c >= -0.15 && c <= 0.15) }' || fail "centroide sombra cx=$CX fuera de ±0.15"
awk -v c="$CY" 'BEGIN { exit !(c >= -0.15 && c <= 0.15) }' || fail "centroide sombra cy=$CY fuera de ±0.15"
# --- T3.4: fondo estelar (bg-max = canal RGB máx / 255). Sólo fondo plano
# da ≤ 0.06; núcleos de estrellas alcanzan ~1. El rango prueba que el campo
# estelar se muestrea (y no satura todo el framebuffer).
BGMAX=$(attr "$DOM" bg-max)
[ -n "$BGMAX" ] || fail "canvas sin data-bg-max"
awk -v v="$BGMAX" 'BEGIN { exit !(v >= 0.20 && v <= 1.0) }' || fail "luminancia de fondo $BGMAX fuera de [0.20, 1.0] (estrellas ausentes o saturación)"
# --- T3.3b: borde analítico de la sombra en la fila de referencia ---
# tools/shadow-edge.mjs deriva el borde de src/config.js (fuente canónica;
# desde T4.2 main.js lo importa directamente — no hay espejo que derive).
# Tolerancia: 0.5 px de cuantización + error de integración (~2 px) = ±3 px.
CANVAS_TAG=$(grep -o '<canvas[^>]*>' "$DOM" | head -1)
CW=$(printf '%s' "$CANVAS_TAG" | grep -o 'width="[0-9]*"' | head -1 | cut -d'"' -f2)
CH=$(printf '%s' "$CANVAS_TAG" | grep -o 'height="[0-9]*"' | head -1 | cut -d'"' -f2)
[ -n "$CW" ] && [ -n "$CH" ] || fail "canvas sin width/height en el DOM"
SL=$(attr "$DOM" shadow-left)
SR=$(attr "$DOM" shadow-right)
[ -n "$SL" ] && [ -n "$SR" ] || fail "canvas sin data-shadow-left/right"
read -r EXP_L EXP_R <<<"$(node "$ROOT/tools/shadow-edge.mjs" "$CW" "$CH")"
TOL="${SHADOW_TOL:-3}"
awk -v m="$SL" -v e="$EXP_L" -v t="$TOL" 'BEGIN { d = m - e; if (d < 0) d = -d; exit !(d <= t) }' || fail "borde izquierdo $SL fuera de ±$TOL px del analítico $EXP_L"
awk -v m="$SR" -v e="$EXP_R" -v t="$TOL" 'BEGIN { d = m - e; if (d < 0) d = -d; exit !(d <= t) }' || fail "borde derecho $SR fuera de ±$TOL px del analítico $EXP_R"

# --- Run 2: steps=1 => el uniform de budget es efectivo (sin sombra) ---
RC=$(run_probe "?probe=$PROBE&steps=1" "$DOM")
[ -s "$DOM" ] || fail "DOM vacío run steps=1 (browser exit=$RC)"
grep -q 'data-ready="1"' "$DOM" || fail 'run steps=1 sin data-ready="1"'
grep -q 'data-glsl-log=""' "$DOM" || fail "run steps=1 con log GLSL no vacío"
check_console
FRAC1=$(attr "$DOM" black-frac)
[ -n "$FRAC1" ] || fail "run steps=1 sin data-black-frac"
awk -v f="$FRAC1" 'BEGIN { exit !(f < 0.01) }' || fail "steps=1 debería dar ~0 sombra, got $FRAC1"

# --- Run 4 (T3.5, vista de solo-disco): cobertura del disco + evidencia ---
# &disk=1 apaga fondo/estrellas: data-disk-frac = fracción de píxeles con
# emisión > 8/255. RECALIBRACIÓN T14.6 (2026-12-15, aprobada): desde 26.48M el
# disco NT 6–24M + arcos lensados ocupan la banda ecuatorial. Antes: [0.01, 0.50],
# baseline 0.2952. Ahora: [0.30, 0.85], baseline medido 0.5095. shot-disk.png es
# la evidencia visual (inspección humana).
DISK_DOM="$TMP/dom-disk.html"
RC=$(run_probe "?probe=$PROBE&disk=1&shot=1" "$DISK_DOM")
[ -s "$DISK_DOM" ] || fail "DOM vacío run disk (browser exit=$RC)"
grep -q 'data-ready="1"' "$DISK_DOM" || fail 'run disk sin data-ready="1"'
grep -q 'data-glsl-log=""' "$DISK_DOM" || fail "run disk con log GLSL no vacío"
check_console
DISK_FRAC=$(attr "$DISK_DOM" disk-frac)
[ -n "$DISK_FRAC" ] || fail "run disk sin data-disk-frac"
awk -v f="$DISK_FRAC" 'BEGIN { exit !(f >= 0.30 && f <= 0.85) }' || fail "cobertura de disco $DISK_FRAC fuera de [0.30, 0.85]"
# --- T17.6 (ADITIVA): contraste de disco = p99−p50 de luminancia de píxeles
# encendidos (data-disk-contrast, [0,1]). Ancla de nitidez de nubes: un disco
# difuminado (pre-T17) daría contraste bajo; grumos/voids/filamentos lo suben.
# El resto del gate (sombra, cobertura, steps) no cambia.
DISK_CONTRAST=$(attr "$DISK_DOM" disk-contrast)
[ -n "$DISK_CONTRAST" ] || fail "run disk sin data-disk-contrast (T17.6)"
awk -v c="$DISK_CONTRAST" 'BEGIN { exit !(c >= CONTRAST_MIN && c <= 0.95) }' || fail "contraste de disco $DISK_CONTRAST fuera de [CONTRAST_MIN, 0.95]"
if [ "$SHOT" != "0" ]; then
  DISK_SHOT_URL=$(attr "$DISK_DOM" shot)
  [ -n "$DISK_SHOT_URL" ] || fail "run disk sin data-shot"
  printf '%s' "$DISK_SHOT_URL" | sed 's|^data:image/png;base64,||' | base64 -d >"$TMP/shot-disk.png"
  head -c 8 "$TMP/shot-disk.png" | grep -q $'\x89PNG' || fail "shot-disk.png sin magic PNG"
fi
# --- Run 3 (T3.4, opt-out con arg3=0): evidencia visual .browser-tmp/shot.png
# El gate valida la ruta (atributo + magic PNG); la inspección visual del
# contenido (anillo de Einstein, curvatura estelar) es humana/agente sobre el
# PNG, documentada en progress.md.
if [ "$SHOT" != "0" ]; then
  SHOT_DOM="$TMP/dom-shot.html"
  RC=$(run_probe "?probe=$PROBE&shot=1" "$SHOT_DOM")
  [ -s "$SHOT_DOM" ] || fail "DOM vacío run shot (browser exit=$RC)"
  SHOT_URL=$(attr "$SHOT_DOM" shot)
  [ -n "$SHOT_URL" ] || fail "run shot sin data-shot"
  printf '%s' "$SHOT_URL" | sed 's|^data:image/png;base64,||' | base64 -d >"$TMP/shot.png"
  head -c 8 "$TMP/shot.png" | grep -q $'\x89PNG' || fail "shot.png sin magic PNG"
fi

echo "ok   browser-check: sombra frac=$FRAC centrada ($CX,$CY) borde [$SL,$SR] ≈ analítico [$EXP_L,$EXP_R] ±$TOL px, bg-max=$BGMAX, disco=$DISK_FRAC, steps=1 => frac=$FRAC1 (browser exit=$RC)"