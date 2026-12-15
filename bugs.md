# bugs.md — Bugs abiertos

> Solo bugs **abiertos**. Los cerrados se archivan en `docs/bugs-cerrados.md` (regla del usuario,
> 2026-12-15: evitar inflar el contexto). Formato: `B<n>` + descripción + reproducción + estado.
> Las entradas `S<n>` (especificaciones mal definidas, corregidas con justificación) viven en el archivo.

## B13 — Integrador del shader: Euler semi-implícito con paso fijo + anillo de fotones falsificado
- **Problema:** `vel += acc*uDt; pos += vel*uDt` con `uDt = 0.0625` fijo (`main.js`): cerca de r = 3M la aceleración escala como r⁻⁵ y pierde precisión. Para compensar, el anillo de fotones se emite con una exponencial blanca sintética (`uRingGain * exp(-(minR−3M)/0.3)`), que brilla aunque no haya fuente emisora física.
- **Reproducción:** comparar el periastron numérico del shader contra la geodésica exacta (Binet) para b ligeramente menor que b_crit: la divergencia crece al acercarse a 3M; la emisión blanca aparece en rayos sin captura ni disco.
- **Estado:** abierto. Corrección planificada: T14.2 (RK4 + paso adaptativo `dt = clamp(0.04·r, 0.01, 0.5)`) + T14.3 (retirar la emisión sintética; anillo n=1 emergente).

## B14 — Disco con Doppler heurístico lineal, T² y sin redshift gravitacional
- **Problema:** `beam = 1 − beamK·dot(phiHat, rayDir)` (lineal) en vez del factor relativista g = √(1−3M/r)/(1+Ω·b_φ); I_em ∝ T² en vez de T⁴ / espectro de cuerpo negro; falta el redshift gravitacional del disco según r (`shaders.js` diskEmit).
- **Reproducción:** a r fijo, la asimetría aproximante/recesante no sigue g⁴; el color no mapea temperatura efectiva; sin T_obs = g·T(r).
- **Estado:** abierto. Corrección planificada: T14.4 (NT con caída en ISCO, g completo, I ∝ g⁴, cuerpo negro).

## B15 — Cielo parcialmente sin lensing
- **Problema:** `starLayerPar(dir0)` y `nebula(dir0)` usan la dirección inicial sin deflexión sobre el cielo lensado (`main.js`), rompiendo la coherencia de la lente gravitacional en el fondo.
- **Estado:** abierto. Corrección planificada: T14.5 (capas consumen la dirección lensada final).

## B16 — Nave: L congelado entre etapas RK4, empuje no relativista y sin dt/dτ
- **Problema:** `propagateShip` calcula L una vez antes del RK4 y suma el empuje como aceleración coordenada constante en las 4 etapas (`gravity.js`), sin proyectarlo como 4-aceleración; tampoco integra dt/dτ = Ẽ/(1−2M/r), así el reloj propio no diverge del coordenado bajo empuje ni coincide con la física relativista.
- **Reproducción:** con empuje tangencial sostenido, L no cambia durante el paso; el tiempo propio acumulado iguala al coordenado (assert en `tests/sim.test.mjs`) aunque la métrica exija dτ/dt = f/Ẽ < 1.
- **Estado:** abierto. Corrección planificada: T14.7.