# bugs.md — Top 10 problemas

> Se llena desde el ciclo de debug (T6.1). Formato: `B<n>` + descripción + reproducción + estado.
> Las entradas `S<n>` son especificaciones mal definidas detectadas durante la implementación (corregidas con justificación y caso de regresión, según el contrato anti reward-hacking).

## S1 — CA de T1.4 mal especificado: "α ≈ 4M/b con error < 2% para b ≥ 10·r_s"
- **Problema:** la corrección de 2o orden de la deflexión exacta es `(15π/16)(M/b)` relativa; en `b = 10·r_s = 20M` vale **14.7%**, y la geodésica exacta da `α = 0.236136` frente a `4M/b = 0.2` (**+18%**). El CA es físicamente imposible de cumplir en ese rango.
- **Reproducción:** integrar la geodésica exacta (Binet `u''+u = 3Mu²` o forma vectorial `a⃗ = −3Mb²r⃗/r⁵`, ambas verificadas entre sí a 1e-9) para `b = 20M`.
- **Corrección (2026-12-13, T1.4):** el test valida (a) el rayo numérico contra la geodésica exacta con desviación < 0.5% en `b = 10/20/50 r_s` (el ancla real del integrador), y (b) la fórmula débil `α ≈ 4M/b` con error < 2% en `b = 100/200/400 r_s`, donde sí es válida. Caso de regresión: `ratio α/(4M/b) ∈ (1.15, 1.21)` en `b = 10 r_s` — si alguien "arregla" el código para fingir la fórmula débil en 10 r_s, el test falla.
- **Estado:** corregido en `tests/gravity_photons.test.mjs`.

*(vacío — sin bugs de código registrados todavía)*
