# progress.md — BlackHole/Alone (rama `rust`: Rust-First + `wgpu` + núcleo `wasm32`-safe)

Bitácora activa compacta. Plan activo: `PLAN.md` (`R0`–`R8`). Rama Web completa preservada en `master` (`48bd6d0`).

## Estado actual (2026-12-16)
- **Rama dedicada:** `rust` creada desde `master@48bd6d0`.
- **R0 completado:**
  - **Fixture del oráculo JS congelado:** `tools/export-oracle-fixture.mjs` genera `tests/fixtures/oracle-v1.json` (12 casos / 212 semillas, 331.5 KB, `sha256=326873a797207a0d80a1346577ac4e205438d9f6e2e101f3e31d8ecff8b1bc94`, verificado bit-idéntico en doble corrida). `./verify.sh` sigue 100% verde (32 suites + oráculo 12/212).
  - **Wrapper de Cargo:** `tools/cargo.sh` exporta `CARGO_TARGET_DIR` externo fijo (`~/.cache/blackhole-sim-target`) y reenvía argumentos a `cargo`.
  - **Cargo Workspace (7 crates):** `bh-physics`, `bh-render`, `bh-frontend-core`, `bh-ref-cpu`, `bh-grmhd`, `bh-native`, `bh-web` (`wasm/frontend` excluido para no romper el árbol JS durante R0–R2).
  - **Versiones unificadas:** `wgpu = 30.0.2`, `winit = 0.30.13`, `egui = 0.38.1`, `egui-wgpu = 0.38.1`, `bytemuck = 1.25.2`, `rayon = 1.12.0`, `clap = 4.6.10`, `serde = 1.0.230`, `serde_json = 1.0.157`. Una sola versión de `wgpu` en `Cargo.lock` (`cargo tree -d --depth 0` sin duplicados de `wgpu`).
  - **Assets WGSL:** `assets/shaders/{scene,bright,blur,compose}.wgsl` exportados desde `src/render/wgsl.js` y embebidos vía `include_str!` en `bh-render`.
  - **Verificación:** `./verify-rust.sh` verde con 0 warnings (`cargo check --workspace`, `cargo test --workspace` — 6/6 unit tests, `cargo clippy --workspace -- -D warnings`, `cargo check -p bh-web --target wasm32-unknown-unknown`); `bh-native --probe` OK.
- **R1.1 completado:** portados `checks`, `vec`, `rng` (paridad bit-a-bit `mulberry32` + FNV-1a UTF-16 + `splitmix32` con anclas JS), `config` y `units` a `crates/bh-physics/src/`. `./verify-rust.sh` verde (16 tests en `bh-physics`, 0 warnings, `wasm32` OK). Lección: `encode_utf16()` en `stream_state` preserva identidad bit-a-bit con JS `charCodeAt`.
- **R1.2 completado:** portados `integrator` (RK4 stack-allocated + slice), `spectrum` (Planck + CIE Wyman + D65), `kerr` (BL ecuatorial + Bardeen ISCO + NT/Page–Thorne Simpson) y `gravity` (geodésicas fotones/nave Schwarzschild + Kerr ecuatorial + 4-aceleración). `./verify-rust.sh` verde (25 tests en `bh-physics`, 0 warnings, `wasm32` OK). Lección: `step_array<N>` evita alocaciones heap por paso RK4 preservando el orden aritmético exacto de JS.
- **R1.3 / R1 completado:** portados `observables`, `state` (`canonicalState` + SHA-256), `ship`, `sim` y suite de integración `crates/bh-physics/tests/oracle_parity.rs` contra `tests/fixtures/oracle-v1.json`. `./verify-rust.sh` verde (27 unit tests + oráculo cruzado 12 casos / 212 semillas `|Δ| ≤ 1e-12`, 0 warnings, `wasm32` OK). Lección: `propagate_ship` retorna estado de 7 elementos (`t` en índice 6); en el harness `ship` tiene longitud 6 en `ticks=0` y 7 tras integrar.
- **R2.1 completado:** definidos `SceneUniforms` (160 B), `BrightUniforms` (16 B), `BlurUniforms` (16 B), `ComposeUniforms` (32 B) en `crates/bh-render/src/uniforms.rs` (verificados con `offset_of!` contra `src/render/uniforms.js`) y portada `camera.rs`. `./verify-rust.sh` verde (5 tests en `bh-render`, 0 warnings, `wasm32` OK).
- **R1 docs:** `Documentación.html` actualizada en paralelo vía `opencode` (`deepseek-v4.1-flash`): sección Rust-First R0/R1 (9 ítems, `chg-r0`/`chg-r1`, 0 dups / 0 refs rotas).
- **R2.2 completado:** implementado `Renderer` HDR de 5 pasadas (`scene rgba16float` → `bright` → `blur H` → `blur V` → `compose ACES`), resize dinámico y readback offscreen (`create_offscreen_target`, `encode_readback`, `strip_row_padding`) en `crates/bh-render/src/pipeline.rs` (0 `winit`, 0 `std::fs`). `./verify-rust.sh` verde (0 warnings, `wasm32` OK).
- **R2.3 / R2 completado:** sonda headless `bh-native --probe` (Vulkan nativo RX 7600 + fallback software + exportación PNG `--out`) y regresión `crates/bh-native/tests/probe_regression.rs`. Paridad medida en RX 7600: `780×441` (viewport exacto Brave) `frac=0.0399`, borde `[324,455]` (analítico `[323.4,455.6]`), disco `0.5376`, spin ratio `3.54`; `780×580` `frac=0.0524`, borde `[303,476]`, spin ratio `3.59`; `1920×1080` `frac=0.0397`, borde `[798,1121]`, spin ratio `3.53`. `./verify-rust.sh` verde (0 warnings, `wasm32` OK). Lección: en `u_spin > 0` hay que pasar `u_horizon_r = kerr::horizon_r(spin, M)`, y `--window-size=780,580` en Brave correspondía a un canvas efectivo `780×441`.
- **R3.1 completado:** consolidados `keymap` (validación, conflictos, remapeo, JSON), `settings` (spin, masa, calidad, toggles científicos) e `input` (`InputState` → `ControlFrame` → `ThrustCommands`) en `crates/bh-frontend-core/src/` (100% `wasm32`-safe, sin DOM ni `wgpu`). `./verify-rust.sh` verde (5 tests en `bh-frontend-core`, 0 warnings).
- **R3.2 completado:** implementada ventana interactiva nativa (`winit 0.30` + `wgpu 30` + `egui-wgpu 0.38` + `egui-winit 0.38`) en `crates/bh-native/src/app.rs` con panel científico, telemetría, cámara libre/nave, persistencia JSON (`~/.config/blackhole-sim/`), captura PNG y modo `--bench`. `./verify-rust.sh` verde (0 warnings, `wasm32` OK).
- **R3.3 / Bloque A completado (CHECKPOINT STOP-3):** retirados archivos JS/WASM legacy de la rama `rust` (preservando `tests/fixtures/oracle-v1.json`, `assets/`, `docs/`, `EXPANSIONS.md`, `PLAN.md`, `progress.md`, `bugs.md`, `Example.jpg`, `tools/cargo.sh`; versión Web intacta en `master@48bd6d0`). Actualizado `verify-rust.sh` con chequeo de unicidad `wgpu` (`cargo tree -d --depth 0`) y bandera `--bench`.
  - **Benchmark GPU nativo (`AMD Radeon RX 7600 / Vulkan`, `--release`, 120 frames, calidad Media 384 pasos, shader legacy sin LUT):**
    - `780×580`: **15.60 ms/frame (64.1 FPS)**
    - `1920×1080`: **56.52 ms/frame (17.7 FPS)** — cuello de botella esperado por la cuadratura de Planck 32-nodos evaluada por sub-muestra en `scene.wgsl` (optimización planificada en **R6** con LUTs 1D/2D).
- **Estado:** **DETENIDO en CHECKPOINT `STOP-3`** para revisión conjunta de Bloque A antes de iniciar **Bloque B (`R4–R7`)**.

## Lecciones clave
- `egui-wgpu 0.38.1` fija `wgpu ^30.0` (no `31.x`); pinear `wgpu = "30.0.2"` evita duplicación en `Cargo.lock`.
- `rustc 1.100.1` activa lints de dependencias/campos no usados en `Cargo.toml`; mantener `[workspace.dependencies]` y dependencias por crate estrictamente alineadas a lo que se usa en cada hito.
- `wgpu 30.0.2` + `bytemuck` + `serde` compilan limpiamente a `wasm32-unknown-unknown` sin configuración extra cuando los crates núcleo evitan `std::fs`/`std::thread`/OS.

## Próximos registros
Al cerrar cada tarea `R*`: cambio, verificación (comando/resultado) y lección nueva en 1–3 líneas.
