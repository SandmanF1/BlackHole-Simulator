# AGENTS.md — BlackHole/Alone (rama `beta`: Rust-First + `wgpu` + núcleo `wasm32`-safe)

Simulador relativista navegable de agujero negro Schwarzschild/Kerr + GRMHD con rigor físico. **Estado vigente: ciclo `R0`–`R18.1-fix` cerrado en rama `beta` (`a9393b5`); `PLAN.md` es el plan maestro compacto y los históricos viven en `docs/plans/archive/`.** La versión Web completa (`W0`–`W4`) queda congelada en `master@48bd6d0`. Cada corrida lee solo el tramo necesario de `PLAN.md` + `progress.md` + `bugs.md` + este archivo y avanza por tickets/sub-hitos atómicos verificados hasta un Checkpoint o Puerta de Parada (`STOP-1..5`).

## Reglas de trabajo y ahorro de contexto
- **Documentación en dos niveles:** `Documentación.html` (`docs/data-*.js`, `docs/changelog.js`) es el registro maestro humano detallado (instructivo, características, pormenores y bitácora); mantenerlo actualizado en cada cierre. Los `.md` operativos (`PLAN.md`, `progress.md`, `bugs.md`, `AGENTS.md`) deben permanecer compactos porque se cargan en el contexto de los agentes; el detalle histórico se archiva en `docs/plans/archive/`.
- **Lectura y edición quirúrgica:** no leer `.md` ni archivos largos completos; usar `rg`/`grep`/`sed -n` con rango de líneas y ediciones mínimas. Para exploraciones amplias delegar a un subagente de solo lectura (`research`).
- **Flujo de trabajo:** llevar el progreso en `PLAN.md` (`[x]` por sub-hito), `progress.md` (1–3 líneas por cierre: cambio, verificación y lección nueva) y `bugs.md` (solo bugs **abiertos**; los cerrados se archivan en `docs/bugs-cerrados.md`). **No editar `EXPANSIONS.md`**: lo gestiona el usuario por separado.
- **Delegación en paralelo para ahorrar cuota:** al cerrar cada hito completo (`R1`, `R2`, `R3`, ...), delegar la actualización de `Documentación.html` (`docs/data-*.js`, `docs/changelog.js`) y la higiene/archivo de contexto (mover históricos antiguos a `docs/plans/archive/` y bugs cerrados a `docs/bugs-cerrados.md`) a un agente externo vía `opencode run --auto --archived -m opencode-go/deepseek-v4.1-flash` (o modelo local `ollama/qwen4:35b-a3b-instruct`).
- **Anti-atasco (Puertas de Parada):** ante un bloqueo que persista tras 3 intentos reales (`STOP-5`) o cualquier puerta `STOP-1..4` de `PLAN.md`, **detenerse sin quemar cuota**, registrar el fallo detallado (archivo, comando mínimo, error exacto, causa probable y opciones) en `bugs.md` / reporte al usuario para resolverlo con apoyo externo.
- **Commits:** uno atómico por sub-hito completado, mensaje `R<fase>.<n>: <resumen corto>`; repo 100% verde en cada commit (`./verify-rust.sh` sin warnings).
- **Sin atajos:** nunca silenciar fallos, nunca relajar tests/tolerancias del oráculo, nunca `|| true`, nunca editar `tests/fixtures/oracle-v1.json` para forzar un verde; validación fail-fast de dominios; evitar `unwrap()` injustificados en entradas externas.
- **Respaldos** de configuración/artefactos fuera del repo en `~/.local/state/backups/`.

## Arquitectura Rust-First (detalle en `PLAN.md`)
- **Crates núcleo agnósticos a plataforma** (`wasm32-unknown-unknown`-safe; sin `std::fs`, `std::thread` ni relojes de OS):
  - `crates/bh-physics/` — física pura en `f64` (`G=c=1`, `M` parametrizada, default 1; conversión CODATA en presentación).
  - `crates/bh-render/` — pipeline `wgpu` + WGSL (`assets/shaders/*.wgsl` vía `include_str!`, 5 pasadas HDR + texturas 3D) y captura offscreen `capture_frame_rgba8` con paridad sRGB/lineal. Solo consume estado en lectura.
  - `crates/bh-frontend-core/` — estado puro de UI/cámara/keymap/settings/panel/hooks (evolución de `wasm/frontend`), incluido `CaptureResolution` (`Actual/1080p/1440p/4K/8K`).
- **Crates nativos / puente:**
  - `crates/bh-ref-cpu/` — integrador/path-tracer CPU (`f64` + `rayon`) para validación numérica, *golden images* y modo `Prerenderizado` (`Exacto` y `Cinematográfico` 3D, `retonemap` en vivo).
  - `crates/bh-grmhd/` — ingesta HDF5 offline (nativo, R7) → `.bhvol`; lector en memoria `wasm32`-safe.
  - `crates/bh-native/` — binario nativo (`winit` + `egui-wgpu` + CLI `--probe`/`--bench`), captura/exportación PNG con autonumeración (`next_available_path`) y telemetría.
  - `crates/bh-web/` — stub/adaptador `wasm32` que garantiza en cada hito que los 3 crates núcleo compilan a WASM.
- **Contratos binarios:** todo cruce `bh-physics` → `bh-render` usa structs `#[repr(C)]` con `bytemuck::Pod` + `Zeroable`.
- **Una sola versión de `wgpu`:** mantener `wgpu 30.0.2` unificado en `Cargo.lock` (sin duplicados en `cargo tree -d`).
- **Wrapper obligatorio:** todo comando Cargo pasa por `./tools/cargo.sh` (`CARGO_TARGET_DIR` externo fijo en `~/.cache/blackhole-sim-target`).
- **Separación ciencia/arte:** modo científico por defecto (Bloque A: paridad exacta con `src/physics/`; Bloque B: Kerr 3D exacto con Carter, Page–Thorne/NT, factor `g` exacto, `I_obs=g⁴I_em`, `T_obs=gT`, Planck, GRMHD offline `.bhvol`). Tintes/bloom artístico solo en presets opcionales etiquetados.

## Verificación (contrato)
- `./verify-rust.sh` debe quedar verde con 0 warnings en cada sub-hito:
  - `./tools/cargo.sh check --workspace`
  - `./tools/cargo.sh test --workspace`
  - `./tools/cargo.sh clippy --workspace -- -D warnings`
  - `./tools/cargo.sh check -p bh-web --target wasm32-unknown-unknown`
- **Paridad R1:** oráculo cruzado contra `tests/fixtures/oracle-v1.json` (12 casos / 212 semillas, `|Δ| ≤ 1e-12`), doble replay con SHA-256 idéntico, divergencia entre semillas, fronteras (`ticks=0`, `r=r_s`, `b=b_crit`, captura idempotente, 0 `NaN`/`Inf`).
- **Paridad R2:** `bh-native --probe` (Vulkan nativo RX 7600 o fallback) a 780×580 reproduce `frac ≈ 0.0401`, borde `[324, 455]`, disco `0.5380`, spin ratio `3.58` sin errores de validación `wgpu`.
- **Anti reward-hacking:** ante cualquier fallo se corrige el código (o se dispara `STOP-1..5`), nunca se relaja el contrato; reportar invariante + semilla/parámetros exactos + comando mínimo.

## Referencias
- `PLAN.md` — plan maestro compacto (cierre beta `R18.1-fix`), contratos e higiene documental.
- `progress.md` — bitácora compacta de estado y lecciones clave (histórico en `docs/plans/archive/2026-12-18-r14-r18.1-progress.md`).
- `bugs.md` — bugs abiertos (cerrados en `docs/bugs-cerrados.md`).
- `Documentación.html` + `Documentacion.html` — documentación técnica HTML v2 offline (`docs/data-rust.js`, `docs/data-*.js`, `docs/changelog.js`).
- `EXPANSIONS.md` — backlog gestionado exclusivamente por el usuario.
- `docs/plans/archive/` — históricos archivados (consultar solo tramos puntuales).
