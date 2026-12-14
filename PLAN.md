# PLAN.md — Simulación Navegable de Agujero Negro (Schwarzschild) — "ALONE"

> **Propósito de este archivo:** plan maestro ejecutado con **sesiones de contexto limpio**. Cada corrida DEBE: (1) leer este archivo, (2) localizar **Estado actual**, (3) ejecutar **una sola tarea atómica** pendiente, (4) verificar con pruebas reproducibles (`./verify.sh`), (5) actualizar marcadores, `bugs.md` y `progress.md`, (6) hacer commit y dejar el repo coherente. **Nunca marcar una tarea `[x]` sin evidencia de verificación.** Ninguna tarea puede requerir memoria de sesiones anteriores: todo lo necesario vive en este archivo + `AGENTS.md`.

---

## 0. Metadatos

| Campo | Valor |
|---|---|
| Proyecto | `BlackHole/Alone` — simulación navegable de agujero negro Schwarzschild |
| Entrada ejecutable | `index.html` (100% offline, `file://`, cero dependencias externas) |
| Stack | HTML5 + **WebGL1** (shaders GLSL ES 1.0 embebidos como strings JS) + JS vanilla (ES modules); Node ≥ 20 para tests/oráculo; bundler propio para `file://` |
| Plan maestro | `PLAN.md` en la raíz (este archivo) |
| Bugs | `bugs.md` (top 10 problemas, se llena desde el ciclo de debug) |
| Progreso | `progress.md` (3–5 líneas por corrida: qué cambió, qué falló, qué restricción se descubrió) |
| Documentación final | `Documentación.html` + `docs/` (convención v2 del AGENTS.md global; se crea al cerrar el proyecto) |

### Requisitos del usuario (contrato mínimo)
- [R1] Agujero negro **navegable**: el usuario pilota una **nave** con propulsores e inercia alrededor de un BH Schwarzschild.
- [R2] **WebGL raymarching** con lente gravitacional por integración de geodésicas (fotones), no una distorsión de pantalla falsa.
- [R3] Física **Schwarzschild** (estático, no rotante): radio de Schwarzschild, esfera de fotones (1.5 r_s), ISCO (3 r_s), redshift gravitacional y dilatación temporal visibles/medibles.
- [R4] Mecánica orbital de la nave: órbitas elípticas con **preceso de perihelio**, fuerzas de marea, captura por el horizonte, caída libre relativista.
- [R5] Planificación por **hitos + tareas atómicas** con estado y criterios de aceptación (este archivo).
- [R6] Verificación **reproducible** por tarea: tests Node + oráculo determinista (doble replay, hash canónico, invariantes).
- [R7] `bugs.md` (top 10) + `progress.md` (3–5 líneas por vuelta).
- [R8] Cada corrida de modelo local debe poder cerrar **exactamente una tarea** con `./verify.sh` en verde y commit.
- [R9] **Ninguna tarea puede provocar compactación de contexto antes de terminarse** (ver contrato anti-compaction más abajo): las tareas ya están dimensionadas para caber holgadamente en una sesión.

### Hitos (fases, en orden estricto)
1. **Hito 0** — Esqueleto y contrato de verificación.
2. **Hito 1** — Núcleo físico determinista (unidades, geodésicas, integradores, observables).
3. **Hito 2** — Simulación de vuelo (nave, propulsores, colisión con horizonte, telemetría).
4. **Hito 3** — Render WebGL (escena, shader de lente gravitacional, disco de acreción).
5. **Hito 4** — Integración jugable (input, cámara, bundle, gate de navegador headless).
6. **Hito 5** — Contenido y pulido (estrellas, presets de órbita, telemetría completa, audio opcional).
7. **Hito 6** — Debug, refactor y oráculo final.
8. **Hito 7** — Extras opcionales (Kerr aproximado, etc.).
9. **Hito 8** — Cierre: documentación v2 + purga de comentarios técnicos.

### Convenciones de estado de tareas
`[ ]` pendiente · `[~]` en progreso (máximo 1 a la vez) · `[x]` completada con verificación · `[!]` bloqueada (explicar) · `[-]` cancelada (explicar)

### Presupuesto de tamaño por tarea — CONTRATO ANTI-COMPACTION
> **Modo de fallo que esto evita:** una tarea grande encola decenas de tool calls, el contexto se satura, el harness compacta **a mitad de la tarea**, el modelo pierde el estado de lo ya implementado y reinicia o repite trabajo → **bucle infinito**. Por eso el tamaño es un **contrato duro**, no una sugerencia, y las tareas de este plan ya fueron subdivididas a propósito bajo él (geodésicas de fotón en 2 tareas, geodésicas de nave en 2, shader en 3, bundler en 2, fixes de bugs en 2).

**Límites por tarea (duros):**
- ≤ **3 archivos** `src/` creados o modificados (los tests no cuentan).
- ≤ **1 archivo de test nuevo** por tarea (ampliar uno existente está permitido).
- ≤ **~250 líneas netas** de código + tests combinados.
- ≤ **4 archivos leídos** para entender la tarea (PLAN.md, progress.md, AGENTS.md + los archivos del módulo).

**Reglas asociadas:**
1. **Subdividir antes de implementar, no después de fallar.** Si al leer la tarea se advierte que excede el presupuesto, se PARA, se subdivide en `PLAN.md` (T<id>a, T<id>b, … o renumeración secuencial), se hace commit de la subdivisión y se ejecuta solo la primera sub-tarea.
2. **Higiene de contexto:** no leer el repo completo ni volcar archivos enteros a la conversación; editar con cambios quirúrgicos; correr `./verify.sh` (salida compacta) en vez de inspeccionar código a mano.
3. **Commits incrementales:** cada commit debe dejar el repo **verde**; ante duda, commitear pedazos pequeños y verificables.
4. **Tarea enterrada a mitad:** si una corrida se acerca a compactación sin cerrar la tarea, dejarla `[~]` con una nota exacta de dónde quedó (archivo, función, siguiente paso) en `progress.md` y cerrar la sesión; la siguiente corrida la retoma sin re-derivar.
5. Si una tarea sigue siendo demasiado grande tras subdividir (caso raro: T3.3 shader, T7.1 Kerr), se parte en sub-tareas **con artefacto verificable propio cada una** (mask de sombra, readPixels, fixture…).

### Estructura de archivos objetivo
```
index.html            # entrada; carga dist/blackhole.js (script clásico) sobre file://
package.json          # {"type":"module"}; scripts: test / verify / build
tools/
  bundle.mjs          # bundler propio sin dependencias: grafo ES de src/ → IIFE clásico
  browser-check.sh    # gate headless: Brave/Chrome sobre file:// + ?probe=N
dist/
  blackhole.js        # bundle generado (versionado; lo único que carga index.html)
src/
  config.js           # TODAS las constantes (física, balance, render, HUD) — A4
  units.js            # conversión unidades geométricas ↔ unidades de display
  rng.js              # PRNG mulberry32 con semilla + streams deterministas
  state.js            # estado del sim + máquina de estados + serialización canónica
  gravity.js          # campo gravitatorio + geodésicas (fotón/nave) — FUNCIÓN PURA
  integrator.js       # RK4 + helpers de paso fijo — FUNCIÓN PURA
  observables.js      # redshift, dilatación temporal, mareas, capture radius — PURA
  ship.js             # nave: estado, propulsores, integración, captura — PURA
  sim.js              # composición pura del tick (orden canónico de fases) — PURA
  input.js            # teclado/ratón → comandos abstractos (testable sin DOM)
  gl.js               # capa WebGL mínima: shaders, buffers, uniforms (DOM)
  render.js           # composición de la escena: uniforms por frame (DOM)
  hud.js              # telemetría y pantallas (DOM)
  main.js             # bootstrap + loop de timestep fijo (única capa DOM de entrada)
shaders/
  (embedidos como strings en src/gl.js o src/render.js; sin fetch en runtime)
tests/
  run.mjs             # runner: descubre tests/*.test.mjs, exit 0 solo si todo pasa
  oracle.mjs          # oráculo: doble replay + hash canónico + invariantes + fronteras
  harness.mjs         # fábrica de simuladores para tests/oráculo (orden canónico)
  *.test.mjs          # suites por módulo
verify.sh             # contrato estricto: node tests/run.mjs && node tests/oracle.mjs
PLAN.md  bugs.md  progress.md  AGENTS.md (a crear en T0.2)
```

### Reglas de arquitectura (no negociables)
- **A1.** Física y simulación = módulos puros importables por Node **sin DOM ni WebGL**. Render/audio = capa separada que solo consume el estado.
- **A2.** Timestep fijo (dt = 1/120 s de simulación). El loop inyecta dt; nada de `requestAnimationFrame` dentro de la lógica. El shader es **función pura del estado** (misma entrada → misma imagen).
- **A3.** Toda aleatoriedad (estrellas, jitter) pasa por el PRNG con semilla inyectada. `Math.random` prohibido en lógica (lint en T6.x).
- **A4.** Magic numbers prohibidos en lógica: viven en `config.js` (incluidas constantes físicas y de render).
- **A5.** Cero `new` por frame en steady-state en la capa lógica (pooling de comandos/eventos); en el shader, cero allocations (todo uniforms/varyings).
- **A6.** Commits de git por tarea completada (mensaje: `T<id> <resumen>`). El repo ya existe.
- **A7.** El GLSL se valida al menos con `node --check` del string JS que lo envuelve; la compilación real se verifica en el gate de navegador (creado en T3.2).
- **A8.** Nada de `fetch`/CDN/módulos ES en runtime: `file://` debe funcionar con un solo `<script>`.

### Especificación física (contrato de referencias — los tests la anclan)
Unidades geométricas **G = c = 1**; masa del BH `M` (default `M = 1` → `r_s = 2`). La nave y los fotones se integran en coordenadas cartesianas planas con radio areal `r`:

- **Geodésica de fotones (null, exacta en Schwarzschild):** con `d` dirección unitaria del rayo y `b² = |r⃗ × d|²` (parámetro de impacto al infinito),
  `a⃗ = −3M·b²·r⃗ / r⁵`  (equivalente a la ecuación de Binet `u'' + u = 3M·u²`, `u = 1/r`).
  Anclas analíticas (tests de Hito 1):
  - Deflexión débil: `α ≈ 4M/b = 2·r_s/b`.
  - Captura: `b_crit = √27·M = 3√3·M`; rayo con `b < b_crit` cae al horizonte, con `b > b_crit` escapa.
  - Esfera de fotones inestable en `r = 3M = 1.5·r_s`.
- **Geodésica temporal (nave sin propulsión, exacta en plano ecuatorial):** con `L = |r⃗ × v⃗|` (momento angular específico),
  `a⃗ = (−M/r² + L²/r³ − 3M·L²/r⁴)·r̂`.
  Anclas analíticas:
  - Preceso de perihelio: `Δφ ≈ 6πM / (a(1−e²))` por órbita (régimen débil).
  - ISCO circular: `r = 6M = 3·r_s`; dentro de ISCO la órbita circular es inestable (test: signo de `V_eff''(6M)`).
  - Caída libre desde el reposo en `r₀`: `r(t)` contra la solución cicloidal de Schwarzschild (nuevotoniano) y la integral `τ(r)` cerrada (relativista).
- **Observables (HUD y tests):**
  - Redshift gravitacional emisora→observador estático: `1 + z = 1/√(1 − r_s/r_emit)` (Doppler por separado si el observador se mueve).
  - Dilatación temporal de la nave vs observador estático en `r`: `dτ/dt = √(1 − r_s/r)` (estático) / `f·ṫ` con `Ẽ = f·ṫ` conservado (en órbita).
  - Marea (tidal): magnitud de referencia `~2M/r³` para el warning de espaguetización.
- **Convención de unidades de display:** `units.js` es la única fuente de conversión (px, km, proper time vs coordinate time). Prohibido convertir en otros módulos.

---

## Hito 0 — Esqueleto del proyecto

- [x] **T0.1** (2026-12-13) Inicializar estructura de directorios y `package.json` (`{"type":"module"}`, scripts `test`/`verify`/`build`), `index.html` mínimo (fondo negro + `<canvas>` + `<script src="dist/blackhole.js">` con stub), `src/main.js` stub, `tools/bundle.mjs` stub que copie `src/main.js` a `dist/blackhole.js` (el bundler real llega en T4.5/T4.6).
  - **CA:** `npm test` ejecuta (0 tests = OK) y sale 0; `index.html` abre en Brave/Chrome sobre `file://` sin errores de consola; `npm run build` produce `dist/blackhole.js`; commit `T0.1`.
- [x] **T0.2** (2026-12-13) Crear `AGENTS.md` del proyecto: estructura, comandos (`npm test`, `./verify.sh`, `npm run build`, `bash tools/browser-check.sh`), controles previstos, reglas A1–A8, contrato del oráculo, resumen de la especificación física, **presupuesto anti-compaction** y puntero a `PLAN.md` como plan maestro.
  - **CA:** un agente frío puede ejecutar la siguiente tarea solo con `PLAN.md` + `AGENTS.md` (leer y confirmar que no falta nada); commit `T0.2`.
- [x] **T0.3** (2026-12-13) `verify.sh` estricto (`set -eu`; `node tests/run.mjs && node tests/oracle.mjs`) + `tests/run.mjs` (descubre `tests/*.test.mjs` en orden alfabético, ejecuta export default si existe, exit ≠ 0 ante cualquier fallo) + `tests/oracle.mjs` base (esqueleto: sin casos todavía, con canonizador y estructura de doble replay).
  - **CA:** con un test fallando a propósito (archivo temporal), `./verify.sh` sale ≠ 0 (probar y eliminar el temporal); nunca `|| true`; commit `T0.3`.

## Hito 1 — Núcleo físico determinista

- [x] **T1.1** (2026-12-13) `src/config.js` + `src/units.js`: constantes físicas (`M`, `RS`, `PHOTON_SPHERE`, `ISCO`, `B_CRIT`, `DT_SIM = 1/120`, límites del dominio) y conversores geométricas↔display (km, s, px) como funciones puras con validación fail-fast.
  - **CA:** tests: `RS === 2M`; conversión ida y vuelta sin deriva (|roundtrip − x| < 1e-9); fail-fast ante unidades desconocidas; lint A1 (sin DOM); commit `T1.1`.
- [x] **T1.2** (2026-12-13) `src/rng.js`: mulberry32 puro (`rngNext` estado uint32 → `{value, state}`) + helpers `randFloat/randInt/pick` + streams por subsistema (`streamState(seed, name)`).
  - **CA:** tests: misma semilla → misma secuencia (1000 valores); semillas distintas → secuencias distintas; sin NaN/Infinity en `[0,1)`; streams aislados (ids/semillas no colisionan); `Math.random` prohibido (grep en tests); commit `T1.2`.
- [x] **T1.3** (2026-12-13) `src/integrator.js`: RK4 de paso fijo para el sistema de 1ª/2ª orden genérico (`step(state, dt, deriv)`), con validación fail-fast de `dt > 0` y estado finito.
  - **CA:** tests: convergencia de orden 4 contra solución exacta (oscilador `ẍ = −x`: error ~ dt⁴ en 50 pasos); frontera `dt` mínimo; NaN en entrada → aborta; commit `T1.3`.
- [x] **T1.4** (2026-12-13) `src/gravity.js` (fotones, parte 1) — **CA corregido, ver bugs.md S1**: exactitud vs geodésica Binet < 0.5% en b = 10/20/50 r_s + fórmula débil < 2% en b ≥ 100 r_s + regresión.
  - **CA (reemplazada por bugs.md S1, 2026-12-13):** ~~deflexión débil `α ≈ 2r_s/b` con error < 2% para `b ≥ 10·r_s`~~ → exactitud vs geodésica exacta < 0.5% en b = 10/20/50 r_s; fórmula débil < 2% solo en b ≥ 100 r_s; sin NaN para `r → 0`; lint A1; commit `T1.4`.
- [x] **T1.5** (2026-12-13) `src/gravity.js` (fotones, parte 2): `tracePhotonRay(state0, dir, M, opts)` con RK4 y corte por horizonte, devolviendo `{captured, escaped, minR, steps, samples}`.
  - **CA:** tests: `b_crit` bilateral exacto dentro de tolerancia (`b_crit − ε` captura, `b_crit + ε` escapa); esfera de fotones: rayo con `b` justo en el límite oscila N ticks cerca de `3M` antes de decidir; captura termina en ticks finitos; commit `T1.5`.
- [x] **T1.6** (2026-12-13) `src/gravity.js` (nave, parte 1): `shipAccel(r, v, L, M)` (forma cartesiana exacta, ver bugs.md #S2) + `shipAngMom` + `shipEnergy` + `propagateShip(state, dt, thrustAccel, M, opts)` con RK4; `L` recalculado del estado.
  - **CA:** tests: sin empuje `L` y `Ẽ` se conservan < 1e-6 relativo en 10 000 pasos; órbita circular a `r = 10M` permanece circular (error radial < 1e-3 tras 1000 ticks); frontera `dt` mínimo; commit `T1.6`.
- [x] **T1.7** (2026-12-13) `src/gravity.js` (nave, parte 2): anclas orbitales — `shipCircularL(radius, M)` (L_circ² = Mr²/(r−3M), fail-fast r ≤ 3M) y `freeFallTau(r0, r, M)` (cicloidal cerrada, dominio 0 < r ≤ r0). Tests en `tests/gravity_orbits.test.mjs` (CA preceso re-especificado, ver bugs.md #S3).
  - **CA:** tests: preceso `Δφ ≈ 6πM/(a(1−e²))` con error < 5% (`a = 20M`, `e = 0.3`, medir por vuelta) → **re-especificado S3**: geodésica numérica vs integral darwiniana exacta < 0.5% (medido 0.0003%) + fórmula débil < 5% solo en p=182M + regresión ratio ∈ (1.30,1.40) en p=18.2; caída desde reposo `r₀ = 10M` contra la integral `τ(r)` cerrada (error < 1%) ✓ (medido 0.002%); ISCO: perturbación radial dentro de `6M` crece (captura en 79456 pasos), fuera oscila (acotada, desv. 0.229 ≈ kick/κ) ✓; commit `T1.7`.
- [x] **T1.8** (2026-12-13) `src/observables.js`: `gravRedshift(r, M)`, `timeDilation(r, M)`, `tidalMagnitude(r, M)`, `isInsideHorizon(r, M)`, `isInsidePhotonSphere(r, M)` (firmas re-especificadas, ver bugs.md #S4). Tests en `tests/observables.test.mjs`.
  - **CA:** tests: `z(r)` monótono ✓, clampado a un máximo de config (`HUD_Z_CLAMP = 1e4`) nunca Infinity ✓ (grilla 2000 puntos en [0, clamp]), `z(r_s·(1+ε)) ≈ 1/√ε` ✓ (ε=1e-8, forma exacta relativa 1e-7 por cancelación fp documentada); dilatación estática = `√(1−r_s/r)` exacto ✓ (1e-15 en 4M, 0 en r_s, identidad `(1+z)·dil = 1` a 1e-14); mareas `∝ 1/r³` ✓ (1/8, 1/27 exactos, lineal en M); fronteras `r = r_s` ✓ (sobre horizonte → false; z satura) y `r = 0` ✓ (predicados admiten r=0 → true; z/dil/marea fail-fast); commit `T1.8`.
- [x] **T1.9** (2026-12-13) `src/state.js`: estado dato puro `{seed, rngState, tick, simTime, phase, ship}` (congelado, ship copiado) + máquina de estados (`boot --start--> flying --capture--> captured`, `Map` seguro contra proto-pollution) + `canonicalState` (claves ordenadas, números exactos round-trip, `-0`→`0`, NaN/Infinity abortan). Tests en `tests/state.test.mjs`.
  - **CA:** tests: transiciones válidas/inválidas (comando inválido = no-op con identidad estricta, incluidos `'constructor'`/`'__proto__'`/`Symbol`) ✓; `canonicalState` determinista ✓ (orden de claves irrelevante, round-trip JSON exacto de `0.1+0.2`, `-0`→`0`, NaN/Infinity abortan); doble replay mismo seed → string idéntico ✓ y semillas distintas divergen ✓; comparación contra canonicalizador genérico de referencia (regla del oráculo: campos nuevos de T2.x no pueden salir fuera del hash) ✓; lint A1 ✓; commit `T1.9`.
- [x] **T1.10** (2026-12-13) Oráculo físico base (`tests/oracle.mjs` + `tests/harness.mjs`): doble replay con semilla de geodésicas (nave en órbita circular r=10M + paquete de 50 rayos fotones con `b = B_CRIT·(0.7+1.3u)` del stream `'photons'`) exigiendo `canonicalState` idéntico (string exacto + sha256) a los 3600 ticks; semillas distintas divergen; invariantes: sin NaN/Infinity, fotones capturados/escapados nunca "fantasma", `r ≥ 0`; frontera `ticks = 0` y listas vacías. 5 casos: replay-3600, divergence, invariants (+conservación L/Ẽ < 1e-10), boundary-ticks0, boundary-empty-packet.
  - **CA:** `./verify.sh` verde ✓ (8 suites + 5 casos, 5.4 s); sabotaje en copia `tmp-sabotage/sab10/` (Math.random() en dt de los fotones) → exit 1 con `replay-3600` y `boundary-ticks0` en rojo ("doble replay divergió", seed exacta 1095520078) ✓; commit `T1.10`.

## Hito 2 — Simulación de vuelo

- [x] **T2.1** (2026-12-13) `src/ship.js` (parte 1): estado de la nave `{pos, vel, orient, fuel, thrust, alive}` (congelado; orient = identidad 3x3 sin ambigüedad de sign) + `createShip(seed, opts)` con spawn en periastro configurable (`r`, `e`, `inclination`), fase φ0 del stream `'ship'` (A3) y L unificado de Darwin `L² = p²M/(p−M(3+e²))` (e=0 reduce exactamente a L_circ² = Mr²/(r−3M)). `config.js`: `SHIP_SPAWN_R = 10M`. Tests en `tests/ship.test.mjs`.
  - **CA:** tests: spawn determinista por semilla ✓ (mismo (seed,opts) deep-equal; semillas distintas ⇒ φ0 distinto); órbita inicial circular estable ✓ (r=10, 1000 ticks sin input, error radial ~1e-14 < 1e-3; anclas L=L_circ(10M), pos·vel=0, L̂=+ẑ); fail-fast de parámetros fuera de dominio ✓ (seed no uint32, r≤0, e<0, inclination∉[0,π], r=3M y r=2.9, p≤M(3+e²) con r=4/e=10); plano orbital con normal rotX(i)·ẑ conservado a 1e-10 en 1000 ticks ✓; elíptica e=0.3 con L de Darwin y conservación 1e-12 ✓; hiperbólica e=2 válida ✓ (dominio NO acotado a e<1: T5.1 pedirá sobrevuelo hiperbólico); lint A1 ✓; commit `T2.1`.
- [x] **T2.2** (2026-12-13) `src/ship.js` (parte 2): propulsores — `shipThrustAccel(commands, orient, v)` (frame corporal ROS REP-103 +x adelante/+y izquierda/+z arriba; direcciones mundo = columnas de R; `brake` = −nivel·THRUST_MAX·v̂ congelada en v del inicio, sin dirección si |v|=0) + `stepShip(ship, dt, commands, M)` (RK4 vía `propagateShip` con empuje constante por paso, nave NUEVA congelada, `thrust` = |a|/THRUST_MAX). Combustible: burn = FUEL_BURN_RATE·(|a|/THRUST_MAX)·dt (un eje a nivel 1 = 1 kg/s), umbral evaluado al inicio del tick, clamp a 0; sin combustible o `alive=false` el empuje es no-op. Tests extendidos en `tests/ship.test.mjs` (mismo módulo, sin archivo nuevo).
  - **CA:** empuje constante → `Δv = a·t` lejos del BH ✓ (r=1e6 M en reposo, T=10: Δv_x = 5.0 ± 1e-8, x = R0+25 ± 1e-5, y=z=0 a 1e-11, fuel 100→90 ± 1e-8); combustible monótono y nunca negativo ✓ (62000 ticks empuje total: ≥0 y no creciente en cada tick, termina exactamente en 0); empuje sin combustible = no-op ✓ (fuel=0 y `alive=false`: pos/vel idénticas a inercia, thrust=0); frame rotado 45° → dirección exacta ✓ (columnas de R a 1e-15; integrado: Δv = (0.35355, 0.35355, 0) ± 1e-9; superposición forward+left |a| = √2·THRUST_MAX; brake v=(3,4,0) → (−0.3,−0.4,0); |v|=0 → a=0); fail-fast ship/dt/M/commands/v ✓; pureza + replay deep-equal ✓; commit `T2.2`.
- [x] **T2.3** (2026-12-13) Colisión con el horizonte y captura — **alcance acordado con el usuario: captura en `ship.js` + bucle pelado en tests** (fase `captured` de `state.js` y cola de eventos del sim quedan para T2.5, según atomización del plan). `stepShip(ship, dt, commands, M, opts)` con `opts.horizonR = RS` (default; `null` desactiva el corte): al cruzar `r ≤ horizonR` → `alive = false` + `lastSignal = {pos, r, time}` del tick de captura y la nave queda **congelada** (stepShip posterior = no-op de identidad, misma referencia: telemetría final estable, bucle del sim sin errores ni NaN). Estado de nave enriquecido: `time` (misión acumulada) y `lastSignal`. Nueva función pura `shipConsumedEvent(prev, next)` → `'ship_consumed'` solo en la transición `alive` true→false (1× por vida: tras captura `prev === next`). Tests extendidos en `tests/ship.test.mjs`.
  - **CA:** caída radial desde `5r_s` termina en captura en ticks finitos y deterministas ✓ (tic 4045, doble replay deep-equal; ancla independiente: τ vs cicloidal cerrada `freeFallTau(10, r_s)` rel 2.2e-4 < 1e-3); evento emitido exactamente 1× ✓ (contador en bucle + `shipConsumedEvent(s0, s) = null` sin transición); tras captura el bucle sigue corriendo sin errores ✓ (200 ticks con comandos: misma referencia, 0 eventos nuevos); frontera `r = r_s` exacto sí captura ✓ (1er tick, criterio `r ≤ horizonR`) y `r_s + ε` no ✓ (100 ticks con dt=1e-6 vive; con dt del sim captura eventualmente en < 100000); sin falsos positivos ✓ (circular r=10, 3600 ticks, `lastSignal = null`); fail-fast `opts`/`horizonR`/`time`/`lastSignal` ✓; commit `T2.3`.
- [x] **T2.4** (2026-12-13) Fuerzas de marea — warning progresivo + daño estructural acumulado (spec derivada documentada en `bugs.md` #S5: warning lineal en `T = 2M/r³` entre umbrales, independiente de M; daño `damage += HULL_DAMAGE_RATE·w·dt`; destrucción instantánea a `r < destroyR` o `damage ≥ 1`; destrucción por mareas con precedencia sobre captura — observable solo con umbrales custom, regresión incluida). Nueva función pura `tidalWarning(r, M, opts)` en `src/observables.js` (umbrales `TIDAL_WARN_R = 6·r_s`, `TIDAL_DESTROY_R = 1.2·r_s` de config, configurables). `stepShip` gana opt-in `opts.tidal` (default INACTIVO: la captura T2.3 no cambia) + campo `damage ∈ [0,1]` en el contrato de nave (validado en `assertShipState`).
  - **CA:** warning 0 lejos y →1 al acercarse al umbral, monótono ✓ (200 muestras estrictamente crecientes de `warnR` a `destroyR`; forma cerrada intermedia `w(6) = 7/124` exacta a 1e-15; continuidad en ambas fronteras; independencia de M; umbrales configurables reescalan la curva — `tests/observables.test.mjs`); daño acumulado determinista ✓ (doble replay deep-equal desde reposo en `r=6` con tidal activo: destruida en τ < τ_captura = `freeFallTau(6, r_s)`, `damage` monótono ∈ [0,1] y < 1 mientras viva, freeze con misma referencia tras la muerte); umbral configurable ✓ (`destroyR=5.4` custom destruye instantáneamente donde el default deja vivir — `tests/ship.test.mjs` bloques (1)–(6): sin tidal el daño queda en 0 y la captura T2.3 es idéntica, destrucción instantánea a `r < destroyR` con `damage=1`, precedencia r=2.3 con/sin tidal, fail-fast `opts.tidal`/umbrales/`damage`); commit `T2.4`.
- [x] **T2.5** (2026-12-13) `src/sim.js`: composición pura del tick con orden canónico de 5 fases documentado (comandos → física nave → observables → eventos → compactar) + `createSim(seed, opts)` / `stepSim(sim, frame)` / `simSnapshot(sim)`. **Decisión de diseño (opción a, confirmada por el usuario):** `state.ship` sigue siendo el vector de 6 números (contrato T1.9/oráculo intacto) y el objeto de nave completo vive en `sim.ship`; el puente `[...pos, ...vel]` se sincroniza en la compactación. `sim = {state, ship, obs, events, hullOpts}` congelado; `frame = {commands?, dt?, phaseCommand?}` (defaults `{}`, `DT_SIM`, `null`); `phaseCommand` solo admite `'start'` (la captura la dispara la física — fail-fast si se intenta inyectar). Fase observables mínima (`{r}`; T2.6 la amplía). Interpretación del CA "evento antes que compactación" documentada en `bugs.md` #S6.
  - **CA:** doble replay con guion de input sintético → `canonicalState` idéntico ✓ (string exacto + sim deep-equal, 500 ticks con start/inercia/empuje 0.5/brake 0.3; puente `[...pos,...vel]` verificado EN CADA tick; semillas distintas divergen); orden canónico verificable ✓ (muerte por mareas con warnR=12 en órbita r=10: evento `['ship_consumed']` en el tick de muerte = mismo tick en que la compactación materializa `captured` + sincroniza el vector, evento 1× por vida, `shipConsumedEvent(prev.ship, dead.ship)` confirma que se deriva de la transición de la nave, tick/simTime congelados en el tick terminal — convención del oráculo —, tras la muerte 100 ticks con comandos plenos: identidad de estado/nave y cola vacía; captura por horizonte a través del sim con brake=1: `captured` + evento 1× + `lastSignal.r ≤ r_s`); gate de fase ✓ (boot no simula: tick 0 e identidad de estado/nave; el tick de arranque sí simula); `simSnapshot` DTO congelado ✓; fail-fast frame/commands/dt/phaseCommand/hullOpts/forma de sim ✓ (niveles inválidos los valida `shipThrustAccel` en la fase física); lint A1 ✓; commit `T2.5`.
  - **CA:** tests: doble replay con guion de input sintético → `canonicalState` idéntico; orden canónico verificable (evento de captura antes que compactación); sin import de DOM/WebGL (lint A1); commit `T2.5`.
- [x] **T2.6** (2026-12-13) Telemetría de datos puros (sin render): `telemetry(sim)` → `{r, v, z_grav, dilation, tidal, fuel, phase, missionTime, properTime}` (objeto congelado, 9 claves exactas, serializable JSON round-trip sin NaN/Infinity); `simSnapshot` incluye `telemetry`. **Convención de tiempo documentada en bugs.md #S7:** el integrador parametriza por tiempo propio → `ship.time` ES el tiempo propio; `missionTime = state.simTime` es el reloj de misión; en vuelo idénticos bit a bit, en el tick de muerte divergen en 1·dt (misión congelada por convención del oráculo, propio cuenta el tick terminal). **Dominio capturado:** `dilation` extendida por continuidad a 0 para `r < r_s` (timeDilation exige r ≥ r_s), `z_grav` satura en `HUD_Z_CLAMP` — telemetría capturada nunca lanza.
  - **CA:** anclas analíticas exactas en órbita circular r=10M sin empuje (500 ticks, DT_SIM): `z_grav = 1/√(1−r_s/r)−1` < 1e-12, `dilation = √(1−r_s/r)` < 1e-12, `tidal = 2M/r³` < 1e-15, `v = √(M/(r−3M))` < 1e-9, `r ≈ 10` < 1e-9, `fuel = FUEL_MAX_KG`, fase `flying`, `missionTime ≡ simTime` y `properTime ≡ ship.time` bit a bit en CADA tick; monotonicidad estricta de `properTime` ✓; forma exacta (9 claves ordenadas) ✓; snapshot incluye la telemetría (deep-equal + congelada) ✓; muerte por mareas (r=10 > r_s): telemetría capturada sin lanza, `properTime > missionTime` (tick terminal), ambos congelados tras la muerte (50 ticks) ✓; captura por horizonte (brake=1, ~64030 ticks): `dilation = 0` y `z_grav = HUD_Z_CLAMP`, `tidal`/`v` finitos ✓; fail-fast forma de sim ✓; lint A1 ✓; commit `T2.6`.
  - **CA:** tests: valores contra anclas analíticas en órbita conocida (r circular a 10M: `z` y dilatación exactos); monotonicidad de `properTime`; snapshot incluye telemetría; commit `T2.6`.

## Hito 3 — Render WebGL (capa DOM)

- [x] **T3.1** (2026-12-13) `src/gl.js`: contexto WebGL1 (`createGLContext(canvas, attrs)` reenvía `'webgl'` + attrs, aborta /no disponible/ sin soporte) + shader utils (`compileShader` con abortos que incluyen el info log del driver + `deleteShader`; `createProgram` con limpieza post-link y abortos de link) + quad a pantalla completa (`createQuad`: 6 vértices vec2 en clip space [-1,1]², `STATIC_DRAW` una sola vez; `drawQuad`: atributo `aPos` resuelto, `TRIANGLES 0..6`) + pipeline de uniforms (`uniformPipeline(gl, program, spec)` con spec explícita `f1|i1|v2|v3|m3|m4`: localizaciones resueltas UNA vez post-link, `set()` tipado con fail-fast NaN/longitud/tipo, null-location = optimizado fuera → `set()` aborta, `use()`). **Sin lógica de juego: cero imports** (verificado por lint). Lint de capa GPU/DOM documentado en bugs.md #S8: allowlist `{gl.js, main.js}`.
  - **CA:** test Node con stub grabador de llamadas ✓ — orden exacto verificado (compilación: `createShader→shaderSource→compileShader→getShaderParameter`; programa: 15 llamadas con `attach×2 < linkProgram < getProgramParameter` y `deleteShader×2` post-link; `getUniformLocation` estrictamente post-link; dibujo: `getAttribLocation→bindBuffer→enableVertexAttribArray→vertexAttribPointer(vec2,FLOAT)→drawArrays(TRIANGLES,0,6)`); shader inválido aborta con el mensaje del driver (`/compilación fallida — ERROR: 0:3.../` + `deleteShader`) y link inválido también (`/link fallido/` + `deleteProgram`) ✓; despacho tipado de uniforms con validaciones (nombre desconocido, longitud, NaN/Infinity, entero) ✓; lint de capa ✓ (9 módulos puros sin tokens DOM/WebGL; gl.js sin imports ni `Math.random`); commit `T3.1`.
  - **CA:** test Node con stub de WebGL que graba llamadas (compilar/link/uniform) y verifica el orden y que un shader inválido aborta con mensaje; lint A1 (gl.js es la única capa GPU); commit `T3.1`.
- [x] **T3.2** (2026-12-13) Shader mínimo + gate de navegador: `src/main.js` reescrito autocontenido (IIFE clásico, GLSL inline: vertex pasa-through + fragment con disco negro centrado `0.12·min(res)` sobre fondo plano azulado; boilerplate GL inline espejo de gl.js — duplicación temporal hasta T4.5/T4.6). Modo sonda `?probe=N`: N frames síncronos (sin rAF) + publica `data-probe="N"`, `data-ready="1"` (o `"0"` ante fallo) y `data-glsl-log` (vacío si compilación limpia); sin sonda → loop rAF. Rutas de fallo explícitas (sin canvas, sin WebGL, GLSL inválido con log del driver en `data-glsl-log` + `console.error`). `tools/browser-check.sh`: detecta brave/chromium, bundle fresco, flags headless (`--enable-unsafe-swiftshader` obligatorio en Chromium ≥137, `timeout -k 5` duro — bugs.md #S9), exit 0 solo si DOM con `data-ready="1"` + `data-probe="N"` + `data-glsl-log=""` + stderr sin `"main:`/`Uncaught`/`FATAL:`.
  - **CA:** `bash tools/browser-check.sh 30 4000` exit 0 en local (0.2 s) ✓; sabotaje (glitch GLSL sin `;` en copia `tmp-sabotage/t32`, borrada tras la prueba) → exit 1 en 24 s con `FAIL — DOM vacío` (el browser se cuelga tras el fallo GLSL; el timeout lo convierte en FAIL determinista, bug #S9.3) y el error `ERROR: 0:9 '}' : syntax error` logueado en stderr ✓; `tests/main.test.mjs` (stub vm ejecutando main.js REAL): uniform obligatorio `uResolution` con dims del canvas en cada frame, orden context→compile→link→uniforms→draws, probe=0 y probe=3, loop rAF, rutas de fallo (compileOk/linkOk/sin WebGL) ✓; `./verify.sh` exit 0 (12 suites + 5 casos) ✓; commit `T3.2`.
- [x] **T3.3a** (subdivisión de T3.3, 2026-12-13) Raymarching de geodésicas + máscara de sombra: integración null por píxel con `a⃗ = −3M·b²·r⃗/r⁵` (b² = |r⃗×d|² congelado al inicio, mismo contrato que `gravity.js`); leapfrog sympléctico `uDt = 0.125`, budget `uSteps = 96` (config `RENDER_STEPS`, cap 512 = bound compile-time del loop GLSL); uniforms `uCamPos`/`uCamBasis` (m3 column-major right|up|forward)/`uM`/`uHorizonR`/`uFocal`/`uEscapeR`/`uDt`/`uSteps`/`uResolution`; cámara estática `(10M, 0, 0)` en plano ecuatorial mirando al origen; máscara: captura (r < horizonte) → negro puro, escape (r > 12M con velocidad radial exterior) o budget agotado → fondo `(0.02, 0.024, 0.06)`. Constantes en config.js (`RENDER_FOCAL`, `RENDER_DT`, `RENDER_ESCAPE_R`, `RENDER_STEPS_CAP`, `CAM_POS`, `CAM_WORLD_UP`) con espejo temporal en main.js hasta T4.5. Modo sonda añade `readPixels` completo + `data-black-frac`/`data-black-cx`/`data-black-cy` y override `&steps=N` con clamp (solo sonda).
  - **CA:** `bash tools/browser-check.sh 30 4000` exit 0 ✓ — sombra `frac=0.2713` ∈ [0.15, 0.40] (predicción analítica del disco: 0.277, Δ ≈ 2%) y centroide `(−0.0013, −0.0023)` ∈ ±0.15; run `&steps=1` → `frac=0.0000` (uniform de budget efectivo) ✓; `tests/main.test.mjs` con stub vm actualizado: uniforms de raymarching exactos (cámara `(10,0,0)`, base column-major `[0,1,0, 0,0,1, −1,0,0]` con normalización −0→0, `uSteps=96` por defecto, override `&steps=1` → 1 y `&steps=99999` → clamp 512), `readPixels(0,0,W,H,RGBA,UNSIGNED_BYTE)` + `data-black-frac` (fill 255 → `0.0000`, fill 0 → `1.0000`) ✓; `./verify.sh` exit 0 (12 suites + 5 casos) ✓; commit `T3.3a`.
- [x] **T3.3b** (subdivisión de T3.3, 2026-12-13) Borde de sombra analítico: main.js (modo sonda) mide la fila de referencia `py = h>>1` y publica `data-shadow-left/right` (primer/último píxel negro, índice de píxel; centinela -1 si no hay). `tools/shadow-edge.mjs` calcula el borde analítico importando `src/config.js` (fuente canónica, sin duplicar constantes): `sin θ = b_crit·√(1−r_s/r_obs)/r_obs`, `ndcX = focal·tanθ`, `sx = ndcX/aspect`, `E = ((sx+1)/2)·w − 0.5` (centro de píxel k+0.5). El gate compara con tolerancia **±3 px** declarada (0.5 px cuantización + ~2 px error de integración; `SHADOW_TOL` configurable). Caza deriva del espejo CFG de main.js Y de config.js por separado.
  - **CA:** `bash tools/browser-check.sh 30 4000` exit 0 ✓ — borde medido `[217, 562]` vs analítico `[215.105, 563.895]` (Δ ≈ 1.9 px ambos lados ≤ 3); `node tools/shadow-edge.mjs 780 443` → `215.105 563.895` ✓; sabotaje focal espejo 1.5→2.0 en copia `tmp-sabotage/t33b` (borrada) → exit 1 (`frac 0.4781 fuera de [0.15, 0.40]`; el check de borde también lo cazaría: ~621 vs 563.9) ✓; `tests/main.test.mjs` con patrón stub (intervalo negro [100,200) en fila central → `100`/`199`; sin negro → `-1`) ✓; `./verify.sh` exit 0 (12 suites + 5 casos) ✓; commit `T3.3b`.
- [x] **T3.4** Fondo estelar lensado: campo de estrellas procedural en el shader (hash 3D determinista por dirección, sin textura externa) muestreado a lo largo del rayo lenteado → las estrellas se curvan alrededor del BH. Fuente canónica en `src/shaders.js` (`HASH_GLSL`/`STAR_GLSL` + referencia JS `hashStarJS`); main.js espeja el GLSL inline hasta T4.5; las trayectorias no capturadas muestrean `starLayer(normalize(vel), uStarDensity)` (la dirección de escape lenteada muestra la estrella en su dirección asintótica → curvatura alrededor del BH); `STAR_DENSITY = 14` en config.js; sonda añade `data-bg-max` (canal RGB máx / 255) y `&shot=1` publica el framebuffer como PNG en `data-shot` (evidencia visual; run 3 del gate la decodifica a `.browser-tmp/shot.png`, opt-out con arg3=0).
  - **CA:** `tests/shaders.test.mjs` (nueva suite): hash determinista (20k muestras secuencia dorada, media 0.50±0.05), rango [0,1), sin NaN, fronteras (`0,0,0`, `-0`, `±1e6`, negativos), mirror sin deriva (constantes `0.1031`/`31.32` presentes en main.js, firma `starLayer`, espejo `STAR_DENSITY`, `smoothstep` con edge0<edge1) ✓; `./verify.sh` exit 0 (13 suites + 5 casos) ✓; gate exit 0 — `bg-max=1.0000` ∈ [0.20, 1.0], máscara intacta (frac 0.2713, borde Δ≈1.9 px: las estrellas no contaminan la sombra) ✓; stub: `uStarDensity=14`, `data-bg-max` (fill 255 → `1.0000`, fill 0 → `0.0000`), `&shot=1` → `data-shot` ✓; **verificación visual** (`.browser-tmp/shot.png`, inspeccionado): disco negro puro centrado, estrellas sólo fuera de la sombra y arco tangencial estirado en `b ≈ b_crit` (arriba-derecha y abajo-izquierda) = smearing de anillo de Einstein ✓; commit `T3.4`.
- [x] **T3.5** (2026-12-14) Disco de acreción lensado: cámara inclinada `CAM_POS = [8, 0, 6]` (r_obs = 10 M exacto, elevación 36.87° — triángulo 6-8-10); disco = plano z=0 en annulus `[DISK_INNER_R, DISK_OUTER_R] = [6, 24]`, cruces de plano detectados por signo de `pos.z` entre steps con interpolación lineal; emissivity: gradiente radial `T ∝ r^{-3/4}` (`temp²` en el color) + rachas deterministas `hash13` en coords polares, beaming lineal `1 − B·(φ̂·d_ray)` con `uBeaming = BEAMING_STRENGTH`; optically thin: acumulación aditiva; simplificación documentada: la luz del disco solo se compone en trayectorias que escapan (la máscara de sombra permanece negro puro). Budget de raymarching subido a `RENDER_STEPS = 384` / `RENDER_DT = 0.0625` (camino ~24 para la imagen superior del disco sobre el BH; convergencia demostrada independiente de dt). Canonical GLSL en `src/shaders.js` (`DISK_GLSL`) + espejo inline en main.js; uniforms `uDiskIn/uDiskOut/uBeaming/uDiskView`; modo sonda `&disk=1` renderiza solo emisión del disco y publica `data-disk-frac`. Corrección de T3.3b (bugs.md #S10): `tools/shadow-edge.mjs` reescrito con el criterio EXACTO de captura del shader (`b_true = L/E < b_crit` → umbral euclídeo `B_EDGE = b_crit/√(1+2M·b_crit²/r_obs³)` en el borde) + convención de aspect corregida (`sx = ndc.x·(w/h)`); tolerancia ±3 px intacta.
  - **CA:** `./verify.sh` exit 0 (13 suites + 5 casos) ✓; gate `bash tools/browser-check.sh 30 4000` exit 0 — sombra frac=0.3456 centrada (−0.0013,−0.0023), borde medido `[195,584]` ≈ analítico `[194.500,584.500]` ±3 px (Δ 0.5 px), bg-max=1.0000, disco=0.3022 ∈ [0.01,0.50], steps=1 → frac=0.0000 ✓; `node tools/shadow-edge.mjs 780 443` → `194.500 584.500` ✓; **verificación visual** (`.browser-tmp/shot-disk.png` + `shot.png` inspeccionados): anillo de fotones + imagen superior del disco lensada sobre el BH, gradiente de temperatura (borde interno brillante), estrellas de fondo intactas ✓; convergencia del borde demostrada independiente de dt (dt=0.125 vs 0.0625, steps≥384 → `[195,584]` idéntico); commit `T3.5`.
- [x] **T3.6** (2026-12-14) `src/render.js`: composición de escena por frame — `SCENE_UNIFORMS` (spec de los 14 uniforms, espejo de main.js hasta T4.5), `cameraBasis(camPos, worldUp)` (column-major right|up|forward, canonicalización -0→0, aborta en base degenerada), `cameraFromSnapshot(snapshot, mode, freePos)` ('ship' → `snapshot.ship.pos`; 'free' → `CAM_POS`), `frameSize(cssW, cssH, dpr)` (tope `RENDER_DPR_CAP`, mínimos 1 px) y `drawFrame(pipeline, view)` (use + 14 uniforms en orden exacto; steps clampeado a `[1, RENDER_STEPS_CAP]`; diskView 0|1). Cero estado de juego: solo lectura del snapshot, sin mutación, fail-fast homólogo a gl.js, sin DOM (recibe el pipeline por parámetro; el cableado es T4.3). Allowlist de lint ampliada explícitamente a `{gl.js, main.js, render.js}` (punto de crecimiento documentado en gl.test.mjs).
  - **CA:** `tests/render.test.mjs` (nueva suite, 9 casos): orden exacto use+14 uniforms con valores desde config.js; base esperada derivada a mano (triángulo 6-8-10: `[0,1,0, -0.6,0,0.8, -0.8,0,-0.6]`); clamp steps 99999→512 y 1→1; validación fail-fast (view/pipeline/camPos/resolution/steps/diskView); cameraBasis degenerada aborta; cameraFromSnapshot ship/free + fail-fast; frameSize con tope DPR; integración con el pipeline REAL de gl.js sobre stub grabador (wire-level: `uniform3fv uCamPos`, `uniformMatrix3fv uCamBasis`, 15 llamadas exactas); cero mutación (snapshot congelado, JSON idéntico byte a byte tras drawFrame, reejecución con despacho idéntico) ✓; lint de capa actualizada (render.js sin tokens DOM/GPU) ✓; `./verify.sh` exit 0 (14 suites + 5 casos) ✓; `bash tools/browser-check.sh 30 4000` exit 0 (sin cambios: main.js intacto, bundle determinista idéntico) ✓; commit `T3.6`.

## Hito 4 — Integración jugable

> **Reordenación (2026-12-14, aprobada por el usuario):** A8 prohíbe imports ES en `main.js` hasta que exista el bundler real, por lo que T4.2–T4.4 (que cablean `main.js → sim/input/render`) no pueden ejecutarse en el orden original del plan. **Orden de ejecución: T4.5 → T4.6 → T4.2 → T4.3 → T4.4 → T4.7 → T4.8.** El contenido y los CA de cada tarea no cambian; sólo el orden dentro del Hito 4. Motivo: evitar duplicar física/input inline en main.js (espejos Temporales T3.2 eran estáticos: CFG/GLSL; duplicar el integrador arriesga deriva silenciosa).

- [x] **T4.1** (2026-12-14) `src/input.js`: capa pura sin DOM — `createInput` (estado mutable: heldKeys/pendingEdges/deltas/botones) + `keyPress/keyRelease` (flancos encolados en press, sobreviven al release previo al build) + `mouseMove` (deltas acumulados) + `mousePress` (botones enteros ≥ 0) + `buildFrame` (drena: niveles [0,1] con opuestos cancelados por suma con signo + clamp, flancos `cameraToggle/pause/confirm` consumidos una vez, deltas reiniciados, botones ordenados; objeto congelado) + `toShipCommands` (proyecta solo los 4 ejes que acepta `stepShip`; las claves UI no se cuelan). Tablas congeladas: `THRUST_KEYS` (WASD+flechas; S/↓ y D/→ = signos −1), `BRAKE_KEYS` (Shift izq/der), `EDGE_KEYS` (C/P/Enter). Re-especificación del mapeo vs contrato del buque en bugs.md #S11 (S/D solos inertes: sin eje inverso/derecha en `THRUST_AXES`).
  - **CA:** `tests/input.test.mjs` (nueva suite, 8 casos): tablas congeladas; niveles sostenidos persisten entre builds + Shift izq/der + flechas equivalen a WASD; cancelación de opuestos (W+S y A+D → 0; ejes distintos no interfieren; S/D solos inertes); edges vs niveles (flanco una vez por pulsación, doble press sin build = un flanco, press+release antes del build = flanco sobrevive, P/C/Enter independientes); ratón (deltas 4/2 consumidos→0, botones [0,2] ordenados); fail-fast completo (code/input/dx/dy/button/pressed/frame); `toShipCommands` = exactamente 4 claves + defaults 0; integración eventos sintéticos → frame → `stepSim` (W sostenida ≠ coasting de gravedad pura, combustible < máx, W+S = coasting idéntico byte a byte, replay determinista) ✓; lint A1 (input.js sin tokens DOM/GPU; la allowlist de gl.test.mjs no necesita crecer — input.js no contiene tokens) ✓; `./verify.sh` exit 0 (15 suites + 5 casos) ✓; commit `T4.1`.
- [x] **T4.2** (2026-12-14) Loop de timestep fijo: `createAccumulator`/`advanceAccumulator(elapsed, maxTicks = MAX_TICKS_PER_FRAME)` puros en `sim.js` (tolerancia fp `TICK_TOL` para múltiplos exactos de DT_SIM; tope con backlog descartado — sin catch-up slow-motion; elapsed no finito/negativo → 0 ticks conservando carry; validación estricta) + modo sonda `?probe=N` simula exactamente N ticks sin rAF (el tick `start` cuenta como el primero; lotes vía el acumulador) + UN render, publica `data-probe`/`data-phase`/`data-ready`; `main.js` cableado con imports ES reales (config.js + sim.js — espejo CFG temporal ELIMINADO; espejo GLSL persiste hasta T4.3) y loop rAF con acumulador (`last = now`). Tests: suite nueva `accumulator.test.mjs` (múltiplos exactos 0..cap, tope+backlog, acumulación entre frames, fronteras, pureza, validación) + adaptación `main.test.mjs` (ejecuta el BUNDLE en vm con stub `performance`; probe = N ticks + 1 render; `data-phase`), `bundle.test.mjs` (grafo real = 9 módulos exactos), `shaders.test.mjs` (import real de config.js, sin espejos). **Fix S12:** `run.mjs` no enforceaba las suites `node:test` (27 casos nunca ejecutados; delegación a `node --test <archivo>`; sabotaje verificado → FAIL + exit 1). Gate: check nuevo `data-phase="flying"` (run 1) — exigencia del CA.
  - **CA:** test Node del acumulador (frames largos no desbordan; N ticks exactos con elapsed conocido) ✓ `accumulator.test.mjs`; `browser-check.sh` exit 0 con `data-probe` mostrando ticks simulados y fase `flying` ✓ (check endurecido con `data-phase`); commit `T4.2`. Evidencia: `./verify.sh` exit 0 (17 suites + 5 casos — suites `node:test` ahora enforceadas); gate: sombra [195,584] ≈ analítico ±3 px, frac 0.3456, disco 0.3022, bg-max 1.0, steps=1 → 0.
- [x] **T4.3** (2026-12-14) Canvas escalable + cableado DOM completo: `main.js` recableado al grafo real (13 módulos) — FS_SOURCE compuesto desde la fuente canónica `shaders.js` (espejo GLSL inline ELIMINADO; declaraciones de uniforms derivadas de `SCENE_UNIFORMS`, fuente única con el pipeline), GL vía `gl.js` (createGLContext/createProgram/createQuad/drawQuad/uniformPipeline), render vía `render.js` (`frameSize`/`drawFrame`), input DOM vía `input.js` (window keydown/keyup/blur + canvas mousemove/mousedown/mouseup → buildFrame/toShipCommands por frame; flancos/deltas no-op hasta T4.4/T4.7/T4.8); canvas: tamaño inicial + listener `resize` con DPR cap (frameSize, enteros ≥ 1). **Fix S14:** el loop rAF nunca salía de `boot` (stepSim solo corre física en `flying`) → auto-arranque provisional en el primer tick (`phaseCommand: 'start'`). Tests: `main.test.mjs` (uniform2fv/stub gl.js, DPR cap + mínimos 1 px, resize→viewport, eventos sintéticos de input), `bundle.test.mjs` (13 módulos), `shaders.test.mjs` (espejo invertido: prohibida la duplicación inline), `render.test.mjs` (sweep de escala CA).
  - **CA:** test de lógica de escala (escala entera ≥ 1 en cualquier ventana) ✓ sweep frameSize (13 ventanas × DPR 0.5–4) + casos DPR-cap/mínimos en main.test.mjs; `browser-check.sh` verde ✓ (métricas IDÉNTICAS a T4.2: frac 0.3456, borde [195,584] ≈ analítico ±3 px, disco 0.3022); verificación visual documentada ✓ (`.browser-tmp/shot.png`: sombra + anillo fotográfico + disco lenteado + estrellas; `shot-disk.png`: solo emisión envolviendo la sombra); commit `T4.3`.
- [x] **T4.4** (2026-12-14) `src/hud.js`: telemetría en pantalla (phase, r en r_s + km, v en c, 1+z con clamp `HUD_Z_CLAMP`, dilatación, tidal, combustible /`FUEL_MAX_KG`, mission/proper time con unidad SI adaptativa s/ms/µs/ns sobre `units.js`) + pantallas `boot/flying/captured` (boot: ALONE + prompt ENTER; captured: estadísticas finales), monospace, `pointer-events: none`, actualizado SOLO desde `telemetry(sim)` (DTO validado fail-fast). `main.js`: montaje + update en sonda (1×) y loop throttled a `HUD_UPDATE_HZ`. Tests: `hud.test.mjs` nueva (6 casos), `main.test.mjs` (stub DOM), `bundle.test.mjs` (15 módulos), `gl.test.mjs` (allowlist). **Fix S16** (children getter-only) y **S17** (gate: `--window-size=780,580` fijo, inner 780×443).
  - **CA:** test con stub DOM: el HUD refleja los valores de `telemetry` ✓ (6 casos, integración real con `createSim/stepSim`); pantallas conmutan con la fase ✓; sin solapamiento a 720p/1080p (verificación visual documentada) ✓ `.browser-tmp/hud-720p.png` + `hud-1080p.png` (inner real) + `hud-boot.png`; `./verify.sh` exit 0 (18 suites + 5 casos) ✓; gate exit 0 con baseline exacto `[195,584]`/frac 0.3456/disco 0.3022 ✓; commit `T4.4`.
- [x] **T4.5** (2026-12-14) Bundler real, parte 1 (`tools/bundle.mjs` reescrito): `buildBundle({ entry, root })` resuelve el grafo estático de imports nombrados (spec relativas, DFS con detección de ciclo) y emite `dist/blackhole.js` como IIFE clásico determinista sin `eval`: cada módulo → factory registrada en `__modules`, imports reescritos a `__req('<id>')` memoizado, `export const/let/var/function/class N` → se quita `export` + `__exports["N"] = N;` al final de la factory; orden topológico post-orden (dependientes primero); entrada invocada al final. Formas no soportadas (export default/*/{ }, import namespace/default/efecto, spec bare, archivo inexistente) abortan con mensaje explícito. CLI sin argumentos mantiene el contrato del gate (`src/main.js` → `dist/blackhole.js`). Límite documentado: análisis regex (sin parser) — comentario con `import`/`export` al inicio de línea puede falsa-positivar; el bundle se recompila y verifica en el gate cada corrida.
  - **CA:** `tests/bundle.test.mjs` (nueva suite, 5 casos): fixture de 3 módulos transitivos (`tests/fixtures/bundle3/`) evaluado vía `node:vm` → `RESULT = 85` (grafo b→a→main correcto); determinismo (reejecución = bytes idénticos, sin `eval` ni `new Function`); orden topológico (b < a < main, entrada invocada al final); salida real compila sin ejecutarse (`vm.Script`, `"use strict"`, cabecera de generado, 1 módulo mientras main.js no importe nada); CLI sin argumentos == API sobre `src/main.js` (contrato del gate) ✓; `npm run build` genera el bundle ✓; `./verify.sh` exit 0 (16 suites + 5 casos) ✓; `bash tools/browser-check.sh 30 4000` exit 0 con el bundle IIFE real (sombra [195,584] ≈ analítico ±3 px, disco 0.3022, bg-max 1.0, steps=1 → 0) ✓; commit `T4.5`.
- [x] **T4.6** (2026-12-14) Bundler real, parte 2: los 3 modos de error abortan con mensaje explícito y sin output parcial — spec bare (`spec bare '<spec>' en <id>`), ciclo de imports (ruta completa `a -> b -> a`), archivo inexistente (abs + importador); además `export default` → forma no soportada. `index.html` ya cargaba `dist/blackhole.js` desde T0.1 (conmutado ya satisfecho; verificado). Integration gate: bundle IIFE real en browser headless.
  - **CA:** fixtures `tests/fixtures/bundle-err/` (bare.js, cycle-a.js, cycle-b.js, missing.js, bad-export.js); `tests/bundle.test.mjs` ampliada a 10 casos: los 4 errores con mensaje explícito (regex exacto) + CLI ante error → exit ≠ 0, stderr con mensaje, archivo de salida NO creado (sin output parcial) ✓; `./verify.sh` exit 0 (16 suites + 5 casos) ✓; `bash tools/browser-check.sh 30 4000` exit 0 con el bundle real (sombra [195,584] ≈ analítico ±3 px, disco 0.3022, bg-max 1.0, steps=1 → 0) ✓; commit `T4.6`.
- [ ] **T4.7** Cámara: modo nave (seguimiento con amortiguación) y modo libre (WASD + ratón 6 DOF) conmutables con C; la cámara es solo lectura del snapshot.
  - **CA:** test: con guion sintético, la secuencia de poses de cámara es determinista; cambio de modo = no-op fuera de `flying`; `browser-check.sh` verde; commit `T4.7`.
- [ ] **T4.8** Pausa/confirm/reinicio: `P` pausa (freeze del sim, el render sigue), `Enter` en `captured` reinicia con nueva semilla (registrada en el snapshot) o misma semilla con R; sin estado residual entre reinicios.
  - **CA:** tests: pausa congela `simTime`; reinicio produce snapshot sin entidades muertas residuales; doble replay tras reinicio con la nueva semilla sigue determinista; commit `T4.8`.

## Hito 5 — Contenido y pulido

- [ ] **T5.1** Presets de órbita (teclas 1–4): circular a 5r_s, elíptica e=0.5, sobrevuelo hiperbólico, caída radial desde 20r_s — cada preset con su nombre en HUD.
  - **CA:** tests: cada preset genera la órbita esperada (verificar `r_min/r_max` o `e` contra forma cerrada); deterministas; commit `T5.1`.
- [ ] **T5.2** Estrellas de fondo no lensadas + nebula procedural sutil (hash semillado, sin textura) y parallax de cámara en modo libre.
  - **CA:** determinismo del hash (test Node); verificación visual documentada; commit `T5.2`.
- [ ] **T5.3** Efectos de captura: espaguetización visual en el último frame antes de `captured`, flash de redshift (el disco se pone rojo), "last message" con telemetría final en pantalla.
  - **CA:** test: el efecto se activa una sola vez por captura y decae; snapshot incluye el estado final; verificación visual documentada; commit `T5.3`.
- [ ] **T5.4** Audio procedural WebAudio (opcional, con guard): drone grave de fondo (oscilador + filtro, volumen ∝ marea 1/r³), beep de warning de marea, silencio en pausa; mute con M; no-op si no hay `AudioContext`.
  - **CA:** test headless: módulo no rompe Node (guard ausente → no-op); eventos consumen cola (sin acoplamiento directo); commit `T5.4`.
- [ ] **T5.5** Panel de física en HUD (toggle F): radios de referencia r_s / photon sphere / ISCO como guías en pantalla y posición actual relativa a cada uno.
  - **CA:** test: las guías se calculan desde `config.js` (no magic numbers); conmutación determinista; verificación visual documentada; commit `T5.5`.

## Hito 6 — Debug, refactor y oráculo final

- [ ] **T6.1** Auditoría de código: duplicación, código muerto, constantes sueltas, acoplar lógica/render; `Math.random` en lógica = 0 (grep); magic numbers → `config.js`. Hallazgos → `bugs.md` (numerados B1–B10).
  - **CA:** `bugs.md` con los 10 principales problemas con reproducción; lint de grep en test; commit `T6.1`.
- [ ] **T6.2** Corregir bugs **B1–B5** de `bugs.md`, uno por uno, cada uno con test de regresión que falle antes del fix.
  - **CA:** 5/5 cerrados con test de regresión verde; `./verify.sh` verde tras cada fix; commit por fix.
- [ ] **T6.3** Corregir bugs **B6–B10** de `bugs.md`, ídem T6.2.
  - **CA:** 5/5 cerrados con test de regresión verde; `./verify.sh` verde tras cada fix; commit por fix.
- [ ] **T6.4** Frontera de módulos: `src/*` lógicos (salvo `gl.js/render.js/hud.js/main.js/input.js`) no importan DOM; render solo lee estado.
  - **CA:** test de audit que inspecciona imports de los módulos puros; `npm test` pasa sin jsdom ni stubs de navegador; commit `T6.4`.
- [ ] **T6.5** Rendimiento: budget de render documentado (pasos de raymarching, DPR cap), pooling confirmado, sin allocations por frame en steady-state; benchmark headless del sim (10 000 ticks) dentro del presupuesto.
  - **CA:** benchmark en `tests/bench.mjs` (opcional `npm run bench`) con números en `progress.md`; `browser-check.sh` verde a 1080p; commit `T6.5`.
- [ ] **T6.6** Oráculo final ampliado: ≥ 200 casos semillados (geodésicas + vuelos con input), invariantes universales (conservación de `L` y `Ẽ` sin empuje, sin entidades muertas residuales, `r ≥ 0`, sin NaN), idempotencia de captura, fronteras (`ticks=0`, listas vacías, esquinas exactas), doble replay + hash canónico.
  - **CA:** `./verify.sh` verde con exit code estricto verificado (sabotaje bilateral en copia externa → exit 1); commit `T6.6`.

## Hito 7 — Extras opcionales (solo si sobra alcance; cada uno con su test)

- [ ] **T7.1** Kerr aproximado: arrastre de marcos como términos adicionales en la geodésica (precesión nodal + lensado asimétrico), con `spin` uniform y anclas analíticas (frecuencias orbitales Kerr en el horizonte). **Tarea grande: subdividir en 7.1a (términos + ancla spin=0 ≡ Schwarzschild) y 7.1b (spin>0 + shader) antes de empezar.**
  - **CA:** test: con `spin = 0` reduce exactamente a Schwarzschild (mismo canonicalState); con `spin > 0` diverge; documentación del límite de validez (aproximación, no solución exacta de Kerr); commit `T7.1`.
- [ ] **T7.2** Modo "fotografía": tecla F12 congela y exporta el frame actual como PNG (`canvas.toBlob` + download), con metadatos de telemetría en el nombre del archivo.
  - **CA:** test con stub DOM; export determinista (mismo estado → mismos bytes de PNG); commit `T7.2`.
- [ ] **T7.3** Grabación de telemetría: registrar `r(t), v(t), z(t)` en array semillado y exportar CSV; gráfico simple en HUD.
  - **CA:** test: CSV determinista y parseable; commit `T7.3`.

## Hito 8 — Cierre del proyecto

- [ ] **T8.1** Purgar comentarios técnicos del código → moverlos a `Documentación.html` (`docs/data-*.js` + `docs/changelog.js`, esquema v2 del AGENTS.md global) dejando `source: {file, lines, symbols}` unívoco; en el código solo títulos cortos. **Ejecutar vía script mapeo+aplicador dentro del repo (`tools/purge-docs.mjs`, patrón probado en el benchmark hermano), en 2 commits: purga y docs.** *(adaptado 2026-12-13: el usuario prohíbe salir de la carpeta; antes decía `/tmp/opencode`)*
  - **CA:** verificación de docs en verde (`node --check docs/*.js`, `DOC_VERIFY()` = 0 duplicados/0 refs rotas, consola sin errores sobre `file://`); código queda con solo títulos; commit `T8.1`.
- [ ] **T8.2** Cierre de `bugs.md`: los 10 problemas tienen fix o justificación documentada; `progress.md` con la lección final; AGENTS.md actualizado.
  - **CA:** `./verify.sh` verde; `browser-check.sh` exit 0; repo limpio; commit `T8.2`.

## Hito 9 — Bucle de pulido iterativo (tarea reiterada; SOLO tras completar los Hitos 0–8)

> **Añadido 2026-12-14 a petición del usuario** (autonomía ~7 h): cuando el plan original esté
> completo —todas las tareas de los Hitos 0–8 en `[x]`, `./verify.sh` y `browser-check.sh` en
> verde, repo limpio— se entra en un bucle de pulido con el tiempo restante. Cada iteración
> sigue este protocolo exacto:
>
> 1. **Proponer:** un detalle no cubierto todavía —característica, bug o detalle visual/estético—
>    con justificación (qué se observó / qué falta / por qué merece la pena). Se anota en el
>    `Backlog` de esta sección antes de formalizar.
> 2. **Formalizar:** crear un **nuevo hito al final del plan** (`Hito 10`, `Hito 11`, …) dedicado
>    a ese detalle, dividido en tareas pequeñas atómicas bajo el contrato anti-compaction
>    (≤3 archivos src, ≤1 test nuevo, ~250 líneas netas; subdividir antes de exceder). Cada
>    tarea con su CA explícito. Commit de la formalización.
> 3. **Implementar:** igual que el resto del plan —marcar `[~]` → implementar con tests →
>    `./verify.sh` (+ `tools/browser-check.sh` si se toca DOM/render/shader) → `[x]` con
>    evidencia → `bugs.md`/`progress.md` → commit `T<id> <resumen>`. Repo verde en cada commit.
> 4. **Repetir:** la iteración siguiente propone otro detalle (del backlog o de una observación
>    nueva). Un detalle que exceda una iteración queda como hito abierto y se continúa en la
>    siguiente tarea; no se deja nada a medias sin nota en `progress.md`.
>
> **Reglas duras:** nunca relajar tests/oráculo para "pulisar" (anti reward-hacking); cambios
> visuales se validan con el gate (métricas sombra/disco/shot) o evidencia visual documentada;
> cada iteración es un commit independiente; el bucle termina solo cuando el usuario lo indique
> o se agote el tiempo/los detalles defendsibles del backlog.

### Backlog de candidatos (se alimenta con observaciones de cada iteración)

- (vacío — se completa al entrar al bucle tras T8.2)

---

## Protocolo de sesión (para cada corrida con contexto limpio)

1. Leer `PLAN.md` (raíz) y `progress.md` (lecciones de la vuelta anterior). **No asumir nada fuera de estos dos archivos + `AGENTS.md`.** No leer el repo completo.
2. Marcar la siguiente tarea `[ ]` como `[~]`. **Una sola a la vez.**
3. **Chequeo de presupuesto (contrato anti-compaction):** si la tarea excede los límites (≤3 archivos src, ≤1 test nuevo, ~250 líneas, ≤4 lecturas), **subdividirla en `PLAN.md` antes de implementar** (commit de la subdivisión) y ejecutar solo la primera sub-tarea.
4. Implementar la tarea mínima atómica. Tests ANTES o JUNTO (test que falle sin la feature; para cambios de física, la ancla analítica correspondiente).
5. Correr `./verify.sh`. Debe salir 0. Si falla: **arreglar el código, nunca relajar el test/oráculo** (contrato anti reward-hacking del AGENTS.md global). Sabotajes bilaterales solo en copias externas al repo vivo — **adaptación por restricción del usuario (2026-12-13): queda prohibido salir de la carpeta del proyecto, así que la copia sabotendada se crea dentro del repo en `tmp-sabotage/` (gitignore) y se borra tras la prueba; nunca en el repo de trabajo**.
6. Actualizar: marcador `[x]` (+ fecha), `bugs.md` (si halló problema), `progress.md` (3–5 líneas: cambió / falló / restricción descubierta), commit git `T<id> <resumen>`.
7. Si sobra tiempo, continuar con la siguiente tarea. Si una tarea queda a medias o la sesión se acerca a compactación, dejarla `[~]` con nota exacta de dónde quedó (archivo, función, siguiente paso) en `progress.md` y cerrar.
8. Al final de la pasada: `verify.sh` en verde, o repo en estado rojo documentado en `progress.md`.

## Estado actual

- **Fase activa:** **Hito 4 — Integración jugable**. Hitos 2–3 completos; T4.1 hecha (input puro, bugs.md #S11); T4.5+T4.6 hechas (bundler real ES→IIFE con errores explícitos, gate verde con bundle real).
- **Siguiente tarea:** **T4.7** cámara nave/libre conmutable con C (deltas de ratón → orientación de la nave; consume los flancos `cameraToggle` y deltas que `buildFrame` ya drena). Orden vigente: T4.5 → T4.6 → T4.2 ✓ → T4.3 ✓ → T4.4 ✓ → T4.7 → T4.8 (ver nota de reordenación en Hito 4).
- **Bloqueos:** ninguno.
- **Decisión de alcance resuelta (T2.3, 2026-12-13):** captura implementada en `ship.js` con bucle pelado en tests (opción minimal elegida por el usuario); fase `captured` + eventos en `src/sim.js` (T2.5).
- **Decisión de diseño resuelta (T2.5, 2026-12-13, opción a elegida por el usuario):** `state.ship` sigue siendo el vector de 6 números (contrato T1.9/oráculo intacto); el objeto de nave completo vive en `sim.ship`; puente `[...pos, ...vel]` sincronizado en la compactación (verificado en cada tick del doble replay).
- **Convención de tiempo cerrada (T2.6, bugs.md #S7):** `ship.time` = tiempo propio (el integrador parametriza por τ); `missionTime = simTime` = reloj de misión; idénticos bit a bit en vuelo, divergen 1·dt en el tick de muerte (misión congelada, convención del oráculo).
- **Gate browser cerrado (T3.2, bugs.md #S9):** `bash tools/browser-check.sh [probe] [budgetMs]` — exit 0 solo si DOM con `data-ready="1"` + `data-probe` + `data-glsl-log=""` + stderr sin `"main:`/`Uncaught`/`FATAL:`. Flags obligatorios: `--enable-unsafe-swiftshader` (Chromium ≥137) + `timeout -k 5` duro (browser colgado tras fallo GLSL = FAIL determinista). Sabotaje verificado: glitch GLSL → exit 1.
- **Última verificación:** 2026-12-14 T4.4 — `./verify.sh` exit 0 (18 suites + 5 casos) + `bash tools/browser-check.sh 30 4000` exit 0 con baseline exacto (frac 0.3456, borde [195,584] ≈ analítico ±3 px, disco 0.3022; bundle de 15 módulos; gate ahora con `--window-size=780,580` fijo, S17) + verificación visual hud-720p/hud-1080p/hud-boot.
- **Bucle de pulido (Hito 9):** tarea reiterada añadida 2026-12-14 (petición del usuario). Se activa SOLO tras completar los Hitos 0–8 (T8.2 incluido); protocolo y backlog en la sección del Hito 9.
- **Notas de diseño ya cerradas:** render = WebGL1 raymarching; se navega = nave con mecánica orbital; física = Schwarzschild (Kerr solo como extra T7.1). Unidades geométricas G=c=1, M default 1. Timestep fijo 1/120 s. Bundler propio para `file://` (patrón probado en el benchmark hermano `2.5DShooter`). **Tamaño de tarea regido por el contrato anti-compaction de la sección 0** (tareas ya subdivididas: geodésicas de fotón y de nave en 2 tareas cada una, shader en 3, bundler en 2, fixes de bugs en 2).