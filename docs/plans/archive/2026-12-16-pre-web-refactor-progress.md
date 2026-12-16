# progress.md — BlackHole/Alone (Rust + WGPU)

Bitácora activa compacta. Historial detallado del prototipo legacy: `docs/plans/archive/2026-12-16-pre-refactor-progress.md`, `docs/plans/archive/2026-12-16-pre-rust-progress.md` y `docs/plans/2026-12-16-final-review-pre-rust.md`.

## Estado actual (2026-12-16)
- **Legacy congelado como referencia:** commit `baa1cdf`; verificación histórica verde (30 suites + oráculo 12/212 + gates + docs) documentada en el archivo. No extender el prototipo.
- **Fase activa:** refactor **Rust + WGPU** (plan en `PLAN.md`). Siguiente tarea recomendada: **R0** — workspace Rust + CI + archivo/congelado legacy.
- **Sin bloqueos.**

## Lecciones clave que el núcleo Rust debe conservar
- **Anclas independientes por rama:** los límites `a=0` no validan `a*>0` (términos degeneran). Anclar cada rama contra implementación independiente (sympy/scipy/referencia), no solo el caso trivial.
- **Derivadas y cuadraturas verificadas antes de codificar:** contrastar derivadas simbólicas/numericas; medir convergencia vs integración de referencia y documentar el dominio de validez.
- **Signed zero / fronteras:** normalizar `+0` y probar con `Object.is`/bitwise; distinguir `±0` en contratos.
- **Determinismo como contrato:** doble replay + hash canónico + semillas distintas divergen; no introducir aleatoriedad fuera del PRNG sembrado; excluir solo lo puramente visual (cámara) del hash.
- **Precisión numérica:** usar `f64` en el núcleo; evitar formas propensas a desbordamiento (`3M(L/r²)²`, `(L/r)·(L/r)`, hipotenusa escalada) y validar dominios cerca del horizonte/esfera de fotones.
- **Separación rigurosa:** un render oscuro o una métrica visual no explican un bug físico; aislar con sondas deterministas y conservar siempre validación analítica/independiente.
- **Física antes que estética:** no reintroducir aproximaciones D1 ni recortes heurísticos en el modo científico; etiquetar y aislar cualquier preset artístico.

## Próximos registros
- Al cerrar cada tarea `R*`, añadir aquí solo: cambio, verificación (comando/resultado) y lección nueva en 1–3 líneas; detalle extenso a `docs/plans/` o al changelog de docs.
