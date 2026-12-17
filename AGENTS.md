# AGENTS.md — BlackHole/Alone (refactor Web: Physics / Render WebGPU / Frontend WASM)

Simulador relativista navegable de agujero negro Schwarzschild/Kerr con rigor físico. **Plan maestro: `PLAN.md` (W0–W4).** Cada corrida lee `PLAN.md` + `progress.md` + este archivo y ejecuta **una sola tarea atómica** con verificación verde. La migración final Rust+WGPU (R0–R7) está pospuesta en `docs/plans/archive/2026-12-16-pre-web-refactor-PLAN.md`.

## Reglas de trabajo
- **No leer `.md` completos** (infla contexto): usar `grep`/`rg`/`sed -n` con offset para localizar y leer solo el tramo necesario; ediciones quirúrgicas; para informes amplios delegar a un subagente `@explore`/`@general`.
- **Tarea atómica:** máx ~3 archivos de núcleo, ~250 líneas netas, presupuesto de contexto ≤ ~40k tokens por tarea; si excede, subdividir en `PLAN.md` antes de implementar. No empezar tarea si el contexto está bajo: actualizar `progress.md` con checkpoint y compactar primero.
- **Commits:** uno por tarea completada, mensaje `W<fase>.<n> <resumen>`; repo verde en cada commit (tests/anclas + build). Planificar tareas para que una compactación no caiga a media tarea.
- **Sin atajos:** no silenciar fallos, no relajar tests/contratos, no `|| true`, no `unwrap()` sin justificación en dominios externos; validación fail-fast de dominios.
- **Respaldos** de configuración/artefactos fuera del repo en `~/.local/state/backups/`.
- **Documentación:** un subagente actualiza la documentación HTML en paralelo al cerrar cada hito; no se revisa cada vez, solo al cerrar un segmento completo y si es necesario.
- **Exploración:** delegar informes amplios a `@explore`; priorizar `grep` y ediciones quirúrgicas.
- **Higiene al cerrar fase:** archivar evidencia extensa/obsoleta en `docs/plans/archive/` y mantener `PLAN.md`/`progress.md` compactos; no mantener referencias a tecnologías retiradas en documentos activos.

## Arquitectura y física (resumen; detalle en `PLAN.md`)
- **Tres capas independientes:** `src/physics/` (motor de físicas JS puro, **intacto**), `src/render/` (WebGPU/WGSL), `src/frontend/` (shell DOM/GPU + lógica pura compilada a `dist/frontend.wasm` desde `wasm/frontend/`). Un agente de capa solo edita `src/<capa>/**` y `tests/<capa>/**`; archivos compartidos son contrato de integración. Tests: `npm run test:physics|render|frontend|integration`. `physics` no importa capas superiores; `render` no importa `frontend`.
- **Físicas actuales:** unidades geométricas `G=c=1`, `M` parametrizada (default 1), conversión física CODATA en presentación; sin UI, GPU, red ni I/O. Render solo consume estado (solo lectura).
- **Determinismo:** PRNG con semilla inyectada; estado serializable canónico; doble replay idéntico; `-0`→`0`; `NaN` aborta; errores explícitos.
- **Separación ciencia/arte:** por defecto modo científico físicamente justificado (Kerr 3D exacto con Carter, disco Page–Thorne/NT para `a*`, factor `g` exacto, `I_obs=g⁴I_em`, `T_obs=gT`, Planck por banda visible, transferencia emisión/absorción); tintes/bloom agresivo/procedural artístico solo en presets opcionales etiquetados.
- **Legacy:** el prototipo anterior está congelado como especificación de comportamiento en `docs/plans/archive/`; no extender su código ni copiar sus aproximaciones (Kerr ecuatorial D1, disco incompleto, procedural heurístico). La migración final a Rust/WGPU (con Kerr 3D completo, GRMHD offline) está pospuesta en el plan archivado.
- **GRMHD:** offline precomputado con código externo (HARM3D/Athena++/BHAC) → snapshots compactos → texturas 3D; nunca solver GRMHD en vivo en el navegador. Documentar límites (ideal, sin enfriamiento/electrones no térmicos/polarización hasta fase dedicada).

## Verificación (contrato)
- Doble replay con semilla fija → estado canónico y hash idénticos; semillas distintas divergen.
- Invariantes con cientos de entradas variadas: NaN/Infinity, geometría, conservación (`L`,`Ẽ`,`E`,`Q`), captura idempotente (evento 1×), sin muertos residuales, paso determinista.
- Fronteras: `ticks=0`, listas vacías, `seconds=0`, esquinas exactas (`r=r_s`, `b=b_crit`), dominios inválidos.
- Anti reward-hacking: runners/tests/archivos de invariantes son contrato; ante fallo se corrige el código, nunca se relaja la prueba; en fallo reportar invariante + semilla/parámetros exactos + comando mínimo.
- Render: validación WGSL sin errores, golden/paridad con referencia, presets de calidad y benchmark GPU reproducible; no considerar un render válido solo por compilar. Gate browser headless con WebGPU SwiftShader (`--enable-unsafe-webgpu --use-webgpu-adapter=swiftshader --enable-unsafe-swiftshader`).
- `./verify.sh` (tests + oráculo) + `npm run build` (`tools/build-wasm.sh` + bundle) + gate browser deben quedar verdes antes de cerrar cada tarea.

## Referencias
- `PLAN.md` — alcance, arquitectura objetivo, roadmap W0–W4 y contrato de verificación.
- `progress.md` — estado corto y lecciones clave.
- `EXPANSIONS.md` — backlog activo.
- `docs/plans/archive/` — evidencia histórica (prototipo legacy y plan Rust+WGPU pospuesto; consultar solo un tramo/ancla puntual).
