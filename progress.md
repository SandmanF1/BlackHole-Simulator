# progress.md — BlackHole/Alone (rama `rust`: Ciclo de Refinamiento `R9`–`R13`)

Bitácora activa compacta del ciclo de refinamiento (`R9`–`R13`).  
Plan activo: `PLAN.md` (`R9`–`R13`). Historial completo `R0`–`R8.3` archivado en `docs/plans/archive/2026-12-17-r0-r8-{PLAN,progress}.md`.

## Línea base (`v1.0-rust-core` / `e945581`)
- **Workspace 100% verde:** 7 crates (`bh-physics`, `bh-render`, `bh-frontend-core`, `bh-ref-cpu`, `bh-grmhd`, `bh-native`, `bh-web`), `./verify-rust.sh` con 0 warnings, `wasm32-unknown-unknown` OK, `wgpu 30.0.2` único, 70 tests pasando (incluyendo oráculo `12/212` `|Δ| ≤ 1e-12` y 7 regresiones GPU).
- **Benchmark RX 7600 (`--release`, 60 frames, Media 384 pasos):**
  - `KinematicAnalytic`: `780×580` **12.23 ms (81.8 FPS)** | `1920×1080` **43.50 ms (23.0 FPS)**
  - `Grmhd4D`: `780×580` **7.80 ms (128.2 FPS)** | `1920×1080` **30.41 ms (32.9 FPS)**
  - `LiveFluid2D`: `780×580` **3.65 ms (274.1 FPS)** | `1920×1080` **12.96 ms (77.2 FPS)**
- **Nota `R10`:** base de presets astrofísicos (9 perfiles + Censura Cósmica + perfiles JSON) ya adelantada en `R8.3` (`e945581`); se verificará/alineará al llegar a `R10`.

## Estado actual (2026-12-17)
- **R9.1 completado (Tonemapping AgX + exposición HDR):** implementada curva **AgX** (matriz inset → log2 → sigmoide 6.º orden → matriz outset) en [compose.wgsl](assets/shaders/compose.wgsl) con selector `TonemapMode` (`AgX` por defecto / `ACES`) en [uniforms.rs](crates/bh-render/src/uniforms.rs) (`u_tonemap` offset 20, 32 B intactos) y [settings.rs](crates/bh-frontend-core/src/settings.rs), más slider `Exposición [EV]` (`-3..+3 EV`) y auto-exposición logarítmica suave en [app.rs](crates/bh-native/src/app.rs). `./verify-rust.sh` verde (0 warnings, `wasm32` OK).
- **R9.2 completado (PSF de lente multi-escala Dual-Kawase):** sustituido el blur separable de 1 nivel por pirámide **Dual-Kawase de 4 niveles** (`W/2`, `W/4`, `W/8`, `W/16` en `Rgba16Float`, downsample 5-taps + upsample aditivo 8-taps con pesos calibrados `[0.42, 0.36, 0.28]`) en [blur.wgsl](assets/shaders/blur.wgsl) y [pipeline.rs](crates/bh-render/src/pipeline.rs), logrando halo ancho de baja energía + núcleo estrecho sin lavar la sombra del horizonte (`black_frac` intacto). `./verify-rust.sh` verde (0 warnings, `wasm32` OK).
- **R9.3 completado (filamentos keplerianos finos + AA selectivo 3× en anillo de fotones):** añadidos estratos log-polares keplerianos cizallados (`strata1`/`strata2`) con atenuación de borde exterior en `KinematicAnalytic` y supermuestreo selectivo 3× en [scene.wgsl](assets/shaders/scene.wgsl) restringido a la estrecha banda del parámetro de impacto crítico $b \in [b_{\text{lo}}, b_{\text{hi}}]$ alrededor de $b_{\text{crit}}$ (resolviendo un anillo de fotones continuo de 1–2 px sin penalizar el ~95% restante del frame). `./verify-rust.sh` verde (0 warnings, paridad sonda intacta, `wasm32` OK).
- **R10 completado (catálogo de presets astrofísicos y perfiles JSON):** alineados los 9 presets integrados en [presets.rs](crates/bh-frontend-core/src/presets.rs) con las inclinaciones/espines exactos de `PLAN.md` (`Schwarzschild 75°`, `Thorne 82°`, `Kerr retrógrado ISCO 8.7 M`, `Kerr extremal NHEK`, `Super-extremal` bloqueado por Censura Cósmica, `Cyg X-1 27°`, `Sgr A* a*=0.50 30°`, `M87* a*=0.90 17°`, `Anillos de fotones 88°`), y persistencia por archivo en `~/.config/blackhole-sim/presets/*.json` en [app.rs](crates/bh-native/src/app.rs). `./verify-rust.sh` verde (0 warnings, `wasm32` OK).
- **Siguiente hito:** **R11** — Optimización de fluidez 1080p (empty-space skipping, paso adaptativo, escala interna configurable `0.75×–1.0×`).

## Próximos registros
Al cerrar cada sub-ticket `R9+`: cambio, verificación (comando/resultado/benchmark) y lección nueva en 1–3 líneas.
