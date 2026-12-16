# bugs.md — Top 10 problemas

> Se llena desde el ciclo de debug (T6.1). Formato: `B<n>` + descripción + reproducción + estado.
> Las entradas `S<n>` son especificaciones mal definidas detectadas durante la implementación (corregidas con justificación y caso de regresión, según el contrato anti reward-hacking).

## S1 — CA de T1.4 mal especificado: "α ≈ 4M/b con error < 2% para b ≥ 10·r_s"
- **Problema:** la corrección de 2o orden de la deflexión exacta es `(15π/16)(M/b)` relativa; en `b = 10·r_s = 20M` vale **14.7%**, y la geodésica exacta da `α = 0.236136` frente a `4M/b = 0.2` (**+18%**). El CA es físicamente imposible de cumplir en ese rango.
- **Reproducción:** integrar la geodésica exacta (Binet `u''+u = 3Mu²` o forma vectorial `a⃗ = −3Mb²r⃗/r⁵`, ambas verificadas entre sí a 1e-9) para `b = 20M`.
- **Corrección (2026-12-13, T1.4):** el test valida (a) el rayo numérico contra la geodésica exacta con desviación < 0.5% en `b = 10/20/50 r_s` (el ancla real del integrador), y (b) la fórmula débil `α ≈ 4M/b` con error < 2% en `b = 100/200/400 r_s`, donde sí es válida. Caso de regresión: `ratio α/(4M/b) ∈ (1.15, 1.21)` en `b = 10 r_s` — si alguien "arregla" el código para fingir la fórmula débil en 10 r_s, el test falla.
- **Estado:** corregido en `tests/gravity_photons.test.mjs`.

## S2 — Ancla de AGENTS.md `a⃗ = (−M/r² + L²/r³ − 3M·L²/r⁴)·r̂` es la aceleración radial coordenada, no el vector cartesiano
- **Problema:** el ancla mezcla convenciones. De la primera integral exacta `ṙ² = Ẽ² − (1−2M/r)(1+L²/r²)` se deriva `r̈ = d²r/dτ² = −M/r² + L²/r³ − 3ML²/r⁴` (el ancla), pero la aceleración VECTORIAL cartesiana del integrador `[r⃗, v⃗]` (con `v⃗ = dr⃗/dτ`) es `ẍ⃗ = (r̈ − L²/r³)·r̂ = −(M/r² + 3ML²/r⁴)·r̂`: el término `+L²/r³` es centrífugo de coordenadas polares y ya está contenido en `d²r⃗/dτ²`. Usar el ancla literal como vector contaría el centrífugo dos veces.
- **Reproducción:** con la forma literal (doble centrífugo), una órbita circular a `r = 10M` con `L_circ² = Mr²/(r−3M)` deriva radialmente `0.69M` en 10⁴ pasos y `dE/E ~ 1e-2`; la forma correcta da `dRad = 2.8e-14` y `dE/E = 3e-15`.
- **Corrección (2026-12-13, T1.6):** `shipAccel` implementa `a⃗ = −(M/r² + 3ML²/r⁴)·r̂`. Verificación independiente doble: (a) contra Binet RK4 `u'' + u = M/L² + 3Mu²` (otra parametrización, mismo L) con turning points exactos `(8, 12)`: `maxDiff r = 2.3e-12` en una vuelta completa (1.49M puntos), apoastro `12.000000000`; (b) caída radial desde reposo `r=3`: captura en `τ = 3.994` vs cicloidal analítica `3.9935` (0.013%). Casos de regresión en `tests/gravity_ship.test.mjs`: identidad de descomposición `a⃗·r̂ + L²/r³ = ancla`, circular `r=10` (falla con la forma doble-centrífuga), apoastro excéntrica, caída radial. T1.7 (preceso `6πM/(a(1−e²))`, ISCO `6M`) cierran el anillo: solo la forma corregida los reproduce.
- **Estado:** corregido en `src/gravity.js` + `tests/gravity_ship.test.mjs`.

## S3 — CA de T1.7 mal especificado: "Δφ ≈ 6πM/(a(1−e²)) con error < 5% en a=20M, e=0.3"
- **Problema:** la fórmula débil es solo el término dominante del preceso exacto. En `p = a(1−e²) = 18.2M` la referencia darwiniana exacta (`dφ/dχ = √(p/(p−6−2e·cos χ))`, órbita `r(χ) = p/(1+e·cos χ)`) da `Δφ = 1.394544 rad` frente a `6πM/p = 1.035690 rad`: **+34.7%** (corrección 2o orden `27π/p²` ≈ +25%, 3o orden ≈ +7%). El CA es físicamente imposible en ese régimen.
- **Reproducción:** `phiDarwin(18.2, 0.3) − 2π = 1.394544` vs `6π/18.2 = 1.035690`; la geodésica numérica (`propagateShip`, 2 vueltas, periastros por mínimo local de r) mide `Δφ = 1.394541` — acuerdo con Darwin 0.0003%.
- **Corrección (2026-12-13, T1.7):** el test valida (a) la geodésica numérica contra la integral darwiniana exacta con error < 0.5% en `a=20M, e=0.3` (medido 0.0003%), y (b) la fórmula débil con error < 5% solo donde es válida: `p = 182M` (medido 2.6% de desviación). Caso de regresión: `ratio exacto/débil ∈ (1.30, 1.40)` en `p = 18.2` (medido 1.3465) — si alguien "arregla" el código para fingir la fórmula débil en campo fuerte, el test falla.
- **Estado:** corregido en `tests/gravity_orbits.test.mjs`.

## S4 — Firmas de T1.8 no implementables antes de T1.9: `gravRedshift(zEmitter)` / `timeDilation(state)`
- **Problema:** el PLAN pedía `gravRedshift(zEmitter)` (recibir un redshift ya calculado no tiene sentido físico — la función *produce* el observable) y `timeDilation(state)` (depende de la forma de `{ship}` que recién se define en T1.9; implementarlas ahora obligaría a adivinar el esquema de estado y romper el presupuesto anti-compaction).
- **Corrección (2026-12-13, T1.8):** las cinco funciones de `src/observables.js` toman `(r, M)` escalares, que es exactamente lo que ancla el CA (todo el CA de T1.8 es comportamiento estático en r: `z(r)`, `√(1−r_s/r)`, `2M/r³`, fronteras `r = r_s` y `r = 0`). La capa T2.x extrae r del estado de la nave. Decisiones de dominio derivadas del CA: `gravRedshift` satura en `HUD_Z_CLAMP` (nunca Infinity/NaN — robustez del HUD, CA explícito); `timeDilation` exige `r ≥ r_s` (dominio estático; fail-fast dentro del horizonte en vez de saturar, porque el CA exige el valor exacto `√(1−r_s/r)`); los predicados `isInsideHorizon`/`isInsidePhotonSphere` admiten `r = 0` (frontera obligatoria del oráculo) con resultado verdadero.
- **Estado:** corregido en `src/observables.js` + `tests/observables.test.mjs`.

## S5 — T2.4: el PLAN no define precedencia captura-vs-marea ni el modelo de daño
- **Problema:** el PLAN pedía "warning progresivo + daño estructural acumulado → destrucción a `r < r_tidal`" sin especificar (a) qué gana si una trayectoria cumple ambas condiciones, (b) la forma del daño acumulado (¿integral del warning? ¿constante?), ni (c) si el warning de `observables` depende de M.
- **Corrección (2026-12-13, T2.4):**
  - `tidalWarning(r, M, opts)` (en `src/observables.js`, junto a `tidalMagnitude` que la anticipa): 0 para `r ≥ warnR`, 1 para `r ≤ destroyR`, y entre ambos **lineal en la magnitud de marea** `T = 2M/r³` (misma forma que el ancla newtoniana): `w = (T(r)−T(warnR))/(T(destroyR)−T(warnR))`. La M se cancela en el cociente ⇒ w independiente de M para umbrales fijos (decisión: el warning es un umbral geométrico, no una dosis física en kg). Monótono estricto al acercarse (T ∝ 1/r³), continuo en ambas fronteras, umbrales configurables por opts (`warnR`, `destroyR`; exigencia `destroyR < warnR`, fail-fast).
  - Daño en `stepShip` (opt-in `opts.tidal`, default INACTIVO para no alterar T2.3): `damage += HULL_DAMAGE_RATE·w(r)·dt` por tick (determinista, monótono, acotado por clamp a 1); destrucción instantánea si `r < destroyR` o `damage ≥ 1`. `damage = 1` fija la última señal si aún no hay.
  - **Precedencia:** la destrucción por mareas gana sobre la captura del horizonte. Justificación: `destroyR` (1.2·RS) > `RS`, así que toda trayectoria con `tidal` activo que alcance `r ≤ horizonR` cruzó antes `r < destroyR` (en un tick previo —ya destruida— o a mitad del tick actual); la precedencia solo es observable en configuraciones custom donde `destroyR > horizonR` (p.ej. `horizonR=null` + mareas). Caso de regresión en `tests/ship.test.mjs`: nave en reposo en `r=2.3` (entre RS y destroyR) — con tidal muere por marea fuera del horizonte, sin tidal sobrevive.
- **Estado:** corregido en `src/observables.js` + `src/ship.js` + `src/config.js` (`HULL_DAMAGE_RATE`) + tests.

## S6 — T2.5: "orden canónico (evento de captura antes que compactación)" sin especificar artefactos observables
- **Problema:** el PLAN pedía un orden de 5 fases (comandos → física nave → observables → eventos → compactar) con CA "orden canónico verificable (evento de captura antes que compactación)", pero no definía qué artefacto externo distingue "evento antes que compactación" en una función pura que devuelve el sim final.
- **Corrección (2026-12-13, T2.5):** el orden se implementa como fases explícitas y documentadas en `src/sim.js`, y el CA se verifica por sus consecuencias observables: (a) en el tick de muerte la cola `sim.events` contiene `'ship_consumed'` (derivada de la transición de la NAVE vía `shipConsumedEvent(prev, next)`, no del estado) en el MISMO tick en que la compactación materializa `phase = 'captured'` y sincroniza `state.ship`; (b) el evento es 1× por vida (ticks posteriores: cola vacía, estado y nave con identidad); (c) el evento se deriva del objeto de nave, verificable directamente con `shipConsumedEvent(prev.ship, dead.ship)`. Convención adoptada del oráculo (`tests/harness.mjs`): el tick de muerte NO avanza `tick`/`simTime` (tick terminal).
- **Estado:** corregido en `src/sim.js` + `tests/sim.test.mjs`.

## S7 — T2.6: `missionTime` vs `properTime` sin convención de tiempo explícita
- **Problema:** el CA de T2.6 pedía `{missionTime, properTime}` pero el plan no definía qué reloj es cuál ni la fuente del tiempo propio de la nave; además `timeDilation(r, M)` exige `r ≥ r_s` y lanza, mientras la telemetría de una nave capturada (`r < r_s`) no puede lanzar (T4.4/T5.3 la muestran en pantalla).
- **Resolución (2026-12-13, T2.6):** el integrador (`propagateShip`) parametriza la geodésica temporal por **tiempo propio** (ancla: la captura radial de T2.3 coincide con la integral cicloidal `freeFallTau`, que es τ propio, rel ~2.2e-4). Por tanto `ship.time` ES el tiempo propio de la nave y `missionTime = state.simTime` es el reloj de misión. En vuelo ambos acumulan el mismo `dt` y son **idénticos bit a bit** (verificado en cada tick del test); en el tick de muerte divergen en exactamente un `dt`: `stepShip` cuenta el tick terminal en `ship.time` mientras la compactación de `stepSim` congela `tick`/`simTime` (convención del oráculo, `tests/harness.mjs`). Tras la muerte ambos quedan congelados (no-op de identidad).
- **Dominio del horizonte en telemetría:** `z_grav` satura en `HUD_Z_CLAMP` (comportamiento de `gravRedshift`); la dilatación estática se extiende por continuidad a `0` para `r < r_s` (en vez de delegar el throw de `timeDilation`), de modo que la telemetría capturada nunca lanza ni produce NaN/Infinity. `tidalMagnitude` y `v` son finitas en todo el dominio integrado.
- **Estado:** implementado en `src/sim.js` (`telemetry`, incluye `simSnapshot.telemetry`) + bloque T2.6 en `tests/sim.test.mjs`.

## S8 — T3.1: "gl.js es la única capa GPU" vs main.js de bootstrap
- **Problema:** el CA de T3.1 pedía "lint A1 (gl.js es la única capa GPU)", pero `src/main.js` (stub de T0.1) ya toca el DOM (`document`, `window`) por diseño, y la capa de plataforma crecerá en T3.6/T4.x (render/input/hud/main cableado).
- **Corrección (2026-12-13, T3.1):** el lint se implementa como contrato de capa: los 9 módulos puros (config/units/rng/state/gravity/integrator/observables/ship/sim) NO pueden contener tokens DOM/WebGL; la allowlist de plataforma queda acotada a `{gl.js, main.js}` y está documentada en `tests/gl.test.mjs` para crecer explícitamente en T3.6/T4.x. Además: `gl.js` sin imports (sin lógica de juego, verificable) y sin `Math.random` (A3).
- **Detalle menor:** `QUAD_CORNERS` no puede congelarse (las typed arrays con elementos no admiten `Object.freeze`); el contenido solo alimenta un `STATIC_DRAW`, mutación irrelevante. Localizaciones null de uniforms (optimizadas fuera por el compilador GLSL) NO abortan la construcción del pipeline — es comportamiento normal del driver — pero `set()` sobre ellas aborta con mensaje explícito.
- **Estado:** implementado en `src/gl.js` + `tests/gl.test.mjs`.

## S9 — T3.2: gate browser headless — tres trampas de Brave/SwiftShader
- **Problema 1 (WebGL bloqueado):** Brave 159 headless sin `--enable-unsafe-swiftshader` falla la creación del contexto (`main: contexto WebGL no disponible` → `data-ready="0"`). Chromium ≥137 exige el flag explícito para GL por software en headless.
- **Problema 2 (grep de consola demasiado amplio):** Brave registra `console.error` como `INFO:CONSOLE` (no `ERROR:CONSOLE`), pero grep-ear `CONSOLE` a secas produce falsos positivos: el driver SwiftShader loguea `INFO:CONSOLE ... GL Driver Message ... GPU stall due to ReadPixels` como mensaje de consola inofensivo. **Corrección:** la señal es `"main:` (todos los `console.error` de main.js llevan ese prefijo y van entrecomillados por Chromium) + `Uncaught` + `FATAL:`.
- **Problema 3 (colgar en página WebGL fallida):** tras un fallo de compilación GLSL, `--dump-dom` puede colgar indefinidamente (stall de SwiftShader ReadPixels observado; DOM de 0 bytes). **Corrección:** `timeout -k 5 $((BUDGET/1000+20))` alrededor del browser — browser colgado = DOM vacío = FAIL (exit ≠ 0), nunca cuelgue del gate. La sabotaje (glitch GLSL) produce exit 1 en ~24 s con el error GLSL ya logueado en stderr.
- **Lección operacional:** los procesos Brave headless sobreviven al killer del wrapper (`pkill -f` del script no mata los hijos); un zombi con el mismo `--user-data-dir` bloquea corridas posteriores. Limpiar con `pkill -9 -f "browser-tmp/profil[e]"` (patrón sin self-match) antes de reintentar.
- **Estado:** implementado en `tools/browser-check.sh` + `src/main.js` (modo sonda `?probe=N`) + `tests/main.test.mjs` (stub vm).

## S10 — T3.5: el borde analítico de T3.3b medía OTRO objeto (doble corrección)
- **Problema:** al inclinar la cámara (`CAM_POS=[8,0,6]`) y subir el budget de raymarching (96→384 pasos, dt 0.125→0.0625, camino ~24 para la imagen superior del disco), el gate falló: borde medido `[195,584]` vs analítico viejo `[215.1,563.9]` (±3 px). El check viejo daba PASO con `[217,562]` — **coincidencia**: con steps=96 todas las columnas exteriores estaban truncadas por budget (falsos "escape") y el borde medido era un artefacto del truncamiento, no la sombra converge.
- **Diagnóstico:** la sombra converge a `[195,584]` independiente de dt (verificado dt=0.125 vs 0.0625, steps≥384: idénticos). Dos fórmulas candidatas, ambas medían objetos distintos: (1) cono local estático `sinθ = b_crit·√(1−r_s/r)/r` (T3.3b): mide el ángulo propio del observador estático, ~22 px de desvío; (2) `|r×v̂| = b_crit` euclídea: la cantidad conservada por la geodésica null integrada NO es b euclídea sino `b_true = L/E = |r×v̂|/√(1 − 2M·|r×v̂|²/r³)`, captura iff `b_true < b_crit`.
- **Corrección (2026-12-14, T3.5):** `tools/shadow-edge.mjs` reescrito con el criterio EXACTO del shader: en el borde, `B² = |r×v̂|² = b_crit²/(1 + 2M·b_crit²/r_obs³)`; bisección sobre el pixel (monótono) → **`[194.500, 584.500]`** para 780×443, coincidente con la simulación converge `[195,584]` a 0.5 px (cuantización de pixel). También corregida la convención de aspect: el shader hace `ndc.x *= aspect` → `sx = ndc.x·(w/h)` (el tool viejo dividía, al revés).
- **No es relajación de tolerancia:** `SHADOW_TOL` sigue en ±3 px (0.5 px cuantización + ~2 px error de integración). La tolerancia vieja "pasaba" solo porque el borde medido estaba truncado por budget; con el budget converge, el check exige la sombra física correcta. Ancla: misma convención de captura que `gravity_photons.test.mjs` (b_crit = √27·M).
- **Lección:** un check que pasa con un artefacto numérico (truncamiento por budget) es peor que uno que falla: la corrección exige convergencia demostrada (independencia de dt) antes de reclamar el borde.
- **Estado:** corregido en `tools/shadow-edge.mjs`; gate verde con `[195,584]` ≈ `[194.5,584.5]` ±3 px.

## S11 — T4.1: mapeo de teclas vs contrato de comandos del buque (re-especificación)
- **Problema:** el CA de T4.1 pedía "tablas de mapeo congeladas (WASD + flechas, ratón para orientar, Shift = brake…)" y "cancelación de opuestos", pero el contrato del buque (`ship.js`, `THRUST_AXES = [thrustForward, thrustLeft, thrustUp, brake]`, niveles ∈ [0,1], claves desconocidas → throw) NO tiene ejes inverso/derecha/abajo, y la lista de controles de AGENTS.md no asigna tecla al eje vertical. Ambigüedad real: ¿qué hace S/↓ y D/→ si no hay empuje inverso/derecha?
- **Re-especificación congelada (2026-12-14, T4.1, patrón S1–S6):**
  - `thrustForward`: W/ArrowUp = +1, S/ArrowDown = −1 (opuestos del mismo eje se cancelan por suma con signo + clamp [0,1]: W+S → 0).
  - `thrustLeft`: A/ArrowLeft = +1, D/ArrowRight = −1 (ídem).
  - `thrustUp`: Space = +1 (sin tecla negativa; AGENTS.md no especifica bajada).
  - `brake`: ShiftLeft/ShiftRight (nivel 1 sostenido).
  - **Limitación registrada:** S y D solos son inertes (clamp a 0) — el contrato del buque carece de eje inverso/derecha; un empuje inverso futuro requeriría extender `THRUST_AXES` (fuera de alcance T4.1).
  - Las claves UI (C/P/Enter → `cameraToggle`/`pause`/`confirm`, flancos de una pulsación) NO son comandos del buque: `toShipCommands(frame)` proyecta solo los 4 ejes válidos (assertCommands lanzaría con claves extra).
- **Verificación:** `tests/input.test.mjs` (8 casos): cancelación W+S/A+D = coasting (idéntico a comandos vacíos tras 10 ticks), S/D solos inertes, niveles sostenidos vs flancos de una pulsación (doble press = un flanco; press+release antes del build = flanco sobrevive), ratón (deltas consumidos, botones ordenados), fail-fast completo, integración eventos→frame→stepSim (thrust vs coast, combustibles, determinismo de replay).
- **Estado:** implementado en `src/input.js` + `tests/input.test.mjs`.

## S12 — T4.2: agujero de enforcement — 27 casos `node:test` nunca se ejecutaban en verify.sh
- **Problema:** `input.test.mjs`, `render.test.mjs` y `bundle.test.mjs` (8+9+10 = 27 casos) usan estilo `node:test` (`test()` sin `export default`). `tests/run.mjs` sólo invocaba `mod.default` — estas suites se importaban (registrando tests) pero NUNCA se ejecutaban: `process.exit` del runner corta al scheduler de `node:test` antes de que completaran. El `ok <archivo>` se imprimía incondicionalmente. Consecuencia: `./verify.sh` NO enforceaba esos casos en T3.6/T4.1/T4.5/T4.6 (pasaban en verde por ausencia, no por ejecución; sólo se green-eaban con `node --test` manual).
- **Detección (T4.2):** al adaptar `bundle.test.mjs` al grafo real (9 módulos) el caso falló bajo `node --test` pero `run.mjs` seguía diciendo `ok` — la divergencia delató el agujero.
- **Corrección (T4.2):** `run.mjs` detecta el estilo por texto (`^export\s+default\b` a inicio de línea) SIN importar antes (importar un archivo `node:test` en el proceso padre registra tests que no completan); las suites con default se invocan directo; las `node:test` se delegan a `node --test <archivo>` (exit ≠ 0 del runner = fallo de la suite; se trasan las últimas 15 líneas de stdout+stderr en el FAIL).
- **Verificación anti-falso-verde:** sabotaje con `tests/zz-sabotage.test.mjs` (aserción falsa estilo `node:test`) → `run.mjs` reportó `FAIL` + exit 1 (18 suites, 1 fallos); archivo borrado tras la prueba.
- **Lección:** un test que nunca se ejecuta es peor que no tenerlo (falsa confianza). El runner es contrato: al añadir un estilo de suite, sabotear para demostrar que el verify.sh se pone rojo.
- **Estado:** corregido en `tests/run.mjs`.

## S13 — T4.2: semántica del modo sonda (re-especificación) + fase publicada
- **Problema:** la sonda vieja (`?probe=N`) renderizaba N frames idénticos (1 draw por tick de sonda) SIN simular nada; `probe=0` daba 0 draws. T4.2 pide que la sonda "simule N ticks" — semántica nueva: exactamente N ticks de simulación (el tick de arranque `phaseCommand:'start'` cuenta como el primero; el resto se conduce por `advanceAccumulator` con elapsed conocido en lotes de `MAX_TICKS_PER_FRAME·DT_SIM`) y UN render al final. `probe=0` → 0 ticks + 1 render (la ruta de render se valida igualmente).
- **Cambios asociados:** nuevo atributo `data-phase` (fase tras los ticks: `flying` con N>0, `boot` con N=0); el gate (`tools/browser-check.sh`, run 1) exige `data-phase="flying"` — exigencia explícita del CA de T4.2, no relajación.
- **Por qué no es relajación:** `data-probe` sigue exigiendo exactamente N ticks simulados; las métricas de máscara son dependientes sólo de la cámara (estática), idénticas entre "N renders" y "1 render"; el check de fase es NUEVO (endurecimiento). `tests/main.test.mjs` adaptado: probe=3 → 1 draw + `data-phase="flying"`; probe=0 → `data-phase="boot"` + 1 draw.
- **Estado:** implementado en `src/main.js` + `tools/browser-check.sh` + `tests/main.test.mjs`.

## S14 — T4.3: bug latente — el loop rAF nunca salía de la fase `boot`
- **Problema:** `stepSim` solo corre la física de la nave e incrementa tick/simTime en fase `flying` (contrato sim.js: en boot/captured los comandos se ignoran por diseño). El loop rAF de T4.2 pasaba `phaseCommand: null` en cada tick → la simulación quedaba congelada en `boot` para siempre (sin física, sin tiempo). No se detectó en T4.2 porque el gate solo verifica el modo sonda, que sí pasa `phaseCommand: 'start'` explícitamente en el primer tick.
- **Detección (T4.3):** al cablear el loop DOM se releé el contrato de `stepSim` (física solo en flying) y se confirmó el congelamiento.
- **Corrección (T4.3):** auto-arranque provisional: el primer tick del loop rAF pasa `phaseCommand: 'start'` (flag `started` en main.js). La pantalla boot con confirm es T4.4; pausa/reinicio T4.8.
- **Verificación:** caso rAF de `main.test.mjs` (eventos sintéticos → frame → sigue dibujando sin errores); gate inalterado (el modo sonda ya arrancaba bien).
- **Estado:** corregido en `src/main.js`.

## S15 — T4.3: `data-glsl-log` lleva el envoltorio de gl.js (re-especificación, no relajación)
- **Problema:** en fallo de compilación/link el atributo ahora contiene el mensaje de gl.js (`compileShader: compilación fallida — <log del driver>`) en vez del log crudo del driver, porque main.js delega en `createProgram`/`compileShader` de gl.js (fuente única, testeada).
- **Por qué no es relajación:** el gate solo exige `data-glsl-log=""` en ÉXITO (inalterado y aún enforcedado); en fallo el log del driver sigue incrustado (el test pasó de `===` a `includes`, contenido preservado). El envoltorio lo aporta un módulo puro ya verificado, no una duplicación nueva.
- **Estado:** implementado en `src/main.js` + `tests/main.test.mjs`.

## S16 — T4.4: `el.children = []` lanza en el DOM real (stub ocultaba getter-only)
- **Problema:** `makeEl` de `src/hud.js` hacía `el.style = {}` y `el.children = []`. En el DOM real `children` es una propiedad de solo lectura (getter sobre HTMLCollection): la asignación lanza `TypeError` en strict mode → el IIFE de main.js abortaba tras montar el canvas y el gate fallaba con `canvas sin data-ready="1"`.
- **Por qué no se detectó antes:** los stubs de test (`main.test.mjs`, `hud.test.mjs`) crean elementos planos con `children`/`style` escribibles; el stub no modela los atributos de solo lectura del DOM.
- **Corrección:** `makeEl` devuelve `doc.createElement(tag)` sin asignaciones (el navegador ya aporta `style`/`children`).
- **Lección:** un stub DOM solo prueba lo que modela; las propiedades de solo lectura del DOM real (children, style como cssText) deben respetarse en el código de producción. El gate browser es el único que caza esta clase de fallo.
- **Estado:** corregido en `src/hud.js`.

## S17 — T4.4: gate no determinista — perfil persiste tamaño de ventana + chrome de 137 px en headless
- **Problema:** `headless=new` persiste los límites de ventana en `--user-data-dir` entre corridas, y este build de Brave resta 137 px de chrome vertical (medido: window 600 → inner 463; window 443 → inner 306). Una corrida manual con `--window-size` distinto filtraba su tamaño al gate: las métricas de sombra pasaron de `[195,584]` (baseline inner 780×443) a `[323,956]` (inner 1280×720) y luego a `[255,524]` (inner 780×306) sin cambiar el código.
- **Corrección:** `tools/browser-check.sh` fija `--window-size=780,580` en `run_probe` (inner 780×443 = baseline documentada) con comentario que explica el offset medido. Gate re-corrido: reproduce `[195,584]`, frac 0.3456, disco 0.3022 exactos.
- **Lección:** cualquier flag de geometría del browser debe fijarse en el contrato del gate; el estado residual del perfil es una entrada no determinista. Las capturas manuales de verificación visual también deben sumar el offset (+137 px de alto) para producir inner 720p/1080p reales.
- **Estado:** corregido en `tools/browser-check.sh`.

# Hallazgos T6.1 — auditoría de código (B1–B10)

> Barrido 2026-12-14: duplicación, código muerto, constantes sueltas, acoplamiento
> lógica/render, magic numbers. Reproducción por grep/lectura. Los fixes son T6.2
> (B1–B5) y T6.3 (B6–B10), cada uno con test de regresión. El lint de grep vive en
> `tests/audit.test.mjs` (ratchet de dead-exports + higiene A3/A8), añadido en T6.1.
>
> **Resultados limpios del barrido (sin hallazgo):** `Math.random` = 0 en `src/`;
> sin `TODO/FIXME/HACK/XXX/debugger`; sin `eval`/`new Function`/`fetch(`/XHR/import
> dinámico (A8); `console.error` solo en `main.js` con prefijo `main:` (contrato del
> gate); `render.js`/`main.js` no mutan estado del sim (A1 sostiene); sin imports
> sin usar; el hook `&preset=` valida `[1-4]` por regex (sin desborde de tabla).

## B1 — Set `PHASES` triplicado (state.js / sim.js / hud.js)
- **Problema:** `const PHASES = new Set([PHASE_BOOT, PHASE_FLYING, PHASE_CAPTURED])` existe en `src/state.js:11`, `src/sim.js:39` y `src/hud.js:22`. Sin fuente única: una fase nueva validada en state.js queda rechazada silenciosamente por los validadores de sim/hud (o viceversa) sin que ningún test lo obligue a sincronizar.
- **Reproducción:** `grep -n "new Set(\[PHASE" src/*.js` → 3 archivos.
- **Corrección (T6.2a):** state.js exporta `isKnownPhase` (Set privado = inmutabilidad real); sim.js y hud.js eliminan sus copias locales (import PHASE_BOOT retirado de sim.js); mensajes intactos. Test de regresión: fase desconocida lanza en los tres puntos con el mismo mensaje.
- **Estado:** corregido en T6.2a (commit `bc1f4e3`); regresión en `tests/state.test.mjs` (3 conocidas + 10 desconocidas), ancla demostrada vía runner real.

## B2 — Código muerto: `randFloat` (rng.js)
- **Problema:** `export function randFloat(state)` (wrapper de `rngNext`) no se usa en NINGÚN archivo de src/tests/tools. Código muerto que además es una trampa para A3: un generador float sin usar invites a resolver la aleatoriedad con `Math.random`.
- **Reproducción:** `grep -rn "randFloat" src tests tools` → solo la declaración (`src/rng.js:23`).
- **Corrección (T6.2b):** eliminado. El ratchet de `tests/audit.test.mjs` (`KNOWN_DEAD`) pasa a `[]`: cero dead-exports verificado por verify.
- **Estado:** corregido en T6.2b (commit `c9f7040`); ningún test consumía el eliminado.

## B3 — Constantes muertas de config.js: `DOMAIN_R_MAX`, `DOMAIN_R_MIN`, `SHIP_MASS_KG`
- **Problema:** tres constantes exportadas con cero imports en todo el repo. `DOMAIN_R_*` sugieren límites de dominio que el shader no consume (recibe `rIn/rOut` por parámetro); `SHIP_MASS_KG` ("masa de referencia para display") no se muestra en ningún panel. Constantes muertas = superficie de mantenimiento que diverge sin que nadie lo note.
- **Reproducción:** `grep -rn "DOMAIN_R_MAX\|DOMAIN_R_MIN\|SHIP_MASS_KG" src tests tools` → solo `src/config.js:14,15,18`.
- **Corrección (T6.2b):** eliminadas las tres (ningún test ni src las consumía; `SHIP_MASS_KG` no se cableó al panel de física — el display usa r en r_s/km vía units.js asumiendo M = 1 masa solar). Ratchet actualizado.
- **Estado:** corregido en T6.2b (commit `c9f7040`).

## B4 — Helpers de aserción duplicados con firmas divergentes
- **Problema:** `assertUint32` ×3 (rng.js recibe un uint32 con `name='state'` por defecto — corrección T6.2c2: la nota original de la auditoría decía "objeto state"; ship.js/state.js reciben un valor), `assertPositiveM` ×3 (gravity/observables/ship, con nombres de parámetro y mensajes distintos), `assertVec3` ×3 con DOS órdenes de argumento incompatibles (`(name, v)` en camera.js/render.js vs `(v, name)` en gravity.js). Mismo control validado de tres formas: los mensajes divergen y un fix de validación debe replicarse a mano.
- **Reproducción:** `grep -n "function assert" src/*.js`.
- **Corrección (hecha, T6.2c1–c4):** módulo puro compartido `src/checks.js` (`assertUint32(value, name)` / `assertPositiveM(M)` / `assertFinite(value, name)` / `assertVec3(name, v)` — orden unificado a la convención mayoritaria camera/render); state/ship/rng/observables/gravity/camera/render/units migrados (borran copias locales). **Detectado en el barrido de c4:** `units.js` tenía un `assertFiniteNumber` idéntico verbatim al `assertFinite` (4ª copia que la auditoría original no numeró). `assertFiniteArray` de gl.js (uniforms) e integrator.js (array genérico) y los predicados de dominio (`assertRadius`, `assertShip`, `assertTelemetry`, etc.) quedan locales: dominios distintos. Test: `tests/checks.test.mjs` (contrato unificado: dominios accept/reject + mensajes exactos + paridad estructural de los 8 módulos migrados). Anclas demostradas por lote (guardas quitadas → tests fallan → restaurar → verde).
- **Estado:** corregido en T6.2c1–c4 (commits 2890beb, b59fa4a, 364cfc8, +c4).

## B5 — Helpers de vectores duplicados (camera.js vs gravity.js vs render.js)
- **Problema:** camera.js define privadas `vSub/vAdd/vScale/vCross/vDot/vNorm`; gravity.js exporta `vSub/vAdd/vScale/vDot/vCross/vLen/vNorm`; render.js define privadas `vSub/vCross/vNorm` (copias que la auditoría T6.1 nonumeró). **Corrección a la nota original:** la normalización con guarda NO existía en camera.js — `vNorm` de camera/devuelve NaN en 0/0 (sin guarda); la única guarda era la de gravity.js, que LANZA `vNorm sobre vector nulo`. `nz` (canonización -0→0, convención del oráculo) es otra cosa: duplicado en camera.js (módulo) y render.js (local de cameraBasis), fuera del alcance de B5. Además `vSub/vAdd/vScale` de gravity.js están exportados sin ningún consumo (ni interno ni externo). Riesgo: convenciones de normalización divergentes entre módulos puros del mismo espacio vectorial.
- **Reproducción:** `grep -n "^const v\|^export function v" src/camera.js src/gravity.js src/render.js`.
- **Corrección (hecha, T6.2d1/d2):** módulo `src/vec.js` puro compartido (A1: sin DOM): `vSub/vAdd/vScale/vDot/vCross/vLen` + doble convención de normalización pin-eada por test — `vNorm` lanza en vector nulo (semántica gravity; fail-fast físico, evita vía de hang con `dir=[0,0,0]` en photonStep) y `vNormOrZero` devuelve `[0,0,0]` (camera/render; sus chequeos de degeneración producen los mismos mensajes de hoy). gravity re-exporta `vDot` (único consumo externo: `g.vDot` en gravity_ship.test). Test: `tests/vec.test.mjs` (paridad vec↔gravity + convenciones + identidades algebraicas).
- **Estado:** corregido en T6.2d1/d2 (commits 0493c88 + d2). Convención y corrección de alcance congeladas en PLAN.md (re-subdivisión 1c312ec).

## B6 — Dobla fuente de verdad de constantes físicas (config.js M=1 vs fórmulas inline)
- **Problema:** config.js congela `RS = 2M`, `PHOTON_SPHERE = 3M`, `ISCO = 6M` (M=1), mientras los módulos puros M-paramétricos re-derivan los mismos umbrales inline: `shipCircularL` exige `r > 3M` (gravity.js:262), `isInsideHorizon` usa `r < 2M` y `isInsidePhotonSphere` `r < 3M` (observables.js), `tidalMagnitude` usa `2M/r³`. Los valores son correctos (anclas de AGENTS.md), pero si M llegara a ser variable, config y fórmulas divergen en silencio.
- **Reproducción:** `grep -n "2 \* M\|3 \* M\|6 \* M" src/gravity.js src/observables.js src/config.js`.
- **Corrección (hecha, T6.3a):** decisión congelada — **M=1 inamovible** (opción (a)). config.js ya derivaba RS/PHOTON_SPHERE/ISCO de M; se añade comentario de contrato (cambiar M exige re-derivar + revisar anclas AGENTS.md + re-ejecutar oráculo) y pines ABSOLUTOS en config_units.test (RS===2, PHOTON_SPHERE===3, ISCO===6, junto a los relaciones ya existentes). Los puros M-paramétricos no cambian (reciben M por argumento; sus umbrales inline son anclas correctas).
- **Estado:** corregido en T6.3a.

## B7 — Superficie de API de units.js: consumo tests-only sin marcar (corrección: `geomToKm`/`geomToSeconds` sí consume hud.js)
- **Problema:** `kmToGeom`, `secondsToGeom`, `convert`, `makePixelScale` solo se usan en `tests/config_units.test.mjs` (cero consumo en src); `kmPerGeomUnit`/`secondsPerGeomUnit` están exportados pero solo se consumen dentro de units.js. Tests que ejercitan API no consumida dan falsa confianza de cobertura de comportamiento real.
- **Reproducción:** `grep -rlw "kmToGeom" src tests tools | grep -v units` → solo el test.
- **Corrección (hecha, T6.3b):** decisión congelada **KEEP + contrato** (podar arriesga comportamiento testeado justo antes del trabajo de display Hito 7–8). **Corrección factual:** `geomToKm`/`geomToSeconds` YA tienen consumo en src (`hud.js:19`) — la afirmación original "cero consumo en src" es desactualizada. Los tests-only (`kmToGeom/secondsToGeom/convert/makePixelScale`) e internos (`kmPerGeomUnit/secondsPerGeomUnit`) quedan marcados API pública deliberada en comment block de contrato (cabecera de units.js). Enforcement: pin de superficie de exports en `config_units.test.mjs` (leer el fuente, extraer `export function NAME`, comparar contra lista congelada — divergencia rompe el test hasta actualizar contrato+lista juntos). El ratchet de audit.test cubre el caso "export muerto total"; este pin cubre el intermedio.
- **Estado:** corregido en T6.3b.

## B8 — hud.js: listas paralelas y clamp duplicado
- **Problema:** (1) `FIELDS` (mostrar) y la lista de claves de `assertTelemetry` (validar) son dos listas que deben sincronizarse a mano con el DTO de `telemetry(sim)`; añadir un campo exige editar 3 sitios sin test de sincronía. (2) `Math.min(t.z_grav, HUD_Z_CLAMP)` se aplica en DOS sitios (formatFields y el last-message de capturada): cambiar la semántica del clamp exige acordarse de ambos.
- **Reproducción:** lectura `src/hud.js:23,30,55,199`.
- **Corrección (hecha, T6.3c):** tabla única `FIELD_SPECS` campo→(clave DTO, formateador) en hud.js que deriva `FIELDS` (orden del panel) y `FINITE_KEYS` (validación de `assertTelemetry`); clamp único `clampedZ(t)` usado en el formateo de `1+z` Y en el last-message de capturada (que además reusa `fmt.tidal` de la tabla). `preset` (sin DTO, viene del label) y `phase` (validada con `isKnownPhase`) explícitos en la tabla. Test: hud.test += caso de sincronía — quitar CUALQUIERA de las 8 claves DTO derivadas del fake hace lanzar update (si se añade un campo sin su clave DTO, el test lo pinta).
- **Estado:** corregido en T6.3c.

## B9 — main.js: parseo de hooks repetido 9× y sin topes
- **Problema:** `probe/steps/shot/disk/cam/campos/flash/phys/preset` repiten el mismo patrón de regex `/(?:^|[?&])nombre=(...)(?:&|$)/` con validaciones ad-hoc inconsistentes: `steps` se clampea a `[1, RENDER_STEPS_CAP]` pero `probe` y `flash` no tienen tope (`?probe=1e9` cuelga el gate headless hasta el timeout). Copy-paste + validación dispersa.
- **Reproducción:** lectura `src/main.js:151-190`; `?probe=999999999` (no ejecutar — hang).
- **Corrección (hecha, T6.3d):** `src/hooks.js` PURO (A1) con `parseProbeQuery(query)` → objeto congelado con los 9 hooks: `probe` clampeado a `PROBE_CAP` (nuevo en config.js, 100000 = rango documentado), `steps` a `[1, RENDER_STEPS_CAP]`, `flash` a `FLASH_CAP` (= 10×CAPTURE_FLASH_TICKS, derivado — simetría de contrato; captureFlashLevel ya satura el nivel), `campos` no finito → null (antes crash vía assertVec3), resto con semántica idéntica pre-refactor. main.js reemplaza 9 bloques regex por una llamada (+ imports RENDER_STEPS/RENDER_STEPS_CAP trasladados a hooks.js — contrato anti-espejo de shaders.test actualizado con justificación escrita). Test: `tests/hooks.test.mjs` (suite 24): defaults, parse completo, topes (parse SIN ticks — sin hang posible), campos 400 dígitos → null, fronteras de regex, determinismo, paridad estructural main.js. Ancla: clamp de probe quitado → `probe debe clampear a PROBE_CAP` → restaurar → verde. main.test (vm) verde: cableado preservado. Bundle 19→20.
- **Estado:** corregido en T6.3d.

## B10 — Invariantes de higiene sin enforcement automatizado
- **Problema:** A3 (`Math.random` = 0), A8 (cero `fetch`/CDN/import dinámico), la convención de `console.error('main: ...')` (señal del gate browser) y la ausencia de marcadores `TODO/FIXME` dependían de revisión manual. La lección S12 (27 casos que nunca se ejecutaban) demuestra que un invariant sin enforcement se erosiona. El barrido T6.1 los encuentra limpios HOY, pero nada impedía que volvieran.
- **Reproducción:** los greps del barrido (todos en limpio) — el hallazgo es la ausencia de test, no un fallo actual.
- **Corrección (T6.1, hecha):** `tests/audit.test.mjs` — lint de higiene (Math.random/TODO/debugger/eval/fetch/console) + ratchet de dead-exports (`KNOWN_DEAD` exacto: se actualiza solo al corregir B2/B3, obligando a declaración explícita). Sabotaje bilateral demostrado (ver progress.md).
- **Estado:** corregido en T6.1 (`tests/audit.test.mjs`).

---

## Cerrados en Hito 14 (2026-12-15)

### B11 — RENDER_ESCAPE_R = 12M corta el disco exterior (12M–24M) y los arcos
- **Problema:** el shader aborta el rayo cuando r > 12M y se aleja (`main.js`), antes de completar el swing por encima del BH y los cruces del plano en 12–24M → disco recortado y arcos superior/inferior truncados.
- **Corrección (T14.1, 2026-12-15):** `RENDER_ESCAPE_R = 45 * M` (`config.js`); pin de `uEscapeR` actualizado en `tests/main.test.mjs`. Gate: borde analítico ±3 px intacto, disco 0.2875 ∈ [0.01,0.50].
- **Estado:** cerrado en `src/config.js` + `src/main.js` (pin tests).

### B12 — diskSeen += 0.6 en cruces vacíos del plano ecuatorial
- **Problema:** `diskSeen` se incrementaba en todo cruce z=0, incluso cuando el rayo cruzó el vacío (fuera del anillo 6M–24M, em = 0), oscureciendo artificialmente el cruce real (imagen trasera/secundaria del disco).
- **Corrección (T14.1, 2026-12-15):** acumulación y `diskSeen` gated por `hr = length(hit.xy) ∈ [uDiskIn, uDiskOut]` (`main.js`).
- **Estado:** cerrado en `src/main.js`.

### B13 — Integrador del shader: Euler semi-implícito con paso fijo + anillo de fotones falsificado
- **Problema:** `vel += acc*uDt; pos += vel*uDt` con `uDt = 0.0625` fijo (`main.js`): cerca de r = 3M la aceleración escala como r⁻⁵ y pierde precisión. Para compensar, el anillo de fotones se emitía con una exponencial blanca sintética (`uRingGain * exp(-(minR−3M)/0.3)`), que brillaba aunque no hubiera fuente emisora física.
- **Corrección (T14.2 + T14.3, 2026-12-15):** RK4 de 4 etapas con paso adaptativo `dt = clamp(0.04·r, 0.01, 0.5)` (`main.js` + `nullAccel`); retirada la emisión sintética y sus uniforms (`main.js`/`config.js`/`render.js`). El anillo n=1 emerge de la geodésica real (periastron ≈ 3M): anulote delgado en `shot-t143.png`.
- **Estado:** cerrado en `src/main.js` + `src/config.js` + `src/render.js` (pins tests).

### B14 — Disco con Doppler heurístico lineal, T² y sin redshift gravitacional
- **Problema:** `beam = 1 − beamK·dot(phiHat, rayDir)` (lineal) en vez del factor relativista g = √(1−3M/r)/(1−Ω·b); I_em ∝ T² en vez de T⁴ / espectro de cuerpo negro; falta el redshift gravitacional del disco según r (`shaders.js` diskEmit).
- **Corrección (T14.4, 2026-12-15):** perfil Novikov-Thorne (cero en ISCO, pico (49/36)rIn), g completo con b firmado desde la condición nula (signo: b = −h_z/E porque el rayo se integra cámara→disco), I_obs = g⁴I_em, T_obs = g·T(r) con color Planck→RGB de 3 longitudes. Fórmulas validadas con sympy (MCP math-physics) antes de codificar.
- **Estado:** cerrado en `src/shaders.js` + `src/config.js` + `src/render.js` + `src/main.js` (pins tests).

### B15 — Cielo parcialmente sin lensing
- **Problema:** `starLayerPar(dir0)` y `nebula(dir0)` usaban la dirección inicial sin deflexión sobre el cielo lensado (`main.js`), rompiendo la coherencia de la lente gravitacional en el fondo.
- **Corrección (T14.5, 2026-12-15):** las tres capas del fondo consumen `normalize(vel)` (dirección lensada final); `dir0` eliminado.
- **Estado:** cerrado en `src/main.js`.

### B16 — Nave: L congelado entre etapas RK4, empuje no relativista y sin dt/dτ
- **Problema:** `propagateShip` calculaba L una vez antes del RK4 y sumaba el empuje como aceleración coordenada constante en las 4 etapas, sin proyectarlo como 4-aceleración; tampoco integraba dt/dτ = Ẽ/f, así el tiempo propio igualaba al coordenado bajo empuje.
- **Corrección (T14.7, 2026-12-15):** empuje propio como 4-aceleración vía boost lorentz al marco estático local (`shipThrustBoost`: A⃗ = T + (γ_w−1)(T·ŵ)ŵ, γ_w = Ẽ/√f, ŵ unitario; conversión radial ×√f / tangencial tal cual; A·U = 0 por construcción; floor f ≤ 1e-6). L recalculada por etapa RK4. Reloj coordinado: estado 7D con dt/dτ = Ẽ/f; `ship.coordTime`; DTO missionTime = t, properTime = τ. Anclas: hover α = M/(r²√f) estricto, t(10→5) vs mpmath, límite plano sinh/cosh, circular missionTime = properTime·10/√70. De paso: ŵ sin normalizar (boost subestimado) y desborde L²/r⁴ → NaN en r ~ 1e109 (formas (L/r²)²/(L/r)² + hipotenusa escalada).
- **Estado:** cerrado en `src/gravity.js` + `src/ship.js` + `src/sim.js` + `src/config.js` (pins tests).

### B17 — Disco estático al arrancar en cámara libre (uTime congelado) — bug U1 usuario
- **Problema:** (reportado por usuario 2026-12-16, P0) al abrir la simulación el disco no giraba; la cámara libre respondía. Causa: T22.1 dejó `free` como default y el loop ejecuta `stepSim` solo si `cam.mode !== 'free'` ⇒ `sim.state.simTime` congelado; la advección del disco consumía `time: sim.state.simTime` en `renderFrame` ⇒ `uTime` clavado en 0. No se ve con `?probe=` (render único a tiempo fijo).
- **Corrección (T22.1b, 2026-12-16, `3cbcf8e`):** reloj visual del disco `visualTime` en `src/main.js`, separado del estado de la nave: avanza con wall clock acotado a `MAX_TICKS_PER_FRAME·DT_SIM` mientras `!paused` y panel cerrado, independiente de `cam.mode`/fase (free y captured dejan de congelar `uTime`; sin salto al pasar a ship). Path de sonda: `visualTime = sim.state.simTime` (gate bit-idéntico). `elapsed` clampeado ≥ 0: el primer timestamp rAF de Chromium puede ser anterior al `performance.now()` de evaluación ⇒ sin clamp, `visualTime < 0` reventaba la validación `time ≥ 0` de `drawFrame` y mataba el loop (crash real visto en headless). Tests: progresión+tope+pausa en free, sonda `uTime=30/120`, regresión elapsed negativo (`perfNow` inyectable en runMain).
- **Estado:** cerrado en `src/main.js` + `tests/main.test.mjs`; verify 30 suites + gates bit-idénticos; navegador real: loop limpio 0 errores.
