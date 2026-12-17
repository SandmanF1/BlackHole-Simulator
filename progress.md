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
- **Siguiente hito:** **R9.1** — Tonemapping AgX + exposición HDR (`EV` + auto-exposición suave).

## Próximos registros
Al cerrar cada sub-ticket `R9+`: cambio, verificación (comando/resultado/benchmark) y lección nueva en 1–3 líneas.
