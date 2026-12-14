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
