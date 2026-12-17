# PLAN.md — BlackHole/Alone — Refactor Rust-First (`wgpu` + núcleo `wasm32`-safe)

> **Plan maestro activo de la rama `rust` (2026-12-16).** La versión Web completa (W0–W4) permanece intacta en `master` (`48bd6d0`). En esta rama se construye el motor científico nativo en Rust desde el día uno, manteniendo los 3 crates núcleo (`bh-physics`, `bh-render`, `bh-frontend-core`) agnósticos a plataforma y compatibles con `wasm32-unknown-unknown`.

## 0. Metadatos

| Campo | Valor |
|---|---|
| Proyecto | `BlackHole/Alone` — simulación relativista Schwarzschild/Kerr + GRMHD |
| Rama / Estado | `rust` — **ACTIVO (R0 cerrado, siguiente: R1.1)** |
| Fecha | 2026-12-16 |
| Baseline congelada | `baa1cdf` / `master@48bd6d0` (32 suites JS + oráculo `12/212`, sonda `frac=0.0401`) |
| Fixture de paridad | `tests/fixtures/oracle-v1.json` (12 casos, 212 semillas, sha256 determinista) |
| Verificación Rust | `./verify-rust.sh` (`check`, `test`, `clippy -D warnings`, `wasm32` sobre `bh-web`) |

## 1. Arquitectura Rust-First (lista para Web sin sacrificar nativo)

```text
crates/
  bh-physics/        # Puro Rust (f64). 0 deps de OS/GPU/red. Compila a nativo y wasm32.
  bh-render/         # Motor wgpu + WGSL (5 pasadas HDR + texturas 3D). Sin winit ni fs.
  bh-frontend-core/  # Estado puro de UI/cámara/keymap/presets (evolución de wasm/frontend).
  bh-ref-cpu/        # SOLO NATIVO: Integrador/path-tracer CPU (f64 + rayon) para golden images.
  bh-grmhd/          # Ingesta HDF5 (nativo, R7) -> formato .bhvol; lector en memoria wasm-safe.
  bh-native/         # SOLO NATIVO: Binario principal (winit + egui-wgpu + CLI --probe/--render).
  bh-web/            # Stub delgado (wasm32): verifica en CI que los 3 crates core compilan a WASM.
assets/
  shaders/           # Única fuente de verdad (.wgsl) embebida con include_str!.
tools/
  cargo.sh           # Wrapper que exporta CARGO_TARGET_DIR externo fijo.
```

### Reglas de frontera
- **Núcleo agnóstico a plataforma:** `bh-physics`, `bh-render` y `bh-frontend-core` nunca usan `std::fs`, `std::thread` ni `std::time::Instant` (el tiempo/dt entra como argumento).
- **Contratos binarios `#[repr(C)]`:** Todo cruce `bh-physics` → `bh-render` usa structs `#[repr(C)]` con `bytemuck::Pod` + `Zeroable`.
- **Chequeo continuo `wasm32`:** `./verify-rust.sh` ejecuta `cargo check -p bh-web --target wasm32-unknown-unknown` en cada hito.
- **Gestión de `CARGO_TARGET_DIR`:** Todo comando Cargo pasa por `./tools/cargo.sh` (`CARGO_TARGET_DIR` externo fijo en `~/.cache/blackhole-sim-target`).
- **Una sola versión de `wgpu`:** Todas las dependencias gráficas comparten `wgpu = 30.0.2` (`egui = 0.38.1`, `egui-wgpu = 0.38.1`, `winit = 0.30.13`).

## 2. Hoja de ruta (`R0`–`R8`)

### Bloque A — Paridad y base nativa (`R0`–`R3`)

| Hito | Alcance | Criterio de cierre (Gate) | Estado |
|---|---|---|---|
| **R0 — Workspace y oráculo** | Exportar `tests/fixtures/oracle-v1.json` (12/212); crear workspace Cargo (7 crates), `tools/cargo.sh`, `verify-rust.sh`, `assets/shaders/*.wgsl`, versiones unificadas de `wgpu`/`winit`/`egui-wgpu`. | `./verify-rust.sh` verde (nativo + clippy + `wasm32`); 1 sola versión de `wgpu`; fixture determinista. | **CERRADO** |
| **R1 — `bh-physics` (`f64`)** | Portar los 13 módulos puros en 3 sub-tickets: **R1.1** (`units, config, rng, vec, checks`), **R1.2** (`integrator, kerr, gravity, spectrum`), **R1.3** (`state, observables, ship, sim`). | Oráculo cruzado `12/212` verde contra `oracle-v1.json` (`\|Δ\| ≤ 1e-12`); doble replay con mismo sha256; fronteras (`r=r_s`, `b=b_crit`, 0 NaN/Inf). | Pendiente |
| **R2 — `bh-render` y sonda headless** | Pipeline `wgpu` de 5 pasadas HDR (escena, bright, blur H/V, composite ACES), uniforms `#[repr(C)]`, readback offscreen y `bh-native --probe` + PNG. | `bh-native --probe` a 780×580 reproduce baseline (`frac ≈ 0.0401`, borde `[324, 455]`, disco `0.5380`, spin ratio `3.58`) sin errores de validación `wgpu`. | Pendiente |
| **R3 — App nativa interactiva** | Ventana nativa (`winit` + `egui-wgpu`) conectada a `bh-physics` + `bh-render` + `bh-frontend-core`; cámara libre y nave; keybindings; captura PNG/telemetría; retirar JS legacy conservando fixtures. | 60+ FPS a 1080p; `./verify-rust.sh` 100% verde; benchmark comparativo contra Web. | Pendiente |

### Bloque B — Rigor científico y GRMHD (`R4`–`R7`)

- **R4 — `bh-ref-cpu` y suite de validación:** Integrador offline multihilo CPU (`rayon`, `f64`), imágenes *golden* PNG/EXR, pruebas de convergencia ($\Delta\lambda \to \Delta\lambda/2$), deriva de $(E, L_z, Q)$ y condición nula $g_{\mu\nu}k^\mu k^\nu = 0$.
- **R5 — Kerr 3D exacto, anillos de fotones y observador relativista:** Geodésicas 3D Boyer–Lindquist con Carter $(E, L_z, Q)$, integrador adaptativo (RK45/Cash–Karp) para anillos $n \ge 2$ y manejo de polos/horizonte $r_+$, tétrada completa del observador/nave, validación GPU `f32` vs `bh-ref-cpu` `f64`.
- **R6 — Disco Kerr físico (Page–Thorne / Novikov–Thorne + transferencia radiativa):** Flujo dependiente de $a_*$ con torque nulo en ISCO, $\Omega_{\text{Kerr}}$, factor $g$ exacto, $I_{\text{obs}} = g^4 I_{\text{em}}$, $T_{\text{obs}} = g T$, LUTs `f64` → texturas 1D/2D y *hotspots* con retardo de tiempo de vuelo.
- **R7 — Pipeline GRMHD offline (`bh-grmhd`) y volúmenes 3D:** Ingesta HDF5 (HARM3D / Athena++ / BHAC, verificación $\nabla \cdot B \approx 0$) → `.bhvol` (`f16`), texturas 3D `wgpu` con ray-marching volumétrico relativista y *toggle* en vivo GRMHD ↔ disco analítico.

### Bloque C — Integración opcional con la rama Web (`R8`)

- **R8 — Puente `bh-web` y cierre documental:** API binaria mínima sobre los 3 crates núcleo, *overlays* pedagógicos (`r_s`, esfera de fotones, ISCO, contornos de sombra) y sincronización de `Documentación.html`.
