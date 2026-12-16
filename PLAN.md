# PLAN.md — BlackHole/Alone — simulador relativista navegable (Rust + WGPU)

> **Plan maestro activo (refactor 2026-12-16).** Cada corrida lee este archivo, `progress.md` y `AGENTS.md`; ejecuta una tarea atómica, verifica y registra. El prototipo legacy quedó congelado como referencia; su historial y documentación están en `docs/plans/archive/2026-12-16-pre-refactor-*` y `docs/plans/archive/2026-12-16-pre-rust-*`.

## 0. Metadatos

| Campo | Valor |
|---|---|
| Proyecto | `BlackHole/Alone` — simulación navegable de agujero negro Schwarzschild/Kerr con rigor físico |
| Estado | **ACTIVO — refactor a Rust + frontend web WGPU** |
| Fecha | 2026-12-16 |
| Objetivo prioritario | **Veracidad física** (GR relativista, disco consistente, GRMHD offline) y render en tiempo real fluido |
| Núcleo | Rust puro (`f64`), determinista, sin UI/GPU/I/O |
| Frontend | Web con **WGPU** (`wgpu`/WGSL; Rust→WASM) para visualización 3D interactiva; captura/bench nativo opcional |
| Referencia visual | `Example.jpg` (Kerr, paneles de disco/arcos/asimetría; guía estética, no excusa para relajar física) |
| Documentos activos | `PLAN.md`, `AGENTS.md`, `progress.md`, `EXPANSIONS.md` |
| Historial legacy | `docs/plans/archive/` (no leer completo salvo consulta puntual de un ancla o decisión) |

### Principios de arquitectura
- **Física = núcleo puro Rust (`f64`)**: sin UI, GPU, red ni sistema de archivos; render solo consume estado (solo lectura).
- **Determinismo estricto**: PRNG con semilla inyectada, estado serializable canónico, doble replay idéntico; nada de aleatoriedad no controlada.
- **Unidades geométricas `G=c=1`, `M=1` por defecto**; conversión a unidades físicas CODATA/HUD en capa de presentación. Funciones parametrizadas por `M` (sin hardcodear `M=1`).
- **Separación ciencia/arte**: el modo científico por defecto usa solo física justificada (Kerr exacto, disco Page–Thorne/Novikov–Thorne, Planck, transferencia radiativa); los tintes, blooms agresivos o texturas artísticas viven en presets opcionales etiquetados.
- **Errores explícitos**: validación fail-fast de dominios; nunca silenciar NaN/Inf ni relajar una prueba para pasar.
- **Tareas atómicas** (~≤3 archivos núcleo, ~≤250 líneas netas, 1 test nuevo o ampliación acotada); si excede, subdividir antes de implementar. Objetivo de contexto por tarea: ≤ ~40k tokens; nunca iniciar tarea sin margen de contexto/compactar primero si está bajo.

## 1. Estado de partida y alcance

El prototipo legacy (en la raíz del repo) se conserva congelado y en verde como **especificación de comportamiento**: sus anclas físicas, oráculo determinista, casos de borde y documentación sirven para portar y validar; **no se extiende más**. Se archivó en:
- `docs/plans/archive/2026-12-16-pre-refactor-{PLAN,progress}.md`
- `docs/plans/archive/2026-12-16-pre-rust-{PLAN,progress,AGENTS,EXPANSIONS,REFERENCIA}.md`
- `docs/plans/2026-12-16-final-review-pre-rust.md` (revisión final del prototipo y límites conocidos).

**Límites físicos del prototipo que el refactor debe superar:**
1. Kerr solo era exacto en el plano ecuatorial; fuera del plano había aproximación D1. El objetivo es **Kerr 3D completo** (Boyer–Lindquist, constantes de Carter, movimiento polar real).
2. El disco Kerr no estaba completo: faltaba flujo NT/Page–Thorne dependiente de `a*`, borde ISCO efectivo, campo de velocidad/4-aceleración y transferencia radiativa rigurosa; el color/emisión procedural era una aproximación artística en parte.
3. La variabilidad era fenomenológica; el gas magnetizado real requiere **GRMHD offline** (snapshots) y post-proceso radiativo.
4. El prototipo era una app web de un solo hilo gráfico; el nuevo frontend **WGPU** debe planificar optimizaciones desde el diseño para ser fluido.

## 2. Arquitectura objetivo (propuesta)

```text
Cargo.toml (workspace)
crates/
  blackhole-core/     # física pura f64: config/units, PRNG, estado canónico, integradores (RK4/adaptativo),
                      # geodesicas nulas y temporales Schwarzschild/Kerr (3D + Carter), observables,
                      # nave (4-aceleración, tiempo propio/coordenado), espectro (Planck/CIE), simulación,
                      # settings/keymap puros, serialización determinista
  blackhole-render/   # render WGPU/WGSL reutilizable: pipelines, cámaras, volumen, HDR/ACES/bloom,
                      # LUTs, compute shaders, captura/bench nativo opcional
  blackhole-web/      # pegamento WASM del frontend (API acotada core↔web, sin lógica física en JS)
web/                  # UI del frontend web: canvas WGPU, panel/instrucciones/keybindings, assets offline
tools/                # scripts de build/bench/export y pipeline GRMHD offline (Python/C++)
tests/                # pruebas Rust por cráter + paridad con anclas/oráculo legacy + golden tests
```
Los nombres/estructura son una propuesta de partida; cualquier ajuste se documenta en `PLAN.md`. Regla de dependencias: `blackhole-core` no depende de `render`, `web` ni crates de plataforma; `blackhole-web` no implementa física propia; las matemáticas GPU son espejo validado de `blackhole-core`.

### Requisitos funcionales (paridad con el prototipo y más)
- Dos métricas seleccionables en vivo: **Schwarzschild (`a*=0`)** y **Kerr (`a*∈[0,0.999]`)**, con horizonte, ergosfera, esferas de fotones, ISCO de Bardeen; `a*=0` como regresión de referencia.
- **Ray tracing relativista**: geodésicas nulas exactas (Schwarzschild y Kerr 3D), captura/escape, sombra, anillo de fotones (n≥1 y objetivo n≥2), cielo 100% lensado, cámara observador con aberración Doppler/gravitacional correcta.
- **Disco de acreción físico**: perfil radial NT/Page–Thorne con torque nulo en ISCO y dependencia de `a*`; temperatura efectiva `T(r)`; factor relativista `g` exacto (Doppler + gravitacional) para el fotón y la 4-velocidad de la órbita circular; `I_obs=g⁴I_em`, `T_obs=gT`; color Planck por banda visible (integración CIE/XYZ→sRGB) y transferencia emisión/absorción en el modo volumétrico; grosor `H/r` físico o justificado.
- **Nave y observables**: geodésicas temporales y empuje como 4-aceleración; tiempo propio vs coordenado; redshift gravitacional, dilatación, marea y derivadas geodésicas; HUD pedagógico en unidades físicas.
- **UI/UX**: selector Schwarzschild/Kerr + spin, panel de control offline con keybindings editables (conflicto/reset/persistencia), instrucciones, presets de masa/calidad, cámara libre donde la nave sale de la ecuación, exportación de capturas/telemetría.
- **GRMHD**: modo offline con snapshots externos (HARM3D/Athena++/BHAC) de `ρ, T/ε, u^μ, B`; render volumétrico con emisión/absorción post-procesada; etiquetar límites (ideal, sin electrones no térmicos/sincrotrón/polarización hasta fase específica). No intentar solver GRMHD en vivo en el navegador.

## 3. Frontend web WGPU — plan de fluidez

Objetivo: interacción fluida (**60 fps a 1080p** en GPU de gama media en modo interactivo; escalado adaptativo a resolución/VRAM) sin sacrificar precisión en modo científico.

- **Compute + render separados en WGSL**: trabajo por tiles (workgroups 8×8), integración por rayo en compute shader hacia storage textures; post-proceso/tonemap en fragment/render passes. Evitar un único shader gigante con divergencia.
- **LUTs en GPU**: tabla Planck→color/transferencia (log `T`→sRGB lineal), perfiles NT/opacidad y funciones de transferencia del disco en texturas 1D/2D; nada de cuadraturas costosas por muestra.
- **Nubes/turbulencia precomputadas**: ruido 3D tileable o texturas de densidad baratas en vez de fbm procedural por paso; en GRMHD, texturas 3D compactas (`RGBA16F`/cuantizadas) con interpolación temporal.
- **Integración adaptativa y jerárquica**: paso adaptativo por `r`, early-out por radio/escape/opacidad, LOD/mipmaps de volumen, empty-space skipping (jerarquía/grid) y presupuesto de pasos por píxel/calidad.
- **Resolución y temporal**: dynamic resolution scaling (0.5–1×) + upscale, TAA/reproyección temporal con jitter determinista, acumulación progresiva cuando la cámara está quieta (imagen científica converge con el tiempo), MSAA/SSAA selectivo solo en capturas/calidad máxima.
- **Post-proceso barato**: HDR half-float, bloom a media resolución (bright+blur), ACES/tonemap, dither; shadow mask por alpha como en el baseline.
- **Gestión WGPU**: buffers/uniforms/bind groups reutilizados sin asignaciones por frame; pipeline cache; evitar readbacks salvo captura; `queue.writeBuffer` y staging pooling; GPU timing queries + benchmark reproducible; memoria WASM acotada.
- **Presets de calidad**: `Interactivo` (prioriza fps), `Científico` (precisión/estabilidad), `Captura` (alta resolución/SSAA/acumulación); la UI puede bajar resolución mientras se mueve la cámara sin cambiar física.
- **Fallback/compatibilidad**: comprobar límites WebGPU (storage textures, compute, features); mensaje claro si el navegador no soporta WebGPU; build/bench nativo `wgpu` para validación en CI sin navegador.

## 4. Hoja de ruta (hitos y tareas)

Cada tarea debe dejar `progress.md` actualizado, prueba/ancla que falle sin el cambio, y verificación en verde. Subdividir antes de exceder el presupuesto.

- **R0 — Congelar legacy y arrancar workspace Rust (siguiente tarea recomendada).**
  - Confirmar archivo/congelado del prototipo (no extender `src/` legacy), crear workspace y crates vacíos con CI local (`cargo test`, `cargo fmt --check`, `cargo clippy`), documentar estructura real.
  - **CA:** workspace compila/tests vacíos pasan; árbol limpio; referencias a legacy solo como archivo.
- **R1 — Portar núcleo puro determinista a Rust (`f64`).**
  - Unidades/config/PRNG/estado/serialización canónica; integrador RK4 + adaptativo; geodésicas Schwarzschild (fotón/nave); observables; nave/sim; espectro Planck/CIE; settings/keymap/panel puros.
  - Anclas y casos del oráculo legacy como pruebas de paridad numérica (tolerancias explícitas documentadas; `+0` canónico, fronteras, doble replay).
  - **CA:** doble replay canónico idéntico + hash; anclas físicas (r_s, 3M, 6M, b_crit, preceso Darwin, caída libre, `L_circ`, `Ẽ_circ`, `ntFluxKerr`, etc.) verdes.
- **R2 — Física Kerr 3D y disco Kerr completo.**
  - Geodésica nula Kerr 3D `(r,θ,φ)` con constantes de Carter/RK4 validado contra referencias; sombra asimétrica; límite `a=0` idéntico a Schwarzschild.
  - Disco Kerr físico: Page–Thorne/NT (`Ω_Kerr`, `ISCO`, `g` exacto, `I_obs`, `T_obs`), Planck por banda, transporte emisión/absorción, límites de régimen; nave temporal Kerr si aplica.
  - **CA:** anclas por rama (`a=0` y `a*>0`), conservación `E,L,Q`, convergencia de paso, fronteras; comparación numérica con referencia.
- **R3 — Render WGPU MVP (rendimiento primero).**
  - Pipeline compute/render WGSL, raymarching relativista Schwarzschild, disco NT+g+Planck, cielo lensado, HDR/ACES/bloom, cámara/órbitas; LUT Planck/transferencia; dynamic res + quality presets; benchmark GPU.
  - **CA:** escena correcta contra imagen de referencia; 60 fps objetivo en 1080p modo interactivo en hardware objetivo; determinismo de test/golden capturas; validación WGSL sin errores.
- **R4 — Frontend web WGPU + paridad de interfaz.**
  - WASM acotado, panel Controles/Instrucciones/Parámetros, selector Schwarzschild/Kerr y spin, presets de masa/calidad, keybindings editables persistentes, cámara libre sin nave, exportación; modo offline/determinista para capturas y pruebas.
  - **CA:** pruebas de UI/estado; capturas reproducibles; panel cerrado no afecta rendimiento; accesible/teclado.
- **R5 — Rigor científico y validación visual.**
  - Anillos n≥2, convergencia/error de integradores, transferencia espectral completa, variabilidad temporal (hotspots, retardo de luz, ensanchamiento Doppler), path tracer CPU de referencia y golden tests; comparación con `Example.jpg` solo como guía.
  - **CA:** pruebas de convergencia/invariantes; errores acotados; documentación de aproximaciones.
- **R6 — GRMHD offline.**
  - Pipeline externo (HARM3D/Athena++/BHAC) documentado y reproducible → snapshots 3D compactos → textura 3D WGPU → transferencia radiativa térmica/sincrotrón opcional; modo toggle GRMHD ↔ disco analítico; validación y límites.
  - **CA:** caso canónico Fishbone–Moncrief/toro magnetizado, conservación/∇·B verificado en origen, render coherente y determinista; no regresión del modo analítico.
- **R7 — Publicación/entrega.**
  - Build web offline, documentación técnica HTML, benchmarks reproducibles, guía de uso didáctico, limpieza de artefactos legacy/temporales.

## 5. Contrato de verificación (oráculo)

- Determinismo: doble replay misma semilla → `canonicalState` idéntico y mismo hash; semillas distintas divergen.
- Serialización canónica: claves ordenadas, números exactos, `-0`→`0`, `NaN` aborta, `Infinity` solo si el dominio lo admite; excluir solo lo visual (cámara).
- Invariantes con PRNG de semilla fija y cientos de entradas variadas (no un caso feliz): NaN/Infinity, geometría, conservación (`L`, `Ẽ`, `E`, `Q`), idempotencia de captura, sin muertos residuales, paso determinista.
- Fronteras obligatorias: `ticks=0`, listas vacías, `seconds=0`, esquinas exactas (`r=r_s`, `b=b_crit`), máximos/mínimos, dominios inválidos.
- Salida compacta para LLM: verde en una línea; rojo solo invariante + semilla/parámetros exactos + comando mínimo de reproducción. Exit codes estrictos (0 solo si todo pasa; nunca `|| true`).
- Anti reward-hacking: `verify.sh`/runner/archivos de invariantes son contrato; no eliminar checks, subir tolerancias, omitir campos del hash ni silenciar fallos sin aprobación explícita. Si un invariante está mal especificado: justificación + caso de regresión.
- Las anclas del prototipo legacy (tests `gravity_*`, `kerr`, `observables`, `ship`, `sim`, `spectrum`, `oracle`, `state`, etc.) son la **especificación de referencia** para R1/R2; adaptar tolerancias solo documentando diferencia numérica esperada (`f64` vs implementación previa).

## 6. Estado y siguiente paso

- **Base:** prototipo legacy congelado en commit `baa1cdf` (rama `master`); verificación legacy verde al cierre: 30 suites + oráculo 12/212, gates y docs OK (histórico en `docs/plans/2026-12-16-final-review-pre-rust.md`).
- **Activo:** refactor Rust + WGPU. **Siguiente tarea recomendada: R0** (workspace Rust + CI + congelar legacy).
- **Bloqueos:** ninguno.
- **Referencias de consulta:** `progress.md` (estado corto), `EXPANSIONS.md` (backlog activo), archivos legacy en `docs/plans/archive/` solo si se porta una fórmula/decisión concreta.
