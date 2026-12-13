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

*(vacío — sin bugs de código registrados todavía)*
