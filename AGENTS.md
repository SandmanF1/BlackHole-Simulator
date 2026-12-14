# AGENTS.md — BlackHole/Alone

Simulación navegable de agujero negro Schwarzschild. Entrada: `index.html` (100% offline, `file://`, cero dependencias externas). **Plan maestro: `PLAN.md` (raíz).** Toda corrida lee `PLAN.md` + `progress.md` + este archivo y ejecuta **una sola tarea atómica**.

## Comandos
| Comando | Uso |
|---|---|
| `npm test` | `node tests/run.mjs` — descubre `tests/*.test.mjs`, exit ≠ 0 ante cualquier fallo |
| `./verify.sh` | contrato estricto: `node tests/run.mjs && node tests/oracle.mjs` |
| `npm run build` | `node tools/bundle.mjs` → `dist/blackhole.js` (bundle versionado; lo único que carga `index.html`) |
| `bash tools/browser-check.sh` | gate headless Brave/Chrome sobre `file://` + `?probe=N` (se crea en T3.2) |

Flags del gate browser (ver `progress.md`): `--headless=new --disable-gpu --no-sandbox --disable-extensions --enable-unsafe-swiftshader --enable-logging=stderr --virtual-time-budget=N --user-data-dir=<repo>/.browser-tmp/profile --dump-dom`. Exit 0 solo si: sin errores de consola (cualquier `CONSOLE` en stderr — Brave loguea `console.error` como `INFO:CONSOLE`) + `data-ready="1"` + `data-glsl-log=""` + `data-probe="N"` en el canvas.

## Estructura
```
index.html  package.json  verify.sh  PLAN.md  bugs.md  progress.md  AGENTS.md
tools/bundle.mjs        # bundler propio ES→IIFE (stub en Hito 0, real en T4.5/T4.6)
tools/browser-check.sh  # gate headless (T3.2)
dist/blackhole.js       # bundle generado, versionado
src/config.js units.js rng.js state.js gravity.js integrator.js observables.js
    checks.js vec.js ship.js sim.js  # capa PURA (física/sim); checks = aserciones compartidas (B4/T6.2c), vec = álgebra vectorial única (B5/T6.2d)
src/input.js gl.js render.js hud.js main.js   # capa DOM (input y hooks son puras/testables; hooks.js = parseo de hooks de sonda B9/T6.3d)
tests/run.mjs oracle.mjs harness.mjs *.test.mjs
```

## Controles previstos
WASD + flechas = propulsores · ratón = orientar · Shift = freno · C = cámara (nave/libre) · P = pausa · Enter = confirmar/reiniciar · 1–4 = presets de órbita · F = panel de física · M = mute audio · F12 = fotografía (T7.2).

## Reglas de arquitectura (no negociables, detalle en PLAN.md §0)
- **A1.** Física/simulación = módulos puros sin DOM/WebGL; render solo consume estado (solo lectura).
- **A2.** Timestep fijo `dt = 1/120 s`; el loop inyecta dt; shader = función pura del estado.
- **A3.** Toda aleatoriedad por PRNG con semilla inyectada (`src/rng.js`); `Math.random` prohibido en lógica.
- **A4.** Magic numbers prohibidos en lógica: viven en `src/config.js`.
- **A5.** Cero `new` por frame en steady-state (pooling); shader sin allocations.
- **A6.** Commit por tarea completada: `T<id> <resumen>`; repo verde en cada commit.
- **A7.** GLSL validado con `node --check` del string JS; compilación real en el gate browser.
- **A8.** Nada de `fetch`/CDN/módulos ES en runtime: `file://` con un solo `<script>` (IIFE del bundle).

## Contrato del oráculo (`tests/oracle.mjs`)
- Doble replay con la misma semilla → `canonicalState` idéntico (string exacto + sha256); semillas distintas divergen. Un solo run no prueba nada.
- Serialización canónica: claves ordenadas, números exactos, `-0`→`0`, `NaN` aborta; excluir solo lo visual (cámara).
- Invariantes: sin NaN/Infinity, `r ≥ 0`, conservación de `L`/`Ẽ` sin empuje, captura idempotente (evento 1×), sin entidades muertas residuales, paso determinista.
- Frontera obligatoria: `ticks=0`, listas vacías, esquinas exactas (`r = r_s`, `b = b_crit`).
- Exit 0 solo si todo pasa; nunca `|| true`. Sabotajes bilaterales **solo en copia `tmp-sabotage/` dentro del repo** (restricción del usuario: prohibido salir de la carpeta del proyecto), borrada tras la prueba.
- Anti reward hacking: tests/oráculo son contratos; ante fallo se corrige el código, nunca se relaja la prueba.

## Especificación física (anclas de tests)
Unidades geométricas G=c=1, `M` default 1 → `r_s = 2M`.
- **Fotones (null):** `b² = |r⃗×d|²`, `a⃗ = −3M·b²·r⃗/r⁵`. Deflexión débil `α ≈ 4M/b`; captura en `b_crit = √27·M`; esfera de fotones inestable en `r = 3M`.
- **Nave (temporal, plano ecuatorial):** `L = |r⃗×v⃗|`, `a⃗ = (−M/r² + L²/r³ − 3M·L²/r⁴)·r̂`. Preceso `Δφ ≈ 6πM/(a(1−e²))`; ISCO circular en `r = 6M` (estable fuera, inestable dentro); caída desde reposo contra integral cicloidal/`τ(r)` cerrada.
- **Observables:** `1+z = 1/√(1−r_s/r_emit)`; dilatación estática `√(1−r_s/r)`; marea `~2M/r³`.
- **Display:** `src/units.js` es la única fuente de conversión (px, km, proper time).

## Presupuesto anti-compaction (contrato duro, detalle en PLAN.md §0)
≤ 3 archivos `src/` por tarea · ≤ 1 test nuevo · ~250 líneas netas (código+tests) · ≤ 4 lecturas para entender la tarea. Si excede: **subdividir en `PLAN.md` primero** (commit de la subdivisión) y ejecutar solo la primera sub-tarea. Higiene: cambios quirúrgicos, `./verify.sh` (salida compacta), no volcar archivos enteros. Tarea enterrada a mitad → dejar `[~]` con nota exacta en `progress.md`.

## Estado
Marcadores y siguiente tarea: sección **Estado actual** de `PLAN.md`. Bugs: `bugs.md`. Lecciones por corrida: `progress.md`.
