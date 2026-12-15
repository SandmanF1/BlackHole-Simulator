# bugs.md — Bugs abiertos

> Solo bugs **abiertos**. Los cerrados se archivan en `docs/bugs-cerrados.md` (regla del usuario,
> 2026-12-15: evitar inflar el contexto). Formato: `B<n>` + descripción + reproducción + estado.
> Las entradas históricas `S<n>` (especificaciones mal definidas) también viven en el archivo.

## B16 — Nave: L congelado entre etapas RK4, empuje no relativista y sin dt/dτ
- **Problema:** `propagateShip` calcula L una vez antes del RK4 y suma el empuje como aceleración coordenada constante en las 4 etapas (`gravity.js`), sin proyectarlo como 4-aceleración; tampoco integra dt/dτ = Ẽ/(1−2M/r), así el reloj propio no diverge del coordenado bajo empuje ni coincide con la física relativista.
- **Reproducción:** con empuje tangencial sostenido, L no cambia durante el paso; el tiempo propio acumulado iguala al coordenado (assert en `tests/sim.test.mjs`) aunque la métrica exija dτ/dt = f/Ẽ < 1.
- **Estado:** abierto. Corrección planificada: T14.7.