# AGENTS.md — BlackHole/Alone (Rust + WGPU)

Simulador relativista navegable de agujero negro Schwarzschild/Kerr con rigor físico. **Plan maestro: `PLAN.md`.** Cada corrida lee `PLAN.md` + `progress.md` + este archivo y ejecuta **una sola tarea atómica** con verificación verde.

## Reglas de trabajo
- **No leer `.md` completos** (infla contexto): usar `grep`/`rg`/`sed -n` con offset para localizar y leer solo el tramo necesario; ediciones quirúrgicas; para informes amplios delegar a un subagente `@explore`/`@general`.
- **Tarea atómica:** máx ~3 archivos de núcleo, ~250 líneas netas, presupuesto de contexto ≤ ~40k tokens por tarea; si excede, subdividir en `PLAN.md` antes de implementar. No empezar tarea si el contexto está bajo: actualizar `progress.md` con checkpoint y compactar primero.
- **Commits:** uno por tarea completada, mensaje `R<fase>.<n> <resumen>`; repo verde en cada commit (tests/anclas + fmt/clippy/build).
- **Sin atajos:** no silenciar fallos, no relajar tests/contratos, no `|| true`, no `unwrap()` sin justificación en dominios externos; validación fail-fast de dominios.
- **Respaldos** de configuración/artefactos fuera del repo en `~/.local/state/backups/`.
- **Higiene al cerrar fase:** archivar evidencia extensa/obsoleta en `docs/plans/archive/` y mantener `PLAN.md`/`progress.md` compactos; no mantener referencias a tecnologías retiradas en documentos activos.

## Arquitectura y física (resumen; detalle en `PLAN.md`)
- **Núcleo Rust puro (`f64`)**: física/simulación sin UI, GPU, red ni I/O; render solo consume estado (solo lectura). Unidades geométricas `G=c=1`, `M` parametrizada (default 1), conversión física CODATA en presentación.
- **Determinismo:** PRNG con semilla inyectada; estado serializable canónico; doble replay idéntico; `-0`→`0`; `NaN` aborta; errores explícitos.
- **Separación ciencia/arte:** por defecto modo científico físicamente justificado (Kerr 3D exacto con Carter, disco Page–Thorne/NT para `a*`, factor `g` exacto, `I_obs=g⁴I_em`, `T_obs=gT`, Planck por banda visible, transferencia emisión/absorción); tintes/bloom agresivo/procedural artístico solo en presets opcionales etiquetados.
- **Legacy:** el prototipo anterior está congelado como especificación de comportamiento en `docs/plans/archive/`; no extender su código ni copiar sus aproximaciones (Kerr ecuatorial D1, disco incompleto, procedural heurístico). Portar sus anclas físicas y el oráculo determinista a Rust.
- **WGPU/web:** frontend web en **WGPU (`wgpu`/WGSL, Rust→WASM)** con optimizaciones desde el diseño (compute por tiles, LUTs en GPU, LOD/early-out, resolución dinámica, acumulación progresiva/TAA, post-proceso barato, buffers/bind groups reutilizados). La lógica física vive en el crate de núcleo; el frontend solo orquesta/renderiza.
- **GRMHD:** offline precomputado con código externo (HARM3D/Athena++/BHAC) → snapshots compactos → texturas 3D WGPU; nunca solver GRMHD en vivo en el navegador. Documentar límites (ideal, sin enfriamiento/electrones no térmicos/polarización hasta fase dedicada).

## Verificación (contrato)
- Doble replay con semilla fija → estado canónico y hash idénticos; semillas distintas divergen.
- Invariantes con cientos de entradas variadas: NaN/Infinity, geometría, conservación (`L`,`Ẽ`,`E`,`Q`), captura idempotente (evento 1×), sin muertos residuales, paso determinista.
- Fronteras: `ticks=0`, listas vacías, `seconds=0`, esquinas exactas (`r=r_s`, `b=b_crit`), dominios inválidos.
- Anti reward-hacking: runners/tests/archivos de invariantes son contrato; ante fallo se corrige el código, nunca se relaja la prueba; en fallo reportar invariante + semilla/parámetros exactos + comando mínimo.
- Render: validación WGSL sin errores, golden/paridad con referencia, presets de calidad y benchmark GPU reproducible; no considerar un render válido solo por compilar.
- `cargo test` + oráculo + checks de formato/lint/build deben quedar verdes antes de cerrar cada tarea.

## Referencias
- `PLAN.md` — alcance, arquitectura objetivo, roadmap R0–R7, plan de rendimiento WGPU y contrato de verificación.
- `progress.md` — estado corto y lecciones clave.
- `EXPANSIONS.md` — backlog activo (Kerr 3D/Page–Thorne, GRMHD offline, rendimiento, UI).
- `docs/plans/archive/` — evidencia histórica del prototipo legacy (consultar solo un tramo/ancla puntual).
